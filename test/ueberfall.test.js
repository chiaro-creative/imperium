/* Tests der Überfälle auf das Dorf: erster Überfall der Etrusker, Verteidigungswert, Mauerring, Niederlage
   (Plünder-Deckel, geschützte Grundmenge, nur Schaden, außen vor innen), Sieg, Ruhe, spätere Überfälle.
   Aufruf: node --test test/ueberfall.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { WELT } from '../src/daten/welt.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import { soldaten } from '../src/dorf/militaer.js';
import { taktWelt, ueberfallInfo, verteidigungInfo, getroffeneGebaeude, berichte } from '../src/welt/welt.js';

const T = TAKTE_PRO_TAG, U = WELT.ueberfall;

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/** Stellt die Uhr und lässt die Welt einen Takt rechnen. */
function bis(z, takt) { z.zeit.takt = takt; taktWelt(z); }

function soldat(z, einheit = 'wache') {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  return e;
}

/** Palisadenring um das Quadrat [a … b] (Kacheln). */
function ring(z, a, b, typ = 'palisade') {
  for (let i = a; i <= b; i++) {
    erzeugeGebaeude(z, typ, i, a); erzeugeGebaeude(z, typ, i, b);
    if (i > a && i < b) { erzeugeGebaeude(z, typ, a, i); erzeugeGebaeude(z, typ, b, i); }
  }
}

/** Dorf kurz vor der Ankündigung des ersten Überfalls, mit vollem Lager. */
function vorDemWinter(saat = 1) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 3;
  Object.assign(z.lager, { holz: 200, stein: 120, brot: 8, bretter: 60, muenzen: 40 });
  return z;
}

/** Spielt den ersten Überfall durch (Ankündigung und Ankunft). → Bericht */
function ersterUeberfall(z) {
  bis(z, z.welt.erster.ankunft - U.vorwarnung);
  bis(z, z.welt.erster.ankunft);
  return berichte(z)[0];
}

/* ------------------------------------------------------------------ Ankündigung */

test('Erster Überfall: Etrusker aus Norden, am 1. Wintertag, Vorwarnung genau 1 Spieltag vorher – im echten Spielablauf', () => {
  const z = neuerZustand();
  const ankunft = z.welt.erster.ankunft;
  assert.equal(ankunft, Math.round((18 + U.erster.uhr) * T));
  /* bis kurz vor der Vorwarnung: nichts */
  const frueh = lausche(['ueberfall-angekuendigt', 'ueberfall-vorbei'], () => spuleVor(z, ankunft - U.vorwarnung - 1 - z.zeit.takt));
  assert.deepEqual(frueh, []);
  assert.equal(ueberfallInfo(z), null);
  /* genau 1 Spieltag vor der Ankunft */
  const an = lausche(['ueberfall-angekuendigt'], () => spuleVor(z, 1));
  assert.equal(an.length, 1);
  assert.equal(z.zeit.takt, ankunft - T);
  const info = ueberfallInfo(z);
  assert.equal(info.von, 'etrusker');
  assert.equal(info.name, 'Etrusker');
  assert.equal(info.richtung, 'norden');
  assert.equal(info.ankunftTakt, ankunft);
  assert.equal(info.restTakte, T);
  assert.equal(info.gemeldet, true);
  assert.ok(info.staerkeVon <= U.erster.staerke && info.staerkeBis >= U.erster.staerke);
  assert.deepEqual(an[0].daten, info);
  /* Ankunft: Kampf, Bericht, Ruhe */
  const vorbei = lausche(['ueberfall-vorbei'], () => spuleVor(z, T));
  assert.equal(vorbei.length, 1);
  assert.equal(ueberfallInfo(z), null);
  assert.equal(z.welt.erster.stand, 'vorbei');
  assert.equal(z.welt.ruheBis, ankunft + U.ruheTage * T);
  const b = vorbei[0].daten.bericht;
  assert.equal(b.art, 'ueberfall');
  assert.equal(b.volk, 'etrusker');
  assert.ok(b.verlauf.length >= 4 && b.verlauf.length <= 8);
});

test('Erster Überfall fällt aus, wenn die Etrusker schon Tribut zahlen', () => {
  const z = vorDemWinter();
  z.welt.voelker.etrusker.haltung = 'tribut';
  z.welt.voelker.etrusker.loyalitaet = 60;
  const ev = lausche(['ueberfall-angekuendigt'], () => bis(z, z.welt.erster.ankunft - U.vorwarnung));
  assert.deepEqual(ev, []);
  assert.equal(z.welt.erster.stand, 'vorbei');
});

/* ------------------------------------------------------------------ Verteidigungswert */

