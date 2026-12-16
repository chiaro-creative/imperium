/* Tempo „zügig“ (KONZEPT 13.10, doku/tempo.md): die erste Stunde und der Weg zum ersten Feldzug.
   Aufruf: node --test test/tempo.test.js   – druckt dabei die Zeiten aus.

   Ein Probespieler (test/tempo-bot.js, Spielweise „senat“) folgt den Ersten Schritten des Senats, baut Wege, Häuser,
   das Forum, bildet Wachen aus und greift den schwächsten Nachbarn an, sobald die Vorschau „gut“ sagt. Nach jedem
   Senats-Schritt liest er 15 Sekunden (150 Takte). Gezählt wird Spielzeit bei Tempo 1 ohne Schlafen
   (600 Takte = 1 Minute). Die Vorgaben:
   - Forum 2 nach etwa 8–12 Minuten, Forum 3 nach etwa 20–28,
   - der erste Feldzug bricht vor Forum 3 auf (KONZEPT 15.1; bis 15.12.2026 waren es 25–30 Minuten) und wird gewonnen,
   - in der ersten halben Stunde vergehen nie mehr als gut drei Minuten ohne jeden Handgriff,
   - niemand hungert, das Dorf wächst. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand } from '../src/kern/zustand.js';
import { spielTakt } from '../src/kern/spiel.js';
import { bus } from '../src/kern/bus.js';
import { einwohnerZahl } from '../src/dorf/einwohner.js';
import { neuerBot, handgriff, STILE, unterwegs } from './tempo-bot.js';

const MIN = 600, LESEN = 150, SAATEN = [1, 2, 3, 4, 5, 6];

/** Ein Lauf bis Forum 3 und zum ersten Kampf (höchstens 40 Minuten). */
function lauf(saat) {
  const z = neuerZustand(saat), m = neuerBot('senat'), schritt = STILE.senat.schritt;
  const aus = { saat, meilen: {}, laengsteLuecke: 0, hunger: 0, einwohner20: null };
  const meile = n => { if (aus.meilen[n] === undefined) aus.meilen[n] = +(z.zeit.takt / MIN).toFixed(1); };
  const melde = bus.melde;
  bus.melde = (name, d = {}) => {
    if (name === 'forum-ausgebaut') meile('forum' + d.stufe);
    else if (name === 'feldzug-gestartet') meile('feldzug');
    else if (name === 'feldzug-kampf') { meile('kampf'); if (d.bericht.sieg) meile('sieg'); }
    else if (name === 'meldung' && (d.code === 'brot-aus' || d.code === 'essen-aus')) aus.hunger++;
    return melde.call(bus, name, d);
  };
  const start = z.zeit.takt;
  let letzteTat = 0, pauseBis = 0;
  try {
    for (let t = 0; t < 40 * MIN && (aus.meilen.kampf === undefined || aus.meilen.forum3 === undefined); t++) {
      if (t >= pauseBis && t % schritt === 0) {
        const r = handgriff(z, m);
        if (r.tat) {
          if (t < 30 * MIN) aus.laengsteLuecke = Math.max(aus.laengsteLuecke, (t - letzteTat) / 10);
          letzteTat = t;
          if (r.tat.art === 'auftrag' && String(r.tat.was).startsWith('es-')) pauseBis = t + LESEN;
        }
      }
      if (t === 20 * MIN) aus.einwohner20 = einwohnerZahl(z) + unterwegs(z);      // mit denen, die gerade auf dem Feldzug sind
      spielTakt(z);
    }
  } finally { bus.melde = melde; }
  for (const k in aus.meilen) aus.meilen[k] = +(aus.meilen[k] - start / MIN).toFixed(1);
  return aus;
}

const median = l => { const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

test('Tempo zügig: Forum 2, Forum 3 und der erste Feldzug kommen zur rechten Zeit (Senats-Spieler, sechs Saaten)', () => {
  const laeufe = SAATEN.map(lauf);
  for (const l of laeufe) {
    console.log('  Saat ' + l.saat + ': Forum 2 ' + l.meilen.forum2 + ' · Forum 3 ' + l.meilen.forum3 + ' · Feldzug ' + l.meilen.feldzug +
      ' · Sieg ' + l.meilen.sieg + ' min · längste Lücke ' + l.laengsteLuecke + ' s · Einwohner nach 20 min ' + l.einwohner20);
  }
  const werte = k => laeufe.map(l => l.meilen[k]);
  for (const l of laeufe) {
    const m = l.meilen, s = 'Saat ' + l.saat + ': ';
    assert.ok(m.forum2 >= 7 && m.forum2 <= 12, s + 'Forum 2 nach ' + m.forum2 + ' min');
    assert.ok(m.forum3 >= 18 && m.forum3 <= 32, s + 'Forum 3 nach ' + m.forum3 + ' min');
    assert.ok(m.feldzug >= 15 && m.feldzug <= 28 && m.feldzug < m.forum3, s + 'erster Feldzug nach ' + m.feldzug + ' min, Forum 3 nach ' + m.forum3);
    assert.ok(m.sieg !== undefined, s + 'der erste Kampf ist gewonnen');
    assert.ok(l.laengsteLuecke <= 240, s + 'längste Lücke ohne Handgriff ' + l.laengsteLuecke + ' s');
    assert.equal(l.hunger, 0, s + 'niemand hungert');
    assert.ok(l.einwohner20 >= 18, s + 'nach 20 Minuten ' + l.einwohner20 + ' Einwohner');
  }
  /* die Mitte liegt im eigentlichen Ziel */
  assert.ok(median(werte('forum2')) >= 8 && median(werte('forum2')) <= 12, 'Forum 2 im Mittel ' + median(werte('forum2')));
  assert.ok(median(werte('forum3')) >= 20 && median(werte('forum3')) <= 28, 'Forum 3 im Mittel ' + median(werte('forum3')));
  assert.ok(median(werte('feldzug')) >= 17 && median(werte('feldzug')) <= 25, 'Feldzug im Mittel ' + median(werte('feldzug')));
});
