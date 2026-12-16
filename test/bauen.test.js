/* Tests für dorf/bauen.js: jede Regel und jeder grund-Code. Aufruf: node --test test/bauen.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeGebaeude, erzeugeEinwohner, gebaeudeNachId } from '../src/kern/zustand.js';
import { baufeld, gebaeudeAuf, hatWeg } from '../src/kern/raster.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../src/daten/forum.js';
import { REGELN } from '../src/daten/regeln.js';

/* Diese Datei prüft den Mechanismus „Umzugszeit“ (Gebäude ruht nach dem Versetzen). Im Spiel steht die Zeit
   seit 14.12.2026 auf 0 (Versetzen geht sofort); hier gelten die früheren Werte, damit der Mechanismus geprüft bleibt.
   Dass es im Spiel sofort geht, prüft test/versetzen-sofort.test.js. */
REGELN.umzugTakte = 1200;
REGELN.umzugMauerTakte = 2400;
import {
  kannBauen, baue, kannVersetzen, versetze, kannAbreissen, reisseAb, kannWegLegen, legeWeg, kannWegEntfernen, entferneWeg,
  kannAusbauen, baueAus, kannForumAusbauen, baueForumAus, hatWegAnschluss, taktBauen, gibArbeiterFrei, kannAlleAbreissen, reisseAlleAb
} from '../src/dorf/bauen.js';
import { saee } from '../src/dorf/produktion.js';
import { dorf, stelle, besetze, takte, arbeite, lausche, kopie, strasseZumLager } from './dorf-a-hilfe.js';

const forumVon = z => z.gebaeude.find(g => g.typ === 'forum');

/* ------------------------------------------------------------------ Bauen */

test('kannBauen: freier Platz und genug Waren → ok, und nichts wird verändert', () => {
  const z = dorf(), vorher = kopie(z);
  const p = kannBauen(z, 'holzfaeller', 16, 16);
  assert.equal(p.ok, true);
  assert.deepEqual(p.kosten, GEBAEUDE.holzfaeller.kosten);
  assert.deepEqual(z, vorher);
});

test('kannBauen: unbekannter Typ → unbekannt (auch bei Unsinn als Eingabe)', () => {
  const z = dorf();
  for (const typ of ['gibtsnicht', 'constructor', 'toString', '', null, undefined, 7, {}]) {
    assert.deepEqual(kannBauen(z, typ, 16, 16), { ok: false, grund: 'unbekannt' });
  }
});

test('kannBauen: Forum ist nicht baubar → nicht-moeglich', () => {
  assert.equal(kannBauen(dorf(), 'forum', 16, 16).grund, 'nicht-moeglich');
});

test('kannBauen: Forum-Stufe zu niedrig → forum-stufe; mit höherer Stufe geht es', () => {
  const z = dorf();
  z.lager.bretter = 100;
  const p = kannBauen(z, 'kaserne', 16, 16);
  assert.equal(p.grund, 'forum-stufe');
  assert.equal(p.abForum, 2);
  z.forum.stufe = 2;
  assert.equal(kannBauen(z, 'kaserne', 16, 16).ok, true);
});

test('kannBauen: einmalige Gebäude nur einmal → einmalig (auch wenn das erste noch im Bau ist)', () => {
  const z = dorf();
  assert.equal(kannBauen(z, 'auftragstafel', 16, 16).grund, 'einmalig');   // steht schon in der Startaufstellung
  z.forum.stufe = 2; z.lager.bretter = 200;
  assert.equal(baue(z, 'kaserne', 16, 16).ok, true);
  assert.equal(kannBauen(z, 'kaserne', 20, 16).grund, 'einmalig');
});

test('kannBauen: außerhalb des Baufelds → ausserhalb (jede Kachel der Grundfläche zählt)', () => {
  const z = dorf(), f = baufeld(z);
  assert.equal(kannBauen(z, 'haus', f.x0 - 1, f.y0).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', f.x0, f.y0 - 1).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', f.x1 - 1, f.y0).grund, 'ausserhalb');     // 3 breit, ragt rechts hinaus
  assert.equal(kannBauen(z, 'haus', f.x0, f.y1 - 1).grund, 'ausserhalb');     // ragt unten hinaus
  assert.equal(kannBauen(z, 'haus', f.x1 - 2, f.y1 - 2).ok, true);            // genau in der Ecke passt es
  assert.equal(kannBauen(z, 'haus', 16.5, 16).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', NaN, 16).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', '16', 16).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', undefined, undefined).grund, 'ausserhalb');
  assert.equal(kannBauen(z, 'haus', -5, 1000).grund, 'ausserhalb');
});

test('kannBauen: Fläche belegt → belegt (auch bei teilweiser Überlappung, auch auf Begehbarem)', () => {
  const z = dorf(), forum = forumVon(z);
  assert.equal(kannBauen(z, 'haus', forum.x, forum.y).grund, 'belegt');
  assert.equal(kannBauen(z, 'haus', forum.x - 2, forum.y - 2).grund, 'belegt');   // nur eine Ecke überlappt
  assert.equal(kannBauen(z, 'haus', forum.x - 3, forum.y - 3).ok, true);
  stelle(z, 'blumenbeet', 16, 16);
  assert.equal(kannBauen(z, 'busch', 16, 16).grund, 'belegt');
});

test('kannBauen: zu wenig Waren → zu-teuer mit dem, was fehlt', () => {
  const z = dorf();
  z.lager.holz = 12; z.lager.stein = 0;
  const p = kannBauen(z, 'muehle', 16, 16);
  assert.equal(p.grund, 'zu-teuer');
  assert.deepEqual(p.fehlt, { holz: GEBAEUDE.muehle.kosten.holz - 12, stein: GEBAEUDE.muehle.kosten.stein });
});

