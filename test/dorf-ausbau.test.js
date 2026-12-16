/* Tests für den Dorf-Ausbau (KONZEPT 13.1, 13.2): Rezeptwahl, Gold ab Forum 5, Werkzeug, Luxus, Fisch,
   Badehaus und Theater mit Verbrauch, Balliste/Fallen/verstärkte Mauer, Triumphbogen, alte Spielstände.
   Aufruf: node --test test/dorf-ausbau.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAKTE_PRO_TAG, taktZeit } from '../src/kern/zeit.js';
import { menge } from '../src/dorf/lager.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { REGELN } from '../src/daten/regeln.js';
import { VOLK } from '../src/daten/volk.js';
import { WAREN } from '../src/daten/waren.js';
import { FORUM, FORUM_MAX } from '../src/daten/forum.js';
import { betriebZustand, gewaehltesRezept, taktProduktion } from '../src/dorf/produktion.js';
import { zufriedenheitInfo, taktZufriedenheit } from '../src/dorf/zufriedenheit.js';
import { wahlListe, kannRezept, setzeRezept, werkzeugLage, kannMauerVerstaerken, verstaerkeMauer } from '../src/dorf/ausbau.js';
import { baue, taktBauen } from '../src/dorf/bauen.js';
import { verteidigungInfo } from '../src/welt/welt.js';
import { kette, hauptketten, verwendung } from '../src/daten/ketten.js';
import { dorf, stelle, besetze, arbeite, lausche, kopie } from './dorf-a-hilfe.js';

REGELN.wegPflicht = false;            // hier geht es nicht um Straßen

const leeren = z => { for (const w in z.lager) z.lager[w] = 0; };

/* ------------------------------------------------------------------ Daten */

test('Gebäude aus Tabelle 13.1: Größe, Forum-Stufe, einmalig', () => {
  const soll = {
    /* Stufen seit KONZEPT 15.1 neu verteilt */
    weide: [4, 4, 5], gerberei: [2, 2, 5], weberei: [2, 2, 5], kaeserei: [2, 2, 7], badehaus: [3, 3, 7], fallen: [1, 1, 7],
    balliste: [2, 2, 8], muenzpraegerei: [2, 2, 6], garumsiederei: [2, 2, 7], salbenkueche: [2, 2, 7], theater: [4, 3, 8], triumphbogen: [3, 2, 8]
  };
  for (const typ in soll) {
    const d = GEBAEUDE[typ];
    assert.ok(d, typ + ' fehlt');
    assert.deepEqual([d.b, d.t, d.abForum], soll[typ], typ);
  }
  assert.equal(GEBAEUDE.theater.einmalig, true);
  assert.equal(GEBAEUDE.triumphbogen.einmalig, true);
  assert.equal(GEBAEUDE.triumphbogen.begehbar, true);
  for (const w of ['quader', 'muenzen', 'kaese', 'garum', 'duftoel']) assert.ok(GEBAEUDE.triumphbogen.kosten[w] > 0, 'Triumphbogen kostet ' + w);
  /* Weide: Reihenfolge der Wahl ist verbindlich (die Grafik liest g.rezept) */
  assert.deepEqual(GEBAEUDE.weide.rezepte.map(r => Object.keys(r.raus)[0]), ['rinder', 'schafe', 'pferde', 'milch']);
  assert.deepEqual(GEBAEUDE.mine.rezepte.map(r => Object.keys(r.raus)[0]), ['eisenerz', 'golderz']);
  assert.deepEqual(GEBAEUDE.schmied.rezepte.map(r => Object.keys(r.raus)[0]), ['waffen', 'werkzeug']);
  assert.ok(GEBAEUDE.schmelze.rezepte.some(r => r.raus.gold && r.abForum === 6), 'Schmelze macht ab Forum 6 Gold');
  /* Häuser: sechs Stufen, über die Forum-Stufen verteilt; die oberen zwei kosten Togen. Verstärkte Mauer ab Forum 7 */
  assert.deepEqual(GEBAEUDE.haus.wohnplaetze, [4, 6, 8, 10, 12, 14]);
  assert.deepEqual(GEBAEUDE.haus.stufen.map(s => s.abForum), [2, 3, 4, 6, 7]);
  assert.deepEqual(GEBAEUDE.haus.stufen.map(s => !!s.kosten.toga), [false, false, false, true, true]);
  assert.equal(GEBAEUDE.steinmauer.stufen[0].abForum, 7);
  /* Feldgröße wie in KONZEPT 4.6 und Forum bis 8 */
  assert.equal(FORUM_MAX, 8);
  assert.deepEqual(FORUM.map(f => f.feld), [20, 24, 28, 32, 36, 40, 44, 44]);
});

