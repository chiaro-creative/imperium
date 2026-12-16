/* Kampfbild (KONZEPT 13.5 und 15.3): die Stadt auf dem Raster, Gruppen an ihren Seiten, Verluste je Gruppe, Völker-Looks.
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
const { festerZufall } = await import('../src/kern/zufall.js');
const { stadtVon } = await import('../src/welt/stadt.js');
const { neuerSturm, stadtSchritt, stadtZuEnde } = await import('../src/welt/stadtgefecht.js');
const { wegZumSitz, sektorVon } = await import('../src/welt/stadtkampf.js');
const { sendeReserve, zieheZurueck } = await import('../src/welt/kampf.js');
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

/* Ein Sturm auf dem Raster, so wie welt.js ihn baut. gruppen = { name: { trupps, formation, seite, wert } } */
function sturm({ volk = 'gallier', merkmale = ['mauern'], gegner = 30, seiten = {}, gruppen, saat = 5, zweiFronten = false } = {}) {
  const G = neuerSturm({ rnd: festerZufall(saat), stadt: stadtVon({ saat: 3, volk, merkmale, seiten }), gegner, merkmale, zweiFronten, gruppen });
  G.lage = { volk, name: volk, merkmale, gegner, gruppen };
  return G;
}
const DREI = () => ({
  vorhut: { trupps: { wache: 4 }, formation: 'keil', seite: 'n', wert: 8 },
  haupt: { trupps: { wache: 6, bogenschuetze: 2, rammbock: 1 }, formation: 'linie', seite: 'w', wert: 22 },
  reserve: { trupps: { wache: 3 }, formation: 'linie', seite: 'w', wert: 6 }
});
/* Rechnung und Bild zusammen weiter, wie ui/kampfschirm.js es tut */
function weiter(G, S, sekunden) {
  for (let t = 0; t < sekunden; t += 0.2) {
    const geht = stadtSchritt(G); ks.szeneTakt(S);
    for (let i = 0; i < 4; i++) ks.szeneSchritt(S, 0.05, (i + 1) / 4);
    if (!geht || G.fertig) return;
  }
}

test('Figuren je Trupp: im Verhältnis zu den Leuten, höchstens drei, Belagerungsgerät eine', () => {
  const G = sturm({ gruppen: { haupt: { trupps: { wache: 60, bogenschuetze: 20, rammbock: 2, katapult: 1 }, formation: 'linie', seite: 'w', wert: 200 } } });
  const S = ks.neueSzene(neuerZustand(3), G), je = id => S.figuren.filter(f => f.einheit === id).length;
  assert.equal(je('rammbock'), 2);
  assert.equal(je('katapult'), 1);
  assert.ok(je('wache') > je('bogenschuetze') * 2, 'im Verhältnis');
  const fuss = je('wache') + je('bogenschuetze');
  assert.ok(fuss >= 30 && fuss <= 75, 'nicht zu viele: ' + fuss);
  for (const [, liste] of S.jeTrupp) assert.ok(liste.length <= 3);
  /* eine kleine Armee: jeder Mann eine Figur */
  const K = ks.neueSzene(neuerZustand(3), sturm({ gruppen: DREI() }));
  assert.equal(K.figuren.filter(f => f.gruppe === 'haupt' && f.einheit === 'wache').length, 6);
});

test('Verteidiger nach Merkmalen: Elefanten wenige, Streitwagen, Reiter, Phalanx, mehr Schützen bei Bogen', () => {
  const p = merkmale => {
    const zahl = {}, S = ks.neueSzene(neuerZustand(3), sturm({ merkmale, gegner: 40, gruppen: DREI() }));
    for (const f of S.figuren) if (f.u.seite === 'v') zahl[f.einheit] = (zahl[f.einheit] || 0) + 1;
    return zahl;
  };
  const ele = p(['elefanten']).elefant;
  assert.ok(ele >= 1 && ele <= 4, 'Elefanten: ' + ele);
  assert.ok(p(['streitwagen']).streitwagen > 0);
  assert.ok(p(['reiter']).reiter > 0);
  assert.ok(p(['phalanx']).phalanx > 0 && !p([]).phalanx);
  assert.ok(p(['bogen']).schuetze > p([]).schuetze);
  /* an der starken Seite stehen mehr Wachen als an der schwachen */
  const G = sturm({ gegner: 40, seiten: { n: 0.8, w: 1.2, o: 1, s: 1 }, gruppen: DREI() }), kraft = f => G.feld.trupps.filter(u => u.gruppe === f).reduce((s, u) => s + u.kraft, 0);
  assert.ok(kraft('w') > kraft('n'));
});

