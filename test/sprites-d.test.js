/* Tests der Gruppe Sprites D: Mauern, Tor, Turm, Graben, Deko, Baustelle.
   Ohne Browser kann man kein Bild ansehen. Darum zeichnen die Sprites hier auf eine Zähl-Leinwand, die nur
   mitschreibt: Wird ohne Fehler gezeichnet? Bleibt jedes Pixel im Bild (sonst würde es abgeschnitten)?
   Dazu die Regeln, nach denen Mauerstücke ihre Form wählen. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

/* ---------- Zähl-Leinwand statt Browser ---------- */
const letzte = { leinwand: null };
function neueLeinwand() {
  const l = { width: 0, height: 0, rechtecke: 0, aussen: [], dx: 0, dy: 0 };
  const merke = (x, y, b, h, was) => {
    l.rechtecke++;
    const ax = x + l.dx, ay = y + l.dy;
    if (b > 0 && h > 0 && (ax < 0 || ay < 0 || ax + b > l.width || ay + h > l.height)) l.aussen.push(was + ' ' + [x, y, b, h].join(','));
  };
  const c = {
    fillStyle: '#000', imageSmoothingEnabled: false, globalAlpha: 1, font: '', textAlign: '',
    fillRect: (x, y, b, h) => merke(x, y, b, h, 'fillRect'),
    clearRect: (x, y, b, h) => merke(x, y, b, h, 'clearRect'),
    drawImage() { l.rechtecke++; },
    translate(x, y) { l.dx += x; l.dy += y; },
    save() {}, restore() {}, scale() {}, fillText() {}
  };
  l.getContext = () => c;
  letzte.leinwand = l;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { holeSprite, holeSpriteFuer, spriteArt, istRegistriert, vergissSprites } = await import('../src/grafik/sprites/register.js');
await import('../src/grafik/sprites/gruppe-d.js');
const { GEBAEUDE } = await import('../src/daten/gebaeude.js');
const { neuerZustand, erzeugeGebaeude, geaendert } = await import('../src/kern/zustand.js');
const { TAKTE_PRO_TAG } = await import('../src/kern/zeit.js');

const TYPEN = ['palisade', 'steinmauer', 'tor', 'wachturm', 'graben', 'zypresse', 'busch', 'blumenbeet', 'bank', 'brunnen', 'baustelle'];
const MASKEN = Array.from({ length: 16 }, (_, i) => String(i));

/* Zeichnet ein Sprite und prüft: kein Fehler (sonst käme der Platzhalter), genug gezeichnet, nichts außerhalb. */
function pruefeBild(typ, variante, b, t) {
  const fehler = [];
  const alt = console.error;
  console.error = (...a) => fehler.push(a.map(String).join(' '));
  let bild;
  try { bild = holeSprite(typ, 1, variante, b, t).bild; } finally { console.error = alt; }
  const name = typ + ' „' + variante + '“' + (b ? ' ' + b + '×' + t : '');
  assert.deepEqual(fehler, [], name + ': Fehler beim Zeichnen');
  assert.ok(bild.rechtecke >= 20, name + ': fast nichts gezeichnet (' + bild.rechtecke + ')');
  assert.deepEqual(bild.aussen.slice(0, 5), [], name + ': zeichnet über den Bildrand (würde abgeschnitten)');
  return bild;
}

function leeresDorf() {
  const z = neuerZustand(3);
  z.gebaeude = []; z.einwohner = []; z.wege = {};
  z.forum.stufe = 3;
  geaendert(z);
  return z;
}
const variante = (z, g) => spriteArt(g.typ).variante(g, z);

test('alle elf Typen der Gruppe D sind angemeldet', () => {
  for (const typ of TYPEN) assert.ok(istRegistriert(typ), typ + ' fehlt');
});

test('Steinmauer und Palisade: alle 16 Nachbar-Formen, das Einzelstück und die Sonderformen zeichnen sauber', () => {
  for (const typ of ['steinmauer', 'palisade']) {
    for (const v of ['', ...MASKEN, 'k0', 'k1', '10b2', '10b8', '5b1', '15b15', '2t2', '8t8', '10t10', '14b4t8', 'k1b4']) pruefeBild(typ, v);
  }
});

test('verschiedene Nachbarn geben verschiedene Bilder', () => {
  for (const typ of ['steinmauer', 'palisade', 'graben']) {
    const mengen = new Set(MASKEN.map(v => holeSprite(typ, 1, v).bild.rechtecke));
    assert.ok(mengen.size >= 8, typ + ': nur ' + mengen.size + ' verschiedene Bilder für 16 Masken');
  }
});

test('Tor, Graben, Turm und Deko zeichnen sauber', () => {
  for (const v of ['', 'hh', 'hhL', 'hhR', 'hhLR', 'hs', 'hsL', 'hsR', 'hsLR', 'vh0', 'vh1', 'vs0', 'vs1']) pruefeBild('tor', v);
  for (const v of ['', ...MASKEN]) pruefeBild('graben', v);
  for (const typ of ['wachturm', 'zypresse', 'busch', 'blumenbeet', 'bank', 'brunnen']) pruefeBild(typ, '');
});

test('Baustelle: jede Größe von 1×1 bis 4×4 in allen vier Bildern', () => {
  for (let b = 1; b <= 4; b++) for (let t = 1; t <= 4; t++) {
    const mengen = ['0', '1', '2', 'flach'].map(v => pruefeBild('baustelle', v, b, t).rechtecke);
    assert.equal(new Set(mengen).size, 4, 'Baustelle ' + b + '×' + t + ': die vier Bilder müssen sich unterscheiden');
  }
  pruefeBild('baustelle', '', 2, 2);
});

test('die Maße passen zum Vertrag: Mauer etwa 40 hoch, Turm deutlich höher, Flaches bleibt flach', () => {
  assert.ok(spriteArt('steinmauer').hoehe >= 8 && spriteArt('steinmauer').hoehe <= 48);
  assert.ok(spriteArt('wachturm').hoehe >= 70);
  for (const typ of ['graben', 'blumenbeet']) {
    assert.ok(GEBAEUDE[typ].flach, typ + ' ist in den Daten flach');
    assert.ok(spriteArt(typ).hoehe <= 4, typ + ' ragt nicht auf');
  }
});

test('Mauerstücke wählen ihre Form nach den Nachbarn', () => {
  const z = leeresDorf();
  const links = erzeugeGebaeude(z, 'steinmauer', 20, 20);
  const mitte = erzeugeGebaeude(z, 'steinmauer', 21, 20);
  const rechts = erzeugeGebaeude(z, 'palisade', 22, 20);
  const unten = erzeugeGebaeude(z, 'steinmauer', 21, 21);
  const allein = erzeugeGebaeude(z, 'palisade', 30, 30);
  assert.equal(variante(z, links), '2');
  assert.equal(variante(z, mitte), '14', 'rechts 2 + unten 4 + links 8; Palisade zählt als Nachbar');
  assert.equal(variante(z, rechts), '8');
  assert.equal(variante(z, unten), '1');
  assert.equal(variante(z, allein), '0');
  /* Häuser und Gräben zählen nicht */
  erzeugeGebaeude(z, 'graben', 30, 31);
  erzeugeGebaeude(z, 'bank', 31, 30);
  assert.equal(variante(z, allein), '0');
});

test('Nachbarn im Bau zählen mit, der Arm endet aber an der Kachelgrenze', () => {
  const z = leeresDorf();
  const fertig = erzeugeGebaeude(z, 'steinmauer', 20, 20);
  const neu = erzeugeGebaeude(z, 'steinmauer', 21, 20, 'bau');
  erzeugeGebaeude(z, 'steinmauer', 19, 20);
  assert.equal(variante(z, fertig), '10b2');
  assert.equal(holeSpriteFuer(neu, z), holeSprite('baustelle', 1, '0', 1, 1, 'steinmauer'), 'das Stück im Bau zeigt die Baustelle (info.fuer nennt den Typ)');
  neu.status = 'aktiv'; neu.rest = 0; geaendert(z);
  assert.equal(variante(z, fertig), '10');
});

test('am Wachturm reicht die Mauer bis an die Turmwand', () => {
  const z = leeresDorf();
  erzeugeGebaeude(z, 'wachturm', 20, 20);
  const links = erzeugeGebaeude(z, 'steinmauer', 19, 21);
  const rechts = erzeugeGebaeude(z, 'palisade', 22, 21);
  const drunter = erzeugeGebaeude(z, 'steinmauer', 20, 22);
  assert.equal(variante(z, links), '2t2');
  assert.equal(variante(z, rechts), '8t8');
  assert.equal(variante(z, drunter), '1');
});

test('das Tor richtet sich nach der Mauer und nimmt deren Baustoff', () => {
  const z = leeresDorf();
  const frei = erzeugeGebaeude(z, 'tor', 10, 10);
  assert.equal(variante(z, frei), 'hh');

  const quer = erzeugeGebaeude(z, 'tor', 20, 20);
  erzeugeGebaeude(z, 'palisade', 19, 20);
  erzeugeGebaeude(z, 'palisade', 21, 20);
  assert.equal(variante(z, quer), 'hhLR');

  const steinQuer = erzeugeGebaeude(z, 'tor', 20, 25);
  erzeugeGebaeude(z, 'steinmauer', 19, 25);
  assert.equal(variante(z, steinQuer), 'hsL');

  /* senkrechte Steinmauer mit Tor: das Stück darunter beginnt kurz mit einem Torpfeiler */
  const oben = erzeugeGebaeude(z, 'steinmauer', 30, 20);
  const hoch = erzeugeGebaeude(z, 'tor', 30, 21);
  const unten = erzeugeGebaeude(z, 'steinmauer', 30, 22);
  const ganzUnten = erzeugeGebaeude(z, 'steinmauer', 30, 23);
  assert.equal(variante(z, hoch), 'vs1');
  assert.equal(variante(z, oben), '4');
  assert.equal(variante(z, unten), 'k1');
  assert.equal(variante(z, ganzUnten), '1');
  /* geht vom Stück unter dem Tor auch ein Arm zur Seite, bleibt es ein normales Stück ohne Arm nach oben */
  erzeugeGebaeude(z, 'steinmauer', 31, 22);
  assert.equal(variante(z, unten), '6');

  const holzHoch = erzeugeGebaeude(z, 'tor', 40, 21);
  erzeugeGebaeude(z, 'palisade', 40, 20);
  assert.equal(variante(z, holzHoch), 'vh0');
});

test('Gräben verbinden sich nur mit Gräben', () => {
  const z = leeresDorf();
  const a = erzeugeGebaeude(z, 'graben', 20, 20);
  erzeugeGebaeude(z, 'graben', 21, 20);
  erzeugeGebaeude(z, 'graben', 20, 21);
  erzeugeGebaeude(z, 'steinmauer', 19, 20);
  erzeugeGebaeude(z, 'palisade', 20, 19);
  assert.equal(variante(z, a), '6');
});

test('jede Form, die im Spiel vorkommen kann, lässt sich zeichnen', () => {
  /* dichtes Durcheinander aus allen Mauer-Typen, fertig und im Bau: jede dabei gewählte Variante muss ein Bild geben */
  const z = leeresDorf();
  const typen = ['steinmauer', 'palisade', 'tor', 'steinmauer', 'palisade'];
  let n = 0;
  for (let y = 12; y < 40; y++) for (let x = 12; x < 40; x++) {
    n = (n * 1103515245 + 12345) >>> 0;
    const wurf = (n >>> 16) % 10;
    if (wurf < 5) erzeugeGebaeude(z, typen[wurf], x, y, (n >>> 8) % 7 === 0 ? 'bau' : 'aktiv');
  }
  erzeugeGebaeude(z, 'wachturm', 8, 8);
  erzeugeGebaeude(z, 'steinmauer', 7, 9); erzeugeGebaeude(z, 'palisade', 10, 8);
  const gesehen = new Set();
  for (const g of z.gebaeude) {
    if (g.status !== 'aktiv' || g.typ === 'wachturm') continue;
    const v = variante(z, g);
    if (gesehen.has(g.typ + v)) continue;
    gesehen.add(g.typ + v);
    pruefeBild(g.typ, v);
  }
  assert.ok(gesehen.size > 40, 'zu wenig Formen geprüft: ' + gesehen.size);
});

test('Bewegung (Banner, Fackel, Wasser, Laub) zeichnet ohne Fehler und nur wenig', () => {
  const z = leeresDorf();
  const nacht = leeresDorf();
  nacht.zeit.takt = Math.round(TAKTE_PRO_TAG * 0.9);
  for (const typ of ['wachturm', 'brunnen', 'zypresse', 'busch']) {
    const art = spriteArt(typ);
    assert.equal(typeof art.animation, 'function', typ + ' bewegt sich');
    for (const zustand of [z, nacht]) for (let t = 0; t < 12; t += 0.37) {
      const l = neueLeinwand();
      l.width = 9999; l.height = 9999; l.dx = 5000; l.dy = 5000;
      art.animation(l.getContext(), { id: 7, typ, x: 20, y: 20 }, t, zustand);
      assert.ok(l.rechtecke <= 60, typ + ': ' + l.rechtecke + ' Rechtecke je Bild sind zu viel');
    }
  }
  /* Fackeln brennen nur, wenn es dunkel wird */
  const zaehle = zustand => { const l = neueLeinwand(); l.width = l.height = 9999; spriteArt('wachturm').animation(l.getContext(), { id: 1 }, 1, zustand); return l.rechtecke; };
  const mittag = leeresDorf(); mittag.zeit.takt = Math.round(TAKTE_PRO_TAG * 0.3);
  assert.ok(zaehle(nacht) > zaehle(mittag), 'nachts kommen die Flammen dazu');
  assert.ok(spriteArt('wachturm').licht.length >= 1, 'der Turm meldet Licht für die Nacht');
});

test('Mauern, Gräben und Deko bewegen sich nicht (lange Züge sollen nichts kosten)', () => {
  for (const typ of ['steinmauer', 'palisade', 'graben', 'tor', 'baustelle']) assert.equal(spriteArt(typ).animation, undefined, typ);
  vergissSprites();
});
