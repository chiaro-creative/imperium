/* Aufstellungen: Entwürfe für die Lage des Dorfs und ein Plan zum freien Umstellen. Eine Aufstellung beschreibt nur, WO
   jedes Gebäude steht und wo Straßen liegen. Sie enthält keine Gebäude: Stufen, Arbeiter, Lager, Saat bleiben, wie sie
   sind. Übernehmen kostet nichts und gibt nichts zurück.

   Seit KONZEPT 15.2:
     Platz 1      ist immer das Dorf, wie es gerade steht – dort wird nichts gespeichert
     Platz 2, 3   Entwürfe. Ein leerer Platz beginnt mit leerem Feld (nur Forum und Hafen stehen), alle Gebäude liegen in der
                  Ablage. Was man hinstellt, bleibt gemerkt, auch halb fertig (x = y = null: noch in der Ablage). Übernehmen
                  geht erst, wenn alles steht.
     Platz 4      gibt es nur, wenn ein alter Spielstand auf allen drei Plätzen etwas hatte: Dorthin kommt, was auf Platz 1
                  lag. Wird er geleert, verschwindet er.
     ohne Platz   entwurf(z, null): ein einzelner Entwurf außerhalb der Plätze – für Abläufe, die kein Platz sind (alte
                  Spielstände neu aufstellen, KONZEPT 15.4). Auch er übersteht Speichern und Laden.

   Zustand (gespeichert, übersteht JSON):
     z.aufstellungen = {
       1: leer, 2: { name: null | 'Text', gebaeude: null | { "<id>": [x | null, y | null, typ] }, wege: ['x,y', …], takt, feld? },
       3: { … }, 4?: { … },                 // gebaeude null = leer
       ohne?: { … },                        // Entwurf ohne Platz
       fassung: 2,                          // 2 = Platz 1 ist schon das Dorf (alte Stände werden einmal umgeräumt)
       zuletzt: null | { nr, kennung }      // zuletzt gespeichert/geladen + Kennzahl der Lage danach (für „aktiv“)
     }

   Alles-oder-nichts: Laden und Plan-Anwenden rechnen erst die ganze neue Lage auf einer eigenen Belegung durch
   und prüfen sie; erst wenn alles passt, werden x, y der Gebäude und z.wege auf einmal gesetzt.
   Danach geaendert(z) – Raster, Wegsuche (dorf/wege.js), Einwohner (nachUmbau in dorf/einwohner.js), Boden, Licht,
   Zeichen und Leben hängen alle an z.rev und werden damit frisch. Statt eines 'gebaeude-versetzt' je Gebäude gibt es
   EIN Ereignis 'aufstellung-geladen' { nr (null beim Plan), versetzt: n, umgesetzt: [ids] }.
   (Auf 'gebaeude-versetzt' hört nur ui/baumodus.js, um im offenen Baumodus neu zu planen.)

   Umbau („alles frei neu platzieren“): arbeitet nur auf einem PLAN, die echten Gebäude bleiben bis zum Anwenden
   unberührt – Einwohner und Produktion merken vom Umbau nichts.
     plan = planAusZustand(z)                 Kopie der jetzigen Lage
     planRaeumeAb(plan)                       alle außer dem Forum in die Ablage (x = null)
     planSetze(plan, id, x, y)                eines hinstellen (oder zurück in die Ablage mit x = null)
     planPruefe(z, plan, { trotzUeberfall })  → { ok, konflikte, draussen, ablage, imBau }; trotzUeberfall: auch wenn einer
                                              angekündigt ist (für Abläufe, die man nicht verschieben kann, KONZEPT 15.4)
     wendePlanAn(z, plan)                     wie ladeAufstellung; „Abbrechen“ = den Plan einfach wegwerfen
   Während des Umbaus steht die Spielzeit: Das regelt die Oberfläche mit setzeUi({ pause: true }) beim Öffnen und
   dem alten Wert beim Schließen. Die Logik hier verlässt sich nicht darauf: planPruefe/wendePlanAn vertragen
   Gebäude, die inzwischen dazugekommen (stehen bleiben, wo sie sind) oder weggefallen sind (übersprungen). */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { KARTE } from '../kern/konstanten.js';
import { bus } from '../kern/bus.js';
import { geaendert } from '../kern/zustand.js';
import { baufeld } from '../kern/raster.js';
import { festerPlatzAuf } from './hafen.js';
import { angeschlosseneBetriebe, schliesseWiederAn, brauchtWeg } from './bauen.js';

export const AUFSTELLUNG_NUMMERN = [1, 2, 3];
export const DORF_PLATZ = 1;                    // zeigt immer das Dorf, wie es steht
const ALTER_PLATZ = 4;
const FASSUNG = 2;
export const NAME_LAENGE = 24;

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const gueltigeNr = nr => AUFSTELLUNG_NUMMERN.includes(Number(nr)) || Number(nr) === ALTER_PLATZ;
/* Gebäude mit festem Platz (der Hafen, dorf/hafen.js; er steht außerhalb des Baufelds) bleiben stehen, wo sie sind, ebenso
   solche mitten in einem Umzug. Baustellen und Ausbauten ziehen mit um, ihre Restzeit läuft weiter (wie versetze). */
