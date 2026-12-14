/* Grafik-Gruppe C: die zehn Handwerksbetriebe. Alle stehen auf 2 × 2 Kacheln (64 × 64 Weltpixel).
   Mühle, Bäckerei, Sägewerk, Steinmetz, Ziegelei, Kelterei, Ölpresse, Schmelze, Schmied, Bogner.

   Aufbau der Datei:
     1. Helfer      – Rechtecke, das „Blatt“ für runde Formen, Erkennen ob ein Betrieb läuft
     2. Bausteine   – Wände (Putz, Bruchstein, Quader, Bretter, Ziegel), Dächer, Türen, Fenster, Schornstein
     3. Dinge       – Fässer, Säcke, Amphoren, Körbe … als Zeichen-Karten (ein Zeichen = eine Palettenfarbe)
     4. Bewegtes    – Rauch, Glut, Funken
     5. Gebäude     – je Betrieb eine Zeichenfunktion, darunter gleich seine Anmeldung

   Maße: Ursprung (0,0) = linke obere Ecke der Grundfläche, y wächst nach unten. Die Vorderwand endet bei y = 64,
   die Tür (oder der offene Eingang) liegt unten in der Mitte bei x = 32. Darüber liegt das Dach von oben gesehen.
   Licht kommt von oben rechts: rechte Kanten hell, linke dunkel. Nur ganze Pixel, nur Farben der Palette.

   Damit man die zehn Betriebe auf einen Blick auseinanderhält, hat jeder eine eigene Form:
     Mühle      Bruchstein-Speicher mit höherem Dach, daneben offene Halle mit Esel am Mühlstein
     Bäckerei   helles Putzhaus, rechts der Kuppelofen mit Schornstein, Brote im Ladenfenster
     Sägewerk   offene Holzhalle mit Giebel nach vorn, Stamm auf dem Sägebock, Bretterstapel
     Steinmetz  Quaderhaus mit flachem Plattendach, rechts offener Hof mit Blöcken
     Ziegelei   links Trockenschuppen mit Strohdach, rechts der gemauerte Brennofen
     Kelterei   Putzhaus mit Walmdach, Rundbogentor, links Weinlaube über Fässern, rechts die Spindelpresse
     Ölpresse   gekalkter Würfel mit flacher Dachterrasse (Oliven trocknen), Ölmühle, Amphoren im Gestell
     Schmelze   rußiges Bruchsteinhaus mit Pultdach, rechts der hohe Schachtofen aus Lehm, Erz- und Kohlehaufen
     Schmied    Quaderbau mit dunklem Schindeldach, vorn weit offen: Esse, Amboss, Waffen; großer Schornstein
     Bogner     Bretterhaus mit Walmdach aus Schindeln, Bögen an der Wand, links der Schießplatz mit Zielscheibe und Wimpel

   Bewegung: Rauch, Glut und Arbeit gibt es nur, wenn der Betrieb läuft (betriebZustand(z, geb).laeuft).
   Teile, die sich bewegen (Esel, Säge), fehlen dann im festen Bild (Variante 'an') und werden je Bild gezeichnet. */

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
   5. Gebäude
   ===================================================================================== */

/* ---------- Mühle ----------
   Links ein kleiner Speicher aus Bruchstein, rechts die offene Mühlenhalle: In ihr steht der sanduhrförmige
   römische Mühlstein, ein Esel geht im Kreis und dreht ihn am Göpelbalken. */

const ESEL = [      // schaut nach rechts, 13 breit, 10 hoch
  [
    '.........k.k.', '.........kSkk', '.kkkkkkkkkSSk', 'kzSSSbSSSSkSk', 'kzSsssssSSSqk', 'kkSSSSSSSkkk.',
    '.kSkkkkkSk...', '.kzk...kzk...', '.kzk...kzk...', '.kkk...kkk...'
  ],
  [
    '.........k.k.', '.........kSkk', '.kkkkkkkkkSSk', 'kzSSSbSSSSkSk', 'kzSsssssSSSqk', 'kkSSSSSSSkkk.',
    '.kSkkkkkSk...', '..kzk.kzk....', '..kzk.kzk....', '..kkk.kkk....'
  ]
];
const MUEHLE_MITTE = { x: 42, y: 57, rx: 10, ry: 4 };       // Kreisbahn des Esels (Fußpunkte)
const MUEHLSTEIN = { x: 32, y: 36, b: 21, h: 26 };          // Ausschnitt des festen Bildes, den die Bewegung neu zeichnet

/** Der Mühlstein: Sockel, darauf die „Sanduhr“ aus Lavastein mit Holzrahmen für den Balken. Mitte bei x = 42. */
function muehlstein(c) {
  const bl = blatt(31, 35, 23, 28);
  bl.ellipse('s', 42, 57, 9.5, 3.5);                                // Sockel: Oberseite
  bl.re('s', 33, 57, 19, 3); bl.ellipse('s', 42, 59.5, 9.5, 2);      // Sockel: Rand
  const halb = [4, 5, 5, 4, 4, 3, 3, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5];  // halbe Breite der Sanduhr je Zeile ab y = 38
  for (let i = 0; i < halb.length; i++) bl.re('5', 42 - halb[i], 38 + i, halb[i] * 2 + 1, 1);
  bl.umriss();
  bl.kanten('5', '4', 'E', 2);
  bl.jedes('s', (x, y) => (y >= 58 ? (x > 48 ? 's' : 'S') : y <= 54 ? 'q' : null));
  bl.zeichne(c);
  re(c, 39, 38, 7, 1, 'y'); re(c, 40, 37, 5, 1, 'k'); re(c, 40, 38, 2, 1, 'w');   // Korn im Trichter
  re(c, 38, 45, 9, 4, 'k'); re(c, 39, 46, 7, 2, 'b'); re(c, 39, 46, 7, 1, 'e');   // Holzrahmen an der Taille
  re(c, 34, 60, 17, 1, 'z');
  re(c, 37, 55, 3, 1, 'W'); re(c, 45, 56, 2, 1, 'W');                             // Mehlstaub auf dem Sockel
}

/** Esel am Göpelbalken. winkel = Stellung auf der Kreisbahn, schritt = 0 | 1. Zeichnet Balken und Esel;
    steht der Esel hinter dem Mühlstein, muss dieser danach noch einmal darüber gezeichnet werden. */
function goepel(c, winkel, schritt) {
  const m = MUEHLE_MITTE;
  const fx = Math.round(m.x + Math.cos(winkel) * m.rx), fy = Math.round(m.y + Math.sin(winkel) * m.ry);
  const nachLinks = Math.sin(winkel) > 0;                           // vorn läuft er nach links, hinten nach rechts
  linie(c, 42, 47, fx + (nachLinks ? 1 : -1), fy - 7, 'n');
  ding(c, ESEL[schritt], fx - 6, fy - 9, null, nachLinks);
  re(c, fx - 4, fy, 9, 1, 'D');                                     // Schatten unter dem Esel
  return Math.sin(winkel) < 0;
}

function zeichneMuehle(c, info) {
  const zf = info.zufall;
  /* --- Halle: Rückwand im Schatten, gestampfter Boden mit ausgetretener Kreisbahn --- */
  re(c, 20, 31, 44, 33, 'k');
  re(c, 21, 32, 42, 18, 'x'); re(c, 21, 40, 42, 10, 'N'); raster(c, 21, 39, 42, 1, 'N');
  re(c, 21, 50, 42, 14, 'd'); re(c, 21, 50, 42, 1, 'D');
  rauschen(c, 21, 51, 42, 13, 'De', 0.08, zf);
  const bahn = blatt(27, 51, 32, 13);
  bahn.ellipse('e', 42, 57, 14, 5.5); bahn.ellipse('d', 42, 57, 9, 2.6);
  bahn.jedes('e', (x, y) => ((x + y) % 3 === 0 ? 'd' : null));
  bahn.jedes('d', () => null);
  bahn.zeichne(c);
  /* Säcke hinten an der Wand */
  ding(c, SACK, 50, 40, { t: 'T', T: '9' }); ding(c, SACK, 26, 41, { t: 'T', T: '9' });
  re(c, 49, 37, 4, 4, 'k'); re(c, 50, 38, 2, 2, 'T');
  muehlstein(c);
  if (info.variante !== 'an') goepel(c, 2.45, 0);                   // ruhender Esel vorn links
  /* Pfeiler und Sturzbalken */
  pfeiler(c, 59, 32, 5, 32);
  re(c, 20, 31, 44, 4, 'k'); re(c, 21, 32, 42, 2, 'b'); re(c, 21, 32, 42, 1, 'B'); re(c, 21, 33, 42, 1, 'e');
  for (let xx = 27; xx < 60; xx += 9) re(c, xx, 33, 2, 1, 'b');

  /* --- Speicher aus Bruchstein --- */
  re(c, 1, 26, 22, 38, 'k');
  bruchstein(c, 2, 27, 20, 36, zf);
  re(c, 2, 27, 20, 2, 'z'); raster(c, 2, 29, 20, 1, 'z');           // Schatten unter der Traufe
  re(c, 2, 29, 1, 34, 'z'); re(c, 21, 31, 1, 32, 's');
  fenster(c, 7, 34, 10, 10, { laden: ['n', 'N'], ladenB: 4 });
  /* alter Mühlstein lehnt an der Wand, davor Säcke */
  const st = blatt(2, 49, 15, 15);
  st.ellipse('5', 9, 56.5, 6, 6.5);
  st.umriss(); st.kanten('5', '4', 'E');
  st.zeichne(c);
  re(c, 8, 55, 3, 3, 'k'); re(c, 9, 56, 1, 1, 'z'); re(c, 6, 52, 2, 1, 'E'); re(c, 11, 60, 2, 1, 'E'); re(c, 5, 58, 1, 2, 'E');
  ding(c, SACK, 12, 55);
  ding(c, SACK_LIEGEND, 8, 61);
  re(c, 20, 63, 2, 1, 'W'); re(c, 23, 64, 3, 1, 'W'); re(c, 18, 66, 2, 1, 'W');   // verschüttetes Mehl

  /* --- Dächer: Pultdach der Halle, darüber das höhere Dach des Speichers --- */
  dach(c, 19, -6, 48, 38, zf, ZIEGEL, 0);
  dach(c, -3, -16, 27, 43, zf, ZIEGEL, 15);
  moos(c, 24, 28, 38, zf, 4);
  grasbueschel(c, 1, 64); grasbueschel(c, 63, 64);
}

registriereGebaeude('muehle', {
  hoehe: 18, rand: 6,
  zeichne: zeichneMuehle,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* eine Runde in etwa 14 Sekunden */
    const winkel = t * 0.45 + geb.id;
    const hinten = goepel(c, winkel, Math.floor(t * 2.5) % 2);
    if (hinten) {
      const s = MUEHLSTEIN;
      c.drawImage(merkbild('muehlstein', s.b, s.h, (m) => { m.translate(-s.x, -s.y); muehlstein(m); }), s.x, s.y);
    }
  },
  licht: [{ x: 12, y: 39, r: 9 }]
});

