/* Sprite-Gruppe G: Hafen am Fluss.
   Anmelden wie in den anderen Gruppen über registriereGebaeude (register.js).

   Hafen (4×3, fester Platz am Nordufer, dorf/hafen.js): hinten links ein Lagerschuppen aus Fachwerk mit Ziegeldach,
   daneben ein Netzgestell mit hängendem Netz, rechts ein hölzerner Kran mit einer Last am Seil. Vorn der Kai aus
   großen Steinplatten mit Fischkörben, Fässern und Amphoren; seine Mauer reicht bis ins Wasser. Von der Mitte des Kais
   (dort ist die Tür, tuer(g)) führt ein Steg aus Brettern in den Fluss, rechts daran liegt ein Boot fest.
   Animation: Das Fischerboot links am Steg rudert ab und zu ein Stück hinaus und wieder zurück (nur wenn der
   Betrieb läuft). Im Winter (Variante 'eis') liegen beide Boote fest im Eis: leer, verschneit, mit Eisrand um den
   Rumpf, nichts bewegt sich. Nachts leuchten das Fenster des Schuppens und die Laterne am Ende des Stegs. */

import { registriereGebaeude } from './register.js';
import { px, raster } from '../pixel.js';
import { betriebZustand } from '../../dorf/produktion.js';
import { jahreszeit } from '../../kern/zeit.js';
import { WINTER } from '../../kern/konstanten.js';
import { FLUSS_FARBEN } from '../welt/flussbild.js';

const re = px;

/** Rechteck mit dunklem Umriss. */
function kasten(c, x, y, b, h, f) {
  re(c, x, y, b, h, 'k');
  re(c, x + 1, y + 1, b - 2, h - 2, f);
}

/* ---------- Teile ---------- */

/* Kai: Steinplatten von oben, vorn eine Kante aus hellen Decksteinen und die Kaimauer bis ins Wasser. */
function kai(c, zf) {
  const y0 = 58, kante = 104, unten = 130;
  re(c, 0, y0, 128, kante - y0, 'k');
  re(c, 1, y0 + 1, 126, kante - y0 - 1, 's');
  /* Platten in versetzten Reihen */
  for (let y = y0 + 1, reihe = 0; y < kante; y += 9, reihe++) {
    re(c, 1, y, 126, 1, 'S');
    for (let x = 1 + (reihe % 2) * 9; x < 127; x += 18) re(c, x, y, 1, Math.min(9, kante - y), 'S');
    for (let x = 2 + (reihe % 2) * 9; x < 126; x += 18) re(c, x, y + 1, Math.min(16, 127 - x), 1, 'q');
  }
  for (let i = 0; i < 90; i++) re(c, 1 + Math.floor(zf() * 125), y0 + 2 + Math.floor(zf() * (kante - y0 - 3)), 1, 1, zf() < 0.5 ? 'S' : 'q');
  /* Deckkante */
  re(c, 0, kante, 128, 5, 'k');
  re(c, 1, kante + 1, 126, 3, 'q');
  for (let x = 1; x < 127; x += 12) re(c, x, kante + 1, 1, 3, 'S');
  re(c, 1, kante + 3, 126, 1, 's');
  /* Kaimauer: Quader in Lagen, unten nass und dunkel */
  re(c, 0, kante + 5, 128, unten - kante - 5, 'k');
  for (let y = kante + 5, lage = 0; y < unten - 1; y += 6, lage++) {
    const nass = y > unten - 12;
    re(c, 1, y, 126, 5, nass ? 'z' : 'S');
    re(c, 1, y, 126, 1, nass ? 'S' : 's');
    for (let x = 1 + (lage % 2) * 8; x < 127; x += 16) re(c, x, y, 1, 5, 'k');
  }
  re(c, 1, unten - 3, 126, 2, '9');
  /* Moos und Algen an der Wasserlinie */
  for (let x = 2; x < 126; x += 3) if (zf() < 0.45) re(c, x, unten - 4 - Math.floor(zf() * 3), 1, 2, zf() < 0.5 ? 'j' : '7');
}