test('Jede neue Ware hat einen Namen; die Warenketten führen bis zu Luxus und Münzen', () => {
  for (const w of ['rinder', 'leder', 'schilde', 'schafe', 'wolle', 'stoff', 'toga', 'pferde', 'milch', 'kaese', 'golderz', 'gold', 'werkzeug', 'fisch', 'garum', 'duftoel']) assert.ok(WAREN[w], w);
  const ketten = hauptketten().map(k => k.glieder.map(g => g.typ).join('>') + '=' + k.ware);
  for (const soll of ['weide>weberei=toga', 'weide>kaeserei=kaese', 'weide>gerberei=schilde', 'mine>schmelze>muenzpraegerei=muenzen', 'olivenhain>oelpresse>salbenkueche=duftoel', 'holzfaeller>saegewerk=bretter']) {
    assert.ok(ketten.includes(soll), soll + ' fehlt in ' + ketten.join(' | '));
  }
  assert.deepEqual(kette('weberei'), { rein: ['schafe'], raus: ['toga'] }, 'Wolle und Stoff sind Zwischenstufen im selben Haus');
  assert.equal(verwendung('kaese').volk, 'luxus');
  assert.equal(verwendung('fisch').volk, 'essen');
  assert.deepEqual(verwendung('holz').heizt, ['badehaus']);
  assert.deepEqual(verwendung('stoff').heizt, ['theater']);
});

/* ------------------------------------------------------------------ Wahl */

test('Wahl: Weide hält, was gewählt ist; alter Spielstand ohne g.rezept bleibt bei Rezept 0', () => {
  const z = dorf(); z.forum.stufe = 5;
  const g = besetze(z, stelle(z, 'weide', 16, 16));
  delete g.rezept;                                          // alter Spielstand
  assert.equal(gewaehltesRezept(z, g), 0);
  arbeite(z, GEBAEUDE.weide.rezepte[0].takte + 5);
  assert.ok(menge(z, 'rinder') >= 1, 'ohne Wahl: Rinder');
  assert.equal(menge(z, 'schafe'), 0);
  assert.deepEqual(wahlListe(z, g).map(w => [w.ware, w.gewaehlt, w.frei]), [['rinder', true, true], ['schafe', false, true], ['pferde', false, false], ['milch', false, false]]);
  assert.deepEqual(kannRezept(z, g.id, 3), { ok: false, grund: 'forum-stufe', abForum: 7 }, 'Milch erst mit der Käserei');
  z.forum.stufe = 7;

  const [ereignis] = lausche(['rezept-gewaehlt'], () => assert.equal(setzeRezept(z, g.id, 3).ok, true));
  assert.equal(ereignis.daten.rezept, 3);
  assert.equal(g.rezept, 3);
  const vorher = menge(z, 'milch');
  arbeite(z, GEBAEUDE.weide.rezepte[3].takte * 2 + 5);
  assert.ok(menge(z, 'milch') > vorher, 'jetzt Milch');
  assert.equal(betriebZustand(z, g).rezept, GEBAEUDE.weide.rezepte[3]);
  /* Ungültige Wahl ändert nichts */
  assert.equal(kannRezept(z, g.id, 9).grund, 'nicht-moeglich');
  assert.equal(kannRezept(z, 31337, 0).grund, 'unbekannt');
  assert.equal(kannRezept(z, stelle(z, 'holzfaeller', 30, 30).id, 0).grund, 'nicht-moeglich');
  /* Spielstand überlebt JSON */
  assert.equal(kopie(z).gebaeude.find(x => x.id === g.id).rezept, 3);
});