/* ---------- Bäckerei ----------
   Helles Putzhaus mit Ladenfenster (Brote in der Auslage, Markise). Rechts angebaut der Kuppelofen
   auf gemauertem Unterbau mit Schornstein. */

const OFENMUND = { x: 53, y: 45, b: 7, h: 3 };              // Glut im Backofen

function zeichneBaeckerei(c, info) {
  const zf = info.zufall;
  putzwand(c, 1, 28, 47, 36, zf, { sockel: 4, risse: [[43, 40]] });

  /* Tür mit Holzsturz */
  tuer(c, 25, 37, 15, 27, { ecke: 'p' });
  sturz(c, 23, 34, 19);
  schwelle(c, 23, 61, 19);

  /* Ladenfenster: innen dunkel, Brote auf zwei Brettern, davor die Theke */
  kasten(c, 4, 39, 18, 13, 'b');
  re(c, 6, 41, 14, 9, 'x'); re(c, 6, 45, 14, 1, 'b'); re(c, 6, 46, 14, 4, 'N');
  ding(c, BROT, 6, 41); ding(c, BROT, 13, 41);
  ding(c, BROT, 8, 46, { y: 'Y', Y: 'A', A: 'b' }); ding(c, BROT, 14, 46);
  re(c, 2, 51, 22, 4, 'k'); re(c, 3, 52, 20, 2, 'b'); re(c, 3, 52, 20, 1, 'e');           // Theke
  re(c, 4, 55, 2, 3, 'k'); re(c, 20, 55, 2, 3, 'k');                                      // Knaggen
  /* Markise: gestreiftes Tuch an einer Stange */
  re(c, 2, 32, 22, 7, 'k');
  for (let i = 0; i < 20; i++) {
    const rot = Math.floor(i / 3) % 2 === 0;
    re(c, 3 + i, 33, 1, 5, rot ? 'm' : 't');
    re(c, 3 + i, 33, 1, 1, rot ? 'M' : 'T');
    if (i % 3 === 1) re(c, 3 + i, 38, 1, 1, rot ? 'M' : 't'); else if (i % 3 !== 1) re(c, 3 + i, 38, 1, 1, 'k');
  }
  re(c, 3, 39, 20, 1, 'k');
  for (let i = 1; i < 20; i += 3) re(c, 3 + i, 39, 1, 1, Math.floor(i / 3) % 2 === 0 ? 'M' : 'T');
  /* Brotkorb und Mehlsack unter der Theke */
  ding(c, KORB, 2, 58, { v: 'y', V: 'Y' });
  ding(c, SACK, 13, 55);
  /* Brotschieber lehnt rechts neben der Tür */
  re(c, 42, 44, 3, 20, 'k'); re(c, 43, 45, 1, 19, 'e');
  re(c, 41, 37, 5, 8, 'k'); re(c, 42, 38, 3, 6, 'H'); re(c, 42, 38, 1, 6, 'Y');

  /* Dach */
  dach(c, -3, -14, 54, 44, zf, ZIEGEL, 16);
  moos(c, 0, 25, 30, zf, 3);

  /* --- Kuppelofen --- */
  /* Schornstein steht hinter der Kuppel */
  kasten(c, 53, 20, 8, 16, 's');
  re(c, 54, 21, 1, 14, 'S'); re(c, 59, 21, 1, 14, 'q');
  for (let yy = 25; yy < 35; yy += 4) re(c, 54, yy, 6, 1, 'S');
  re(c, 52, 18, 10, 4, 'k'); re(c, 53, 19, 8, 2, 'q'); re(c, 53, 20, 8, 1, 's');
  re(c, 55, 19, 4, 1, 'x');
  raster(c, 54, 22, 6, 3, 'z');                                                           // Ruß
  /* Unterbau aus Stein mit Holzfach */
  re(c, 44, 51, 25, 13, 'k');
  bruchstein(c, 45, 52, 23, 11, zf);
  re(c, 52, 55, 9, 9, 'k'); re(c, 53, 56, 7, 8, 'x');
  re(c, 52, 55, 1, 1, 'S'); re(c, 60, 55, 1, 1, 'S');
  for (const [hx, hy] of [[53, 60], [56, 60], [54, 57], [57, 57]]) { re(c, hx, hy, 4, 4, 'k'); re(c, hx + 1, hy + 1, 2, 2, 'e'); re(c, hx + 1, hy + 1, 1, 2, 'b'); }
  /* Kuppel aus Lehm */
  const ku = blatt(42, 30, 29, 24);
  ku.ellipse('P', 56, 52, 11.5, 19, 51);
  ku.umriss();
  ku.kanten('P', 'p', 'T', 2);
  ku.jedes('P', (x, y) => (zf() < 0.07 ? 'T' : zf() < 0.04 ? 'p' : null));
  ku.zeichne(c);
  re(c, 44, 50, 25, 3, 'k'); re(c, 45, 50, 23, 1, 'q'); re(c, 45, 51, 23, 1, 's');        // Ofenplatte
  /* Ofenmund: gemauerter Bogen, innen dunkel */
  const mu = blatt(49, 39, 15, 12);
  mu.ellipse('r', 56, 49, 6, 8.5, 49);
  mu.umriss();
  mu.jedes('r', (x, y) => ((x + y * 2) % 4 === 0 ? 'R' : (x + y) % 5 === 0 ? 'o' : null));
  mu.zeichne(c);
  const mi = blatt(51, 41, 11, 9);
  mi.ellipse('x', 56, 49, 3.6, 6, 49);
  mi.umriss();
  mi.zeichne(c);
  asche(c, 53, 45, 7, 5);
  re(c, 52, 38, 9, 1, 'T'); raster(c, 53, 36, 7, 2, 'T');                                 // Ruß über dem Mund
  /* Brennholz neben dem Ofen */
  holzstapel(c, 62, 68, 2, 2);
  grasbueschel(c, 46, 64);
}

registriereGebaeude('baeckerei', {
  hoehe: 16, rand: 8,
  zeichne: zeichneBaeckerei,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    glut(c, OFENMUND.x, OFENMUND.y + 2, OFENMUND.b, OFENMUND.h, t, geb.id);
    re(c, OFENMUND.x + 1, OFENMUND.y, OFENMUND.b - 2, 2, 'R');
    re(c, OFENMUND.x + 1 + Math.floor(t * 2 + geb.id) % 4, OFENMUND.y + 1, 2, 1, 'o');
    rauch(c, 57, 18, t, geb.id * 0.37);
  },
  licht(geb, z) {
    const l = [{ x: 13, y: 45, r: 12 }];
    if (laeuft(geb, z)) l.push({ x: 56, y: 47, r: 14 });
    return l;
  }
});

/* ---------- Sägewerk ----------
   Offene Holzhalle mit dem Giebel nach vorn. Links liegt ein Stamm auf dem Sägebock, die Rahmensäge steckt darin;
   rechts stapeln sich die fertigen Bretter. Überall Sägespäne. */

const HOLZDACH = { grund: 'e', hell: 'H', dunkel: 'b', reihe: 4, teil: 5 };   // helle, frische Schindeln
const GIEBEL = { x: -2, b: 68 };                                               // Außenmaß der Giebeldächer

/** Rahmensäge im Stamm. dy = wie weit sie gerade nach unten gezogen ist (0 … 3). */
function rahmensaege(c, dy) {
  const x = 16, y = 35 + dy;
  re(c, x + 3, y + 2, 2, 14, 'i');                                             // Sägeblatt
  for (let yy = y + 3; yy < y + 15; yy += 2) re(c, x + 3, yy, 1, 1, 'I');
  re(c, x, y, 8, 3, 'k'); re(c, x + 1, y + 1, 6, 1, 'e');                      // oberer Holm
  re(c, x, y + 15, 8, 3, 'k'); re(c, x + 1, y + 16, 6, 1, 'b');                // unterer Holm
  re(c, x, y + 2, 3, 14, 'k'); re(c, x + 1, y + 2, 1, 14, 'b');                // Arme
  re(c, x + 5, y + 2, 3, 14, 'k'); re(c, x + 6, y + 2, 1, 14, 'e');
}