const festerPlatz = typ => !!(GEBAEUDE[typ] && GEBAEUDE[typ].festerPlatz);
const unbeweglich = g => g.status === 'umzug' || festerPlatz(g.typ);
const liegtInAblage = e => e[0] === null;

function leererPlatz() { return { name: null, gebaeude: null, wege: [], takt: 0 }; }

/** Leere Aufstellungen für neuerZustand. */
export function neueAufstellungen() {
  return { 1: leererPlatz(), 2: leererPlatz(), 3: leererPlatz(), zuletzt: null, fassung: FASSUNG };
}

/* Einen Platz aus einem geladenen Stand in Ordnung bringen. */
function saeuberePlatz(roh) {
  const p = obj(roh) ? roh : leererPlatz();
  if (typeof p.name !== 'string' || !p.name.trim()) p.name = null;
  else p.name = p.name.slice(0, NAME_LAENGE);
  if (!obj(p.gebaeude)) p.gebaeude = null;
  else {
    for (const id in p.gebaeude) {
      const e = p.gebaeude[id];
      const ort = Array.isArray(e) && ((Number.isInteger(e[0]) && Number.isInteger(e[1])) || (e[0] === null && e[1] === null));
      if (!ort || !GEBAEUDE[e[2]]) delete p.gebaeude[id];
    }
  }
  p.wege = Array.isArray(p.wege) ? p.wege.filter(k => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [];
  if (!Number.isFinite(p.takt)) p.takt = 0;
  if (p.feld !== undefined && !(Array.isArray(p.feld) && p.feld.length === 4 && p.feld.every(Number.isInteger))) delete p.feld;
  return p;
}

/** Repariert z.aufstellungen eines geladenen Spielstands (für migriere). Verändert z, gibt nichts zurück. */
export function richteAufstellungenEin(z) {
  if (!obj(z.aufstellungen)) z.aufstellungen = neueAufstellungen();
  const a = z.aufstellungen;
  for (const nr of AUFSTELLUNG_NUMMERN) a[nr] = saeuberePlatz(a[nr]);
  if (a[ALTER_PLATZ] !== undefined) { a[ALTER_PLATZ] = saeuberePlatz(a[ALTER_PLATZ]); if (!a[ALTER_PLATZ].gebaeude) delete a[ALTER_PLATZ]; }
  if (a.ohne !== undefined) { a.ohne = saeuberePlatz(a.ohne); if (!a.ohne.gebaeude) delete a.ohne; }
  if (!obj(a.zuletzt) || !gueltigeNr(a.zuletzt.nr) || !Number.isFinite(a.zuletzt.kennung)) a.zuletzt = null;
  /* Stand von vor KONZEPT 15.2: Platz 1 ist jetzt das Dorf. Was dort gespeichert war, zieht auf den ersten leeren Platz. */
  if (a.fassung !== FASSUNG) {
    if (a[1].gebaeude) {
      const ziel = [2, 3].find(nr => !a[nr].gebaeude) || ALTER_PLATZ;
      const name = a[1].name || a[ziel]?.name || null;
      a[ziel] = { ...a[1], name };
      if (a.zuletzt?.nr === DORF_PLATZ) a.zuletzt.nr = ziel;
    }
    a[1] = leererPlatz();
    a.fassung = FASSUNG;
  }
}

function platz(z, nr) {
  if (!gueltigeNr(nr)) return null;
  if (!obj(z.aufstellungen)) richteAufstellungenEin(z);
  return z.aufstellungen[Number(nr)] || null;
}

/* ------------------------------------------------------------------ Belegung (eigene Kopie, nicht kern/raster.js) */

/** Raster der Karte: 0 = frei, sonst Gebäude-ID. */
function neueBelegung() { return new Float64Array(KARTE * KARTE); }

function flaecheFrei(bel, f, def, x, y) {
  if (x < f.x0 || y < f.y0 || x + def.b - 1 > f.x1 || y + def.t - 1 > f.y1) return false;
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) if (bel[(y + dy) * KARTE + x + dx]) return false;
  return !aufFremdemPlatz(def, x, y);
}
/* Liegt die Fläche auf dem festen Platz eines anderen Typs (Hafen, wenn nach Süden gerodet ist; dorf/hafen.js)? */
function aufFremdemPlatz(def, x, y) {
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
    const fest = festerPlatzAuf(x + dx, y + dy);
    if (fest && GEBAEUDE[fest] !== def) return true;
  }
  return false;
}
function imFeld(f, def, x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= f.x0 && y >= f.y0 && x + def.b - 1 <= f.x1 && y + def.t - 1 <= f.y1;
}
function belege(bel, def, x, y, id) {
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
    const kx = x + dx, ky = y + dy;
    if (kx >= 0 && ky >= 0 && kx < KARTE && ky < KARTE) bel[ky * KARTE + kx] = id;
  }
}

const STRASSE_MALUS = 2 * KARTE * KARTE;       // mehr als jede Entfernung auf der Karte

