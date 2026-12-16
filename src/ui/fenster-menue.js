/* Fenster „Menü“ (Spielstand sichern und laden, Neues Spiel, Hilfe), „So geht es“, die Begrüßung beim ersten
   Start und das Fenster nach einem Forum-Ausbau.

   Sichern geht auf dem iPhone ohne Server: Text in die Zwischenablage, Datei über den Teilen-Dialog
   (wenn es ihn gibt), sonst als Datei-Download. Laden über Einfügen des Textes oder Wahl einer Datei. */

import { spiel, setzeZustand } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { KACHEL } from '../kern/konstanten.js';
import { neuerZustand } from '../kern/zustand.js';
import { exportiereText, ladeText as leseText, loesche } from '../kern/speicher.js';
import { gebaeudeMitte } from '../kern/raster.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { hauptketten } from '../daten/ketten.js';
import { FORUM } from '../daten/forum.js';
import { koepfeJeFeld } from '../daten/stufen.js';
import { VOLK } from '../daten/volk.js';
import { REGELN } from '../daten/regeln.js';
import { WELT } from '../daten/welt.js';
import { DIPLOMATIE, RIVALE } from '../daten/diplomatie.js';
import { ZEIT } from '../daten/zeit.js';
import { EINHEITEN, EINHEITEN_IDS, leuteJe } from '../daten/einheiten.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { warenNamenText } from './format.js';
import { gegenText, EINHEIT_SYMBOL } from './fenster-kaserne.js';
import { aufstiegInhalt, forumSpanne } from './hinweise.js';
import { hatText } from '../texte.js';
import { RODUNG } from '../daten/rodung.js';
import { rodungsKosten } from '../dorf/rodung.js';
import { zeige } from './kamera.js';
import { setzeUi } from './uizustand.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, gebaeudeBildEl } from './dom.js';
import { melde, leereMeldungen } from './meldungen.js';
import { rueckfrage } from './fenster.js';
import { spieleVorgeschichte } from '../intro/intro.js';
import { tonStand, setzeTon } from '../ton/ton.js';
import { schalteEntwickler } from './entwickler.js';
import { sicherungAbschnitt } from './uebernahme.js';          // der alte Stand als Text (KONZEPT 15.4)
import { VETERANEN } from '../dorf/veteranen.js';
import { EREIGNIS_REGELN } from '../daten/ereignisse.js';
import { ABWESENHEIT } from '../kern/abwesenheit.js';
import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';   // Hilfe „Jahreszeiten“ (KONZEPT 14.8)

/* ------------------------------------------------------------------ Menü */