test('Verteidigung: Wachen, Wachturm und ein geschlossener Ring zählen; ein offener Ring kaum', () => {
  const z = vorDemWinter();
  const leer = verteidigungInfo(z).wert;
  for (let i = 0; i < 3; i++) soldat(z);
  const mitWachen = verteidigungInfo(z);
  assert.equal(mitWachen.soldaten, 3);
  assert.ok(mitWachen.wert >= leer + 9 - 0.01);
  erzeugeGebaeude(z, 'wachturm', 30, 20);
  const mitTurm = verteidigungInfo(z).wert;
  assert.ok(mitTurm > mitWachen.wert + 3);
  /* offener Ring: eine Seite fehlt */
  ring(z, 18, 33);
  z.gebaeude = z.gebaeude.filter(g => !(g.typ === 'palisade' && g.x === 25 && g.y === 18));     // eine Lücke
  geaendert(z);
  const offen = verteidigungInfo(z);
  assert.equal(offen.ringGeschlossen, false);
  assert.ok(offen.tipps.includes('kein-ring'));
  assert.ok(offen.wert - mitTurm <= WELT.verteidigung.mauerOffenHoechstens + 0.01);
  /* geschlossener Ring */
  const z2 = vorDemWinter();
  for (let i = 0; i < 3; i++) soldat(z2);
  const ohne = verteidigungInfo(z2).wert;
  ring(z2, 18, 33);
  const mit = verteidigungInfo(z2);
  assert.equal(mit.ringGeschlossen, true);
  assert.ok(!mit.tipps.includes('kein-ring'));
  assert.ok(mit.wert >= ohne + WELT.verteidigung.ringGrund + 9 * (WELT.verteidigung.ringFaktor - 1) - 0.01, 'Ring zählt deutlich');
  /* ein Ring aus Stein zählt mehr */
  const z3 = vorDemWinter();
  for (let i = 0; i < 3; i++) soldat(z3);
  ring(z3, 18, 33, 'steinmauer');
  assert.ok(verteidigungInfo(z3).wert > mit.wert);
  assert.equal(verteidigungInfo(z3).steinRing, true);
});

/* ------------------------------------------------------------------ Ausgang */

test('Ohne Verteidigung verliert das Dorf den ersten Überfall – mit 3 Wachen und Wachturm gewinnt es (jede Saat)', () => {
  for (let saat = 1; saat <= 12; saat++) {
    const ohne = vorDemWinter(saat);
    assert.equal(ersterUeberfall(ohne).sieg, false, 'ohne Verteidigung, Saat ' + saat);
    const mit = vorDemWinter(saat);
    for (let i = 0; i < 3; i++) soldat(mit);
    erzeugeGebaeude(mit, 'wachturm', 30, 20);
    assert.equal(ersterUeberfall(mit).sieg, true, 'vorbereitet, Saat ' + saat);
  }
});

test('Niederlage: höchstens 25 % geplündert, Grundmenge geschützt, Gebäude nur beschädigt, Felder verlieren die Ernte', () => {
  const z = vorDemWinter(3);
  const feld = erzeugeGebaeude(z, 'weizenfeld', 22, 14);          // weit im Norden, außen
  feld.feld = { gesaet: true, wuchs: 100, rest: 0 };
  const saege = erzeugeGebaeude(z, 'saegewerk', 30, 17);
  const vorher = { ...z.lager }, zahl = z.gebaeude.length, ids = z.gebaeude.map(g => g.id).join();
  const ev = lausche(['ueberfall-vorbei', 'ernte-verloren'], () => ersterUeberfall(z));
  const b = ev.find(e => e.name === 'ueberfall-vorbei').daten.bericht;
  assert.equal(b.sieg, false);
  /* Plündern */
  assert.ok(b.pluenderAnteil <= 0.25);
  const schutz = b.geschuetzt;
  assert.ok(schutz >= U.schutzGrund);
  for (const ware in vorher) {
    const genommen = vorher[ware] - z.lager[ware];
    assert.ok(genommen <= Math.floor(vorher[ware] * 0.25), ware + ': höchstens 25 %');
    assert.ok(z.lager[ware] >= Math.min(vorher[ware], schutz), ware + ': Grundmenge bleibt');
    assert.equal(genommen, b.gepluendert[ware] || 0, ware + ': Bericht stimmt');
  }
  assert.equal(z.lager.brot, 8, 'Brot unter der Grundmenge bleibt ganz');
  assert.ok(b.gepluendert.holz > 0, 'es wurde wirklich geplündert');
  /* Gebäude: keins verschwindet, die getroffenen sind beschädigt */
  assert.equal(z.gebaeude.length, zahl);
  assert.equal(z.gebaeude.map(g => g.id).join(), ids);
  assert.ok(b.beschaedigt.length >= 1);
  for (const id of b.beschaedigt) assert.equal(z.gebaeude.find(g => g.id === id).schaden, U.schadenTakte);
  assert.ok(b.beschaedigt.includes(feld.id), 'das Feld ganz außen trifft es');
  assert.deepEqual(feld.feld, { gesaet: false, wuchs: 0, rest: 0 });
  assert.deepEqual(b.ernteVerloren, [feld.id]);
  assert.equal(ev.filter(e => e.name === 'ernte-verloren').length, 1);
  assert.equal(ev.find(e => e.name === 'ernte-verloren').daten.anlass, 'ueberfall');
  /* Beschädigter Betrieb arbeitet nicht, nach einem Tag ist er repariert */
  if (b.beschaedigt.includes(saege.id)) assert.equal(betriebZustand(z, saege).grund, 'beschaedigt');
  const t0 = z.zeit.takt;
  const rep = lausche(['gebaeude-repariert'], () => { for (let t = t0 + 1; t <= t0 + U.schadenTakte + 10; t++) bis(z, t); });
  assert.equal(rep.length, b.beschaedigt.length);
  assert.ok(z.gebaeude.every(g => !(g.schaden > 0)));
  assert.equal(z.welt.schaeden, 0);
  assert.ok(z.zufriedenheit.sicherheit < 50, 'Sicherheit sinkt nach der Niederlage');
});

