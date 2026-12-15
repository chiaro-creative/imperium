/* Tests der Welt: Daten der Völker, Graph der Nachbarn, Zustand z.welt, Nachrüsten alter Spielstände, Auskunft, Texte.
   Aufruf: node --test test/voelker.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VOELKER, VOLK_IDS, SPIELER, volkDef, nachbarnVon, reisetage, richtungVon } from '../src/daten/voelker.js';
import { WAREN } from '../src/daten/waren.js';
import { MERKMALE, FORMATIONEN, FORMATION_IDS } from '../src/daten/welt.js';
import { neuerZustand, migriere } from '../src/kern/zustand.js';
import { pruefeStand } from '../src/kern/speicher.js';
import { zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { weltInfo, verteidigungInfo, ueberfallInfo, feldzugInfo, berichte, kannAngreifen, vorschauAngriff } from '../src/welt/welt.js';
import { kaempfe } from '../src/welt/kampf.js';
import { TEXTE_WELT, textWelt } from '../src/welt/texte-welt.js';

const ORTE = {
  roemer: [16.0, 40.6], etrusker: [11.3, 43.3], aegypter: [31.2, 29.9], griechen: [23.7, 38.0], makedonen: [22.5, 40.8],
  karthager: [10.2, 36.8], numider: [3.0, 36.0], gallier: [4.5, 47.0], germanen: [10.5, 51.5], britannier: [-1.0, 52.0],
  iberer: [-3.5, 39.5], perser: [48.0, 32.0], daker: [23.3, 45.6], thraker: [25.5, 42.2], illyrer: [18.5, 43.0],
  nubier: [31.5, 22.5], phoenizier: [35.2, 33.3], nabataeer: [35.4, 30.3], armenier: [44.5, 40.2], skythen: [34.0, 47.5]
};

const kopie = z => JSON.parse(JSON.stringify(z));

/* ------------------------------------------------------------------ Daten */

test('Völker: genau die 20 vorgegebenen IDs und Orte, dazu das Dorf bei Rom', () => {
  assert.equal(VOELKER.length, 20);
  assert.deepEqual([...VOLK_IDS].sort(), Object.keys(ORTE).sort());
  for (const v of VOELKER) assert.deepEqual([v.ort.lon, v.ort.lat], ORTE[v.id], v.id);
  assert.equal(SPIELER.id, 'rom');
  assert.deepEqual(SPIELER.ort, { lon: 12.5, lat: 41.9 });
});

test('Völker: jedes hat Name, Region, Eigenheit, Stärke, Tribut aus vorhandenen Waren, 1–2 bekannte Merkmale', () => {
  for (const v of VOELKER) {
    assert.ok(v.name && v.region && v.eigenheit, v.id);
    assert.ok(v.staerke > 0, v.id);
    assert.ok(Object.keys(v.tribut).length > 0, v.id);
    for (const ware in v.tribut) { assert.ok(WAREN[ware], v.id + ': Ware ' + ware); assert.ok(v.tribut[ware] > 0); }
    assert.ok(v.merkmale.length >= 1 && v.merkmale.length <= 2, v.id);
    for (const m of v.merkmale) assert.ok(MERKMALE[m], v.id + ': Merkmal ' + m);
    assert.ok(['feindlich', 'neutral'].includes(v.haltung), v.id);
  }
});

test('Völker: Etrusker am schwächsten, Perser am stärksten', () => {
  const nach = [...VOELKER].sort((a, b) => a.staerke - b.staerke);
  assert.equal(nach[0].id, 'etrusker');
  assert.equal(nach[nach.length - 1].id, 'perser');
  assert.ok(nach[1].staerke >= nach[0].staerke * 2, 'das zweitschwächste Volk ist deutlich stärker');
});

