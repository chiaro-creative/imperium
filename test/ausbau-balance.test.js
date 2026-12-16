/* Balance Forum 3 → 8 (Dorf-Ausbau, KONZEPT 13.1/13.2): Jede Stufe soll etwa 30–45 Minuten dauern, das Volk
   hungert nicht, und alles, was eine Stufe kostet, ist mit den Betrieben der Stufe davor herzustellen.
   Gespielt wird mit dem Probedorf aus test/dorf-ausbau-balance.js (echte Produktion, Bauen und Zufriedenheit;
   Aufträge und Tribut als Münzen je Tag). Aufruf: node --test test/ausbau-balance.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGELN } from '../src/daten/regeln.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { MUENZEN_JE_TAG } from '../src/daten/auftraege.js';
import { FORUM } from '../src/daten/forum.js';
import { dorfAuf, HAUS_STUFE_JE_FORUM } from '../src/daten/stufen.js';
import { mietSatz } from '../src/dorf/miete.js';
import { PLAN, spieleBis8 } from './dorf-ausbau-balance.js';

REGELN.wegPflicht = false;            // das Probedorf legt keine Straßen

const ERGEBNIS = spieleBis8();

test('Forum 3 → 8: jede Stufe in etwa 30–45 Minuten, ohne Hunger', () => {
  const zeilen = ERGEBNIS.map(e => `Forum ${e.stufe}→${e.stufe + 1}: ${e.minuten} min, Zufriedenheit tief ${e.tiefsteStimmung}, Hunger ${e.hungerSekunden} s`);
  for (const e of ERGEBNIS) {
    const name = 'Forum ' + e.stufe + '→' + (e.stufe + 1);
    assert.ok(e.fertig, name + ': nicht zu schaffen, es fehlt ' + JSON.stringify(e.fehlt) + '\n' + zeilen.join('\n'));
    assert.ok(e.minuten >= 25 && e.minuten <= 50, name + ': ' + e.minuten + ' min\n' + zeilen.join('\n'));
    assert.ok(e.hungerSekunden <= 60, name + ': Hunger ' + e.hungerSekunden + ' s');
    assert.ok(e.tiefsteStimmung >= 45, name + ': Zufriedenheit fällt auf ' + e.tiefsteStimmung);
  }
  const summe = ERGEBNIS.reduce((s, e) => s + e.minuten, 0);
  assert.ok(summe >= 150 && summe <= 225, 'Forum 3 → 8 zusammen ' + Math.round(summe) + ' min');
});

test('Jede Stufe baut auf die vorige: was neu ist, war vorher schon freigeschaltet', () => {
  for (const stufe in PLAN) {
    for (const [typ] of PLAN[stufe].betriebe) assert.ok(GEBAEUDE[typ].abForum <= Number(stufe), 'Forum ' + stufe + ': ' + typ + ' gibt es erst ab ' + GEBAEUDE[typ].abForum);
  }
});

test('Münzen für Forum 7 und 8: die Miete trägt, aber erst die Münzprägerei macht es flott (KONZEPT 15.1)', () => {
  /* Papierrechnung wie im Kommentar von daten/auftraege.js */
  const mine = GEBAEUDE.mine.rezepte[1], schmelze = GEBAEUDE.schmelze.rezepte.find(r => r.raus.gold), praege = GEBAEUDE.muenzpraegerei.rezepte[0];
  const ARBEIT = TAKTE_PRO_TAG * 0.875;                       // Nacht halbes Tempo
  const golderz = ARBEIT / mine.takte * mine.raus.golderz;
  const gold = Math.min(golderz / schmelze.rein.golderz, ARBEIT / schmelze.takte) * schmelze.raus.gold;
  const muenzen = Math.min(gold / praege.rein.gold, ARBEIT / praege.takte) * praege.raus.muenzen;
  assert.ok(muenzen >= 25, 'Prägerei mit einer Gold-Mine: ' + muenzen.toFixed(1) + ' Münzen je Tag');
  /* Seit der Miete geht es auch ohne Prägerei, nur deutlich langsamer (bis 15.12.2026 war sie Pflicht) */
  const grund = MUENZEN_JE_TAG[7] + dorfAuf(7).haus * mietSatz(HAUS_STUFE_JE_FORUM[6]);
  const forum8 = FORUM[7].kosten.muenzen, ohne = forum8 / grund, mit = forum8 / (grund + muenzen);
  assert.ok(ohne > 5 && ohne < 12, 'ohne Prägerei ' + ohne.toFixed(1) + ' Tage');
  assert.ok(mit < ohne * 0.8, 'mit Prägerei ' + mit.toFixed(1) + ' Tage statt ' + ohne.toFixed(1));
  /* und in der Probe wird tatsächlich geprägt */
  const f6 = ERGEBNIS.find(e => e.stufe === 6), f5 = ERGEBNIS.find(e => e.stufe === 5);
  assert.ok(f6.je.muenzen > f5.je.muenzen + 15, 'Forum 6→7: ' + f6.je.muenzen + ' Münzen je Tag, Forum 5→6: ' + f5.je.muenzen);
});
