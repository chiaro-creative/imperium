/* Produktion: Betriebe mit Rezepten und Felder mit Saat. Vertrag: ARCHITEKTUR.md 5.2.

   Im Zustand (alles JSON, läuft nach dem Laden genauso weiter):
     g.prod = { rezept, fort }       rezept = Nummer des laufenden Rezepts aus def.rezepte, -1 = kein Durchgang
                                     fort   = geleistete Arbeit im Durchgang in Takten (fertig bei rezept.takte)
     g.feld = { gesaet, wuchs, rest } wuchs = gewachsene Takte (reif bei def.feld.reifNach)
                                     rest   = was vom reifen Feld noch zu ernten ist
     z.statistik.produktion = { erzeugt: { ware: n }, geerntet: { ware: n }, gesaet, verloren }

   Regeln in Kürze:
   - Ein Betrieb arbeitet von selbst, wenn er fertig, nicht pausiert und besetzt ist. Zutaten nimmt er zu Beginn
     eines Durchgangs, das Erzeugnis lagert er am Ende ein. Er beginnt nur, wenn die Zutaten da sind UND das
     Erzeugnis gerade ins Lager passen würde (sonst lägen Zutaten nutzlos im Betrieb).
   - Tempo = besetzte ÷ alle Arbeitsplätze, nachts × ZEIT.nachtTempoProduktion, mit Straße × (1 + REGELN.wegBonus),
     bei Zufriedenheit unter REGELN.unzufriedenAb × REGELN.unzufriedenTempo, ausgebaute Betriebe × ihr Stufen-Tempo
     (daten/gebaeude.js, stufen[].tempo: 1,25 / 1,5).
   - Mehrere Rezepte (Kelterei): Es gilt das erste, das gerade möglich ist. In den Daten steht das fertigere
     Erzeugnis zuerst (Most → Wein), der Anfang der Kette zuletzt (Trauben → Most).
   - Ist eine Zutat knapp, die mehrere Betriebe brauchen (Holz!), kommen zuerst die mit kleinem def.vorrang dran
     (Bäckerei vor Ziegelei, Schmelze, Schmied – und alle vor Sägewerk und Bogner). So bleibt das Brot gesichert.
   - Felder säen sich von selbst, sobald ein Arbeiter da ist und die Jahreszeit passt (KONZEPT 15.2); geerntet wird von
     Hand. Das Ereignis 'gesaet' trägt dann selbst: true.
   - Felder wachsen nur mit Arbeiter (Tag und Nacht gleich, Straße und Stimmung zählen nicht). Im Winter geht
     alles verloren, was noch auf dem Feld steht.

   Dorf-Ausbau (KONZEPT 13.2, 15.12.2026):
   - Wahl (def.wahl: Weide, Mine, Schmied): Es läuft nur das Rezept g.rezept (Vorgabe 0, alte Spielstände ohne das
     Feld also wie bisher). Gewählt wird über dorf/ausbau.js (setzeRezept).
   - Rezepte mit abForum gibt es erst ab dieser Forum-Stufe (Gold in Mine und Schmelze ab 5).
   - Rezepte mit behalte { ware: n } beginnen nur, wenn danach noch n übrig bleiben – und nur, solange ein Gebäude
     diese Ware verbraucht (def.verbraucht: Weberei lässt dem Theater Stoff).
   - Werkzeug: Beginnt ein Betrieb einen Durchgang und hat kein Werkzeug mehr, nimmt er 1 aus dem Lager (falls da).
     g.werkzeug = restliche Arbeitstakte (REGELN.werkzeugTakte), so lange arbeitet er × (1 + REGELN.werkzeugBonus).
     Gezählt wird nur, solange er wirklich arbeitet. */

