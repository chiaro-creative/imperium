/* Grafik-Gruppe A: Forum (8 Stufen), Haus (2 Stufen), Lager, Taverne und Kaserne (je 3 Stufen), Auftragstafel, Marktplatz.

   Aufbau der Datei:
     1. Bausteine  – Wände, Dächer, Türen, Fenster, Säulen (kleine Zeichenfunktionen)
     2. Dinge      – Fässer, Kisten, Säcke, Amphoren … als Zeichen-Karten (ein Zeichen = eine Palettenfarbe)
     3. Bewegtes   – Tücher, Flammen, Laterne
     4. Gebäude    – je Gebäude eine Zeichenfunktion und am Ende die Anmeldung

   Maße: Ursprung (0,0) = linke obere Ecke der Grundfläche, 1 Kachel = 32 Weltpixel, y wächst nach unten.
   Die Vorderwand endet auf der Unterkante der Grundfläche, darüber liegt das Dach von oben gesehen.
   Licht kommt von oben rechts: rechte Kanten hell, linke dunkel. Nur ganze Pixel, nur Farben der Palette.

   Bewegtes (Banner, Flammen): Im festen Bild steht nur ein schmaler „Kern“. Die Bewegung zeichnet jedes Bild
   die ganze Form darüber und verdeckt den Kern immer. So bleibt nichts stehen, und in Menüs sieht man trotzdem ein Banner. */

import { registriereGebaeude } from './register.js';
import { px, spr, rauschen, raster, leinwand } from '../pixel.js';

/* =====================================================================================
   1. Bausteine
   ===================================================================================== */

/** Gefülltes Rechteck; zeichnet nichts bei Breite oder Höhe ≤ 0. */
function re(c, x, y, b, h, f) { if (b > 0 && h > 0) px(c, x, y, b, h, f); }

/** Rechteck mit 1 Pixel Umriss. */
function kasten(c, x, y, b, h, f, um = 'k') { re(c, x, y, b, h, um); re(c, x + 1, y + 1, b - 2, h - 2, f); }

/* Dacharten: Grundfarbe, Lichtkante, Schattenkante, Höhe einer Reihe, Breite eines Ziegels */
const ZIEGEL = { grund: 'r', hell: 'o', dunkel: 'R', reihe: 5, teil: 7 };
const ZIEGEL_ALT = { grund: 'R', hell: 'r', dunkel: 'N', reihe: 5, teil: 7 };   // dunkler, für die Kaserne
const SCHINDEL = { grund: 'b', hell: 'e', dunkel: 'B', reihe: 4, teil: 5 };     // Holzschindeln

function dachreihe(c, x, b, y, h, j, art, hinten, zf) {
  const { grund, hell, dunkel, teil } = art;
  const versatz = j % 2 ? Math.floor(teil / 2) : 0;
  if (hinten) {
    /* hinterer Hang: liegt im Licht, heller Grund, feine Fugen */
    re(c, x, y, b, h, hell);
    for (let xx = x + versatz; xx < x + b; xx += teil) {
      if (zf() < 0.1) re(c, xx + 1, y, Math.min(teil - 1, x + b - xx - 1), h - 1, grund);   // einzelner dunklerer Ziegel
      re(c, xx, y, 1, h - 1, grund);
    }
    re(c, x, y + h - 1, b, 1, grund);
    return;
  }
  re(c, x, y, b, 1, hell);
  for (let xx = x + versatz; xx < x + b; xx += teil) {
    const wahl = zf(), breit = Math.min(teil - 1, x + b - xx - 1);
    if (wahl < 0.07) re(c, xx + 1, y + 1, breit, h - 2, hell);                              // heller Ersatzziegel
    else if (wahl < 0.13) { re(c, xx + 1, y + 1, breit, h - 2, dunkel); re(c, xx + 1, y + 1, breit, 1, grund); }   // alter, dunkler Ziegel
    re(c, xx, y + 1, 1, h - 2, dunkel);
    if (xx + 1 < x + b && wahl >= 0.07) re(c, xx + 1, y + 1, 1, 1, hell);
  }
  re(c, x, y + h - 1, b, 1, dunkel);
}

/** Dach von oben gesehen, Reihen quer. x, y, b, h = Außenmaß samt Umriss.
    first = Abstand des Firsts von der Oberkante (0 = Pultdach ohne First). Über dem First liegt der hintere Hang (heller). */
function dach(c, x, y, b, h, zf, art = ZIEGEL, first = Math.round(h * 0.36)) {
  const { grund, hell, dunkel, reihe, teil } = art;
  kasten(c, x, y, b, h, grund);
  const xi = x + 1, bi = b - 2, oben = y + 1, unten = y + h - 1, traufe = unten - 3;
  let vorn = oben + 3;
  if (first > 0) {
    const yf = y + first;
    re(c, xi, oben, bi, yf - oben, hell);
    for (let yy = yf - reihe, j = 0; yy >= oben; yy -= reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, true, zf);
    re(c, xi, yf, bi, 1, dunkel);                                               // First: Reihe aus Firstziegeln
    re(c, xi, yf + 1, bi, 2, hell); re(c, xi, yf + 3, bi, 1, dunkel);
    for (let xx = xi + 4; xx < xi + bi; xx += teil + 2) re(c, xx, yf + 1, 1, 2, dunkel);
    vorn = yf + 4;
  } else {
    re(c, xi, oben, bi, 2, hell); re(c, xi, oben + 2, bi, 1, dunkel);
  }
  for (let yy = vorn, j = 0; yy + reihe <= traufe; yy += reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, false, zf);
  rauschen(c, xi, vorn, bi, traufe - vorn, dunkel + hell, 0.02, zf);
  re(c, xi, traufe, bi, 3, dunkel);                                             // Traufe
  for (let xx = xi; xx < xi + bi; xx += teil) re(c, xx, unten - 1, 1, 1, 'k');
  re(c, xi, oben, 1, traufe - oben, dunkel);                                    // linker Rand im Schatten
  re(c, xi + bi - 1, vorn, 1, traufe - vorn, hell);                             // rechter Rand im Licht
}

/** Moos und Flechten an der Traufe (unten am Dach). */
function moos(c, x, y, b, zf, n) {
  for (let i = 0; i < n; i++) {
    const xx = x + Math.floor(zf() * (b - 4));
    re(c, xx, y, 2 + Math.floor(zf() * 3), 1, 'O'); re(c, xx + 1, y - 1, 1 + Math.floor(zf() * 2), 1, 'L');
  }
}

/** Bretterdach von oben (Lager): lange Bretter vom First zur Traufe, eine Querlatte mit Nägeln.
    first = Abstand des Firsts von der Oberkante; der hintere Hang darüber liegt im Licht und ist heller. */
function bretterdach(c, x, y, b, h, zf, first = Math.round(h * 0.36)) {
  kasten(c, x, y, b, h, 'b');
  const xi = x + 1, bi = b - 2, yi = y + 1, yf = y + first, unten = y + h - 1;
  for (let xx = xi; xx < xi + bi; xx += 6) {
    const breit = Math.min(6, xi + bi - xx), wahl = zf();
    /* vorderer Hang: einzelne dunklere und hellere Bretter */
    if (wahl < 0.25) re(c, xx, yf, breit, unten - yf, 'n');
    else if (wahl < 0.4) re(c, xx, yf, breit, unten - yf, 'e');
    re(c, xx, yf, 1, unten - yf, 'B');
    if (breit > 2 && wahl >= 0.4) re(c, xx + breit - 1, yf, 1, unten - yf, 'e');
    if (breit > 4) re(c, xx + 2, yf + 8 + Math.floor(zf() * (unten - yf - 16)), 2, 1, 'B');   // Astloch
    /* hinterer Hang */
    re(c, xx, yi, breit, yf - yi, wahl < 0.25 ? 'b' : 'e');
    re(c, xx, yi, 1, yf - yi, wahl < 0.25 ? 'B' : 'b');
  }
  re(c, xi, yf, bi, 1, 'k'); re(c, xi, yf + 1, bi, 2, 'e'); re(c, xi, yf + 1, bi, 1, 'H'); re(c, xi, yf + 3, bi, 1, 'k');   // Firstbalken
  for (let xx = xi + 8; xx < xi + bi; xx += 16) re(c, xx, yf + 1, 1, 2, 'B');
  const yl = yf + Math.round((unten - yf) * 0.5);                   // Querlatte
  re(c, xi, yl, bi, 1, 'k'); re(c, xi, yl + 1, bi, 2, 'B'); re(c, xi, yl + 1, bi, 1, 'b');
  for (let xx = xi + 3; xx < xi + bi; xx += 6) re(c, xx, yl + 1, 1, 1, 'k');
  re(c, xi, unten - 3, bi, 3, 'B');                                 // Traufe
  for (let xx = xi; xx < xi + bi; xx += 6) re(c, xx, unten - 1, 1, 1, 'k');
  re(c, xi, yf + 4, 1, unten - yf - 4, 'B');                        // linker Rand im Schatten
  re(c, xi + bi - 1, yf + 4, 1, unten - yf - 7, 'e');               // rechter Rand im Licht
}

/** Sockel aus groben Steinen (ohne Umriss, kommt unten in eine Wand). */
function sockel(c, x, y, b, h) {
  re(c, x, y, b, h, 'S');
  for (let r = 0; r * 4 < h; r++) {
    for (let i = x + (r % 2 ? 4 : 0); i < x + b; i += 8) {
      re(c, i, y + r * 4, Math.min(7, x + b - i), 1, 's');
      if (i + 7 < x + b) re(c, i + 7, y + r * 4, 1, Math.min(4, h - r * 4), 'z');
    }
  }
  re(c, x, y + h - 1, b, 1, 'z');
}

const PUTZLOCH = [  // Putz abgeplatzt: zwei Lagen Ziegel schauen heraus
  '.PPPPP..', 'PrrPrRPP', 'PPPPPPPP', 'PRPrrPrP', '.PPPPPPP', '..PPPP..'
];

/** Verputzte Wand mit Umriss. opt.risse / opt.ziegel = Listen von [x, y] für Risse und abgeplatzte Stellen,
    opt.sockel = Höhe des Steinsockels. */
function putzwand(c, x, y, b, h, zf, opt = {}) {
  kasten(c, x, y, b, h, 'p');
  const xi = x + 1, yi = y + 1, bi = b - 2, hi = h - 2;
  rauschen(c, xi, yi + 4, bi, hi - 4, 'P', 0.06, zf);
  for (const [cx, cy] of opt.risse || []) {
    re(c, cx, cy, 1, 2, 'P'); re(c, cx + 1, cy + 2, 1, 2, 'P'); re(c, cx, cy + 4, 1, 2, 'P'); re(c, cx - 1, cy + 6, 1, 1, 'P');
  }
  for (const [cx, cy] of opt.ziegel || []) {                        // Putz abgeplatzt, Ziegel schauen heraus
    spr(c, PUTZLOCH, cx, cy);
  }
  re(c, xi, yi, bi, 3, 'P'); raster(c, xi, yi + 3, bi, 1, 'P');     // Schatten unter der Traufe
  re(c, xi, yi, 2, hi, 'P');                                        // linke Kante im Schatten
  re(c, xi + bi - 1, yi + 4, 1, hi - 4, 'W');                       // rechte Kante im Licht
  if (opt.sockel) {
    raster(c, xi, yi + hi - opt.sockel - 2, bi, 2, 'P');            // feuchter Rand über dem Sockel
    sockel(c, xi, yi + hi - opt.sockel, bi, opt.sockel);
  }
}

/* Steinarten für Quaderwände */
const GRAU = { grund: 's', fuge: 'S', hell: 'q', tief: 'z' };
const TRAVERTIN = { grund: 'q', fuge: 's', hell: 'W', tief: 'S' };
const MARMOR = { grund: 'W', fuge: '4', hell: 'W', tief: '5' };

/** Quaderwand in Lagen (ohne Umriss). */
function quader(c, x, y, b, h, zf, f = GRAU, reihe = 5, stein = 10) {
  re(c, x, y, b, h, f.grund);
  for (let r = 0; r * reihe < h; r++) {
    const yy = y + r * reihe, hh = Math.min(reihe, h - r * reihe);
    if (hh === reihe) re(c, x, yy + reihe - 1, b, 1, f.fuge);
    for (let xx = x + (r % 2 ? Math.floor(stein / 2) : 0); xx < x + b; xx += stein) {
      if (xx > x) re(c, xx, yy, 1, hh, f.fuge);
      re(c, xx + 1, yy, Math.min(Math.floor(stein / 2), x + b - xx - 1), 1, f.hell);
    }
  }
  rauschen(c, x, y, b, h, f.fuge + f.tief + f.hell, 0.045, zf);
}

/** Holztür. x, y, b, h = Außenmaß samt Umriss, steht unten offen auf der Schwelle.
    opt.zwei = zwei Flügel · opt.ecke = Wandfarbe für abgerundete obere Ecken */
function tuer(c, x, y, b, h, opt = {}) {
  const { holz = 'b', hell = 'e', dunkel = 'B', band = 'z', zwei = false, ecke = null } = opt;
  re(c, x, y, b, h, 'k');
  re(c, x + 1, y + 1, b - 2, h - 1, dunkel);
  for (let i = x + 2; i < x + b - 2; i += 4) {
    re(c, i, y + 3, Math.min(3, x + b - 2 - i), h - 3, holz);
    re(c, i, y + 3, 1, h - 3, hell);
  }
  const mitteY = y + Math.round(h / 2);
  re(c, x + 1, y + Math.round(h * 0.28), b - 2, 1, band);
  re(c, x + 1, y + Math.round(h * 0.74), b - 2, 1, band);
  if (zwei) {
    const m = x + Math.floor(b / 2);
    re(c, m - 1, y + 1, 2, h - 1, 'k');
    re(c, m - 4, mitteY, 2, 3, 'a'); re(c, m - 4, mitteY + 2, 2, 1, 'A');
    re(c, m + 2, mitteY, 2, 3, 'a'); re(c, m + 2, mitteY + 2, 2, 1, 'A');
  } else {
    re(c, x + b - 5, mitteY, 2, 2, 'a'); re(c, x + b - 4, mitteY + 1, 1, 1, 'A');
  }
  if (ecke) {
    re(c, x, y, 2, 1, ecke); re(c, x, y + 1, 1, 1, ecke);
    re(c, x + b - 2, y, 2, 1, ecke); re(c, x + b - 1, y + 1, 1, 1, ecke);
  }
}

/** Türschwelle aus Stein, ragt 1 Pixel vor die Wand. x, b = Außenmaß, y = Oberkante. */
function schwelle(c, x, y, b) {
  re(c, x, y, b, 4, 'k'); re(c, x + 1, y, b - 2, 2, 'q'); re(c, x + 1, y + 2, b - 2, 1, 's');
}

/** Blumenkasten: Holzkasten, darüber Grün und Blüten. x, y = linke obere Ecke des Grüns. */
function blumenkasten(c, x, y, b, blueten = 'ma') {
  re(c, x, y + 2, b, 5, 'k'); re(c, x + 1, y + 3, b - 2, 3, 'b'); re(c, x + 1, y + 3, b - 2, 1, 'e');
  for (let i = 0; i + 2 <= b - 2; i += 2) {
    re(c, x + 1 + i, y + 1, 2, 2, i % 4 ? 'G' : 'g');
    if (i % 4 === 2) re(c, x + 1 + i, y, 1, 1, blueten[(i >> 2) % blueten.length]);
    else re(c, x + 2 + i, y, 1, 1, 'h');
  }
}

/** Fenster. x, y, b, h = Rahmen außen. opt.laden = [Farbe, dunklere Farbe] für Fensterläden,
    opt.ladenB = Breite eines Ladens samt Umriss · opt.sims = Steinsims · opt.kasten = Blüten für einen Blumenkasten */
