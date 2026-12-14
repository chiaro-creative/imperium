/* Einführung: Jede Zeile, die Decimus sagen soll, gibt es auch – in allen drei Kapiteln (Dorf, Truppe, Feldzug). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { text } from '../src/texte.js';

const quelle = readFileSync(new URL('../src/ui/tutorial.js', import.meta.url), 'utf8');

test('Tutorial: alle Textschlüssel aus tutorial.js stehen in texte.js', () => {
  const schluessel = [...new Set(quelle.match(/'tut\.[a-z0-9-]+'/g).map(s => s.slice(1, -1)))];
  assert.ok(schluessel.length > 40, 'nur ' + schluessel.length + ' Schlüssel gefunden');
  for (const k of schluessel) {
    const t = text(k, { name: 'Etrusker', von: 1, bis: 2, angriff: 3, verteidigung: 4 });
    assert.ok(t && t !== k && !t.includes('{'), 'Text fehlt oder Platzhalter offen: ' + k + ' → ' + t);
  }
});

test('Tutorial: Karte, Truppe und Feldzug sind als Kapitel angelegt', () => {
  for (const wort of ["art: 'karte'", "truppe: [", "feldzug: [", "'welt-volk'", 'pruefeStart']) assert.ok(quelle.includes(wort), wort);
});
