/* Gebäudekarte: Blatt von unten, wenn ein Gebäude gewählt ist (ui.auswahl). Verdeckt höchstens das untere Drittel.
   Zeigt Name, Stufe, einen Satz, was es tut, den Zustand (Arbeiter, Fortschritt, warum es steht) und die Knöpfe,
   die zu diesem Gebäude passen. Gesperrte Knöpfe bleiben antippbar und sagen dann, was fehlt.

   Aufbau: baueKarte(eltern) → { zeige(id), aktualisiere(z) }. Die Karte wird neu gebaut, wenn sich das Gebäude
   grundlegend ändert (anderes Gebäude, fertig gebaut, neue Stufe, Feld gesät/reif); sonst ändern sich nur Texte. */

import { spiel } from '../kern/aktuell.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { gebaeudeMitte } from '../kern/raster.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../daten/forum.js';
import { REGELN } from '../daten/regeln.js';
import { kapazitaet } from '../dorf/lager.js';
import { kannAusbauen, baueAus, kannAbreissen, kannAlleAbreissen, reisseAb } from '../dorf/bauen.js';
import { feldZustand, betriebZustand, kannErnten, ernte, setzeBetrieb } from '../dorf/produktion.js';
import { besetzung } from '../dorf/einwohner.js';
import { soldaten, ausbildungsListe } from '../dorf/militaer.js';
import { auftraege } from '../dorf/auftraege.js';
import { setzeUi } from './uizustand.js';
import { kamera, weltZuSchirm } from './kamera.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, setzeSymbol, setzeText, setzeKlasse, setzeVerborgen, mehrUnten, gebaeudeBildEl, kostenZeile, warenZeile, balken } from './dom.js';
import { warenName, warenText, warenNamenText, grundText, dauerText, gruppeName, tafelText, woherText, wohinText } from './format.js';
import { melde } from './meldungen.js';
import { rueckfrage } from './fenster.js';
import { mieteVon } from '../dorf/miete.js';
import { wahlZeile, werkzeugText, verbrauchText } from './wahl.js';
import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';        // Erntefest (KONZEPT 14.8)
import { kannFeiern, feiere, festInfo } from '../dorf/erntefest.js';

