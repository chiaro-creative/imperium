/* Tests zu Seewegen, Handel und Spielende (KONZEPT 13.7–13.9):
   Erreichbarkeit über Land und See, Hafen fehlt, Reisezeiten, Feldzug über See, Preise, Tagesmenge, Absagen,
   keine Kreisgeschäfte, alte Spielstände, Tribut-Waren handelbar, Siegbild einmalig, KI-Reich greift nach Tributpflichtigen.
   Aufruf: node --test test/handel.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, neueId, migriere } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { VOELKER, VOLK_IDS, volkDef, reisetage } from '../src/daten/voelker.js';
import { WAREN } from '../src/daten/waren.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WELT } from '../src/daten/welt.js';
import { HANDEL, WARENWERT, SEE, seetage, tagesmenge, handelbar } from '../src/daten/handel.js';
import {
  erreichbar, istAngreifbar, hatHafen, weltInfo, vorschauAngriff, schickeArmee, feldzugInfo, taktWelt, alleTributpflichtig,
  beginneGefecht, beendeGefecht, fuehreAllein, richteWeltEin
} from '../src/welt/welt.js';
import { handelInfo, kannHandeln, kaufe, verkaufe, preisHundertstel, summe, hatMarkt } from '../src/welt/handel.js';

const T = TAKTE_PRO_TAG;
const KUESTE_NICHT = ['germanen', 'daker', 'armenier', 'skythen', 'perser', 'nabataeer'];

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/* Hafen gibt es in diesem Zweig noch nicht als Gebäudetyp: von Hand in den Zustand legen. */
function legeHafen(z, status = 'aktiv') {
  const g = { id: neueId(z), typ: 'hafen', x: 30, y: 46, stufe: 1, status, rest: 0, an: true, arbeiter: [] };
  z.gebaeude.push(g);
  return g;
}

function dorf({ markt = true, hafen = false, muenzen = 200 } = {}) {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.zeit.takt = 25 * T + 300;
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.haltung = 'neutral';         // zu Beginn feindlich (Vorgeschichte)
  if (markt) erzeugeGebaeude(z, 'marktplatz', 30, 30, 'aktiv');
  if (hafen) legeHafen(z);
  z.lager.muenzen = muenzen;
  return z;
}

/* ------------------------------------------------------------------ Seewege */

test('Küstenvölker: alle außer Germanen, Dakern, Armeniern, Skythen, Persern, Nabatäern', () => {
  for (const v of VOELKER) assert.equal(v.kueste, !KUESTE_NICHT.includes(v.id), v.id);
});

test('Erreichbar über Land: Nachbarn des Dorfs ja, ferne Völker nein; ohne Hafen Grund braucht-hafen', () => {
  const z = dorf();
  assert.deepEqual(erreichbar(z, 'etrusker'), { ok: true, weg: 'land', tage: reisetage('etrusker') });
  assert.equal(erreichbar(z, 'roemer').ok, true);
  const k = erreichbar(z, 'karthager');
  assert.equal(k.ok, false); assert.equal(k.grund, 'braucht-hafen'); assert.equal(k.weg, null);
  const p = erreichbar(z, 'perser');
  assert.equal(p.ok, false); assert.equal(p.grund, 'nicht-erreichbar');
  assert.equal(erreichbar(z, 'gibtsnicht').grund, 'unbekannt');
  assert.equal(istAngreifbar(z, 'karthager'), false);
});