export const MENUE_FENSTER = {
  titel: () => text('fenster.menue'),
  symbol: 'menue',
  gross: true,
  baue(inhalt) {
    const hilfe = el('div', 'knopf-reihe');
    hilfe.append(
      knopf('', text('knopf.hilfe'), 'hilfe', () => setzeUi({ menue: 'hilfe' })),
      knopf('', text('knopf.geschichte'), 'auftraege', () => spieleVorgeschichte())
    );
    /* Drei Aufstellungen des Dorfs speichern und laden (fenster-aufstellung.js) */
    hilfe.append(knopf('', text('aufstellung.titel'), 'versetzen', () => setzeUi({ menue: 'aufstellung' })));
    hilfe.append(knopf('', text('chronik.titel'), 'auftraege', () => setzeUi({ menue: 'chronik' })));      // KONZEPT 14.6

    /* Ton: Musik und Geräusche getrennt an und aus (ton/ton.js, gemerkt je Gerät) */
    const tonTeil = el('section', 'abschnitt');
    tonTeil.append(el('h3', 'abschnitt-titel', text('ton.titel')), el('p', 'abschnitt-text', text('ton.hinweis')));
    const tonReihe = el('div', 'knopf-reihe');
    const schalter = (feld, an, aus, symbol) => {
      const b = knopf('', '', symbol, () => { setzeTon({ [feld]: !tonStand[feld] }); zeige(); });
      const zeige = () => { b.querySelector('.knopf-text').textContent = text(tonStand[feld] ? an : aus); b.classList.toggle('gedrueckt', !tonStand[feld]); b.setAttribute('aria-pressed', String(tonStand[feld])); };
      zeige();
      return b;
    };
    tonReihe.append(schalter('musik', 'ton.musik-an', 'ton.musik-aus', 'zufrieden'), schalter('effekte', 'ton.effekte-an', 'ton.effekte-aus', 'hilfe'));
    tonTeil.appendChild(tonReihe);

    /* Sichern */
    const sichern = el('section', 'abschnitt');
    sichern.append(el('h3', 'abschnitt-titel', text('spielstand.sichern')), el('p', 'abschnitt-text', text('spielstand.sichern-text')));
    const code = el('textarea', 'spielstand-text');
    code.readOnly = true;
    code.hidden = true;
    code.rows = 3;
    const reihe1 = el('div', 'knopf-reihe');
    reihe1.append(
      knopf('', text('spielstand.kopieren'), 'auftraege', () => kopiere(code)),
      knopf('', text('spielstand.teilen'), 'lager', () => teile())
    );
    sichern.append(reihe1, code);

    /* Laden */
    const laden = el('section', 'abschnitt');
    laden.append(el('h3', 'abschnitt-titel', text('spielstand.laden')), el('p', 'abschnitt-text', text('spielstand.laden-text')));
    const eingabe = el('textarea', 'spielstand-text');
    eingabe.rows = 3;
    eingabe.placeholder = text('spielstand.einfuegen');
    eingabe.spellcheck = false;
    eingabe.autocapitalize = 'off';
    const datei = el('input');
    datei.type = 'file';
    datei.accept = '.txt,text/plain';
    datei.hidden = true;
    datei.addEventListener('change', async () => {
      const f = datei.files && datei.files[0];
      datei.value = '';
      if (!f) return;
      try { await ladeText(await f.text()); } catch { melde(text('meldung.laden-fehler'), 'schlecht'); }
    });
    const reihe2 = el('div', 'knopf-reihe');
    reihe2.append(
      knopf('', text('spielstand.laden-knopf'), 'ok', () => ladeText(eingabe.value)),
      knopf('', text('spielstand.datei'), 'lager', () => datei.click())
    );
    laden.append(eingabe, reihe2, datei);

    /* Neues Spiel */
    const neu = el('section', 'abschnitt');
    neu.append(el('h3', 'abschnitt-titel', text('spielstand.neu')), el('p', 'abschnitt-text', text('spielstand.neu-text')));
    const reihe3 = el('div', 'knopf-reihe');
    reihe3.appendChild(knopf('knopf-gefahr', text('spielstand.neu'), 'abriss', () => neuesSpiel()));
    neu.appendChild(reihe3);

    /* Fünfmal schnell auf die Fußzeile tippen: Entwicklerwerkzeug an/aus */
    const fuss = el('p', 'fenster-fuss', 'Imperium');
    let tipps = [];
    fuss.style.pointerEvents = 'auto';
    fuss.addEventListener('click', () => {
      const jetzt = Date.now();
      tipps = tipps.filter(t => jetzt - t < 2500).concat(jetzt);
      if (tipps.length >= 5) { tipps = []; schalteEntwickler(); }
    });
    inhalt.append(hilfe, tonTeil, sichern, laden, sicherungAbschnitt({ kopiere, teile }), neu, fuss);
    return { aktualisiere() {} };
  }
};

async function kopiere(code, t = exportiereText(spiel.z)) {
  try {
    await navigator.clipboard.writeText(t);
    melde(text('meldung.kopiert'), 'gut', { symbol: 'ok' });
    code.hidden = true;
  } catch {
    /* Rückfall: Text zeigen und markieren, damit man ihn selbst kopieren kann */
    code.value = t;
    code.hidden = false;
    code.focus();
    code.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    melde(text(ok ? 'meldung.kopiert' : 'meldung.kopieren-fehler'), ok ? 'gut' : 'info');
  }
}

