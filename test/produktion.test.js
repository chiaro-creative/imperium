/* Tests für dorf/produktion.js: Betriebe, Felder, jede Regel und jeder grund-Code.
   Aufruf: node --test test/produktion.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeGebaeude, erzeugeEinwohner } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { REGELN } from '../src/daten/regeln.js';

/* Diese Datei prüft den Mechanismus „Umzugszeit“ (Gebäude ruht nach dem Versetzen). Im Spiel steht die Zeit
   seit 14.12.2026 auf 0 (Versetzen geht sofort); hier gelten die früheren Werte, damit der Mechanismus geprüft bleibt.
   Dass es im Spiel sofort geht, prüft test/versetzen-sofort.test.js. */
REGELN.umzugTakte = 1200;
REGELN.umzugMauerTakte = 2400;
import { ZEIT } from '../src/daten/zeit.js';
import { legeWeg, versetze } from '../src/dorf/bauen.js';
import {
  taktProduktion, saee, ernte, kannSaeen, kannErnten, setzeBetrieb, feldZustand, betriebZustand
} from '../src/dorf/produktion.js';
import { dorf, stelleUhr, stelle, besetze, sichereArbeiter, takte, arbeite, lausche, kopie } from './dorf-a-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

const HOLZ = GEBAEUDE.holzfaeller.rezepte[0];       // { rein: {}, raus: { holz: n }, takte }
const MEHL = GEBAEUDE.muehle.rezepte[0];
const WEIZEN = GEBAEUDE.weizenfeld.feld;

/* ------------------------------------------------------------------ Betriebe */

test('Betrieb ohne Arbeiter steht: keine-arbeiter', () => {
  const z = dorf(), g = stelle(z, 'holzfaeller', 16, 16), holz = menge(z, 'holz');
  arbeite(z, 1000);
  assert.equal(menge(z, 'holz'), holz);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.leistung, b.besetzt, b.plaetze], [false, 'keine-arbeiter', 0, 0, 1]);
  assert.deepEqual(b.rezept, HOLZ);
});

test('Betrieb mit Arbeiter: ein Durchgang dauert genau rezept.takte, das Erzeugnis kommt am Ende', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  arbeite(z, HOLZ.takte - 1);
  assert.equal(menge(z, 'holz'), holz);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.leistung, b.tempo, b.weg], [true, null, 1, 1, false]);
  assert.ok(Math.abs(b.fortschritt - (HOLZ.takte - 1) / HOLZ.takte) < 1e-9);
  arbeite(z, 1);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
  arbeite(z, HOLZ.takte * 4);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz * 5);
  assert.equal(z.statistik.produktion.erzeugt.holz, HOLZ.raus.holz * 5);
});

test('Zutaten werden zu Beginn eines Durchgangs genommen, nicht vorher und nicht doppelt', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'muehle', 16, 16));
  z.lager.weizen = 5;
  arbeite(z, 1);
  assert.equal(menge(z, 'weizen'), 3);
  assert.equal(menge(z, 'mehl'), 0);
  assert.deepEqual(betriebZustand(z, g).rezept, MEHL);
  arbeite(z, MEHL.takte - 2);
  assert.deepEqual([menge(z, 'weizen'), menge(z, 'mehl')], [3, 0]);
  arbeite(z, 1);                                   // fertig – und der nächste Durchgang beginnt im selben Takt
  assert.deepEqual([menge(z, 'weizen'), menge(z, 'mehl')], [1, 2]);
  arbeite(z, MEHL.takte);
  assert.deepEqual([menge(z, 'weizen'), menge(z, 'mehl')], [1, 4]);
  arbeite(z, MEHL.takte * 3);                      // 1 Weizen reicht nicht für einen Durchgang
  assert.deepEqual([menge(z, 'weizen'), menge(z, 'mehl')], [1, 4]);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.fortschritt], [false, 'fehlt-ware', 0]);
  assert.deepEqual(b.fehlt, ['weizen']);
});

test('fehlt-ware nennt alle fehlenden Zutaten', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'baeckerei', 16, 16));
  z.lager.holz = 0; z.lager.mehl = 1;
  assert.deepEqual(betriebZustand(z, g).fehlt.sort(), ['holz', 'mehl']);
  z.lager.holz = 5;
  assert.deepEqual(betriebZustand(z, g).fehlt, ['mehl']);
  z.lager.mehl = 2;
  assert.deepEqual([betriebZustand(z, g).grund, betriebZustand(z, g).laeuft], [null, true]);
});

test('lager-voll: Ein Betrieb beginnt nicht, wenn das Erzeugnis nicht hineinpasst – die Zutaten bleiben im Lager', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'saegewerk', 16, 16));
  z.lager.bretter = kapazitaet(z) - 1;             // 2 Bretter passen nicht mehr
  const holz = menge(z, 'holz');
  arbeite(z, 500);
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(menge(z, 'bretter'), kapazitaet(z) - 1);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund], [false, 'lager-voll']);
  z.lager.bretter = 0;
  arbeite(z, GEBAEUDE.saegewerk.rezepte[0].takte);
  assert.equal(menge(z, 'bretter'), 2);
});

test('lager-voll: Wird das Lager während eines Durchgangs voll, wartet das Erzeugnis und geht nicht verloren', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16));
  z.lager.holz = 0;
  arbeite(z, 50);
  z.lager.holz = kapazitaet(z);
  arbeite(z, 1000);
  assert.equal(menge(z, 'holz'), kapazitaet(z));
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.fortschritt], [false, 'lager-voll', 1]);
  z.lager.holz = 10;
  arbeite(z, 1);
  assert.equal(menge(z, 'holz'), 10 + HOLZ.raus.holz);
});

