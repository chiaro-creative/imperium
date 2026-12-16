/* Kaserne: Einwohner zu Soldaten ausbilden. Vertrag: ARCHITEKTUR.md 5.3.

   Im Zustand (alles JSON):
     kaserne.ausbildung = [ { einheit, einwohner, helfer?, rest, dauer, kosten } ]   Warteschlange – nur der Erste wird ausgebildet.
                          helfer = IDs der weiteren Einwohner einer Einheit mit leute > 1 (Rammbock 4, Katapult 3).
     einwohner.rolle    = 'rekrut' solange jemand in der Warteschlange steht (er arbeitet dann nirgends mehr),
                          'soldat' wenn er fertig ist (dazu einwohner.einheit)
   Eine Einheit mit leute > 1 besteht aus so vielen Einwohnern mit derselben einheit. Sie sind nicht aneinander
   gebunden: soldaten(z) zählt Einwohner ÷ leute (abgerundet), Entlassen und Verluste nehmen immer `leute` Einwohner
   dieser Einheit auf einmal. Ein Rest (kaputter Spielstand) wird beim Aufräumen wieder frei.

   Stall und Belagerungswerkstatt (EINHEITEN[…].ort) müssen fertig stehen, damit ihre Einheiten in die Warteschlange
   der Kaserne dürfen. Ausgebildet wird immer in der Kaserne.
     z.statistik.militaer = { ausgebildet: { einheit: n }, entlassen }

   Obergrenze: Soldaten und Rekruten zusammen höchstens MILITAER.hoechstAnteil aller Einwohner (daten/einheiten.js).
   Soldaten auf einem Feldzug (z.welt.feldzug.leute) und Späher unterwegs (z.welt.spaeher[].einwohner) zählen mit –
   als Einwohner wie als Soldaten –, damit nach der Heimkehr die Grenze stimmt.
   Eine ausgebaute Kaserne hebt den Anteil (stufen[].soldatenAnteil) und bildet schneller aus (stufen[].ausbildungTempo,
   daten/gebaeude.js). rest und dauer in der Warteschlange zählen Arbeit; nach außen (ausbildungsListe) echte Takte. */

import { EINHEITEN, EINHEITEN_IDS, MILITAER, leuteJe } from '../daten/einheiten.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { bus } from '../kern/bus.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { fehlt, nimm, gib } from './lager.js';
import { kaempfeVon, rangVon } from './veteranen.js';

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

function zaehler(z) {
  let s = z.statistik.militaer;
  if (!s) s = z.statistik.militaer = { ausgebildet: {}, entlassen: 0 };
  return s;
}

/* Die Kaserne, gemerkt bis sich z.rev ändert (es gibt höchstens eine). */
const kasernenMerker = new WeakMap();

function merker(z) {
  let m = kasernenMerker.get(z);
  if (!m || m.rev !== z.rev || m.anzahl !== z.gebaeude.length) {
    m = { rev: z.rev, anzahl: z.gebaeude.length, g: null, orte: {} };
    for (const g of z.gebaeude) {
      if (g.typ === 'kaserne' && !m.g) m.g = g;
      if ((g.typ === 'stall' || g.typ === 'werkstatt') && !m.orte[g.typ]) m.orte[g.typ] = g;
    }
    kasernenMerker.set(z, m);
  }
  return m;
}

function kaserne(z) { return merker(z).g; }

/* Wer gerade nicht im Dorf ist, aber dazugehört: Soldaten auf dem Feldzug und Späher (welt/welt.js). */
function auswaerts(z) {
  const w = z.welt, aus = [];
  if (w && w.feldzug && Array.isArray(w.feldzug.leute)) aus.push(...w.feldzug.leute);
  if (w && Array.isArray(w.spaeher)) for (const s of w.spaeher) if (s && s.einwohner) aus.push(s.einwohner);
  return aus;
}

/** Einwohner unter Waffen (Soldaten und Rekruten), samt der Soldaten auf dem Feldzug. */
export function unterWaffen(z) {
  let n = 0;
  for (const e of z.einwohner) if (e.rolle === 'soldat' || e.rolle === 'rekrut') n++;
  for (const e of auswaerts(z)) if (e.rolle === 'soldat') n++;
  return n;
}

function schlange(g) {
  if (!Array.isArray(g.ausbildung)) g.ausbildung = [];
  return g.ausbildung;
}

function einheitVon(name) {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(EINHEITEN, name) ? EINHEITEN[name] : null;
}

/** Anteil der Einwohner, der unter Waffen stehen darf – je nach Stufe der Kaserne. */
function soldatenAnteil(z) {
  const k = kaserne(z);
  return k ? stufenWert(GEBAEUDE.kaserne, k.stufe, 'soldatenAnteil', MILITAER.hoechstAnteil) : MILITAER.hoechstAnteil;
}