function fenster(c, x, y, b, h, opt = {}) {
  if (opt.laden) {
    const [lf, ld] = opt.laden, lb = opt.ladenB || 5;
    for (const lx of [x - lb + 1, x + b - 1]) {
      kasten(c, lx, y, lb, h, lf);
      for (let yy = y + 2; yy < y + h - 1; yy += 3) re(c, lx + 1, yy, lb - 2, 1, ld);
    }
    re(c, x + b + lb - 3, y + 1, 1, h - 2, ld);                     // Kante des rechten Ladens
  }
  kasten(c, x, y, b, h, opt.rahmen || 'b');
  re(c, x + 2, y + 2, b - 4, h - 4, 'x');
  re(c, x + 2, y + 2 + Math.floor((h - 4) / 2), b - 4, Math.ceil((h - 4) / 2), 'N');
  if (b % 2) re(c, x + (b - 1) / 2, y + 2, 1, h - 4, opt.rahmen || 'b');   // Mittelsprosse, immer genau mittig
  else re(c, x + b / 2 - 1, y + 2, 2, h - 4, opt.rahmen || 'b');
  re(c, x + 2, y + Math.floor(h / 2) - 1, b - 4, 1, opt.rahmen || 'b');
  re(c, x + 3, y + 3, 2, 1, 'q');                                   // Glanz
  if (opt.sims) { re(c, x - 2, y + h - 1, b + 4, 3, 'k'); re(c, x - 1, y + h - 1, b + 2, 1, 'q'); re(c, x - 1, y + h, b + 2, 1, 's'); }
  if (opt.kasten) blumenkasten(c, x - 1, y + h, b + 2, opt.kasten);
}

/* Säulen: Stein oder Marmor */
const SAEULE_STEIN = { hell: 'q', mittel: 's', rille: 'P' };
const SAEULE_MARMOR = { hell: 'W', mittel: '4', rille: '5' };

/** Säule. x = linke Kante des Schafts, y = Oberkante des Kapitells, h = ganze Höhe, w = Breite des Schafts. */
function saeule(c, x, y, h, w = 6, f = SAEULE_STEIN, gold = false) {
  re(c, x - 1, y + 3, w + 2, h - 6, 'k');
  re(c, x, y + 3, w, h - 6, f.hell);
  re(c, x, y + 3, 2, h - 6, f.mittel);                              // Schattenseite links
  for (let i = 2; i < w - 1; i += 2) re(c, x + i, y + 5, 1, h - 10, f.rille);   // Kanneluren
  re(c, x - 2, y, w + 4, 4, 'k');                                   // Kapitell
  re(c, x - 1, y + 1, w + 2, 1, f.hell); re(c, x - 1, y + 2, w + 2, 1, gold ? 'a' : f.mittel);
  re(c, x - 2, y + h - 4, w + 4, 4, 'k');                           // Basis
  re(c, x - 1, y + h - 3, w + 2, 1, f.hell); re(c, x - 1, y + h - 2, w + 2, 1, f.mittel);
}

/** Gefüllte Kreisscheibe (aus Zeilen) und Raute, für Mosaike. mx, my = Mitte, r = Radius. */
function scheibe(c, mx, my, r, f) {
  for (let dy = -r; dy < r; dy++) {
    const hb = Math.round(Math.sqrt(r * r - (dy + 0.5) * (dy + 0.5)));
    re(c, mx - hb, my + dy, hb * 2, 1, f);
  }
}
function raute(c, mx, my, r, f) {
  for (let dy = -r; dy < r; dy++) {
    const hb = Math.floor(r - Math.abs(dy + 0.5) + 0.5);
    re(c, mx - hb, my + dy, hb * 2, 1, f);
  }
}

/** Grasbüschel am Fuß einer Wand. */
function grasbueschel(c, x, y) {
  re(c, x, y - 2, 1, 3, 'G'); re(c, x + 1, y - 1, 1, 2, 'h'); re(c, x - 1, y, 1, 1, 'j');
}

/* =====================================================================================
   2. Dinge (Zeichen-Karten)
   ===================================================================================== */

const FASS = [
  '..kkkkkk..', '.kebbbbek.', '.kbBBBBbk.', 'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek',
  'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek', 'kzzzzzzzzk', '.kBBBBBBk.', '..kkkkkk..'
];
const KISTE = [
  'kkkkkkkkkkkk', 'keeeeeeeeeek', 'keeeeeeeeeek', 'kkkkkkkkkkkk', 'kbBbbbbbbBbk', 'kbbBbbbbBbbk',
  'kbbbBbbBbbbk', 'kbbbbBBbbbbk', 'kbbbBbbBbbbk', 'kBBBBBBBBBBk', 'kkkkkkkkkkkk'
];
const KISTE_KLEIN = [
  'kkkkkkkkk', 'keeeeeeek', 'kkkkkkkkk', 'kbbBbBbbk', 'kbbBbBbbk', 'kbbBbBbbk', 'kBBBBBBBk', 'kkkkkkkkk'
];
const TOPF = [
  '.k.kk...', 'kmkkak..', 'kgkhgk..', 'kggggGk.', '.kgGGk..', 'kkkkkkkk', 'kRrrrook', '.kRrrok.', '.kRRrrk.', '..kkkk..'
];
const LORBEER = [   // Kübel mit rundem Lorbeerbusch
  '..kkkkk..', '.kGgghhk.', 'kGGggghhk', 'kjGGggghk', 'kjGGgggGk', '.kjGGGGk.', '..kkBkk..', '.kkkkkkk.',
  '.kRrrrok.', '.kRrrrok.', '..kRrok..', '..kkkkk..'
];
const BANK = [
  'kkkkkkkkkkkkkkkk', 'keeeeeeeeeeeeeek', 'kbbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkkk', '.kBk........kBk.', '.kBk........kBk.', '.kkk........kkk.'
];
const AMPHORE = [
  '..kkkk..', '..kRok..', '.kkRokk.', 'kRkrokok', 'kkRrookk', '.kRrrook', '.kRrrook', '.kRrrook',
  '.kkRrokk', '..kRrok.', '..kkrkk.', '...kk...'
];
const SACK = [
  '....kk....', '...kttk...', '..kkbbkk..', '.kTttttkk.', 'kTTtttttk.', 'kTTttttttk', 'kTTttttttk', 'kTTTtttttk', '.kTTTTttk.', '..kkkkkk..'
];
const SACK_LIEGEND = [
  '..kkkkkkkk...', '.kTtttttttkk.', 'kTTttttttttbk', 'kTTTtttttttbk', '.kTTTTTTttkk.', '..kkkkkkkk...'
];
const KORB = [      // v/V = Inhalt, wird beim Zeichnen umgefärbt
  '.kkkkkkkk.', 'kvvVvvVvvk', 'kkkkkkkkkk', 'kYAYAYAYAk', 'kAYAYAYAYk', '.kYAYAYAk.', '..kkkkkk..'
];
const SCHILD = [    // römischer Schild, rot mit goldenem Buckel
  'kkkkkkk', 'kMmmmmk', 'kMammak', 'kMmmmmk', 'kMaaamk', 'kaaiaak', 'kMaaamk', 'kMmmmmk', 'kMammak', 'kMmmmmk', 'kkkkkkk'
];
const LATERNE = [   // das Licht in der Mitte zeichnet die Bewegung neu
  '.kkk.', 'kAAAk', 'kQZQk', 'kZWZk', 'kQZQk', 'kAAAk', '.kkk.'
];
const ADLER = [     // goldener Adler mit ausgebreiteten Schwingen
  'a....aa....a', 'aa...aaA..aa', 'aaa..aa..aaa', '.aaaaaaaaaa.', '..aAaaaaAa..', '....aaaa....', '...aaAAaa...', '...a.aa.a...'
];
const ADLER_KLEIN = [
  'a..aa..a', 'aa.aa.aa', '.aaaaaa.', '..aaaa..', '..a..a..'
];
const SCHALE = [    // Feuerschale aus Bronze, 9 breit
  'kkkkkkkkk', 'kAaaaaawk', '.kAAAAak.', '..kkkkk..'
];
const RING = ['.aaa.', 'a...a', 'a...a', '.aaa.'];   // kleiner goldener Kranz als Zeichen auf Tüchern
const PUPPE = [     // Übungspuppe: Pfahl mit Querholz, Strohsack, altem Helm
  '....kkkk....', '...kIiiik...', '..kkIiiikk..', '...ktttTk...', '...ktttTk...', '.kkkkkkkkkk.',
  'kbbbbbbbbbbk', '.kkktttTkkk.', '..kytttyTk..', '..kttytTTk..', '..kyttttTk..', '..kkttyTkk..',
  '...kkbbkk...', '....kbek....', '....kbek....', '....kbek....', '...kkbekk...', '...kSssSk...', '...kkkkkk...'
];

/** Zeichnet eine Karte, auf Wunsch umgefärbt (Kurzform). ersetze = { altesZeichen: neuesZeichen } */
function ding(c, karte, x, y, ersetze) { spr(c, karte, x, y, ersetze ? { ersetze } : undefined); }

/** Kleiner Stapel Brennholz, Stirnseiten nach vorn. reihen = Zahl der Lagen (unterste = breit Stück). */
function holzstapel(c, x, y, breit, reihen) {
  for (let r = 0; r < reihen; r++) {
    const n = breit - r, x0 = x + r * 2, y0 = y - (r + 1) * 4;
    for (let i = 0; i < n; i++) {
      re(c, x0 + i * 4, y0, 5, 5, 'k');
      re(c, x0 + i * 4 + 1, y0 + 1, 3, 3, 'e'); re(c, x0 + i * 4 + 1, y0 + 1, 1, 3, 'b');
      re(c, x0 + i * 4 + 2, y0 + 2, 1, 1, 'B'); re(c, x0 + i * 4 + 3, y0 + 1, 1, 1, 'H');
    }
  }
}

/* =====================================================================================
   3. Bewegtes
   ===================================================================================== */

/* Bildfolgen: Jede Bewegung wird einmal in kleine Leinwände gezeichnet, danach kostet ein Bild nur noch eine Kopie. */
const folgen = new Map();
function bildfolge(name, anzahl, breite, hoehe, zeichne) {
  let f = folgen.get(name);
  if (!f) {
    f = [];
    for (let n = 0; n < anzahl; n++) {
      const { leinwand: l, c } = leinwand(breite, hoehe);
      zeichne(c, n);
      f.push(l);
    }
    folgen.set(name, f);
  }
  return f;
}

/** Welches Bild einer Folge ist zur Zeit t dran? dauer = Sekunden für einen Durchlauf. */
function bildNr(t, dauer, anzahl) {
  const anteil = ((t / dauer) % 1 + 1) % 1;
  return Math.min(anzahl - 1, Math.floor(anteil * anzahl));
}

/** Hängendes Tuch an einer Querstange (rot). t = null → festes Bild (Kern: je Seite 1 Pixel schmaler).
    Sonst t = Sekunden: die unteren Zeilen pendeln langsam um höchstens 1 Pixel.
    opt.emblem = Karte, opt.ex / opt.ey = ihr Ort im Tuch, opt.phase = Versatz, damit nicht alle gleich schwingen. */
function haengetuch(c, x, y, b, h, t, opt = {}) {
  const { emblem = null, ex = 0, ey = 0, phase = 0 } = opt;
  for (let r = 0; r < h; r++) {
    const tief = r / (h - 1);
    let dx = 0;
    if (t !== null && tief > 0.2) dx = Math.max(-1, Math.min(1, Math.round(Math.sin(t * 1.15 + phase - r * 0.2) * tief * 1.35)));
    const x0 = t === null ? x + 1 : x + dx, b0 = t === null ? b - 2 : b;
    const yy = y + r;
    if (r === h - 1) { re(c, x0, yy, b0, 1, 'k'); continue; }
    re(c, x0, yy, b0, 1, 'm');
    re(c, x0 + 1, yy, 2, 1, 'M');                                   // Falte auf der Schattenseite
    if (dx !== 0) re(c, x0 + b0 - 4, yy, 1, 1, 'M');                // kleine Falte, wo das Tuch ausschwingt
    if (r === h - 2) for (let i = 1; i < b0 - 1; i += 2) re(c, x0 + i, yy, 1, 1, 'a');   // Fransen
    if (r === h - 3) re(c, x0 + 1, yy, b0 - 2, 1, 'a');             // goldener Saum
    if (emblem && r >= ey && r < ey + emblem.length) {
      const zeile = emblem[r - ey];
      for (let i = 0; i < zeile.length; i++) {
        const xx = x + dx + ex + i;
        if (zeile[i] !== '.' && xx > x0 && xx < x0 + b0 - 1) re(c, xx, yy, 1, 1, zeile[i]);
      }
    }
    re(c, x0, yy, 1, 1, 'k'); re(c, x0 + b0 - 1, yy, 1, 1, 'k');
  }
}

const TUCH_BILDER = 24, TUCH_DAUER = 2 * Math.PI / 1.15;   // ein Hin und Her dauert gut 5 Sekunden

/** Das bewegte Tuch über dem Kern im festen Bild. name = eigener Name je Tuch-Art, versatz = Sekunden. */
function wehendesTuch(c, name, x, y, b, h, t, opt, versatz = 0) {
  const bilder = bildfolge('tuch-' + name, TUCH_BILDER, b + 2, h,
    (cc, n) => haengetuch(cc, 1, 0, b, h, n / TUCH_BILDER * TUCH_DAUER, opt));
  c.drawImage(bilder[bildNr(t + versatz, TUCH_DAUER, TUCH_BILDER)], x - 1, y);
}

/** Fahne am Mast, weht nach rechts. t = null → festes Bild (Kern: oben und unten 1 Pixel schmaler). */
function fahne(c, x, y, b, h, t, phase = 0) {
  for (let i = 0; i < b; i++) {
    const welle = t === null ? 0 : Math.sin(t * 1.5 + phase - i * 0.5);
    const dy = t === null ? 0 : Math.max(-1, Math.min(1, Math.round(welle * (i / (b - 1)) * 1.4)));
    const y0 = t === null ? y + 1 : y + dy, h0 = t === null ? h - 2 : h;
    re(c, x + i, y0, 1, h0, welle > 0.45 ? 'M' : 'm');
    re(c, x + i, y0, 1, 1, 'k'); re(c, x + i, y0 + h0 - 1, 1, 1, 'k');
    if (i === b - 1) re(c, x + i, y0, 1, h0, 'k');
    else re(c, x + i, y0 + h0 - 3, 1, 1, 'a');                      // goldener Streifen
  }
}

const FAHNE_BILDER = 20, FAHNE_DAUER = 2 * Math.PI / 1.5;

/** Die wehende Fahne über dem Kern im festen Bild. */
function wehendeFahne(c, x, y, b, h, t) {
  const bilder = bildfolge('fahne-' + b + 'x' + h, FAHNE_BILDER, b, h + 2,
    (cc, n) => fahne(cc, 0, 1, b, h, n / FAHNE_BILDER * FAHNE_DAUER));
  c.drawImage(bilder[bildNr(t, FAHNE_DAUER, FAHNE_BILDER)], x, y - 1);
}

/** Ruhiger Rauch aus einem Schornstein: drei kleine Wölkchen steigen auf und treiben mit dem Wind nach rechts
    (wie die Fahnen). x, y = Öffnung. */
function rauch(c, x, y, t, versatz = 0) {
  for (let i = 0; i < 3; i++) {
    const a = ((t * 0.18 + i / 3 + versatz) % 1 + 1) % 1;            // Lebenslauf eines Wölkchens: 0 … 1 in gut 5 Sekunden
    if (a > 0.9) continue;
    const gross = a < 0.2 ? 2 : 3;
    re(c, x - 1 + Math.round(a * a * 7), y - 2 - Math.round(a * 14), gross, a > 0.7 ? 2 : gross, a < 0.55 ? '4' : 'q');
  }
}

const FLAMMEN = [   // 5 breit, 7 hoch, unten bündig; jedes Bild verdeckt den Kern
  ['..o..', '..Q..', '.oQo.', '.QZQ.', 'oQZQo', 'oQZQo', '.oQo.'],
  ['.....', '.o...', '.oQ..', '.QQo.', 'oQZQ.', 'oQZQo', '.oQo.'],
  ['.....', '...o.', '..Qo.', '.oQQ.', '.QZQo', 'oQZQo', '.oQo.']
];
const FLAMME_KERN = ['.....', '.....', '..o..', '.oQo.', '.QZQ.', 'oQZQo', '.oQo.'];
const FLACKERN = [0, 1, 0, 2, 1, 0, 2, 1];

/** Kleine Flamme, 5 breit und 7 hoch. t = null → fester Kern. */
function flamme(c, x, y, t, phase = 0) {
  if (t === null) { spr(c, FLAMME_KERN, x, y); return; }
  spr(c, FLAMMEN[FLACKERN[Math.floor(t * 4 + phase) % FLACKERN.length]], x, y);
}