import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { AUFTRAEGE } from '../daten/auftraege.js';
import { ZEIT } from '../daten/zeit.js';
import { WINTER } from '../kern/konstanten.js';
import { bus } from '../kern/bus.js';
import { zeitInfo } from '../kern/zeit.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { menge, kapazitaet, platz, hat, fehlt, nimm, gib } from './lager.js';
import { hatWegAnschluss, gibArbeiterFrei, wegReicht, brauchtWeg, hatLagerAnschluss } from './bauen.js';
import { passt } from '../daten/staerken.js';
import { friertZu } from './hafen.js';                    // Jahreszeiten (KONZEPT 14.8): im Winter kein Fisch

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
/* Arbeitsruhe im ganzen Dorf nach „Alle an die Mauer“ beim Überfall (welt/welt.js setzt z.welt.arbeitRuhtBis). */
const arbeitRuht = z => !!z.welt && z.welt.arbeitRuhtBis > z.zeit.takt;

/* ------------------------------------------------------------------ Helfer */

function zaehler(z) {
  let s = z.statistik.produktion;
  if (!s) s = z.statistik.produktion = { erzeugt: {}, geerntet: {}, gesaet: 0, verloren: 0 };
  return s;
}

/* Einwohner schnell über die ID finden. Die gemerkte Stelle wird bei jedem Treffer nachgeprüft –
   stimmt sie nicht mehr (jemand ist weggezogen), wird neu gesucht. Der Merker kann also nie lügen. */
const volkMerker = new WeakMap();

function einwohnerMitId(z, id) {
  const liste = z.einwohner;
  let m = volkMerker.get(z);
  if (!m || m.liste !== liste) { m = { liste, stelle: new Map() }; volkMerker.set(z, m); }
  const i = m.stelle.get(id);
  if (i !== undefined) { const e = liste[i]; if (e && e.id === id) return e; }
  for (let k = 0; k < liste.length; k++) {
    if (liste[k].id === id) { m.stelle.set(id, k); return liste[k]; }
  }
  return null;
}

/** Besetzte Arbeitsplätze: zählt nur Einwohner, die es gibt, jeden einmal, keine Soldaten oder Rekruten,
    und nie mehr als es Plätze gibt. Verträgt fehlende und kaputte Listen. */
function besetzt(z, g, plaetze) {
  const a = g.arbeiter;
  if (!plaetze || !Array.isArray(a) || a.length === 0) return 0;
  let n = 0;
  for (let i = 0; i < a.length && n < plaetze; i++) {
    const id = a[i];
    if (a.indexOf(id) !== i) continue;
    const e = einwohnerMitId(z, id);
    if (e && e.rolle !== 'soldat' && e.rolle !== 'rekrut') n++;
  }
  return n;
}

/** Arbeiter mit passender Stärke (daten/staerken.js) – gezählt wie besetzt(). Der Betrieb läuft dann um
    REGELN.staerkeBonus × passende ÷ Arbeitsplätze schneller (Felder: wachsen schneller). */
function passende(z, g, plaetze) {
  const a = g.arbeiter;
  if (!plaetze || !Array.isArray(a) || a.length === 0) return 0;
  let n = 0, gezaehlt = 0;
  for (let i = 0; i < a.length && gezaehlt < plaetze; i++) {
    const id = a[i];
    if (a.indexOf(id) !== i) continue;
    const e = einwohnerMitId(z, id);
    if (!e || e.rolle === 'soldat' || e.rolle === 'rekrut') continue;
    gezaehlt++;
    if (passt(e.staerke, g.typ)) n++;
  }
  return n;
}
const staerkeFaktor = (z, g, plaetze) => 1 + (REGELN.staerkeBonus || 0) * passende(z, g, plaetze) / plaetze;

/** Was gerade für alle Betriebe gilt: Nacht, Stimmung, Winter. */
function lage(z) {
  const zi = zeitInfo(z);
  const wert = z.zufriedenheit ? z.zufriedenheit.wert : 100;
  return {
    nacht: zi.nacht,
    nachtFaktor: zi.nacht ? ZEIT.nachtTempoProduktion : 1,
    laune: wert < REGELN.unzufriedenAb ? REGELN.unzufriedenTempo : 1,
    winter: zi.jahreszeit === WINTER,
    jahreszeit: zi.jahreszeit
  };
}

