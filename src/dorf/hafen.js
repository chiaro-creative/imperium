/* Fluss und Hafen im Dorf (KONZEPT 13.7).

   Der Fluss fließt am Südrand von West nach Ost, knapp außerhalb der Karte: Die Kachelreihe 51 (die letzte der Karte)
   ist Ufer und begehbar, das Wasser liegt in den Reihen 52 bis 54 (FLUSS). Dort kann niemand gehen und nichts stehen.
   Wie er aussieht: grafik/welt/fluss.js und flussbild.js.

   Der Hafen (GEBAEUDE.hafen, 4×3) steht immer am selben Platz (def.festerPlatz): Kacheln x 24–27, y 48–50, also mittig
   am Nordufer, außerhalb auch des größten Baufelds (Forum 7/8: Reihen 4–47) und direkt daran angrenzend. Seine Tür
   (Mitte der Unterkante) ist die Uferkachel (26, 51) auf dem Kai; der Steg ragt von dort ins Wasser.
   Mit dem Hafen entsteht von selbst eine Straße in Spalte 26 vom Hafen nach Norden bis an den Rand des Baufelds
   (nur die Kacheln außerhalb des Felds). Sie kostet nichts und lässt sich nicht entfernen, solange sie außerhalb des
   Felds liegt; wächst das Feld über sie, ist sie eine gewöhnliche Straße. Den Anschluss im Feld bis zum Lager legt der
   Spieler selbst (Straßenpflicht, bauen.js: hatLagerAnschluss). Wird der Hafen abgerissen, verschwindet der Teil
   außerhalb des Felds mit ihm.

   Für andere Teile des Spiels: hatHafen(z) – steht ein fertiger Hafen? (Seewege, Handel, Garum) */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { KARTE } from '../kern/konstanten.js';
import { baufeld, gebaeudeAuf, hatWeg, inKarte } from '../kern/raster.js';

/* wie geaendert() in kern/zustand.js – hier selbst, weil zustand.js beim Laden richteHafenEin aufruft */
const geaendert = z => { z.rev = (z.rev || 0) + 1; };

/** Wasser des Flusses: Kachelreihen y0 … y1 (über die ganze Breite und darüber hinaus); ufer = begehbare Uferreihe. */
export const FLUSS = { y0: KARTE, y1: KARTE + 2, ufer: KARTE - 1 };

/** Spalte der Straße vom Hafen nach Norden (unter der Tür des Hafens). */
export const HAFEN_STRASSE_X = 26;

/** Liegt die Kachel im Wasser? */
export function istFluss(x, y) { return y >= FLUSS.y0 && y <= FLUSS.y1; }

/** Fester Platz eines Typs ({ x, y } = linke obere Kachel) oder null, wenn man ihn frei setzt. */
export function festerPlatz(typ) {
  const def = Object.prototype.hasOwnProperty.call(GEBAEUDE, typ) ? GEBAEUDE[typ] : null;
  return def && def.festerPlatz ? def.festerPlatz : null;
}

/* Typen mit festem Platz (heute nur der Hafen). */
const FESTE_TYPEN = Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].festerPlatz);

/** Welcher Typ hat seinen festen Platz auf dieser Kachel? → Typ oder null. Seit dem Roden (dorf/rodung.js) kann das
    Baufeld nach Süden bis ans Ufer wachsen; dann liegt der Platz des Hafens im Feld und bleibt für ihn frei. */
export function festerPlatzAuf(x, y) {
  for (const typ of FESTE_TYPEN) {
    const p = GEBAEUDE[typ].festerPlatz, def = GEBAEUDE[typ];
    if (x >= p.x && y >= p.y && x < p.x + def.b && y < p.y + def.t) return typ;
  }
  return null;
}

/** Der Hafen (auch als Baustelle) oder null. */
export function hafenVon(z) { return z.gebaeude.find(g => g.typ === 'hafen') || null; }

