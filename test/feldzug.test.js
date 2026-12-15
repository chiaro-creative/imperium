/* Tests der eigenen Feldzüge: Prüfung, Ausrücken mit Proviant, Marsch, Kampf, Heimweg, Heimkehr, Tribut,
   Formationen, Balance-Anker, Determinismus, Laden unterwegs, drei Spieljahre am Stück.
   Aufruf: node --test test/feldzug.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { WELT } from '../src/daten/welt.js';
import { soldaten } from '../src/dorf/militaer.js';
import {
  taktWelt, kannAngreifen, schickeArmee, feldzugInfo, vorschauAngriff, armeeStaerke, berichte, verteidigungInfo, weltInfo
} from '../src/welt/welt.js';
import { kaempfe, armeeWert } from '../src/welt/kampf.js';

const T = TAKTE_PRO_TAG;
const kopie = z => JSON.parse(JSON.stringify(z));

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

function bis(z, takt) { z.zeit.takt = takt; taktWelt(z); }

function soldat(z, einheit = 'wache') {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  return e;
}

/** Dorf auf Forum 2 nach etwa einem Jahr: Etrusker so stark wie nach einem Jahr Wachstum, n Wachen, Brot. */
function dorfMitWachen(n = 8, saat = 1) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 2;
  z.zeit.takt = 25 * T + 300;                     // Jahr 2, Frühling, 2. Tag (kein Winter)
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.staerke = 12 * 1.005 ** 24;
  Object.assign(z.lager, { brot: 100 });
  for (let i = 0; i < n; i++) soldat(z);
  return z;
}

/** Alle anderen Völker so schwach, dass niemand das Dorf überfällt (für Tests, die das Lager zählen). */
function ruhigeNachbarn(z) { for (const id in z.welt.voelker) if (id !== 'etrusker') z.welt.voelker[id].staerke = 1; }

/** Lässt die Welt Takt für Takt laufen, bis fn() wahr ist (höchstens grenze Takte). */
function laufeBis(z, fn, grenze = 20 * T) {
  for (let i = 0; i < grenze && !fn(); i++) bis(z, z.zeit.takt + 1);
}

/* ------------------------------------------------------------------ Prüfung */

test('kannAngreifen: alle Gründe', () => {
  const z = dorfMitWachen(4);
  assert.deepEqual(kannAngreifen(z, 'etrusker', { wache: 4 }), { ok: true });
  assert.deepEqual(kannAngreifen(z, 'etrusker'), { ok: true }, 'ohne Truppen: nur das Ziel');
  assert.equal(kannAngreifen(z, 'atlantis', { wache: 1 }).grund, 'unbekannt');
  assert.equal(kannAngreifen(z, 'rom', { wache: 1 }).grund, 'unbekannt');
  assert.equal(kannAngreifen(z, 'gallier', { wache: 1 }).grund, 'nicht-angreifbar');
  assert.equal(kannAngreifen(z, 'etrusker', {}).grund, 'keine-truppen');
  assert.equal(kannAngreifen(z, 'etrusker', { wache: 0 }).grund, 'keine-truppen');
  assert.equal(kannAngreifen(z, 'etrusker', { ritter: 2 }).grund, 'unbekannt');
  assert.equal(kannAngreifen(z, 'etrusker', { wache: -1 }).grund, 'unbekannt');
  assert.equal(kannAngreifen(z, 'etrusker', null).grund, 'keine-truppen');
  assert.deepEqual(kannAngreifen(z, 'etrusker', { wache: 6, speertraeger: 1 }),
    { ok: false, grund: 'zu-wenig-soldaten', fehlt: { wache: 2, speertraeger: 1 } });
  z.forum.stufe = 1;
  assert.deepEqual(kannAngreifen(z, 'etrusker', { wache: 1 }), { ok: false, grund: 'forum-stufe', abForum: 2 });
  z.forum.stufe = 2;
  z.welt.voelker.roemer.haltung = 'tribut'; z.welt.voelker.roemer.loyalitaet = 50;
  assert.equal(kannAngreifen(z, 'roemer', { wache: 1 }).grund, 'schon-tribut');
  assert.equal(schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 1 }, formation: 'igel' }).grund, 'formation-unbekannt');
  assert.ok(schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 1 } }).ok);
  assert.equal(kannAngreifen(z, 'etrusker', { wache: 1 }).grund, 'feldzug-laeuft');
  assert.equal(schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 1 } }).grund, 'feldzug-laeuft');
  assert.equal(schickeArmee(z).ok, false, 'ohne Angaben kein Fehler');
});

