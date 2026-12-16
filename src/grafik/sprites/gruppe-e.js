/* Sprite-Gruppe E: Betriebe ab Forum 4 (Weide, Gerberei, Weberei, Käserei, Garum-Siederei, Salbenküche, Münzprägerei).
   Anmelden wie in den anderen Gruppen über registriereGebaeude (register.js).

   Aufbau der Datei:
     1.–4. Bausteine  – wörtlich aus gruppe-c.js übernommen (Stand 15.12.2026: Helfer, Wände, Dächer, Türen, Dinge,
                        Rauch und Glut), damit die neuen Betriebe genau so aussehen wie die alten. Die Kopie steht hier,
                        weil gruppe-c.js nichts exportiert; wer die Bausteine später in ein gemeinsames Modul zieht,
                        kann diesen Teil hier ersetzen.
     5. Gebäude der Gruppe E – je Betrieb eine Zeichenfunktion, darunter gleich seine Anmeldung.

   Maße wie in Gruppe C: Ursprung (0,0) = linke obere Ecke der Grundfläche, die Vorderwand endet bei y = 64 (2 × 2)
   bzw. die Weide reicht bis y = 128 (4 × 4). Licht von oben rechts, nur ganze Pixel, nur Farben der Palette.

   Woran man die sechs Werkstätten erkennt (jede hat ihre eigene Form):
     Gerberei       Bretterschuppen mit Schindeldach, rechts ein hoher Rahmen mit aufgespannter Haut, davor zwei Gruben
                    (braune Lohe und weißer Kalk), ein Rührstock steckt in der Lohe
     Weberei        Ockerhaus mit Vordach auf zwei Pfosten, darunter der hohe Webstuhl mit rotem Tuch und Webgewichten,
                    rechts eine Leine mit gefärbten Tüchern, links Wollkörbe
     Käserei        kühler grauer Bruchsteinbau mit dunklem Ziegeldach und Lüftungsreiter, links ein Regal voller gelber
                    Käselaibe, rechts Milchkannen
     Garum-Siederei niedriger Schuppen mit Pultdach, davor ein sonniger Hof mit vier großen Tonbottichen, Amphoren an der
                    Wand, ein Korb mit Fisch
     Salbenküche    kleines helles Haus mit Säulen und Giebel über der Tür, rechts ein Bronzekessel über dem Feuer,
                    Fläschchen auf einer Bank, Körbe mit Blüten
     Münzprägerei   heller Quaderbau mit Eckpfeilern, Gittertür und vergitterten Fenstern, rote Tafel mit Goldmünze,
                    rechts Amboss mit Prägestock, links eine offene Truhe voller Münzen

   Bewegung nur, wenn der Betrieb läuft (betriebZustand(z, geb).laeuft): Rührstock und Blasen (Gerberei), Tücher im
   Wind und Schiffchen (Weberei), Rauch aus dem Kamin (Käserei), Blasen und Fliegen (Garum), Dampf und Feuer
   (Salbenküche), Hammer auf dem Prägestock (Münzprägerei). Die Tiere der Weide grasen immer. */

import { registriereGebaeude } from './register.js';
import { PAL } from '../palette.js';
import { px, spr, rauschen, raster, leinwand } from '../pixel.js';
import { betriebZustand } from '../../dorf/produktion.js';

/* =====================================================================================
   1. Helfer
   ===================================================================================== */

/** Gefülltes Rechteck in Palettenfarbe f; zeichnet nichts bei Breite oder Höhe ≤ 0. */
function re(c, x, y, b, h, f) { if (b > 0 && h > 0) px(c, x, y, b, h, f); }

/** Rechteck mit 1 Pixel Umriss. */
function kasten(c, x, y, b, h, f, um = 'k') { re(c, x, y, b, h, um); re(c, x + 1, y + 1, b - 2, h - 2, f); }

/** Zeichen-Karte zeichnen; ersetze = { alt: neu } färbt um, spiegeln = waagerecht gespiegelt. */
function ding(c, karte, x, y, ersetze, spiegeln) { spr(c, karte, x, y, { ersetze, spiegeln }); }

/** Ein „Blatt“ ist ein kleines Pixelfeld im Speicher. Man malt Formen hinein (auch runde und schräge),
    lässt Umriss und Lichtkanten setzen und stempelt es dann ins Bild. So bekommen Kuppeln, Fässer und
    Giebeldächer saubere Ränder. x0, y0 = linke obere Ecke im Bild, b × h = Größe. */
function blatt(x0, y0, b, h) {
  const d = new Array(b * h).fill(null);
  const drin = (x, y) => x >= x0 && y >= y0 && x < x0 + b && y < y0 + h;
  const hole = (x, y) => (drin(x, y) ? d[(y - y0) * b + (x - x0)] : null);
  const setze = (f, x, y) => { if (drin(x, y)) d[(y - y0) * b + (x - x0)] = f; };
  return {
    hole, setze,
    re(f, x, y, bb = 1, hh = 1) { for (let j = 0; j < hh; j++) for (let i = 0; i < bb; i++) setze(f, x + i, y + j); },
    /** Gefüllte Ellipse um (mx, my); bisY = nur Zeilen bis zu dieser (für Kuppeln und Halbkreise). */
    ellipse(f, mx, my, rx, ry, bisY = Infinity) {
      for (let y = Math.floor(my - ry); y <= Math.min(bisY, Math.ceil(my + ry)); y++) {
        for (let x = Math.floor(mx - rx); x <= Math.ceil(mx + rx); x++) {
          const dx = (x - mx) / rx, dy = (y - my) / ry;
          if (dx * dx + dy * dy <= 1) setze(f, x, y);
        }
      }
    },
    karte(karte, x, y, ersetze) {
      for (let j = 0; j < karte.length; j++) for (let i = 0; i < karte[j].length; i++) {
        let f = karte[j][i];
        if (f === '.' || f === ' ') continue;
        if (ersetze && ersetze[f]) f = ersetze[f];
        setze(f, x + i, y + j);
      }
    },
    /** Umriss (1 Pixel) um alles Gemalte. */
    umriss(f = 'k') {
      const neu = [];
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (hole(x, y) === null && (hole(x - 1, y) || hole(x + 1, y) || hole(x, y - 1) || hole(x, y + 1))) neu.push(x, y);
      }
      for (let i = 0; i < neu.length; i += 2) setze(f, neu[i], neu[i + 1]);
    },
    /** Licht von oben rechts: Pixel der Farbe „von“ am oberen/rechten Rand werden „hell“, am unteren/linken „dunkel“.
        breit = wie viele Pixel tief die Kante reicht. */
    kanten(von, hell, dunkel, breit = 1) {
      const alt = d.slice();
      const aussen = (x, y) => { const f = drin(x, y) ? alt[(y - y0) * b + (x - x0)] : null; return f === null || f === 'k'; };
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (alt[(y - y0) * b + (x - x0)] !== von) continue;
        let istHell = false, istDunkel = false;
        for (let n = 1; n <= breit; n++) {
          if (aussen(x, y - n) || aussen(x + n, y)) istHell = true;
          if (aussen(x, y + n) || aussen(x - n, y)) istDunkel = true;
        }
        if (hell && istHell) setze(hell, x, y);
        else if (dunkel && istDunkel) setze(dunkel, x, y);
      }
    },
    /** Jedes Pixel der Farbe „von“ besuchen: fn(x, y) gibt die neue Farbe zurück (oder nichts). */
    jedes(von, fn) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (d[(y - y0) * b + (x - x0)] !== von) continue;
        const f = fn(x, y);
        if (f) d[(y - y0) * b + (x - x0)] = f;
      }
    },
    /** Stempelt das Blatt ins Bild (gleiche Farben einer Zeile als ein Rechteck). */
    zeichne(c) {
      for (let j = 0; j < h; j++) {
        let i = 0;
        while (i < b) {
          const f = d[j * b + i];
          if (f === null) { i++; continue; }
          let n = 1;
          while (i + n < b && d[j * b + i + n] === f) n++;
          c.fillStyle = PAL[f] || '#f0f';
          c.fillRect(x0 + i, y0 + j, n, 1);
          i += n;
        }
      }
    }
  };
}

/** Gerade Pixel-Linie von (x0, y0) nach (x1, y1) – nur für dünne Stangen und Seile. */
function linie(c, x0, y0, x1, y1, f) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let fehler = dx - dy;
  c.fillStyle = PAL[f];
  for (let n = 0; n < 200; n++) {
    c.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = fehler * 2;
    if (e2 > -dy) { fehler -= dy; x0 += sx; }
    if (e2 < dx) { fehler += dx; y0 += sy; }
  }
}

/* Läuft der Betrieb gerade? Das Ergebnis wird je Gebäude für 5 Takte gemerkt, damit die Grafik
   die Spiellogik nicht bei jedem Bild fragt. Ohne Spielzustand (Prüfblatt) gilt: läuft. */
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

/* Kleine Bilder, die die Bewegung je Bild nur noch kopiert (Esel, Mühlstein). Werden beim ersten Gebrauch gezeichnet. */
const merkbilder = new Map();
function merkbild(name, b, h, zeichne) {
  let bild = merkbilder.get(name);
  if (!bild) {
    const neu = leinwand(b, h);
    zeichne(neu.c);
    bild = neu.leinwand;
    merkbilder.set(name, bild);
  }
  return bild;
}

/* =====================================================================================
   2. Bausteine
   ===================================================================================== */

/* ---------- Wände ---------- */

const PUTZ_HELL = { grund: 'p', schatten: 'P', licht: 'W' };
const PUTZ_OCKER = { grund: 'P', schatten: 'T', licht: 'p' };

/** Sockel aus groben Steinen (ohne Umriss, sitzt unten in einer Wand). */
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

/** Verputzte Wand mit Umriss. opt.farben = PUTZ_HELL / PUTZ_OCKER · opt.sockel = Höhe des Steinsockels ·
    opt.risse = [[x, y], …] · opt.ziegel = [[x, y], …] Stellen, an denen der Putz abgeplatzt ist · opt.flecken = Anzahl */
function putzwand(c, x, y, b, h, zf, opt = {}) {
  const f = opt.farben || PUTZ_HELL;
  kasten(c, x, y, b, h, f.grund);
  const xi = x + 1, yi = y + 1, bi = b - 2, hi = h - 2;
  rauschen(c, xi, yi + 4, bi, hi - 4, f.schatten, 0.06, zf);
  for (let i = 0; i < (opt.flecken ?? 2); i++) {                     // verwaschene Flecken
    const fb = 5 + Math.floor(zf() * 5), fh = 3 + Math.floor(zf() * 3);
    const fx = xi + 2 + Math.floor(zf() * Math.max(1, bi - fb - 4)), fy = yi + 6 + Math.floor(zf() * Math.max(1, hi - fh - 14));
    raster(c, fx, fy, fb, fh, f.schatten, i);
    raster(c, fx + 1, fy + fh, fb - 2, 1, f.schatten, i + fh);
  }
  for (const [cx, cy] of opt.risse || []) {
    re(c, cx, cy, 1, 2, f.schatten); re(c, cx + 1, cy + 2, 1, 2, f.schatten); re(c, cx, cy + 4, 1, 2, f.schatten); re(c, cx - 1, cy + 6, 1, 1, f.schatten);
  }
  for (const [cx, cy] of opt.ziegel || []) {
    re(c, cx, cy, 7, 5, f.schatten); re(c, cx + 1, cy - 1, 4, 1, f.schatten); re(c, cx + 2, cy + 5, 4, 1, f.schatten);
    re(c, cx + 1, cy + 1, 3, 1, 'r'); re(c, cx + 5, cy + 1, 1, 1, 'R');
    re(c, cx + 1, cy + 3, 1, 1, 'R'); re(c, cx + 3, cy + 3, 3, 1, 'r');
  }
  re(c, xi, yi, bi, 3, f.schatten); raster(c, xi, yi + 3, bi, 1, f.schatten);   // Schatten unter der Traufe
  re(c, xi, yi, 2, hi, f.schatten);                                            // linke Kante im Schatten
  re(c, xi + bi - 1, yi + 4, 1, hi - 4, f.licht);                              // rechte Kante im Licht
  if (opt.sockel) {
    raster(c, xi, yi + hi - opt.sockel - 2, bi, 2, f.schatten);
    sockel(c, xi, yi + hi - opt.sockel, bi, opt.sockel);
  }
}

const BRUCH_GRAU = { fuge: 'z', grund: 'S', hell: 's', licht: 'q' };
const BRUCH_RUSS = { fuge: 'x', grund: 'z', hell: 'S', licht: 's' };       // verrußt (Schmelze)