/* Lagerschuppen: Fachwerk mit Putz, breite Tür, ein Fenster, Ziegeldach von oben. */
function schuppen(c, zf) {
  const x0 = 2, b = 68, wand = 26, boden = 62;
  /* Vorderwand */
  kasten(c, x0, wand, b, boden - wand, 'p');
  re(c, x0 + 1, wand + 1, b - 2, 2, 'P');                           // Schatten unter der Traufe
  raster(c, x0 + 1, wand + 3, b - 2, 1, 'P');
  /* Balken */
  for (const bx of [x0 + 1, x0 + 22, x0 + 45, x0 + b - 4]) { re(c, bx, wand + 1, 3, boden - wand - 2, 'b'); re(c, bx + 2, wand + 1, 1, boden - wand - 2, 'B'); }
  re(c, x0 + 1, wand + 14, b - 2, 2, 'b'); re(c, x0 + 1, wand + 15, b - 2, 1, 'B');
  re(c, x0 + 3, wand + 4, 19, 1, 'B'); re(c, x0 + 48, wand + 4, 16, 1, 'B');
  /* Tür, halb offen: drinnen dunkel, ein Sack und eine Kiste */
  re(c, x0 + 25, wand + 7, 20, boden - wand - 7, 'k');
  re(c, x0 + 26, wand + 8, 18, boden - wand - 8, 'x');
  re(c, x0 + 33, wand + 22, 8, 8, 'B'); re(c, x0 + 33, wand + 22, 8, 1, 'b');
  re(c, x0 + 28, wand + 24, 5, 6, 'T'); re(c, x0 + 29, wand + 23, 3, 1, 't');
  re(c, x0 + 26, wand + 8, 6, boden - wand - 8, 'n');             // linker Flügel offen nach innen
  for (let y = wand + 10; y < boden - 1; y += 5) re(c, x0 + 26, y, 6, 1, 'N');
  re(c, x0 + 31, wand + 8, 1, boden - wand - 8, 'N');
  /* Fenster rechts mit Laden */
  re(c, x0 + 51, wand + 19, 10, 9, 'k'); re(c, x0 + 52, wand + 20, 8, 7, 'x');
  re(c, x0 + 52, wand + 20, 8, 1, 'z');
  re(c, x0 + 61, wand + 19, 4, 9, 'k'); re(c, x0 + 62, wand + 20, 2, 7, 'b');
  /* Sockel */
  re(c, x0 + 1, boden - 3, b - 2, 2, 'S'); re(c, x0 + 1, boden - 3, b - 2, 1, 's');
  /* Ziegeldach von oben: Reihen von Ziegeln, rechts heller (Licht von oben rechts) */
  const dy0 = -14;
  re(c, x0 - 2, dy0, b + 4, wand - dy0 + 2, 'k');
  for (let y = dy0 + 1, reihe = 0; y < wand + 1; y += 4, reihe++) {
    re(c, x0 - 1, y, b + 2, 4, 'r');
    re(c, x0 - 1, y + 3, b + 2, 1, 'R');
    for (let x = x0 - 1 + (reihe % 2) * 3; x < x0 + b + 1; x += 6) { re(c, x, y, 1, 3, 'R'); re(c, x + 1, y, Math.min(3, x0 + b - x), 1, 'o'); }
  }
  re(c, x0 + b - 10, dy0 + 1, 11, wand - dy0, 'o'); raster(c, x0 + b - 10, dy0 + 1, 11, wand - dy0, 'r');
  re(c, x0 - 1, dy0 + 1, 4, wand - dy0, 'R');
  /* First */
  re(c, x0 - 1, dy0 + 9, b + 2, 3, 'k'); re(c, x0, dy0 + 10, b, 1, 'o');
  /* Traufkante */
  re(c, x0 - 2, wand + 1, b + 4, 2, 'k'); re(c, x0 - 1, wand + 1, b + 2, 1, 'R');
  /* Möwe auf dem Dach */
  re(c, x0 + 14, dy0 + 4, 5, 3, 'k'); re(c, x0 + 15, dy0 + 4, 3, 2, 'W'); re(c, x0 + 18, dy0 + 5, 1, 1, 'a'); re(c, x0 + 14, dy0 + 5, 2, 1, 'S');
  if (zf() < 2) re(c, x0 + 30, dy0 + 18, 3, 1, 'W');               // Vogelkot
}

