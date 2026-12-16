/* Tests zu den Jahreszeiten (KONZEPT 14.8): Winter-Marsch taktgenau (auch über die Grenze in beide Richtungen),
   Speichern und Laden mitten im Marsch, zugefrorener Fluss (kein Fisch, kein Aufbruch über See, wer fährt, kommt an,
   im Frühling wieder offen), kein Überfall beginnt im Winter (angekündigter kommt an, der erste geführte bleibt),
   Erntefest (alle Regeln), alte Spielstände ohne die neuen Felder, Texte.
   Aufruf: node --test test/jahreszeiten.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, neueId, migriere } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { ZEIT } from '../src/daten/zeit.js';
import { WELT } from '../src/daten/welt.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { reisetage } from '../src/daten/voelker.js';
import { seetage } from '../src/daten/handel.js';
import { JAHRESZEITEN_REGELN as R } from '../src/daten/jahreszeiten.js';
import { istWinter, istWinterTakt, landAnkunft, ankunftNach, marschAnteil, echteReise } from '../src/welt/winter.js';
import {
  erreichbar, weltInfo, vorschauAngriff, kannAngreifen, schickeArmee, feldzugInfo, taktWelt, kannSpaehen, schickeSpaeher,
  spaeherInfo, richteWeltEin
} from '../src/welt/welt.js';
import { handelInfo, kaufe } from '../src/welt/handel.js';
import { kannSchenken, kannBuendnis } from '../src/welt/diplomatie.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import { menge } from '../src/dorf/lager.js';
import { legeFesteStrasse } from '../src/dorf/hafen.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { stand as festStand, festPreis, kannFeiern, feiere, festLaeuft, festBonus, festInfo } from '../src/dorf/erntefest.js';
import { festPlaetze } from '../src/grafik/erntefest.js';
import { HINWEISE } from '../src/ui/hinweise.js';
import { text, hatText } from '../src/texte.js';
import { TEXTE_JAHRESZEITEN } from '../src/texte/jahreszeiten.js';
import { dorf as dorfA, besetze, strasseZumLager, arbeite, kopie } from './dorf-a-hilfe.js';

const T = TAKTE_PRO_TAG;
const JZ = ZEIT.tageProJahreszeit * T;                // Takte je Jahreszeit
const HERBST_AB = 2 * JZ, WINTER_AB = 3 * JZ, FRUEHLING_AB = 4 * JZ;   // erstes Jahr
const EIS = 'Der Fluss ist zugefroren. Im Frühling geht es wieder.';

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}
function bis(z, takt) { z.zeit.takt = takt; taktWelt(z); }
function soldaten(z, n, einheit = 'wache') {
  for (let i = 0; i < n; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = einheit; }
}
function legeHafen(z) {
  const g = { id: neueId(z), typ: 'hafen', x: 24, y: 48, stufe: 1, status: 'aktiv', rest: 0, an: true, arbeiter: [] };
  z.gebaeude.push(g);
  return g;
}

/* Dorf auf Forum 3 zur gewünschten Zeit, ohne ersten Überfall, Etrusker neutral; alle anderen schwach (keine Überfälle) */
function dorf(takt, { hafen = false, markt = true, muenzen = 500 } = {}) {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.zeit.takt = takt;
  z.welt.tag = Math.floor(takt / T);
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.haltung = 'neutral';
  if (markt) erzeugeGebaeude(z, 'marktplatz', 30, 30, 'aktiv');
  if (hafen) legeHafen(z);
  z.lager.muenzen = muenzen;
  z.lager.brot = 300;
  return z;
}

/* ------------------------------------------------------------------ Rechnung (welt/winter.js) */