export function baueKarte(eltern) {
  const blatt = el('section', 'karte');
  blatt.hidden = true;
  blatt.setAttribute('role', 'dialog');
  eltern.appendChild(blatt);

  let id = null, sig = '', teile = [];

  function zeige(neueId) {
    id = neueId;
    sig = '';
    if (id == null) { blatt.hidden = true; blatt.textContent = ''; teile = []; return; }
    aktualisiere(spiel.z);
    const g = gebaeudeNachId(spiel.z, id);
    void g; void holeInsBild;   // im Querformat steht das Blatt am Rand; die Kamera bleibt, wo sie ist
  }

  function aktualisiere(z) {
    if (id == null) return;
    const g = gebaeudeNachId(z, id);
    if (!g) { setzeUi({ auswahl: null }); return; }
    const neu = signatur(z, g);
    if (neu !== sig) { sig = neu; baue(z, g); }
    for (const t of teile) t(z, g);
    mehrUnten(blatt.querySelector('.karte-mitte'));
  }

  function baue(z, g) {
    blatt.textContent = '';
    teile = [];
    const def = GEBAEUDE[g.typ];
    if (!def) return;

    /* Kopf: Bild, Name, Stufe, Schließen */
    const kopf = el('header', 'karte-kopf');
    const bild = gebaeudeBildEl(g.typ, g.typ === 'forum' ? z.forum.stufe : g.stufe || 1, 64, 48);
    const name = el('div', 'spalte');
    name.appendChild(el('h2', 'karte-name', def.name));
    const stufeEl = el('span', 'karte-stufe');
    name.appendChild(stufeEl);
    const zu = knopf('knopf-zu', '', 'abbruch', () => setzeUi({ info: false }));
    zu.setAttribute('aria-label', text('knopf.schliessen'));
    zu.querySelector('.knopf-text').remove();
    kopf.append(bild, name, zu);
    blatt.appendChild(kopf);
    teile.push((z, g) => {
      const zeigeStufe = g.typ === 'forum' || (def.stufen && def.stufen.length);
      setzeText(stufeEl, zeigeStufe ? text('karte.stufe', { stufe: g.typ === 'forum' ? z.forum.stufe : g.stufe || 1 }) : gruppeName(def.gruppe));
    });

    /* Mitte (rollt, wenn der Platz nicht reicht) – die Knöpfe bleiben immer sichtbar darunter */
    const mitte = el('div', 'karte-mitte');
    mitte.addEventListener('scroll', () => mehrUnten(mitte), { passive: true });
    blatt.appendChild(mitte);
    if (g.typ !== 'forum' || g.status !== 'aktiv') mitte.appendChild(el('p', 'karte-text', text('gebaeude.' + g.typ)));

    const zustand = el('div', 'karte-zustand');
    mitte.appendChild(zustand);
    const grundEl = el('p', 'karte-grund');
    const knoepfe = el('div', 'knopf-reihe karte-knoepfe');

    if (g.status !== 'aktiv') baueBaustelle(zustand, def);
    else if (g.typ === 'forum') baueForum(zustand, grundEl, knoepfe);
    else if (def.feld) baueFeld(zustand, grundEl, knoepfe, def);
    else if (def.rezepte) baueBetrieb(zustand, knoepfe, def);
    else baueSonstiges(zustand, grundEl, knoepfe, def);
    if (g.typ === 'forum' && g.status !== 'bau') festTeil(zustand, knoepfe);   // Erntefest, auch während des Ausbaus

    /* Für alle: Abreißen (außer Forum). Versetzt wird durch Ziehen des gewählten Gebäudes (eingabe.js). */
    if (g.typ !== 'forum' && !def.nichtAbreissbar) {
      const abbruch = g.status === 'bau';
      knoepfe.appendChild(aktionsKnopf('abriss', text(abbruch ? 'knopf.bau-abbrechen' : 'knopf.abreissen'), (z, g) => kannAbreissen(z, g.id), frageAbriss, 'knopf-gefahr'));
    }
    blatt.append(grundEl, knoepfe);
    blatt.hidden = false;
  }

  /* Ein Knopf der Karte. pruefe(z, g) → { ok } entscheidet, ob er gesperrt aussieht; tun(z, g) wird nur gerufen,
     wenn pruefe ok ist – sonst kommt der Grund als Meldung. */
  function aktionsKnopf(symbolName, beschriftung, pruefe, tun, klasse = '') {
    const b = knopf('knopf-senk ' + klasse, beschriftung, symbolName, () => {
      const z = spiel.z, g = gebaeudeNachId(z, id);
      if (!g) return;
      const p = pruefe(z, g);
      if (!p.ok) { melde(grundText(p), 'info'); return; }
      tun(z, g, p);
    });
    teile.push((z, g) => { const aus = !pruefe(z, g).ok; setzeKlasse(b, 'aus', aus); b.setAttribute('aria-disabled', aus); });
    return b;
  }

  /* ---------------- Baustelle, Umzug, Ausbau ---------------- */
  function baueBaustelle(zustand, def) {
    const zeile = el('div', 'karte-zeile');
    const t = el('span', 'zeile-text');
    const b = balken('balken-bau');
    zeile.append(symbolBild('hammer', 16), t);
    zustand.append(zeile, b.el);
    teile.push((z, g) => {
      const gesamt = Math.max(g.rest, gesamtDauer(z, g, def), 1);
      const schluessel = g.status === 'umzug' ? 'karte.umzug' : g.status === 'ausbau' ? 'karte.ausbau' : 'karte.baustelle';
      setzeText(t, text(schluessel, { dauer: dauerText(g.rest) }));
      b.setze(1 - g.rest / gesamt);
    });
  }

  /* ---------------- Arbeiter ---------------- */
  function arbeiterZeile(zustand) {
    const zeile = el('div', 'karte-zeile');
    const leute = el('span', 'leute');
    const zahl = el('span', 'zahl');
    zeile.append(el('span', 'zeile-name', text('karte.arbeiter')), leute, zahl);
    zustand.appendChild(zeile);
    const figuren = [];
    teile.push((z, g) => {
      const b = besetzung(z, g);
      while (figuren.length < b.soll) { const f = symbolBild('einwohner', 16); leute.appendChild(f); figuren.push(f); }
      figuren.forEach((f, i) => setzeKlasse(f, 'leer', i >= b.ist));
      setzeText(zahl, b.ist + '/' + b.soll);
    });
  }

  function pauseKnopf(knoepfe) {
    const b = knopf('knopf-senk', text('knopf.pausieren'), 'pause', () => {
      const z = spiel.z, g = gebaeudeNachId(z, id);
      if (!g) return;
      const r = setzeBetrieb(z, g.id, g.an === false);
      if (!r.ok) melde(grundText(r), 'info');
      else if (!r.an) melde(text('karte.pausieren-hinweis'), 'info', { symbol: 'pause' });
    });
    teile.push((z, g) => {
      const aus = g.an === false;
      setzeText(b.querySelector('.knopf-text'), text(aus ? 'knopf.fortsetzen' : 'knopf.pausieren'));
      setzeSymbol(b.querySelector('img'), aus ? 'weiter' : 'pause');
      setzeKlasse(b, 'gedrueckt', aus);
      setzeKlasse(b, 'aus', g.status === 'bau');
    });
    knoepfe.appendChild(b);
  }

  /* ---------------- Betrieb mit Rezept ---------------- */
  function baueBetrieb(zustand, knoepfe, def) {
    arbeiterZeile(zustand);
    const zeile = el('div', 'karte-zeile');
    const rezept = el('span', 'rezept');
    const b = balken('balken-arbeit');
    zeile.append(rezept, b.el);
    const status = el('p', 'karte-status');
    /* Warenkette: woher die Zutat kommt, wohin das Erzeugnis geht (daten/ketten.js) */
    const typ = Object.keys(GEBAEUDE).find(t => GEBAEUDE[t] === def);
    const kettenText = [woherText(typ, spiel.z.forum.stufe), wohinText(typ, spiel.z.forum.stufe)].filter(Boolean);
    zustand.append(zeile, status);
    /* Dorf-Ausbau: Wahl (Weide, Mine, Schmied) und Werkzeug (ui/wahl.js) */
    const wahl = wahlZeile(id);
    if (wahl) { zustand.appendChild(wahl.el); teile.push(wahl.aktualisiere); }
    const werkzeug = el('p', 'karte-klein');
    zustand.appendChild(werkzeug);
    for (const t of kettenText) zustand.appendChild(el('p', 'karte-klein', t));
    let rezeptSig = '';
    teile.push((z, g) => {
      const bz = betriebZustand(z, g);
      const r = bz.rezept || def.rezepte[0];
      const rs = JSON.stringify(r.rein) + JSON.stringify(r.raus);
      if (rs !== rezeptSig) {
        rezeptSig = rs;
        rezept.textContent = '';
        if (Object.keys(r.rein).length) rezept.append(warenZeile(r.rein), el('span', 'pfeil', '→'));
        rezept.appendChild(warenZeile(r.raus));
      }
      b.setze(bz.fortschritt);
      let t, schlecht = false;
      if (bz.grund === 'fehlt-ware') { t = text('betrieb.fehlt-ware', { waren: warenNamenText(bz.fehlt) }); schlecht = true; }
      else if (bz.grund && bz.grund !== 'nacht') { t = text('betrieb.' + bz.grund); schlecht = bz.grund !== 'pausiert'; }
      else t = text('betrieb.laeuft') + ' · ' + Math.round(bz.tempo * 100) + ' %' + (bz.grund === 'nacht' ? ' · ' + text('betrieb.nacht') : '');
      setzeText(status, t);
      setzeKlasse(status, 'schlecht', schlecht);
      setzeText(werkzeug, werkzeugText(z, bz.werkzeug));
    });
    pauseKnopf(knoepfe);
  }

  /* ---------------- Feld ---------------- */
  function baueFeld(zustand, grundEl, knoepfe, def) {
    arbeiterZeile(zustand);
    const zeile = el('div', 'karte-zeile');
    const t = el('span', 'zeile-text');
    const b = balken('balken-feld');
    zeile.append(symbolBild(def.feld.ware, 16), t);
    zustand.append(zeile, b.el);
    const feldTyp = Object.keys(GEBAEUDE).find(k => GEBAEUDE[k] === def);
    const wohin = wohinText(feldTyp, spiel.z.forum.stufe);
    if (wohin) zustand.appendChild(el('p', 'karte-klein', wohin));

    const ernten = aktionsKnopf('ernten', text('knopf.ernten'), (z, g) => kannErnten(z, g.id), (z, g) => {
      const r = ernte(z, g.id);
      if (!r.ok) melde(grundText(r), 'info');
    }, 'knopf-haupt');
    knoepfe.append(ernten);
    pauseKnopf(knoepfe);

    teile.push((z, g) => {
      const f = feldZustand(z, g);
      const bz = besetzung(z, g);
      if (f.phase === 'reif') setzeText(t, text('karte.feld-reif', { menge: f.menge, ware: warenName(f.ware) }));
      else if (f.phase === 'waechst') {
        const tempo = bz.soll ? bz.ist / bz.soll : 0;
        const rest = def.feld.reifNach * (1 - f.fortschritt);
        setzeText(t, tempo > 0 && g.an !== false ? text('karte.feld-waechst', { dauer: dauerText(rest / tempo) }) : text('karte.feld-steht'));
      } else setzeText(t, text('karte.feld-leer') + ' ' + saatZeitText(def));
      b.setze(f.fortschritt);
      setzeVerborgen(b.el, f.phase === 'leer');
      setzeVerborgen(ernten, f.phase !== 'reif');
      const zeigeGrund = f.grund && !(f.phase === 'leer' && f.grund === 'schon-gesaet');
      setzeText(grundEl, zeigeGrund ? grundText({ ok: false, grund: f.grund }) : '');
    });
  }

  /* ---------------- Forum ---------------- */
  function baueForum(zustand, grundEl, knoepfe) {
    const z = spiel.z;
    const stufe = z.forum.stufe;
    const naechste = FORUM[stufe];                 // Index 0 = Stufe 1 → FORUM[stufe] ist die nächste Stufe
    if (!naechste || stufe >= FORUM_MAX) {
      zustand.appendChild(el('p', 'karte-status', text('karte.forum-ende', { stufe: stufe + 1 })));
      return;
    }
    const kopf = el('div', 'karte-zeile');
    kopf.append(symbolBild('ausbau', 16), el('span', 'zeile-name', text('karte.ausbau-auf', { stufe: stufe + 1 })));
    const k = kostenZeile(naechste.kosten);
    kopf.appendChild(k.el);
    teile.push(z => k.aktualisiere(z));
    const feld = el('p', 'karte-klein', text('karte.forum-feld', { von: FORUM[stufe - 1].feld + '×' + FORUM[stufe - 1].feld, nach: naechste.feld + '×' + naechste.feld }));
    const namen = Object.values(GEBAEUDE).filter(d => d.abForum === stufe + 1 && !d.nichtBaubar).map(d => d.name);
    const neu = el('p', 'karte-klein', text('karte.forum-neu', { namen: namen.join(', ') }));
    zustand.append(kopf, feld, neu);

    knoepfe.appendChild(aktionsKnopf('ausbau', text('knopf.ausbauen'), (z, g) => kannAusbauen(z, g.id), (z, g) => {
      const r = baueAus(z, g.id);
      if (r.ok) melde(text('meldung.ausbau-begonnen'), 'gut', { symbol: 'ausbau' });
      else melde(grundText(r), 'info');
    }, 'knopf-haupt'));
    teile.push((z, g) => { const p = kannAusbauen(z, g.id); setzeText(grundEl, p.ok ? '' : grundText(p)); });
  }

  /* ---------------- Erntefest am Forum (KONZEPT 14.8): ab Forum 2, einmal im Jahr im Herbst ---------------- */
  function festTeil(zustand, knoepfe) {
    const FEST = JAHRESZEITEN_REGELN.fest;
    if ((spiel.z.forum.stufe || 1) < FEST.abForum) return;
    const zeile = el('div', 'karte-zeile karte-fest');
    const t = el('span', 'zeile-text');
    zeile.append(symbolBild('wein', 16), t);
    zustand.appendChild(zeile);
    knoepfe.appendChild(aktionsKnopf('wein', text('fest.knopf'), z => kannFeiern(z), z => {
      const r = feiere(z);
      if (r.ok) melde(text('meldung.erntefest', { tage: FEST.tage }), 'gut', { symbol: 'wein' });
      else melde(grundText(r), 'info');
    }, 'knopf-fest'));
    teile.push(z => {
      const i = festInfo(z), g = i.moeglich.grund;
      setzeText(t, i.laeuft ? text('fest.laeuft', { dauer: dauerText(i.restTakte) })
        : g === 'kein-herbst' ? text('fest.knopf') + ': ' + text('fest.nur-herbst')
        : g === 'schon-gefeiert' ? text('fest.knopf') + ': ' + text('fest.vorbei')
        : text('fest.zeile', { bonus: i.bonus, tage: i.tage }) + ' · ' + warenText(i.preis));
    });
  }

  /* ---------------- Haus, Lager, Tafel, Vergnügen, Kaserne, Verteidigung, Deko ---------------- */

  function baueSonstiges(zustand, grundEl, knoepfe, def) {
    const g0 = gebaeudeNachId(spiel.z, id);
    if (def.wohnplaetze) {
      const zeile = el('div', 'karte-zeile');
      const zahl = el('span', 'zahl');
      zeile.append(symbolBild('einwohner', 16), el('span', 'zeile-name', text('karte.bewohner')), zahl);
      zustand.appendChild(zeile);
      teile.push((z, g) => {
        let n = 0;
        for (const e of z.einwohner) if (e.heim === g.id && !e.fort) n++;
        setzeText(zahl, text('karte.bewohner-zahl', { ist: n, soll: def.wohnplaetze[Math.min(g.stufe || 1, def.wohnplaetze.length) - 1] }));
      });
      const miete = el('div', 'karte-zeile'), mieteText = el('span', 'zeile-text');
      miete.append(symbolBild('muenzen', 16), mieteText);
      zustand.appendChild(miete);
      teile.push((z, g) => setzeText(mieteText, mieteSatz(mieteVon(z, g))));
      const naechste = def.stufen && def.stufen[(g0.stufe || 1) - 1];
      if (naechste) {
        const aus = el('div', 'karte-zeile');
        aus.append(symbolBild('ausbau', 16), el('span', 'zeile-name', text('karte.ausbau-wohnen', { von: def.wohnplaetze[(g0.stufe || 1) - 1], nach: def.wohnplaetze[g0.stufe || 1] ?? '?' })));
        const k = kostenZeile(naechste.kosten);
        aus.appendChild(k.el);
        zustand.appendChild(aus);
        teile.push(z => k.aktualisiere(z));
        knoepfe.appendChild(aktionsKnopf('ausbau', text('knopf.ausbauen'), (z, g) => kannAusbauen(z, g.id), (z, g) => {
          const r = baueAus(z, g.id);
          if (r.ok) melde(text('meldung.ausbau-begonnen'), 'gut', { symbol: 'ausbau' });
          else melde(grundText(r), 'info');
        }, 'knopf-haupt'));
        teile.push((z, g) => { const p = kannAusbauen(z, g.id); setzeText(grundEl, p.ok ? '' : grundText(p)); });
      }
    }
    /* Was bringt die nächste Stufe? (Häuser haben oben ihre eigene Zeile, das Forum sein eigenes Fenster) */
    if (def.stufen && !def.wohnplaetze && g0.typ !== 'forum' && g0.status === 'aktiv') {
      const nutzen = ausbauNutzen(def, g0.stufe || 1);
      if (nutzen) {
        const aus = el('div', 'karte-zeile');
        aus.append(symbolBild('ausbau', 16), el('span', 'zeile-name', 'Stufe ' + ((g0.stufe || 1) + 1) + ': ' + nutzen));
        const k = kostenZeile(def.stufen[(g0.stufe || 1) - 1].kosten);
        aus.appendChild(k.el);
        zustand.appendChild(aus);
        teile.push(z => k.aktualisiere(z));
      }
    }
    if (def.arbeitsplaetze) arbeiterZeile(zustand);
    if (def.vergnuegen) {
      const zeile = el('div', 'karte-zeile');
      const t = el('span', 'zeile-text');
      zeile.append(symbolBild('vergnuegen', 16), t);
      zustand.appendChild(zeile);
      teile.push((z, g) => {
        /* Wie dorf/zufriedenheit.js: ein Vergnügungsbau mit Arbeitsplatz wirkt nur besetzt und nicht pausiert */
        const steht = g.an === false ? 'karte.vergnuegen-pausiert'
          : def.arbeitsplaetze && !(g.arbeiter && g.arbeiter.length > 0) ? 'karte.vergnuegen-kein-wirt' : null;
        const v = verbrauchText(z, def);                       // Badehaus und Theater: ohne Holz/Stoff kein Vergnügen
        setzeText(t, steht ? text(steht) : v && v.fehlt ? v.text : text('karte.vergnuegen', reichweite(z, g, def)));
        setzeKlasse(t, 'schlecht', !!steht || !!(v && v.fehlt));
      });
      if (def.verbraucht) {
        const vz = el('p', 'karte-klein');
        zustand.appendChild(vz);
        teile.push(z => { const v = verbrauchText(z, def); setzeText(vz, v && !v.fehlt ? v.text : ''); });
      }
    }
    if (def.lager && g0.typ !== 'forum') {
      const zeile = el('div', 'karte-zeile');
      const t = el('span', 'zeile-text');
      zeile.append(symbolBild('lager', 16), t);
      zustand.appendChild(zeile);
      teile.push(z => setzeText(t, text('karte.lager-platz', { zahl: stufenWert(def, g0.stufe || 1, 'lager') }) + ' ' + text('karte.lager-gesamt', { zahl: kapazitaet(z) })));
      knoepfe.appendChild(knopf('knopf-senk knopf-haupt', text('knopf.lager'), 'lager', () => setzeUi({ menue: 'lager', auswahl: null })));
    }
    if (g0.typ === 'auftragstafel') {
      const t = el('p', 'karte-status');
      zustand.appendChild(t);
      teile.push(z => setzeText(t, tafelText(auftraege(z).length)));
      knoepfe.appendChild(knopf('knopf-senk knopf-haupt', text('knopf.auftraege'), 'auftraege', () => setzeUi({ menue: 'auftraege', auswahl: null })));
    }
    if (g0.typ === 'kaserne') {
      const t = el('p', 'karte-status');
      zustand.appendChild(t);
      teile.push(z => {
        const s = soldaten(z);
        let n = 0;
        for (const k in s) n += s[k];
        setzeText(t, text('karte.kaserne-soldaten', { zahl: n, schlange: ausbildungsListe(z).length }));
      });
      knoepfe.appendChild(knopf('knopf-senk knopf-haupt', text('knopf.kaserne'), 'armee', () => setzeUi({ menue: 'kaserne', auswahl: null })));
    }
    if (def.sicherheit) {
      const zeile = el('div', 'karte-zeile');
      zeile.append(symbolBild('sicherheit', 16), el('span', 'zeile-text', text('karte.sicherheit', { zahl: stufenWert(def, g0.stufe || 1, 'sicherheit') })));
      zustand.appendChild(zeile);
    }
    /* Deko: keine Zahl (0,3 sagt dem Spieler nichts) – der Satz oben sagt schon, dass sie das Vergnügen hebt */
    if (def.arbeitsplaetze) pauseKnopf(knoepfe);
  }

  async function frageAbriss(z, g, p) {
    const def = GEBAEUDE[g.typ];
    /* p.zurueck ist das Höchste; bei vollem Lager passt weniger hinein */
    const probe = kannAlleAbreissen(z, { ids: [g.id], wege: [] });
    const zurueck = warenText(probe.zurueck), verloren = warenText(probe.verloren);
    const ja = await rueckfrage({
      frage: def.name + ': ' + (g.status === 'bau' ? text('knopf.bau-abbrechen') : text('karte.abriss-frage')),
      erklaerung: [zurueck ? text('karte.abriss-zurueck', { zurueck }) : text('karte.abriss-nichts'),
        verloren ? text('karte.abriss-voll', { waren: verloren }) : '',
        g.typ === 'kaserne' && ausbildungsListe(z).length ? text('karte.abriss-ausbildung') : ''].filter(Boolean).join(' '),
      ja: g.status === 'bau' ? text('knopf.bau-abbrechen') : text('knopf.abreissen'),
      nein: text('knopf.abbrechen')
    });
    if (!ja) return;
    const r = reisseAb(spiel.z, g.id);
    if (!r.ok) { melde(grundText(r), 'info'); return; }
    const t = warenText(r.zurueck);
    melde(t ? text('meldung.abgerissen', { zurueck: t }) : text('meldung.abgerissen-leer'), 'info', { symbol: 'abriss' });
    setzeUi({ auswahl: null });
  }

  return { zeige, aktualisiere, el: blatt };
}