/** Bruchsteinmauer: unregelmäßige Steine mit dunklen Fugen (ohne Umriss). */
function bruchstein(c, x, y, b, h, zf, f = BRUCH_GRAU) {
  re(c, x, y, b, h, f.fuge);
  for (let yy = y; yy < y + h; yy += 5) {
    const hh = Math.min(4, y + h - yy);
    let xx = x - Math.floor(zf() * 4);
    while (xx < x + b) {
      const bb = 4 + Math.floor(zf() * 6);
      const x1 = Math.max(x, xx), x2 = Math.min(x + b, xx + bb);
      if (x2 > x1) {
        const wahl = zf();
        re(c, x1, yy, x2 - x1, hh, wahl < 0.3 ? f.hell : f.grund);
        re(c, x1, yy, x2 - x1, 1, wahl < 0.3 ? f.licht : f.hell);                // Oberkante im Licht
        if (x2 - x1 > 3 && hh > 2) {
          if (wahl > 0.6) re(c, x1, yy, 1, 1, f.fuge);                           // gerundete Ecken
          if (wahl > 0.45) re(c, x2 - 1, yy + hh - 1, 1, 1, f.fuge);
          if (wahl < 0.15) re(c, x1 + 1, yy + 2, 2, 1, f.grund);
        }
      }
      xx += bb + 1;
    }
  }
}

const GRAU = { grund: 's', fuge: 'S', hell: 'q', tief: 'z' };
const TRAVERTIN = { grund: 'q', fuge: 's', hell: 'W', tief: 'S' };

/** Quaderwand in sauberen Lagen (ohne Umriss). */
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

const HOLZ = { grund: 'b', hell: 'e', dunkel: 'B' };
const HOLZ_DUNKEL = { grund: 'n', hell: 'b', dunkel: 'N' };
const HOLZ_FRISCH = { grund: 'H', hell: 'w', dunkel: 'Y' };

/** Wand aus senkrechten Brettern (ohne Umriss). */
function bretterwand(c, x, y, b, h, zf, f = HOLZ, brett = 5) {
  re(c, x, y, b, h, f.grund);
  for (let xx = x; xx < x + b; xx += brett) {
    const bb = Math.min(brett, x + b - xx), wahl = zf();
    if (wahl < 0.22 && bb > 2) re(c, xx + 1, y, bb - 1, h, f.hell === 'e' ? 'd' : f.dunkel);   // einzelnes dunkleres Brett
    re(c, xx, y, 1, h, f.dunkel);
    if (bb > 2 && wahl >= 0.22) re(c, xx + 1, y, 1, h, f.hell);
    if (bb > 3) re(c, xx + 2, y + 4 + Math.floor(zf() * Math.max(1, h - 8)), 2, 1, f.dunkel);  // Astloch
  }
}

/** Ziegelmauerwerk (ohne Umriss): flache römische Ziegel in Lagen, einzelne heller oder verrußt. */
function ziegelwand(c, x, y, b, h, zf, russ = 0) {
  re(c, x, y, b, h, 'r');
  for (let yy = y, r = 0; yy < y + h; yy += 3, r++) {
    if (yy + 2 < y + h) re(c, x, yy + 2, b, 1, 'R');
    const hh = Math.min(2, y + h - yy);
    for (let xx = x + (r % 2 ? 3 : 0); xx < x + b; xx += 6) {
      const bb = Math.min(5, x + b - xx - 1), wahl = zf();
      if (xx > x) re(c, xx, yy, 1, hh, 'R');
      if (wahl < 0.14) re(c, xx + 1, yy, bb, hh, 'o');
      else if (wahl < 0.14 + russ) re(c, xx + 1, yy, bb, hh, 'n');
      else if (wahl > 0.9) re(c, xx + 1, yy, bb, 1, 'o');
    }
  }
}

/* ---------- Dächer (von oben gesehen) ---------- */

/* Dacharten: Grundfarbe, Lichtkante, Schattenkante, Höhe einer Reihe, Breite eines Ziegels */
const ZIEGEL = { grund: 'r', hell: 'o', dunkel: 'R', reihe: 5, teil: 7 };
const ZIEGEL_ALT = { grund: 'R', hell: 'r', dunkel: 'N', reihe: 5, teil: 7 };      // alt und dunkel gebrannt
const SCHINDEL = { grund: 'b', hell: 'e', dunkel: 'B', reihe: 4, teil: 5 };        // Holzschindeln
const SCHINDEL_HELL = { grund: 'H', hell: 'w', dunkel: 'Y', reihe: 4, teil: 5 };   // frisches Holz

function dachreihe(c, x, b, y, h, j, art, hinten, zf) {
  const { grund, hell, dunkel, teil } = art;
  const versatz = j % 2 ? Math.floor(teil / 2) : 0;
  if (hinten) {                                              // hinterer Hang liegt im Licht: heller Grund, feine Fugen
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
    if (wahl < 0.07) re(c, xx + 1, y + 1, breit, h - 2, hell);                                  // heller Ersatzziegel
    else if (wahl < 0.13) { re(c, xx + 1, y + 1, breit, h - 2, dunkel); re(c, xx + 1, y + 1, breit, 1, grund); }   // alter Ziegel
    re(c, xx, y + 1, 1, h - 2, dunkel);
    if (xx + 1 < x + b && wahl >= 0.07) re(c, xx + 1, y + 1, 1, 1, hell);
  }
  re(c, x, y + h - 1, b, 1, dunkel);
}

/** Dach mit Reihen quer zur Blickrichtung (First liegt parallel zur Vorderwand). x, y, b, h = Außenmaß samt Umriss.
    first = Abstand des Firsts von der Oberkante; 0 = Pultdach ohne First. Über dem First liegt der hintere, hellere Hang. */
function dach(c, x, y, b, h, zf, art = ZIEGEL, first = Math.round(h * 0.36)) {
  const { grund, hell, dunkel, reihe, teil } = art;
  kasten(c, x, y, b, h, grund);
  const xi = x + 1, bi = b - 2, oben = y + 1, unten = y + h - 1, traufe = unten - 3;
  let vorn = oben + 3;
  if (first > 0) {
    const yf = y + first;
    re(c, xi, oben, bi, yf - oben, hell);
    for (let yy = yf - reihe, j = 0; yy >= oben; yy -= reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, true, zf);
    re(c, xi, yf, bi, 1, dunkel);                                               // First
    re(c, xi, yf + 1, bi, 2, hell); re(c, xi, yf + 3, bi, 1, dunkel);
    for (let xx = xi + 4; xx < xi + bi; xx += teil + 2) re(c, xx, yf + 1, 1, 2, dunkel);
    vorn = yf + 4;
  } else {
    re(c, xi, oben, bi, 2, hell); re(c, xi, oben + 2, bi, 1, dunkel);
  }
  let yy = vorn;
  for (let j = 0; yy + reihe <= traufe; yy += reihe, j++) dachreihe(c, xi, bi, yy, reihe, j, art, false, zf);
  re(c, xi, yy, bi, traufe - yy, grund);
  rauschen(c, xi, vorn, bi, traufe - vorn, dunkel + hell, 0.02, zf);
  re(c, xi, traufe, bi, 3, dunkel);                                             // Traufe
  for (let xx = xi; xx < xi + bi; xx += teil) re(c, xx, unten - 1, 1, 1, 'k');
  re(c, xi, oben, 1, traufe - oben, dunkel);                                    // linker Rand im Schatten
  re(c, xi + bi - 1, vorn, 1, traufe - vorn, hell);                             // rechter Rand im Licht
}

/** Wie weit die Mitte eines Giebels über den Ecken liegt: Hub der Spalte i bei Breite b und Stich in der Mitte. */
function giebelHub(i, b, stich) {
  const mitte = (b - 1) / 2;
  return Math.round(stich * (1 - Math.abs(i - mitte) / mitte));
}

/** Dach mit dem Giebel nach vorn (First läuft von hinten nach vorn). x, b = Außenmaß; yEcke = Unterkante des Dachs
    an den beiden vorderen Ecken; stich = wie viel höher der First liegt; tiefe = Länge des Dachs im Bild.
    Der linke Hang liegt im Schatten, der rechte im Licht. */
function giebeldach(c, x, yEcke, b, tiefe, stich, zf, art = ZIEGEL) {
  const { grund, hell, dunkel, teil } = art;
  const bl = blatt(x - 1, yEcke - stich - tiefe - 1, b + 2, tiefe + stich + 3);
  const mitte = (b - 1) / 2;
  for (let i = 0; i < b; i++) {
    const unten = yEcke - giebelHub(i, b, stich), links = i < mitte - 0.5;
    const weit = Math.floor(Math.abs(i - mitte));                               // Abstand vom First
    const bahn = Math.floor(weit / teil);
    for (let j = 0; j < tiefe; j++) {
      const yy = unten - j;
      let f = links ? grund : hell;
      if (weit % teil === teil - 1) f = links ? dunkel : grund;                 // Fuge zwischen zwei Ziegelbahnen
      else if ((j + bahn * 4) % 8 === 3) f = links ? dunkel : grund;            // Stoß zwischen zwei Ziegeln
      else if (!links && weit % teil === 0 && (j + bahn * 4) % 8 === 4) f = 'W' === hell ? hell : (art === ZIEGEL ? 'o' : hell);
      else if (zf() < 0.035) f = links ? dunkel : grund;
      if (j < 2) f = links ? dunkel : grund;                                    // vordere Kante (Ortgang)
      if (j === tiefe - 1 && !links) f = hell;
      bl.setze(f, x + i, yy);
    }
  }
  /* First: heller Streifen mit Stößen */
  const xm = x + Math.floor(mitte);
  for (let j = 0; j < tiefe; j++) {
    const yy = yEcke - stich - j;
    bl.setze(dunkel, xm - 1, yy);
    bl.setze(j % 6 === 5 ? dunkel : hell, xm, yy);
    bl.setze(j % 6 === 5 ? dunkel : hell, xm + 1, yy);
    if (b % 2 === 0) bl.setze(grund, xm + 2, yy);
  }
  bl.umriss();
  bl.zeichne(c);
}

/** Strohdach von oben: Lagen aus Halmen mit ausgefranster Unterkante. Außenmaß samt Umriss. */
function strohdach(c, x, y, b, h, zf) {
  kasten(c, x, y, b, h, 'y');
  const xi = x + 1, bi = b - 2, yi = y + 1, hi = h - 2;
  for (let yy = yi + 2, j = 0; yy < yi + hi - 2; yy += 6, j++) {
    re(c, xi, yy, bi, 1, 'w');                                                  // Oberkante der Lage im Licht
    for (let xx = xi; xx < xi + bi; xx++) {
      const wahl = zf();
      if (wahl < 0.3) re(c, xx, yy + 1 + Math.floor(zf() * 3), 1, 2, 'Y');
      else if (wahl < 0.4) re(c, xx, yy + 1 + Math.floor(zf() * 2), 1, 3, 'w');
      else if (wahl < 0.47) re(c, xx, yy + 2, 1, 2, 'A');
      re(c, xx, yy + 5, 1, 1, zf() < 0.75 ? 'A' : 'Y');                         // Schattenfuge unter der Lage
      if (zf() < 0.3) re(c, xx, yy + 4, 1, 1, 'A');                             // ausgefranst
    }
  }
  re(c, xi, yi, bi, 2, 'w'); re(c, xi, yi + 2, bi, 1, 'Y');                     // hintere Kante
  re(c, xi, yi + hi - 3, bi, 3, 'A');                                           // Traufe
  for (let xx = xi; xx < xi + bi; xx += 2) re(c, xx + (zf() < 0.5 ? 1 : 0), yi + hi - 1, 1, 1, 'k');
  re(c, xi, yi, 1, hi - 3, 'Y');
  re(c, xi + bi - 1, yi + 3, 1, hi - 6, 'w');
}

