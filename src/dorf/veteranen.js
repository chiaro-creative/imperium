/* Veteranen (KONZEPT 14.5): Jeder Soldat zählt die Kämpfe, die er überlebt – Feldzug und Verteidigung bei einem
   Überfall. Ab VETERANEN.erfahrenAb ist er „erfahren“ (+10 % Stärke), ab VETERANEN.veteranAb „Veteran“ (+20 %) und
   bekommt einen festen Beinamen („Marcus der Standhafte“). Docs: doku/veteranen-chronik.md

   Im Zustand (am Einwohner, alles JSON, fehlt in alten Spielständen = 0 Kämpfe):
     e.kaempfe   überlebte Kämpfe (Zahl)
     e.beiname   Beiname als Wort aus BEINAMEN (nur Veteranen; einmal vergeben, bleibt für immer – auch nach dem Entlassen)
   Wer fällt, bestimmt welt/welt.js wie bisher; dieses Modul schützt niemanden.

   Die Stärke wirkt über einen Faktor je Einheit: der Durchschnitt aller Einwohner dieser Einheit, die kämpfen
   (bei Rammbock und Katapult also der Durchschnitt der Mannschaft). welt/kampf.js armeeWert nimmt ihn als
   Option `erfahrung` { einheit: Faktor }. Reine Logik, ohne Browser. */

import { bus } from '../kern/bus.js';
import { festerZufall } from '../kern/zufall.js';
import { istFrau } from '../daten/namen.js';

export const VETERANEN = {
  erfahrenAb: 2,          // überlebte Kämpfe
  veteranAb: 5,
  erfahrenBonus: 0.10,    // Stärke + 10 %
  veteranBonus: 0.20      // Stärke + 20 %
};

/** Beinamen der Veteranen (nach dem Artikel: „der Standhafte“, „die Standhafte“). */
export const BEINAMEN = [
  'Standhafte', 'Tapfere', 'Eiserne', 'Unbeugsame', 'Wachsame', 'Kühne', 'Schnelle', 'Alte', 'Grimmige', 'Treue',
  'Listige', 'Stille', 'Unerschrockene', 'Zähe', 'Flinke', 'Starke', 'Narbige', 'Ruhige', 'Harte', 'Wilde',
  'Unverwundbare', 'Furchtlose', 'Laute', 'Beharrliche'
];

const zahl = v => typeof v === 'number' && Number.isFinite(v);

/** Überlebte Kämpfe eines Einwohners (alte Spielstände: 0). */
export function kaempfeVon(e) { return e && zahl(e.kaempfe) && e.kaempfe > 0 ? Math.floor(e.kaempfe) : 0; }

/** Rang nach den überlebten Kämpfen: null | 'erfahren' | 'veteran'. */
export function rangNach(kaempfe) {
  if (kaempfe >= VETERANEN.veteranAb) return 'veteran';
  if (kaempfe >= VETERANEN.erfahrenAb) return 'erfahren';
  return null;
}

/** Rang eines Einwohners: null | 'erfahren' | 'veteran'. */
export function rangVon(e) { return rangNach(kaempfeVon(e)); }

/** Stärke-Faktor eines Einwohners: 1, 1,1 oder 1,2. */
export function staerkeFaktor(e) {
  const r = rangVon(e);
  return r === 'veteran' ? 1 + VETERANEN.veteranBonus : r === 'erfahren' ? 1 + VETERANEN.erfahrenBonus : 1;
}

/** Name samt Beiname aus den Teilen { name, beiname?, w? } (so stehen Gefallene in Berichten und in der Chronik). */
export function vollerName(t) {
  if (!t) return '';
  const name = t.name || '';
  return t.beiname ? name + (t.w ? ' die ' : ' der ') + t.beiname : name;
}

/** Die Teile des Namens eines Einwohners: { name, beiname?, w? } – Beiname nur bei Veteranen. */
export function namensTeile(e) {
  const t = { name: (e && e.name) || '' };
  if (e && rangVon(e) === 'veteran' && typeof e.beiname === 'string' && e.beiname) t.beiname = e.beiname;
  if (e && istFrau(e.aussehen)) t.w = 1;
  return t;
}

/** Name zum Anzeigen: „Marcus der Standhafte“ bei Veteranen, sonst der Name. */
export function anzeigeName(e) { return vollerName(namensTeile(e)); }

/* Beiname über die Saat des Spielstands und die Nummer des Einwohners (dreht z.saat nicht weiter). Ist er schon an
   einen anderen Veteranen vergeben, der nächste freie der Liste. */
function waehleBeiname(z, e, vergeben) {
  const rnd = festerZufall(((z.saat | 0) ^ Math.imul((e.id | 0) + 7919, 0x85EBCA6B)) | 0);
  const start = Math.floor(rnd() * BEINAMEN.length);
  for (let i = 0; i < BEINAMEN.length; i++) {
    const b = BEINAMEN[(start + i) % BEINAMEN.length];
    if (!vergeben.has(b)) return b;
  }
  return BEINAMEN[start];
}

