/* Nähte zwischen „Während du weg warst“ (KONZEPT 14.7) und Rivale, Diplomatie, Dorf-Ereignissen (14.1, 14.2, 14.4):
   Beim Nachholen wächst der Rivale nicht, die Gunst sinkt nicht, kein Besuch kommt und keiner läuft ab. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { schliesseAlleAn } from '../src/dorf/bauen.js';
import { richteWeltEin } from '../src/welt/welt.js';
import { bus } from '../src/kern/bus.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { holeNach } from '../src/kern/abwesenheit.js';
import { SZENEN } from '../pruef/szenen.js';
import { stand as gunstStand, gunst } from '../src/welt/diplomatie.js';
import { stand as rivaleStand } from '../src/welt/rivale.js';
import { stand as ereignisStand, starte, offenesEreignis } from '../src/dorf/ereignisse.js';

const kopie = z => JSON.parse(JSON.stringify(z));

function dorf() {
  const z = neuerZustand(20261213);
  SZENEN.voll(z);
  schliesseAlleAn(z);
  z.statistik = z.statistik || {};
  z.statistik.bedienung = { begruesst: 1, naechte: 3, tutorial: 'fertig' };      // Einführung vorbei
  richteWeltEin(z);
  spuleVor(z, 60);
  z.zeit.takt = 60 * TAKTE_PRO_TAG + 100;      // Tag 60: der Rivale wächst und droht längst
  z.welt.tag = 60;
  return z;
}

function lausche(namen, fn) {
  const gehoert = [];
  const ab = namen.map(n => bus.an(n, d => gehoert.push({ n, d })));
  try { fn(); } finally { for (const a of ab) if (typeof a === 'function') a(); }
  return gehoert;
}

test('Abwesenheit: der Rivale unterwirft und droht nicht, seine Pläne rücken mit', () => {
  const z = dorf();
  const r = rivaleStand(z);
  r.naechsteTat = 60; r.naechsteDrohung = 60;
  const vorher = kopie(r);
  const ev = lausche(['rivale-tat'], () => { assert.equal(holeNach(z, 7200).takte, 18000); });
  assert.equal(ev.length, 0, 'keine Tat des Rivalen: ' + JSON.stringify(ev));
  const nachher = rivaleStand(z);
  assert.deepEqual(nachher.reich, vorher.reich, 'sein Reich ist gleich groß');
  assert.ok(nachher.naechsteTat > vorher.naechsteTat, 'die nächste Tat ist verschoben');
  /* Gegenprobe: normal gespielt handelt er in derselben Zeit */
  const z2 = dorf();
  const r2 = rivaleStand(z2); r2.naechsteTat = 60; r2.naechsteDrohung = 60;
  const ev2 = lausche(['rivale-tat', 'bericht'], () => spuleVor(z2, 18000));
  assert.ok(rivaleStand(z2).reich.length > vorher.reich.length || ev2.length > 0, 'ohne Abwesenheit wächst er');
});

test('Abwesenheit: die Gunst sinkt nicht (normal gespielt schon)', () => {
  const z = dorf();
  gunstStand(z).gunst.gallier = 40;
  holeNach(z, 7200);
  assert.equal(gunst(z, 'gallier'), 40);
  const z2 = dorf();
  gunstStand(z2).gunst.gallier = 40;
  spuleVor(z2, 18000);
  assert.ok(gunst(z2, 'gallier') < 40, 'ohne Abwesenheit sinkt sie');
});

test('Abwesenheit: kein Besuch kommt, ein offener läuft nicht ab', () => {
  const z = dorf();
  ereignisStand(z).naechstIn = 10;
  const ev = lausche(['dorf-ereignis-neu', 'dorf-ereignis-vorbei'], () => holeNach(z, 7200));
  assert.equal(ev.length, 0);
  assert.equal(offenesEreignis(z), null);
  assert.equal(ereignisStand(z).naechstIn, 10, 'die Uhr steht');

  const z2 = dorf();
  assert.ok(starte(z2, 'gaukler', { erzwinge: true }), 'Besuch beginnt');
  const rest = ereignisStand(z2).offen.rest;
  holeNach(z2, 7200);
  assert.ok(offenesEreignis(z2), 'der Besuch wartet auf den Spieler');
  assert.equal(ereignisStand(z2).offen.rest, rest);
});

test('Abwesenheit: geht das Essen aus, steht es im Fenster gleich nach der Dauer', () => {
  const z = dorf();
  for (const w of ['brot', 'fisch', 'weizen', 'mehl']) if (z.lager[w] !== undefined) z.lager[w] = 0;
  z.gebaeude = z.gebaeude.filter(g => !['weizenfeld', 'feld', 'muehle', 'baeckerei', 'fischer', 'hafen'].includes(g.typ));
  const r = holeNach(z, 7200);
  assert.ok(r.zeilen.length <= 6);
  assert.ok(r.zeilen.some(s => s.startsWith('Das Essen ist aus')), r.zeilen.join(' | '));
  assert.equal(r.nennenswert, true, 'dann kommt das Fenster auf jeden Fall');
  const satt = dorf();
  satt.lager.brot = 500;
  assert.ok(!holeNach(satt, 600).zeilen.some(s => s.startsWith('Das Essen ist aus')));
});
