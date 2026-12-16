/* Fehler an den Nähten zwischen den Bau-Zweigen (Prüfung 15.12.2026, Zweig test-logik). Jeder Test zeigt einen
   Fehler, der beim langen Spielen auftrat, und sichert seine Behebung. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { neuerZustand, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { spielTakt } from '../src/kern/spiel.js';
import { baufeld } from '../src/kern/raster.js';
import { baue } from '../src/dorf/bauen.js';
import { istFesteStrasse, festeStrasse } from '../src/dorf/hafen.js';
import {
  speichereAufstellung, ladeAufstellung, kannLaden, planAusZustand, planRaeumeAb, planPruefe, wendePlanAn
} from '../src/dorf/aufstellung.js';
import { schickeArmee, schickeSpaeher } from '../src/welt/welt.js';
import { dorf, stelle } from './dorf-a-hilfe.js';

const PLATZ = GEBAEUDE.hafen.festerPlatz;

/* Dorf auf Forum 5 mit fertigem Hafen und seiner festen Straße. */
function dorfMitHafen() {
  const z = dorf();
  z.forum.stufe = 5; z.gebaeude.find(g => g.typ === 'forum').stufe = 5;
  Object.assign(z.lager, { bretter: 500, quader: 500, muenzen: 500 });
  const r = baue(z, 'hafen', PLATZ.x, PLATZ.y);
  assert.ok(r.ok, 'Hafen gebaut');
  r.gebaeude.status = 'aktiv'; r.gebaeude.rest = 0;
  return { z, hafen: r.gebaeude };
}

const festeDa = z => festeStrasse(z).every(([x, y]) => z.wege[x + ',' + y] === 1);

test('Aufstellung laden: der Hafen bleibt an seinem festen Platz, seine Straße bleibt liegen', () => {
  const { z, hafen } = dorfMitHafen();
  assert.ok(festeStrasse(z).length > 0 && festeDa(z), 'feste Straße liegt');
  assert.ok(speichereAufstellung(z, 2, 'mit Hafen').ok);
  const r = ladeAufstellung(z, 2);
  assert.ok(r.ok);
  assert.deepEqual([hafen.x, hafen.y], [PLATZ.x, PLATZ.y], 'Hafen nicht ins Feld gerückt');
  assert.equal(r.versetzt, 0);
  assert.ok(festeDa(z), 'feste Straße außerhalb des Felds bleibt');
  assert.ok(istFesteStrasse(z, festeStrasse(z)[0][0], festeStrasse(z)[0][1]));
});

test('Aufstellung von vor dem Hafen laden: der Hafen bleibt, wo er ist', () => {
  const z = dorf();
  z.forum.stufe = 5; z.gebaeude.find(g => g.typ === 'forum').stufe = 5;
  assert.ok(speichereAufstellung(z, 2, 'ohne Hafen').ok);
  Object.assign(z.lager, { bretter: 500, quader: 500, muenzen: 500 });
  const hafen = baue(z, 'hafen', PLATZ.x, PLATZ.y).gebaeude;
  hafen.status = 'aktiv'; hafen.rest = 0;
  const p = kannLaden(z, 2);
  assert.ok(p.ok);
  assert.equal(p.neu, 0, 'der Hafen muss nicht umgesetzt werden');
  assert.ok(ladeAufstellung(z, 2).ok);
  assert.deepEqual([hafen.x, hafen.y], [PLATZ.x, PLATZ.y]);
  assert.ok(festeDa(z));
});

test('Umbau (Plan) geht auch, wenn ein Hafen steht; der Hafen kommt nicht in die Ablage', () => {
  const { z, hafen } = dorfMitHafen();
  const plan = planAusZustand(z);
  const p = planPruefe(z, plan);
  assert.deepEqual(p.draussen, [], 'Hafen gilt nicht als „außerhalb“');
  assert.ok(p.ok, 'unveränderter Plan ist gültig');
  assert.ok(wendePlanAn(z, plan).ok);
  assert.ok(festeDa(z), 'feste Straße bleibt nach dem Umbau');
  const ab = planRaeumeAb(planAusZustand(z));
  assert.deepEqual(ab.gebaeude[hafen.id].slice(0, 2), [PLATZ.x, PLATZ.y], 'Hafen bleibt beim Abräumen stehen');
});