/* ------------------------------------------------------------------ Ablauf */

test('Feldzug: ausrücken (Soldaten und Brot fehlen im Dorf), Marsch, Kampf bei Ankunft, Heimweg, Heimkehr', () => {
  const z = dorfMitWachen(8, 3);
  const start = z.zeit.takt, einwohner = z.einwohner.length, vertVorher = verteidigungInfo(z).wert;
  const ev = lausche(['feldzug-gestartet'], () => {
    const r = schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 8 }, formation: 'keil' });
    assert.equal(r.ok, true);
    assert.equal(r.feldzug.phase, 'hin');
  });
  assert.equal(ev.length, 1);
  /* Soldaten sind weg, Proviant genommen (8 Soldaten × 1 Tag) */
  assert.equal(soldaten(z).wache, 0);
  assert.equal(z.einwohner.length, einwohner - 8);
  assert.equal(z.lager.brot, 100 - 8);
  assert.ok(verteidigungInfo(z).wert < vertVorher);
  assert.ok(verteidigungInfo(z).tipps.includes('armee-unterwegs'));
  const f = feldzugInfo(z);
  assert.deepEqual(f.trupps, { wache: 8 });
  assert.equal(f.formation, 'keil');
  assert.equal(f.reisetage, 1);
  assert.equal(f.restTakte, T);
  assert.deepEqual(f.proviant, { bedarf: 8, mit: 8, faktor: 1 });
  /* Marsch: kurz vor Ankunft noch kein Kampf */
  const vorher = lausche(['feldzug-kampf'], () => bis(z, start + T - 1));
  assert.deepEqual(vorher, []);
  const kampf = lausche(['feldzug-kampf', 'volk-tributpflichtig'], () => bis(z, start + T));
  const b = kampf[0].daten.bericht;
  assert.equal(b.art, 'feldzug');
  assert.equal(b.volk, 'etrusker');
  assert.equal(b.formation, 'keil');
  assert.ok(b.verlauf.length >= 4 && b.verlauf.length <= 8);
  for (const s of b.verlauf) assert.ok(typeof s.eigene === 'number' && typeof s.gegner === 'number' && typeof s.ereignis === 'string');
  assert.deepEqual(berichte(z)[0], b);
  const zurueck = feldzugInfo(z);
  assert.equal(zurueck.phase, 'zurueck');
  assert.equal(zurueck.restTakte, T);
  const gefallen = Object.values(b.verluste).reduce((s, n) => s + n, 0);
  assert.equal(zurueck.trupps.wache || 0, 8 - gefallen);
  /* Heimweg: kurz vor der Heimkehr noch niemand da */
  bis(z, start + 2 * T - 1);
  assert.equal(soldaten(z).wache, 0);
  const heim = lausche(['feldzug-heimgekehrt'], () => bis(z, start + 2 * T));
  assert.equal(heim.length, 1);
  assert.equal(feldzugInfo(z), null);
  assert.equal(soldaten(z).wache, 8 - gefallen);
  assert.deepEqual(heim[0].daten.heimgekehrt, gefallen < 8 ? { wache: 8 - gefallen } : {});
  for (const e of z.einwohner.filter(e => e.rolle === 'soldat')) {
    assert.equal(e.sichtbar, true);
    assert.equal(e.heim, null, 'Wohnung verteilt dorf/einwohner.js neu');
    assert.ok(e.y < 4 * 32, 'kommen von Norden (aus Etrurien) herein');
  }
  /* Ist es ein Sieg, kommt die Beute mit heim */
  if (b.sieg) assert.ok(heim[0].daten.beute.muenzen > 0);
});

