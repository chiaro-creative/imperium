/* Land roden (KONZEPT 14.3, dorf/rodung.js): Feldgrenzen mit und ohne Rodung bei allen Forum-Stufen, Kosten,
   Grenzen am Kartenrand und am Ufer, die Arbeit über einen Tag, alte Spielstände, Forum-Aufstieg, Hafen und
   Aufstellungen auf gerodetem Land. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTE } from '../src/kern/konstanten.js';
import { FORUM, FORUM_MAX, feldGroesse } from '../src/daten/forum.js';
import { RODUNG } from '../src/daten/rodung.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { baufeld, imBaufeld, FELD_GRENZE } from '../src/kern/raster.js';
import { neuerZustand, migriere } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { bus } from '../src/kern/bus.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { menge } from '../src/dorf/lager.js';
import { kannBauen, baue, kannForumAusbauen, baueForumAus, versetze } from '../src/dorf/bauen.js';
import { FLUSS, istFluss, festeStrasse, legeFesteStrasse, HAFEN_STRASSE_X } from '../src/dorf/hafen.js';
import { speichereAufstellung, kannLaden, ladeAufstellung, planAusZustand, planSetze, planPruefe } from '../src/dorf/aufstellung.js';
import {
  SEITEN, stand, rodungsKosten, streifen, kannRoden, rode, taktRodung, laufendeRodung, rodungInfo, feldMitRodung, holzAus
} from '../src/dorf/rodung.js';
import { naturPlan, feldPixel, feldInPixeln } from '../src/grafik/welt/natur.js';
import { dorf, stelle } from './dorf-a-hilfe.js';

const reich = z => Object.assign(z.lager, { muenzen: 100000, werkzeug: 500 });
function dorfAb(stufe) { const z = dorf(); z.forum.stufe = stufe; reich(z); return z; }

function lausche(namen, fn) {
  const aus = [], ab = namen.map(n => bus.an(n, d => aus.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) if (typeof a === 'function') a(); }
  return aus;
}

/* Rodung sofort fertig machen (Tag vorspulen, nur die Rodung) */
function fertig(z) {
  const l = z.rodung.laeuft;
  z.zeit.takt = l.start + l.dauer;
  taktRodung(z);
}
function rodeFertig(z, seite) { const r = rode(z, seite); assert.equal(r.ok, true, seite + ': ' + r.grund); fertig(z); return r; }

/* ------------------------------------------------------------------ Feldgrenzen */

test('Feldgrenzen ohne Rodung: bei jeder Forum-Stufe das mittige Quadrat wie bisher', () => {
  for (let stufe = 1; stufe <= FORUM_MAX; stufe++) {
    const z = neuerZustand(); z.forum.stufe = stufe;
    const g = feldGroesse(stufe), x0 = (KARTE - g) / 2, f = baufeld(z);
    assert.deepEqual(f, { x0, y0: x0, x1: x0 + g - 1, y1: x0 + g - 1, breite: g, hoehe: g, groesse: g }, 'Stufe ' + stufe);
    delete z.rodung;
    assert.deepEqual(baufeld(z), f, 'ohne z.rodung dasselbe');
    z.rodung = { norden: 'x', osten: -3, sueden: null, westen: NaN };
    assert.deepEqual(baufeld(z), f, 'kaputte Werte zählen nicht');
  }
});

