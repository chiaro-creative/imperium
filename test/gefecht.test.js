/* Tests des sichtbaren Kampfs: Gefecht in Runden, Reserve nachschicken, Rückzug (je einmal), Übernahme durch die
   Oberfläche, Verluste, Laden mitten im Kampf.
   Aufruf: node --test test/gefecht.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { festerZufall } from '../src/kern/zufall.js';
import { bus } from '../src/kern/bus.js';
import { WELT } from '../src/daten/welt.js';
import { taktWelt, schickeArmee, feldzugInfo, berichte, beginneGefecht, beendeGefecht, fuehreAllein } from '../src/welt/welt.js';
import {
  kaempfe, neuesGefecht, gefechtRunde, sendeReserve, zieheZurueck, gefechtErgebnis, reserveAus, reserveVorschlag
} from '../src/welt/kampf.js';

const T = TAKTE_PRO_TAG;

function soldat(z, einheit = 'wache') {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  return e;
}

function dorf(n = 9, saat = 1) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 2;
  z.zeit.takt = 25 * T + 300;
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  for (const id in z.welt.voelker) if (id !== 'etrusker') z.welt.voelker[id].staerke = 1;
  Object.assign(z.lager, { brot: 100 });
  for (let i = 0; i < n; i++) soldat(z);
  return z;
}

/** Schickt die Armee los und lässt sie ankommen. uebernimm = die Oberfläche sieht zu. */
function bisZurSiedlung(z, angaben, uebernimm = true) {
  const ab = bus.an('feldzug-angekommen', d => { if (uebernimm) d.uebernimm(); });
  try {
    const r = schickeArmee(z, { ziel: 'etrusker', formation: 'keil', ...angaben });
    assert.equal(r.ok, true);
    z.zeit.takt = r.feldzug.ankunftTakt;
    taktWelt(z);
  } finally { ab(); }
}

function lauf(eingabe, sendeNach = null) {
  const G = neuesGefecht(eingabe);
  for (;;) {
    if (sendeNach !== null && G.runde === sendeNach) sendeReserve(G);
    if (!gefechtRunde(G)) break;
  }
  return gefechtErgebnis(G);
}

/* ------------------------------------------------------------------ Gefecht (reine Rechnung) */

test('Gefecht ohne Reserve und ohne Eingriff = der alte Kampf', () => {
  for (let saat = 1; saat <= 40; saat++) {
    const eingabe = () => ({ eigene: 14 + saat % 9, gegner: 16, rnd: festerZufall(saat), art: 'feldzug', merkmale: ['mauern'], formation: 'keil' });
    const alt = kaempfe(eingabe());
    const { rueckzug, reserve, reserveRunde, reserveSelbst, ...neu } = lauf(eingabe());
    assert.deepEqual(neu, alt);
    assert.equal(rueckzug, false);
    assert.equal(reserve, 'keine');
  }
});

test('Gefecht: Schritt für Schritt, Verlauf wächst mit, am Ende steht der Ausgang', () => {
  const G = neuesGefecht({ eigene: 20, gegner: 20, rnd: festerZufall(5), art: 'feldzug', merkmale: [], formation: 'linie' });
  assert.equal(G.verlauf.length, 1);
  assert.equal(G.verlauf[0].ereignis, 'aufmarsch');
  let runden = 0;
  for (let s; (s = gefechtRunde(G));) {
    runden++;
    assert.equal(G.runde, runden);
    assert.equal(G.verlauf[G.verlauf.length - 1], s);
    assert.ok(s.eigene < G.verlauf[G.verlauf.length - 2].eigene, 'jede Runde kostet');
  }
  assert.ok(runden >= 2 && runden <= WELT.kampf.runden);
  assert.equal(G.fertig, true);
  assert.equal(gefechtRunde(G), null, 'danach geschieht nichts mehr');
  assert.ok(['gegner-flieht', 'rueckzug'].includes(G.verlauf[G.verlauf.length - 1].ereignis));
});

