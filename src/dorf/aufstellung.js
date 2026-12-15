/* Aufstellungen: drei gespeicherte Lagen des Dorfs (wie die „Layouts“ in Clash of Clans / Hay Day) und ein Plan
   zum freien Umstellen. Eine Aufstellung beschreibt nur, WO jedes Gebäude steht und wo Straßen liegen. Sie enthält
   keine Gebäude: Stufen, Arbeiter, Lager, Saat bleiben, wie sie sind. Laden kostet nichts und gibt nichts zurück.

   Zustand (gespeichert, übersteht JSON):
     z.aufstellungen = {
       1: { name: null | 'Text', gebaeude: null | { "<id>": [x, y, typ] }, wege: ['x,y', …], takt, feld? },   // null = leer
       2: { … }, 3: { … },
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
     planPruefe(z, plan)                      → { ok, konflikte, draussen, ablage, imBau }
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

export const AUFSTELLUNG_NUMMERN = [1, 2, 3];
export const NAME_LAENGE = 24;

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const gueltigeNr = nr => AUFSTELLUNG_NUMMERN.includes(Number(nr));
/* Gebäude, die gerade gebaut, ausgebaut oder umgezogen werden, bleiben stehen, wo sie sind – ebenso Gebäude mit
   festem Platz (der Hafen, dorf/hafen.js; er steht außerhalb des Baufelds). */
const festerPlatz = typ => !!(GEBAEUDE[typ] && GEBAEUDE[typ].festerPlatz);
const unbeweglich = g => g.status === 'bau' || g.status === 'ausbau' || g.status === 'umzug' || festerPlatz(g.typ);

function leererPlatz() { return { name: null, gebaeude: null, wege: [], takt: 0 }; }

/** Leere Aufstellungen für neuerZustand. */
export function neueAufstellungen() {
  return { 1: leererPlatz(), 2: leererPlatz(), 3: leererPlatz(), zuletzt: null };
}

/** Repariert z.aufstellungen eines geladenen Spielstands (für migriere). Verändert z, gibt nichts zurück. */
export function richteAufstellungenEin(z) {
  if (!obj(z.aufstellungen)) z.aufstellungen = neueAufstellungen();
  const a = z.aufstellungen;
  for (const nr of AUFSTELLUNG_NUMMERN) {
    const p = obj(a[nr]) ? a[nr] : leererPlatz();
    if (typeof p.name !== 'string' || !p.name.trim()) p.name = null;
    else p.name = p.name.slice(0, NAME_LAENGE);
    if (!obj(p.gebaeude)) p.gebaeude = null;
    else {
      for (const id in p.gebaeude) {
        const e = p.gebaeude[id];
        if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || !GEBAEUDE[e[2]]) delete p.gebaeude[id];
      }
    }
    p.wege = Array.isArray(p.wege) ? p.wege.filter(k => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [];
    if (!Number.isFinite(p.takt)) p.takt = 0;
    if (p.feld !== undefined && !(Array.isArray(p.feld) && p.feld.length === 4 && p.feld.every(Number.isInteger))) delete p.feld;
    a[nr] = p;
  }
  if (!obj(a.zuletzt) || !gueltigeNr(a.zuletzt.nr) || !Number.isFinite(a.zuletzt.kennung)) a.zuletzt = null;
}

function platz(z, nr) {
  if (!gueltigeNr(nr)) return null;
  if (!obj(z.aufstellungen)) richteAufstellungenEin(z);
  return z.aufstellungen[Number(nr)];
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

/** Nächster freier Platz zu (wx, wy). Straßen unter der Fläche zählen als Nachteil (sie würden entfallen). → [x, y] | null */
function naechsterPlatz(bel, f, def, wx, wy, wege) {
  let best = null, bestWert = Infinity;
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) {
    for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
      const d = (x - wx) * (x - wx) + (y - wy) * (y - wy);
      if (d >= bestWert) continue;
      if (!flaecheFrei(bel, f, def, x, y)) continue;
      let strassen = 0;
      for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) if (wege[(x + dx) + ',' + (y + dy)]) strassen++;
      const wert = d + strassen * 6;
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

/** Überblick für die Oberfläche. → [ { nr, name (null = ohne Namen), belegt, gebaeude: n, wege: n, aktiv } ]
    aktiv = zuletzt gespeichert oder geladen UND seither nichts versetzt, gebaut, abgerissen oder an Straßen geändert. */
export function aufstellungen(z) {
  const zl = platz(z, 1) && z.aufstellungen.zuletzt;
  const aktivNr = zl && zl.kennung === lageKennung(z) ? zl.nr : null;
  return AUFSTELLUNG_NUMMERN.map(nr => {
    const p = platz(z, nr);
    const belegt = !!p.gebaeude;
    return {
      nr, name: p.name, belegt,
      gebaeude: belegt ? Object.keys(p.gebaeude).length : 0,
      wege: belegt ? p.wege.length : 0,
      aktiv: belegt && aktivNr === nr
    };
  });
}

/** Die gespeicherte Lage zum Zeichnen der Vorschau. → { gebaeude: [ { id, typ, x, y, b, t } ], wege: [[x, y]] } | null */
export function aufstellungLage(z, nr) {
  const p = platz(z, nr);
  if (!p || !p.gebaeude) return null;
  const gebaeude = [];
  for (const id in p.gebaeude) {
    const [x, y, typ] = p.gebaeude[id], def = GEBAEUDE[typ];
    if (def) gebaeude.push({ id: Number(id), typ, x, y, b: def.b, t: def.t });
  }
  return { gebaeude, wege: p.wege.map(k => k.split(',').map(Number)) };
}

/* ------------------------------------------------------------------ Speichern, Benennen, Löschen */

/** Merkt sich die jetzige Lage aller Gebäude und Straßen. → { ok, gebaeude: n, wege: n } */
export function speichereAufstellung(z, nr, name) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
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
  const s = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_LAENGE) : '';
  p.name = s || null;
  return { ok: true, name: p.name };
}