test('Winter-Zahlen: zwei Drittel Tempo über Land, Winter liegt genau auf Tag 18 bis 23 jedes Jahres', () => {
  assert.equal(R.winter.marschZaehler / R.winter.marschNenner, 2 / 3);
  assert.equal(istWinterTakt(WINTER_AB - 1), false);
  assert.equal(istWinterTakt(WINTER_AB), true);
  assert.equal(istWinterTakt(FRUEHLING_AB - 1), true);
  assert.equal(istWinterTakt(FRUEHLING_AB), false);
  assert.equal(istWinterTakt(WINTER_AB + 4 * JZ), true, 'auch im zweiten Jahr');
  assert.equal(zeitInfo({ zeit: { takt: WINTER_AB } }).jahreszeit, 3);
});

test('Marsch taktgenau: im Herbst los, ab dem ersten Wintertakt langsamer; im Winter los, ab Frühling wieder schnell', () => {
  /* ganz außerhalb des Winters: unverändert */
  assert.equal(landAnkunft(100, 2400), 2500);
  assert.equal(ankunftNach(HERBST_AB, 3600, 'land'), HERBST_AB + 3600);
  /* 300 Takte vor dem Winter los, 1200 Takte Weg: 300 normal, der Rest (900 Takte) mit 2/3 = 1350 Takte */
  const start = WINTER_AB - 300;
  assert.equal(landAnkunft(start, 1200), WINTER_AB + 1350);
  /* ganz im Winter: anderthalbmal so lang */
  assert.equal(landAnkunft(WINTER_AB + 10, 2400), WINTER_AB + 10 + 3600);
  /* im Winter los, 600 Takte vor dem Frühling: 600 Wintertakte schaffen 400 Takte Weg, der Rest 800 normal */
  assert.equal(landAnkunft(FRUEHLING_AB - 600, 1200), FRUEHLING_AB + 800);
  /* über einen ganzen Winter hinweg */
  assert.equal(landAnkunft(WINTER_AB - 100, JZ * 2 / 3 + 200), FRUEHLING_AB + 100);
  /* über See: kein Abschlag */
  assert.equal(ankunftNach(WINTER_AB + 5, 2400, 'see'), WINTER_AB + 5 + 2400);
  /* Anteil: am Winteranfang ist 300/1200 des Wegs geschafft, gleichmäßig weiter in Teilen */
  assert.equal(marschAnteil(start, WINTER_AB + 1350, WINTER_AB), 0.25);
  assert.equal(marschAnteil(start, WINTER_AB + 1350, WINTER_AB + 675), 0.625);
  assert.equal(marschAnteil(start, WINTER_AB + 1350, WINTER_AB + 1350), 1);
  assert.equal(marschAnteil(start, WINTER_AB + 1350, start), 0);
  /* Anzeige: halbe Tage, aufgerundet, mit Vermerk */
  assert.deepEqual(echteReise(WINTER_AB, 2), { tage: 3, winter: true });
  assert.deepEqual(echteReise(HERBST_AB, 2), { tage: 2, winter: false });
  assert.deepEqual(echteReise(WINTER_AB, 2, 'see'), { tage: 2, winter: false });
});

test('Feldzug im Herbst los, Ankunft taktgenau im Winter; Tafel und Planer zeigen die echte Reisezeit', () => {
  const tage = reisetage('etrusker');
  const start = WINTER_AB - Math.round(tage * T / 2);              // die Hälfte des Wegs liegt im Herbst
  const z = dorf(start);
  soldaten(z, 6);
  /* Tafel (weltInfo) und Planer (vorschauAngriff) zeigen die längere Zeit */
  const erwartet = landAnkunft(start, tage * T);
  const echt = Math.ceil((erwartet - start) / T * 2 - 1e-9) / 2;
  assert.ok(echt > tage);
  assert.equal(weltInfo(z).voelker.find(v => v.id === 'etrusker').reisetage, echt);
  const v = vorschauAngriff(z, 'etrusker', { wache: 6 });
  assert.equal(v.reisetage, echt);
  assert.equal(v.winterMarsch, true);
  assert.equal(schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 6 } }).ok, true);
  assert.equal(z.welt.feldzug.ankunft, erwartet);
  assert.equal(feldzugInfo(z).ankunftTakt, erwartet);
  /* Takt für Takt: genau einen Takt vorher noch unterwegs, dann da */
  for (let t = start + 1; t < erwartet; t += 97) bis(z, t);
  bis(z, erwartet - 1);
  assert.equal(z.welt.feldzug.phase, 'hin');
  bis(z, erwartet);
  assert.notEqual(z.welt.feldzug?.phase, 'hin', 'angekommen');
});

