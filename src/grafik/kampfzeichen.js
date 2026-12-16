/* Zeichen im Kampfbild, die zu keiner Figur gehören: die Fallgrube (gespannt und zugeschnappt) und der Verband der
   Verwundeten. Nur Farben der Palette, ganze Pixel, Licht von oben rechts, kein Glanz. Die Szene (kampfszene.js) ruft
   nur die beiden Funktionen unten auf; was wann geschieht, entscheidet sie.

   zeichneFallgrube(c, x, y, zu, art)
     Flach am Boden, gehört unter die Figuren (nach Boden und Schatten, vor den Einheiten). (x, y) = Mitte der Kachel.
     zu = false: gespannt. Eine Grube, mit Ästen, Reisig und Laub abgedeckt; durch die Lücken sieht man das Dunkel und
                 die Spitzen der Pfähle.
     zu = true:  zugeschnappt. Die Decke ist eingebrochen: offene dunkle Grube, darin angespitzte Pfähle, am Rand
                 gebrochene Äste und Laub.
     art = beliebige ganze Zahl (z. B. x + y der Kachel): spiegelt das Bild, damit eine Reihe nicht wie gestempelt aussieht.

   zeichneVerband(c, x, y, richtung, opt)
     Über eine Figur, gleich nach ihr gezeichnet. (x, y) = Fußpunkt der Figur wie bei zeichneFigur, richtung 0 vorn,
     1 links, 2 rechts, 3 hinten. Weiße Binde um den Kopf mit einem roten Fleck und einem Knoten.
     opt.hoch = wie weit die Binde über dem Fußpunkt liegt (14 bei den Figuren zu Fuß, 12 × 17 Pixel groß),
     opt.breite = Breite des Kopfs (10). Für andere Figurengrößen anpassen. */

import { px, leinwand } from './pixel.js';

export const GRUBE = { b: 34, h: 26, mx: 17, my: 15 };      // Größe des Bilds und seine Mitte

/* Halbe Breite einer Ellipse in der Zeile dy (Zeilenmitte) */
function halb(rx, ry, dy) { const v = (dy + 0.5) / ry; return Math.abs(v) >= 1 ? -1 : Math.round(rx * Math.sqrt(1 - v * v)); }
function oval(c, mx, my, rx, ry, f) {
  for (let dy = -Math.ceil(ry); dy < Math.ceil(ry); dy++) { const w = halb(rx, ry, dy); if (w > 0) px(c, mx - w, my + dy, w * 2, 1, f); }
}
/* Ast: gerade Pixellinie mit dunkler Unterseite */
function ast(c, x0, y0, x1, y1, f, dunkel) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (const [versatz, farbe] of [[1, dunkel], [0, f]]) for (let i = 0; i <= n; i++) px(c, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n) + versatz, 1, 1, farbe);
}
/* Angespitzter Pfahl, 3 Pixel breit mit Umriss; (x, y) = Fuß, h = Höhe */
function pfahl(c, x, y, h) {
  px(c, x - 2, y - h + 3, 5, h - 2, 'k'); px(c, x - 1, y - h + 1, 3, 2, 'k'); px(c, x, y - h, 1, 1, 'k');
  px(c, x - 1, y - h + 3, 3, h - 3, 'b'); px(c, x - 1, y - h + 3, 1, h - 3, 'B'); px(c, x + 1, y - h + 3, 1, h - 3, 'H');
  px(c, x, y - h + 1, 1, 3, 'w'); px(c, x + 1, y - h + 3, 1, 1, 'w');
}
const LAUB = [['G', 'h'], ['j', 'G'], ['O', 'L'], ['8', 'H']];
function laub(c, x, y, n) { const [d, h] = LAUB[n % LAUB.length]; px(c, x, y, 3, 2, d); px(c, x + 1, y, 2, 1, h); }

/* Wall aus Aushub rings um die Grube */
function erdrand(c, mx, my) {
  oval(c, mx, my + 1, 15, 9, 'D');
  oval(c, mx, my, 15, 9, 'd');
  oval(c, mx + 1, my - 1, 13, 7.6, 'e');
  for (const [x, y, f] of [[3, 13, 'e'], [6, 19, 'D'], [11, 22, 'e'], [22, 22, 'D'], [28, 18, 'e'], [29, 12, 'H'], [25, 8, 'H'], [17, 6, 'H'], [9, 8, 'e'], [4, 16, 'D'], [26, 20, 'e']]) px(c, x, y, 2, 1, f);
}

