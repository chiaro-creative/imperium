/* Bedienung B: Absicherung der Fehlerbehebungen nach den Testrunden (ohne Browser). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { text, hatText } from '../src/texte.js';
import { tafelText, gruppeName } from '../src/ui/format.js';
import { GEBAEUDE, GRUPPEN } from '../src/daten/gebaeude.js';
import { rekruten, stelleVon } from '../src/ui/fenster-kaserne.js';

const WURZEL = new URL('../', import.meta.url);

async function alleDateien(ordner) {
  const aus = [];
  for (const e of await readdir(new URL(ordner, WURZEL), { withFileTypes: true })) {
    const pfad = ordner + e.name;
    if (e.isDirectory()) aus.push(...await alleDateien(pfad + '/'));
    else aus.push(pfad);
  }
  return aus;
}

async function swListe() {
  const quelle = await readFile(new URL('sw.js', WURZEL), 'utf8');
  const block = quelle.slice(quelle.indexOf('const DATEIEN = ['), quelle.indexOf('];', quelle.indexOf('const DATEIEN = [')));
  return [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
}

test('sw.js lädt beim Einrichten jede Datei des Spiels (Betrieb ohne Netz nach dem ersten Laden)', async () => {
  const liste = await swListe();
  const noetig = [...await alleDateien('src/'), ...await alleDateien('icons/'), 'index.html', 'manifest.webmanifest'];
  const fehlt = noetig.filter(p => !liste.includes(p));
  assert.deepEqual(fehlt, [], 'In sw.js (DATEIEN) fehlen – bitte eintragen und VERSION erhöhen: ' + fehlt.join(', '));
  for (const p of liste) {
    assert.ok(!p.startsWith('/') && !/^https?:/.test(p), 'nur relative Pfade: ' + p);
    if (p !== './') await readFile(new URL(p, WURZEL));     // gibt es die Datei?
  }
  assert.ok(liste.includes('./'), 'die Startseite selbst');
});

test('Auftragstafel: Einzahl, Mehrzahl und keiner', () => {
  assert.equal(tafelText(1), text('karte.tafel-offen-1'));
  assert.equal(tafelText(0), text('karte.tafel-offen-0'));
  assert.equal(tafelText(3), text('karte.tafel-offen', { zahl: 3 }));
  assert.doesNotMatch(tafelText(1), /Aufträge hängen/);
});

test('Gebäudekarte nennt die Gruppe wie der Reiter im Baumenü', () => {
  for (const gr of GRUPPEN) assert.equal(gruppeName(gr.id), gr.name);
  for (const typ in GEBAEUDE) assert.ok(gruppeName(GEBAEUDE[typ].gruppe), 'Gruppe ohne Namen: ' + typ);
  assert.equal(gruppeName('gibt-es-nicht'), '');
});

test('jedes Wort der Bauleiste (Rückfall in baumodus.js) steht auch in texte.js', async () => {
  const quelle = await readFile(new URL('src/ui/baumodus.js', WURZEL), 'utf8');
  const start = quelle.indexOf('const ERSATZ = {');
  const block = quelle.slice(start, quelle.indexOf('\n};', start));
  const schluessel = [...block.matchAll(/'(bauleiste\.[a-z0-9-]+)'\s*:/g)].map(m => m[1]);
  assert.ok(schluessel.length > 20, 'ERSATZ in baumodus.js nicht gefunden');
  assert.deepEqual(schluessel.filter(s => !hatText(s)), []);
});

test('Senats-Leiste: jeder Hinweis der Aufträge hat einen kurzen Satz', () => {
  for (const h of ['lager-voll']) {
    assert.ok(hatText('leiste.hinweis-' + h), 'leiste.hinweis-' + h);
    assert.ok(text('leiste.hinweis-' + h).length <= 50, 'zu lang für die Leiste');
  }
});

test('Gebäudekarte: Texte für Taverne ohne Wirt und pausiert, keine Kommazahl bei Deko', async () => {
  assert.ok(hatText('karte.vergnuegen-kein-wirt'));
  assert.ok(hatText('karte.vergnuegen-pausiert'));
  const karte = await readFile(new URL('src/ui/karte.js', WURZEL), 'utf8');
  assert.doesNotMatch(karte, /deko\.zufriedenheit/);
  assert.doesNotMatch(karte, /GRUPPE_NAME/);
});

test('Kaserne: „Abbrechen“ trifft den Rekruten, auch wenn die Schlange aufgerückt ist', () => {
  const kaserne = { typ: 'kaserne', ausbildung: [{ einheit: 'wache', einwohner: 11 }, { einheit: 'wache', einwohner: 12 }] };
  const z = { gebaeude: [kaserne] };
  assert.deepEqual(rekruten(z), [11, 12]);
  assert.equal(stelleVon(z, 12, 1), 1);
  /* Der Erste ist fertig, ein gleicher Rekrut kommt hinten dazu – die Liste heißt wieder „wache,wache“ */
  kaserne.ausbildung = [{ einheit: 'wache', einwohner: 12 }, { einheit: 'wache', einwohner: 13 }];
  assert.equal(stelleVon(z, 12, 1), 0, 'der Knopf von Rekrut 12 muss jetzt Stelle 0 abbrechen, nicht 13');
  assert.equal(stelleVon(z, 11, 0), -1, 'schon fertig: nichts abbrechen');
  assert.equal(stelleVon(z, null, 1), 1, 'ohne ID: alte Stelle');
  assert.deepEqual(rekruten({ gebaeude: [] }), []);
});
