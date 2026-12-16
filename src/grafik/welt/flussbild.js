/* Malt den Fluss am Südrand des Dorfs: Uferwiese, Kies, Schilf, ruhiges Wasser, im Winter eine Eisdecke, und dahinter

   den Wald, der wieder beginnt. Form: fluss.js.

   Das Band ist FLUSS_P + 1 Pixel breit (BAND_Y0 … BAND_Y1 hoch) und wiederholt sich nach FLUSS_P Pixeln ohne Naht
   (die letzte Spalte gleicht der ersten, damit beim Zeichnen zwei Stücke ein Pixel überlappen können). boden.js malt
   es einmal je Jahreszeit (in Schritten, wie den Grund) und legt es je Bild mit ein oder zwei drawImage über den Boden.
   Über der Uferwiese ist das Band innerhalb der Karte durchsichtig: Dort zeigt sich der Boden der Karte, der Wald der
   Karte weicht dem Fluss selbst (natur.js, wiese.js). Außerhalb der Karte malt das Band den Außenwald nach – ohne die
   Bäume, die am Fluss stünden – damit keine halben Kronen stehen bleiben.

   Je Bild bewegt sich nur wenig: ein paar helle Lichtstreifen, die langsam nach Osten wandern (zeichneFlussLicht). */

import { neuesBild, hash, rasterwert, farbZahl, stempel, FZ } from './pixelbild.js';
import { naturPixel } from './natur-sprites.js';
import { WELT, aussenDinge } from './natur.js';
import { aussenGrund, aussenBoden, stempleDing } from './wiese.js';
import {
  FLUSS_P, BAND_Y0, BAND_Y1, HAFEN_MITTE_X, amFluss,
  wasserNord, wasserSued, kiesNord, kiesSued, lichtungNord, lichtungSued, rinne
} from './fluss.js';

/* Farben, die der Palette für ruhiges Flusswasser und Eis fehlen (nur hier benutzt, im Bericht genannt).
   Bewusst gedeckt und grünlich wie ein Fluss im Süden, kein Schwimmbadblau. */
export const FLUSS_FARBEN = {
  flussSchatten: '#26464f',   // Spiegelung des Nordufers
  flussTief: '#2d5560',
  flussMitte: '#386670',
  flussFlach: '#477770',
  flussKante: '#58836f',      // trübes Wasser am Rand
  flussHell: '#6c9894',       // ruhige Kräusel (fest gemalt)
  flussLicht: '#a7c8bf',      // wandernde Lichtstreifen (je Bild)
  eis: '#d3e0dd',
  eisSchatten: '#a6bdbd',
  eisRiss: '#8aa4a6'
};
const F = {};
for (const k in FLUSS_FARBEN) F[k] = farbZahl(FLUSS_FARBEN[k]);

const P = FLUSS_P, H = BAND_Y1 - BAND_Y0, B = P + 1;
const HAFEN_RUHE = 96;                   // so weit links und rechts der Hafenmitte wächst am Nordufer kein Schilf