function zeichneSaegewerk(c, info) {
  const zf = info.zufall;
  /* --- Inneres: Rückwand im Schatten, Boden voller Späne --- */
  re(c, 1, 17, 62, 47, 'k');
  re(c, 2, 18, 60, 22, 'x'); re(c, 2, 40, 60, 10, 'N'); raster(c, 2, 39, 60, 1, 'N');
  for (let xx = 6; xx < 60; xx += 6) re(c, xx, 36, 1, 14, 'x');                // Bretter der Rückwand
  re(c, 2, 50, 60, 14, 'e'); re(c, 2, 50, 60, 1, 'd');
  rauschen(c, 2, 51, 60, 13, 'Hdw', 0.12, zf);
  /* Werkzeug an der Rückwand: Axt und Winkel */
  re(c, 44, 38, 1, 8, 'b'); re(c, 43, 37, 4, 3, 'I'); re(c, 43, 37, 4, 1, 'i');
  re(c, 50, 38, 1, 7, 'H'); re(c, 50, 44, 5, 1, 'H');

  /* --- Bretterstapel rechts: Lagen mit Stapelhölzern dazwischen --- */
  re(c, 37, 45, 20, 19, 'k');
  for (let i = 0; i < 6; i++) {
    const yy = 46 + i * 3, ein = i % 2;
    re(c, 38 + ein, yy, 18 - ein, 2, 'H'); re(c, 38 + ein, yy, 18 - ein, 1, i === 0 ? 'w' : 'H');
    re(c, 38, yy + 2, 18, 1, 'k');
    re(c, 41, yy + 2, 2, 1, 'B'); re(c, 51, yy + 2, 2, 1, 'B');                // Stapelhölzer
    re(c, 55 - ein, yy, 1, 2, 'Y'); re(c, 46 + ein * 3, yy + 1, 3, 1, 'Y');
    if (ein) re(c, 38, yy, 1, 2, 'k');
  }
  /* zwei lose Bretter lehnen am rechten Pfosten */
  re(c, 52, 36, 5, 11, 'k'); re(c, 53, 37, 3, 9, 'H'); re(c, 53, 37, 1, 9, 'w'); re(c, 55, 37, 1, 9, 'Y');

  /* --- Sägebock mit Stamm --- */
  for (const bx of [7, 26]) {                                                  // zwei Böcke
    re(c, bx, 50, 5, 13, 'k'); re(c, bx + 1, 51, 3, 11, 'b'); re(c, bx + 1, 51, 1, 11, 'e');
    re(c, bx - 2, 60, 9, 4, 'k'); re(c, bx - 1, 61, 7, 2, 'b'); re(c, bx - 1, 61, 7, 1, 'e');
    re(c, bx, 47, 1, 4, 'k'); re(c, bx + 4, 47, 1, 4, 'k');                    // Gabel, die den Stamm hält
  }
  const st = blatt(3, 41, 34, 11);
  st.re('b', 5, 43, 27, 7);
  st.ellipse('H', 32.5, 46, 2.6, 3.6);
  st.umriss();
  st.jedes('b', (x, y) => (y === 43 ? 'e' : y >= 48 ? 'B' : null));
  st.zeichne(c);
  for (const rx of [8, 15, 24]) { re(c, rx, 44, 2, 1, 'B'); re(c, rx + 3, 46, 3, 1, 'n'); }   // Rinde
  re(c, 5, 43, 1, 7, 'n'); re(c, 32, 45, 1, 2, 'Y'); re(c, 33, 46, 1, 1, 'A');
  re(c, 22, 46, 9, 1, 'k');                                                    // Sägeschnitt
  if (info.variante !== 'an') rahmensaege(c, 1);

  /* Späne: Haufen unter dem Stamm und vor der Halle */
  const sp = blatt(11, 56, 16, 9);
  sp.ellipse('H', 18.5, 63, 7, 5.5, 63);
  sp.jedes('H', (x, y) => (zf() < 0.25 ? 'w' : zf() < 0.2 ? 'Y' : null));
  sp.zeichne(c);
  re(c, 12, 64, 14, 1, 'Y');
  for (const [sx, sy] of [[30, 65], [33, 66], [9, 66], [41, 65], [36, 67], [28, 67]]) re(c, sx, sy, 2, 1, zf() < 0.5 ? 'w' : 'H');
  /* Bretter liegen vor der Halle */
  re(c, 44, 63, 20, 5, 'k'); re(c, 45, 64, 18, 1, 'w'); re(c, 45, 65, 18, 1, 'H'); re(c, 45, 66, 18, 1, 'Y');
  re(c, 47, 61, 15, 3, 'k'); re(c, 48, 62, 13, 1, 'H');

  /* --- Gerüst: Pfosten, Zugbalken, Sparren, Firstsäule --- */
  pfosten(c, 1, 34, 5, 30); pfosten(c, 58, 34, 5, 30);
  for (let i = 0; i < 4; i++) {                                                // Kopfbänder (schräge Streben)
    re(c, 6 + i, 39 - i, 2, 2, 'k'); re(c, 6 + i, 39 - i, 1, 1, 'b');
    re(c, 56 - i, 39 - i, 2, 2, 'k'); re(c, 57 - i, 39 - i, 1, 1, 'e');
  }
  for (let xx = 1; xx <= 62; xx++) {
    const yv = 31 - giebelHub(xx - GIEBEL.x, GIEBEL.b, 14);
    re(c, xx, yv + 2, 1, 1, 'B'); re(c, xx, yv + 3, 1, 1, 'b'); re(c, xx, yv + 4, 1, 1, 'k');
  }
  re(c, 29, 20, 6, 12, 'k'); re(c, 30, 20, 4, 11, 'b'); re(c, 30, 20, 1, 11, 'B'); re(c, 33, 20, 1, 11, 'e');   // Firstsäule
  linie(c, 28, 29, 18, 25, 'k'); linie(c, 28, 28, 18, 24, 'b');                // Streben
  linie(c, 35, 29, 45, 25, 'k'); linie(c, 35, 28, 45, 24, 'e');
  re(c, 0, 31, 64, 5, 'k'); re(c, 1, 32, 62, 3, 'b'); re(c, 1, 32, 62, 1, 'e'); re(c, 1, 34, 62, 1, 'B');      // Zugbalken
  for (let xx = 9; xx < 60; xx += 11) re(c, xx, 33, 2, 1, 'B');
  re(c, 31, 36, 2, 3, 'k');                                                    // Haken mit Seilrolle
  re(c, 29, 39, 6, 5, 'k'); re(c, 30, 40, 4, 3, 't'); re(c, 30, 41, 4, 1, 'T');

  giebeldach(c, GIEBEL.x, 31, GIEBEL.b, 40, 14, zf, HOLZDACH);
}

registriereGebaeude('saegewerk', {
  hoehe: 24, rand: 6,
  zeichne: zeichneSaegewerk,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* Die Säge geht langsam auf und ab; unten rieseln Späne. */
    const hub = Math.sin(t * 2.6 + geb.id);
    rahmensaege(c, Math.round(1.5 + hub * 1.5));
    const fall = Math.floor(t * 5 + geb.id) % 6;
    if (fall < 4) re(c, 19 + (fall & 1), 53 + fall, 1, 1, 'w');
    if (fall > 1) re(c, 21 - (fall & 1), 51 + fall, 1, 1, 'H');
  }
});

/* ---------- Steinmetz ----------
   Kleines Haus aus sauberen Quadern mit flachem Plattendach. Vor der Wand die Werkbank mit einem halb
   behauenen Block, rechts der Hof: Rohsteine hinten, fertige Quader und ein Säulenstück vorn. */

const WERKBLOCK = { x: 12, y: 40 };                         // dort schlägt der Steinmetz Splitter ab

/** Fertiger Quader mit Umriss: Oberseite hell, Stirn mittel, linke Kante dunkel. */
function quaderblock(c, x, y, b, h, f = TRAVERTIN) {
  kasten(c, x, y, b, h, f.grund);
  re(c, x + 1, y + 1, b - 2, 2, f.hell);
  re(c, x + 1, y + 3, b - 2, 1, f.fuge);
  re(c, x + 1, y + 3, 1, h - 4, f.fuge);
  re(c, x + 1, y + h - 2, b - 2, 1, f.fuge);
}

function zeichneSteinmetz(c, info) {
  const zf = info.zufall;
  /* --- Hof rechts: heller Steinstaub --- */
  bodenfleck(c, 40, 30, 30, 39, 'P', zf, 'spT');
  /* Rohsteine hinten im Hof */
  for (const [mx, my, rx, ry, f] of [[51, 38, 6, 5, 'S'], [61, 40, 5.5, 4.5, 's'], [56, 33, 5, 4, 'S']]) {
    const br = blatt(Math.floor(mx - rx - 2), Math.floor(my - ry - 2), Math.ceil(rx * 2 + 5), Math.ceil(ry * 2 + 5));
    br.ellipse(f, mx, my, rx, ry); br.re(f, Math.floor(mx - rx + 2), Math.floor(my + ry - 1), Math.floor(rx * 2 - 3), 2);
    br.umriss();
    br.kanten(f, f === 'S' ? 's' : 'q', 'z');
    br.jedes(f, () => (zf() < 0.1 ? 'z' : null));
    br.zeichne(c);
  }
  /* fertige Quader, sauber gestapelt */
  quaderblock(c, 44, 55, 12, 9); quaderblock(c, 55, 55, 12, 9);
  quaderblock(c, 49, 47, 12, 9);
  /* Säulentrommel mit Kapitell steht vorn */
  kasten(c, 59, 43, 9, 13, 'q');
  for (let xx = 61; xx < 67; xx += 2) re(c, xx, 46, 1, 9, 's');
  re(c, 60, 44, 1, 11, 's'); re(c, 66, 44, 1, 11, 'W');
  re(c, 58, 40, 11, 4, 'k'); re(c, 59, 41, 9, 2, 'W'); re(c, 59, 42, 9, 1, 'q');
  re(c, 58, 54, 11, 3, 'k'); re(c, 59, 55, 9, 1, 'q');
  /* Splitter am Boden */
  for (const [sx, sy] of [[42, 66], [47, 65], [53, 66], [58, 67], [45, 44], [64, 50], [43, 51]]) { re(c, sx, sy, 2, 1, 'q'); re(c, sx + 1, sy + 1, 1, 1, 's'); }

  /* --- Haus aus Quadern --- */
  re(c, 1, 30, 42, 34, 'k');
  quader(c, 2, 31, 40, 32, zf, GRAU, 6, 12);
  re(c, 2, 31, 40, 2, 'S'); raster(c, 2, 33, 40, 1, 'S');           // Schatten unter der Dachkante
  re(c, 2, 33, 1, 30, 'S'); re(c, 41, 33, 1, 30, 'q');
  re(c, 2, 60, 40, 3, 'S'); re(c, 2, 60, 40, 1, 'z');               // Sockelleiste
  /* Tür mit Steinrahmen und verziertem Sturz */
  re(c, 23, 33, 19, 31, 'k');
  re(c, 24, 34, 17, 30, 'q'); re(c, 24, 34, 2, 30, 's'); re(c, 24, 39, 17, 1, 's');
  re(c, 30, 35, 5, 3, 's'); re(c, 31, 35, 3, 3, 'S'); re(c, 32, 36, 1, 1, 'W');     // Rosette
  re(c, 26, 35, 2, 3, 's'); re(c, 37, 35, 2, 3, 's');
  tuer(c, 26, 40, 13, 24, { holz: 'n', hell: 'b', dunkel: 'N' });
  schwelle(c, 23, 61, 19);
  /* Werkbank mit halb behauenem Block */
  re(c, 2, 50, 21, 4, 'k'); re(c, 3, 51, 19, 2, 'b'); re(c, 3, 51, 19, 1, 'e');
  re(c, 4, 54, 4, 10, 'k'); re(c, 5, 54, 2, 9, 'b'); re(c, 17, 54, 4, 10, 'k'); re(c, 18, 54, 2, 9, 'b'); re(c, 18, 54, 1, 9, 'e');
  re(c, 8, 57, 9, 3, 'k'); re(c, 8, 58, 9, 1, 'B');
  const blk = blatt(3, 38, 17, 13);
  blk.re('q', 11, 40, 7, 10);                                       // rechte Hälfte: schon glatt
  blk.re('S', 5, 42, 6, 8); blk.re('S', 6, 41, 4, 1); blk.re('S', 4, 44, 1, 5); blk.re('S', 8, 40, 3, 1);   // links: noch roh
  blk.umriss();
  blk.jedes('S', (x, y) => (zf() < 0.25 ? 'z' : zf() < 0.25 ? 's' : null));
  blk.zeichne(c);
  re(c, 11, 40, 7, 2, 'W'); re(c, 11, 42, 7, 1, 's'); re(c, 11, 42, 1, 8, 's'); re(c, 13, 45, 4, 1, 's'); re(c, 13, 47, 4, 1, 's');
  re(c, 10, 41, 1, 9, 'z');
  /* Klöpfel und Meißel liegen auf dem Block */
  re(c, 13, 36, 5, 4, 'k'); re(c, 14, 37, 3, 2, 'b'); re(c, 14, 37, 3, 1, 'e'); re(c, 15, 39, 1, 2, 'k'); re(c, 16, 39, 2, 1, 'k');
  re(c, 6, 39, 4, 1, 'I'); re(c, 5, 39, 1, 1, 'i');
  /* Splitter unter der Bank, Eimer */
  re(c, 9, 62, 2, 1, 's'); re(c, 12, 63, 2, 1, 'q'); re(c, 14, 61, 1, 1, 's'); re(c, 2, 65, 2, 1, 'q'); re(c, 10, 65, 2, 1, 's');
  /* kleines Fenster rechts der Tür? – nein: ein Winkel und ein Zirkel hängen an der Wand */
  re(c, 4, 36, 1, 6, 'I'); re(c, 4, 36, 5, 1, 'I');

  /* --- Dach aus Steinplatten --- */
  plattendach(c, -1, -4, 46, 36, zf);
  moos(c, 3, 29, 36, zf, 5);
  re(c, 8, 2, 5, 4, 'k'); re(c, 9, 3, 3, 2, 'S'); re(c, 9, 3, 3, 1, 's');          // loser Stein auf dem Dach
  grasbueschel(c, 1, 64);
}

