/* Raster: Wer steht auf welcher Kachel? Wird aus z.gebaeude aufgebaut und gemerkt,
   bis sich z.rev ändert (siehe geaendert() in zustand.js). Nur lesen, nichts verändern. */

import { KACHEL, KARTE } from './konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { feldGroesse } from '../daten/forum.js';

const merker = new WeakMap();

function hole(z) {
  let m = merker.get(z);
  if (!m || m.rev !== z.rev) {
    const feld = new Array(KARTE * KARTE).fill(null);
    for (const g of z.gebaeude) {
      const def = GEBAEUDE[g.typ];
      for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
        const x = g.x + dx, y = g.y + dy;
        if (x >= 0 && y >= 0 && x < KARTE && y < KARTE) feld[y * KARTE + x] = g;
      }
    }
    m = { rev: z.rev, feld };
    merker.set(z, m);
  }
  return m;
}

/** Liegt die Kachel auf der Karte? */
export function inKarte(x, y) { return x >= 0 && y >= 0 && x < KARTE && y < KARTE; }

/** Das bebaubare Feld (wächst mit dem Forum): { x0, y0, x1, y1, groesse } – Grenzen einschließlich. */
export function baufeld(z) {
  const groesse = feldGroesse(z.forum.stufe);
  const x0 = (KARTE - groesse) / 2;
  return { x0, y0: x0, x1: x0 + groesse - 1, y1: x0 + groesse - 1, groesse };
}

export function imBaufeld(z, x, y) {
  const f = baufeld(z);
  return x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1;
}

/** Gebäude auf der Kachel oder null. */
export function gebaeudeAuf(z, x, y) { return inKarte(x, y) ? hole(z).feld[y * KARTE + x] : null; }

export function hatWeg(z, x, y) { return !!z.wege[x + ',' + y]; }

/** Kachel im Baufeld und ohne Gebäude (ein Weg darf dort liegen). */
export function istFrei(z, x, y) { return imBaufeld(z, x, y) && !gebaeudeAuf(z, x, y); }

/** Dürfen Figuren über die Kachel laufen? (auf der ganzen Karte, auch außerhalb des Baufelds) */
export function begehbar(z, x, y) {
  if (!inKarte(x, y)) return false;
  const g = gebaeudeAuf(z, x, y);
  return !g || !!GEBAEUDE[g.typ].begehbar;
}

/** Nachbarn als Bitmaske: 1 = oben, 2 = rechts, 4 = unten, 8 = links.
    pruef(gebaeudeOderNull, x, y) entscheidet, ob ein Nachbar zählt. Für Mauern, Wege, Gräben. */
export function nachbarMaske(z, x, y, pruef) {
  let m = 0;
  if (pruef(gebaeudeAuf(z, x, y - 1), x, y - 1)) m |= 1;
  if (pruef(gebaeudeAuf(z, x + 1, y), x + 1, y)) m |= 2;
  if (pruef(gebaeudeAuf(z, x, y + 1), x, y + 1)) m |= 4;
  if (pruef(gebaeudeAuf(z, x - 1, y), x - 1, y)) m |= 8;
  return m;
}

/** Mitte der Grundfläche eines Gebäudes in Weltpixeln. */
export function gebaeudeMitte(g) {
  const def = GEBAEUDE[g.typ];
  return { x: (g.x + def.b / 2) * KACHEL, y: (g.y + def.t / 2) * KACHEL };
}

/** Weltpixel → Kachel. */
export function kachelVon(px) { return Math.floor(px / KACHEL); }

/** Die Tür eines Gebäudes: Mitte der Unterkante. x, y = Punkt in Weltpixeln knapp vor der Tür,
    kx, ky = Kachel davor (dorthin führt die Wegsuche). */
export function tuer(g) {
  const def = GEBAEUDE[g.typ];
  return {
    x: (g.x + def.b / 2) * KACHEL, y: (g.y + def.t) * KACHEL + 6,
    kx: g.x + Math.floor(def.b / 2), ky: g.y + def.t
  };
}