/* ------------------------------------------------------------------ Helfer */

const BEWEGUNG_AUS = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Liegt das gewählte Gebäude hinter der Karte, unter der oberen Leiste oder den Meldungen oder außerhalb des
   Bildes, fährt die Kamera kurz hin, bis es mitten im freien Streifen zwischen oben und der Karte steht.
   Die Kanten kommen aus dem DOM: Unterkante der oberen Leiste und der sichtbaren Meldungen, Oberkante der Karte. */
function holeInsBild(g, blatt) {
  if (!kamera.breite) return;
  const hoehe = kamera.hoehe / kamera.dpr, breite = kamera.breite / kamera.dpr;
  const m = gebaeudeMitte(g);
  const s = weltZuSchirm(m.x, m.y);
  const { oben, unten } = freierStreifen(blatt, hoehe);
  const rand = Math.min(40, (unten - oben) / 4);
  if (s.y > oben + rand && s.y < unten - rand && s.x > breite * 0.2 && s.x < breite * 0.8) return;
  const zielY = (oben + unten) / 2;
  const nachX = m.x, nachY = m.y - (zielY - hoehe / 2) * kamera.dpr / kamera.zoom;
  const vonX = kamera.x, vonY = kamera.y;
  if (BEWEGUNG_AUS) { kamera.x = nachX; kamera.y = nachY; return; }
  const start = performance.now(), dauer = 180;
  const schritt = jetzt => {
    const t = Math.min(1, (jetzt - start) / dauer), w = t * (2 - t);
    kamera.x = vonX + (nachX - vonX) * w;
    kamera.y = vonY + (nachY - vonY) * w;
    if (t < 1) requestAnimationFrame(schritt);
  };
  requestAnimationFrame(schritt);
}

