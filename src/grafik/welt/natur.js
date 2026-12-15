/* Wo steht was in der wilden Natur rund um das Baufeld? Reine Rechnung ohne Browser (wird in Node getestet).

   Grundidee: Über die ganze Karte liegt ein festes Raster aus möglichen Plätzen (alle 16 Weltpixel einer).
   Jeder Platz hat für immer dieselbe Art (Eiche, Pinie, Fels …) und dieselbe Zufallszahl. Ob dort wirklich
   etwas steht, hängt vom Abstand zum aktuellen Baufeld ab: am Feldrand wenig, weiter draußen dichter Wald.
   Wächst das Baufeld, weicht die Natur – es springt aber nichts um. */

import { KACHEL, KARTE } from '../../kern/konstanten.js';
import { feldGroesse } from '../../daten/forum.js';
import { hash, rausch } from './pixelbild.js';
import { amFluss, inHafenLichtung } from './fluss.js';

export const WELT = KARTE * KACHEL;      // Kantenlänge der Karte in Weltpixeln
const ZELLE = 16;                        // Abstand der möglichen Plätze
export const FERN_AB = 6.3;              // ab so vielen Kacheln Abstand wird der Wald fest in den Boden gemalt

/** Ein Feld in Kacheln ({ x0, y0, x1, y1 } einschließlich, wie kern/raster.js: baufeld) in Weltpixeln. */
export function feldInPixeln(f) {
  return { x0: f.x0 * KACHEL, y0: f.y0 * KACHEL, x1: (f.x1 + 1) * KACHEL, y1: (f.y1 + 1) * KACHEL };
}

/** Das Baufeld einer Forum-Stufe in Weltpixeln: { x0, y0, x1, y1 } – x1, y1 liegen schon außerhalb. */
export function feldPixel(stufe) {
  const g = feldGroesse(stufe) * KACHEL, x0 = (WELT - g) / 2;
  return { x0, y0: x0, x1: x0 + g, y1: x0 + g };
}

/* Feldwege (Karrenspuren) führen vom ersten Baufeld nach Westen, Osten und Süden aus der Karte.
   Sie liegen fest, egal wie groß das Feld gerade ist; das Feld wächst über sie hinweg. */
const UR = feldPixel(1);
const WEG_Y = 28.5 * KACHEL;             // in Höhe der Startstraße
const WEG_X = 26.5 * KACHEL;             // in der Spalte der Startstraße nach Süden
const ANSATZ = 40;                       // so weit reicht der Feldweg ins erste Baufeld hinein (bis unter das Ende der Startstraße)

/** Mitte des Ost-West-Feldwegs an der Stelle x (leicht geschwungen) oder null, wo es ihn nicht gibt. */
export function feldwegY(x) {
  let rand;
  if (x < UR.x0 + ANSATZ) rand = UR.x0 + ANSATZ - x;
  else if (x >= UR.x1 - ANSATZ) rand = x - (UR.x1 - ANSATZ);
  else return null;
  const k = Math.min(1, rand / 110);
  return WEG_Y + k * (Math.sin(x / 67) * 7 + Math.sin(x / 29 + 1.3) * 3);
}

/** Mitte des Feldwegs nach Süden an der Stelle y oder null. */
export function feldwegX(y) {
  if (y < UR.y1 - ANSATZ) return null;
  const k = Math.min(1, (y - (UR.y1 - ANSATZ)) / 110);
  return WEG_X + k * (Math.sin(y / 59 + 2) * 8 + Math.sin(y / 31) * 3);
}

/** Wie stark ein Feldweg an seinem Anfang schon zu sehen ist (0 … 1). */
export function feldwegAnsatz(x, y, ostWest) {
  if (ostWest) return Math.min(1, (x < WELT / 2 ? UR.x0 + ANSATZ - x : x - (UR.x1 - ANSATZ)) / 24 + 0.35);
  return Math.min(1, (y - (UR.y1 - ANSATZ)) / 24 + 0.35);
}