/** Nächster freier Platz zu (wx, wy). Auf Straßen nur, wenn sonst nirgends Platz ist (sie würden entfallen). → [x, y] | null */
function naechsterPlatz(bel, f, def, wx, wy, wege, passt = null) {
  let best = null, bestWert = Infinity;
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) {
    for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
      const d = (x - wx) * (x - wx) + (y - wy) * (y - wy);
      if (d >= bestWert) continue;
      if (!flaecheFrei(bel, f, def, x, y) || (passt && !passt(x, y))) continue;
      let strassen = 0;
      for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) if (wege[(x + dx) + ',' + (y + dy)]) strassen++;
      const wert = d + strassen * STRASSE_MALUS;
      if (wert < bestWert) { bestWert = wert; best = [x, y]; }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ Lesen */

/** Kennzahl der jetzigen Lage (alle Gebäude mit Ort, alle Straßen). Gleiche Lage → gleiche Zahl. */
export function lageKennung(z) {
  let h = 2166136261;
  const mische = n => { h = Math.imul(h ^ (n & 0xffff), 16777619) >>> 0; h = Math.imul(h ^ (n >>> 16), 16777619) >>> 0; };
  const geb = z.gebaeude.map(g => [g.id, g.x, g.y]).sort((a, b) => a[0] - b[0]);
  for (const [id, x, y] of geb) { mische(id); mische(x + 1000); mische(y + 1000); }
  mische(0xffff);
  for (const k of Object.keys(z.wege).filter(k => z.wege[k]).sort()) {
    const [x, y] = k.split(',').map(Number);
    mische(x + 1000); mische(y + 1000);
  }
  return h;
}

function merkeZuletzt(z, nr) { z.aufstellungen.zuletzt = { nr, kennung: lageKennung(z) }; }

/** Überblick für die Oberfläche.
    → [ { nr, dorf, name (null = ohne Namen), belegt, gebaeude: n, offen: n, wege: n, aktiv } ]
    dorf  = Platz 1: das Dorf, wie es steht (immer belegt, immer aktiv)
    offen = so viele Gebäude, die es im Dorf gibt, liegen in diesem Entwurf noch in der Ablage
    aktiv = zuletzt gespeichert oder geladen UND seither nichts versetzt, gebaut, abgerissen oder an Straßen geändert. */
export function aufstellungen(z) {
  const zl = platz(z, 1) && z.aufstellungen.zuletzt;
  const aktivNr = zl && zl.kennung === lageKennung(z) ? zl.nr : null;
  const nummern = platz(z, ALTER_PLATZ) ? [...AUFSTELLUNG_NUMMERN, ALTER_PLATZ] : AUFSTELLUNG_NUMMERN;
  return nummern.map(nr => {
    const p = platz(z, nr);
    if (nr === DORF_PLATZ) {
      return { nr, dorf: true, name: null, belegt: true, gebaeude: z.gebaeude.length, offen: 0, wege: Object.keys(z.wege).filter(k => z.wege[k]).length, aktiv: true };
    }
    const belegt = !!p.gebaeude;
    return {
      nr, dorf: false, name: p.name, belegt,
      gebaeude: belegt ? Object.keys(p.gebaeude).length : 0,
      offen: belegt ? offeneIds(z, p).length : 0,
      wege: belegt ? p.wege.length : 0,
      aktiv: belegt && aktivNr === nr
    };
  });
}

/* Gebäude des Dorfs, die in diesem Entwurf noch keinen Platz haben */
function offeneIds(z, p) {
  const offen = z.gebaeude.filter(g => { const e = p.gebaeude[g.id]; return e && liegtInAblage(e); }).map(g => g.id);
  /* Ist er ohnehin noch nicht fertig, gehört auch dazu, was inzwischen gebaut wurde (siehe entwurf) */
  if (offen.length) for (const g of z.gebaeude) if (!p.gebaeude[g.id] && !unbeweglich(g)) offen.push(g.id);
  return offen;
}

/** Steht das Dorf genau so (alle Gebäude) auf einem der Plätze? Sonst ginge seine Lage beim Übernehmen eines anderen verloren. */
export function dorfGemerkt(z) {
  return [2, 3, ALTER_PLATZ].some(nr => {
    const p = platz(z, nr);
    return !!(p && p.gebaeude) && z.gebaeude.every(g => { const e = p.gebaeude[g.id]; return !!e && e[0] === g.x && e[1] === g.y; });
  });
}

/** Die gespeicherte Lage zum Zeichnen der Vorschau. → { gebaeude: [ { id, typ, x, y, b, t } ], wege: [[x, y]] } | null */
export function aufstellungLage(z, nr) {
  let p = platz(z, nr);
  if (Number(nr) === DORF_PLATZ) {                        // Platz 1: das Dorf selbst
    const plan = planAusZustand(z);
    p = { gebaeude: plan.gebaeude, wege: Object.keys(plan.wege) };
  }
  if (!p || !p.gebaeude) return null;
  const gebaeude = [];
  for (const id in p.gebaeude) {
    const [x, y, typ] = p.gebaeude[id], def = GEBAEUDE[typ];
    if (def && x !== null) gebaeude.push({ id: Number(id), typ, x, y, b: def.b, t: def.t });
  }
  return { gebaeude, wege: p.wege.map(k => k.split(',').map(Number)) };
}

/* ------------------------------------------------------------------ Speichern, Benennen, Löschen */

/** Merkt sich die jetzige Lage aller Gebäude und Straßen auf Platz 2 oder 3 („Dorf kopieren“). → { ok, gebaeude: n, wege: n }
    Platz 1 ist das Dorf selbst: { ok: false, grund: 'dorf' }. */
