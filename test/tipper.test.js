/* Verschluckte Tipper (ui/tipper.js): die reine Entscheidung, was als Tipper zählt. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istTipp, TIPP } from '../src/ui/tipper.js';

test('Tipper: kurzes Aufsetzen mit wenig Rutschen zählt, Wischen und langes Halten nicht', () => {
  const start = { x: 100, y: 100, t: 0 };
  assert.ok(istTipp(start, { x: 100, y: 100, t: 60 }), 'still gehalten');
  assert.ok(istTipp(start, { x: 106, y: 104, t: 120 }), 'Finger rutscht ein paar Punkte');
  assert.ok(!istTipp(start, { x: 100 + TIPP.weg + 1, y: 100, t: 120 }), 'gewischt');
  assert.ok(!istTipp(start, { x: 100, y: 100, t: TIPP.dauer + 1 }), 'zu lang gehalten');
  assert.ok(!istTipp(null, { x: 0, y: 0, t: 0 }) && !istTipp(start, null), 'ohne Anfang oder Ende');
});
