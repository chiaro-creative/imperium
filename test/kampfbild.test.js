/* Kampfbild (KONZEPT 13.5): Siedlung in der Mitte, Gruppen an ihren Seiten, Verluste je Gruppe, Völker-Looks.
   Läuft ohne Browser: eine Leinwand-Attrappe ersetzt document.createElement('canvas'). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function neueLeinwand() {
  const l = { width: 0, height: 0 };
  let farbe = '#000';
  const c = {
    imageSmoothingEnabled: false, globalAlpha: 1,
    set fillStyle(f) { farbe = f; }, get fillStyle() { return farbe; },
    fillRect() {}, drawImage() {}, translate() {}, setTransform() {}, save() {}, restore() {}, scale() {}, clearRect() {},
    beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {}, fill() {}, stroke() {},
    getImageData: (x, y, b, h) => ({ data: new Uint8ClampedArray(Math.max(1, b * h) * 4) }),
    createImageData: (b, h) => ({ data: new Uint8ClampedArray(b * h * 4) }), putImageData() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { PAL } = await import('../src/grafik/palette.js');
await import('../src/grafik/sprites/gruppe-a.js');
await import('../src/grafik/sprites/gruppe-b.js');
await import('../src/grafik/sprites/gruppe-c.js');
await import('../src/grafik/sprites/gruppe-d.js');
const { VOELKER } = await import('../src/daten/voelker.js');
const { KREISE, VOLK_LOOK, lookVon, kreisBau, KREIS_BAU_ARTEN } = await import('../src/grafik/kampfvoelker.js');
const { feindRasterText, halbeBreite } = await import('../src/grafik/kampffiguren.js');
const ks = await import('../src/grafik/kampfszene.js');
const { neuerZustand } = await import('../src/kern/zustand.js');
const { text } = await import('../src/texte.js');

const SEITEN = ['n', 'o', 's', 'w'];

test('Völker-Looks: alle 20 Völker, nur Farben der Palette, Bauten ihres Kulturkreises', () => {
  assert.equal(VOELKER.length, 20);
  for (const v of VOELKER) {
    assert.ok(VOLK_LOOK[v.id], 'Look fehlt: ' + v.id);
    const look = lookVon(v.id);
    assert.ok(KREISE[look.kreis], v.id + ': unbekannter Kreis ' + look.kreis);
    for (const feld of ['dach', 'banner', 'kleid', ...(look.pferd ? ['pferd'] : [])]) for (const z of look[feld]) assert.ok(PAL[z], v.id + '.' + feld + ': ' + z + ' nicht in der Palette');
    assert.equal(look.bauten.length, 2, v.id);
    for (const art of look.bauten) if (art !== 'forum' && art !== 'zypressen') {
      assert.ok(KREIS_BAU_ARTEN.includes(art), v.id + ': ' + art);
      assert.ok(kreisBau(art, look), v.id + ': ' + art + ' zeichnet nichts');
    }
  }
  assert.equal(lookVon('gibtsnicht').id, 'standard');   // Rückfall ohne Absturz
  /* vier Beispiele sehen verschieden aus */
  const vier = ['etrusker', 'gallier', 'aegypter', 'skythen'].map(lookVon);
  assert.equal(new Set(vier.map(l => l.dach.join())).size, 4);
  assert.equal(new Set(vier.map(l => l.bauten.join())).size, 4);
});

test('Feinde tragen die Kleidfarbe ihres Volks; Sonderfiguren haben eine Breite', () => {
  const look = VOLK_LOOK.makedonen;
  for (const art of ['krieger', 'schuetze', 'phalanx']) {
    const r = feindRasterText(art, look).join('\n');
    assert.ok(r.includes(look.kleid[0]) || r.includes(look.kleid[1]), art);
  }
  for (const art of ['reiter', 'streitwagen', 'elefant', 'rammbock', 'katapult']) assert.ok(halbeBreite(art) >= 9, art);
});

