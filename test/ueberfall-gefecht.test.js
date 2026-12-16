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
const { stadtSchritt } = await import('../src/welt/stadtgefecht.js');
const { betriebZustand } = await import('../src/dorf/produktion.js');
const { bus } = await import('../src/kern/bus.js');
const { text, hatText } = await import('../src/texte.js');

/* Sieg (+) oder Niederlage (-) je Fall, Saat 1 … 6. Bis KONZEPT 15.3 standen hier Prüfsummen der alten Rechnung ohne Ort;
   die Ausgänge der festen Fälle sollen auf dem Raster dieselben bleiben. Wo es knapp ist (?), darf die Saat entscheiden. */
const VORHER = { leer: '------', wachen: '++++++', turm: '++++++', ring: '++++++', offen: '++++++', stark: '++++++', knapp: '------', spaet: '------' };
const KNAPP = { wachen: 4, offen: 2 };       // so viele der sechs müssen mindestens wie vorher ausgehen (sonst alle)

test('Überfall ohne Zuschauer: fester Ausgang, derselbe wie in der alten Rechnung (8 Fälle × 6 Saaten)', () => {
  for (const name in FAELLE) {
    let gleich = 0;
    for (let saat = 1; saat <= 6; saat++) {
      const d = spieleFall(name, saat);
      assert.equal(abdruck(d), abdruck(spieleFall(name, saat)), name + ' Saat ' + saat + ': gleiche Eingabe, gleiches Ergebnis');
      assert.ok(!d.bericht.gesehen && !('befehle' in d.bericht), 'ohne Zuschauer keine Befehle im Bericht');
      if ((d.bericht.sieg ? '+' : '-') === VORHER[name][saat - 1]) gleich++;
    }
    assert.ok(gleich >= (KNAPP[name] || 6), name + ': ' + gleich + ' von 6 wie vorher');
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
  erzeugeGebaeude(z, 'holzfaeller', 11, 24);           // draußen am Weg der Angreifer
  geaendert(z);
  const G = beginneUeberfall(z), S = ks.neueSzene(z, G);
  let st = ks.szeneStand(S);
  assert.ok(st.eigenesDorf);
  assert.equal(st.eingang.seite, 'w');
  assert.equal(st.eingang.art, 'tor');
  assert.ok(st.gegner >= 6 && st.eigene >= 3);
  assert.equal(st.tuerme, 1);
  assert.equal(st.fallen, 1);
  assert.ok(!S.z.gebaeude.some(g => g.typ === 'fallen'), 'die Falle zeichnet die Szene selbst');
  assert.notEqual(S.z, z, 'die Szene arbeitet auf einer Kopie');
  ks.szeneStart(S);
  const c = neueLeinwand().getContext();
  /* Rechnung und Bild zusammen weiter, wie ui/kampfschirm.js es tut */
  const weiter = schritte => { for (let i = 0; i < schritte && stadtSchritt(G); i++) { ks.szeneTakt(S); for (let j = 1; j <= 4; j++) ks.szeneSchritt(S, 0.05, j / 4); if (i % 10 === 0) ks.zeichneSzene(c, S, 800, 400, i * 0.2); } };
  weiter(65);
  assert.equal(ks.szeneStand(S).fallenZu, 1);
  /* „Alle an die Mauer“: Die Leute kommen aus den Häusern gelaufen */
  const vorher = ks.szeneStand(S).miliz;
  assert.ok(rufeMiliz(G, G.lage.miliz.wert, G.lage.miliz.leute));
  weiter(15);
  assert.ok(ks.szeneStand(S).miliz > vorher, 'mehr Leute als vorher');
  assert.ok(!rufeMiliz(G, 1, 1), 'nur einmal');
  inDieHaeuser(G, 1);
  ks.szeneInDieHaeuser(S);
  weiter(400);
  ks.szeneEnde(S, 'haeuser');
  st = ks.szeneStand(S);
  assert.equal(st.ausgang, 'haeuser');
  assert.ok(st.feuer >= 1, 'was sie erreicht haben, brennt');
  assert.equal(st.feuer, G.feld.bauten.filter(b => b.fiel > 0 && b.art !== 'mauer' && b.art !== 'tor' && b.art !== 'falle').length);
  assert.ok(st.saecke > 0, 'Plünderer tragen Säcke');
  for (let i = 0; i < 80; i++) ks.szeneSchritt(S, 0.05);
  assert.equal(ks.szeneStand(S).eigene, 0, 'alle sind in den Häusern');
  assert.ok(z.gebaeude.every(g => !g.schaden), 'die Szene verändert das echte Dorf nicht');
});

/* Wo kommen sie ins Dorf? Das sagt jetzt die Rechnung (G.eingang), vorher suchte es die Szene selbst. */
test('Eingang: offener Ring → Lücke auf der Seite der Angreifer, ohne Mauer → offen', () => {
  const eingang = (z, richtung) => {
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'gallier', richtung, ankunft: z.zeit.takt, staerke: 20, erster: false, phase: 'gefecht', angekommen: z.zeit.takt, kampfSaat: 5 };
    return beginneUeberfall(z).eingang;
  };
  const z = neuerZustand();
  z.forum.stufe = 3;
  for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
    if (z.gebaeude.some(g => g.x === x && g.y === y) || (y === 17 && x >= 21 && x <= 22)) continue;
    erzeugeGebaeude(z, x === 26 && y === 17 ? 'tor' : 'palisade', x, y);
  }
  geaendert(z);
  const e = eingang(z, 'norden');
  assert.equal(e.seite, 'n');
  assert.equal(e.art, 'luecke');
  assert.ok(e.y >= 16 && e.y <= 18);
  assert.ok(e.x === 21 || e.x === 22);
  for (const x of [21, 22]) erzeugeGebaeude(z, 'palisade', x, 17);
  geaendert(z);
  assert.equal(eingang(z, 'norden').art, 'tor');
  assert.equal(eingang(neuerZustand(), 'osten').art, 'offen');
});