/** Licht in der Laterne (3 × 3 Pixel bei x, y): atmet langsam zwischen zwei Helligkeiten. */
function laternenlicht(c, x, y, t) {
  const hell = Math.sin(t * 2.3) + Math.sin(t * 5.1) * 0.5 > 0.2;
  re(c, x, y, 3, 3, hell ? 'Z' : 'Q');
  re(c, x + 1, y + 1, 1, 1, hell ? 'W' : 'Z');
  re(c, x + 1, y, 1, 1, hell ? 'W' : 'Z');
}

/* =====================================================================================
   4. Gebäude
   ===================================================================================== */

/* ---------- Haus (3 × 3) ---------- */

/* Damit ein Dorf nicht aus lauter gleichen Häusern besteht, gibt es jedes Haus in drei Arten (aus der Nummer des
   Gebäudes): andere Farbe der Läden, andere Dinge vor der Tür, Art 1 der Stufe 1 ist außerdem seitenverkehrt.
   Ohne Angabe (Baumenü, Bau-Geist) gilt Art 0. */
const HAUS_ARTEN = 3;
function hausArt(variante) {
  const n = Number(String(variante || '').slice(1));
  return n >= 0 && n < HAUS_ARTEN ? n : 0;
}

/* Stufe 1: einfaches Haus – Putz, Ziegeldach, ein Fenster mit Holzläden, eine Luke, Dinge des Alltags vor der Tür. */
function haus1(c, info) {
  const zf = info.zufall, art = hausArt(info.variante);
  const X = (x, b) => art === 1 ? 96 - x - b : x;                    // Art 1: alles außer der Tür wechselt die Seite
  const laeden = [['n', 'N'], ['7', 'j'], ['R', 'N']][art];
  putzwand(c, 2, 60, 92, 36, zf, { sockel: 5, risse: [[X(30, 2), 66], [X(84, 2), 70]], ziegel: art === 2 ? [] : [[X(66, 8), 80]] });
  /* Tür mit Holzsturz */
  tuer(c, 40, 68, 16, 28, { ecke: 'p' });
  re(c, 37, 65, 22, 4, 'k'); re(c, 38, 66, 20, 2, 'b'); re(c, 38, 66, 20, 1, 'e');
  schwelle(c, 37, 93, 22);
  /* ein Fenster mit Holzläden, auf der anderen Seite eine kleine Luke */
  fenster(c, X(14, 14), 69, 14, 15, art === 1 ? { laden: laeden, kasten: 'a1m' } : { laden: laeden, sims: true });
  const lx = X(71, 9);
  kasten(c, lx, 68, 9, 8, 'b'); re(c, lx + 2, 70, 5, 4, 'x'); re(c, lx + 4, 70, 1, 4, 'b');
  /* Dinge vor dem Haus */
  if (art === 0) {
    ding(c, BANK, 63, 89);
    ding(c, TOPF, 83, 87);
    holzstapel(c, 4, 97, 3, 2);
  } else if (art === 1) {
    ding(c, FASS, X(66, 10), 85);
    ding(c, SACK, X(77, 10), 87);
    holzstapel(c, X(4, 13), 97, 3, 2);
  } else {
    ding(c, BANK, 63, 89);
    ding(c, AMPHORE, 84, 85);
    ding(c, KORB, 4, 90, { v: 'O', V: 'L' });
    ding(c, TOPF, 17, 87);
  }
  grasbueschel(c, 33, 95); grasbueschel(c, 60, 95);
  /* Dach */
  dach(c, -2, -2, 100, 63, zf, ZIEGEL, 22);
  re(c, X(20, 6), 31, 6, 4, 'R'); re(c, X(20, 6) + 1, 32, 4, 1, 'r');   // ein paar ausgebesserte Ziegel
  re(c, X(70, 6), 43, 6, 4, 'o'); re(c, X(70, 6), 46, 6, 1, 'R');
  moos(c, X(0, 40), 57, 40, zf, 5);
}

/* Stufe 2: Säulenvorbau, zwei Fenster mit farbigen Läden und Blumenkästen, höheres Dach. */
function haus2(c, info) {
  const zf = info.zufall, art = hausArt(info.variante);
  const laeden = [['u', 'U'], ['7', 'j'], ['m', 'M']][art];
  const blueten = [['ma1', '1am'], ['a21', '12a'], ['1W3', '3W1']][art];
  putzwand(c, 2, 52, 92, 44, zf, { sockel: 5, risse: [[art === 1 ? 68 : 27, 60]] });
  /* Balkenköpfe unter der Traufe */
  for (let xx = 5; xx < 92; xx += 8) { re(c, xx, 53, 3, 3, 'B'); re(c, xx, 53, 2, 2, 'b'); }
  /* Fenster */
  fenster(c, 9, 62, 13, 16, { laden: laeden, ladenB: 5, kasten: blueten[0] });
  fenster(c, 74, 62, 13, 16, { laden: laeden, ladenB: 5, kasten: blueten[1] });
  /* Vordach auf zwei Säulen */
  re(c, 26, 55, 44, 8, 'k'); re(c, 27, 56, 42, 3, 'q'); re(c, 27, 59, 42, 2, 's'); re(c, 27, 61, 42, 1, 'S');
  for (let xx = 29; xx < 68; xx += 4) re(c, xx, 60, 2, 1, 'q');      // Zahnschnitt
  tuer(c, 39, 64, 18, 32, art === 2 ? { ecke: 'p' } : { ecke: 'p', holz: 'n', hell: 'b', dunkel: 'N' });
  re(c, 41, 66, 14, 1, 'a');                                         // Zierleiste
  saeule(c, 31, 62, 32, 6);
  saeule(c, 59, 62, 32, 6);
  schwelle(c, 28, 93, 40);
  /* Kübel links und rechts der Stufe */
  const kuebel = art === 1 ? LORBEER : TOPF, ky = art === 1 ? 86 : 88;
  ding(c, kuebel, 19, ky);
  ding(c, kuebel, art === 1 ? 69 : 70, ky);
  /* Dach, darauf das kleine Dach des Vorbaus */
  dach(c, -2, -18, 100, 71, zf, ZIEGEL, 25);
  re(c, 23, 49, 50, 7, 'k'); re(c, 24, 50, 48, 5, 'r'); re(c, 24, 50, 48, 1, 'o'); re(c, 24, 54, 48, 1, 'R');
  for (let xx = 27; xx < 72; xx += 6) re(c, xx, 51, 1, 3, 'R');
  moos(c, art === 2 ? 60 : 4, 47, 18, zf, 2);
}

/* Stufe 3 (ab Forum 3, Gruppe E): zweistöckiges Stadthaus. Oben zwei Fenster mit Läden und Blumen, in der Mitte eine
   Balkontür mit Holzbalkon, zwischen den Geschossen ein Steingesims. Unten bei Art 0 und 1 ein Laden mit gestreiftem
   Sonnendach (Art 0 links mit Amphoren und Broten, Art 1 rechts mit Stoffballen), bei Art 2 der Säulenvorbau.
   Das Dach ist weniger tief als bei Stufe 2, so bleibt das Bild in derselben Höhe (hoehe 20). */
const HAUS3_LADEN = [0, 66, -1];                                   // linke Kante des Ladens je Art (-1 = kein Laden)
function haus3(c, info) {
  const zf = info.zufall, art = hausArt(info.variante);
  const laeden = [['u', 'U'], ['7', 'j'], ['m', 'M']][art];
  const blueten = [['ma1', '1am'], ['a21', '12a'], ['1W3', '3W1']][art];
  /* Obergeschoss */
  putzwand(c, 2, 26, 92, 30, zf, { risse: [[art === 1 ? 20 : 70, 31]] });
  for (let xx = 5; xx < 92; xx += 8) { re(c, xx, 27, 3, 3, 'B'); re(c, xx, 27, 2, 2, 'b'); }   // Balkenköpfe
  fenster(c, 10, 33, 12, 13, { laden: laeden, ladenB: 5, kasten: blueten[0] });
  fenster(c, 74, 33, 12, 13, { laden: laeden, ladenB: 5, kasten: blueten[1] });
  /* Balkontür und Holzbalkon auf zwei Konsolen */
  re(c, 40, 31, 16, 23, 'k'); re(c, 41, 32, 14, 22, 'N'); re(c, 41, 32, 14, 1, 'B'); re(c, 47, 32, 2, 22, 'k');
  re(c, 42, 34, 4, 8, 'x'); re(c, 50, 34, 4, 8, 'x');
  re(c, 33, 44, 30, 9, 'k');
  re(c, 34, 45, 28, 1, 'e'); re(c, 34, 46, 28, 1, 'b');
  for (let xx = 35; xx < 62; xx += 3) re(c, xx, 47, 1, 4, 'b');
  re(c, 34, 51, 28, 1, 'B');
  re(c, 36, 53, 3, 4, 'k'); re(c, 57, 53, 3, 4, 'k');
  ding(c, art === 1 ? LORBEER : TOPF, 35, art === 1 ? 35 : 37);
  ding(c, TOPF, 53, 37);
  /* Gesims zwischen den Geschossen */
  putzwand(c, 2, 56, 92, 40, zf, { sockel: 5, risse: [[art === 1 ? 30 : 64, 66]] });
  re(c, 1, 54, 94, 5, 'k'); re(c, 2, 55, 92, 1, 'q'); re(c, 2, 56, 92, 1, 's'); re(c, 2, 57, 92, 1, 'S');
  for (let xx = 4; xx < 92; xx += 5) re(c, xx, 57, 2, 1, 'q');
  re(c, 36, 54, 3, 4, 'k'); re(c, 57, 54, 3, 4, 'k');
  /* Erdgeschoss */
  const lx = HAUS3_LADEN[art];
  if (lx < 0) {
    /* Art 2: Säulenvorbau wie Stufe 2, dazu zwei Fenster */
    fenster(c, 9, 66, 13, 15, { laden: laeden, ladenB: 5, sims: true });
    fenster(c, 74, 66, 13, 15, { laden: laeden, ladenB: 5, sims: true });
    re(c, 26, 60, 44, 7, 'k'); re(c, 27, 61, 42, 3, 'q'); re(c, 27, 64, 42, 2, 's');
    for (let xx = 29; xx < 68; xx += 4) re(c, xx, 64, 2, 1, 'q');
    tuer(c, 39, 68, 18, 28, { ecke: 'p', zwei: true, holz: 'n', hell: 'b', dunkel: 'N' });
    saeule(c, 31, 66, 28, 6, SAEULE_MARMOR); saeule(c, 59, 66, 28, 6, SAEULE_MARMOR);
    schwelle(c, 28, 93, 40);
    ding(c, LORBEER, 18, 83); ding(c, LORBEER, 70, 83);
  } else {
    /* Laden: breite Öffnung mit Theke, darüber ein gestreiftes Sonnendach */
    const lb = 24, ware = art === 0 ? 'amphoren' : 'stoff';
    re(c, lx + 2, 66, lb, 30, 'k');
    re(c, lx + 3, 67, lb - 2, 29, 'x'); re(c, lx + 3, 78, lb - 2, 18, 'N');
    /* Regal hinten */
    re(c, lx + 3, 73, lb - 2, 1, 'b');
    if (ware === 'amphoren') {
      for (let i = 0; i < 4; i++) { re(c, lx + 5 + i * 5, 68, 3, 5, i % 2 ? 'r' : 'R'); re(c, lx + 6 + i * 5, 67, 1, 1, 'r'); }
    } else {
      for (let i = 0; i < 5; i++) { re(c, lx + 4 + i * 4, 68, 4, 5, 'k'); re(c, lx + 5 + i * 4, 69, 2, 3, ['m', 'u', 'y', '7', '3'][i]); }
    }
    /* Theke aus Stein mit heller Platte, darauf Waren */
    re(c, lx + 1, 82, lb + 2, 14, 'k'); re(c, lx + 2, 83, lb, 2, 'q'); re(c, lx + 2, 85, lb, 10, 's');
    re(c, lx + 2, 85, lb, 1, 'S'); re(c, lx + 6, 88, 6, 4, 'S'); re(c, lx + 15, 88, 6, 4, 'S');
    if (ware === 'amphoren') {
      ding(c, BROT_LAIB, lx + 4, 79); ding(c, BROT_LAIB, lx + 10, 79);
      re(c, lx + 17, 77, 5, 6, 'k'); re(c, lx + 18, 78, 3, 4, 'r'); re(c, lx + 20, 78, 1, 4, 'o');   // Krug
    } else {
      for (let i = 0; i < 3; i++) { re(c, lx + 4 + i * 7, 78, 7, 5, 'k'); re(c, lx + 5 + i * 7, 79, 5, 3, ['u', 'm', 'y'][i]); re(c, lx + 5 + i * 7, 79, 5, 1, ['6', 'm', 'w'][i]); }
    }
    /* Sonnendach in Streifen */
    const sf = art === 0 ? ['m', 'M', 'W', 'q'] : ['u', 'U', 'W', 'q'];
    re(c, lx, 60, lb + 6, 8, 'k');
    for (let i = 0; i < lb + 4; i++) {
      const voll = Math.floor(i / 3) % 2 === 0;
      re(c, lx + 1 + i, 61, 1, 5, voll ? sf[0] : sf[2]);
      re(c, lx + 1 + i, 65, 1, 1, voll ? sf[1] : sf[3]);
      if (i % 3 === 1) re(c, lx + 1 + i, 67, 1, 1, voll ? sf[1] : sf[3]);
    }
    /* Tür in der Mitte, auf der anderen Seite ein Fenster */
    tuer(c, 40, 68, 16, 28, { ecke: 'p', holz: 'n', hell: 'b', dunkel: 'N' });
    re(c, 37, 65, 22, 4, 'k'); re(c, 38, 66, 20, 2, 's'); re(c, 38, 66, 20, 1, 'q');
    schwelle(c, 37, 93, 22);
    const fx = art === 0 ? 72 : 11;
    fenster(c, fx, 68, 13, 14, { laden: laeden, ladenB: 5, kasten: blueten[art] });
    ding(c, art === 0 ? AMPHORE : FASS, art === 0 ? 84 : 3, 83);
  }
  grasbueschel(c, 33, 95); grasbueschel(c, 62, 95);
  /* Dach (weniger tief, dafür sitzt es auf dem Obergeschoss) */
  dach(c, -2, -18, 100, 47, zf, ZIEGEL, 17);
  moos(c, art === 2 ? 8 : 58, 25, 28, zf, 3);
}

const BROT_LAIB = ['.kkkk.', 'kyYyYk', 'kYYAAk', '.kkkk.'];

/* Stufen 4 bis 6 (KONZEPT 15.1). Jede hat ein eigenes Kennzeichen, das auch klein auffällt:
     4  das Stadthaus von Stufe 3 mit einem Turmzimmer auf dem Dach
     5  Mietshaus: drei Geschosse, unten drei Läden unter Steinbögen, oben lange Fensterreihen und Wäsche am Balkon
     6  Stadtvilla: zwei Reihen Marmorsäulen, Giebel mit Gold, rote Tücher, Garten auf dem flachen Dach */
const HAUS_FARBEN = [['u', 'U'], ['7', 'j'], ['m', 'M']], HAUS_BLUETEN = [['ma1', '1am'], ['a21', '12a'], ['1W3', '3W1']];

function haus4(c, info) {
  haus3(c, info);
  const zf = info.zufall, art = hausArt(info.variante), x = art === 1 ? 8 : 56;   // Turmzimmer rechts, bei Art 1 links
  putzwand(c, x, -19, 32, 30, zf, {});
  for (const fx of [x + 5, x + 18]) {                                             // zwei Rundbogenfenster
    re(c, fx, -11, 9, 15, 'k'); re(c, fx + 1, -10, 7, 13, 'x'); re(c, fx + 1, -3, 7, 6, 'N');
    re(c, fx, -11, 1, 1, 'p'); re(c, fx + 8, -11, 1, 1, 'p'); re(c, fx + 4, -10, 1, 13, 'b');
    re(c, fx + 2, -9, 2, 1, 'q');
  }
  re(c, x - 1, 4, 34, 4, 'k'); re(c, x, 5, 32, 1, 'q'); re(c, x, 6, 32, 1, 's');
  re(c, x + 1, 10, 30, 2, 'R');                                                   // Anschluss ans Dach
  dach(c, x - 3, -39, 38, 24, zf, ZIEGEL, 9);
  re(c, x + 14, -42, 4, 4, 'k'); re(c, x + 15, -42, 2, 3, 'a');                   // goldene Spitze
}