/* Weiches Rauschen, das sich nach P wiederholt (zelle muss P teilen). */
function prausch(x, y, zelle, s) {
  const m = P / zelle;
  const gx = x / zelle, gy = y / zelle;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  let fx = gx - ix, fy = gy - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a, b) => hash(((a % m) + m) % m, b, s);
  const a = w(ix, iy), b = w(ix + 1, iy), c = w(ix, iy + 1), d = w(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/* Schilf je Jahreszeit: [Halm dunkel, Halm, Halm hell, Kolben] */
const SCHILF = [
  ['G', 'O', 'L', null],
  ['G', 'O', 'L', 'D'],
  ['T', 'Y', 'y', 'D'],
  ['S', 'T', '0', 'N']
];

let merker = null;      // { jz, band } – das Band hängt nur an der Jahreszeit

/** Malt das Band für eine Jahreszeit (Generator wie erzeugeGrundSchritte, hält nach jedem Stück an).
    T = toene(jz) aus wiese.js. Gibt { bild, x0: 0, y0: BAND_Y0, p: P } zurück. */
export function* flussBandSchritte(jz, T) {
  if (merker && merker.jz === jz) return merker.band;
  const bild = neuesBild(B, H), d = bild.d;
  const winter = jz === 3;

  /* Form je Spalte einmal rechnen */
  const wn = new Float32Array(B), ws = new Float32Array(B), kn = new Float32Array(B), ks = new Float32Array(B);
  const ln = new Float32Array(B), ls = new Float32Array(B), en = new Float32Array(B), es = new Float32Array(B);
  const rn = new Float32Array(B), sp = new Float32Array(B);
  for (let x = 0; x < B; x++) {
    wn[x] = wasserNord(x); ws[x] = wasserSued(x); kn[x] = kiesNord(x); ks[x] = kiesSued(x);
    ln[x] = lichtungNord(x); ls[x] = lichtungSued(x);
    rn[x] = rinne(x);
    /* Spiegelung des Nordufers (Wiese, Schilf, Waldrand): 3 … 10 Pixel, ausgefranst */
    sp[x] = 3 + 7 * prausch(x, 5, 32, 45) + (hash(x % P, 3, 46) < 0.35 ? 1.5 : 0);
    /* Eisrand im Winter: ausgefranst, 2 … 9 Pixel ins Wasser */
    en[x] = winter ? 2 + 7 * prausch(x, 0, 32, 41) + (hash(x % P, 1, 42) < 0.3 ? 1 : 0) : 0;
    es[x] = winter ? 2 + 6 * prausch(x, 9, 32, 43) + (hash(x % P, 2, 44) < 0.3 ? 1 : 0) : 0;
  }

  /* ---------- 1. Flächen ---------- */
  for (let yy = 0; yy < H; yy++) {
    const y = yy + BAND_Y0;
    for (let x = 0; x < B; x++) {
      const xm = x % P, i = yy * B + x;
      let f;
      if (y < ln[x]) {
        /* Wald (außerhalb der Karte) oder durchsichtig (Karte); am Rand der Lichtung gerastert in die Wiese */
        const rand = y - (ln[x] - 10);
        if (rand > 0 && rasterwert(xm, y) < rand / 10) f = wiese(xm, y, T, winter);
        else f = xm < WELT && y < WELT ? 0 : aussenGrund(xm, y, T, jz);
      } else if (y < kn[x]) {
        f = wiese(xm, y, T, winter);
        /* ein paar Kiesel laufen in die Wiese aus */
        if (kn[x] - y < 4 && hash(xm, y, 61) < 0.35) f = kies(xm, y, false);
      } else if (y < wn[x]) {
        f = kies(xm, y, wn[x] - y < 2.2);
      } else if (y < ws[x]) {
        f = winter ? eisDecke(xm, y, y - wn[x], ws[x] - y, ws[x] - wn[x], rn[x])          // KONZEPT 14.8: ganz zu
          : wasser(xm, y, y - wn[x], ws[x] - y, ws[x] - wn[x], en[x], es[x], rn[x], sp[x]);
      } else if (y < ks[x]) {
        f = kies(xm, y, y - ws[x] < 1.6);
      } else if (y < ls[x]) {
        f = wiese(xm, y, T, winter);
        if (y - ks[x] < 3 && hash(xm, y, 62) < 0.3) f = kies(xm, y, false);
      } else {
        const rand = ls[x] + 10 - y;
        f = rand > 0 && rasterwert(xm, y) < rand / 10 ? wiese(xm, y, T, winter) : aussenGrund(xm, y, T, jz);
      }
      d[i] = f;
    }
    if (yy % 12 === 11) yield;
  }

  /* ---------- 2. Kleinkram am Ufer ---------- */
  const set = (x, y, f) => { if (f && x >= 0 && x < B && y >= BAND_Y0 && y < BAND_Y1) d[(y - BAND_Y0) * B + x] = f; };
  /* größere Kiesel mit Licht von oben rechts */
  for (let x = 0; x < P; x += 3) {
    for (const [oben, unten, s] of [[kn[x], wn[x], 71], [ws[x], ks[x], 72]]) {
      if (hash(x, s, 73) > 0.22) continue;
      const y = Math.round(oben + 1 + hash(x, s, 74) * Math.max(0, unten - oben - 3));
      const xx = x + Math.floor(hash(x, s, 75) * 3);
      set(xx, y, FZ.s); set(xx + 1, y, FZ.q); set(xx, y + 1, FZ.S); set(xx + 1, y + 1, FZ.s);
      if (hash(x, s, 76) < 0.4) { set(xx + 2, y + 1, FZ.S); set(xx + 2, y, FZ.s); }
      if (xx + 2 >= P) { set(xx - P, y, FZ.s); set(xx + 1 - P, y, FZ.q); set(xx - P, y + 1, FZ.S); set(xx + 1 - P, y + 1, FZ.s); }
    }
  }
  /* Halme und Blumen auf der Uferwiese */
  for (let x = 0; x < P; x++) {
    for (const [y0, y1, s] of [[ln[x], kn[x], 81], [ks[x], ls[x], 82]]) {
      for (let k = 0; k < 2; k++) {
        if (hash(x, s + k, 83) > 0.09) continue;
        const y = Math.round(y0 + hash(x, s + k, 84) * (y1 - y0));
        if (y < y0 + 2) continue;
        const v = hash(x, s + k, 85);
        if (v < 0.55) { set(x, y, T.wildHalm); set(x, y - 1, T.wildHalm); set(x + 1, y, T.wildDunkel); }
        else if (v < 0.8) { set(x, y, T.wildHalmHell); set(x + 1, y - 1, T.wildHalm); }
        else if ((jz === 0 || jz === 1) && v < 0.88) { set(x, y, jz === 0 ? FZ['2'] : FZ.y); set(x, y + 1, T.halm); }
        else if (jz === 0 && v < 0.93) { set(x, y, FZ['1']); set(x, y + 1, T.halm); }
      }
    }
  }
  yield;

  /* Schilf in Büscheln an beiden Ufern (steht teils im flachen Wasser), nicht vor dem Hafen */
  const farben = SCHILF[jz];
  for (let x = 0; x < P; x += 2) {
    for (const nord of [true, false]) {
      if (nord && Math.abs(x - HAFEN_MITTE_X) < HAFEN_RUHE) continue;
      const dicht = prausch(x, nord ? 3 : 7, 64, nord ? 91 : 92);
      if (dicht < 0.42 || hash(x, nord ? 1 : 2, 93) > (dicht - 0.38) * 1.5) continue;
      /* teils am Ufer, teils im flachen Wasser */
      const tief = hash(x, nord ? 3 : 4, 94), imWasser = tief > 0.55;
      const fuss = nord ? Math.round(wn[x] + (imWasser ? 2 + tief * 4 : -1 + tief * 2)) : Math.round(ws[x] + (imWasser ? -1 - tief * 3 : 1 + tief * 3));
      halm(set, x, fuss, 6 + Math.floor(hash(x, 5, 96) * 7), hash(x, 6, 97), farben, winter, imWasser && !winter);
    }
  }
  yield;

  /* Büsche, Felsen, Treibholz und ein paar junge Bäume am Ufer (Bilder aus natur-sprites.js), nach Tiefe gestempelt */
  const deko = [];
  for (let x = 8; x < P; x += 16) {
    for (const nord of [true, false]) {
      if (nord && Math.abs(x - HAFEN_MITTE_X) < HAFEN_RUHE + 40) continue;
      const h = hash(x, nord ? 11 : 12, 201), lage = hash(x, nord ? 13 : 14, 202), v = hash(x, nord ? 15 : 16, 203);
      const dx = x + Math.floor(lage * 8);
      if (h < 0.075) deko.push({ typ: 'strauch', v: Math.floor(v * 3), x: dx, y: nord ? ln[x] + 5 + lage * 9 : ls[x] - 3 - lage * 9 });
      else if (h < 0.1) deko.push({ typ: 'fels', v: Math.floor(v * 4), x: dx, y: nord ? wn[x] + 3 : ws[x] + 1 });
      else if (h < 0.115) deko.push({ typ: 'stamm', v: 0, x: dx, y: nord ? kn[x] + 3 : ks[x] - 1 });
      else if (!nord && h < 0.14) deko.push({ typ: 'baeumchen', v: Math.floor(v * 2), x: dx, y: ls[x] - 2 - lage * 6 });
      else if (nord && h < 0.13) deko.push({ typ: 'baeumchen', v: Math.floor(v * 2), x: dx, y: ln[x] + 8 + lage * 6 });
    }
  }
  deko.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const ding of deko) {
    const s = naturPixel(ding.typ, ding.v, jz), y = Math.round(ding.y) - BAND_Y0 - s.oy;
    for (const versatz of [0, -P, P]) stempel(bild, s.bild, ding.x + versatz - s.ox, y);
  }
  yield;

  /* ---------- 3. Außenwald: alles, was nicht am Fluss steht (gleich wie das Musterbild darunter) ---------- */
  const dinge = aussenDinge(-40, BAND_Y0, B + 40, BAND_Y1, (x, y) => !amFluss(((x % P) + P) % P, y));
  let n = 0;
  for (const ding of dinge) { aussenBoden(bild, ding, T, jz, 0, BAND_Y0); if (++n % 500 === 0) yield; }
  for (const ding of dinge) { stempleDing(bild, ding, T, jz, 0, BAND_Y0); if (++n % 250 === 0) yield; }

  /* ---------- 4. Innerhalb der Karte über der Uferwiese durchsichtig (dort gilt der Boden der Karte) ---------- */
  for (let x = 0; x < B; x++) {
    if (x % P >= WELT) continue;
    const bis = Math.min(WELT, Math.ceil(ln[x])) - BAND_Y0;
    for (let yy = 0; yy < bis; yy++) {
      const y = yy + BAND_Y0, rand = y - (ln[x] - 10);
      if (rand > 0 && rasterwert(x % P, y) < rand / 10) continue;
      d[yy * B + x] = 0;
    }
  }
  yield;
  merker = { jz, band: { bild, x0: 0, y0: BAND_Y0, p: P } };
  return merker.band;
}