/** Abstand eines Punktes zum Feld in Weltpixeln (0 = im Feld). */
export function abstandZumFeld(f, x, y) {
  const dx = x < f.x0 ? f.x0 - x : x >= f.x1 ? x - f.x1 + 1 : 0;
  const dy = y < f.y0 ? f.y0 - y : y >= f.y1 ? y - f.y1 + 1 : 0;
  return dx && dy ? Math.sqrt(dx * dx + dy * dy) : dx + dy;
}

/* Platz, den ein Baum im Bild braucht (Krone): halbe Breite und Höhe über dem Fuß. Bäume dürfen mit der Krone
   nicht ins Baufeld ragen, sonst verdecken sie die unterste Reihe des Feldes. */
const KRONE_HALB = 28, KRONE_HOCH = 66;

/** Alle Natur-Dinge für eine Forum-Stufe.
    nah:  werden je Bild gezeichnet und mit Figuren nach Tiefe sortiert (nach y geordnet)
    fern: dichter Wald weit draußen, wird einmal in den Boden gemalt
    Jedes Ding: { x, y, typ, v } – x, y = Fußpunkt in Weltpixeln, v = Spielart des Bildes.
    Am Fluss weicht die Natur (fluss.js: amFluss); lichtung = true (ein Hafen steht oder wird gebaut): auch um den
    Hafen und seine Straße steht nichts.
    stufe = Forum-Stufe (Feld ohne Rodung) oder gleich das Feld in Weltpixeln { x0, y0, x1, y1 } (gerodetes Land ist
    ein Rechteck, dorf/rodung.js; Umrechnung mit feldInPixeln). */
export function naturPlan(stufe, lichtung = false) {
  const f = typeof stufe === 'object' && stufe ? stufe : feldPixel(stufe);
  const nah = [], fern = [];
  const n = WELT / ZELLE;
  for (let zy = 0; zy < n; zy++) for (let zx = 0; zx < n; zx++) {
    const x = zx * ZELLE + 2 + Math.floor(hash(zx, zy, 102) * (ZELLE - 4));
    const y = zy * ZELLE + 2 + Math.floor(hash(zx, zy, 103) * (ZELLE - 4));
    if (x < 6 || y < 10 || x > WELT - 6 || y > WELT - 2) continue;
    const abstand = abstandZumFeld(f, x, y);
    if (!abstand) continue;
    if (amFluss(x, y) || (lichtung && inHafenLichtung(x, y))) continue;
    const d = abstand / KACHEL;
    const u = hash(zx, zy, 101), art = hash(zx, zy, 104), wahl = hash(zx, zy, 107);
    const wy = feldwegY(x), wx = feldwegX(y);
    let typ, v, p;

    if (art < 0.62) {
      /* Bäume: erst ab einer Kachel Abstand, dann schnell dichter; in Hainen mehr, auf Lichtungen weniger */
      if (x + KRONE_HALB > f.x0 && x - KRONE_HALB < f.x1 && y > f.y0 && y - KRONE_HOCH < f.y1) continue;
      if (wy !== null && y > wy - 14 && y < wy + 72) continue;
      if (wx !== null && Math.abs(x - wx) < 32) continue;
      const hain = rausch(x, y, 150, 105);
      p = Math.pow(Math.min(1, Math.max(0, (d - 1) / 3.6)), 1.2) * 0.85 * (0.3 + 1.4 * hain);
      const pinien = rausch(x, y, 260, 106) > 0.55 ? 0.6 : 0.14;
      if (wahl < pinien) { typ = 'pinie'; v = Math.floor(hash(zx, zy, 108) * 2); }
      else if (wahl < pinien + 0.12) { typ = 'oelbaum'; v = Math.floor(hash(zx, zy, 108) * 2); }
      else if (wahl < pinien + 0.21) { typ = 'baeumchen'; v = Math.floor(hash(zx, zy, 108) * 2); }
      else { typ = 'eiche'; v = Math.floor(hash(zx, zy, 108) * 3); }
    } else {
      /* Kleines: Sträucher, Felsen, Stümpfe – vor allem am Waldrand, im dichten Wald kaum (sieht man dort nicht) */
      if (wy !== null && Math.abs(y - wy) < 13) continue;
      if (wx !== null && Math.abs(x - wx) < 13) continue;
      p = 0.34 * Math.min(1, Math.max(0, (d - 0.35) / 0.6)) * (1 - 0.75 * Math.min(1, Math.max(0, (d - 2.2) / 2.5)));
      if (art < 0.80) { typ = 'strauch'; v = Math.floor(wahl * 3); }
      else if (art < 0.93) { typ = 'fels'; v = Math.floor(wahl * 4); p *= 0.4 + 1.5 * rausch(x, y, 90, 109); }
      else if (art < 0.97) { typ = 'stumpf'; v = 0; }
      else { typ = 'stamm'; v = 0; }
    }
    if (u >= p) continue;
    (d > FERN_AB ? fern : nah).push({ x, y, typ, v });
  }

  /* Grenzsteine: alle vier Kacheln einer knapp außerhalb des Feldes, an den Ecken größere. */
  const stein = (x, y, typ) => {
    const sy = feldwegY(x), sx = feldwegX(y);
    if ((sy !== null && Math.abs(y - sy) < 16) || (sx !== null && Math.abs(x - sx) < 16)) return;
    if ((lichtung && inHafenLichtung(x, y)) || amFluss(x, y)) return;     // gerodet bis ans Ufer: kein Stein im Fluss
    nah.push({ x, y, typ, v: 0 });
  };
  const schritt = 4 * KACHEL;
  for (let p = f.x0 + schritt; p < f.x1; p += schritt) { stein(p, f.y0 - 2, 'grenzstein'); stein(p, f.y1 + 8, 'grenzstein'); }
  for (let p = f.y0 + schritt; p < f.y1; p += schritt) { stein(f.x0 - 5, p + 4, 'grenzstein'); stein(f.x1 + 4, p + 4, 'grenzstein'); }
  stein(f.x0 - 5, f.y0 - 1, 'eckstein'); stein(f.x1 + 4, f.y0 - 1, 'eckstein');
  stein(f.x0 - 5, f.y1 + 9, 'eckstein'); stein(f.x1 + 4, f.y1 + 9, 'eckstein');

  const ordne = (a, b) => a.y - b.y || a.x - b.x;
  nah.sort(ordne); fern.sort(ordne);
  return { stufe, lichtung, feld: f, nah, fern };
}

