/* Tests: kleine Ereignisse im Dorf (KONZEPT 14.4) – Daten, Bedingungen, Abstand, immer nur eines, Ablauf nach einem
   Tag, nichts im Tutorial, alter Spielstand, gleiche Saat = gleiche Folge, Wirkungen, Chronik.
   Aufruf: node --test test/ereignisse.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude } from '../src/kern/zustand.js';
import { spuleVor, spielTakt } from '../src/kern/spiel.js';
import { pruefeStand } from '../src/kern/speicher.js';
import { bus } from '../src/kern/bus.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { WARENWERT } from '../src/daten/auftraege.js';
import { EREIGNISSE, EREIGNIS_REGELN, BUDGET, ereignisDef } from '../src/daten/ereignisse.js';
import {
  stand, taktEreignisse, starte, waehle, lehneAb, offenesEreignis, moegliche, passt, lageFuer, wahlenFuer, kannWaehlen,
  wartegrund, ereignisHaken, setzeEreignisRuhe, laufenderBau, findeOrt
} from '../src/dorf/ereignisse.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { einwohnerZahl, wohnplaetze } from '../src/dorf/einwohner.js';
import { starteChronik, eintraege } from '../src/dorf/chronik.js';
import { gebaeudeAuf } from '../src/kern/raster.js';
import { text, hatText } from '../src/texte.js';
import { preisNutzen, nutzenText, wahlGrund } from '../src/ui/ereignis.js';

const R = EREIGNIS_REGELN, T = TAKTE_PRO_TAG;
const START = Math.round(0.02 * T);

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/** Neues Spiel nach dem Tutorial (sonst warten die Ereignisse). */
function spiel(saat = 7) {
  const z = neuerZustand(saat);
  z.statistik.bedienung = { tutorial: 'fertig', begruesst: 1 };
  return z;
}

/** Ein ausgebautes Dorf: Forum-Stufe, die üblichen Betriebe, volles Lager. */
function dorf(stufe = 3, saat = 7) {
  const z = spiel(saat);
  z.forum.stufe = stufe;
  let x = 4;
  for (const typ of ['holzfaeller', 'weizenfeld', 'baeckerei', 'saegewerk', 'taverne', 'steinbruch', 'lehmgrube', 'marktplatz']) {
    erzeugeGebaeude(z, typ, x, 4, 'aktiv'); x += GEBAEUDE[typ].b + 1;
  }
  for (const w of ['muenzen', 'brot', 'holz', 'stein', 'weizen', 'bretter', 'ton', 'wein', 'eisen', 'quader', 'ziegel']) z.lager[w] = 150;
  return z;
}

const wert = waren => Object.entries(waren || {}).reduce((s, [w, n]) => s + (WARENWERT[w] || 0) * n, 0);

/* ------------------------------------------------------------------ Daten */

test('Daten: mindestens 15 Ereignisse, jedes mit Titel, Text und mindestens zwei Wahlen mit eigenem Text', () => {
  assert.ok(EREIGNISSE.length >= 15, 'nur ' + EREIGNISSE.length);
  const schluessel = new Set();
  for (const d of EREIGNISSE) {
    assert.ok(!schluessel.has(d.schluessel), 'doppelt: ' + d.schluessel); schluessel.add(d.schluessel);
    assert.ok(d.wahlen.length >= 2, d.schluessel);
    for (const k of ['titel', 'text']) {
      assert.ok(hatText('ereignis.' + d.schluessel + '.' + k), d.schluessel + ': Text ' + k);
      assert.ok(!text('ereignis.' + d.schluessel + '.' + k).includes('{'), d.schluessel + ' ' + k);
    }
    d.wahlen.forEach((w, nr) => {
      assert.ok(hatText('ereignis.' + d.schluessel + '.wahl' + nr), d.schluessel + ': Text wahl' + nr);
      for (const ware in { ...w.kosten, ...w.waren }) assert.ok(WAREN[ware], d.schluessel + ': Ware ' + ware);
      /* keine Strafe: jede Wahl bringt etwas */
      assert.ok(Object.keys(w.waren || {}).length || w.bau || w.zuzug || w.freude, d.schluessel + ' Wahl ' + nr + ' bringt nichts');
    });
    assert.ok(['handel', 'bitte', 'fund', 'arbeit', 'fest', 'tier'].includes(d.zeichen), d.schluessel + ': Zeichen');
    assert.ok(d.figur && d.figur.aussehen >= 0 && d.figur.aussehen < 8, d.schluessel + ': Figur');
  }
  for (const k of ['ereignis.nein', 'hilfe.ereignisse', 'hilfe.ereignisse-titel', 'zgrund.auf-zeit', 'hinweis.ereignis-1']) assert.ok(hatText(k), k);
  assert.ok(!text('hilfe.ereignisse', { von: 3, bis: 6 }).includes('{'));
});