/* Netzgestell: zwei Pfosten, Querstange, ein Netz hängt zum Trocknen. */
function netzgestell(c) {
  const x0 = 74, x1 = 92, oben = 18, boden = 64;
  for (const x of [x0, x1]) { re(c, x - 1, oben, 4, boden - oben, 'k'); re(c, x, oben + 1, 2, boden - oben - 2, 'b'); re(c, x + 1, oben + 1, 1, boden - oben - 2, 'e'); }
  re(c, x0 - 2, oben - 1, x1 - x0 + 6, 4, 'k'); re(c, x0 - 1, oben, x1 - x0 + 4, 2, 'b'); re(c, x0 - 1, oben, x1 - x0 + 4, 1, 'H');
  /* Netz: Maschen als Gitter, unten durchhängend */
  for (let y = oben + 3; y < oben + 30; y++) {
    const breit = y < oben + 24 ? 0 : (y - oben - 24);
    for (let x = x0 + 3 + breit; x < x1 - 1 - breit; x++) if ((x + y) % 3 === 0 || (x - y) % 3 === 0) re(c, x, y, 1, 1, (x + y) % 6 === 0 ? 'T' : 'D');
  }
  /* Korkschwimmer am unteren Rand */
  for (let x = x0 + 5; x < x1 - 2; x += 4) { re(c, x, oben + 27, 2, 2, 'k'); re(c, x, oben + 27, 1, 1, 'a'); }
}

/* Kran: Pfosten auf einem Steinsockel, Ausleger nach rechts, an ihm hängt eine Kiste. */
function kran(c) {
  const px0 = 104, oben = -40, boden = 70;
  kasten(c, px0 - 6, boden - 6, 16, 8, 'S'); re(c, px0 - 5, boden - 5, 14, 1, 'q');
  re(c, px0 - 1, oben, 6, boden - oben - 5, 'k'); re(c, px0, oben + 1, 4, boden - oben - 7, 'b');
  re(c, px0 + 3, oben + 1, 1, boden - oben - 7, 'e'); re(c, px0, oben + 1, 1, boden - oben - 7, 'B');
  /* Ausleger */
  re(c, px0 - 3, oben, 28, 5, 'k'); re(c, px0 - 2, oben + 1, 26, 3, 'b'); re(c, px0 - 2, oben + 1, 26, 1, 'H');
  /* Strebe als Treppe aus Pixeln */
  for (let i = 0; i < 14; i++) { re(c, px0 + 4 + i, oben + 18 - i, 3, 3, 'k'); re(c, px0 + 5 + i, oben + 18 - i, 1, 1, 'b'); }
  /* Seilrolle und Seil */
  re(c, px0 + 19, oben + 4, 5, 4, 'k'); re(c, px0 + 20, oben + 5, 3, 2, 'I');
  re(c, px0 + 21, oben + 8, 1, 40, 'T');
  /* Last: Netzbündel mit Fisch */
  kasten(c, px0 + 16, oben + 47, 12, 9, 'Y'); re(c, px0 + 17, oben + 48, 10, 1, 'y');
  for (let x = px0 + 17; x < px0 + 27; x += 2) re(c, x, oben + 50, 1, 5, 'A');
  re(c, px0 + 18, oben + 46, 7, 2, 'i');
  /* Kurbel am Pfosten */
  re(c, px0 - 4, boden - 26, 4, 4, 'k'); re(c, px0 - 3, boden - 25, 2, 2, 'I'); re(c, px0 - 6, boden - 30, 2, 8, 'b');
}

