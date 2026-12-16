/* Versetzen geht seit 14.12.2026 sofort und kostenlos (Wunsch nach dem ersten Spieltest). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGELN } from '../src/daten/regeln.js';
import { kannVersetzen, versetze } from '../src/dorf/bauen.js';
import { menge } from '../src/dorf/lager.js';
import { feldZustand, betriebZustand } from '../src/dorf/produktion.js';
import { dorf, stelle, lausche, besetze, arbeite, strasseZumLager } from './dorf-a-hilfe.js';

test('versetze im laufenden Betrieb: Durchgang, Arbeiter und Ertrag laufen weiter, als stünde die Mühle still', () => {
  const ertrag = mitUmzug => {
    const z = dorf(), m = besetze(z, stelle(z, 'muehle', 16, 16));
    strasseZumLager(z, m);
    const arbeiter = [...m.arbeiter];
    arbeite(z, 70);
    const fort = m.prod.fort;
    if (mitUmzug) {
      assert.equal(versetze(z, m.id, 16, 20).ok, true);
      assert.equal(m.prod.fort, fort, 'der Durchgang bleibt angefangen');
      assert.deepEqual(m.arbeiter, arbeiter);
    }
    arbeite(z, 600);
    assert.equal(betriebZustand(z, m).laeuft, true);
    return menge(z, 'mehl');
  };
  assert.equal(ertrag(true), ertrag(false));
});

test('versetze ein gesätes Feld: Die Saat wächst ohne Pause weiter', () => {
  const z = dorf(), f = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  arbeite(z, 500);
  const wuchs = f.feld.wuchs;
  assert.ok(wuchs > 0);
  versetze(z, f.id, 16, 20);
  assert.equal(f.feld.wuchs, wuchs);
  arbeite(z, 1);
  assert.ok(f.feld.wuchs > wuchs);
  assert.equal(feldZustand(z, f).phase, 'waechst');
});

test('Regeln: Versetzen kostet keine Zeit', () => {
  assert.equal(REGELN.umzugTakte, 0);
  assert.equal(REGELN.umzugMauerTakte, 0);
  assert.equal(REGELN.umzugDekoTakte, 0);
});

test('versetze: Gebäude steht sofort am neuen Ort und bleibt in Betrieb, nichts wird abgezogen', () => {
  const z = dorf();
  const g = stelle(z, 'muehle', 16, 16);
  const holz = menge(z, 'holz'), stein = menge(z, 'stein');
  assert.deepEqual(kannVersetzen(z, g.id, 20, 16), { ok: true, takte: 0 });
  let erg;
  const gehoert = lausche(['gebaeude-versetzt', 'gebaeude-fertig'], () => { erg = versetze(z, g.id, 20, 16); });
  assert.equal(erg.ok, true);
  assert.equal(g.x, 20);
  assert.equal(g.status, 'aktiv');
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(menge(z, 'stein'), stein);
  assert.ok(gehoert.some(e => e.name === 'gebaeude-versetzt' || e[0] === 'gebaeude-versetzt' || e === 'gebaeude-versetzt'));
});