test('Graph: symmetrisch, ohne Schleifen, alle Namen bekannt, Rom grenzt an Etrusker und Römer', () => {
  const knoten = [SPIELER.id, ...VOLK_IDS];
  for (const a of knoten) {
    const n = nachbarnVon(a);
    assert.ok(n.length > 0, a + ' hat Nachbarn');
    assert.equal(new Set(n).size, n.length, a + ' ohne doppelte Nachbarn');
    for (const b of n) {
      assert.ok(knoten.includes(b), a + ' → unbekannt ' + b);
      assert.notEqual(a, b);
      assert.ok(nachbarnVon(b).includes(a), a + ' → ' + b + ' ist nicht symmetrisch');
    }
  }
  assert.deepEqual([...nachbarnVon('rom')].sort(), ['etrusker', 'roemer']);
  assert.deepEqual(nachbarnVon('britannier'), ['gallier'], 'Britannier nur über Gallier');
});

test('Graph: zusammenhängend – von Rom aus erreicht man jedes Volk', () => {
  const gesehen = new Set(['rom']), offen = ['rom'];
  while (offen.length) for (const n of nachbarnVon(offen.pop())) if (!gesehen.has(n)) { gesehen.add(n); offen.push(n); }
  assert.equal(gesehen.size, 21);
});

test('Reisetage: Nachbarn 1 Tag, weit weg bis 6; Etrusker kommen aus Norden', () => {
  assert.equal(reisetage('etrusker'), 1);
  assert.equal(reisetage('roemer'), 1);
  assert.equal(reisetage('perser'), 6);
  for (const id of VOLK_IDS) { const t = reisetage(id); assert.ok(Number.isInteger(t) && t >= 1 && t <= 6, id + ': ' + t); }
  assert.ok(reisetage('gallier') < reisetage('aegypter'));
  assert.equal(richtungVon('etrusker'), 'norden');
  assert.equal(richtungVon('karthager'), 'sueden');
  assert.equal(richtungVon('perser'), 'osten');
  assert.equal(richtungVon('iberer'), 'westen');
});

/* ------------------------------------------------------------------ Zustand */

test('neuerZustand legt die Welt an: alle Völker mit Startwerten, reines JSON', () => {
  const z = neuerZustand();
  assert.ok(z.welt);
  assert.deepEqual(Object.keys(z.welt.voelker).sort(), [...VOLK_IDS].sort());
  for (const v of VOELKER) {
    const s = z.welt.voelker[v.id];
    assert.equal(s.staerke, v.staerke);
    assert.equal(s.haltung, v.haltung);
    assert.equal(s.herr, null);
    assert.equal(s.loyalitaet, null);
    assert.equal(s.erkundetBis, 0);
  }
  assert.equal(z.welt.etrusker, undefined);
  assert.equal(z.welt.voelker.etrusker.haltung, 'feindlich', 'die Etrusker haben Vicus Albus überfallen');
  assert.equal(z.welt.ueberfall, null);
  assert.equal(z.welt.feldzug, null);
  assert.deepEqual(z.welt.berichte, []);
  assert.deepEqual(kopie(z.welt), z.welt, 'nur JSON');
  /* erster Überfall: 1. Wintertag im Jahr 1 */
  const zi = zeitInfo({ zeit: { takt: z.welt.erster.ankunft } });
  assert.deepEqual([zi.jahreszeit, zi.tag, zi.jahr], [3, 1, 1]);
});

test('Alter Spielstand ohne z.welt bekommt sie beim Laden nachgerüstet (migriere und pruefeStand)', () => {
  const alt = kopie(neuerZustand());
  delete alt.welt;
  const z = migriere(kopie(alt));
  assert.ok(z.welt && z.welt.voelker.etrusker);
  assert.equal(z.welt.erster.stand, 'offen');
  const geladen = pruefeStand(JSON.stringify(alt));
  assert.ok(geladen && geladen.welt, 'auch über speicher.js');
  /* ein Stand, der den ersten Winter schon hinter sich hat, bekommt den Überfall im nächsten Winter */
  const spaet = kopie(alt);
  spaet.zeit.takt = 20 * TAKTE_PRO_TAG;
  const z2 = migriere(spaet);
  const zi = zeitInfo({ zeit: { takt: z2.welt.erster.ankunft } });
  assert.deepEqual([zi.jahreszeit, zi.tag, zi.jahr], [3, 1, 2]);
  /* kaputte Teile werden repariert, Unbekanntes fällt weg */
  const kaputt = kopie(neuerZustand());
  kaputt.welt.voelker.etrusker = 'quatsch';
  kaputt.welt.voelker.atlantis = { staerke: 1 };
  kaputt.welt.voelker.roemer.haltung = 'freund';
  kaputt.welt.berichte = 7;
  kaputt.welt.feldzug = { ziel: 'nirgends' };
  const z3 = migriere(kaputt);
  assert.equal(z3.welt.voelker.etrusker.staerke, volkDef('etrusker').staerke);
  assert.equal(z3.welt.voelker.atlantis, undefined);
  assert.equal(z3.welt.voelker.roemer.haltung, 'neutral');
  assert.deepEqual(z3.welt.berichte, []);
  assert.equal(z3.welt.feldzug, null);
});