test('Münzen und andere Waren ohne Obergrenze gelten nie als voll', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16));
  const alt = GEBAEUDE.holzfaeller.rezepte;
  GEBAEUDE.holzfaeller.rezepte = [{ rein: {}, raus: { muenzen: 1 }, takte: 10 }];
  try {
    z.lager.muenzen = 1e6;
    arbeite(z, 10);
    assert.equal(menge(z, 'muenzen'), 1e6 + 1);
    assert.equal(betriebZustand(z, g).laeuft, true);
  } finally { GEBAEUDE.holzfaeller.rezepte = alt; }
});

test('im-bau: Baustellen und Gebäude im Umzug arbeiten nicht', () => {
  const z = dorf();
  const g = besetze(z, erzeugeGebaeude(z, 'holzfaeller', 16, 16, 'bau'));
  g.rest = 100000;
  const holz = menge(z, 'holz');
  arbeite(z, 500);
  assert.equal(menge(z, 'holz'), holz);
  assert.deepEqual([betriebZustand(z, g).laeuft, betriebZustand(z, g).grund], [false, 'im-bau']);
  g.status = 'umzug';
  arbeite(z, 500);
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(betriebZustand(z, g).grund, 'im-bau');
});

test('Tempo: halbe Besetzung braucht doppelt so lange', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'mine', 16, 16), 1), r = GEBAEUDE.mine.rezepte[0];
  z.forum.stufe = 3;
  assert.equal(GEBAEUDE.mine.arbeitsplaetze, 2);
  arbeite(z, r.takte * 2 - 1);
  assert.equal(menge(z, 'eisenerz'), 0);
  assert.deepEqual([betriebZustand(z, g).leistung, betriebZustand(z, g).besetzt, betriebZustand(z, g).plaetze], [0.5, 1, 2]);
  arbeite(z, 1);
  assert.equal(menge(z, 'eisenerz'), r.raus.eisenerz);
});

test('Tempo: nachts halbe Kraft, grund nacht ist nur ein Hinweis (laeuft bleibt true)', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  stelleUhr(z, 0, 0.8);
  assert.equal(zeitInfo(z).nacht, true);
  const dauer = HOLZ.takte / ZEIT.nachtTempoProduktion;
  arbeite(z, dauer - 1);
  assert.equal(menge(z, 'holz'), holz);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.leistung, b.tempo], [true, 'nacht', ZEIT.nachtTempoProduktion, ZEIT.nachtTempoProduktion]);
  arbeite(z, 1);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
  stelleUhr(z, 1, 0.3);
  assert.equal(betriebZustand(z, g).grund, null);
});

test('Tempo: eine Straße macht nicht mehr schneller (wegBonus ist 0, seit Straßen Pflicht sind)', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  assert.equal(legeWeg(z, 16, 18).ok, true);
  const dauer = Math.ceil(HOLZ.takte / (1 + REGELN.wegBonus));
  arbeite(z, dauer - 1);
  assert.equal(menge(z, 'holz'), holz);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.weg, b.leistung, b.tempo], [true, true, 1, 1 + REGELN.wegBonus]);
  arbeite(z, 1);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
});

test('Tempo: bei Zufriedenheit unter der Grenze langsamer', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  z.zufriedenheit.wert = REGELN.unzufriedenAb - 1;
  const dauer = Math.ceil(HOLZ.takte / REGELN.unzufriedenTempo);
  arbeite(z, dauer - 1);
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(betriebZustand(z, g).tempo, REGELN.unzufriedenTempo);
  arbeite(z, 1);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
  z.zufriedenheit.wert = REGELN.unzufriedenAb;                 // genau auf der Grenze zählt noch als zufrieden genug
  assert.equal(betriebZustand(z, g).tempo, 1);
});

test('Angebrochene Arbeit zählt für den nächsten Durchgang: über lange Zeit stimmt die Menge genau', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16));
  z.lager.holz = 0;
  z.zufriedenheit.wert = 10;                                   // Tempo 0,75 → ein Durchgang dauert 266,67 Takte
  arbeite(z, 8000);                                            // 8000 × 0,75 = 6000 Arbeit = 30 Durchgänge
  assert.equal(menge(z, 'holz'), 30 * HOLZ.raus.holz);
  assert.ok(g.prod.fort >= 0 && g.prod.fort < 1);
});

test('Arbeiterlisten: leer, kaputt, fremde IDs, doppelte, zu viele, Soldaten und Rekruten', () => {
  const z = dorf(), g = stelle(z, 'mine', 16, 16);
  const [a, b, c] = [0, 1, 2].map(() => erzeugeEinwohner(z, 0, 0));
  const voll = liste => { g.arbeiter = liste; return betriebZustand(z, g).besetzt; };
  for (const kaputt of [undefined, null, 'abc', 7, {}, []]) {
    assert.equal(voll(kaputt), 0);
    assert.doesNotThrow(() => arbeite(z, 3));
  }
  assert.equal(menge(z, 'eisenerz'), 0);
  assert.equal(voll([987654]), 0, 'Einwohner gibt es nicht (mehr)');
  assert.equal(voll([null, undefined, 'x', -1]), 0);
  assert.equal(voll([a.id]), 1);
  assert.equal(voll([a.id, a.id]), 1, 'derselbe zählt nur einmal');
  assert.equal(voll([a.id, 987654, b.id]), 2);
  assert.equal(voll([a.id, b.id, c.id]), 2, 'nie mehr als Arbeitsplätze');
  assert.equal(betriebZustand(z, g).leistung, 1);
  b.rolle = 'soldat';
  assert.equal(voll([a.id, b.id]), 1, 'Soldaten arbeiten nicht');
  b.rolle = 'rekrut';
  assert.equal(voll([a.id, b.id]), 1, 'Rekruten arbeiten nicht');
  b.rolle = 'arbeiter';
  /* jemand zieht weg: die Liste zeigt noch auf ihn, gezählt wird er nicht mehr */
  g.arbeiter = [a.id, b.id];
  arbeite(z, 5);
  z.einwohner.splice(z.einwohner.indexOf(a), 1);
  assert.equal(betriebZustand(z, g).besetzt, 1);
  z.einwohner.splice(z.einwohner.indexOf(b), 1);
  assert.equal(betriebZustand(z, g).besetzt, 0);
  assert.equal(betriebZustand(z, g).grund, 'keine-arbeiter');
  assert.doesNotThrow(() => arbeite(z, 50));
  /* die Einwohnerliste wird ersetzt (wie nach dem Laden): der Merker darf nichts Falsches liefern */
  z.einwohner = [{ ...c, id: a.id }];
  assert.equal(betriebZustand(z, g).besetzt, 1);
  z.einwohner[0] = { ...c, id: 555 };
  assert.equal(betriebZustand(z, g).besetzt, 0);
});