export function speichereAufstellung(z, nr, name) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  if (Number(nr) === DORF_PLATZ) return nein('dorf');
  const gebaeude = {};
  for (const g of z.gebaeude) gebaeude[g.id] = [g.x, g.y, g.typ];
  p.gebaeude = gebaeude;
  p.wege = Object.keys(z.wege).filter(k => z.wege[k]);
  p.takt = z.zeit?.takt || 0;
  const f = baufeld(z);
  p.feld = [f.x0, f.y0, f.x1, f.y1];             // Feld beim Speichern (mit gerodetem Land, dorf/rodung.js)
  if (name !== undefined) benenneAufstellung(z, nr, name);
  merkeZuletzt(z, Number(nr));
  bus.melde('aufstellung-gespeichert', { nr: Number(nr) });
  return { ok: true, gebaeude: z.gebaeude.length, wege: p.wege.length };
}

/** Name ändern (leer = wieder ohne Namen, höchstens NAME_LAENGE Zeichen). → { ok, name } */
export function benenneAufstellung(z, nr, name) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  if (Number(nr) === DORF_PLATZ) return nein('dorf');
  const s = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_LAENGE) : '';
  p.name = s || null;
  return { ok: true, name: p.name };
}

/** Leert den Platz (der Name bleibt; Platz 4 verschwindet). → { ok } */
export function loescheAufstellung(z, nr) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  if (Number(nr) === DORF_PLATZ) return nein('dorf');
  p.gebaeude = null; p.wege = []; p.takt = 0;
  if (z.aufstellungen.zuletzt?.nr === Number(nr)) z.aufstellungen.zuletzt = null;
  if (Number(nr) === ALTER_PLATZ) delete z.aufstellungen[ALTER_PLATZ];
  return { ok: true };
}

/* ------------------------------------------------------------------ Entwürfe (KONZEPT 15.2) */

/** Der Entwurf auf Platz nr (2, 3) – oder der ohne Platz (nr = null) – als Plan, angeglichen an das Dorf von jetzt:
      - leerer Platz: leeres Feld ohne Straßen; nur Forum und Hafen stehen, alles andere liegt in der Ablage
      - was inzwischen abgerissen ist, fehlt im Plan
      - was inzwischen dazugebaut wurde, liegt in der Ablage. War der Entwurf schon fertig, steht es stattdessen da, wo es im
        Dorf steht, wenn der Platz frei ist (sonst müsste man einen fertigen Entwurf nach jedem Haus nacharbeiten)
      - was sich überlappt oder nicht mehr ins Feld passt, kommt zurück in die Ablage – ein Entwurf ist immer gültig
    Verändert z nicht. → { gebaeude: { "<id>": [x | null, y | null, typ] }, wege: { "x,y": 1 } } | null (Platz 1, unbekannt) */
export function entwurf(z, nr = null) {
  const p = nr === null ? (platz(z, 1) && z.aufstellungen.ohne) || leererPlatz() : platz(z, nr);
  if (!p || Number(nr) === DORF_PLATZ) return null;
  const f = baufeld(z), bel = neueBelegung();
  const alt = p.gebaeude || {}, plan = { gebaeude: {}, wege: {} };
  const bekannt = g => !!alt[g.id] && alt[g.id][2] === g.typ;
  const fertig = !!p.gebaeude && z.gebaeude.every(g => !bekannt(g) || !liegtInAblage(alt[g.id]));
  const reihe = [...z.gebaeude].sort((a, b) => unbeweglich(b) - unbeweglich(a) || (b.typ === 'forum') - (a.typ === 'forum') || bekannt(b) - bekannt(a));
  for (const g of reihe) {
    const def = GEBAEUDE[g.typ];
    let ort = bekannt(g) && !liegtInAblage(alt[g.id]) ? [alt[g.id][0], alt[g.id][1]] : null;
    if (unbeweglich(g)) ort = [g.x, g.y];
    else {
      if (!ort && (g.typ === 'forum' || (fertig && !bekannt(g)))) ort = [g.x, g.y];
      if (ort && !flaecheFrei(bel, f, def, ort[0], ort[1])) ort = null;
    }
    if (ort) belege(bel, def, ort[0], ort[1], g.id);
    plan.gebaeude[g.id] = ort ? [ort[0], ort[1], g.typ] : [null, null, g.typ];
  }
  /* Straßen: die des Entwurfs im Feld, dazu die feste Straße des Hafens außerhalb */
  const imF = k => { const [x, y] = k.split(',').map(Number); return x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1; };
  for (const k of p.wege) { const [x, y] = k.split(',').map(Number); if (imF(k) && !bel[y * KARTE + x]) plan.wege[k] = 1; }
  for (const k in z.wege) if (z.wege[k] && !imF(k)) plan.wege[k] = 1;
  return plan;
}