test('Speichern und Laden mitten im Winter-Marsch: gleiche Ankunft, gleiches Bild, gleiche Restzeit', () => {
  const tage = reisetage('etrusker');
  const start = WINTER_AB - 500;
  const z = dorf(start);
  soldaten(z, 6);
  schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 6 } });
  bis(z, WINTER_AB + 200);
  const vorher = feldzugInfo(z);
  const geladen = migriere(kopie(z));
  richteWeltEin(geladen);
  const nachher = feldzugInfo(geladen);
  assert.equal(nachher.ankunftTakt, vorher.ankunftTakt);
  assert.equal(nachher.restTakte, vorher.restTakte);
  assert.equal(nachher.anteil, vorher.anteil);
  assert.ok(vorher.anteil > 0 && vorher.anteil < 1);
  assert.equal(vorher.ankunftTakt, landAnkunft(start, tage * T));
  /* beide kommen im selben Takt an */
  for (const s of [z, geladen]) { bis(s, vorher.ankunftTakt - 1); assert.equal(s.welt.feldzug.phase, 'hin'); bis(s, vorher.ankunftTakt); assert.notEqual(s.welt.feldzug.phase, 'hin'); }
});

test('Heimweg im Winter ist langsamer und taktgenau; alter Feldzug ohne zurueckAb zeigt trotzdem ein Bild', () => {
  const z = dorf(WINTER_AB + 100);
  soldaten(z, 6);
  z.welt.voelker.etrusker.staerke = 1;
  schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 6 } });
  const f = z.welt.feldzug;
  const takt = f.ankunft;
  bis(z, takt);                                                 // niemand sieht zu: der Kampf läuft allein, dann heim
  const g = z.welt.feldzug;
  assert.equal(g.phase, 'zurueck');
  assert.equal(g.zurueckAb, takt);
  assert.equal(g.heimkehr, landAnkunft(takt, g.reisetage * T));
  assert.ok(g.heimkehr - takt > g.reisetage * T, 'im Winter länger');
  bis(z, takt + 300);
  const info = feldzugInfo(z);
  assert.ok(info.anteil > 0 && info.anteil < 1);
  delete g.zurueckAb;                                           // alter Stand ohne das Feld
  const alt = feldzugInfo(z);
  assert.ok(alt.anteil >= 0 && alt.anteil <= 1);
  bis(z, g.heimkehr - 1); assert.ok(z.welt.feldzug, 'noch unterwegs');
  bis(z, g.heimkehr); assert.equal(z.welt.feldzug, null, 'genau zur Heimkehr zurück');
});

/* ------------------------------------------------------------------ Zugefrorener Fluss */