/* Waren auf dem Kai */
function korb(c, x, y, fisch) {
  re(c, x, y, 12, 9, 'k'); re(c, x + 1, y + 1, 10, 7, 'Y');
  for (let i = x + 2; i < x + 11; i += 2) re(c, i, y + 2, 1, 6, 'A');
  re(c, x + 1, y + 1, 10, 1, 'y');
  if (fisch) { re(c, x + 2, y, 8, 2, 'i'); re(c, x + 3, y - 1, 5, 1, 'I'); re(c, x + 8, y, 2, 1, 'I'); re(c, x + 4, y, 1, 1, 'k'); }
}
function fass(c, x, y) {
  re(c, x, y, 10, 13, 'k'); re(c, x + 1, y + 1, 8, 11, 'b'); re(c, x + 6, y + 1, 2, 11, 'e'); re(c, x + 1, y + 1, 1, 11, 'B');
  re(c, x + 1, y + 3, 8, 1, 'I'); re(c, x + 1, y + 9, 8, 1, 'I'); re(c, x + 2, y + 1, 6, 1, 'H');
}
function amphore(c, x, y) {
  re(c, x + 2, y, 4, 2, 'k'); re(c, x + 1, y + 2, 6, 1, 'k'); re(c, x, y + 3, 8, 8, 'k'); re(c, x + 2, y + 11, 4, 2, 'k');
  re(c, x + 3, y + 1, 2, 2, 'o'); re(c, x + 1, y + 4, 6, 6, 'o'); re(c, x + 5, y + 4, 1, 5, 'Q'); re(c, x + 1, y + 4, 1, 6, 'r'); re(c, x + 3, y + 10, 2, 2, 'r');
}
function seilrolle(c, x, y) {
  re(c, x, y, 10, 6, 'k'); re(c, x + 1, y + 1, 8, 4, 'T'); re(c, x + 3, y + 2, 4, 2, 'k'); re(c, x + 2, y + 1, 5, 1, 't');
}

/* Steg aus Brettern vom Kai in den Fluss, mit Pfählen; am Ende eine Laterne. */
const STEG = { x: 56, b: 16, y0: 104, y1: 166 };
function steg(c, eis = false) {
  const { x, b, y0, y1 } = STEG;
  /* Pfähle unter dem Steg (sichtbar zwischen den Brettern am Rand) und ihr Fuß im Wasser */
  for (let y = y0 + 22; y <= y1 - 8; y += 20) for (const px1 of [x - 2, x + b - 1]) {
    re(c, px1, y - 4, 3, 10, 'k'); re(c, px1 + 1, y - 3, 1, 8, 'N');
    if (eis) { re(c, px1 - 2, y + 5, 7, 2, '0'); re(c, px1 - 1, y + 7, 5, 1, FLUSS_FARBEN.eisSchatten); re(c, px1, y + 4, 3, 2, 'k'); }
    else re(c, px1 - 1, y + 6, 5, 1, 'C');
  }
  re(c, x, y0, b, y1 - y0, 'k');
  for (let y = y0 + 1; y < y1 - 1; y += 4) {
    re(c, x + 1, y, b - 2, 3, 'b'); re(c, x + 1, y, b - 2, 1, 'H'); re(c, x + b - 3, y, 2, 3, 'e');
    if ((y >> 2) % 3 === 0) re(c, x + 4, y + 1, 1, 1, 'B');     // Nagel
  }
  /* Laterne auf dem letzten Pfahl rechts */
  re(c, x + b - 2, y1 - 20, 4, 18, 'k'); re(c, x + b - 1, y1 - 19, 2, 16, 'n');
  re(c, x + b - 3, y1 - 26, 6, 7, 'k'); re(c, x + b - 2, y1 - 25, 4, 5, 'Q'); re(c, x + b - 2, y1 - 25, 4, 1, 'A'); re(c, x + b, y1 - 24, 1, 2, 'Z');
}