registriereGebaeude('steinmetz', {
  hoehe: 8, rand: 8,
  zeichne: zeichneSteinmetz,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* Alle paar Augenblicke springt ein Splitter vom Block, etwas Staub steigt auf. */
    const a = (t * 0.8 + geb.id * 0.3) % 1;
    if (a < 0.12) { re(c, WERKBLOCK.x - 3, WERKBLOCK.y - 1, 1, 1, 'W'); re(c, WERKBLOCK.x - 5, WERKBLOCK.y + 1, 1, 1, 'q'); }
    else if (a < 0.26) { re(c, WERKBLOCK.x - 6, WERKBLOCK.y - 3, 1, 1, 'q'); re(c, WERKBLOCK.x - 8, WERKBLOCK.y + 3, 1, 1, 's'); re(c, WERKBLOCK.x - 3, WERKBLOCK.y - 3, 2, 1, '4'); }
    else if (a < 0.4) { re(c, WERKBLOCK.x - 4, WERKBLOCK.y - 5, 2, 1, '4'); re(c, WERKBLOCK.x - 9, WERKBLOCK.y + 7, 1, 1, 's'); }
  }
});

/* ---------- Ziegelei ----------
   Links der gemauerte Brennofen (oben offen, unten zwei Schürlöcher), rechts der Trockenschuppen mit Strohdach:
   Regale voller Ziegel, davor trocknen weitere Reihen in der Sonne. */

const SCHUERLOCH = [{ x: 5, y: 55 }, { x: 17, y: 55 }];

function zeichneZiegelei(c, info) {
  const zf = info.zufall;
  /* --- Trockenschuppen --- */
  re(c, 26, 33, 38, 31, 'k');
  re(c, 27, 34, 36, 16, 'x'); re(c, 27, 42, 36, 8, 'N'); raster(c, 27, 41, 36, 1, 'N');
  re(c, 27, 50, 36, 14, 'e'); re(c, 27, 50, 36, 1, 'd'); rauschen(c, 27, 51, 36, 13, 'dP', 0.07, zf);
  /* Regal mit drei Böden voller Ziegel: oben noch feucht (braun), unten schon trocken (hell) */
  re(c, 39, 36, 21, 21, 'k');
  for (let r = 0; r < 3; r++) {
    const yy = 37 + r * 7;
    re(c, 40, yy, 19, 5, r === 0 ? 'x' : 'N');
    for (let i = 0; i < 4; i++) {
      const f = r === 0 ? ['d', 'D'] : r === 1 ? ['e', 'd'] : ['o', 'r'];
      re(c, 41 + i * 5, yy + 1, 4, 4, 'k'); re(c, 41 + i * 5, yy + 1, 3, 3, f[0]); re(c, 41 + i * 5, yy + 3, 3, 1, f[1]);
      re(c, 42 + i * 5, yy, 3, 1, f[0]);
    }
    re(c, 40, yy + 5, 19, 1, 'b'); re(c, 40, yy + 6, 19, 1, 'B');
  }
  re(c, 39, 57, 2, 6, 'k'); re(c, 58, 57, 2, 6, 'k');
  /* Lehmhaufen und Streichform hinten links im Schuppen */
  const lh = blatt(28, 43, 12, 9);
  lh.ellipse('d', 33.5, 51, 4.5, 6, 50);
  lh.umriss(); lh.kanten('d', 'e', 'D');
  lh.zeichne(c);

  /* Ziegel trocknen vor dem Schuppen in Reihen */
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const zx = 31 + i * 6 + r * 2, zy = 60 + r * 4;
    re(c, zx, zy, 6, 4, 'k'); re(c, zx + 1, zy + 1, 4, 2, (i + r) % 3 === 0 ? 'e' : 'o'); re(c, zx + 1, zy + 1, 4, 1, (i + r) % 3 === 0 ? 'H' : 'p');
  }
  /* fertige Ziegel, gestapelt */
  re(c, 60, 52, 11, 13, 'k');
  ziegelwand(c, 61, 53, 9, 11, zf);
  re(c, 61, 53, 9, 1, 'o');

  /* Pfosten und Balken des Schuppens */
  pfosten(c, 26, 36, 4, 28); pfosten(c, 60, 36, 4, 17);
  re(c, 25, 33, 40, 4, 'k'); re(c, 26, 34, 38, 2, 'b'); re(c, 26, 34, 38, 1, 'B'); re(c, 26, 35, 38, 1, 'e');
  strohdach(c, 23, -2, 45, 37, zf);

  /* --- Brennofen --- */
  /* Oberseite: Mauerkranz um die offene Kammer */
  re(c, -1, 9, 28, 13, 'k');
  re(c, 0, 10, 26, 11, 'o'); re(c, 0, 10, 26, 1, 'p'); re(c, 0, 10, 1, 11, 'r');
  for (let xx = 3; xx < 25; xx += 5) re(c, xx, 10, 1, 3, 'r');
  for (let yy = 13; yy < 20; yy += 3) { re(c, 0, yy, 4, 1, 'r'); re(c, 22, yy, 4, 1, 'r'); }
  re(c, 3, 12, 20, 8, 'k'); re(c, 4, 13, 18, 6, 'x');
  for (let xx = 5; xx < 21; xx += 4) { re(c, xx, 16, 3, 2, 'N'); re(c, xx, 16, 3, 1, 'n'); }   // gestapelte Ziegel in der Kammer
  re(c, 4, 13, 18, 1, 'k');
  /* Vorderwand, unten etwas breiter */
  re(c, -1, 21, 28, 43, 'k');
  ziegelwand(c, 0, 22, 26, 41, zf, 0.1);
  re(c, 0, 22, 26, 1, 'R'); raster(c, 0, 23, 26, 2, 'n');                        // Ruß am oberen Rand
  re(c, 0, 22, 2, 41, 'R'); re(c, 25, 24, 1, 39, 'o');
  re(c, -3, 52, 32, 12, 'k');
  ziegelwand(c, -2, 53, 30, 10, zf, 0.05);
  re(c, -2, 53, 30, 1, 'o'); re(c, -2, 54, 2, 9, 'R');
  /* Eisenbänder halten das Mauerwerk zusammen */
  for (const yy of [30, 42]) { re(c, 0, yy, 26, 2, 'E'); re(c, 0, yy, 26, 1, 'I'); for (let xx = 3; xx < 26; xx += 7) re(c, xx, yy, 1, 1, 'k'); }
  /* Schürlöcher mit gemauertem Bogen */
  for (const s of SCHUERLOCH) {
    const bo = blatt(s.x - 2, s.y - 5, 11, 13);
    bo.ellipse('n', s.x + 3, s.y + 2, 4.6, 5.6, s.y + 6);
    bo.umriss();
    bo.jedes('n', (x, y) => ((x + y) % 2 ? 'N' : null));
    bo.zeichne(c);
    const lo = blatt(s.x - 1, s.y - 3, 9, 10);
    lo.ellipse('x', s.x + 3, s.y + 2, 2.8, 3.8, s.y + 5);
    lo.umriss();
    lo.zeichne(c);
    asche(c, s.x + 1, s.y + 3, 5, 3);
    raster(c, s.x, s.y - 8, 7, 3, 'n'); re(c, s.x + 1, s.y - 6, 5, 1, 'n');     // Ruß über dem Loch
  }
  /* Brennholz vor dem Ofen */
  holzstapel(c, 10, 68, 2, 2);
  grasbueschel(c, -3, 65);
}

registriereGebaeude('ziegelei', {
  hoehe: 12, rand: 8,
  zeichne: zeichneZiegelei,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    SCHUERLOCH.forEach((s, i) => glut(c, s.x + 1, s.y + 2, 5, 4, t, geb.id + i * 3));
    /* Glut schimmert oben zwischen den Ziegeln der Kammer */
    const s = Math.floor(t * 1.5 + geb.id);
    for (let i = 0; i < 4; i++) re(c, 5 + i * 4, 18, 3, 1, (s + i) % 3 === 0 ? 'Q' : 'o');
    rauch(c, 9, 13, t, geb.id * 0.41);
    rauch(c, 18, 13, t, geb.id * 0.41 + 0.45);
  },
  licht(geb, z) {
    return laeuft(geb, z) ? [{ x: 8, y: 58, r: 10 }, { x: 20, y: 58, r: 10 }, { x: 13, y: 16, r: 12 }] : [];
  }
});

/* ---------- Kelterei ----------
   Putzhaus mit rotem Walmdach und weinroter Sockelzone wie in römischen Häusern, in der Mitte das Rundbogentor
   zum Keller. Links eine Weinlaube mit Trauben, darunter liegen die Fässer. Rechts die Spindelpresse über dem
   Bottich voller Trauben; der Most läuft in eine Wanne. */

/** Walmdach: wie dach(), dazu links und rechts die dreieckigen Walmflächen. Deren Ziegelreihen laufen senkrecht
    (parallel zur seitlichen Traufe). walm = Breite einer Walmfläche auf Höhe des Firsts. */
function walmdach(c, x, y, b, h, zf, art = ZIEGEL, first = Math.round(h * 0.3), walm = Math.round(b * 0.2)) {
  dach(c, x, y, b, h, zf, art, first);
  const { grund, hell, dunkel, reihe } = art;
  const oben = y + 1, traufe = y + h - 4, yf = y + first;
  const links = x + 1, rechts = x + b - 2;
  for (let yy = oben; yy < traufe; yy++) {
    const anteil = yy <= yf ? (yy - oben + 1) / (yf - oben + 1) : 1 - (yy - yf) / (traufe - yf);
    const w = Math.round(walm * anteil);
    for (let i = 0; i < w; i++) {
      const fuge = i % reihe === reihe - 1, stoss = (yy + Math.floor(i / reihe) * 3) % 7 === 0;
      /* linke Walmfläche im Schatten, rechte im Licht; der Grat ist die innerste Spalte */
      let fl = fuge || stoss ? 'N' : dunkel;
      let fr = fuge || stoss ? grund : hell;
      if (i === w - 1) { fl = 'k'; fr = art.grat || 'p'; }
      else if (i === w - 2) { fl = grund; fr = hell; }
      re(c, links + i, yy, 1, 1, fl);
      re(c, rechts - i, yy, 1, 1, fr);
    }
  }
}