test('Seeweg im Winter zu: Angriff, Späher, Handel, Geschenk, Bündnis sagen den Grund; im Frühling wieder offen', () => {
  const z = dorf(WINTER_AB + 300, { hafen: true });
  soldaten(z, 6);
  z.lager.wein = 50;
  const e = erreichbar(z, 'karthager');
  assert.equal(e.ok, false); assert.equal(e.grund, 'zugefroren');
  assert.equal(kannAngreifen(z, 'karthager', { wache: 6 }).grund, 'zugefroren');
  assert.equal(kannSpaehen(z, 'karthager').grund, 'zugefroren');
  assert.equal(handelInfo(z, 'karthager').grund, 'zugefroren');
  assert.equal(kaufe(z, 'karthager', 'oel', 1).grund, 'zugefroren');
  assert.equal(kannSchenken(z, 'karthager', 'wein', 5).grund, 'zugefroren');
  assert.equal(kannBuendnis(z, 'karthager').grund, 'zugefroren');
  assert.equal(schickeArmee(z, { ziel: 'karthager', trupps: { wache: 6 } }).ok, false);
  /* jede Absage hat ihren Satz */
  for (const k of ['grund.zugefroren', 'handel.grund.zugefroren', 'gunst.grund.zugefroren', 'buendnis.grund.zugefroren']) assert.equal(text(k), EIS);
  /* auf der Weltkarte bleibt das Volk bekannt, nur nicht erreichbar */
  const info = weltInfo(z).voelker.find(v => v.id === 'karthager');
  assert.equal(info.bekannt, true); assert.equal(info.angreifbar, false);
  /* ein Volk mit Landweg bleibt erreichbar – über Land */
  assert.equal(erreichbar(z, 'etrusker').weg, 'land');
  /* im Frühling wieder offen */
  z.zeit.takt = FRUEHLING_AB;
  assert.equal(erreichbar(z, 'karthager').weg, 'see');
  assert.equal(kannAngreifen(z, 'karthager', { wache: 6 }).ok, true);
  assert.equal(handelInfo(z, 'karthager').ok, true);
  /* und im Herbst davor auch */
  z.zeit.takt = WINTER_AB - 1;
  assert.equal(erreichbar(z, 'karthager').ok, true);
});

test('Wer schon auf See ist, kommt an: Armee im Herbst los, Ankunft im Winter wie geplant; Späher genauso', () => {
  const z = dorf(WINTER_AB - 200, { hafen: true });
  soldaten(z, 6);
  assert.equal(schickeArmee(z, { ziel: 'karthager', trupps: { wache: 6 } }).ok, true);
  const f = z.welt.feldzug;
  assert.equal(f.weg, 'see');
  assert.equal(f.ankunft, WINTER_AB - 200 + Math.round(seetage('karthager') * T), 'über See kein Winter-Abschlag');
  bis(z, f.ankunft - 1);
  assert.equal(f.phase, 'hin');
  bis(z, f.ankunft);
  assert.ok(istWinter(z));
  assert.notEqual(z.welt.feldzug.phase, 'hin', 'mitten im Winter angekommen');

  const s = dorf(WINTER_AB - 100, { hafen: true });
  assert.equal(schickeSpaeher(s, 'karthager').ok, true);
  const sp = spaeherInfo(s)[0];
  const ev = lausche(['spaeher-zurueck'], () => { for (let t = s.zeit.takt + 50; t <= sp.rueckkehrTakt; t += 50) bis(s, t); bis(s, sp.rueckkehrTakt); });
  assert.equal(ev.length, 1, 'der Späher kommt im Winter über See heim');
});

test('Späher über Land im Winter: Hin- und Rückweg taktgenau langsamer', () => {
  const z = dorf(WINTER_AB + 50);
  const p = kannSpaehen(z, 'etrusker');
  assert.equal(p.ok, true);
  const voll = Math.round(Math.max(WELT.spaeher.mindestTage, reisetage('etrusker') / WELT.spaeher.tempo) * T);
  const hin = landAnkunft(z.zeit.takt, voll);
  assert.equal(p.hinTakte, hin - z.zeit.takt);
  assert.equal(p.rueckkehrTakte, landAnkunft(hin, voll) - z.zeit.takt);
  assert.ok(p.hinTakte > voll);
});