test('Daten: auf jeder Stufe zwei echte Wahlen, Preis und Nutzen auf dem Knopf ohne offene Platzhalter, Wirkung klein', () => {
  for (let stufe = 1; stufe <= 8; stufe++) {
    const z = dorf(stufe);
    for (const d of EREIGNISSE) {
      if (stufe < (d.ab || 1)) continue;
      /* alle Wahlen, die auf dieser Stufe überhaupt vorkommen können */
      const alle = wahlenFuer(z, { ...d, wahlen: d.wahlen.map(w => ({ ...w, wenn: undefined })) }).concat(
        wahlenFuer(z, { ...d, wahlen: d.wahlen.slice(2).map(w => ({ ...w, wenn: undefined })) }).map(w => ({ ...w, nr: w.nr + 2 })));
      for (const w of alle) {
        const zeile = preisNutzen({ ...w, bauZiel: { typ: 'forum' } });
        assert.ok(zeile.includes('→') && !zeile.includes('{') && !zeile.includes('undefined'), d.schluessel + ': ' + zeile);
        assert.ok(nutzenText(w).length > 0, d.schluessel + ': kein Nutzen');
        const gewinn = wert(w.waren) - wert(w.kosten);
        assert.ok(gewinn <= BUDGET[stufe], d.schluessel + ' Stufe ' + stufe + ': Warengewinn ' + gewinn + ' > ' + BUDGET[stufe]);
        assert.ok(!w.bau || w.bau <= R.baumax, d.schluessel + ': Bau');
        assert.ok(!w.freude || (w.freude.punkte <= R.freudeMax && w.freude.takte <= T), d.schluessel + ': Freude');
      }
      /* die zwei gezeigten unterscheiden sich wirklich */
      const zwei = wahlenFuer(z, d);
      if (zwei.length >= 2) assert.notDeepEqual({ ...zwei[0], nr: 0 }, { ...zwei[1], nr: 0 }, d.schluessel + ': zwei gleiche Wahlen');
    }
  }
});

test('Daten: Orte zeigen auf Gebäude, die es gibt', () => {
  for (const d of EREIGNISSE) {
    const z = dorf(8);
    erzeugeGebaeude(z, 'haus', 40, 40, 'bau');
    const o = findeOrt(z, d, 3);
    assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), d.schluessel);
    assert.equal(gebaeudeAuf(z, o.kx, o.ky), null, d.schluessel + ': Figur steht in einem Gebäude');
  }
});

/* ------------------------------------------------------------------ Bedingungen */

test('Bedingungen: Forum-Stufe, Gebäude, Lager, laufender Bau und freier Wohnplatz zählen', () => {
  const z = spiel();
  const h = () => lageFuer(z);
  assert.equal(passt(z, ereignisDef('haendler'), h()), false, 'Händler erst ab Forum 3 (er verkauft Quader)');
  assert.equal(passt(z, ereignisDef('fund'), h()), false, 'Fund nur mit Holzfäller');
  erzeugeGebaeude(z, 'holzfaeller', 18, 20, 'aktiv');
  assert.equal(passt(z, ereignisDef('fund'), h()), true);
  assert.equal(passt(z, ereignisDef('wanderarbeiter'), h()), false, 'ohne Baustelle keine Wanderarbeiter');
  erzeugeGebaeude(z, 'saegewerk', 30, 20, 'bau').rest = 1200;
  assert.equal(passt(z, ereignisDef('wanderarbeiter'), h()), true);
  z.forum.stufe = 3;
  z.lager.muenzen = 5;
  assert.equal(passt(z, ereignisDef('haendler'), h()), false, 'Händler will Münzen sehen');
  z.lager.muenzen = 40;
  assert.equal(passt(z, ereignisDef('haendler'), h()), true);
  /* Familie nur mit freiem Wohnplatz */
  const frei = wohnplaetze(z) > einwohnerZahl(z);
  assert.equal(passt(z, ereignisDef('familie'), h()), frei);
  assert.ok(moegliche(z).every(s => passt(z, ereignisDef(s))));
});