/** Weinlaub als Streifen mit unregelmäßigem Rand: viele kleine Blätter, oben im Licht, unten im Schatten. */
function weinlaub(c, x, y, b, h, zf) {
  const bl = blatt(x - 1, y - 2, b + 2, h + 6);
  for (let i = 0; i < b; i++) {
    const oben = Math.floor(zf() * 3), unten = h - Math.floor(zf() * 3) + (zf() < 0.18 ? 3 : 0);
    bl.re('G', x + i, y + oben, 1, unten - oben);
  }
  for (let n = 0; n < b * h / 5; n++) {                                   // einzelne Blätter
    const lx = x + Math.floor(zf() * (b - 2)), ly = y + Math.floor(zf() * (h - 2));
    if (bl.hole(lx, ly) === null || bl.hole(lx + 2, ly + 1) === null) continue;
    bl.re('g', lx, ly, 3, 2); bl.setze('h', lx + 2, ly); bl.setze('j', lx, ly + 1);
  }
  bl.umriss();
  bl.kanten('G', 'g', 'j');
  bl.zeichne(c);
}

const TRAUBE = ['.kGk.', 'kvvvk', 'k3vVk', 'kvVvk', '.kvVk', '..kk.'];

/** Rundbogen (Tor): Steinrahmen, darin zwei Holzflügel. x, y = linke obere Ecke des Rahmens, b ungerade. */
function rundbogentor(c, x, y, b, h) {
  const m = x + (b - 1) / 2, r = (b - 1) / 2;
  const rahmen = blatt(x - 1, y - 1, b + 2, h + 2);
  rahmen.ellipse('q', m, y + r, r + 0.4, r + 0.4, y + r);
  rahmen.re('q', x, y + r, b, h - r);
  rahmen.umriss();
  rahmen.jedes('q', (xx, yy) => (xx < m - r + 2 ? 's' : ((xx + yy * 3) % 9 === 0 ? 's' : null)));   // Bogensteine
  rahmen.zeichne(c);
  const ri = r - 2;
  const fl = blatt(x + 1, y + 1, b - 2, h);
  fl.ellipse('n', m, y + r, ri + 0.4, ri + 0.4, y + r);
  fl.re('n', x + 2, y + r, b - 4, h - r);
  fl.umriss();
  fl.jedes('n', (xx) => ((xx - x) % 3 === 0 ? 'N' : null));                                    // Bretter
  fl.zeichne(c);
  re(c, Math.floor(m), y + 3, 1, h - 3, 'k');                                                      // Spalt zwischen den Flügeln
  re(c, x + 2, y + r + 4, b - 4, 1, 'z'); re(c, x + 2, y + h - 6, b - 4, 1, 'z');                  // Eisenbänder
  re(c, Math.floor(m) - 2, y + r + 9, 1, 2, 'a'); re(c, Math.floor(m) + 2, y + r + 9, 1, 2, 'a');   // Ringe
  re(c, x + 2, y + 2 + r - ri, 1, 1, 'N');
}

const PRESSE = { x: 42, y: 33 };

/** Bewegliche Teile der Spindelpresse: Spindel, Drehbaum, Pressbrett. dy = wie tief das Brett steht (0 … 2),
    dreh = Stellung des Drehbaums (0 … 3: lang, kürzer, kurz, kürzer – er dreht sich um die Spindel). */
function spindel(c, dy, dreh = 0) {
  const { x, y } = PRESSE;
  /* Spindel mit schrägem Gewinde, das beim Senken mitwandert */
  re(c, x + 8, y + 4, 5, 10 + dy, 'k'); re(c, x + 9, y + 4, 3, 10 + dy, 'n');
  for (let yy = y + 5 + (dy & 1); yy < y + 13 + dy; yy += 2) { re(c, x + 9, yy, 2, 1, 'b'); re(c, x + 11, yy + 1, 1, 1, 'e'); }
  /* Drehbaum quer durch die Spindel; wird kürzer, wenn er nach hinten zeigt */
  const lang = [12, 8, 3, 8][dreh % 4];
  re(c, x + 10 - lang, y + 6, lang * 2 + 1, 3, 'k'); re(c, x + 11 - lang, y + 7, lang * 2 - 1, 1, dreh % 4 === 2 ? 'B' : 'e');
  /* Pressbrett */
  re(c, x + 2, y + 13 + dy, 17, 4, 'k'); re(c, x + 3, y + 14 + dy, 15, 2, 'B'); re(c, x + 3, y + 14 + dy, 15, 1, 'b'); re(c, x + 16, y + 14 + dy, 2, 1, 'e');
}

function zeichneKelterei(c, info) {
  const zf = info.zufall;
  /* --- Wand: Putz, weinrote Sockelzone mit dunkler Kante, Steinsockel --- */
  putzwand(c, 1, 28, 62, 36, zf, { sockel: 4, flecken: 3, ziegel: [[54, 37]] });
  re(c, 2, 47, 60, 1, 'N'); re(c, 2, 48, 60, 11, 'M'); re(c, 2, 48, 60, 1, 'm');
  rauschen(c, 2, 49, 60, 10, 'Nm', 0.05, zf);
  re(c, 2, 48, 2, 11, 'N'); re(c, 61, 49, 1, 10, 'm');
  /* Fenster hinter der Laube */
  fenster(c, 8, 36, 9, 9, { laden: ['n', 'N'], ladenB: 3 });
  /* Rundbogentor in der Mitte, darüber ein Kranz aus Weinlaub */
  rundbogentor(c, 24, 34, 17, 30);
  schwelle(c, 22, 61, 21);
  re(c, 27, 31, 11, 3, 'k'); re(c, 28, 31, 9, 2, 'G'); re(c, 29, 31, 2, 1, 'h'); re(c, 34, 32, 2, 1, 'g');
  ding(c, TRAUBE, 30, 33);

  /* --- Spindelpresse rechts --- */
  const { x, y } = PRESSE;
  pfosten(c, x, y + 2, 4, 29, HOLZ_DUNKEL); pfosten(c, x + 17, y + 2, 4, 29, HOLZ_DUNKEL);
  re(c, x - 1, y, 23, 5, 'k'); re(c, x, y + 1, 21, 3, 'n'); re(c, x, y + 1, 21, 1, 'b'); re(c, x, y + 3, 21, 1, 'N');
  re(c, x + 9, y + 2, 3, 1, 'N');                                                          // Mutter der Spindel
  /* Bottich: Dauben, zwei Eisenreifen; obenauf ein Berg Trauben, einzelne hängen über den Rand */
  re(c, x + 1, y + 17, 19, 14, 'k');
  re(c, x + 2, y + 18, 17, 12, 'b');
  for (let xx = x + 4; xx < x + 18; xx += 3) re(c, xx, y + 18, 1, 12, 'B');
  re(c, x + 17, y + 18, 1, 12, 'e'); re(c, x + 2, y + 18, 1, 12, 'B');
  re(c, x + 2, y + 20, 17, 1, 'z'); re(c, x + 2, y + 27, 17, 1, 'z'); re(c, x + 17, y + 20, 1, 1, 'I'); re(c, x + 17, y + 27, 1, 1, 'I');
  const tr = blatt(x, y + 11, 21, 9);
  tr.ellipse('v', x + 10, y + 18, 9.5, 4, y + 18);
  tr.umriss();
  tr.jedes('v', (xx, yy) => ((xx + yy * 2) % 5 === 0 ? 'V' : (xx * 3 + yy) % 7 === 0 ? '3' : null));
  tr.zeichne(c);
  ding(c, TRAUBE, x + 15, y + 17);
  re(c, x + 9, y + 29, 3, 3, 'k'); re(c, x + 10, y + 29, 1, 2, 'B');                     // Ausguss
  re(c, x + 5, y + 31, 11, 4, 'k'); re(c, x + 6, y + 32, 9, 2, 'b'); re(c, x + 6, y + 32, 9, 1, 'V'); re(c, x + 10, y + 32, 3, 1, 'v');   // Mostwanne
  if (info.variante !== 'an') spindel(c, 0, 0);
  /* Amphore neben der Presse */
  ding(c, AMPHORE, 57, 51);

  /* --- Dach --- */
  walmdach(c, -2, -16, 68, 46, zf, ZIEGEL, 13, 14);
  moos(c, 18, 27, 30, zf, 3);

  /* --- Weinlaube links: Pfosten, Balken, Laub mit Trauben, darunter Fässer --- */
  pfosten(c, 0, 30, 4, 34); pfosten(c, 19, 30, 4, 34);
  for (const [rx, ry] of [[1, 41], [1, 50], [20, 45]]) { re(c, rx, ry, 2, 1, 'B'); re(c, rx + 1, ry - 2, 3, 2, 'G'); re(c, rx + 2, ry - 2, 1, 1, 'h'); }   // Rebe rankt am Pfosten
  re(c, -1, 27, 26, 4, 'k'); re(c, 0, 28, 24, 2, 'b'); re(c, 0, 28, 24, 1, 'e');
  weinlaub(c, -2, 20, 28, 12, zf);
  ding(c, TRAUBE, 3, 31); ding(c, TRAUBE, 10, 32); ding(c, TRAUBE, 17, 30);
  fassVorn(c, 1, 54, 10); fassVorn(c, 11, 54, 10); fassVorn(c, 6, 45, 10);
  re(c, 1, 64, 21, 1, 'k');                                                                    // Keile unter den Fässern
  ding(c, KORB, 12, 58, { v: 'v', V: 'V' });
  grasbueschel(c, 23, 64);
}

registriereGebaeude('kelterei', {
  hoehe: 18, rand: 8,
  zeichne: zeichneKelterei,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* Das Pressbrett senkt sich langsam (etwa 9 Sekunden) und hebt sich wieder; der Drehbaum dreht sich mit. */
    const lauf = (t * 0.11 + geb.id * 0.21) % 1;
    const tief = lauf < 0.8 ? lauf / 0.8 : (1 - lauf) / 0.2;
    spindel(c, Math.round(tief * 2), Math.floor(lauf * 12) % 4);
    const tropfen = (t * 0.8 + geb.id * 0.3) % 1;                                              // Most tropft
    if (tropfen < 0.5) re(c, PRESSE.x + 10, PRESSE.y + 32 + Math.floor(tropfen * 2), 1, 1, 'v');
  },
  licht: [{ x: 12, y: 40, r: 9 }]
});

/* ---------- Ölpresse ----------
   Gekalkter Würfel mit flacher Dachterrasse (dort trocknen Oliven auf einer Matte), unten ein olivgrüner
   Streifen. Links die Ölmühle: ein rundes Steinbecken, in dem zwei Läufersteine an einer Achse kreisen.
   Rechts Amphoren im Gestell und Körbe voller Oliven. */

const KALK = { grund: '0', schatten: '4', licht: 'W' };
const OELMUEHLE = { x: 12, y: 50 };                         // Mitte des Beckens (Oberseite)