test('setzeBetrieb: pausieren gibt die Arbeiter frei, der Durchgang bleibt stehen und läuft später weiter', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'muehle', 16, 16));
  const arbeiter = z.einwohner.find(e => e.id === g.arbeiter[0]);
  arbeite(z, 60);
  assert.deepEqual(setzeBetrieb(z, g.id, false), { ok: true, an: false });
  assert.equal(g.an, false);
  assert.deepEqual(g.arbeiter, []);
  assert.deepEqual([arbeiter.arbeit, arbeiter.rolle], [null, 'frei']);
  let b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund], [false, 'pausiert']);
  assert.ok(Math.abs(b.fortschritt - 60 / MEHL.takte) < 1e-9);
  g.arbeiter = [arbeiter.id];                       // selbst wenn noch jemand eingetragen wäre: pausiert bleibt pausiert
  arbeite(z, 500);
  assert.equal(menge(z, 'mehl'), 0);
  assert.equal(betriebZustand(z, g).grund, 'pausiert');
  assert.deepEqual(setzeBetrieb(z, g.id, true), { ok: true, an: true });
  arbeite(z, MEHL.takte - 60 - 1);
  assert.equal(menge(z, 'mehl'), 0);
  arbeite(z, 1);
  assert.equal(menge(z, 'mehl'), MEHL.raus.mehl);
});

test('setzeBetrieb: unbekannt, nicht-moeglich (kein Betrieb), im-bau', () => {
  const z = dorf();
  assert.equal(setzeBetrieb(z, 4711, false).grund, 'unbekannt');
  assert.equal(setzeBetrieb(z, undefined, false).grund, 'unbekannt');
  assert.equal(setzeBetrieb(z, z.gebaeude.find(g => g.typ === 'haus').id, false).grund, 'nicht-moeglich');
  assert.equal(setzeBetrieb(z, z.gebaeude.find(g => g.typ === 'forum').id, false).grund, 'nicht-moeglich');
  const baustelle = erzeugeGebaeude(z, 'muehle', 16, 16, 'bau');
  assert.equal(setzeBetrieb(z, baustelle.id, false).grund, 'im-bau');
  assert.equal(baustelle.an, true);
  assert.equal(setzeBetrieb(z, stelle(z, 'taverne', 20, 16).id, false).ok, true, 'auch die Taverne lässt sich pausieren');
});

test('betriebZustand: Gebäude ohne Rezept (Taverne, Haus) und Unsinn', () => {
  const z = dorf();
  const taverne = stelle(z, 'taverne', 16, 16);
  assert.deepEqual([betriebZustand(z, taverne).laeuft, betriebZustand(z, taverne).grund, betriebZustand(z, taverne).rezept], [false, 'keine-arbeiter', null]);
  besetze(z, taverne);
  assert.deepEqual([betriebZustand(z, taverne).laeuft, betriebZustand(z, taverne).grund], [true, null]);
  const haus = z.gebaeude.find(g => g.typ === 'haus');
  assert.deepEqual([betriebZustand(z, haus).laeuft, betriebZustand(z, haus).grund, betriebZustand(z, haus).rezept], [true, null, null]);
  haus.status = 'ausbau';
  assert.equal(betriebZustand(z, haus).grund, 'im-bau');
  for (const unsinn of [null, undefined, {}, { typ: 'gibtsnicht' }]) {
    assert.deepEqual([betriebZustand(z, unsinn).laeuft, betriebZustand(z, unsinn).rezept], [false, null]);
    assert.equal(feldZustand(z, unsinn).grund, 'nicht-moeglich');
  }
});

test('Betrieb versetzen: der Durchgang ruht während des Umzugs und läuft danach weiter', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'muehle', 16, 16));
  arbeite(z, 100);
  versetze(z, g.id, 20, 16);
  assert.deepEqual(g.arbeiter, []);
  besetze(z, g);
  arbeite(z, REGELN.umzugTakte - 1);
  assert.equal(menge(z, 'mehl'), 0);
  arbeite(z, 1 + MEHL.takte - 100);
  assert.equal(menge(z, 'mehl'), MEHL.raus.mehl);
});

