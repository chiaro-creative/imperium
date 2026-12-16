/* Kampf auf dem Raster (KONZEPT 15.3): Der Kampf geht in der Stadt weiter. Feste Reihen von Überfällen und Stürmen
   belegen, dass Anordnung, Mauern, Türme, Gräben, Fallen, Angriffsseite und Formation wirklich zählen – und dass
   derselbe Kampf mit und ohne Zuschauer gleich ausgeht.   Aufruf: node --test test/stadtkampf.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert, migriere } from '../src/kern/zustand.js';
import { bus } from '../src/kern/bus.js';
import { festerZufall } from '../src/kern/zufall.js';
import { KARTE } from '../src/kern/konstanten.js';
import { WELT, FORMATIONEN } from '../src/daten/welt.js';
import { VOELKER, volkDef } from '../src/daten/voelker.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { BAUWEISEN, BAUWEISE_VON, HAENDE } from '../src/daten/staedte.js';
import { armeeWert, gruppenWerte, gefechtRunde, rufeMiliz, sendeReserve } from '../src/welt/kampf.js';
import { taktWelt, berichte, beginneUeberfall, beendeUeberfall, beginneGefecht, beendeGefecht, stadtInfo } from '../src/welt/welt.js';
import { stadtVon, lageVon, STADT_RING } from '../src/welt/stadt.js';
import { neuerSturm, stadtSchritt, stadtZuEnde } from '../src/welt/stadtgefecht.js';

/* ------------------------------------------------------------------ Hilfen */

const B = (z, typ, x, y) => erzeugeGebaeude(z, typ, x, y);
function soldaten(z, n, einheit = 'wache') {
  for (let i = 0; i < n; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = einheit; }
}
function ring(z, typ) {
  for (let i = 17; i <= 34; i++) for (const [x, y] of [[i, 17], [i, 34], [17, i], [34, i]]) {
    if (z.gebaeude.some(g => g.x === x && g.y === y)) continue;
    B(z, x === 26 ? 'tor' : typ, x, y);
  }
}
/* Das Vergleichsdorf: Häuser und Betriebe in der Mitte, Felder und Holzfäller draußen, zwei Lager an wählbaren Plätzen */
const AUSSEN = [[20, 12], [28, 37]], MITTE = [[20, 22], [29, 28]];
function dorf(saat, { lager = MITTE, haus = AUSSEN, wachen = 6, plus = () => {} } = {}) {
  const z = neuerZustand();
  z.welt.saat = saat * 7919 + 13; z.forum.stufe = 5;
  Object.assign(z.lager, { holz: 200, stein: 200, bretter: 200, muenzen: 100, brot: 100, weizen: 100 });
  for (let i = 0; i < 12; i++) erzeugeEinwohner(z, 25 * 32, 27 * 32);
  const l = z.gebaeude.find(g => g.typ === 'lager');
  [l.x, l.y] = lager[0]; B(z, 'lager', ...lager[1]);
  for (const h of haus) B(z, 'haus', ...h);
  for (const [t, x, y] of [['haus', 19, 18], ['haus', 30, 20], ['haus', 18, 25], ['haus', 31, 24], ['muehle', 23, 20], ['baeckerei', 28, 20], ['saegewerk', 30, 31],
    ['weizenfeld', 12, 12], ['weizenfeld', 24, 12], ['weizenfeld', 36, 14], ['holzfaeller', 13, 24], ['steinbruch', 37, 25]]) B(z, t, x, y);
  soldaten(z, wachen);
  plus(z);
  geaendert(z);
  z.welt.erster.stand = 'vorbei';
  return z;
}
function ueberfall(z, staerke, richtung = 'norden', von = 'gallier') {
  z.welt.ueberfall = { von, richtung, ankunft: z.zeit.takt + 3, staerke, erster: false };
  z.zeit.takt += 3; taktWelt(z);
}
const summe = o => Object.values(o || {}).reduce((a, n) => a + n, 0);
/* Viele Überfälle auf dasselbe Dorf → { gehalten (Anteil), beute, kaputt } im Mittel */
function reihe(staerke, opt, n = 24, richtungen = ['norden']) {
  let gehalten = 0, beute = 0, kaputt = 0, zahl = 0;
  for (const r of richtungen) for (let i = 0; i < n; i++) {
    const z = dorf(i, opt); ueberfall(z, staerke, r);
    const b = berichte(z)[0];
    zahl++; gehalten += b.sieg; beute += summe(b.gepluendert); kaputt += b.beschaedigt.length;
  }
  return { gehalten: gehalten / zahl, beute: beute / zahl, kaputt: kaputt / zahl };
}
/* Viele Stürme auf die Stadt eines Volks → Anteil gewonnener */
function sturm(id, opt = {}) {
  const def = volkDef(id), n = opt.n || 40;
  let siege = 0;
  for (let i = 0; i < n; i++) {
    const seiten = { n: 0.8, o: 1, s: 1, w: 1.2 };
    const trupps = opt.trupps || { wache: 14 }, formation = opt.formation || 'linie';
    const wert = opt.wert ?? armeeWert(trupps, { merkmale: def.merkmale, formation }).wert;
    const G = neuerSturm({ rnd: festerZufall(i * 7919 + 13), stadt: stadtVon({ saat: i, volk: id, merkmale: def.merkmale, seiten, lage: 'verteilt' }),
      gruppen: { haupt: { wert, trupps, formation, seite: opt.seite || 's' } }, gegner: opt.gegner || 40, merkmale: def.merkmale });
    stadtZuEnde(G);
    if (G.sieg) siege++;
  }
  return siege / n;
}