/** Passt das Erzeugnis ins Lager? kap = Lagerplatz je Ware (einmal je Takt ausgerechnet, spart Zeit). */
function passtHinein(z, raus, kap) {
  for (const ware in raus) {
    if (kap - menge(z, ware) >= raus[ware]) continue;
    if (platz(z, ware) < raus[ware]) return false;       // fragt das Lager selbst (Waren ohne Obergrenze)
  }
  return true;
}

/** Gibt es das Rezept auf der jetzigen Forum-Stufe schon? */
const rezeptFrei = (z, r) => !(r.abForum > z.forum.stufe);

/** Nummer des gewählten Rezepts eines Betriebs mit Wahl (g.rezept, Vorgabe 0; unbekannte oder noch gesperrte
    Nummern zählen als 0). Bei Betrieben ohne Wahl -1. */
export function gewaehltesRezept(z, g) {
  const def = g && GEBAEUDE[g.typ];
  if (!def || !def.wahl || !def.rezepte) return -1;
  const nr = Number.isInteger(g.rezept) ? g.rezept : 0;
  const r = def.rezepte[nr];
  return r && rezeptFrei(z, r) ? nr : 0;
}

/** Darf das Rezept wegen „behalte“ beginnen? (nur wenn ein Gebäude die Ware verbraucht) */
function behaltOk(z, r) {
  if (!r.behalte) return true;
  const verbraucht = verbrauchteWaren(z);
  for (const ware in r.behalte) {
    if (verbraucht.has(ware) && menge(z, ware) - (r.rein[ware] || 0) < r.behalte[ware]) return false;
  }
  return true;
}

/** Nummer des ersten Rezepts, das jetzt begonnen werden kann, sonst -1. Mit Wahl nur das gewählte. */
function waehleRezept(z, def, kap, g) {
  const r = def.rezepte;
  if (def.wahl && g) {
    const i = gewaehltesRezept(z, g);
    return hat(z, r[i].rein) && passtHinein(z, r[i].raus, kap) ? i : -1;
  }
  for (let i = 0; i < r.length; i++) {
    if (rezeptFrei(z, r[i]) && behaltOk(z, r[i]) && hat(z, r[i].rein) && passtHinein(z, r[i].raus, kap)) return i;
  }
  return -1;
}

/** Mit welchem Rezept fängt der Betrieb an, wenn nichts da ist? (für „es fehlt …“ und die Anzeige)
    Wahl: das gewählte. Sonst das erste freie Rezept, dessen Zutaten nicht im selben Haus entstehen (Anfang der Kette:
    Kelterei Trauben → Most; Schmelze Eisenerz → Eisen). */
function anfangsRezept(z, def, g) {
  const r = def.rezepte;
  if (def.wahl) return gewaehltesRezept(z, g);
  const innen = new Set();
  for (const x of r) for (const w in x.raus) innen.add(w);
  for (let i = 0; i < r.length; i++) {
    if (rezeptFrei(z, r[i]) && !Object.keys(r[i].rein).some(w => innen.has(w))) return i;
  }
  return r.length - 1;
}

/* So viel Werkzeug ist für offene Aufträge zurückgelegt (Senat „haben“, Händler „liefern“). Ohne das käme bei vielen
   Betrieben nie eins im Lager an: Jeder Betrieb greift sofort zu, und der Auftrag wäre nicht zu erfüllen. */
const WERKZEUG_ZIELE = new Map(AUFTRAEGE.map(a => [a.schluessel, (a.ziele || []).map(zl => zl.art === 'ware' && zl.ware === 'werkzeug')]).filter(([, w]) => w.some(Boolean)));
export function werkzeugVorbehalt(z) {
  let n = 0;
  for (const o of z.auftraege?.offen || []) {
    const w = WERKZEUG_ZIELE.get(o.schluessel);
    if (w) w.forEach((ja, i) => { if (ja) n += Number(o.ziele?.[i]?.soll) || 0; });
  }
  return n;
}