/** So schnell bildet die Kaserne aus (1 = Stufe 1). */
export function ausbildungTempo(z) {
  const k = kaserne(z);
  return k ? stufenWert(GEBAEUDE.kaserne, k.stufe, 'ausbildungTempo', 1) : 1;
}

/** So viele Einwohner dürfen gerade unter Waffen stehen (Soldaten samt Rekruten). Wer gerade wegzieht (e.fort, setzt
    Dorf B), zählt nicht mit; wer auf dem Feldzug oder als Späher unterwegs ist, zählt mit. */
export function soldatenGrenze(z) {
  let n = auswaerts(z).length;
  for (const e of z.einwohner) if (!e.fort) n++;
  return Math.floor(n * soldatenAnteil(z) + 1e-9);      // + 1e-9: 30 × 0,7 ergibt sonst 20,999…
}

/** Höchstanteil der Einwohner unter Waffen bei der jetzigen Kaserne (0,5 / 0,6 / 0,7). */
export function soldatenAnteilJetzt(z) { return soldatenAnteil(z); }

/** Wer kann Rekrut werden? Bevorzugt ein freier Einwohner (der erste), sonst ein Arbeiter (der zuletzt Zugezogene);
    von Hand fest Eingeteilte (dorf/zuweisung.js) zuletzt. Innerhalb dieser Stufen geht vor, wer schon einen Rang aus Kämpfen
    hat (dorf/veteranen.js), dann die Stärke „Kämpfer“. */
const darfRekrutWerden = e => (e.rolle === 'frei' || e.rolle === 'arbeiter') && e.aktion !== 'zieht-weg' && !e.fort;
const RANG_WERT = { veteran: 4, erfahren: 2 };
const eignung = e => (e.rolle === 'frei' ? 20 : e.fest == null ? 10 : 0) + (RANG_WERT[rangVon(e)] || 0) + (e.staerke === 'kaempfer' ? 1 : 0);

function findeRekrut(z, ohne) {
  let wahl = null, best = -1;
  for (const e of z.einwohner) {
    if (ohne && ohne.includes(e)) continue;
    if (!darfRekrutWerden(e)) continue;                    // wer gerade wegzieht, wird kein Soldat mehr
    const w = eignung(e);
    if (e.rolle === 'frei' ? w > best : w >= best) { best = w; wahl = e; }
  }
  return wahl;
}

/** Alle, die Soldat werden können, die Geeignetsten zuerst: ohne Arbeit vor Arbeitern, Veteranen vor den anderen (KONZEPT 15.2).
    → [{ id, frei (ohne Arbeit), arbeit (Gebäude-ID | null), fest, staerke, rang, kaempfe }] */
export function rekrutKandidaten(z) {
  return z.einwohner.filter(darfRekrutWerden)
    .map(e => ({ e, w: eignung(e) })).sort((a, b) => b.w - a.w || a.e.id - b.e.id)
    .map(({ e }) => ({ id: e.id, frei: e.rolle === 'frei', arbeit: e.arbeit ?? null, fest: e.fest != null, staerke: e.staerke ?? null, rang: rangVon(e), kaempfe: kaempfeVon(e) }));
}

/* Die Gewählten (IDs) als Einwohner – oder null, wenn es nicht genau `leute` verschiedene sind, die noch dürfen. */
function gewaehlte(z, wer, leute) {
  const ids = [...new Set(Array.isArray(wer) ? wer : [wer])];
  const aus = ids.map(id => z.einwohner.find(e => e.id === id)).filter(e => e && darfRekrutWerden(e));
  return aus.length === leute && ids.length === leute ? aus : null;
}

/** Nimmt einen Einwohner aus seinem Arbeitsplatz. */
function nimmAusArbeit(z, e) {
  if (e.arbeit != null) {
    const g = gebaeudeNachId(z, e.arbeit);
    if (g && Array.isArray(g.arbeiter)) g.arbeiter = g.arbeiter.filter(id => id !== e.id);
  }
  e.arbeit = null;
  if (e.aktion === 'arbeitet') { e.aktion = 'steht'; e.sichtbar = true; }
}

/* leute verschiedene Rekruten, oder null, wenn es nicht genug gibt. */
function findeRekruten(z, leute) {
  const aus = [];
  while (aus.length < leute) {
    const e = findeRekrut(z, aus);
    if (!e) return null;
    aus.push(e);
  }
  return aus;
}

/** Steht Stall bzw. Werkstatt, falls die Einheit einen braucht? → null (ja) oder eine Absage: 'kein-stall' / 'keine-werkstatt' (fehlt) oder 'stall-im-bau' / 'werkstatt-im-bau'. */
function ortFehlt(z, def) {
  if (def.ort === 'stall' || def.ort === 'werkstatt') {
    const g = merker(z).orte[def.ort];
    if (!g) return nein(def.ort === 'stall' ? 'kein-stall' : 'keine-werkstatt');
    if (g.status !== 'aktiv') return nein(def.ort + '-im-bau');
  }
  return null;
}