test('Figuren je Gruppe: im Verhältnis, höchstens 30 zu Fuß, Belagerung höchstens 2', () => {
  const g = {
    vorhut: { trupps: { wache: 20 } }, haupt: { trupps: { wache: 30, bogenschuetze: 10, rammbock: 3, katapult: 1 } }, reserve: { trupps: { wache: 2 } }
  };
  const f = ks.figurenJeGruppe(g);
  const fuss = f.vorhut.wache + f.haupt.wache + f.haupt.bogenschuetze + f.reserve.wache;
  assert.ok(fuss <= 31, 'zu viele: ' + fuss);
  assert.equal(f.haupt.rammbock, 2);
  assert.equal(f.haupt.katapult, 1);
  assert.ok(f.reserve.wache >= 1);
  assert.ok(f.haupt.wache > f.vorhut.wache);
});

test('Verteidiger nach Merkmalen: Elefanten wenige, Streitwagen, Reiter, Phalanx, mehr Schützen bei Bogen', () => {
  const p = (merkmale, gegner = 40) => ks.verteidigerPlan({ merkmale, gegner }, ['w'], { w: 1 }).w;
  const ele = p(['elefanten']);
  const n = ele.besondere.filter(b => b === 'elefant').length;
  assert.ok(n >= 1 && n <= 2);
  assert.ok(p(['streitwagen']).besondere.includes('streitwagen'));
  assert.ok(p(['reiter']).besondere.includes('reiter'));
  assert.equal(p(['phalanx']).fuss, 'phalanx');
  assert.ok(p(['bogen']).schuetzen > p([]).schuetzen);
  /* zwei Fronten: die Stärke wird nach Gewicht geteilt */
  const zwei = ks.verteidigerPlan({ merkmale: [], gegner: 40 }, ['n', 'w'], { n: 1, w: 3 });
  const summe = f => zwei[f].nah + zwei[f].schuetzen + zwei[f].besondere.length;
  assert.ok(summe('w') > summe('n'));
});

test('Front-Raster: jede Seite führt von draußen auf ihr Tor zu', () => {
  const mitte = ks.SZENE.mitte * 32 + 16;
  for (const f of SEITEN) {
    const nah = ks.welt(f, 9 * 32 - 16, 5 * 32 + 21), weit = ks.welt(f, 9 * 32 - 6 * 32, 5 * 32 + 21);
    const d = p => Math.hypot(p[0] - mitte, p[1] - mitte);
    assert.ok(d(weit) > d(nah) + 5 * 32, f + ': weiter draußen ist weiter weg');
  }
  assert.ok(ks.welt('n', 0, 5 * 32 + 21)[1] < mitte);
  assert.ok(ks.welt('s', 0, 5 * 32 + 21)[1] > mitte);
  assert.ok(ks.welt('w', 0, 5 * 32 + 21)[0] < mitte);
  assert.ok(ks.welt('o', 0, 5 * 32 + 21)[0] > mitte);
});

test('Alte Form (Heer + Reserve) steht an der zugewandten Seite', () => {
  const g = ks.gruppenAusLage({ vorhut: { wache: 5 }, reserve: { wache: 2 }, formation: 'keil', zugewandt: 's' });
  assert.deepEqual(Object.keys(g), ['haupt', 'reserve']);
  assert.equal(g.haupt.seite, 's');
  assert.equal(g.reserve.seite, 's');
});

function szeneMitGruppen() {
  const lage = {
    volk: 'gallier', merkmale: ['mauern'], gegner: 30, zugewandt: 'w',
    gruppen: {
      vorhut: { trupps: { wache: 4 }, formation: 'keil', seite: 'n' },
      haupt: { trupps: { wache: 6, bogenschuetze: 2, rammbock: 1 }, formation: 'linie', seite: 'w' },
      reserve: { trupps: { wache: 3 }, formation: 'linie', seite: 'w' }
    }
  };
  return ks.neueSzene(neuerZustand(3), lage, 5);
}