test('Reserve: nur einmal, kämpft ab der nächsten Runde, frisch gegen müde Verteidiger', () => {
  const G = neuesGefecht({ eigene: 12, reserve: 6, gegner: 18, rnd: () => 0.5, art: 'feldzug', merkmale: [], formation: 'linie' });
  assert.equal(G.reserveStand, 'wartet');
  gefechtRunde(G);
  const vorher = G.e;
  assert.equal(sendeReserve(G), true);
  assert.equal(sendeReserve(G), false, 'kein zweites Mal');
  assert.equal(G.reserveStand, 'unterwegs');
  assert.equal(G.e, vorher, 'unterwegs kämpft sie noch nicht');
  const s = gefechtRunde(G);
  assert.equal(s.ereignis, 'reserve-greift-an');
  assert.equal(G.reserveStand, 'da');
  assert.equal(G.reserveRunde, 1);
  const frisch = 1 + Math.min(WELT.feldzug.reserveFrischHoechstens, WELT.feldzug.reserveFrischJeRunde);
  assert.ok(Math.abs(G.reservePlus - 6 * frisch) < 1e-9);
  assert.ok(G.e > vorher, 'mit Reserve stärker als davor, trotz der Runde');
});

/* Geändert mit KONZEPT 13.4 (Auftrag „Militär und Kampflogik“): Früher kam eine nie gerufene Reserve erst zur letzten
   Runde, wer sie vergaß, gewann bei gleicher Stärke nur 30 % statt 49 % ohne Reserve. Jetzt greift sie nach Runde 2 von
   selbst ein (WELT.feldzug.reserveSelbstNach) – „nie gerufen“ ist so gut wie „nach Runde 2“, und ein Ruf nach Runde 3
   kommt zu spät, weil sie dann schon da ist. */
test('Reserve: sofort geschickt = alle auf einmal; ein, zwei Runden warten hilft; nie rufen schadet nicht', () => {
  const quote = (reserveAnteil, sendeNach) => {
    let siege = 0;
    for (let i = 0; i < 1500; i++) {
      const e = lauf({ eigene: 20 * (1 - reserveAnteil), reserve: 20 * reserveAnteil, gegner: 20, rnd: festerZufall(i * 7919 + 13), art: 'feldzug', merkmale: [], formation: 'linie' }, sendeNach);
      if (e.sieg) siege++;
    }
    return siege / 1500;
  };
  const alle = quote(0, null), sofort = quote(0.34, 0), nach1 = quote(0.34, 1), nach2 = quote(0.34, 2), nach3 = quote(0.34, 3), nie = quote(0.34, null);
  assert.ok(Math.abs(alle - 0.5) < 0.06, 'gleich stark: etwa die Hälfte ' + alle);
  assert.equal(sofort, alle);
  assert.ok(nach1 > alle + 0.05 && nach1 < alle + 0.25, 'nach Runde 1 besser, aber kein Selbstläufer: ' + nach1);
  assert.ok(nach2 > alle + 0.05 && nach2 < alle + 0.25, 'nach Runde 2: ' + nach2);
  assert.equal(nach3, nie, 'nach Runde 3 ist sie schon von selbst da');
  assert.ok(nie >= alle + 0.05, 'nie gerufen ist nicht schlechter als ohne Reserve: ' + nie + ' gegen ' + alle);
  assert.ok(Math.abs(nie - nach2) < 0.03, 'nie gerufen ≈ nach Runde 2: ' + nie + ' / ' + nach2);
});

test('Reserve kommt von selbst, wenn die Vorhut bricht – und bleibt stehen, wenn der Gegner bricht', () => {
  const schwach = neuesGefecht({ eigene: 6, reserve: 10, gegner: 30, rnd: () => 0.5, art: 'feldzug', merkmale: [], formation: 'linie' });
  while (gefechtRunde(schwach)) { /* */ }
  const e = gefechtErgebnis(schwach);
  assert.equal(e.reserve, 'da');
  assert.equal(e.reserveSelbst, true);
  assert.ok(e.reserveRunde >= 2);

  const stark = neuesGefecht({ eigene: 40, reserve: 10, gegner: 10, rnd: () => 0.5, art: 'feldzug', merkmale: [], formation: 'linie' });
  while (gefechtRunde(stark)) { /* */ }
  const s = gefechtErgebnis(stark);
  assert.equal(s.sieg, true);
  assert.equal(s.reserve, 'wartet', 'nicht gebraucht');
  assert.equal(s.reserveSelbst, false);
});

