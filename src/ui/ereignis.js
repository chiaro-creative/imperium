/* Dorf-Ereignisse in der Bedienung (KONZEPT 14.4): die Karte mit zwei Wahlen (Fenster 'ereignis') und der Eintrag
   links im Seitenfeld unter dem Senats-Ziel. Die Figur im Dorf zeichnet grafik/ereignis-figur.js, Tipper auf sie
   wertet ui/eingabe.js aus. Logik: dorf/ereignisse.js · Texte: texte/ereignisse.js · Stil: ui/ereignis.css

   Zum Prüfen:
     ?pruef&szene=voll&ereignis=<schluessel>     das Ereignis erscheint sofort, die Karte ist offen
     … &ereigniszu                               nur die Figur und der Eintrag, Karte zu
     window.spiel.ereignis.{ starte(s), oeffne(), waehle(nr), nein(), offen(), moegliche(), liste(), bald() } */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { EREIGNISSE } from '../daten/ereignisse.js';
import { ereignisHaken, stand, starte, waehle, lehneAb, offenesEreignis, moegliche } from '../dorf/ereignisse.js';
import { zeichneBildnis } from '../grafik/ereignis-figur.js';
import { ui, setzeUi } from './uizustand.js';
import { zeige, begrenze } from './kamera.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, setzeText, setzeKlasse, setzeVerborgen, PRUEF } from './dom.js';
import { warenText, dauerText, uhrText } from './format.js';
import { melde } from './meldungen.js';
import { tutorialLaeuft } from './tutorial.js';
import { weltschirmOffen } from './weltschirm.js';
import { kampfschirmOffen } from './kampfschirm.js';

if (typeof document !== 'undefined' && document.head && !document.querySelector('link[href$="ereignis.css"]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./ereignis.css', import.meta.url).href;
  document.head.appendChild(l);
}

/* ------------------------------------------------------------------ Texte zu einer Wahl (ohne Browser prüfbar) */

/** Nutzen einer Wahl in Worten: „15 Bretter“, „Sägewerk 60 s früher fertig“, „1 Einwohner zieht ein“, „+5 Zufriedenheit für einen Tag“. */
export function nutzenText(w) {
  const teile = [];
  const waren = warenText(w.waren);
  if (waren) teile.push(waren);
  if (w.bau) {
    const ziel = w.bauZiel || null;
    const zeit = dauerText(w.bau);
    teile.push(ziel && GEBAEUDE[ziel.typ] ? text('ereignis.nutzen-bau', { name: GEBAEUDE[ziel.typ].name, zeit }) : text('ereignis.nutzen-bau-allgemein', { zeit }));
  }
  if (w.zuzug) teile.push(text('ereignis.nutzen-zuzug'));
  if (w.freude) teile.push(text('ereignis.nutzen-freude', { punkte: w.freude.punkte, dauer: dauerText(w.freude.takte) }));
  return teile.join(', ');
}

/** Preis einer Wahl: „10 Münzen“ oder „kostet nichts“. */
export function preisText(w) { return warenText(w.kosten) || text('ereignis.preis-nichts'); }

/** Die Zeile auf dem Knopf: „10 Münzen → 15 Bretter“. */
export function preisNutzen(w) { return text('ereignis.pfeil', { preis: preisText(w), nutzen: nutzenText(w) }); }

/** Warum eine Wahl gerade nicht geht, in einem Satz (oder ''). */
export function wahlGrund(w) {
  if (!w || w.ok !== false) return '';
  if (w.grund === 'fehlt') return text('ereignis.grund.fehlt', { waren: warenText(w.fehlt) });
  if (w.grund === 'lager-voll') return text('ereignis.grund.lager-voll', { ware: WAREN[w.ware]?.name || w.ware });
  return text('ereignis.grund.' + w.grund);
}

/* ------------------------------------------------------------------ Die Karte (Fenster 'ereignis') */