/** Friert die Arbeit dieses Gebäudes im Winter ein? (KONZEPT 14.8: der Fluss ist zu, der Hafen fängt keinen Fisch.)
    Die Zeit prüft der Aufrufer (dorf/produktion.js: lage().winter, welt/winter.js: istWinter). */
export function friertZu(typ) { return typ === 'hafen'; }

/** Steht ein fertiger Hafen? (Baustelle zählt nicht; im Ausbau fährt er weiter.) */

export function hatHafen(z) {
  return z.gebaeude.some(g => g.typ === 'hafen' && g.status !== 'bau');
}

/** Prüft den Platz eines Gebäudes mit festem Platz (für kannBauen). → null (passt) oder ein grund-Code:
    'fester-platz' (nicht dieser Platz), 'belegt', 'nicht-moeglich' (Wasser oder außerhalb der Karte). */
export function pruefeFestenPlatz(z, typ, x, y) {
  const platz = festerPlatz(typ), def = GEBAEUDE[typ];
  if (!platz) return null;
  if (x !== platz.x || y !== platz.y) return 'fester-platz';
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
    if (!inKarte(x + dx, y + dy) || istFluss(x + dx, y + dy)) return 'nicht-moeglich';
    if (gebaeudeAuf(z, x + dx, y + dy)) return 'belegt';
  }
  return null;
}

/** Die Kacheln der festen Straße, die außerhalb des Baufelds liegen: [[x, y], …] von Norden nach Süden.
    typ = Gebäude mit festem Platz (heute nur 'hafen'). Leer, wenn der Hafen ans Feld grenzt. */
export function festeStrasse(z, typ = 'hafen') {
  const platz = festerPlatz(typ);
  if (!platz) return [];
  const f = baufeld(z), aus = [];
  for (let y = f.y1 + 1; y < platz.y; y++) aus.push([HAFEN_STRASSE_X, y]);
  return aus;
}

/** Gehört die Straße auf dieser Kachel zum Hafen (außerhalb des Felds)? Dann kann man sie nicht entfernen. */
export function istFesteStrasse(z, x, y) {
  if (x !== HAFEN_STRASSE_X || !hatWeg(z, x, y) || !hafenVon(z)) return false;
  return festeStrasse(z).some(([sx, sy]) => sx === x && sy === y);
}

/** Legt die feste Straße (beim Bau des Hafens, beim Laden). Gibt die Zahl der neuen Kacheln zurück. */
export function legeFesteStrasse(z, typ = 'hafen') {
  let n = 0;
  for (const [x, y] of festeStrasse(z, typ)) {
    if (gebaeudeAuf(z, x, y) || z.wege[x + ',' + y]) continue;
    z.wege[x + ',' + y] = 1;
    n++;
  }
  if (n) geaendert(z);
  return n;
}

/** Nimmt den Teil der festen Straße außerhalb des Felds wieder weg (nach dem Abriss des Hafens). */
export function raeumeFesteStrasse(z, typ = 'hafen') {
  let n = 0;
  for (const [x, y] of festeStrasse(z, typ)) if (z.wege[x + ',' + y]) { delete z.wege[x + ',' + y]; n++; }
  if (n) geaendert(z);
  return n;
}

/** Für geladene Spielstände: Ein Hafen steht an seinem festen Platz und hat seine Straße. Alte Stände ohne Hafen
    bleiben, wie sie sind – der Fluss ist einfach da. */
export function richteHafenEin(z) {
  const g = hafenVon(z);
  if (!g) return;
  const platz = festerPlatz('hafen');
  if (g.x !== platz.x || g.y !== platz.y) {
    const def = GEBAEUDE.hafen;
    let frei = true;
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
      const n = gebaeudeAuf(z, platz.x + dx, platz.y + dy);
      if (n && n !== g) frei = false;
    }
    if (frei) { g.x = platz.x; g.y = platz.y; geaendert(z); }
  }
  legeFesteStrasse(z);
}
