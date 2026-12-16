/* index.html wartet beim Wechsel auf eine neue Fassung, bis deren Dateien ganz da sind. Dazu muss sie wissen, welche sie ist. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lies = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('FASSUNG in index.html ist dieselbe wie VERSION in sw.js', () => {
  const seite = /const FASSUNG = '([^']+)'/.exec(lies('index.html'))?.[1], arbeiter = /const VERSION = '([^']+)'/.exec(lies('sw.js'))?.[1];
  assert.ok(seite);
  assert.equal(seite, arbeiter);
});