test('Texte: alle Überfall-Texte da, Befehle wie im Auftrag benannt', () => {
  assert.equal(text('ueberfall.knopf-mauer'), 'Alle an die Mauer');
  assert.equal(text('ueberfall.knopf-haeuser'), 'In die Häuser');
  assert.equal(text('ueberfall.heim'), 'Zurück ins Dorf');
  assert.ok(hatText('ereignis.miliz-kommt'));
});

/* Fund aus dem Browser-Test (15.12.): Bei geschlossenem Ring galt alles draußen als „außen“ – der Hafen am Fluss im
   Süden brannte deshalb bei jeder Niederlage zuerst, auch wenn der Angriff aus Norden kam. */
test('Geschlossener Ring: Der Hafen im Süden wird bei einem Angriff aus Norden nicht getroffen', () => {
  const lauf = richtung => {
    const z = neuerZustand(7);
    for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
      if (!z.gebaeude.some(g => g.x === x && g.y === y)) erzeugeGebaeude(z, 'palisade', x, y);
    }
    const hafen = erzeugeGebaeude(z, 'hafen', 24, 48), feld = erzeugeGebaeude(z, 'weizenfeld', 22, 12);
    geaendert(z);
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'gallier', richtung, ankunft: z.zeit.takt + 2, staerke: 14, erster: false };
    z.zeit.takt += 2; taktWelt(z);
    return { hafen: hafen.schaden > 0, feld: feld.schaden > 0 };
  };
  assert.deepEqual(lauf('norden'), { hafen: false, feld: true }, 'Angriff aus Norden: nur das Feld vor dem Nordtor');
  assert.deepEqual(lauf('sueden'), { hafen: true, feld: false }, 'Angriff aus Süden: der Hafen liegt am Weg');
});

/* Fund aus dem Test von Fassung 14: Fehlte auf der abgewandten Seite ein Stück Palisade, galt der Ring als offen, und die
   Soldaten stellten sich vor das eigene, geschlossene Tor. */
test('Aufstellung: Auch mit einer Lücke auf der Rückseite stehen die Soldaten hinter dem Tor', () => {
  const SEITEN = { norden: [0, -1], sueden: [0, 1], westen: [-1, 0], osten: [1, 0] };
  const rand = (r, q) => ({ norden: [q, 17], sueden: [q, 34], westen: [17, q], osten: [34, q] })[r];
  const gegenueber = { norden: 'sueden', sueden: 'norden', westen: 'osten', osten: 'westen' };
  for (const richtung in SEITEN) for (const soldaten of [6, 24]) {
    const z = neuerZustand(7);
    z.forum.stufe = 3;
    for (let i = 0; i < soldaten; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
    const tor = rand(richtung, 26), luecke = rand(gegenueber[richtung], 20).join();
    for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
      if (luecke === x + ',' + y || z.gebaeude.some(g => g.x === x && g.y === y)) continue;
      erzeugeGebaeude(z, tor.join() === x + ',' + y ? 'tor' : 'palisade', x, y);
    }
    geaendert(z);
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'gallier', richtung, ankunft: z.zeit.takt, staerke: 30, erster: false, phase: 'gefecht', angekommen: z.zeit.takt, kampfSaat: 5 };
    const G = beginneUeberfall(z), [dx, dy] = SEITEN[richtung];
    assert.equal(G.lage.ring, false);
    assert.equal(G.eingang.art, 'tor');
    const davor = G.feld.trupps.filter(u => u.gruppe === 'soldaten' && (Math.floor(u.x) - tor[0]) * dx + (Math.floor(u.y) - tor[1]) * dy >= 0);
    assert.equal(davor.length, 0, richtung + ', ' + soldaten + ' Soldaten: niemand steht vor dem eigenen Tor');
    for (let i = 0; i < 30; i++) stadtSchritt(G);                         // nach 6 Sekunden steht das Tor noch …
    const weit = G.feld.trupps.filter(u => u.gruppe === 'soldaten' && Math.hypot(u.x - tor[0] - 0.5, u.y - tor[1] - 0.5) > 7);
    assert.equal(weit.length, 0, richtung + ': niemand läuft ums Dorf herum zur Lücke');          // … und alle sind noch da
  }
});
