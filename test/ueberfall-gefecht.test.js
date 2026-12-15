/* Sichtbarer Überfall auf das eigene Dorf (KONZEPT 13.6): Gefecht in Runden, die beiden Befehle, Arbeit ruht,
   die Szene im eigenen Dorf. Ohne Zuschauer muss alles genau so ausgehen wie vor dem Umbau (Prüfsummen). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

function neueLeinwand() {
  const l = { width: 0, height: 0 };
  let farbe = '#000';
  const c = {
    imageSmoothingEnabled: false, globalAlpha: 1,
    set fillStyle(f) { farbe = f; }, get fillStyle() { return farbe; },
    fillRect() {}, drawImage() {}, translate() {}, setTransform() {}, save() {}, restore() {}, scale() {}, clearRect() {},
    beginPath() {}, rect() {}, clip() {}, moveTo() {}, lineTo() {}, fill() {}, stroke() {}, fillText() {}, measureText: () => ({ width: 1 }),
    getImageData: (x, y, b, h) => ({ data: new Uint8ClampedArray(Math.max(1, b * h) * 4) }),
    createImageData: (b, h) => ({ data: new Uint8ClampedArray(b * h * 4) }), putImageData() {}
  };
  l.getContext = () => c;
  return l;
}
globalThis.document = { createElement: neueLeinwand };

const { FAELLE, spieleFall, abdruck } = await import('./ueberfall-hilfe.js');
await import('../src/grafik/sprites/gruppe-a.js');
await import('../src/grafik/sprites/gruppe-b.js');
await import('../src/grafik/sprites/gruppe-c.js');
await import('../src/grafik/sprites/gruppe-d.js');
const ks = await import('../src/grafik/kampfszene.js');
const { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } = await import('../src/kern/zustand.js');
const { taktWelt, beginneUeberfall, beendeUeberfall, arbeitRuht } = await import('../src/welt/welt.js');
const { gefechtRunde, rufeMiliz, inDieHaeuser, kannMiliz } = await import('../src/welt/kampf.js');
const { betriebZustand } = await import('../src/dorf/produktion.js');
const { bus } = await import('../src/kern/bus.js');
const { text, hatText } = await import('../src/texte.js');

/* Prüfsummen (Saat 1 … 6, + = gehalten, - = verloren). Beim Umbau zum Gefecht in Runden waren sie mit dem Stand davor gleich;
   nach dem Zusammenführen mit den neuen Startzahlen (Tempo) neu aufgenommen – Sieg und Niederlage je Fall sind dieselben geblieben. */
const VORHER = {
  leer: ['0117cc269d11-', '233738b19438-', '7bf0c1a96e9b-', 'c7e8f30dcdbf-', '382bf161f944-', '458d51f87fdd-'],
  wachen: ['5acba415b6ce+', '91d3fb20d646+', 'febd8277bd56+', '67173ac30003+', 'c9b470137313+', 'bcecd4c5940f+'],
  turm: ['9824f4f7cd09+', '599b4a046b0d+', '24d620463f89+', 'ee51a3f094a8+', '8d140f7a318a+', '194f724f1f67+'],
  ring: ['cf762839b6f0+', '62de6877e23e+', 'f57359c8392e+', 'ad79be86dd83+', '4e632ad9580f+', '95b4e51680c6+'],
  offen: ['8feef5048daf+', 'd3322ad20c7e+', '3c6006c7aa11+', '7a7d1f16a254+', '5a1e15b93d49+', '2f03cffe810e+'],
  stark: ['7e1094b006b7+', 'b7e5ad25dda8+', '4d35519a7bf5+', 'f2fa6306bbab+', '67bc658641d5+', '9149c45000a4+'],
  knapp: ['efc34faa4a7b-', '0382389fa178-', 'dfd8246690e9-', '833fce677c94-', 'f3a92809001e-', '4d68a85a418c-'],
  spaet: ['054773b6b354-', '8dd61289e26d-', 'c4f9cd1c1eaf-', 'ed6e118eab98-', '6435985bb764-', '1c51ac07c095-']
};