/* Uferwiese: wilde Wiese mit ruhigen, verwirbelten Flecken (ohne Wirbel hätten sie die Rautenform des
   Rauschgitters), im Winter mit Reif. */
function wiese(x, y, T, winter) {
  const wx = x + (prausch(x, y, 64, 21) - 0.5) * 40, wy = y + (prausch(x, y, 64, 22) - 0.5) * 40;
  const fleck = prausch(wx, wy, 32, 3) * 0.7 + prausch(wx, wy, 16, 4) * 0.3, r = rasterwert(x, y);
  if (winter && prausch(wx, wy, 16, 7) + (hash(x, y, 8) - 0.5) * 0.3 > 0.76) return FZ['0'];
  if (fleck > 0.64 || (fleck > 0.60 && r < (fleck - 0.60) * 25)) return T.wildHell;
  if (fleck < 0.33 || (fleck < 0.37 && r < (0.37 - fleck) * 25)) return T.wildDunkel;
  return T.wild;
}

/* Kies: trocken hell und gemischt, stellenweise Sand, am Wasser nass und dunkel. */
function kies(x, y, nass) {
  const h = hash(x, y, 51);
  if (nass) return h < 0.45 ? FZ['9'] : h < 0.75 ? FZ.S : h < 0.9 ? FZ.z : FZ.s;
  if (prausch(x, y, 32, 52) > 0.6) return h < 0.5 ? FZ.t : h < 0.8 ? FZ.T : h < 0.93 ? FZ.s : FZ.q;   // Sand
  return h < 0.40 ? FZ.s : h < 0.55 ? FZ.t : h < 0.80 ? FZ.S : h < 0.92 ? FZ.q : FZ.z;
}