function haus5(c, info) {
  const zf = info.zufall, art = hausArt(info.variante), laeden = HAUS_FARBEN[art], blueten = HAUS_BLUETEN[art];
  const fx = [8, 31, 54, 77];
  /* zwei Obergeschosse */
  putzwand(c, 2, -8, 92, 40, zf, { risse: [[art === 1 ? 26 : 72, 2]] });
  for (let xx = 5; xx < 92; xx += 8) { re(c, xx, -7, 3, 3, 'B'); re(c, xx, -7, 2, 2, 'b'); }
  for (let i = 0; i < 4; i++) fenster(c, fx[i] + 1, -1, 10, 11, { laden: laeden, ladenB: 4, sims: true });
  putzwand(c, 2, 16, 92, 44, zf, { ziegel: art === 2 ? [[46, 38]] : [], risse: [[art === 0 ? 50 : 27, 36]] });
  re(c, 1, 15, 94, 4, 'k'); re(c, 2, 16, 92, 1, 'q'); re(c, 2, 17, 92, 1, 's');
  re(c, 3, 19, 90, 2, 'P');
  for (let i = 0; i < 4; i++) fenster(c, fx[i] + 1, 25, 10, 13, { laden: laeden, ladenB: 4 });
  /* langer Holzbalkon mit Blumen und Wäsche */
  re(c, 4, 40, 88, 11, 'k'); re(c, 5, 41, 86, 1, 'e'); re(c, 5, 42, 86, 1, 'b');
  re(c, 5, 43, 86, 6, 'N');
  for (let xx = 6; xx < 91; xx += 4) re(c, xx, 43, 2, 6, 'b');
  re(c, 5, 49, 86, 1, 'B');
  const tuecher = [[12, 'W', '4'], [22, laeden[0], laeden[1]], [64, 'y', 'O'], [74, 'W', '4']];
  for (const [tx, hell, dunkel] of tuecher) { re(c, tx, 41, 8, 8, 'k'); re(c, tx + 1, 42, 6, 6, hell); re(c, tx + 1, 46, 6, 1, dunkel); re(c, tx + 3, 42, 1, 5, dunkel); }
  blumenkasten(c, 40, 37, 16, blueten[0]);
  for (const kx of [9, 35, 58, 84]) re(c, kx, 51, 3, 5, 'k');
  /* Erdgeschoss aus Quadern mit drei Bögen */
  kasten(c, 1, 56, 94, 40, 's'); quader(c, 2, 57, 92, 38, zf, GRAU, 6, 12);
  re(c, 1, 56, 94, 4, 'k'); re(c, 2, 57, 92, 1, 'q'); re(c, 2, 58, 92, 1, 's');
  const boden = 96, waren = [art, (art + 1) % 3];
  [[5, waren[0]], [36, 'tuer'], [67, waren[1]]].forEach(([bx, was]) => {
    re(c, bx + 2, 64, 20, boden - 64, 'k'); re(c, bx, 68, 24, boden - 68, 'k'); re(c, bx + 5, 62, 14, 3, 'k');
    re(c, bx + 3, 65, 18, 5, 'x'); re(c, bx + 1, 70, 22, boden - 70, 'x'); re(c, bx + 6, 63, 12, 3, 'x');
    for (const [qx, qy] of [[2, 63], [19, 63], [-1, 68], [22, 68]]) re(c, bx + qx, qy, 3, 2, 'q');   // Keilsteine
    re(c, bx + 10, 60, 4, 4, 'q'); re(c, bx + 10, 63, 4, 1, 'S');
    if (was === 'tuer') { tuer(c, bx + 3, 70, 18, 26, { zwei: true, holz: 'n', hell: 'b', dunkel: 'N' }); schwelle(c, bx, 93, 24); return; }
    re(c, bx + 1, 76, 22, 1, 'b');
    if (was === 0) for (let i = 0; i < 4; i++) { re(c, bx + 3 + i * 5, 71, 3, 5, i % 2 ? 'r' : 'o'); re(c, bx + 4 + i * 5, 70, 1, 1, 'r'); }
    else if (was === 1) for (let i = 0; i < 4; i++) { re(c, bx + 2 + i * 5, 71, 5, 5, 'k'); re(c, bx + 3 + i * 5, 72, 3, 3, ['m', 'u', 'y', '7'][i]); }
    else for (let i = 0; i < 3; i++) ding(c, BROT_LAIB, bx + 2 + i * 7, 72);
    re(c, bx, 84, 24, 12, 'k'); re(c, bx + 1, 85, 22, 2, 'q'); re(c, bx + 1, 87, 22, 7, 's'); re(c, bx + 1, 87, 22, 1, 'S');
    const [hell, dunkel] = HAUS_FARBEN[(was + art) % 3];
    re(c, bx - 2, 64, 28, 8, 'k');
    for (let i = 0; i < 26; i++) { const voll = Math.floor(i / 4) % 2 === 0; re(c, bx - 1 + i, 65, 1, 5, voll ? hell : 'W'); re(c, bx - 1 + i, 70, 1, 1, voll ? dunkel : 'q'); }
  });
  ding(c, art === 1 ? FASS : AMPHORE, 30, 83); ding(c, TOPF, 60, 87);
  dach(c, -2, -42, 100, 38, zf, ZIEGEL, 13);
  re(c, art === 1 ? 14 : 74, -42, 10, 12, 'k'); re(c, (art === 1 ? 14 : 74) + 1, -41, 8, 10, 'R'); re(c, (art === 1 ? 14 : 74) + 1, -41, 8, 2, 'q');   // Kamin
  moos(c, 34, -7, 30, zf, 3);
}

function haus6(c, info) {
  const zf = info.zufall, art = hausArt(info.variante), [tuch, tuchD] = [['m', 'M'], ['u', 'U'], ['3', 'M']][art];
  /* flaches Dach mit Garten: Brüstung, Beete, zwei schlanke Bäumchen */
  kasten(c, 0, -22, 96, 34, 'q'); quader(c, 1, -21, 94, 32, zf, TRAVERTIN, 6, 12);
  re(c, 5, -17, 86, 20, 'k'); re(c, 6, -16, 84, 18, 'g');
  for (let i = 0; i < 46; i++) re(c, 7 + Math.floor(zf() * 80), -15 + Math.floor(zf() * 15), 2, 1, ['G', 'h', 'G', 'h', 'm', 'a', 'W'][Math.floor(zf() * 7)]);
  re(c, 42, -16, 12, 18, 'q'); re(c, 42, -16, 1, 18, 's');
  for (const bx of [10, 24, 64, 78]) {
    re(c, bx + 2, -32, 5, 2, 'k'); re(c, bx + 1, -30, 7, 24, 'k'); re(c, bx, -26, 9, 18, 'k');
    re(c, bx + 2, -30, 5, 24, 'G'); re(c, bx + 1, -26, 7, 18, 'G'); re(c, bx + 5, -29, 2, 20, 'g'); re(c, bx + 6, -22, 1, 10, 'h');
    re(c, bx + 2, -6, 5, 5, 'k'); re(c, bx + 3, -5, 3, 3, 'r');
  }
  /* Mauerkörper aus Marmor, dahinter die dunklen Gänge */
  kasten(c, 1, 8, 94, 88, 'W'); quader(c, 2, 9, 92, 86, zf, MARMOR, 6, 14);
  re(c, 5, 18, 86, 26, 'k'); re(c, 6, 19, 84, 24, 'N'); re(c, 6, 19, 84, 4, 'x');
  re(c, 5, 56, 86, 38, 'k'); re(c, 6, 57, 84, 36, 'N'); re(c, 6, 57, 84, 5, 'x');
  /* oben Fenster mit Licht, unten Wandfarbe in Pompejirot, große Tür */
  for (const x of [14, 70]) { re(c, x, 24, 12, 19, 'k'); re(c, x + 1, 25, 10, 18, 'x'); re(c, x + 5, 25, 2, 18, 'a'); }
  for (const x of [8, 64]) { re(c, x, 62, 24, 31, tuchD); re(c, x + 2, 64, 20, 22, tuch); re(c, x + 2, 64, 20, 1, 'a'); re(c, x + 2, 85, 20, 1, 'a'); }
  tuer(c, 38, 60, 20, 34, { zwei: true, holz: 'n', hell: 'b', dunkel: 'N' }); re(c, 40, 62, 16, 1, 'a');
  /* Säulen in zwei Reihen, oben mit Tüchern dazwischen */
  for (const x of [7, 25, 64, 82]) { saeule(c, x, 17, 28, 6, SAEULE_MARMOR, true); saeule(c, x, 56, 40, 7, SAEULE_MARMOR, true); }
  for (const x of [34, 55]) saeule(c, x, 17, 28, 6, SAEULE_MARMOR, true);
  for (const x of [14, 71]) haengetuch(c, x, 22, 10, 20, null);
  /* Gebälk zwischen den Geschossen mit Goldstreifen, Brüstung */
  re(c, 0, 44, 96, 13, 'k'); re(c, 1, 45, 94, 3, 'W'); re(c, 1, 48, 94, 2, '4'); re(c, 1, 50, 94, 2, 'a'); re(c, 1, 52, 94, 1, 'A'); re(c, 1, 53, 94, 3, 'q');
  for (let x = 3; x < 94; x += 5) re(c, x, 53, 2, 2, 's');
  /* Giebel über der Mitte */
  re(c, 0, 8, 96, 9, 'k'); re(c, 1, 9, 94, 3, 'W'); re(c, 1, 12, 94, 2, '4'); re(c, 1, 14, 94, 2, 'a');
  for (let i = 0; i < 17; i++) { const b = 60 - i * 3 - (i > 15 ? 4 : 0); re(c, 48 - (b >> 1), 8 - i, b, 1, 'k'); if (b > 6) re(c, 48 - (b >> 1) + 2, 8 - i, b - 4, 1, i < 2 ? '4' : 'W'); }
  for (let i = 3; i < 12; i++) { const b = 46 - i * 3; re(c, 48 - (b >> 1), 8 - i, b, 1, tuchD); }
  scheibe(c, 48, 2, 4, 'a'); re(c, 47, 1, 2, 2, 'Z');
  re(c, 45, -13, 6, 5, 'k'); re(c, 46, -12, 4, 3, 'a');
  schwelle(c, 30, 92, 36);
  ding(c, LORBEER, 16, 83); ding(c, LORBEER, 73, 83);
}


/* ---------- Taverne (2 × 2) ---------- */

const TAFEL_TAVERNE = [   // Wirtshausschild: Traube und Becher
  'kkkkkkkkkkkkkkk', 'kbbbbbbbbbbbbbk', 'kbpppGgppppppbk', 'kbppvvgpprprpbk', 'kbpvvvVpprrrpbk',
  'kbpvvVVppRrRpbk', 'kbppvVpppprppbk', 'kbpppVppprrrpbk', 'kbbbbbbbbbbbbbk', 'kkkkkkkkkkkkkkk'
];

const TAVERNE_KAMIN = { x: 50, y: -10 };   // Öffnung des Schornsteins, dort steigt der Rauch auf
const TAVERNE_OG = 20;                      // Stufe 3: so viel höher sitzt das Dach (Obergeschoss mit Gästezimmern)

/** Wo der Rauch aufsteigt – mit dem Dach wandert der Schornstein in Stufe 3 nach oben. */
function taverneKamin(stufe) { return { x: TAVERNE_KAMIN.x, y: TAVERNE_KAMIN.y - (stufe >= 3 ? TAVERNE_OG : 0) }; }
/** Linke obere Ecke des Laternenlichts (3 × 3): ab Stufe 2 hängt die Laterne unter dem Sonnensegel. */
function taverneLaterne(stufe) { return stufe >= 2 ? { x: 31, y: 42 } : { x: 31, y: 31 }; }

/* Stufe 1: Schänke mit Ziegeldach. Stufe 2: dazu ein rot-weißes Sonnensegel über Tür und Fenster, Tisch mit Krug
   vor dem Haus, das Schild bekommt einen goldenen Rahmen. Stufe 3: dazu ein Obergeschoss mit Gästezimmern,
   zwei Fenstern mit Blumenkästen und einem kleinen Holzbalkon. */
function taverne(c, info) {
  const zf = info.zufall, stufe = Math.min(3, info.stufe || 1);
  putzwand(c, 1, 28, 62, 36, zf, { risse: [[20, 36]] });
  /* roter Sockelstreifen, wie in römischen Schänken */
  re(c, 2, 50, 60, 9, 'r'); re(c, 2, 50, 60, 1, 'R'); rauschen(c, 2, 51, 60, 8, 'Ro', 0.07, zf);
  re(c, 2, 50, 2, 9, 'R');
  sockel(c, 2, 59, 60, 4);
  /* offene Tür: innen dunkel, Theke mit Krug, ein Türflügel steht offen */
  re(c, 23, 36, 18, 28, 'k');
  re(c, 24, 37, 16, 27, 'x'); re(c, 24, 50, 16, 14, 'N');
  re(c, 24, 60, 16, 4, 'D');
  re(c, 31, 51, 9, 9, 'B'); re(c, 31, 51, 9, 2, 'b'); re(c, 31, 51, 9, 1, 'e');   // Theke
  re(c, 35, 47, 3, 4, 'r'); re(c, 36, 46, 1, 1, 'r'); re(c, 37, 47, 1, 4, 'o');   // Krug
  re(c, 24, 37, 5, 27, 'b'); re(c, 24, 37, 1, 27, 'e'); re(c, 28, 37, 1, 27, 'k'); re(c, 24, 45, 4, 1, 'z'); re(c, 24, 56, 4, 1, 'z');
  schwelle(c, 21, 61, 22);
  /* Fenster rechts mit grünen Läden, darunter die Bank */
  fenster(c, 47, 39, 11, 12, { laden: ['7', 'j'], ladenB: 4 });
  ding(c, BANK, 45, 56);
  /* Wirtshausschild am Ausleger */
  re(c, 2, 32, 19, 3, 'k'); re(c, 3, 33, 17, 1, 'b');
  re(c, 6, 35, 1, 2, 'k'); re(c, 16, 35, 1, 2, 'k');
  ding(c, TAFEL_TAVERNE, 4, 37);
  /* Fässer mit Becher */
  ding(c, FASS, 2, 51);
  ding(c, FASS, 11, 53);
  re(c, 5, 48, 4, 4, 'k'); re(c, 6, 49, 2, 2, 'a'); re(c, 6, 49, 1, 1, 'w');
  /* Weinranke über dem Fenster */
  re(c, 61, 34, 1, 23, 'n');
  for (let i = 0; i < 7; i++) {
    const xx = 42 + i * 3, yy = 30 + (i % 2);
    re(c, xx, yy, 3, 3, 'G'); re(c, xx + 1, yy, 2, 2, 'g'); re(c, xx + 2, yy, 1, 1, 'h');
  }
  re(c, 45, 34, 2, 3, 'v'); re(c, 46, 36, 1, 2, 'V'); re(c, 56, 34, 2, 3, 'v'); re(c, 57, 36, 1, 2, 'V');
  re(c, 60, 40, 2, 2, 'G'); re(c, 60, 48, 2, 2, 'g');
  /* Laterne über der Tür */
  re(c, 32, 29, 1, 1, 'k');
  ding(c, LATERNE, 30, 29);
  if (stufe >= 2) taverneSegel(c);
  if (stufe >= 3) taverneObergeschoss(c, zf);
  /* Dach mit Schornstein der Küche */
  const dy = stufe >= 3 ? -TAVERNE_OG : 0;
  dach(c, -3, -14 + dy, 70, 43, zf, ZIEGEL, 16);
  const { x: kx, y: ky } = taverneKamin(stufe);                     // Mitte der Öffnung
  kasten(c, kx - 5, ky + 3, 11, 11, 's');                            // gemauerter Schaft
  re(c, kx - 4, ky + 7, 9, 1, 'S'); re(c, kx - 4, ky + 11, 9, 1, 'S');
  re(c, kx, ky + 4, 1, 3, 'S'); re(c, kx - 2, ky + 8, 1, 3, 'S'); re(c, kx + 2, ky + 8, 1, 3, 'S');
  re(c, kx - 4, ky + 4, 2, 9, 'S'); re(c, kx + 4, ky + 4, 1, 9, 'q');
  re(c, kx - 6, ky - 2, 13, 6, 'k'); re(c, kx - 5, ky - 1, 11, 3, 'q'); re(c, kx - 5, ky + 2, 11, 1, 's');   // Kranz
  re(c, kx - 3, ky, 7, 2, 'x'); re(c, kx - 3, ky, 7, 1, 'k');        // rußige Öffnung
  moos(c, 34, 25 + dy, 30, zf, 4);
}

