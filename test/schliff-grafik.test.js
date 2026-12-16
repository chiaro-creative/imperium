/* Tests zum Grafik-Schliff: verschneite Weltkarte, Eis auf dem Fluss, Boote im Eis, Fallgrube und Verband im Kampfbild. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

/* ---------- Pixel-Leinwand statt Browser: merkt sich Farben und ob über den Rand gemalt wird ---------- */
function neueLeinwand() {
  const l = { width: 0, height: 0, farben: new Set(), aussen: 0, rechtecke: 0, bilder: 0, spur: [] };
  let dx = 0, dy = 0;
  const c = {
    fillStyle: '#000', imageSmoothingEnabled: false, globalAlpha: 1,
    fillRect(x, y, b, h) {
      l.rechtecke++; l.farben.add(this.fillStyle); l.spur.push([x, y, b, h, this.fillStyle].join());
      if (![x, y, b, h].every(Number.isInteger) || x + dx < 0 || y + dy < 0 || x + dx + b > l.width || y + dy + h > l.height) l.aussen++;
    },
    drawImage(bild, x, y) { l.bilder++; l.spur.push(['bild', x, y].join()); },
    translate(x, y) { dx += x; dy += y; }, save() {}, restore() {}, scale() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
const { EIGENE, farbZahl } = await import('../src/grafik/welt/pixelbild.js');
const { KARTEN_B, baueKartenGrundBild, istLand, ortZuPixel } = await import('../src/grafik/weltkarte.js');
const { FLUSS_FARBEN } = await import('../src/grafik/welt/flussbild.js');
const { zeichneFallgrube, zeichneVerband, GRUBE } = await import('../src/grafik/kampfzeichen.js');
const { holeSprite, spriteArt } = await import('../src/grafik/sprites/register.js');
await import('../src/grafik/sprites/alle.js');

const WEISS = new Set([PAL.W, PAL['0'], PAL['4']].map(farbZahl));

test('Winterkarte: gleiche Küsten und gleiches Meer, Schnee im Norden und auf den Alpen, keiner am Nil', () => {
  const sommer = baueKartenGrundBild(), winter = baueKartenGrundBild(true);
  assert.equal(winter.d.length, sommer.d.length);
  let meer = 0;
  for (let i = 0; i < winter.d.length; i++) {
    if (winter.d[i] === 0) assert.fail('durchsichtiges Pixel');
    if (!istLand(i % KARTEN_B, (i / KARTEN_B) | 0)) { meer++; if (winter.d[i] !== sommer.d[i]) assert.fail('Meer verändert bei ' + i); }
  }
  assert.ok(meer > 10000);
  const weiss = (lon, lat, r) => {
    const o = ortZuPixel(lon, lat); let n = 0, alle = 0;
    for (let y = o.y - r; y <= o.y + r; y++) for (let x = o.x - r; x <= o.x + r; x++) { if (!istLand(x, y)) continue; alle++; if (WEISS.has(winter.d[y * KARTEN_B + x])) n++; }
    return n / alle;
  };
  assert.ok(weiss(44, 53.5, 10) > 0.8, 'hoher Norden ist weiß: ' + weiss(44, 53.5, 10));
  assert.ok(weiss(9, 46.4, 6) > 0.5, 'Alpen sind weiß: ' + weiss(9, 46.4, 6));
  for (const [lon, lat] of [[27, 27], [31.2, 27.5], [33, 39], [-6, 39]]) assert.ok(weiss(lon, lat, 6) < 0.1, 'kein Schnee bei ' + lon + '/' + lat);
});

test('Winterkarte: nur Farben, die es im Spiel schon gibt', () => {
  const erlaubt = new Set([...Object.values(PAL), ...Object.values(EIGENE)].map(farbZahl));
  for (const f of baueKartenGrundBild().d) erlaubtesMeer.add(f);
  const fremd = new Set();
  for (const f of baueKartenGrundBild(true).d) if (!erlaubt.has(f) && !erlaubtesMeer.has(f)) fremd.add(f);
  assert.equal(fremd.size, 0);
});
const erlaubtesMeer = new Set();

test('Hafen im Winter: eigenes Bild, die Boote liegen still und leer, sonst wie bisher', () => {
  const art = spriteArt('hafen'), TAG = 2400;
  const winter = { zeit: { takt: Math.round(18.3 * TAG) } }, sommer = { zeit: { takt: Math.round(7 * TAG) } };
  assert.equal(art.variante({ id: 1 }, winter), 'eis');
  assert.equal(art.variante({ id: 1 }, sommer), '');
  const male = (z, t) => { const l = neueLeinwand(); l.width = l.height = 9999; art.animation(l.getContext(), { id: 1, typ: 'hafen' }, t, z); return l; };
  const bilder = new Set([0, 3, 17, 36, 41, 47].map(t => male(winter, t).spur.join(';')));
  assert.equal(bilder.size, 1, 'im Eis bewegt sich nichts');
  assert.ok(!male(winter, 0).farben.has(PAL.f), 'niemand sitzt im eingefrorenen Boot');
  assert.ok(new Set([0, 36, 41].map(t => male(null, t).spur.join(';'))).size > 1, 'ohne Eis fährt das Boot');
  const erlaubt = new Set([...Object.values(PAL), ...Object.values(FLUSS_FARBEN)]);
  for (const v of ['', 'eis']) {
    const b = holeSprite('hafen', 1, v).bild;
    assert.deepEqual([...b.farben].filter(f => !erlaubt.has(f)), [], 'Farben „' + v + '“');
  }
  assert.notEqual(holeSprite('hafen', 1, '').bild.spur.join(';'), holeSprite('hafen', 1, 'eis').bild.spur.join(';'));
});

test('Fallgrube und Verband: nur Palettenfarben, ganze Pixel, zwei verschiedene Bilder', () => {
  const alt = document.createElement, gebaut = [];
  document.createElement = () => { const l = neueLeinwand(); gebaut.push(l); return l; };
  const ziel = neueLeinwand(), c = ziel.getContext();
  for (const zu of [false, true]) for (const art of [0, 1]) zeichneFallgrube(c, 100.4, 80.7, zu, art);
  document.createElement = alt;
  assert.equal(gebaut.length, 2, 'jedes Bild wird einmal gezeichnet und dann gemerkt');
  assert.equal(ziel.bilder, 4);
  const erlaubt = new Set(Object.values(PAL));
  for (const l of gebaut) {
    assert.equal(l.width, GRUBE.b); assert.equal(l.height, GRUBE.h); assert.equal(l.aussen, 0, 'über den Bildrand');
    assert.deepEqual([...l.farben].filter(f => !erlaubt.has(f)), []);
  }
  assert.notEqual(gebaut[0].spur.join(';'), gebaut[1].spur.join(';'));
  const spuren = new Set();
  for (let r = 0; r < 4; r++) {
    const v = neueLeinwand(); v.width = v.height = 200;
    zeichneVerband(v.getContext(), 50.3, 90.6, r);
    assert.equal(v.aussen, 0); assert.ok(v.rechtecke <= 12);
    assert.deepEqual([...v.farben].filter(f => !erlaubt.has(f)), []);
    spuren.add(v.spur.join(';'));
  }
  assert.equal(spuren.size, 4, 'jede Richtung hat ihr eigenes Bild');
});