/* ------------------------------------------------------------------ Überfall: die Anordnung zählt */

test('Dasselbe Dorf, Lager außen oder in der Mitte: in der Mitte wird bei Überfällen aus allen vier Richtungen viel weniger geplündert', () => {
  const alle = ['norden', 'osten', 'sueden', 'westen'];
  const aussen = reihe(34, { lager: AUSSEN, haus: MITTE }, 12, alle), mitte = reihe(34, { lager: MITTE, haus: AUSSEN }, 12, alle);
  console.log('  Lager außen: ' + aussen.beute.toFixed(0) + ' Waren je Überfall · in der Mitte: ' + mitte.beute.toFixed(0));
  assert.ok(mitte.beute < aussen.beute * 0.7, 'außen ' + aussen.beute + ', Mitte ' + mitte.beute);
  assert.ok(Math.abs(mitte.gehalten - aussen.gehalten) < 0.1, 'die Tauschplätze ändern am Ausgang nichts');
});

test('Nur Erreichtes wird beschädigt: Aus Norden brennt nichts im Süden, der Hafen am Fluss bleibt heil', () => {
  for (let i = 0; i < 8; i++) {
    const z = dorf(i, { wachen: 2, plus: z => { ring(z, 'palisade'); B(z, 'hafen', 24, 48); } });
    ueberfall(z, 40, 'norden');
    const b = berichte(z)[0];
    assert.equal(b.sieg, false);
    assert.ok(b.beschaedigt.length >= 1 && b.beschaedigt.length <= WELT.ueberfall.getroffenHoechstens + 2, 'Saat ' + i + ': ' + b.beschaedigt.length);
    for (const id of b.beschaedigt) {
      const g = z.gebaeude.find(x => x.id === id);
      assert.ok(g.y < 34, 'Saat ' + i + ': ' + g.typ + ' bei ' + g.x + ',' + g.y);
      assert.ok(!GEBAEUDE[g.typ].mauer && g.typ !== 'tor', 'Mauern und Tore sind danach wieder heil');
    }
  }
});

test('Niederlage ist kein Neuanfang: kein Gebäude verschwindet, höchstens 25 % geplündert, Grundmenge bleibt, nach einem Tag ist alles repariert', () => {
  for (let i = 0; i < 6; i++) {
    const z = dorf(i, { lager: AUSSEN, haus: MITTE, wachen: 0 }), vorher = { ...z.lager }, ids = z.gebaeude.map(g => g.id).join();
    ueberfall(z, 90, 'norden');
    const b = berichte(z)[0];
    assert.equal(b.sieg, false);
    assert.equal(z.gebaeude.map(g => g.id).join(), ids);
    assert.ok(b.pluenderAnteil <= WELT.ueberfall.pluenderHoechstens);
    for (const w in vorher) {
      assert.ok(vorher[w] - z.lager[w] <= vorher[w] * 0.25 + 1e-9, w);
      assert.ok(z.lager[w] >= Math.min(vorher[w], b.geschuetzt), w + ' unter der Grundmenge');
    }
    for (const g of z.gebaeude) assert.ok(!(g.schaden > WELT.ueberfall.schadenTakte));
  }
});