/** Leert den Platz (der Name bleibt). → { ok } */
export function loescheAufstellung(z, nr) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  p.gebaeude = null; p.wege = []; p.takt = 0;
  if (z.aufstellungen.zuletzt?.nr === Number(nr)) z.aufstellungen.zuletzt = null;
  return { ok: true };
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

  /* 1. Baustellen bleiben stehen; müssten sie umziehen, geht Laden erst später */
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

/** Setzt eine fertig geprüfte Lage auf einmal um. */
function setzeUm(z, plan, nr) {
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
  bus.melde('aufstellung-geladen', { nr, versetzt: plan.versetzt, umgesetzt: plan.umgesetzt || [] });
}

/** Ob und wie eine Aufstellung geladen werden kann. Verändert nichts.
    → { ok, fehlen, neu, dazu, versetzt } | { ok: false, grund: 'unbekannt' | 'leer' | 'ueberfall' | 'im-bau' | 'kein-platz' | 'land-fehlt' }
    land-fehlt { id }: das Gebäude stand beim Speichern auf gerodetem Land (feld = [x0, y0, x1, y1] des Baufelds beim
             Speichern, dorf/rodung.js), das jetzt nicht zum Feld gehört
    fehlen   gespeicherte Gebäude, die es nicht mehr gibt (werden übersprungen)
    neu      Gebäude, die an einen NEUEN Platz kommen (gespeicherter Platz ungültig, oder dazugekommen und im Weg)
    dazu     Gebäude, die seit dem Speichern dazukamen
    versetzt Gebäude, die sich insgesamt bewegen */
export function kannLaden(z, nr) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  if (!p.gebaeude) return nein('leer');
  if (z.welt?.ueberfall) return nein('ueberfall');
  const plan = planeLaden(z, p);
  if (!plan.ok) return plan;
  return { ok: true, fehlen: plan.fehlen, neu: plan.umgesetzt.length, dazu: plan.dazu, versetzt: plan.versetzt };
}

/** Stellt alle Gebäude an die gemerkten Plätze und legt die gemerkten Straßen (ohne Kosten, ohne Erstattung).
    Felder behalten ihre Saat, Arbeiter bleiben. → { ok, versetzt, neu, fehlen } | { ok: false, grund } */
export function ladeAufstellung(z, nr) {
  const p = platz(z, nr);
  if (!p) return nein('unbekannt');
  if (!p.gebaeude) return nein('leer');
  if (z.welt?.ueberfall) return nein('ueberfall');
  const plan = planeLaden(z, p);
  if (!plan.ok) return plan;
  setzeUm(z, plan, Number(nr));
  merkeZuletzt(z, Number(nr));
  return { ok: true, versetzt: plan.versetzt, neu: plan.umgesetzt.length, fehlen: plan.fehlen };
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
        imBau: [ids, die gebaut werden und sich bewegen würden], grund? ('ueberfall') } */
export function planPruefe(z, plan) {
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
  if (z.welt?.ueberfall) return { ...aus, grund: 'ueberfall' };
  aus.ok = !aus.konflikte.length && !aus.draussen.length && !aus.ablage.length && !aus.imBau.length;
  return aus;
}

/** Wendet einen geprüften Plan an (alles oder nichts). → { ok, versetzt } | Ergebnis von planPruefe mit ok: false */
export function wendePlanAn(z, plan) {
  const p = planPruefe(z, plan);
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
  setzeUm(z, fertig, null);
  return { ok: true, versetzt: fertig.versetzt };
}