/** Stufe 2: Sonnensegel über Tür und Fenster (rot-weiß gestreift, vorn ein gezackter Volant), goldener Schildrahmen,
    die Laterne hängt unter dem Segel. */
function taverneSegel(c) {
  /* Schild mit goldenem Rahmen */
  re(c, 3, 36, 17, 1, 'a'); re(c, 3, 46, 17, 1, 'A'); re(c, 3, 37, 1, 9, 'a'); re(c, 19, 37, 1, 9, 'A');
  /* Segel: Stangen vorn, Tuch in Streifen */
  const x = 22, b = 40, y = 31;
  re(c, x, y, b, 7, 'k');
  for (let i = 0; i * 4 < b - 2; i++) {
    const sx = x + 1 + i * 4, sb = Math.min(4, x + b - 1 - sx), rot = i % 2 === 0;
    re(c, sx, y + 1, sb, 5, rot ? 'm' : 'W');
    re(c, sx, y + 5, sb, 1, rot ? 'M' : 'q');
  }
  re(c, x + 1, y + 1, 1, 5, 'M');                                     // Schattenkante links
  re(c, x, y + 6, b, 3, 'k');
  for (let i = 0; i * 4 < b - 2; i++) {
    const sx = x + 1 + i * 4, sb = Math.min(4, x + b - 1 - sx), rot = i % 2 === 0;
    re(c, sx, y + 7, sb, 1, rot ? 'M' : '4');
    if (sb > 2) re(c, sx + 1, y + 8, sb - 2, 1, rot ? 'M' : '4');     // Zacken
  }
  /* Laterne hängt jetzt unter dem Segel (das Licht zeichnet die Bewegung, siehe taverneLaterne) */
  re(c, 32, 39, 1, 2, 'k');
  ding(c, LATERNE, 30, 40);
}

/** Stufe 3: Obergeschoss mit Gästezimmern (y = 9 … 29 im Bild, unter dem höheren Dach). */
function taverneObergeschoss(c, zf) {
  putzwand(c, 1, 8, 62, 22, zf, { risse: [[50, 13]] });
  for (let xx = 4; xx < 60; xx += 8) { re(c, xx, 9, 3, 3, 'B'); re(c, xx, 9, 2, 2, 'b'); }   // Balkenköpfe
  fenster(c, 7, 13, 11, 11, { laden: ['7', 'j'], ladenB: 4, kasten: 'm1a' });
  fenster(c, 45, 13, 11, 11, { laden: ['7', 'j'], ladenB: 4, kasten: '1am' });
  /* kleiner Holzbalkon in der Mitte mit Tür */
  re(c, 25, 12, 14, 15, 'k'); re(c, 26, 13, 12, 14, 'N'); re(c, 26, 13, 12, 1, 'B'); re(c, 31, 13, 2, 14, 'k');
  re(c, 22, 24, 20, 6, 'k');
  re(c, 23, 25, 18, 1, 'e');
  for (let xx = 24; xx < 41; xx += 3) re(c, xx, 26, 1, 3, 'b');
  re(c, 23, 28, 18, 1, 'B');
  /* Ranke wächst bis hinauf */
  re(c, 61, 14, 1, 16, 'n');
  for (const [gx, gy] of [[59, 16], [60, 22], [59, 27]]) { re(c, gx, gy, 3, 2, 'G'); re(c, gx + 1, gy, 1, 1, 'g'); }
}

/* ---------- Lager (3 × 3) ---------- */

const WAAGE = [
  '.....a.....', '.aaaaaaaaa.', '.A...A...A.', '.A.......A.', 'AAA.....AAA', 'aaa.....aaa'
];

/* Stufe 1: offene Halle aus Holz unter einem Bretterdach.
   Stufe 2: Ziegeldach und gemauerte Pfeiler, mehr Ware.
   Stufe 3: dazu ein Obergeschoss (Speicher) mit Ladeluke und Seilwinde – das Dach sitzt 22 Pixel höher. */
const LAGER_OG = 22;

/** Gemauerter Pfeiler (Stufe 2 und 3) statt des Holzpfostens. x = linke Kante, 5 breit. */
function steinpfeiler(c, x, y, h) {
  re(c, x, y, 5, h, 'k'); re(c, x + 1, y, 3, h - 1, 's'); re(c, x + 1, y, 1, h - 1, 'S'); re(c, x + 3, y, 1, h - 1, 'q');
  for (let yy = y + 5; yy < y + h - 2; yy += 6) { re(c, x + 1, yy, 3, 1, 'S'); re(c, x + 3, yy, 1, 1, 's'); }
}

function lager(c, info) {
  const zf = info.zufall, stufe = Math.min(3, info.stufe || 1);
  /* offene Halle: Rückwand im Schatten, Boden aus gestampfter Erde, vorn im Licht */
  re(c, 2, 56, 92, 40, 'k');
  re(c, 3, 57, 90, 17, 'x');
  re(c, 3, 74, 90, 6, 'N'); raster(c, 3, 73, 90, 1, 'N');
  for (let xx = 8; xx < 92; xx += 7) re(c, xx, 74, 1, 6, 'x');
  re(c, 3, 80, 90, 15, 'D'); rauschen(c, 3, 81, 90, 10, 'd9', 0.1, zf);
  re(c, 3, 91, 90, 4, 'd'); raster(c, 3, 90, 90, 1, 'd'); rauschen(c, 3, 91, 90, 4, 'eD', 0.1, zf);
  /* Regale an der Rückwand, nur schwach zu sehen */
  re(c, 10, 68, 20, 1, 'B'); re(c, 38, 68, 21, 1, 'B'); re(c, 67, 68, 20, 1, 'B');
  for (const [xx, f] of [[39, 'R'], [43, 'n'], [48, 'R'], [53, 'n'], [69, 'n'], [74, 'R'], [82, 'n'], [25, 'R']]) { re(c, xx, 64, 3, 4, f); re(c, xx + 1, 63, 1, 1, f); }
  ding(c, WAAGE, 42, 70);
  re(c, 47, 63, 1, 7, 'A');
  /* linkes Fach: Kisten und ein Sack */
  ding(c, KISTE, 13, 73);
  ding(c, KISTE, 9, 83);
  ding(c, KISTE, 19, 84);
  ding(c, SACK, 21, 75);
  /* mittleres Fach: Säcke an den Seiten, die Mitte bleibt frei */
  ding(c, SACK, 37, 83);
  ding(c, SACK_LIEGEND, 36, 89);
  ding(c, KORB, 50, 87, { v: 'y', V: 'Y' });
  /* rechtes Fach: Amphoren im Gestell und ein Fass */
  ding(c, AMPHORE, 65, 80);
  ding(c, AMPHORE, 71, 81);
  ding(c, FASS, 78, 82);
  re(c, 64, 88, 15, 3, 'k'); re(c, 65, 89, 13, 1, 'b');
  /* Balken, Pfosten und Kopfbänder */
  re(c, 1, 55, 94, 8, 'k'); re(c, 2, 56, 92, 6, 'b'); re(c, 2, 56, 92, 1, 'e'); re(c, 2, 60, 92, 2, 'B');
  for (const xx of [33, 62]) re(c, xx, 57, 1, 4, 'B');
  for (const [xx, seiten] of [[3, [1]], [31, [-1, 1]], [60, [-1, 1]], [88, [-1]]]) {
    for (const s of seiten) {
      for (let i = 0; i < 6; i++) {
        const bx = s > 0 ? xx + 5 + i : xx - 1 - i, by = 68 - i;
        re(c, bx, by - 1, 1, 4, 'k'); re(c, bx, by, 1, 2, 'b');
      }
    }
    if (stufe >= 2) steinpfeiler(c, xx, 62, 34);
    else { re(c, xx, 62, 5, 34, 'k'); re(c, xx + 1, 62, 3, 33, 'b'); re(c, xx + 1, 62, 1, 33, 'B'); re(c, xx + 3, 62, 1, 33, 'e'); }
    re(c, xx - 1, 92, 7, 5, 'k'); re(c, xx, 93, 5, 3, 's'); re(c, xx, 93, 5, 1, 'q');
  }
  /* Ware vor der Halle */
  ding(c, SACK, -4, 87);
  ding(c, KISTE_KLEIN, 87, 91);
  ding(c, AMPHORE, 93, 84);
  if (stufe >= 2) {                                                  // mehr Ware: Kistenstapel und Fässer vor den Pfeilern
    ding(c, KISTE_KLEIN, 52, 89); ding(c, KISTE_KLEIN, 53, 83);
    ding(c, FASS, 84, 77); ding(c, SACK_LIEGEND, -5, 82);
  }
  if (stufe >= 3) lagerSpeicher(c, zf);
  /* Dach: Stufe 1 Bretter, ab Stufe 2 Ziegel; Stufe 3 sitzt auf dem Speicher */
  const dy = stufe >= 3 ? -LAGER_OG : 0;
  if (stufe >= 2) {
    dach(c, -2, -10 + dy, 100, 66, zf, ZIEGEL, 23);
    for (const [xx, yy] of [[14, 32], [58, 40], [80, 26]]) { re(c, xx, yy + dy, 6, 4, 'R'); re(c, xx + 1, yy + 1 + dy, 4, 1, 'r'); }   // ausgebesserte Ziegel
    moos(c, 4, 52 + dy, 30, zf, 3);
  } else {
    bretterdach(c, -2, -10, 100, 66, zf, 23);
    moos(c, 2, 52, 40, zf, 5);
  }
}

/** Obergeschoss des Lagers (Stufe 3): verputzter Speicher über dem Hallenbalken, Ladeluke mit Seilwinde,
    zwei kleine Lüftungsfenster. Liegt zwischen Dachtraufe (y = 34) und Hallenbalken (y = 55). */
function lagerSpeicher(c, zf) {
  putzwand(c, 2, 32, 92, 24, zf, { risse: [[74, 38]] });
  for (let xx = 5; xx < 92; xx += 10) { re(c, xx, 33, 3, 3, 'B'); re(c, xx, 33, 2, 2, 'b'); }   // Balkenköpfe unter der Traufe
  /* Ladeluke mit offenem Flügel, darüber der Kranbalken mit Seil und Haken */
  re(c, 39, 38, 18, 17, 'k'); re(c, 40, 39, 16, 16, 'x'); re(c, 40, 47, 16, 8, 'N');
  ding(c, SACK, 43, 45);
  re(c, 56, 38, 6, 17, 'k'); re(c, 57, 39, 4, 15, 'b'); re(c, 57, 39, 1, 15, 'e'); re(c, 57, 43, 4, 1, 'z'); re(c, 57, 50, 4, 1, 'z');
  re(c, 37, 54, 22, 2, 'k'); re(c, 38, 54, 20, 1, 'q');             // Schwelle der Luke
  re(c, 46, 33, 5, 5, 'k'); re(c, 47, 34, 3, 3, 'B'); re(c, 47, 34, 3, 1, 'e');   // Balkenkopf des Krans
  re(c, 48, 38, 1, 8, 'T'); re(c, 47, 46, 3, 1, 'I'); re(c, 49, 47, 1, 2, 'I');    // Seil und Haken
  /* Lüftungsfenster */
  for (const fx of [14, 72]) { kasten(c, fx, 40, 10, 8, 'b'); re(c, fx + 2, 42, 6, 4, 'x'); for (let i = fx + 3; i < fx + 8; i += 2) re(c, i, 42, 1, 4, 'b'); }
  raster(c, 3, 54, 90, 1, 'P');
}

/* ---------- Auftragstafel (1 × 1) ---------- */

function auftragstafel(c, info) {
  /* Pfosten */
  for (const xx of [4, 24]) {
    re(c, xx, -4, 4, 34, 'k'); re(c, xx + 1, -4, 2, 33, 'b'); re(c, xx + 2, -4, 1, 33, 'e');
    re(c, xx - 1, 27, 6, 4, 'k'); re(c, xx, 28, 4, 2, 's'); re(c, xx, 28, 4, 1, 'q');
  }
  /* Tafel aus Brettern */
  kasten(c, 1, -6, 30, 23, 'b');
  for (let yy = -1; yy < 16; yy += 5) re(c, 2, yy, 28, 1, 'B');
  re(c, 2, -5, 28, 1, 'e'); re(c, 2, -5, 1, 21, 'B');
  /* Ablage unter der Tafel mit Schriftrolle */
  re(c, 0, 16, 32, 3, 'k'); re(c, 1, 17, 30, 1, 'e');
  re(c, 10, 14, 9, 3, 'k'); re(c, 11, 15, 7, 1, 'p'); re(c, 10, 15, 1, 1, 'm'); re(c, 18, 15, 1, 1, 'm');
  /* Pergamente */
  kasten(c, 3, -4, 9, 12, 'p'); re(c, 5, -1, 5, 1, 'T'); re(c, 5, 1, 4, 1, 'T'); re(c, 5, 3, 5, 1, 'T'); re(c, 5, 5, 3, 1, 'T'); re(c, 7, -4, 1, 2, 'm');
  kasten(c, 12, -3, 10, 14, 'W'); re(c, 14, 0, 6, 1, 'T'); re(c, 14, 2, 5, 1, 'T'); re(c, 14, 4, 6, 1, 'T'); re(c, 14, 6, 3, 1, 'T');
  re(c, 17, 7, 3, 3, 'm'); re(c, 18, 8, 1, 1, 'M'); re(c, 16, -3, 1, 2, 'a');
  kasten(c, 22, -4, 8, 10, 'q'); re(c, 24, -1, 4, 1, 'T'); re(c, 24, 1, 3, 1, 'T'); re(c, 24, 3, 4, 1, 'T'); re(c, 26, -4, 1, 2, 'm');
  re(c, 28, 4, 1, 1, 'P'); re(c, 27, 5, 2, 1, 'k');                  // umgeknickte Ecke
  kasten(c, 22, 7, 7, 7, 't'); re(c, 24, 9, 3, 1, 'T'); re(c, 24, 11, 2, 1, 'T'); re(c, 25, 7, 1, 2, 'u');
  /* kleines Ziegeldach */
  re(c, -1, -14, 34, 9, 'k'); re(c, 0, -13, 32, 7, 'r'); re(c, 0, -13, 32, 2, 'o'); re(c, 0, -8, 32, 2, 'R');
  for (let xx = 2; xx < 32; xx += 5) re(c, xx, -11, 1, 3, 'R');
  re(c, 0, -13, 1, 7, 'R');
  for (let xx = 0; xx < 32; xx += 5) re(c, xx, -7, 1, 1, 'k');
  /* Gras am Fuß */
  grasbueschel(c, 2, 30); grasbueschel(c, 10, 30); grasbueschel(c, 29, 30);
}

/* ---------- Marktplatz (3 × 3, flach und begehbar) ---------- */

/* Figuren treffen sich in der Mitte jeder Kachel (Füße bei 16, 48, 80) und werden immer ÜBER dem Platz gezeichnet.
   Darum endet alles, was hoch ist, spätestens auf dieser Höhe: Wer dort steht, steht dann vor dem Stand, nicht darin. */

/* Stand mit gestreiftem Sonnensegel. x, y = linke obere Ecke des Segels; 28 breit, 24 hoch.
   f, fd = Streifenfarbe und ihr Schatten; waren = Liste von [Farbe, Lichtfarbe] für die Häufchen auf dem Tisch. */