test('Wahl: Golderz erst ab Forum 6; die Mine fördert dann nur Gold, die Schmelze macht Gold daraus', () => {
  const z = dorf(); z.forum.stufe = 5;
  const mine = besetze(z, stelle(z, 'mine', 16, 16));
  const p = kannRezept(z, mine.id, 1);
  assert.deepEqual([p.ok, p.grund, p.abForum], [false, 'forum-stufe', 6]);
  assert.equal(setzeRezept(z, mine.id, 1).ok, false);
  assert.equal(wahlListe(z, mine)[1].frei, false);
  z.forum.stufe = 6;
  assert.equal(setzeRezept(z, mine.id, 1).ok, true);
  const schmelze = besetze(z, stelle(z, 'schmelze', 24, 16));
  leeren(z); z.lager.holz = 50;
  arbeite(z, TAKTE_PRO_TAG / 2);
  assert.equal(menge(z, 'eisenerz'), 0, 'kein Eisenerz mehr');
  assert.ok(menge(z, 'gold') >= 1, 'Gold aus der Schmelze (' + menge(z, 'gold') + ')');
  void schmelze;
});

test('Wahl wechseln mitten im Durchgang: Zutaten kommen zurück', () => {
  const z = dorf(); z.forum.stufe = 4;
  const g = besetze(z, stelle(z, 'schmied', 16, 16));
  leeren(z); z.lager.eisen = 5; z.lager.holz = 5;
  arbeite(z, 20);
  assert.equal(menge(z, 'eisen'), 5 - GEBAEUDE.schmied.rezepte[0].rein.eisen, 'Durchgang Waffen läuft');
  setzeRezept(z, g.id, 1);
  assert.equal(menge(z, 'eisen'), 5);
  arbeite(z, GEBAEUDE.schmied.rezepte[1].takte + 30);
  assert.ok(z.statistik.produktion.erzeugt.werkzeug >= 1, 'Werkzeug gemacht (der Schmied nimmt sich selbst gleich eins)');
  assert.equal(menge(z, 'waffen'), 0);
});

/* ------------------------------------------------------------------ Werkzeug */

test('Werkzeug: ein Betrieb nimmt eins, arbeitet schneller, bis es verbraucht ist', () => {
  const z = dorf();
  const g = besetze(z, stelle(z, 'holzfaeller', 16, 16));
  leeren(z);
  assert.deepEqual(betriebZustand(z, g).werkzeug, { hat: false, rest: 0, bonus: 0 });
  const ohne = betriebZustand(z, g).tempo;
  z.lager.werkzeug = 2;
  arbeite(z, 10);
  assert.equal(menge(z, 'werkzeug'), 1, 'eins genommen');
  const bz = betriebZustand(z, g);
  assert.equal(bz.werkzeug.hat, true);
  assert.ok(Math.abs(bz.tempo - ohne * (1 + REGELN.werkzeugBonus)) < 1e-9, 'Tempo +' + REGELN.werkzeugBonus * 100 + ' %');
  arbeite(z, REGELN.werkzeugTakte + 400);
  assert.equal(menge(z, 'werkzeug'), 0, 'nach werkzeugTakte Arbeit das zweite');
  assert.ok(z.statistik.produktion.werkzeug >= 2);
  const lage = werkzeugLage(z);
  assert.equal(lage.betriebe, 1);
  assert.ok(lage.proTag > 0);
});

/* ------------------------------------------------------------------ Essen, Luxus, Verbrauch */

