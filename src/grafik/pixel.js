/* Zeichenhilfen für Pixelgrafik im Code. Alle Maße in Weltpixeln, immer ganze Zahlen. */

import { PAL, farbe } from './palette.js';

/** Neue unsichtbare Leinwand. Gibt { leinwand, c } zurück (c = 2D-Kontext, Glättung aus). */
export function leinwand(breite, hoehe) {
  const l = document.createElement('canvas');
  l.width = Math.max(1, Math.ceil(breite));
  l.height = Math.max(1, Math.ceil(hoehe));
  const c = l.getContext('2d');
  c.imageSmoothingEnabled = false;
  return { leinwand: l, c };
}

/** Gefülltes Rechteck. f = Palettenzeichen oder Hex. */
export function px(c, x, y, b, h, f) {
  c.fillStyle = farbe(f);
  c.fillRect(x | 0, y | 0, b | 0, h | 0);
}

/** Rahmen (1 Pixel) um ein Rechteck. */
export function rahmen(c, x, y, b, h, f) {
  px(c, x, y, b, 1, f); px(c, x, y + h - 1, b, 1, f);
  px(c, x, y, 1, h, f); px(c, x + b - 1, y, 1, h, f);
}

/** Zeichnet eine Sprite-Karte (Liste von Zeilen, jedes Zeichen = eine Palettenfarbe, '.' = leer).
    opt.spiegeln: waagerecht spiegeln · opt.ersetze: { altesZeichen: neuesZeichen } zum Umfärben */
export function spr(c, karte, x, y, opt = {}) {
  const ers = opt.ersetze;
  for (let zeile = 0; zeile < karte.length; zeile++) {
    const text = karte[zeile], n = text.length;
    for (let i = 0; i < n; i++) {
      let z = text[opt.spiegeln ? n - 1 - i : i];
      if (z === '.' || z === ' ') continue;
      if (ers && ers[z]) z = ers[z];
      c.fillStyle = PAL[z] || '#f0f';
      c.fillRect(x + i, y + zeile, 1, 1);
    }
  }
}

/** Streut einzelne Pixel in ein Rechteck (Textur). farben = Text aus Palettenzeichen, dichte 0…1, zufall = festerZufall(…). */
export function rauschen(c, x, y, b, h, farben, dichte, zufall) {
  const n = Math.round(b * h * dichte);
  for (let i = 0; i < n; i++) {
    c.fillStyle = PAL[farben[Math.floor(zufall() * farben.length)]];
    c.fillRect(x + Math.floor(zufall() * b), y + Math.floor(zufall() * h), 1, 1);
  }
}

/** Schachbrett-Raster aus einer Farbe (für weiche Übergänge zwischen zwei Flächen). */
export function raster(c, x, y, b, h, f, versatz = 0) {
  c.fillStyle = farbe(f);
  for (let yy = 0; yy < h; yy++) for (let xx = (yy + versatz) & 1; xx < b; xx += 2) c.fillRect(x + xx, y + yy, 1, 1);
}

/** Weiche Form (Schatten, Lichtfleck): füllt den Pfad unscharf. Geht auch in Safari, wo ctx.filter fehlt.
    pfad(c) beschreibt die Form mit moveTo/lineTo/ellipse …, fuellfarbe z. B. 'rgba(40,30,60,0.35)'. */
export function weichFuellen(c, pfad, fuellfarbe, unschaerfe) {
  c.save();
  c.shadowColor = fuellfarbe;
  c.shadowBlur = unschaerfe;
  c.shadowOffsetX = 10000;
  c.translate(-10000 / (c.getTransform().a || 1), 0);
  c.fillStyle = '#000';
  c.beginPath();
  pfad(c);
  c.fill();
  c.restore();
}

/** Schwarze Silhouette einer Leinwand (für Schatten und Umrisse). */
export function silhouette(quelle, fuellfarbe = '#000') {
  const { leinwand: l, c } = leinwand(quelle.width, quelle.height);
  c.drawImage(quelle, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = fuellfarbe;
  c.fillRect(0, 0, l.width, l.height);
  return l;
}