/* Boot von schräg oben: Rumpf, Ducht, Riemen. x, y = linke obere Ecke (26 × 11). */
function boot(c, x, y, ruder = 0, fischer = false) {
  re(c, x + 3, y, 20, 1, 'k'); re(c, x + 1, y + 1, 24, 1, 'k'); re(c, x, y + 2, 26, 6, 'k'); re(c, x + 1, y + 8, 24, 1, 'k'); re(c, x + 3, y + 9, 20, 1, 'k');
  re(c, x + 3, y + 1, 20, 1, 'H'); re(c, x + 1, y + 2, 24, 1, 'b');
  re(c, x + 2, y + 3, 22, 4, 'B'); re(c, x + 1, y + 7, 24, 1, 'n'); re(c, x + 3, y + 8, 20, 1, 'n');
  re(c, x + 12, y + 2, 2, 5, 'b');                                 // Ducht
  re(c, x + 4, y + 4, 4, 2, 'Y');                                  // Netz im Boot
  if (fischer) {
    re(c, x + 15, y - 3, 4, 8, 'k'); re(c, x + 16, y - 2, 2, 2, 'f'); re(c, x + 16, y, 2, 4, 'u');
  }
  /* Riemen: zwei Lagen, beim Rudern wechselnd */
  const r = ruder ? 1 : 0;
  re(c, x + 9 - r * 2, y - 2 + r, 1, 3, 'e'); re(c, x + 9 - r * 2, y + 9 - r, 1, 3, 'e');
}

/* Boot im Winter: leer, die Riemen liegen drin, Schnee auf Bug, Ducht und Netz. Um den Rumpf eine zackige Scholle aus
   angefrorenem Schnee, davon gehen ein paar kurze Risse ins Eis. Maße wie boot(). */
const EISRAND = [[5, 14], [1, 21], [-1, 26], [-3, 30], [-4, 33], [-4, 32], [-3, 32], [-4, 33], [-4, 33], [-3, 31], [-2, 29], [0, 27], [3, 20], [8, 9]];   // je Zeile ab y - 2: Beginn, Breite
function bootImEis(c, x, y) {
  const { eisSchatten, eisRiss } = FLUSS_FARBEN;
  EISRAND.forEach(([ab, breit], i) => { re(c, x + ab, y - 1 + i, breit, 1, eisSchatten); });
  EISRAND.forEach(([ab, breit], i) => { re(c, x + ab, y - 2 + i, breit, 1, '0'); });
  for (const [rx, ry] of [[-5, 4], [-6, 5], [-7, 5], [-8, 6], [-9, 6], [29, 3], [30, 2], [31, 2], [32, 1], [7, 12], [6, 13], [6, 14], [5, 15], [22, 12], [23, 13], [24, 13], [25, 14]]) re(c, x + rx, y + ry, 1, 1, eisRiss);
  /* Rumpf */
  re(c, x + 3, y, 20, 1, 'k'); re(c, x + 1, y + 1, 24, 1, 'k'); re(c, x, y + 2, 26, 6, 'k'); re(c, x + 1, y + 8, 24, 1, 'k');
  re(c, x + 3, y + 1, 20, 1, 'H'); re(c, x + 1, y + 2, 24, 1, 'b');
  re(c, x + 2, y + 3, 22, 4, 'B'); re(c, x + 1, y + 7, 24, 1, 'n');
  re(c, x + 12, y + 2, 2, 5, 'b');
  re(c, x + 4, y + 5, 18, 1, 'e'); re(c, x + 3, y + 5, 2, 1, 'H');          // Riemen im Boot
  /* Schnee */
  re(c, x + 3, y + 1, 6, 1, '0'); re(c, x + 1, y + 2, 5, 1, '0'); re(c, x + 2, y + 3, 3, 1, '0');
  re(c, x + 12, y + 2, 2, 1, '0'); re(c, x + 20, y + 1, 3, 1, '0'); re(c, x + 22, y + 2, 3, 1, '0');
  for (const [sx, b] of [[2, 3], [10, 5], [20, 3]]) re(c, x + sx, y + 8, b, 1, '0');   // Eis kriecht am Rumpf hoch
}

