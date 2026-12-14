/* Bilder der wilden Natur: Eichen, Pinien, wilde Ölbäume, Bäumchen, Sträucher, Felsen, Stümpfe, Grenzsteine.
   Alles wird im Code gemalt (keine Bilddateien), je Jahreszeit einmal, und dann gemerkt.

   Bäume bestehen aus einem Stamm und einer Krone aus mehreren runden „Puffs“. Jeder Puff ist oben rechts hell
   und unten links dunkel (Licht von oben rechts); so entsteht das Laub ohne Verläufe, nur aus 4 Farben.
   Im Winter stehen Laubbäume kahl (Äste mit Raureif), Pinien und Ölbäume bleiben grün. */

import { neuesBild, punkt, umriss, hash, FZ, zuLeinwand } from './pixelbild.js';

/* Laubfarben dunkel → hell, je Jahreszeit (0 Frühling … 3 Winter). Mehrere Reihen = verschiedene Bäume. */
const LAUB = [
  [['G', 'g', 'h', 'L'], ['j', 'G', 'g', 'h'], ['G', 'g', 'h', 'L']],
  [['j', 'G', 'g', 'h'], ['J', 'j', 'G', 'g'], ['j', 'G', 'g', 'h']],
  [['R', 'r', 'o', 'Q'], ['A', 'Y', 'y', 'w'], ['D', 'd', 'e', 'Y']],
  null
];
const NADEL = ['J', 'j', 'G', 'g'];        // Pinie: immer dunkelgrün
const OLIVE = ['J', '7', 'O', 'L'];        // wilder Ölbaum: silbrig-oliv
const STRAUCH_WINTER = ['J', 'j', '7', 'G'];

/* Formen. stamm = Höhe des Stamms bis zur Kronenmitte, puffs = [x, y, Radius] um die Kronenmitte. */
const EICHEN = [
  { stamm: 21, dick: 6, puffs: [[-9, 5, 8], [8, 6, 8], [0, 7, 8], [-13, -2, 8], [13, -3, 8], [-4, -5, 10], [6, -8, 9], [-2, -14, 8]] },
  { stamm: 24, dick: 7, puffs: [[-12, 6, 9], [11, 7, 9], [0, 8, 9], [-17, -2, 8], [17, -3, 8], [-7, -5, 11], [8, -7, 11], [-9, -15, 8], [5, -17, 9], [0, -9, 10]] },
  { stamm: 22, dick: 5, puffs: [[-7, 5, 7], [6, 6, 7], [0, 6, 7], [-9, -3, 7], [9, -4, 7], [-2, -8, 9], [4, -15, 7], [-4, -18, 6]] }
];
const PINIEN = [
  { stamm: 44, dick: 4, flach: 0.72, puffs: [[-17, 3, 6], [-8, 4, 7], [2, 4, 7], [12, 3, 7], [19, 3, 5], [-12, -2, 7], [-2, -3, 8], [8, -3, 8], [16, -1, 5], [-6, -7, 6], [4, -8, 6]] },
  { stamm: 35, dick: 4, flach: 0.72, puffs: [[-12, 3, 6], [-4, 4, 7], [6, 3, 7], [13, 3, 5], [-8, -2, 7], [2, -3, 8], [10, -2, 6], [-2, -7, 5]] }
];
const OELBAEUME = [
  { stamm: 14, dick: 7, puffs: [[-9, 1, 7], [0, -5, 8], [9, 0, 7], [-3, 4, 6], [6, 5, 6], [-12, -6, 5], [12, -7, 5]] },
  { stamm: 12, dick: 6, puffs: [[-7, 1, 6], [1, -4, 7], [8, 1, 6], [0, 4, 6], [-10, -5, 4]] }
];
const BAEUMCHEN = [
  { stamm: 14, dick: 3, puffs: [[-4, 2, 5], [4, 1, 5], [0, -4, 6]] },
  { stamm: 12, dick: 2, puffs: [[-3, 1, 4], [3, 0, 5], [0, -5, 4]] }
];
const STRAEUCHER = [
  { puffs: [[-5, 0, 5], [4, -1, 6], [0, -4, 5], [10, 1, 4]] },
  { puffs: [[-3, 0, 4], [3, -1, 5]] },
  { puffs: [[-8, 0, 5], [0, -2, 6], [8, 0, 5], [3, -5, 4]] }
];
const FELSEN = [
  [[0, 0, 5, 6]],
  [[0, 0, 9, 10]],
  [[-5, 0, 8, 12], [7, 0, 6, 7]],
  [[-8, 0, 6, 6], [3, 0, 10, 15], [13, 0, 5, 5]]
];

