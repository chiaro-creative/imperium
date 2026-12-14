/* Tests der Gruppe Sprites C: die zehn Handwerksbetriebe.
   Ohne Browser kann man kein Bild ansehen. Darum zeichnen die Sprites hier auf eine Zähl-Leinwand, die nur
   mitschreibt: Wird ohne Fehler gezeichnet? Nur Farben der Palette? Bleibt jedes Pixel im Bild?
   Dazu: Bewegung, Rauch und Glut gibt es nur, wenn der Betrieb wirklich läuft. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

/* ---------- Zähl-Leinwand statt Browser ---------- */
function neueLeinwand() {
  const l = { width: 0, height: 0, rechtecke: 0, aussen: [], fremdeFarben: new Set(), dx: 0, dy: 0 };
  const c = {
    _f: '#000', imageSmoothingEnabled: false, globalAlpha: 1,
    set fillStyle(f) { this._f = f; }, get fillStyle() { return this._f; },
    fillRect(x, y, b, h) {
      l.rechtecke++;
      if (!ERLAUBT.has(this._f)) l.fremdeFarben.add(this._f);
      const ax = x + l.dx, ay = y + l.dy;
      if (b > 0 && h > 0 && (ax < 0 || ay < 0 || ax + b > l.width || ay + h > l.height)) l.aussen.push([x, y, b, h].join(','));
      if (x !== Math.floor(x) || y !== Math.floor(y)) l.aussen.push('krumm ' + [x, y].join(','));
    },
    drawImage() { l.rechtecke++; },
    translate(x, y) { l.dx += x; l.dy += y; },
    save() {}, restore() {}, scale() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
const ERLAUBT = new Set(Object.values(PAL));
const { holeSprite, spriteArt, istRegistriert } = await import('../src/grafik/sprites/register.js');
await import('../src/grafik/sprites/gruppe-c.js');
const { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } = await import('../src/kern/zustand.js');
const { betriebZustand } = await import('../src/dorf/produktion.js');
const { istFrei, baufeld } = await import('../src/kern/raster.js');

const TYPEN = ['muehle', 'baeckerei', 'saegewerk', 'steinmetz', 'ziegelei', 'kelterei', 'oelpresse', 'schmelze', 'schmied', 'bogner'];

function pruefeBild(typ, variante) {
  const fehler = [];
  const alt = console.error;
  console.error = (...a) => fehler.push(a.map(String).join(' '));
  let bild;
  try { bild = holeSprite(typ, 1, variante).bild; } finally { console.error = alt; }
  const name = typ + ' „' + variante + '“';
  assert.deepEqual(fehler, [], name + ': Fehler beim Zeichnen');
  assert.ok(bild.rechtecke >= 300, name + ': zu wenig gezeichnet (' + bild.rechtecke + ') – fein aufgelöst soll es sein');
  assert.deepEqual(bild.aussen.slice(0, 5), [], name + ': zeichnet über den Bildrand oder auf halbe Pixel');
  assert.deepEqual([...bild.fremdeFarben], [], name + ': Farben außerhalb der Palette');
  return bild;
}

/** Ein Dorf mit einem Betrieb des Typs; mit arbeiter = true sitzt ein Einwohner darin und das Lager ist voll. */
function dorfMit(typ, arbeiter) {
  const z = neuerZustand(5);
  z.forum.stufe = 3;
  z.einwohner = [];
  geaendert(z);
  for (const ware of ['holz', 'stein', 'weizen', 'mehl', 'ton', 'trauben', 'oliven', 'eisenerz', 'eisen']) z.lager[ware] = 20;
  const f = baufeld(z);                                  // freien Platz suchen (Forum und Lager bleiben stehen)
  let x = f.x0, y = f.y0;
  suche: for (y = f.y0; y < f.y1; y++) for (x = f.x0; x < f.x1; x++) {
    if (istFrei(z, x, y) && istFrei(z, x + 1, y) && istFrei(z, x, y + 1) && istFrei(z, x + 1, y + 1)) break suche;
  }
  const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
  if (arbeiter) {
    const e = erzeugeEinwohner(z, x * 32, (y + 3) * 32);
    e.rolle = 'arbeiter'; e.arbeit = g.id;
    g.arbeiter = [e.id];
  }
  z.zeit.takt = 600;                                     // vormittags
  geaendert(z);
  return { z, g };
}

/** Zählt, was eine Animation zeichnet, und merkt, ob sie im erlaubten Bereich bleibt (Rauch darf höher steigen). */
function zaehleAnimation(typ, g, z, t) {
  const l = neueLeinwand();
  const art = spriteArt(typ);
  l.width = 64 + 2 * art.rand; l.height = 64 + art.hoehe + art.rand + 40;
  const c = l.getContext();
  c.translate(art.rand, art.hoehe + 40);
  art.animation?.(c, g, t, z);
  return l;
}

test('alle zehn Betriebe der Gruppe C sind angemeldet', () => {
  for (const typ of TYPEN) assert.ok(istRegistriert(typ), typ + ' fehlt');
});

test('jeder Betrieb zeichnet ruhend und laufend sauber: genug Einzelheiten, nur Palette, nichts abgeschnitten', () => {
  for (const typ of TYPEN) {
    pruefeBild(typ, '');
    if (spriteArt(typ).variante) pruefeBild(typ, 'an');
  }
});

test('die zehn Bilder sind verschieden (nicht zehnmal dasselbe Haus)', () => {
  const mengen = new Set(TYPEN.map(typ => holeSprite(typ, 1, '').bild.rechtecke));
  assert.equal(mengen.size, TYPEN.length);
});

test('Höhe und Rand bleiben im Rahmen der Bauregeln', () => {
  for (const typ of TYPEN) {
    const art = spriteArt(typ);
    assert.ok(art.hoehe >= 8 && art.hoehe <= 24, typ + ': hoehe ' + art.hoehe);
    assert.ok(art.rand >= 6 && art.rand <= 8, typ + ': rand ' + art.rand);
  }
});

test('ohne Arbeiter steht der Betrieb still: feste Variante, keine Bewegung, kein Feuerlicht', () => {
  for (const typ of TYPEN) {
    const { z, g } = dorfMit(typ, false);
    assert.equal(betriebZustand(z, g).laeuft, false);
    const art = spriteArt(typ);
    if (art.variante && typ !== 'bogner') assert.equal(art.variante(g, z), '', typ);
    for (const t of [0, 1.7, 5.3]) {
      const l = zaehleAnimation(typ, g, z, t);
      if (typ === 'bogner') assert.ok(l.rechtecke > 0 && l.rechtecke < 40, 'Bogner: nur der Wimpel weht');
      else assert.equal(l.rechtecke, 0, typ + ': bewegt sich, obwohl der Betrieb steht');
    }
  }
});

test('mit Arbeiter und Zutaten läuft der Betrieb: Bewegung im erlaubten Bereich, wenige Pixel je Bild', () => {
  for (const typ of TYPEN) {
    const { z, g } = dorfMit(typ, true);
    assert.equal(betriebZustand(z, g).laeuft, true, typ + ' sollte laufen');
    const art = spriteArt(typ);
    if (art.variante) assert.equal(art.variante(g, z), 'an', typ);
    let summe = 0;
    for (let t = 0; t < 12; t += 0.37) {
      const l = zaehleAnimation(typ, g, z, t);
      assert.deepEqual(l.aussen.slice(0, 3), [], typ + ': Bewegung außerhalb des Bildes bei t=' + t);
      assert.deepEqual([...l.fremdeFarben], [], typ + ': Farben außerhalb der Palette');
      assert.ok(l.rechtecke < 400, typ + ': zu viel je Bild (' + l.rechtecke + ')');
      summe += l.rechtecke;
    }
    assert.ok(summe > 0, typ + ': bewegt sich nicht, obwohl der Betrieb läuft');
  }
});

test('Lichter für die Nacht: Öfen leuchten nur im Betrieb, alle Angaben sind Zahlen im Bild', () => {
  for (const typ of TYPEN) {
    for (const arbeiter of [false, true]) {
      const { z, g } = dorfMit(typ, arbeiter);
      const art = spriteArt(typ);
      const lichter = typeof art.licht === 'function' ? art.licht(g, z) : art.licht || [];
      assert.ok(Array.isArray(lichter), typ);
      for (const li of lichter) {
        for (const k of ['x', 'y', 'r']) assert.ok(Number.isFinite(li[k]), typ + ': licht.' + k);
        assert.ok(li.x >= -8 && li.x <= 72 && li.y >= -art.hoehe && li.y <= 72 && li.r > 0 && li.r <= 16, typ + ': Licht außerhalb');
      }
    }
  }
  for (const typ of ['baeckerei', 'ziegelei', 'schmelze', 'schmied']) {
    const aus = dorfMit(typ, false), an = dorfMit(typ, true);
    const zahl = (d) => spriteArt(typ).licht(d.g, d.z).length;
    assert.ok(zahl(an) > zahl(aus), typ + ': das Feuer muss im Betrieb leuchten');
  }
});
