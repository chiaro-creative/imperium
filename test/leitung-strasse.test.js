import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude } from '../src/kern/zustand.js';
import { ERSTE_SCHRITTE } from '../src/daten/auftraege.js';

test('der Straßen-Schritt verlangt eine selbst gelegte Straße, nicht nur einen Betrieb an der Startstraße', () => {
  const s = ERSTE_SCHRITTE.find(s => s.schluessel === 'es-strasse');
  assert.ok(s.ziele.some(z => z.art === 'wegeNeu' && z.soll >= 1), 'Ziel wegeNeu');
  assert.ok(s.ziele.some(z => z.art === 'anschluss'), 'Ziel anschluss bleibt');
});