/** Merkt sich den Stand eines Entwurfs, auch halb fertig. → { ok, offen: n } */
export function merkeEntwurf(z, nr, plan) {
  if (nr !== null && Number(nr) === DORF_PLATZ) return nein('dorf');
  if (!plan || !obj(plan.gebaeude)) return nein('unbekannt');
  let p = nr === null ? null : platz(z, nr);
  if (nr === null) { platz(z, 1); p = z.aufstellungen.ohne = leererPlatz(); }
  if (!p) return nein('unbekannt');
  p.gebaeude = {};
  for (const id in plan.gebaeude) p.gebaeude[id] = plan.gebaeude[id].slice(0, 3);
  p.wege = Object.keys(plan.wege).filter(k => plan.wege[k]);
  p.takt = z.zeit?.takt || 0;
  const f = baufeld(z);
  p.feld = [f.x0, f.y0, f.x1, f.y1];
  if (nr !== null && z.aufstellungen.zuletzt?.nr === Number(nr)) z.aufstellungen.zuletzt = null;   // der Entwurf ist nicht mehr die Lage im Dorf
  return { ok: true, offen: offeneIds(z, p).length };
}

/** Wirft einen Entwurf weg. nr = null: den ohne Platz. → { ok } */
export function verwirfEntwurf(z, nr = null) {
  if (nr !== null) return loescheAufstellung(z, nr);
  if (platz(z, 1)) delete z.aufstellungen.ohne;
  return { ok: true };
}

/** Das Dorf so umstellen, wie der Entwurf es zeigt – erst wenn alles steht (sonst wie planPruefe, ok: false).
    Danach liegt die Lage weiter auf ihrem Platz; ein Entwurf ohne Platz ist damit erledigt. → { ok, versetzt, strassen } */
export function uebernehmeEntwurf(z, nr = null, wahl = {}) {
  const plan = entwurf(z, nr);
  if (!plan) return nein(Number(nr) === DORF_PLATZ ? 'dorf' : 'unbekannt');
  const r = wendePlanAn(z, plan, nr === null ? null : Number(nr), wahl);
  if (!r.ok) return r;
  if (nr === null) delete z.aufstellungen.ohne;
  else { merkeEntwurf(z, nr, planAusZustand(z)); merkeZuletzt(z, Number(nr)); }
  return r;
}

/** Passt Gebäude id im Plan auf x, y? → { ok } | { ok: false, grund: 'ausserhalb' | 'belegt' | 'hafen-platz' | 'fester-platz' | 'unbekannt' } */
export function planPasst(z, plan, id, x, y) {
  const g = z.gebaeude.find(g => g.id === Number(id));
  if (!g) return nein('unbekannt');
  if (unbeweglich(g)) return nein('fester-platz');
  const def = GEBAEUDE[g.typ];
  if (!imFeld(baufeld(z), def, x, y)) return nein('ausserhalb');
  if (aufFremdemPlatz(def, x, y)) return nein('hafen-platz');
  for (const n of z.gebaeude) {
    if (n === g) continue;
    const [nx, ny] = planOrt(plan, n), nd = GEBAEUDE[n.typ];
    if (nx !== null && nx < x + def.b && x < nx + nd.b && ny < y + def.t && y < ny + nd.t) return nein('belegt');
  }
  return { ok: true };
}

/** Stellt alles aus der Ablage an den freien Platz, der dem jetzigen im Dorf am nächsten liegt (große zuerst).
    Wer eine Straße braucht und dort eingemauert wäre, rückt an den nächsten Platz, zu dem noch ein Weg frei ist.
    → { gesetzt: n, rest: n (kein Platz frei) } */
export function planRest(z, plan) {
  const f = baufeld(z), bel = neueBelegung(), offen = [];
  for (const g of z.gebaeude) {
    const [x, y] = planOrt(plan, g);
    if (x === null) offen.push(g); else belege(bel, GEBAEUDE[g.typ], x, y, g.id);
  }
  /* noch keine Straße im Entwurf: die des Dorfs kommen mit, wo nichts steht */
  const imF = k => { const [x, y] = k.split(',').map(Number); return x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1; };
  if (!Object.keys(plan.wege).some(k => plan.wege[k] && imF(k))) for (const k in z.wege) if (z.wege[k] && imF(k)) plan.wege[k] = 1;
  offen.sort((a, b) => GEBAEUDE[b.typ].b * GEBAEUDE[b.typ].t - GEBAEUDE[a.typ].b * GEBAEUDE[a.typ].t || a.id - b.id);
  /* erst alle, deren Platz im Dorf auch hier frei ist – sonst nähme ein Nachbar ihn weg */
  const spaeter = [];
  const setze = (g, x, y) => { belege(bel, GEBAEUDE[g.typ], x, y, g.id); plan.gebaeude[g.id] = [x, y, g.typ]; };
  const aufWeg = g => { const d = GEBAEUDE[g.typ]; for (let dy = 0; dy < d.t; dy++) for (let dx = 0; dx < d.b; dx++) if (plan.wege[(g.x + dx) + ',' + (g.y + dy)]) return true; return false; };
  for (const g of offen) if (flaecheFrei(bel, f, GEBAEUDE[g.typ], g.x, g.y) && !aufWeg(g)) setze(g, g.x, g.y); else spaeter.push(g);
  let rest = 0;
  for (const g of spaeter) {
    const ort = naechsterPlatz(bel, f, GEBAEUDE[g.typ], g.x, g.y, plan.wege);
    if (ort) setze(g, ort[0], ort[1]); else rest++;
  }
  ruecktAnDenWeg(z, plan, bel, f, offen.filter(g => brauchtWeg(g.typ) && planOrt(plan, g)[0] !== null), setze);
  for (const k in plan.wege) { const [x, y] = k.split(',').map(Number); if (bel[y * KARTE + x]) delete plan.wege[k]; }
  return { gesetzt: offen.length - rest, rest };
}

