/* Fenster „Menü“ (Spielstand sichern und laden, Neues Spiel, Hilfe), „So geht es“, die Begrüßung beim ersten
   Start und das Fenster nach einem Forum-Ausbau.

   Sichern geht auf dem iPhone ohne Server: Text in die Zwischenablage, Datei über den Teilen-Dialog
   (wenn es ihn gibt), sonst als Datei-Download. Laden über Einfügen des Textes oder Wahl einer Datei. */

import { spiel, setzeZustand } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { KACHEL } from '../kern/konstanten.js';
import { neuerZustand } from '../kern/zustand.js';
import { exportiereText, importiereText, loesche } from '../kern/speicher.js';
import { gebaeudeMitte } from '../kern/raster.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { hauptketten } from '../daten/ketten.js';
import { FORUM } from '../daten/forum.js';
import { zeige } from './kamera.js';
import { setzeUi } from './uizustand.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, gebaeudeBildEl } from './dom.js';
import { melde, leereMeldungen } from './meldungen.js';
import { rueckfrage } from './fenster.js';
import { spieleVorgeschichte } from '../intro/intro.js';
import { tonStand, setzeTon } from '../ton/ton.js';
import { schalteEntwickler } from './entwickler.js';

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
    const fuss = el('p', 'fenster-fuss', 'Imperium · Meilenstein 1');
    let tipps = [];
    fuss.style.pointerEvents = 'auto';
    fuss.addEventListener('click', () => {
      const jetzt = Date.now();
      tipps = tipps.filter(t => jetzt - t < 2500).concat(jetzt);
      if (tipps.length >= 5) { tipps = []; schalteEntwickler(); }
    });
    inhalt.append(hilfe, tonTeil, sichern, laden, neu, fuss);
    return { aktualisiere() {} };
  }
};

async function kopiere(code) {
  const t = exportiereText(spiel.z);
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

async function teile() {
  const t = exportiereText(spiel.z);
  const d = new Date();
  const datum = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const name = text('spielstand.dateiname', { datum });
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
  const z = importiereText(t);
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

const HILFE = [
  ['ziel', 'weltkarte'], ['ketten', 'hammer'], ['muenzen', 'muenzen'], ['krieg', 'armee'],
  ['zeit', 'zeit'], ['schlafen', 'schlafen'], ['felder', 'saeen'], ['arbeit', 'hammer'],
  ['zufriedenheit', 'zufrieden'], ['forum', 'ausbau'], ['auftraege', 'auftraege'], ['kamera', 'versetzen']
];

/* Alle Warenketten, aus den Rezepten abgeleitet: Betrieb → Betrieb → fertiges Gut. Was ein Betrieb nebenher
   braucht (Holz in der Bäckerei), steht als kleines „+ Bild“ hinter seinem Namen. */
function kettenListe() {
  const liste = el('div', 'ketten');
  for (const k of hauptketten()) {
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
    for (const [id, sym] of HILFE) {
      const abschnitt = el('section', 'hilfe');
      abschnitt.appendChild(symbolBild(sym, 32));
      const spalte = el('div', 'spalte');
      spalte.append(el('h3', 'abschnitt-titel', text('hilfe.' + id + '-titel')), el('p', 'abschnitt-text', text('hilfe.' + id)));
      if (id === 'ketten') spalte.appendChild(kettenListe());
      abschnitt.appendChild(spalte);
      inhalt.appendChild(abschnitt);
    }
    return { aktualisiere() {} };
  }
};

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

export const FORUM_FENSTER = {
  titel: () => text('fenster.forum-neu', { stufe: spiel.z.forum.stufe }),
  symbol: 'ausbau',
  gross: false,
  baue(inhalt, z) {
    const stufe = z.forum.stufe;
    const feld = FORUM[stufe - 1]?.feld;
    inhalt.appendChild(el('p', 'begruessung-text', text('fenster.forum-neu-text')));
    const raster = el('div', 'forum-neu');
    for (const typ in GEBAEUDE) {
      const def = GEBAEUDE[typ];
      if (def.abForum !== stufe || def.nichtBaubar) continue;
      const f = el('figure', 'forum-neu-teil');
      const bild = el('span', 'bau-bild');
      bild.appendChild(gebaeudeBildEl(typ, 1, 72, 52));
      f.append(bild, el('figcaption', '', def.name));
      raster.appendChild(f);
    }
    inhalt.appendChild(raster);
    if (feld) inhalt.appendChild(el('p', 'fenster-hinweis', text('karte.forum-feld', { von: FORUM[stufe - 2]?.feld + '×' + FORUM[stufe - 2]?.feld, nach: feld + '×' + feld })));
    const reihe = el('div', 'knopf-reihe');
    reihe.append(knopf('knopf-haupt', text('leiste.bauen'), 'bauen', () => setzeUi({ menue: 'bau' })));
    inhalt.appendChild(reihe);
    return { aktualisiere() {} };
  }
};