test('Überfall ohne Zuschauer: genau dasselbe Ergebnis wie vor dem Umbau (8 Fälle × 6 Saaten)', () => {
  for (const name in FAELLE) for (let saat = 1; saat <= 6; saat++) {
    const d = spieleFall(name, saat);
    assert.equal(abdruck(d) + (d.bericht ? (d.bericht.sieg ? '+' : '-') : '?'), VORHER[name][saat - 1], name + ' Saat ' + saat);
    assert.ok(!d.bericht.gesehen && !('befehle' in d.bericht), 'ohne Zuschauer keine Befehle im Bericht');
  }
});

/* Ein Dorf mit Ring, Tor im Westen, Turm, Falle, Mühle; der Überfall kommt an und die „Oberfläche“ übernimmt. */
function dorfMitUeberfall({ staerke = 30, soldaten = 3, saat = 7 } = {}) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 3;
  Object.assign(z.lager, { holz: 200, stein: 120, brot: 30, bretter: 60, muenzen: 40, weizen: 70 });
  for (let i = 0; i < 8; i++) erzeugeEinwohner(z, 25 * 32, 27 * 32);
  for (let i = 0; i < soldaten; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
    if (z.gebaeude.some(g => g.x === x && g.y === y)) continue;
    erzeugeGebaeude(z, x === 17 && y === 26 ? 'tor' : 'palisade', x, y);
  }
  erzeugeGebaeude(z, 'wachturm', 18, 22);
  erzeugeGebaeude(z, 'fallen', 14, 26);
  const muehle = erzeugeGebaeude(z, 'muehle', 27, 20);
  geaendert(z);
  z.welt.erster.stand = 'vorbei';
  z.welt.ueberfall = { von: 'gallier', richtung: 'westen', ankunft: z.zeit.takt + 2, staerke, erster: false };
  let angekommen = null;
  const ab = bus.an('ueberfall-angekommen', d => { angekommen = d; d.uebernimm(); });
  z.zeit.takt += 2; taktWelt(z); ab();
  return { z, muehle, angekommen };
}

function zuEnde(G) { while (gefechtRunde(G)) { /* weiter */ } }

test('Zuschauer übernimmt: Ereignis mit Volk und Richtung, Phase „gefecht“, gleiches Gefecht ohne Befehle', () => {
  const a = dorfMitUeberfall();
  assert.equal(a.angekommen.volk, 'gallier');
  assert.equal(a.angekommen.richtung, 'westen');
  assert.equal(a.z.welt.ueberfall.phase, 'gefecht');
  assert.equal(typeof a.z.welt.ueberfall.kampfSaat, 'number');
  const G = beginneUeberfall(a.z);
  assert.ok(G && G.lage.ueberfall && G.lage.seite === 'w' && G.lage.ring);
  zuEnde(G);
  const b = beendeUeberfall(a.z, G);
  assert.equal(a.z.welt.ueberfall, null);

  /* dasselbe Dorf ohne Zuschauer: gleicher Ausgang, gleiche Verluste, gleiche Schäden */
  const z2 = dorfMitUeberfall().z;
  const G2 = beginneUeberfall(z2); zuEnde(G2); const b2 = beendeUeberfall(z2, G2);
  assert.equal(b.sieg, b2.sieg);
  assert.deepEqual(b.verluste, b2.verluste);
  assert.deepEqual(b.beschaedigt, b2.beschaedigt);
  assert.equal(b.befehle.mauer, false);
  assert.equal(b.befehle.haeuser, false);
  assert.equal(b.arbeitRuhtBis, null);
});

test('Ohne Übernahme (Ladeprobe, kein Zuschauer) kämpft das Dorf sofort allein', () => {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.welt.erster.stand = 'vorbei';
  z.welt.ueberfall = { von: 'gallier', richtung: 'westen', ankunft: z.zeit.takt + 2, staerke: 12, erster: false };
  z.zeit.takt += 2; taktWelt(z);
  assert.equal(z.welt.ueberfall, null);
});