test('Essen: Brot allein ≈ 80, Wein und Öl je +10 – auch wenn Brot da ist', () => {
  const z = dorf(); z.forum.stufe = 6;
  const n = 10;
  for (let i = 0; i < n; i++) z.einwohner.push({ id: 900 + i, heim: null });
  z.lager.brot = 200;
  const essen = () => zufriedenheitInfo(z).soll.essen;
  assert.equal(essen(), VOLK.essen.brotWert);
  z.lager.wein = 50;
  assert.equal(essen(), VOLK.essen.brotWert + VOLK.essen.weinBonus);
  z.lager.oel = 50;
  assert.equal(essen(), Math.min(100, VOLK.essen.brotWert + VOLK.essen.weinBonus + VOLK.essen.oelBonus));
  /* Am Anfang (Forum 1) gibt es Wein und Öl noch gar nicht: dann vermisst sie niemand */
  z.forum.stufe = 1; z.lager.wein = 0; z.lager.oel = 0;
  assert.equal(essen(), 100);
});

test('Luxus: Käse, Garum, Duftöl heben die Zufriedenheit, zusammen höchstens +12, und werden verbraucht', () => {
  const z = dorf(); z.forum.stufe = 7;
  for (let i = 0; i < 20; i++) z.einwohner.push({ id: 900 + i, heim: null });
  z.lager.brot = 500;
  let info = zufriedenheitInfo(z);
  assert.equal(info.luxus.punkte, 0);
  assert.ok(info.gruende.some(g => g.code === 'luxus-fehlt'));
  z.lager.kaese = 20;
  info = zufriedenheitInfo(z);
  assert.equal(info.luxus.punkte, VOLK.luxus.punkte);
  assert.ok(info.gruende.some(g => g.code === 'luxus' && g.werte.ware === 'kaese'));
  z.lager.garum = 20; z.lager.duftoel = 20;
  info = zufriedenheitInfo(z);
  assert.equal(info.luxus.punkte, VOLK.luxus.hoechstens);
  assert.ok(VOLK.luxus.hoechstens <= 12);
  for (let t = 0; t < TAKTE_PRO_TAG; t++) { taktZeit(z); taktZufriedenheit(z); }
  assert.ok(menge(z, 'kaese') < 20 && menge(z, 'garum') < 20 && menge(z, 'duftoel') < 20, 'Luxus wird verbraucht');
});

test('Fisch: ohne Brot wird Fisch gegessen und zählt wie Getreide (halb)', () => {
  const z = dorf(); z.forum.stufe = 4;
  for (let i = 0; i < 6; i++) z.einwohner.push({ id: 900 + i, heim: null });
  leeren(z); z.lager.fisch = 100;
  for (let t = 0; t < TAKTE_PRO_TAG / 2; t++) { taktZeit(z); taktZufriedenheit(z); }
  assert.ok(menge(z, 'fisch') < 100, 'Fisch gegessen');
  const info = zufriedenheitInfo(z);
  assert.equal(info.soll.essen, VOLK.essen.getreideWert);
  assert.ok(info.gruende.some(g => g.code === 'nur-fisch'));
});

test('Badehaus und Theater wirken nur mit ihrer Ware (Holz, Stoff) und verbrauchen sie', () => {
  const z = dorf(); z.forum.stufe = 6;
  const haus = stelle(z, 'haus', 20, 20);
  const bad = besetze(z, stelle(z, 'badehaus', 24, 20));
  for (let i = 0; i < 4; i++) z.einwohner.push({ id: 900 + i, heim: haus.id });
  leeren(z); z.lager.brot = 100;
  let info = zufriedenheitInfo(z);
  assert.ok(info.gruende.some(g => g.code === 'ohne-ware' && g.werte.ware === 'holz'), 'Badehaus ohne Holz');
  const ohne = info.soll.vergnuegen;
  z.lager.holz = 30;
  info = zufriedenheitInfo(z);
  assert.ok(info.soll.vergnuegen > ohne, 'mit Holz mehr Vergnügen');
  for (let t = 0; t < TAKTE_PRO_TAG; t++) { taktZeit(z); taktZufriedenheit(z); }
  const verbraucht = 30 - menge(z, 'holz');
  assert.ok(Math.abs(verbraucht - GEBAEUDE.badehaus.verbraucht.proTag) <= 1.01, 'Holz je Tag (' + verbraucht + ')');
  void bad;
});