/* Alle Einwohner samt Feldzug und Spähern (wie kern/zustand.js). */
function alleLeute(z) {
  const aus = Array.isArray(z.einwohner) ? z.einwohner.slice() : [];
  const w = z.welt;
  if (w && w.feldzug && Array.isArray(w.feldzug.leute)) aus.push(...w.feldzug.leute);
  if (w && Array.isArray(w.spaeher)) for (const s of w.spaeher) if (s && s.einwohner && typeof s.einwohner === 'object') aus.push(s.einwohner);
  return aus;
}

/** Zählt für alle diese Einwohner einen überlebten Kampf. Wer dabei einen Rang erreicht, steht in der Rückgabe;
    ein neuer Veteran bekommt seinen Beinamen. Gemeldet wird erst mit meldeBefoerderte (nach dem Bericht des Kampfs).
    → [ { id, name (voller Name), rang, teile { name, beiname?, w? } } ] */
export function zaehleUeberlebt(z, leute) {
  const neu = [];
  let vergeben = null;
  for (const e of leute || []) {
    if (!e || typeof e !== 'object') continue;
    const vorher = rangVon(e);
    e.kaempfe = kaempfeVon(e) + 1;
    const jetzt = rangVon(e);
    if (jetzt === 'veteran' && !(typeof e.beiname === 'string' && e.beiname)) {
      if (!vergeben) {
        vergeben = new Set();
        for (const a of alleLeute(z)) if (a !== e && typeof a.beiname === 'string') vergeben.add(a.beiname);
      }
      e.beiname = waehleBeiname(z, e, vergeben);
      vergeben.add(e.beiname);
    }
    if (jetzt && jetzt !== vorher) {
      const teile = namensTeile(e);
      neu.push({ id: e.id, name: vollerName(teile), rang: jetzt, teile });
    }
  }
  return neu;
}

/** Meldet die Beförderten: Ereignis 'veteran' { id, name, rang, teile } je Einwohner (KONZEPT 14.9; teile ist ein
    Zusatz für die Chronik). */
export function meldeBefoerderte(liste) {
  for (const b of liste || []) bus.melde('veteran', { id: b.id, name: b.name, rang: b.rang, teile: b.teile });
}

/** Mittlerer Stärke-Faktor je Einheit dieser Einwohner (nur Soldaten mit Einheit). → { einheit: Faktor } – Einheiten,
    deren Leute alle ohne Rang sind, stehen mit 1 darin. */
export function erfahrungVon(leute) {
  const summe = {}, n = {};
  for (const e of leute || []) {
    if (!e || !e.einheit) continue;
    summe[e.einheit] = (summe[e.einheit] || 0) + staerkeFaktor(e);
    n[e.einheit] = (n[e.einheit] || 0) + 1;
  }
  const aus = {};
  for (const id in summe) aus[id] = Math.round(summe[id] / n[id] * 1000) / 1000;
  return aus;
}

/** Faktor je Einheit für alle Soldaten im Dorf (Verteidigung). */
export function erfahrungImDorf(z) {
  return erfahrungVon((z && z.einwohner || []).filter(e => e && e.rolle === 'soldat' && !e.fort));
}

/** Faktor je Einheit für genau die Soldaten, die ein Feldzug mit diesen Truppen mitnähme – dieselbe Wahl wie
    welt/welt.js holeSoldaten (die zuletzt Gekommenen zuerst, anzahl × leute Einwohner je Einheit).
    leuteJe = Funktion Einheit → Leute je Einheit. */
export function erfahrungFuerTrupps(z, trupps, leuteJe) {
  const wahl = [];
  if (!z || !Array.isArray(z.einwohner)) return {};
  for (const id in trupps || {}) {
    const soll = Math.max(0, Math.floor(trupps[id] || 0)) * leuteJe(id);
    let n = 0;
    for (let i = (z.einwohner || []).length - 1; i >= 0 && n < soll; i--) {
      const e = z.einwohner[i];
      if (e && e.rolle === 'soldat' && e.einheit === id && !e.fort) { wahl.push(e); n++; }
    }
  }
  return erfahrungVon(wahl);
}

/** Gefallene für Berichte: Erfahrene und Veteranen beim Namen, die übrigen als Zahl.
    → { namen: [ { name, beiname?, w?, rang } ] (Veteranen zuerst, höchstens hoechstens), uebrige } oder null (niemand) */
export function gefalleneAus(tote, hoechstens = 6) {
  const liste = (tote || []).filter(e => e && typeof e === 'object');
  if (!liste.length) return null;
  const benannt = liste.filter(e => rangVon(e))
    .sort((a, b) => kaempfeVon(b) - kaempfeVon(a) || (a.id | 0) - (b.id | 0))
    .slice(0, hoechstens);
  const namen = benannt.map(e => ({ ...namensTeile(e), rang: rangVon(e) }));
  return { namen, uebrige: liste.length - namen.length };
}

/** Zahlen für die Kaserne: { erfahren, veteran } je Einheit im Dorf (in Einwohnern). */
export function raengeJeEinheit(z) {
  const aus = {};
  for (const e of z.einwohner || []) {
    if (!e || e.rolle !== 'soldat' || e.fort || !e.einheit) continue;
    const r = rangVon(e);
    if (!r) continue;
    const t = aus[e.einheit] || (aus[e.einheit] = { erfahren: 0, veteran: 0 });
    t[r]++;
  }
  return aus;
}