test('Feldgrenzen mit Rodung: je Streifen zwei Kacheln mehr an der Seite, nie über die Grenze, bei allen Stufen', () => {
  for (let stufe = 1; stufe <= FORUM_MAX; stufe++) {
    for (let n = 0; n <= 6; n++) {
      const z = neuerZustand(); z.forum.stufe = stufe;
      z.rodung = { norden: n, osten: n, sueden: n, westen: n, zahl: 4 * n, laeuft: null };
      const g = feldGroesse(stufe), m = (KARTE - g) / 2, f = baufeld(z);
      assert.equal(f.y0, Math.max(FELD_GRENZE.y0, m - 2 * n), 'Norden ' + stufe + '/' + n);
      assert.equal(f.x0, Math.max(FELD_GRENZE.x0, m - 2 * n), 'Westen');
      assert.equal(f.x1, Math.min(FELD_GRENZE.x1, m + g - 1 + 2 * n), 'Osten');
      assert.equal(f.y1, Math.min(FELD_GRENZE.y1, m + g - 1 + 2 * n), 'Süden');
      assert.equal(f.breite, f.x1 - f.x0 + 1);
      assert.equal(f.hoehe, f.y1 - f.y0 + 1);
      assert.equal(f.groesse, g, 'groesse bleibt das Forum-Quadrat');
      assert.ok(imBaufeld(z, f.x0, f.y0) && imBaufeld(z, f.x1, f.y1) && !imBaufeld(z, f.x0 - 1, f.y0) && !imBaufeld(z, f.x1, f.y1 + 1));
    }
  }
  /* nur eine Seite: Rechteck */
  const z = neuerZustand(); z.forum.stufe = 4; z.rodung = { westen: 2 };
  assert.deepEqual(baufeld(z), { x0: 6, y0: 10, x1: 41, y1: 41, breite: 36, hoehe: 32, groesse: 32 });
});

test('Grenzen: eine Kachel Wald am Kartenrand, im Süden endet das Feld vor Uferwiese und Ufer', () => {
  assert.deepEqual(FELD_GRENZE, { x0: 1, y0: 1, x1: KARTE - 2, y1: KARTE - 3 });
  assert.ok(FELD_GRENZE.y1 < FLUSS.ufer && !istFluss(0, FELD_GRENZE.y1));
  const z = dorfAb(4);
  const zuege = {};
  for (const seite of SEITEN) {
    zuege[seite] = [];
    for (let i = 0; i < 20; i++) {
      const p = kannRoden(z, seite);
      if (!p.ok) { assert.equal(p.grund, 'kein-platz', seite); assert.equal(p.seite, seite); break; }
      zuege[seite].push(p.streifen.breite);
      rodeFertig(z, seite);
    }
    assert.equal(streifen(z, seite), null, seite + ': kein Streifen mehr');
  }
  /* Forum 4: Quadrat 10…41 – nach Norden und Westen 4 Streifen zu 2 und einer zu 1, nach Osten 4 zu 2 und einer
     zu 1 (bis 50), nach Süden 4 zu 2 (bis 49) */
  assert.deepEqual(zuege.norden, [2, 2, 2, 2, 1]);
  assert.deepEqual(zuege.westen, [2, 2, 2, 2, 1]);
  assert.deepEqual(zuege.osten, [2, 2, 2, 2, 1]);
  assert.deepEqual(zuege.sueden, [2, 2, 2, 2]);
  const f = baufeld(z);
  assert.deepEqual([f.x0, f.y0, f.x1, f.y1], [1, 1, 50, 49]);
  assert.equal(rodungInfo(z).moeglich.length, 0);
  assert.equal(rodungInfo(z).zahl, 19);
  /* Der Fluss bleibt Fluss, das Ufer bleibt draußen */
  for (let x = 0; x < KARTE; x += 3) {
    assert.equal(imBaufeld(z, x, FLUSS.ufer), false);
    assert.equal(kannBauen(z, 'haus', x, FLUSS.ufer - 1).ok, false, 'Haus reicht bis ins Ufer ' + x);
  }
});