test('„Alle an die Mauer“: einmal, Bonus je Einwohner ab der nächsten Runde, danach ruht die Arbeit', () => {
  const { z, muehle } = dorfMitUeberfall({ staerke: 30 });
  const G = beginneUeberfall(z);
  const m = G.lage.miliz, leute = z.einwohner.filter(e => e.rolle !== 'soldat').length;
  assert.equal(m.leute, leute);
  assert.ok(Math.abs(m.wert - leute * 0.5) < 1e-9);
  assert.ok(kannMiliz(G));
  const vorher = G.e;
  assert.ok(rufeMiliz(G, m.wert, m.leute));
  assert.ok(!kannMiliz(G), 'nur einmal');
  assert.ok(!rufeMiliz(G, m.wert, m.leute));
  gefechtRunde(G);
  assert.equal(G.miliz.stand, 'da');
  assert.ok(G.e0 >= vorher + m.wert - 1e-9);
  zuEnde(G);
  const b = beendeUeberfall(z, G);
  assert.equal(b.befehle.mauer, true);
  assert.equal(b.miliz.leute, leute);
  assert.equal(b.arbeitRuhtBis, z.zeit.takt + 1200);
  assert.ok(arbeitRuht(z));
  /* die Mühle zeigt den Grund auf der Karte, solange die Arbeit ruht */
  muehle.arbeiter = [z.einwohner.find(e => e.rolle !== 'soldat').id];
  const s = betriebZustand(z, muehle);
  assert.equal(s.grund, 'arbeit-ruht');
  for (const k of ['betrieb.arbeit-ruht', 'rat.arbeit-ruht', 'grund.arbeit-ruht']) assert.ok(hatText(k), k);
  z.zeit.takt = b.arbeitRuhtBis;
  assert.ok(!arbeitRuht(z));
  assert.notEqual(betriebZustand(z, muehle).grund, 'arbeit-ruht');
});

test('„Alle an die Mauer“ und trotzdem verloren: Leute können fallen, höchstens 3, mindestens 4 bleiben', () => {
  let fielen = 0;
  for (let saat = 1; saat <= 12; saat++) {
    const { z } = dorfMitUeberfall({ staerke: 80, soldaten: 1, saat });
    const vorher = z.einwohner.length;
    const G = beginneUeberfall(z);
    rufeMiliz(G, G.lage.miliz.wert, G.lage.miliz.leute);
    zuEnde(G);
    const b = beendeUeberfall(z, G);
    assert.equal(b.sieg, false);
    assert.ok(b.toteEinwohner.length <= 3);
    assert.ok(z.einwohner.filter(e => e.rolle !== 'soldat').length >= 4);
    assert.ok(vorher - z.einwohner.length >= b.toteEinwohner.length);
    fielen += b.toteEinwohner.length;
  }
  assert.ok(fielen > 0, 'bei 12 klaren Niederlagen fällt mindestens einmal jemand');
});

test('„In die Häuser“: sofort verloren, keine toten Einwohner, weniger Verluste, Plünderung und Schaden bleiben', () => {
  const { z } = dorfMitUeberfall({ staerke: 30 });
  erzeugeGebaeude(z, 'holzfaeller', 12, 22);           // draußen vor dem Ring, auf der Seite der Angreifer
  geaendert(z);
  const G = beginneUeberfall(z);
  assert.ok(inDieHaeuser(G, 1) !== false);
  assert.ok(G.fertig && G.haeuser && !G.sieg);
  assert.equal(inDieHaeuser(G, 1), false, 'nur einmal');
  assert.ok(!kannMiliz(G));
  const b = beendeUeberfall(z, G);
  assert.equal(b.sieg, false);
  assert.equal(b.befehle.haeuser, true);
  assert.deepEqual(b.toteEinwohner, []);
  assert.ok(b.beschaedigt.length >= 1);
  assert.ok(Object.keys(b.gepluendert).length > 0);
  /* nichts im Ring wird beschädigt, das Forum nie */
  for (const id of b.beschaedigt) {
    const g = z.gebaeude.find(x => x.id === id);
    assert.notEqual(g.typ, 'forum');
    assert.ok(g.x < 17 || g.x > 34 || g.y < 17 || g.y > 34, 'nur draußen: ' + g.typ);
  }
});