test('Jede Seite führt von draußen auf ihre eigene Mauer zu', () => {
  for (const f of SEITEN) {
    const G = sturm({ gruppen: { haupt: { trupps: { wache: 8 }, formation: 'linie', seite: f, wert: 20 } } }), F = G.feld;
    const mitte = F.sitz.x + 2, u = F.trupps.find(t => t.seite === 'a');
    assert.equal(sektorVon(Math.floor(u.x), Math.floor(u.y)), f, f + ': sie stehen vor ihrer Seite');
    const weg = wegZumSitz(F, u.x, u.y, f), wand = weg.find(k => k.bau);
    assert.equal(sektorVon(wand.x, wand.y), f, f + ': sie treffen auf die Mauer dieser Seite');
    assert.ok(Math.hypot(u.x - mitte, u.y - mitte) > Math.hypot(wand.x - mitte, wand.y - mitte) + 5, f + ': weiter draußen ist weiter weg');
  }
});

test('Die Figuren stehen, wo die Rechnung sie hinstellt; das Bild ändert an ihr nichts', () => {
  const A = sturm({ gruppen: DREI() }), B = sturm({ gruppen: DREI() }), S = ks.neueSzene(neuerZustand(3), A);
  ks.szeneStart(S);
  weiter(A, S, 8);
  for (const f of S.figuren) if (f.stand === 'lebt') assert.ok(Math.hypot(f.x - f.u.x * 32, f.y - f.u.y * 32) < 40, 'höchstens gut eine Kachel daneben');
  weiter(A, S, 200);
  stadtZuEnde(B);
  assert.deepEqual(A.verlauf, B.verlauf, 'mit und ohne Bild derselbe Kampf');
});

test('Szene mit drei Gruppen: zwei Fronten, Mauer aus Stein, vier Tore, Verteidiger an beiden', () => {
  const G = sturm({ gruppen: DREI() }), S = ks.neueSzene(neuerZustand(3), G);
  assert.equal(S.z.gebaeude.filter(g => g.typ === 'tor').length, 4);
  assert.ok(S.z.gebaeude.filter(g => g.typ === 'steinmauer').length > 40);
  for (const f of ['n', 'w']) assert.ok(S.figuren.some(q => q.u.seite === 'v' && sektorVon(Math.floor(q.u.x), Math.floor(q.u.y)) === f), 'Verteidiger im ' + f);
  for (const q of S.figuren) if (q.gruppe === 'vorhut') assert.equal(sektorVon(Math.floor(q.u.x), Math.floor(q.u.y)), 'n');
  /* die Reserve kommt erst, wenn man sie ruft */
  assert.ok(!S.figuren.some(q => q.gruppe === 'reserve'));
  ks.szeneStart(S);
  assert.ok(sendeReserve(G));
  weiter(G, S, 0.4);
  assert.equal(S.figuren.filter(q => q.gruppe === 'reserve').length, 3);
});

test('Verluste je Gruppe: genau so viele Figuren fallen, wie die Rechnung Trupps verliert', () => {
  const G = sturm({ gegner: 60, gruppen: DREI() }), S = ks.neueSzene(neuerZustand(3), G);
  ks.szeneStart(S);
  for (let i = 0; i < 40 && !G.fertig; i++) {
    weiter(G, S, 1);
    for (const f of S.figuren) if (f.u.kraft > 0 && f.n === 1) assert.equal(f.stand, 'lebt');
  }
  for (let i = 0; i < 20; i++) ks.szeneSchritt(S, 0.05);
  const st = ks.szeneStand(S);
  for (const g of ['vorhut', 'haupt']) assert.equal(st.gruppen[g].stehen, G.feld.trupps.filter(u => u.gruppe === g && u.kraft > 0).length, g);
  assert.ok(st.liegen > 0);
});

