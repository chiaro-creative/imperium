/* Versetzen geht seit 14.12.2026 sofort und kostenlos (Wunsch nach dem ersten Spieltest). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGELN } from '../src/daten/regeln.js';
import { kannVersetzen, versetze } from '../src/dorf/bauen.js';
import { menge } from '../src/dorf/lager.js';
import { dorf, stelle, lausche } from './dorf-a-hilfe.js';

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