/** Flaches Dach aus großen Steinplatten. Außenmaß samt Umriss. */
function plattendach(c, x, y, b, h, zf) {
  kasten(c, x, y, b, h, 's');
  const xi = x + 1, bi = b - 2, yi = y + 1, hi = h - 2;
  for (let yy = yi, r = 0; yy < yi + hi - 3; yy += 8, r++) {
    const hh = Math.min(8, yi + hi - 3 - yy);
    let xx = xi - (r % 2 ? 5 : 0);
    while (xx < xi + bi) {
      const bb = 9 + Math.floor(zf() * 5), x1 = Math.max(xi, xx), x2 = Math.min(xi + bi, xx + bb), wahl = zf();
      if (x2 > x1) {
        if (wahl < 0.25) re(c, x1, yy, x2 - x1, hh, '4'); else if (wahl < 0.4) re(c, x1, yy, x2 - x1, hh, '5');
        re(c, x1, yy, x2 - x1, 1, 'q');
        re(c, x1, yy + hh - 1, x2 - x1, 1, 'S');
        re(c, x1, yy, 1, hh, 'S');
        if (wahl > 0.8 && x2 - x1 > 6) { re(c, x1 + 3, yy + 3, 2, 1, 'S'); re(c, x1 + 4, yy + 4, 2, 1, 'S'); }   // Sprung
      }
      xx += bb;
    }
  }
  rauschen(c, xi, yi, bi, hi - 3, 'S5q', 0.03, zf);
  re(c, xi, yi + hi - 3, bi, 3, 'S'); re(c, xi, yi + hi - 3, bi, 1, 'z');        // vordere Kante
  for (let xx = xi + 5; xx < xi + bi; xx += 11) re(c, xx, yi + hi - 2, 1, 2, 'z');
  re(c, xi, yi, bi, 1, 'q');
}

/** Flache Dachterrasse mit Brüstung ringsum. Außenmaß samt Umriss. boden/fuge = Farben des Belags. */
function terrasse(c, x, y, b, h, zf, boden = 'P', fuge = 'T') {
  kasten(c, x, y, b, h, 'p');
  /* Brüstung: hinten und rechts im Licht, links im Schatten, vorn die Stirnseite */
  re(c, x + 1, y + 1, b - 2, 2, 'W'); re(c, x + 1, y + 3, b - 2, 1, 'P');
  re(c, x + 1, y + 1, 3, h - 2, 'P'); re(c, x + 1, y + 1, 1, h - 2, 'T');
  re(c, x + b - 4, y + 1, 3, h - 2, 'p'); re(c, x + b - 2, y + 1, 1, h - 2, 'W');
  re(c, x + 1, y + h - 5, b - 2, 4, 'p'); re(c, x + 1, y + h - 5, b - 2, 1, 'W'); re(c, x + 1, y + h - 2, b - 2, 1, 'P');
  /* Boden */
  const xi = x + 4, yi = y + 4, bi = b - 8, hi = h - 9;
  re(c, xi, yi, bi, hi, boden);
  for (let yy = yi + 5; yy < yi + hi; yy += 6) re(c, xi, yy, bi, 1, fuge);
  for (let yy = yi, r = 0; yy < yi + hi; yy += 6, r++) for (let xx = xi + (r % 2 ? 4 : 0); xx < xi + bi; xx += 8) re(c, xx, yy, 1, Math.min(5, yi + hi - yy), fuge);
  rauschen(c, xi, yi, bi, hi, fuge + 'p', 0.04, zf);
  re(c, xi, yi, bi, 1, fuge); re(c, xi, yi, 1, hi, fuge);                       // Schatten der Brüstung
  re(c, xi, yi + hi - 1, bi, 1, 'k'); re(c, xi - 1, yi, 1, hi, 'k'); re(c, xi + bi, yi, 1, hi, 'k'); re(c, xi, yi - 1, bi, 1, 'k');
}

/** Moos an der Traufe. */
function moos(c, x, y, b, zf, n) {
  for (let i = 0; i < n; i++) {
    const xx = x + Math.floor(zf() * (b - 4));
    re(c, xx, y, 2 + Math.floor(zf() * 3), 1, 'O'); re(c, xx + 1, y - 1, 1 + Math.floor(zf() * 2), 1, 'L');
  }
}

/** Schornstein auf dem Dach, von schräg oben: dunkle Öffnung oben, rechte Seite im Licht. Außenmaß samt Umriss. */
function schornstein(c, x, y, b, h, f = GRAU) {
  kasten(c, x, y, b, h, f.grund);
  re(c, x + 1, y + 1, b - 2, 1, f.hell);                                        // Rand oben
  re(c, x + 2, y + 2, b - 4, Math.min(4, h - 5), 'x');                          // Öffnung
  re(c, x + 2, y + 2, b - 4, 1, 'k');
  re(c, x + 1, y + 2, 1, h - 3, f.fuge);                                        // linke Wange im Schatten
  re(c, x + b - 2, y + 2, 1, h - 3, f.hell);
  const yy = y + Math.min(6, h - 3);
  re(c, x + 1, yy, b - 2, 1, f.fuge);
  re(c, x + 2, yy + 1, b - 4, h - 2 - (yy + 1 - y), f.grund);
  for (let r = yy + 3; r < y + h - 1; r += 3) re(c, x + 2, r, b - 4, 1, f.fuge);
}

/* ---------- Türen, Fenster, Pfosten ---------- */

/** Holztür. Außenmaß samt Umriss, steht unten offen auf der Schwelle. opt.ecke = Wandfarbe für gerundete obere Ecken. */
function tuer(c, x, y, b, h, opt = {}) {
  const { holz = 'b', hell = 'e', dunkel = 'B', band = 'z', ecke = null } = opt;
  re(c, x, y, b, h, 'k');
  re(c, x + 1, y + 1, b - 2, h - 1, dunkel);
  for (let i = x + 2; i < x + b - 2; i += 4) {
    re(c, i, y + 3, Math.min(3, x + b - 2 - i), h - 3, holz);
    re(c, i, y + 3, 1, h - 3, hell);
  }
  re(c, x + 1, y + Math.round(h * 0.28), b - 2, 1, band);
  re(c, x + 1, y + Math.round(h * 0.74), b - 2, 1, band);
  const mitteY = y + Math.round(h / 2);
  re(c, x + b - 5, mitteY, 2, 2, 'a'); re(c, x + b - 4, mitteY + 1, 1, 1, 'A');
  if (ecke) {
    re(c, x, y, 2, 1, ecke); re(c, x, y + 1, 1, 1, ecke);
    re(c, x + b - 2, y, 2, 1, ecke); re(c, x + b - 1, y + 1, 1, 1, ecke);
  }
}

/** Offener Eingang: dunkles Inneres, links steht der geöffnete Türflügel. Außenmaß samt Umriss. */
function offeneTuer(c, x, y, b, h, opt = {}) {
  const { boden = 'D', fluegel = true } = opt;
  re(c, x, y, b, h, 'k');
  re(c, x + 1, y + 1, b - 2, h - 1, 'x');
  re(c, x + 1, y + Math.round(h * 0.5), b - 2, h - Math.round(h * 0.5), 'N');
  re(c, x + 1, y + h - 4, b - 2, 4, boden);
  if (fluegel) {
    re(c, x + 1, y + 1, 4, h - 1, 'b'); re(c, x + 1, y + 1, 1, h - 1, 'e'); re(c, x + 5, y + 1, 1, h - 1, 'k');
    re(c, x + 1, y + Math.round(h * 0.28), 4, 1, 'z'); re(c, x + 1, y + Math.round(h * 0.74), 4, 1, 'z');
  }
}

/** Türschwelle aus Stein, ragt etwas vor die Wand. x, b = Außenmaß, y = Oberkante. */
function schwelle(c, x, y, b) {
  re(c, x, y, b, 4, 'k'); re(c, x + 1, y, b - 2, 2, 'q'); re(c, x + 1, y + 2, b - 2, 1, 's');
}

/** Sturz über einer Tür oder Öffnung: Holzbalken (art 'holz') oder Steinbalken (art 'stein'). */
function sturz(c, x, y, b, art = 'holz') {
  re(c, x, y, b, 4, 'k');
  if (art === 'holz') { re(c, x + 1, y + 1, b - 2, 2, 'b'); re(c, x + 1, y + 1, b - 2, 1, 'e'); }
  else { re(c, x + 1, y + 1, b - 2, 2, 's'); re(c, x + 1, y + 1, b - 2, 1, 'q'); }
}

/** Fenster. Außenmaß des Rahmens. opt.laden = [Farbe, dunklere Farbe] für Fensterläden, opt.ladenB = Breite eines Ladens,
    opt.sims = Steinsims darunter, opt.rahmen = Farbe des Rahmens. */
function fenster(c, x, y, b, h, opt = {}) {
  const rahmen = opt.rahmen || 'b';
  if (opt.laden) {
    const [lf, ld] = opt.laden, lb = opt.ladenB || 5;
    for (const lx of [x - lb + 1, x + b - 1]) {
      kasten(c, lx, y, lb, h, lf);
      for (let yy = y + 2; yy < y + h - 1; yy += 3) re(c, lx + 1, yy, lb - 2, 1, ld);
    }
    re(c, x + b + lb - 3, y + 1, 1, h - 2, ld);
  }
  kasten(c, x, y, b, h, rahmen);
  re(c, x + 2, y + 2, b - 4, h - 4, 'x');
  re(c, x + 2, y + 2 + Math.floor((h - 4) / 2), b - 4, Math.ceil((h - 4) / 2), 'N');
  re(c, x + Math.floor(b / 2), y + 2, 1, h - 4, rahmen);
  re(c, x + 2, y + Math.floor(h / 2) - 1, b - 4, 1, rahmen);
  re(c, x + 3, y + 3, 2, 1, 'q');                                               // Glanz
  if (opt.sims) { re(c, x - 2, y + h - 1, b + 4, 3, 'k'); re(c, x - 1, y + h - 1, b + 2, 1, 'q'); re(c, x - 1, y + h, b + 2, 1, 's'); }
}

/** Holzpfosten mit Umriss. */
function pfosten(c, x, y, b, h, f = HOLZ) {
  kasten(c, x, y, b, h, f.grund);
  re(c, x + 1, y + 1, 1, h - 2, f.dunkel);
  if (b > 3) re(c, x + b - 2, y + 1, 1, h - 2, f.hell);
}

/** Steinpfeiler mit Umriss, oben und unten etwas breiter. */
function pfeiler(c, x, y, b, h) {
  kasten(c, x, y, b, h, 's');
  re(c, x + 1, y + 1, 1, h - 2, 'S'); re(c, x + b - 2, y + 1, 1, h - 2, 'q');
  for (let yy = y + 6; yy < y + h - 3; yy += 6) re(c, x + 1, yy, b - 2, 1, 'S');
  re(c, x - 1, y, b + 2, 3, 'k'); re(c, x, y + 1, b, 1, 'q');
  re(c, x - 1, y + h - 3, b + 2, 3, 'k'); re(c, x, y + h - 2, b, 1, 's');
}

/** Grasbüschel am Fuß einer Wand. */
function grasbueschel(c, x, y) {
  re(c, x, y - 2, 1, 3, 'G'); re(c, x + 1, y - 1, 1, 2, 'h'); re(c, x - 1, y, 1, 1, 'j');
}

/** Fleck nackter Boden mit weichem, gerastertem Rand (Hof, Arbeitsplatz). f = Farbe, tupfen = Farben einzelner Punkte. */
function bodenfleck(c, x, y, b, h, f, zf, tupfen = '') {
  const s = [zf() * 6, zf() * 6, zf() * 6, zf() * 6];
  const welle = (i, n) => Math.round(1.2 + 1.2 * Math.sin(i * 0.27 + s[n]) + 0.7 * Math.sin(i * 0.63 + s[n] * 2));
  const drin = (i, j) => i >= 0 && j >= 0 && i < b && j < h && Math.min(i, b - 1 - i) + Math.min(j, h - 1 - j) >= 3
    && j >= welle(i, 0) && h - 1 - j >= welle(i, 1) && i >= welle(j, 2) && b - 1 - i >= welle(j, 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) {
    if (!drin(i, j)) continue;
    const innen = drin(i - 1, j) && drin(i + 1, j) && drin(i, j - 1) && drin(i, j + 1);
    if (!innen && ((i + j) & 1)) continue;
    re(c, x + i, y + j, 1, 1, f);
  }
  for (let n = 0; n < b * h * 0.03 && tupfen; n++) {
    const i = Math.floor(zf() * b), j = Math.floor(zf() * h);
    if (drin(i, j) && drin(i - 1, j) && drin(i + 1, j)) re(c, x + i, y + j, 1, 1, tupfen[Math.floor(zf() * tupfen.length)]);
  }
}

/* =====================================================================================
   3. Dinge (Zeichen-Karten)
   ===================================================================================== */

