/* Kaserne: Einwohner zu Soldaten ausbilden. Vertrag: ARCHITEKTUR.md 5.3.

   Im Zustand (alles JSON):
     kaserne.ausbildung = [ { einheit, einwohner, rest, dauer, kosten } ]   Warteschlange – nur der Erste wird ausgebildet
     einwohner.rolle    = 'rekrut' solange jemand in der Warteschlange steht (er arbeitet dann nirgends mehr),
                          'soldat' wenn er fertig ist (dazu einwohner.einheit)
     z.statistik.militaer = { ausgebildet: { einheit: n }, entlassen }

   Obergrenze: Soldaten und Rekruten zusammen höchstens MILITAER.hoechstAnteil aller Einwohner (daten/einheiten.js).
   Eine ausgebaute Kaserne hebt den Anteil (stufen[].soldatenAnteil) und bildet schneller aus (stufen[].ausbildungTempo,
   daten/gebaeude.js). rest und dauer in der Warteschlange zählen Arbeit; nach außen (ausbildungsListe) echte Takte. */

import { EINHEITEN, EINHEITEN_IDS, MILITAER } from '../daten/einheiten.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { bus } from '../kern/bus.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { fehlt, nimm, gib } from './lager.js';

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

function zaehler(z) {
  let s = z.statistik.militaer;
  if (!s) s = z.statistik.militaer = { ausgebildet: {}, entlassen: 0 };
  return s;
}

/* Die Kaserne, gemerkt bis sich z.rev ändert (es gibt höchstens eine). */
const kasernenMerker = new WeakMap();

function kaserne(z) {
  let m = kasernenMerker.get(z);
  if (!m || m.rev !== z.rev || m.anzahl !== z.gebaeude.length) {
    m = { rev: z.rev, anzahl: z.gebaeude.length, g: z.gebaeude.find(g => g.typ === 'kaserne') || null };
    kasernenMerker.set(z, m);
  }
  return m.g;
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

/** So viele Soldaten (samt Rekruten) darf das Dorf gerade haben. Wer gerade wegzieht (e.fort, setzt Dorf B), zählt nicht mit. */
export function soldatenGrenze(z) {
  let n = 0;
  for (const e of z.einwohner) if (!e.fort) n++;
  return Math.floor(n * soldatenAnteil(z) + 1e-9);      // + 1e-9: 30 × 0,7 ergibt sonst 20,999…
}

/** Wer kann Rekrut werden? Bevorzugt ein freier Einwohner (der erste), sonst ein Arbeiter (der zuletzt Zugezogene);
    von Hand fest Eingeteilte (dorf/zuweisung.js) zuletzt. Innerhalb dieser Stufen geht die Stärke „Kämpfer“ vor. */
function findeRekrut(z) {
  let wahl = null, best = -1;
  for (const e of z.einwohner) {
    if (e.aktion === 'zieht-weg' || e.fort) continue;      // wer gerade wegzieht, wird kein Soldat mehr
    if (e.rolle !== 'frei' && e.rolle !== 'arbeiter') continue;
    const w = (e.rolle === 'frei' ? 4 : e.fest == null ? 2 : 0) + (e.staerke === 'kaempfer' ? 1 : 0);
    if (e.rolle === 'frei' ? w > best : w >= best) { best = w; wahl = e; }
  }
  return wahl;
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

/** Kann eine Einheit ausgebildet werden? Braucht fertige Kaserne, Forum-Stufe, Platz unter der Obergrenze,
    einen Einwohner (frei oder Arbeiter) und die Kosten. → { ok, kosten, dauer } */
export function kannAusbilden(z, einheit) {
  const def = einheitVon(einheit);
  if (!def) return nein('unbekannt');
  const k = kaserne(z);
  if (!k) return nein('keine-kaserne');
  if (k.status !== 'aktiv') return nein('im-bau');
  if (def.abForum > z.forum.stufe) return nein('forum-stufe', { abForum: def.abForum });
  let unterWaffen = 0;
  for (const e of z.einwohner) if (e.rolle === 'soldat' || e.rolle === 'rekrut') unterWaffen++;
  if (unterWaffen >= soldatenGrenze(z)) return nein('zu-viele-soldaten', { grenze: soldatenGrenze(z) });
  if (!findeRekrut(z)) return nein('keine-einwohner');
  const f = fehlt(z, def.kosten);
  for (const ware in f) return nein('zu-teuer', { fehlt: f });
  return { ok: true, kosten: def.kosten, dauer: Math.ceil(def.ausbildung / ausbildungTempo(z)) };
}

/** Beginnt die Ausbildung: nimmt die Kosten und einen Einwohner (er verlässt sofort seine Arbeit).
    → { ok, einwohner } */
export function bildeAus(z, einheit) {
  const p = kannAusbilden(z, einheit);
  if (!p.ok) return p;
  const def = EINHEITEN[einheit], e = findeRekrut(z);
  nimm(z, def.kosten);
  nimmAusArbeit(z, e);
  e.rolle = 'rekrut';
  schlange(kaserne(z)).push({ einheit, einwohner: e.id, rest: def.ausbildung, dauer: def.ausbildung, kosten: { ...def.kosten } });
  return { ok: true, einwohner: e };
}

/** Bricht eine Ausbildung ab (nr = Stelle in ausbildungsListe). Der Rekrut wird wieder frei, die Kosten kommen zurück. */
export function brichAusbildungAb(z, nr) {
  const k = kaserne(z);
  const a = k && Array.isArray(k.ausbildung) ? k.ausbildung[nr] : null;
  if (!a) return nein('unbekannt');
  k.ausbildung.splice(nr, 1);
  const e = z.einwohner.find(e => e.id === a.einwohner);
  if (e && e.rolle === 'rekrut') e.rolle = 'frei';
  erstatte(z, a);
  return { ok: true };
}

/** Entlässt einen Soldaten dieser Einheit: Er wird wieder freier Einwohner. Es kommt nichts zurück. */
export function entlasse(z, einheit) {
  if (!einheitVon(einheit)) return nein('unbekannt');
  let e = null;
  for (const k of z.einwohner) if (k.rolle === 'soldat' && k.einheit === einheit) e = k;   // der zuletzt Zugezogene
  if (!e) return nein('nicht-moeglich');
  e.rolle = 'frei';
  e.einheit = null;
  zaehler(z).entlassen++;
  return { ok: true, einwohner: e };
}

/** Fertige Soldaten je Einheit: { wache: n, bogenschuetze: n, speertraeger: n } */
export function soldaten(z) {
  const aus = {};
  for (const id of EINHEITEN_IDS) aus[id] = 0;
  for (const e of z.einwohner) {
    if (e.rolle === 'soldat' && Object.prototype.hasOwnProperty.call(aus, e.einheit)) aus[e.einheit]++;
  }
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
  const e = z.einwohner.find(e => e.id === a.einwohner);
  if (!e) { erstatte(z, a); return; }               // der Rekrut ist inzwischen fortgezogen
  nimmAusArbeit(z, e);
  e.rolle = 'soldat';
  e.einheit = a.einheit;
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
      const e = z.einwohner.find(e => e.id === a.einwohner);
      if (!e) { liste.splice(i, 1); erstatte(z, a); continue; }
      if (e.rolle === 'soldat') { liste.splice(i, 1); continue; }
      if (e.rolle !== 'rekrut') { nimmAusArbeit(z, e); e.rolle = 'rekrut'; }
    }
  }
  for (const e of z.einwohner) {
    if (e.rolle !== 'rekrut') continue;
    if (!liste || !liste.some(a => a.einwohner === e.id)) e.rolle = 'frei';
  }
}