const STUMPF = [
  '..kkkkkk..',
  '.kHHeHHHk.',
  'kHeHHHeHHk',
  'kBHHHHHHbk',
  'kNBBBBbbbk',
  'kNBBNBBbbk',
  'kNNBkkBBbk',
  '.kkk..kkk.'
];
const STAMM = [
  '..kkkkkkkkkkkkkkkkk...',
  '.kbbbGgbbbbbbbbGgbbkk.',
  'kBBbBBBBBbBBBBBBBBkHek',
  'kNBBBBNBBBBBBNBBBBkeHk',
  '.kNNNNNNNNNNNNNNNNkHk.',
  '..kkkkkkkkkkkkkkkkkk..'
];
const GRENZSTEIN = [
  '.kkkk.',
  'kqqsSk',
  'kqssSk',
  'kqssSk',
  'kqsSSk',
  'kssSSk',
  'kssSzk',
  'kkkkkk'
];
const ECKSTEIN = [
  '..kkkk..',
  '.kqqqsk.',
  'kqqqssSk',
  'kmmmmMMk',
  'kqqssSSk',
  'kqsssSSk',
  'kqsssSSk',
  'kqssSSSk',
  'kssSSSzk',
  'kkkkkkkk'
];

function farben(reihe) { return reihe.map(z => FZ[z]); }

/* Stamm von unten nach oben. Gibt die Pixel als Liste zurück (für die Schattierung unter der Krone). */
function maleStamm(bild, cx, fuss, hoehe, dick, saat, krumm = 0) {
  for (let i = 0; i < hoehe; i++) {
    const y = fuss - 1 - i;
    const w = dick + (i < 2 ? 2 : i < 4 ? 1 : 0);                 // Wurzelansatz etwas breiter
    const x0 = cx - Math.floor(w / 2) + Math.round(Math.sin(i / 7 + saat) * krumm);
    for (let j = 0; j < w; j++) {
      let f = j === 0 ? FZ.N : j >= w - 1 - (dick > 4 ? 1 : 0) ? FZ.b : FZ.B;
      if (j > 0 && j < w - 1 && hash(j, i >> 1, saat) < 0.16) f = FZ.N;   // Rinde
      punkt(bild, x0 + j, y, f);
    }
  }
}

/* Krone aus Puffs. ton merkt je Pixel die Helligkeitsstufe 0 … 3 (für Blüten und Früchte danach). */
function maleKrone(bild, ton, cx, cy, puffs, reihe, saat, flach = 0.86) {
  let weite = 1;
  for (const p of puffs) weite = Math.max(weite, Math.hypot(p[0], p[1]) + p[2]);
  const sortiert = [...puffs].sort((a, b) => a[1] - b[1]);          // hintere (obere) zuerst
  for (const [px0, py0, r] of sortiert) {
    const mx = cx + px0, my = cy + py0, ry = r * flach;
    const lage = (px0 * 0.62 - py0 * 0.78) / weite * 0.5;           // Puffs oben rechts insgesamt heller
    for (let y = Math.floor(my - ry); y <= Math.ceil(my + ry); y++) for (let x = Math.floor(mx - r); x <= Math.ceil(mx + r); x++) {
      const nx = (x - mx) / r, ny = (y - my) / ry, q = nx * nx + ny * ny;
      if (q > 1 || x < 0 || y < 0 || x >= bild.b || y >= bild.h) continue;
      const seite = nx * 0.62 - ny * 0.78;
      const l = seite + lage + (hash(x >> 1, y, saat) - 0.5) * 0.6;  // Blätter als kurze Striche
      let t = l > 0.66 ? 3 : l > 0.08 ? 2 : l > -0.5 ? 1 : 0;
      if (q > 0.66 && seite < -0.3) t = 0;                           // dunkler Rand unten links trennt die Puffs
      ton[y * bild.b + x] = t;
      bild.d[y * bild.b + x] = reihe[t];
    }
  }
}

/* Unter der Krone liegt der Stamm im Schatten. */
function schattiereStamm(bild, ton, cx, fuss, hoehe) {
  for (let x = cx - 6; x <= cx + 6; x++) {
    let tiefe = 0;
    for (let y = fuss - hoehe; y < fuss; y++) {
      if (x < 0 || x >= bild.b || y < 1) continue;
      const i = y * bild.b + x;
      if (!bild.d[i] || ton[i] >= 0) { tiefe = 0; continue; }
      if (ton[i - bild.b] >= 0) tiefe = 1; else if (tiefe) tiefe++;
      if (tiefe === 1) bild.d[i] = FZ.k; else if (tiefe === 2 || tiefe === 3) bild.d[i] = FZ.N;
    }
  }
}