/** Ist das ein Baum (wirft einen langen Schatten, wiegt sich im Wind)? */
export function istBaum(typ) { return typ === 'eiche' || typ === 'pinie' || typ === 'oelbaum' || typ === 'baeumchen'; }

/* ---------- Außenwald: der Wald geht hinter dem Kartenrand endlos weiter ----------

   Außerhalb der Karte (und in einem schmalen Streifen am Kartenrand) steht ein Wald, der sich wiederholt – aber nicht
   wie eine Tapete: Das Muster ist WALD_P Weltpixel breit und hoch, jede Spalte von Mustern ist gegenüber der linken
   um WALD_S nach oben versetzt. Inhalt(x + WALD_P, y − WALD_S) = Inhalt(x, y). So sieht man links und rechts des
   Dorfes nie dasselbe Stück Wald nebeneinander, und ein Raster aus Kacheln fällt nicht auf.
   Alles (Bäume, Bodenflecken, Rauschen) wird aus „zurückgeführten“ Koordinaten berechnet: gleicher Ort im Muster =
   gleicher Wert. Darum passt das vorab gemalte Musterbild (boden.js) überall nahtlos aneinander und an die Karte. */

export const WALD_P = 1024, WALD_S = 256;
/* Streifen am Kartenrand, in dem schon der Außenwald steht (der Wald der Karte hört davor auf). Breit genug, dass kein
   Baum der Karte über den Rand reicht: Bäume reichen 30 Pixel zur Seite, 61 nach oben, Laub am Boden 13 nach unten. */
export const RAND_SEITE = 64, RAND_OBEN = 72;

/** Liegt der Fußpunkt im Randstreifen der Karte (oder außerhalb)? */
export function imRand(x, y) {
  return x < RAND_SEITE || x >= WELT - RAND_SEITE || y < RAND_OBEN || y >= WELT - RAND_SEITE;
}