test('Szene im eigenen Dorf: Eingang am Tor im Westen, Angreifer draußen, Verteidiger, Falle schnappt, Plünderung', () => {
  const { z } = dorfMitUeberfall({ staerke: 30 });
  const G = beginneUeberfall(z);
  const S = ks.neueSzene(z, G.lage, 3);
  const st = ks.szeneStand(S).ueberfall;
  assert.equal(st.eingang.seite, 'w');
  assert.equal(st.eingang.art, 'tor');
  assert.ok(st.angreifer >= 6 && st.verteidiger >= 3);
  assert.equal(st.tuerme, 1);
  assert.equal(st.fallen, 1);
  assert.equal(S.z.gebaeude.length < z.gebaeude.length, true, 'die Falle zeichnet die Szene selbst');
  assert.notEqual(S.z, z, 'die Szene arbeitet auf einer Kopie');
  ks.szeneStart(S);
  const c = neueLeinwand().getContext();
  for (let i = 0; i < 260; i++) { ks.szeneSchritt(S, 0.05); if (i % 20 === 0) ks.zeichneSzene(c, S, 800, 400, i * 0.05); }
  assert.equal(ks.szeneStand(S).ueberfall.fallenZu, 1);
  const n = ks.szeneMiliz(S, 8);
  assert.equal(n, 6);
  assert.equal(ks.szeneMiliz(S, 8), 0, 'nur einmal');
  ks.szeneEnde(S, 'haeuser', { brennt: [z.gebaeude.find(g => g.typ === 'muehle').id] });
  for (let i = 0; i < 240; i++) { ks.szeneSchritt(S, 0.05); if (i % 20 === 0) ks.zeichneSzene(c, S, 800, 400, i * 0.05); }
  const ende = ks.szeneStand(S).ueberfall;
  assert.equal(ende.ausgang, 'haeuser');
  assert.equal(ende.feuer, 1);
  assert.ok(ende.saecke > 0, 'Plünderer tragen Säcke');
  assert.equal(ende.verteidiger, 0, 'alle sind in den Häusern');
  assert.ok(z.gebaeude.every(g => !g.schaden), 'die Szene verändert das echte Dorf nicht');
});

test('Eingang: offener Ring → Lücke auf der Seite der Angreifer, ohne Mauer → offen', () => {
  const z = neuerZustand();
  z.forum.stufe = 3;
  for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
    if (z.gebaeude.some(g => g.x === x && g.y === y) || (y === 17 && x >= 21 && x <= 22)) continue;
    erzeugeGebaeude(z, x === 26 && y === 17 ? 'tor' : 'palisade', x, y);
  }
  geaendert(z);
  const e = ks.findeEingang(z, 'n', false);
  assert.equal(e.seite, 'n');
  assert.equal(e.art, 'luecke');
  assert.equal(e.y, 17);
  assert.ok(e.x === 21 || e.x === 22);
  assert.equal(ks.findeEingang(z, 'n', true).art, 'tor');
  const leer = neuerZustand();
  assert.equal(ks.findeEingang(leer, 'o', false).art, 'offen');
});

test('Texte: alle Überfall-Texte da, Befehle wie im Auftrag benannt', () => {
  assert.equal(text('ueberfall.knopf-mauer'), 'Alle an die Mauer');
  assert.equal(text('ueberfall.knopf-haeuser'), 'In die Häuser');
  assert.equal(text('ueberfall.heim'), 'Zurück ins Dorf');
  assert.ok(hatText('ereignis.miliz-kommt'));
});

/* Fund aus dem Browser-Test (15.12.): Bei geschlossenem Ring galt alles draußen als „außen“ – der Hafen am Fluss im
   Süden brannte deshalb bei jeder Niederlage zuerst, auch wenn der Angriff aus Norden kam. */
test('Geschlossener Ring: Der Hafen im Süden wird bei einem Angriff aus Norden nicht zuerst getroffen', async () => {
  const { getroffeneGebaeude } = await import('../src/welt/welt.js');
  const z = neuerZustand(7);
  for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
    if (!z.gebaeude.some(g => g.x === x && g.y === y)) erzeugeGebaeude(z, 'palisade', x, y);
  }
  const hafen = erzeugeGebaeude(z, 'hafen', 24, 48);
  const feld = erzeugeGebaeude(z, 'weizenfeld', 22, 12);
  const knapp = 0.8;      // verloren, aber keine klare Niederlage
  const norden = getroffeneGebaeude(z, 'norden', knapp);
  assert.ok(!norden.includes(hafen), 'Angriff aus Norden: Hafen bleibt heil');
  assert.equal(norden[0], feld, 'Angriff aus Norden: zuerst das Feld vor dem Nordtor');
  const sueden = getroffeneGebaeude(z, 'sueden', knapp);
  assert.equal(sueden[0], hafen, 'Angriff aus Süden: der Hafen liegt außen und wird getroffen');
});