/* Versetzt Betriebe aus der Liste, zu denen kein Weg vom Lager oder Forum mehr frei ist. Ein Umzug kann andere einmauern oder
   befreien, darum mehrere Durchgänge. Wer nirgends einen Weg bekommt, bleibt. */
function ruecktAnDenWeg(z, plan, bel, f, liste, setze) {
  const rand = (def, x, y) => {
    const aus = [];
    for (let dx = 0; dx < def.b; dx++) aus.push([x + dx, y - 1], [x + dx, y + def.t]);
    for (let dy = 0; dy < def.t; dy++) aus.push([x - 1, y + dy], [x + def.b, y + dy]);
    return aus;
  };
  const begehbar = new Set(z.gebaeude.filter(g => GEBAEUDE[g.typ].begehbar).map(g => g.id));
  const erreichbar = () => {
    const da = new Set(), offen = [];
    const nimm = (x, y) => {
      const i = y * KARTE + x;
      if (x < f.x0 || y < f.y0 || x > f.x1 || y > f.y1 || da.has(i) || (bel[i] && !begehbar.has(bel[i]))) return;
      da.add(i); offen.push([x, y]);
    };
    for (const g of z.gebaeude) {
      const [x, y] = planOrt(plan, g);
      if (x !== null && (g.typ === 'lager' || g.typ === 'forum')) rand(GEBAEUDE[g.typ], x, y).forEach(k => nimm(...k));
    }
    while (offen.length) { const [x, y] = offen.pop(); nimm(x + 1, y); nimm(x - 1, y); nimm(x, y + 1); nimm(x, y - 1); }
    return da;
  };
  for (let durchgang = 0; durchgang < 4; durchgang++) {
    let da = erreichbar(), bewegt = false;
    const hatWeg = (def, x, y) => rand(def, x, y).some(([a, b]) => a >= f.x0 && a <= f.x1 && da.has(b * KARTE + a));
    for (const g of liste) {
      const def = GEBAEUDE[g.typ], [x, y] = planOrt(plan, g);
      if (hatWeg(def, x, y)) continue;
      const ort = naechsterPlatz(bel, f, def, x, y, plan.wege, (a, b) => hatWeg(def, a, b));
      if (!ort) continue;
      belege(bel, def, x, y, 0);
      setze(g, ort[0], ort[1]);
      da = erreichbar();
      bewegt = true;
    }
    if (!bewegt) return;
  }
}

/* ------------------------------------------------------------------ Planen (verändert z nicht) */

/** Rechnet die Lage einer Aufstellung auf das jetzige Dorf um.
    → { ok, lage: Map(id → [x, y]), wege: {…}, fehlen, dazu, umgesetzt: [ids], versetzt } | { ok: false, grund } */
function planeLaden(z, p) {
  const f = baufeld(z), bel = neueBelegung();
  const lage = new Map(), umsetzen = [];
  const gespeichert = p.gebaeude;
  const wegeNeu = {};
  for (const k of p.wege) {
    const [x, y] = k.split(',').map(Number);
    if (x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1) wegeNeu[k] = 1;
  }
  let fehlen = 0;
  for (const id in gespeichert) if (!z.gebaeude.some(g => g.id === Number(id))) fehlen++;

  /* 1. Der Hafen und was mitten im Umzug ist, bleibt stehen; müsste es sich bewegen, geht Laden erst später */
  for (const g of z.gebaeude) {
    if (!unbeweglich(g)) continue;
    const e = gespeichert[g.id];
    if (e && (e[0] !== g.x || e[1] !== g.y)) return nein('im-bau', { id: g.id });
    belege(bel, GEBAEUDE[g.typ], g.x, g.y, g.id);
    lage.set(g.id, [g.x, g.y]);
  }
  /* 2. Gespeicherte Gebäude an ihren Platz (Forum zuerst, dann größere vor kleineren) */
  const reihe = z.gebaeude.filter(g => !lage.has(g.id) && gespeichert[g.id])
    .sort((a, b) => (b.typ === 'forum') - (a.typ === 'forum') || GEBAEUDE[b.typ].b * GEBAEUDE[b.typ].t - GEBAEUDE[a.typ].b * GEBAEUDE[a.typ].t || a.id - b.id);
  for (const g of reihe) {
    const def = GEBAEUDE[g.typ], [x, y] = gespeichert[g.id];
    /* stand auf Land, das beim Speichern gerodet war und jetzt fehlt: nicht stillschweigend woanders hinstellen */
    if (!imFeld(f, def, x, y) && p.feld && imFeld({ x0: p.feld[0], y0: p.feld[1], x1: p.feld[2], y1: p.feld[3] }, def, x, y)) return nein('land-fehlt', { id: g.id });
    if (imFeld(f, def, x, y) && flaecheFrei(bel, f, def, x, y)) { belege(bel, def, x, y, g.id); lage.set(g.id, [x, y]); }
    else umsetzen.push({ g, wx: x, wy: y });
  }
  /* 3. Was seit dem Speichern dazukam, bleibt stehen, wo es ist – wenn der Platz frei bleibt */
  let dazu = 0;
  for (const g of z.gebaeude) {
    if (lage.has(g.id) || gespeichert[g.id]) continue;
    dazu++;
    const def = GEBAEUDE[g.typ];
    if (imFeld(f, def, g.x, g.y) && flaecheFrei(bel, f, def, g.x, g.y)) { belege(bel, def, g.x, g.y, g.id); lage.set(g.id, [g.x, g.y]); }
    else umsetzen.push({ g, wx: g.x, wy: g.y });
  }
  /* 4. Der Rest an den nächsten freien Platz (große zuerst, sie finden schwerer etwas) */
  umsetzen.sort((a, b) => GEBAEUDE[b.g.typ].b * GEBAEUDE[b.g.typ].t - GEBAEUDE[a.g.typ].b * GEBAEUDE[a.g.typ].t || a.g.id - b.g.id);
  for (const u of umsetzen) {
    const def = GEBAEUDE[u.g.typ];
    const ort = naechsterPlatz(bel, f, def, u.wx, u.wy, wegeNeu);
    if (!ort) return nein('kein-platz', { id: u.g.id });
    belege(bel, def, ort[0], ort[1], u.g.id);
    lage.set(u.g.id, ort);
  }
  return schliessePlanAb(z, lage, wegeNeu, bel, { fehlen, dazu, umgesetzt: umsetzen.map(u => u.g.id) });
}