const FASS = [
  '..kkkkkk..', '.kebbbbek.', '.kbBBBBbk.', 'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek',
  'kzzzzzzzzk', 'kBbbbbbbek', 'kBbbbbbbek', 'kzzzzzzzzk', '.kBBBBBBk.', '..kkkkkk..'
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
const AMPHORE = [   // bauchige Weinamphore mit zwei Henkeln, 10 × 14 (R Schatten, r Ton, o Licht)
  '...kkkk...', '...kRok...', '.kkkRokkk.', '.k.kRok.k.', '.kkRrrokk.', 'kRrrrrrook', 'kRrrrrrook',
  'kRrrrrrook', 'kRRrrrrrok', '.kRrrrrok.', '.kRRrrrok.', '..kRrrok..', '...kRok...', '....kk....'
];
const AMPHORE_SCHLANK = [   // schlanke Ölamphore, 8 × 14
  '..kkkk..', '..kRok..', 'kkkRokkk', 'k.kRok.k', 'kkRrrokk', 'kRrrrook', 'kRrrrook',
  'kRrrrook', 'kRRrrrok', '.kRrrok.', '.kRrrok.', '..kRok..', '..kRok..', '...kk...'
];
const TON_HELL = { R: 'T', r: 'P', o: 'p' };                      // helle, ungebrannt wirkende Amphore
const KISTE_KLEIN = [
  'kkkkkkkkk', 'keeeeeeek', 'kkkkkkkkk', 'kbbBbBbbk', 'kbbBbBbbk', 'kbbBbBbbk', 'kBBBBBBBk', 'kkkkkkkkk'
];
const BROT = ['.kkkk.', 'kyYyYk', 'kYYAAk', '.kkkk.'];                // runder Laib mit Kerben

/** Fass von vorn (liegend, man sieht den runden Boden). d = Durchmesser. */
function fassVorn(c, x, y, d) {
  const bl = blatt(x - 1, y - 1, d + 2, d + 2), m = (d - 1) / 2;
  bl.ellipse('b', x + m, y + m, d / 2, d / 2);
  bl.umriss();
  bl.kanten('b', 'e', 'B');
  bl.zeichne(c);
  /* Reifen und Bretter des Bodens */
  const bl2 = blatt(x, y, d, d);
  bl2.ellipse('B', x + m, y + m, d / 2 - 1.6, d / 2 - 1.6);
  bl2.ellipse('b', x + m, y + m, d / 2 - 2.4, d / 2 - 2.4);
  bl2.jedes('b', (xx) => ((xx - x) % 3 === 1 ? 'B' : null));
  bl2.zeichne(c);
  re(c, x + Math.floor(m), y + Math.floor(m) + 1, 1, 1, 'k');         // Spundloch
}

/** Stapel Brennholz, Stirnseiten nach vorn. Unterste Lage breit Stück, jede weitere eins weniger. y = Boden. */
function holzstapel(c, x, y, breit, lagen) {
  for (let r = 0; r < lagen; r++) {
    const n = breit - r, x0 = x + r * 2, y0 = y - (r + 1) * 4;
    for (let i = 0; i < n; i++) {
      re(c, x0 + i * 4, y0, 5, 5, 'k');
      re(c, x0 + i * 4 + 1, y0 + 1, 3, 3, 'e'); re(c, x0 + i * 4 + 1, y0 + 1, 1, 3, 'b');
      re(c, x0 + i * 4 + 2, y0 + 2, 1, 1, 'B'); re(c, x0 + i * 4 + 3, y0 + 1, 1, 1, 'H');
    }
  }
}

/* =====================================================================================
   4. Bewegtes
   ===================================================================================== */

/** Ruhiger Rauch: vier Wölkchen steigen von (x, y) auf, treiben mit dem Wind langsam nach rechts und lösen sich auf.
    versatz verschiebt den Ablauf, damit nicht alle Schornsteine im Gleichtakt rauchen. dunkel = Rauch eines Schmelzofens. */
function rauch(c, x, y, t, versatz = 0, dunkel = false) {
  for (let i = 0; i < 4; i++) {
    const a = (t * 0.14 + i / 4 + versatz) % 1;                      // Lebenslauf eines Wölkchens, 0 … 1 in etwa 7 Sekunden
    if (a > 0.94) continue;
    const xx = x + Math.round(a * a * 9) + Math.round(Math.sin(a * 7 + i * 2.1)), yy = y - Math.round(a * 20);
    const f = dunkel ? (a < 0.4 ? 'S' : '5') : (a < 0.45 ? '4' : 'q');
    if (a < 0.12) { re(c, xx, yy - 1, 2, 2, f); continue; }
    if (a < 0.7) {                                                   // rundes Wölkchen
      const g = a < 0.4 ? 3 : 4;
      re(c, xx - 1, yy - g, g, g, f);
      re(c, xx - 2, yy - g + 1, g + 2, g - 2, f);
      re(c, xx, yy - g - 1, g - 2, 1, f);
      re(c, xx + (g > 3 ? 1 : 0), yy - g + 1, 1, 1, 'W');
    } else {                                                         // löst sich auf: nur noch gerasterte Pixel
      for (let j = 0; j < 4; j++) for (let k = (j + i) & 1; k < 5; k += 2) {
        if (a > 0.84 && ((j + k) % 3 === 0)) continue;
        re(c, xx - 2 + k, yy - 4 + j, 1, 1, f);
      }
    }
  }
}

/** Glut in einer Öffnung (b × h): unten hell, oben dunkler, einzelne helle Punkte wandern langsam. */
function glut(c, x, y, b, h, t, phase = 0) {
  const s = Math.floor(t * 2.5 + phase);
  re(c, x, y, b, h, 'o');
  re(c, x, y + Math.floor(h / 2), b, h - Math.floor(h / 2), 'Q');
  re(c, x + (s * 3) % Math.max(1, b - 1), y + h - 1, 2, 1, 'Z');
  re(c, x + (s * 5 + 2) % b, y + h - 2, 1, 1, 'Z');
  if (h > 2 && s % 2 === 0) re(c, x + (s * 7 + 1) % b, y + Math.floor(h / 2) - 1, 1, 1, 'Q');
  if (h > 3 && s % 3 === 0) re(c, x + (s * 4 + 3) % b, y, 1, 1, 'm');
}

/** Kalte Feuerstelle (b × h): Asche und ein paar dunkle Scheite. */
function asche(c, x, y, b, h) {
  re(c, x, y, b, h, 'x');
  re(c, x, y + h - 1, b, 1, 'z'); re(c, x + 1, y + h - 2, b - 2, 1, 'E');
  re(c, x + 1, y + h - 2, 1, 1, 'S');
}

/* =====================================================================================
   5. Gebäude der Gruppe E
   ===================================================================================== */

/** Kleine Blasen in einer Flüssigkeit (b × h): zwei, drei helle Punkte tauchen langsam auf und vergehen. */
function blasen(c, x, y, b, h, t, phase, hell, mittel) {
  for (let i = 0; i < 3; i++) {
    const a = (t * 0.5 + i / 3 + phase) % 1;
    if (a > 0.7) continue;
    const bx = x + Math.floor(((i * 7 + Math.floor(t * 0.5 + i / 3 + phase) * 5) % b + b) % b), by = y + ((i * 3 + 1) % h);
    re(c, bx, by, 1, 1, a < 0.45 ? hell : mittel);
    if (a > 0.25 && a < 0.45 && bx + 1 < x + b) re(c, bx + 1, by, 1, 1, mittel);
  }
}

/* ---------- Gerberei ----------
   Zweigeschossiges Haus mit dunklem Ziegeldach: oben der offene Trockenboden, in dem die Häute nebeneinander hängen,
   unten verputzt auf Bruchstein, mit offener Tür, kleinem Fenster und Lederrollen davor. Rechts dahinter der hohe
   Spannrahmen mit einer gefleckten Rinderhaut, davor im Hof zwei runde gemauerte Gruben: die braune Lohe (darin der
   Rührstock) und die weiße Kalkgrube. */

const LOHE = { x: 37, y: 50, b: 12, h: 6 };                    // Flüssigkeit der Lohgrube
const RUEHRSTOCK = { x: 44, y: 53 };                           // dort steckt der Stock in der Lohe

function haut(c, x, y) {               // aufgespannte Rinderhaut, 18 × 30, mit Beinen in die vier Ecken
  const bl = blatt(x - 1, y - 1, 20, 32);
  bl.ellipse('q', x + 8.5, y + 15, 6.5, 12);
  bl.re('q', x, y + 2, 5, 4); bl.re('q', x + 13, y + 2, 5, 4); bl.re('q', x + 3, y + 5, 12, 3);      // Vorderbeine, Schultern
  bl.re('q', x, y + 23, 5, 4); bl.re('q', x + 13, y + 23, 5, 4); bl.re('q', x + 3, y + 21, 12, 3);   // Hinterbeine, Keulen
  bl.re('q', x + 6, y, 6, 4);                                              // Hals
  bl.re('q', x + 8, y + 26, 2, 3);                                         // Schwanz
  /* braune Flecken: nur wo schon Haut ist */
  const fleck = (mx, my, rx, ry) => bl.jedes('q', (xx, yy) => ((xx - x - mx) ** 2 / rx ** 2 + (yy - y - my) ** 2 / ry ** 2 <= 1 ? '8' : null));
  fleck(5, 8, 4.2, 3.4); fleck(13, 14, 3.8, 4.6); fleck(5, 19, 3.2, 3.4); fleck(15, 25, 4, 2.6); fleck(9, 1, 3, 2);
  bl.umriss();
  bl.kanten('q', 'W', 'P', 1);
  bl.kanten('8', 'H', 'n', 1);
  bl.zeichne(c);
}

/** Runde, gemauerte Grube: Steinkranz mit Licht von oben rechts, dunkle Innenwand, darin die Flüssigkeit.
    mx, my = Mitte, rx, ry = Halbmesser der Öffnung. */
function rundgrube(c, mx, my, rx, ry, inhalt, licht, schatten) {
  const bl = blatt(Math.floor(mx - rx - 4), Math.floor(my - ry - 4), Math.ceil(rx * 2 + 9), Math.ceil(ry * 2 + 10));
  bl.ellipse('z', mx, my + 2, rx + 2, ry + 2);                                  // Kranz von vorn (Schattenseite)
  bl.ellipse('s', mx, my, rx + 2, ry + 2);
  bl.umriss();
  bl.kanten('s', 'q', 'S', 1);
  bl.jedes('s', (x, y) => ((x * 2 + (y > my ? y : 0)) % 7 === 0 ? 'S' : null)); // Fugen im Kranz
  bl.jedes('z', (x) => (x % 5 === 0 ? 'k' : null));
  bl.ellipse('k', mx, my, rx, ry);
  bl.ellipse(schatten, mx, my + 0.8, rx - 1, ry - 1.2);
  bl.ellipse(inhalt, mx + 0.6, my + 1.3, rx - 1.6, ry - 1.7);
  bl.zeichne(c);
  re(c, Math.round(mx + rx * 0.2), Math.round(my - ry * 0.35), 3, 1, licht);
  re(c, Math.round(mx - rx * 0.5), Math.round(my + ry * 0.5), 2, 1, licht);
}

function zeichneGerberei(c, info) {
  const zf = info.zufall;
  /* Hof aus festgetretenem Lehm, rechts und vor dem Haus */
  bodenfleck(c, 28, 36, 38, 30, 'T', zf, '8tS');
  /* Spannrahmen mit Haut (steht hinten im Hof) */
  for (const px1 of [37, 59]) { pfosten(c, px1, -3, 5, 49); re(c, px1 - 1, 43, 7, 3, 'k'); re(c, px1, 44, 5, 1, 'S'); }
  for (const yy of [-3, 37]) { re(c, 35, yy, 31, 5, 'k'); re(c, 36, yy + 1, 29, 3, 'b'); re(c, 36, yy + 1, 29, 1, 'H'); re(c, 36, yy + 3, 29, 1, 'B'); }
  haut(c, 42, 5);
  for (const [sx, sy] of [[41, 6], [60 - 1, 6], [41, 29], [59, 29]]) re(c, sx, sy, 2, 1, 't');      // Schnüre an den Beinen
  for (const sx of [47, 54]) { re(c, sx, 2, 1, 4, 't'); re(c, sx, 33, 1, 4, 't'); }
  for (const sy of [13, 18, 23]) { re(c, 42, sy, 2, 1, 't'); re(c, 57, sy, 2, 1, 't'); }

  /* Erdgeschoss: Putz auf Bruchstein */
  putzwand(c, 0, 38, 34, 26, zf, { farben: PUTZ_OCKER, flecken: 1 });
  re(c, 1, 55, 32, 8, 'k'); bruchstein(c, 1, 56, 32, 7, zf);
  fenster(c, 4, 43, 10, 10, { rahmen: 'n', sims: true });
  offeneTuer(c, 17, 43, 13, 21);
  sturz(c, 15, 40, 17);
  schwelle(c, 16, 61, 15);
  /* Lederrollen lehnen unter dem Fenster */
  for (const [lx, ly, f, d, h] of [[1, 57, '8', 'n', 'H'], [6, 58, 'H', '8', 'w'], [11, 57, 'e', 'n', 'H']]) {
    kasten(c, lx, ly, 6, 64 - ly, f); re(c, lx + 1, ly + 1, 1, 62 - ly, d); re(c, lx + 4, ly + 1, 1, 62 - ly, h);
    re(c, lx + 1, ly + 1, 4, 1, h); re(c, lx + 2, ly + 1, 2, 1, 'x');
  }

  /* Trockenboden: dunkle offene Halle, darin hängen die Häute an einer Stange */
  re(c, 0, 18, 34, 22, 'k'); re(c, 1, 19, 32, 19, 'x'); re(c, 1, 33, 32, 4, 'N');
  re(c, 1, 23, 32, 1, 'b');
  const haeute = [[4, 11, 'q', 'P', 'W'], [10, 9, '8', 'n', 'H'], [20, 12, 'H', '8', 'w'], [26, 10, 'q', 'P', 'W']];
  for (const [hx, lang, f, d, h] of haeute) {
    re(c, hx - 1, 22, 7, lang + 2, 'k');
    re(c, hx, 23, 5, lang, f); re(c, hx, 23, 1, lang, d); re(c, hx + 4, 23, 1, lang, h); re(c, hx, 23, 5, 1, h);
    re(c, hx + 2, 23 + lang - 2, 1, 2, 'k');                                             // Einschnitt zwischen den Beinen
  }
  re(c, 11, 26, 1, 3, 'n'); re(c, 5, 28, 2, 2, '8'); re(c, 28, 25, 2, 3, '8');           // Flecken im Fell
  for (const bx of [0, 15, 30]) pfosten(c, bx, 18, 4, 20);
  re(c, -1, 36, 36, 5, 'k'); re(c, 0, 37, 34, 3, 'b'); re(c, 0, 37, 34, 1, 'H'); re(c, 0, 39, 34, 1, 'B');
  /* Dach */
  dach(c, -3, -16, 40, 37, zf, ZIEGEL_ALT, 12);
  moos(c, 2, 18, 28, zf, 3);

  /* Gruben im Hof: Lohe und Kalk */
  rundgrube(c, 43, 52, 8.4, 5.4, 'n', '8', 'N');
  rundgrube(c, 58, 55, 5.4, 4.4, 'W', 'W', '4');
  re(c, 56, 56, 3, 1, 'q'); re(c, 60, 54, 2, 1, 'q');
  /* Rührstock in der Lohe (ruhend: lehnt am Rand) */
  if (info.variante !== 'an') { linie(c, RUEHRSTOCK.x, RUEHRSTOCK.y, RUEHRSTOCK.x + 8, RUEHRSTOCK.y - 14, 'k'); linie(c, RUEHRSTOCK.x, RUEHRSTOCK.y - 1, RUEHRSTOCK.x + 8, RUEHRSTOCK.y - 15, 'H'); }
  grasbueschel(c, 34, 64); grasbueschel(c, 50, 64);
}

registriereGebaeude('gerberei', {
  hoehe: 20, rand: 8,
  zeichne: zeichneGerberei,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* der Rührstock kreist langsam in der Lohe, kleine Blasen steigen auf */
    const w = t * 1.3 + geb.id;
    const dx = Math.round(Math.sin(w) * 3), dy = Math.round(Math.cos(w) * 1);
    blasen(c, LOHE.x + 2, LOHE.y + 1, LOHE.b - 3, LOHE.h - 2, t, geb.id * 0.31, 'H', '8');
    re(c, RUEHRSTOCK.x + dx - 1, RUEHRSTOCK.y + dy, 3, 1, 'N');                     // Kreis im Wasser
    linie(c, RUEHRSTOCK.x + dx, RUEHRSTOCK.y + dy, RUEHRSTOCK.x + 6 + dx * 2, RUEHRSTOCK.y - 14, 'k');
    linie(c, RUEHRSTOCK.x + dx, RUEHRSTOCK.y + dy - 1, RUEHRSTOCK.x + 6 + dx * 2, RUEHRSTOCK.y - 15, 'H');
  },
  licht: [{ x: 9, y: 47, r: 8 }]
});

