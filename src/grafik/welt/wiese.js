/* Malt den Grund der ganzen Karte (1664×1664 Weltpixel) für eine Forum-Stufe und eine Jahreszeit:
   gepflegter Rasen im Baufeld, wilde Wiese und Waldboden außen, Feldwege, Halme, Blumen, Steinchen, Laub, Raureif
   und den dichten Wald weit draußen. Wege und Trampelspuren kommen später darüber (pflaster.js).

   Das dauert einen Augenblick und passiert deshalb nur beim Start, beim Wechsel der Jahreszeit und beim Forum-Ausbau
   (dann in kleinen Schritten über viele Bilder verteilt, siehe erzeugeGrundSchritte).
   Gleiche Eingabe = gleiches Bild (fester Zufall). */

import { KACHEL } from '../../kern/konstanten.js';
import { festerZufall } from '../../kern/zufall.js';
import { neuesBild, punkt, stempel, hash, rausch, rasterwert, FZ } from './pixelbild.js';
import { WELT, feldwegX, feldwegY, feldwegAnsatz, istBaum } from './natur.js';
import { naturPixel, laubFarben } from './natur-sprites.js';

/* Zonen je Pixel */
export const RASEN = 0, WILD = 1, WALD = 2, FELDWEG = 3;

/* Farben je Jahreszeit (0 Frühling … 3 Winter) */
const TON = [
  { rasen: 'g', hell: 'rasenHell', dunkel: 'rasenDunkel', wild: 'G', wildHell: 'rasenDunkel', wildDunkel: 'j', wald: 'j', tief: 'J',
    halm: 'G', halmHell: 'h', wildHalm: 'g', wildHalmHell: 'h', erde: 'fuge', erdeHell: 'T', tritt: 'sommerHell' },
  { rasen: 'sommerRasen', hell: 'sommerHell', dunkel: 'g', wild: 'G', wildHell: 'herbstDunkel', wildDunkel: 'j', wald: 'j', tief: 'J',
    halm: 'g', halmHell: 'L', wildHalm: 'O', wildHalmHell: 'L', erde: 'fuge', erdeHell: 'T', tritt: 'L' },
  { rasen: 'herbstRasen', hell: 'herbstHell', dunkel: 'herbstDunkel', wild: 'herbstWild', wildHell: 'herbstDunkel', wildDunkel: 'j', wald: 'j', tief: 'J',
    halm: 'herbstDunkel', halmHell: 'Y', wildHalm: 'O', wildHalmHell: 'Y', erde: 'fuge', erdeHell: 'T', tritt: 'herbstHell' },
  { rasen: 'winterRasen', hell: 'winterHell', dunkel: 'winterDunkel', wild: 'winterWild', wildHell: 'winterDunkel', wildDunkel: 'winterWald', wald: 'winterWald', tief: 'J',
    halm: 'winterDunkel', halmHell: '0', wildHalm: 'winterDunkel', wildHalmHell: 'winterHell', erde: 'fuge', erdeHell: 'T', tritt: 'winterDunkel' }
];
FZ.herbstWild = FZ.herbstWild || ((0xFF000000 | (0x36 << 16) | (0x6b << 8) | 0x4e) >>> 0);   // '#4e6b36'

/** Farben einer Jahreszeit als Zahlen (auch für pflaster.js). */
export function toene(jz) {
  const t = {};
  for (const k in TON[jz]) t[k] = FZ[TON[jz][k]];
  return t;
}

/** Erzeugt den Grund. plan = naturPlan(stufe). Gibt { bild, zone } zurück (zone: Uint8Array mit RASEN/WILD/WALD/FELDWEG). */
export function erzeugeGrund(plan, jz) {
  const schritte = erzeugeGrundSchritte(plan, jz);
  for (;;) { const r = schritte.next(); if (r.done) return r.value; }
}

/** Dasselbe in kleinen Schritten: Der Generator hält nach jedem Stück Arbeit (etwa 1–2 ms) an. So kann boden.js
    den Grund der nächsten Jahreszeit über viele Bilder verteilt malen, ohne dass das Bild hängt.
    Am Ende gibt er { bild, zone } zurück – genau dasselbe Bild wie erzeugeGrund(). */