/** Kann eine Einheit ausgebildet werden? Braucht fertige Kaserne (und Stall bzw. Werkstatt), Forum-Stufe, Platz
    unter der Obergrenze für alle `leute` der Einheit, so viele Einwohner (frei oder Arbeiter) und die Kosten.
    → { ok, kosten, dauer, leute } oder { ok: false, grund } – Gründe: 'unbekannt', 'keine-kaserne', 'im-bau',
    'kein-stall', 'stall-im-bau', 'keine-werkstatt', 'werkstatt-im-bau', 'forum-stufe' (abForum),
    'zu-viele-soldaten' (grenze), 'keine-einwohner' (leute), 'zu-teuer' (fehlt)
    wer (freiwillig): IDs der Einwohner, die es werden sollen; passt die Auswahl nicht (mehr): 'auswahl' (leute) */
export function kannAusbilden(z, einheit, wer) {
  const def = einheitVon(einheit);
  if (!def) return nein('unbekannt');
  const k = kaserne(z);
  if (!k) return nein('keine-kaserne');
  if (k.status !== 'aktiv') return nein('im-bau');
  if (def.abForum > z.forum.stufe) return nein('forum-stufe', { abForum: def.abForum });
  const ort = ortFehlt(z, def);
  if (ort) return ort;
  const leute = leuteJe(einheit);
  if (unterWaffen(z) + leute > soldatenGrenze(z)) return nein('zu-viele-soldaten', { grenze: soldatenGrenze(z) });
  if (!findeRekruten(z, leute)) return leute > 1 ? nein('keine-einwohner', { leute }) : nein('keine-einwohner');
  const f = fehlt(z, def.kosten);
  for (const ware in f) return nein('zu-teuer', { fehlt: f });
  if (wer !== undefined && !gewaehlte(z, wer, leute)) return nein('auswahl', { leute });
  const aus = { ok: true, kosten: def.kosten, dauer: Math.ceil(def.ausbildung / ausbildungTempo(z)) };
  if (leute > 1) aus.leute = leute;
  return aus;
}

/** Beginnt die Ausbildung: nimmt die Kosten und `leute` Einwohner (sie verlassen sofort ihre Arbeit) – die mit den IDs in wer,
    ohne Angabe die Geeignetsten (findeRekrut).
    → { ok, einwohner (der Erste), helfer [weitere] } */
export function bildeAus(z, einheit, wer) {
  const p = kannAusbilden(z, einheit, wer);
  if (!p.ok) return p;
  const def = EINHEITEN[einheit], leute = leuteJe(einheit), alle = wer !== undefined ? gewaehlte(z, wer, leute) : findeRekruten(z, leute);
  nimm(z, def.kosten);
  for (const e of alle) { nimmAusArbeit(z, e); e.rolle = 'rekrut'; }
  const [e, ...helfer] = alle;
  const eintrag = { einheit, einwohner: e.id, rest: def.ausbildung, dauer: def.ausbildung, kosten: { ...def.kosten } };
  if (helfer.length) eintrag.helfer = helfer.map(h => h.id);
  schlange(kaserne(z)).push(eintrag);
  return helfer.length ? { ok: true, einwohner: e, helfer } : { ok: true, einwohner: e };
}

/** Bricht eine Ausbildung ab (nr = Stelle in ausbildungsListe). Der Rekrut wird wieder frei, die Kosten kommen zurück. */
export function brichAusbildungAb(z, nr) {
  const k = kaserne(z);
  const a = k && Array.isArray(k.ausbildung) ? k.ausbildung[nr] : null;
  if (!a) return nein('unbekannt');
  k.ausbildung.splice(nr, 1);
  for (const id of idsVon(a)) {
    const e = z.einwohner.find(e => e.id === id);
    if (e && e.rolle === 'rekrut') e.rolle = 'frei';
  }
  erstatte(z, a);
  return { ok: true };
}

/* Alle Einwohner-IDs eines Eintrags der Warteschlange. */
function idsVon(a) { return [a.einwohner, ...(Array.isArray(a.helfer) ? a.helfer : [])]; }

/** Entlässt eine Einheit: Ihre `leute` Einwohner werden wieder frei (die zuletzt Zugezogenen). Es kommt nichts zurück.
    → { ok, einwohner (der Erste), leute [alle] } */