/** Gemeinsamer Schluss: Straßen unter Gebäuden entfallen, versetzte zählen. */
function schliessePlanAb(z, lage, wege, bel, mehr) {
  for (const k in wege) {
    const [x, y] = k.split(',').map(Number);
    if (x < 0 || y < 0 || x >= KARTE || y >= KARTE || bel[y * KARTE + x]) delete wege[k];
  }
  let versetzt = 0;
  for (const g of z.gebaeude) { const o = lage.get(g.id); if (o && (o[0] !== g.x || o[1] !== g.y)) versetzt++; }
  return { ok: true, lage, wege, versetzt, ...mehr };
}

/** Setzt eine fertig geprüfte Lage auf einmal um. Betriebe, die vorher an der Straße hingen, hängen auch danach dran. */
function setzeUm(z, plan, nr) {
  const vorher = angeschlosseneBetriebe(z);
  for (const g of z.gebaeude) {
    const o = plan.lage.get(g.id);
    if (o) { g.x = o[0]; g.y = o[1]; }
  }
  /* Straßen außerhalb des Felds (die feste Straße des Hafens) gehören zu keiner Aufstellung und bleiben liegen */
  const f = baufeld(z);
  for (const k in z.wege) {
    const [x, y] = k.split(',').map(Number);
    if (z.wege[k] && (x < f.x0 || y < f.y0 || x > f.x1 || y > f.y1)) plan.wege[k] = 1;
  }
  z.wege = plan.wege;
  geaendert(z);
  const strassen = schliesseWiederAn(z, vorher);
  bus.melde('aufstellung-geladen', { nr, versetzt: plan.versetzt, umgesetzt: plan.umgesetzt || [] });
  return strassen;
}

/** Ob und wie eine Aufstellung geladen werden kann. Verändert nichts.
    unvollstaendig { offen: n }: Entwurf, in dem noch n Gebäude in der Ablage liegen
    → { ok, fehlen, neu, dazu, versetzt } | { ok: false, grund: 'unbekannt' | 'dorf' | 'leer' | 'unvollstaendig' | 'ueberfall' | 'im-bau' | 'kein-platz' | 'land-fehlt' }
    land-fehlt { id }: das Gebäude stand beim Speichern auf gerodetem Land (feld = [x0, y0, x1, y1] des Baufelds beim
             Speichern, dorf/rodung.js), das jetzt nicht zum Feld gehört
    fehlen   gespeicherte Gebäude, die es nicht mehr gibt (werden übersprungen)
    neu      Gebäude, die an einen NEUEN Platz kommen (gespeicherter Platz ungültig, oder dazugekommen und im Weg)
    dazu     Gebäude, die seit dem Speichern dazukamen
    versetzt Gebäude, die sich insgesamt bewegen */
export function kannLaden(z, nr) {
  const p = platz(z, nr), absage = ladeAbsage(z, p, nr);
  if (absage) return absage;
  const plan = planeLaden(z, p);
  if (!plan.ok) return plan;
  return { ok: true, fehlen: plan.fehlen, neu: plan.umgesetzt.length, dazu: plan.dazu, versetzt: plan.versetzt };
}

/** Stellt alle Gebäude an die gemerkten Plätze und legt die gemerkten Straßen (ohne Kosten, ohne Erstattung).
    Felder behalten ihre Saat, Arbeiter bleiben. → { ok, versetzt, neu, fehlen } | { ok: false, grund } */
export function ladeAufstellung(z, nr) {
  const p = platz(z, nr), absage = ladeAbsage(z, p, nr);
  if (absage) return absage;
  const plan = planeLaden(z, p);
  if (!plan.ok) return plan;
  setzeUm(z, plan, Number(nr));
  merkeZuletzt(z, Number(nr));
  return { ok: true, versetzt: plan.versetzt, neu: plan.umgesetzt.length, fehlen: plan.fehlen };
}