/* ---------- Weberei ----------
   Ockerhaus mit Ziegeldach. Vorn links ein Vordach auf zwei Pfosten, darunter der hohe Webstuhl: oben das gewebte
   rote Tuch mit goldenem Streifen, darunter die Kettfäden und die Reihe der Webgewichte. Links Körbe voll Wolle,
   rechts zwei Stangen mit einer Leine, daran gefärbte Tücher. */

const TUECHER = [   // x, Breite, Länge, Farbe, Schatten
  { x: 50, b: 4, h: 14, f: 'm', s: 'M' }, { x: 55, b: 3, h: 11, f: 'u', s: 'U' }, { x: 59, b: 3, h: 13, f: 'y', s: 'Y' }
];
const LEINE_Y = 32;
const SCHIFFCHEN = { x: 14, y: 46, b: 20 };

function tuch(c, d, t) {         // hängt an der Leine; t = null → ruhig
  for (let r = 0; r < d.h; r++) {
    const tief = r / d.h;
    const dx = t === null ? 0 : Math.round(Math.sin(t * 1.4 + d.x * 0.7 - r * 0.25) * tief * 1.6);
    const yy = LEINE_Y + 1 + r, xx = d.x + dx;
    re(c, xx - 1, yy, d.b + 2, 1, 'k');
    re(c, xx, yy, d.b, 1, d.f);
    re(c, xx, yy, 1, 1, d.s);
    if (r === d.h - 1) re(c, xx - 1, yy + 1, d.b + 2, 1, 'k');
  }
}

function zeichneWeberei(c, info) {
  const zf = info.zufall;
  putzwand(c, 1, 28, 62, 36, zf, { farben: PUTZ_OCKER, sockel: 4, risse: [[56, 40]] });
  /* offene Werkstatt unter dem Vordach */
  re(c, 6, 36, 38, 28, 'k');
  re(c, 7, 37, 36, 27, 'x'); re(c, 7, 50, 36, 14, 'N'); re(c, 7, 60, 36, 4, 'D'); rauschen(c, 7, 60, 36, 4, 'dB', 0.15, zf);
  /* Webstuhl: zwei Ständer, oben der Tuchbaum, das Tuch, die Kettfäden, die Gewichte */
  pfosten(c, 9, 37, 4, 26, HOLZ_FRISCH); pfosten(c, 37, 37, 4, 26, HOLZ_FRISCH);
  re(c, 8, 37, 34, 4, 'k'); re(c, 9, 38, 32, 2, 'H'); re(c, 9, 38, 32, 1, 'w');
  re(c, 13, 41, 24, 8, 'k');
  for (let i = 0; i < 22; i++) {                                  // gewebtes Tuch, rot mit Goldstreifen
    re(c, 14 + i, 41, 1, 7, i % 2 ? 'm' : 'M');
    re(c, 14 + i, 44, 1, 1, i % 2 ? 'a' : 'A');
  }
  re(c, 14, 41, 22, 1, 'M');
  for (let i = 0; i < 11; i++) re(c, 14 + i * 2, 48, 1, 8, i % 3 ? 'q' : 't');   // Kettfäden
  re(c, 12, 51, 26, 2, 'k'); re(c, 13, 51, 24, 1, 'b');                         // Litzenstab
  for (let i = 0; i < 6; i++) { re(c, 14 + i * 4, 56, 3, 4, 'k'); re(c, 15 + i * 4, 57, 1, 2, i % 2 ? 'S' : 's'); }   // Webgewichte
  if (info.variante !== 'an') { re(c, 25, 46, 6, 2, 'k'); re(c, 26, 46, 4, 1, 'H'); }   // Schiffchen ruht
  /* Vordach mit Ziegeln auf zwei Pfosten */
  pfosten(c, 5, 34, 4, 30); pfosten(c, 41, 34, 4, 30);
  re(c, 3, 31, 44, 7, 'k'); re(c, 4, 32, 42, 4, 'r'); re(c, 4, 32, 42, 1, 'o'); re(c, 4, 35, 42, 1, 'R'); re(c, 4, 36, 42, 1, 'k');
  for (let xx = 7; xx < 46; xx += 6) re(c, xx, 33, 1, 3, 'R');
  /* links: Körbe mit Wolle */
  ding(c, KORB, 0, 57, { v: 'W', V: 'q' });
  /* rechts: Leine mit Tüchern, darunter der Färbebottich */
  pfosten(c, 47, 29, 3, 35); pfosten(c, 61, 29, 3, 35);
  re(c, 49, LEINE_Y, 12, 1, 'B');
  if (info.variante !== 'an') for (const d of TUECHER) tuch(c, d, null);
  re(c, 49, 53, 13, 11, 'k'); re(c, 50, 54, 11, 9, 'b'); re(c, 50, 54, 11, 1, 'e');
  re(c, 51, 55, 9, 3, 'U'); re(c, 51, 55, 9, 1, 'u'); re(c, 57, 55, 2, 1, '6');    // blaue Farbe
  re(c, 50, 59, 11, 1, 'z'); re(c, 50, 61, 11, 1, 'B');
  /* Dach */
  dach(c, -3, -14, 70, 44, zf, ZIEGEL, 16);
  moos(c, 40, 25, 22, zf, 3);
}

registriereGebaeude('weberei', {
  hoehe: 16, rand: 8,
  zeichne: zeichneWeberei,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    for (const d of TUECHER) tuch(c, d, t + geb.id);
    /* das Schiffchen fährt langsam hin und her */
    const a = (t * 0.35 + geb.id * 0.13) % 2, p = a < 1 ? a : 2 - a;
    const sx = SCHIFFCHEN.x + Math.round(p * SCHIFFCHEN.b);
    re(c, sx, SCHIFFCHEN.y, 6, 2, 'k'); re(c, sx + 1, SCHIFFCHEN.y, 4, 1, 'H');
  },
  licht: [{ x: 25, y: 50, r: 12 }]
});

/* ---------- Käserei ----------
   Kühler Bruchsteinbau mit dunklem Ziegeldach und einem kleinen Lüftungsreiter auf dem First. Schwere Tür in der
   Mitte, rechts ein schmales Gitterfenster. Links ein Regal mit drei Brettern voller gelber Käselaibe unter einem
   kleinen Schindeldach, rechts Milchkannen und ein angeschnittener Laib auf dem Tisch. */

/** Käselaib von schräg oben, 8 × 6 (x, y = linke obere Ecke); angeschnitten = eine Ecke fehlt, man sieht den hellen Teig. */
function laib(c, x, y, angeschnitten) {
  const bl = blatt(x - 1, y - 1, 10, 8);
  bl.ellipse('y', x + 3.5, y + 2.5, 4, 3);
  bl.umriss();
  bl.kanten('y', 'w', 'A');
  bl.re('Y', x + 1, y + 3, 6, 1);
  if (angeschnitten) { bl.re('w', x + 4, y, 3, 3); bl.re('Y', x + 4, y, 1, 3); }
  bl.zeichne(c);
}
const KANNE = ['.kkkk.', '.kIik.', 'kkkkkk', 'kIiiWk', 'kIiiik', 'kEIiik', 'kIiiik', 'kEIiik', 'kEEIIk', '.kkkk.'];
const KAESE_KAMIN = { x: 51, y: -18 };

