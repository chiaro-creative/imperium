/* Bedienung B: Texte und Formatierung der Oberfläche (ohne Browser). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { text, hatText, TEXTE } from '../src/texte.js';
import { grundText, dauerText, warenText, warenNamenText, anteil } from '../src/ui/format.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { TAKTE_PRO_SEKUNDE } from '../src/kern/konstanten.js';

// ARCHITEKTUR §7
const GRUENDE = ['unbekannt', 'forum-stufe', 'einmalig', 'ausserhalb', 'belegt', 'zu-teuer', 'im-bau', 'nicht-moeglich',
  'forum', 'spaeter', 'hoechste-stufe', 'kein-weg', 'schon-weg', 'falsche-jahreszeit', 'schon-gesaet', 'nicht-reif',
  'keine-arbeiter', 'lager-voll', 'pausiert', 'fehlt-ware', 'nacht', 'keine-kaserne', 'keine-einwohner',
  'zu-viele-soldaten', 'noch-nicht-abend', 'nicht-erfuellbar', 'nicht-ablehnbar'];
const ZGRUENDE = ['essen-gut', 'essen-knapp', 'essen-fehlt', 'nur-getreide', 'wein', 'oel', 'sicher', 'unsicher',
  'keine-mauer', 'vergnuegen-gut', 'vergnuegen-fehlt', 'haeuser-ohne-vergnuegen', 'deko', 'winter'];
const MELDUNGEN = ['einwohner-zugezogen', 'einwohner-zieht-weg', 'brot-knapp', 'brot-aus', 'essen-aus',
  'volk-zufrieden', 'volk-unzufrieden', 'auftrag-erfuellbar'];

test('jeder grund-Code hat einen Text', () => {
  for (const g of GRUENDE) assert.ok(hatText('grund.' + g), 'grund.' + g);
});

test('jeder Grund der Zufriedenheit hat einen Text', () => {
  for (const g of ZGRUENDE) assert.ok(hatText('zgrund.' + g), 'zgrund.' + g);
});

test('jede Meldung der Spiellogik hat einen Text', () => {
  for (const m of MELDUNGEN) assert.ok(hatText('meldung.' + m), 'meldung.' + m);
});

test('jedes Gebäude hat eine Beschreibung', () => {
  for (const typ in GEBAEUDE) assert.ok(hatText('gebaeude.' + typ), 'gebaeude.' + typ);
});

test('Texte sind kurz, ohne Platzhalterreste und ohne Emojis', () => {
  for (const [schluessel, wert] of Object.entries(TEXTE)) {
    assert.equal(typeof wert, 'string', schluessel);
    assert.ok(wert.length > 0, schluessel);
    assert.ok(!/\p{Extended_Pictographic}/u.test(wert), 'Emoji in ' + schluessel);
  }
  assert.equal(text('meldung.brot-knapp', { brot: 4 }).includes('{'), false);
  assert.equal(text('zgrund.haeuser-ohne-vergnuegen', { zahl: 2, von: 5 }).includes('{'), false);
});

test('unbekannter Schlüssel fällt nicht um', () => {
  assert.equal(typeof text('gibt.es.nicht'), 'string');
  assert.equal(hatText('gibt.es.nicht'), false);
});

test('grundText nennt fehlende Waren, Forum-Stufe und Grenze', () => {
  const teuer = grundText({ ok: false, grund: 'zu-teuer', fehlt: { holz: 20, stein: 5 } });
  assert.match(teuer, /20 Holz/);
  assert.match(teuer, /5 Stein/);
  assert.match(grundText({ ok: false, grund: 'forum-stufe', abForum: 2 }), /2/);
  assert.match(grundText({ ok: false, grund: 'zu-viele-soldaten', grenze: 3 }), /3/);
  assert.equal(grundText({ ok: true }), '');
  assert.equal(grundText({ ok: false, grund: 'ganz-neu' }), text('grund.nicht-moeglich'));
});

test('warenText und warenNamenText', () => {
  assert.equal(warenText({ holz: 20, stein: 10 }), '20 ' + WAREN.holz.name + ', 10 ' + WAREN.stein.name);
  assert.equal(warenText({}), '');
  assert.equal(warenNamenText(['holz']), WAREN.holz.name);
  assert.match(warenNamenText(['holz', 'stein', 'brot']), / und /);
});

test('dauerText: Sekunden, Minuten, Tage', () => {
  assert.equal(dauerText(40 * TAKTE_PRO_SEKUNDE), text('dauer.sekunden', { zahl: 40 }));
  assert.equal(dauerText(0), text('dauer.sekunden', { zahl: 1 }));
  assert.equal(dauerText(180 * TAKTE_PRO_SEKUNDE), text('dauer.minuten', { zahl: 3 }));
  assert.equal(dauerText(TAKTE_PRO_TAG), text('dauer.tag'));
  assert.match(dauerText(TAKTE_PRO_TAG * 2.5), /2½/);
});

test('anteil bleibt zwischen 0 und 1', () => {
  assert.equal(anteil(-1), 0);
  assert.equal(anteil(NaN), 0);
  assert.equal(anteil(0.4), 0.4);
  assert.equal(anteil(3), 1);
});

test('jeder Text, den die Oberfläche fest anfragt, steht in texte.js', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const ordner = new URL('../src/ui/', import.meta.url);
  const fehlt = [];
  for (const datei of await readdir(ordner)) {
    if (!datei.endsWith('.js')) continue;
    const quelle = await readFile(new URL(datei, ordner), 'utf8');
    for (const [, schluessel] of quelle.matchAll(/\btext\('([a-z0-9.-]+)'\s*[,)]/g)) {
      if (!hatText(schluessel)) fehlt.push(datei + ': ' + schluessel);
    }
  }
  assert.deepEqual(fehlt, []);
});