test('Mauern, Türme, Gräben und Fallen lohnen sich einzeln; Stein ist nicht schlechter als Holz', () => {
  const wert = {
    ohne: reihe(30, {}), palisade: reihe(30, { plus: z => ring(z, 'palisade') }), stein: reihe(30, { plus: z => ring(z, 'steinmauer') }),
    tuerme: reihe(30, { plus: z => { B(z, 'wachturm', 23, 17); B(z, 'wachturm', 28, 17); } }),
    graben: reihe(30, { plus: z => { for (let x = 20; x < 32; x++) B(z, 'graben', x, 16); } }),
    fallen: reihe(30, { plus: z => { for (let i = 0; i < 12; i++) B(z, 'fallen', 24 + i % 4, 8 + Math.floor(i / 4)); } })
  };
  console.log('  gehalten: ' + Object.entries(wert).map(([k, v]) => k + ' ' + Math.round(v.gehalten * 100) + ' %').join(' · '));
  for (const k of ['palisade', 'stein', 'tuerme', 'graben', 'fallen']) {
    assert.ok(wert[k].gehalten >= wert.ohne.gehalten + 0.15, k + ': ' + wert[k].gehalten + ' gegen ' + wert.ohne.gehalten);
    assert.ok(wert[k].beute < wert.ohne.beute, k + ' senkt die Beute');
  }
  assert.ok(wert.stein.gehalten >= wert.palisade.gehalten - 0.05);
});

test('Überfall: Zusehen ohne Befehl, Wegsehen und Vorspulen in Schritten ergeben Feld für Feld dasselbe', () => {
  for (let i = 0; i < 6; i++) {
    const a = dorf(i), b = dorf(i);
    ueberfall(a, 28);                                            // niemand sieht zu
    const ab = bus.an('ueberfall-angekommen', d => d.uebernimm());
    try { ueberfall(b, 28); } finally { ab(); }
    const G = beginneUeberfall(b);
    while (stadtSchritt(G)) { /* wie das Bild: Schritt für Schritt */ }
    const bb = beendeUeberfall(b, G), ba = berichte(a)[0];
    for (const k of ['sieg', 'verluste', 'beschaedigt', 'gepluendert', 'pluenderAnteil', 'verlauf', 'erreicht']) assert.deepEqual(bb[k], ba[k], 'Saat ' + i + ': ' + k);
    assert.deepEqual(a.lager, b.lager);
    assert.equal(a.welt.saat, b.welt.saat, 'der Zufall der Welt läuft gleich weiter');
  }
});

test('„Alle an die Mauer“ hilft: Die Bürger laufen herbei und drehen knappe Überfälle', () => {
  let ohne = 0, mit = 0;
  const ab = bus.an('ueberfall-angekommen', d => d.uebernimm());
  try {
    for (let i = 0; i < 16; i++) for (const ruf of [false, true]) {
      const z = dorf(i); ueberfall(z, 30);
      const G = beginneUeberfall(z);
      if (ruf) rufeMiliz(G, G.lage.miliz.wert, G.lage.miliz.leute);
      const b = beendeUeberfall(z, G);
      if (b.sieg) ruf ? mit++ : ohne++;
    }
  } finally { ab(); }
  assert.ok(mit >= ohne + 3, 'mit ' + mit + ', ohne ' + ohne);
});

/* ------------------------------------------------------------------ Fremde Städte */