function zeichneHafen(c, info) {
  const zf = info.zufall, eis = info.variante === 'eis';
  kai(c, zf);
  schuppen(c, zf);
  netzgestell(c);
  kran(c);
  /* Waren auf dem Kai, die Mitte bleibt frei (dort gehen die Leute zum Steg) */
  fass(c, 4, 70); fass(c, 13, 72); amphore(c, 25, 74); amphore(c, 33, 76);
  korb(c, 6, 90, true); korb(c, 20, 92, true); seilrolle(c, 38, 94);
  korb(c, 84, 76, true); korb(c, 96, 86, false); fass(c, 112, 80); amphore(c, 82, 92);
  /* Poller am Kai, Leine zum Boot */
  for (const x of [48, 76]) { re(c, x, 98, 5, 6, 'k'); re(c, x + 1, 99, 3, 4, 'S'); re(c, x + 1, 99, 3, 1, 'q'); }
  if (eis) bootImEis(c, 76, 138);                                  // die Scholle liegt hinter dem Steg
  steg(c, eis);
  /* festgemachtes Boot rechts am Steg, Leine zum Poller */
  if (!eis) boot(c, 76, 138);
  for (let i = 0; i < 6; i++) re(c, 78 + (i >> 1), 104 + i * 6, 1, 6, 'T');
}

/* ---------- Animation: das Fischerboot ---------- */

const RUHE = { x: 26, y: 136 };          // liegt links am Steg
const DRAUSSEN = { x: -44, y: 176 };     // so weit rudert es hinaus
const ZYKLUS = 52;                       // Sekunden: 32 liegen, 8 hinaus, 4 draußen, 8 zurück

const laufMerker = new WeakMap();
function laeuft(geb, z) {
  if (!z) return true;
  const takt = z.zeit ? z.zeit.takt : 0;
  let m = laufMerker.get(geb);
  if (!m || takt - m.takt >= 5 || takt < m.takt) {
    let an = false;
    try { an = !!betriebZustand(z, geb).laeuft; } catch { an = false; }
    m = { takt, an };
    laufMerker.set(geb, m);
  }
  return m.an;
}

const istEis = z => !!z && jahreszeit(z) === WINTER;         // der Fluss ist zugefroren (KONZEPT 14.8)

function fischerboot(c, geb, t, z) {
  if (istEis(z)) { bootImEis(c, RUHE.x, RUHE.y); return; }  // liegt fest, nichts bewegt sich
  let x = RUHE.x, y = RUHE.y, faehrt = false;
  if (laeuft(geb, z)) {
    const p = (t + geb.id * 7.3) % ZYKLUS;
    let a = 0;
    if (p >= 32 && p < 40) a = (p - 32) / 8;
    else if (p >= 40 && p < 44) a = 1;
    else if (p >= 44) a = 1 - (p - 44) / 8;
    a = a * a * (3 - 2 * a);
    x = Math.round(RUHE.x + (DRAUSSEN.x - RUHE.x) * a);
    y = Math.round(RUHE.y + (DRAUSSEN.y - RUHE.y) * a);
    faehrt = (p >= 32 && p < 40) || p >= 44;
  }
  const ruder = faehrt ? Math.floor(t * 2.5) % 2 : 0;
  /* Kielwasser: zwei helle Punkte hinter dem Boot */
  if (faehrt) { re(c, x + 27, y + 4 + ruder, 2, 1, 'l'); re(c, x + 30, y + 6 - ruder, 1, 1, 'l'); }
  boot(c, x, y, ruder, true);
}

registriereGebaeude('hafen', {
  hoehe: 44, rand: 72,
  zeichne: zeichneHafen,
  variante(geb, z) { return istEis(z) ? 'eis' : ''; },
  licht: [{ x: 58, y: 49, r: 10 }, { x: STEG.x + STEG.b, y: STEG.y1 - 22, r: 13 }],
  animation(c, geb, t, z) { fischerboot(c, geb, t, z); }
});