/* Freier Streifen der Welt (CSS-Pixel von oben): unter der oberen Leiste und den sichtbaren Meldungen,
   über der Gebäudekarte. */
function freierStreifen(blatt, hoehe) {
  const hud = blatt.parentElement;
  let oben = 0;
  for (const e of hud ? hud.querySelectorAll('.oben, .meldung') : []) {
    if (!e.getClientRects().length) continue;            // ausgeblendet
    oben = Math.max(oben, e.getBoundingClientRect().bottom);
  }
  const unten = blatt.hidden ? hoehe : Math.min(hoehe, blatt.getBoundingClientRect().top);
  oben += 6;
  /* Ist kaum Platz (sehr kleiner Bildschirm), zählen die Meldungen nicht – sie verschwinden ohnehin gleich */
  if (unten - oben < 80 && hud) {
    const leiste = hud.querySelector('.oben');
    oben = (leiste ? leiste.getBoundingClientRect().bottom : 0) + 6;
  }
  return { oben, unten };
}


/* Was die Karte grundlegend ändert: dann wird sie neu gebaut. */
function signatur(z, g) {
  const def = GEBAEUDE[g.typ];
  let phase = '';
  if (def && def.feld && g.status === 'aktiv') phase = feldZustand(z, g).phase;
  return [g.id, g.status, g.stufe, z.forum.stufe, phase, g.rezept || 0].join('|');
}