test('Vorrang bei knappem Holz: Die Bäckerei bekommt ihr Holz vor den Sägewerken (def.vorrang)', () => {
  const lauf = vorrang => {
    const alt = GEBAEUDE.baeckerei.vorrang;
    GEBAEUDE.baeckerei.vorrang = vorrang;
    try {
      const z = dorf();
      Object.assign(z.lager, { holz: 0, mehl: 200, brot: 0, bretter: 0 });
      for (const x of [16, 19, 22, 25]) besetze(z, stelle(z, 'saegewerk', x, 16));     // vier Sägewerke, zuerst gebaut
      besetze(z, stelle(z, 'baeckerei', 16, 20));
      besetze(z, stelle(z, 'holzfaeller', 19, 20));                                    // ein Holzfäller: Holz ist knapp
      arbeite(z, 4200);
      return { brot: menge(z, 'brot'), bretter: menge(z, 'bretter') };
    } finally { GEBAEUDE.baeckerei.vorrang = alt; }
  };
  assert.equal(GEBAEUDE.baeckerei.vorrang, 1);
  const mit = lauf(GEBAEUDE.baeckerei.vorrang), ohne = lauf(undefined);
  const moeglich = Math.floor(4200 / GEBAEUDE.baeckerei.rezepte[0].takte) * GEBAEUDE.baeckerei.rezepte[0].raus.brot;
  assert.ok(mit.brot >= moeglich * 0.9, 'mit Vorrang backt die Bäckerei fast ununterbrochen: ' + mit.brot + ' von ' + moeglich);
  assert.ok(mit.bretter > 0, 'die Sägewerke bekommen den Rest');
  assert.ok(ohne.brot < mit.brot / 2, 'ohne Vorrang sägen die Sägewerke der Bäckerei das Holz weg: ' + ohne.brot);
});

/* ------------------------------------------------------------------ Kelterei: zwei Rezepte */

test('Kelterei: aus Trauben wird verlässlich Wein, nichts bleibt hängen', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'kelterei', 16, 16));
  const [wein, most] = GEBAEUDE.kelterei.rezepte;
  assert.deepEqual([Object.keys(wein.raus), Object.keys(most.raus)], [['wein'], ['most']], 'das fertigere Erzeugnis steht zuerst');
  z.lager.trauben = 24;
  arbeite(z, 1);
  assert.deepEqual(betriebZustand(z, g).rezept, most);
  arbeite(z, 24 * (wein.takte + most.takte) - 2);
  assert.equal(menge(z, 'wein'), 23);
  arbeite(z, 1);
  assert.deepEqual([menge(z, 'trauben'), menge(z, 'most'), menge(z, 'wein')], [0, 0, 24]);
  assert.equal(g.prod.rezept, -1);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.fehlt], [false, 'fehlt-ware', ['trauben']]);
});

test('Kelterei: krumme Mengen, Most aus dem Lager und zwei Keltereien zugleich – alles wird Wein', () => {
  const z = dorf();
  besetze(z, stelle(z, 'kelterei', 16, 16));
  besetze(z, stelle(z, 'kelterei', 20, 16));
  z.lager.trauben = 7; z.lager.most = 3;
  arbeite(z, 3000);
  assert.deepEqual([menge(z, 'trauben'), menge(z, 'most'), menge(z, 'wein')], [0, 0, 10]);
  assert.ok(z.gebaeude.filter(g => g.typ === 'kelterei').every(g => g.prod.rezept === -1));
});

test('Kelterei: Most hat Vorrang vor neuen Trauben', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'kelterei', 16, 16));
  z.lager.trauben = 5; z.lager.most = 1;
  arbeite(z, 1);
  assert.deepEqual([menge(z, 'trauben'), menge(z, 'most')], [5, 0]);
  assert.deepEqual(betriebZustand(z, g).rezept, GEBAEUDE.kelterei.rezepte[0]);
});

test('Kelterei: ist das Weinlager voll, staut sich nichts unwiederbringlich – später wird alles Wein', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'kelterei', 16, 16));
  z.lager.wein = kapazitaet(z); z.lager.trauben = 6;
  arbeite(z, 3000);
  assert.deepEqual([menge(z, 'trauben'), menge(z, 'most'), menge(z, 'wein')], [0, 6, kapazitaet(z)]);
  assert.deepEqual([betriebZustand(z, g).laeuft, betriebZustand(z, g).grund], [false, 'lager-voll']);
  z.lager.wein = 0;
  arbeite(z, 6 * GEBAEUDE.kelterei.rezepte[0].takte);
  assert.deepEqual([menge(z, 'most'), menge(z, 'wein')], [0, 6]);
});

test('Kelterei: pausieren mitten im Durchgang und fortsetzen verliert nichts', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'kelterei', 16, 16));
  z.lager.trauben = 4;
  for (let i = 0; i < 12; i++) {
    arbeite(z, 70);
    setzeBetrieb(z, g.id, false);
    arbeite(z, 30);
    setzeBetrieb(z, g.id, true);
    besetze(z, g);
  }
  arbeite(z, 400);
  assert.deepEqual([menge(z, 'trauben'), menge(z, 'most'), menge(z, 'wein')], [0, 0, 4]);
});

/* ------------------------------------------------------------------ Felder */