test('Proviant: im Winter doppelt; zu wenig Brot macht die Armee schwächer', () => {
  const z = dorfMitWachen(8);
  z.zeit.takt = 19 * T + 300;                     // Winter Jahr 1
  const v = vorschauAngriff(z, 'etrusker', { wache: 8 });
  assert.equal(v.proviant.bedarf, 16);
  assert.equal(v.proviant.winter, true);
  z.lager.brot = 4;
  const knapp = vorschauAngriff(z, 'etrusker', { wache: 8 });
  assert.ok(knapp.proviant.faktor < 1 && knapp.proviant.faktor >= WELT.feldzug.proviantMindest);
  assert.ok(knapp.eigene < v.eigene);
  schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 8 } });
  assert.equal(z.lager.brot, 0, 'nimmt, was da ist');
  assert.equal(feldzugInfo(z).proviant.mit, 4);
});

test('Sieg macht tributpflichtig, Tribut kommt zu Beginn der nächsten Jahreszeit ins Lager', () => {
  let z = null, saat = 0;
  do { z = dorfMitWachen(10, ++saat); ruhigeNachbarn(z); schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 10 }, formation: 'keil' }); laufeBis(z, () => !z.welt.feldzug); }
  while (!berichte(z)[0].sieg && saat < 20);
  assert.ok(berichte(z).find(b => b.art === 'feldzug').sieg, 'mit 10 Wachen im Keil gewonnen');
  const e = z.welt.voelker.etrusker;
  assert.equal(e.haltung, 'tribut');
  assert.ok(e.loyalitaet >= WELT.feldzug.tributLoyalitaet && e.loyalitaet <= WELT.feldzug.tributLoyalitaet + 2, 'frisch unterworfen');
  assert.ok(e.staerke < 12);
  assert.deepEqual(weltInfo(z).eigenes, ['rom', 'etrusker']);
  assert.equal(kannAngreifen(z, 'gallier', { wache: 1 }).ok, true, 'jetzt grenzt Gallien an dein Gebiet');
  /* bis zur nächsten Jahreszeit (Tag 30 = Sommer Jahr 2) */
  const weizen = z.lager.weizen || 0;
  const tribut = lausche(['tribut-erhalten'], () => laufeBis(z, () => z.zeit.takt >= 30 * T + 5, 10 * T));
  assert.equal(tribut.length, 1);
  assert.deepEqual(tribut[0].daten.liste, [{ volk: 'etrusker', waren: { weizen: 20, ton: 10, muenzen: 5 } }]);
  assert.equal(z.lager.weizen, weizen + 20);
  const b = berichte(z)[0];
  assert.equal(b.art, 'tribut');
  assert.equal(b.volk, 'etrusker');
  /* Loyalität: mit 10 Wachen stark genug, sie steigt */
  assert.ok(z.welt.voelker.etrusker.loyalitaet > WELT.feldzug.tributLoyalitaet);
});

test('Tribut: was nicht ins Lager passt, verfällt; Loyalität sinkt ohne Armee, unter 20 Warnung, bei 0 fällt das Volk ab', () => {
  const z = dorfMitWachen(0);
  const e = z.welt.voelker.etrusker;
  e.haltung = 'tribut'; e.loyalitaet = 22;
  ruhigeNachbarn(z);
  z.lager.weizen = 255;                           // Lager fasst 270 (Forum 120 + Lager 150)
  const ev = lausche(['tribut-erhalten', 'tribut-wackelt', 'volk-abgefallen'], () => {
    for (let tag = 26; tag <= 50; tag++) bis(z, tag * T + 10);
  });
  const t = ev.find(x => x.name === 'tribut-erhalten').daten;
  assert.equal(t.waren.weizen, 15);
  assert.equal(t.verfallen.weizen, 5);
  assert.equal(ev.filter(x => x.name === 'tribut-wackelt').length, 1);
  assert.equal(ev.filter(x => x.name === 'volk-abgefallen').length, 1);
  assert.equal(e.haltung, 'feindlich');
  assert.equal(e.loyalitaet, null);
  /* Abfall an Tag 47 (Winter); danach darf das feindliche Volk im Frühling überfallen (KONZEPT 14.8) */
  assert.ok(berichte(z).some(b => b.art === 'abfall'));

});

