/* Sprite-Gruppe F: Öffentliches und Militär ab Forum 4 (Stall, Werkstatt, Badehaus, Theater, Triumphbogen, Balliste, Fallen).
   Anmelden wie in den anderen Gruppen über registriereGebaeude (register.js).

   Aufbau der Datei:
     1. Bausteine  – Rechteck, Kasten, Dach, Quader, Säule, Oval (wie in Gruppe A, hier eigene Kopie)
     2. Bewegtes   – Bildfolgen, Fahne, Tuch, Flamme, Dampf
     3. Gebäude    – je Gebäude eine Zeichenfunktion, am Ende die Anmeldung

   Maße wie überall: Ursprung (0,0) = linke obere Ecke der Grundfläche, 1 Kachel = 32 Weltpixel, y nach unten.
   Unten die Vorderwand auf der Unterkante der Grundfläche, darüber das Dach von oben. Licht von oben rechts.
   Nur ganze Pixel, nur Farben der Palette, keine Verläufe. */

import { registriereGebaeude } from './register.js';
import { px, spr, rauschen, raster, leinwand } from '../pixel.js';

/* =====================================================================================
   1. Bausteine
   ===================================================================================== */

function re(c, x, y, b, h, f) { if (b > 0 && h > 0) px(c, x, y, b, h, f); }
function kasten(c, x, y, b, h, f, um = 'k') { re(c, x, y, b, h, um); re(c, x + 1, y + 1, b - 2, h - 2, f); }

const ZIEGEL = { grund: 'r', hell: 'o', dunkel: 'R', reihe: 5, teil: 7 };
const SCHINDEL = { grund: 'b', hell: 'e', dunkel: 'B', reihe: 4, teil: 5 };

function dachreihe(c, x, b, y, h, j, art, hinten, zf) {
  const { grund, hell, dunkel, teil } = art;
  const versatz = j % 2 ? Math.floor(teil / 2) : 0;
  if (hinten) {
    re(c, x, y, b, h, hell);
    for (let xx = x + versatz; xx < x + b; xx += teil) {
      if (zf() < 0.1) re(c, xx + 1, y, Math.min(teil - 1, x + b - xx - 1), h - 1, grund);
      re(c, xx, y, 1, h - 1, grund);
    }
    re(c, x, y + h - 1, b, 1, grund);
    return;
  }
  re(c, x, y, b, 1, hell);
  for (let xx = x + versatz; xx < x + b; xx += teil) {
    const wahl = zf(), breit = Math.min(teil - 1, x + b - xx - 1);
    if (wahl < 0.07) re(c, xx + 1, y + 1, breit, h - 2, hell);
    else if (wahl < 0.13) { re(c, xx + 1, y + 1, breit, h - 2, dunkel); re(c, xx + 1, y + 1, breit, 1, grund); }
    re(c, xx, y + 1, 1, h - 2, dunkel);
    if (xx + 1 < x + b && wahl >= 0.07) re(c, xx + 1, y + 1, 1, 1, hell);
  }
  re(c, x, y + h - 1, b, 1, dunkel);
}

/** Dach von oben, Reihen quer (wie Gruppe A). first = Abstand des Firsts von der Oberkante. */
function dach(c, x, y, b, h, zf, art = ZIEGEL, first = Math.round(h * 0.36)) {
  const { grund, hell, dunkel, reihe, teil } = art;
  kasten(c, x, y, b, h, grund);
  const xi = x + 1, bi = b - 2, oben = y + 1, unten = y + h - 1, traufe = unten - 3;
  let vorn = oben + 3;
  if (first > 0) {
    const yf = y + first;
    re(c, xi, oben, bi, yf - oben, hell);
    for (let yy = yf - reihe, j = 0; yy >= oben; yy -= reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, true, zf);
    re(c, xi, yf, bi, 1, dunkel);
    re(c, xi, yf + 1, bi, 2, hell); re(c, xi, yf + 3, bi, 1, dunkel);
    for (let xx = xi + 4; xx < xi + bi; xx += teil + 2) re(c, xx, yf + 1, 1, 2, dunkel);
    vorn = yf + 4;
  } else {
    re(c, xi, oben, bi, 2, hell); re(c, xi, oben + 2, bi, 1, dunkel);
  }
  for (let yy = vorn, j = 0; yy + reihe <= traufe; yy += reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, false, zf);
  rauschen(c, xi, vorn, bi, traufe - vorn, dunkel + hell, 0.02, zf);
  re(c, xi, traufe, bi, 3, dunkel);
  for (let xx = xi; xx < xi + bi; xx += teil) re(c, xx, unten - 1, 1, 1, 'k');
  re(c, xi, oben, 1, traufe - oben, dunkel);
  re(c, xi + bi - 1, vorn, 1, traufe - vorn, hell);
}

function moos(c, x, y, b, zf, n) {
  for (let i = 0; i < n; i++) {
    const xx = x + Math.floor(zf() * (b - 4));
    re(c, xx, y, 2 + Math.floor(zf() * 3), 1, 'O'); re(c, xx + 1, y - 1, 1 + Math.floor(zf() * 2), 1, 'L');
  }
}

const GRAU = { grund: 's', fuge: 'S', hell: 'q', tief: 'z' };
const TRAVERTIN = { grund: 'q', fuge: 's', hell: 'W', tief: 'S' };
const MARMOR = { grund: '4', fuge: '5', hell: 'W', tief: 'S' };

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

const SAEULE_MARMOR = { hell: 'W', mittel: '4', rille: '5' };
const SAEULE_STEIN = { hell: 'q', mittel: 's', rille: 'P' };

/** Säule. x = linke Kante des Schafts, y = Oberkante des Kapitells, h = ganze Höhe, w = Breite des Schafts. */
function saeule(c, x, y, h, w = 6, f = SAEULE_MARMOR, gold = false) {
  re(c, x - 1, y + 3, w + 2, h - 6, 'k');
  re(c, x, y + 3, w, h - 6, f.hell);
  re(c, x, y + 3, 2, h - 6, f.mittel);
  for (let i = 2; i < w - 1; i += 2) re(c, x + i, y + 5, 1, h - 10, f.rille);
  re(c, x - 2, y, w + 4, 4, 'k');
  re(c, x - 1, y + 1, w + 2, 1, f.hell); re(c, x - 1, y + 2, w + 2, 1, gold ? 'a' : f.mittel);
  re(c, x - 2, y + h - 4, w + 4, 4, 'k');
  re(c, x - 1, y + h - 3, w + 2, 1, f.hell); re(c, x - 1, y + h - 2, w + 2, 1, f.mittel);
}

/** Gefülltes Oval aus Zeilen. teil: 0 ganz, -1 nur obere Hälfte, 1 nur untere Hälfte. */
function oval(c, mx, my, rx, ry, f, teil = 0) {
  for (let dy = -ry; dy < ry; dy++) {
    if ((teil < 0 && dy >= 0) || (teil > 0 && dy < 0)) continue;
    const v = (dy + 0.5) / ry, hb = Math.round(rx * Math.sqrt(Math.max(0, 1 - v * v)));
    re(c, mx - hb, my + dy, hb * 2, 1, f);
  }
}

/** Halbe Breite eines Ovals in der Zeile dy (für Ränder und Bögen). */
function ovalBreite(rx, ry, dy) { const v = (dy + 0.5) / ry; return Math.round(rx * Math.sqrt(Math.max(0, 1 - v * v))); }

function grasbueschel(c, x, y) {
  re(c, x, y - 2, 1, 3, 'G'); re(c, x + 1, y - 1, 1, 2, 'h'); re(c, x - 1, y, 1, 1, 'j');
}

/** Treppenlinie aus 1-Pixel-Stufen von (x0,y0) nach (x1,y1), dick = Stärke. */
function linie(c, x0, y0, x1, y1, f, dick = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / (n || 1)), y = Math.round(y0 + (y1 - y0) * i / (n || 1));
    re(c, x, y, dick, dick, f);
  }
}

/* Dinge */
const FASS = [
  '..kkkkkk..', '.kebbbbek.', '.kbBBBBbk.', 'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek',
  'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek', 'kzzzzzzzzk', '.kBBBBBBk.', '..kkkkkk..'
];
const LORBEER = [
  '..kkkkk..', '.kGgghhk.', 'kGGggghhk', 'kjGGggghk', 'kjGGgggGk', '.kjGGGGk.', '..kkBkk..', '.kkkkkkk.',
  '.kRrrrok.', '.kRrrrok.', '..kRrok..', '..kkkkk..'
];
const LATERNE = ['.kkk.', 'kAAAk', 'kQZQk', 'kZWZk', 'kQZQk', 'kAAAk', '.kkk.'];
const SCHALE = ['kkkkkkkkk', 'kAaaaaawk', '.kAAAAak.', '..kkkkk..'];
const ADLER_KLEIN = ['a..aa..a', 'aa.aa.aa', '.aaaaaa.', '..aaaa..', '..a..a..'];
const RING = ['.aaa.', 'a...a', 'a...a', '.aaa.'];

/* =====================================================================================
   2. Bewegtes (einmal in kleine Leinwände gezeichnet, je Bild nur eine Kopie)
   ===================================================================================== */