test('Anordnung: außen liegende Gebäude trifft es vor innen liegenden – „Lager nach innen, Felder nach außen“', () => {
  const z = vorDemWinter();
  ring(z, 18, 33);
  const aussen = erzeugeGebaeude(z, 'weizenfeld', 22, 13);        // nördlich des Rings
  const aussen2 = erzeugeGebaeude(z, 'holzfaeller', 28, 14);
  const lager = z.gebaeude.find(g => g.typ === 'lager');          // Startlager (20,29) liegt im Ring
  const innenNord = erzeugeGebaeude(z, 'muehle', 22, 20);           // im Ring, aber im Norden
  /* knappe Niederlage: nur außerhalb des Rings */
  const knapp = getroffeneGebaeude(z, 'norden', 0.7);
  assert.ok(knapp.length >= 2);
  assert.ok(knapp.includes(aussen) && knapp.includes(aussen2));
  assert.ok(!knapp.includes(lager) && !knapp.includes(innenNord));
  assert.ok(!knapp.some(g => g.typ === 'forum' || g.typ === 'palisade'), 'Forum und Mauern bleiben');
  /* klare Niederlage: auch innen – aber erst nach allem, was außen liegt, das Forum zuletzt */
  const klar = getroffeneGebaeude(z, 'norden', 0.1);
  assert.equal(klar.length, U.getroffenHoechstens);
  assert.deepEqual(klar.slice(0, 2).map(g => g.id).sort(), [aussen.id, aussen2.id].sort());
  assert.ok(klar.indexOf(innenNord) > 1);
  /* ohne Ring zählt die abgewandte Hälfte als innen: Lager im Süden bleibt bei knapper Niederlage */
  const z2 = vorDemWinter();
  const feld = erzeugeGebaeude(z2, 'weizenfeld', 22, 17);
  const lager2 = z2.gebaeude.find(g => g.typ === 'lager');
  const knapp2 = getroffeneGebaeude(z2, 'norden', 0.8);
  assert.ok(knapp2.includes(feld));
  assert.ok(!knapp2.includes(lager2));
  /* dasselbe Lager trifft es, wenn die Angreifer von Süden kommen */
  assert.ok(getroffeneGebaeude(z2, 'sueden', 0.8).includes(lager2));
  /* ein Wachturm schützt, was bei ihm steht */
  const z3 = vorDemWinter();
  const a = erzeugeGebaeude(z3, 'saegewerk', 20, 17), b = erzeugeGebaeude(z3, 'baeckerei', 30, 17);
  erzeugeGebaeude(z3, 'wachturm', 33, 16);
  const t = getroffeneGebaeude(z3, 'norden', 0.95);          // trifft genau eins
  assert.equal(t.length, 1);
  assert.equal(t[0], a, 'das ungeschützte trifft es, nicht das am Turm');
  assert.ok(!t.includes(b));
});

test('Lager innen schützt: weniger geplündert, wenn kein Lager getroffen wird', () => {
  /* gleicher Überfall, einmal mit Lager im Norden (außen), einmal im Süden (innen) */
  const ergebnis = lagerY => {
    const z = vorDemWinter(5);
    const l = z.gebaeude.find(g => g.typ === 'lager');
    l.y = lagerY;
    geaendert(z);
    soldat(z);                                   // knappe, keine klare Niederlage
    return ersterUeberfall(z);
  };
  const aussen = ergebnis(17), innen = ergebnis(29);
  assert.equal(aussen.sieg, false); assert.equal(innen.sieg, false);
  assert.ok(aussen.pluenderAnteil > innen.pluenderAnteil, 'mit beschädigtem Lager wird mehr geplündert');
  assert.ok((aussen.gepluendert.holz || 0) > (innen.gepluendert.holz || 0));
});