/** Nimmt ein Werkzeug, wenn der Betrieb keins mehr hat und eins im Lager liegt, das kein Auftrag braucht. */
function nimmWerkzeug(z, g) {
  if (g.werkzeug > 0 || !(REGELN.werkzeugTakte > 0)) return;
  if (menge(z, 'werkzeug') <= werkzeugVorbehalt(z)) return;
  if (nimm(z, { werkzeug: 1 })) {
    g.werkzeug = REGELN.werkzeugTakte;
    const s = zaehler(z);
    s.werkzeug = (s.werkzeug || 0) + 1;
  }
}

function frischesFeld() { return { gesaet: false, wuchs: 0, rest: 0 }; }

/* Liste aller Betriebe und Felder, gemerkt bis sich z.rev oder die Zahl der Gebäude ändert.
   Reihenfolge = Vorrang bei knappen Zutaten (def.vorrang, kleiner = zuerst; sonst Baureihenfolge): Die Bäckerei
   bekommt ihr Holz vor dem Sägewerk – sonst würden zwei Sägewerke dem Dorf das Brot wegsägen. */
const betriebMerker = new WeakMap();
const VORRANG_SONST = 5;

function betriebe(z) {
  let m = betriebMerker.get(z);
  if (!m || m.rev !== z.rev || m.anzahl !== z.gebaeude.length || m.quelle !== z.gebaeude) {
    const liste = [];
    for (const g of z.gebaeude) {
      const def = GEBAEUDE[g.typ];
      if (def && (def.rezepte || def.feld)) liste.push(g);
    }
    liste.sort((a, b) => (GEBAEUDE[a.typ].vorrang || VORRANG_SONST) - (GEBAEUDE[b.typ].vorrang || VORRANG_SONST));   // stabil
    /* Waren, die ein Gebäude im Dorf verbraucht (Badehaus Holz, Theater Stoff) – für „behalte“ in den Rezepten */
    const verbraucht = new Set();
    for (const g of z.gebaeude) { const def = GEBAEUDE[g.typ]; if (def && def.verbraucht && g.status !== 'bau') verbraucht.add(def.verbraucht.ware); }
    m = { rev: z.rev, anzahl: z.gebaeude.length, quelle: z.gebaeude, liste, verbraucht };
    betriebMerker.set(z, m);
  }
  return m.liste;
}
function verbrauchteWaren(z) { betriebe(z); return betriebMerker.get(z).verbraucht; }

/* ------------------------------------------------------------------ Takt */

/** Ein Takt für alle Betriebe und Felder. */
export function taktProduktion(z) {
  const liste = betriebe(z);
  if (liste.length === 0) return;
  const l = lage(z);
  const kap = kapazitaet(z);
  for (let i = 0; i < liste.length; i++) {
    const g = liste[i], def = GEBAEUDE[g.typ];
    if (def.feld) taktFeld(z, g, def, l);
    else taktBetrieb(z, g, def, l, kap);
  }
}

