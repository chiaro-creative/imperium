/* Tests der Grafik-Gruppe B (Weizenfeld, Weinberg, Olivenhain, Holzfäller, Steinbruch, Lehmgrube, Mine).
   Gezeichnet wird auf eine Attrappe statt auf eine echte Leinwand: Sie merkt sich jedes Rechteck.
   So lässt sich ohne Browser prüfen: nichts ragt über den Rand, nur ganze Pixel und erlaubte Farben,
   die Felder wählen das richtige Wachstumsbild, Weizen bewegt sich nicht, Bewegung bleibt klein. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { PAL } from '../src/grafik/palette.js';
import { festerZufall } from '../src/kern/zufall.js';
import { neuerZustand } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';

function attrappe() {
  return {
    fillStyle: '', rechtecke: [],
    fillRect(x, y, b, h) { this.rechtecke.push({ x, y, b, h, farbe: this.fillStyle }); },
    drawImage() {}, save() {}, restore() {}, translate() {}, setTransform() {}, clearRect() {}
  };
}
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => attrappe() }) };

await import('../src/grafik/sprites/gruppe-b.js');
const { spriteArt } = await import('../src/grafik/sprites/register.js');

const FELDER = ['weizenfeld', 'weinberg', 'olivenhain'];
const BETRIEBE = ['holzfaeller', 'steinbruch', 'lehmgrube', 'mine'];
const FELD_VARIANTEN = ['leer', 'w1', 'w2', 'reif', 'w2-sommer', 'reif-herbst', 'winter', ''];
const BETRIEB_VARIANTEN = ['', 'sommer', 'herbst', 'winter'];

/* Erlaubt sind die Palette und die wenigen Farben, die gruppe-b.js selbst ergänzt
   (Gras der Jahreszeiten wie der Rasen der Welt, silbriges Olivenlaub – im Bericht genannt). */
const FARBEN = new Set([...Object.values(PAL),
  '#7c9c45', '#97ad52', '#7f8a40', '#63733a', '#958f42', '#8b9a78', '#74866a', '#a3ae8d', '#5d7460',
  '#93a37a', '#c3ccae']);

function zeichne(typ, variante = '') {
  const def = GEBAEUDE[typ], art = spriteArt(typ);
  const c = attrappe();
  const info = { typ, stufe: 1, variante, b: def.b, t: def.t, breite: def.b * 32, tiefe: def.t * 32, def, zufall: festerZufall(7) };
  art.zeichne(c, info);
  return { c, art, breite: info.breite, tiefe: info.tiefe };
}
function jedesBild(fn) {
  for (const typ of FELDER) for (const v of FELD_VARIANTEN) fn(typ, v);
  for (const typ of BETRIEBE) for (const v of BETRIEB_VARIANTEN) fn(typ, typ === 'steinbruch' ? 'frei' + v : v);
  fn('steinbruch', 'last');
}
const name = (typ, v) => typ + (v ? ' · ' + v : '');

test('alle sieben Bilder der Gruppe B sind angemeldet', () => {
  for (const typ of [...FELDER, ...BETRIEBE]) {
    assert.ok(GEBAEUDE[typ], 'unbekannter Typ in den Daten: ' + typ);
    assert.equal(typeof spriteArt(typ)?.zeichne, 'function', 'nicht angemeldet: ' + typ);
  }
});

test('nichts wird über den Rand des Bildes hinaus gezeichnet', () => {
  jedesBild((typ, v) => {
    const { c, art, breite, tiefe } = zeichne(typ, v);
    assert.ok(c.rechtecke.length > 100, name(typ, v) + ': zu wenig gezeichnet');
    for (const r of c.rechtecke) {
      const ort = name(typ, v) + ': Rechteck ' + [r.x, r.y, r.b, r.h].join(',');
      assert.ok(r.x >= -art.rand && r.x + r.b <= breite + art.rand, ort + ' ragt seitlich über den Rand');
      assert.ok(r.y >= -art.hoehe, ort + ' ragt höher als hoehe (' + art.hoehe + ')');
      assert.ok(r.y + r.h <= tiefe + art.rand, ort + ' ragt unten über den Rand');
    }
  });
});

