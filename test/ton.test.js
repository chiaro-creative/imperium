/* Musik: Der Komponist liefert zu jeder Stimmung ein spielbares Stück – ohne Browser prüfbar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { komponiere, STIMMUNGEN, STIMMUNG_IDS, MODI, stufenTon } from '../src/ton/komponist.js';
import { EFFEKTE, ABSTAND, EREIGNIS_EFFEKT } from '../src/ton/effekte.js';

const STIMMEN = new Set(['leier', 'floete', 'bordun', 'flaeche', 'trommel']);

test('Komponist: gleiche Saat ergibt dasselbe Stück, andere Saat ein anderes', () => {
  for (const id of STIMMUNG_IDS) {
    assert.deepEqual(komponiere(id, 12), komponiere(id, 12));
    assert.notDeepEqual(komponiere(id, 12), komponiere(id, 13), id);
  }
});

test('Komponist: jede Note liegt im Takt, in der Tonleiter und im Tonumfang', () => {
  for (const id of STIMMUNG_IDS) {
    const st = STIMMUNGEN[id], leiter = new Set(MODI[st.modus]);
    for (let saat = 1; saat <= 40; saat++) {
      const stueck = komponiere(id, saat);
      assert.equal(stueck.achtel, 30 / st.tempo);
      assert.ok(stueck.takte.length >= 8 && stueck.takte.length <= 48, id + ': ' + stueck.takte.length + ' Takte');
      for (const takt of stueck.takte) {
        if (takt.teil === 'pause') { assert.equal(takt.noten.length, 0); continue; }
        assert.ok(takt.noten.length > 0, id + ': leerer Takt im Teil ' + takt.teil);
        for (const n of takt.noten) {
          assert.ok(STIMMEN.has(n.s), 'Stimme ' + n.s);
          assert.ok(n.z > -0.1 && n.z < 8, 'Beginn ' + n.z);
          assert.ok(n.d > 0 && n.d <= 8.01, 'Dauer ' + n.d);
          assert.ok(n.l > 0 && n.l <= 1, 'Lautstärke ' + n.l);
          if (n.s === 'trommel') continue;
          assert.ok(leiter.has((((n.m - st.grund) % 12) + 12) % 12), id + ': Ton ' + n.m + ' gehört nicht zu ' + st.modus);
          assert.ok(n.m >= 30 && n.m <= 90, 'Tonhöhe ' + n.m);
        }
      }
    }
  }
});

test('Komponist: Gefahr trommelt durch und kennt keine Pause, die Nacht bleibt ohne Trommelteil', () => {
  for (let saat = 1; saat <= 20; saat++) {
    const gefahr = komponiere('gefahr', saat);
    assert.ok(gefahr.takte.every(t => t.teil === 'C' && t.noten.some(n => n.s === 'trommel' && !n.e)));
    const nacht = komponiere('nacht', saat);
    assert.ok(nacht.takte.every(t => t.teil !== 'C'));
    assert.ok(nacht.takte.filter(t => t.teil === 'pause').length >= 7, 'die Nacht hat lange Pausen');
  }
});

test('Komponist: Trommel und Fläche außerhalb der C-Teile gehören zur Schicht „episch“', () => {
  const stueck = komponiere('sommer', 3);
  for (const takt of stueck.takte) {
    for (const n of takt.noten) {
      if (n.s !== 'trommel' && n.s !== 'flaeche') { assert.ok(!n.e); continue; }
      assert.equal(!!n.e, takt.teil !== 'C');
    }
  }
});

test('Komponist: Akkorde sind reine Quinten', () => {
  for (const id of STIMMUNG_IDS) {
    const st = STIMMUNGEN[id];
    for (let saat = 1; saat <= 20; saat++) {
      for (const takt of komponiere(id, saat).takte) assert.equal(stufenTon(st, takt.akkord + 4) - stufenTon(st, takt.akkord), 7, id + ' Stufe ' + takt.akkord);
    }
  }
});

test('Effekte: jedes verknüpfte Ereignis führt zu einem vorhandenen Effekt mit Mindestabstand', () => {
  for (const ereignis in EREIGNIS_EFFEKT) {
    const eff = EREIGNIS_EFFEKT[ereignis];
    const namen = typeof eff === 'function' ? [eff({ bericht: { sieg: true } }), eff({ bericht: { sieg: false } }), eff(undefined)] : [eff];
    for (const name of namen) assert.equal(typeof EFFEKTE[name], 'function', ereignis + ' → ' + name);
  }
  for (const name in EFFEKTE) assert.ok(ABSTAND[name] > 0, 'Abstand für ' + name);
});