async function teile(t = exportiereText(spiel.z), dateiname = null) {
  const d = new Date();
  const datum = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const name = dateiname || text('spielstand.dateiname', { datum });
  let datei = null;
  try { datei = new File([t], name, { type: 'text/plain' }); } catch { datei = null; }
  if (datei && navigator.canShare && navigator.canShare({ files: [datei] })) {
    try { await navigator.share({ files: [datei], title: 'Imperium' }); return; }
    catch (f) { if (f && f.name === 'AbortError') return; /* sonst: herunterladen */ }
  }
  const url = URL.createObjectURL(new Blob([t], { type: 'text/plain' }));
  const a = el('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  melde(text('meldung.datei-fertig'), 'gut', { symbol: 'ok' });
}

async function ladeText(t) {
  const z = await leseText(t);               // ein alter Stand wird dabei gesichert und übernommen
  if (!z) { melde(text('meldung.laden-fehler'), 'schlecht'); return; }
  const ja = await rueckfrage({ frage: text('spielstand.laden'), erklaerung: text('spielstand.laden-frage'), ja: text('spielstand.laden-ja'), nein: text('knopf.abbrechen') });
  if (!ja) return;
  uebernimm(z);
  melde(text('meldung.geladen'), 'gut', { symbol: 'ok' });
}

async function neuesSpiel() {
  const ja = await rueckfrage({ frage: text('spielstand.neu') + '?', erklaerung: text('spielstand.neu-frage'), ja: text('spielstand.neu-ja'), nein: text('knopf.abbrechen') });
  if (!ja) return;
  await loesche();
  uebernimm(neuerZustand(Math.floor(Math.random() * 2147483647)));
  melde(text('meldung.neues-spiel'), 'info');
}

/* Setzt einen anderen Zustand ein, räumt die Bedienung auf, speichert und zeigt das Forum. */
function uebernimm(z) {
  leereMeldungen();
  setzeUi({ menue: null, auswahl: null, modus: 'normal', bauTyp: null, versetzeId: null, vorschau: null, pause: false });
  setzeZustand(z);
  bus.melde('speichern');
  const forum = z.gebaeude.find(g => g.typ === 'forum');
  if (forum) { const m = gebaeudeMitte(forum); zeige(m.x, m.y + 2 * KACHEL); }
}

/* ------------------------------------------------------------------ So geht es */

/* Themen der Hilfe, zum Aufklappen (ein Thema offen). Zahlen kommen aus den Daten (werte), Zusätze (mehr) sind
   Listen aus den Daten. ab = Forum-Stufe, ab der das Thema zählt (steht klein dabei). */
const AB4 = 4;
const HILFE = [
  { gruppe: 'anfang', themen: [
    { id: 'ziel', sym: 'weltkarte', werte: () => ({ bogen: GEBAEUDE.triumphbogen?.abForum ?? 8 }) },
    { id: 'ketten', sym: 'hammer', mehr: () => kettenListe(AB4 - 1, k => k.glieder.every(g => (GEBAEUDE[g.typ].abForum || 1) < AB4)) },
    { id: 'arbeit', sym: 'hammer' },
    { id: 'felder', sym: 'saeen', werte: () => ({ koepfe: koepfeJeFeld() }) },
    { id: 'zufriedenheit', sym: 'zufrieden', werte: () => ({ zuzug: VOLK.zuzug.ab, langsam: REGELN.unzufriedenAb }) },
    { id: 'uebersicht', sym: 'uebersicht' },                  // KONZEPT 15.2
    { id: 'umstellen', sym: 'versetzen' },
    { id: 'forum', sym: 'ausbau' },
    { id: 'muenzen', sym: 'muenzen', werte: () => ({ stufe: GEBAEUDE.muenzpraegerei?.abForum ?? 5 }) },
    { id: 'auftraege', sym: 'auftraege' },
    { id: 'ereignisse', sym: 'einwohner', werte: () => ({ von: EREIGNIS_REGELN.abstand[0] / 600, bis: EREIGNIS_REGELN.abstand[1] / 600 }) },   // KONZEPT 14.4
    { id: 'krieg', sym: 'armee' },
    { id: 'zeit', sym: 'zeit', werte: () => ({ minuten: Math.round(ZEIT.tagSekunden / 6) / 10, tage: ZEIT.tageProJahreszeit }) },
    { id: 'jahreszeiten', sym: 'herbst', werte: () => ({ stufe: JAHRESZEITEN_REGELN.fest.abForum, tage: JAHRESZEITEN_REGELN.fest.tage, punkte: JAHRESZEITEN_REGELN.fest.zufriedenheit }) },   // KONZEPT 14.8
    { id: 'schlafen', sym: 'schlafen' },
    { id: 'abwesenheit', sym: 'zeit', werte: () => ({ ab: ABWESENHEIT.abSekunden / 60, hoechst: ABWESENHEIT.hoechstSekunden / 3600,
      spiel: Math.round(ABWESENHEIT.hoechstSekunden * ABWESENHEIT.anteil / 60) }) },     // Während du weg warst (KONZEPT 14.7)

    { id: 'kamera', sym: 'versetzen' }
  ] },
  { gruppe: 'spaeter', themen: [
    { id: 'ketten4', sym: 'hammer', ab: AB4, werte: () => ({ stufe: AB4 }), mehr: () => kettenListe(AB4, k => k.glieder.some(g => (GEBAEUDE[g.typ].abForum || 1) >= AB4)) },
    { id: 'wahl', sym: 'schafe', ab: AB4, werte: () => ({ namen: warenNamenListe(Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].wahl).map(t => GEBAEUDE[t].name)) }) },
    { id: 'werkzeug', sym: 'werkzeug', ab: AB4, werte: () => ({ prozent: Math.round(REGELN.werkzeugBonus * 100), tage: Math.round(REGELN.werkzeugTakte / TAKTE_PRO_TAG * 10) / 10 }) },
    { id: 'luxus', sym: 'kaese', ab: WAREN[VOLK.luxus.waren[0]]?.ab ?? AB4, werte: () => ({ waren: warenNamenText(VOLK.luxus.waren), max: VOLK.luxus.hoechstens }), mehr: () => warenReihe(VOLK.luxus.waren) },
    { id: 'hafen', sym: 'fisch', ab: GEBAEUDE.hafen?.abForum ?? AB4 },
    { id: 'rodung', sym: 'holz', ab: RODUNG.abForum, werte: () => ({ stufe: RODUNG.abForum, muenzen: rodungsKosten(1).muenzen, werkzeug: rodungsKosten(1).werkzeug }) },
    { id: 'handel', sym: 'muenzen', ab: GEBAEUDE.marktplatz?.abForum ?? 2 },
    { id: 'einheiten', sym: 'armee', ab: 2, mehr: () => einheitenListe() },
    { id: 'spaeher', sym: 'weltkarte', ab: WELT.feldzug.abForum, werte: () => ({ tage: WELT.spaeher.sichtTage,
      schwach: Math.round((1 - WELT.gruppen.seiteSchwach) * 100), stark: Math.round((WELT.gruppen.seiteStark - 1) * 100) }) },
    { id: 'gruppen', sym: 'schilde', ab: WELT.feldzug.abForum, werte: () => ({ front: Math.round(WELT.gruppen.zweiFronten * 100),
      mindest: WELT.gruppen.frontMindestLeute, runde: WELT.feldzug.reserveSelbstNach }), mehr: () => el('p', 'abschnitt-text', text('hilfe.formationen')) },
    { id: 'stadtkampf', sym: 'armee', ab: 1 },
    { id: 'ueberfall', sym: 'sicherheit', ab: 1, werte: () => ({ tage: WELT.ueberfall.schadenTakte / TAKTE_PRO_TAG, hoechstens: Math.round(WELT.ueberfall.pluenderHoechstens * 100) }) },
    { id: 'veteranen', sym: 'armee', ab: 2, werte: () => ({ erfahren: VETERANEN.erfahrenAb, veteran: VETERANEN.veteranAb,
      pErfahren: Math.round(VETERANEN.erfahrenBonus * 100), pVeteran: Math.round(VETERANEN.veteranBonus * 100) }) },
    { id: 'diplomatie', sym: 'weltkarte', ab: DIPLOMATIE.abForum, werte: () => ({ verfall: DIPLOMATIE.verfallJeTag,
      nachbarn: DIPLOMATIE.nachbarnNoetig, frieden: DIPLOMATIE.friedenAb }) },
    { id: 'rivale', sym: 'armee', ab: 1, werte: () => ({ abstand: RIVALE.abstandTage }) }
  ] }
];

