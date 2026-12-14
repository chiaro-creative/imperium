/* Tests der Weltkarte: Projektion, Antippen, Siedlungen an Land, Kartengrund ohne Browser. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KARTEN_B, KARTEN_H, ortZuPixel, siedlungBei, kartenMaske, istLand, baueKartenGrundBild, SYMBOL_ART } from '../src/grafik/weltkarte.js';

const ORTE = {
  rom: [12.5, 41.9], roemer: [16.0, 40.6], etrusker: [11.3, 43.3], aegypter: [31.2, 29.9], griechen: [23.7, 38.0],
  makedonen: [22.5, 40.8], karthager: [10.2, 36.8], numider: [3.0, 36.0], gallier: [4.5, 47.0], germanen: [10.5, 51.5],
  britannier: [-1.0, 52.0], iberer: [-3.5, 39.5], perser: [48.0, 32.0], daker: [23.3, 45.6], thraker: [25.5, 42.2],
  illyrer: [18.5, 43.0], nubier: [31.5, 22.5], phoenizier: [35.2, 33.3], nabataeer: [35.4, 30.3], armenier: [44.5, 40.2],
  skythen: [34.0, 47.5]
};
const lage = { siedlungen: Object.entries(ORTE).map(([id, [lon, lat]]) => ({ id, lon, lat, haltung: 'neutral' })), wege: [], marsch: null };

test('Kartengröße und Projektion: Ecken, Verhältnis bei 38° Breite, ganze Zahlen', () => {
  assert.ok(KARTEN_B >= 500 && KARTEN_B <= 580 && KARTEN_H >= 330 && KARTEN_H <= 400, KARTEN_B + '×' + KARTEN_H);
  assert.deepEqual(ortZuPixel(-11, 56), { x: 0, y: 0 });
  assert.deepEqual(ortZuPixel(56, 20), { x: KARTEN_B, y: KARTEN_H });
  const a = ortZuPixel(0, 40), b = ortZuPixel(10, 30);
  const verh = Math.abs((a.y - b.y) / (a.x - b.x));
  assert.ok(Math.abs(verh - 1.27) < 0.03, 'Breitengrad/Längengrad = ' + verh);
  for (const [lon, lat] of Object.values(ORTE)) {
    const o = ortZuPixel(lon, lat);
    assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y));
    assert.ok(o.x > 8 && o.y > 15 && o.x < KARTEN_B - 8 && o.y < KARTEN_H, 'Ort am Rand: ' + lon + '/' + lat);
  }
});

test('jede Siedlung steht an Land, jedes Volk hat ein Symbol', () => {
  for (const [id, [lon, lat]] of Object.entries(ORTE)) {
    const o = ortZuPixel(lon, lat);
    let land = 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) land += istLand(o.x + x, o.y + y) ? 1 : 0;
    assert.ok(land >= 5, id + ' liegt nicht an Land (' + land + '/9)');
    assert.ok(SYMBOL_ART[id], 'kein Symbol für ' + id);
  }
});

test('Erdkunde: Meere und Länder an bekannten Orten', () => {
  const meer = [[18, 34], [5, 39], [34, 43], [51, 42], [38, 21], [52, 26.5], [-8, 46], [14, 43.5], [25, 37.5], [-1, 50.3]];
  const land = [[3, 46], [-4, 40], [33, 39], [10, 51], [25, 27], [44, 25], [14, 37.5], [9, 40], [-7.5, 53], [-1.5, 52.5], [24.5, 35.25]];
  for (const [lon, lat] of meer) { const o = ortZuPixel(lon, lat); assert.ok(!istLand(o.x, o.y), 'Land statt Meer bei ' + lon + '/' + lat); }
  for (const [lon, lat] of land) { const o = ortZuPixel(lon, lat); assert.ok(istLand(o.x, o.y), 'Meer statt Land bei ' + lon + '/' + lat); }
  /* Meerengen offen: Gibraltar, Bosporus, Dardanellen verbinden die Meere (Flutfüllung vom Atlantik aus) */
  const { b, h, land: maske } = kartenMaske();
  const besucht = new Uint8Array(b * h), schlange = [ortZuPixel(-9, 45).y * b + ortZuPixel(-9, 45).x];
  besucht[schlange[0]] = 1;
  while (schlange.length) {
    const i = schlange.pop(), x = i % b, y = (i / b) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= b || ny >= h) continue;
      const j = ny * b + nx;
      if (!besucht[j] && !maske[j]) { besucht[j] = 1; schlange.push(j); }
    }
  }
  for (const [name, lon, lat] of [['Mittelmeer', 18, 34], ['Ägäis', 25, 37.5], ['Schwarzes Meer', 34, 43]]) {
    const o = ortZuPixel(lon, lat);
    assert.ok(besucht[o.y * b + o.x], name + ' ist vom Atlantik aus nicht erreichbar');
  }
  const kaspi = ortZuPixel(51, 42);
  assert.ok(!besucht[kaspi.y * b + kaspi.x], 'Kaspisches Meer darf kein offenes Meer sein');
});

test('siedlungBei: trifft das Symbol, nimmt die nächste, sonst null', () => {
  const r = ortZuPixel(12.5, 41.9);
  assert.equal(siedlungBei(lage, r.x, r.y - 7), 'rom');
  assert.equal(siedlungBei(lage, r.x + 3, r.y - 2), 'rom');
  const e = ortZuPixel(11.3, 43.3);
  assert.equal(siedlungBei(lage, e.x, e.y - 7), 'etrusker');
  assert.equal(siedlungBei(lage, 5, 5), null);
  assert.equal(siedlungBei(lage, r.x + 30, r.y - 7, 10), null);
  assert.equal(siedlungBei({ siedlungen: [] }, r.x, r.y), null);
});

test('der Kartengrund wird ohne Browser gebaut, deckt alles ab und nutzt wenige Farben', () => {
  const t0 = performance.now();
  const bild = baueKartenGrundBild();
  const ms = performance.now() - t0;
  assert.equal(bild.b, KARTEN_B); assert.equal(bild.h, KARTEN_H);
  const farben = new Set();
  for (const f of bild.d) { assert.ok(f !== 0, 'durchsichtiges Pixel im Grund'); farben.add(f); }
  assert.ok(farben.size <= 48, 'zu viele Farben: ' + farben.size);
  assert.ok(ms < 1000, 'Bau dauert ' + ms.toFixed(0) + ' ms');
});