function taktBetrieb(z, g, def, l, kap) {
  if (g.status !== 'aktiv' || g.an === false || g.schaden > 0) return;      // g.schaden: nach einem Überfall beschädigt (welt/welt.js)
  if (arbeitRuht(z)) return;                                                 // nach „Alle an die Mauer“ (welt/welt.js)
  if (l.winter && friertZu(g.typ)) return;                                   // Fluss zugefroren: kein Fisch (KONZEPT 14.8)
  if (!wegReicht(z, g)) return;                                              // Straßenpflicht: ohne Straße zum Lager steht der Betrieb
  const plaetze = def.arbeitsplaetze || 0;
  const leute = besetzt(z, g, plaetze);
  if (leute === 0) return;
  let p = g.prod;
  if (!p || typeof p !== 'object') p = g.prod = { rezept: -1, fort: 0 };
  let rezept = def.rezepte[p.rezept];
  if (!rezept) {
    const nr = waehleRezept(z, def, kap, g);
    if (nr < 0) { p.rezept = -1; p.fort = 0; return; }
    rezept = def.rezepte[nr];
    nimm(z, rezept.rein);
    p.rezept = nr;
    if (!(p.fort >= 0)) p.fort = 0;
    nimmWerkzeug(z, g);
  }
  const werkzeug = g.werkzeug > 0;
  if (werkzeug) g.werkzeug--;
  p.fort += (leute / plaetze) * l.nachtFaktor * l.laune * (hatWegAnschluss(z, g) ? 1 + REGELN.wegBonus : 1) * staerkeFaktor(z, g, plaetze)
    * stufenWert(def, g.stufe, 'tempo', 1)                           // Ausbaustufe (daten/gebaeude.js: werkStufen)
    * (werkzeug ? 1 + (REGELN.werkzeugBonus || 0) : 1);              // Werkzeug (KONZEPT 13.2)
  if (p.fort < rezept.takte) return;

  /* Durchgang fertig: einlagern – oder warten, bis Platz ist */
  if (!passtHinein(z, rezept.raus, kap)) { p.fort = rezept.takte; return; }
  const s = zaehler(z);
  for (const ware in rezept.raus) {
    gib(z, ware, rezept.raus[ware]);
    s.erzeugt[ware] = (s.erzeugt[ware] || 0) + rezept.raus[ware];
  }
  const ueber = Math.min(p.fort - rezept.takte, rezept.takte);    // angebrochene Arbeit zählt für den nächsten Durchgang
  const nr = waehleRezept(z, def, kap, g);
  if (nr >= 0) { nimm(z, def.rezepte[nr].rein); p.rezept = nr; p.fort = ueber; nimmWerkzeug(z, g); }
  else { p.rezept = -1; p.fort = 0; }
}

function taktFeld(z, g, def, l) {
  const f = g.feld;
  /* Leeres Feld: Der Arbeiter sät von selbst, sobald die Jahreszeit es zulässt (KONZEPT 15.2). Geerntet wird von Hand. */
  if (!f || !f.gesaet) {
    if (saeGrund(z, g, def, l.jahreszeit) === null) saeeFeld(z, g, def, true);
    return;
  }
  if (l.winter) {
    g.feld = frischesFeld();
    zaehler(z).verloren++;
    bus.melde('ernte-verloren', { gebaeude: g, anlass: 'winter' });
    return;
  }
  if (g.status !== 'aktiv' || g.an === false || g.schaden > 0) return;
  const reif = def.feld.reifNach;
  if (f.wuchs >= reif) return;
  const plaetze = def.arbeitsplaetze || 0;
  const leute = besetzt(z, g, plaetze);
  if (leute === 0) return;
  f.wuchs += (leute / plaetze) * staerkeFaktor(z, g, plaetze);       // passender Bauer: wächst schneller
  if (f.wuchs >= reif) {
    f.wuchs = reif;
    f.rest = def.feld.ertrag;
    bus.melde('feld-reif', { gebaeude: g, ware: def.feld.ware, menge: f.rest });
  }
}

/* ------------------------------------------------------------------ Felder: säen und ernten */

function istReif(g, def) { return !!(g.feld && g.feld.gesaet && g.feld.wuchs >= def.feld.reifNach); }

/** Grund, warum nicht gesät werden kann – oder null. */
function saeGrund(z, g, def, jahreszeit) {
  if (g.status !== 'aktiv') return 'im-bau';
  if (g.schaden > 0) return 'beschaedigt';
  if (g.an === false) return 'pausiert';
  if (g.feld && g.feld.gesaet) return 'schon-gesaet';
  if (!def.feld.saeenIn.includes(jahreszeit)) return 'falsche-jahreszeit';
  if (besetzt(z, g, def.arbeitsplaetze || 0) === 0) return 'keine-arbeiter';
  return null;
}

/** Grund, warum nicht geerntet werden kann – oder null. */
function ernteGrund(z, g, def) {
  if (g.status !== 'aktiv') return 'im-bau';
  if (!istReif(g, def)) return 'nicht-reif';
  if (platz(z, def.feld.ware) < 1) return 'lager-voll';
  return null;
}