test('Streifen: Lage, Fläche und Holz an jeder Seite (Forum 4, nichts gerodet)', () => {
  const z = dorfAb(4);
  assert.deepEqual(streifen(z, 'norden'), { seite: 'norden', x0: 10, y0: 8, x1: 41, y1: 9, breite: 2, laenge: 32, kacheln: 64 });
  assert.deepEqual(streifen(z, 'sueden'), { seite: 'sueden', x0: 10, y0: 42, x1: 41, y1: 43, breite: 2, laenge: 32, kacheln: 64 });
  assert.deepEqual(streifen(z, 'westen'), { seite: 'westen', x0: 8, y0: 10, x1: 9, y1: 41, breite: 2, laenge: 32, kacheln: 64 });
  assert.deepEqual(streifen(z, 'osten'), { seite: 'osten', x0: 42, y0: 10, x1: 43, y1: 41, breite: 2, laenge: 32, kacheln: 64 });
  assert.equal(streifen(z, 'oben'), null);
  assert.equal(holzAus(64), 32);
  /* nach einer Rodung im Westen ist der Streifen im Norden länger */
  rodeFertig(z, 'westen');
  assert.equal(streifen(z, 'norden').laenge, 34);
  assert.equal(streifen(z, 'norden').x0, 8);
});

/* ------------------------------------------------------------------ Kosten und Absagen */

test('Kosten: 150 Münzen × Nummer, Werkzeug 4, 6, 8 … höchstens 12 – über alle Seiten gezählt', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(rodungsKosten), [
    { muenzen: 150, werkzeug: 4 }, { muenzen: 300, werkzeug: 6 }, { muenzen: 450, werkzeug: 8 }, { muenzen: 600, werkzeug: 10 },
    { muenzen: 750, werkzeug: 12 }, { muenzen: 900, werkzeug: 12 }, { muenzen: 1350, werkzeug: 12 }
  ]);
  const z = dorf(); z.forum.stufe = 4;
  Object.assign(z.lager, { muenzen: 460, werkzeug: 10 });
  const a = rode(z, 'norden');
  assert.equal(a.ok, true);
  assert.equal(a.nummer, 1);
  assert.deepEqual([menge(z, 'muenzen'), menge(z, 'werkzeug')], [310, 6]);
  fertig(z);
  const b = kannRoden(z, 'osten');
  assert.equal(b.ok, true);
  assert.equal(b.nummer, 2);
  assert.deepEqual(b.kosten, { muenzen: 300, werkzeug: 6 });
  rode(z, 'osten'); fertig(z);
  assert.deepEqual([menge(z, 'muenzen'), menge(z, 'werkzeug')], [10, 0]);
  const c = kannRoden(z, 'norden');
  assert.equal(c.ok, false);
  assert.equal(c.grund, 'zu-teuer');
  assert.deepEqual(c.fehlt, { muenzen: 440, werkzeug: 8 });
  assert.equal(c.nummer, 3, 'die Absage nennt trotzdem Nummer, Kosten und Streifen');
  assert.ok(c.streifen && c.kosten);
  const vorher = JSON.stringify(z);
  assert.equal(rode(z, 'norden').ok, false);
  assert.equal(JSON.stringify(z), vorher, 'zu teuer: nichts verändert');
});

test('Absagen: zu früh, schon im Gange, unbekannte Seite', () => {
  for (let stufe = 1; stufe < RODUNG.abForum; stufe++) {
    const z = dorfAb(stufe);
    assert.deepEqual(kannRoden(z, 'norden'), { ok: false, grund: 'forum-stufe', abForum: 4 });
    assert.equal(rode(z, 'norden').ok, false);
    assert.equal(z.rodung, undefined, 'eine Absage legt keinen Stand an');
  }
  const z = dorfAb(4);
  assert.equal(kannRoden(z, 'mitte').grund, 'unbekannt');
  rode(z, 'westen');
  z.zeit.takt += 600;
  const p = kannRoden(z, 'osten');
  assert.equal(p.grund, 'laeuft');
  assert.equal(p.seite, 'westen');
  assert.equal(p.rest, TAKTE_PRO_TAG - 600);
  assert.equal(rode(z, 'westen').grund, 'laeuft');
});

/* ------------------------------------------------------------------ Die Arbeit */