/* ------------------------------------------------------------------ Ablauf */

/** Spielt n Takte und schreibt die Ereignisse mit. Die Figur wird nie angetippt. */
function protokoll(z, n) {
  const liste = [];
  const ab = [bus.an('dorf-ereignis-neu', d => liste.push({ art: 'neu', s: d.schluessel, takt: z.zeit.takt })),
    bus.an('dorf-ereignis-vorbei', d => liste.push({ art: 'vorbei', s: d.schluessel, grund: d.grund, takt: z.zeit.takt }))];
  try { spuleVor(z, n); } finally { for (const a of ab) a(); }
  return liste;
}

test('Abstand: nicht in den ersten zehn Minuten, dann alle 3 bis 6 Minuten, immer nur eines, nach einem Tag weg', () => {
  const z = dorf(2);
  const p = protokoll(z, 6 * T);
  const neu = p.filter(e => e.art === 'neu'), vorbei = p.filter(e => e.art === 'vorbei');
  assert.ok(neu.length >= 2, 'nur ' + neu.length + ' Ereignisse in sechs Tagen');
  assert.ok(neu[0].takt - START >= R.ersteNach, 'erstes nach ' + (neu[0].takt - START) + ' Takten');
  /* abwechselnd neu, vorbei – nie zwei gleichzeitig */
  p.forEach((e, i) => assert.equal(e.art, i % 2 === 0 ? 'neu' : 'vorbei', 'Reihenfolge bei ' + i));
  for (let i = 0; i < vorbei.length; i++) {
    assert.equal(vorbei[i].grund, 'abgelaufen');
    assert.equal(vorbei[i].takt - neu[i].takt, R.dauer, 'bleibt genau einen Tag');
    if (neu[i + 1]) {
      const pause = neu[i + 1].takt - vorbei[i].takt;
      assert.ok(pause >= R.abstand[0] && pause <= R.abstand[1] + 10 * R.nochmalNach, 'Pause ' + pause);
    }
  }
  /* nicht zweimal hintereinander dasselbe */
  for (let i = 1; i < neu.length; i++) assert.notEqual(neu[i].s, neu[i - 1].s);
});

test('Nach einem Tag weg: ohne Folgen – kein Preis, keine Meldung „dorf-ereignis“', () => {
  const z = dorf(3);
  const r = starte(z, 'haendler');
  assert.ok(r.ok);
  const muenzen = z.lager.muenzen;
  const l = lausche(['dorf-ereignis', 'dorf-ereignis-vorbei'], () => {
    for (let i = 0; i < R.dauer - 1; i++) taktEreignisse(z), z.zeit.takt++;
    assert.ok(stand(z).offen, 'einen Takt vorher noch da');
    taktEreignisse(z);
  });
  assert.equal(stand(z).offen, null);
  assert.deepEqual(l.map(e => e.name), ['dorf-ereignis-vorbei']);
  assert.equal(l[0].daten.grund, 'abgelaufen');
  assert.equal(z.lager.muenzen, muenzen);
});

test('Nichts im Tutorial, während Überfall und Kampf, bei offener Weltkarte und während der Abwesenheit – es wartet', () => {
  const z = dorf(2);
  z.statistik.bedienung.tutorial = 3;
  assert.equal(protokoll(z, 4 * T).length, 0, 'im Tutorial');
  assert.equal(wartegrund(z), 'tutorial');
  z.statistik.bedienung.tutorial = 'fertig';
  const vorher = stand(z).naechstIn;
  z.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: z.zeit.takt + 99999, staerke: 1 };
  for (let i = 0; i < 500; i++) taktEreignisse(z);
  assert.equal(stand(z).naechstIn, vorher, 'Überfall: die Uhr steht');
  delete z.welt.ueberfall;
  ereignisHaken.warten = () => true;
  for (let i = 0; i < 500; i++) taktEreignisse(z);
  assert.equal(stand(z).naechstIn, vorher, 'Weltkarte offen: die Uhr steht');
  ereignisHaken.warten = null;
  setzeEreignisRuhe(true);
  for (let i = 0; i < 500; i++) taktEreignisse(z);
  assert.equal(stand(z).naechstIn, vorher, 'Abwesenheit: die Uhr steht');
  setzeEreignisRuhe(false);
  /* ein offenes Ereignis läuft während des Wartens nicht ab */
  starte(z, 'gaukler');
  z.welt.feldzug = { phase: 'gefecht' };
  for (let i = 0; i < 3 * T; i++) taktEreignisse(z);
  assert.equal(stand(z).offen.rest, R.dauer, 'Kampf: läuft nicht ab');
  z.welt.feldzug = null;
  /* nach dem Tutorial kommen sie */
  const p = protokoll(z, 3 * T);
  assert.ok(p.some(e => e.art === 'neu' || e.art === 'vorbei'));
});