/* „Weide, Mine und Schmied“ */
function warenNamenListe(namen) {
  return namen.length <= 1 ? namen.join('') : namen.slice(0, -1).join(', ') + ' und ' + namen[namen.length - 1];
}

/* Waren als Bild mit Namen in einer Reihe */
function warenReihe(waren) {
  const reihe = el('div', 'kette-reihe');
  for (const w of waren) { const s = el('span', 'kette-ziel'); s.append(symbolBild(w, 16), el('span', '', WAREN[w]?.name || w)); reihe.appendChild(s); }
  return reihe;
}

/* Alle Einheiten aus den Daten: Bild, Name, ab welcher Forum-Stufe, wogegen stark und schwach. */
function einheitenListe() {
  const liste = el('div', 'hilfe-einheiten');
  for (const id of EINHEITEN_IDS) {
    const e = EINHEITEN[id];
    const zeile = el('div', 'hilfe-einheit');
    const spalte = el('div', 'spalte');
    spalte.appendChild(el('span', 'hilfe-einheit-name', text('hilfe.einheit-zeile', { name: e.name, ab: text('hilfe.ab-forum', { stufe: e.abForum }) })
      + (leuteJe(id) > 1 ? ' · ' + text('hilfe.einheit-leute', { zahl: leuteJe(id) }) : '')));
    const satz = e.mauerBrecher ? text('hilfe.einheit-ramm', { zahl: e.mauerBrecher }) : gegenText(id);
    if (satz) spalte.appendChild(el('span', 'hilfe-einheit-satz', satz));
    zeile.append(symbolBild(EINHEIT_SYMBOL[id] || 'armee', 24), spalte);
    liste.appendChild(zeile);
  }
  liste.appendChild(el('p', 'abschnitt-text', text('hilfe.grenze')));
  return liste;
}

