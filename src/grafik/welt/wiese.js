/* Malt den Grund der ganzen Karte (1664×1664 Weltpixel) für eine Forum-Stufe und eine Jahreszeit:
   gepflegter Rasen im Baufeld, wilde Wiese und Waldboden außen, Feldwege, Halme, Blumen, Steinchen, Laub, Raureif
   und den dichten Wald weit draußen. Wege und Trampelspuren kommen später darüber (pflaster.js).
   Dazu das Musterbild des Außenwalds, der hinter dem Kartenrand endlos weitergeht (aussenwaldSchritte); der Kartenrand
   geht in genau diesen Wald über, darum sieht man draußen keine Kante.

   Das dauert einen Augenblick und passiert deshalb nur beim Start, beim Wechsel der Jahreszeit und beim Forum-Ausbau
   (dann in kleinen Schritten über viele Bilder verteilt, siehe erzeugeGrundSchritte).
   Gleiche Eingabe = gleiches Bild (fester Zufall). */

import { KACHEL } from '../../kern/konstanten.js';
import { festerZufall } from '../../kern/zufall.js';
import { neuesBild, punkt, stempel, hash, rausch, rasterwert, FZ } from './pixelbild.js';
import { WELT, feldwegX, feldwegY, feldwegAnsatz, istBaum, imRand, aussenDinge, waldHash, WALD_P, WALD_S } from './natur.js';
import { naturPixel, laubFarben } from './natur-sprites.js';
import { amFluss, inHafenLichtung, lichtungTiefe } from './fluss.js';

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
        /* Lichtung um den Hafen (fluss.js): dort wird der Wald zur Wiese, mit ausgefranstem Rand */
        const lf = plan.lichtung ? lichtungFaktor(x, y) : 1;
        const tief = (w - 2.2) / 2.8 * lf;
        if (tief > 0 && r < tief * 1.1) {
          farbe = w > 5 && r < (w - 5) / 2.5 ? T.tief : T.wald;
          zone[i] = WALD;
        } else {
          if (saum) farbe = T.dunkel;
          else if (fleck > 0.62 || (fleck > 0.58 && r < (fleck - 0.58) * 25)) farbe = T.wildHell;
          else if (fleck < 0.36 || (fleck < 0.40 && r < (0.40 - fleck) * 25)) farbe = T.wildDunkel;
          else farbe = T.wild;
          zone[i] = w > 3.6 && lf > 0.5 ? WALD : WILD;
          if (jz === 3) farbe = frost(x, y, rausch(wx, wy, 37, 7), 0.5, 1.1) || farbe;
        }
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
  /* Der Wald der Karte hört vor dem Randstreifen auf; dort steht schon der Außenwald (siehe unten). */
  const fern = plan.fern.filter(ding => !imRand(ding.x, ding.y));
  yield;
  let n = 0;
  for (const ding of plan.nah) { bodenFuer(ding); if (++n % 400 === 0) yield; }
  for (const ding of fern) { bodenFuer(ding); if (++n % 400 === 0) yield; }

  /* ---------- 5. Kartenrand: gerastert in den Boden des Außenwalds übergehen ----------
     Die letzten Pixel am Rand sind genau der Außenwald (Boden, Laub, Bäume), damit er draußen ohne Kante weitergeht. */
  for (let y = 0; y < N; y++) {
    const randY = Math.min(y, N - 1 - y);
    for (let x = 0; x < N; x++) {
      const rand = Math.min(randY, x, N - 1 - x);
      if (rand >= RAND_UEBERGANG) { if (x < N - RAND_UEBERGANG) x = N - RAND_UEBERGANG - 1; continue; }
      if (rand < 12 || rasterwert(x, y) < (RAND_UEBERGANG - rand) / 44) d[y * N + x] = aussenGrund(x, y, T, jz);
    }
    if (y % 128 === 127) yield;
  }
  /* am Fluss und in der Lichtung des Hafens steht auch vom Außenwald nichts (flussbild.js malt dort das Ufer) */
  const aussen = aussenDinge(0, 0, N, N, (x, y) => imRand(x, y) && !amFluss(x, y) && !(plan.lichtung && inHafenLichtung(x, y)));
  for (const ding of aussen) { aussenBoden(bild, ding, T, jz, 0, 0); if (++n % 400 === 0) yield; }

  /* ---------- 6. dichter Wald weit draußen: fest in den Boden gemalt (hinten zuerst) ---------- */
  const wald = fern.concat(aussen).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const ding of wald) {
    stempleDing(bild, ding, T, jz, 0, 0);
    if (++n % 250 === 0) yield;
  }

  /* ---------- 7. das Musterbild des Außenwalds (für alles außerhalb der Karte) ---------- */
  const muster = merker?.jz === jz ? merker.muster : yield* aussenwaldSchritte(jz, T);
  merker = { jz, muster };

  return { bild, zone, muster };
}

/* Lichtung des Hafens: 1 = Wald wie sonst, 0 = ganz gerodet; dazwischen ein ausgefranster Rand von gut 10 Pixeln. */
function lichtungFaktor(x, y) {
  const t = lichtungTiefe(x, y);
  if (t < -12) return 1;
  const v = t + (rausch(x, y, 19, 14) - 0.5) * 18;
  return Math.max(0, Math.min(1, 1 - v / 10));
}

/* ---------- Außenwald ---------- */