function zeichneKaeserei(c, info) {
  const zf = info.zufall;
  re(c, 1, 30, 62, 34, 'k');
  bruchstein(c, 2, 31, 60, 32, zf);
  re(c, 2, 31, 60, 2, 'z'); raster(c, 2, 33, 60, 1, 'z');
  re(c, 2, 33, 1, 30, 'z'); re(c, 61, 33, 1, 30, 'q');
  /* Tür mit Steinsturz */
  tuer(c, 25, 39, 15, 25, { holz: 'n', hell: 'b', dunkel: 'N' });
  sturz(c, 23, 36, 19, 'stein');
  schwelle(c, 23, 61, 19);
  /* schmales Gitterfenster rechts (Lüftung) */
  kasten(c, 47, 38, 11, 8, 'x'); re(c, 48, 39, 9, 1, 'N');
  for (let xx = 49; xx < 57; xx += 2) re(c, xx, 39, 1, 6, 'E');
  re(c, 46, 45, 13, 2, 'k'); re(c, 47, 45, 11, 1, 'q');
  /* Regal mit Käselaiben */
  re(c, 1, 33, 22, 5, 'k'); re(c, 2, 34, 20, 3, 'b'); re(c, 2, 34, 20, 1, 'e'); re(c, 2, 36, 20, 1, 'B');   // Schutzdach
  pfosten(c, 2, 37, 3, 27); pfosten(c, 19, 37, 3, 27);
  for (const [by, n] of [[44, 2], [52, 2], [60, 2]]) {
    for (let i = 0; i < n; i++) laib(c, 5 + i * 8, by - 6, false);
    re(c, 3, by, 18, 3, 'k'); re(c, 4, by + 1, 16, 1, 'e');
  }
  /* Milchkannen und Tisch mit angeschnittenem Laib */
  ding(c, KANNE, 42, 54); ding(c, KANNE, 48, 55); ding(c, KANNE, 55, 54);
  re(c, 44, 48, 18, 4, 'k'); re(c, 45, 49, 16, 1, 'e'); re(c, 45, 50, 16, 1, 'b');
  re(c, 46, 52, 2, 2, 'k'); re(c, 58, 52, 2, 2, 'k');
  laib(c, 49, 43, true);
  /* Dach mit Lüftungsreiter und kleinem Kamin */
  dach(c, -2, -12, 68, 44, zf, ZIEGEL_ALT, 15);
  kasten(c, 24, -16, 16, 13, 's');
  re(c, 25, -15, 14, 2, 'q');
  for (let xx = 26; xx < 38; xx += 3) { re(c, xx, -12, 2, 6, 'x'); re(c, xx, -12, 2, 1, 'k'); }
  re(c, 22, -18, 20, 4, 'k'); re(c, 23, -17, 18, 2, 'R'); re(c, 23, -17, 18, 1, 'r');
  schornstein(c, KAESE_KAMIN.x - 4, KAESE_KAMIN.y, 9, 13);
  moos(c, 4, 29, 26, zf, 4);
}

registriereGebaeude('kaeserei', {
  hoehe: 18, rand: 8,
  zeichne: zeichneKaeserei,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    rauch(c, KAESE_KAMIN.x, KAESE_KAMIN.y, t, geb.id * 0.29);
  },
  licht: [{ x: 52, y: 42, r: 8 }]
});

/* ---------- Garum-Siederei ----------
   Niedriger Schuppen mit Pultdach aus Ziegeln, offener Eingang und kleines Fenster. Davor ein sonniger Hof aus
   festgestampftem Sand mit vier großen Tonbottichen (darin die dunkle Fischsoße), schlanke Amphoren an der Wand, ein
   Korb mit Fisch am Eingang. */

const BOTTICHE = [{ x: 9, y: 46 }, { x: 21, y: 56 }, { x: 44, y: 56 }, { x: 55, y: 46 }];   // Mitte der Öffnung
const FISCHKORB = [
  '.kkkkkkkkk.', 'kiIciiCiIik', 'kIilkiiIcik', 'kkkkkkkkkkk', 'kYAYAYAYAYk', 'kAYAYAYAYAk', '.kYAYAYAYk.', '..kkkkkkk..'
];

function bottich(c, x, y) {             // x, y = Mitte der Öffnung; Bauch 8 tief
  const bl = blatt(x - 9, y - 6, 19, 16);
  bl.ellipse('r', x, y + 3, 7.5, 6, y + 9);
  bl.re('r', x - 6, y + 8, 13, 1);
  bl.umriss();
  bl.kanten('r', 'o', 'R', 2);
  bl.zeichne(c);
  const rand = blatt(x - 9, y - 5, 19, 11);
  rand.ellipse('o', x, y, 7.5, 3.6);
  rand.umriss();
  rand.zeichne(c);
  const innen = blatt(x - 7, y - 3, 15, 7);
  innen.ellipse('n', x, y + 0.3, 5.5, 2.4);
  innen.kanten('n', null, 'N');
  innen.zeichne(c);
  re(c, x - 5, y - 2, 4, 1, 'R'); re(c, x + 2, y + 1, 2, 1, 'r');
  re(c, x - 6, y + 4, 13, 1, 'R');                                  // Wulst am Bauch
}

function zeichneGarum(c, info) {
  const zf = info.zufall;
  /* Hof aus Sand */
  bodenfleck(c, 0, 38, 64, 27, 'P', zf, 'Tp');
  /* Schuppen */
  putzwand(c, 1, 18, 62, 24, zf, { flecken: 3, risse: [[12, 22]] });
  offeneTuer(c, 26, 24, 13, 18, { fluegel: false, boden: 'T' });
  sturz(c, 24, 21, 17);
  re(c, 43, 24, 19, 2, 'k'); re(c, 44, 24, 17, 1, 'B');                          // Leine mit trocknenden Fischen
  for (let i = 0; i < 5; i++) {
    const fx = 44 + i * 3 + (i > 2 ? 1 : 0), lang = 7 + (i % 2);
    re(c, fx, 26, 3, lang, 'k'); re(c, fx + 1, 26, 1, lang - 1, i % 2 ? 'I' : 'i'); re(c, fx + 1, 26 + lang - 3, 1, 1, 'c');
    re(c, fx, 26 + lang, 3, 1, 'k'); re(c, fx + 1, 26 + lang - 1, 1, 1, 'C');
  }
  /* Amphoren an der Wand links, eine liegt */
  ding(c, AMPHORE_SCHLANK, 2, 28, TON_HELL); ding(c, AMPHORE_SCHLANK, 9, 29); ding(c, AMPHORE_SCHLANK, 16, 28, TON_HELL);
  re(c, 1, 42, 62, 1, 'T');
  /* Pultdach */
  dach(c, -2, -6, 68, 27, zf, ZIEGEL, 0);
  moos(c, 36, 19, 20, zf, 2);
  /* Bottiche, Fischkorb, Kelle */
  for (const b of BOTTICHE) bottich(c, b.x, b.y);
  ding(c, FISCHKORB, 27, 49);
  re(c, 36, 60, 7, 2, 'k'); re(c, 37, 60, 5, 1, 'b'); re(c, 34, 59, 3, 3, 'k'); re(c, 35, 60, 1, 1, 'A');   // Kelle
}

registriereGebaeude('garumsiederei', {
  hoehe: 8, rand: 8,
  zeichne: zeichneGarum,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    BOTTICHE.forEach((b, i) => blasen(c, b.x - 4, b.y - 1, 9, 2, t, geb.id * 0.17 + i * 0.29, 'r', 'R'));
    /* zwei Fliegen kreisen über dem rechten Bottich */
    for (let i = 0; i < 2; i++) {
      const w = t * (2.1 + i * 0.7) + i * 2 + geb.id;
      re(c, BOTTICHE[3].x + Math.round(Math.cos(w) * 5), BOTTICHE[3].y - 8 + Math.round(Math.sin(w * 1.3) * 3), 1, 1, 'x');
    }
  },
  licht: [{ x: 32, y: 34, r: 9 }]
});

/* ---------- Salbenküche ----------
   Helles Putzhaus mit violettem Wandsockel. In der Mitte die Tür im Steinrahmen, um die Rosen ranken, links ein
   Fenster mit Läden und Blumenkasten, rechts die offene Auslage mit großen bunten Flaschen unter einer gestreiften
   Markise. Davor Körbe voll Rosen und Lavendel. Rechts am Haus der gemauerte Herd mit dem Kupferkessel, in dem das
   Duftöl zieht. */

const KESSEL = { x: 56, y: 47 };                               // Mitte der Kesselöffnung
const FEUER = { x: 53, y: 57, b: 7, h: 5 };
const FLASCHE = ['.kk.', '.kk.', 'kuuk', 'kuWk', 'kuuk', 'kUuk', 'kkkk'];     // u Glas, U Schatten
const FLASCHE_HOCH = ['.kk.', '.kk.', '.kk.', 'kuWk', 'kuuk', 'kuuk', 'kUuk', 'kUuk', 'kkkk'];
const BLUETENKORB = [
  '..kkkkkk..', '.kvVvvwvk.', 'kvvwVvvVvk', 'kVvvvVwvvk', 'kkkkkkkkkk', 'kYAYAYAYyk', 'kAYAYAYAyk', '.kYAYAYyk.', '..kkkkkk..'
];

function rosenranke(c, x, y, b, h) {        // Laub mit Blüten um einen Türrahmen: links hoch, oben herum, rechts halb hinab
  const blatt4 = (bx, by, i) => { re(c, bx - 1, by, 4, 3, 'j'); re(c, bx, by - 1, 3, 3, 'G'); re(c, bx + 1, by - 1, 2, 1, 'h'); if (i % 2 === 0) { re(c, bx, by, 2, 2, 'm'); re(c, bx + 1, by, 1, 1, '1'); } else if (i % 3 === 0) re(c, bx + 1, by + 1, 1, 1, '1'); };
  let i = 0;
  for (let yy = y + h - 4; yy > y; yy -= 4) blatt4(x - 2 + (i % 2), yy, i++);
  for (let xx = x - 1; xx < x + b; xx += 3) blatt4(xx, y - 1 - (i % 2), i++);
  for (let yy = y + 2; yy < y + h * 0.45; yy += 4) blatt4(x + b - 1 - (i % 2), yy, i++);
}

function zeichneSalbenkueche(c, info) {
  const zf = info.zufall;
  putzwand(c, 1, 26, 47, 38, zf, { flecken: 1 });
  /* Wandmalerei: violetter Sockel mit heller Linie */
  re(c, 2, 52, 45, 9, 'v'); re(c, 2, 51, 45, 1, 'W'); re(c, 2, 52, 45, 1, 'V'); re(c, 2, 53, 2, 8, 'V'); re(c, 46, 53, 1, 8, '3');
  rauschen(c, 4, 54, 42, 6, 'V3', 0.05, zf);
  sockel(c, 2, 60, 45, 3);
  /* Fenster mit Läden und Blumenkasten */
  fenster(c, 4, 36, 10, 11, { rahmen: 'b', laden: ['3', 'v'], ladenB: 4 });
  kasten(c, 2, 47, 14, 5, 'b'); re(c, 3, 48, 12, 1, 'e');
  re(c, 3, 45, 12, 3, 'G'); for (const [bx, f] of [[3, '1'], [5, 'm'], [8, '1'], [11, 'm'], [13, '1']]) { re(c, bx, 45, 1, 1, f); re(c, bx + 1, 46, 1, 1, 'h'); }
  /* Tür im Steinrahmen, Rosen darum */
  re(c, 16, 36, 17, 28, 'k'); re(c, 17, 37, 15, 27, 'q'); re(c, 17, 37, 15, 1, 'W'); re(c, 17, 38, 1, 26, 's'); re(c, 31, 38, 1, 26, 'W');
  tuer(c, 18, 39, 13, 25, { holz: '8', hell: 'H', dunkel: 'n' });
  rosenranke(c, 16, 36, 17, 28);
  schwelle(c, 15, 61, 19);
  /* Auslage: dunkle Öffnung, Flaschen auf dem Tresen, darunter die Markise */
  kasten(c, 33, 36, 15, 16, 'x'); re(c, 34, 46, 13, 5, 'N'); re(c, 34, 43, 13, 1, 'b');
  ding(c, FLASCHE, 35, 44, { u: '1', U: 'm' }); ding(c, FLASCHE_HOCH, 38, 42, { u: '6', U: 'U' });
  ding(c, FLASCHE, 41, 44, { u: 'L', U: 'G' }); ding(c, FLASCHE_HOCH, 44, 42, { u: '2', U: '3' });
  kasten(c, 32, 50, 17, 5, 'q'); re(c, 33, 51, 15, 1, 'W'); re(c, 33, 53, 15, 1, 's');
  re(c, 31, 33, 19, 8, 'k');
  for (let i = 0; i < 17; i++) {
    const rot = i % 6 < 3;
    re(c, 32 + i, 34, 1, i % 6 === 1 || i % 6 === 4 ? 6 : 5, rot ? 'v' : 'W'); re(c, 32 + i, 38, 1, 1, rot ? 'V' : 'P');
    if (i % 6 !== 1 && i % 6 !== 4) re(c, 32 + i, 39, 1, 1, rot ? 'V' : 'P');
  }
  re(c, 32, 34, 17, 1, '3'); for (let i = 3; i < 17; i += 6) re(c, 32 + i, 34, 3, 1, 'W');
  /* Körbe mit Rosen und Lavendel, ein Ölkrug neben der Tür */
  ding(c, BLUETENKORB, 1, 56, { v: '1', V: 'm', w: 'W' });
  ding(c, BLUETENKORB, 36, 56, { v: '3', V: 'v', w: '2' });
  /* Dach */
  dach(c, -2, -14, 53, 41, zf, ZIEGEL, 14);
  moos(c, 28, 24, 18, zf, 2);
  schornstein(c, 34, -18, 9, 15, { grund: 'p', fuge: 'P', hell: 'W' });

  /* gemauerter Herd mit Bogen, darauf der Kupferkessel */
  re(c, 47, 51, 18, 13, 'k');
  ziegelwand(c, 48, 54, 16, 9, zf, 0.1);
  re(c, 48, 52, 16, 2, 's'); re(c, 48, 52, 16, 1, 'q');
  re(c, FEUER.x - 2, FEUER.y, FEUER.b + 4, FEUER.h + 2, 'k'); re(c, FEUER.x - 1, FEUER.y - 1, FEUER.b + 2, 1, 'k');
  re(c, FEUER.x - 1, FEUER.y - 2, FEUER.b + 2, 1, 'o');
  asche(c, FEUER.x, FEUER.y, FEUER.b, FEUER.h);
  re(c, FEUER.x - 1, FEUER.y + FEUER.h, FEUER.b + 2, 1, 'z');
  const ke = blatt(46, 40, 21, 14);
  ke.ellipse('r', KESSEL.x, KESSEL.y + 1, 8.4, 4.6, KESSEL.y + 5);
  ke.re('r', KESSEL.x - 8, KESSEL.y, 17, 2);
  ke.umriss();
  ke.kanten('r', 'o', 'R', 2);
  ke.zeichne(c);
  re(c, KESSEL.x - 8, KESSEL.y - 5, 17, 5, 'k');                                       // Rand mit Blick auf das Öl
  re(c, KESSEL.x - 7, KESSEL.y - 4, 15, 3, 'o'); re(c, KESSEL.x - 6, KESSEL.y - 4, 13, 2, 'O'); re(c, KESSEL.x - 6, KESSEL.y - 4, 13, 1, 'k');
  re(c, KESSEL.x + 1, KESSEL.y - 3, 4, 1, 'y'); re(c, KESSEL.x - 4, KESSEL.y - 3, 2, 1, '1'); re(c, KESSEL.x + 7, KESSEL.y - 3, 1, 2, 'w');
  re(c, KESSEL.x + 3, KESSEL.y + 1, 3, 1, 'w');                                        // Glanz auf dem Kupfer
  linie(c, KESSEL.x - 3, KESSEL.y - 3, KESSEL.x - 8, KESSEL.y - 11, 'k'); linie(c, KESSEL.x - 2, KESSEL.y - 3, KESSEL.x - 7, KESSEL.y - 11, 'H');   // Kelle
  grasbueschel(c, 48, 64);
}