test('Szene mit drei Gruppen: zwei Fronten, Mauer aus Stein, vier Tore, Verteidiger an beiden', () => {
  const S = szeneMitGruppen();
  assert.deepEqual([...S.fronten].sort(), ['n', 'w']);
  assert.ok(S.stein);
  for (const f of SEITEN) assert.equal(S.tore[f].typ, 'tor');
  const feinde = f => S.einheiten.filter(u => u.seite === 'g' && u.front === f).length;
  assert.ok(feinde('n') > 0 && feinde('w') > 0);
  assert.equal(S.einheiten.filter(u => u.gruppe === 'vorhut').every(u => u.front === 'n'), true);
  assert.equal(S.einheiten.filter(u => u.gruppe === 'reserve').every(u => u.reserve), true);
  assert.equal(S.gruppen.haupt.figuren, S.einheiten.filter(u => u.gruppe === 'haupt').length);
});

test('Verluste je Gruppe: genau so viele Figuren fallen, wie das Soll sagt (Belagerung zuletzt)', () => {
  const S = szeneMitGruppen();
  ks.szeneStart(S);
  for (let i = 0; i < 200; i++) ks.szeneSchritt(S, 0.05);
  const soll = { vorhut: 2, haupt: S.gruppen.haupt.figuren - 3, reserve: S.gruppen.reserve.figuren };
  ks.szeneSoll(S, soll, 10);
  for (let i = 0; i < 600; i++) ks.szeneSchritt(S, 0.05);
  const stehen = n => S.einheiten.filter(u => u.gruppe === n && u.stand !== 'weg' && u.stand !== 'faellt').length;
  assert.equal(stehen('vorhut'), 2);
  assert.equal(stehen('haupt'), soll.haupt);
  assert.equal(stehen('reserve'), soll.reserve);
  assert.ok(S.einheiten.some(u => u.gruppe === 'haupt' && u.einheit === 'rammbock' && u.stand !== 'weg'), 'der Rammbock fällt zuletzt');
  const st = ks.szeneStand(S);
  assert.equal(st.gruppen.vorhut.stehen, 2);
});

test('Ereignisse sagen, an welcher Seite sie spielen; Rammbock bricht das Tor', () => {
  const S = szeneMitGruppen();
  ks.szeneStart(S);
  assert.equal(ks.szeneEreignis(S, 'rammbock-tor'), 'w');
  for (let i = 0; i < 400 && !S.offen.w; i++) ks.szeneSchritt(S, 0.05);
  assert.ok(S.offen.w, 'das Tor im Westen ist offen');
  assert.ok(S.marken.some(m => m.art === 'splitter'));
  assert.equal(ks.szeneEreignis(S, 'vorhut-aufgerieben'), 'n');
  assert.equal(ks.szeneEreignis(S, 'zwei-fronten'), null);
});

test('Kamera: Sprung zur Front, Ziehen verschiebt, nichts springt von selbst', () => {
  const S = szeneMitGruppen();
  ks.szeneSpringe(S, 'vorhut');
  for (let i = 0; i < 100; i++) ks.szeneSchritt(S, 0.05);
  const n = { x: S.kamera.x, y: S.kamera.y };
  assert.ok(n.y < ks.SZENE.ring[0] * 32, 'die Vorhut-Front liegt im Norden');
  ks.szeneZiehe(S, 40, 0);
  for (let i = 0; i < 100; i++) ks.szeneSchritt(S, 0.05);
  assert.equal(Math.round(S.kamera.x), Math.round(n.x + 40));
  ks.szeneEreignis(S, 'rammbock-tor');                   // passiert im Westen: die Kamera bleibt
  for (let i = 0; i < 100; i++) ks.szeneSchritt(S, 0.05);
  assert.equal(Math.round(S.kamera.x), Math.round(n.x + 40));
});

test('Texte des Kampfbilds sind da, neue Dateien stehen im Service-Worker', () => {
  for (const k of ['kampfbild.gruppe-zeile', 'kampfbild.zur-vorhut', 'kampfbild.zum-haupt', 'kampfbild.anderswo', 'kampfbild.ort.n', 'kampfbild.je-gruppe', 'kampfbild.leute']) {
    assert.notEqual(text(k), k, 'Text fehlt: ' + k);
  }
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const d of ['src/grafik/kampfszene.js', 'src/grafik/kampffiguren.js', 'src/grafik/kampfvoelker.js', 'src/ui/kampfbild.css', 'src/texte/kampfbild.js']) assert.ok(sw.includes("'" + d + "'"), d);
});