/* Führt einen Gitterpunkt (Gitterweite g) auf das Grundmuster zurück: Index im Muster. */
function zurueck(ix, iy, g) {
  const m = WALD_P / g, k = Math.floor(ix / m);
  let ry = (iy + k * (WALD_S / g)) % m;
  if (ry < 0) ry += m;
  return (ry * m + ix - k * m);
}

/** Fester Zufall für einen Weltpixel des Außenwalds (gleicher Ort im Muster = gleiche Zahl). */
export function waldHash(x, y, s) {
  return hash(zurueck(x, y, 1), 0, s);
}

/* Weiches Rauschen, das dem Muster folgt (g muss WALD_P und WALD_S teilen). */
function waldRausch(x, y, g, s) {
  const gx = x / g, gy = y / g;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a, b) => hash(zurueck(a, b, g), g, s);
  const a = w(ix, iy), b = w(ix + 1, iy), c = w(ix, iy + 1), d = w(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Was steht im Außenwald im Platz (zx, zy) (Raster ZELLE)? { x, y, typ, v, saat } oder null.
    Gleiche Regeln wie der dichte Wald weit draußen in naturPlan (dort ist die Dichte schon voll). */
export function aussenDing(zx, zy) {
  const i = zurueck(zx, zy, ZELLE);
  const h = s => hash(i, 7, s);
  const x = zx * ZELLE + 2 + Math.floor(h(102) * (ZELLE - 4));
  const y = zy * ZELLE + 2 + Math.floor(h(103) * (ZELLE - 4));
  const u = h(101), art = h(104), wahl = h(107);
  let typ, v, p;
  if (art < 0.62) {
    p = 0.85 * (0.3 + 1.4 * waldRausch(x, y, 128, 105));
    const pinien = waldRausch(x, y, 256, 106) > 0.55 ? 0.6 : 0.14;
    if (wahl < pinien) { typ = 'pinie'; v = Math.floor(h(108) * 2); }
    else if (wahl < pinien + 0.12) { typ = 'oelbaum'; v = Math.floor(h(108) * 2); }
    else if (wahl < pinien + 0.21) { typ = 'baeumchen'; v = Math.floor(h(108) * 2); }
    else { typ = 'eiche'; v = Math.floor(h(108) * 3); }
  } else {
    p = 0.085;
    if (art < 0.80) { typ = 'strauch'; v = Math.floor(wahl * 3); }
    else if (art < 0.93) { typ = 'fels'; v = Math.floor(wahl * 4); p *= 0.4 + 1.5 * waldRausch(x, y, 128, 109); }
    else if (art < 0.97) { typ = 'stumpf'; v = 0; }
    else { typ = 'stamm'; v = 0; }
  }
  if (u >= p) return null;
  return { x, y, typ, v, saat: i * 131 + 17 };
}

/* So weit reicht ein Ding (Bild, Schlagschatten, Laub am Boden) um seinen Fußpunkt. */
const REICHT_LINKS = 30, REICHT_RECHTS = 30, REICHT_OBEN = 62, REICHT_UNTEN = 14;

/** Alle Dinge des Außenwalds, die in das Rechteck [x0, x1) × [y0, y1) hineinreichen, nach y (dann x) geordnet.
    nur(x, y) = wahlweise Auswahl nach dem Fußpunkt. */
export function aussenDinge(x0, y0, x1, y1, nur = null) {
  const liste = [];
  const zx0 = Math.floor((x0 - REICHT_RECHTS) / ZELLE), zx1 = Math.floor((x1 + REICHT_LINKS) / ZELLE);
  const zy0 = Math.floor((y0 - REICHT_UNTEN) / ZELLE), zy1 = Math.floor((y1 + REICHT_OBEN) / ZELLE);
  for (let zy = zy0; zy <= zy1; zy++) for (let zx = zx0; zx <= zx1; zx++) {
    const d = aussenDing(zx, zy);
    if (!d || (nur && !nur(d.x, d.y))) continue;
    liste.push(d);
  }
  liste.sort((a, b) => a.y - b.y || a.x - b.x);
  return liste;
}
