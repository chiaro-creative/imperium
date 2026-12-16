/* Tests der Gruppe Sprites E: Weide und die sechs Werkstätten ab Forum 4, dazu das Haus in Stufe 3.
   Wie in den anderen Sprite-Tests zeichnen die Bilder auf eine Zähl-Leinwand, die nur mitschreibt: ohne Fehler?
   Nur Palettenfarben? Bleibt jedes Pixel im Bild? Dazu: Bewegung nur im Betrieb, die Weide zeigt die gewählte Art
   sofort und mit der Ausbaustufe mehr Tiere. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

REGELN_WEG.wegPflicht = false;      // die Betriebe stehen frei auf der Wiese (Straßenpflicht: strassenpflicht.test.js)

/* ---------- Zähl-Leinwand statt Browser ---------- */
function neueLeinwand() {
  const l = { width: 0, height: 0, rechtecke: 0, bilder: 0, aussen: [], fremdeFarben: new Set(), dx: 0, dy: 0, spur: [] };
  const c = {
    _f: '#000', imageSmoothingEnabled: false, globalAlpha: 1,
    set fillStyle(f) { this._f = f; }, get fillStyle() { return this._f; },
    fillRect(x, y, b, h) {
      l.rechtecke++;
      l.spur.push(x + ',' + y + ',' + b + ',' + h + this._f);
      if (!ERLAUBT.has(this._f)) l.fremdeFarben.add(this._f);
      const ax = x + l.dx, ay = y + l.dy;
      if (b > 0 && h > 0 && (ax < 0 || ay < 0 || ax + b > l.width || ay + h > l.height)) l.aussen.push([x, y, b, h].join(','));
      if (![x, y, b, h].every(Number.isInteger)) l.aussen.push('krumm ' + [x, y, b, h].join(','));
    },
    drawImage(bild, x, y) {
      l.rechtecke++; l.bilder++;
      l.spur.push('bild ' + x + ',' + y + ',' + (bild?.spur?.length || 0));
      const ax = x + l.dx, ay = y + l.dy;
      if (bild && (ax < 0 || ay < 0 || ax + bild.width > l.width || ay + bild.height > l.height)) l.aussen.push('bild ' + x + ',' + y);
    },
    translate(x, y) { l.dx += x; l.dy += y; },
    save() {}, restore() {}, scale() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
const ERLAUBT = new Set(Object.values(PAL));
const { holeSprite, holeSpriteFuer, spriteArt, istRegistriert } = await import('../src/grafik/sprites/register.js');
await import('../src/grafik/sprites/alle.js');
const { GEBAEUDE } = await import('../src/daten/gebaeude.js');
const { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } = await import('../src/kern/zustand.js');
const { betriebZustand } = await import('../src/dorf/produktion.js');
const { istFrei, baufeld } = await import('../src/kern/raster.js');

const WERKSTAETTEN = ['gerberei', 'weberei', 'kaeserei', 'garumsiederei', 'salbenkueche', 'muenzpraegerei'];
const ALLE = ['weide', ...WERKSTAETTEN];
const ALTE_2x2 = ['muehle', 'baeckerei', 'saegewerk', 'steinmetz', 'ziegelei', 'kelterei', 'oelpresse', 'schmelze', 'schmied', 'bogner', 'taverne'];

function pruefeBild(typ, stufe, variante) {
  const fehler = [], alt = console.error;
  console.error = (...a) => fehler.push(a.map(String).join(' '));
  let bild;
  try { bild = holeSprite(typ, stufe, variante).bild; } finally { console.error = alt; }
  const name = typ + ' Stufe ' + stufe + ' „' + variante + '“';
  assert.deepEqual(fehler, [], name + ': Fehler beim Zeichnen');
  assert.ok(bild.rechtecke >= 300, name + ': zu wenig gezeichnet (' + bild.rechtecke + ')');
  assert.deepEqual(bild.aussen.slice(0, 5), [], name + ': über den Bildrand oder auf halbe Pixel');
  assert.deepEqual([...bild.fremdeFarben], [], name + ': Farben außerhalb der Palette');
  return bild;
}

/** Ein Dorf (Forum 8) mit einem Gebäude des Typs; mit arbeiter = true sitzt ein Einwohner darin und das Lager ist voll. */
function dorfMit(typ, arbeiter) {
  const z = neuerZustand(5);
  z.forum.stufe = 8;
  z.einwohner = [];
  geaendert(z);
  for (const w of ['leder', 'bretter', 'rinder', 'schafe', 'wolle', 'stoff', 'milch', 'fisch', 'oel', 'gold']) z.lager[w] = 20;
  const def = GEBAEUDE[typ], f = baufeld(z);
  let x = f.x0, y = f.y0;
  suche: for (y = f.y0; y < f.y1; y++) for (x = f.x0; x < f.x1; x++) {
    let frei = true;
    for (let dy = 0; dy < def.t && frei; dy++) for (let dx = 0; dx < def.b; dx++) if (!istFrei(z, x + dx, y + dy)) { frei = false; break; }
    if (frei) break suche;
  }
  const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
  if (arbeiter) {
    const e = erzeugeEinwohner(z, x * 32, (y + def.t + 1) * 32);
    e.rolle = 'arbeiter'; e.arbeit = g.id;
    g.arbeiter = [e.id];
  }
  z.zeit.takt = 600;
  geaendert(z);
  return { z, g };
}

function zaehleAnimation(typ, g, z, t) {
  const l = neueLeinwand();
  const art = spriteArt(typ), def = GEBAEUDE[typ];
  l.width = def.b * 32 + 2 * art.rand; l.height = def.t * 32 + art.hoehe + art.rand + 40;
  const c = l.getContext();
  c.translate(art.rand, art.hoehe + 40);
  art.animation?.(c, g, t, z);
  return l;
}

test('alle sieben Betriebe der Gruppe E sind angemeldet, das Haus zeichnet sechs Stufen', () => {
  for (const typ of ALLE) assert.ok(istRegistriert(typ), typ + ' fehlt');
  const art = spriteArt('haus');
  assert.equal(art.eigeneStufen, true);
  for (const v of ['a0', 'a1', 'a2']) {
    const b2 = pruefeBild('haus', 2, v), b3 = pruefeBild('haus', 3, v);
    assert.notEqual(b3.spur.join(';'), b2.spur.join(';'), 'Haus ' + v + ': Stufe 3 sieht aus wie Stufe 2');
    assert.ok(b3.rechtecke > b2.rechtecke, 'Haus ' + v + ': Stufe 3 soll reicher sein als Stufe 2');
    /* Stufen 4 bis 6 (KONZEPT 15.1): jede sieht anders aus als alle davor */
    const spuren = [1, 2, 3, 4, 5, 6].map(s => pruefeBild('haus', s, v).spur.join(';'));
    assert.equal(new Set(spuren).size, 6, 'Haus ' + v + ': sechs verschiedene Bilder');
  }
  const lichter = art.licht({ id: 3, typ: 'haus', stufe: 3 });
  assert.equal(lichter.length, 3);
  for (const li of lichter) assert.ok(li.x >= 0 && li.x <= 96 && li.y >= -art.hoehe && li.y <= 96, 'Haus-Licht im Bild');
});

test('jede Stufe und jede Variante zeichnet sauber: genug Einzelheiten, nur Palette, nichts abgeschnitten', () => {
  for (const typ of WERKSTAETTEN) for (let stufe = 1; stufe <= 3; stufe++) {
    pruefeBild(typ, stufe, '');
    if (spriteArt(typ).variante) pruefeBild(typ, stufe, 'an');
  }
  for (let stufe = 1; stufe <= 3; stufe++) for (const v of ['', '0', '1', '2', '3', 'r0', 'r1', 'r2', 'r3']) pruefeBild('weide', stufe, v);
});

test('die sechs Werkstätten sehen verschieden aus – untereinander und gegenüber den alten 2×2-Bauten', () => {
  const spur = typ => holeSprite(typ, 1, '').bild.spur.join(';');
  const alle = [...WERKSTAETTEN, ...ALTE_2x2].map(spur);
  assert.equal(new Set(alle).size, alle.length);
});

test('Höhe und Rand bleiben im Rahmen der Bauregeln', () => {
  for (const typ of ALLE) {
    const art = spriteArt(typ);
    assert.ok(art.hoehe >= 8 && art.hoehe <= (typ === 'haus' ? 44 : 24), typ + ': hoehe ' + art.hoehe);
    assert.ok(art.rand >= 6 && art.rand <= 8, typ + ': rand ' + art.rand);
  }
  assert.equal(spriteArt('haus').hoehe, 44, 'Haus: drei Geschosse (Stufe 5) und Turmzimmer (Stufe 4) brauchen mehr Höhe als die alten 20');
});

test('Weide: die Wahl (g.rezept) bestimmt die Tiere, ein Wechsel ändert das Bild sofort', () => {
  const { z, g } = dorfMit('weide', true);
  const art = spriteArt('weide');
  const bilder = [];
  for (let r = 0; r < 4; r++) {
    g.rezept = r;
    assert.equal(art.variante(g, z), 'r' + r);
    bilder.push(holeSpriteFuer(g, z).bild);
  }
  assert.equal(new Set(bilder).size, 4, 'jede Art hat ihr eigenes festes Bild');
  g.rezept = undefined;
  assert.equal(art.variante(g, z), 'r0', 'Vorgabe ist die erste Wahl (Rinder)');
  g.rezept = 9;
  assert.equal(art.variante(g, z), 'r3', 'Unsinn wird begrenzt');
  /* Die Tiere selbst: je Art andere Bilder, mit der Stufe mehr Tiere */
  const tierSpur = (r, stufe) => { g.rezept = r; g.stufe = stufe; return zaehleAnimation('weide', g, z, 3.3); };
  const spuren = [0, 1, 2, 3].map(r => tierSpur(r, 1).spur.join(';'));
  assert.equal(new Set(spuren).size, 4, 'Rinder, Schafe, Pferde und Milchkühe sehen verschieden aus');
  for (let r = 0; r < 4; r++) {
    const n = [1, 2, 3].map(s => tierSpur(r, s).bilder);
    assert.ok(n[0] >= 3 && n[0] < n[1] && n[1] < n[2] && n[2] <= 8, 'Art ' + r + ': Tiere je Stufe ' + n.join('/'));
  }
});

test('Weide: die Tiere grasen (wechseln die Haltung), bleiben im Bild und auch ohne Hirte sichtbar', () => {
  for (const arbeiter of [false, true]) {
    const { z, g } = dorfMit('weide', arbeiter);
    g.stufe = 3;
    const haltungen = new Set();
    for (let t = 0; t < 30; t += 0.43) {
      const l = zaehleAnimation('weide', g, z, t);
      assert.deepEqual(l.aussen.slice(0, 3), [], 'Tier außerhalb des Bildes bei t=' + t);
      assert.ok(l.bilder > 0, 'keine Tiere zu sehen');
      haltungen.add(l.spur.join(';'));
    }
    assert.ok(haltungen.size >= 3, 'die Tiere bewegen sich kaum (' + haltungen.size + ' verschiedene Bilder)');
  }
});

test('ohne Arbeiter stehen die Werkstätten still: feste Variante, keine Bewegung', () => {
  for (const typ of WERKSTAETTEN) {
    const { z, g } = dorfMit(typ, false);
    assert.equal(betriebZustand(z, g).laeuft, false, typ);
    const art = spriteArt(typ);
    if (art.variante) assert.equal(art.variante(g, z), '', typ);
    for (const t of [0, 1.7, 5.3]) assert.equal(zaehleAnimation(typ, g, z, t).rechtecke, 0, typ + ': bewegt sich, obwohl der Betrieb steht');
  }
});

test('mit Arbeiter und Zutaten läuft die Werkstatt: Bewegung im erlaubten Bereich, wenige Pixel je Bild', () => {
  for (const typ of WERKSTAETTEN) {
    const { z, g } = dorfMit(typ, true);
    assert.equal(betriebZustand(z, g).laeuft, true, typ + ' sollte laufen');
    const art = spriteArt(typ);
    if (art.variante) assert.equal(art.variante(g, z), 'an', typ);
    let summe = 0;
    const bilder = new Set();
    for (let t = 0; t < 12; t += 0.37) {
      const l = zaehleAnimation(typ, g, z, t);
      assert.deepEqual(l.aussen.slice(0, 3), [], typ + ': Bewegung außerhalb des Bildes bei t=' + t);
      assert.deepEqual([...l.fremdeFarben], [], typ + ': Farben außerhalb der Palette');
      assert.ok(l.rechtecke < 200, typ + ': zu viel je Bild (' + l.rechtecke + ')');
      summe += l.rechtecke;
      bilder.add(l.spur.join(';'));
    }
    assert.ok(summe > 0 && bilder.size > 2, typ + ': bewegt sich nicht, obwohl der Betrieb läuft');
  }
});

test('Lichter für die Nacht: Zahlen im Bild, das Feuer der Salbenküche nur im Betrieb', () => {
  for (const typ of ALLE) for (const arbeiter of [false, true]) {
    const { z, g } = dorfMit(typ, arbeiter);
    const art = spriteArt(typ);
    const lichter = typeof art.licht === 'function' ? art.licht(g, z) : art.licht || [];
    for (const li of lichter) {
      for (const k of ['x', 'y', 'r']) assert.ok(Number.isFinite(li[k]), typ + ': licht.' + k);
      assert.ok(li.x >= 0 && li.x <= 64 && li.y >= -art.hoehe && li.y <= 64 && li.r > 0 && li.r <= 16, typ + ': Licht außerhalb');
    }
  }
  const zahl = arbeiter => { const d = dorfMit('salbenkueche', arbeiter); return spriteArt('salbenkueche').licht(d.g, d.z).length; };
  assert.ok(zahl(true) > zahl(false));
});