function feldVon(z, id) {
  const g = gebaeudeNachId(z, id);
  if (!g) return { fehler: nein('unbekannt') };
  const def = GEBAEUDE[g.typ];
  if (!def || !def.feld) return { fehler: nein('nicht-moeglich') };
  return { g, def };
}

/** Kann auf dem Feld gesät werden? Nur in def.feld.saeenIn, nur mit Arbeiter, nur wenn leer. */
export function kannSaeen(z, id) {
  const { g, def, fehler } = feldVon(z, id);
  if (fehler) return fehler;
  const grund = saeGrund(z, g, def, zeitInfo(z).jahreszeit);
  return grund ? nein(grund) : { ok: true, ware: def.feld.ware, reifNach: def.feld.reifNach };
}

function saeeFeld(z, g, def, selbst) {
  g.feld = { gesaet: true, wuchs: 0, rest: 0 };
  zaehler(z).gesaet++;
  bus.melde('gesaet', { gebaeude: g, ware: def.feld.ware, menge: 0, selbst });
}

/** Sät sofort. Im Spiel säen die Felder von selbst (taktFeld); gebraucht wird das noch von Prüfszenen und Probespielern.
    → { ok, ware } */
export function saee(z, id) {
  const p = kannSaeen(z, id);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id);
  saeeFeld(z, g, GEBAEUDE[g.typ], false);
  return { ok: true, ware: p.ware };
}

/** Kann geerntet werden? → { ok, ware, menge } (menge = was jetzt ins Lager passt) */
export function kannErnten(z, id) {
  const { g, def, fehler } = feldVon(z, id);
  if (fehler) return fehler;
  const grund = ernteGrund(z, g, def);
  if (grund) return nein(grund);
  const da = g.feld.rest > 0 ? g.feld.rest : def.feld.ertrag;
  return { ok: true, ware: def.feld.ware, menge: Math.min(da, platz(z, def.feld.ware)) };
}

/** Erntet. → { ok, ware, menge, rest }. Ist das Lager fast voll, wird geerntet, was passt; der Rest bleibt
    reif auf dem Feld stehen (rest > 0) und kann später geholt werden. 'lager-voll' nur, wenn gar nichts passt. */
export function ernte(z, id) {
  const p = kannErnten(z, id);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id), def = GEBAEUDE[g.typ];
  const da = g.feld.rest > 0 ? g.feld.rest : def.feld.ertrag;
  const n = gib(z, p.ware, da);
  const rest = da - n;
  if (rest > 0) g.feld.rest = rest; else g.feld = frischesFeld();
  const s = zaehler(z);
  s.geerntet[p.ware] = (s.geerntet[p.ware] || 0) + n;
  bus.melde('geerntet', { gebaeude: g, ware: p.ware, menge: n });
  return { ok: true, ware: p.ware, menge: n, rest };
}

/** Zustand eines Feldes für Anzeige und Grafik.
    → { phase: 'leer' | 'waechst' | 'reif', wachstum: 0 leer | 1 frisch | 2 halb | 3 reif, fortschritt: 0…1,
        kannSaeen, kannErnten, grund, ware, menge }
    grund sagt, was gerade hakt: beim leeren Feld warum nicht gesät werden kann, beim wachsenden warum es
    nicht wächst ('keine-arbeiter', 'pausiert', 'im-bau'), beim reifen warum nicht geerntet werden kann. Sonst null.
    menge = was auf dem reifen Feld liegt (sonst 0). */
