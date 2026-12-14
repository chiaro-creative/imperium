/* Helfer für die Tests von Dorf A (bauen, produktion, militaer, balance). Enthält selbst keine Tests. */

import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner } from '../src/kern/zustand.js';
import { taktZeit, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { taktBauen, schliesseAn } from '../src/dorf/bauen.js';
import { taktProduktion } from '../src/dorf/produktion.js';
import { taktMilitaer } from '../src/dorf/militaer.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';

/** Frisches Dorf, Uhr auf Mittag des ersten Frühlingstags (also Tag, keine Nacht). */
export function dorf() {
  const z = neuerZustand();
  z.zeit.takt = 600;
  return z;
}

/** Stellt die Uhr: Tag seit Spielbeginn (0 = erster Frühlingstag) und Tageszeit 0 … 1 (ab 0,75 Nacht). */
export function stelleUhr(z, tag, tageszeit = 0.25) { z.zeit.takt = Math.round((tag + tageszeit) * TAKTE_PRO_TAG); }

/** Fertiges Gebäude ohne Kosten hinstellen. */
export function stelle(z, typ, x, y) { return erzeugeGebaeude(z, typ, x, y, 'aktiv'); }

/** Legt die kürzeste Straße von einem Gebäude bis zum Lager oder Forum (Straßenpflicht, dorf/bauen.js: schliesseAn).
    → Zahl der neu gelegten Kacheln, 0 wenn schon verbunden, -1 wenn kein Weg frei ist. */
export function strasseZumLager(z, g) { return schliesseAn(z, g); }

/** Besetzt alle Arbeitsplätze eines Gebäudes mit neuen Einwohnern (so, wie Dorf B es eintragen würde). */
export function besetze(z, g, anzahl = GEBAEUDE[g.typ].arbeitsplaetze || 1) {
  g.arbeiter = [];
  for (let i = 0; i < anzahl; i++) {
    const e = erzeugeEinwohner(z, 800, 800);
    e.rolle = 'arbeiter'; e.arbeit = g.id;
    e.staerke = null;            // ohne Stärke (daten/staerken.js): kein Bonus, damit die Zeiten hier genau stimmen
    g.arbeiter.push(e.id);
  }
  return g;
}

/** Sorgt dafür, dass das Gebäude (noch) einen gültigen Arbeiter hat – auch wenn inzwischen jemand anders
    die Listen angefasst hat (für Abläufe mit spuleVor, in denen alle Teile des Spiels mitlaufen). */
export function sichereArbeiter(z, g) {
  const gueltig = Array.isArray(g.arbeiter) && g.arbeiter.some(id => z.einwohner.some(e => e.id === id && e.rolle !== 'soldat'));
  if (!gueltig) besetze(z, g);
}

/** Nur die Takte von Dorf A (Zeit, Bauen, Produktion, Militär) – unabhängig von den anderen Teams. */
export function takte(z, n) {
  for (let i = 0; i < n; i++) { taktZeit(z); taktBauen(z); taktProduktion(z); taktMilitaer(z); }
}

/** Nur Bauen/Produktion/Militär, die Uhr bleibt stehen (für Messungen bei festem Tageslicht). */
export function arbeite(z, n) {
  for (let i = 0; i < n; i++) { taktBauen(z); taktProduktion(z); taktMilitaer(z); }
}

/** Sammelt Ereignisse des Busses, solange fn läuft. → [ { name, daten } ] */
export function lausche(namen, fn) {
  const liste = [], ab = [];
  for (const name of namen) ab.push(bus.an(name, daten => liste.push({ name, daten })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/** Tiefe Kopie über JSON – genau das, was Speichern und Laden mit dem Zustand macht. */
export function kopie(z) { return JSON.parse(JSON.stringify(z)); }
