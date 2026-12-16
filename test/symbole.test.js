/* Tests des Symbol-Teams: Vollständigkeit und Form der Symbolkarten, Rangfolge der Hinweiszeichen. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAREN } from '../src/daten/waren.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { PAL } from '../src/grafik/palette.js';
import { KARTEN, ERSATZ, BEDIEN_SYMBOLE } from '../src/grafik/symbol-karten.js';
import { fertigeKarte, hatSymbol, SYMBOL_NAMEN } from '../src/grafik/symbole.js';
import { waehleZeichen, blasenMassstab, ZEICHEN_NAMEN, ZEICHEN_KARTEN } from '../src/grafik/zeichen.js';

test('jede Ware hat ein Symbol', () => {
  for (const ware of Object.keys(WAREN)) assert.ok(hatSymbol(ware), 'Symbol fehlt für Ware ' + ware);
});

test('jedes verlangte Bedien-Symbol ist da', () => {
  const verlangt = ['einwohner', 'zufrieden', 'neutral', 'unzufrieden', 'essen', 'sicherheit', 'vergnuegen',
    'sonne', 'mond', 'fruehling', 'sommer', 'herbst', 'winter', 'bauen', 'weltkarte', 'armee', 'auftraege', 'menue', 'lager',
    'hammer', 'versetzen', 'abriss', 'ausbau', 'pause', 'weiter', 'tempo1', 'tempo2', 'schlafen', 'ok', 'abbruch', 'schloss',
    'weg', 'saeen', 'ernten', 'zeit'];
  for (const name of verlangt) {
    assert.ok(hatSymbol(name), 'Symbol fehlt: ' + name);
    assert.ok(BEDIEN_SYMBOLE.includes(name), 'nicht in BEDIEN_SYMBOLE: ' + name);
  }
});

test('alle Karten sind 16×16 und benutzen nur Farben der Palette', () => {
  for (const [name, karte] of [...Object.entries(KARTEN), ['(Ersatz)', ERSATZ]]) {
    assert.equal(karte.length, 16, name + ': 16 Zeilen');
    karte.forEach((zeile, y) => {
      assert.equal(zeile.length, 16, name + ', Zeile ' + y + ': 16 Zeichen, sind ' + zeile.length);
      for (const z of zeile) assert.ok(z === '.' || PAL[z], name + ', Zeile ' + y + ': unbekannte Farbe „' + z + '“');
    });
  }
});

test('ringsum bleibt Platz für den Umriss, kein Symbol ist leer oder winzig', () => {
  for (const name of SYMBOL_NAMEN) {
    const karte = KARTEN[name];
    let farbig = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const z = karte[y][x];
      if (z === '.') continue;
      farbig++;
      if (z !== 'k') assert.ok(x > 0 && x < 15 && y > 0 && y < 15, name + ': Farbe am Rand bei ' + x + ',' + y + ' (Umriss hätte keinen Platz)');
    }
    assert.ok(farbig >= 40, name + ': nur ' + farbig + ' Pixel');
  }
});

test('der Umriss wird gesetzt, unbekannte Namen geben das Ersatzsymbol', () => {
  const brot = fertigeKarte('brot');
  assert.equal(brot.length, 16);
  assert.ok(brot.every(zeile => zeile.length === 16));
  assert.ok(brot.join('').includes('k'));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (KARTEN.brot[y][x] !== '.') assert.equal(brot[y][x], KARTEN.brot[y][x]);
  }
  assert.deepEqual(fertigeKarte('gibt-es-nicht'), fertigeKarte(undefined));
  assert.notDeepEqual(fertigeKarte('gibt-es-nicht'), brot);
});

test('keine zwei Symbole sind gleich', () => {
  const gesehen = new Map();
  for (const name of SYMBOL_NAMEN) {
    const bild = KARTEN[name].join('');
    assert.ok(!gesehen.has(bild), name + ' sieht aus wie ' + gesehen.get(bild));
    gesehen.set(bild, name);
  }
});

/* ---------- Hinweiszeichen ---------- */

const feldLeer = { phase: 'leer', wachstum: 0, fortschritt: 0, kannSaeen: false, kannErnten: false, grund: null };
const betriebOk = { laeuft: true, grund: null, fehlt: [], fortschritt: 0.3, leistung: 1, rezept: null };
const geb = (typ, mehr = {}) => ({ id: 1, typ, x: 20, y: 20, stufe: 1, status: 'aktiv', rest: 0, an: true, arbeiter: [7], ...mehr });
const zeichen = (g, feld, betrieb, auftrag = false) => waehleZeichen(g, GEBAEUDE[g.typ], feld, betrieb, auftrag);

test('Zeichen: Felder zeigen Ernten vor allem anderen; gesät wird von selbst, dafür gibt es kein Zeichen', () => {
  assert.equal(zeichen(geb('weizenfeld'), { ...feldLeer, phase: 'reif', kannErnten: true }, null), 'ernten');
  assert.equal(zeichen(geb('weizenfeld'), { ...feldLeer, kannSaeen: true }, null), null);
  assert.equal(zeichen(geb('weizenfeld'), { ...feldLeer, phase: 'reif', kannErnten: true, kannSaeen: true, grund: 'keine-arbeiter' }, null), 'ernten');
  assert.equal(zeichen(geb('weinberg'), { ...feldLeer, grund: 'keine-arbeiter' }, null), 'arbeiter');
  assert.equal(zeichen(geb('olivenhain'), { ...feldLeer, phase: 'reif', grund: 'lager-voll' }, null), 'lager');
  assert.equal(zeichen(geb('weizenfeld'), { ...feldLeer, grund: 'falsche-jahreszeit' }, null), null);
  assert.equal(zeichen(geb('weizenfeld'), { ...feldLeer, phase: 'waechst', wachstum: 2, grund: 'nicht-reif' }, null), null);
});