export function feldZustand(z, g) {
  const aus = { phase: 'leer', wachstum: 0, fortschritt: 0, kannSaeen: false, kannErnten: false, grund: null, ware: null, menge: 0 };
  const def = g ? GEBAEUDE[g.typ] : null;
  if (!def || !def.feld) { aus.grund = 'nicht-moeglich'; return aus; }
  aus.ware = def.feld.ware;
  const f = g.feld;
  if (f && f.gesaet) {
    const anteil = Math.max(0, Math.min(1, f.wuchs / def.feld.reifNach));
    aus.fortschritt = anteil;
    if (anteil >= 1) {
      aus.phase = 'reif'; aus.wachstum = 3;
      aus.menge = f.rest > 0 ? f.rest : def.feld.ertrag;
      aus.grund = ernteGrund(z, g, def);
      aus.kannErnten = aus.grund === null;
    } else {
      aus.phase = 'waechst'; aus.wachstum = anteil < 0.5 ? 1 : 2;
      if (g.status !== 'aktiv') aus.grund = 'im-bau';
      else if (g.schaden > 0) aus.grund = 'beschaedigt';
      else if (g.an === false) aus.grund = 'pausiert';
      else if (besetzt(z, g, def.arbeitsplaetze || 0) === 0) aus.grund = 'keine-arbeiter';
    }
  } else {
    aus.grund = saeGrund(z, g, def, zeitInfo(z).jahreszeit);
    aus.kannSaeen = aus.grund === null;
  }
  return aus;
}

/* ------------------------------------------------------------------ Betriebe: pausieren, Zustand */

/** Betrieb pausieren (an = false) oder fortsetzen (an = true). Pausierte Betriebe geben ihre Arbeiter frei;
    ein angefangener Durchgang bleibt stehen und läuft später weiter. → { ok, an } */
export function setzeBetrieb(z, id, an) {
  const g = gebaeudeNachId(z, id);
  if (!g) return nein('unbekannt');
  const def = GEBAEUDE[g.typ];
  if (!def || !def.arbeitsplaetze) return nein('nicht-moeglich');
  if (g.status === 'bau') return nein('im-bau');
  g.an = !!an;
  if (!g.an) gibArbeiterFrei(z, g);
  return { ok: true, an: g.an };
}

/** Zustand eines Betriebs für Anzeige und Grafik.
    → { laeuft, grund, fehlt: [ware, …], fortschritt: 0…1, leistung: 0…1, rezept: { rein, raus, takte } | null,
        tempo, besetzt, plaetze, weg, staerke: { passend, plaetze, bonus } }
    laeuft   true = es wird gearbeitet (Rauch, Mühlrad)
    grund    null | 'im-bau' | 'beschaedigt' | 'pausiert' | 'ohne-strasse' | 'keine-arbeiter' | 'fehlt-ware' | 'lager-voll' | 'nacht'
             | 'zugefroren' (Hafen im Winter)

             'nacht' ist nur ein Hinweis: der Betrieb läuft dann weiter (laeuft = true), aber langsamer
    fehlt    bei 'fehlt-ware': welche Zutaten fehlen (bei mehreren Rezepten die des Anfangs der Kette)
    leistung Tempo, bei 1 gedeckelt; tempo ist der wahre Faktor (mit Straße bis 1 + REGELN.wegBonus)
    rezept   der laufende Durchgang, sonst das Rezept, das als Nächstes drankommt; null bei Gebäuden ohne Rezept
    weg      Straße führt bis zum Lager oder Forum (ohne sie steht der Betrieb: grund 'ohne-strasse')
    staerke  Arbeiter mit passender Stärke: bonus = REGELN.staerkeBonus × passend ÷ plaetze (steckt schon in tempo)
    werkzeug { hat, rest, bonus } – hat der Betrieb Werkzeug (rest = Arbeitstakte, bonus steckt schon in tempo);
             null bei Gebäuden ohne Rezept
    wahl     Nummer des gewählten Rezepts (Weide, Mine, Schmied), sonst -1 */