test('Jedes Volk hat eine feste Stadt: gleiche Saat gleiche Stadt, andere Saat andere Häuser, Türme und Gräben nach der Seite', () => {
  const schluessel = s => s.bauten.map(b => [b.typ, b.x, b.y].join()).join(';');
  for (const def of VOELKER) {
    assert.ok(BAUWEISEN[BAUWEISE_VON[def.id]], def.id + ' hat eine Bauweise');
    assert.ok(HAENDE[def.id] > 0.5 && HAENDE[def.id] < 1.6);
    const ein = { saat: 5, volk: def.id, merkmale: def.merkmale, seiten: { n: 0.8, o: 1, s: 1.2, w: 1 } };
    const a = stadtVon(ein), b = stadtVon(ein), c = stadtVon({ ...ein, saat: 6 });
    assert.equal(schluessel(a), schluessel(b));
    assert.notEqual(schluessel(a), schluessel(c), def.id + ': jede Saat baut anders');
    const tuerme = f => a.bauten.filter(x => x.art === 'turm' && x.seite === f).length;
    assert.deepEqual([tuerme('n'), tuerme('o'), tuerme('s'), tuerme('w')], [0, 1, 2, 1], def.id);
    assert.ok(a.bauten.some(x => x.art === 'graben' && x.seite === 's') && !a.bauten.some(x => x.art === 'graben' && x.seite !== 's'));
    /* nichts überschneidet sich, alles liegt auf der Karte, genau ein Sitz */
    const belegt = new Set();
    for (const x of a.bauten) for (let j = x.y; j < x.y + x.t; j++) for (let i = x.x; i < x.x + x.b; i++) {
      assert.ok(i >= 0 && j >= 0 && i < KARTE && j < KARTE);
      assert.ok(!belegt.has(i + ',' + j), def.id + ': doppelt bei ' + i + ',' + j);
      belegt.add(i + ',' + j);
    }
    assert.equal(a.bauten.filter(x => x.art === 'sitz').length, 1);
    assert.ok(a.bauten.filter(x => x.art === 'haus').length >= 6, def.id + ': eine Stadt mit Häusern');
  }
  assert.ok(STADT_RING.x0 < 24 && STADT_RING.x1 > 28);
});

test('Nach einem Sieg baut das Volk seine Mauern um: Die Seiten wechseln, Häuser und Sitz bleiben stehen', () => {
  for (const id of ['gallier', 'roemer', 'perser']) {
    const def = volkDef(id), ein = { saat: 9, volk: id, merkmale: def.merkmale };
    const a = stadtVon({ ...ein, seiten: { n: 0.8, o: 1, s: 1, w: 1.2 } }), b = stadtVon({ ...ein, seiten: { n: 1.2, o: 1, s: 0.8, w: 1 } });
    const haeuser = s => s.bauten.filter(x => x.art === 'sitz' || x.art === 'haus').map(x => [x.typ, x.x, x.y].join()).join(';');
    assert.equal(haeuser(a), haeuser(b), id);
  }
});

test('Ansehen vor dem Losschicken: mit Späher die ganze Stadt, ohne nur Umriss, Tore und Sitz', () => {
  const z = neuerZustand();
  const ohne = stadtInfo(z, 'etrusker');
  assert.equal(ohne.erkundet, false);
  assert.ok(ohne.stadt.bauten.every(b => ['sitz', 'mauer', 'tor'].includes(b.art)), 'keine Häuser, Türme, Gräben');
  assert.ok(ohne.stadt.bauten.every(b => !b.schwach), 'die schwache Stelle verrät er nicht');
  assert.deepEqual(ohne.stadt.seiten, { n: null, o: null, s: null, w: null });
  assert.deepEqual(ohne.stadt.wachen, []);
  z.welt.voelker.etrusker.erkundetBis = z.zeit.takt + 1000;
  const mit = stadtInfo(z, 'etrusker');
  assert.equal(mit.erkundet, true);
  assert.ok(mit.stadt.bauten.some(b => b.art === 'turm') && mit.stadt.bauten.some(b => b.art === 'haus') && mit.stadt.wachen.length > 4);
  assert.deepEqual(mit.stadt.seiten, z.welt.voelker.etrusker.seiten);
  assert.equal(stadtInfo(z, 'gibtsnicht'), null);
});

/* ------------------------------------------------------------------ Sturm: Seite, Formation, Stärke */

test('Angriff auf die schwache Seite geht besser aus als auf die starke', () => {
  for (const id of ['etrusker', 'germanen', 'griechen']) {
    const schwach = sturm(id, { seite: 'n', wert: 36 }), normal = sturm(id, { seite: 's', wert: 36 }), stark = sturm(id, { seite: 'w', wert: 36 });
    console.log('  ' + id + ': schwach ' + Math.round(schwach * 100) + ' % · normal ' + Math.round(normal * 100) + ' % · stark ' + Math.round(stark * 100) + ' %');
    assert.ok(schwach >= normal + 0.12, id + ': schwach ' + schwach + ' normal ' + normal);
    assert.ok(stark <= normal - 0.12, id + ': stark ' + stark + ' normal ' + normal);
  }
});