/* ------------------------------------------------------------------ Auskunft */

test('weltInfo: Nachbarn des eigenen Gebiets sind bekannt, der Rest liegt im Nebel', () => {
  const z = neuerZustand();
  const info = weltInfo(z);
  assert.deepEqual(info.eigenes, ['rom']);
  assert.deepEqual(info.reiche, []);
  assert.equal(info.voelker.length, 20);
  const nach = Object.fromEntries(info.voelker.map(v => [v.id, v]));
  for (const id of ['etrusker', 'roemer']) {
    const v = nach[id];
    assert.equal(v.bekannt, true);
    assert.equal(v.angreifbar, true);
    assert.ok(v.staerkeVon > 0 && v.staerkeBis > v.staerkeVon, id + ' Spanne');
    assert.ok(v.eigenheit && v.merkmale.length && v.tribut);
  }
  assert.equal(nach.etrusker.haltung, 'feindlich');
  assert.equal(nach.etrusker.richtung, 'norden');
  const g = nach.gallier;
  assert.equal(g.bekannt, false);
  assert.equal(g.angreifbar, false);
  assert.equal(g.staerkeVon, null);
  assert.equal(g.eigenheit, null);
  assert.ok(g.name && g.ort && g.reisetage);
  /* Wird Etrurien tributpflichtig, rücken Gallier und Illyrer ins Licht */
  z.welt.voelker.etrusker.haltung = 'tribut';
  z.welt.voelker.etrusker.loyalitaet = 60;
  const info2 = weltInfo(z);
  assert.deepEqual(info2.eigenes, ['rom', 'etrusker']);
  const nach2 = Object.fromEntries(info2.voelker.map(v => [v.id, v]));
  assert.equal(nach2.gallier.bekannt, true);
  assert.equal(nach2.gallier.angreifbar, true);
  assert.equal(nach2.illyrer.angreifbar, true);
  assert.equal(nach2.etrusker.angreifbar, false);
  assert.equal(nach2.etrusker.loyalitaet, 60);
  assert.equal(nach2.germanen.bekannt, false);
});

test('Lesefunktionen verändern nichts und kommen ohne laufenden Überfall/Feldzug mit null', () => {
  const z = neuerZustand();
  const vorher = JSON.stringify(z);
  assert.equal(ueberfallInfo(z), null);
  assert.equal(feldzugInfo(z), null);
  assert.deepEqual(berichte(z), []);
  const v = verteidigungInfo(z);
  assert.ok(v.wert > 0);
  assert.deepEqual(v.tipps.slice(0, 3), ['keine-wachen', 'kein-ring', 'kein-turm']);
  weltInfo(z); kannAngreifen(z, 'etrusker', { wache: 1 }); vorschauAngriff(z, 'etrusker', { wache: 3 }, 'keil');
  assert.equal(JSON.stringify(z), vorher);
});

/* ------------------------------------------------------------------ Texte */