test('baue: nimmt die Kosten, legt eine Baustelle an und meldet gebaeude-gebaut', () => {
  const z = dorf(), holz = menge(z, 'holz'), rev = z.rev;
  let ergebnis;
  const gehoert = lausche(['gebaeude-gebaut', 'gebaeude-fertig'], () => { ergebnis = baue(z, 'saegewerk', 16, 16); });
  assert.equal(ergebnis.ok, true);
  const g = ergebnis.gebaeude;
  assert.equal(g.status, 'bau');
  assert.equal(g.rest, GEBAEUDE.saegewerk.bauzeit);
  assert.equal(g.stufe, 1);
  assert.deepEqual(g.arbeiter, []);
  assert.ok(GEBAEUDE.saegewerk.kosten.holz > 0);
  assert.equal(menge(z, 'holz'), holz - GEBAEUDE.saegewerk.kosten.holz);
  assert.equal(gebaeudeAuf(z, 17, 17), g);
  assert.ok(z.rev > rev);
  assert.deepEqual(gehoert.map(e => e.name), ['gebaeude-gebaut']);
  assert.equal(gehoert[0].daten.gebaeude, g);
  assert.equal(z.statistik.bau.gebaut.saegewerk, 1);
});

test('baue: der Holzfäller kostet nichts – auch mit leerem Lager kommt man wieder an Holz', () => {
  const z = dorf();
  for (const ware in z.lager) z.lager[ware] = 0;
  const vorher = kopie(z.lager);
  assert.deepEqual(kannBauen(z, 'holzfaeller', 16, 16), { ok: true, kosten: {} });
  const g = baue(z, 'holzfaeller', 16, 16).gebaeude;
  assert.deepEqual(z.lager, vorher);
  besetze(z, g);
  assert.ok(strasseZumLager(z, g) > 0, 'die Straße zum Lager kostet auch nichts');
  assert.deepEqual(z.lager, vorher);
  arbeite(z, GEBAEUDE.holzfaeller.bauzeit + GEBAEUDE.holzfaeller.rezepte[0].takte);
  assert.ok(menge(z, 'holz') > 0);
  assert.deepEqual(reisseAb(z, g.id).zurueck, {}, 'für nichts gibt es nichts zurück');
});

test('baue: bei einer Absage ändert sich nichts', () => {
  const z = dorf();
  z.lager.holz = 0;
  const vorher = kopie(z);
  assert.equal(baue(z, 'saegewerk', 16, 16).grund, 'zu-teuer');
  assert.equal(baue(z, 'saegewerk', 0, 0).grund, 'ausserhalb');
  assert.equal(baue(z, 'quatsch', 16, 16).grund, 'unbekannt');
  assert.deepEqual(z, vorher);
});

test('baue: Wege unter dem Gebäude verschwinden', () => {
  const z = dorf();
  assert.ok(hatWeg(z, 17, 28) && hatWeg(z, 18, 28) && hatWeg(z, 19, 28));
  assert.equal(baue(z, 'holzfaeller', 17, 28).ok, true);       // belegt 17–18, 28–29
  assert.equal(hatWeg(z, 17, 28), false);
  assert.equal(hatWeg(z, 18, 28), false);
  assert.equal(hatWeg(z, 19, 28), true);
});

test('baue: Bauzeit 0 → sofort fertig, mit gebaeude-fertig', () => {
  const z = dorf(), alt = GEBAEUDE.busch.bauzeit;
  GEBAEUDE.busch.bauzeit = 0;
  try {
    let g;
    const gehoert = lausche(['gebaeude-gebaut', 'gebaeude-fertig'], () => { g = baue(z, 'busch', 16, 16).gebaeude; });
    assert.equal(g.status, 'aktiv');
    assert.equal(g.rest, 0);
    assert.deepEqual(gehoert.map(e => e.name), ['gebaeude-gebaut', 'gebaeude-fertig']);
    assert.equal(gehoert[1].daten.art, 'bau');
  } finally { GEBAEUDE.busch.bauzeit = alt; }
});

test('taktBauen: Baustelle wird nach genau der Bauzeit fertig und meldet gebaeude-fertig (art bau)', () => {
  const z = dorf();
  const g = baue(z, 'holzfaeller', 16, 16).gebaeude, zeit = GEBAEUDE.holzfaeller.bauzeit;
  arbeite(z, zeit - 1);
  assert.equal(g.status, 'bau');
  assert.equal(g.rest, 1);
  const rev = z.rev;
  const gehoert = lausche(['gebaeude-fertig'], () => arbeite(z, 1));
  assert.equal(g.status, 'aktiv');
  assert.equal(g.rest, 0);
  assert.ok(z.rev > rev, 'Raster und Grafik müssen die Fertigstellung merken');
  assert.equal(gehoert.length, 1);
  assert.equal(gehoert[0].daten.gebaeude, g);
  assert.equal(gehoert[0].daten.art, 'bau');
  arbeite(z, 50);
  assert.equal(g.status, 'aktiv');
});

test('taktBauen: kaputte Restzeit hält nichts auf', () => {
  const z = dorf();
  const g = erzeugeGebaeude(z, 'muehle', 16, 16, 'bau');
  delete g.rest;
  taktBauen(z);
  assert.equal(g.status, 'aktiv');
  assert.equal(g.rest, 0);
});

test('Lagerplatz zählt erst, wenn das Lager fertig gebaut ist', () => {
  const z = dorf(), vorher = kapazitaet(z);
  const g = baue(z, 'lager', 16, 16).gebaeude;
  assert.equal(kapazitaet(z), vorher);
  arbeite(z, GEBAEUDE.lager.bauzeit);
  assert.equal(g.status, 'aktiv');
  assert.equal(kapazitaet(z), vorher + GEBAEUDE.lager.lager);
});

/* ------------------------------------------------------------------ Versetzen */