function streue(bild, ton, saat, dichte, wahl, abTon = 1) {
  for (let i = 0; i < ton.length; i++) {
    if (ton[i] < abTon) continue;
    const x = i % bild.b, y = (i / bild.b) | 0;
    const h = hash(x, y, saat);
    if (h < dichte) bild.d[i] = wahl[Math.floor(h / dichte * wahl.length)];
  }
}

/* Kahler Baum: Äste verzweigen sich nach oben, die dünnen sind einzelne dunkle Pixel. */
function maleAeste(bild, x, y, winkel, laenge, dick, tiefe, saat) {
  for (let i = 0; i < laenge; i++) {
    x += Math.cos(winkel); y -= Math.sin(winkel);
    const rx = Math.round(x), ry = Math.round(y);
    punkt(bild, rx, ry, dick > 1 ? FZ.B : FZ.N);
    if (dick > 1) punkt(bild, rx - 1, ry, FZ.N);
    if (dick > 2) punkt(bild, rx + 1, ry, FZ.b);
  }
  if (tiefe <= 0) return;
  const a = 0.35 + hash(saat, tiefe, 1) * 0.4, b = 0.35 + hash(saat, tiefe, 2) * 0.4;
  maleAeste(bild, x, y, winkel + a, laenge * 0.72, dick - 1, tiefe - 1, saat * 3 + 1);
  maleAeste(bild, x, y, winkel - b, laenge * 0.72, dick - 1, tiefe - 1, saat * 3 + 2);
  if (tiefe > 1 && hash(saat, tiefe, 3) < 0.5) maleAeste(bild, x, y, winkel + (a - b) * 0.5, laenge * 0.6, dick - 1, tiefe - 2, saat * 3 + 3);
}

function raureif(bild, saat, dichte) {
  const neu = [];
  for (let y = 1; y < bild.h; y++) for (let x = 0; x < bild.b; x++) {
    const f = bild.d[y * bild.b + x];
    if (f && f !== FZ.k && !bild.d[(y - 1) * bild.b + x] && hash(x, y, saat) < dichte) neu.push((y - 1) * bild.b + x);
  }
  for (const i of neu) bild.d[i] = FZ['0'];
}

/* Raureif auf Dingen mit Umriss: die oberste Farbreihe unter dem Umriss wird hell. */
function raureifOben(bild, saat, dichte) {
  for (let x = 0; x < bild.b; x++) for (let y = 1; y < bild.h; y++) {
    const i = y * bild.b + x;
    if (!bild.d[i]) continue;
    if (bild.d[i] === FZ.k) { if (bild.d[i + bild.b] && bild.d[i + bild.b] !== FZ.k && hash(x, y, saat) < dichte) bild.d[i + bild.b] = FZ['0']; }
    break;
  }
}

function baum(form, reihe, saat, opt = {}) {
  let links = 0, rechts = 0, oben = 0;
  for (const [x, y, r] of form.puffs) { links = Math.min(links, x - r); rechts = Math.max(rechts, x + r); oben = Math.min(oben, y - r); }
  const rand = 3;
  const b = Math.ceil(rechts - links) + rand * 2 + 2, cx = Math.ceil(-links) + rand;
  const kroneY = Math.ceil(-oben) + rand;                    // Kronenmitte im Bild
  const fuss = kroneY + form.stamm, h = fuss + 2;
  const bild = neuesBild(b, h), ton = new Int8Array(b * h).fill(-1);

  maleStamm(bild, cx, fuss, form.stamm + 2, form.dick, saat, opt.krumm || 0);
  if (opt.gabel) {
    /* Pinie: zwei Äste gabeln sich unter der Schirmkrone */
    maleAeste(bild, cx, kroneY + 12, 2.2, 13, 2, 0, saat);
    maleAeste(bild, cx, kroneY + 14, 0.9, 14, 2, 0, saat + 1);
  }
  if (opt.kahl) {
    umriss(bild, FZ.k);
    const hoch = -oben;
    maleAeste(bild, cx, kroneY + 6, 1.57 + (hash(saat, 1, 9) - 0.5) * 0.3, hoch * 0.42, 3, 3, saat);
    maleAeste(bild, cx - 1, kroneY + 9, 2.35, hoch * 0.5, 2, 2, saat + 7);
    maleAeste(bild, cx + 1, kroneY + 10, 0.8, hoch * 0.5, 2, 2, saat + 13);
    raureif(bild, saat, 0.4);
    return { bild, ox: cx, oy: fuss, teil: 0 };
  }
  maleKrone(bild, ton, cx, kroneY, form.puffs, reihe, saat, form.flach);
  schattiereStamm(bild, ton, cx, fuss, form.stamm + 2);
  if (opt.streu) streue(bild, ton, saat + 5, opt.streu.dichte, opt.streu.farben, opt.streu.abTon);
  if (opt.frost) streue(bild, ton, saat + 6, opt.frost, [FZ['0']], 2);
  umriss(bild, FZ.k);
  /* Halme vor dem Fuß, damit der Baum im Gras steht */
  if (opt.gras) { punkt(bild, cx - Math.floor(form.dick / 2) - 2, fuss - 1, opt.gras); punkt(bild, cx + Math.ceil(form.dick / 2) + 1, fuss - 1, opt.gras); punkt(bild, cx + Math.ceil(form.dick / 2) + 1, fuss - 2, opt.gras); }
  return { bild, ox: cx, oy: fuss, teil: Math.max(4, kroneY - Math.round(-oben * 0.15)) };
}