test('Niederlage: Verluste, Überlebende kehren heim, das Volk bleibt feindlich', () => {
  const z = dorfMitWachen(3, 2);
  z.welt.voelker.roemer.staerke = 30;
  schickeArmee(z, { ziel: 'roemer', trupps: { wache: 3 } });
  laufeBis(z, () => !z.welt.feldzug);
  const b = berichte(z)[0];
  assert.equal(b.sieg, false);
  assert.equal(z.welt.voelker.roemer.haltung, 'feindlich');
  const gefallen = Object.values(b.verluste).reduce((s, n) => s + n, 0);
  assert.ok(gefallen >= 1);
  assert.equal(soldaten(z).wache, 3 - gefallen);
});

/* ------------------------------------------------------------------ Formationen und Balance */

test('Formationen wirken nachvollziehbar gegen Merkmale', () => {
  const t = { wache: 10 };
  const wert = (formation, merkmale) => armeeWert(t, { formation, merkmale }).wert;
  assert.equal(wert('linie', ['mauern']), 20);
  assert.ok(wert('keil', ['mauern']) > wert('linie', ['mauern']), 'Keil gegen Mauern');
  assert.ok(wert('schildkroete', ['bogen']) > wert('linie', ['bogen']), 'Schildkröte gegen Pfeile');
  assert.ok(wert('schildkroete', ['reiter']) < wert('linie', ['reiter']), 'Schildkröte schwach gegen Reiter');
  assert.ok(wert('zange', ['phalanx']) > wert('linie', ['phalanx']), 'Zange gegen Phalanx');
  assert.ok(armeeWert({ wache: 6 }, { formation: 'zange', merkmale: ['phalanx'] }).wert < armeeWert({ wache: 6 }, { formation: 'linie', merkmale: ['phalanx'] }).wert * 1.2,
    'mit wenig Truppen bringt die Zange kaum etwas');
  assert.ok(wert('aufgeloest', ['elefanten']) > wert('linie', ['elefanten']), 'aufgelöst gegen Elefanten');
  assert.ok(wert('aufgeloest', ['viele']) < wert('linie', ['viele']), 'aufgelöst schwach gegen Massen');
  assert.ok(armeeWert({ speertraeger: 5 }, { merkmale: ['reiter'] }).wert > armeeWert({ speertraeger: 5 }).wert, 'Speerträger gegen Reiter');
  assert.equal(armeeStaerke(null, { wache: 3, speertraeger: 2 }), 12);   // Speerträger seit 13.3: Angriff 3, Verteidigung 5
});

test('Balance: Etrusker sind nach einem Jahr mit 8 Wachen (Keil) schlagbar, mit 3 nicht; Römer sind deutlich schwerer', () => {
  const siege = (n, ziel, formation) => {
    let s = 0;
    for (let saat = 1; saat <= 30; saat++) {
      const z = dorfMitWachen(n, saat);
      schickeArmee(z, { ziel, trupps: { wache: n }, formation });
      laufeBis(z, () => z.welt.feldzug?.phase !== 'hin');
      if (berichte(z)[0].sieg) s++;
    }
    return s;
  };
  assert.ok(siege(8, 'etrusker', 'keil') >= 26, '8 Wachen im Keil gewinnen fast immer');
  assert.ok(siege(10, 'etrusker', 'linie') >= 24, '10 Wachen in Linie gewinnen meist');
  assert.ok(siege(3, 'etrusker', 'keil') <= 3, '3 Wachen verlieren');
  assert.ok(siege(8, 'roemer', 'keil') <= 2, 'die Römer sind mit 8 Wachen nicht zu schlagen');
  /* die Vorschau sagt dasselbe */
  const z = dorfMitWachen(8);
  assert.equal(vorschauAngriff(z, 'etrusker', { wache: 8 }, 'keil').chance, 'gut');
  assert.equal(vorschauAngriff(z, 'etrusker', { wache: 3 }, 'keil').chance, 'schlecht');
  assert.equal(vorschauAngriff(z, 'roemer', { wache: 8 }, 'keil').chance, 'schlecht');
  const v = vorschauAngriff(z, 'etrusker', { wache: 8 }, 'linie');
  assert.equal(v.ok, true);
  assert.ok(v.gegnerVon < v.gegnerBis, 'ohne Späher nur eine Spanne');
  assert.equal(v.reisetage, 1);
  assert.equal(v.soldaten, 8);
  /* mit Späher (erkundetBis) genau */
  z.welt.voelker.etrusker.erkundetBis = z.zeit.takt + 100;
  const genau = vorschauAngriff(z, 'etrusker', { wache: 8 }, 'linie');
  assert.equal(genau.gegnerVon, genau.gegnerBis);
});