test('Arbeit: einen Tag lang, Holz kommt nach und nach, dann gehört der Streifen zum Feld; Ereignis gerodet', () => {
  const z = dorfAb(4);
  z.lager.holz = 0;
  const vorher = baufeld(z);
  const ereignisse = lausche(['gerodet', 'rodung-begonnen'], () => {
    const r = rode(z, 'norden');
    assert.equal(r.ok, true);
    assert.equal(r.dauer, TAKTE_PRO_TAG);
    assert.equal(r.holz, 32);
    assert.deepEqual(baufeld(z), vorher, 'während der Arbeit ist das Feld noch das alte');
    assert.deepEqual(feldMitRodung(z), { x0: 10, y0: 8, x1: 41, y1: 41 });
    spuleVor(z, TAKTE_PRO_TAG / 2);
    const l = laufendeRodung(z);
    assert.ok(Math.abs(l.fortschritt - 0.5) < 0.01);
    assert.ok(menge(z, 'holz') >= 15 && menge(z, 'holz') <= 17, 'halber Tag, halbes Holz: ' + menge(z, 'holz'));
    assert.equal(kannBauen(z, 'haus', 12, 8).grund, 'ausserhalb', 'noch nicht bebaubar');
    spuleVor(z, TAKTE_PRO_TAG / 2 + 1);
  });
  assert.equal(laufendeRodung(z), null);
  assert.equal(baufeld(z).y0, 8);
  assert.ok(menge(z, 'holz') >= 32, 'alles Holz ist da');
  assert.equal(kannBauen(z, 'haus', 12, 8).ok, true, 'jetzt bebaubar');
  assert.deepEqual(ereignisse.map(e => e.name), ['rodung-begonnen', 'gerodet']);
  assert.deepEqual(ereignisse[1].daten, { seite: 'norden', nummer: 1 });
  assert.deepEqual(stand(z), { norden: 1, osten: 0, sueden: 0, westen: 0, zahl: 1, laeuft: null });
});

test('Arbeit: Lager voll – das Holz geht verloren, die Rodung wird trotzdem fertig', () => {
  const z = dorfAb(4);
  z.lager.holz = 100000;
  rode(z, 'osten');
  spuleVor(z, TAKTE_PRO_TAG + 2);
  assert.equal(baufeld(z).x1, 43);
});

/* ------------------------------------------------------------------ Spielstände */

test('Alter Spielstand ohne Rodung lädt, spielt weiter und kann dann roden', () => {
  const z = dorfAb(4);
  delete z.rodung;
  const geladen = migriere(JSON.parse(JSON.stringify(z)));
  assert.ok(geladen);
  assert.equal(geladen.rodung, undefined, 'Laden legt nichts an');
  assert.deepEqual(baufeld(geladen), baufeld(z));
  spuleVor(geladen, 300);
  assert.equal(geladen.rodung, undefined, 'Weiterspielen auch nicht');
  assert.equal(rode(geladen, 'sueden').ok, true);
  assert.equal(geladen.rodung.sueden, 0);
  spuleVor(geladen, TAKTE_PRO_TAG + 1);
  assert.equal(baufeld(geladen).y1, 43);
});

test('Spielstand mitten in der Rodung: speichern, laden, die Arbeit geht weiter; kaputter Stand wird repariert', () => {
  const z = dorfAb(4);
  rode(z, 'westen');
  spuleVor(z, 1000);
  const g = migriere(JSON.parse(JSON.stringify(z)));
  assert.equal(laufendeRodung(g).seite, 'westen');
  spuleVor(g, TAKTE_PRO_TAG);
  assert.equal(baufeld(g).x0, 8);
  /* kaputt */
  g.rodung = { norden: '2', osten: -1, sueden: 1.7, westen: 'a', zahl: 'x', laeuft: { seite: 'oben' } };
  assert.deepEqual(stand(g), { norden: 2, osten: 0, sueden: 1, westen: 0, zahl: 3, laeuft: null });
  g.rodung = [1, 2];
  assert.deepEqual(stand(g), { norden: 0, osten: 0, sueden: 0, westen: 0, zahl: 0, laeuft: null });
});

/* ------------------------------------------------------------------ Forum-Aufstieg */