/** Die zwei Läufersteine samt Achse. stand 0 … 3 = Drehung (die Kerben wandern, die Achse wird kürzer und länger). */
function laeufer(c, stand) {
  const { x, y } = OELMUEHLE;
  const lang = [10, 8, 6, 8][stand % 4];
  re(c, x - lang - 1, y - 7, lang * 2 + 3, 3, 'k'); re(c, x - lang, y - 6, lang * 2 + 1, 1, 'b'); re(c, x + 2, y - 6, lang - 2, 1, 'e');
  for (const [sx, n] of [[x - 9, 0], [x + 3, 2]]) {
    const st = blatt(sx - 1, y - 13, 9, 13);
    st.ellipse('s', sx + 3, y - 6, 3.4, 5.6);
    st.umriss();
    st.kanten('s', 'q', 'S');
    const [mx, my] = [[1, -10], [4, -8], [3, -4], [1, -6]][(stand + n) % 4];   // Kerbe wandert im Kreis
    st.setze('z', sx + mx, y + my); st.setze('z', sx + mx, y + my + 1);
    st.zeichne(c);
  }
  re(c, x - 1, y - 8, 3, 3, 'k'); re(c, x, y - 7, 1, 1, 'a');                                   // Nabe
}

function zeichneOelpresse(c, info) {
  const zf = info.zufall;
  /* --- Wand --- */
  putzwand(c, 2, 30, 60, 34, zf, { farben: KALK, sockel: 4, flecken: 2, risse: [[57, 38]] });
  re(c, 3, 50, 58, 8, 'O'); re(c, 3, 50, 58, 1, 'L'); re(c, 3, 57, 58, 1, 'j'); re(c, 3, 50, 2, 8, 'j');
  rauschen(c, 3, 51, 58, 6, 'jL', 0.05, zf);
  /* Tür mit Steinrahmen und Sturz, olivgrün gestrichen */
  re(c, 23, 33, 19, 31, 'k'); re(c, 24, 34, 17, 30, 'q'); re(c, 24, 34, 2, 30, 's'); re(c, 24, 38, 17, 1, 's');
  re(c, 28, 35, 9, 2, 'L'); re(c, 29, 35, 2, 1, 'O'); re(c, 34, 36, 2, 1, 'O');                   // Ölzweig im Sturz
  tuer(c, 26, 39, 13, 25, { holz: 'O', hell: 'L', dunkel: 'j' });
  schwelle(c, 23, 61, 19);
  /* Fenster mit grünen Läden */
  fenster(c, 48, 36, 9, 9, { laden: ['O', 'j'], ladenB: 4, sims: true });

  /* --- Dachterrasse: Matte mit trocknenden Oliven, Luke, Krug, Kübel mit Pflanze --- */
  terrasse(c, 0, -4, 64, 36, zf, 'P', 'T');
  kasten(c, 6, 2, 22, 15, 't');
  for (let yy = 4; yy < 16; yy += 2) re(c, 7, yy, 20, 1, 'T');
  for (let i = 0; i < 46; i++) re(c, 8 + Math.floor(zf() * 18), 3 + Math.floor(zf() * 12), 1, 1, 'OJLOj'[i % 5]);
  kasten(c, 40, 3, 12, 10, 'b'); re(c, 41, 4, 10, 1, 'e'); re(c, 44, 4, 1, 8, 'B'); re(c, 48, 4, 1, 8, 'B'); re(c, 46, 8, 2, 2, 'z');   // Luke
  ding(c, AMPHORE, 30, 7);
  kasten(c, 53, 12, 7, 7, 'r'); re(c, 54, 13, 5, 1, 'o'); re(c, 54, 14, 1, 4, 'R');                // Kübel mit Pflanze
  re(c, 54, 7, 5, 6, 'k'); re(c, 55, 8, 3, 5, 'O'); re(c, 56, 8, 2, 2, 'L'); re(c, 53, 10, 2, 2, 'k'); re(c, 53, 10, 1, 1, 'O');

  /* --- Ölmühle links --- */
  const { x, y } = OELMUEHLE;
  const be = blatt(x - 12, y - 5, 25, 18);
  be.ellipse('s', x, y + 8, 10.5, 3.5);
  be.re('s', x - 10, y, 21, 8);
  be.ellipse('q', x, y, 10.5, 3.5);
  be.umriss();
  be.kanten('s', 'q', 'S');
  be.jedes('s', (xx) => (xx < x - 6 ? 'S' : xx > x + 7 ? 'q' : null));
  be.zeichne(c);
  const inn = blatt(x - 9, y - 3, 19, 6);
  inn.ellipse('J', x, y, 8.4, 2.2);
  inn.jedes('J', () => (zf() < 0.25 ? 'O' : null));
  inn.zeichne(c);
  re(c, x - 1, y - 14, 3, 13, 'k'); re(c, x, y - 13, 1, 12, 'S');                               // Mittelsäule
  re(c, x - 3, y + 4, 2, 1, 'S'); re(c, x + 5, y + 6, 3, 1, 'S');
  if (info.variante !== 'an') laeufer(c, 0);
  /* Ausguss und Schale mit Öl */
  re(c, x - 1, y + 9, 3, 3, 'k'); re(c, x, y + 9, 1, 2, 'S');
  re(c, x - 4, y + 12, 9, 4, 'k'); re(c, x - 3, y + 13, 7, 2, 'o'); re(c, x - 3, y + 13, 7, 1, 'a'); re(c, x - 1, y + 13, 2, 1, 'Z');

  /* --- rechts: Amphoren im Gestell, Körbe voller Oliven --- */
  re(c, 43, 56, 21, 3, 'k'); re(c, 44, 57, 19, 1, 'b');
  for (const [ax, ers] of [[44, TON_HELL], [50, null], [56, TON_HELL]]) ding(c, AMPHORE_SCHLANK, ax, 43, ers);
  pfosten(c, 43, 58, 3, 6, HOLZ_DUNKEL); pfosten(c, 60, 58, 3, 6, HOLZ_DUNKEL);
  ding(c, KORB, 46, 58, { v: 'O', V: 'J' });
  ding(c, KORB, 54, 59, { v: 'J', V: 'O' });
  for (const [ox, oy] of [[45, 66], [57, 67], [41, 65]]) { re(c, ox, oy, 2, 1, 'k'); re(c, ox, oy - 1, 2, 1, 'J'); }   // verlorene Oliven
  grasbueschel(c, 22, 64);
}

registriereGebaeude('oelpresse', {
  hoehe: 8, rand: 8,
  zeichne: zeichneOelpresse,
  variante(geb, z) { return laeuft(geb, z) ? 'an' : ''; },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    laeufer(c, Math.floor(t * 1.1 + geb.id) % 4);                                               // eine Viertelrunde je knapp eine Sekunde
    const p = (t * 0.7 + geb.id * 0.3) % 1;                                                    // Öl tropft in die Schale
    if (p < 0.45) re(c, OELMUEHLE.x, OELMUEHLE.y + 11 + Math.floor(p * 4), 1, 1, 'a');
  },
  licht: [{ x: 52, y: 40, r: 9 }]
});

/* ---------- Schmelze ----------
   Niedriges, verrußtes Bruchsteinhaus mit dunklem Pultdach. Rechts davor ragt der hohe Schachtofen aus Lehm
   auf – das Merkmal, das man von weitem sieht. Unten am Ofen das Abstichloch und der Blasebalg, davor Schlacke
   und fertige Eisenbarren; links liegen Erz und Holzkohle auf Haufen. */

const OFEN = { x: 52, oben: -9, unten: 52, rOben: 5, rUnten: 10 };   // Mitte, Höhe und halbe Breite des Schachts
const ABSTICH = { x: 46, y: 56, b: 7, h: 4 };

/** Haufen aus Brocken (Erz, Kohle). farben = [Grund, Licht, Schatten, Glanz]. */
function haufen(c, x, y, b, h, zf, farben) {
  const [g, l, d, glanz] = farben;
  const bl = blatt(x - 1, y - 1, b + 2, h + 2);
  bl.ellipse(g, x + (b - 1) / 2, y + h - 1, b / 2, h - 0.5, y + h - 1);
  bl.umriss();
  bl.kanten(g, l, d);
  bl.jedes(g, (xx, yy) => {                                         // einzelne Brocken: oben hell, unten dunkel
    const v = zf();
    if ((xx * 3 + yy * 5) % 7 === 0) return d;
    if ((xx * 3 + yy * 5) % 7 === 1) return l;
    return v < 0.05 ? glanz : null;
  });
  bl.zeichne(c);
}