const folgen = new Map();
function bildfolge(name, anzahl, breite, hoehe, zeichne) {
  let f = folgen.get(name);
  if (!f) {
    f = [];
    for (let n = 0; n < anzahl; n++) { const { leinwand: l, c } = leinwand(breite, hoehe); zeichne(c, n); f.push(l); }
    folgen.set(name, f);
  }
  return f;
}
function bildNr(t, dauer, anzahl) {
  const anteil = ((t / dauer) % 1 + 1) % 1;
  return Math.min(anzahl - 1, Math.floor(anteil * anzahl));
}

/** Fahne am Mast, weht nach rechts. t = null → fester Kern (oben und unten 1 Pixel schmaler). */
function fahne(c, x, y, b, h, t, phase = 0) {
  for (let i = 0; i < b; i++) {
    const welle = t === null ? 0 : Math.sin(t * 1.5 + phase - i * 0.5);
    const dy = t === null ? 0 : Math.max(-1, Math.min(1, Math.round(welle * (i / (b - 1)) * 1.4)));
    const y0 = t === null ? y + 1 : y + dy, h0 = t === null ? h - 2 : h;
    re(c, x + i, y0, 1, h0, welle > 0.45 ? 'M' : 'm');
    re(c, x + i, y0, 1, 1, 'k'); re(c, x + i, y0 + h0 - 1, 1, 1, 'k');
    if (i === b - 1) re(c, x + i, y0, 1, h0, 'k');
    else re(c, x + i, y0 + h0 - 3, 1, 1, 'a');
  }
}
const FAHNE_BILDER = 20, FAHNE_DAUER = 2 * Math.PI / 1.5;
function wehendeFahne(c, x, y, b, h, t) {
  const bilder = bildfolge('f-fahne-' + b + 'x' + h, FAHNE_BILDER, b, h + 2, (cc, n) => fahne(cc, 0, 1, b, h, n / FAHNE_BILDER * FAHNE_DAUER));
  c.drawImage(bilder[bildNr(t, FAHNE_DAUER, FAHNE_BILDER)], x, y - 1);
}