test('Rückzug: beendet sofort, Kampf verloren, die laufende Runde zählt nur anteilig', () => {
  const neu = () => neuesGefecht({ eigene: 30, gegner: 10, rnd: () => 0.5, art: 'feldzug', merkmale: [], formation: 'linie' });
  const G = neu();
  gefechtRunde(G);
  const nachEins = G.e, vorEins = G.vor.e;
  assert.equal(zieheZurueck(G, 0.5), true);
  assert.equal(zieheZurueck(G, 0.5), false, 'kein zweites Mal');
  assert.equal(G.fertig, true);
  assert.ok(Math.abs(G.e - (vorEins + nachEins) / 2) < 1e-9, 'halbe Runde, halbe Verluste');
  const e = gefechtErgebnis(G);
  assert.equal(e.sieg, false, 'auch wenn man vorn lag');
  assert.equal(e.rueckzug, true);
  assert.equal(e.verlauf[e.verlauf.length - 1].ereignis, 'rueckzug');
  assert.equal(sendeReserve(G), false);
  assert.equal(gefechtRunde(G), null);
  /* vor der ersten Runde: niemand verliert etwas */
  const H = neu();
  zieheZurueck(H, 0.3);
  assert.equal(gefechtErgebnis(H).eigeneAnteil, 1);
});

test('reserveAus: gleichmäßig über die Einheiten, einer kämpft immer sofort', () => {
  assert.deepEqual(reserveAus({ wache: 9 }, 3), { wache: 3 });
  assert.deepEqual(reserveAus({ wache: 6, bogenschuetze: 3 }, 3), { wache: 2, bogenschuetze: 1 });
  assert.deepEqual(reserveAus({ wache: 2 }, 5), { wache: 1 });
  assert.deepEqual(reserveAus({ wache: 1 }, 1), {});
  assert.deepEqual(reserveAus({ wache: 4 }, 0), {});
  const r = reserveAus({ wache: 5, bogenschuetze: 4, speertraeger: 2 }, 4);
  assert.equal(Object.values(r).reduce((s, n) => s + n, 0), 4);
  for (const id in r) assert.ok(r[id] <= { wache: 5, bogenschuetze: 4, speertraeger: 2 }[id]);
  assert.equal(reserveVorschlag({ wache: 9 }), 3);
  assert.equal(reserveVorschlag({ wache: 2 }), 0);
});

/* ------------------------------------------------------------------ Im Feldzug */

test('Ankunft: sieht niemand zu, kämpft die Armee allein (Reserve nach Runde 1)', () => {
  const z = dorf(9, 4);
  bisZurSiedlung(z, { trupps: { wache: 9 }, reserve: 3 }, false);
  assert.equal(feldzugInfo(z).phase, 'zurueck');
  const b = berichte(z)[0];
  assert.equal(b.art, 'feldzug');
  assert.equal(b.reserveZahl, 3);
  assert.equal(b.rueckzug, false);
  assert.ok(b.reserve === 'da' || b.reserve === 'wartet');
  if (b.reserve === 'da') assert.ok(b.verlauf.some(s => s.ereignis === 'reserve-greift-an'));
});

test('Ankunft mit Zuschauer: die Logik wartet, bis die Oberfläche den Kampf beendet', () => {
  const z = dorf(9, 4);
  bisZurSiedlung(z, { trupps: { wache: 9 }, reserve: 3 });
  let f = feldzugInfo(z);
  assert.equal(f.phase, 'gefecht');
  assert.deepEqual(f.reserve, { wache: 3 });
  assert.equal(berichte(z).length, 0);
  /* die Welt läuft weiter, der Kampf nicht */
  for (let i = 0; i < 500; i++) { z.zeit.takt++; taktWelt(z); }
  assert.equal(feldzugInfo(z).phase, 'gefecht');

  const G = beginneGefecht(z);
  assert.deepEqual(G.lage.vorhut, { wache: 6 });
  assert.deepEqual(G.lage.reserve, { wache: 3 });
  assert.equal(G.lage.volk, 'etrusker');
  assert.ok(Math.abs(G.e0 + G.reserve - neuesGefecht({ eigene: G.lage.eigene, gegner: 1, rnd: festerZufall(z.welt.feldzug.kampfSaat) }).e0) < 0.05,
    'Vorhut + Reserve = ganze Armee');
  /* gleicher Zufall bei jedem Beginn: Neu laden würfelt nicht neu */
  const H = beginneGefecht(z);
  assert.equal(H.e0, G.e0); assert.equal(H.g0, G.g0);

  gefechtRunde(G);
  sendeReserve(G);
  const ereignisse = [];
  const ab = bus.an('feldzug-kampf', d => ereignisse.push(d.bericht));
  const b = beendeGefecht(z, G);
  ab();
  assert.equal(ereignisse.length, 1);
  assert.equal(b.reserve, 'da');
  assert.equal(b.reserveSelbst, false);
  assert.deepEqual(berichte(z)[0], JSON.parse(JSON.stringify(b)));
  f = feldzugInfo(z);
  assert.equal(f.phase, 'zurueck');
  assert.deepEqual(f.reserve, {});
  assert.equal(beendeGefecht(z, G), null, 'nur einmal');
  assert.equal(beginneGefecht(z), null);
});