test('Zeichen: Betriebe zeigen ihren Grund, laufende und schlafende nichts', () => {
  assert.equal(zeichen(geb('baeckerei'), null, betriebOk), null);
  assert.equal(zeichen(geb('baeckerei'), null, { ...betriebOk, laeuft: false, grund: 'nacht' }), null);
  assert.equal(zeichen(geb('baeckerei'), null, { ...betriebOk, laeuft: false, grund: 'fehlt-ware', fehlt: ['mehl'] }), 'ware');
  assert.equal(zeichen(geb('muehle'), null, { ...betriebOk, laeuft: false, grund: 'keine-arbeiter' }), 'arbeiter');
  assert.equal(zeichen(geb('saegewerk'), null, { ...betriebOk, laeuft: false, grund: 'lager-voll' }), 'lager');
  assert.equal(zeichen(geb('saegewerk'), null, { ...betriebOk, laeuft: false, grund: 'pausiert' }), 'pausiert');
  assert.equal(zeichen(geb('saegewerk', { an: false }), null, { ...betriebOk, laeuft: false, grund: 'keine-arbeiter' }), 'pausiert');
  assert.equal(zeichen(geb('taverne'), null, { ...betriebOk, laeuft: false, grund: 'keine-arbeiter' }), 'arbeiter');
});

test('Zeichen: Ausbau geht vor, Baustellen, Deko und Mauern bleiben frei', () => {
  assert.equal(zeichen(geb('haus', { status: 'ausbau' }), null, null), 'ausbau');
  assert.equal(zeichen(geb('forum', { status: 'ausbau' }), null, null), 'ausbau');
  assert.equal(zeichen(geb('baeckerei', { status: 'ausbau' }), null, { ...betriebOk, laeuft: false, grund: 'im-bau' }), 'ausbau');
  assert.equal(zeichen(geb('baeckerei', { status: 'bau' }), null, { ...betriebOk, laeuft: false, grund: 'im-bau' }), null);
  assert.equal(zeichen(geb('weizenfeld', { status: 'umzug' }), { ...feldLeer, kannSaeen: true }, null), null);
  for (const typ of ['palisade', 'steinmauer', 'tor', 'wachturm', 'graben', 'zypresse', 'busch', 'blumenbeet', 'bank', 'brunnen']) {
    assert.equal(zeichen(geb(typ), { ...feldLeer, kannSaeen: true }, { ...betriebOk, laeuft: false, grund: 'keine-arbeiter' }, true), null, typ);
  }
  assert.equal(zeichen(geb('haus'), null, null), null);
  assert.equal(zeichen(geb('lager'), null, null), null);
  assert.equal(waehleZeichen(geb('gibt-es-nicht'), undefined, null, null, false), null);
});

test('Zeichen: Auftragstafel meldet einen erfüllbaren Auftrag', () => {
  assert.equal(zeichen(geb('auftragstafel'), null, null, true), 'auftrag');
  assert.equal(zeichen(geb('auftragstafel'), null, null, false), null);
  assert.equal(zeichen(geb('haus'), null, null, true), null);
});

test('Zeichen: jedes Zeichen hat ein Bild aus 10×10 Pixeln in Palettenfarben', () => {
  for (const name of ZEICHEN_NAMEN) {
    const bilder = ZEICHEN_KARTEN[name];
    assert.ok(Array.isArray(bilder) && bilder.length >= 1, name);
    for (const karte of bilder) {
      assert.equal(karte.length, 10, name + ': 10 Zeilen');
      for (const zeile of karte) {
        assert.equal(zeile.length, 10, name + ': 10 Zeichen je Zeile');
        for (const z of zeile) assert.ok(z === '.' || PAL[z], name + ': unbekannte Farbe „' + z + '“');
      }
    }
  }
});

test('Zeichen: jede Feldfrucht hat ihr eigenes Ernte-Bild, jedes wählbare Zeichen ein Bild', () => {
  for (const [typ, def] of Object.entries(GEBAEUDE)) {
    if (def.feld) assert.ok(ZEICHEN_KARTEN['ernten-' + def.feld.ware], 'Ernte-Bild fehlt für ' + typ + ' (' + def.feld.ware + ')');
  }
  for (const name of ['ausbau', 'ernten', 'saeen', 'pausiert', 'arbeiter', 'lager', 'ware', 'auftrag']) {
    assert.ok(ZEICHEN_NAMEN.includes(name), 'Bild fehlt für Zeichen ' + name);
  }
});

test('Zeichen: Blasen bleiben bei jedem Zoom lesbar (mindestens 20 Punkte breit, höchstens dreifach, in der Übersicht höchstens doppelt)', () => {
  /* [Zoom, Gerätedichte, erwartete Vergrößerung] – iPhone hat Dichte 3, der PC meist 1 */
  for (const [zoom, dpr, k] of [[3, 3, 2], [6, 3, 1], [4, 3, 2], [2, 3, 2], [1, 3, 2], [1, 2, 2], [4, 2, 1], [2, 2, 2], [3, 2, 1], [1, 1, 2], [2, 1, 1], [3, 1, 1]]) {
    assert.equal(blasenMassstab(zoom, dpr), k, 'Zoom ' + zoom + ', Dichte ' + dpr);
  }
});