test('Forum-Aufstieg nach Rodung: das Gerodete bleibt, das Feld ist nie kleiner als vorher', () => {
  const z = dorfAb(4);
  rodeFertig(z, 'norden'); rodeFertig(z, 'westen'); rodeFertig(z, 'westen');
  const vorher = baufeld(z);
  assert.deepEqual([vorher.x0, vorher.y0, vorher.x1, vorher.y1], [6, 8, 41, 41]);
  /* echter Ausbau über bauen.js */
  Object.assign(z.lager, FORUM[4].kosten);
  for (const w in FORUM[4].kosten) z.lager[w] += 0;
  assert.equal(kannForumAusbauen(z).ok, true);
  baueForumAus(z);
  spuleVor(z, FORUM[4].bauzeit + 2);
  assert.equal(z.forum.stufe, 5);
  const nachher = baufeld(z);
  assert.deepEqual([nachher.x0, nachher.y0, nachher.x1, nachher.y1], [4, 6, 43, 43]);
  for (const k of ['x0', 'y0']) assert.ok(nachher[k] <= vorher[k]);
  for (const k of ['x1', 'y1']) assert.ok(nachher[k] >= vorher[k]);
  /* alle Stufen, alle Zählungen: Feld der höheren Stufe enthält das der niedrigeren */
  for (let stufe = 1; stufe < FORUM_MAX; stufe++) for (let n = 0; n < 6; n++) {
    const a = neuerZustand(); a.forum.stufe = stufe; a.rodung = { norden: n, osten: (n * 3) % 5, sueden: n % 3, westen: 5 - n };
    const f1 = baufeld(a); a.forum.stufe++; const f2 = baufeld(a);
    assert.ok(f2.x0 <= f1.x0 && f2.y0 <= f1.y0 && f2.x1 >= f1.x1 && f2.y1 >= f1.y1, 'Stufe ' + stufe + ', n ' + n);
  }
});

/* ------------------------------------------------------------------ Hafen und Fluss */

test('Süden bis ans Ufer: Hafen, feste Straße und Fluss bleiben richtig; der Platz des Hafens bleibt frei', () => {
  const P = GEBAEUDE.hafen.festerPlatz;
  /* ohne Hafen: der Platz liegt im gerodeten Feld, aber nur der Hafen darf dorthin */
  const z = dorfAb(5);
  Object.assign(z.lager, { bretter: 900, quader: 900, holz: 900, stein: 900 });
  for (let i = 0; i < 3; i++) rodeFertig(z, 'sueden');          // Feld 36 ab Forum 5 (bis 15.12.: Forum 4, vier Rodungen)
  assert.equal(baufeld(z).y1, 49);
  assert.equal(kannBauen(z, 'haus', P.x, P.y).grund, 'hafen-platz');
  assert.equal(kannBauen(z, 'haus', P.x - 2, P.y - 1).grund, 'hafen-platz', 'auch teilweise');
  assert.equal(kannBauen(z, 'haus', P.x - 3, P.y - 1).ok, true, 'daneben geht es');
  assert.deepEqual(festeStrasse(z), [], 'Feld reicht bis an den Hafen: keine feste Straße draußen');
  const h = baue(z, 'hafen', P.x, P.y);
  assert.equal(h.ok, true, 'der Hafen geht an seinen Platz');
  /* Versetzen auf den Platz des Hafens geht nicht */
  const haus = stelle(z, 'haus', 12, 46);
  assert.equal(versetze(z, haus.id, P.x - 1, 47).ok, false);
  /* mit Hafen gebaut, danach nach Süden gerodet: die feste Straße wird zur gewöhnlichen */
  const y = dorfAb(5);
  Object.assign(y.lager, { bretter: 900, quader: 900 });
  baue(y, 'hafen', P.x, P.y);
  const vorher = festeStrasse(y).length;
  assert.equal(vorher, P.y - 44);                              // Feld 36 ab Forum 5: zwei Kacheln weiter als auf Forum 4
  rodeFertig(y, 'sueden');
  assert.equal(festeStrasse(y).length, vorher - 2);
  for (const [x, yy] of festeStrasse(y)) assert.equal(x, HAFEN_STRASSE_X);
  assert.equal(y.wege[HAFEN_STRASSE_X + ',45'], 1, 'die Straße liegt weiter, jetzt im Feld');
  legeFesteStrasse(y);
  for (let x = 0; x < KARTE; x++) for (let r = FLUSS.y0; r <= FLUSS.y1; r++) assert.equal(kannBauen(y, 'haus', x, r).ok, false);
});