/* Gesamtdauer des laufenden Baus, Umzugs oder Ausbaus (für den Fortschrittsbalken). */
function gesamtDauer(z, g, def) {
  if (g.status === 'bau') return def.bauzeit || 0;
  if (g.status === 'ausbau') {
    if (g.typ === 'forum') return FORUM[z.forum.stufe]?.bauzeit || 0;
    return def.stufen?.[(g.stufe || 1) - 1]?.bauzeit || 0;
  }
  if (g.status === 'umzug') {
    if (def.gruppe === 'deko') return REGELN.umzugDekoTakte;
    if (def.mauer || def.gruppe === 'verteidigung') return REGELN.umzugMauerTakte;
    return REGELN.umzugTakte;
  }
  return 0;
}

/* Ein Satz dazu, was die nächste Ausbaustufe bringt (Felder der Stufen: daten/gebaeude.js). */
function ausbauNutzen(def, stufe) {
  const n = def.stufen && def.stufen[stufe - 1];
  if (!n) return '';
  const proz = f => Math.round((f - 1) * 100);
  if (n.lager) return 'Platz je Ware ' + stufenWert(def, stufe, 'lager') + ' → ' + n.lager;
  if (n.vergnuegen) return 'Vergnügen ' + (stufenWert(def, stufe, 'vergnuegen') || def.vergnuegen).wert + ' → ' + n.vergnuegen.wert + ', reicht weiter';
  if (n.soldatenAnteil) return 'Soldaten bis ' + Math.round(n.soldatenAnteil * 100) + ' % der Einwohner, Ausbildung ' + proz(n.ausbildungTempo || 1) + ' % schneller';
  if (n.sicherheit) return 'Sicherheit ' + stufenWert(def, stufe, 'sicherheit') + ' → ' + n.sicherheit + ', schützt weiter';
  if (n.tempo) return 'arbeitet ' + proz(n.tempo) + ' % schneller als Stufe 1';
  return '';
}