/* Alle Warenketten, aus den Rezepten abgeleitet: Betrieb → Betrieb → fertiges Gut. Was ein Betrieb nebenher
   braucht (Holz in der Bäckerei), steht als kleines „+ Bild“ hinter seinem Namen. filter wählt Ketten aus.
   ab = so viel zeigt das Thema mindestens; was erst nach der eigenen Forum-Stufe kommt, wächst dann dazu. */
function kettenListe(ab, filter = () => true) {
  const liste = el('div', 'ketten');
  for (const k of hauptketten(Math.max(ab, spiel.z?.forum.stufe || 1)).filter(filter)) {
    const reihe = el('div', 'kette-reihe');
    for (const g of k.glieder) {
      const glied = el('span', 'kette-glied', GEBAEUDE[g.typ].name);
      for (const w of g.dazu) {
        glied.appendChild(el('span', 'kette-dazu', '+'));
        const bild = symbolBild(w, 16);
        bild.title = WAREN[w]?.name || w;
        glied.appendChild(bild);
      }
      reihe.append(glied, el('span', 'pfeil', '→'));
    }
    const ziel = el('span', 'kette-ziel');
    ziel.append(symbolBild(k.ware, 16), el('span', '', WAREN[k.ware]?.name || k.ware));
    reihe.appendChild(ziel);
    liste.appendChild(reihe);
  }
  return liste;
}

export const HILFE_FENSTER = {
  titel: () => text('fenster.hilfe'),
  symbol: 'hilfe',
  gross: true,
  baue(inhalt) {
    /* Ein Thema je Zeile; Antippen klappt es auf (und das vorige zu). Der Inhalt entsteht erst beim Aufklappen. */
    const alle = [];
    for (const { gruppe, themen } of HILFE) {
      inhalt.appendChild(el('h3', 'hilfe-gruppe', text('hilfe.gruppe-' + gruppe)));
      for (const t of themen) {
        const thema = el('details', 'hilfe-thema');
        thema.dataset.thema = t.id;
        const kopf = el('summary', 'hilfe-kopf');
        kopf.append(symbolBild(t.sym, 32), el('span', 'hilfe-titel', text('hilfe.' + t.id + '-titel')));
        if (t.ab > 1) kopf.appendChild(el('span', 'hilfe-ab', text('hilfe.ab-forum', { stufe: t.ab })));
        const koerper = el('div', 'hilfe-koerper');
        thema.append(kopf, koerper);
        thema.addEventListener('toggle', () => {
          if (!thema.open) return;
          for (const d of alle) if (d !== thema && d.open) d.open = false;
          if (!koerper.firstChild) {
            koerper.appendChild(el('p', 'abschnitt-text', text('hilfe.' + t.id, t.werte ? t.werte() : {})));
            if (t.mehr) koerper.appendChild(t.mehr());
          }
        });
        alle.push(thema);
        inhalt.appendChild(thema);
      }
    }
    return { aktualisiere() {} };
  }
};

/** Klappt ein Thema der Hilfe auf (zum Prüfen und für Verweise): oeffneHilfeThema('hafen'). */
export function oeffneHilfeThema(id) {
  const d = document.querySelector('.hilfe-thema[data-thema="' + id + '"]');
  if (d) { d.open = true; d.scrollIntoView?.({ block: 'nearest' }); }
  return !!d;
}

/* ------------------------------------------------------------------ Begrüßung */

/* Merker im Spielstand (z.statistik ist frei für Zähler, jedes Team unter eigenem Schlüssel). */
export function bedienStand(z) {
  if (!z.statistik) z.statistik = {};
  if (!z.statistik.bedienung || typeof z.statistik.bedienung !== 'object') z.statistik.bedienung = { begruesst: 0, naechte: 0 };
  return z.statistik.bedienung;
}