test('Hafen im Winter: kein Fisch, der Grund steht dabei; im Frühling fängt er wieder', () => {
  const z = dorfA();
  z.forum.stufe = 4;
  const P = GEBAEUDE.hafen.festerPlatz;
  const g = besetze(z, erzeugeGebaeude(z, 'hafen', P.x, P.y, 'aktiv'));
  legeFesteStrasse(z);
  strasseZumLager(z, g);
  const rezept = GEBAEUDE.hafen.rezepte[0];
  z.zeit.takt = WINTER_AB + Math.round(T * 0.3);                 // Wintertag, mittags
  arbeite(z, rezept.takte * 3);
  assert.equal(menge(z, 'fisch'), 0);
  const b = betriebZustand(z, g);
  assert.equal(b.grund, 'zugefroren'); assert.equal(b.laeuft, false);
  assert.ok(hatText('betrieb.zugefroren') && hatText('rat.zugefroren'));
  z.zeit.takt = FRUEHLING_AB + Math.round(T * 0.3);
  arbeite(z, rezept.takte + 1);
  assert.equal(menge(z, 'fisch'), rezept.raus.fisch);
});

/* ------------------------------------------------------------------ Überfälle */

function feindlich(takt) {
  const z = neuerZustand();
  z.welt.saat = 9;
  z.forum.stufe = 3;
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.staerke = 40;
  Object.assign(z.lager, { holz: 300, stein: 300, bretter: 60, muenzen: 40, brot: 8 });
  z.zeit.takt = takt;
  return z;
}

test('Kein Überfall beginnt im Winter – davor und danach schon', () => {
  const z = feindlich(T + 100);
  for (let tag = 1; tag < 18; tag++) bis(z, tag * T + 100);       // wie im Spiel: die Welt läuft Tag für Tag
  const imWinter = lausche(['ueberfall-angekuendigt'], () => {
    for (let tag = 18; tag < 24; tag++) for (const u of [100, 900, 1700]) bis(z, tag * T + u);
  });
  assert.deepEqual(imWinter, []);
  assert.equal(z.welt.ueberfall ?? null, null);
  const fruehling = lausche(['ueberfall-angekuendigt'], () => {
    for (let tag = 24; tag < 42 && !z.welt.ueberfall; tag++) bis(z, tag * T + 100);
  });
  assert.equal(fruehling.length, 1, 'vor dem nächsten Winter kommt er wieder');
});

test('Ein angekündigter Überfall kommt auch im Winter an', () => {
  const z = feindlich(WINTER_AB - 100);
  z.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: WINTER_AB + 500, staerke: 10, erster: false };
  const ev = lausche(['ueberfall-angekommen'], () => { bis(z, WINTER_AB + 100); bis(z, WINTER_AB + 500); });
  assert.equal(ev.length, 1);
});

test('Der erste, geführte Überfall bleibt: angekündigt im Herbst, er kommt am ersten Wintertag', () => {
  const z = neuerZustand();
  z.welt.saat = 1;
  z.forum.stufe = 3;
  Object.assign(z.lager, { holz: 200, stein: 120, brot: 8, bretter: 60, muenzen: 40 });
  const ankunft = z.welt.erster.ankunft;
  assert.ok(istWinterTakt(ankunft));
  assert.ok(!istWinterTakt(ankunft - WELT.ueberfall.vorwarnung), 'Ankündigung im Herbst');
  const ev = lausche(['ueberfall-angekuendigt', 'ueberfall-angekommen'], () => {
    bis(z, ankunft - WELT.ueberfall.vorwarnung);
    bis(z, ankunft);
  });
  assert.deepEqual(ev.map(e => e.name), ['ueberfall-angekuendigt', 'ueberfall-angekommen']);
  assert.equal(z.welt.erster.stand, 'vorbei');
});

/* ------------------------------------------------------------------ Erntefest */

function festDorf(takt = HERBST_AB + 600, stufe = 3) {        // ab Forum 3 (Wein, KONZEPT 15.1)
  const z = neuerZustand();
  z.forum.stufe = stufe;
  z.zeit.takt = takt;
  Object.assign(z.lager, { brot: 200, wein: 100 });
  return z;
}

