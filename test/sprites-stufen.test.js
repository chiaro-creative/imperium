/* Bilder der Ausbaustufen (seit 14.12.2026): Jedes Gebäude mit def.stufen sieht auf jeder Stufe anders aus.
   Lager, Taverne, Kaserne, Haus und Wachturm zeichnen ihre Stufen selbst; alle anderen (Werkstätten und
   Rohstoffbetriebe) bekommen im Register die gemeinsame Kennzeichnung (Mast mit einem Wimpel je Ausbaustufe).
   Gezeichnet wird auf eine Zähl-Leinwand: nur Palettenfarben, ganze Pixel, nichts über den Bildrand. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

function neueLeinwand() {
  const l = { width: 0, height: 0, rechtecke: [], aussen: [], fremdeFarben: new Set(), dx: 0, dy: 0 };
  const c = {
    _f: '#000', imageSmoothingEnabled: false, globalAlpha: 1,
    set fillStyle(f) { this._f = f; }, get fillStyle() { return this._f; },
    fillRect(x, y, b, h) {
      l.rechtecke.push([x, y, b, h, this._f].join(','));
      if (!ERLAUBT.has(this._f)) l.fremdeFarben.add(this._f);
      const ax = x + l.dx, ay = y + l.dy;
      if (b > 0 && h > 0 && (ax < 0 || ay < 0 || ax + b > l.width || ay + h > l.height)) l.aussen.push([x, y, b, h].join(','));
      if (![x, y, b, h].every(Number.isInteger)) l.aussen.push('krumm ' + [x, y, b, h].join(','));
    },
    drawImage() {}, translate(x, y) { l.dx += x; l.dy += y; },
    save() {}, restore() {}, scale() {}, setTransform() {}, clearRect() {}, fillText() {},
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

const MIT_STUFEN = Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].stufen?.length);

test('jedes Gebäude mit Ausbaustufen: jede Stufe ein eigenes Bild, sauber gezeichnet', () => {
  for (const typ of MIT_STUFEN) {
    const bilder = new Set();
    for (let stufe = 1; stufe <= GEBAEUDE[typ].stufen.length + 1; stufe++) {
      const fehler = [], alt = console.error;
      console.error = (...a) => fehler.push(a.map(String).join(' '));
      let bild;
      try { bild = holeSprite(typ, stufe, '').bild; } finally { console.error = alt; }
      const name = typ + ' Stufe ' + stufe;
      assert.deepEqual(fehler, [], name + ': Fehler beim Zeichnen');
      assert.deepEqual(bild.aussen.slice(0, 5), [], name + ': über den Bildrand oder auf halbe Pixel');
      assert.deepEqual([...bild.fremdeFarben], [], name + ': Farbe nicht aus der Palette');
      bilder.add(bild.rechtecke.join(';'));
    }
    assert.equal(bilder.size, GEBAEUDE[typ].stufen.length + 1, typ + ': Stufen sehen gleich aus');
  }
});

test('Werkstätten bekommen die gemeinsame Kennzeichnung, wer seine Stufen selbst zeichnet, nicht', () => {
  for (const typ of MIT_STUFEN) {
    const eigen = !!spriteArt(typ)?.eigeneStufen;
    if (GEBAEUDE[typ].rezepte) assert.equal(eigen, false, typ + ': Betriebe nutzen die gemeinsame Kennzeichnung');
    else assert.equal(eigen, true, typ + ': zeichnet seine Stufen selbst');
    /* Stufe 3 bringt gegenüber Stufe 2 noch etwas dazu (zweiter Wimpel bzw. eigenes Bild) */
    const n2 = holeSprite(typ, 2).bild.rechtecke.length, n3 = holeSprite(typ, 3).bild.rechtecke.length;
    if (GEBAEUDE[typ].stufen.length >= 2 && !eigen) assert.ok(n3 > n2, typ + ': Stufe 3 zeigt mehr Wimpel als Stufe 2');
  }
  /* Ohne Stufen in den Daten (Felder, Deko) gibt es auch keinen Wimpel – selbst wenn ein Spielstand Unsinn enthält */
  for (const typ of ['weizenfeld', 'zypresse', 'brunnen']) {
    assert.equal(holeSprite(typ, 2).bild.rechtecke.length, holeSprite(typ, 1).bild.rechtecke.length, typ);   // gleich viel (der Zufall der Textur hängt an der Stufe)
  }
});