function strauch(form, reihe, saat, opt = {}) {
  let links = 0, rechts = 0, oben = 0;
  for (const [x, y, r] of form.puffs) { links = Math.min(links, x - r); rechts = Math.max(rechts, x + r); oben = Math.min(oben, y - r); }
  const b = Math.ceil(rechts - links) + 6, cx = Math.ceil(-links) + 3, mitte = Math.ceil(-oben) + 3;
  const fuss = mitte + 5, h = fuss + 2;
  const bild = neuesBild(b, h), ton = new Int8Array(b * h).fill(-1);
  maleKrone(bild, ton, cx, mitte, form.puffs, reihe, saat, 0.85);
  /* unten gerade abschneiden: der Strauch sitzt auf dem Boden */
  for (let y = fuss; y < h; y++) for (let x = 0; x < b; x++) { bild.d[y * b + x] = 0; ton[y * b + x] = -1; }
  if (opt.streu) streue(bild, ton, saat + 5, opt.streu.dichte, opt.streu.farben, opt.streu.abTon);
  if (opt.frost) streue(bild, ton, saat + 6, opt.frost, [FZ['0']], 2);
  umriss(bild, FZ.k);
  return { bild, ox: cx, oy: fuss, teil: 0 };
}

function fels(bloecke, saat, jz) {
  let links = 0, rechts = 0, hoch = 0;
  for (const [x, , hb, hh] of bloecke) { links = Math.min(links, x - hb); rechts = Math.max(rechts, x + hb); hoch = Math.max(hoch, hh); }
  const b = rechts - links + 5, cx = -links + 2, fuss = hoch + 2, h = fuss + 1;
  const bild = neuesBild(b, h);
  const reihe = farben(['z', 'S', 's', 'q']);
  bloecke.forEach(([bx, , hb, hh], nr) => {
    const mx = cx + bx;
    for (let y = fuss - hh; y < fuss; y++) for (let x = mx - hb; x <= mx + hb; x++) {
      const nx = (x - mx) / hb, ny = (fuss - 1 - y) / hh;            // ny: 0 unten … 1 oben
      if (Math.pow(Math.abs(nx), 2.4) + Math.pow(ny, 2.8) > 1) continue;
      if (nx * 0.75 + ny > 1.22 || -nx * 0.9 + ny > 1.3) continue;   // schräge Kanten oben
      const l = nx * 0.55 + (ny - 0.45) * 1.0 + (hash((x + nr * 5) >> 2, y >> 1, saat) - 0.5) * 0.55;
      let t = l > 0.5 ? 3 : l > 0.05 ? 2 : l > -0.45 ? 1 : 0;
      if (ny < 0.14 && t > 1) t = 1;                                  // unten dunkler
      let f = reihe[t];
      if (jz !== 3 && t <= 1 && nx < 0.1 && ny > 0.3 && hash(x, y, saat + 3) < 0.3) f = hash(x, y, saat + 4) < 0.5 ? FZ.G : FZ.j;   // Moos auf der Schattenseite
      punkt(bild, x, y, f);
    }
    /* Riss */
    if (hh > 7) for (let i = 0; i < hh * 0.5; i++) punkt(bild, mx - 1 + Math.round(i * 0.4 + nr), fuss - 2 - Math.round(hh * 0.2) - i, reihe[0]);
  });
  umriss(bild, FZ.k);
  if (jz === 3) raureifOben(bild, saat, 0.7);
  return { bild, ox: cx, oy: fuss, teil: 0 };
}