function marktstand(c, x, y, f, fd, waren) {
  /* Schatten unter dem Segel, Tisch */
  re(c, x + 1, y + 12, 26, 11, 'k');
  re(c, x + 2, y + 13, 24, 3, 'x');
  re(c, x + 2, y + 16, 24, 1, 'H'); re(c, x + 2, y + 17, 24, 1, 'b');
  re(c, x + 2, y + 18, 24, 4, 'b');
  for (let xx = x + 6; xx < x + 26; xx += 5) re(c, xx, y + 18, 1, 4, 'B');
  re(c, x + 2, y + 18, 24, 1, 'B'); re(c, x + 23, y + 19, 3, 3, 'e');
  /* Ware auf dem Tisch: kleine Häufchen vor dem Dunkel */
  for (let i = 0; i < waren.length; i++) {
    const [wf, wl] = waren[i], wx = x + 4 + i * 6;
    re(c, wx, y + 14, 4, 2, wf); re(c, wx + 1, y + 13, 2, 1, wf);
    re(c, wx + 2, y + 13, 1, 1, wl); re(c, wx + 3, y + 14, 1, 1, wl);
  }
  /* Segel: Streifen, vorn ein Volant mit Zacken */
  re(c, x, y, 28, 10, 'k');
  for (let i = 0; i < 7; i++) {
    const sx = x + 1 + i * 4, sb = Math.min(4, x + 27 - sx), streif = i % 2 === 0;
    re(c, sx, y + 1, sb, 8, streif ? f : 'W');
    re(c, sx, y + 7, sb, 2, streif ? fd : 'q');
  }
  re(c, x + 1, y + 1, 1, 8, fd);
  re(c, x, y + 9, 28, 4, 'k');
  for (let i = 0; i < 7; i++) {
    const sx = x + 1 + i * 4, sb = Math.min(4, x + 27 - sx), streif = i % 2 === 0;
    re(c, sx, y + 10, sb, 2, streif ? fd : '4');
    if (sb > 2) re(c, sx + 1, y + 12, sb - 2, 1, streif ? fd : '4');   // Zacke; die Bewegung klappt sie kurz hoch
  }
  /* Pfosten vorn */
  for (const xx of [x, x + 25]) { re(c, xx, y + 13, 3, 11, 'k'); re(c, xx + 1, y + 13, 1, 10, 'b'); }
}

/* Die drei Stände: x, y, Streifenfarbe, ihr Schatten, Waren */
const MARKTSTAENDE = [
  [4, -7, 'm', 'M', [['m', 'o'], ['y', 'w'], ['g', 'h'], ['o', 'y']]],      // Obst und Gemüse
  [64, -7, 'u', 'U', [['r', 'o'], ['t', 'p'], ['7', 'g'], ['r', 'o']]],     // Töpfe und Tuch
  [64, 56, '7', 'j', [['i', 'W'], ['v', '1'], ['Y', 'w'], ['i', 'W']]]      // Fisch, Trauben, Brot
];

/** Ein leichter Wind läuft durch die Zacken der Sonnensegel: einzelne klappen kurz hoch. */
function segelWind(c, t) {
  for (let s = 0; s < MARKTSTAENDE.length; s++) {
    const [x, y] = MARKTSTAENDE[s];
    for (let i = 0; i < 7; i++) {
      if (Math.sin(t * 1.4 - i * 0.8 + s * 2.1) > 0.6) re(c, x + 2 + i * 4, y + 12, 2, 1, 'k');
    }
  }
}

function marktplatz(c, info) {
  const zf = info.zufall;
  /* Platz: Randsteine, große helle Platten */
  re(c, 0, 0, 96, 96, 'k');
  re(c, 1, 1, 94, 94, 's');
  for (let i = 5; i < 94; i += 9) { re(c, i, 1, 1, 3, 'S'); re(c, i, 92, 1, 3, 'S'); re(c, 1, i, 3, 1, 'S'); re(c, 92, i, 3, 1, 'S'); }
  re(c, 1, 1, 94, 1, 'q'); re(c, 92, 1, 1, 94, 'q');
  re(c, 4, 4, 88, 88, 'S');
  re(c, 5, 5, 86, 86, 'q');
  for (let r = 0; r * 9 < 86; r++) {
    const yy = 5 + r * 9;
    if (r > 0) re(c, 5, yy - 1, 86, 1, 'P');
    for (let xx = 5 + (r % 2 ? 7 : 0); xx < 91; xx += 14) {
      if (xx > 5) re(c, xx - 1, yy, 1, Math.min(8, 91 - yy), 'P');
      const wahl = zf();
      const bb = Math.min(13, 91 - xx), hh = Math.min(8, 91 - yy);
      if (wahl < 0.22) re(c, xx, yy, bb, hh, 'p');
      else if (wahl < 0.36) re(c, xx, yy, bb, hh, '0');
      re(c, xx, yy, bb, 1, 'W');
    }
  }
  rauschen(c, 5, 5, 86, 86, 'Ps4', 0.03, zf);
  /* Mitte: rundes Mosaik – Ziegelring, heller Grund, rote Raute mit goldenem Kern, vier blaue Steine */
  scheibe(c, 48, 48, 13, 'S');
  scheibe(c, 48, 48, 12, 'r');
  for (let i = 0; i < 12; i++) {                                     // Fugen im Ziegelring
    const w = i * Math.PI / 6 + 0.26;
    re(c, 48 + Math.round(Math.cos(w) * 11) - (Math.cos(w) > 0 ? 1 : 0), 48 + Math.round(Math.sin(w) * 11) - (Math.sin(w) > 0 ? 1 : 0), 1, 1, 'R');
  }
  scheibe(c, 48, 48, 10, 'S');
  scheibe(c, 48, 48, 9, 'q');
  raute(c, 48, 48, 7, 'R');
  raute(c, 48, 48, 6, 'r');
  raute(c, 48, 48, 3, 'R');
  re(c, 47, 47, 2, 2, 'a'); re(c, 47, 47, 1, 1, 'w');
  for (const [dx, dy] of [[-6, -6], [4, -6], [-6, 4], [4, 4]]) { re(c, 48 + dx, 48 + dy, 2, 2, 'u'); re(c, 48 + dx, 48 + dy, 1, 1, '6'); }
  /* hinten zwei Stände, vorn rechts ein dritter */
  for (const [sx, sy, f, fd, waren] of MARKTSTAENDE) marktstand(c, sx, sy, f, fd, waren);
  /* vorn links: Körbe und Amphoren auf einer Matte */
  re(c, 4, 59, 29, 22, 'k'); re(c, 5, 60, 27, 20, 't'); rauschen(c, 5, 60, 27, 20, 'T', 0.12, zf);
  for (let yy = 63; yy < 79; yy += 4) re(c, 5, yy, 27, 1, 'T');
  for (let xx = 6; xx < 32; xx += 2) re(c, xx, 80, 1, 1, 't');       // Fransen
  ding(c, KORB, 6, 61, { v: 'v', V: 'V' });
  ding(c, KORB, 17, 62, { v: 'y', V: 'Y' });
  ding(c, KORB, 7, 71, { v: 'O', V: 'L' });
  ding(c, AMPHORE, 19, 67);
  ding(c, AMPHORE, 26, 53);
  /* eine Kiste neben dem roten Stand */
  ding(c, KISTE_KLEIN, 33, 6);
}

/* ---------- Kaserne (3 × 3) ---------- */

const WAFFEN = [    // Gestell mit drei Speeren und einem Schild
  '.i...i...i....', '.i...i...i....', '.b...b...b....', '.b...b...b....', '.b...b...b....', '.b...b..kkkkk.', 'kkkkkkkkkmmmkk',
  'kbbbbbbbkmamkk', 'kkkkkkkkkmmmkk', '.b...b..kkkkk.', '.b...b...b....', 'kkkkkkkkkkkkk.', 'kbbbbbbbbbbbk.', 'kkkkkkkkkkkkk.', '.kk.......kk..'
];

const KASERNE_TUCH = { emblem: RING, ex: 3, ey: 4 };
const KASERNE_TUERME = [1, 73];                                     // linke Kante der beiden Ecktürme

/* Fahnen auf den Ecktürmen (Stufe 2 und 3): Mast mitten auf dem Turm, Tuch 16 × 10 rechts oben am Mast. Es weht
   über dem hellen hinteren Hang des Hausdachs – dort hebt sich das Rot ab. In Stufe 3 steht der Mast auf der
   Spitze des Turmdachs. */
const KASERNE_FAHNE = { b: 16, h: 10 };                            // wie die Fahne des Forums (gleiche Bildfolge)
function kaserneFahnen(stufe) {
  return KASERNE_TUERME.map(x0 => ({ mx: x0 + 10, fuss: stufe >= 3 ? 27 : 36, x: x0 + 12, y: -13 }));
}

/** Dach eines Eckturms (Stufe 3): kleines Satteldach aus hellen Ziegeln wie bei den Häusern, liegt über der
    Plattform; die Zinnen vorn bleiben davor sichtbar. x0 = linke Kante des Turms. */
function turmdach(c, x0, zf) {
  dach(c, x0 - 2, 17, 26, 25, zf, ZIEGEL, 9);
  re(c, x0 + 1, 41, 20, 1, 'z'); raster(c, x0 + 1, 42, 20, 1, 'z');            // Schatten des Dachs auf der Plattform
}

/* Stufe 1: Haupthaus, Hof, zwei Ecktürme mit Zinnen. Stufe 2: auf jedem Turm eine wehende Fahne, an der Hofmauer
   rote Tücher. Stufe 3: dazu Zeltdächer aus Ziegeln auf den Türmen. */
function kaserne(c, info) {
  const zf = info.zufall, stufe = Math.min(3, info.stufe || 1);
  /* Haupthaus hinten */
  kasten(c, 1, 22, 94, 32, 's');
  quader(c, 2, 23, 92, 30, zf, GRAU);
  re(c, 2, 23, 92, 3, 'S'); raster(c, 2, 26, 92, 1, 'S');
  re(c, 38, 27, 20, 4, 'k'); re(c, 39, 28, 18, 2, 'q');              // Türsturz
  tuer(c, 41, 30, 14, 24, { holz: 'n', hell: 'b', dunkel: 'N', band: 'E' });
  /* Hof: gestampfter Sand */
  re(c, 22, 54, 52, 42, 't'); rauschen(c, 22, 54, 52, 42, 'TpP', 0.09, zf);
  re(c, 22, 54, 52, 2, 'T'); raster(c, 22, 56, 52, 1, 'T');
  re(c, 44, 60, 8, 1, 'T'); re(c, 46, 70, 6, 1, 'T'); re(c, 43, 78, 9, 1, 'T');   // ausgetretener Pfad zum Tor
  /* Waffengestell an der Wand, Übungspuppe im Hof */
  ding(c, WAFFEN, 58, 41);
  re(c, 58, 56, 14, 1, 'T');
  ding(c, PUPPE, 60, 59, { t: 'y', T: 'Y', y: 'w' });               // Stroh, hebt sich vom Sand ab
  re(c, 68, 65, 5, 7, 'k'); re(c, 69, 66, 3, 5, 'm'); re(c, 70, 68, 1, 1, 'a');   // kleiner Schild am Arm der Puppe
  re(c, 62, 78, 9, 1, 'T');
  /* Standarte im Hof (das Tuch selbst folgt unten als Kern) */
  re(c, 29, 24, 3, 52, 'k'); re(c, 30, 24, 1, 51, 'A'); re(c, 30, 24, 1, 20, 'a');
  re(c, 27, 74, 7, 4, 'k'); re(c, 28, 75, 5, 2, 's'); re(c, 28, 75, 5, 1, 'q');
  re(c, 24, 28, 13, 3, 'k'); re(c, 25, 29, 11, 1, 'a');
  ding(c, ADLER_KLEIN, 27, 20);
  re(c, 26, 19, 10, 1, 'k'); re(c, 26, 25, 3, 1, 'k'); re(c, 32, 25, 4, 1, 'k');
  haengetuch(c, 25, 30, 11, 14, null, KASERNE_TUCH);
  /* niedrige Hofmauer mit Tor und zwei Feuerschalen */
  for (const [mx, mb] of [[22, 16], [58, 16]]) {
    kasten(c, mx, 83, mb, 13, 's'); quader(c, mx + 1, 86, mb - 2, 9, zf, GRAU, 5, 8);
    re(c, mx + 1, 84, mb - 2, 2, 'q'); re(c, mx + 1, 86, mb - 2, 1, 'S');
  }
  for (const tx of [36, 55]) {
    kasten(c, tx, 77, 6, 19, 's'); re(c, tx + 1, 78, 4, 2, 'q'); re(c, tx + 1, 80, 1, 15, 'S'); re(c, tx + 1, 86, 4, 1, 'S'); re(c, tx + 1, 91, 4, 1, 'S');
    ding(c, SCHALE, tx - 2, 72);
    flamme(c, tx, 67, null);
  }
  re(c, 42, 93, 13, 3, 'S'); re(c, 42, 93, 13, 1, 'q');              // Schwelle im Tor
  if (stufe >= 2) {                                                  // rote Tücher an der Hofmauer
    for (const tx of [26, 62]) {
      re(c, tx - 1, 84, 10, 1, 'k');
      re(c, tx, 85, 8, 9, 'k'); re(c, tx + 1, 85, 6, 7, 'm'); re(c, tx + 1, 85, 2, 7, 'M'); re(c, tx + 1, 90, 6, 1, 'a');
      re(c, tx + 3, 87, 2, 2, 'a');
    }
  }
  /* Ecktürme: Plattform von oben, darunter die Front */
  for (const x0 of KASERNE_TUERME) {
    kasten(c, x0, 27, 22, 20, 'S');                                  // Plattform
    re(c, x0 + 1, 28, 20, 2, 'q'); re(c, x0 + 1, 28, 2, 16, 's'); re(c, x0 + 19, 28, 2, 16, 'q');
    rauschen(c, x0 + 3, 30, 16, 13, 'zs', 0.1, zf);
    for (const zx of [x0 + 3, x0 + 9, x0 + 15]) { re(c, zx, 26, 5, 4, 'k'); re(c, zx + 1, 27, 3, 2, 'q'); }   // hintere Zinnen
    kasten(c, x0, 46, 22, 50, 's');                                  // Front
    quader(c, x0 + 1, 47, 20, 48, zf, GRAU, 6, 10);
    re(c, x0 + 1, 47, 2, 48, 'S'); re(c, x0 + 20, 47, 1, 44, 'q');
    for (const zx of [x0, x0 + 8, x0 + 16]) {                         // vordere Zinnen
      kasten(c, zx, 40, 6, 8, 's'); re(c, zx + 1, 41, 4, 2, 'q'); re(c, zx + 1, 43, 1, 4, 'S');
    }
    re(c, x0 + 9, 53, 4, 11, 'k'); re(c, x0 + 10, 54, 2, 9, 'x'); re(c, x0 + 9, 64, 4, 1, 'q');   // Schießscharte
    ding(c, SCHILD, x0 + 7, 70);
    re(c, x0 + 10, 68, 1, 2, 'k');
    re(c, x0 + 1, 90, 20, 5, 'S'); rauschen(c, x0 + 1, 90, 20, 5, 'zs', 0.2, zf); re(c, x0 + 1, 94, 20, 1, 'z');
    grasbueschel(c, x0 + 3, 95); grasbueschel(c, x0 + 17, 95);
  }
  /* Dach des Haupthauses */
  dach(c, -1, -14, 98, 37, zf, ZIEGEL_ALT, 13);
  /* Ausbau: Turmdächer und Fahnen liegen vor dem Hausdach */
  if (stufe >= 3) for (const x0 of KASERNE_TUERME) {
    turmdach(c, x0, zf);
    for (const zx of [x0, x0 + 8, x0 + 16]) { kasten(c, zx, 40, 6, 8, 's'); re(c, zx + 1, 41, 4, 2, 'q'); re(c, zx + 1, 43, 1, 4, 'S'); }   // vordere Zinnen vor dem Dach
  }
  if (stufe >= 2) for (const f of kaserneFahnen(stufe)) {             // Masten mit ruhigem Fahnenkern (Bewegung: animation)
    re(c, f.mx - 1, f.y - 3, 3, f.fuss - f.y + 3, 'k'); re(c, f.mx, f.y - 2, 1, f.fuss - f.y + 1, 'b');
    re(c, f.mx - 1, f.y - 5, 3, 3, 'k'); re(c, f.mx, f.y - 4, 1, 1, 'a');
    fahne(c, f.x, f.y, KASERNE_FAHNE.b, KASERNE_FAHNE.h, null);
  }
}

/* ---------- Forum (4 × 4) ---------- */

/* Stufe 1: Halle aus Fachwerk und Putz mit Schindeldach, davor ein kleiner Vorplatz mit Fahnenmast. */
const FORUM1_FAHNE = { x: 112, y: 76 };   // linke obere Ecke des Fahnentuchs (weht vor der hellen Wand)