registriereGebaeude('salbenkueche', {
  hoehe: 20, rand: 8,
  zeichne: zeichneSalbenkueche,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    glut(c, FEUER.x, FEUER.y, FEUER.b, FEUER.h, t, geb.id);
    /* feiner Dampf über dem Kessel */
    for (let i = 0; i < 3; i++) {
      const a = (t * 0.25 + i / 3 + geb.id * 0.21) % 1;
      if (a > 0.85) continue;
      const xx = KESSEL.x - 3 + i * 3 + Math.round(Math.sin(a * 6 + i) * 1.5 + a * 4), yy = KESSEL.y - 6 - Math.round(a * 14);
      re(c, xx, yy, a < 0.4 ? 1 : 2, a < 0.4 ? 2 : 1, a < 0.5 ? 'W' : 'q');
    }
  },
  licht(geb, z) {
    const l = [{ x: 9, y: 41, r: 8 }];
    if (laeuft(geb, z)) l.push({ x: 56, y: 59, r: 10 });
    return l;
  }
});

/* ---------- Münzprägerei ----------
   Fester Bau aus hellen Quadern mit Eckpfeilern und Ziegeldach, auf dem First ein goldener Knauf. In der Mitte eine
   eiserne Gittertür, darüber eine rote Tafel mit Goldmünze, links und rechts vergitterte Fenster. Vorn rechts der
   Amboss mit dem Prägestock auf dem Holzklotz, links eine offene Truhe voller Münzen. */

const PRAEGE = { x: 52, y: 44 };                               // Oberkante des Prägestocks
const MUENZE_TAFEL = [
  'kkkkkkkkkkk', 'kMmmmmmmmmk', 'kMmkkkkkmmk', 'kMkaaaawkmk', 'kMkaAAAakmk', 'kMkaAAAakmk', 'kMkaaaaakmk', 'kMmkkkkkmmk', 'kMMMMMMMMMk', 'kkkkkkkkkkk'
];

function gitterfenster(c, x, y, b, h) {
  kasten(c, x, y, b, h, 'x'); re(c, x + 1, y + 1, b - 2, 2, 'N');
  for (let xx = x + 2; xx < x + b - 1; xx += 2) re(c, xx, y + 1, 1, h - 2, 'I');
  re(c, x + 1, y + Math.floor(h / 2), b - 2, 1, 'E');
  re(c, x - 1, y + h - 1, b + 2, 3, 'k'); re(c, x, y + h - 1, b, 1, 'q'); re(c, x, y + h, b, 1, 's');
}

function hammer(c, oben) {      // oben = true: erhoben
  if (oben) {
    re(c, 56, 32, 3, 12, 'k'); re(c, 57, 33, 1, 10, 'H');            // Stiel
    re(c, 53, 29, 9, 5, 'k'); re(c, 54, 30, 7, 3, 'E'); re(c, 54, 30, 7, 1, 'i');
  } else {
    re(c, 56, 38, 3, 8, 'k'); re(c, 57, 39, 1, 6, 'H');
    re(c, 50, 38, 8, 5, 'k'); re(c, 51, 39, 6, 3, 'E'); re(c, 51, 39, 6, 1, 'i');
  }
}

function zeichneMuenze(c, info) {
  const zf = info.zufall;
  re(c, 1, 28, 62, 36, 'k');
  quader(c, 2, 29, 60, 34, zf, TRAVERTIN, 6, 12);
  re(c, 2, 29, 60, 2, 's'); raster(c, 2, 31, 60, 1, 's');
  re(c, 2, 60, 60, 3, 's'); re(c, 2, 60, 60, 1, 'S');
  pfeiler(c, 2, 32, 5, 32); pfeiler(c, 57, 32, 5, 32);
  /* Gittertür */
  re(c, 23, 40, 18, 24, 'k'); re(c, 24, 41, 16, 23, 'x'); re(c, 24, 52, 16, 12, 'N'); re(c, 24, 60, 16, 4, 'z');
  re(c, 28, 50, 6, 4, 'A'); re(c, 29, 50, 4, 1, 'a');                               // Truhe drinnen
  for (let xx = 25; xx < 40; xx += 3) re(c, xx, 41, 1, 22, 'I');
  for (const yy of [45, 55]) { re(c, 24, yy, 16, 1, 'E'); re(c, 24, yy - 1, 16, 1, 'I'); }
  re(c, 36, 50, 3, 3, 'k'); re(c, 37, 51, 1, 1, 'a');                               // Schloss
  sturz(c, 21, 37, 22, 'stein');
  schwelle(c, 21, 61, 22);
  ding(c, MUENZE_TAFEL, 27, 30);
  gitterfenster(c, 9, 40, 10, 10); gitterfenster(c, 45, 40, 10, 10);
  /* offene Truhe mit Münzen */
  re(c, 6, 49, 14, 5, 'k'); re(c, 7, 50, 12, 3, 'n'); re(c, 7, 50, 12, 1, 'b');       // Deckel steht offen
  re(c, 6, 54, 14, 10, 'k'); re(c, 7, 55, 12, 8, 'b'); re(c, 7, 55, 12, 1, 'e'); re(c, 7, 58, 12, 1, 'A'); re(c, 12, 57, 2, 3, 'a');
  re(c, 7, 53, 12, 2, 'a'); re(c, 8, 52, 9, 1, 'a'); re(c, 9, 52, 1, 1, 'w'); re(c, 13, 53, 1, 1, 'w'); re(c, 16, 53, 1, 1, 'A'); re(c, 10, 54, 1, 1, 'A');
  /* Amboss mit Prägestock auf dem Holzklotz */
  re(c, 45, 56, 14, 8, 'k'); re(c, 46, 57, 12, 7, 'b'); re(c, 46, 57, 12, 1, 'e'); re(c, 46, 57, 1, 7, 'B'); re(c, 50, 60, 4, 1, 'B');
  const am = blatt(43, 47, 18, 11);
  am.re('I', 46, 49, 12, 3); am.re('I', 44, 49, 2, 2); am.re('I', 49, 52, 6, 2); am.re('I', 47, 54, 10, 2);
  am.umriss(); am.kanten('I', 'i', 'E'); am.zeichne(c);
  re(c, 46, 49, 12, 1, 'W');
  re(c, PRAEGE.x - 1, PRAEGE.y, 4, 6, 'k'); re(c, PRAEGE.x, PRAEGE.y + 1, 2, 4, 'I'); re(c, PRAEGE.x + 1, PRAEGE.y + 1, 1, 4, 'i');   // Prägestock
  re(c, 58, 52, 4, 3, 'k'); re(c, 59, 53, 2, 1, 'a');                               // Rohlinge
  if (info.variante !== 'an') hammer(c, false);
  /* Dach mit goldenem Knauf */
  dach(c, -2, -12, 68, 42, zf, ZIEGEL, 15);
  re(c, 29, -16, 6, 6, 'k'); re(c, 30, -15, 4, 4, 'a'); re(c, 32, -15, 1, 1, 'w'); re(c, 30, -12, 4, 1, 'A');
  moos(c, 6, 27, 18, zf, 2);
}

registriereGebaeude('muenzpraegerei', {
  hoehe: 18, rand: 8,
  zeichne: zeichneMuenze,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* ein Schlag etwa alle 1,4 Sekunden: Hammer oben, saust herab, ein goldener Blitz am Stock */
    const a = (t * 0.7 + geb.id * 0.23) % 1;
    hammer(c, a < 0.7);
    if (a >= 0.7 && a < 0.8) { re(c, PRAEGE.x - 2, PRAEGE.y + 1, 1, 1, 'Z'); re(c, PRAEGE.x + 3, PRAEGE.y, 1, 1, 'a'); re(c, PRAEGE.x + 4, PRAEGE.y + 2, 1, 1, 'Z'); }
  },
  licht: [{ x: 32, y: 50, r: 10 }]
});

/* ---------- Weide (4 × 4, flach) ----------
   Ein Zaun aus Pfählen mit zwei Riegeln, vorn in der Mitte offen (ein Gatter steht offen). Hinten links ein
   Unterstand mit Strohdach, rechts die hölzerne Tränke. Das Gras darin ist der Boden selbst (wechselt mit der
   Jahreszeit), nur ein paar Büschel und zertretene Stellen kommen dazu.

   Vier Arten nach g.rezept (Reihenfolge wie in daten/gebaeude.js): 0 Rinder (braun, Heuhaufen), 1 Schafe (weiß,
   Schurbank mit Vlies, Hirtenstab am Zaun), 2 Pferde (braun mit dunkler Mähne, Heuraufe, Decke über dem Zaun),
   3 Milch (gefleckte Kühe, Melkschemel, Kannen und Eimer). Mit der Ausbaustufe werden es mehr Tiere.

   Varianten: 'r0' … 'r3' = Art im Spiel (die Tiere fehlen im festen Bild und grasen in der Bewegung),
   '0' … '3' = Art mit stehenden Tieren im festen Bild (Prüfblatt), '' = Rinder mit Tieren (Baumenü). */

const WEIDE_ARTEN = ['rind', 'schaf', 'pferd', 'milch'];
const TIER_ZAHL = { rind: [3, 5, 7], schaf: [4, 6, 8], pferd: [3, 4, 6], milch: [3, 5, 7] };
const TIER_PLAETZE = [   // x, y (linke obere Ecke des Platzes), 1 = blickt nach links
  [26, 50, 0], [66, 44, 1], [44, 72, 0], [86, 68, 1], [14, 90, 0], [92, 92, 1], [60, 94, 0], [100, 56, 1]
];
const TIER_MASS = { rind: [20, 14], milch: [20, 14], pferd: [21, 17], schaf: [15, 11] };

function weideArt(variante) {
  const m = /^r?([0-3])/.exec(String(variante || ''));
  return { art: WEIDE_ARTEN[m ? Number(m[1]) : 0], tiere: !/^r/.test(String(variante || '')) };
}