function ausKarte(karte, jz, saat) {
  const bild = neuesBild(karte[0].length, karte.length);
  karte.forEach((zeile, y) => { for (let x = 0; x < zeile.length; x++) if (zeile[x] !== '.') bild.d[y * bild.b + x] = FZ[zeile[x]]; });
  if (jz === 3) raureifOben(bild, saat, 0.6);
  return { bild, ox: Math.floor(bild.b / 2), oy: bild.h - 1, teil: 0 };
}

const merker = new Map();

/** Laubfarben eines Baums (für das Laub am Boden im Herbst). Liste von Farbzahlen oder null. */
export function laubFarben(typ, v, jz) {
  if (jz !== 2 || (typ !== 'eiche' && typ !== 'baeumchen')) return null;
  return farben(LAUB[2][v % 3]);
}

/** Bild eines Natur-Dings: { bild (Pixelbild), ox, oy (Fußpunkt im Bild), teil (ab dieser Zeile abwärts steht das Bild still,
    darüber wiegt es sich im Wind; 0 = gar nicht) }. Ohne Browser nutzbar. */
export function naturPixel(typ, v, jz) {
  const schluessel = typ + '|' + v + '|' + jz;
  let s = merker.get(schluessel);
  if (s) return s;
  const saat = 17 + v * 31 + typ.length * 7;
  const gras = jz === 3 ? 0 : FZ[['h', 'g', 'O', 'g'][jz]];
  if (typ === 'eiche' || typ === 'baeumchen') {
    const form = (typ === 'eiche' ? EICHEN : BAEUMCHEN)[v];
    if (jz === 3) s = baum(form, null, saat, { kahl: true });
    else {
      const opt = { gras };
      /* Frühling: manche Bäume blühen (rosa und weiß) */
      if (jz === 0 && (typ === 'baeumchen' || v === 2)) opt.streu = { dichte: 0.2, farben: [FZ['1'], FZ['1'], FZ.W, FZ['2']], abTon: 1 };
      s = baum(form, farben(LAUB[jz][v % 3]), saat, opt);
    }
  } else if (typ === 'pinie') {
    s = baum(PINIEN[v], farben(NADEL), saat, { gabel: true, krumm: 1.3, gras, frost: jz === 3 ? 0.16 : 0 });
  } else if (typ === 'oelbaum') {
    s = baum(OELBAEUME[v], farben(OLIVE), saat, { krumm: 1.6, gras, frost: jz === 3 ? 0.16 : 0 });
  } else if (typ === 'strauch') {
    const form = STRAEUCHER[v];
    if (jz === 0) s = strauch(form, farben(LAUB[0][0]), saat, v === 0 ? { streu: { dichte: 0.16, farben: [FZ.a, FZ.Z, FZ.a], abTon: 2 } } : v === 2 ? { streu: { dichte: 0.1, farben: [FZ.W, FZ['2']], abTon: 2 } } : {});
    else if (jz === 1) s = strauch(form, farben(LAUB[1][0]), saat, {});
    else if (jz === 2) s = strauch(form, farben(v === 1 ? LAUB[2][0] : v === 2 ? LAUB[2][1] : ['j', 'O', 'L', 'y']), saat, v !== 2 ? { streu: { dichte: 0.07, farben: [FZ.m, FZ.M], abTon: 1 } } : {});
    else s = strauch(form, farben(STRAUCH_WINTER), saat, { frost: 0.22 });
  } else if (typ === 'fels') s = fels(FELSEN[v], saat, jz);
  else if (typ === 'stumpf') s = ausKarte(STUMPF, jz, saat);
  else if (typ === 'stamm') s = ausKarte(STAMM, jz, saat);
  else if (typ === 'eckstein') s = ausKarte(ECKSTEIN, jz, saat);
  else s = ausKarte(GRENZSTEIN, jz, saat);
  merker.set(schluessel, s);
  return s;
}

/** Dasselbe mit fertiger Leinwand zum Zeichnen: { leinwand, ox, oy, teil, b, h }. Nur im Browser. */
const leinwaende = new Map();
export function naturSprite(typ, v, jz) {
  const schluessel = typ + '|' + v + '|' + jz;
  let s = leinwaende.get(schluessel);
  if (!s) {
    const p = naturPixel(typ, v, jz);
    s = { leinwand: zuLeinwand(p.bild), ox: p.ox, oy: p.oy, teil: p.teil, b: p.bild.b, h: p.bild.h };
    leinwaende.set(schluessel, s);
  }
  return s;
}