test('Rückzug im Feldzug: verloren, keine Beute, weniger Tote als bei einer Niederlage, Reserve unversehrt', () => {
  const tote = b => Object.values(b.verluste).reduce((s, n) => s + n, 0);
  /* gegen einen viel zu starken Gegner */
  /* (die Stärke erst nach der Ankunft setzen: das tägliche Wachstum deckelt sie sonst) */
  const a = dorf(12, 7);
  bisZurSiedlung(a, { trupps: { wache: 12 }, reserve: 4 });
  a.welt.voelker.etrusker.staerke = 60;
  const G = beginneGefecht(a);
  gefechtRunde(G);
  zieheZurueck(G, 1);
  const rueck = beendeGefecht(a, G);
  assert.equal(rueck.sieg, false);
  assert.equal(rueck.rueckzug, true);
  assert.equal(rueck.beute, null);
  assert.equal(rueck.reserve, 'wartet');
  assert.equal(a.welt.voelker.etrusker.haltung, 'feindlich');
  assert.ok(feldzugInfo(a).trupps.wache >= 4, 'die Reserve lebt');
  assert.ok(tote(rueck) <= 8, 'nur die Vorhut verliert');

  const b = dorf(12, 7);
  bisZurSiedlung(b, { trupps: { wache: 12 }, reserve: 4 });
  b.welt.voelker.etrusker.staerke = 60;
  const nieder = beendeGefecht(b, fuehreAllein(beginneGefecht(b)));
  assert.equal(nieder.sieg, false);
  assert.equal(nieder.rueckzug, false);
  assert.ok(tote(rueck) < tote(nieder), `Rückzug ${tote(rueck)} Tote, Niederlage ${tote(nieder)}`);
});

test('Sieg im Feldzug: Volk tributpflichtig, Beute, Heimkehr mit den Überlebenden', () => {
  const z = dorf(14, 2);
  bisZurSiedlung(z, { trupps: { wache: 14 }, reserve: 4 });
  const G = beginneGefecht(z);
  gefechtRunde(G); sendeReserve(G);
  const b = beendeGefecht(z, G);
  assert.equal(b.sieg, true);
  assert.equal(z.welt.voelker.etrusker.haltung, 'tribut');
  assert.ok(b.beute.muenzen > 0);
  const f = feldzugInfo(z);
  z.zeit.takt = f.heimkehrTakt; taktWelt(z);
  assert.equal(feldzugInfo(z), null);
  const gefallen = Object.values(b.verluste).reduce((s, n) => s + n, 0);
  assert.equal(z.einwohner.filter(e => e.rolle === 'soldat').length, 14 - gefallen);
});

test('Laden mitten im Kampf: Phase und Reserve bleiben, der Kampf beginnt gleich noch einmal', () => {
  const z = dorf(9, 4);
  bisZurSiedlung(z, { trupps: { wache: 9 }, reserve: 3 });
  const G = beginneGefecht(z);
  const geladen = migriere(JSON.parse(JSON.stringify(z)));
  assert.ok(geladen);
  const f = feldzugInfo(geladen);
  assert.equal(f.phase, 'gefecht');
  assert.deepEqual(f.reserve, { wache: 3 });
  const H = beginneGefecht(geladen);
  assert.equal(H.e0, G.e0); assert.equal(H.g0, G.g0);
  /* kaputte Reserve im Spielstand wird zurechtgestutzt */
  const kaputt = JSON.parse(JSON.stringify(z));
  kaputt.welt.feldzug.reserve = { wache: 99 };
  assert.deepEqual(feldzugInfo(migriere(kaputt)).reserve, { wache: 8 });
});