test('Gleiche Saat ergibt dieselbe Folge, der Spielzufall z.saat bleibt unberührt', () => {
  const folge = saat => protokoll(dorf(2, saat), 8 * T).filter(e => e.art === 'neu').map(e => e.s + '@' + e.takt);
  const a = folge(11), b = folge(11), c = folge(12);
  assert.ok(a.length >= 3);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c, 'andere Saat, andere Folge');
  /* z.saat dreht sich nicht durch die Ereignisse: zwei gleiche Dörfer, in einem wird die Uhr ständig vorgestellt */
  const z1 = dorf(2, 5), z2 = dorf(2, 5);
  for (let i = 0; i < 3000; i++) { spielTakt(z1); spielTakt(z2); if (i % 100 === 0) { const e = stand(z2); e.naechstIn = 5000; } }
  assert.equal(z1.saat, z2.saat);
});

/* ------------------------------------------------------------------ Wirkungen */

test('Wahl: Preis wird genommen, Waren kommen, Meldung „dorf-ereignis“ mit Schlüssel und Wahl', () => {
  const z = dorf(3);
  starte(z, 'haendler');
  const o = offenesEreignis(z);
  assert.equal(o.wahlen.length, 2);
  const w = o.wahlen[0];
  const vorher = { m: z.lager.muenzen, b: z.lager.bretter };
  const l = lausche(['dorf-ereignis'], () => assert.ok(waehle(z, w.nr).ok));
  assert.equal(z.lager.muenzen, vorher.m - w.kosten.muenzen);
  assert.equal(z.lager.bretter, vorher.b + w.waren.bretter);
  assert.deepEqual(l[0].daten, { schluessel: 'haendler', wahl: w.nr, auffaellig: true });
  assert.equal(stand(z).offen, null);
  assert.equal(waehle(z, 0).grund, 'kein-ereignis');
});

test('Wahl: Bau schneller, Einwohner zieht ein, Zufriedenheit auf Zeit – und sie läuft wieder ab', () => {
  const z = dorf(2);
  const b = erzeugeGebaeude(z, 'kaserne', 30, 12, 'bau');
  b.rest = 2000;
  starte(z, 'baumeister');
  const w = offenesEreignis(z).wahlen[0];
  assert.equal(laufenderBau(z).id, b.id);
  assert.ok(waehle(z, w.nr).ok);
  assert.equal(b.rest, 2000 - w.bau);

  const n = einwohnerZahl(z);
  if (!(wohnplaetze(z) > n)) erzeugeGebaeude(z, 'haus', 30, 40, 'aktiv');
  starte(z, 'familie');
  const l = lausche(['einwohner-zugezogen'], () => assert.ok(waehle(z, 0).ok));
  assert.equal(einwohnerZahl(z), n + 1);
  assert.equal(l.length, 1);
  spuleVor(z, 50);                                                        // der Neue findet Haus und Weg

  starte(z, 'gaukler');
  const soll = zufriedenheitInfo(z).soll.wert;
  const f = offenesEreignis(z).wahlen[0];
  assert.ok(waehle(z, f.nr).ok);
  assert.ok(zufriedenheitInfo(z).soll.wert >= Math.min(100, soll + f.freude.punkte - 1), 'Zufriedenheit steigt auf Zeit');
  assert.ok(zufriedenheitInfo(z).gruende.some(g => g.code === 'auf-zeit'));
  spuleVor(z, f.freude.takte + 20);
  assert.ok(!zufriedenheitInfo(z).gruende.some(g => g.code === 'auf-zeit'), 'nach einem Tag vorbei');
});