export const EREIGNIS_FENSTER = {
  titel: () => { const o = spiel.z && offenesEreignis(spiel.z); return o ? text('ereignis.' + o.schluessel + '.titel') : text('ereignis.eintrag-kopf'); },
  symbol: 'einwohner',
  klasse: 'ereignis',
  baue(inhalt, z, rahmen) {
    const oben = el('div', 'ereignis-oben');
    const bild = el('canvas', 'ereignis-bild');
    bild.setAttribute('aria-hidden', 'true');
    const satz = el('p', 'ereignis-text');
    oben.append(bild, satz);
    const reihe = el('div', 'ereignis-wahlen');
    const knoepfe = [0, 1].map(i => {
      const b = knopf('ereignis-wahl', '', null, () => tippeWahl(i));
      b.querySelector('.knopf-text').remove();
      const titel = el('span', 'ereignis-wahl-titel');
      const zeile = el('span', 'ereignis-wahl-preis');
      const grund = el('span', 'ereignis-wahl-grund');
      b.append(titel, zeile, grund);
      reihe.appendChild(b);
      return { b, titel, zeile, grund, nr: null, ok: false, w: null };
    });
    const fuss = el('div', 'ereignis-fuss');
    const neinKnopf = knopf('ereignis-nein', text('ereignis.nein'), null, () => {
      const wer = schluessel, r = lehneAb(spiel.z);
      if (r.ok && wer) melde(text('ereignis.' + wer + '.nein'), 'info', { symbol: 'einwohner', schluessel: 'ereignis-nein' });
      setzeUi({ menue: null });
    });
    const bleibt = el('span', 'ereignis-bleibt');
    fuss.append(neinKnopf, bleibt);
    inhalt.append(oben, reihe, fuss);

    let schluessel = null, uhr = 0;
    function tippeWahl(i) {
      const k = knoepfe[i];
      if (k.nr == null) return;
      if (!k.ok) { melde(wahlGrund(k.w), 'info', { schluessel: 'ereignis-grund' }); k.b.classList.remove('wackel'); void k.b.offsetWidth; k.b.classList.add('wackel'); return; }
      const titel = text('ereignis.' + schluessel + '.titel');
      const nutzen = nutzenText(k.w);
      const r = waehle(spiel.z, k.nr);
      if (!r.ok) { melde(wahlGrund({ ok: false, ...r }), 'schlecht'); return; }
      melde(text('ereignis.meldung-erledigt', { titel, nutzen }), 'gut', { symbol: 'ok', schluessel: 'ereignis-erledigt' });
      setzeUi({ menue: null });
    }

    function aktualisiere(z) {
      const o = offenesEreignis(z);
      if (!o) { setzeText(satz, text('ereignis.vorbei')); setzeVerborgen(reihe, true); setzeVerborgen(neinKnopf, true); setzeText(bleibt, ''); return; }
      if (o.schluessel !== schluessel) {
        schluessel = o.schluessel;
        rahmen.setzeTitel(text('ereignis.' + schluessel + '.titel'));
        setzeText(satz, text('ereignis.' + schluessel + '.text'));
      }
      /* Das Bildnis winkt mit (langsam: viermal je Sekunde neu malen reicht) */
      const t = (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
      if (++uhr % 2 === 1 || !bild.width) zeichneBildnis(bild, schluessel, t, Math.max(2, Math.round(2 * (devicePixelRatio || 1))));   // 2 Punkte je Weltpixel, scharf
      o.wahlen.forEach((w, i) => {
        const k = knoepfe[i];
        if (!k) return;
        k.nr = w.nr; k.ok = !!w.ok; k.w = w;
        setzeText(k.titel, text('ereignis.' + schluessel + '.wahl' + w.nr));
        setzeText(k.zeile, preisNutzen(w));
        setzeText(k.grund, wahlGrund(w));
        setzeVerborgen(k.grund, !!w.ok);
        setzeKlasse(k.b, 'aus', !w.ok);
        k.b.setAttribute('aria-disabled', String(!w.ok));
        k.b.setAttribute('aria-label', text('ereignis.' + schluessel + '.wahl' + w.nr) + ': ' + preisNutzen(w) + (w.ok ? '' : '. ' + wahlGrund(w)));
      });
      setzeVerborgen(reihe, false); setzeVerborgen(neinKnopf, false);
      setzeText(bleibt, text('ereignis.bleibt', { zeit: uhrText(o.rest) }));
    }
    aktualisiere(z);
    return { aktualisiere };
  }
};

/* ------------------------------------------------------------------ Eintrag links und Start */

/** Einmal beim Start der Bedienung (hud.js), nach den Leisten. wurzel = .hud */
export function starteEreignisAnzeige(wurzel) {
  /* Die Logik wartet, solange Weltkarte, Kampfbild oder ein Kapitel des Tutorials offen ist */
  ereignisHaken.warten = () => weltschirmOffen() || kampfschirmOffen() || tutorialLaeuft();

  const seite = wurzel.querySelector('.seite-links') || wurzel;
  const eintrag = el('button', 'ereignis-eintrag');
  eintrag.type = 'button';
  const bildchen = symbolBild('einwohner', 16);
  const spalte = el('span', 'ereignis-eintrag-spalte');
  const kopf = el('span', 'ereignis-eintrag-kopf', text('ereignis.eintrag-kopf'));
  const titel = el('span', 'ereignis-eintrag-titel');
  const zeit = el('span', 'ereignis-eintrag-zeit');
  spalte.append(kopf, titel, zeit);
  eintrag.append(bildchen, spalte);
  eintrag.hidden = true;
  eintrag.addEventListener('click', e => { e.stopPropagation(); oeffne(true); });
  seite.appendChild(eintrag);

  function aktualisiere() {
    const z = spiel.z;
    let o = null;
    try { o = z ? offenesEreignis(z) : null; } catch (f) { console.error(f); }
    setzeVerborgen(eintrag, !o);
    if (!o) return;
    const t = text('ereignis.' + o.schluessel + '.titel');
    setzeText(titel, t);
    setzeText(zeit, text('ereignis.eintrag-zeit', { zeit: uhrText(o.rest) }));
    eintrag.setAttribute('aria-label', text('ereignis.eintrag-aria', { titel: t }));
  }
  setInterval(() => { if (!document.hidden) aktualisiere(); }, 250);
  aktualisiere();

  bus.an('dorf-ereignis-neu', ({ schluessel }) => {
    melde(text('ereignis.meldung-neu', { titel: text('ereignis.' + schluessel + '.titel') }), 'info', { symbol: 'einwohner', schluessel: 'ereignis-neu' });
    aktualisiere();
  });
  /* Geht die Figur, während ihre Karte offen ist: Karte zu */
  bus.an('dorf-ereignis-vorbei', () => { if (ui.menue === 'ereignis') setzeUi({ menue: null }); aktualisiere(); });

  /* Für Tester (window.spiel aus main.js) */
  if (typeof window !== 'undefined' && window.spiel) {
    window.spiel.ereignis = {
      starte: s => { const r = starte(spiel.z, s, { erzwinge: true }); aktualisiere(); return r.ok ? JSON.parse(JSON.stringify(r.offen)) : r; },
      oeffne: () => oeffne(true),
      waehle: nr => waehle(spiel.z, nr),
      nein: () => lehneAb(spiel.z),
      offen: () => JSON.parse(JSON.stringify(offenesEreignis(spiel.z), (k, v) => (k === 'def' || k === 'bauZiel' ? undefined : v))),
      moegliche: () => moegliche(spiel.z),
      liste: () => EREIGNISSE.map(d => d.schluessel),
      bald: (takte = 1) => { const e = stand(spiel.z); e.naechstIn = takte; return e.naechstIn; },
      stand: () => JSON.parse(JSON.stringify(stand(spiel.z)))
    };
  }

  /* ?pruef&ereignis=<schluessel>: sofort zeigen */
  const param = new URLSearchParams(location.search);
  if (PRUEF && param.get('ereignis')) {
    setTimeout(() => {
      const r = starte(spiel.z, param.get('ereignis'), { erzwinge: true });
      if (!r.ok) { console.error('Ereignis unbekannt: ' + param.get('ereignis')); return; }
      zeigeFigur();
      aktualisiere();
      if (!param.has('ereigniszu')) setzeUi({ menue: 'ereignis', auswahl: null });
    }, 0);
  }
}

/* Kamera auf die Figur (etwas tiefer, damit sie über der Mitte steht). */
function zeigeFigur() {
  const o = spiel.z && spiel.z.ereignisse && spiel.z.ereignisse.offen;
  if (!o) return;
  zeige(o.ort.x, o.ort.y - 24);
  begrenze(spiel.z);
}

/** Öffnet die Karte des offenen Ereignisses (vom Eintrag links: die Kamera zeigt dabei auf die Figur). */
export function oeffne(mitKamera = false) {
  if (!spiel.z || !offenesEreignis(spiel.z)) return false;
  if (mitKamera) zeigeFigur();
  setzeUi({ menue: 'ereignis', auswahl: null, info: false });
  return true;
}