/* Wie viele fertige Häuser liegen im Umkreis eines Vergnügungsbaus? */
function reichweite(z, g, def) {
  const m = gebaeudeMitte(g), r = (stufenWert(def, g.stufe || 1, 'vergnuegen') || def.vergnuegen).radius * 32;
  let zahl = 0, von = 0;
  for (const h of z.gebaeude) {
    if (!GEBAEUDE[h.typ]?.wohnplaetze || h.status === 'bau') continue;
    von++;
    const hm = gebaeudeMitte(h);
    if ((hm.x - m.x) ** 2 + (hm.y - m.y) ** 2 <= r * r) zahl++;
  }
  return { zahl, von };
}

/* „Gesät wird im Frühling und Sommer …“ aus den Daten des Feldes. */
function saatZeitText(def) {
  const namen = def.feld.saeenIn.map(j => text('jahreszeit.' + j));
  const liste = namen.length > 1 ? namen.slice(0, -1).join(', ') + ' und ' + namen[namen.length - 1] : namen.join('');
  return text('karte.saatzeit', { zeiten: liste });
}


/** Was ein Haus am Tag an Miete bringt, in einem Satz (aus dorf/miete.js mieteVon). */
export function mieteSatz(m) {
  if (!m.bewohner) return text('karte.miete-leer');
  if (!(m.laune > 0)) return text('karte.miete-unzufrieden');
  const n = Math.round(m.muenzen * 10) / 10;
  return text(n === 1 ? 'karte.miete-1' : 'karte.miete', { zahl: String(n).replace('.', ',') });
}