/** Bild eines Tiers: pose 0 = steht mit erhobenem Kopf, 1 = grast, 2 = grast und schlägt mit dem Schwanz. */
function tierBild(art, pose, links) {
  const [W, H] = TIER_MASS[art];
  return merkbild('tier-' + art + pose + (links ? 'l' : 'r'), W, H, (m) => {
    const bl = blatt(0, 0, W, H);
    const R = (f, x, y, b = 1, h = 1) => bl.re(f, links ? W - x - b : x, y, b, h);
    const unten = pose > 0;
    if (art === 'schaf') {
      R('q', 2, 2, 9, 5); R('q', 3, 1, 7, 1); R('q', 3, 7, 7, 1);
      for (const x of [3, 5, 8, 9]) R('z', x, 8, 1, 2);
      R('q', 1, pose === 2 ? 2 : 3, 1, 2);                                     // Schwänzchen
      if (unten) { R('z', 11, 5, 2, 3); R('z', 10, 4, 1, 2); } else { R('z', 10, 1, 3, 3); R('z', 9, 1, 1, 1); }
      bl.umriss();
      bl.kanten('q', 'W', '4');
      bl.jedes('q', (x, y) => ((x + y * 2) % 5 === 0 ? '0' : null));
      if (!unten) R('W', 12, 2);                                               // Auge
    } else if (art === 'pferd') {
      R('e', 3, 6, 11, 5); R('e', 4, 5, 9, 1); R('e', 4, 11, 9, 1);
      R('B', 4, 12, 2, 4); R('B', 6, 12, 1, 4); R('B', 10, 12, 1, 4); R('B', 12, 12, 2, 4);
      R('N', 2, 6, 1, 6); R('N', pose === 2 ? 0 : 1, 9, 1, 4);
      if (unten) { R('e', 13, 6, 2, 3); R('e', 14, 9, 2, 3); R('e', 15, 11, 3, 4); }
      else { R('e', 13, 2, 3, 5); R('e', 15, 1, 5, 3); R('e', 15, 0, 1, 1); }
      bl.umriss();
      bl.kanten('e', 'H', 'b');
      if (unten) { R('N', 13, 6, 1, 4); R('N', 14, 9, 1, 2); R('x', 16, 12); R('B', 16, 14, 2, 1); }
      else { R('N', 13, 1, 1, 6); R('x', 17, 1); R('B', 19, 3, 1, 1); }
      R('H', 6, 6, 5, 1); R('B', 5, 12, 1, 4); R('B', 13, 12, 1, 4);
    } else {
      const f = art === 'milch' ? 'W' : 'n', hell = art === 'milch' ? 'W' : 'b', dunkel = art === 'milch' ? '4' : 'N';
      R(f, 3, 4, 12, 6); R(f, 4, 3, 9, 1); R(f, 4, 10, 10, 1);
      R(dunkel, 4, 11, 2, 2); R(dunkel, 7, 11, 1, 2); R(dunkel, 10, 11, 1, 2); R(dunkel, 12, 11, 2, 2);
      R(f, 2, 4, 1, 5); R('N', pose === 2 ? 0 : 1, pose === 2 ? 6 : 8, 2, 2);  // Schwanz mit Quaste
      if (unten) { R(f, 14, 6, 2, 3); R(f, 15, 8, 3, 4); } else { R(f, 14, 3, 2, 4); R(f, 15, 1, 4, 4); R(f, 14, 1, 1, 2); }
      bl.umriss();
      bl.kanten(f, hell, dunkel);
      if (art === 'milch') { R('x', 6, 4, 3, 3); R('x', 11, 5, 2, 2); R('x', 4, 7, 2, 2); R('x', 9, 8, 2, 1); R('1', 10, 10, 2, 1); }
      else R('b', 5, 4, 7, 1);
      if (unten) { R('x', 16, 9); R(art === 'milch' ? '1' : 'e', 16, 11, 2, 1); }
      else { R('x', 17, 2); R(art === 'milch' ? '1' : 'e', 17, 4, 2, 1); R(art === 'milch' ? 'x' : 'N', 15, 1, 1, 1); if (art === 'rind') { R('q', 15, 0); R('q', 18, 0); } }
      if (unten && art === 'rind') { R('q', 15, 7); R('q', 17, 7); }
    }
    bl.zeichne(m);
  });
}

/** Die Tiere der Weide; t = null → feste Haltung (abwechselnd stehend und grasend). */
function tiere(c, art, stufe, t, id) {
  const zahl = TIER_ZAHL[art][Math.max(0, Math.min(2, (stufe || 1) - 1))];
  const plaetze = TIER_PLAETZE.slice(0, zahl).map((p, i) => ({ p, i })).sort((a, b) => a.p[1] - b.p[1]);
  for (const { p: [x, y, links], i } of plaetze) {
    let pose = i % 2;
    if (t !== null) {
      const a = (t / (9 + i * 1.7) + i * 0.37 + id * 0.11) % 1;          // jedes Tier in seinem eigenen Takt
      pose = a < 0.3 ? 0 : (Math.floor(t * 1.6 + i) % 3 === 0 ? 2 : 1);
    }
    const [W, H] = TIER_MASS[art];
    c.drawImage(tierBild(art, pose, !!links), x + (art === 'schaf' ? 3 : 0), y + (17 - H) - 3);
  }
}

function pfahl(c, x, fuss) {          // Zaunpfahl, 4 breit, 10 hoch
  re(c, x, fuss - 10, 4, 10, 'k'); re(c, x + 1, fuss - 9, 2, 8, 'b'); re(c, x + 2, fuss - 9, 1, 8, 'e'); re(c, x + 1, fuss - 9, 2, 1, 'H');
}
function riegel(c, x0, x1, y) { re(c, x0, y, x1 - x0, 3, 'k'); re(c, x0, y + 1, x1 - x0, 1, 'b'); }
function riegelSenk(c, x, y0, y1) { re(c, x, y0, 3, y1 - y0, 'k'); re(c, x + 1, y0, 1, y1 - y0, 'b'); }

function zaun(c) {
  /* hinten */
  riegel(c, 2, 126, -1); riegel(c, 2, 126, 3);
  for (let x = 1; x <= 123; x += 17.5) pfahl(c, Math.round(x), 6);
  /* Seiten */
  riegelSenk(c, 2, 0, 124); riegelSenk(c, 123, 0, 124);
  for (let y = 23; y < 124; y += 17) { pfahl(c, 1, y); pfahl(c, 122, y); }
  /* vorn, in der Mitte das offene Gatter */
  riegel(c, 2, 56, 119); riegel(c, 2, 56, 123); riegel(c, 73, 126, 119); riegel(c, 73, 126, 123);
  for (const x of [1, 18, 36, 53, 72, 90, 107, 123]) pfahl(c, x, 127);
  re(c, 73, 98, 3, 20, 'k'); re(c, 74, 99, 1, 18, 'b');                         // Gatter steht nach innen offen
  re(c, 69, 97, 7, 3, 'k'); re(c, 70, 98, 5, 1, 'e'); re(c, 69, 103, 7, 3, 'k'); re(c, 70, 104, 5, 1, 'b');
  re(c, 69, 97, 3, 12, 'k'); re(c, 70, 98, 1, 10, 'e');
}

function unterstand(c, zf) {
  /* Rückwand aus Brettern, Stroh am Boden, zwei Pfosten, Strohdach */
  re(c, 7, 14, 38, 22, 'k');
  bretterwand(c, 8, 15, 36, 20, zf, HOLZ_DUNKEL, 4);
  re(c, 8, 15, 36, 4, 'N');
  re(c, 8, 30, 36, 5, 'Y'); rauschen(c, 8, 30, 36, 5, 'yA', 0.3, zf);
  pfosten(c, 7, 16, 4, 21); pfosten(c, 41, 16, 4, 21);
  strohdach(c, 3, -6, 46, 24, zf);
}

function traenke(c, x, y) {
  re(c, x, y, 26, 10, 'k'); re(c, x + 1, y + 1, 24, 8, 'b'); re(c, x + 1, y + 1, 24, 1, 'e');
  re(c, x + 3, y + 3, 20, 4, 'c'); re(c, x + 3, y + 3, 20, 1, 'C'); re(c, x + 15, y + 4, 4, 1, 'l'); re(c, x + 6, y + 5, 2, 1, 'l');
  re(c, x + 1, y + 7, 24, 1, 'B');
  re(c, x + 2, y + 10, 2, 2, 'k'); re(c, x + 22, y + 10, 2, 2, 'k');
}

function zeichneWeide(c, info) {
  const zf = info.zufall, { art, tiere: mitTieren } = weideArt(info.variante);
  /* zertretene Stellen an Tränke und Gatter, Büschel im Gras */
  bodenfleck(c, 84, 34, 40, 26, 'e', zf, 'dO');
  bodenfleck(c, 52, 100, 26, 20, 'e', zf, 'd');
  bodenfleck(c, 8, 34, 42, 14, 'e', zf, 'dY');
  for (let i = 0; i < 26; i++) {
    const x = 8 + Math.floor(zf() * 110), y = 44 + Math.floor(zf() * 70);
    if (x > 80 && y < 60) continue;
    re(c, x, y, 1, 2, 'G'); re(c, x + 1, y - 1, 1, 3, zf() < 0.5 ? 'h' : 'O'); re(c, x + 2, y, 1, 2, 'G');
    if (zf() < 0.2) re(c, x + 1, y - 2, 1, 1, zf() < 0.5 ? 'w' : '1');
  }
  zaun(c);
  unterstand(c, zf);
  traenke(c, 92, 38);
  /* Dinge je Art */
  if (art === 'rind') {
    re(c, 12, 27, 20, 8, 'k'); re(c, 13, 28, 18, 6, 'y'); re(c, 13, 28, 18, 1, 'w'); raster(c, 13, 31, 18, 3, 'Y');   // Heuhaufen
  } else if (art === 'schaf') {
    re(c, 50, 28, 18, 4, 'k'); re(c, 51, 29, 16, 1, 'e'); re(c, 52, 32, 2, 5, 'k'); re(c, 64, 32, 2, 5, 'k');           // Schurbank
    re(c, 52, 22, 13, 7, 'k'); re(c, 53, 23, 11, 5, 'q'); re(c, 53, 23, 11, 1, 'W'); re(c, 55, 25, 1, 1, '4'); re(c, 60, 24, 1, 1, '0');
    re(c, 117, 80, 2, 34, 'k'); re(c, 118, 80, 1, 33, 'H'); re(c, 116, 77, 5, 3, 'k'); re(c, 117, 78, 3, 1, 'H'); re(c, 119, 80, 2, 3, 'k');   // Hirtenstab
  } else if (art === 'pferd') {
    re(c, 52, 14, 22, 12, 'k'); re(c, 53, 15, 20, 10, 'B');                                                              // Heuraufe
    for (let xx = 54; xx < 72; xx += 3) re(c, xx, 15, 1, 10, 'b');
    re(c, 53, 14, 20, 5, 'y'); re(c, 53, 14, 20, 1, 'w'); raster(c, 53, 17, 20, 2, 'Y');
    re(c, 54, 26, 2, 6, 'k'); re(c, 70, 26, 2, 6, 'k');
    re(c, 84, -2, 14, 12, 'k'); re(c, 85, -1, 12, 10, 'm'); re(c, 85, -1, 12, 1, 'M'); re(c, 85, 7, 12, 1, 'a'); re(c, 85, -1, 1, 10, 'M');   // Decke
  } else {
    re(c, 50, 30, 8, 3, 'k'); re(c, 51, 31, 6, 1, 'e'); re(c, 51, 33, 1, 3, 'k'); re(c, 56, 33, 1, 3, 'k'); re(c, 53, 33, 1, 4, 'k');   // Melkschemel
    ding(c, KANNE, 60, 24); ding(c, KANNE, 66, 26);
    re(c, 72, 30, 8, 7, 'k'); re(c, 73, 31, 6, 5, 'b'); re(c, 73, 31, 6, 1, 'W'); re(c, 73, 33, 6, 1, 'B');           // Eimer mit Milch
  }
  if (mitTieren) tiere(c, art, info.stufe, null, 0);
}

registriereGebaeude('weide', {
  hoehe: 10, rand: 6,
  zeichne: zeichneWeide,
  /* g.rezept wählt die Art (0 Rinder, 1 Schafe, 2 Pferde, 3 Milch). holeSpriteFuer fragt die Variante bei jedem
     Bild, darum wechselt das Bild sofort, wenn der Spieler auf der Gebäudekarte etwas anderes wählt. */
  variante(geb) { return 'r' + Math.max(0, Math.min(3, geb.rezept | 0)); },
  animation(c, geb, t) {
    const art = WEIDE_ARTEN[Math.max(0, Math.min(3, geb.rezept | 0))];
    tiere(c, art, geb.stufe, t, geb.id || 0);
  }
});