export function entlasse(z, einheit) {
  if (!einheitVon(einheit)) return nein('unbekannt');
  if (soldaten(z)[einheit] < 1) return nein('nicht-moeglich');
  const leute = [];
  for (let i = z.einwohner.length - 1; i >= 0 && leute.length < leuteJe(einheit); i--) {
    const k = z.einwohner[i];
    if (k.rolle === 'soldat' && k.einheit === einheit) leute.push(k);
  }
  for (const e of leute) { e.rolle = 'frei'; e.einheit = null; }
  zaehler(z).entlassen++;
  return { ok: true, einwohner: leute[0], leute };
}

/** Fertige Einheiten je Typ: { wache: n, bogenschuetze: n, …, rammbock: n, katapult: n } – Einwohner ÷ leute, abgerundet.
    Nur wer im Dorf ist (nicht auf dem Feldzug). */
export function soldaten(z) {
  const aus = {};
  for (const id of EINHEITEN_IDS) aus[id] = 0;
  for (const e of z.einwohner) {
    if (e.rolle === 'soldat' && Object.prototype.hasOwnProperty.call(aus, e.einheit)) aus[e.einheit]++;
  }
  for (const id of EINHEITEN_IDS) if (leuteJe(id) > 1) aus[id] = Math.floor(aus[id] / leuteJe(id));
  return aus;
}

/** Warteschlange der Kaserne: [ { einheit, rest, dauer } ] – der Erste wird gerade ausgebildet. In echten Takten (Ausbaustufe eingerechnet). */
export function ausbildungsListe(z) {
  const k = kaserne(z);
  if (!k || !Array.isArray(k.ausbildung)) return [];
  const tempo = ausbildungTempo(z);
  return k.ausbildung.map(a => ({ einheit: a.einheit, rest: Math.ceil(a.rest / tempo), dauer: Math.ceil(a.dauer / tempo) }));
}

/** Ein Takt: Der Erste in der Warteschlange wird ausgebildet (nur in fertiger Kaserne). */
export function taktMilitaer(z) {
  const k = kaserne(z);
  const liste = k && Array.isArray(k.ausbildung) ? k.ausbildung : null;
  if (z.zeit.takt % 50 === 0) raeumeAuf(z, liste);
  if (!liste || liste.length === 0 || k.status !== 'aktiv') return;
  const a = liste[0];
  a.rest -= ausbildungTempo(z);
  if (a.rest > 0) return;
  liste.shift();
  const alle = idsVon(a).map(id => z.einwohner.find(e => e.id === id));
  if (alle.some(e => !e)) {                         // ein Rekrut ist inzwischen fortgezogen
    for (const e of alle) if (e && e.rolle === 'rekrut') e.rolle = 'frei';
    erstatte(z, a);
    return;
  }
  for (const k of alle) { nimmAusArbeit(z, k); k.rolle = 'soldat'; k.einheit = a.einheit; }
  const e = alle[0];
  const s = zaehler(z);
  s.ausgebildet[a.einheit] = (s.ausgebildet[a.einheit] || 0) + 1;
  bus.melde('einheit-ausgebildet', { einwohner: e, einheit: a.einheit });
}

function erstatte(z, a) { for (const ware in a.kosten || {}) gib(z, ware, a.kosten[ware]); }

/** Ab und zu aufräumen. Die Warteschlange ist die Wahrheit:
    - Wer darin steht, ist Rekrut (auch wenn ihm inzwischen jemand eine andere Rolle gegeben hat).
    - Einträge ohne Einwohner fallen weg (er ist fortgezogen), die Kosten kommen zurück.
    - Rekruten ohne Eintrag (Kaserne weg) werden wieder freie Einwohner. */
function raeumeAuf(z, liste) {
  if (liste) {
    for (let i = liste.length - 1; i >= 0; i--) {
      const a = liste[i];
      const alle = idsVon(a).map(id => z.einwohner.find(e => e.id === id));
      if (alle.some(e => !e)) {
        liste.splice(i, 1); erstatte(z, a);
        for (const e of alle) if (e && e.rolle === 'rekrut') e.rolle = 'frei';
        continue;
      }
      if (alle[0].rolle === 'soldat') { liste.splice(i, 1); continue; }
      for (const e of alle) if (e.rolle !== 'rekrut') { nimmAusArbeit(z, e); e.rolle = 'rekrut'; }
    }
  }
  for (const e of z.einwohner) {
    if (e.rolle !== 'rekrut') continue;
    if (!liste || !liste.some(a => idsVon(a).includes(e.id))) e.rolle = 'frei';
  }
  /* Einheiten aus mehreren Leuten: ein Rest, der keine ganze Einheit ergibt, wird wieder frei */
  for (const id of EINHEITEN_IDS) {
    const n = leuteJe(id);
    if (n <= 1) continue;
    const da = z.einwohner.filter(e => e.rolle === 'soldat' && e.einheit === id);
    for (let i = 0; i < da.length % n; i++) { da[da.length - 1 - i].rolle = 'frei'; da[da.length - 1 - i].einheit = null; }
  }
}