test('Kampfmodell: rein und deterministisch, Verlauf 4–8 Schritte', () => {
  const folge = () => { let a = 7; return () => { a = (a * 9301 + 49297) % 233280; return a / 233280; }; };
  const a = kaempfe({ eigene: 20, gegner: 15, rnd: folge(), art: 'feldzug', merkmale: ['mauern'], formation: 'keil' });
  const b = kaempfe({ eigene: 20, gegner: 15, rnd: folge(), art: 'feldzug', merkmale: ['mauern'], formation: 'keil' });
  assert.deepEqual(a, b);
  assert.ok(a.verlauf.length >= 4 && a.verlauf.length <= 8);
  assert.equal(a.verlauf[0].ereignis, 'aufmarsch');
  assert.ok(a.verlauf.some(s => s.ereignis === 'tor-durchbrochen'));
  assert.ok(['gegner-flieht', 'rueckzug'].includes(a.verlauf.at(-1).ereignis));
});

test('Determinismus: gleicher Zustand, gleicher Feldzug', () => {
  const a = dorfMitWachen(7, 11);
  const b = kopie(a);
  for (const z of [a, b]) { schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 7 }, formation: 'linie' }); laufeBis(z, () => !z.welt.feldzug); }
  assert.deepEqual(a.welt, b.welt);
  assert.deepEqual(a.lager, b.lager);
  assert.deepEqual(a.einwohner, b.einwohner);
});

test('Speichern und Laden mitten im Feldzug: die Soldaten gehen nicht verloren, IDs bleiben eindeutig', () => {
  const z = dorfMitWachen(6, 4);
  const ids = z.einwohner.filter(e => e.rolle === 'soldat').map(e => e.id).sort((x, y) => x - y);
  schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 6 } });
  const geladen = migriere(kopie(z));
  assert.ok(geladen.welt.feldzug && geladen.welt.feldzug.leute.length === 6);
  assert.ok(geladen.naechsteId > Math.max(...ids));
  laufeBis(geladen, () => !geladen.welt.feldzug);
  const zurueck = geladen.einwohner.filter(e => e.rolle === 'soldat').map(e => e.id);
  const gefallen = Object.values(berichte(geladen)[0].verluste).reduce((s, n) => s + n, 0);
  assert.equal(zurueck.length, 6 - gefallen);
  for (const id of zurueck) assert.ok(ids.includes(id));
});

/* ------------------------------------------------------------------ Dauerlauf */

test('Drei Spieljahre mit spuleVor: keine Fehler, reines JSON, vertretbare Laufzeit', () => {
  const z = neuerZustand();
  const start = performance.now();
  spuleVor(z, 72 * T);
  const ms = performance.now() - start;
  console.log('    3 Spieljahre (' + 72 * T + ' Takte) in ' + Math.round(ms) + ' ms, ' + z.welt.berichte.length + ' Berichte, Reiche: ' +
    JSON.stringify(weltInfo(z).reiche.map(r => r.mitglieder)));
  assert.deepEqual(kopie(z), z, 'nur JSON, kein NaN/undefined');
  assert.equal(z.welt.erster.stand, 'vorbei');
  assert.ok(z.welt.berichte.some(b => b.art === 'ueberfall'), 'der erste Überfall kam');
  assert.ok(ms < 20000, 'zu langsam: ' + ms);
  /* Welt-Takt allein: 24 Spieltage */
  const z2 = neuerZustand();
  const t0 = performance.now();
  for (let i = 0; i < 24 * T; i++) { z2.zeit.takt++; taktWelt(z2); }
  const msWelt = performance.now() - t0;
  console.log('    Welt-Takt allein: ' + (24 * T) + ' Takte in ' + msWelt.toFixed(1) + ' ms');
  assert.ok(msWelt < 500);
});