/* ------------------------------------------------------------------ Verteidigung */

test('Balliste zählt wie zwei Türme, Fallen und verstärkte Mauer bringen Verteidigung', () => {
  const z = dorf(); z.forum.stufe = 7;
  const vorher = verteidigungInfo(z);
  stelle(z, 'balliste', 30, 30);
  const mit = verteidigungInfo(z);
  assert.equal(mit.ballisten, 1);
  assert.equal(mit.tuerme - vorher.tuerme, 1, 'tuerme zählt Bauwerke');
  const turm = dorf(); turm.forum.stufe = 7;
  stelle(turm, 'wachturm', 30, 30);
  const einTurm = verteidigungInfo(turm).bauten - vorher.bauten;
  assert.ok(Math.abs(mit.bauten - vorher.bauten - GEBAEUDE.balliste.turm * einTurm) <= 0.11, 'Balliste zählt so viel wie zwei Wachtürme');
  for (let i = 0; i < 5; i++) stelle(z, 'fallen', 10 + i, 10);
  const fallen = verteidigungInfo(z);
  assert.equal(fallen.fallen, 5);
  assert.ok(fallen.wert > mit.wert, 'Fallen heben den Wert');
});

test('Mauer verstärken: ab Forum 7, alle bezahlbaren Stücke auf einmal', () => {
  const z = dorf(); z.forum.stufe = 6;
  for (let i = 0; i < 4; i++) stelle(z, 'steinmauer', 5 + i, 5);
  assert.equal(kannMauerVerstaerken(z).grund, 'forum-stufe');
  z.forum.stufe = 7;
  leeren(z);
  assert.equal(kannMauerVerstaerken(z).grund, 'zu-teuer');
  z.lager.quader = GEBAEUDE.steinmauer.stufen[0].kosten.quader * 3;
  const p = kannMauerVerstaerken(z);
  assert.deepEqual([p.ok, p.zahl], [true, 4]);
  const r = verstaerkeMauer(z);
  assert.deepEqual([r.ok, r.zahl], [true, 3], 'drei bezahlbar');
  arbeite(z, GEBAEUDE.steinmauer.stufen[0].bauzeit + 5);
  assert.equal(z.gebaeude.filter(g => g.typ === 'steinmauer' && g.stufe === 2).length, 3);
});

/* ------------------------------------------------------------------ Triumphbogen */

test('Triumphbogen: wenn er fertig ist, kommt triumphbogen-fertig – genau einmal', () => {
  const z = dorf(); z.forum.stufe = 8;
  for (const w in GEBAEUDE.triumphbogen.kosten) z.lager[w] = GEBAEUDE.triumphbogen.kosten[w] * 2;
  const r = baue(z, 'triumphbogen', 30, 30);
  assert.equal(r.ok, true, JSON.stringify(r));
  const bau = GEBAEUDE.triumphbogen.bauzeit;
  const liste = lausche(['triumphbogen-fertig'], () => { for (let t = 0; t < bau + 10; t++) taktBauen(z); });
  assert.equal(liste.length, 1);
  assert.equal(liste[0].daten.gebaeude.typ, 'triumphbogen');
  /* Ein zweiter kann nicht gebaut werden (einmalig) – und das Ereignis bleibt aus */
  assert.equal(baue(z, 'triumphbogen', 40, 30).ok, false);
  const nochmal = lausche(['triumphbogen-fertig'], () => { for (let t = 0; t < 100; t++) taktBauen(z); });
  assert.equal(nochmal.length, 0);
  void taktProduktion;
});