test('versetze: Gebäude steht am neuen Ort, ist einen halben Tag außer Betrieb, dann wieder aktiv', () => {
  const z = dorf();
  const g = stelle(z, 'muehle', 16, 16);
  const p = kannVersetzen(z, g.id, 20, 16);
  assert.deepEqual(p, { ok: true, takte: REGELN.umzugTakte });
  let erg;
  const gehoert = lausche(['gebaeude-versetzt', 'gebaeude-fertig'], () => { erg = versetze(z, g.id, 20, 16); });
  assert.equal(erg.ok, true);
  assert.equal(erg.takte, REGELN.umzugTakte);
  assert.deepEqual([g.x, g.y, g.status, g.rest], [20, 16, 'umzug', REGELN.umzugTakte]);
  assert.equal(gebaeudeAuf(z, 16, 16), null);
  assert.equal(gebaeudeAuf(z, 21, 17), g);
  assert.deepEqual(gehoert.map(e => e.name), ['gebaeude-versetzt']);
  assert.equal(z.statistik.bau.versetzt, 1);
  arbeite(z, REGELN.umzugTakte - 1);
  assert.equal(g.status, 'umzug');
  const fertig = lausche(['gebaeude-fertig'], () => arbeite(z, 1));
  assert.equal(g.status, 'aktiv');
  assert.equal(fertig[0].daten.art, 'umzug');
});

test('versetze: die eigene alte Fläche zählt als frei', () => {
  const z = dorf();
  const g = stelle(z, 'haus', 16, 16);
  assert.equal(kannVersetzen(z, g.id, 17, 17).ok, true);
  assert.equal(versetze(z, g.id, 17, 17).ok, true);
  assert.equal(gebaeudeAuf(z, 16, 16), null);
  assert.equal(gebaeudeAuf(z, 19, 19), g);
});

test('kannVersetzen: unbekannt, im-bau (nur im Umzug), ausserhalb, belegt, nicht-moeglich (gleicher Ort)', () => {
  const z = dorf(), f = baufeld(z);
  assert.equal(kannVersetzen(z, 99999, 16, 16).grund, 'unbekannt');
  assert.equal(kannVersetzen(z, undefined, 16, 16).grund, 'unbekannt');
  const baustelle = baue(z, 'muehle', 16, 16).gebaeude;
  assert.deepEqual(kannVersetzen(z, baustelle.id, 20, 16), { ok: true, takte: 0 }, 'Baustellen ziehen um (KONZEPT 15.2)');
  const g = stelle(z, 'haus', 16, 20);
  assert.equal(kannVersetzen(z, g.id, f.x1, f.y1).grund, 'ausserhalb');
  assert.equal(kannVersetzen(z, g.id, 16.5, 20).grund, 'ausserhalb');
  assert.equal(kannVersetzen(z, g.id, forumVon(z).x, forumVon(z).y).grund, 'belegt');
  assert.equal(kannVersetzen(z, g.id, 16, 17).grund, 'belegt');          // ragt in die Baustelle der Mühle
  assert.equal(kannVersetzen(z, g.id, 16, 20).grund, 'nicht-moeglich');
  versetze(z, g.id, 16, 21);
  assert.equal(kannVersetzen(z, g.id, 16, 20).grund, 'im-bau');          // im Umzug nicht noch einmal
  const vorher = kopie(z);
  assert.equal(versetze(z, g.id, 16, 20).ok, false);
  assert.deepEqual(z, vorher);
});

test('versetze: Deko sofort, Mauer/Tor/Turm/Graben einen ganzen Tag, alles andere einen halben', () => {
  const z = dorf();
  z.forum.stufe = 3;
  const busch = stelle(z, 'busch', 16, 16);
  const gehoert = lausche(['gebaeude-versetzt', 'gebaeude-fertig'], () => {
    assert.deepEqual(versetze(z, busch.id, 17, 16).takte, REGELN.umzugDekoTakte);
  });
  assert.equal(busch.status, 'aktiv');
  assert.deepEqual(gehoert.map(e => e.name), ['gebaeude-versetzt', 'gebaeude-fertig']);
  assert.equal(gehoert[1].daten.art, 'umzug');
  let x = 16;
  for (const typ of ['palisade', 'steinmauer', 'tor', 'wachturm', 'graben']) {
    const g = stelle(z, typ, x, 18);
    assert.equal(kannVersetzen(z, g.id, x, 21).takte, REGELN.umzugMauerTakte, typ);
    x += 3;
  }
  for (const typ of ['haus', 'lager', 'kaserne', 'weizenfeld', 'taverne']) {
    const g = stelle(z, typ, 30, 16);
    assert.equal(kannVersetzen(z, g.id, 30, 20).takte, REGELN.umzugTakte, typ);
    z.gebaeude.pop(); z.rev++;
  }
});

test('versetze: das Forum darf versetzt werden', () => {
  const z = dorf(), forum = forumVon(z);
  assert.equal(versetze(z, forum.id, 16, 16).ok, true);
  assert.equal(forum.status, 'umzug');
  assert.equal(gebaeudeAuf(z, 19, 19), forum);
});

test('versetze mit Umzugszeit: Arbeiter werden frei, das Feld behält seine Saat', () => {
  const z = dorf();
  const feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  const arbeiter = z.einwohner.find(e => e.id === feld.arbeiter[0]);
  arbeiter.aktion = 'arbeitet'; arbeiter.sichtbar = false;
  assert.equal(saee(z, feld.id).ok, true);
  const gehoert = lausche(['ernte-verloren'], () => versetze(z, feld.id, 16, 20));
  assert.deepEqual(feld.arbeiter, []);
  assert.deepEqual([arbeiter.arbeit, arbeiter.rolle, arbeiter.aktion, arbeiter.sichtbar], [null, 'frei', 'steht', true]);
  assert.equal(feld.feld.gesaet, true);
  assert.equal(gehoert.length, 0);
});