/* ------------------------------------------------------------------ Aufstellungen */

test('Aufstellung auf gerodetem Land: lädt, solange das Land da ist; fehlt es, sagt kannLaden warum', () => {
  const z = dorfAb(4);
  rodeFertig(z, 'westen');
  const haus = stelle(z, 'haus', 8, 20);                         // ganz auf gerodetem Land (x 8–9 und 10)
  assert.ok(imBaufeld(z, 8, 20));
  speichereAufstellung(z, 1);
  assert.deepEqual(z.aufstellungen[1].feld, [8, 10, 41, 41]);
  versetze(z, haus.id, 30, 30);
  spuleVor(z, 20);
  assert.equal(kannLaden(z, 1).ok, true);
  assert.equal(ladeAufstellung(z, 1).ok, true);
  assert.deepEqual([haus.x, haus.y], [8, 20], 'zurück auf dem gerodeten Land');
  /* das Land fehlt (Stand von anderswo, von Hand verkleinert): Absage mit Grund, nichts wird verschoben */
  z.rodung.westen = 0;
  versetze(z, haus.id, 30, 30);
  spuleVor(z, 20);
  const k = kannLaden(z, 1);
  assert.deepEqual(k, { ok: false, grund: 'land-fehlt', id: haus.id });
  assert.equal(ladeAufstellung(z, 1).grund, 'land-fehlt');
  assert.deepEqual([haus.x, haus.y], [30, 30]);
  /* Plan (Umbau): auf gerodetes Land geht, daneben ist draußen */
  z.rodung.westen = 1;
  const plan = planAusZustand(z);
  planSetze(plan, haus.id, 8, 12);
  assert.equal(planPruefe(z, plan).ok, true);
  planSetze(plan, haus.id, 6, 12);
  assert.deepEqual(planPruefe(z, plan).draussen, [haus.id]);
});

test('Aufstellung: alte gespeicherte Plätze ohne Feld-Angabe verhalten sich wie bisher', () => {
  const z = dorfAb(4);
  speichereAufstellung(z, 2);
  delete z.aufstellungen[2].feld;
  const lager = z.gebaeude.find(g => g.typ === 'lager');
  z.aufstellungen[2].gebaeude[lager.id] = [2, 2, 'lager'];
  const k = kannLaden(z, 2);
  assert.equal(k.ok, true);
  assert.equal(k.neu, 1, 'ungültiger Platz: an den nächsten freien');
});

/* ------------------------------------------------------------------ Bild: Natur am Rand */

test('Natur: Plan aus dem Feld-Rechteck gleicht dem aus der Forum-Stufe; Rodung lässt den Wald weichen', () => {
  for (const stufe of [1, 4, 8]) {
    const z = neuerZustand(); z.forum.stufe = stufe;
    const a = naturPlan(stufe), b = naturPlan(feldInPixeln(baufeld(z)));
    assert.deepEqual(b.feld, feldPixel(stufe));
    assert.deepEqual(b.nah, a.nah);
    assert.deepEqual(b.fern, a.fern);
  }
  const z = dorfAb(4);
  rodeFertig(z, 'norden');
  const f = feldInPixeln(baufeld(z)), plan = naturPlan(f);
  for (const d of plan.nah.concat(plan.fern)) {
    if (d.typ === 'grenzstein' || d.typ === 'eckstein') continue;
    assert.ok(!(d.x >= f.x0 && d.x < f.x1 && d.y >= f.y0 && d.y < f.y1), 'nichts steht im gerodeten Feld: ' + d.typ);
  }
});
