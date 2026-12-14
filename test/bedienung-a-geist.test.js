/* Tests von Bedienung A: wohin der Bau-Geist von selbst springt (ohne Browser).
   Der Geist soll Straßen nicht von selbst zerschneiden – Straße zählt für kannBauen als frei. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand } from '../src/kern/zustand.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { kannBauen } from '../src/dorf/bauen.js';
import { suchePlatz, strasseUnter, reihenFrei } from '../src/ui/baumodus.js';

test('Straße unter der Fläche wird erkannt', () => {
  const z = neuerZustand();
  z.wege = { '20,20': 1 };
  assert.equal(strasseUnter(z, 19, 19, 2, 2), true);
  assert.equal(strasseUnter(z, 20, 20, 1, 1), true);
  assert.equal(strasseUnter(z, 21, 20, 2, 2), false);      // daneben zählt nicht
  assert.equal(strasseUnter(z, 18, 18, 2, 2), false);
});

test('Geist-Platz: meidet die Startstraße, auch wenn er mitten darauf gesucht wird', () => {
  for (const typ of ['steinbruch', 'muehle', 'baeckerei', 'haus']) {
    const z = neuerZustand();
    const { b, t } = GEBAEUDE[typ];
    /* Kreuzung der Startstraßen (Reihe 28, Spalte 26): für die Logik frei, Straße darunter */
    const sx = 25, sy = 28;
    assert.equal(strasseUnter(z, sx, sy, b, t), true);
    const vorher = kannBauen(z, typ, sx, sy);
    assert.ok(vorher.ok || vorher.grund === 'zu-teuer', typ + ': Straße zählt für die Logik als frei');
    const p = suchePlatz(z, typ, b, t, sx, sy);
    assert.ok(p, typ + ': Platz gefunden');
    assert.equal(strasseUnter(z, p.x, p.y, b, t), false, typ + ': keine Straße unter dem Geist');
    const r = kannBauen(z, typ, p.x, p.y);
    assert.ok(r.ok || r.grund === 'zu-teuer', typ + ': Platz ist frei');
  }
});

test('Geist-Platz: ist im Bild nur Straße, geht er lieber aus dem Bild (die Kamera fährt hin) als auf die Straße', () => {
  const z = neuerZustand();
  const { b, t } = GEBAEUDE.haus;
  /* Nur ein schmaler Streifen ist „im Bild“ – jede Fläche dort liegt auf der Startstraße (Reihe 28) */
  const imBild = (px, py) => px >= 23 && px <= 25 && py === 28;
  const p = suchePlatz(z, 'haus', b, t, 24, 28, imBild);
  assert.ok(p, 'Platz gefunden');
  assert.equal(strasseUnter(z, p.x, p.y, b, t), false, 'keine Straße darunter');
});

test('Geist-Platz: klebt keinen Bau vor eine fremde Front, wenn es luftiger geht', () => {
  for (const typ of ['weizenfeld', 'haus', 'muehle', 'taverne', 'saegewerk']) {
    const z = neuerZustand();
    const { b, t } = GEBAEUDE[typ];
    const p = suchePlatz(z, typ, b, t, 25, 24);
    assert.ok(p, typ);
    assert.equal(strasseUnter(z, p.x, p.y, b, t), false, typ + ': keine Straße');
    assert.equal(reihenFrei(z, p.x, p.y, b, t), true, typ + ': Reihe davor und dahinter frei');
  }
});