test('versetze: Bau und Ausbau laufen am neuen Platz mit derselben Restzeit weiter', () => {
  const z = dorf();
  const bau = baue(z, 'muehle', 16, 16).gebaeude;
  arbeite(z, 50);
  const rest = bau.rest;
  assert.equal(versetze(z, bau.id, 20, 16).ok, true);
  assert.deepEqual([bau.x, bau.y, bau.status, bau.rest], [20, 16, 'bau', rest]);
  arbeite(z, rest);
  assert.equal(bau.status, 'aktiv');
  const haus = stelle(z, 'haus', 16, 20);
  z.forum.stufe = 8;
  Object.assign(z.lager, { bretter: 90, ziegel: 90, quader: 90, muenzen: 90 });
  assert.equal(baueAus(z, haus.id).ok, true);
  arbeite(z, 10);
  const r2 = haus.rest;
  assert.equal(versetze(z, haus.id, 16, 22).ok, true);
  assert.deepEqual([haus.status, haus.rest], ['ausbau', r2]);
  arbeite(z, r2);
  assert.deepEqual([haus.status, haus.stufe], ['aktiv', 2]);
});

test('versetze: wer schon an der Straße hing, hängt auch danach dran – der versetzte und seine Nachbarn', () => {
  const z = dorf();
  const a = besetze(z, stelle(z, 'muehle', 16, 16)), b = besetze(z, stelle(z, 'baeckerei', 16, 22));
  assert.ok(strasseZumLager(z, a) >= 0 && strasseZumLager(z, b) >= 0);
  const c = stelle(z, 'saegewerk', 30, 16);                    // hing noch nie dran: bleibt so, gemeldet wird es nicht
  for (const g of z.gebaeude) if (g.id !== a.id && g.id !== b.id && g.id !== c.id) assert.ok(g);
  const wege = z.statistik.bau.wege;
  /* quer über die Straße des Nachbarn stellen */
  const k = Object.keys(z.wege).map(s => s.split(',').map(Number)).find(([x, y]) => kannVersetzen(z, a.id, x, y).ok);
  const r = versetze(z, a.id, k[0], k[1]);
  assert.equal(r.ok, true);
  assert.equal(hatWegAnschluss(z, a), true);
  assert.equal(hatWegAnschluss(z, b), true);
  assert.deepEqual(r.strassen.ohne, []);
  assert.equal(z.statistik.bau.wege, wege, 'zählt nicht als selbst gelegte Straße');
});

test('versetze: Wege unter dem neuen Ort verschwinden', () => {
  const z = dorf();
  const g = stelle(z, 'muehle', 16, 16);
  assert.equal(versetze(z, g.id, 17, 27).ok, true);            // belegt 17–18, 27–28
  assert.equal(hatWeg(z, 17, 28), false);
  assert.equal(hatWeg(z, 18, 28), false);
  assert.equal(hatWeg(z, 19, 28), true);
});

/* ------------------------------------------------------------------ Abreißen */

test('kannAbreissen: Forum nie (forum), Unbekanntes → unbekannt', () => {
  const z = dorf();
  assert.deepEqual(kannAbreissen(z, forumVon(z).id), { ok: false, grund: 'forum' });
  assert.equal(reisseAb(z, forumVon(z).id).grund, 'forum');
  assert.ok(forumVon(z));
  assert.equal(kannAbreissen(z, 424242).grund, 'unbekannt');
  assert.equal(reisseAb(z, null).grund, 'unbekannt');
});

test('kannAbreissen: andere nicht abreißbare Gebäude → nicht-moeglich', () => {
  const z = dorf(), g = stelle(z, 'muehle', 16, 16);
  GEBAEUDE.muehle.nichtAbreissbar = true;
  try { assert.equal(kannAbreissen(z, g.id).grund, 'nicht-moeglich'); }
  finally { delete GEBAEUDE.muehle.nichtAbreissbar; }
});

test('reisseAb: gibt die Hälfte der Kosten zurück (aufgerundet), Gebäude ist weg, Ereignis kommt', () => {
  const z = dorf();
  const g = stelle(z, 'baeckerei', 16, 16);                    // kostet 15 Holz, 20 Stein
  const holz = menge(z, 'holz'), stein = menge(z, 'stein'), rev = z.rev;
  const erwartet = { holz: Math.ceil(GEBAEUDE.baeckerei.kosten.holz * REGELN.abrissRueckgabe), stein: Math.ceil(GEBAEUDE.baeckerei.kosten.stein * REGELN.abrissRueckgabe) };
  assert.deepEqual(kannAbreissen(z, g.id), { ok: true, zurueck: erwartet });
  let erg;
  const gehoert = lausche(['gebaeude-abgerissen'], () => { erg = reisseAb(z, g.id); });
  assert.deepEqual(erg, { ok: true, zurueck: erwartet });
  assert.equal(menge(z, 'holz'), holz + erwartet.holz);
  assert.equal(menge(z, 'stein'), stein + erwartet.stein);
  assert.equal(gebaeudeNachId(z, g.id), null);
  assert.equal(gebaeudeAuf(z, 16, 16), null);
  assert.ok(z.rev > rev);
  assert.equal(gehoert.length, 1);
  assert.equal(gehoert[0].daten.gebaeude, g);
  assert.equal(z.statistik.bau.abgerissen, 1);
});

test('reisseAb: eine Baustelle abbrechen gibt alles zurück', () => {
  const z = dorf(), holz = menge(z, 'holz'), stein = menge(z, 'stein');
  const g = baue(z, 'muehle', 16, 16).gebaeude;
  arbeite(z, 100);
  assert.deepEqual(reisseAb(z, g.id).zurueck, GEBAEUDE.muehle.kosten);
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(menge(z, 'stein'), stein);
});

test('reisseAb: ist das Lager voll, kommt nur zurück, was passt', () => {
  const z = dorf();
  const g = stelle(z, 'baeckerei', 16, 16);
  z.lager.holz = kapazitaet(z) - 3;
  z.lager.stein = kapazitaet(z);
  assert.deepEqual(reisseAb(z, g.id).zurueck, { holz: 3 });
  assert.equal(menge(z, 'holz'), kapazitaet(z));
});