test('Erntefest: Preis steigt mit dem Dorf, Brot und Wein, aufgerundet', () => {
  const z = festDorf();
  const n = z.einwohner.length;
  assert.deepEqual(festPreis(z), { brot: Math.ceil(R.fest.brotGrund + n * R.fest.brotJeEinwohner), wein: Math.ceil(n * R.fest.weinJeEinwohner) });
  const vorher = festPreis(z);
  for (let i = 0; i < 20; i++) erzeugeEinwohner(z, 800, 800);
  const nachher = festPreis(z);
  assert.ok(nachher.brot > vorher.brot && nachher.wein > vorher.wein);
  /* Beispiele aus daten/jahreszeiten.js */
  const b = festDorf(); b.einwohner.length = 0;
  for (let i = 0; i < 25; i++) erzeugeEinwohner(b, 800, 800);
  assert.deepEqual(festPreis(b), { brot: 35, wein: 13 });
});

test('Erntefest: ab Forum 3 (mit dem Wein), nur im Herbst, einmal je Jahr, nur wenn Brot und Wein reichen – jede Absage mit Satz', () => {
  const f1 = festDorf(HERBST_AB + 600, 2);
  assert.equal(kannFeiern(f1).grund, 'forum-stufe');
  assert.equal(kannFeiern(f1).abForum, 3);
  for (const takt of [600, JZ + 600, WINTER_AB + 600]) assert.equal(kannFeiern(festDorf(takt)).grund, 'kein-herbst', 'Takt ' + takt);
  const arm = festDorf(); arm.lager.wein = 1;
  const p = kannFeiern(arm);
  assert.equal(p.grund, 'zu-teuer');
  assert.equal(p.fehlt.wein, festPreis(arm).wein - 1);
  assert.equal(p.fehlt.brot, undefined);
  for (const g of ['kein-herbst', 'schon-gefeiert']) assert.ok(hatText('grund.' + g), g);
  /* feiern */
  const z = festDorf();
  const preis = festPreis(z), brot = menge(z, 'brot'), wein = menge(z, 'wein');
  const ev = lausche(['erntefest'], () => assert.equal(feiere(z).ok, true));
  assert.deepEqual(ev.map(e => e.daten), [{ jahr: 1 }]);
  assert.equal(menge(z, 'brot'), brot - preis.brot);
  assert.equal(menge(z, 'wein'), wein - preis.wein);
  /* nochmal im selben Herbst: nein, nichts genommen */
  assert.equal(kannFeiern(z).grund, 'schon-gefeiert');
  assert.equal(feiere(z).ok, false);
  assert.equal(menge(z, 'brot'), brot - preis.brot);
  /* im Herbst des nächsten Jahres wieder */
  z.zeit.takt += 4 * JZ;
  assert.equal(kannFeiern(z).ok, true);
  assert.deepEqual(lausche(['erntefest'], () => feiere(z)).map(e => e.daten), [{ jahr: 2 }]);
});

test('Erntefest: +15 Zufriedenheit für genau drei Tage, mit Grund im Volk-Fenster; Tische und Feiernde am Forum', () => {
  const z = festDorf();
  const ohne = zufriedenheitInfo(z).soll?.wert ?? null;
  assert.equal(festLaeuft(z), false);
  feiere(z);
  assert.equal(festLaeuft(z), true);
  assert.equal(festBonus(z), R.fest.zufriedenheit);
  assert.equal(R.fest.zufriedenheit, 15); assert.equal(R.fest.tage, 3);
  const info = zufriedenheitInfo(z);
  assert.ok(info.gruende.some(g => g.code === 'erntefest' && g.gut && g.werte.punkte === 15));
  if (ohne != null) assert.equal(info.soll.wert, Math.min(100, ohne + 15));
  assert.equal(festInfo(z).restTakte, 3 * T);
  assert.ok(festPlaetze(z).length >= 1 && festPlaetze(z).length <= R.fest.tische, 'Platz für Tische');
  z.zeit.takt += 3 * T - 1;
  assert.equal(festLaeuft(z), true);
  z.zeit.takt += 1;
  assert.equal(festLaeuft(z), false);
  assert.equal(festBonus(z), 0);
  assert.ok(!zufriedenheitInfo(z).gruende.some(g => g.code === 'erntefest'));
});