test('Hafen öffnet die Seewege – erst wenn er fertig ist, und nur zu Küstenvölkern', () => {
  const z = dorf();
  const h = legeHafen(z, 'bau');
  assert.equal(hatHafen(z), false);
  assert.equal(erreichbar(z, 'karthager').ok, false);
  h.status = 'aktiv';
  assert.equal(hatHafen(z), true);
  const k = erreichbar(z, 'karthager');
  assert.equal(k.ok, true); assert.equal(k.weg, 'see'); assert.equal(k.tage, seetage('karthager'));
  assert.equal(istAngreifbar(z, 'karthager'), true);
  assert.equal(erreichbar(z, 'germanen').ok, false, 'Binnenvolk bleibt ohne Landweg unerreichbar');
  assert.equal(erreichbar(z, 'nabataeer').grund, 'nicht-erreichbar');
  /* der Landweg gilt weiter, wenn er nicht langsamer ist */
  assert.equal(erreichbar(z, 'etrusker').weg, 'land');
  /* Weltkarte: Küstenvölker sind nicht mehr im Nebel und angreifbar */
  const info = weltInfo(z).voelker.find(v => v.id === 'phoenizier');
  assert.equal(info.bekannt, true); assert.equal(info.weg, 'see'); assert.equal(info.angreifbar, true);
});

test('Reisezeit über See: Schiffe 1,6-mal so schnell, ein halber Tag Einschiffen, halbe Tage, 1 bis 6', () => {
  assert.equal(SEE.tempo, 1.6); assert.equal(SEE.einschiffen, 0.5);
  for (const v of VOELKER.filter(v => v.kueste)) {
    const t = seetage(v.id);
    assert.ok(t >= 1 && t <= 6, v.id + ' ' + t);
    assert.equal(t * 2, Math.round(t * 2), 'halbe Tage');
  }
  /* weit weg ist über See schneller als über Land (gleiche Luftlinie) */
  assert.ok(seetage('phoenizier') < reisetage('phoenizier'));
  assert.ok(seetage('karthager') <= 2);
  /* Britannien: um Hispanien herum, länger als die Luftlinie */
  assert.ok(seetage('britannier') > seetage('gallier'));
});

test('Gibt es beides, gilt der schnellere Weg', () => {
  const z = dorf({ hafen: true });
  for (const id of ['numider', 'iberer', 'karthager']) z.welt.voelker[id].haltung = 'tribut', z.welt.voelker[id].loyalitaet = 60;
  /* Ägypten grenzt jetzt über Land an das Gebiet (Karthago) */
  const e = erreichbar(z, 'aegypter');
  const land = reisetage('aegypter'), see = seetage('aegypter');
  assert.equal(e.weg, land <= see ? 'land' : 'see');
  assert.equal(e.tage, Math.min(land, see));
});