test('An einer normalen Seite: mit neun Zehnteln der Stärke gelingt etwa jeder zweite Sturm; deutlich stärker gewinnt fast immer, deutlich schwächer fast nie', () => {
  for (const id of ['roemer', 'karthager', 'skythen', 'perser']) {
    const gleich = sturm(id, { wert: 36, n: 60 });
    assert.ok(gleich > 0.3 && gleich < 0.75, id + ': ' + gleich);
    assert.ok(sturm(id, { wert: 60 }) >= 0.9, id + ' mit 1,5-facher Stärke');
    assert.ok(sturm(id, { wert: 26 }) <= 0.15, id + ' mit 0,65-facher Stärke');
  }
});

test('Die Vorhersage im Planer stimmt: 1,25-fach überlegen gewinnt ein guter Plan fast immer, bei 0,95 ist es offen', () => {
  /* Pläne wie der Vorschlag: beste Formation laut Vorhersage, Hauptheer an die schwache Seite, dazu zwei Fronten und Reserve */
  const seiten = { n: 0.8, o: 1, s: 1, w: 1.2 }, quote = { 0.95: [0, 0], 1.25: [0, 0] };
  const plan = f => ({ vorhut: { trupps: { speertraeger: 4, legionaer: 4 }, formation: f, seite: 'o' }, haupt: { trupps: { legionaer: 8, reiter: 5 }, formation: f, seite: 'n' },
    reserve: { trupps: { speertraeger: 4, legionaer: 2, reiter: 3 }, formation: f, seite: 'n' } });
  for (const id of ['etrusker', 'britannier', 'karthager', 'griechen', 'nubier', 'perser']) {
    const def = volkDef(id);
    const gw = Object.keys(FORMATIONEN).map(f => gruppenWerte({ gruppen: plan(f), merkmale: def.merkmale, seiten, lage: 'verteilt' })).sort((a, b) => b.gesamt - a.gesamt)[0];
    for (const q of [0.95, 1.25]) for (let i = 0; i < 16; i++) {
      const gruppen = {};
      for (const n in gw.gruppen) { const g = gw.gruppen[n]; gruppen[n] = { ...g, wert: g.wert * g.seitenFaktor / (g.front === 'zwei' ? 1 + WELT.gruppen.zweiFronten : 1) / g.lageFaktor }; }
      const G = neuerSturm({ rnd: festerZufall(i * 7919 + 13), stadt: stadtVon({ saat: 100 + i, volk: id, merkmale: def.merkmale, seiten, lage: 'verteilt' }), gruppen, gegner: gw.gesamt / q,
        merkmale: def.merkmale, zweiFronten: gw.zweiFronten });
      stadtZuEnde(G);
      quote[q][0] += G.sieg; quote[q][1]++;
    }
  }
  const [knapp, klar] = [0.95, 1.25].map(q => quote[q][0] / quote[q][1]);
  console.log('  Vorhersage 0,95: ' + Math.round(knapp * 100) + ' % gewonnen · 1,25: ' + Math.round(klar * 100) + ' %');
  assert.ok(knapp > 0.2 && knapp < 0.7, 'knapp: ' + knapp);
  assert.ok(klar >= 0.8, 'klar überlegen: ' + klar);
});

