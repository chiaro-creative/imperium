/* Form des Flusses am Südrand des Dorfs (KONZEPT 13.7). Reine Rechnung ohne Browser (wird in Node getestet).

   Der Fluss fließt von West nach Ost knapp unter der Karte: Die letzte Kachelreihe der Karte (51) ist Ufer, das
   Wasser liegt in den Reihen 52 bis 54 (dorf/hafen.js: FLUSS). Das Ufer ist leicht geschwungen – alle Wellen haben
   eine Länge, die FLUSS_P teilt, damit das gemalte Band (flussbild.js) sich ohne Naht wiederholen kann. FLUSS_P ist
   so gewählt, dass auch der Außenwald dort nach genau FLUSS_P Pixeln gleich weitergeht (WALD_P = 1024, WALD_S = 256:
   nach vier Mustern ist der Versatz wieder null).

   Zonen von Nord nach Süd an der Stelle x (alle Werte in Weltpixeln):
     lichtungNord(x)  hier weicht der Wald zurück, darunter Uferwiese
     kiesNord(x)      Kies und Schilf am Nordufer
     wasserNord(x)    Wasserkante Nord
     wasserSued(x)    Wasserkante Süd
     kiesSued(x)      Ende des Kieses am Südufer
     lichtungSued(x)  darunter beginnt wieder Wald */

import { KACHEL } from '../../kern/konstanten.js';

export const FLUSS_P = 4096;             // Länge, nach der sich der Fluss wiederholt
const W = 2 * Math.PI / FLUSS_P;

/** Mitte des Hafens in Weltpixeln (dorf/hafen.js: Kacheln 24–27) – dort ist das Ufer ruhig und ohne Schilf. */
export const HAFEN_MITTE_X = 26 * KACHEL;

/* Vor dem Hafen liegt das Nordufer ruhig und gerade (dort steht die Kaimauer im Wasser): 0 am Hafen, 1 weit weg. */
function ruhe(x) {
  let d = Math.abs((((x - HAFEN_MITTE_X) % FLUSS_P) + FLUSS_P) % FLUSS_P);
  d = Math.min(d, FLUSS_P - d);
  const a = Math.max(0, Math.min(1, (d - 80) / 170));
  return a * a * (3 - 2 * a);
}

/** Wasserkante Nord: um 1663 (knapp unter der Kartengrenze 1664), etwa ±9 Pixel geschwungen, am Hafen gerade.
    Nie über 1653: Die Uferreihe 51 (Mitte 1648) bleibt trocken. */
export function wasserNord(x) {
  const welle = 5.2 * Math.sin(5 * W * x + 0.7) + 2.6 * Math.sin(13 * W * x + 2.1) + 1.2 * Math.sin(29 * W * x);
  return 1663 + welle * ruhe(x) - 4 * (1 - ruhe(x));
}

/** Wasserkante Süd: etwa drei Kacheln unter der Nordkante, stärker geschwungen (der Fluss wird breiter und schmaler). */
export function wasserSued(x) {
  return 1760 + 9 * Math.sin(4 * W * x + 1.9) + 4.5 * Math.sin(11 * W * x + 0.4) + 1.8 * Math.sin(23 * W * x + 3);
}

/** Mitte der tiefen Rinne: pendelt zwischen den Ufern (0 = Nordkante, 1 = Südkante). */
export function rinne(x) { return 0.5 + 0.2 * Math.sin(3 * W * x + 2.4) + 0.08 * Math.sin(10 * W * x + 1.1); }

export function kiesNord(x) { return wasserNord(x) - 3 - 4 * (Math.sin(13 * W * x + 1) + 1) - 3 * Math.max(0, Math.sin(6 * W * x + 0.2)); }
export function kiesSued(x) { return wasserSued(x) + 3 + 4 * (Math.sin(17 * W * x + 2) + 1) + 6 * Math.max(0, Math.sin(5 * W * x + 1.4)); }

/** Bis hierher (von Norden) steht Wald oder Feld; darunter liegt die Uferwiese. */
export function lichtungNord(x) { return wasserNord(x) - 56 - 7 * Math.sin(5 * W * x + 0.3) - 4 * Math.sin(14 * W * x + 1.7); }
export function lichtungSued(x) { return wasserSued(x) + 44 + 8 * Math.sin(4 * W * x + 2.6) + 4 * Math.sin(15 * W * x + 0.9); }

/** Gemaltes Band: von hier bis dort malt flussbild.js über den Boden (darüber reichen Kronen des Walds nicht hinein). */
export const BAND_Y0 = 1520, BAND_Y1 = 1888;

/** Steht ein Ding der Natur (Fußpunkt x, y) zu nah am Fluss? Dort weicht der Wald (Bäume, Sträucher, Felsen). */
export function amFluss(x, y) {
  return y > lichtungNord(x) - 6 && y < lichtungSued(x) + 4;
}

/* Lichtung um den Hafen (nur wenn einer steht oder gebaut wird): von der Straße nach Norden bis ans Wasser.
   Etwas größer als der Hafen selbst, damit keine Krone in sein Bild ragt. */
const LICHTUNG = { x0: 23 * KACHEL - 30, x1: 28 * KACHEL + 30, y0: 47 * KACHEL - 4 };

/** Liegt der Fußpunkt in der Lichtung des Hafens? */
export function inHafenLichtung(x, y) {
  return x > LICHTUNG.x0 && x < LICHTUNG.x1 && y > LICHTUNG.y0;
}

/** Wie weit ein Pixel in der Lichtung liegt (für den weichen Rand im Boden): > 0 innen, < 0 außen, in Pixeln. */
export function lichtungTiefe(x, y) {
  const dx = Math.min(x - LICHTUNG.x0, LICHTUNG.x1 - x);
  const dy = y - LICHTUNG.y0;
  /* Straße nach Norden: ein schmaler Streifen gerodeter Boden bis zum Feld */
  const sx = 20 - Math.abs(x - HAFEN_MITTE_X - KACHEL / 2);
  return Math.max(Math.min(dx, dy), y > 30 * KACHEL ? sx : -99);
}