test('reisseAb: ein Lager abreißen – für die Rückgabe gilt schon der kleinere Lagerplatz', () => {
  const z = dorf();
  const lager = z.gebaeude.find(g => g.typ === 'lager');
  const klein = kapazitaet(z) - GEBAEUDE.lager.lager;
  z.lager.holz = klein - 4;
  assert.deepEqual(reisseAb(z, lager.id).zurueck, { holz: 4, stein: Math.ceil(GEBAEUDE.lager.kosten.stein / 2) });
  assert.equal(menge(z, 'holz'), klein);
});

test('reisseAb: Arbeiter und Bewohner werden frei', () => {
  const z = dorf();
  const muehle = besetze(z, stelle(z, 'muehle', 16, 16));
  const arbeiter = z.einwohner.find(e => e.id === muehle.arbeiter[0]);
  const haus = z.gebaeude.find(g => g.typ === 'haus');
  const bewohner = z.einwohner[0], anderer = z.einwohner[1];
  bewohner.heim = haus.id; bewohner.aktion = 'schlaeft'; bewohner.sichtbar = false;
  anderer.heim = 777;
  reisseAb(z, muehle.id);
  assert.deepEqual([arbeiter.arbeit, arbeiter.rolle], [null, 'frei']);
  reisseAb(z, haus.id);
  assert.deepEqual([bewohner.heim, bewohner.aktion, bewohner.sichtbar], [null, 'steht', true]);
  assert.equal(anderer.heim, 777);
});

test('reisseAb: ein ausgebautes Haus gibt auch die Hälfte der Ausbaukosten zurück', () => {
  const z = dorf();
  const haus = stelle(z, 'haus', 16, 16);
  haus.stufe = 2;
  const k = GEBAEUDE.haus.kosten, a = GEBAEUDE.haus.stufen[0].kosten;
  assert.deepEqual(kannAbreissen(z, haus.id).zurueck, {
    holz: Math.ceil(k.holz / 2), stein: Math.ceil(k.stein / 2), bretter: Math.ceil(a.bretter / 2), ziegel: Math.ceil(a.ziegel / 2),
    muenzen: Math.ceil(a.muenzen / 2)
  });
});

test('reisseAb: ein angefangener Durchgang gibt seine Zutaten zurück', () => {
  const z = dorf();
  const muehle = besetze(z, stelle(z, 'muehle', 16, 16));
  strasseZumLager(z, muehle);
  const weizen = menge(z, 'weizen');
  arbeite(z, 10);
  assert.equal(menge(z, 'weizen'), weizen - 2);
  reisseAb(z, muehle.id);
  assert.equal(menge(z, 'weizen'), weizen);
});

test('Kein Gewinn durch Bauen und Abreißen: Die Rückgabe ist nie größer als die Kosten', () => {
  for (const typ in GEBAEUDE) {
    if (GEBAEUDE[typ].nichtAbreissbar) continue;
    const z = dorf();
    z.forum.stufe = 3;
    const g = stelle(z, typ, 16, 16);
    const zurueck = kannAbreissen(z, g.id).zurueck;
    for (const ware in zurueck) assert.ok(zurueck[ware] <= GEBAEUDE[typ].kosten[ware], typ + ': ' + ware);
  }
});

/* ------------------------------------------------------------------ Vieles auf einmal (KONZEPT 15.2) */

/* Der angekündigte Ertrag muss genau dem entsprechen, was ins Lager kommt. */
function pruefeAbriss(z, auswahl) {
  const vorher = kopie(z), p = kannAlleAbreissen(z, auswahl);
  assert.deepEqual(z, vorher, 'kannAlleAbreissen verändert nichts');
  const r = reisseAlleAb(z, auswahl);
  assert.deepEqual([r.ok, r.gebaeude, r.wege, r.zurueck, r.verloren], [p.ok, p.gebaeude, p.wege, p.zurueck, p.verloren]);
  for (const ware in { ...vorher.lager, ...p.zurueck }) {
    assert.equal(menge(z, ware), (vorher.lager[ware] || 0) + (p.zurueck[ware] || 0), ware);
  }
  return p;
}

test('reisseAlleAb: Mauer, Graben, Gebäude und Straße zusammen; jedes nur einmal, das Forum bleibt stehen', () => {
  const z = dorf();
  const teile = [stelle(z, 'palisade', 16, 16), stelle(z, 'palisade', 17, 16), stelle(z, 'graben', 18, 16), stelle(z, 'muehle', 16, 20)];
  const weg = Object.keys(z.wege)[0].split(',').map(Number);
  const forum = forumVon(z), anzahl = z.gebaeude.length;
  const ids = [...teile.map(g => g.id), teile[0].id, forum.id, 987654];
  const p = pruefeAbriss(z, { ids, wege: [weg, weg, [16, 30]] });
  assert.deepEqual([p.gebaeude, p.wege], [4, 1]);
  assert.deepEqual(p.bleiben, [{ id: forum.id, grund: 'forum' }]);
  assert.equal(z.gebaeude.length, anzahl - 4);
  assert.ok(forumVon(z));
  assert.equal(hatWeg(z, weg[0], weg[1]), false);
  assert.equal(p.zurueck.holz, 2 * Math.ceil(GEBAEUDE.palisade.kosten.holz / 2) + Math.ceil((GEBAEUDE.graben.kosten.holz || 0) / 2) + Math.ceil(GEBAEUDE.muehle.kosten.holz / 2));
});

test('reisseAlleAb: nur das Forum oder nichts gewählt → nicht ok, nichts geschieht', () => {
  const z = dorf(), vorher = kopie(z);
  assert.equal(reisseAlleAb(z, { ids: [forumVon(z).id], wege: [] }).grund, 'forum');
  for (const leer of [{ ids: [], wege: [] }, {}, null, undefined]) assert.equal(reisseAlleAb(z, leer).ok, false);
  assert.deepEqual(z, vorher);
});