test('Feldzug: „constructor“ als Einheit schickt keine leere Armee los', () => {
  const z = neuerZustand(5);
  z.forum.stufe = 3; z.gebaeude.find(g => g.typ === 'forum').stufe = 3;
  for (const plan of [{ ziel: 'etrusker', trupps: { constructor: 2 } }, { ziel: 'etrusker', gruppen: { haupt: { trupps: { toString: 1 } } } }]) {
    const r = schickeArmee(z, plan);
    assert.equal(r.ok, false, JSON.stringify(plan));
    assert.equal(z.welt.feldzug, null);
  }
});

test('Späher, der vor seinem ersten Takt losgeht, kommt ohne NaN zurück', () => {
  const z = neuerZustand(1011);
  z.forum.stufe = 8; z.gebaeude.find(g => g.typ === 'forum').stufe = 8;
  assert.ok(schickeSpaeher(z, 'roemer').ok);
  for (let i = 0; i < 6000; i++) spielTakt(z);
  for (const e of z.einwohner) for (const k of ['bis', 'versatz', 'wach']) assert.ok(Number.isFinite(e[k]), 'Einwohner ' + e.id + ' ' + k + ' = ' + e[k]);
});

test('Rückweg speichern und laden: die Gruppen des Feldzugs bleiben, wie sie losgezogen sind', () => {
  const z = neuerZustand(7);
  z.forum.stufe = 3; z.gebaeude.find(g => g.typ === 'forum').stufe = 3;
  z.lager.brot = 200;
  for (let i = 0; i < 12; i++) { const e = erzeugeEinwohner(z, 800, 800); e.rolle = 'soldat'; e.einheit = i < 8 ? 'speertraeger' : 'wache'; }
  const r = schickeArmee(z, { ziel: 'etrusker', gruppen: {
    vorhut: { trupps: { wache: 4 }, formation: 'keil', seite: 'n' },
    haupt: { trupps: { speertraeger: 6 }, formation: 'linie', seite: 'w' },
    reserve: { trupps: { speertraeger: 2 }, formation: 'linie', seite: 'w' } } });
  assert.ok(r.ok, r.grund);
  while (z.welt.feldzug && z.welt.feldzug.phase !== 'zurueck') spielTakt(z);
  assert.ok(z.welt.feldzug, 'auf dem Rückweg');
  const vorher = JSON.stringify(z.welt.feldzug.gruppen);
  const geladen = migriere(JSON.parse(JSON.stringify(z)));
  assert.equal(JSON.stringify(geladen.welt.feldzug.gruppen), vorher);
});

/* Funde aus dem Browser-Test Dorf (15.12.) */
test('Werkzeug: Was ein offener Auftrag braucht, bleibt im Lager liegen', async () => {
  const { werkzeugVorbehalt } = await import('../src/dorf/produktion.js');
  const { neuerZustand } = await import('../src/kern/zustand.js');
  const z = neuerZustand(3);
  assert.equal(werkzeugVorbehalt(z), 0, 'ohne Auftrag nichts zurückgelegt');
  z.auftraege = { offen: [{ schluessel: 's-werkzeug', ziele: [{ soll: 8 }], belohnung: {} }] };
  assert.equal(werkzeugVorbehalt(z), 8, 'Senatsauftrag legt 8 zurück');
});

test('Aufträge: Ein überholter Händlerauftrag (bisForum) verschwindet nach dem Forum-Aufstieg von der Tafel', async () => {
  const { taktAuftraege } = await import('../src/dorf/auftraege.js');
  const { AUFTRAEGE, AUFTRAG_REGELN } = await import('../src/daten/auftraege.js');
  const { neuerZustand } = await import('../src/kern/zustand.js');
  const def = AUFTRAEGE.find(a => a.bisForum && !a.erste);
  assert.ok(def, 'es gibt einen Auftrag mit bisForum');
  const z = neuerZustand(5);
  taktAuftraege(z);
  z.auftraege.offen.push({ id: 9999, schluessel: def.schluessel, ziele: def.ziele.map(() => ({ soll: 999 })), belohnung: { muenzen: 1 } });
  z.forum.stufe = def.bisForum;
  z.zeit.takt = AUFTRAG_REGELN.pruefeAlle * 10;
  taktAuftraege(z);
  assert.ok(z.auftraege.offen.some(o => o.id === 9999), 'innerhalb des Bereichs bleibt er hängen');
  z.forum.stufe = def.bisForum + 1;
  z.zeit.takt += AUFTRAG_REGELN.pruefeAlle;
  taktAuftraege(z);
  assert.ok(!z.auftraege.offen.some(o => o.id === 9999), 'nach dem Aufstieg ist er weg');
});