/* Wasser: oben = Abstand zur Nordkante, unten = zur Südkante, breite = ganze Breite, rin = Lage der tiefen Rinne
   (0 … 1), spiegel = Breite der Spiegelung des Nordufers. Am Rand trüb und flach, in der Rinne tief (gerasterte
   Übergänge, kein Verlauf), dazu ruhige Kräusel in Strömungsrichtung und flache Sandbänke am Südufer.
   eisN, eisS = Breite des Eisrands im Winter (0 sonst). */
function wasser(x, y, oben, unten, breite, eisN, eisS, rin, spiegel) {
  if (oben < eisN || unten < eisS) {
    const rest = oben < eisN ? eisN - oben : eisS - unten;
    if (rest < 1) return F.eisSchatten;                      // Kante zum offenen Wasser
    const h = hash(x, y, 31);
    if (h < 0.04) return F.eisRiss;
    if (h > 0.985) return FZ.W;
    return rest < 2 && h < 0.5 ? F.eisSchatten : F.eis;
  }
  const r = rasterwert(x, y), rand = Math.min(oben, unten);
  const u = oben / breite, rinneAb = Math.abs(u - rin);        // Abstand zur Mitte der Rinne (Anteil der Breite)
  /* Kräusel: kurze Striche in Reihen, hell im flachen, dunkel in der Rinne */
  if (rand > 4 && (y % 3) === 1) {
    const lauf = x + Math.floor(y / 3) * 23, seg = Math.floor(lauf / 7);
    const z = hash(seg, y, 32);
    if (z < 0.05 && lauf % 7 < 2 + (z * 80 | 0) % 4) return rinneAb < 0.15 ? F.flussMitte : F.flussHell;
  }
  /* Spiegelung des Nordufers: dunkel, unten ausgefranst */
  if (oben < spiegel - 1 || (oben < spiegel + 1.5 && r < (spiegel + 1.5 - oben) / 3)) return oben < 1.2 ? F.flussKante : F.flussSchatten;
  if (rand < 1.5) return F.flussKante;
  /* Sandbänke am Südufer: flache, helle Flecken */
  if (unten < 14 && prausch(x, y, 64, 33) + (14 - unten) / 40 > 0.78) return unten < 5 || r < 0.5 ? F.flussKante : F.flussFlach;
  if (rand < 4 || (rand < 8 && r < (8 - rand) / 4)) return F.flussFlach;
  if (rinneAb < 0.13 || (rinneAb < 0.2 && r < (0.2 - rinneAb) / 0.07)) return F.flussTief;
  return F.flussMitte;
}