test('Das Tor bricht: Es verschwindet, Trümmer bleiben, das Ereignis nennt den Ort', () => {
  const g = DREI(); g.haupt.trupps = { wache: 6, rammbock: 2 };
  const G = sturm({ gegner: 14, gruppen: g }), S = ks.neueSzene(neuerZustand(3), G), codes = [];
  ks.szeneStart(S);
  for (let i = 0; i < 200 && !G.fertig; i++) { stadtSchritt(G); codes.push(...ks.szeneTakt(S)); ks.szeneSchritt(S, 0.2); }
  const tor = codes.find(e => e.code === 'tor-bricht' || e.code === 'mauer-bricht');
  assert.ok(tor && tor.x > 0 && tor.y > 0);
  assert.equal(S.truemmer.length, G.feld.breschen);
  assert.ok(!S.z.gebaeude.some(b => b.x === Math.floor(tor.x) && b.y === Math.floor(tor.y)), 'das Stück ist weg');
  assert.ok(codes.some(e => e.code === 'sitz-faellt'));
  ks.szeneEnde(S, 'sieg');
  assert.ok(S.fahne, 'Siegesfahne');
  assert.ok(S.feuer.length > 0);
});

test('Rückzug: Die Figuren laufen den Weg zurück, den sie gekommen sind', () => {
  const G = sturm({ gegner: 40, gruppen: DREI() }), S = ks.neueSzene(neuerZustand(3), G);
  ks.szeneStart(S); weiter(G, S, 6);
  zieheZurueck(G, 1); ks.szeneEnde(S, 'rueckzug');
  ks.szeneVerwundete(S, 'a', { vorhut: 0, haupt: 0 });
  for (let i = 0; i < 500; i++) ks.szeneSchritt(S, 0.05);
  assert.equal(S.figuren.filter(f => f.u.seite === 'a' && f.stand !== 'weg').length, 0, 'alle sind fort');
});

test('Kamera: Sprung zur Front, Ziehen verschiebt, danach springt nichts von selbst; Übersicht und zurück', () => {
  const G = sturm({ gruppen: DREI() }), S = ks.neueSzene(neuerZustand(3), G), ruhe = () => { for (let i = 0; i < 200; i++) ks.szeneSchritt(S, 0.05); };
  ks.szeneStart(S);
  ks.szeneSpringe(S, 'vorhut'); ruhe();
  const n = { x: S.kamera.x, y: S.kamera.y };
  assert.ok(n.y < 16 * 32, 'die Vorhut-Front liegt im Norden');
  ks.szeneZiehe(S, 40, 0); ruhe();
  assert.equal(Math.round(S.kamera.x), Math.round(n.x + 40));
  weiter(G, S, 5);                                       // im Westen geschieht etwas: die Kamera bleibt
  assert.equal(Math.round(S.kamera.x), Math.round(n.x + 40));
  const nah = ks.szeneZoom(S, 1688, 780);
  assert.equal(ks.szeneWeite(S), 'ganz');
  assert.ok(ks.szeneZoom(S, 1688, 780) < nah && 780 / ks.szeneZoom(S, 1688, 780) >= 20 * 32, 'die ganze Stadt passt ins Bild');
  assert.equal(ks.szeneWeite(S), 'nah');
});

test('Texte des Kampfbilds sind da, neue Dateien stehen im Service-Worker', () => {
  for (const k of ['kampfbild.gruppe-zeile', 'kampfbild.zur-vorhut', 'kampfbild.zum-haupt', 'kampfbild.anderswo', 'kampfbild.ort.n', 'kampfbild.je-gruppe', 'kampfbild.leute', 'kampfbild.ganz',
    ...['tor-bricht', 'mauer-bricht', 'turm-faellt', 'haus-brennt'].flatMap(c => ['kampfsatz.stadt.' + c, 'kampfsatz.dorf.' + c]), 'kampfsatz.stadt.vorhut-aufgerieben', 'kampfsatz.dorf.falle',
    'kampfsatz.naehe.ziel', 'kampfsatz.naehe.forum']) {
    assert.notEqual(text(k), k, 'Text fehlt: ' + k);
  }
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const d of ['src/grafik/kampfszene.js', 'src/grafik/kampffiguren.js', 'src/grafik/kampfvoelker.js', 'src/ui/kampfbild.css', 'src/texte/kampfbild.js']) assert.ok(sw.includes("'" + d + "'"), d);
});