export function* erzeugeGrundSchritte(plan, jz) {
  const N = WELT, bild = neuesBild(N, N), d = bild.d;
  const zone = new Uint8Array(N * N);
  const T = toene(jz), f = plan.feld;
  const FROST = FZ['0'];

  /* Raureif in Klumpen: weiche Flecken (reif 0 … 1), darin ausgefranste Inseln aus feinem Rauschen und am Rand
     einzelne Körner. Kein regelmäßiges Raster, das würde auf großer Fläche wie ein Fliegengitter aussehen. */
  /* Gibt die Farbe zurück (Reif, am Rand der Inseln heller Grasfilz) oder 0 = kein Reif. */
  const frost = (x, y, reif, ab, staerke) => {
    if (reif < ab) return 0;
    const k = Math.min(0.34, (reif - ab) * staerke), v = rausch(x, y, 3.5, 9) + k;
    if (v > 1.13) return FROST;
    if (v > 0.98 || hash(x, y, 8) < k * 0.2) return T.hell;
    return 0;
  };

  /* ---------- 1. Flächen: Rasen, Wildwiese, Waldboden ---------- */
  for (let y = 0; y < N; y++) {
    const dy = y < f.y0 ? f.y0 - y : y >= f.y1 ? y - f.y1 + 1 : 0;
    const innenY = Math.min(y - f.y0, f.y1 - 1 - y);
    const randY = Math.min(y, N - 1 - y);
    let versatzX = 0, versatzY = 0;
    for (let x = 0; x < N; x++) {
      /* Wirbel für die Flecken (siehe unten); ändert sich kaum, darum nur jeden zweiten Pixel neu rechnen */
      if (!(x & 1)) { versatzX = (rausch(x, y, 41, 21) - 0.5) * 34; versatzY = (rausch(x, y, 41, 22) - 0.5) * 34; }
      const dx = x < f.x0 ? f.x0 - x : x >= f.x1 ? x - f.x1 + 1 : 0;
      let ab = dx && dy ? Math.sqrt(dx * dx + dy * dy) : dx + dy;         // > 0: außerhalb des Feldes
      if (!ab) ab = -Math.min(innenY, x - f.x0, f.x1 - 1 - x) - 1;
      /* die Grenze verläuft nicht schnurgerade: Die Wildwiese greift in weichen Zungen ins Feld und umgekehrt */
      if (ab > -20 && ab < 26) ab += (rausch(x, y, 46, 11) - 0.5) * 28 + (rausch(x, y, 13, 12) - 0.5) * 9 - 4;
      const r = rasterwert(x, y);
      const i = y * N + x;
      /* Flecken mit verwirbeltem Rauschen: ohne Wirbel hätten sie die Rautenform des Rauschgitters */
      const wx = x + versatzX, wy = y + versatzY;
      let farbe;
      const saum = ab >= 0 && ab < 9 && r > ab / 9;                       // Übergang: Rasen läuft gerastert in die Wildwiese aus
      if (ab < 0 ? !(ab > -2 && r > 0.9) : (ab < 2.5 && r < 0.4)) {
        /* gepflegter Rasen mit ruhigen helleren und dunkleren Flecken, Ränder gerastert */
        const fleck = rausch(wx, wy, 58, 1) * 0.68 + rausch(wx, wy, 17, 2) * 0.32;
        if (fleck > 0.66 || (fleck > 0.62 && r < (fleck - 0.62) * 25)) farbe = T.hell;
        else if (fleck < 0.34 || (fleck < 0.38 && r < (0.38 - fleck) * 25)) farbe = T.dunkel;
        else farbe = T.rasen;
        if (jz === 3) farbe = frost(x, y, rausch(wx, wy, 37, 7) * 0.7 + fleck * 0.3, 0.42, 1.4) || farbe;
      } else {
        const w = ab / KACHEL;
        const fleck = rausch(wx, wy, 34, 3) * 0.7 + rausch(wx, wy, 11, 4) * 0.3;
        const tief = (w - 2.2) / 2.8;
        if (tief > 0 && r < tief * 1.1) {
          farbe = w > 5 && r < (w - 5) / 2.5 ? T.tief : T.wald;
          zone[i] = WALD;
        } else {
          if (saum) farbe = T.dunkel;
          else if (fleck > 0.62 || (fleck > 0.58 && r < (fleck - 0.58) * 25)) farbe = T.wildHell;
          else if (fleck < 0.36 || (fleck < 0.40 && r < (0.40 - fleck) * 25)) farbe = T.wildDunkel;
          else farbe = T.wild;
          zone[i] = w > 3.6 ? WALD : WILD;
          if (jz === 3) farbe = frost(x, y, rausch(wx, wy, 37, 7), 0.5, 1.1) || farbe;
        }
        /* zum Kartenrand hin wird alles zum dunklen Hintergrund */
        const rand = Math.min(randY, x, N - 1 - x);
        if (rand < 56 && r < (56 - rand) / 44) farbe = T.tief;
      }
      d[i] = farbe;
    }
    if (y % 24 === 23) yield;
  }

  /* ---------- 2. Feldwege: zwei Karrenspuren mit Grasstreifen dazwischen ---------- */
  const spur = (x, y, quer, staerke) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const a = Math.abs(quer), i = y * N + x;
    if (a > 7.5 || hash(x, y, 31) > staerke * 1.15) return;
    if (a >= 2.5 && a < 5.5) {
      const h = hash(x, y, 32);
      d[i] = h < 0.16 ? T.erde : h < 0.24 ? FZ.e : h > 0.97 ? FZ.s : T.erdeHell;
      if (jz === 3 && h > 0.8) d[i] = FROST;
      zone[i] = FELDWEG;
    } else if (a < 2.5) {
      if (hash(x, y, 33) < 0.22) d[i] = T.erdeHell;                   // der Mittelstreifen ist etwas abgetreten
      zone[i] = FELDWEG;
    } else if (hash(x, y, 34) < (a < 6.5 ? 0.45 : 0.18)) { d[i] = T.erde; zone[i] = FELDWEG; }
  };
  yield;
  for (let x = 0; x < N; x++) {
    const m = feldwegY(x);
    if (m === null) continue;
    const st = feldwegAnsatz(x, m, true);
    for (let o = -8; o <= 8; o++) spur(x, Math.round(m) + o, o + (Math.round(m) - m), st);
  }
  for (let y = 0; y < N; y++) {
    const m = feldwegX(y);
    if (m === null) continue;
    const st = feldwegAnsatz(m, y, false);
    for (let o = -8; o <= 8; o++) spur(Math.round(m) + o, y, o + (Math.round(m) - m), st);
  }

  /* ---------- 3. Kleinkram: Halme, Büschel, Blumen, Steinchen, kahle Stellen, Laub ---------- */
  const zuf = festerZufall(4711);
  const setze = (x, y, farbe, nurZone) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = y * N + x;
    if (zone[i] === FELDWEG || (nurZone !== undefined && zone[i] !== nurZone)) return;
    d[i] = farbe;
  };
  const zoneBei = (x, y) => zone[y * N + x];

  yield;
  const halme = Math.round(N * N / 30);
  for (let n = 0; n < halme; n++) {
    if (n % 15000 === 14999) yield;
    const x = Math.floor(zuf() * N), y = 2 + Math.floor(zuf() * (N - 4)), v = zuf();
    const zo = zoneBei(x, y);
    if (zo === RASEN) {
      if (v < 0.30) { setze(x, y, T.halm, RASEN); setze(x, y + 1, T.halm, RASEN); setze(x + 2, y + 1, T.halm, RASEN); }
      else if (v < 0.40) { setze(x, y + 1, T.halm, RASEN); setze(x + 1, y + 1, T.halm, RASEN); setze(x + 2, y + 1, T.halm, RASEN); setze(x + 1, y, T.halm, RASEN); }
      else if (v < 0.62) { setze(x, y, T.halmHell, RASEN); setze(x + 1, y - 1, T.halmHell, RASEN); }
      else if (v < 0.68) { setze(x, y, T.halm, RASEN); setze(x + 2, y, T.halm, RASEN); setze(x + 1, y - 1, T.halmHell, RASEN); }
    } else if (zo === WILD) {
      /* hohes Gras */
      if (v < 0.34) { setze(x, y - 2, T.wildHalm); setze(x, y - 1, T.wildHalm); setze(x, y, T.wildHalm); setze(x + 1, y + 1, T.wildDunkel); }
      else if (v < 0.52) { setze(x, y - 1, T.wildHalmHell); setze(x, y, T.wildHalm); setze(x + 2, y, T.wildHalm); setze(x + 2, y - 1, T.wildHalm); setze(x + 1, y + 1, T.wildDunkel); }
      else if (v < 0.74) { setze(x, y, T.wildDunkel); setze(x + 1, y, T.wildDunkel); setze(x + 1, y - 1, T.wildDunkel); }
      else if (v < 0.80) { setze(x - 1, y - 1, T.wildHalm); setze(x, y - 3, T.wildHalmHell); setze(x, y - 2, T.wildHalm); setze(x, y - 1, T.wildHalm); setze(x + 1, y - 2, T.wildHalm); setze(x + 1, y - 1, T.wildHalm); setze(x, y, T.wildDunkel); }
    } else if (zo === WALD) {
      if (v < 0.18) { setze(x, y, T.wild); setze(x + 1, y - 1, T.wild); }
      else if (v < 0.26) { setze(x, y, T.tief); setze(x + 1, y, T.tief); }
    }
  }

  /* Blumen in Gruppen. Frühling: viele und bunt. Sommer: Mohn und Gelb. Herbst/Winter: keine. */
  const BLUETEN = [
    [['1', 'W'], ['2', 'a'], ['3', '2'], ['w', 'a'], ['W', 'a'], ['a', 'Z']],
    [['o', 'm'], ['a', 'Z'], ['W', 'a'], ['y', 'a']],      // Sommer: Mohn (hellrot, nicht blutrot), Gelb, Margeriten
    [], []
  ][jz];
  yield;
  if (BLUETEN.length) {
    const gruppen = Math.round(N * N / (jz === 0 ? 2300 : 5200));
    for (let n = 0; n < gruppen; n++) {
      const mx = Math.floor(zuf() * N), my = Math.floor(zuf() * N);
      const zo = zoneBei(mx, my);
      const paar = BLUETEN[Math.floor(zuf() * BLUETEN.length)];
      const zahl = 2 + Math.floor(zuf() * (zo === WILD ? 9 : 6)), weite = 4 + zuf() * 8;
      if (zo === WALD || zo === FELDWEG) continue;
      for (let k = 0; k < zahl; k++) {
        const x = mx + Math.round((zuf() - 0.5) * 2 * weite), y = my + Math.round((zuf() - 0.5) * weite);
        if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1 || zoneBei(x, y) !== zo) continue;
        const gross = zuf() < (zo === WILD ? 0.3 : 0.12) + (jz === 1 ? 0.25 : 0);   // im Sommer mehr ganze Blüten (einzelne rote Punkte sähen aus wie Flecken)
        setze(x, y, FZ[paar[0]]);
        if (gross) { setze(x - 1, y, FZ[paar[0]]); setze(x + 1, y, FZ[paar[0]]); setze(x, y - 1, FZ[paar[0]]); setze(x, y + 1, FZ[paar[0]]); setze(x, y, FZ[paar[1]]); }
        else if (zuf() < 0.4) setze(x + 1, y, FZ[paar[1]]);
        setze(x, y + (gross ? 2 : 1), T.halm);                        // kleiner Stiel
      }
    }
  }

  /* Steinchen */
  const steine = Math.round(N * N / 2100);
  for (let n = 0; n < steine; n++) {
    const x = Math.floor(zuf() * (N - 4)), y = 1 + Math.floor(zuf() * (N - 4)), v = zuf();
    const zo = zoneBei(x, y);
    if (zo === FELDWEG) continue;
    if (zo === RASEN && v > 0.55) continue;                            // auf dem Rasen weniger
    if (v < 0.5) { setze(x, y, FZ.s); setze(x + 1, y, FZ.q); setze(x, y + 1, FZ.S); setze(x + 1, y + 1, FZ.s); }
    else if (v < 0.8) { setze(x, y, FZ.q); setze(x + 1, y, FZ.s); setze(x - 1, y + 1, FZ.S); setze(x, y + 1, FZ.S); }
    else { setze(x, y, FZ.s); setze(x + 1, y, FZ.s); setze(x + 2, y, FZ.q); setze(x, y + 1, FZ.S); setze(x + 1, y + 1, FZ.S); setze(x + 2, y + 1, FZ.s); setze(x + 1, y - 1, FZ.q); }
  }

  /* kahle, abgetretene Stellen im Rasen */
  const kahl = Math.round(N * N / 11000);
  for (let n = 0; n < kahl; n++) {
    const mx = Math.floor(zuf() * N), my = Math.floor(zuf() * N), rx = 3 + zuf() * 4, ry = 2 + zuf() * 2;
    if (zoneBei(mx, my) !== RASEN) continue;
    for (let y = Math.floor(-ry); y <= ry; y++) for (let x = Math.floor(-rx); x <= rx; x++) {
      const q = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (q < 1 && hash(mx + x, my + y, 41) < (1 - q) * 0.8) setze(mx + x, my + y, q < 0.3 && hash(mx + x, my + y, 42) < 0.4 ? T.erdeHell : T.erde, RASEN);
    }
  }

  /* Herbst: Laub überall, im Wilden mehr. Dazu ein paar Pilze. */
  if (jz === 2) {
    const LAUB = [FZ.r, FZ.o, FZ.Q, FZ.a, FZ.R, FZ.Y, FZ.d];
    const blaetter = Math.round(N * N / 55);
    for (let n = 0; n < blaetter; n++) {
      if (n % 15000 === 14999) yield;
      const x = Math.floor(zuf() * (N - 1)), y = Math.floor(zuf() * N), v = zuf();
      const zo = zoneBei(x, y);
      if (zo === RASEN && v > 0.3) continue;
      const farbe = LAUB[Math.floor(zuf() * LAUB.length)];
      setze(x, y, farbe);
      if (v < 0.12) setze(x + 1, y, farbe);
    }
    for (let n = 0; n < 500; n++) {
      const x = Math.floor(zuf() * (N - 2)), y = 2 + Math.floor(zuf() * (N - 3));
      if (zoneBei(x, y) === RASEN || zoneBei(x, y) === FELDWEG) continue;
      setze(x, y - 1, FZ.m); setze(x + 1, y - 1, FZ.m); setze(x, y, FZ.W);
    }
  }

  /* ---------- 4. Boden unter Bäumen, Sträuchern, Felsen ---------- */
  const fleckUnter = (mx, my, rx, ry, farbe, kern) => {
    for (let y = Math.floor(-ry); y <= ry; y++) for (let x = Math.floor(-rx); x <= rx; x++) {
      const q = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (q >= 1) continue;
      if (q < 0.35) setze(mx + x, my + y, kern);
      else if (hash(mx + x, my + y, 51) < 1.15 - q) setze(mx + x, my + y, farbe);
    }
  };
  const bodenFuer = ding => {
    const { x, y, typ, v } = ding;
    if (istBaum(typ)) {
      const gross = typ !== 'baeumchen';
      fleckUnter(x, y - 1, gross ? 9 : 5, gross ? 4 : 2.5, T.wildDunkel, jz === 3 ? T.wildDunkel : T.tief);
      const laub = laubFarben(typ, v, jz);
      if (laub) {
        const zl = festerZufall(x * 131 + y);
        for (let k = 0; k < (gross ? 46 : 14); k++) {
          const lx = x - 4 + Math.round((zl() + zl() - 1) * (gross ? 24 : 10)), ly = y + 2 + Math.round((zl() + zl() - 1) * (gross ? 11 : 5));
          setze(lx, ly, laub[1 + Math.floor(zl() * 3)]);
        }
      }
    } else if (typ === 'strauch') fleckUnter(x, y - 1, 7, 2.5, T.wildDunkel, T.wildDunkel);
    else if (typ === 'fels') {
      fleckUnter(x, y, 6 + v * 3, 2.5, T.wildDunkel, T.wildDunkel);
      setze(x - 5 - v * 2, y - 1, T.wildHalm); setze(x - 5 - v * 2, y - 2, T.wildHalm); setze(x + 5 + v * 2, y - 1, T.wildHalm);
    }
  };
  yield;
  let n = 0;
  for (const ding of plan.nah) { bodenFuer(ding); if (++n % 400 === 0) yield; }
  for (const ding of plan.fern) { bodenFuer(ding); if (++n % 400 === 0) yield; }

  /* ---------- 5. dichter Wald weit draußen: fest in den Boden gemalt (hinten zuerst) ---------- */
  for (const ding of plan.fern) {
    const s = naturPixel(ding.typ, ding.v, jz);
    /* weicher Schlagschatten nach unten links als gerasterte Fläche */
    if (istBaum(ding.typ)) {
      for (let y = -3; y <= 5; y++) for (let x = -22; x <= 2; x++) {
        const q = ((x + 10) * (x + 10)) / 144 + ((y - 1) * (y - 1)) / 16;
        if (q < 1 && ((ding.x + x + ding.y + y) & 1) === 0) punkt(bild, ding.x + x, ding.y + y, T.tief);
      }
    }
    stempel(bild, s.bild, ding.x - s.ox, ding.y - s.oy);
    if (++n % 250 === 0) yield;
  }

  return { bild, zone };
}