test('reisseAlleAb: mitten im Bau gibt es alles zurück, sonst die Hälfte', () => {
  const z = dorf();
  Object.assign(z.lager, { holz: 60, stein: 60 });
  const fertig = stelle(z, 'muehle', 16, 16), bau = baue(z, 'muehle', 20, 16).gebaeude;
  arbeite(z, 60);
  const k = GEBAEUDE.muehle.kosten, p = pruefeAbriss(z, { ids: [fertig.id, bau.id] });
  for (const ware in k) assert.equal(p.zurueck[ware], k[ware] + Math.ceil(k[ware] / 2), ware);
});

test('reisseAlleAb: volles Lager – was nicht passt, steht in verloren; ein Lagerhaus kommt zuletzt dran', () => {
  const z = dorf();
  const b1 = stelle(z, 'baeckerei', 16, 16), b2 = stelle(z, 'baeckerei', 20, 16), lager = z.gebaeude.find(g => g.typ === 'lager');
  z.lager.holz = kapazitaet(z) - 3;
  z.lager.stein = kapazitaet(z) - GEBAEUDE.lager.lager;
  const halb = w => Math.ceil(GEBAEUDE.baeckerei.kosten[w] / 2);
  const p = pruefeAbriss(z, { ids: [lager.id, b1.id, b2.id] });
  assert.equal(p.zurueck.holz, 3);
  assert.equal(p.verloren.holz, 2 * halb('holz') + Math.ceil(GEBAEUDE.lager.kosten.holz / 2) - 3);
  assert.equal(p.zurueck.stein, 2 * halb('stein'), 'Stein passt noch in den größeren Platz');
});

test('reisseAlleAb: angefangener Durchgang und Arbeiter wie beim einzelnen Abriss', () => {
  const z = dorf(), muehle = besetze(z, stelle(z, 'muehle', 16, 16));
  strasseZumLager(z, muehle);
  const weizen = menge(z, 'weizen'), arbeiter = z.einwohner.find(e => e.id === muehle.arbeiter[0]);
  arbeite(z, 10);
  pruefeAbriss(z, { ids: [muehle.id] });
  assert.equal(menge(z, 'weizen'), weizen);
  assert.equal(arbeiter.arbeit, null);
});

/* ------------------------------------------------------------------ Wege */

test('kannWegLegen: ausserhalb, belegt (auch Begehbares), schon-weg – und Straßen kosten nichts', () => {
  const z = dorf(), f = baufeld(z);
  assert.equal(kannWegLegen(z, f.x0 - 1, f.y0).grund, 'ausserhalb');
  assert.equal(kannWegLegen(z, 16.2, 16).grund, 'ausserhalb');
  assert.equal(kannWegLegen(z, undefined, 16).grund, 'ausserhalb');
  assert.equal(kannWegLegen(z, forumVon(z).x, forumVon(z).y).grund, 'belegt');
  stelle(z, 'blumenbeet', 16, 16);
  assert.equal(kannWegLegen(z, 16, 16).grund, 'belegt');
  assert.equal(kannWegLegen(z, 17, 28).grund, 'schon-weg');
  z.lager.stein = 0;
  assert.deepEqual(REGELN.wegKosten, {}, 'mit Straßenpflicht darf eine Straße nie am Stein scheitern');
  assert.deepEqual(kannWegLegen(z, 16, 18), { ok: true, kosten: {} });
  assert.equal(legeWeg(z, 16, 18).ok, true);
  assert.equal(hatWeg(z, 16, 18), true);
});

test('legeWeg und entferneWeg: Kosten, Ereignis, Raster merkt es', () => {
  const z = dorf(), stein = menge(z, 'stein'), rev = z.rev;
  assert.deepEqual(kannWegLegen(z, 16, 18), { ok: true, kosten: REGELN.wegKosten });
  const gehoert = lausche(['weg-geaendert'], () => {
    assert.deepEqual(legeWeg(z, 16, 18), { ok: true });
    assert.equal(hatWeg(z, 16, 18), true);
    assert.equal(menge(z, 'stein'), stein);
    assert.ok(z.rev > rev);
    assert.equal(legeWeg(z, 16, 18).grund, 'schon-weg');
    assert.deepEqual(kannWegEntfernen(z, 16, 18), { ok: true });
    assert.deepEqual(entferneWeg(z, 16, 18), { ok: true });
    assert.equal(hatWeg(z, 16, 18), false);
  });
  assert.deepEqual(gehoert, [{ name: 'weg-geaendert', daten: { x: 16, y: 18 } }, { name: 'weg-geaendert', daten: { x: 16, y: 18 } }]);
  assert.equal(menge(z, 'stein'), stein, 'Legen kostet nichts, Entfernen gibt nichts zurück');
  assert.equal(kannWegEntfernen(z, 16, 18).grund, 'kein-weg');
  assert.equal(entferneWeg(z, 16, 18).grund, 'kein-weg');
  assert.equal(entferneWeg(z, 'x', null).grund, 'kein-weg');
});

test('hatWegAnschluss: Straße an einer Seite zählt, an der Ecke nicht; merkt Änderungen', () => {
  const z = dorf();
  const lager = z.gebaeude.find(g => g.typ === 'lager');
  assert.equal(hatWegAnschluss(z, lager), true);                // Startstraße liegt oberhalb des Lagers
  const g = stelle(z, 'muehle', 17, 17);                        // belegt 17–18, 17–18
  assert.equal(hatWegAnschluss(z, g), false);
  for (const [x, y] of [[16, 16], [19, 16], [16, 19], [19, 19]]) legeWeg(z, x, y);   // nur Ecken
  assert.equal(hatWegAnschluss(z, g), false);
  for (const [x, y] of [[17, 16], [19, 18], [18, 19], [16, 17]]) {                    // jede der vier Seiten einzeln
    legeWeg(z, x, y);
    assert.equal(hatWegAnschluss(z, g), true, 'Seite ' + x + ',' + y);
    entferneWeg(z, x, y);
    assert.equal(hatWegAnschluss(z, g), false);
  }
});

