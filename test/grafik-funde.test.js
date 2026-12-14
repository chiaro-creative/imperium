/* Tests des Grafik-Teams zu den Funden der Tester (14.12.2026):
   Wind nach rechts, kleines Nachtlicht, große Werkzeuge, Olivenhain leer/halb, weniger Blasen in der Übersicht,
   Grund der Jahreszeit in Teilen, mehr Tiere, Busch und Beet mit Jahreszeit.
   Ohne Browser: Die Sprites malen auf eine Raster-Attrappe, die sich jedes Pixel merkt. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

/* ---------- Raster-Attrappe statt Leinwand: merkt sich die Farbe jedes Pixels ---------- */
function neueLeinwand() {
  const l = { width: 0, height: 0, pixel: new Map(), rechtecke: 0 };
  let dx = 0, dy = 0, farbe = '#000';
  const c = {
    imageSmoothingEnabled: false, globalAlpha: 1, globalCompositeOperation: 'source-over',
    set fillStyle(f) { farbe = f; }, get fillStyle() { return farbe; },
    fillRect(x, y, b, h) {
      l.rechtecke++;
      for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) l.pixel.set((x + i + dx) + ',' + (y + j + dy), farbe);
    },
    drawImage() { l.rechtecke++; },
    translate(x, y) { dx += x; dy += y; },
    setTransform() {}, save() {}, restore() {}, scale() {}, clearRect() {},
    createImageData: (b, h) => ({ data: new Uint8ClampedArray(b * h * 4) }), putImageData() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
const { holeSprite, spriteArt } = await import('../src/grafik/sprites/register.js');
await import('../src/grafik/sprites/gruppe-a.js');
await import('../src/grafik/sprites/gruppe-b.js');
await import('../src/grafik/sprites/gruppe-c.js');
await import('../src/grafik/sprites/gruppe-d.js');
const { lampenRadius } = await import('../src/grafik/licht.js');
const { figurRaster, figurBau } = await import('../src/grafik/figuren.js');
const { istUebersicht, zeichenSichtbar, blasenMassstab } = await import('../src/grafik/zeichen.js');
const { erzeugeGrund, erzeugeGrundSchritte } = await import('../src/grafik/welt/wiese.js');
const { naturPlan } = await import('../src/grafik/welt/natur.js');
const { aktualisiereLeben, lebenZahlen } = await import('../src/grafik/leben.js');
const { neuerZustand, erzeugeGebaeude, geaendert } = await import('../src/kern/zustand.js');
const { istFrei, baufeld } = await import('../src/kern/raster.js');
const { TAKTE_PRO_TAG } = await import('../src/kern/zeit.js');

/* ---------- 1. Wind weht überall nach rechts ---------- */

/** Sammelt die Rauch-Pixel einer Animation über einen ganzen Lebenslauf der Wölkchen. */
function rauchPixel(typ, farben) {
  const art = spriteArt(typ);
  const geb = { id: 7, typ, x: 0, y: 0, stufe: 1, status: 'aktiv', an: true, arbeiter: [1] };
  const erlaubt = new Set(farben.map(f => PAL[f]));
  const punkte = [];
  for (let t = 0; t < 12; t += 0.1) {
    const l = neueLeinwand();
    art.animation(l.getContext(), geb, t, null);
    for (const [k, f] of l.pixel) if (erlaubt.has(f)) { const [x, y] = k.split(',').map(Number); punkte.push([x, y]); }
  }
  return punkte;
}

/** Oben (älterer Rauch) liegt weiter rechts als unten (frischer Rauch)? */
function treibtNachRechts(punkte) {
  const ys = punkte.map(p => p[1]).sort((a, b) => a - b), mitte = ys[Math.floor(ys.length / 2)];
  const mittel = l => l.reduce((s, p) => s + p[0], 0) / l.length;
  const oben = punkte.filter(p => p[1] < mitte), unten = punkte.filter(p => p[1] >= mitte);
  return { oben: mittel(oben), unten: mittel(unten) };
}

test('Wind: der Rauch von Taverne, Holzfäller, Bäckerei, Schmied und Schmelze treibt nach rechts', () => {
  for (const typ of ['taverne', 'holzfaeller', 'baeckerei', 'schmied', 'schmelze', 'ziegelei']) {
    const punkte = rauchPixel(typ, typ === 'schmelze' ? ['S', '5'] : ['4', 'q']);
    assert.ok(punkte.length > 50, typ + ': kein Rauch gefunden');
    const { oben, unten } = treibtNachRechts(punkte);
    assert.ok(oben > unten + 1, typ + ': Rauch treibt nicht nach rechts (oben ' + oben.toFixed(1) + ', unten ' + unten.toFixed(1) + ')');
  }
});

/* ---------- 2. Nachtlicht: Lampenlicht, kein großer Hof ---------- */

test('Nachtlicht: Turmfackeln, Taverne, Forum und Kaserne haben kleine Lichtflecken, keiner wird größer als 20', () => {
  for (const r of [4, 9, 13, 26, 60]) assert.ok(lampenRadius(r) <= 20, 'Radius ' + r + ' → ' + lampenRadius(r));
  const z = { forum: { stufe: 1 }, zeit: { takt: 2000 } };
  for (const [typ, max] of [['wachturm', 10], ['taverne', 11], ['kaserne', 12], ['forum', 12]]) {
    for (const stufe of [1, 2, 3]) {
      z.forum.stufe = stufe;
      let lichter = spriteArt(typ).licht;
      if (typeof lichter === 'function') lichter = lichter({ id: 1, typ, stufe: 1 }, z);
      for (const l of lichter) assert.ok(l.r <= max, typ + ': Licht mit Radius ' + l.r);
    }
  }
});

/* ---------- 3. Werkzeuge groß genug und deutlich in Bewegung ---------- */

test('Werkzeuge: mindestens 6 Pixel Metall, der Kopf wandert zwischen Ausholen und Zuschlagen um mindestens 6 Pixel', () => {
  for (const werkzeug of ['hacke', 'axt', 'hammer', 'spitzhacke', 'saege']) {
    for (let richtung = 0; richtung < 4; richtung++) {
      const kopf = bild => {
        const { zeilen } = figurRaster({ aussehen: 0, richtung, pose: 'arbeitet', bild, werkzeug });
        let n = 0, oben = 99;
        zeilen.forEach((zeile, y) => { for (const zch of zeile) if (zch === 'I' || zch === 'i') { n++; oben = Math.min(oben, y); } });
        return { n, oben };
      };
      const a = kopf(0), b = kopf(1);
      const wo = werkzeug + ', Richtung ' + richtung;
      assert.ok(a.n >= 6 && b.n >= 6, wo + ': Werkzeugkopf zu klein (' + a.n + ' / ' + b.n + ')');
      assert.ok(b.oben - a.oben >= 6, wo + ': Bewegung zu klein (' + a.oben + ' → ' + b.oben + ')');
    }
  }
});

test('Werkzeuge: je Betrieb das passende (Säge im Sägewerk, Hammer bei Steinmetz und Schmied, Axt beim Holzfäller)', () => {
  const z = { zufriedenheit: { wert: 60 }, rev: 1, gebaeude: [{ id: 1, typ: 'saegewerk' }, { id: 2, typ: 'steinmetz' }, { id: 3, typ: 'schmied' }, { id: 4, typ: 'holzfaeller' }, { id: 5, typ: 'olivenhain' }] };
  const e = arbeit => ({ id: 3, aktion: 'arbeitet', rolle: 'arbeiter', arbeit, richtung: 0, aussehen: 1, traegt: null });
  assert.equal(figurBau(e(1), 0, z).werkzeug, 'saege');
  assert.equal(figurBau(e(2), 0, z).werkzeug, 'hammer');
  assert.equal(figurBau(e(3), 0, z).werkzeug, 'hammer');
  assert.equal(figurBau(e(4), 0, z).werkzeug, 'axt');
  assert.equal(figurBau(e(5), 0, z).werkzeug, 'hacke');
});

/* ---------- 4. Olivenhain: leer und halb gewachsen klar verschieden ---------- */

test('Olivenhain: leerer Hain fahl ohne Früchte, halb gewachsener mit deutlich sichtbaren grünen Oliven', () => {
  const zaehle = (variante, f) => { let n = 0; for (const v of holeSprite('olivenhain', 1, variante).bild.pixel.values()) if (v === PAL[f]) n++; return n; };
  const leer = holeSprite('olivenhain', 1, 'leer').bild.pixel, halb = holeSprite('olivenhain', 1, 'w2').bild.pixel;
  let anders = 0;
  for (const [k, f] of halb) if (leer.get(k) !== f) anders++;
  assert.ok(anders > 1500, 'leer und w2 unterscheiden sich nur in ' + anders + ' Pixeln');
  assert.ok(zaehle('w2', 'h') - zaehle('leer', 'h') >= 300, 'zu wenige grüne Oliven');
  assert.ok(zaehle('reif', 'V') > 300, 'reife Oliven fehlen');
});

/* ---------- 5. Hinweisblasen in der Übersicht ---------- */

test('Zeichen: in der Übersicht nur Blasen zum Handeln, höchstens doppelt so groß', () => {
  assert.equal(istUebersicht(1, 2), true);
  assert.equal(istUebersicht(2, 3), true);
  assert.equal(istUebersicht(2, 2), false);
  assert.equal(istUebersicht(3, 3), false);
  for (const name of ['arbeiter', 'ware', 'lager']) {
    assert.equal(zeichenSichtbar(name, 1, 2), false, name + ' in der Übersicht');
    assert.equal(zeichenSichtbar(name, 2, 2), true, name + ' nah');
  }
  for (const name of ['ernten', 'saeen', 'auftrag', 'ausbau', 'pausiert']) assert.equal(zeichenSichtbar(name, 1, 2), true, name);
  assert.equal(zeichenSichtbar(null, 2, 2), false);
  for (const [zoom, dpr] of [[1, 1], [1, 2], [1, 3], [2, 3]]) assert.ok(blasenMassstab(zoom, dpr) <= 2, 'Zoom ' + zoom + ', Dichte ' + dpr);
});

/* ---------- 6. Grund in Teilen ---------- */

test('Grund: in vielen kleinen Schritten gemalt, am Ende genau dasselbe Bild wie in einem Zug', () => {
  const plan = naturPlan(1);
  const schritte = erzeugeGrundSchritte(plan, 2);
  let n = 0, r;
  while (!(r = schritte.next()).done) n++;
  assert.ok(n >= 60, 'nur ' + n + ' Schritte – das Bild hinge beim Wechsel der Jahreszeit');
  const ganz = erzeugeGrund(plan, 2);
  assert.ok(r.value.bild.d.length === ganz.bild.d.length && r.value.bild.d.every((v, i) => v === ganz.bild.d[i]), 'anderes Bild');
});

/* ---------- 7. Mehr Leben im großen Dorf ---------- */

test('Leben: im Dorf mit vielen Häusern bis zu 8 Hühner, zwei Katzen, 6 Vögel – zusammen höchstens 25', () => {
  const z = neuerZustand(11);
  z.forum.stufe = 3;
  z.zeit.takt = Math.round(0.3 * TAKTE_PRO_TAG);
  geaendert(z);
  const f = baufeld(z);
  let haeuser = 0;
  for (let y = f.y0; y + 2 < f.y1 && haeuser < 14; y += 4) for (let x = f.x0; x + 2 < f.x1 && haeuser < 14; x += 4) {
    let frei = true;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (!istFrei(z, x + i, y + j)) frei = false;
    if (frei) { erzeugeGebaeude(z, 'haus', x, y, 'aktiv'); geaendert(z); haeuser++; }
  }
  assert.ok(haeuser >= 12, 'nur ' + haeuser + ' Häuser');
  const sicht = { x0: 0, y0: 0, x1: 52 * 32, y1: 52 * 32 };
  let hoechstens = 0;
  for (let i = 0; i < 2400; i++) { aktualisiereLeben(z, 0.1, sicht); hoechstens = Math.max(hoechstens, lebenZahlen(z).gesamt); }
  const n = lebenZahlen(z);
  assert.ok(n.huehner >= 6 && n.huehner <= 8, 'Hühner: ' + n.huehner);
  assert.equal(n.katze, 2);
  assert.equal(n.hund, 2);
  assert.ok(n.voegel >= 4 && n.voegel <= 6, 'Vögel: ' + n.voegel);
  assert.ok(hoechstens <= 25, 'zu viel Leben: ' + hoechstens);
});

/* ---------- 8. Busch und Blumenbeet mit der Jahreszeit ---------- */

test('Deko: Busch und Blumenbeet wechseln mit der Jahreszeit (Herbstlaub, im Winter kahl und abgedeckt)', () => {
  const zu = jz => ({ zeit: { takt: jz * 6 * TAKTE_PRO_TAG + 600 } });
  for (const typ of ['busch', 'blumenbeet']) {
    const art = spriteArt(typ);
    assert.deepEqual([0, 1, 2, 3].map(jz => art.variante({ id: 1, typ }, zu(jz))), ['', '', 'herbst', 'winter'], typ);
    const bilder = ['', 'herbst', 'winter'].map(v => holeSprite(typ, 1, v).bild.pixel);
    for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
      let anders = 0;
      for (const [k, f] of bilder[a]) if (bilder[b].get(k) !== f) anders++;
      assert.ok(anders > 60, typ + ': Bilder ' + a + ' und ' + b + ' fast gleich');
    }
  }
  /* Im Winter keine Beeren und keine bunten Blüten mehr */
  const winterBusch = [...holeSprite('busch', 1, 'winter').bild.pixel.values()];
  assert.ok(!winterBusch.includes(PAL.m) && !winterBusch.includes(PAL.g), 'Winterbusch hat noch grünes Laub oder rote Beeren');
  const winterBeet = [...holeSprite('blumenbeet', 1, 'winter').bild.pixel.values()];
  for (const f of ['1', '3', '2', 'G']) assert.ok(!winterBeet.includes(PAL[f]), 'Winterbeet blüht noch (' + f + ')');
});