export const BEGRUESSUNG_FENSTER = {
  titel: () => text('fenster.begruessung'),
  symbol: 'zufrieden',
  gross: false,
  baue(inhalt) {
    inhalt.append(
      el('p', 'begruessung-text', text('fenster.begruessung-text')),
      el('p', 'begruessung-text', text('fenster.begruessung-senat')),
      el('p', 'begruessung-text begruessung-start', text('fenster.begruessung-start'))
    );
    const reihe = el('div', 'knopf-reihe');
    reihe.append(
      knopf('', text('knopf.hilfe'), 'hilfe', () => { bedienStand(spiel.z).begruesst = 1; setzeUi({ menue: 'hilfe' }); }),
      knopf('knopf-haupt', text('knopf.los'), 'bauen', () => { bedienStand(spiel.z).begruesst = 1; setzeUi({ menue: null }); })
    );
    inhalt.appendChild(reihe);
    return { aktualisiere() {} };
  },
  /* Schließen über ✕ zählt auch als begrüßt */
  beimSchliessen() { bedienStand(spiel.z).begruesst = 1; }
};

/* ------------------------------------------------------------------ Forum ausgebaut */

/* Eine Zeile „Bild · Name · ein Satz“ im Aufstiegs-Fenster */
function aufstiegZeile(zeile) {
  const f = el('div', 'aufstieg-zeile');
  const bild = el('span', 'aufstieg-bild');
  let name;
  if (zeile.art === 'einheit') {
    bild.appendChild(symbolBild(EINHEIT_SYMBOL[zeile.einheit] || 'armee', 32));
    name = EINHEITEN[zeile.einheit]?.name || zeile.einheit;
  } else {
    const def = GEBAEUDE[zeile.typ];
    let stufe = 1;
    if (zeile.art === 'ausbau') stufe = 2 + Math.max(0, (def.stufen || []).findIndex(s => s.abForum === zeile.stufeForum));
    bild.appendChild(gebaeudeBildEl(zeile.typ, stufe, 56, 40));
    name = def.name + (zeile.art === 'ausbau' ? ' · ' + text('aufstieg.stufe', { stufe }) : '');
  }
  const satz = hatText('aufstieg.' + zeile.eintrag) ? text('aufstieg.' + zeile.eintrag) : text('gebaeude.' + zeile.typ);
  const spalte = el('div', 'spalte');
  spalte.append(el('span', 'aufstieg-name', name), el('span', 'aufstieg-satz', satz));
  f.append(bild, spalte);
  return f;
}

export const FORUM_FENSTER = {
  titel: () => {
    const { von, bis } = forumSpanne(spiel.z);
    return von < bis ? text('aufstieg.titel-mehr', { von, bis }) : text('fenster.forum-neu', { stufe: bis });
  },
  symbol: 'ausbau',
  gross: false,
  klasse: 'aufstieg',
  baue(inhalt, z, rahmen) {
    const { von } = forumSpanne(z);
    let bis = 0;
    const fuelle = zz => {
      bis = zz.forum.stufe;
      bedienStand(zz).forumGezeigt = bis;
      inhalt.textContent = '';
      inhalt.appendChild(el('p', 'begruessung-text', text('aufstieg.text')));
      for (let stufe = von; stufe <= bis; stufe++) {
        if (von < bis) inhalt.appendChild(el('h3', 'aufstieg-stufe', text('aufstieg.stufe', { stufe })));
        const { zeilen, ausserdem } = aufstiegInhalt(stufe, EINHEITEN);
        const liste = el('div', 'aufstieg-liste');
        for (const zeile of zeilen) liste.appendChild(aufstiegZeile({ ...zeile, stufeForum: stufe }));
        inhalt.appendChild(liste);
        if (ausserdem.length) inhalt.appendChild(el('p', 'aufstieg-mehr', text('aufstieg.ausserdem', { namen: warenNamenListe(ausserdem.map(t => GEBAEUDE[t].name)) })));
      }
      const reihe = el('div', 'knopf-reihe');
      reihe.append(knopf('knopf-haupt', text('leiste.bauen'), 'bauen', () => setzeUi({ menue: 'bau' })));
      inhalt.appendChild(reihe);
      rahmen?.setzeTitel?.(von < bis ? text('aufstieg.titel-mehr', { von, bis }) : text('fenster.forum-neu', { stufe: bis }));
    };
    fuelle(z);
    /* Kommt noch eine Stufe dazu, während das Fenster offen ist, wächst es mit (Meldung und Fenster passen zusammen) */
    return { aktualisiere(zz) { if (zz.forum.stufe > bis) fuelle(zz); } };
  }
};