/** Hängendes rotes Tuch (Feldzeichen). t = null → fester Kern, je Seite 1 Pixel schmaler. */
function haengetuch(c, x, y, b, h, t, opt = {}) {
  const { emblem = null, ex = 0, ey = 0 } = opt;
  for (let r = 0; r < h; r++) {
    const tief = r / (h - 1);
    let dx = 0;
    if (t !== null && tief > 0.2) dx = Math.max(-1, Math.min(1, Math.round(Math.sin(t * 1.15 - r * 0.2) * tief * 1.35)));
    const x0 = t === null ? x + 1 : x + dx, b0 = t === null ? b - 2 : b, yy = y + r;
    if (r === h - 1) { re(c, x0, yy, b0, 1, 'k'); continue; }
    re(c, x0, yy, b0, 1, 'm'); re(c, x0 + 1, yy, 2, 1, 'M');
    if (r === h - 2) for (let i = 1; i < b0 - 1; i += 2) re(c, x0 + i, yy, 1, 1, 'a');
    if (r === h - 3) re(c, x0 + 1, yy, b0 - 2, 1, 'a');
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
const TUCH_BILDER = 24, TUCH_DAUER = 2 * Math.PI / 1.15;
function wehendesTuch(c, name, x, y, b, h, t, opt) {
  const bilder = bildfolge('f-tuch-' + name, TUCH_BILDER, b + 2, h, (cc, n) => haengetuch(cc, 1, 0, b, h, n / TUCH_BILDER * TUCH_DAUER, opt));
  c.drawImage(bilder[bildNr(t, TUCH_DAUER, TUCH_BILDER)], x - 1, y);
}

const FLAMMEN = [
  ['..o..', '..Q..', '.oQo.', '.QZQ.', 'oQZQo', 'oQZQo', '.oQo.'],
  ['.....', '.o...', '.oQ..', '.QQo.', 'oQZQ.', 'oQZQo', '.oQo.'],
  ['.....', '...o.', '..Qo.', '.oQQ.', '.QZQo', 'oQZQo', '.oQo.']
];
const FLAMME_KERN = ['.....', '.....', '..o..', '.oQo.', '.QZQ.', 'oQZQo', '.oQo.'];
const FLACKERN = [0, 1, 0, 2, 1, 0, 2, 1];
function flamme(c, x, y, t, phase = 0) {
  if (t === null) { spr(c, FLAMME_KERN, x, y); return; }
  spr(c, FLAMMEN[FLACKERN[Math.floor(t * 4 + phase) % FLACKERN.length]], x, y);
}
function laternenlicht(c, x, y, t) {
  const hell = Math.sin(t * 2.3) + Math.sin(t * 5.1) * 0.5 > 0.2;
  re(c, x, y, 3, 3, hell ? 'Z' : 'Q'); re(c, x + 1, y + 1, 1, 1, hell ? 'W' : 'Z'); re(c, x + 1, y, 1, 1, hell ? 'W' : 'Z');
}

/** Weißer Dampf: wenige helle Wölkchen steigen langsam auf und treiben nach rechts. menge = Zahl der Wölkchen. */
function dampf(c, x, y, t, menge = 3, hoch = 16, versatz = 0) {
  for (let i = 0; i < menge; i++) {
    const a = ((t * 0.16 + i / menge + versatz) % 1 + 1) % 1;
    if (a > 0.88) continue;
    const g = a < 0.25 ? 2 : 3;
    re(c, x - 1 + Math.round(a * a * 8), y - 2 - Math.round(a * hoch), g, a > 0.65 ? 2 : g, a < 0.5 ? 'W' : '0');
  }
}

/** Läuft ein Vergnügungsbau mit Verbrauch (Badehaus: Holz, Theater: Stoff)? Wie dorf/zufriedenheit.js: offen,
    besetzt, Ware im Lager, nicht beschädigt. */
function inBetrieb(geb, z, ware) {
  if (!geb || !z) return false;
  if (geb.status !== 'aktiv' && geb.status !== 'ausbau') return false;
  if (geb.an === false || geb.schaden > 0) return false;
  if (!(geb.arbeiter && geb.arbeiter.length > 0)) return false;
  return ((z.lager && z.lager[ware]) || 0) >= 1;
}

/* =====================================================================================
   3. Gebäude
   ===================================================================================== */

/* ---------- Stall (3 × 2) ----------
   Langer Bau mit Ziegeldach auf Pfeilern aus Stein, dazwischen vier Boxen mit halbhohen Türen. Aus drei Boxen schauen
   Pferde (Fuchs, Schimmel, Rappe), die dritte steht offen: Stroh, darüber Sattel und rote Decke der Reiter. Aus der
   Gaube im Dach quillt Heu. Links ein Heuhaufen mit Gabel, rechts die steinerne Tränke. Laterne am mittleren Pfeiler. */
const PFERD = [      // Kopf schaut nach links: f Fell, h hell (Licht), s Schatten, n Mähne, b Blesse, m Maul
  '.......kk.kk...', '......kfkkhk...', '......kfffnnk..', '.....kfffhnnnk.', '....kbffffhnnk.', '....kbxfffhnnnk',
  '...kbffffffnnnk', '..kbffffffhnnnk', '.kbffffffshnnnk', '.kffffkkfffhnnk', 'kmmffk.ksffhnnk', 'kmxmk..ksffhnnk', '.kkk...ksffhnnk'
];
const PFERDE = [
  { f: '8', h: 'H', s: 'n', n: 'N', b: 'W', m: 't' },            // Fuchs mit Blesse
  { f: 's', h: 'q', s: 'S', n: 'z', b: 'q', m: '1' },            // Schimmel
  null,
  { f: 'n', h: '8', s: 'N', n: 'x', b: 'n', m: 'N' }             // Rappe
];
const PFERD_LINKS = [false, true, null, true];                   // schaut nach links
const STALL_BOXEN = [7, 29, 51, 73];       // linke Kante der Boxöffnungen (je 16 breit)
const STALL_NICKT = 1;                     // diese Box: das Pferd senkt ab und zu den Kopf

function boxTuer(c, x, y, b, h) {
  kasten(c, x, y, b, h, 'b');
  for (let i = x + 1; i < x + b - 1; i += 4) { re(c, i, y + 3, 1, h - 4, 'B'); re(c, i + 1, y + 3, 1, h - 4, 'e'); }
  re(c, x + 1, y + 1, b - 2, 2, 'H'); re(c, x + 1, y + 2, b - 2, 1, 'e'); re(c, x + 1, y + 3, b - 2, 1, 'B');
  linie(c, x + 2, y + h - 3, x + b - 4, y + 5, 'n', 2);           // Querstrebe
  re(c, x + 1, y + 5, 3, 1, 'E'); re(c, x + 1, y + h - 3, 3, 1, 'E');   // Bänder
}

/** Steinpfeiler zwischen den Boxen: zwei, drei Quader, rechts im Licht. */
function stallPfeiler(c, x, y, h) {
  kasten(c, x, y, 8, h, 's');
  re(c, x + 1, y + 1, 1, h - 2, 'S'); re(c, x + 6, y + 1, 1, h - 2, 'q');
  for (let yy = y + 6, i = 0; yy < y + h - 2; yy += 6, i++) { re(c, x + 1, yy, 6, 1, 'S'); re(c, x + 2, yy + 1, 4, 1, 'q'); re(c, x + (i % 2 ? 3 : 5), yy + 1, 1, 5, 'S'); }
  re(c, x - 1, y + h - 5, 10, 5, 'k'); re(c, x, y + h - 4, 8, 3, 's'); re(c, x, y + h - 4, 8, 1, 'q'); re(c, x, y + h - 2, 8, 1, 'S');
}

/** Loses Heu in einem Haufen: zeilen = Breite je Zeile von oben, mx = Mitte. */
function heu(c, mx, y, zeilen, zf) {
  zeilen.forEach((b, j) => re(c, mx - (b >> 1) - 1, y + j, b + 2, 1, 'k'));
  re(c, mx - (zeilen[0] >> 1), y - 1, zeilen[0], 1, 'k');
  zeilen.forEach((b, j) => {
    const x0 = mx - (b >> 1);
    re(c, x0, y + j, b, 1, 'y');
    re(c, x0, y + j, Math.max(1, b >> 2), 1, 'Y'); re(c, x0 + b - Math.max(1, b >> 3), y + j, Math.max(1, b >> 3), 1, 'w');
    for (let i = 1; i < b - 1; i++) { const w = zf(); if (w < 0.16) re(c, x0 + i, y + j, 2, 1, 'Y'); else if (w < 0.28) re(c, x0 + i, y + j, 1, 1, 'w'); else if (w < 0.33) re(c, x0 + i, y + j, 1, 1, 'A'); }
  });
}

function stall(c, info) {
  const zf = info.zufall;
  /* Rückwand und Sturzbalken */
  re(c, 1, 30, 94, 34, 'k');
  /* Boxen */
  STALL_BOXEN.forEach((bx, i) => {
    re(c, bx, 35, 16, 28, 'x'); re(c, bx, 45, 16, 18, 'N'); raster(c, bx, 44, 16, 1, 'N');
    if (PFERDE[i]) {
      spr(c, PFERD, bx, 37, { ersetze: PFERDE[i], spiegeln: !PFERD_LINKS[i] });
      boxTuer(c, bx - 1, 50, 18, 14);
    } else {
      /* offene Box: Stroh am Boden, an der Rückwand Sattel auf roter Decke, die Tür ist nach rechts aufgeklappt */
      re(c, bx, 55, 16, 8, 'Y'); rauschen(c, bx, 55, 16, 8, 'yyw', 0.45, zf); re(c, bx, 54, 16, 1, 'A'); raster(c, bx, 53, 16, 1, 'A');
      re(c, bx + 2, 45, 12, 7, 'k'); re(c, bx + 3, 46, 10, 5, 'm'); re(c, bx + 3, 46, 1, 5, 'M'); re(c, bx + 3, 50, 10, 1, 'a');   // Decke
      re(c, bx + 4, 41, 8, 6, 'k'); re(c, bx + 3, 40, 3, 3, 'k'); re(c, bx + 10, 40, 3, 3, 'k');                                    // Sattel mit Hörnern
      re(c, bx + 5, 43, 6, 3, '8'); re(c, bx + 4, 41, 1, 2, '8'); re(c, bx + 11, 41, 1, 2, 'H'); re(c, bx + 5, 42, 6, 1, 'H');
    }
  });
  /* Balken über den Boxen, Pfeiler dazwischen */
  re(c, 1, 31, 94, 5, 'k'); re(c, 2, 32, 92, 3, 'b'); re(c, 2, 34, 92, 1, 'B'); re(c, 2, 33, 92, 1, 'e');
  for (const px1 of [0, 22, 44, 66, 88]) stallPfeiler(c, px1, 33, 31);
  /* Tür der offenen Box steht nach vorn */
  re(c, 64, 50, 5, 14, 'k'); re(c, 65, 51, 3, 12, 'b'); re(c, 65, 51, 3, 1, 'H'); re(c, 67, 52, 1, 11, 'e'); re(c, 65, 55, 3, 1, 'E');
  /* Laterne am mittleren Pfeiler */
  re(c, 47, 37, 2, 2, 'k'); spr(c, LATERNE, 46, 39);
  /* Ziegeldach, lang und niedrig */
  dach(c, -3, -12, 102, 44, zf, ZIEGEL, 14);
  moos(c, 6, 29, 34, zf, 4); moos(c, 62, 29, 28, zf, 3);
  /* Gaube: daraus quillt Heu */
  kasten(c, 36, 2, 24, 16, 'p'); re(c, 37, 3, 2, 14, 'P'); re(c, 58, 3, 1, 14, 'W');
  re(c, 39, 2, 18, 16, 'k'); re(c, 40, 3, 16, 14, 'x');
  heu(c, 48, 8, [6, 10, 13, 15, 16, 16, 17, 18, 18, 16, 11], zf);
  for (let i = 0; i < 15; i++) {                                                       // Giebel aus Ziegeln
    re(c, 33 + i, 3 - i, 30 - i * 2, 1, 'k');
    if (i > 0 && i < 14) { re(c, 33 + i, 3 - i, 1, 1, 'k'); re(c, 34 + i, 3 - i, 14 - i, 1, 'r'); re(c, 48, 3 - i, 14 - i, 1, 'o'); if (i % 3 === 1) { re(c, 34 + i, 3 - i, 14 - i, 1, 'R'); re(c, 48, 3 - i, 14 - i, 1, 'r'); } }
  }
  re(c, 41, -3, 14, 4, 'k'); re(c, 42, -2, 12, 2, 'b'); re(c, 42, -2, 12, 1, 'H');      // Kranbalken
  /* Heuhaufen mit Gabel links vorn */
  heu(c, 0, 52, [4, 6, 8, 9, 10, 10, 11, 11, 11, 11, 11], zf);
  re(c, -5, 62, 12, 1, 'A'); re(c, -5, 63, 12, 1, 'k');
  re(c, 5, 39, 3, 19, 'k'); re(c, 6, 40, 1, 17, 'H'); re(c, 2, 34, 9, 6, 'k'); for (const zx of [3, 6, 9]) re(c, zx, 35, 1, 4, 'i'); re(c, 3, 38, 7, 1, 'i');
  /* Tränke vorn rechts: Steintrog mit Wasser */
  kasten(c, 74, 55, 24, 9, 's'); re(c, 75, 56, 22, 1, 'W'); re(c, 76, 57, 20, 3, 'k'); re(c, 77, 58, 18, 2, 'c'); re(c, 77, 58, 18, 1, 'C');
  re(c, 82, 59, 4, 1, 'l'); re(c, 90, 58, 3, 1, 'l'); re(c, 75, 60, 22, 1, 'q'); re(c, 75, 62, 22, 1, 'S'); re(c, 82, 61, 1, 2, 'S'); re(c, 90, 61, 1, 2, 'S');
  grasbueschel(c, 28, 63); grasbueschel(c, 47, 63); grasbueschel(c, 71, 63);
}

function stallAnimation(c, geb, t) {
  laternenlicht(c, 47, 41, t + geb.id);
  /* ein Pferd senkt ab und zu den Kopf (1 Pixel), oben bleibt die dunkle Box; die Tür bleibt davor */
  if (Math.sin(t * 0.7 + geb.id) > 0.6) {
    const bx = STALL_BOXEN[STALL_NICKT];
    re(c, bx, 37, 16, 13, 'x'); re(c, bx, 45, 16, 5, 'N'); raster(c, bx, 44, 16, 1, 'N');
    spr(c, PFERD.slice(0, 12), bx, 38, { ersetze: PFERDE[STALL_NICKT], spiegeln: !PFERD_LINKS[STALL_NICKT] });
  }
}

/* ---------- Belagerungswerkstatt (3 × 3) ----------
   Hinten eine offene Halle aus schweren Balken mit Ziegeldach, innen Seile, Rad und Werkzeug. Vorn im Hof ein
   halb fertiges Katapult unter einem Kranbalken mit Flaschenzug, links ein Sägebock mit Stamm, Bretter, Späne. */
function werkstatt(c, info) {
  const zf = info.zufall;
  /* Hof: gestampfter Sand mit Spänen */
  re(c, 2, 64, 92, 32, 't'); rauschen(c, 2, 64, 92, 32, 'TpP', 0.08, zf); rauschen(c, 4, 70, 88, 24, 'Hw', 0.03, zf);
  re(c, 2, 64, 92, 2, 'T'); raster(c, 2, 66, 92, 1, 'T');
  /* Halle: Rückwand aus dunklen Brettern */
  re(c, 2, 34, 92, 32, 'k');
  re(c, 3, 35, 90, 30, 'B'); for (let xx = 5; xx < 92; xx += 5) re(c, xx, 35, 1, 30, 'N');
  re(c, 3, 35, 90, 6, 'N'); raster(c, 3, 41, 90, 2, 'N');
  /* großes Rad an der Rückwand */
  oval(c, 20, 52, 10, 10, 'k'); oval(c, 20, 52, 9, 9, 'n'); oval(c, 20, 52, 7, 7, 'B');
  re(c, 11, 51, 18, 2, 'n'); re(c, 19, 43, 2, 18, 'n'); linie(c, 14, 46, 26, 58, 'n'); linie(c, 14, 58, 26, 46, 'n');
  re(c, 18, 50, 4, 4, 'k'); re(c, 19, 51, 2, 2, 'E');
  /* Seilrollen und Werkzeug an der Wand */
  for (const [sx, sy] of [[38, 42], [46, 44]]) { oval(c, sx, sy, 4, 4, 'k'); oval(c, sx, sy, 3, 3, 't'); re(c, sx - 1, sy - 1, 2, 2, 'T'); }
  re(c, 52, 40, 1, 14, 't'); re(c, 54, 40, 1, 18, 't'); re(c, 53, 54, 3, 2, 'T');         // hängende Seile
  re(c, 72, 42, 12, 4, 'k'); re(c, 73, 43, 10, 2, 'I'); for (let i = 73; i < 83; i += 2) re(c, i, 45, 1, 1, 'I');   // Säge
  re(c, 70, 41, 3, 6, 'k'); re(c, 71, 42, 1, 4, 'b');
  re(c, 86, 40, 2, 12, 'b'); re(c, 84, 40, 5, 4, 'k'); re(c, 85, 41, 3, 2, 'I');           // Axt
  /* Balkenstapel in der Halle */
  for (let r = 0; r < 3; r++) { kasten(c, 58 + r * 2, 60 - r * 4, 28 - r * 4, 5, 'H'); re(c, 59 + r * 2, 61 - r * 4, 26 - r * 4, 1, 'w'); re(c, 58 + r * 2, 61 - r * 4, 1, 3, 'e'); }
  /* Pfosten aus schweren Balken */
  for (const px0 of [1, 31, 61, 90]) {
    re(c, px0, 36, 6, 30, 'k'); re(c, px0 + 1, 37, 4, 28, 'n'); re(c, px0 + 1, 37, 1, 28, 'N'); re(c, px0 + 4, 37, 1, 28, 'b');
    re(c, px0 - 1, 63, 8, 3, 'k'); re(c, px0, 63, 6, 2, 's');                               // Steinfuß
    if (px0 > 1) linie(c, px0 - 1, 41, px0 - 6, 37, 'n', 2);                                // Kopfbänder
    if (px0 < 90) linie(c, px0 + 6, 41, px0 + 11, 37, 'n', 2);
  }
  /* Dach der Halle, davor der Rähm */
  dach(c, -3, -20, 102, 52, zf, ZIEGEL, 17);
  moos(c, 4, 28, 30, zf, 3);
  re(c, -1, 31, 98, 7, 'k'); re(c, 0, 32, 96, 4, 'n'); re(c, 0, 32, 96, 1, 'b'); re(c, 0, 35, 96, 1, 'N');
  for (let xx = 4; xx < 94; xx += 10) re(c, xx, 33, 2, 2, 'B');                            // Holznägel
  /* Kran am rechten Rand des Hofs: Mast, Ausleger über das Katapult, Rolle und Seil mit Haken */
  re(c, 87, 18, 6, 58, 'k'); re(c, 88, 19, 4, 56, 'n'); re(c, 91, 19, 1, 56, 'b');          // Mast
  re(c, 85, 74, 10, 4, 'k'); re(c, 86, 75, 8, 2, 's');
  re(c, 50, 16, 45, 6, 'k'); re(c, 51, 17, 43, 3, 'H'); re(c, 51, 20, 43, 1, 'e'); re(c, 51, 17, 1, 4, 'k');   // Ausleger
  linie(c, 87, 34, 77, 21, 'n', 2);                                                        // Strebe
  oval(c, 70, 24, 3, 3, 'k'); re(c, 69, 23, 2, 2, 'E');                                   // Rolle
  re(c, 71, 26, 1, 24, 't'); re(c, 69, 50, 5, 2, 'k'); re(c, 70, 52, 2, 3, 'E');           // Seil mit Haken
  /* Katapult im Hof, halb fertig: Gestell, ein Rad (das zweite fehlt noch), Wurfarm schräg mit Löffel */
  kasten(c, 30, 84, 46, 6, 'H'); re(c, 31, 85, 44, 1, 'w'); re(c, 31, 88, 44, 1, 'e');   // Längsbalken
  for (const bx of [40, 56]) { kasten(c, bx, 62, 5, 24, 'b'); re(c, bx + 1, 63, 1, 22, 'H'); }   // Ständer
  kasten(c, 37, 61, 26, 5, 'b'); re(c, 38, 62, 24, 1, 'H');                                // Querholz (Anschlag)
  linie(c, 38, 82, 68, 58, 'k', 3); linie(c, 39, 82, 68, 59, 'n', 2); linie(c, 40, 81, 68, 59, 'b', 1);   // Wurfarm
  kasten(c, 66, 53, 10, 7, 'B'); re(c, 67, 54, 8, 2, 'n');                                // Löffel
  oval(c, 33, 89, 6, 6, 'k'); oval(c, 33, 89, 5, 5, 'b'); oval(c, 33, 89, 2, 2, 'B'); re(c, 32, 88, 2, 2, 'k');   // Rad
  kasten(c, 45, 76, 9, 8, 't'); re(c, 46, 77, 7, 2, 'T'); re(c, 47, 80, 5, 3, 'T');       // Spannseil, aufgewickelt
  re(c, 70, 86, 1, 8, 'k'); re(c, 74, 86, 1, 8, 'k');                                      // Stützen am hinteren Ende
  /* Sägebock mit Stamm, die Säge steckt drin */
  linie(c, 5, 93, 10, 81, 'k', 2); linie(c, 10, 93, 5, 81, 'k', 2); linie(c, 17, 93, 22, 81, 'k', 2); linie(c, 22, 93, 17, 81, 'k', 2);
  kasten(c, 2, 76, 25, 6, 'e'); re(c, 3, 77, 23, 1, 'H'); re(c, 3, 80, 23, 1, 'b');
  kasten(c, 1, 75, 6, 8, 'H'); re(c, 2, 76, 4, 6, 'w'); re(c, 3, 78, 2, 2, 'y');           // Stirnseite mit Jahresringen
  re(c, 15, 66, 1, 11, 'k'); re(c, 16, 66, 6, 6, 'k'); re(c, 16, 67, 5, 4, 'i');           // Säge
  /* Bretter und Späne vorn rechts */
  for (let r = 0; r < 3; r++) kasten(c, 78 - r, 84 + r * 4, 14, 4, r % 2 ? 'e' : 'H');
  re(c, 28, 94, 2, 1, 'H'); re(c, 26, 93, 1, 1, 'w'); re(c, 60, 93, 2, 1, 'H'); re(c, 64, 94, 2, 1, 'w');
  grasbueschel(c, 4, 95); grasbueschel(c, 94, 95);
}

/* ---------- Badehaus (3 × 3) ----------
   Heller Travertin, Ziegeldach, darüber eine flache Kuppel mit Lichtöffnung. Eingang mit zwei Säulen, Bogenfenster.
   Hinten rechts der Kamin der Heizung. Vorn ein gepflasterter Hof mit kleinem Becken. Dampf nur, wenn es heizt. */
const BAD_KAMIN = { x: 84, y: -12 };

function bogenfenster(c, x, y, b, h, gitter = true) {
  const r = Math.floor(b / 2);
  re(c, x, y + r, b, h - r, 'k'); oval(c, x + r, y + r, r, r, 'k', -1);
  re(c, x + 1, y + r, b - 2, h - r - 1, 'x'); oval(c, x + r, y + r, r - 1, r - 1, 'x', -1);
  re(c, x + 1, y + h - 5, b - 2, 4, 'N');
  if (gitter) { re(c, x + r, y + 2, 1, h - 3, 'E'); re(c, x + 1, y + r + 3, b - 2, 1, 'E'); }
  re(c, x - 1, y + h - 1, b + 2, 2, 'k'); re(c, x, y + h - 1, b, 1, 'W');
}

function badehaus(c, info) {
  const zf = info.zufall;
  /* Hof: helle Steinplatten */
  re(c, 2, 70, 92, 26, 'q'); rauschen(c, 2, 70, 92, 26, '4s', 0.05, zf);
  for (let yy = 74; yy < 96; yy += 6) re(c, 2, yy, 92, 1, 's');
  for (let r = 0, yy = 70; yy < 96; yy += 6, r++) for (let xx = 2 + (r % 2) * 6; xx < 94; xx += 12) re(c, xx, yy, 1, 6, 's');
  re(c, 2, 70, 92, 2, '5'); raster(c, 2, 72, 92, 1, '5');                                  // Schatten der Wand
  /* Becken mit Steinrand */
  kasten(c, 26, 76, 44, 17, 'q'); re(c, 27, 77, 42, 1, 'W');
  re(c, 29, 79, 38, 12, 'k'); re(c, 30, 80, 36, 10, 'c'); re(c, 30, 80, 36, 2, 'C'); re(c, 30, 80, 2, 10, 'C');
  for (const [wx, wy, wb] of [[38, 84, 4], [52, 86, 3], [58, 83, 2], [44, 88, 3]]) re(c, wx, wy, wb, 1, 'l');
  re(c, 27, 91, 42, 1, 's');
  /* zwei Lorbeerkübel an den Ecken des Beckens, zwei Bänke */
  spr(c, LORBEER, 12, 78); spr(c, LORBEER, 76, 78);
  for (const bx of [6, 74]) { re(c, bx, 92, 16, 3, 'k'); re(c, bx + 1, 92, 14, 1, 'q'); re(c, bx + 2, 95, 2, 1, 'k'); re(c, bx + 12, 95, 2, 1, 'k'); }
  /* Wand aus Travertin */
  kasten(c, 2, 28, 92, 44, 'q');
  quader(c, 3, 29, 90, 42, zf, TRAVERTIN, 6, 14);
  re(c, 3, 29, 90, 4, 's'); raster(c, 3, 33, 90, 1, 's'); re(c, 3, 29, 2, 42, 's'); re(c, 92, 33, 1, 37, 'W');
  re(c, 3, 66, 90, 5, 's'); re(c, 3, 66, 90, 1, 'S'); re(c, 3, 70, 90, 1, 'S');           // Sockel
  /* Bogenfenster */
  bogenfenster(c, 9, 40, 12, 20); bogenfenster(c, 75, 40, 12, 20);
  bogenfenster(c, 24, 46, 8, 14, false); bogenfenster(c, 64, 46, 8, 14, false);
  /* Dach */
  dach(c, -2, -14, 100, 44, zf, ZIEGEL, 12);
  /* Eingang: Säulenvorbau mit kleinem Giebel (vor der Traufe), Tür mit Vorhang */
  re(c, 38, 44, 20, 28, 'k'); re(c, 39, 45, 18, 27, 'x'); re(c, 39, 45, 18, 9, 'u'); re(c, 39, 45, 2, 9, 'U');
  for (let i = 41; i < 57; i += 3) re(c, i, 54, 1, 1, 'U');
  re(c, 39, 54, 18, 1, 'a');
  for (const sx of [33, 59]) saeule(c, sx, 40, 32, 4, SAEULE_MARMOR);
  re(c, 30, 36, 36, 6, 'k'); re(c, 31, 37, 34, 2, 'W'); re(c, 31, 39, 34, 2, '4');
  for (let yy = 27, hb = 2; yy < 36; yy++, hb += 2) re(c, 48 - hb, yy, hb * 2, 1, 'k');
  for (let yy = 28, hb = 1; yy < 36; yy++, hb += 2) re(c, 48 - hb, yy, hb * 2, 1, yy < 30 ? 'W' : '4');
  re(c, 46, 31, 4, 3, 'a'); re(c, 47, 32, 2, 1, 'A');                                     // goldene Muschel im Giebel
  re(c, 34, 70, 28, 3, 'k'); re(c, 35, 70, 26, 1, 'W'); re(c, 35, 71, 26, 1, '4');       // Stufe
  /* Kuppel: niedrige Trommel mit kleinen Bogenfenstern, darüber die flache Kuppel mit Rippen und Lichtöffnung */
  oval(c, 48, 18, 25, 6, 'k', 1); re(c, 23, 8, 50, 10, 'k');
  oval(c, 48, 18, 24, 5, 'q', 1); re(c, 24, 8, 48, 10, 'q');
  re(c, 24, 8, 4, 14, 's'); re(c, 69, 8, 3, 13, 'W'); re(c, 24, 8, 48, 1, 'S');
  for (const fx of [31, 39, 47, 55, 63]) { re(c, fx, 11, 3, 6, 'k'); re(c, fx + 1, 12, 1, 5, 'x'); re(c, fx, 17, 3, 1, 'W'); }
  oval(c, 48, 8, 25, 14, 'k', -1);
  oval(c, 48, 8, 24, 13, '4', -1);
  for (let dy = -13; dy < 0; dy++) {                                                       // Schattenseite links, Licht rechts
    const hb = ovalBreite(24, 13, dy);
    re(c, 48 - hb, 8 + dy, Math.max(1, Math.round(hb * 0.4)), 1, '5');
    re(c, 48 + hb - Math.max(1, Math.round(hb * 0.22)), 8 + dy, Math.max(1, Math.round(hb * 0.22)), 1, 'W');
  }
  for (const f of [-0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8]) {                              // Rippen aus Blei
    for (let dy = -11; dy < 0; dy++) re(c, 48 + Math.round(ovalBreite(24, 13, dy) * f), 8 + dy, 1, 1, f < 0 ? 'S' : '5');
  }
  re(c, 24, 7, 48, 1, 'S');
  oval(c, 48, -3, 6, 3, 'k'); oval(c, 48, -3, 5, 2, 'x'); re(c, 45, -5, 6, 1, 'S');      // Lichtöffnung
  /* Kamin der Heizung */
  kasten(c, BAD_KAMIN.x - 4, BAD_KAMIN.y, 9, 16, 'r'); re(c, BAD_KAMIN.x - 3, BAD_KAMIN.y + 1, 7, 2, 'o');
  for (let yy = BAD_KAMIN.y + 4; yy < BAD_KAMIN.y + 15; yy += 3) re(c, BAD_KAMIN.x - 3, yy, 7, 1, 'R');
  re(c, BAD_KAMIN.x - 5, BAD_KAMIN.y - 1, 11, 3, 'k'); re(c, BAD_KAMIN.x - 2, BAD_KAMIN.y, 5, 1, 'x');
}

function badehausAnimation(c, geb, t, z) {
  /* Wasser glitzert immer ein wenig */
  const n = Math.floor(t * 1.3 + geb.id) % 4;
  re(c, [34, 48, 60, 40][n], [82, 87, 85, 89][n], 2, 1, 'W');
  if (!inBetrieb(geb, z, 'holz')) return;
  dampf(c, BAD_KAMIN.x, BAD_KAMIN.y, t, 3, 16, geb.id * 0.37);
  dampf(c, 40, 80, t * 0.7, 2, 8, 0.3);
  dampf(c, 58, 82, t * 0.7, 2, 8, 0.8);
}

/* ---------- Theater (4 × 3) ----------
   Der Blick geht über die Sitzreihen auf die Bühne: vorn die gebogene Außenwand mit zwei Reihen Bögen, darüber die
   steinernen Ränge, die zur halbrunden Fläche vor der Bühne abfallen. Hinten die hohe Bühnenwand mit Säulen und drei
   Türen, davor die Holzbühne. Wenn gespielt wird (Stoff im Lager), sitzen Zuschauer auf den Rängen. */
const TH = { mx: 64, my: 40, rxa: 63, rya: 55, rxi: 20, ryi: 17, hoch: 24, reihen: 7 };

function reiheMasse(i) {
  const a = i / TH.reihen;
  return { rx: Math.round(TH.rxi + (TH.rxa - TH.rxi) * a), ry: Math.round(TH.ryi + (TH.rya - TH.ryi) * a), h: Math.round(TH.hoch * (i + 1) / TH.reihen) };
}
function halbOval(rx, ry, dx) { return Math.abs(dx) >= rx ? -1 : ry * Math.sqrt(1 - (dx / rx) * (dx / rx)); }

const ZUSCHAUER = [[1, -0.5], [1, 0.3], [2, -0.75], [2, 0.1], [2, 0.6], [3, -0.35], [3, 0.45], [4, -0.6], [4, 0], [4, 0.8],
  [5, -0.2], [5, 0.35], [6, -0.7], [6, 0.65]];
const KLEIDER = ['m', 'u', 't', '7', 'W', '6', 'T', 'M'];

function theater(c, info) {
  const zf = info.zufall, voll = info.variante === 'v';
  const { mx, my } = TH;
  /* Bühnenwand: Front y 28, 46 hoch, oben ein schmales Ziegeldach */
  const wy = 28, wh = 46, wo = wy - wh;
  kasten(c, 8, wo - 8, 112, 10, 'r'); re(c, 9, wo - 7, 110, 2, 'o'); for (let xx = 12; xx < 118; xx += 6) re(c, xx, wo - 5, 1, 4, 'R');
  re(c, 9, wo - 2, 110, 1, 'R');
  kasten(c, 8, wo, 112, wh, 'q');
  quader(c, 9, wo + 1, 110, wh - 2, zf, TRAVERTIN, 6, 12);
  re(c, 9, wo + 1, 110, 3, 's'); re(c, 9, wo + 1, 2, wh - 2, 's'); re(c, 118, wo + 4, 1, wh - 6, 'W');
  /* zwei Säulenreihen übereinander, drei Türen, Nischen mit Statuen */
  for (const [ty, th] of [[wo + 4, 20], [wo + 24, 22]]) {
    re(c, 9, ty - 1, 110, 2, 'k'); re(c, 9, ty, 110, 1, 'W');
    for (let sx = 14; sx < 118; sx += 13) saeule(c, sx, ty + 1, th - 1, 4, SAEULE_MARMOR, ty > wo + 10);
  }
  for (const [tx, tb] of [[56, 16], [26, 10], [92, 10]]) {
    re(c, tx, wy - 20, tb, 20, 'k'); re(c, tx + 1, wy - 19, tb - 2, 19, 'x');
    re(c, tx + 1, wy - 19, tb - 2, 6, tx === 56 ? 'm' : 'u'); re(c, tx + 1, wy - 19, 2, 6, tx === 56 ? 'M' : 'U'); re(c, tx + 1, wy - 14, tb - 2, 1, 'a');
  }
  for (const nx of [33, 81]) {                                                             // Nischen mit kleinen Statuen
    re(c, nx, wo + 8, 12, 14, 'k'); re(c, nx + 1, wo + 9, 10, 13, '5');
    re(c, nx + 4, wo + 10, 4, 4, 'W'); re(c, nx + 3, wo + 14, 6, 7, '4'); re(c, nx + 3, wo + 14, 2, 7, '5'); re(c, nx + 2, wo + 21, 8, 1, 'W');
  }
  re(c, 60, wo + 6, 8, 6, 'k'); re(c, 61, wo + 7, 6, 4, 'a'); re(c, 62, wo + 8, 1, 1, 'k'); re(c, 65, wo + 8, 1, 1, 'k'); re(c, 62, wo + 10, 4, 1, 'A');   // Maske
  /* Bühne aus Brettern, Vorderseite aus Stein */
  kasten(c, 4, 22, 120, 10, 'b'); for (let xx = 8; xx < 122; xx += 7) re(c, xx, 23, 1, 8, 'B'); re(c, 5, 23, 118, 1, 'H');
  kasten(c, 4, 31, 120, 7, 's'); re(c, 5, 32, 118, 1, 'q');
  for (let xx = 10; xx < 120; xx += 14) { re(c, xx, 33, 6, 4, 'k'); re(c, xx + 1, 34, 4, 3, '5'); }
  /* Fackelschalen an den Bühnenenden */
  for (const sx of [5, 114]) { spr(c, SCHALE, sx, 20); flamme(c, sx + 2, 14, null); }
  /* Platz vor der Bühne (Orchestra) */
  oval(c, mx, my, TH.rxi, TH.ryi, 'k', 1); re(c, mx - TH.rxi, 38, TH.rxi * 2, 2, 'k');
  oval(c, mx, my, TH.rxi - 1, TH.ryi - 1, '4', 1); re(c, mx - TH.rxi + 1, 38, TH.rxi * 2 - 2, 2, '4');
  oval(c, mx, my, 9, 7, 'q', 1); re(c, mx - 9, 38, 18, 2, 'q');
  /* Ränge: je Reihe eine Stufe, von innen nach außen höher; die Trittflächen sieht man, die Kanten werfen Schatten */
  for (let x = 0; x < 128; x++) {
    const dx = x + 0.5 - mx;
    for (let i = 0; i < TH.reihen; i++) {
      const innen = reiheMasse(i), aussen = reiheMasse(i + 1);
      const ya = halbOval(aussen.rx, aussen.ry, dx);
      if (ya < 0) continue;
      const yi = Math.max(0, halbOval(innen.rx, innen.ry, dx));
      const y0 = Math.round(my + yi) - innen.h, y1 = Math.round(my + ya) - innen.h;
      re(c, x, y0, 1, y1 - y0, i % 2 ? 'q' : '4');
      re(c, x, y0, 1, 1, 'S');                                                             // Schattenkante der Stufe
      if (i === 0) re(c, x, y0, 1, 1, 'k');
      if ((x + i * 3) % 23 === 0 && y1 - y0 > 2) re(c, x, y0 + 1, 1, y1 - y0 - 1, 's');   // Treppengänge
    }
  }
  /* Außenwand: zwei Reihen Bögen, oben ein heller Abschluss */
  const ra = reiheMasse(TH.reihen - 1), aussen = { rx: TH.rxa, ry: TH.rya };
  for (let x = 0; x < 128; x++) {
    const dx = x + 0.5 - mx, ya = halbOval(aussen.rx, aussen.ry, dx);
    if (ya < 0) continue;
    const fuss = Math.min(95, Math.round(my + ya)), oben = fuss - ra.h;
    re(c, x, oben, 1, fuss - oben, 's');
    re(c, x, oben, 1, 2, 'W'); re(c, x, oben + 2, 1, 1, 'k');
    const bogen = Math.floor((x + 3) / 9), imBogen = (x + 3) % 9;
    if (imBogen >= 2 && imBogen <= 6) {
      const rund = imBogen === 2 || imBogen === 6 ? 1 : 0;
      re(c, x, oben + 5 + rund, 1, 7 - rund, 'x');                                         // obere Bögen
      re(c, x, oben + 15 + rund, 1, fuss - oben - 16 - rund, bogen % 2 ? 'x' : 'N');      // untere Bögen
    } else {
      re(c, x, oben + 13, 1, 1, 'q');
      if (imBogen === 0) re(c, x, oben + 3, 1, fuss - oben - 3, 'S');
    }
    re(c, x, fuss - 1, 1, 1, 'k');
  }
  /* Enden der Außenwand mit Umriss */
  for (const sx of [0, 127]) re(c, sx, my - ra.h - 1, 1, ra.h + 3, 'k');
  /* Zuschauer: wenige Punkte auf den Rängen (nur wenn gespielt wird) */
  if (voll) ZUSCHAUER.forEach(([i, f], n) => {
    const m = reiheMasse(i), m2 = reiheMasse(i + 1);
    const rx = (m.rx + m2.rx) / 2, ry = (m.ry + m2.ry) / 2;
    const w = f * Math.PI / 2, x = Math.round(mx + Math.sin(w) * rx), y = Math.round(my + Math.cos(w) * ry) - m.h;
    re(c, x - 1, y - 4, 3, 5, 'k'); re(c, x, y - 3, 1, 1, n % 3 ? 'f' : 'F'); re(c, x, y - 2, 1, 2, KLEIDER[n % KLEIDER.length]);
  });
}

function theaterVariante(geb, z) { return inBetrieb(geb, z, 'stoff') ? 'v' : ''; }

function theaterAnimation(c, geb, t, z) {
  flamme(c, 7, 14, t, 0); flamme(c, 116, 14, t, 3);
  if (!inBetrieb(geb, z, 'stoff')) return;
  /* ein Schauspieler mit goldener Maske geht langsam über die Bühne */
  const x = 64 + Math.round(Math.sin(t * 0.35 + geb.id) * 30);
  re(c, x - 2, 13, 5, 10, 'k'); re(c, x - 1, 14, 3, 3, 'a'); re(c, x - 1, 17, 3, 5, 'W'); re(c, x - 1, 17, 1, 5, '4');
}

/* ---------- Triumphbogen (3 × 2, begehbar) ----------
   Der Bogen steht vorn auf der Grundfläche (Vorderseite auf der Unterkante, 22 tief), dahinter bleibt alles frei:
   So verdeckt das Bild nur, was wirklich hinter dem Bogen ist. Der Durchgang ist im Bild durchsichtig – wer
   hindurchgeht, wird vorher gezeichnet (kleineres y) und ist im Durchgang zu sehen, von Pfeilern und Attika verdeckt.
   Weißer Marmor, Säulen mit goldenen Kapitellen, Reliefs, oben eine vergoldete Quadriga und zwei Feldzeichen. */
const TB = { tief: 42, hoch: 78, ox: 32, ob: 32, oo: 18, sp: 34 };   // Vorderseite von y = 64 - hoch bis 64; Durchgang x 32…64, Scheitel y 18, Kämpfer y 34
const TB_TUCH = { emblem: RING, ex: 2, ey: 3 };
const TB_FELDZEICHEN = [6, 82];        // linke Kante der beiden Tücher

const RELIEF = [     // Zug von Kriegern mit Schilden und Lanzen, erhaben auf dem Marmor
  '.5...5...5...5...5..',
  '.S5..S5..S5..S5..S5.',
  'S55.S55.S55.S55.S55.',
  'mS5.mS5.mS5.mS5.mS5.',
  '.55..55..55..55..55.',
  '.5.5.5.5.5.5.5.5.5.5'
];
const VIKTORIA = ['...aa..', '..aaw..', 'aa.aa..', '.aaaaa.', '..aAaa.', '..aaa.a', '.aaAa..'];

function triumphbogen(c, info) {
  const zf = info.zufall, H = TB.hoch, oben = 64 - H, t0 = TB.tief - H;
  /* Deckfläche (von oben): Marmorplatten */
  re(c, 2, t0, 92, oben - t0 + 1, 'k'); re(c, 3, t0 + 1, 90, oben - t0 - 1, '4');
  for (let yy = t0 + 6; yy < oben; yy += 6) re(c, 3, yy, 90, 1, '5');
  for (let xx = 14; xx < 92; xx += 16) re(c, xx, t0 + 1, 1, oben - t0 - 1, '5');
  re(c, 92, t0 + 1, 1, oben - t0 - 1, 'W');
  /* Sockel der Quadriga */
  kasten(c, 30, t0 + 4, 36, 14, 'W'); re(c, 31, t0 + 5, 34, 2, 'W'); re(c, 31, t0 + 7, 34, 10, '4'); re(c, 31, t0 + 7, 3, 10, '5');
  re(c, 29, t0 + 3, 38, 3, 'k'); re(c, 30, t0 + 4, 36, 1, 'W');
  quadriga(c, 33, t0 - 16);
  /* Vorderseite: Marmor in großen Lagen */
  kasten(c, 2, oben, 92, H, '4');
  quader(c, 3, oben + 1, 90, H - 2, zf, MARMOR, 8, 16);
  re(c, 3, oben + 1, 2, H - 2, '5'); re(c, 92, oben + 1, 1, H - 2, 'W');
  /* Attika mit Inschriftfeld (goldene Zeichen-Reihen ohne Schrift) */
  re(c, 3, oben + 1, 90, 14, 'W'); re(c, 3, oben + 1, 90, 1, '4');
  kasten(c, 18, oben + 3, 60, 10, '4', '5'); re(c, 19, oben + 4, 58, 1, '5');
  for (const zy of [oben + 6, oben + 9]) for (let xx = 22; xx < 74; xx += 3) if (wuerfel(xx, zy) > 0.2) re(c, xx, zy, 2, 2, 'A');
  for (const zy of [oben + 6, oben + 9]) for (let xx = 22; xx < 74; xx += 3) if (wuerfel(xx, zy) > 0.2) re(c, xx, zy, 1, 1, 'a');
  /* Hauptgesims unter der Attika */
  re(c, 1, oben + 15, 94, 6, 'k'); re(c, 2, oben + 16, 92, 2, 'W'); re(c, 2, oben + 18, 92, 2, '5');
  for (let xx = 3; xx < 93; xx += 3) re(c, xx, oben + 18, 2, 1, 'W');                      // Zahnschnitt
  /* Säulen vor den Pfeilern, goldene Kapitelle */
  for (const sx of [5, 23, 68, 86]) saeule(c, sx, oben + 21, 64 - 12 - (oben + 21), 6, SAEULE_MARMOR, true);
  /* Reliefs zwischen den Säulen und runde Medaillons darüber */
  for (const fx of [12, 75]) {
    kasten(c, fx, 26, 10, 22, '5'); re(c, fx + 1, 27, 8, 20, 'W');
    for (let r = 0; r < 3; r++) spr(c, RELIEF.map(z => z.slice(0, 8)), fx + 1, 28 + r * 6 + 1);
    oval(c, fx + 5, 18, 5, 5, 'k'); oval(c, fx + 5, 18, 4, 4, 'a'); oval(c, fx + 5, 18, 3, 3, '4'); re(c, fx + 4, 16, 2, 3, '5'); re(c, fx + 4, 15, 2, 1, 'W');
  }
  /* breites Relief über dem Durchgang */
  kasten(c, 30, 4, 36, 9, '5'); re(c, 31, 5, 34, 7, 'W');
  spr(c, RELIEF.slice(0, 6), 31, 6, {}); spr(c, RELIEF.map(z => z.slice(0, 14)), 51, 6);
  /* Sockel unten */
  re(c, 2, 52, 30, 12, 'k'); re(c, 64, 52, 30, 12, 'k');
  for (const sx of [3, 65]) { re(c, sx, 53, 28, 10, '4'); re(c, sx, 53, 28, 1, 'W'); re(c, sx, 55, 28, 1, '5'); re(c, sx, 62, 28, 1, '5'); re(c, sx, 53, 2, 10, '5'); }
  for (const sx of [12, 73]) { kasten(c, sx, 56, 12, 5, '4', '5'); re(c, sx + 2, 58, 8, 1, 'a'); }
  /* Durchgang: Bogensteine, Schlussstein, Siegesgöttinnen in den Zwickeln */
  const { ox, ob, oo, sp } = TB, r = ob / 2;
  for (let x = ox - 2; x < ox + ob + 2; x++) {                                             // Archivolte (heller Rand)
    const dx = x + 0.5 - (ox + r), w = Math.abs(dx) < r + 2 ? Math.sqrt((r + 2) * (r + 2) - dx * dx) : 0;
    re(c, x, Math.round(sp - w), 1, 3, 'W');
  }
  for (let x = ox; x < ox + ob; x++) {                                                     // Öffnung durchsichtig
    const dx = x + 0.5 - (ox + r), w = Math.sqrt(Math.max(0, r * r - dx * dx));
    const top = Math.round(sp - w);
    c.clearRect(x, top, 1, 64 - top);
    re(c, x, top - 1, 1, 1, 'k');
    for (let y = top; y < top + 5; y++) if ((x + y) % 2 === 0 || y < top + 2) re(c, x, y, 1, 1, 'x');   // Schatten im Gewölbe (gerastert)
  }
  re(c, ox - 1, sp, 1, 64 - sp, 'k'); re(c, ox + ob, sp, 1, 64 - sp, 'k');
  re(c, ox - 3, sp - 1, 3, 3, 'W'); re(c, ox + ob, sp - 1, 3, 3, 'W'); re(c, ox - 3, sp + 1, 3, 1, '5'); re(c, ox + ob, sp + 1, 3, 1, '5');   // Kämpfer
  re(c, ox + r - 3, oo - 4, 6, 6, 'k'); re(c, ox + r - 2, oo - 3, 4, 4, 'W'); re(c, ox + r - 2, oo, 4, 1, '4');    // Schlussstein
  spr(c, VIKTORIA, ox + 1, 15); spr(c, VIKTORIA, ox + ob - 8, 15, { spiegeln: true });
  /* Feldzeichen an den Ecken der Attika: Stange mit Adler und Tuch (Tuch als Kern) */
  for (const fx of TB_FELDZEICHEN) {
    const mx0 = fx + 4;
    re(c, mx0, oben - 16, 2, 20, 'k'); re(c, mx0, oben - 15, 1, 18, 'a');
    spr(c, ADLER_KLEIN, mx0 - 3, oben - 21);
    re(c, fx - 1, oben - 10, 11, 2, 'k'); re(c, fx, oben - 10, 9, 1, 'a');
    haengetuch(c, fx, oben - 8, 9, 12, null, TB_TUCH);
  }
  /* Fackelschalen vor den Pfeilern */
  for (const sx of [0, 87]) { spr(c, SCHALE, sx, 49); flamme(c, sx + 2, 43, null); }
}

/* Vergoldete Quadriga von der Seite: zwei Pferde im Sprung (hinten etwas versetzt), Wagen mit Rad, Lenker mit Kranz.
   x, y = Oberkante der Pferderücken links; unten steht das Rad bei y + 16. */
const PFERD_TEILE = [[6, 6, 13, 5], [4, 3, 4, 5], [0, 1, 6, 3], [5, 0, 1, 1], [6, 10, 2, 2], [4, 12, 2, 2], [2, 13, 2, 1],
  [16, 10, 2, 6], [18, 10, 2, 5], [19, 6, 2, 1], [20, 7, 2, 4]];
function pferdProfil(c, x, y, f, s) {
  for (const [a, b, w, h] of PFERD_TEILE) re(c, x + a - 1, y + b - 1, w + 2, h + 2, 'k');
  for (const [a, b, w, h] of PFERD_TEILE) re(c, x + a, y + b, w, h, f);
  re(c, x + 7, y + 10, 11, 1, s); re(c, x + 1, y + 1, 1, 1, 'k'); re(c, x + 3, y + 1, 1, 1, 'k');   // Bauch, Nüster, Auge
  re(c, x + 5, y + 3, 1, 4, s); re(c, x + 8, y + 6, 6, 1, 'w');                                    // Mähne, Glanz
}
function quadriga(c, x, y) {
  pferdProfil(c, x + 4, y - 2, 'A', 'Y');
  pferdProfil(c, x, y, 'a', 'A');
  re(c, x + 18, y + 7, 5, 1, 'k');                                                                 // Deichsel
  kasten(c, x + 21, y + 3, 9, 8, 'a'); re(c, x + 22, y + 4, 7, 1, 'w'); re(c, x + 22, y + 9, 7, 1, 'A');   // Wagenkasten
  oval(c, x + 26, y + 12, 5, 5, 'k'); oval(c, x + 26, y + 12, 4, 4, 'A'); oval(c, x + 26, y + 12, 2, 2, 'k'); re(c, x + 25, y + 11, 2, 2, 'a');   // Rad
  kasten(c, x + 23, y - 4, 5, 8, 'a'); re(c, x + 24, y - 3, 1, 6, 'A');                           // Lenker im Mantel
  kasten(c, x + 23, y - 8, 4, 4, 'a'); re(c, x + 25, y - 7, 1, 1, 'w');                           // Kopf
  re(c, x + 27, y - 12, 2, 9, 'k'); re(c, x + 28, y - 11, 1, 7, 'a');                             // erhobener Arm
  spr(c, ['.aaa.', 'a...a', 'a...a', '.aaa.'], x + 26, y - 16);                                    // Kranz
}

function wuerfel(x, y) { let h = Math.imul(x * 374761 + y * 668265 + 7, 0x27d4eb2d); h ^= h >>> 15; return ((h >>> 0) % 1000) / 1000; }

function triumphbogenAnimation(c, geb, t) {
  for (const [i, fx] of TB_FELDZEICHEN.entries()) wehendesTuch(c, 'triumph', fx, 64 - TB.hoch - 8, 9, 12, t + i * 1.7 + geb.id, TB_TUCH);
  flamme(c, 2, 43, t, 0); flamme(c, 89, 43, t, 3);
  /* ein Glanzpunkt wandert langsam über die Quadriga */
  const g = Math.floor(t * 0.8 + geb.id) % 6;
  re(c, 37 + g * 4, TB.tief - TB.hoch - 7, 1, 1, 'W');
}

/* ---------- Balliste (2 × 2) ----------
   Niedrige Bastion aus Quadern (24 hoch), oben das Geschütz von vorn: Spannrahmen mit zwei Seilbündeln, Arme nach
   hinten gebogen, Sehne gespannt, ein Bolzen liegt auf. Hinten rechts ein Korb mit Bolzen, hinten links ein Wimpel. */
const BA = { fy: 64, h: 24, ty: 20 };          // Vorderseite unten bei y 64, 24 hoch; Plattform von y 20 (Boden) an
const BA_FAHNE = { mx: 7, x: 9, y: -16 };

function balliste(c, info) {
  const zf = info.zufall, oben = BA.fy - BA.h, t0 = BA.ty - BA.h;
  /* Plattform von oben */
  kasten(c, 2, t0, 60, oben - t0 + 1, 's');
  re(c, 3, t0 + 1, 58, oben - t0 - 1, 'S');
  for (let yy = t0 + 2; yy < oben; yy += 7) for (let xx = 3 + ((yy >> 1) & 1) * 5; xx < 61; xx += 10) { const b = Math.min(9, 61 - xx); re(c, xx, yy, b, 6, 's'); re(c, xx, yy, b, 1, 'q'); }
  rauschen(c, 3, t0 + 1, 58, oben - t0 - 1, 'z5', 0.04, zf);
  /* hintere und seitliche Brüstung mit Zinnen */
  for (let xx = 2; xx < 62; xx += 10) { kasten(c, xx, t0 - 6, 7, 8, 's'); re(c, xx + 1, t0 - 5, 5, 2, 'q'); re(c, xx + 1, t0 - 3, 1, 4, 'S'); }
  for (const sx of [2, 57]) for (let yy = t0 + 6; yy < oben - 6; yy += 10) { kasten(c, sx, yy - 4, 5, 8, 's'); re(c, sx + 1, yy - 3, 3, 2, 'q'); }
  /* Bolzenkorb vorn rechts neben dem Geschütz */
  const ky = 22;
  for (const [bx, lang] of [[45, 9], [48, 12], [51, 8], [54, 11], [49, 10]]) {
    re(c, bx, ky + 2 - lang, 1, lang, 'b'); re(c, bx, ky + 2 - lang, 1, 2, 'm');
  }
  kasten(c, 43, ky, 14, 10, 'Y'); for (let yy = ky + 2; yy < ky + 9; yy += 2) re(c, 44, yy, 12, 1, 'A');
  for (let xx = 46; xx < 56; xx += 3) re(c, xx, ky + 1, 1, 8, 'y');
  /* Geschütz: Fuß, Spannrahmen, Seilbündel, Arme, Sehne, Bahn mit Bolzen */
  kasten(c, 27, t0 + 26, 10, 10, 'n'); re(c, 28, t0 + 27, 8, 2, 'b');                     // drehbarer Fuß
  kasten(c, 29, t0 + 4, 6, 34, 'b'); re(c, 30, t0 + 5, 1, 32, 'H'); re(c, 33, t0 + 5, 1, 32, 'B');   // Bahn
  kasten(c, 16, t0 + 10, 32, 8, 'n'); re(c, 17, t0 + 11, 30, 2, 'b'); re(c, 17, t0 + 16, 30, 1, 'N');   // Spannrahmen
  for (const sx of [19, 41]) {                                                             // Seilbündel
    kasten(c, sx, t0 + 6, 5, 16, 't'); re(c, sx + 1, t0 + 7, 1, 14, 'T'); for (let yy = t0 + 8; yy < t0 + 21; yy += 3) re(c, sx + 1, yy, 3, 1, 'T');
    re(c, sx - 1, t0 + 5, 7, 2, 'k'); re(c, sx, t0 + 5, 5, 1, 'E'); re(c, sx - 1, t0 + 21, 7, 2, 'k'); re(c, sx, t0 + 21, 5, 1, 'E');
  }
  linie(c, 19, t0 + 13, 6, t0 + 6, 'k', 3); linie(c, 19, t0 + 14, 7, t0 + 7, 'B', 1);     // Arme
  linie(c, 45, t0 + 13, 57, t0 + 6, 'k', 3); linie(c, 45, t0 + 14, 57, t0 + 7, 'e', 1);
  linie(c, 7, t0 + 7, 31, t0 + 26, 'W'); linie(c, 57, t0 + 7, 33, t0 + 26, 'W');            // Sehne
  re(c, 30, t0 + 24, 4, 4, 'k'); re(c, 31, t0 + 25, 2, 2, 'E');                           // Abzug
  re(c, 31, t0 + 2, 2, 24, 'k'); re(c, 31, t0 + 3, 1, 22, 'I');                           // Bolzen
  re(c, 30, t0 - 1, 4, 4, 'k'); re(c, 31, t0, 2, 2, 'i'); re(c, 31, t0 + 22, 2, 3, 'm');
  /* Vorderseite aus Quadern, vorn Zinnen, eine Schießscharte, ein Fackelhalter */
  kasten(c, 2, oben, 60, BA.h, 's');
  quader(c, 3, oben + 1, 58, BA.h - 2, zf, GRAU, 6, 12);
  re(c, 3, oben + 1, 58, 2, 'S'); re(c, 3, oben + 1, 2, BA.h - 2, 'S'); re(c, 60, oben + 3, 1, BA.h - 4, 'q');
  for (const zx of [2, 14, 44, 56]) { kasten(c, zx, oben - 6, 6, 8, 's'); re(c, zx + 1, oben - 5, 4, 2, 'q'); re(c, zx + 1, oben - 3, 1, 4, 'S'); }
  re(c, 30, oben + 6, 4, 10, 'k'); re(c, 31, oben + 7, 2, 8, 'x'); re(c, 30, oben + 16, 4, 1, 'q');
  re(c, 12, oben + 10, 4, 2, 'k'); re(c, 13, oben + 8, 2, 3, 'B');
  flamme(c, 12, oben + 2, null);
  re(c, 3, 59, 58, 4, 'S'); rauschen(c, 3, 59, 58, 4, 'zs', 0.2, zf); re(c, 3, 62, 58, 1, 'z');
  grasbueschel(c, 6, 63); grasbueschel(c, 54, 63);
  /* Wimpel hinten links (Kern) */
  re(c, BA_FAHNE.mx - 1, BA_FAHNE.y - 3, 3, t0 - BA_FAHNE.y + 3, 'k'); re(c, BA_FAHNE.mx, BA_FAHNE.y - 2, 1, t0 - BA_FAHNE.y + 1, 'b');
  re(c, BA_FAHNE.mx - 1, BA_FAHNE.y - 5, 3, 3, 'k'); re(c, BA_FAHNE.mx, BA_FAHNE.y - 4, 1, 1, 'a');
  fahne(c, BA_FAHNE.x, BA_FAHNE.y, 14, 8, null);
}

function ballisteAnimation(c, geb, t) {
  wehendeFahne(c, BA_FAHNE.x, BA_FAHNE.y, 14, 8, t + geb.id);
  flamme(c, 12, BA.fy - BA.h + 2, t, geb.id);
}

/* ---------- Fallen (1 × 1, flach) ----------
   Angespitzte Pfähle, schräg in einen kleinen Erdwall gesteckt, dazu Fußangeln im Gras. Drei Anordnungen, damit eine
   gezogene Linie nicht wie ein Stempel aussieht. */
const FUSSANGEL = ['.k.', 'kIk', '.k.'];
const FALLEN_ARTEN = [
  { pfaehle: [[6, 22], [13, 20], [20, 23]], angeln: [[24, 8], [5, 9], [15, 11], [27, 26]] },
  { pfaehle: [[4, 14], [12, 16], [22, 15]], angeln: [[8, 25], [18, 27], [27, 7], [3, 4]] },
  { pfaehle: [[9, 26], [17, 24], [24, 27]], angeln: [[4, 6], [14, 5], [24, 12], [6, 15]] }
];

function fallen(c, info) {
  const art = FALLEN_ARTEN[Number(String(info.variante || '').slice(1)) % 3 || 0] || FALLEN_ARTEN[0];
  for (const [ax, ay] of art.angeln) { spr(c, FUSSANGEL, ax - 1, ay - 1); re(c, ax, ay - 1, 1, 1, 'i'); }
  /* Erdwall */
  const [x0, y0] = art.pfaehle[0], x1 = art.pfaehle[2][0];
  re(c, x0 - 3, y0 + 1, x1 - x0 + 8, 4, 'k'); re(c, x0 - 2, y0 + 1, x1 - x0 + 6, 2, 'd'); re(c, x0 - 2, y0 + 3, x1 - x0 + 6, 1, 'D');
  re(c, x0, y0, x1 - x0 + 2, 1, 'e');
  /* Pfähle: schräg nach vorn rechts, Spitze hell */
  for (const [px0, py0] of art.pfaehle) {
    for (let i = 0; i < 9; i++) { re(c, px0 + (i >> 1) - 1, py0 - i - 1, 4, 1, 'k'); re(c, px0 + (i >> 1), py0 - i - 1, 2, 1, i > 5 ? 'H' : 'b'); }
    re(c, px0 + 4, py0 - 11, 2, 2, 'k'); re(c, px0 + 4, py0 - 10, 1, 1, 'w');
  }
  re(c, 0, 31, 1, 1, 'G'); re(c, 30, 2, 1, 2, 'G');
}

/* =====================================================================================
   Anmeldung
   ===================================================================================== */

registriereGebaeude('stall', {
  hoehe: 20, rand: 6,
  zeichne: stall,
  animation: stallAnimation,
  licht: [{ x: 48, y: 42, r: 9 }]
});

registriereGebaeude('werkstatt', {
  hoehe: 22, rand: 6,
  zeichne: werkstatt,
  licht: [{ x: 34, y: 46, r: 10 }, { x: 64, y: 46, r: 9 }]
});

registriereGebaeude('badehaus', {
  hoehe: 34, rand: 6,
  zeichne: badehaus,
  animation: badehausAnimation,
  licht: [{ x: 15, y: 52, r: 9 }, { x: 81, y: 52, r: 9 }, { x: 48, y: 58, r: 10 }]
});

registriereGebaeude('theater', {
  hoehe: 34, rand: 6,
  variante: theaterVariante,
  zeichne: theater,
  animation: theaterAnimation,
  licht: [{ x: 9, y: 18, r: 9 }, { x: 118, y: 18, r: 9 }, { x: 64, y: 10, r: 8 }]
});

registriereGebaeude('triumphbogen', {
  hoehe: 70, rand: 6,
  zeichne: triumphbogen,
  animation: triumphbogenAnimation,
  licht: [{ x: 4, y: 47, r: 9 }, { x: 91, y: 47, r: 9 }]
});

registriereGebaeude('balliste', {
  hoehe: 26, rand: 4,
  zeichne: balliste,
  animation: ballisteAnimation,
  licht: [{ x: 14, y: 46, r: 8 }]
});

registriereGebaeude('fallen', {
  hoehe: 6, rand: 2,
  variante(geb) { return 'a' + (((geb.x || 0) * 7 + (geb.y || 0) * 3) % 3); },
  zeichne: fallen
});