function zeichneSchmelze(c, info) {
  const zf = info.zufall;
  /* --- Haus aus verrußtem Bruchstein --- */
  re(c, 1, 30, 42, 34, 'k');
  bruchstein(c, 2, 31, 40, 32, zf, BRUCH_RUSS);
  re(c, 2, 31, 40, 3, 'x'); raster(c, 2, 34, 40, 2, 'x');                        // Ruß unter der Traufe
  re(c, 2, 31, 1, 32, 'x'); re(c, 41, 34, 1, 29, 's');
  /* vergittertes Fenster */
  re(c, 6, 37, 11, 9, 'k'); re(c, 7, 38, 9, 7, 'x'); re(c, 7, 42, 9, 3, 'N');
  for (let xx = 8; xx < 16; xx += 3) re(c, xx, 38, 1, 7, 'E');
  re(c, 5, 45, 13, 2, 'k'); re(c, 6, 45, 11, 1, 'S');
  /* offener Eingang mit Steinsturz, innen glimmt es schwach */
  sturz(c, 23, 34, 19, 'stein');
  offeneTuer(c, 25, 38, 15, 26, { boden: 'z', fluegel: false });
  re(c, 26, 52, 13, 1, 'R'); re(c, 30, 51, 4, 1, 'n');
  schwelle(c, 23, 61, 19);
  /* Werkzeug an der Wand: Schürhaken und Zange */
  re(c, 19, 38, 1, 20, 'E'); re(c, 18, 57, 3, 1, 'E');
  re(c, 21, 40, 1, 14, 'I'); re(c, 20, 39, 3, 2, 'E');

  /* --- Dach: Pultdach aus alten Ziegeln, stark verrußt --- */
  dach(c, -2, -6, 47, 38, zf, ZIEGEL_ALT, 0);
  for (let i = 0; i < 60; i++) re(c, 30 + Math.floor(zf() * 14), -4 + Math.floor(zf() * 30), 1, 1, zf() < 0.5 ? 'N' : 'k');

  /* --- Erz und Holzkohle links vor dem Haus --- */
  haufen(c, 0, 54, 14, 10, zf, ['R', 'r', 'N', 'I']);
  haufen(c, 11, 56, 13, 8, zf, ['x', 'z', 'k', 'E']);
  re(c, 2, 65, 2, 1, 'R'); re(c, 22, 65, 2, 1, 'x');

  /* --- Schachtofen --- */
  const o = OFEN;
  const sch = blatt(o.x - o.rUnten - 3, o.oben - 1, o.rUnten * 2 + 7, o.unten - o.oben + 3);
  for (let yy = o.oben; yy <= o.unten; yy++) {
    const a = (yy - o.oben) / (o.unten - o.oben);                               // oben schlank, unten bauchig
    const r = Math.round(o.rOben + (o.rUnten - o.rOben) * (1 - (1 - a) * (1 - a)));
    sch.re('d', o.x - r, yy, r * 2 + 1, 1);
  }
  sch.umriss();
  sch.kanten('d', 'e', 'D', 2);
  sch.jedes('d', (xx, yy) => ((yy - o.oben) % 9 === 8 ? 'D' : (zf() < 0.06 ? 'e' : null)));   // Lehmlagen
  sch.jedes('e', (xx, yy) => ((yy - o.oben) % 9 === 8 ? 'd' : null));
  sch.zeichne(c);
  /* Gichtöffnung oben: Ring aus Lehm, innen dunkel */
  re(c, o.x - o.rOben - 1, o.oben - 1, o.rOben * 2 + 3, 4, 'k');
  re(c, o.x - o.rOben, o.oben, o.rOben * 2 + 1, 1, 'e');
  re(c, o.x - o.rOben + 2, o.oben + 1, o.rOben * 2 - 3, 1, 'x');
  for (let i = 0; i < 14; i++) re(c, o.x - 3 + Math.floor(zf() * 7), o.oben + 3 + Math.floor(zf() * 8), 1, 1, 'N');   // Ruß am Schacht
  /* Unterbau aus Steinen */
  re(c, 39, 51, 25, 13, 'k');
  bruchstein(c, 40, 52, 23, 11, zf, BRUCH_RUSS);
  re(c, 40, 52, 23, 1, 's');
  /* Abstichloch */
  const a = ABSTICH;
  re(c, a.x - 2, a.y - 3, a.b + 4, a.h + 5, 'k');
  re(c, a.x - 1, a.y - 2, a.b + 2, 2, 'D'); re(c, a.x - 1, a.y - 2, a.b + 2, 1, 'd');
  asche(c, a.x, a.y, a.b, a.h + 1);
  /* Blasebalg liegt rechts am Unterbau, die Düse steckt im Ofen: zwei Bretter, dazwischen gefaltetes Leder */
  const bb = blatt(55, 53, 14, 10);
  bb.re('b', 58, 54, 10, 2); bb.re('8', 59, 56, 9, 2); bb.re('b', 58, 58, 10, 2);
  bb.re('E', 56, 56, 2, 2);
  bb.umriss();
  bb.zeichne(c);
  re(c, 58, 54, 10, 1, 'e'); re(c, 61, 56, 1, 2, 'n'); re(c, 64, 56, 1, 2, 'n'); re(c, 58, 59, 10, 1, 'B');
  /* Schlacke und Eisenbarren vor dem Ofen */
  re(c, 45, 63, 14, 3, 'k'); re(c, 46, 63, 12, 2, 'x'); re(c, 47, 63, 3, 1, 'z'); re(c, 53, 64, 3, 1, 'E');
  for (const [bx, by] of [[38, 62], [41, 64], [36, 65]]) { re(c, bx, by, 7, 3, 'k'); re(c, bx + 1, by + 1, 5, 1, 'E'); re(c, bx + 1, by + 1, 2, 1, 'I'); }
}

registriereGebaeude('schmelze', {
  hoehe: 14, rand: 8,
  zeichne: zeichneSchmelze,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    const o = OFEN, a = ABSTICH;
    glut(c, a.x, a.y, a.b, a.h, t, geb.id);
    glut(c, o.x - o.rOben + 2, o.oben + 1, o.rOben * 2 - 3, 1, t * 0.7, geb.id + 2);
    re(c, 27, 52, 11, 1, Math.floor(t * 1.5 + geb.id) % 3 ? 'r' : 'o');          // Widerschein im Eingang
    const s = Math.floor(t * 3 + geb.id) % 9;                                       // ab und zu ein Funke über der Gicht
    if (s < 3) re(c, o.x - 1 + s, o.oben - 3 - s * 2, 1, 1, s < 2 ? 'Z' : 'Q');
    rauch(c, o.x, o.oben - 2, t, geb.id * 0.29, true);
    rauch(c, o.x + 1, o.oben - 2, t + 3.5, geb.id * 0.29 + 0.5, true);
  },
  licht(geb, z) {
    return laeuft(geb, z) ? [{ x: 50, y: 58, r: 13 }, { x: 52, y: -8, r: 8 }, { x: 32, y: 50, r: 8 }] : [];
  }
});

/* ---------- Schmied ----------
   Quaderbau mit dunklem Schindeldach und großem Schornstein. Die Vorderseite ist zwischen zwei Steinpfeilern
   weit offen: links glüht die Esse unter ihrem Rauchfang, in der Mitte steht der Amboss auf dem Holzklotz,
   an der Rückwand hängen Zangen und fertige Waffen. Außen links ein Waffengestell, rechts der Löschtrog. */

const SCHINDEL_DUNKEL = { grund: 'n', hell: 'b', dunkel: 'N', reihe: 4, teil: 5 };
const ESSE = { x: 17, y: 46, b: 11, h: 2 };                     // Glutbett der Esse
const AMBOSS = { x: 38, y: 49 };                                // Spitze der Amboss-Bahn (Funken)

function zeichneSchmied(c, info) {
  const zf = info.zufall;
  /* --- Mauern links und rechts aus Quadern --- */
  re(c, 1, 30, 62, 34, 'k');
  quader(c, 2, 31, 60, 32, zf, GRAU, 6, 12);
  re(c, 2, 31, 60, 2, 'S'); raster(c, 2, 33, 60, 1, 'S');
  re(c, 2, 33, 1, 30, 'S'); re(c, 61, 33, 1, 30, 'q');
  re(c, 2, 60, 60, 3, 'S'); re(c, 2, 60, 60, 1, 'z');
  /* --- offene Werkstatt --- */
  re(c, 13, 35, 39, 29, 'k');
  re(c, 14, 36, 37, 28, 'x'); re(c, 14, 46, 37, 8, 'N'); raster(c, 14, 45, 37, 1, 'N');
  re(c, 14, 54, 37, 10, 'z'); re(c, 14, 54, 37, 1, 'x'); rauschen(c, 14, 55, 37, 9, 'xE', 0.12, zf);
  /* Waffen und Zangen an der Rückwand */
  for (const [wx, lang] of [[31, 12], [34, 10]]) {                               // Schwerter, Spitze nach unten
    re(c, wx, 37, 3, 3, 'k'); re(c, wx + 1, 37, 1, 2, 'A'); re(c, wx - 1, 40, 5, 1, 'A');
    re(c, wx + 1, 41, 1, lang, 'i'); re(c, wx + 1, 41 + lang, 1, 1, 'I');
  }
  re(c, 40, 37, 9, 9, 'k'); re(c, 41, 38, 7, 7, 'm'); re(c, 41, 38, 7, 1, 'M'); re(c, 41, 38, 1, 7, 'M');   // Schild
  re(c, 43, 40, 3, 3, 'a'); re(c, 44, 41, 1, 1, 'A'); re(c, 40, 37, 1, 1, 'x'); re(c, 48, 37, 1, 1, 'x'); re(c, 40, 45, 1, 1, 'x'); re(c, 48, 45, 1, 1, 'x');
  re(c, 50, 36, 1, 18, 'b'); re(c, 49, 35, 3, 3, 'i'); re(c, 50, 34, 1, 1, 'I');   // Speer
  re(c, 28, 38, 1, 8, 'E'); re(c, 27, 46, 1, 3, 'E'); re(c, 29, 46, 1, 3, 'E');      // Zange
  /* Esse: gemauerter Herd, darüber der Rauchfang */
  re(c, 14, 45, 16, 19, 'k');
  ziegelwand(c, 15, 48, 14, 15, zf, 0.25);
  re(c, 15, 48, 14, 1, 'o'); re(c, 15, 48, 1, 15, 'R');
  asche(c, ESSE.x, ESSE.y, ESSE.b, ESSE.h + 1);
  re(c, 13, 35, 18, 10, 'k');                                                    // Rauchfang
  re(c, 14, 35, 16, 9, 'S'); re(c, 15, 35, 14, 8, 's'); re(c, 28, 35, 1, 8, 'q'); re(c, 14, 43, 16, 1, 'z');
  re(c, 15, 41, 14, 2, 'S'); re(c, 16, 37, 2, 1, 'q'); re(c, 23, 39, 3, 1, 'S');
  /* Amboss auf dem Holzklotz */
  /* heller Boden vor dem Amboss, damit er sich vom dunklen Inneren abhebt */
  re(c, 28, 58, 22, 6, 'S'); re(c, 28, 58, 22, 1, 'z'); rauschen(c, 28, 59, 22, 5, 'zs', 0.15, zf);
  re(c, 33, 57, 12, 7, 'k'); re(c, 34, 58, 10, 6, 'b'); re(c, 34, 58, 10, 1, 'e'); re(c, 34, 58, 1, 6, 'B'); re(c, 37, 61, 4, 1, 'B');   // Holzklotz
  const am = blatt(27, 47, 24, 12);
  am.re('I', 31, 49, 16, 4);                                    // Bahn
  am.re('I', 28, 49, 3, 2); am.re('I', 29, 51, 2, 1);           // Horn
  am.re('I', 35, 53, 9, 2); am.re('I', 33, 55, 13, 2);          // Taille und Fuß
  am.umriss();
  am.kanten('I', 'i', 'E');
  am.zeichne(c);
  re(c, 31, 49, 16, 1, 'W'); re(c, 45, 50, 1, 1, 'k');          // blanke Bahn, Loch für den Abschrot
  re(c, 41, 45, 7, 3, 'k'); re(c, 42, 46, 5, 1, 'E'); re(c, 43, 47, 1, 2, 'k'); re(c, 38, 48, 6, 1, 'k'); re(c, 39, 48, 4, 1, 'b');   // Hammer liegt auf
  /* Pfeiler und Sturzbalken */
  pfeiler(c, 9, 37, 5, 27); pfeiler(c, 51, 37, 5, 27);
  re(c, 8, 33, 49, 5, 'k'); re(c, 9, 34, 47, 3, 'b'); re(c, 9, 34, 47, 1, 'e'); re(c, 9, 36, 47, 1, 'B');
  for (let xx = 14; xx < 54; xx += 10) re(c, xx, 35, 2, 1, 'B');
  /* außen links: Waffengestell mit Speeren und Schwertern */
  re(c, 1, 44, 9, 3, 'k'); re(c, 2, 45, 7, 1, 'b');
  for (const sx of [2, 5]) { re(c, sx, 36, 1, 28, 'b'); re(c, sx - 1, 34, 3, 3, 'k'); re(c, sx, 34, 1, 2, 'i'); }
  re(c, 7, 46, 1, 14, 'i'); re(c, 6, 45, 3, 1, 'A'); re(c, 7, 43, 1, 2, 'A');
  re(c, 1, 62, 9, 2, 'k'); re(c, 2, 62, 7, 1, 'B');
  /* außen rechts: Löschtrog mit Wasser, Eisenstangen */
  re(c, 52, 56, 12, 8, 'k'); re(c, 53, 57, 10, 6, 'n'); re(c, 53, 57, 10, 2, 'c'); re(c, 53, 57, 10, 1, 'C');
  re(c, 55, 58, 3, 1, 'l'); re(c, 53, 61, 10, 1, 'N');
  re(c, 57, 50, 1, 7, 'E'); re(c, 59, 49, 1, 8, 'I');                            // Stangen im Trog
  /* Kohle in einem Korb vor der Esse */
  ding(c, KORB, 16, 59, { v: 'x', V: 'z' });
  re(c, 24, 65, 2, 1, 'x'); re(c, 45, 65, 2, 1, 'E');

  /* --- Dach und Schornstein --- */
  dach(c, -2, -10, 68, 42, zf, SCHINDEL_DUNKEL, 14);
  moos(c, 34, 29, 26, zf, 3);
  schornstein(c, 15, -18, 12, 28, { grund: 'S', fuge: 'z', hell: 's' });
  for (let i = 0; i < 16; i++) re(c, 17 + Math.floor(zf() * 8), -14 + Math.floor(zf() * 8), 1, 1, zf() < 0.6 ? 'z' : 'S');   // Ruß
}