function forum1(c, info) {
  const zf = info.zufall;
  /* Vorplatz: gestampfte Erde, Trittsteine, niedriger Zaun */
  re(c, 7, 106, 114, 22, 'k');
  re(c, 8, 106, 112, 21, 'e'); rauschen(c, 8, 107, 112, 20, 'dtT', 0.12, zf);
  re(c, 8, 106, 112, 3, 'd'); raster(c, 8, 109, 112, 1, 'd');
  for (const [sx, sy, sb] of [[58, 110, 9], [61, 116, 8], [57, 122, 10]]) { re(c, sx, sy, sb, 4, 'S'); re(c, sx, sy, sb, 3, 's'); re(c, sx + 1, sy, sb - 2, 1, 'q'); }
  for (const [x0, x1] of [[8, 50], [78, 120]]) {
    re(c, x0, 121, x1 - x0, 3, 'k'); re(c, x0, 122, x1 - x0, 1, 'b');
    for (let xx = x0; xx <= x1 - 3; xx += 13) { re(c, xx, 116, 4, 12, 'k'); re(c, xx + 1, 117, 2, 10, 'b'); re(c, xx + 2, 117, 1, 10, 'e'); }
  }
  /* Wand: Putz zwischen Holzbalken (römisches Fachwerk) */
  putzwand(c, 3, 70, 122, 37, zf, { sockel: 4, risse: [[16, 80], [110, 84]], ziegel: [[10, 90]] });
  re(c, 4, 71, 120, 3, 'b'); re(c, 4, 71, 120, 1, 'e'); re(c, 4, 73, 120, 1, 'B');
  for (const bx of [4, 26, 47, 78, 99, 121]) { re(c, bx, 74, 3, 27, 'b'); re(c, bx, 74, 1, 27, 'B'); }
  for (let i = 0; i < 12; i++) {                                     // schräge Streben in den äußeren Feldern
    re(c, 8 + i, 97 - i * 2, 2, 2, 'b'); re(c, 118 - i, 97 - i * 2, 2, 2, 'b');
  }
  /* großes Tor mit zwei Flügeln */
  re(c, 50, 74, 28, 4, 'k'); re(c, 51, 75, 26, 2, 'b'); re(c, 51, 75, 26, 1, 'e');
  tuer(c, 53, 77, 22, 30, { zwei: true });
  schwelle(c, 50, 104, 28);
  /* Fenster */
  fenster(c, 32, 82, 11, 12, { laden: ['n', 'N'], ladenB: 4 });
  fenster(c, 85, 82, 11, 12, { laden: ['n', 'N'], ladenB: 4 });
  /* Dinge: Amphoren, Bank, Opferstein mit Feuer */
  ding(c, AMPHORE, 9, 95); ding(c, AMPHORE, 15, 97);
  ding(c, BANK, 83, 100);
  kasten(c, 28, 110, 13, 10, 's'); re(c, 29, 111, 11, 2, 'q'); re(c, 29, 113, 2, 6, 'S'); re(c, 27, 109, 15, 3, 'k'); re(c, 28, 110, 13, 1, 'q');
  re(c, 31, 107, 7, 3, 'k'); re(c, 32, 108, 5, 1, 'B');
  flamme(c, 32, 102, null);
  /* Schindeldach */
  dach(c, 0, 5, 128, 66, zf, SCHINDEL, 24);
  moos(c, 4, 66, 50, zf, 7); moos(c, 90, 66, 30, zf, 4);
  re(c, 72, 42, 4, 2, 'H'); re(c, 29, 54, 4, 2, 'H'); re(c, 34, 54, 4, 2, 'H');   // frisch ersetzte Schindeln
  /* Fahnenmast im Vorplatz, das Tuch als Kern */
  const mx = FORUM1_FAHNE.x - 3;
  const my = FORUM1_FAHNE.y - 2;
  re(c, mx, my, 3, 122 - my, 'k'); re(c, mx + 1, my + 1, 1, 120 - my, 'b'); re(c, mx + 1, my + 1, 1, 22, 'e');
  re(c, mx - 1, my - 2, 5, 3, 'k'); re(c, mx, my - 1, 3, 1, 'a');
  re(c, mx - 2, 120, 7, 4, 'k'); re(c, mx - 1, 121, 5, 2, 's'); re(c, mx - 1, 121, 5, 1, 'q');
  fahne(c, FORUM1_FAHNE.x, FORUM1_FAHNE.y, 16, 10, null);
}

/* Mitten der sechs Säulen (Stufe 2 und 3). Das mittlere Feld ist breiter, damit das Tor frei bleibt. */
const FORUM_SAEULEN = [12, 30, 48, 80, 98, 116];
const FORUM2_TUECHER = [35, 84];                       // linke Kante der beiden roten Tücher
const FORUM2_TUCH = { emblem: RING, ex: 2, ey: 4 };

/* Stufe 2: Steinbau. Vorn eine Säulenhalle mit eigenem Pultdach, dahinter die höhere Halle mit Fensterband. */
function forum2(c, info) {
  const zf = info.zufall;
  /* Rückwand der Säulenhalle, im Schatten */
  kasten(c, 3, 77, 122, 41, 's');
  quader(c, 4, 78, 120, 39, zf, GRAU, 6, 12);
  re(c, 4, 78, 120, 6, 'S'); raster(c, 4, 84, 120, 2, 'S');
  /* Tor mit Bronzebeschlägen, zwei Fenster, zwei rote Tücher */
  re(c, 52, 84, 24, 4, 'k'); re(c, 53, 85, 22, 2, 'q');
  tuer(c, 54, 87, 20, 30, { zwei: true, holz: 'n', hell: 'b', dunkel: 'N', band: 'A' });
  for (const fx of [17, 103]) { kasten(c, fx, 90, 8, 13, 'q'); re(c, fx + 2, 92, 4, 9, 'x'); re(c, fx + 2, 97, 4, 4, 'N'); re(c, fx + 2, 96, 4, 1, 'E'); re(c, fx + 4, 92, 1, 9, 'E'); }
  for (const tx of FORUM2_TUECHER) {
    re(c, tx - 1, 85, 11, 3, 'k'); re(c, tx, 86, 9, 1, 'a');
    haengetuch(c, tx, 88, 9, 16, null, FORUM2_TUCH);
  }
  /* Stufen */
  for (let i = 0; i < 2; i++) {
    const x0 = 4 - i * 3, y0 = 117 + i * 5, b = 120 + i * 6;
    re(c, x0, y0, b, 6, 'k'); re(c, x0 + 1, y0 + 1, b - 2, 2, 'q'); re(c, x0 + 1, y0 + 3, b - 2, 2, 's');
    for (let xx = x0 + 9 + i * 7; xx < x0 + b - 2; xx += 15) re(c, xx, y0 + 3, 1, 2, 'S');
    re(c, x0 + 1, y0 + 1, b - 2, 1, 'W');
  }
  /* sechs Säulen */
  for (const m of FORUM_SAEULEN) saeule(c, m - 3, 78, 40, 6, SAEULE_STEIN);
  /* Gebälk */
  re(c, 1, 69, 126, 10, 'k'); re(c, 2, 70, 124, 3, 'q'); re(c, 2, 70, 124, 1, 'W'); re(c, 2, 73, 124, 1, 's');
  re(c, 2, 74, 124, 4, 'q'); re(c, 2, 77, 124, 1, 'S');
  for (let xx = 3; xx < 125; xx += 4) re(c, xx, 75, 2, 2, 's');      // Zahnschnitt
  /* Lorbeerkübel an den Stufen */
  ding(c, LORBEER, -4, 112);
  ding(c, LORBEER, 123, 112);
  /* hohe Halle: Fensterband unter dem Hauptdach */
  kasten(c, 5, 38, 118, 14, 'q');
  quader(c, 6, 39, 116, 12, zf, TRAVERTIN, 6, 12);
  re(c, 6, 39, 116, 2, 's'); re(c, 6, 39, 2, 12, 's');
  for (let i = 0; i < 7; i++) {
    const fx = 13 + i * 16;
    re(c, fx, 42, 6, 8, 'k'); re(c, fx + 1, 43, 4, 6, 'x'); re(c, fx + 1, 46, 4, 3, 'N'); re(c, fx - 1, 49, 8, 1, 'k'); re(c, fx, 49, 6, 1, 's');
  }
  /* Dächer */
  dach(c, -2, 50, 132, 21, zf, ZIEGEL, 0);
  dach(c, 2, -12, 124, 51, zf, ZIEGEL, 19);
}

/* Stufe 3: Tempelfront aus Marmor mit Giebel, Dach mit First nach hinten, rotes Banner mit Adler, Feuerschalen. */
const DACH_SCHATTEN = { grund: 'R', hell: 'r', dunkel: 'N' };   // linker Hang, vom Licht abgewandt
const DACH_LICHT = { grund: 'r', hell: 'o', dunkel: 'R' };      // rechter Hang im Licht
const FORUM3_BANNER = { x: 54, y: 59, b: 20, h: 20 };

function forum3(c, info, stufe = 3) {
  const zf = info.zufall;
  const toene = new Map();                                           // je Ziegel eine feste Zufallszahl
  const ton = nr => { let v = toene.get(nr); if (v === undefined) { v = zf(); toene.set(nr, v); } return v; };
  /* Dach: zwei Hänge, hinten läuft es zum First spitz zu. Die Ziegelbahnen laufen vom First nach außen,
     im Bild also senkrecht; jede Bahn ist 6 breit, die Ziegel darin 10 lang und von Bahn zu Bahn versetzt. */
  for (let x = -2; x < 130; x++) {
    const links = x < 64, weit = links ? 63 - x : x - 64;
    const d = Math.floor(weit / 2);
    const oben = -42 + Math.min(d, 32), unten = 24 + d;
    const f = links ? DACH_SCHATTEN : DACH_LICHT;
    const bahn = Math.floor(weit / 6), spalte = weit % 6, versatz = bahn % 2 ? 5 : 0;
    for (let yy = oben; yy < unten; yy++) {
      const lage = Math.floor((yy + 100 - versatz) / 10), inLage = (yy + 100 - versatz) % 10;
      const wahl = ton((links ? 0 : 100000) + bahn * 1000 + lage);   // einzelne hellere und dunklere Ziegel
      const dunkler = wahl > 0.95 && !links && ton(100000 + bahn * 1000 + lage - 1) <= 0.95;   // nie zwei dunkle untereinander
      let farbe = wahl < 0.09 ? f.hell : dunkler ? f.dunkel : f.grund;
      if (spalte === 5 || inLage === 9) farbe = f.dunkel;
      else if (spalte === 0 && !dunkler) farbe = f.hell;
      re(c, x, yy, 1, 1, farbe);
    }
    if (zf() < 0.7) re(c, x, oben + 3 + Math.floor(zf() * (unten - oben - 5)), 1, 1, links ? 'N' : 'o');
    re(c, x, oben, 1, 1, 'k'); re(c, x, oben + 1, 1, 1, f.hell);
  }
  re(c, -2, -10, 1, 64, 'k'); re(c, 129, -10, 1, 64, 'k');
  re(c, -1, -9, 1, 62, 'N'); re(c, 128, -9, 1, 62, 'o');
  re(c, 62, -42, 4, 66, 'k'); re(c, 63, -41, 2, 64, 'o'); re(c, 63, -41, 1, 64, 'r');       // First
  for (let yy = -37; yy < 22; yy += 7) re(c, 63, yy, 2, 1, 'R');
  /* Cella: Marmorwand, oben im Schatten der Vorhalle, unten im Licht */
  kasten(c, 3, 64, 122, 49, '4');
  re(c, 4, 65, 120, 17, '5'); raster(c, 4, 82, 120, 2, '5');
  for (let r = 0; r < 5; r++) {
    const yy = 67 + r * 9, fuge = yy < 80 ? 'S' : '5';
    if (r < 4) re(c, 4, yy + 8, 120, 1, fuge);
    for (let xx = 10 + (r % 2) * 9; xx < 124; xx += 18) re(c, xx, yy, 1, 8, fuge);
  }
  re(c, 4, 65, 120, 3, 'S'); raster(c, 4, 68, 120, 1, 'S');
  rauschen(c, 4, 70, 120, 42, '5', 0.03, zf);
  /* Bronzetor mit vier Feldern und zwei Türringen */
  re(c, 52, 79, 24, 4, 'k'); re(c, 53, 80, 22, 2, 'W'); re(c, 53, 81, 22, 1, '4');
  re(c, 54, 82, 20, 31, 'k'); re(c, 55, 83, 18, 30, 'A');
  for (const tx of [56, 65]) for (const ty of [84, 98]) {
    re(c, tx, ty, 7, 13, 'k'); re(c, tx + 1, ty + 1, 5, 11, 'a'); re(c, tx + 2, ty + 2, 3, 9, 'A'); re(c, tx + 1, ty + 1, 5, 1, 'w');
  }
  re(c, 63, 83, 2, 30, 'k');
  re(c, 61, 96, 2, 3, 'w'); re(c, 65, 96, 2, 3, 'w'); re(c, 61, 98, 2, 1, 'A'); re(c, 65, 98, 2, 1, 'A');
  /* Stufen */
  for (let i = 0; i < 3; i++) {
    const x0 = 6 - i * 3, y0 = 112 + i * 5, b = 116 + i * 6;
    re(c, x0, y0, b, 6, 'k'); re(c, x0 + 1, y0 + 1, b - 2, 2, 'W'); re(c, x0 + 1, y0 + 3, b - 2, 2, '4');
    re(c, x0 + 1, y0 + 4, b - 2, 1, '5');
    for (let xx = x0 + 8 + i * 6; xx < x0 + b - 2; xx += 17) re(c, xx, y0 + 3, 1, 2, '5');
  }
  /* sechs Marmorsäulen mit goldenen Kapitellen */
  for (const m of stufe >= 7 ? FORUM_SAEULEN_ACHT : FORUM_SAEULEN) saeule(c, m - 4, 64, 49, 8, SAEULE_MARMOR, true);
  /* Gebälk mit Fries */
  re(c, 1, 54, 126, 11, 'k');
  re(c, 2, 55, 124, 5, 'W'); re(c, 2, 59, 124, 1, '4');
  for (let xx = 6; xx < 124; xx += 8) { re(c, xx, 56, 1, 3, 'a'); re(c, xx + 2, 56, 1, 3, 'a'); }
  re(c, 2, 60, 124, 4, '4'); re(c, 2, 60, 124, 1, 'W'); re(c, 2, 63, 124, 1, '5');
  /* Giebel */
  const dreieck = (spitze, bis, f, schmal = 0) => {
    for (let yy = spitze; yy <= bis; yy++) { const hb = (yy - spitze) * 2 + 2 - schmal; re(c, 64 - hb, yy, hb * 2, 1, f); }
  };
  dreieck(21, 52, 'k');
  dreieck(22, 52, 'W');
  dreieck(25, 52, '5');
  dreieck(26, 52, '4');
  re(c, 0, 50, 128, 5, 'k'); re(c, 1, 51, 126, 2, 'W'); re(c, 1, 53, 126, 1, '4');
  rauschen(c, 30, 40, 68, 9, '5W', 0.04, zf);
  /* Lorbeerkranz im Giebelfeld */
  const ring = [3, 5, 6, 6, 7, 7, 7, 7, 6, 6, 5, 3];
  for (let i = 0; i < ring.length; i++) re(c, 64 - ring[i], 34 + i, ring[i] * 2, 1, 'A');
  for (let i = 1; i < ring.length - 1; i++) re(c, 64 - ring[i] + 1, 34 + i, ring[i] * 2 - 2, 1, 'a');
  for (let i = 3; i < ring.length - 3; i++) re(c, 64 - ring[i] + 3, 34 + i, ring[i] * 2 - 6, 1, '4');
  re(c, 63, 33, 2, 2, 'w'); re(c, 62, 46, 4, 2, 'm');
  /* goldene Zier auf der Giebelspitze und an den Ecken */
  re(c, 61, 14, 6, 8, 'k'); re(c, 62, 15, 4, 6, 'a'); re(c, 63, 13, 2, 2, 'k'); re(c, 63, 14, 2, 2, 'a'); re(c, 62, 19, 4, 2, 'A'); re(c, 64, 15, 1, 4, 'w');
  for (const ex of [-2, 124]) { re(c, ex, 44, 6, 7, 'k'); re(c, ex + 1, 45, 4, 5, 'a'); re(c, ex + 1, 48, 4, 2, 'A'); }
  /* Treppenwangen mit Feuerschalen */
  for (const wx of [-6, 122]) {
    kasten(c, wx, 106, 12, 22, 'W'); re(c, wx + 1, 107, 3, 20, '4'); re(c, wx + 1, 124, 10, 3, '5');
    re(c, wx - 1, 104, 14, 4, 'k'); re(c, wx, 105, 12, 2, 'W'); re(c, wx, 106, 12, 1, '4');
    ding(c, SCHALE, wx + 1, 99);
    flamme(c, wx + 3, 94, null);
  }
  /* Feldzeichen mit Adler an goldener Stange über dem Tor, als Kern */
  re(c, 51, 56, 26, 3, 'k'); re(c, 52, 57, 24, 1, 'a'); re(c, 51, 57, 1, 1, 'A'); re(c, 76, 57, 1, 1, 'A');
  haengetuch(c, FORUM3_BANNER.x, FORUM3_BANNER.y, FORUM3_BANNER.b, FORUM3_BANNER.h, null, FORUM_BANNER);
}