function ladeAbsage(z, p, nr) {
  if (!p) return nein('unbekannt');
  if (Number(nr) === DORF_PLATZ) return nein('dorf');
  if (!p.gebaeude) return nein('leer');
  const offen = offeneIds(z, p).length;
  if (offen) return nein('unvollstaendig', { offen });
  if (z.welt?.ueberfall) return nein('ueberfall');
  return null;
}

/* ------------------------------------------------------------------ Plan für den Umbau */

/** Kopie der jetzigen Lage. → { gebaeude: { "<id>": [x | null, y | null, typ] }, wege: { "x,y": 1 } } (reines JSON) */
export function planAusZustand(z) {
  const gebaeude = {};
  for (const g of z.gebaeude) gebaeude[g.id] = [g.x, g.y, g.typ];
  const wege = {};
  for (const k in z.wege) if (z.wege[k]) wege[k] = 1;
  return { gebaeude, wege };
}

/** Legt alle Gebäude außer dem Forum in die Ablage (x = y = null). Straßen bleiben im Plan. → plan */
export function planRaeumeAb(plan) {
  for (const id in plan.gebaeude) {
    const e = plan.gebaeude[id];
    if (e[2] !== 'forum' && !festerPlatz(e[2])) { e[0] = null; e[1] = null; }
  }
  return plan;
}

/** Stellt ein Gebäude im Plan auf x, y (x = null: zurück in die Ablage). Prüft nicht. → true | false (unbekannte ID / Unsinn) */
export function planSetze(plan, id, x, y) {
  const e = plan?.gebaeude?.[id];
  if (!e) return false;
  if (x === null) { e[0] = null; e[1] = null; return true; }
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  e[0] = x; e[1] = y;
  return true;
}

/** Straße im Plan legen (liegt = true) oder wegnehmen. → true | false */
export function planWeg(plan, x, y, liegt = true) {
  if (!plan || !Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (liegt) plan.wege[x + ',' + y] = 1; else delete plan.wege[x + ',' + y];
  return true;
}

/** Wohin ein Gebäude im Plan käme: Plan-Eintrag, sonst (dazugekommen) seine jetzige Lage. */
function planOrt(plan, g) {
  const e = plan.gebaeude[g.id];
  return e ? [e[0], e[1]] : [g.x, g.y];
}

/** Prüft einen Plan gegen das jetzige Dorf. Verändert nichts.
    → { ok, konflikte: [ids, die sich überlappen], draussen: [ids außerhalb des Baufelds], ablage: [ids ohne Platz],
        imBau: [ids, die gerade umziehen und sich bewegen würden], grund? ('ueberfall') } */
export function planPruefe(z, plan, { trotzUeberfall = false } = {}) {
  const aus = { ok: false, konflikte: [], draussen: [], ablage: [], imBau: [] };
  if (!plan || !obj(plan.gebaeude)) return { ...aus, grund: 'unbekannt' };
  const f = baufeld(z), bel = neueBelegung(), konflikt = new Set();
  for (const g of z.gebaeude) {
    const [x, y] = planOrt(plan, g), def = GEBAEUDE[g.typ];
    if (x === null || y === null) { aus.ablage.push(g.id); continue; }
    if (unbeweglich(g) && (x !== g.x || y !== g.y)) aus.imBau.push(g.id);
    if ((!imFeld(f, def, x, y) || aufFremdemPlatz(def, x, y)) && !(def.festerPlatz && x === g.x && y === g.y)) aus.draussen.push(g.id);
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
      const kx = x + dx, ky = y + dy;
      if (kx < 0 || ky < 0 || kx >= KARTE || ky >= KARTE) continue;
      const i = ky * KARTE + kx;
      if (bel[i]) { konflikt.add(bel[i]); konflikt.add(g.id); } else bel[i] = g.id;
    }
  }
  aus.konflikte = [...konflikt].sort((a, b) => a - b);
  if (z.welt?.ueberfall && !trotzUeberfall) return { ...aus, grund: 'ueberfall' };
  aus.ok = !aus.konflikte.length && !aus.draussen.length && !aus.ablage.length && !aus.imBau.length;
  return aus;
}

/** Wendet einen geprüften Plan an (alles oder nichts). nr = Platz für das Ereignis, null ohne Platz.
    → { ok, versetzt, strassen } (strassen wie schliesseWiederAn) | Ergebnis von planPruefe mit ok: false */
export function wendePlanAn(z, plan, nr = null, wahl = {}) {
  const p = planPruefe(z, plan, wahl);
  if (!p.ok) return p;
  const lage = new Map(), bel = neueBelegung(), f = baufeld(z), wege = {};
  for (const g of z.gebaeude) {
    const o = planOrt(plan, g);
    lage.set(g.id, o);
    belege(bel, GEBAEUDE[g.typ], o[0], o[1], g.id);
  }
  for (const k in plan.wege) {
    const [x, y] = k.split(',').map(Number);
    if (plan.wege[k] && x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1) wege[k] = 1;
  }
  const fertig = schliessePlanAb(z, lage, wege, bel, { umgesetzt: [] });
  const strassen = setzeUm(z, fertig, nr);
  return { ok: true, versetzt: fertig.versetzt, strassen };
}