test('Texte: jede Formation, jedes Merkmal, jeder Tipp, Grund und Ereignis-Code hat einen Text', () => {
  const fehlt = [];
  const pruefe = k => { if (!TEXTE_WELT[k]) fehlt.push(k); };
  for (const f of FORMATION_IDS) { pruefe('formation.' + f); pruefe('formation.' + f + '.satz'); }
  for (const m in MERKMALE) { pruefe('merkmal.' + m); pruefe('merkmal.' + m + '.satz'); }
  for (const t of ['keine-wachen', 'wenig-wachen', 'kein-ring', 'kein-turm', 'lager-aussen', 'armee-unterwegs']) pruefe('tipp.' + t);
  for (const g of ['unbekannt', 'forum-stufe', 'schon-tribut', 'feldzug-laeuft', 'nicht-angreifbar', 'keine-truppen', 'zu-wenig-soldaten', 'formation-unbekannt', 'beschaedigt']) pruefe('grund.' + g);
  for (const c of ['schlecht', 'offen', 'gut']) pruefe('chance.' + c);
  for (const r of ['norden', 'osten', 'sueden', 'westen']) { pruefe('richtung.' + r); pruefe('aus.' + r); }
  for (const h of ['feindlich', 'neutral', 'tribut']) pruefe('haltung.' + h);
  /* Ereignisse: alle Lagen durchspielen */
  let i = 0;
  const rnd = () => ((i++ * 0.37) % 1);
  for (const formation in FORMATIONEN) for (const m in MERKMALE) for (const [eigene, gegner] of [[10, 5], [5, 10]]) {
    for (const s of kaempfe({ eigene, gegner, rnd, art: 'feldzug', merkmale: [m], formation }).verlauf) pruefe('ereignis.' + s.ereignis);
  }
  for (const [tuerme, ring] of [[0, false], [1, true]]) for (const [eigene, gegner] of [[10, 5], [5, 10]]) {
    for (const s of kaempfe({ eigene, gegner, rnd, art: 'ueberfall', tuerme, ring }).verlauf) pruefe('ereignis.' + s.ereignis);
  }
  assert.deepEqual([...new Set(fehlt)], []);
  assert.equal(textWelt('meldung.ueberfall-angekuendigt', { volk: 'Etrusker', richtung: textWelt('aus.norden') }),
    'Eine Armee der Etrusker kommt aus Norden. Sie ist morgen hier.');
  assert.equal(textWelt('gibt.es.nicht'), 'gibt.es.nicht');
  for (const k in TEXTE_WELT) assert.ok(!/!!/.test(TEXTE_WELT[k]), 'keine Ausrufezeichen-Flut: ' + k);
});

/* ------------------------------------------------------------------ KI über die Jahre */

test('KI: Völker wachsen (gedeckelt), unterwerfen sich gegenseitig, es entstehen höchstens 3 Reiche', async () => {
  const { taktWelt } = await import('../src/welt/welt.js');
  const { bus } = await import('../src/kern/bus.js');
  const { WELT } = await import('../src/daten/welt.js');
  let reicheGesehen = 0;
  for (let saat = 1; saat <= 5; saat++) {
    const z = neuerZustand();
    z.welt.saat = saat;
    z.lager = {};                                   // arm: keine Überfälle, nur die KI
    const unterworfen = [];
    const ab = bus.an('volk-unterworfen', d => unterworfen.push({ ...d, tag: z.welt.tag }));
    try { for (let tag = 1; tag <= 240; tag++) { z.zeit.takt = tag * TAKTE_PRO_TAG; taktWelt(z); } } finally { ab(); }
    const info = weltInfo(z);
    assert.ok(info.reiche.length <= WELT.ki.reicheHoechstens);
    const rivale = z.welt.rivale && z.welt.rivale.volk;          // der Rivale wächst nach eigenem Plan (KONZEPT 14.2, test/diplomatie.test.js)
    for (const r of info.reiche) if (r.herr !== rivale) assert.ok(r.mitglieder.length - 1 <= WELT.ki.untertanenHoechstens);
    reicheGesehen += info.reiche.length;
    for (const u of unterworfen) {
      assert.ok(u.tag >= WELT.ki.unterwerfungAbTag);
      if (['etrusker', 'roemer'].includes(u.volk)) assert.ok(u.tag >= WELT.ki.nachbarnSicherBisTag, 'Nachbarn bleiben anfangs frei');
    }
    for (const v of VOELKER) {
      const s = z.welt.voelker[v.id].staerke;
      if (v.id !== rivale) assert.ok(s <= v.staerke * WELT.ki.hoechstFaktor + 0.01, v.id + ' wächst nicht über den Deckel');
    }
    assert.deepEqual(JSON.parse(JSON.stringify(z.welt)), z.welt);
  }
  assert.ok(reicheGesehen >= 5, 'nach zehn Jahren gibt es Reiche (' + reicheGesehen + ' in 5 Welten)');
});