const FORUM_BANNER = { emblem: ADLER, ex: 4, ey: 4 };
const FORUM_MAX_BILD = 8;

function forumStufe(stufe, variante) {
  return Math.max(1, Math.min(FORUM_MAX_BILD, Math.max(Number(stufe) || 1, Number(String(variante || '').slice(1)) || 1)));
}

/* Stufe 4 bis 8: der Tempel der Stufe 3 wird Stufe für Stufe prächtiger (alles kommt zur Stufe davor dazu).
     4  zwei Marmorstatuen mit goldenen Speeren zwischen den äußeren Säulen
     5  Giebelschmuck: goldene liegende Figuren neben dem Kranz, große goldene Akrotere auf den Ecken
     6  zwei Fahnenmasten auf dem Dach (Fahnen wehen, siehe animation)
     7  acht statt sechs Säulen, vergoldeter First, goldene Stirnziegel an der Traufe
     8  goldene Siegesgöttin auf der Giebelspitze, Adler auf dem First, Lorbeergirlanden, roter Teppich auf der Treppe */
const FORUM_SAEULEN_ACHT = [8, 21, 34, 47, 81, 94, 107, 120];
const FORUM_STATUEN = [5, 109];                         // linke Kante der Statuen (Stufe 4), vor den äußeren Säulen
const FORUM_MASTEN = [{ mx: 18, fuss: 12, y: -34 }, { mx: 108, fuss: 12, y: -34 }];   // Stufe 6: Mast, Fahne rechts oben daran
const LIEGEND = [   // goldene liegende Figur im Giebelfeld (Stufe 5), schaut zur Mitte
  '.....kk.........', '....kaak..kkkkk.', 'kkkkkaakkkaaaaak', 'kaaaaaaaaaaAAAak', 'kAAaaaaaaaaaaaak', '.kkkkkkkkkkkkkk.'
];
const AKROTER = [
  '...kk...', '..kaak..', '.kawaak.', '.kaaaak.', 'kaakkaak', 'kakaakak', 'kaaaaaak', '.kaAAak.', '..kaak..', '.kkAAkk.', '.kAAAAk.', 'kkkkkkkk'
];

/** Bronzestatue (grüne Patina) mit goldenem Speer und rotem Schild auf einem Marmorsockel. x, y = linke obere Ecke
    (14 breit, 34 hoch). Grün hebt sich vom Marmor ab. */
function forumStatue(c, x, y, spiegeln) {
  const X = (a, w) => spiegeln ? x + 13 - a - w + 1 : x + a;
  const teile = [[5, 1, 4, 5], [3, 6, 8, 13], [10, 2, 2, 7], [4, 19, 6, 4]];
  for (const [a, b, w, h] of teile) re(c, X(a, w) - 1, y + b - 1, w + 2, h + 2, 'k');
  re(c, X(5, 4), y + 1, 4, 5, 'L'); re(c, X(5, 4), y + 1, 4, 1, 'O');                           // Kopf mit Helm
  re(c, X(3, 8), y + 6, 8, 13, 'O'); re(c, X(3, 2), y + 6, 2, 13, '7'); re(c, X(9, 2), y + 6, 2, 13, 'L');
  re(c, X(5, 1), y + 9, 1, 9, '7'); re(c, X(7, 1), y + 10, 1, 8, '7'); re(c, X(3, 8), y + 12, 8, 1, '7');   // Falten, Gürtel
  re(c, X(10, 2), y + 2, 2, 7, 'L'); re(c, X(4, 6), y + 19, 6, 4, '7');
  re(c, X(12, 1), y - 4, 1, 26, 'A'); re(c, X(12, 1), y - 5, 1, 2, 'w');                         // Speer
  kasten(c, X(1, 5), y + 9, 5, 9, 'm'); re(c, X(2, 3), y + 12, 3, 2, 'a');                      // Schild
  kasten(c, x - 1, y + 23, 16, 11, '4'); re(c, x, y + 24, 14, 2, 'W'); re(c, x, y + 31, 14, 2, '5'); re(c, x + 4, y + 27, 6, 2, 'a');
}

function forumPracht(c, info, stufe) {
  if (stufe >= 4) FORUM_STATUEN.forEach((sx, i) => forumStatue(c, sx, 86, i === 1));
  if (stufe >= 5) {
    spr(c, LIEGEND, 34, 43); spr(c, LIEGEND, 78, 43, { spiegeln: true });
    spr(c, AKROTER, -3, 38); spr(c, AKROTER, 123, 38);
    re(c, 1, 51, 126, 1, 'a');                                                       // goldene Leiste am Gesims
  }
  if (stufe >= 6) for (const m of FORUM_MASTEN) {
    re(c, m.mx - 1, m.y - 3, 3, m.fuss - m.y + 3, 'k'); re(c, m.mx, m.y - 2, 1, m.fuss - m.y + 1, 'b'); re(c, m.mx, m.y - 2, 1, 12, 'e');
    re(c, m.mx - 2, m.y - 6, 5, 4, 'k'); re(c, m.mx - 1, m.y - 5, 3, 2, 'a');
    re(c, m.mx - 3, m.fuss - 1, 7, 3, 'k'); re(c, m.mx - 2, m.fuss, 5, 1, 's');
    fahne(c, m.mx + 2, m.y, 16, 10, null);
  }
  if (stufe >= 7) {
    re(c, 63, -41, 2, 54, 'a'); re(c, 63, -41, 1, 54, 'w');                          // vergoldeter First
    for (let yy = -37; yy < 13; yy += 7) re(c, 63, yy, 2, 1, 'A');
    for (let xx = 2; xx < 126; xx += 8) { re(c, xx, 47, 3, 3, 'k'); re(c, xx + 1, 48, 1, 2, 'a'); }   // Stirnziegel
  }
  if (stufe >= 8) {
    /* roter Teppich die Treppe hinab */
    re(c, 55, 112, 18, 16, 'k'); re(c, 56, 112, 16, 15, 'm'); re(c, 56, 112, 2, 15, 'M');
    re(c, 57, 112, 1, 15, 'a'); re(c, 70, 112, 1, 15, 'a');
    for (const yy of [117, 122]) re(c, 56, yy, 16, 1, 'M');
    /* Lorbeergirlanden unter dem Gebälk */
    const s8 = FORUM_SAEULEN_ACHT;
    for (let i = 0; i + 1 < s8.length; i++) {
      if (i === 3) continue;                                                         // über dem Tor das Feldzeichen
      const a = s8[i] + 1, b = s8[i + 1];
      for (let x = a; x < b; x++) {
        const d = Math.round(Math.sin(Math.PI * (x - a + 0.5) / (b - a)) * 5);
        re(c, x, 64 + d, 1, 4, 'k'); re(c, x, 65 + d, 1, 2, (x + d) % 3 ? 'g' : 'h'); if (x % 3 === 0) re(c, x, 66 + d, 1, 1, 'G');
      }
      re(c, a - 1, 63, 2, 4, 'm');
    }
    /* goldene Siegesgöttin auf der Giebelspitze: Flügel schräg nach oben, Kranz hoch erhoben */
    re(c, 60, 13, 8, 9, 'k'); re(c, 61, 14, 6, 7, 'A');                                    // Sockel statt der kleinen Zier
    for (let k = 0; k < 7; k++) {
      const hoch = 10 - k, y0 = 1 - k;
      re(c, 59 - k - 1, y0 - 1, 1, hoch + 2, 'k'); re(c, 69 + k, y0 - 1, 1, hoch + 2, 'k');
      re(c, 59 - k, y0 - 1, 1, 1, 'k'); re(c, 68 + k, y0 - 1, 1, 1, 'k');
      re(c, 59 - k, y0, 1, hoch, 'A'); re(c, 68 + k, y0, 1, hoch, 'a');
      if (k % 2) { re(c, 59 - k, y0 + hoch - 2, 1, 1, 'Y'); re(c, 68 + k, y0 + 1, 1, 1, 'w'); }
    }
    for (const [a2, b2, w, h] of [[61, -3, 6, 5], [60, 2, 8, 12]]) re(c, a2 - 1, b2 - 1, w + 2, h + 2, 'k');
    re(c, 61, -3, 6, 5, 'a'); re(c, 64, -2, 2, 1, 'w');
    re(c, 60, 2, 8, 12, 'a'); re(c, 60, 2, 2, 12, 'A'); re(c, 65, 4, 1, 9, 'w');
    re(c, 66, -9, 2, 7, 'k'); re(c, 67, -8, 1, 6, 'a');                                     // erhobener Arm
    spr(c, ['.kkkk.', 'kaaaak', 'ka..ak', 'kaaaak', '.kkkk.'], 64, -14);                 // Kranz
    /* goldener Adler auf dem First */
    re(c, 60, -45, 8, 4, 'k'); re(c, 61, -44, 6, 2, 'A');
    re(c, 57, -54, 14, 10, 'k'); spr(c, ADLER, 58, -53);
  }
}

/* =====================================================================================
   Anmeldung
   ===================================================================================== */

registriereGebaeude('haus', {
  hoehe: 44, rand: 6, eigeneStufen: true,                           // Stufe 4 bis 6 reichen bis 42 über die Grundfläche
  variante(geb) { return 'a' + (geb.id || 0) % HAUS_ARTEN; },
  zeichne(c, info) { [haus1, haus2, haus3, haus4, haus5, haus6][Math.min(6, Math.max(1, info.stufe || 1)) - 1](c, info); },
  licht(geb) {
    if (geb.stufe >= 6) return [{ x: 20, y: 32, r: 12 }, { x: 76, y: 32, r: 12 }, { x: 48, y: 76, r: 13 }];
    if (geb.stufe >= 5) return [{ x: 14, y: 31, r: 10 }, { x: 60, y: 31, r: 10 }, { x: 37, y: 4, r: 10 }, { x: 17, y: 80, r: 12 }];
    if ((geb.stufe || 1) >= 3) {
      const lx = HAUS3_LADEN[(geb.id || 0) % HAUS_ARTEN];
      return [{ x: 16, y: 39, r: 12 }, { x: 80, y: 39, r: 12 }, lx < 0 ? { x: 48, y: 74, r: 10 } : { x: lx + 14, y: 76, r: 13 }];
    }
    if ((geb.stufe || 1) >= 2) return [{ x: 15, y: 70, r: 13 }, { x: 80, y: 70, r: 13 }];
    return [{ x: (geb.id || 0) % HAUS_ARTEN === 1 ? 75 : 21, y: 76, r: 13 }];   // Art 1 hat das Fenster rechts
  }
});

registriereGebaeude('taverne', {
  hoehe: 16 + TAVERNE_OG, rand: 8, eigeneStufen: true,
  zeichne: taverne,
  animation(c, geb, t) {
    const l = taverneLaterne(geb.stufe || 1);
    laternenlicht(c, l.x, l.y, t + geb.id);
    const k = taverneKamin(geb.stufe || 1);
    rauch(c, k.x, k.y, t, geb.id * 0.37);
  },
  licht(geb) {                                                       // klein halten: Lampenlicht, kein Hof über Wand und Dach
    const l = taverneLaterne(geb?.stufe || 1), aus = [{ x: l.x + 1, y: l.y + 1, r: 10 }, { x: 52, y: 45, r: 9 }, { x: 33, y: 50, r: 9 }];
    if ((geb?.stufe || 1) >= 3) aus.push({ x: 12, y: 18, r: 8 }, { x: 50, y: 18, r: 8 });   // Gästezimmer
    return aus;
  }
});

registriereGebaeude('lager', { hoehe: 12 + LAGER_OG, rand: 6, eigeneStufen: true, zeichne: lager });

registriereGebaeude('auftragstafel', {
  hoehe: 16, rand: 4,
  zeichne: auftragstafel,
  /* Der lose Zettel unten rechts hebt sich ab und zu im Wind: seine untere Hälfte rückt 1 Pixel zur Seite. */
  animation(c, geb, t) {
    if (Math.sin(t * 0.9 + geb.id) < 0.75) return;
    re(c, 22, 11, 1, 3, 'b');
    re(c, 23, 11, 7, 3, 'k'); re(c, 24, 11, 5, 2, 't'); re(c, 25, 11, 2, 1, 'T');
  }
});

registriereGebaeude('marktplatz', {
  hoehe: 8, rand: 4,
  zeichne: marktplatz,
  animation(c, geb, t) { segelWind(c, t + geb.id); }
});

registriereGebaeude('kaserne', {
  hoehe: 20, rand: 6, eigeneStufen: true,
  zeichne: kaserne,
  animation(c, geb, t) {
    wehendesTuch(c, 'kaserne', 25, 30, 11, 14, t, KASERNE_TUCH, geb.id);
    if ((geb.stufe || 1) >= 2) for (const [i, f] of kaserneFahnen(geb.stufe).entries()) wehendeFahne(c, f.x, f.y, KASERNE_FAHNE.b, KASERNE_FAHNE.h, t + i * 0.9 + geb.id);
    flamme(c, 36, 67, t, 0);
    flamme(c, 55, 67, t, 3);
  },
  licht: [{ x: 38, y: 71, r: 11 }, { x: 57, y: 71, r: 11 }, { x: 12, y: 58, r: 7 }, { x: 84, y: 58, r: 7 }]
});

registriereGebaeude('forum', {
  hoehe: 58, rand: 8,                                 // Stufe 8: Adler auf dem First reicht bis 54 über die Grundfläche
  /* Die Stufe des Forums steht im Spielstand bei z.forum.stufe; das Gebäude selbst muss sie nicht kennen. */
  variante(geb, z) { return 's' + forumStufe(geb.stufe, 's' + (z?.forum?.stufe || 1)); },
  zeichne(c, info) {
    const stufe = forumStufe(info.stufe, info.variante);
    if (stufe >= 3) { forum3(c, info, stufe); forumPracht(c, info, stufe); } else if (stufe === 2) forum2(c, info); else forum1(c, info);
  },
  animation(c, geb, t, z) {
    const stufe = forumStufe(geb.stufe, 's' + (z?.forum?.stufe || 1));
    if (stufe >= 6) for (const [i, m] of FORUM_MASTEN.entries()) wehendeFahne(c, m.mx + 2, m.y, 16, 10, t + i * 1.3 + geb.id);
    if (stufe >= 3) {
      wehendesTuch(c, 'forum3', FORUM3_BANNER.x, FORUM3_BANNER.y, FORUM3_BANNER.b, FORUM3_BANNER.h, t, FORUM_BANNER);
      flamme(c, -3, 94, t, 0);
      flamme(c, 125, 94, t, 3);
    } else if (stufe === 2) {
      wehendesTuch(c, 'forum2', FORUM2_TUECHER[0], 88, 9, 16, t, FORUM2_TUCH);
      wehendesTuch(c, 'forum2', FORUM2_TUECHER[1], 88, 9, 16, t, FORUM2_TUCH, 2.1);
    } else {
      wehendeFahne(c, FORUM1_FAHNE.x, FORUM1_FAHNE.y, 16, 10, t);
      flamme(c, 32, 102, t, 0);
    }
  },
  licht(geb, z) {
    const stufe = forumStufe(geb.stufe, 's' + (z?.forum?.stufe || 1));
    if (stufe >= 3) return [{ x: 0, y: 97, r: 11 }, { x: 127, y: 97, r: 11 }];
    if (stufe === 2) return [{ x: 21, y: 96, r: 10 }, { x: 107, y: 96, r: 10 }, { x: 32, y: 46, r: 9 }, { x: 64, y: 46, r: 9 }, { x: 96, y: 46, r: 9 }];
    return [{ x: 37, y: 88, r: 12 }, { x: 90, y: 88, r: 12 }, { x: 34, y: 106, r: 11 }];
  }
});