/* ------------------------------------------------------------------ Alte Spielstände */

test('Alter Spielstand ohne die neuen Felder lädt – auch mit laufendem Feldzug (ohne zurueckAb) und Späher', () => {
  const z = dorf(WINTER_AB - 300);
  soldaten(z, 6);
  schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 6 } });
  schickeSpaeher(z, 'roemer');
  const alt = kopie(z);
  delete alt.erntefest;
  delete alt.welt.feldzug.zurueckAb;
  /* so sah ein Feldzug aus imperium-11 aus: Ankunft fest, ohne Winter gerechnet */
  alt.welt.feldzug.ankunft = alt.welt.feldzug.start + reisetage('etrusker') * T;
  const g = migriere(alt);
  richteWeltEin(g);
  assert.equal(g.erntefest, undefined, 'nicht vorab angelegt');
  const f = feldzugInfo(g);
  assert.equal(f.ankunftTakt, alt.welt.feldzug.ankunft, 'gespeicherte Ankunft gilt');
  assert.ok(f.anteil >= 0 && f.anteil <= 1);
  assert.equal(festInfo(g).jahr, 0);
  assert.equal(festLaeuft(g), false);
  assert.ok(Number.isFinite(zufriedenheitInfo(g).wert));
  /* der Feldzug kommt zur gespeicherten Zeit an */
  bis(g, f.ankunftTakt - 1); assert.equal(g.welt.feldzug.phase, 'hin');
  bis(g, f.ankunftTakt); assert.notEqual(g.welt.feldzug.phase, 'hin');
  /* Fest-Zustand wird erst beim Feiern angelegt und repariert */
  g.erntefest = 'kaputt';
  assert.deepEqual(festStand(g), { jahr: 0, bis: 0, zahl: 0 });
});

/* ------------------------------------------------------------------ Texte, Hinweise, Dateien */

test('Texte: alle Schlüssel da, Absagen ein Satz, Hinweise höchstens drei Blasen, neue Dateien in sw.js', () => {
  for (const k in TEXTE_JAHRESZEITEN) assert.equal(text(k), TEXTE_JAHRESZEITEN[k], k + ' wird nicht überschrieben');
  for (let j = 0; j < 4; j++) { assert.ok(hatText('jz.wort-' + j)); assert.ok(hatText('jz.satz-' + j)); assert.ok(text('jz.wort-' + j).length <= 6); }
  const ids = HINWEISE.map(h => h.id);
  assert.ok(ids.includes('winter') && ids.includes('erntefest'));
  const w = festDorf(WINTER_AB + 600, 4);
  legeHafen(w); soldaten(w, 1);
  const hw = HINWEISE.find(h => h.id === 'winter');
  assert.equal(hw.wann(w, {}), true);
  assert.ok(hw.zeilen(w, {}).length <= 3);
  assert.equal(hw.wann(festDorf(HERBST_AB + 600, 4), {}), false);
  const he = HINWEISE.find(h => h.id === 'erntefest');
  assert.equal(he.wann(festDorf(), {}), true);
  assert.equal(he.wann(festDorf(HERBST_AB + 600, 2), {}), false, 'erst ab Forum 3');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const d of ['src/daten/jahreszeiten.js', 'src/welt/winter.js', 'src/dorf/erntefest.js', 'src/grafik/erntefest.js', 'src/ui/jahreszeiten.css', 'src/texte/jahreszeiten.js'])
    assert.ok(sw.includes("'" + d + "'"), d);
});