/* Eisdecke im Winter (KONZEPT 14.8: der Fluss ist zugefroren). Eine ruhige, matte Fläche ohne Glanzlicht: helles Eis,
   an beiden Ufern ein schmaler Streifen angewehter Schnee mit dunkler Unterkante, über der tiefen Rinne stellenweise
   dunkler (dort ist das Eis dünn), dazu wenige lange Risse. Keine Flecken mitten auf dem Eis: Sie sahen aus wie
   Bildfehler. Gleiche Werte wie wasser(); wiederholt sich nach P wie das ganze Band. */
function schneeBreite(x, nord) {          // 0 = hier liegt keiner; sonst so viele Pixel weit aufs Eis
  const w = prausch(x, nord ? 11 : 17, 64, 60) * 0.7 + prausch(x, nord ? 12 : 18, 16, 61) * 0.3;
  return w < 0.34 ? 0 : Math.round(2 + (w - 0.34) * 16);
}
function eisDecke(x, y, oben, unten, breite, rin) {
  const rand = Math.min(oben, unten), r = rasterwert(x, y);
  /* angewehter Schnee am Ufer, darunter eine Reihe Schatten */
  const schnee = schneeBreite(x, oben < unten);
  if (schnee && rand < schnee) return rand < schnee - 1 && hash(x, y, 58) > 0.06 ? FZ['0'] : rand < 1.2 ? F.eisSchatten : FZ['0'];
  if (schnee && rand < schnee + 1) return F.eisSchatten;
  if (rand < 1.2) return F.eisRiss;                                           // Kante am Kies
  if (oben < 3 && r < (3 - oben) / 3) return F.eisSchatten;                   // Schatten des Nordufers auf dem Eis
  /* wenige Risse: zwei gezackte Linien, je Stück mal da, mal lange nicht; selten eine kurze Verästelung */
  for (let k = 0; k < 2; k++) {
    if (prausch(x, k * 7, 128, 51 + k) < 0.6) continue;
    const linie = breite * (0.32 + k * 0.36 + (prausch(x, k * 3, 64, 53 + k) - 0.5) * 0.3) + (prausch(x, k * 5, 8, 56) - 0.5) * 5;
    const stufe = breite * (0.32 + k * 0.36 + (prausch(x + 1, k * 3, 64, 53 + k) - 0.5) * 0.3) + (prausch(x + 1, k * 5, 8, 56) - 0.5) * 5;
    if (oben >= Math.min(linie, stufe) - 0.5 && oben <= Math.max(linie, stufe) + 0.5) return F.eisRiss;
    const ast = hash(Math.floor(x / 16), k, 55 + k);
    if (ast < 0.16 && x % 16 < 8 && Math.abs(oben - linie - (x % 16) * (ast < 0.08 ? 1 : -1)) < 0.55) return F.eisRiss;
  }
  /* über der Rinne ist das Eis stellenweise dünn: lange, flache Flecken, Rand gerastert */
  const rinneAb = Math.abs(oben / breite - rin) + (prausch(x, y, 16, 63) - 0.5) * 0.12, duenn = (prausch(x, 23, 128, 62) - 0.42) * 0.36;
  if (duenn > 0 && (rinneAb < duenn || (rinneAb < duenn + 0.05 && r < (duenn + 0.05 - rinneAb) / 0.05))) return F.eisSchatten;
  return F.eis;
}