/* ------------------------------------------------------------------ Ausbau */

test('kannAusbauen: unbekannt, nicht-moeglich, im-bau, forum-stufe, zu-teuer, hoechste-stufe', () => {
  const z = dorf();
  assert.equal(kannAusbauen(z, 31337).grund, 'unbekannt');
  assert.equal(kannAusbauen(z, stelle(z, 'weizenfeld', 16, 16).id).grund, 'nicht-moeglich');   // Felder haben bewusst keine Stufen (seit 14.12. hat die Mühle welche)
  const baustelle = baue(z, 'haus', 16, 20).gebaeude;
  assert.equal(kannAusbauen(z, baustelle.id).grund, 'im-bau');
  const haus = stelle(z, 'haus', 20, 16);
  const p = kannAusbauen(z, haus.id);
  assert.equal(p.grund, 'forum-stufe');
  assert.equal(p.abForum, 2);
  z.forum.stufe = 2;
  const q = kannAusbauen(z, haus.id);
  assert.equal(q.grund, 'zu-teuer');
  const lagerMuenzen = z.lager.muenzen || 0, sollFehlt = { ...GEBAEUDE.haus.stufen[0].kosten };
  sollFehlt.muenzen -= lagerMuenzen; if (sollFehlt.muenzen <= 0) delete sollFehlt.muenzen;
  assert.deepEqual(q.fehlt, sollFehlt);
  haus.stufe = GEBAEUDE.haus.stufen.length + 1;                // seit dem Dorf-Ausbau hat das Haus drei Stufen
  assert.equal(kannAusbauen(z, haus.id).grund, 'hoechste-stufe');
  const vorher = kopie(z);
  assert.equal(baueAus(z, haus.id).ok, false);
  assert.deepEqual(z, vorher);
});

test('baueAus: Haus wird nach der Bauzeit Stufe 2 (mehr Wohnplätze), meldet gebaeude-fertig (art ausbau)', () => {
  const z = dorf();
  z.forum.stufe = 2; z.lager.bretter = 50; z.lager.ziegel = 50;
  const haus = stelle(z, 'haus', 16, 16), stufe = GEBAEUDE.haus.stufen[0];
  assert.deepEqual(kannAusbauen(z, haus.id), { ok: true, kosten: stufe.kosten, bauzeit: stufe.bauzeit, stufe: 2 });
  assert.equal(baueAus(z, haus.id).ok, true);
  assert.deepEqual([haus.status, haus.rest, haus.stufe], ['ausbau', stufe.bauzeit, 1]);
  assert.equal(menge(z, 'bretter'), 50 - stufe.kosten.bretter);
  assert.equal(menge(z, 'ziegel'), 50 - stufe.kosten.ziegel);
  assert.equal(kannAusbauen(z, haus.id).grund, 'im-bau');
  assert.deepEqual(kannAbreissen(z, haus.id).zurueck.bretter, Math.ceil(stufe.kosten.bretter / 2), 'der bezahlte Ausbau zählt beim Abriss mit');
  arbeite(z, stufe.bauzeit - 1);
  assert.equal(haus.stufe, 1);
  const gehoert = lausche(['gebaeude-fertig', 'forum-ausgebaut'], () => arbeite(z, 1));
  assert.deepEqual([haus.status, haus.stufe], ['aktiv', 2]);
  assert.deepEqual(gehoert.map(e => [e.name, e.daten.art]), [['gebaeude-fertig', 'ausbau']]);
  assert.equal(GEBAEUDE.haus.wohnplaetze[haus.stufe - 1], 6);
});

test('kannForumAusbauen: zu-teuer mit Fehlmengen, dann ok mit Kosten, Bauzeit und neuem Feld', () => {
  const z = dorf();
  const p = kannForumAusbauen(z);
  assert.equal(p.grund, 'zu-teuer');
  assert.deepEqual(Object.keys(p.fehlt).sort(), Object.keys(FORUM[1].kosten).filter(w => menge(z, w) < FORUM[1].kosten[w]).sort());
  Object.assign(z.lager, FORUM[1].kosten);
  assert.deepEqual(kannForumAusbauen(z), { ok: true, kosten: FORUM[1].kosten, bauzeit: FORUM[1].bauzeit, stufe: 2, feld: FORUM[1].feld });
  assert.deepEqual(kannAusbauen(z, forumVon(z).id), kannForumAusbauen(z), 'kannAusbauen leitet beim Forum weiter');
});

test('baueForumAus: nach der Bauzeit Stufe + 1, größeres Baufeld, Ereignis forum-ausgebaut', () => {
  const z = dorf(), forum = forumVon(z);
  Object.assign(z.lager, FORUM[1].kosten);
  assert.equal(baueForumAus(z).ok, true);
  for (const ware in FORUM[1].kosten) assert.equal(menge(z, ware), 0, ware);
  assert.deepEqual([forum.status, forum.rest, z.forum.stufe], ['ausbau', FORUM[1].bauzeit, 1]);
  assert.equal(kannForumAusbauen(z).grund, 'im-bau');
  assert.equal(baufeld(z).groesse, 20);
  assert.equal(kannBauen(z, 'busch', 15, 15).grund, 'ausserhalb');
  arbeite(z, FORUM[1].bauzeit - 1);
  assert.equal(z.forum.stufe, 1);
  const rev = z.rev;
  const gehoert = lausche(['gebaeude-fertig', 'forum-ausgebaut'], () => arbeite(z, 1));
  assert.equal(z.forum.stufe, 2);
  assert.equal(forum.stufe, 2, 'das Forum-Gebäude zeigt dieselbe Stufe (für die Grafik)');
  assert.equal(forum.status, 'aktiv');
  assert.ok(z.rev > rev);
  assert.equal(baufeld(z).groesse, 24);
  assert.equal(kannBauen(z, 'busch', 15, 15).ok, true);
  assert.deepEqual(gehoert.map(e => e.name), ['gebaeude-fertig', 'forum-ausgebaut']);
  assert.equal(gehoert[0].daten.art, 'ausbau');
  assert.deepEqual(gehoert[1].daten, { stufe: 2 });
});