test('Wahl geht nicht: sagt in einem Satz, warum – und nimmt nichts', () => {
  const z = dorf(3);
  z.lager.muenzen = 3;
  starte(z, 'haendler', { erzwinge: true });
  const w = offenesEreignis(z).wahlen[0];
  assert.equal(w.ok, false);
  assert.equal(w.grund, 'fehlt');
  assert.match(wahlGrund(w), /^Dir fehlen \d+ Münzen\.$/);
  assert.equal(waehle(z, w.nr).grund, 'fehlt');
  assert.equal(z.lager.muenzen, 3);
  /* Lager voll */
  z.lager.muenzen = 500; z.lager.bretter = 99999;
  assert.equal(kannWaehlen(z, w).grund, 'lager-voll');
  assert.match(wahlGrund({ ok: false, ...kannWaehlen(z, w) }), /Kein Platz im Lager für Bretter/);
  /* Bau schneller ohne Baustelle */
  for (const g of z.gebaeude) if (g.status === 'bau' || g.status === 'ausbau') g.status = 'aktiv';
  assert.equal(kannWaehlen(z, { kosten: {}, waren: {}, bau: 300 }).grund, 'kein-bau');
  assert.equal(wahlGrund({ ok: false, grund: 'kein-bau' }), 'Gerade wird nichts gebaut.');
});

test('„Nein danke“ kostet nichts und meldet nur „dorf-ereignis-vorbei“', () => {
  const z = dorf(2);
  starte(z, 'fest');
  const lager = JSON.stringify(z.lager);
  const l = lausche(['dorf-ereignis', 'dorf-ereignis-vorbei'], () => assert.ok(lehneAb(z).ok));
  assert.equal(JSON.stringify(z.lager), lager);
  assert.deepEqual(l.map(e => [e.name, e.daten.grund]), [['dorf-ereignis-vorbei', 'nein']]);
  assert.equal(stand(z).offen, null);
});

test('Chronik: auffällige Ereignisse (Fest, Fund, Händler …) kommen hinein, andere und „Nein danke“ nicht', () => {
  const z = dorf(3);
  const ab = starteChronik(() => z);
  try {
    const zahl = () => eintraege(z).filter(e => e.art === 'dorf-ereignis').length;
    starte(z, 'fest'); waehle(z, offenesEreignis(z).wahlen[0].nr);
    assert.equal(zahl(), 1);
    starte(z, 'baecker'); waehle(z, offenesEreignis(z).wahlen[0].nr);
    assert.equal(zahl(), 1, 'Bäcker ist eine Kleinigkeit');
    starte(z, 'fund'); lehneAb(z);
    assert.equal(zahl(), 1, '„Nein danke“ steht nicht in der Chronik');
    const auffaellig = EREIGNISSE.filter(d => d.auffaellig).map(d => d.schluessel).sort();
    assert.deepEqual(auffaellig, ['fest', 'fund', 'haendler', 'schatz', 'tier', 'wanderarbeiter']);
    for (const s of auffaellig) assert.ok(hatText('chronik.dorf.' + s), 'Chronik-Satz für ' + s);
  } finally { ab(); }
});

/* ------------------------------------------------------------------ Spielstand */

test('Spielstand ohne Ereignis-Felder lädt, spielt weiter, und das erste Ereignis kommt nach 3 bis 6 Minuten', () => {
  const z = dorf(2);
  spuleVor(z, 20);
  delete z.ereignisse;
  delete z.zufriedenheit.aufZeit;
  z.zeit.takt += 3 * T;                                                    // ein Stand, der schon länger läuft
  const geladen = pruefeStand(JSON.stringify(z));
  assert.ok(geladen, 'Stand lädt');
  assert.ok(!('ereignisse' in geladen));
  const p = protokoll(geladen, 2 * T);
  const erstes = p.find(e => e.art === 'neu');
  assert.ok(erstes, 'es kommt eines');
  assert.ok(erstes.takt - (z.zeit.takt + 1) <= R.abstand[1] + R.nochmalNach, 'kommt nach ' + (erstes.takt - z.zeit.takt));
  /* kaputtes Feld: wird neu angelegt */
  geladen.ereignisse = { offen: { schluessel: 'gibt-es-nicht' } };
  assert.doesNotThrow(() => spuleVor(geladen, 10));
  assert.equal(typeof stand(geladen).naechstIn, 'number');
  /* offenes Ereignis wird mit gespeichert und lädt wieder */
  starte(geladen, 'gaukler');
  const wieder = pruefeStand(JSON.stringify(geladen));
  assert.equal(stand(wieder).offen.schluessel, 'gaukler');
});