registriereGebaeude('schmied', {
  hoehe: 20, rand: 8,
  zeichne: zeichneSchmied,
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    const e = ESSE;
    glut(c, e.x, e.y, e.b, e.h + 1, t, geb.id);
    re(c, e.x + 1, e.y - 1, e.b - 2, 1, Math.floor(t * 2 + geb.id) % 3 ? 'R' : 'r');   // Schein am Rauchfang
    /* Hammerschläge: etwa alle 1,3 Sekunden springen zwei, drei Funken vom Amboss */
    const a = (t * 0.75 + geb.id * 0.37) % 1;
    if (a < 0.1) { re(c, AMBOSS.x, AMBOSS.y - 3, 1, 1, 'Z'); re(c, AMBOSS.x + 3, AMBOSS.y - 2, 1, 1, 'Q'); re(c, AMBOSS.x - 2, AMBOSS.y - 2, 1, 1, 'Z'); }
    else if (a < 0.2) { re(c, AMBOSS.x - 1, AMBOSS.y - 6, 1, 1, 'Q'); re(c, AMBOSS.x + 5, AMBOSS.y - 4, 1, 1, 'Z'); }
    else if (a < 0.28) re(c, AMBOSS.x + 6, AMBOSS.y - 2, 1, 1, 'Q');
    rauch(c, 21, -18, t, geb.id * 0.33);
  },
  licht(geb, z) {
    return laeuft(geb, z) ? [{ x: 22, y: 48, r: 14 }, { x: 38, y: 50, r: 8 }] : [];
  }
});

/* ---------- Bogner ----------
   Bretterhaus mit braunem Walmdach aus Schindeln. An der Wand rechts das Gestell mit Bögen, darunter die Werkbank und
   ein Köcher voller Pfeile. Links der Schießplatz: Strohballen als Kugelfang, davor die Zielscheibe auf einem
   Bock, ein kleiner Wimpel zeigt den Wind. */

const WIMPEL = { x: 1, y: 22 };                                 // Spitze der Wimpelstange

/** Bogen quer an zwei Haken: oben die gerade Sehne, darunter der Holzstab im flachen Bogen, in der Mitte der
    Griff mit Lederwicklung. x, y = linkes Ende der Sehne, b = Länge. */
function bogen(c, x, y, b, holz = 'H') {
  const bl = blatt(x - 1, y - 1, b + 2, 8);
  const m = x + (b - 1) / 2;
  for (let i = 0; i < b; i++) {
    const d = Math.round(4 * Math.sqrt(Math.max(0, 1 - ((x + i - m) / (b / 2)) ** 2)));
    bl.setze(holz, x + i, y + d);
    if (i > 1 && i < b - 2 && d > 0) bl.setze(holz, x + i, y + d - 1);
  }
  bl.umriss();
  bl.zeichne(c);
  re(c, x + 1, y, b - 2, 1, 't');                                // Sehne
  re(c, Math.floor(m) - 1, y + 3, 3, 2, '8');                    // Griff
}

function zeichneBogner(c, info) {
  const zf = info.zufall;
  /* --- Haus aus Brettern auf einem Steinsockel --- */
  re(c, 17, 30, 47, 34, 'k');
  bretterwand(c, 18, 31, 45, 28, zf, HOLZ);
  re(c, 18, 31, 45, 3, 'B'); raster(c, 18, 34, 45, 1, 'B');
  re(c, 18, 31, 2, 28, 'B'); re(c, 62, 34, 1, 25, 'e');
  sockel(c, 18, 59, 45, 4);
  re(c, 18, 38, 45, 1, 'B'); re(c, 18, 52, 45, 1, 'B');           // Querriegel
  /* Tür mit Bogen-Zeichen darüber */
  tuer(c, 26, 39, 13, 25, { holz: 'b', hell: 'e', dunkel: 'B' });
  sturz(c, 24, 36, 17);
  schwelle(c, 24, 61, 17);
  /* Fenster mit Läden */
  fenster(c, 49, 34, 9, 8, { laden: ['n', 'N'], ladenB: 3 });
  /* Gestell mit Bögen rechts neben der Tür */
  for (const [bx, by, bb, f] of [[41, 44, 20, 'w'], [42, 49, 19, 'H'], [43, 54, 17, 'e']]) bogen(c, bx, by, bb, f);
  for (const hx of [44, 57]) for (const hy of [43, 48, 53]) { re(c, hx, hy, 1, 2, 'k'); }   // Haken
  /* Werkbank mit einem rohen Bogenstab und Spänen */
  re(c, 40, 60, 18, 3, 'k'); re(c, 41, 61, 16, 1, 'e');
  re(c, 41, 63, 2, 2, 'k'); re(c, 55, 63, 2, 2, 'k');
  re(c, 39, 58, 21, 3, 'k'); re(c, 40, 59, 19, 1, 'H'); re(c, 52, 59, 3, 1, 'Y');
  for (const [sx, sy] of [[44, 63], [47, 64], [51, 63], [39, 65], [53, 65]]) re(c, sx, sy, 2, 1, zf() < 0.5 ? 'w' : 'H');
  /* Köcher voller Pfeile */
  re(c, 58, 50, 6, 14, 'k'); re(c, 59, 51, 4, 12, '8'); re(c, 59, 51, 1, 12, 'n'); re(c, 59, 55, 4, 1, 'n');
  for (const [px1, py1, f] of [[59, 46, 'W'], [61, 45, 'm'], [62, 47, 'W']]) { re(c, px1, py1, 1, 5, 'b'); re(c, px1, py1, 1, 2, f); }
  /* Bogenstäbe lehnen links neben der Tür */
  for (const [lx, ly] of [[20, 38], [22, 40]]) { re(c, lx, ly, 3, 26, 'k'); re(c, lx + 1, ly + 1, 1, 25, 'H'); }

  /* --- Dach --- */
  walmdach(c, 14, -12, 53, 44, zf, { ...SCHINDEL, grat: 'H' }, 13, 11);
  moos(c, 18, 29, 44, zf, 3);

  /* --- Schießplatz links: Kugelfang aus Strohballen, Zielscheibe, Wimpel --- */
  for (const [hx, hy] of [[-1, 28], [-1, 37], [7, 33]]) {
    const ballen = blatt(hx - 1, hy - 1, 13, 11);
    ballen.re('y', hx, hy, 11, 9);
    ballen.umriss(); ballen.kanten('y', 'w', 'Y');
    ballen.jedes('y', (xx, yy) => ((yy - hy) % 3 === 2 ? 'Y' : zf() < 0.12 ? 'w' : null));
    ballen.zeichne(c);
    re(c, hx + 3, hy, 1, 9, 'A'); re(c, hx + 8, hy, 1, 9, 'A');   // Schnüre
  }
  /* Zielscheibe auf dem Bock */
  for (const [lx, ly, lx2] of [[3, 49, 1], [13, 49, 15]]) linie(c, lx, ly, lx2, 63, 'k');
  linie(c, 4, 49, 2, 63, 'b'); linie(c, 12, 49, 14, 63, 'b');
  const sc = blatt(0, 35, 18, 18);
  sc.ellipse('y', 8.5, 44, 7.6, 7.6);
  sc.ellipse('m', 8.5, 44, 5.4, 5.4);
  sc.ellipse('W', 8.5, 44, 3.6, 3.6);
  sc.ellipse('m', 8.5, 44, 1.6, 1.6);
  sc.umriss();
  sc.kanten('y', 'w', 'Y');
  sc.jedes('y', (xx, yy) => ((xx + yy) % 3 === 0 ? 'Y' : null));
  sc.zeichne(c);
  /* zwei Pfeile stecken in der Scheibe */
  for (const [px1, py1] of [[12, 40], [4, 46]]) {                   // Schaft schräg nach vorn, hinten die Federn
    re(c, px1, py1, 1, 1, 'k'); re(c, px1 + 1, py1 + 1, 1, 1, 'b'); re(c, px1 + 2, py1 + 2, 1, 1, 'b');
    re(c, px1 + 3, py1 + 3, 2, 1, 'W'); re(c, px1 + 3, py1 + 4, 1, 1, 'm'); re(c, px1 + 4, py1 + 2, 1, 1, 'm');
  }
  /* Wimpelstange (der Wimpel selbst wird bewegt gezeichnet) */
  re(c, WIMPEL.x - 1, WIMPEL.y, 3, 8, 'k'); re(c, WIMPEL.x, WIMPEL.y + 1, 1, 6, 'b');
  if (info.variante !== 'an') wimpel(c, 0);
  grasbueschel(c, 17, 64); grasbueschel(c, 63, 64);
}

/** Kleiner roter Wimpel an der Stange; stand 0 … 2 = Wehen. */
function wimpel(c, stand) {
  const { x, y } = WIMPEL;
  const form = [['kkkk.', 'kmmMk', 'kmMk.', 'kk...'], ['kkk..', 'kmmkk', 'kmMMk', 'kkkk.'], ['kkkk.', 'kmMMk', 'kmk..', 'kk...']][stand % 3];
  ding(c, form, x, y);
}

registriereGebaeude('bogner', {
  hoehe: 14, rand: 8,
  zeichne: zeichneBogner,
  variante() { return 'an'; },                                    // der Wimpel weht immer, also nie im festen Bild
  animation(c, geb, t, z) {
    wimpel(c, Math.floor(t * 0.9 + geb.id) % 3);                   // langsam, etwa ein Wechsel je Sekunde
    if (!laeuft(geb, z)) return;
    const a = (t * 0.6 + geb.id * 0.2) % 1;                        // Späne fallen von der Werkbank
    if (a < 0.3) re(c, 46 + Math.floor(a * 10), 59 + Math.floor(a * 12), 1, 1, 'w');
  },
  licht: [{ x: 54, y: 40, r: 9 }]
});