test('Kein Plan ist immer der beste: Wo die Wachen stehen, entscheidet (Fassung 15)', () => {
  const t = { wache: 14 }, f = { wache: 8 }, v = { wache: 6 }, h = { wache: 7 }, je = 2;
  const plaene = {
    schwach: { haupt: [t, 'n'] }, fronten: { vorhut: [v, 'o'], haupt: [f, 's'] }, ruecken: { haupt: [h, 'n'], reserve: [h, 's'] }
  };
  const seiten = { n: 0.8, o: 1, s: 1, w: 1.2 }, sieger = {};
  for (const lage of Object.keys(WELT.stadt.lagen)) {
    const quote = {};
    for (const p in plaene) {
      let siege = 0, zahl = 0;
      for (const id of ['etrusker', 'gallier', 'griechen', 'numider', 'perser', 'germanen']) for (let i = 0; i < 12; i++) {
        const def = volkDef(id), gruppen = {};
        for (const n in plaene[p]) { const [trupps, seite] = plaene[p][n]; gruppen[n] = { wert: armeeWert(trupps, { merkmale: def.merkmale }).wert, trupps, seite, formation: 'linie' }; }
        const G = neuerSturm({ rnd: festerZufall(i * 7919 + 13), stadt: stadtVon({ saat: 100 + i, volk: id, merkmale: def.merkmale, seiten, lage }), gruppen, gegner: t.wache * je / 0.8,
          merkmale: def.merkmale, zweiFronten: p === 'fronten' });
        while (!G.fertig) { if (G.runde >= 1) sendeReserve(G); stadtSchritt(G); }
        siege += G.sieg; zahl++;
      }
      quote[p] = siege / zahl;
    }
    const reihe = Object.entries(quote).sort((a, b) => b[1] - a[1]);
    console.log('  ' + lage + ': ' + reihe.map(([p, q]) => p + ' ' + Math.round(q * 100) + ' %').join(' · '));
    sieger[lage] = reihe[0][0];
    assert.ok(reihe[0][1] >= reihe[1][1] + 0.15, lage + ': der passende Plan ist deutlich besser');
  }
  assert.deepEqual(sieger, { verteilt: 'schwach', bewacht: 'fronten', leibwache: 'ruecken' });
});

test('Die Aufstellung der Wachen: fest je Saat und Seiten, alle drei kommen vor, die Etrusker sind immer einfach', () => {
  const seiten = { n: 0.8, o: 1, s: 1, w: 1.2 }, zahl = {};
  for (let saat = 1; saat <= 40; saat++) for (const def of VOELKER) {
    const l = lageVon(saat, def.id, seiten);
    assert.equal(l, lageVon(saat, def.id, { ...seiten }));
    assert.equal(stadtVon({ saat, volk: def.id, merkmale: def.merkmale, seiten }).lage, l);
    if (def.id === 'etrusker') assert.equal(l, 'verteilt'); else zahl[l] = (zahl[l] || 0) + 1;
  }
  const alle = Object.values(zahl);
  assert.equal(alle.length, 3);
  assert.ok(Math.min(...alle) > 0.25 * alle.reduce((a, b) => a + b), JSON.stringify(zahl));
  const z = neuerZustand();
  assert.equal(stadtInfo(z, 'roemer').stadt.lage, null, 'ohne Späher bleibt die Aufstellung geheim');
});

test('Große Leibwache: Sie stürmt heraus, sobald die Mauer offen ist, und nur dort', () => {
  const def = volkDef('gallier'), seiten = { n: 0.8, o: 1, s: 1, w: 1.2 };
  for (const lage of ['leibwache', 'verteilt']) {
    const G = neuerSturm({ rnd: festerZufall(5), stadt: stadtVon({ saat: 5, volk: 'gallier', merkmale: def.merkmale, seiten, lage }), gegner: 30, merkmale: def.merkmale,
      gruppen: { haupt: { wert: 40, trupps: { wache: 20 }, formation: 'linie', seite: 'n' } } });
    while (!G.feld.breschen && stadtSchritt(G)) assert.ok(!G.ausfallLaeuft);
    stadtSchritt(G);
    assert.equal(!!G.ausfallLaeuft, lage === 'leibwache');
    assert.equal(G.feld.ereignisse.filter(e => e.code === 'ausfall').length, lage === 'leibwache' ? 1 : 0);
    assert.equal(G.feld.trupps.some(u => u.rolle === 'wache' && u.kraft > 0), lage !== 'leibwache');
  }
});

test('Keine Formation ist immer die beste', () => {
  const beste = new Map(), alle = ['linie', 'keil', 'schildkroete', 'zange', 'aufgeloest'];
  for (const id of ['etrusker', 'nubier', 'griechen', 'germanen', 'numider', 'karthager']) {
    const gegner = armeeWert({ wache: 14 }, { merkmale: volkDef(id).merkmale, formation: 'linie' }).wert * 1.1;
    const q = alle.map(f => [sturm(id, { formation: f, gegner, n: 30 }), f]).sort((a, b) => b[0] - a[0]);
    beste.set(id, q[0][1]);
    console.log('  ' + id + ': ' + q.map(([w, f]) => f + ' ' + Math.round(w * 100)).join(' · '));
  }
  const zahl = {};
  for (const f of beste.values()) zahl[f] = (zahl[f] || 0) + 1;
  assert.ok(Object.keys(zahl).length >= 3, 'mindestens drei verschiedene beste Formationen: ' + JSON.stringify(zahl));
  assert.ok(Math.max(...Object.values(zahl)) <= 4);
});