test('saee: unbekannt, nicht-moeglich, im-bau, pausiert, keine-arbeiter, falsche-jahreszeit, schon-gesaet', () => {
  const z = dorf();
  assert.equal(saee(z, 123456).grund, 'unbekannt');
  assert.equal(kannSaeen(z, null).grund, 'unbekannt');
  assert.equal(saee(z, stelle(z, 'muehle', 30, 16).id).grund, 'nicht-moeglich');
  const baustelle = besetze(z, erzeugeGebaeude(z, 'weizenfeld', 16, 20, 'bau'));
  assert.equal(saee(z, baustelle.id).grund, 'im-bau');
  const feld = stelle(z, 'weizenfeld', 16, 16);
  assert.equal(saee(z, feld.id).grund, 'keine-arbeiter');
  assert.deepEqual([feldZustand(z, feld).kannSaeen, feldZustand(z, feld).grund], [false, 'keine-arbeiter']);
  besetze(z, feld);
  feld.an = false;
  assert.equal(saee(z, feld.id).grund, 'pausiert');
  feld.an = true;
  for (const [tag, name] of [[12, 'Herbst'], [17, 'Herbst'], [18, 'Winter'], [23, 'Winter']]) {
    stelleUhr(z, tag);
    assert.equal(zeitInfo(z).jahreszeitName, name);
    assert.equal(saee(z, feld.id).grund, 'falsche-jahreszeit', 'Tag ' + tag);
    assert.equal(feldZustand(z, feld).grund, 'falsche-jahreszeit');
  }
  assert.equal(feld.feld === undefined || feld.feld.gesaet === false, true);
  for (const tag of [0, 5, 6, 11, 24]) {                      // Frühling, Sommer, nächster Frühling
    stelleUhr(z, tag);
    assert.deepEqual(kannSaeen(z, feld.id), { ok: true, ware: 'weizen', reifNach: WEIZEN.reifNach }, 'Tag ' + tag);
  }
  const gehoert = lausche(['gesaet'], () => assert.deepEqual(saee(z, feld.id), { ok: true, ware: 'weizen' }));
  assert.deepEqual(gehoert.map(e => [e.name, e.daten.gebaeude, e.daten.ware]), [['gesaet', feld, 'weizen']]);
  assert.equal(saee(z, feld.id).grund, 'schon-gesaet');
  assert.equal(z.statistik.produktion.gesaet, 1);
});

test('Feld wächst nur mit Arbeiter; Phasen leer → frisch → halb → reif; Ereignis feld-reif', () => {
  const z = dorf(), feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  let f = feldZustand(z, feld);
  assert.deepEqual([f.phase, f.wachstum, f.fortschritt, f.kannSaeen, f.kannErnten, f.grund, f.ware], ['leer', 0, 0, true, false, null, 'weizen']);
  saee(z, feld.id);
  f = feldZustand(z, feld);
  assert.deepEqual([f.phase, f.wachstum, f.fortschritt, f.kannSaeen, f.kannErnten, f.grund], ['waechst', 1, 0, false, false, null]);
  assert.equal(betriebZustand(z, feld).laeuft, true);

  const arbeiter = feld.arbeiter;
  feld.arbeiter = [];
  arbeite(z, 1000);
  f = feldZustand(z, feld);
  assert.deepEqual([f.fortschritt, f.grund], [0, 'keine-arbeiter'], 'ohne Arbeiter kein Wachstum');
  feld.arbeiter = arbeiter;

  arbeite(z, WEIZEN.reifNach / 2 - 1);
  assert.equal(feldZustand(z, feld).wachstum, 1);
  arbeite(z, 1);
  f = feldZustand(z, feld);
  assert.deepEqual([f.phase, f.wachstum, f.fortschritt], ['waechst', 2, 0.5]);
  feld.an = false;
  arbeite(z, 500);
  assert.deepEqual([feldZustand(z, feld).fortschritt, feldZustand(z, feld).grund], [0.5, 'pausiert'], 'pausiert wächst nichts');
  feld.an = true;
  stelleUhr(z, 2, 0.9);                                        // nachts wächst es genauso
  arbeite(z, WEIZEN.reifNach / 2 - 1);
  assert.equal(feldZustand(z, feld).phase, 'waechst');
  assert.equal(ernte(z, feld.id).grund, 'nicht-reif');
  const gehoert = lausche(['feld-reif'], () => arbeite(z, 1));
  f = feldZustand(z, feld);
  assert.deepEqual([f.phase, f.wachstum, f.fortschritt, f.kannSaeen, f.kannErnten, f.grund, f.menge], ['reif', 3, 1, false, true, null, WEIZEN.ertrag]);
  assert.equal(gehoert.length, 1);
  assert.equal(gehoert[0].daten.gebaeude, feld);
  assert.equal(betriebZustand(z, feld).laeuft, false, 'reif: es wächst nichts mehr');
  arbeite(z, 3000);
  assert.equal(feldZustand(z, feld).fortschritt, 1);
});

test('ernte: unbekannt, nicht-moeglich, nicht-reif; reif → Ware ins Lager, Feld leer, Ereignis geerntet', () => {
  const z = dorf(), feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  assert.equal(ernte(z, 999).grund, 'unbekannt');
  assert.equal(kannErnten(z, undefined).grund, 'unbekannt');
  assert.equal(ernte(z, z.gebaeude.find(g => g.typ === 'lager').id).grund, 'nicht-moeglich');
  assert.equal(ernte(z, feld.id).grund, 'nicht-reif');         // leer
  saee(z, feld.id);
  arbeite(z, WEIZEN.reifNach);
  const weizen = menge(z, 'weizen');
  feld.arbeiter = [];                                          // ernten geht auch ohne Arbeiter
  assert.deepEqual(kannErnten(z, feld.id), { ok: true, ware: 'weizen', menge: WEIZEN.ertrag });
  let erg;
  const gehoert = lausche(['geerntet'], () => { erg = ernte(z, feld.id); });
  assert.deepEqual(erg, { ok: true, ware: 'weizen', menge: WEIZEN.ertrag, rest: 0 });
  assert.equal(menge(z, 'weizen'), weizen + WEIZEN.ertrag);
  assert.deepEqual(gehoert.map(e => [e.name, e.daten.gebaeude, e.daten.ware, e.daten.menge]), [['geerntet', feld, 'weizen', WEIZEN.ertrag]]);
  assert.equal(feldZustand(z, feld).phase, 'leer');
  assert.equal(ernte(z, feld.id).grund, 'nicht-reif');
  assert.equal(z.statistik.produktion.geerntet.weizen, WEIZEN.ertrag);
});