/* Ein Schilfbüschel: 3 bis 7 Halme, manche mit Kolben; im Winter fahl und teils geknickt. Steht es im Wasser,
   kräuselt es sich um den Fuß. */
function halm(set, x, fuss, hoehe, z, farben, winter, imWasser) {
  const zahl = 3 + Math.floor(z * 5);
  for (let k = 0; k < zahl; k++) {
    const hx = x + k - (zahl >> 1) + (k & 1);
    const h = Math.max(3, hoehe - ((k * 5 + Math.floor(z * 9)) % 5) - (winter && k % 3 === 1 ? 3 : 0));
    for (let j = 0; j < h; j++) {
      const f = j < 2 ? farben[0] : j > h - 3 ? farben[2] : farben[1];
      set(hx, fuss - j, FZ[f]);
    }
    if (farben[3] && k % 3 === 0 && h > 6) { set(hx, fuss - h, FZ[farben[3]]); set(hx, fuss - h + 1, FZ[farben[3]]); }
    if (winter && k % 2 === 0) set(hx, fuss - h + 1, FZ['0']);
  }
  /* dunkler Fuß, im Wasser mit hellem Kräuselring */
  const l = x - (zahl >> 1) - 1, r = x + zahl - (zahl >> 1) + 1;
  for (let i = l + 1; i < r; i++) set(i, fuss + 1, F.flussSchatten);
  if (imWasser) { set(l - 1, fuss + 1, F.flussHell); set(l, fuss + 1, F.flussHell); set(r, fuss + 1, F.flussHell); set(l + 1, fuss + 2, F.flussHell); set(r - 1, fuss + 2, F.flussHell); }
}

/* ---------- je Bild ---------- */

/* Bahnen der Lichtstreifen: v = Lage zwischen Nord- und Südufer, abstand zwischen zwei Streifen, tempo in px/s */
const BAHNEN = [
  { v: 0.27, abstand: 173, tempo: 6, versatz: 11 },
  { v: 0.5, abstand: 211, tempo: 8.5, versatz: 97 },
  { v: 0.71, abstand: 191, tempo: 7, versatz: 53 }
];

/** Wenige helle Lichtstreifen, die langsam nach Osten wandern (ganze Pixel, kein Verlauf). Nachts keine.
    hell = helligkeit(z) (0,15 Nacht … 1 Tag). */
export function zeichneFlussLicht(c, si, t, hell) {
  if (hell < 0.5 || si.y1 < BAND_Y0 + 120 || si.y0 > BAND_Y0 + 250) return;
  if (merker && merker.jz === 3) return;                     // Winter: Eis glänzt nicht (KONZEPT 14.8)
  const x0 = Math.floor(si.x0) - 8, x1 = Math.ceil(si.x1) + 8;
  for (let b = 0; b < BAHNEN.length; b++) {
    const bahn = BAHNEN[b], schub = t * bahn.tempo + bahn.versatz;
    const i0 = Math.floor((x0 - schub) / bahn.abstand) - 1, i1 = Math.ceil((x1 - schub) / bahn.abstand);
    for (let i = i0; i <= i1; i++) {
      const z = hash(i, b, 301);
      /* Streifen atmen: werden länger und kürzer, verschwinden zwischendurch ganz */
      const lang = Math.round(6.5 * Math.sin(t * (0.35 + z * 0.3) + z * 40) - 0.5);
      if (lang < 2) continue;
      const x = Math.round(i * bahn.abstand + schub + z * 60);
      if (x + lang < x0 || x > x1) continue;
      const xm = ((x % P) + P) % P, n = wasserNord(xm), s = wasserSued(xm);
      const y = Math.round(n + (s - n) * (bahn.v + (hash(i, b, 302) - 0.5) * 0.12));
      c.fillStyle = FLUSS_FARBEN.flussLicht;
      c.fillRect(x, y, lang, 1);
      if (lang > 3) { c.fillStyle = FLUSS_FARBEN.flussHell; c.fillRect(x + 2, y + 1, lang - 2, 1); }
    }
  }
}