test('Feldzug über See: merkt sich den Weg, Reisezeit und Proviant nach der Seefahrt, alter Feldzug ohne Weg = Land', () => {
  const z = dorf({ hafen: true });
  z.lager.brot = 200;
  for (let i = 0; i < 10; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  const v = vorschauAngriff(z, 'karthager', { wache: 10 });
  assert.equal(v.weg, 'see'); assert.equal(v.reisetage, seetage('karthager'));
  assert.equal(v.proviant.bedarf, Math.ceil(10 * seetage('karthager') * WELT.feldzug.brotJeSoldatUndTag));
  const r = schickeArmee(z, { ziel: 'karthager', trupps: { wache: 10 } });
  assert.equal(r.ok, true);
  const f = feldzugInfo(z);
  assert.equal(f.weg, 'see');
  assert.equal(f.ankunftTakt - z.zeit.takt, Math.round(seetage('karthager') * T));
  /* alter Spielstand: Feldzug ohne weg */
  delete z.welt.feldzug.weg;
  richteWeltEin(z);
  assert.equal(z.welt.feldzug.weg, 'land');
  /* über Land wie bisher */
  const z2 = dorf();
  for (let i = 0; i < 5; i++) { const e = erzeugeEinwohner(z2, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  schickeArmee(z2, { ziel: 'etrusker', trupps: { wache: 5 } });
  assert.equal(feldzugInfo(z2).weg, 'land');
  assert.equal(feldzugInfo(z2).reisetage, reisetage('etrusker'));
});

/* ------------------------------------------------------------------ Handel: Daten */

test('Münz-Wert: jede Ware außer Münzen hat einen, jede Verarbeitung ist mindestens so viel wert wie ihre Zutaten', () => {
  for (const ware in WAREN) assert.equal(handelbar(ware), ware !== 'muenzen', ware);
  for (const typ in GEBAEUDE) for (const r of GEBAEUDE[typ].rezepte || []) {
    let rein = 0, raus = 0;
    for (const w in r.rein) { if (!handelbar(w)) continue; rein += WARENWERT[w] * r.rein[w]; }
    for (const w in r.raus) { if (w === 'muenzen') { raus += r.raus[w]; continue; } if (!handelbar(w)) continue; raus += WARENWERT[w] * r.raus[w]; }
    if (r.raus.muenzen) { assert.ok(raus >= rein * 0.6, typ + ': Prägen bringt mindestens so viel wie Verkaufen'); continue; }
    assert.ok(raus >= rein - 1e-9, typ + ': ' + JSON.stringify(r));
  }
  assert.ok(WARENWERT.toga > WARENWERT.stoff && WARENWERT.stoff > WARENWERT.wolle, 'Luxus teurer als Rohstoff');
});

test('Jedes Volk bietet Waren an und sucht 2–3; alles Angebotene ist handelbar, nichts zugleich im Angebot und gesucht', () => {
  for (const v of VOELKER) {
    assert.ok(v.handel && v.handel.bietet.length >= 2, v.id);
    assert.ok(v.handel.sucht.length >= 2 && v.handel.sucht.length <= 3, v.id);
    for (const w of [...v.handel.bietet, ...v.handel.sucht]) assert.ok(handelbar(w), v.id + ' ' + w);
    for (const w of v.handel.bietet) assert.ok(!v.handel.sucht.includes(w), v.id + ' ' + w);
  }
  /* späte Waren gibt es zu kaufen */
  assert.ok(volkDef('numider').handel.bietet.includes('pferde'));
  assert.ok(volkDef('nubier').handel.bietet.includes('gold'));
  assert.ok(volkDef('phoenizier').handel.bietet.includes('stoff'));
});

test('Jede Ware aus Tribut und Beute lässt sich verkaufen (sucht mindestens ein Volk)', () => {
  const gesucht = new Set(VOELKER.flatMap(v => v.handel.sucht));
  for (const v of VOELKER) for (const ware in v.tribut) {
    if (ware === 'muenzen') continue;
    assert.ok(gesucht.has(ware), v.id + ': ' + ware + ' sucht niemand');
  }
});

test('Keine Kreisgeschäfte: jeder Kaufpreis liegt über jedem Verkaufspreis derselben Ware, bei jeder Menge', () => {
  for (const ware in WARENWERT) {
    let billigsterKauf = Infinity, besterVerkauf = -Infinity;
    for (const v of VOELKER) for (const t of [false, true]) {
      if (v.handel.bietet.includes(ware)) billigsterKauf = Math.min(billigsterKauf, preisHundertstel(ware, 'kaufen', t));
      if (v.handel.sucht.includes(ware)) besterVerkauf = Math.max(besterVerkauf, preisHundertstel(ware, 'verkaufen', t));
    }
    /* auch für Waren, die (noch) niemand anbietet oder sucht: die Formel selbst muss es ausschließen */
    assert.ok(preisHundertstel(ware, 'kaufen', true) > preisHundertstel(ware, 'verkaufen', true), ware);
    if (billigsterKauf < Infinity && besterVerkauf > -Infinity) assert.ok(billigsterKauf > besterVerkauf, ware);
    for (let n = 1; n <= 60; n++) assert.ok(summe(ware, 'kaufen', n, true) > summe(ware, 'verkaufen', n, true), ware + ' ' + n);
  }
});

test('Kreisgeschäft im Spiel: kaufen und gleich wieder verkaufen bringt weniger Münzen, als man hatte', () => {
  const z = dorf({ hafen: true, muenzen: 500 });
  for (const id of VOLK_IDS) { z.welt.voelker[id].haltung = 'tribut'; z.welt.voelker[id].loyalitaet = 80; }
  const start = z.lager.muenzen;
  /* jede Ware, die irgendwo angeboten und irgendwo gesucht wird: so viel wie geht kaufen und verkaufen */
  for (const ware in WARENWERT) {
    const kaeufer = VOELKER.filter(v => v.handel.bietet.includes(ware) && erreichbar(z, v.id).ok);
    const verkaeufer = VOELKER.filter(v => v.handel.sucht.includes(ware) && erreichbar(z, v.id).ok);
    for (const a of kaeufer) for (const b of verkaeufer) {
      const vorher = z.lager.muenzen;
      const r = kaufe(z, a.id, ware, 5);
      if (!r.ok) continue;
      const s = verkaufe(z, b.id, ware, 5);
      if (s.ok) assert.ok(z.lager.muenzen < vorher, ware + ' ' + a.id + '→' + b.id);
    }
  }
  assert.ok(z.lager.muenzen < start);
});

/* ------------------------------------------------------------------ Handel: Ablauf */

test('Preise: Kaufen teurer als Verkaufen, Tributpflichtige 20 % besser', () => {
  const z = dorf();
  const i = handelInfo(z, 'etrusker');
  assert.equal(i.ok, true);
  const wein = i.kaufen.find(r => r.ware === 'wein');
  assert.ok(Math.abs(wein.preis - WARENWERT.wein * HANDEL.kaufen) < 1e-9);
  assert.equal(wein.rest, tagesmenge('wein'));
  const oel = i.verkaufen.find(r => r.ware === 'oel');
  assert.ok(Math.abs(oel.preis - WARENWERT.oel * HANDEL.verkaufen) < 1e-9);
  z.welt.voelker.etrusker.haltung = 'tribut'; z.welt.voelker.etrusker.loyalitaet = 60;
  const t = handelInfo(z, 'etrusker');
  assert.equal(t.tribut, true);
  assert.ok(Math.abs(t.kaufen.find(r => r.ware === 'wein').preis - wein.preis * 0.8) < 0.011);
  assert.ok(Math.abs(t.verkaufen.find(r => r.ware === 'oel').preis - oel.preis * 1.2) < 0.011);
});

test('Kaufen und Verkaufen wirken sofort, Münzen und Waren stimmen, Ereignis handel', () => {
  const z = dorf({ muenzen: 100 });
  z.lager.oel = 20; z.lager.wein = 0;
  const ev = lausche(['handel'], () => {
    const k = kaufe(z, 'etrusker', 'wein', 5);
    assert.deepEqual(k, { ok: true, menge: 5, muenzen: summe('wein', 'kaufen', 5) });
    const v = verkaufe(z, 'etrusker', 'oel', 10);
    assert.equal(v.ok, true); assert.equal(v.muenzen, summe('oel', 'verkaufen', 10));
  });
  assert.equal(z.lager.wein, 5);
  assert.equal(z.lager.oel, 10);
  assert.equal(z.lager.muenzen, 100 - summe('wein', 'kaufen', 5) + summe('oel', 'verkaufen', 10));
  assert.equal(ev.length, 2);
  assert.deepEqual(ev[0].daten, { volk: 'etrusker', art: 'kaufen', ware: 'wein', menge: 5, muenzen: summe('wein', 'kaufen', 5) });
  assert.equal(z.statistik.handel.gekauft, 5);
  JSON.parse(JSON.stringify(z));
});

test('Tagesmenge: begrenzt den Handel und füllt sich am nächsten Tag wieder auf', () => {
  const z = dorf({ muenzen: 1000 });
  z.lager.weizen = 0;
  const voll = tagesmenge('weizen');
  assert.equal(kaufe(z, 'etrusker', 'weizen', voll - 5).ok, true);
  assert.equal(handelInfo(z, 'etrusker').kaufen.find(r => r.ware === 'weizen').rest, 5);
  const zuviel = kaufe(z, 'etrusker', 'weizen', 10);
  assert.equal(zuviel.grund, 'tagesmenge'); assert.equal(zuviel.rest, 5);
  assert.equal(kaufe(z, 'etrusker', 'weizen', 5).ok, true);
  assert.equal(kaufe(z, 'etrusker', 'weizen', 1).grund, 'tagesmenge');
  /* anderes Volk, eigene Menge */
  z.lager.wein = 0;
  assert.equal(handelInfo(z, 'roemer').kaufen.find(r => r.ware === 'brot').rest, tagesmenge('brot'));
  /* nächster Tag */
  z.zeit.takt += T;
  assert.equal(handelInfo(z, 'etrusker').kaufen.find(r => r.ware === 'weizen').rest, voll);
  assert.equal(kaufe(z, 'etrusker', 'weizen', 5).ok, true);
});

test('Absagen: kein Marktplatz, Marktplatz im Bau, feindlich, nur über See, unerreichbar, Münzen, Lager, Bestand, Angebot, Menge', () => {
  let z = dorf({ markt: false });
  assert.equal(handelInfo(z, 'etrusker').grund, 'kein-markt');
  assert.equal(hatMarkt(z), false);
  erzeugeGebaeude(z, 'marktplatz', 30, 30, 'bau');
  assert.equal(kaufe(z, 'etrusker', 'wein', 5).grund, 'kein-markt');

  z = dorf({ muenzen: 3 });
  z.welt.voelker.etrusker.haltung = 'feindlich';
  assert.equal(handelInfo(z, 'etrusker').grund, 'feindlich');
  assert.equal(verkaufe(z, 'etrusker', 'oel', 5).grund, 'feindlich');
  z.welt.voelker.etrusker.haltung = 'neutral';
  assert.equal(handelInfo(z, 'karthager').grund, 'braucht-hafen');
  assert.equal(handelInfo(z, 'perser').grund, 'nicht-erreichbar');
  const teuer = kaufe(z, 'etrusker', 'wein', 5);
  assert.equal(teuer.grund, 'zu-teuer'); assert.equal(teuer.fehlt.muenzen, summe('wein', 'kaufen', 5) - 3);
  z.lager.muenzen = 1000;
  assert.equal(kaufe(z, 'etrusker', 'oel', 5).grund, 'nicht-im-angebot');
  assert.equal(verkaufe(z, 'etrusker', 'wein', 5).grund, 'nicht-im-angebot');
  assert.equal(kaufe(z, 'etrusker', 'muenzen', 5).grund, 'nicht-im-angebot');
  assert.equal(kaufe(z, 'etrusker', 'wein', 0).grund, 'menge');
  assert.equal(kaufe(z, 'etrusker', 'wein', 2.5).grund, 'menge');
  z.lager.oel = 2;
  const fehlt = verkaufe(z, 'etrusker', 'oel', 5);
  assert.equal(fehlt.grund, 'fehlt-ware'); assert.equal(fehlt.bestand, 2);
  z.lager.ton = 1000;
  assert.equal(kaufe(z, 'etrusker', 'ton', 5).grund, 'lager-voll');
  assert.equal(kannHandeln(z, 'etrusker', 'tauschen', 'ton', 5).grund, 'unbekannt');
  assert.equal(handelInfo(z, 'atlantis').grund, 'unbekannt');
  /* nichts hat sich geändert */
  assert.equal(z.lager.muenzen, 1000); assert.equal(z.lager.oel, 2);
});

test('Mit Hafen: Handel mit fernen Küstenvölkern; Tributpflichtige bleiben Handelspartner', () => {
  const z = dorf({ hafen: true, muenzen: 500 });
  z.lager.stoff = 0;
  const i = handelInfo(z, 'phoenizier');
  assert.equal(i.ok, true); assert.equal(i.weg, 'see');
  assert.equal(kaufe(z, 'phoenizier', 'stoff', 5).ok, true);
  z.welt.voelker.roemer.haltung = 'tribut'; z.welt.voelker.roemer.loyalitaet = 50;
  assert.equal(handelInfo(z, 'roemer').ok, true);
});

test('Alter Spielstand ohne z.welt.handel: läuft weiter, Handel legt den Zustand an', () => {
  const z = dorf({ muenzen: 100 });
  delete z.welt.handel;
  const alt = migriere(JSON.parse(JSON.stringify(z)));
  assert.equal(handelInfo(alt, 'etrusker').ok, true);
  assert.equal(kaufe(alt, 'etrusker', 'weizen', 5).ok, true);
  assert.equal(alt.welt.handel.rest.etrusker.kaufen.weizen, tagesmenge('weizen') - 5);
  /* kaputter Handelszustand wird ersetzt */
  alt.welt.handel = 'kaputt';
  assert.equal(kaufe(alt, 'etrusker', 'weizen', 5).ok, true);
  assert.equal(alt.welt.handel.rest.etrusker.kaufen.weizen, tagesmenge('weizen') - 5);
});

/* ------------------------------------------------------------------ Spielende */

function fastAlles(z, ohne) {
  for (const id of VOLK_IDS) if (id !== ohne) { z.welt.voelker[id].haltung = 'tribut'; z.welt.voelker[id].loyalitaet = 100; }
}

test('Spielende: der letzte Sieg meldet welt-geeint genau einmal und vermerkt es im Zustand', () => {
  const z = dorf();
  fastAlles(z, 'etrusker');
  assert.equal(alleTributpflichtig(z), false);
  z.welt.voelker.etrusker.staerke = 1;
  for (let i = 0; i < 20; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  z.lager.brot = 100;
  assert.equal(schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 20 } }).ok, true);
  z.welt.feldzug.phase = 'gefecht';
  z.welt.feldzug.kampfSaat = 7;
  const ev = lausche(['welt-geeint'], () => beendeGefecht(z, fuehreAllein(beginneGefecht(z))));
  assert.equal(z.welt.voelker.etrusker.haltung, 'tribut');
  assert.equal(ev.length, 1);
  assert.ok(z.welt.geeint && typeof z.welt.geeint.takt === 'number');
  assert.equal(z.welt.kaempfe, 1);
  /* weitere Tage: kein zweites Mal */
  const nochmal = lausche(['welt-geeint'], () => { for (let t = 1; t <= 3; t++) { z.zeit.takt += T; taktWelt(z); } });
  assert.equal(nochmal.length, 0);
  JSON.parse(JSON.stringify(z));
});

test('Spielende: auch wenn alle auf anderem Weg tributpflichtig werden, kommt es einmal am nächsten Tag; danach nie wieder', () => {
  const z = dorf();
  fastAlles(z, null);
  const ev = lausche(['welt-geeint'], () => { for (let t = 1; t <= 3; t++) { z.zeit.takt += T; taktWelt(z); } });
  assert.equal(ev.length, 1);
  /* fällt eines ab und kommt wieder: kein zweites Siegbild */
  z.welt.voelker.etrusker.haltung = 'neutral';
  z.zeit.takt += T; taktWelt(z);
  z.welt.voelker.etrusker.haltung = 'tribut'; z.welt.voelker.etrusker.loyalitaet = 100;
  const nochmal = lausche(['welt-geeint'], () => { z.zeit.takt += T; taktWelt(z); });
  assert.equal(nochmal.length, 0);
});

/* ------------------------------------------------------------------ KI-Reich greift nach Tributpflichtigen */

test('KI-Reich bedroht Tributpflichtige: erst Vorwarnung, dann entscheidet die Loyalität', () => {
  const lauf = (loyal, saat) => {
    const z = dorf();
    z.welt.saat = saat;
    z.zeit.takt = (WELT.ki.unterwerfungAbTag + 1) * T + 100;
    z.welt.tag = WELT.ki.unterwerfungAbTag + 1;
    for (const id of VOLK_IDS) z.welt.voelker[id].staerke = 1;          // niemand überfällt das Dorf
    /* die Makedonen haben ein Reich (Thraker), die Griechen zahlen dir Tribut */
    z.welt.voelker.makedonen.staerke = 200;
    z.welt.voelker.thraker.herr = 'makedonen';
    z.welt.voelker.griechen.haltung = 'tribut'; z.welt.voelker.griechen.loyalitaet = loyal;
    const alt = WELT.ki.tributDrohChance, altU = WELT.ki.unterwerfungChance;
    WELT.ki.tributDrohChance = 1; WELT.ki.unterwerfungChance = 0;
    try {
      return { z, ev: lausche(['tribut-bedroht', 'tribut-gehalten', 'tribut-verloren'], () => {
        for (let t = 0; t < WELT.ki.tributDrohTage + 1; t++) { z.zeit.takt += T; taktWelt(z); }
      }) };
    } finally { WELT.ki.tributDrohChance = alt; WELT.ki.unterwerfungChance = altU; }
  };
  /* treu (Loyalität 100 – sinkt um 1 je Tag, bleibt weit oben): hält meist */
  const a = lauf(100, 5);
  assert.equal(a.ev[0].name, 'tribut-bedroht');
  assert.equal(a.ev[0].daten.volk, 'griechen'); assert.equal(a.ev[0].daten.von, 'makedonen');
  assert.ok(a.ev.some(e => e.name === 'tribut-gehalten'));
  assert.equal(a.z.welt.voelker.griechen.haltung, 'tribut');
  /* kaum treu: geht verloren */
  let verloren = 0;
  for (let s = 1; s <= 6; s++) {
    const b = lauf(8, s);
    assert.equal(b.ev[0].name, 'tribut-bedroht');
    if (b.ev.some(e => e.name === 'tribut-verloren')) {
      verloren++;
      assert.equal(b.z.welt.voelker.griechen.haltung, 'neutral');
      assert.equal(b.z.welt.voelker.griechen.herr, 'makedonen');
      assert.equal(b.z.welt.berichte[0].warDein, true);
    }
  }
  assert.ok(verloren >= 4, 'bei niedriger Loyalität geht das Volk fast immer verloren (' + verloren + ')');
  JSON.parse(JSON.stringify(a.z));
});

/* ------------------------------------------------------------------ Weltkarte: Seeroute */

test('Seeroute auf der Karte: zu jedem Küstenvolk ein Weg, der zwischen Abfahrt und Landung nur übers Wasser führt', async () => {
  const { seeRoute, ortZuPixel, istLand } = await import('../src/grafik/weltkarte.js');
  const { SPIELER } = await import('../src/daten/voelker.js');
  const rom = ortZuPixel(SPIELER.ort.lon, SPIELER.ort.lat);
  for (const v of VOELKER.filter(v => v.kueste)) {
    const r = seeRoute(rom, ortZuPixel(v.ort.lon, v.ort.lat));
    assert.ok(r.length >= 4, v.id);
    for (let i = 1; i < r.length - 1; i++) assert.equal(istLand(Math.round(r[i].x), Math.round(r[i].y)), false, v.id + ' Punkt ' + i);
  }
  /* Britannien: um Hispanien herum (westlich von Lissabon) */
  const b = seeRoute(rom, ortZuPixel(volkDef('britannier').ort.lon, volkDef('britannier').ort.lat));
  assert.ok(b.some(p => p.x < ortZuPixel(-9, 40).x), 'Route nach Britannien führt durch den Atlantik');
});