test('ernte: Lager fast voll → es wird geerntet, was passt, der Rest bleibt reif stehen; lager-voll nur wenn nichts passt', () => {
  const z = dorf(), feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  saee(z, feld.id);
  arbeite(z, WEIZEN.reifNach);
  z.lager.weizen = kapazitaet(z) - 10;
  assert.equal(kannErnten(z, feld.id).menge, 10);
  assert.deepEqual(ernte(z, feld.id), { ok: true, ware: 'weizen', menge: 10, rest: WEIZEN.ertrag - 10 });
  assert.equal(menge(z, 'weizen'), kapazitaet(z));
  let f = feldZustand(z, feld);
  assert.deepEqual([f.phase, f.kannErnten, f.grund, f.menge], ['reif', false, 'lager-voll', WEIZEN.ertrag - 10]);
  assert.deepEqual(ernte(z, feld.id), { ok: false, grund: 'lager-voll' });
  assert.equal(saee(z, feld.id).grund, 'schon-gesaet');
  z.lager.weizen = 0;
  assert.deepEqual(ernte(z, feld.id), { ok: true, ware: 'weizen', menge: WEIZEN.ertrag - 10, rest: 0 });
  assert.equal(feldZustand(z, feld).phase, 'leer');
  assert.equal(z.statistik.produktion.geerntet.weizen, WEIZEN.ertrag);
});

test('Winter: was auf dem Feld steht, geht verloren (ernte-verloren) – wachsend wie reif', () => {
  const z = dorf();
  const reif = besetze(z, stelle(z, 'weizenfeld', 16, 16)), jung = besetze(z, stelle(z, 'weizenfeld', 21, 16));
  const leer = besetze(z, stelle(z, 'weizenfeld', 16, 20));
  stelleUhr(z, 11);                                            // letzter Sommertag
  saee(z, reif.id);
  reif.feld.wuchs = WEIZEN.reifNach; reif.feld.rest = WEIZEN.ertrag;
  saee(z, jung.id);
  z.zeit.takt = 18 * TAKTE_PRO_TAG - 3;                        // drei Takte vor dem Winter (Tag 18 = erster Wintertag)
  const vorher = lausche(['ernte-verloren'], () => takte(z, 2));
  assert.equal(zeitInfo(z).jahreszeit, 2);
  assert.equal(vorher.length, 0);
  assert.equal(feldZustand(z, reif).phase, 'reif');
  const gehoert = lausche(['ernte-verloren'], () => takte(z, 5));
  assert.equal(zeitInfo(z).jahreszeit, 3);
  assert.deepEqual(gehoert.map(e => e.daten.gebaeude).sort((a, b) => a.id - b.id), [reif, jung]);
  for (const g of [reif, jung, leer]) assert.equal(feldZustand(z, g).phase, 'leer');
  assert.equal(ernte(z, reif.id).grund, 'nicht-reif');
  assert.equal(saee(z, reif.id).grund, 'falsche-jahreszeit');
  assert.equal(z.statistik.produktion.verloren, 2);
});

test('Weinberg und Olivenhain sind Felder mit eigener Ware und Reifezeit', () => {
  const z = dorf();
  z.forum.stufe = 3;
  for (const [typ, x] of [['weinberg', 16], ['olivenhain', 21]]) {
    const def = GEBAEUDE[typ].feld, feld = besetze(z, stelle(z, typ, x, 16));
    assert.equal(saee(z, feld.id).ware, def.ware);
    arbeite(z, def.reifNach - 1);
    assert.equal(feldZustand(z, feld).phase, 'waechst', typ);
    arbeite(z, 1);
    assert.deepEqual(ernte(z, feld.id), { ok: true, ware: def.ware, menge: def.ertrag, rest: 0 });
  }
});

/* ------------------------------------------------------------------ Abläufe */

