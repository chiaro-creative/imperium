/* Gruppe F (15.12.2026): öffentliche und militärische Bauten (Stall, Belagerungswerkstatt, Badehaus, Theater,
   Triumphbogen, Balliste, Fallen), Forum Stufe 1–8, Steinmauer Stufe 2 und die Schadensanzeige.
   Gezeichnet wird auf eine Zähl-Leinwand: nur Palettenfarben, ganze Pixel, nichts über den Bildrand. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

function neueLeinwand() {
  const l = { width: 0, height: 0, rechtecke: [], aussen: [], fremdeFarben: new Set(), dx: 0, dy: 0 };
  const c = {
    _f: '#000', imageSmoothingEnabled: false, globalAlpha: 1, globalCompositeOperation: 'source-over',
    set fillStyle(f) { this._f = f; }, get fillStyle() { return this._f; },
    fillRect(x, y, b, h) {
      l.rechtecke.push([x, y, b, h, this._f].join(','));
      if (!ERLAUBT.has(this._f)) l.fremdeFarben.add(this._f);
      const ax = x + l.dx, ay = y + l.dy;
      if (b > 0 && h > 0 && (ax < 0 || ay < 0 || ax + b > l.width || ay + h > l.height)) l.aussen.push([x, y, b, h].join(','));
      if (![x, y, b, h].every(Number.isInteger)) l.aussen.push('krumm ' + [x, y, b, h].join(','));
    },
    drawImage() {}, translate(x, y) { l.dx += x; l.dy += y; },
    save() {}, restore() {}, scale() {}, setTransform() {}, fillText() {},
    clearRect(x, y, b, h) { l.rechtecke.push(['leer', x, y, b, h].join(',')); },
    beginPath() {}, moveTo() {}, lineTo() {}, fill() {}, ellipse() {}, arc() {}, closePath() {}, stroke() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
const ERLAUBT = new Set(Object.values(PAL));
await import('../src/grafik/sprites/alle.js');
const { holeSprite, spriteArt } = await import('../src/grafik/sprites/register.js');
const { GEBAEUDE } = await import('../src/daten/gebaeude.js');

const NEU = ['stall', 'werkstatt', 'badehaus', 'theater', 'triumphbogen', 'balliste', 'fallen'];
const VARIANTEN = { theater: ['', 'v'], fallen: ['a0', 'a1', 'a2'] };

function zeichne(typ, stufe, variante) {
  const fehler = [], alt = console.error;
  console.error = (...a) => fehler.push(a.map(String).join(' '));
  let bild;
  try { bild = holeSprite(typ, stufe, variante).bild; } finally { console.error = alt; }
  const name = typ + ' Stufe ' + stufe + ' ' + variante;
  assert.deepEqual(fehler, [], name + ': Fehler beim Zeichnen');
  assert.deepEqual(bild.aussen.slice(0, 5), [], name + ': über den Bildrand oder auf halbe Pixel');
  assert.deepEqual([...bild.fremdeFarben], [], name + ': Farbe nicht aus der Palette');
  assert.ok(bild.rechtecke.length > (typ === 'fallen' ? 20 : 200), name + ': zu wenig gezeichnet');
  return bild;
}

test('neue Bauten sind registriert und zeichnen sauber (alle Varianten, Baustelle)', () => {
  for (const typ of NEU) {
    assert.ok(GEBAEUDE[typ], typ + ' fehlt in den Daten');
    const art = spriteArt(typ);
    assert.ok(art, typ + ': keine Grafik registriert');
    for (const v of VARIANTEN[typ] || ['']) zeichne(typ, 1, v);
    const bau = holeSprite(typ, 1, '', undefined, undefined, 'bau');
    assert.ok(bau?.bild, typ + ': keine Baustelle');
  }
});

test('Varianten unterscheiden sich: Theater mit Zuschauern, Fallen in drei Arten', () => {
  const leer = zeichne('theater', 1, '').rechtecke.join(';'), voll = zeichne('theater', 1, 'v').rechtecke.join(';');
  assert.notEqual(leer, voll);
  const arten = new Set(['a0', 'a1', 'a2'].map(v => zeichne('fallen', 1, v).rechtecke.join(';')));
  assert.equal(arten.size, 3);
});

test('Animationen zeichnen wenig und nur Palettenfarben', () => {
  const z = { lager: { holz: 10, stoff: 10 }, zeit: { takt: 100 } };
  for (const typ of NEU) {
    const art = spriteArt(typ);
    if (!art.animation) continue;
    for (const t of [0, 0.7, 3.3]) {
      const l = neueLeinwand(); l.width = 2000; l.height = 2000; l.dx = 1000; l.dy = 1000;
      const geb = { typ, x: 3, y: 4, stufe: 1, status: 'aktiv', an: true, arbeiter: [1] };
      art.animation(l.getContext(), geb, t, z);
      assert.deepEqual([...l.fremdeFarben], [], typ + ': Animation mit fremder Farbe');
      assert.ok(l.rechtecke.length < 400, typ + ': Animation zeichnet zu viel (' + l.rechtecke.length + ')');
    }
  }
});

test('Forum: acht verschiedene Bilder, Stufen darüber wie Stufe 8', () => {
  const bilder = new Set();
  for (let s = 1; s <= 8; s++) bilder.add(zeichne('forum', s, 's' + s).rechtecke.join(';'));
  assert.equal(bilder.size, 8);
  assert.equal(spriteArt('forum').variante({ typ: 'forum', stufe: 12 }, { forum: { stufe: 12 } }), 's8');
});

test('Steinmauer Stufe 2: jede Anschlussform sauber und anders als Stufe 1', () => {
  const formen = [];
  for (let m = 0; m < 16; m++) formen.push(String(m));
  formen.push('k0', 'k1', '10n8', '10n2', '5n1', '15n11', '10b8', '10t2', '5t1');
  for (const v of formen) {
    const a = zeichne('steinmauer', 1, v).rechtecke.join(';');
    const b = zeichne('steinmauer', 2, v).rechtecke.join(';');
    assert.notEqual(a, b, 'Mauer ' + v + ': Stufe 2 sieht aus wie Stufe 1');
  }
});

test('Schaden: Phasen nach dem Rest der Reparaturzeit', async t => {
  let schadenPhase;
  try { ({ schadenPhase } = await import('../src/grafik/render-dorf.js')); }
  catch (e) { t.skip('render-dorf.js lässt sich ohne Browser nicht laden: ' + e.message); return; }
  assert.equal(schadenPhase(0), null);
  assert.equal(schadenPhase(-5), null);
  assert.equal(schadenPhase(2400).brennt, true);
  assert.equal(schadenPhase(1700).brennt, true);           // erstes Drittel der Reparatur
  assert.equal(schadenPhase(1500).brennt, false);
  assert.ok(schadenPhase(1500).russ > schadenPhase(300).russ, 'Ruß nimmt mit der Reparatur ab');
  assert.ok(schadenPhase(2400).rauch >= schadenPhase(1500).rauch && schadenPhase(1500).rauch >= schadenPhase(300).rauch);
});