const RAND_UEBERGANG = 56;     // so breit ist der gerasterte Übergang am Kartenrand
let merker = null;             // zuletzt gemaltes Musterbild { jz, muster } (es hängt nur von der Jahreszeit ab)

/** Boden des Außenwalds an einem Weltpixel: dunkler Waldboden mit Halmen, Steinchen und im Herbst Laub. */
export function aussenGrund(x, y, T, jz) {
  if (waldHash(x, y, 61) < 0.006 || waldHash(x - 1, y + 1, 61) < 0.006) return T.wild;
  if (waldHash(x, y, 62) < 0.0005) return FZ.s;
  if (waldHash(x - 1, y, 62) < 0.0005) return FZ.q;
  if (waldHash(x, y - 1, 62) < 0.0005) return FZ.S;
  if (waldHash(x - 1, y - 1, 62) < 0.0005) return FZ.s;
  if (jz === 2) {
    const l = waldHash(x, y, 63) < 0.016 ? waldHash(x, y, 64) : waldHash(x - 1, y, 63) < 0.002 ? waldHash(x - 1, y, 64) : -1;
    if (l >= 0) return LAUB_BODEN[Math.floor(l * LAUB_BODEN.length)];
  }
  return T.tief;
}
const LAUB_BODEN = [FZ.r, FZ.o, FZ.Q, FZ.a, FZ.R, FZ.Y, FZ.d];

/** Boden unter einem Ding des Außenwalds (dunkler Fleck, Laub) in ziel malen; ox, oy = Weltort der linken oberen Ecke von ziel. */
export function aussenBoden(ziel, ding, T, jz, ox, oy) {
  const { typ, v } = ding, mx = ding.x - ox, my = ding.y - oy;
  const fleck = (cx, cy, rx, ry, farbe, kern) => {
    for (let y = Math.floor(-ry); y <= ry; y++) for (let x = Math.floor(-rx); x <= rx; x++) {
      const q = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (q >= 1) continue;
      if (q < 0.35) punkt(ziel, cx + x, cy + y, kern);
      else if (waldHash(cx + x + ox, cy + y + oy, 51) < 1.15 - q) punkt(ziel, cx + x, cy + y, farbe);
    }
  };
  if (istBaum(typ)) {
    const gross = typ !== 'baeumchen';
    fleck(mx, my - 1, gross ? 9 : 5, gross ? 4 : 2.5, T.wildDunkel, jz === 3 ? T.wildDunkel : T.tief);
    const laub = laubFarben(typ, v, jz);
    if (laub) {
      const zl = festerZufall(ding.saat);
      for (let k = 0; k < (gross ? 46 : 14); k++) {
        const lx = mx - 4 + Math.round((zl() + zl() - 1) * (gross ? 24 : 10)), ly = my + 2 + Math.round((zl() + zl() - 1) * (gross ? 11 : 5));
        punkt(ziel, lx, ly, laub[1 + Math.floor(zl() * 3)]);
      }
    }
  } else if (typ === 'strauch') fleck(mx, my - 1, 7, 2.5, T.wildDunkel, T.wildDunkel);
  else if (typ === 'fels') {
    fleck(mx, my, 6 + v * 3, 2.5, T.wildDunkel, T.wildDunkel);
    punkt(ziel, mx - 5 - v * 2, my - 1, T.wildHalm); punkt(ziel, mx - 5 - v * 2, my - 2, T.wildHalm); punkt(ziel, mx + 5 + v * 2, my - 1, T.wildHalm);
  }
}

/** Ein Ding mit weichem Schlagschatten nach unten links (gerasterte Fläche) fest in ziel malen. */
export function stempleDing(ziel, ding, T, jz, ox, oy) {
  const s = naturPixel(ding.typ, ding.v, jz);
  if (istBaum(ding.typ)) {
    for (let y = -3; y <= 5; y++) for (let x = -22; x <= 2; x++) {
      const q = ((x + 10) * (x + 10)) / 144 + ((y - 1) * (y - 1)) / 16;
      if (q < 1 && ((ding.x + x + ding.y + y) & 1) === 0) punkt(ziel, ding.x - ox + x, ding.y - oy + y, T.tief);
    }
  }
  stempel(ziel, s.bild, ding.x - ox - s.ox, ding.y - oy - s.oy);
}

/** Malt das Musterbild des Außenwalds: das Stück Welt [0, WALD_P] × [0, WALD_P] (ein Pixel mehr als das Muster,
    damit beim Zeichnen benachbarte Stücke ein Pixel überlappen können und keine Haarlinie entsteht).
    Generator wie erzeugeGrundSchritte; gibt { bild, p, s } zurück. */
export function* aussenwaldSchritte(jz, T = toene(jz)) {
  const G = WALD_P + 1, bild = neuesBild(G, G), d = bild.d;
  for (let y = 0; y < G; y++) {
    for (let x = 0; x < G; x++) d[y * G + x] = aussenGrund(x, y, T, jz);
    if (y % 64 === 63) yield;
  }
  const dinge = aussenDinge(0, 0, G, G);
  let n = 0;
  for (const ding of dinge) { aussenBoden(bild, ding, T, jz, 0, 0); if (++n % 600 === 0) yield; }
  for (const ding of dinge) { stempleDing(bild, ding, T, jz, 0, 0); if (++n % 250 === 0) yield; }
  return { bild, p: WALD_P, s: WALD_S };
}