test('Ablauf über ein ganzes Jahr mit spuleVor: Das Feld sät selbst, wächst, wird geerntet; Herbst, Winter, neuer Frühling', () => {
  const z = dorf();
  z.zeit.takt = 0;
  z.lager.brot = 250;                                          // damit unterwegs niemand hungert
  const feld = stelle(z, 'weizenfeld', 16, 16);
  const ereignisse = [];
  const spule = (bis, bedingung) => {                          // in kleinen Schritten, Arbeiter bleibt gesichert
    while (z.zeit.takt < bis && !(bedingung && bedingung())) {
      sichereArbeiter(z, feld);
      spuleVor(z, Math.min(50, bis - z.zeit.takt));
    }
  };
  const reif = () => feldZustand(z, feld).phase === 'reif';
  const tag = () => z.zeit.takt / TAKTE_PRO_TAG;
  const gehoert = lausche(['gesaet', 'geerntet', 'ernte-verloren', 'feld-reif'], () => {
    /* drei Ernten: gesät an Tag 0, 4 und 8 → reif nach je 4 Tagen */
    for (let runde = 0; runde < 3; runde++) {
      sichereArbeiter(z, feld);
      const start = z.zeit.takt;
      spuleVor(z, 1);
      assert.equal(feldZustand(z, feld).phase, 'waechst', 'sät von selbst in Runde ' + runde + ' an Tag ' + tag().toFixed(2));
      spule(start + TAKTE_PRO_TAG * 3.9);
      assert.equal(feldZustand(z, feld).phase, 'waechst', 'nach 3,9 Tagen noch nicht reif');
      assert.equal(feldZustand(z, feld).wachstum, 2);
      spule(start + TAKTE_PRO_TAG * 5, reif);
      assert.ok(reif(), 'spätestens nach 5 Tagen reif');
      assert.ok(z.zeit.takt - start <= TAKTE_PRO_TAG * 4.3, 'reif nach etwa 4 Tagen, war: ' + ((z.zeit.takt - start) / TAKTE_PRO_TAG).toFixed(2));
      const vorher = menge(z, 'weizen');
      const e = ernte(z, feld.id);
      assert.equal(e.ok, true);
      assert.equal(menge(z, 'weizen'), vorher + e.menge);
      assert.equal(e.menge + e.rest, WEIZEN.ertrag);
    }
    /* jetzt ist Herbst: gesät wird nicht mehr, auch nicht im Winter */
    assert.equal(zeitInfo(z).jahreszeit, 2, 'Tag ' + tag().toFixed(2));
    assert.equal(saee(z, feld.id).grund, 'falsche-jahreszeit');
    spule(TAKTE_PRO_TAG * 24 - 10);
    assert.equal(feldZustand(z, feld).phase, 'leer', 'im Herbst und Winter bleibt das Feld leer');
    z.welt.ruheBis = Infinity;                                 // kein Überfall: Er nähme dem Feld die Ernte vor dem Winter
    /* nächstes Jahr: der erste Frühlingstag sät; reif werden lassen, NICHT ernten → der Winter nimmt die Ernte */
    spule(TAKTE_PRO_TAG * 24 + 10);
    assert.equal(zeitInfo(z).jahr, 2);
    assert.equal(feldZustand(z, feld).phase, 'waechst', 'mit dem Frühling sät es von selbst');
    spule(TAKTE_PRO_TAG * 42 - 10);
    assert.ok(reif(), 'vor dem Winter reif');
    const vorher = menge(z, 'weizen');
    spule(TAKTE_PRO_TAG * 42 + 10);
    assert.equal(zeitInfo(z).jahreszeit, 3);
    assert.equal(feldZustand(z, feld).phase, 'leer');
    assert.ok(menge(z, 'weizen') <= vorher, 'aus der verlorenen Ernte kommt nichts ins Lager');
    assert.equal(saee(z, feld.id).grund, 'falsche-jahreszeit');
    spule(TAKTE_PRO_TAG * 48 + 10);
    assert.equal(feldZustand(z, feld).phase, 'waechst', 'im neuen Frühling geht es weiter');
  });
  for (const e of gehoert) if (e.daten.gebaeude === feld) ereignisse.push(e.name);
  assert.deepEqual(ereignisse, [
    'gesaet', 'feld-reif', 'geerntet', 'gesaet', 'feld-reif', 'geerntet', 'gesaet', 'feld-reif', 'geerntet',
    'gesaet', 'feld-reif', 'ernte-verloren', 'gesaet'
  ]);
  z.welt.ruheBis = 0;
  assert.deepEqual(JSON.parse(JSON.stringify(z)), z, 'der Zustand ist nach zwei Jahren noch reines JSON');
});

test('Feld ohne Arbeiter sät nicht; kommt einer, sät es im nächsten Takt und meldet selbst: true', () => {
  const z = dorf(), feld = stelle(z, 'weizenfeld', 16, 16);
  feld.arbeiter = [];
  arbeite(z, 50);
  assert.equal(feldZustand(z, feld).phase, 'leer');
  besetze(z, feld);
  const gehoert = lausche(['gesaet'], () => arbeite(z, 1));
  assert.equal(gehoert.length, 1);
  assert.equal(gehoert[0].daten.selbst, true);
  assert.equal(gehoert[0].daten.gebaeude, feld);
  assert.equal(z.statistik.produktion.gesaet, 1, 'zählt für den Auftrag „Säe ein Weizenfeld“');
});

test('Feld im Bau oder im Winter sät nicht', () => {
  const z = dorf(), feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  feld.status = 'bau'; feld.rest = 1000;
  arbeite(z, 5);
  assert.equal(feldZustand(z, feld).phase, 'leer');
  feld.status = 'aktiv'; feld.rest = 0;
  stelleUhr(z, 19);
  arbeite(z, 5);
  assert.equal(feldZustand(z, feld).phase, 'leer');
  stelleUhr(z, 13);
  arbeite(z, 5);
  assert.equal(feldZustand(z, feld).phase, 'leer', 'im Herbst wird es bis zum Winter nichts mehr');
});

test('Ablauf: Weizen → Mehl → Brot über zwei Spieltage, Tag und Nacht', () => {
  const z = dorf();
  z.zeit.takt = 0;
  z.lager.weizen = 200; z.lager.holz = 200; z.lager.brot = 0; z.lager.mehl = 0;
  const muehle = besetze(z, stelle(z, 'muehle', 16, 16)), baeckerei = besetze(z, stelle(z, 'baeckerei', 20, 16));
  takte(z, TAKTE_PRO_TAG * 2);
  /* je Tag 1800 Takte volle und 600 Takte halbe Kraft = 2100 Takte Arbeit */
  const arbeit = 2 * (TAKTE_PRO_TAG * ZEIT.nachtAb + TAKTE_PRO_TAG * (1 - ZEIT.nachtAb) * ZEIT.nachtTempoProduktion);
  const mehlDurchgaenge = Math.floor(arbeit / MEHL.takte);
  assert.equal(z.statistik.produktion.erzeugt.mehl, mehlDurchgaenge * MEHL.raus.mehl);
  const brot = GEBAEUDE.baeckerei.rezepte[0];
  const brotDurchgaenge = z.statistik.produktion.erzeugt.brot / brot.raus.brot;
  assert.ok(brotDurchgaenge >= Math.floor(arbeit / brot.takte) - 1 && brotDurchgaenge <= Math.floor(arbeit / brot.takte));
  assert.equal(menge(z, 'brot'), brotDurchgaenge * brot.raus.brot);
  assert.equal(betriebZustand(z, muehle).laeuft, true);
  assert.equal(betriebZustand(z, baeckerei).laeuft, true);
});