test('nur ganze Pixel und nur erlaubte Farben', () => {
  jedesBild((typ, v) => {
    for (const r of zeichne(typ, v).c.rechtecke) {
      assert.ok(FARBEN.has(r.farbe), name(typ, v) + ': Farbe nicht erlaubt: ' + r.farbe);
      for (const w of [r.x, r.y, r.b, r.h]) assert.ok(Number.isInteger(w), name(typ, v) + ': kein ganzes Pixel: ' + w);
      assert.ok(r.b > 0 && r.h > 0, name(typ, v) + ': leeres Rechteck');
    }
  });
});

test('jedes Wachstumsbild und der Winter sehen verschieden aus; ohne Angabe das reife Feld', () => {
  for (const typ of FELDER) {
    const bild = v => JSON.stringify(zeichne(typ, v).c.rechtecke);
    const bilder = ['leer', 'w1', 'w2', 'reif', 'winter'].map(bild);
    assert.equal(new Set(bilder).size, 5, typ + ': Varianten nicht alle verschieden');
    assert.equal(bild(''), bilder[3], typ + ': ohne Angabe (Baumenü) soll das reife Feld erscheinen');
  }
});

test('Felder wählen ihr Bild aus feldZustand und der Jahreszeit', () => {
  const z = neuerZustand(5);
  for (const typ of FELDER) {
    const art = spriteArt(typ);
    const reifNach = GEBAEUDE[typ].feld.reifNach;
    const geb = { id: 9, typ, x: 20, y: 20, stufe: 1, status: 'aktiv', an: true, arbeiter: [], feld: { gesaet: false, wuchs: 0 } };
    z.zeit.takt = 0;
    assert.equal(art.variante(geb, z), 'leer');
    geb.feld = { gesaet: true, wuchs: Math.floor(reifNach * 0.2) };
    assert.equal(art.variante(geb, z), 'w1');
    geb.feld = { gesaet: true, wuchs: Math.floor(reifNach * 0.7) };
    assert.equal(art.variante(geb, z), 'w2');
    geb.feld = { gesaet: true, wuchs: reifNach };
    assert.equal(art.variante(geb, z), 'reif');
    z.zeit.takt = 6 * TAKTE_PRO_TAG + 10;          // Sommer
    assert.equal(art.variante(geb, z), 'reif-sommer');
    z.zeit.takt = 18 * TAKTE_PRO_TAG + 10;         // Winter: kahl, egal was auf dem Feld steht
    assert.equal(art.variante(geb, z), 'winter');
  }
});

test('Weizen bewegt sich nicht', () => {
  assert.equal(spriteArt('weizenfeld').animation, undefined);
});

test('Bewegung bleibt klein, in erlaubten Farben und nah am Gebäude', () => {
  for (const typ of ['olivenhain', 'holzfaeller', 'steinbruch', 'lehmgrube', 'mine']) {
    const art = spriteArt(typ), def = GEBAEUDE[typ];
    assert.equal(typeof art.animation, 'function', typ + ' soll sich bewegen');
    let irgendwas = false;
    for (let t = 0; t < 30; t += 0.37) {
      const c = attrappe();
      art.animation(c, { id: 4, typ }, t, null);
      if (c.rechtecke.length) irgendwas = true;
      assert.ok(c.rechtecke.length <= 60, typ + ': zu viel Zeichenarbeit je Bild');
      for (const r of c.rechtecke) {
        assert.ok(FARBEN.has(r.farbe), typ + ': Farbe nicht erlaubt: ' + r.farbe);
        /* Bewegung wird direkt in die Welt gezeichnet; Rauch darf über das Bild hinaus aufsteigen */
        assert.ok(r.x >= -art.rand && r.x + r.b <= def.b * 32 + art.rand && r.y >= -art.hoehe - 30 && r.y + r.h <= def.t * 32 + art.rand, typ + ': Bewegung weit neben dem Gebäude');
      }
    }
    assert.ok(irgendwas, typ + ': in 30 Sekunden hat sich nichts bewegt');
  }
});

test('Nachtlichter liegen im Bild', () => {
  for (const typ of ['holzfaeller', 'mine']) {
    const art = spriteArt(typ), def = GEBAEUDE[typ];
    assert.ok(art.licht.length > 0, typ + ' braucht nachts Licht');
    for (const l of art.licht) {
      assert.ok(l.x >= 0 && l.x <= def.b * 32 && l.y >= -art.hoehe && l.y <= def.t * 32, typ + ': Licht außerhalb');
      assert.ok(l.r >= 4 && l.r <= 24, typ + ': Lichtkreis unpassend');
    }
  }
});