/* ------------------------------------------------------------------ Ablauf, alte Stände, Laufzeit */

function imGefecht(saat = 3) {
  const z = neuerZustand();
  z.welt.saat = saat;
  soldaten(z, 12);
  z.welt.feldzug = { ziel: 'etrusker', phase: 'hin', trupps: { wache: 12 }, formation: 'linie', reserve: { wache: 4 }, gruppen: {
    vorhut: null, haupt: { trupps: { wache: 8 }, formation: 'keil', seite: 's' }, reserve: { trupps: { wache: 4 }, formation: 'linie', seite: 's' } },
    soldaten: [], proviant: { faktor: 1, bedarf: 0, genommen: 0 }, ankunft: z.zeit.takt + 2, heimkehr: 0, abmarsch: z.zeit.takt };
  return z;
}

test('Feldzug: zusehen ohne Befehl = allein kämpfen; die Reserve greift von selbst ein', () => {
  for (let i = 1; i <= 8; i++) {
    const def = volkDef('gallier'), ein = () => ({ rnd: festerZufall(i), stadt: stadtVon({ saat: i, volk: 'gallier', merkmale: def.merkmale, seiten: { n: 1, o: 1, s: 1, w: 1 } }), gegner: 30,
      merkmale: def.merkmale, gruppen: { haupt: { wert: 22, trupps: { wache: 8 }, formation: 'keil', seite: 's' }, reserve: { wert: 10, trupps: { wache: 4 }, formation: 'linie', seite: 'o' } } });
    const A = neuerSturm(ein()), C = neuerSturm(ein());
    while (gefechtRunde(A)) { /* Runde für Runde, ohne Bild */ }
    while (stadtSchritt(C)) { /* Schritt für Schritt, wie das Bild */ }
    assert.deepEqual(A.verlauf, C.verlauf);
    assert.equal(A.sieg, C.sieg);
    if (A.feld.t > 101) assert.equal(A.reserveStand, 'da');
    const D = neuerSturm(ein());
    gefechtRunde(D); sendeReserve(D); gefechtRunde(D);
    assert.equal(D.reserveStand, 'da');
    assert.ok(D.feld.trupps.some(u => u.gruppe === 'reserve' && u.x > 34), 'sie kommt von ihrer Seite (Osten)');
  }
});

test('Alte Stände: laufender Feldzug und Überfall ohne die neuen Felder enden, ein Kampf ohne Bild bleibt nicht hängen', () => {
  /* Überfall mitten im Kampf gespeichert, altes Format ohne stadtSaat */
  const z = dorf(4);
  const ab = bus.an('ueberfall-angekommen', d => d.uebernimm());
  try { ueberfall(z, 20); } finally { ab(); }
  const alt = JSON.parse(JSON.stringify(z));
  delete alt.welt.stadtSaat;
  const g = migriere(alt);
  assert.equal(typeof g.welt.stadtSaat, 'number');
  assert.equal(migriere(JSON.parse(JSON.stringify(g))).welt.stadtSaat, g.welt.stadtSaat, 'die Saat der Städte bleibt');
  for (let i = 0; i < 12000 && g.welt.ueberfall; i++) { g.zeit.takt++; taktWelt(g); }
  assert.equal(g.welt.ueberfall, null, 'der Überfall endet von selbst');
});

test('Kampf ohne Bild: schnell genug für Abwesenheit und Testläufe, höchstens 70 Sekunden Spielzeit', () => {
  const t0 = performance.now();
  let n = 0;
  for (let i = 0; i < 12; i++) { const z = dorf(i, { wachen: 12 }); ueberfall(z, 60); n++; assert.ok(berichte(z)[0].verlauf.length <= 9); }
  const je = (performance.now() - t0) / n;
  console.log('  je Überfall ' + je.toFixed(1) + ' ms');
  assert.ok(je < 400, je + ' ms');
});