test('Speichern und Laden: Produktion und Felder laufen nach JSON-Kopie genauso weiter', () => {
  const z = dorf();
  z.forum.stufe = 3;
  Object.assign(z.lager, { weizen: 60, mehl: 7, holz: 150, stein: 80, trauben: 9, most: 1, ton: 20, oliven: 11, eisenerz: 6, eisen: 2 });
  let x = 16, y = 16;
  for (const typ of ['muehle', 'baeckerei', 'saegewerk', 'steinmetz', 'ziegelei', 'kelterei', 'oelpresse', 'schmelze', 'schmied', 'bogner', 'holzfaeller', 'mine', 'lehmgrube']) {
    const g = besetze(z, stelle(z, typ, x, y));
    if (x % 4 === 0) legeWeg(z, x, y + 2);
    x += 3; if (x > 33) { x = 16; y += 3; }
  }
  const felder = ['weizenfeld', 'weinberg', 'olivenhain'].map((typ, i) => besetze(z, stelle(z, typ, 13 + i * 5, 36)));
  for (const f of felder) assert.equal(saee(z, f.id).ok, true);
  setzeBetrieb(z, z.gebaeude.find(g => g.typ === 'bogner').id, false);
  takte(z, 777);                                               // mitten in vielen Durchgängen
  const geladen = kopie(z);
  assert.deepEqual(geladen, z, 'der Zustand ist reines JSON (kein undefined, NaN, Infinity)');
  const schritt = (s, n) => {
    takte(s, n);
    for (const g of s.gebaeude) if (GEBAEUDE[g.typ].feld) { ernte(s, g.id); saee(s, g.id); }
  };
  for (let i = 0; i < 40; i++) {                               // 40 × 1500 Takte = 25 Spieltage, durch alle Jahreszeiten
    schritt(z, 1500);
    schritt(geladen, 1500);
  }
  assert.deepEqual(geladen, z);
  assert.ok(z.statistik.produktion.erzeugt.wein > 0 && z.statistik.produktion.geerntet.weizen > 0);
  assert.equal(JSON.stringify(z).includes('null'), z.einwohner.length > 0, 'null nur in den Einwohnern (arbeit, heim, traegt)');
});

/* ------------------------------------------------------------------ Leistung */

test('Leistung: 10000 Takte mit 120 Betrieben und Feldern laufen schnell durch', () => {
  const z = dorf();
  z.forum.stufe = 3;
  z.rev++;
  for (const ware of ['weizen', 'mehl', 'holz', 'stein', 'ton', 'trauben', 'most', 'oliven', 'eisenerz', 'eisen', 'brot']) z.lager[ware] = 100;
  const typen = ['holzfaeller', 'muehle', 'baeckerei', 'saegewerk', 'steinmetz', 'ziegelei', 'kelterei', 'lehmgrube', 'mine', 'schmelze', 'schmied', 'bogner', 'oelpresse'];
  const betriebe = [];
  /* 12 Felder oben, darunter Betriebe im Raster – Überschneidungen mit der Startaufstellung sind für die Messung egal */
  for (let i = 0; i < 12; i++) betriebe.push(stelle(z, ['weizenfeld', 'weinberg', 'olivenhain'][i % 3], 12 + (i % 6) * 4, 12 + Math.floor(i / 6) * 3));
  for (let i = 0; betriebe.length < 120; i++) betriebe.push(stelle(z, typen[i % typen.length], 12 + (i % 14) * 2, 18 + Math.floor(i / 14) * 2));
  for (const g of betriebe) {
    besetze(z, g);
    if (GEBAEUDE[g.typ].feld) saee(z, g.id);
  }
  for (let x = 12; x < 40; x += 3) z.wege[x + ',17'] = 1;
  z.rev++;
  assert.equal(z.gebaeude.filter(g => GEBAEUDE[g.typ].rezepte || GEBAEUDE[g.typ].feld).length, 120);

  arbeite(z, 200);                                             // warmlaufen
  const start = performance.now();
  takte(z, 10000);                                             // Zeit + Bauen + Produktion + Militär (alles von Dorf A)
  const dauer = performance.now() - start;
  const erzeugt = Object.values(z.statistik.produktion.erzeugt).reduce((a, b) => a + b, 0);
  console.log('    Leistung: 10000 Takte, 120 Betriebe/Felder, ' + z.einwohner.length + ' Einwohner: ' + dauer.toFixed(0) + ' ms (' +
    (dauer / 10).toFixed(1) + ' µs je Takt), dabei ' + erzeugt + ' Waren erzeugt');
  assert.ok(erzeugt > 1000, 'die Betriebe haben wirklich gearbeitet');
  assert.ok(dauer < 1500, 'zu langsam: ' + dauer.toFixed(0) + ' ms');

  /* Abfragen der Grafik: betriebZustand und feldZustand für jedes Gebäude, 600-mal (10 Sekunden bei 60 Bildern) */
  const start2 = performance.now();
  let laufen = 0;
  for (let i = 0; i < 600; i++) for (const g of betriebe) { if (betriebZustand(z, g).laeuft) laufen++; feldZustand(z, g); }
  const dauer2 = performance.now() - start2;
  console.log('    Abfragen: 600 × 120 × (betriebZustand + feldZustand): ' + dauer2.toFixed(0) + ' ms (' + (dauer2 / 600).toFixed(3) + ' ms je Bild)');
  assert.ok(dauer2 < 2500, 'Abfragen zu langsam: ' + dauer2.toFixed(0) + ' ms');
});