export function betriebZustand(z, g) {
  const aus = { laeuft: false, grund: null, fehlt: [], fortschritt: 0, leistung: 0, rezept: null, tempo: 0, besetzt: 0, plaetze: 0, weg: false, staerke: { passend: 0, plaetze: 0, bonus: 0 }, werkzeug: null, wahl: -1 };
  const def = g ? GEBAEUDE[g.typ] : null;
  if (!def) return aus;
  if (def.rezepte) {
    const hatW = g.werkzeug > 0;
    aus.werkzeug = { hat: hatW, rest: hatW ? g.werkzeug : 0, bonus: hatW ? REGELN.werkzeugBonus || 0 : 0 };
    aus.wahl = gewaehltesRezept(z, g);
  }
  const plaetze = def.arbeitsplaetze || 0;
  const rezepte = def.rezepte || null;
  aus.plaetze = plaetze;
  aus.besetzt = besetzt(z, g, plaetze);
  aus.weg = !!rezepte && (brauchtWeg(g.typ) ? hatLagerAnschluss(z, g) : hatWegAnschluss(z, g));
  /* Stärken: passende Arbeiter und ihr Bonus aufs Tempo (bei Feldern aufs Wachstum, Taverne: Reichweite) */
  const passend = passende(z, g, plaetze);
  aus.staerke = { passend, plaetze, bonus: plaetze ? (REGELN.staerkeBonus || 0) * passend / plaetze : 0 };

  const p = g.prod;
  const laufend = (rezepte && p && rezepte[p.rezept]) || null;
  let naechstes = -1;
  if (rezepte) {
    if (laufend) {
      aus.rezept = laufend;
      aus.fortschritt = Math.max(0, Math.min(1, p.fort / laufend.takte));
    } else {
      naechstes = waehleRezept(z, def, kapazitaet(z), g);
      aus.rezept = rezepte[naechstes >= 0 ? naechstes : anfangsRezept(z, def, g)];
    }
  } else if (def.feld && g.feld && g.feld.gesaet) {
    aus.fortschritt = Math.max(0, Math.min(1, g.feld.wuchs / def.feld.reifNach));
  }

  if (g.status !== 'aktiv') { aus.grund = 'im-bau'; return aus; }
  if (g.schaden > 0) { aus.grund = 'beschaedigt'; return aus; }       // nach einem Überfall, repariert sich in 1 Tag
  if (plaetze && !def.feld && arbeitRuht(z)) { aus.grund = 'arbeit-ruht'; return aus; }   // nach „Alle an die Mauer“
  if (friertZu(g.typ) && lage(z).winter) { aus.grund = 'zugefroren'; return aus; }       // Winter: Fluss zu (KONZEPT 14.8)
  if (plaetze && g.an === false) { aus.grund = 'pausiert'; return aus; }
  if (rezepte && !wegReicht(z, g)) { aus.grund = 'ohne-strasse'; return aus; }     // Straßenpflicht
  if (plaetze && aus.besetzt === 0) { aus.grund = 'keine-arbeiter'; return aus; }

  const l = lage(z);
  let tempo = plaetze ? aus.besetzt / plaetze : 1;
  if (rezepte) tempo *= l.nachtFaktor * l.laune * (aus.weg ? 1 + REGELN.wegBonus : 1) * stufenWert(def, g.stufe, 'tempo', 1) * (1 + aus.werkzeug.bonus);
  if (rezepte || def.feld) tempo *= 1 + aus.staerke.bonus;
  aus.tempo = tempo;
  aus.leistung = Math.min(1, tempo);

  if (rezepte) {
    if (laufend) {
      if (p.fort >= laufend.takte && !passtHinein(z, laufend.raus, kapazitaet(z))) { aus.grund = 'lager-voll'; return aus; }
    } else if (naechstes < 0) {
      /* Nichts möglich: Liegen für ein Rezept die Zutaten bereit, ist das Lager für das Erzeugnis voll. */
      const moeglich = def.wahl ? [rezepte[aus.wahl]] : rezepte.filter(r => rezeptFrei(z, r) && behaltOk(z, r));
      if (moeglich.some(r => hat(z, r.rein))) aus.grund = 'lager-voll';
      else { aus.grund = 'fehlt-ware'; aus.fehlt = Object.keys(fehlt(z, rezepte[anfangsRezept(z, def, g)].rein)); }
      return aus;
    }
    if (tempo <= 0) { aus.grund = l.nacht ? 'nacht' : null; return aus; }
    aus.laeuft = true;
    if (l.nacht) aus.grund = 'nacht';
  } else if (def.feld) {
    aus.laeuft = !!(g.feld && g.feld.gesaet && g.feld.wuchs < def.feld.reifNach);
  } else {
    aus.laeuft = true;
  }
  return aus;
}