test('baueAus mit der ID des Forums baut das Forum aus', () => {
  const z = dorf();
  Object.assign(z.lager, FORUM[1].kosten);
  assert.equal(baueAus(z, forumVon(z).id).ok, true);
  arbeite(z, FORUM[1].bauzeit);
  assert.equal(z.forum.stufe, 2);
});

test('Forum: über FORUM_MAX hinaus → spaeter; ganz oben → hoechste-stufe', () => {
  const z = dorf(), forum = forumVon(z);
  for (const f of FORUM) for (const ware in f.kosten || {}) z.lager[ware] = 100000;
  for (let stufe = 2; stufe <= FORUM_MAX; stufe++) {
    assert.equal(baueForumAus(z).ok, true, 'Ausbau auf Stufe ' + stufe);
    arbeite(z, FORUM[stufe - 1].bauzeit);
    assert.equal(z.forum.stufe, stufe);
    assert.equal(baufeld(z).groesse, FORUM[stufe - 1].feld);
  }
  /* Seit dem Dorf-Ausbau ist FORUM_MAX die letzte Stufe: dann heißt es „höchste Stufe“. Gäbe es später wieder
     Stufen über FORUM_MAX hinaus (Daten schon da, Spiel noch nicht so weit), hieße es „kommt später“. */
  const erwartet = FORUM_MAX < FORUM.length ? 'spaeter' : 'hoechste-stufe';
  assert.equal(kannForumAusbauen(z).grund, erwartet);
  assert.equal(baueForumAus(z).grund, erwartet);
  assert.equal(z.forum.stufe, FORUM_MAX);
  z.forum.stufe = forum.stufe = FORUM.length;
  assert.equal(kannForumAusbauen(z).grund, 'hoechste-stufe');
  /* Feldgröße wie in KONZEPT 4.6: 20, 24, 28, 32, 36, 40, 44, 44 */
  assert.deepEqual(FORUM.map(f => f.feld), [20, 24, 28, 32, 36, 40, 44, 44]);
});

test('Forum im Umzug kann nicht ausgebaut werden → im-bau', () => {
  const z = dorf();
  Object.assign(z.lager, FORUM[1].kosten);
  versetze(z, forumVon(z).id, 16, 16);
  assert.equal(kannForumAusbauen(z).grund, 'im-bau');
});

/* ------------------------------------------------------------------ Sonstiges */

test('gibArbeiterFrei: nur die Arbeiter dieses Gebäudes, Soldaten behalten ihre Rolle', () => {
  const z = dorf();
  const a = besetze(z, stelle(z, 'muehle', 16, 16)), b = besetze(z, stelle(z, 'baeckerei', 20, 16));
  const soldat = erzeugeEinwohner(z, 0, 0);
  soldat.rolle = 'soldat'; soldat.arbeit = a.id;                // kaputter Stand: Soldat mit Arbeitsplatz
  gibArbeiterFrei(z, a);
  assert.deepEqual(a.arbeiter, []);
  assert.equal(b.arbeiter.length, 1);
  assert.equal(z.einwohner.find(e => e.id === b.arbeiter[0]).rolle, 'arbeiter');
  assert.deepEqual([soldat.rolle, soldat.arbeit], ['soldat', null]);
});

test('Speichern und Laden mitten in Bau, Umzug und Ausbau: läuft genauso weiter', () => {
  const z = dorf();
  z.forum.stufe = 2; z.lager.bretter = 250; z.lager.ziegel = 100; z.lager.stein = 200; z.lager.quader = 100; z.lager.muenzen = 200;
  baue(z, 'muehle', 16, 16);
  baue(z, 'kaserne', 19, 16);
  versetze(z, stelle(z, 'baeckerei', 16, 20).id, 19, 20);
  baueAus(z, stelle(z, 'haus', 23, 16).id);
  assert.equal(baueForumAus(z).ok, true);
  takte(z, 137);
  const geladen = kopie(z);
  assert.deepEqual(geladen, z, 'der Zustand ist reines JSON');
  takte(z, 2000);
  takte(geladen, 2000);
  assert.deepEqual(geladen, z);
  assert.equal(z.forum.stufe, 3);
  assert.ok(z.gebaeude.every(g => g.status === 'aktiv'));
  assert.equal(z.gebaeude.find(g => g.typ === 'haus' && g.x === 23).stufe, 2);
});

test('Alle Aktionen vertragen Unsinn als Eingabe, ohne einen Fehler zu werfen', () => {
  const z = dorf();
  const unsinn = [undefined, null, NaN, -1, 1e9, 'x', {}, []];
  for (const a of unsinn) for (const b of unsinn) {
    for (const fn of [kannBauen, baue]) assert.equal(fn(z, a, b, a).ok, false);
    for (const fn of [kannVersetzen, versetze]) assert.equal(fn(z, a, b, a).ok, false);
    for (const fn of [kannWegLegen, legeWeg, kannWegEntfernen, entferneWeg]) assert.equal(fn(z, a, b).ok, false);
  }
  for (const a of unsinn) {
    for (const fn of [kannAbreissen, reisseAb, kannAusbauen, baueAus]) assert.equal(fn(z, a).ok, false);
  }
  assert.equal(hatWegAnschluss(z, { id: -1, typ: 'gibtsnicht', x: 0, y: 0 }), false);
});