test('Sieg: Beute, Angreifer geschwächt, Sicherheit steigt; Ruhezeit danach', () => {
  const z = vorDemWinter(2);
  for (let i = 0; i < 4; i++) soldat(z);
  erzeugeGebaeude(z, 'wachturm', 30, 20);
  const holz = z.lager.bretter, muenzen = z.lager.muenzen, staerke = z.welt.voelker.etrusker.staerke;
  const b = ersterUeberfall(z);
  assert.equal(b.sieg, true);
  assert.ok(b.beute.bretter > 0 && b.beute.muenzen > 0);
  assert.equal(z.lager.bretter, holz + b.beute.bretter);
  assert.equal(z.lager.muenzen, muenzen + b.beute.muenzen);
  assert.ok(z.welt.voelker.etrusker.staerke < staerke);
  assert.ok(z.zufriedenheit.sicherheit > 50);
  assert.deepEqual(b.beschaedigt, []);
  assert.deepEqual(b.gepluendert, {});
  const gefallen = Object.values(b.verluste).reduce((s, n) => s + n, 0);
  assert.equal(soldaten(z).wache, 4 - gefallen);
  assert.ok(gefallen <= 1);
});

/* ------------------------------------------------------------------ Spätere Überfälle */

function feindlichesDorf(saat) {
  const z = vorDemWinter(saat);
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.staerke = 40;          // stark genug, um sich zu trauen
  Object.assign(z.lager, { holz: 300, stein: 300 });
  return z;
}

test('Spätere Überfälle: nie in den ersten 3 Jahreszeiten, danach von feindlichen Nachbarn, mit 3 Tagen Ruhe', () => {
  const z = feindlichesDorf(9);
  const frueh = lausche(['ueberfall-angekuendigt'], () => { for (let tag = 1; tag < 18; tag++) bis(z, tag * T + 100); });
  assert.deepEqual(frueh, []);
  const ueberfaelle = [];
  const spaet = lausche(['ueberfall-angekuendigt'], () => {
    for (let tag = 18; tag < 18 + 48; tag++) {
      bis(z, tag * T + 100);
      if (z.welt.ueberfall) { ueberfaelle.push(z.welt.ueberfall.ankunft); bis(z, z.welt.ueberfall.ankunft); }
    }
  });
  assert.ok(spaet.length >= 2, 'es kommen Überfälle (' + spaet.length + ')');
  assert.equal(spaet[0].daten.von, 'etrusker');
  for (let i = 1; i < ueberfaelle.length; i++) assert.ok(ueberfaelle[i] - ueberfaelle[i - 1] >= (U.ruheTage + 1) * T - 200, '3 Tage Ruhe');
});

test('Spätere Überfälle: Tributpflichtige, Neutrale und Schwache greifen nicht an, ein armes Dorf lockt niemanden', () => {
  const lauf = z => lausche(['ueberfall-angekuendigt'], () => { for (let tag = 18; tag < 18 + 48; tag++) bis(z, tag * T + 100); }).length;
  const tribut = feindlichesDorf(4);
  tribut.welt.voelker.etrusker.haltung = 'tribut'; tribut.welt.voelker.etrusker.loyalitaet = 100;
  tribut.welt.voelker.roemer.staerke = 1; tribut.welt.voelker.illyrer.staerke = 1; tribut.welt.voelker.gallier.staerke = 1;
  assert.equal(lauf(tribut), 0, 'tributpflichtig');
  const neutral = feindlichesDorf(4);
  neutral.welt.voelker.etrusker.haltung = 'neutral';
  neutral.welt.voelker.roemer.staerke = 1;
  for (let i = 0; i < 6; i++) soldat(neutral);  // Angriff lohnte sich, aber zu stark, um feindlich zu werden
  assert.equal(lauf(neutral), 0, 'neutral');
  const schwach = feindlichesDorf(4);
  schwach.welt.voelker.etrusker.staerke = 5;
  schwach.welt.voelker.roemer.staerke = 1;
  for (let i = 0; i < 4; i++) soldat(schwach);
  assert.equal(lauf(schwach), 0, 'zu schwach');
  const arm = feindlichesDorf(4);
  arm.lager = { brot: 20 };
  arm.welt.voelker.roemer.staerke = 1;
  assert.equal(lauf(arm), 0, 'nichts zu holen');
});

test('Determinismus: gleicher Stand, gleicher Überfall', () => {
  const a = vorDemWinter(77);
  soldat(a);
  const b = JSON.parse(JSON.stringify(a));
  ersterUeberfall(a); ersterUeberfall(b);
  assert.deepEqual(a.welt, b.welt);
  assert.deepEqual(a.lager, b.lager);
  assert.deepEqual(a.gebaeude, b.gebaeude);
});