function grubeGespannt(c) {
  const { mx, my } = GRUBE;
  erdrand(c, mx, my);
  oval(c, mx, my, 12, 6.6, 'k');
  oval(c, mx, my + 1, 11, 5.4, 'x');
  for (const [x, y] of [[11, 15], [17, 13], [23, 15], [14, 19], [20, 19]]) { px(c, x, y - 2, 1, 2, 'w'); px(c, x - 1, y, 2, 3, 'b'); px(c, x + 1, y, 1, 3, 'H'); }    // Pfähle im Dunkeln
  /* Decke: Äste kreuz und quer, darauf Laub */
  ast(c, 2, 12, 30, 9, 'e', 'N'); ast(c, 2, 21, 31, 17, 'b', 'N');
  ast(c, 9, 6, 6, 22, '8', 'n'); ast(c, 28, 7, 26, 22, 'b', 'N');
  [[4, 10], [10, 7], [19, 7], [26, 10], [5, 17], [11, 21], [27, 18], [14, 11]].forEach(([x, y], i) => laub(c, x, y, i * 7 % 4));
}

function grubeZu(c) {
  const { mx, my } = GRUBE;
  erdrand(c, mx, my);
  oval(c, mx, my, 12, 7, 'k');
  oval(c, mx, my - 1, 11, 5.4, 'N');                         // hintere Wand aus Erde
  oval(c, mx, my + 1, 11, 5.4, 'x');
  pfahl(c, 11, 15, 10); pfahl(c, 23, 15, 10);
  pfahl(c, 17, 18, 12);
  pfahl(c, 8, 18, 8); pfahl(c, 26, 18, 8); pfahl(c, 13, 20, 10); pfahl(c, 21, 20, 10);
  /* vorderer Rand liegt vor den Füßen der Pfähle */
  for (let dy = 4; dy < 8; dy++) { const a = halb(15, 9, dy), b = halb(12, 7, dy); if (b > 0) { px(c, mx - a, my + dy, a - b, 1, 'd'); px(c, mx + b, my + dy, a - b, 1, 'e'); } else px(c, mx - a, my + dy, a * 2, 1, dy > 6 ? 'D' : 'd'); }
  /* gebrochene Äste und Laub am Rand */
  ast(c, 1, 11, 7, 14, 'b', 'N'); ast(c, 2, 19, 8, 21, 'e', 'N'); ast(c, 27, 21, 32, 18, '8', 'n'); ast(c, 28, 10, 32, 8, 'b', 'N');
  px(c, 8, 14, 1, 1, 'H'); px(c, 9, 21, 1, 1, 'H'); px(c, 26, 21, 1, 1, 'H');
  laub(c, 3, 15, 0); laub(c, 29, 14, 2); laub(c, 12, 23, 1); laub(c, 22, 23, 3); laub(c, 6, 8, 3);
}

const bilder = [null, null];
export function zeichneFallgrube(c, x, y, zu = false, art = 0) {
  const nr = zu ? 1 : 0;
  if (!bilder[nr]) { const l = leinwand(GRUBE.b, GRUBE.h); (zu ? grubeZu : grubeGespannt)(l.c); bilder[nr] = l.leinwand; }
  x = Math.round(x); y = Math.round(y);
  if (Math.abs(Math.round(art)) % 2) {                       // gespiegelt
    c.save(); c.translate(x, 0); c.scale(-1, 1); c.drawImage(bilder[nr], -GRUBE.mx, y - GRUBE.my); c.restore();
  } else c.drawImage(bilder[nr], x - GRUBE.mx, y - GRUBE.my);
}

export function zeichneVerband(c, x, y, richtung = 0, { hoch = 14, breite = 10 } = {}) {
  x = Math.round(x); y = Math.round(y) - hoch;
  const l = x - (breite >> 1), r = l + breite;
  px(c, l, y, breite, 2, 'W'); px(c, l, y + 1, breite, 1, 'q'); px(c, r - 2, y, 2, 2, 'W');      // Binde, Licht rechts
  if (richtung === 3) { px(c, x - 1, y, 2, 2, 's'); px(c, x - 2, y + 2, 1, 3, 'W'); px(c, x + 1, y + 2, 1, 2, 'W'); return; }   // Knoten hinten
  const fx = richtung === 1 ? l + 1 : richtung === 2 ? r - 3 : x + 1;
  px(c, fx, y, 2, 2, 'm');                                       // Blut
  /* die Enden hängen an der Rückseite des Kopfs herab */
  if (richtung === 1) { px(c, r, y + 1, 1, 3, 'W'); px(c, r + 1, y + 2, 1, 3, 'q'); }
  else if (richtung === 2) { px(c, l - 1, y + 1, 1, 3, 'W'); px(c, l - 2, y + 2, 1, 3, 'q'); }
  else { px(c, l - 1, y + 1, 1, 3, 'W'); }
}
