/* Pixelbilder im Speicher: Boden und Natur werden Pixel für Pixel in ein Zahlenfeld gemalt
   und erst am Ende in eine Leinwand kopiert. Das ist viel schneller als Millionen einzelner fillRect.
   Dazu fester Zufall je Ort (hash) und weiches Rauschen (rausch) für Flecken.
   Diese Datei braucht keinen Browser (außer zuLeinwand / inLeinwand). */

import { PAL } from '../palette.js';

/** Hex-Farbe '#rrggbb' → Zahl, wie sie im Bildspeicher steht (deckend). */
export function farbZahl(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0xFF000000 | ((n & 0xFF) << 16) | (n & 0xFF00) | ((n >> 16) & 0xFF)) >>> 0;
}

/* Farben, die der Palette für den Boden fehlen (nur hier benutzt, im Bericht genannt):
   Zwischentöne für ruhige Grasflecken, fahles Wintergras, Sandtöne für das Pflaster. */
export const EIGENE = {
  rasenHell: '#74a94b',    // zwischen g und h
  rasenDunkel: '#528540',  // zwischen g und G
  sommerRasen: '#7c9c45',  // trockeneres Grün
  sommerHell: '#97ad52',
  herbstRasen: '#7f8a40',
  herbstHell: '#958f42',
  herbstDunkel: '#63733a',
  winterRasen: '#8b9a78',
  winterHell: '#a3ae8d',
  winterDunkel: '#74866a',
  winterWild: '#5d7460',
  winterWald: '#465c50',
  /* Straßenpflaster: warme Sandtöne, hell → dunkel (bewusst gelber als der graue Mauerstein s/S/q) */
  pflasterLicht: '#ecd9a8',
  pflasterHell: '#dfc892',
  pflaster: '#d2b67e',
  pflasterWarm: '#c3a068',
  pflasterDunkel: '#ae8a58',
  fuge: '#8f7650',         // Erde in den Fugen und auf Trampelspuren
  fugeDunkel: '#6f5638'
};

/** Alle Farben als Zahlen: FZ.g, FZ.k … (Palette) und FZ.rasenHell … (eigene). */
export const FZ = {};
for (const k in PAL) FZ[k] = farbZahl(PAL[k]);
for (const k in EIGENE) FZ[k] = farbZahl(EIGENE[k]);

/** Neues leeres Pixelbild (0 = durchsichtig). */
export function neuesBild(b, h) { return { b, h, d: new Uint32Array(b * h) }; }

export function punkt(bild, x, y, f) {
  if (x >= 0 && y >= 0 && x < bild.b && y < bild.h) bild.d[y * bild.b + x] = f;
}

export function lies(bild, x, y) {
  return x >= 0 && y >= 0 && x < bild.b && y < bild.h ? bild.d[y * bild.b + x] : 0;
}

export function flaeche(bild, x, y, b, h, f) {
  const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(bild.b, x + b), y1 = Math.min(bild.h, y + h);
  for (let yy = y0; yy < y1; yy++) bild.d.fill(f, yy * bild.b + x0, yy * bild.b + x1);
}

/** Kopiert quelle nach ziel (linke obere Ecke bei x, y); durchsichtige Pixel bleiben frei. */
export function stempel(ziel, quelle, x, y) {
  for (let qy = 0; qy < quelle.h; qy++) {
    const zy = y + qy;
    if (zy < 0 || zy >= ziel.h) continue;
    for (let qx = 0; qx < quelle.b; qx++) {
      const f = quelle.d[qy * quelle.b + qx];
      if (!f) continue;
      const zx = x + qx;
      if (zx >= 0 && zx < ziel.b) ziel.d[zy * ziel.b + zx] = f;
    }
  }
}

/** Dunkler Umriss: jedes leere Pixel, das (oben, unten, links, rechts) an ein gefülltes grenzt, bekommt Farbe f. */
export function umriss(bild, f) {
  const { b, h, d } = bild, neu = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    if (d[y * b + x]) continue;
    if ((x > 0 && d[y * b + x - 1]) || (x < b - 1 && d[y * b + x + 1]) || (y > 0 && d[(y - 1) * b + x]) || (y < h - 1 && d[(y + 1) * b + x])) neu.push(y * b + x);
  }
  for (const i of neu) d[i] = f;
}

/** Fester Zufall 0 … 1 für einen Ort (gleiche Eingabe = gleiche Zahl). */
export function hash(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 974711)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Weiches Rauschen 0 … 1: große, ruhige Flecken. zelle = Größe der Flecken in Pixeln. */
export function rausch(x, y, zelle, s) {
  const gx = x / zelle, gy = y / zelle;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/* Raster 4×4 für geordnete Rasterpunkte (statt Verläufen). raster(x, y) < deckung → Punkt setzen. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function rasterwert(x, y) { return (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16; }

/** Pixelbild → neue Leinwand. */
export function zuLeinwand(bild) {
  const l = document.createElement('canvas');
  l.width = bild.b; l.height = bild.h;
  inLeinwand(bild, l.getContext('2d'), 0, 0);
  return l;
}

/** Kopiert ein Pixelbild an die Stelle x, y einer Leinwand (überschreibt dort alles). */
export function inLeinwand(bild, c, x, y) {
  const daten = c.createImageData(bild.b, bild.h);
  new Uint32Array(daten.data.buffer).set(bild.d);
  c.putImageData(daten, x, y);
}
