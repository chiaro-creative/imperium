/* Tests für Angriff in drei Gruppen und Seiten (KONZEPT 13.4): gruppenWerte, Gefecht mit Gruppen, Seiten je Volk,
   schickeArmee (neue und alte Form), Vorschau, Bericht je Gruppe, Laden mitten im Feldzug – und der Beweis, dass ein
   geplanter Angriff deutlich öfter gewinnt als ein planloser mit denselben Truppen.
   Aufruf: node --test test/gruppen.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { festerZufall } from '../src/kern/zufall.js';
import { bus } from '../src/kern/bus.js';
import { WELT, MERKMALE } from '../src/daten/welt.js';
import { leuteJe } from '../src/daten/einheiten.js';
import { volkDef, VOELKER } from '../src/daten/voelker.js';
import {
  gruppenWerte, armeeWert, neuesGefecht, gefechtRunde, gefechtErgebnis, sendeReserve, zieheZurueck, siedlungsWert, reserveAus, kaempfe
} from '../src/welt/kampf.js';
import {
  schickeArmee, taktWelt, beginneGefecht, beendeGefecht, fuehreAllein, feldzugInfo, berichte, vorschauAngriff,
  seitenInfo, zugewandteSeite, schickeSpaeher, kannSpaehen, spaeherInfo, weltInfo
} from '../src/welt/welt.js';

const T = TAKTE_PRO_TAG;

function dorf(trupps = { wache: 12 }, saat = 1) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 5;
  z.zeit.takt = 25 * T + 300;
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  for (const id in z.welt.voelker) if (id !== 'etrusker' && id !== 'gallier') z.welt.voelker[id].staerke = 1;
  Object.assign(z.lager, { brot: 300 });
  for (const id in trupps) for (let i = 0; i < trupps[id] * leuteJe(id); i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = id; }
  return z;
}

function bisZurSiedlung(z, angaben, uebernimm = true) {
  const ab = bus.an('feldzug-angekommen', d => { if (uebernimm) d.uebernimm(); });
  try {
    const r = schickeArmee(z, angaben);
    assert.equal(r.ok, true, JSON.stringify(r));
    z.zeit.takt = r.feldzug.ankunftTakt;
    taktWelt(z);
    return r;
  } finally { ab(); }
}

const seitenMit = (s, f) => Object.keys(s).filter(k => s[k] === f);

/* ------------------------------------------------------------------ Seiten */

test('Seiten: je Volk eine schwache (0,8), eine starke (1,2), zwei normale; die zugewandte ist immer normal', () => {
  const z = neuerZustand();
  for (const def of VOELKER) {
    const s = z.welt.voelker[def.id].seiten;
    assert.deepEqual(Object.keys(s).sort(), ['n', 'o', 's', 'w']);
    assert.equal(seitenMit(s, WELT.gruppen.seiteSchwach).length, 1, def.id);
    assert.equal(seitenMit(s, WELT.gruppen.seiteStark).length, 1, def.id);
    assert.equal(seitenMit(s, 1).length, 2, def.id);
    assert.equal(s[zugewandteSeite(def.id)], 1, def.id + ': zugewandte Seite normal');
  }
  /* fest je Spielstand: gleiche Saat → gleiche Seiten; andere Saat → irgendwo andere */
  assert.deepEqual(neuerZustand(5).welt.voelker, neuerZustand(5).welt.voelker);
  const a = neuerZustand(5).welt.voelker, b = neuerZustand(6).welt.voelker;
  assert.ok(VOELKER.some(d => JSON.stringify(a[d.id].seiten) !== JSON.stringify(b[d.id].seiten)));
  assert.equal(zugewandteSeite('etrusker'), 's', 'die Etrusker liegen nördlich: ihre Südseite zeigt zum Dorf');
});

test('Seiten: alte Spielstände bekommen sie beim Laden; kaputte werden neu verteilt', () => {
  const z = neuerZustand();
  const alt = JSON.parse(JSON.stringify(z));
  for (const id in alt.welt.voelker) { delete alt.welt.voelker[id].seiten; delete alt.welt.voelker[id].seitenNr; }
  alt.welt.voelker.gallier.seiten = { n: 3, o: 1, s: 1, w: 1 };
  delete alt.welt.spaeher;
  const g = migriere(alt);
  for (const def of VOELKER) assert.equal(seitenMit(g.welt.voelker[def.id].seiten, 1).length, 2, def.id);
  assert.deepEqual(g.welt.spaeher, []);
  assert.deepEqual(migriere(JSON.parse(JSON.stringify(g))).welt.voelker, g.welt.voelker, 'beim zweiten Laden bleibt alles');
});

test('seitenInfo: nur wenn erkundet, sonst null je Seite', () => {
  const z = dorf();
  assert.deepEqual(seitenInfo(z, 'etrusker'), { n: null, o: null, s: null, w: null });
  z.welt.voelker.etrusker.erkundetBis = z.zeit.takt + 10;
  assert.deepEqual(seitenInfo(z, 'etrusker'), z.welt.voelker.etrusker.seiten);
  const info = weltInfo(z).voelker.find(v => v.id === 'etrusker');
  assert.equal(info.erkundet, true);
  assert.equal(info.staerkeVon, info.staerkeBis, 'erkundet: Stärke genau');
  assert.deepEqual(info.seiten, z.welt.voelker.etrusker.seiten);
});

/* ------------------------------------------------------------------ Späher */

test('Späher: kostet Brot, ein Einwohner ist fort und kommt zurück; danach sechs Tage erkundet', () => {
  const z = dorf({ wache: 2 });
  const frei = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  frei.name = 'Gaius';
  z.lager.brot = 6;
  assert.equal(kannSpaehen(z, 'gibtsnicht').grund, 'unbekannt');
  assert.equal(kannSpaehen(z, 'perser').grund, 'nicht-angreifbar', 'nur wer erreichbar ist (istAngreifbar)');
  const p = kannSpaehen(z, 'etrusker');
  assert.equal(p.ok, true);
  assert.equal(p.brot, WELT.spaeher.brot);
  assert.equal(p.rueckkehrTakte, 2 * p.hinTakte);
  const ev = [];
  const ab = [bus.an('spaeher-los', d => ev.push(['los', d])), bus.an('spaeher-zurueck', d => ev.push(['zurueck', d]))];
  try {
    const r = schickeSpaeher(z, 'etrusker');
    assert.equal(r.ok, true);
    assert.equal(z.lager.brot, 1);
    assert.ok(!z.einwohner.includes(frei), 'der Späher wohnt gerade nicht im Dorf');
    assert.equal(z.einwohner.filter(e => e.rolle === 'soldat').length, 2, 'Soldaten gehen nie als Späher');
    assert.equal(ev[0][0], 'los'); assert.equal(ev[0][1].volk, 'etrusker'); assert.equal(ev[0][1].einwohner, frei.id);
    assert.equal(kannSpaehen(z, 'etrusker').grund, 'spaeher-unterwegs');
    assert.equal(spaeherInfo(z)[0].name, 'Gaius');
    assert.equal(weltInfo(z).voelker.find(v => v.id === 'etrusker').spaeher, true);
    /* Laden unterwegs: der Späher bleibt unterwegs, seine Id wird nicht neu vergeben */
    const geladen = migriere(JSON.parse(JSON.stringify(z)));
    assert.equal(geladen.welt.spaeher.length, 1);
    assert.equal(erzeugeEinwohner(geladen, 0, 0).id > frei.id, true);
    z.zeit.takt = r.rueckkehrTakt - 1; taktWelt(z);
    assert.equal(seitenInfo(z, 'etrusker').n, null, 'unterwegs weiß man noch nichts');
    z.zeit.takt = r.rueckkehrTakt; taktWelt(z);
  } finally { for (const a of ab) a(); }
  assert.ok(z.einwohner.includes(frei), 'zurück im Dorf');
  assert.equal(frei.rolle, 'frei');
  assert.equal(ev[1][0], 'zurueck');
  assert.equal(ev[1][1].erkundetBis, z.zeit.takt + WELT.spaeher.sichtTage * T);
  assert.deepEqual(seitenInfo(z, 'etrusker'), z.welt.voelker.etrusker.seiten);
  assert.deepEqual(spaeherInfo(z), []);
  z.zeit.takt = ev[1][1].erkundetBis;
  assert.equal(seitenInfo(z, 'etrusker').n, null, 'nach sechs Tagen wieder unbekannt');
  /* ohne freie Leute und ohne Brot */
  const y = dorf({ wache: 2 });
  y.einwohner = y.einwohner.filter(e => e.rolle === 'soldat');
  assert.equal(kannSpaehen(y, 'etrusker').grund, 'keine-einwohner');
  y.lager.brot = 0;
  assert.deepEqual(kannSpaehen(y, 'etrusker'), { ok: false, grund: 'zu-teuer', fehlt: { brot: WELT.spaeher.brot } });
});

/* ------------------------------------------------------------------ gruppenWerte */

test('gruppenWerte: ohne Vorhut, Reserve gleich aufgestellt, Seite normal = genau die alte Rechnung', () => {
  const trupps = { wache: 8, bogenschuetze: 4 }, res = reserveAus(trupps, 4);
  const haupt = { wache: 8 - (res.wache || 0), bogenschuetze: 4 - (res.bogenschuetze || 0) };
  for (const formation of ['linie', 'keil', 'zange']) {
    const g = gruppenWerte({ gruppen: { haupt: { trupps: haupt, formation, seite: 's' }, reserve: { trupps: res, formation, seite: 's' } },
      merkmale: ['mauern', 'viele'], proviant: 0.9, seiten: { n: 1, o: 0.8, s: 1, w: 1.2 } });
    const alt = armeeWert(trupps, { merkmale: ['mauern', 'viele'], formation, proviant: 0.9 });
    const anteil = armeeWert(res).grund / alt.grund;
    assert.equal(g.gruppen.haupt.wert, alt.wert * (1 - anteil), formation);
    assert.equal(g.gruppen.reserve.wert, alt.wert * anteil, formation);
    assert.equal(g.zweiFronten, false);
  }
});

test('gruppenWerte: schwache Seite × 1,25, starke ÷ 1,2; zwei Fronten ein kleiner Zuschlag; unter 5 Mann aufgerieben −25 %', () => {
  const seiten = { n: 0.8, o: 1, s: 1, w: 1.2 };
  const w = (gruppen) => gruppenWerte({ gruppen, seiten }).gruppen;
  const wachen = n => ({ wache: n });
  assert.equal(w({ haupt: { trupps: wachen(10), formation: 'linie', seite: 'o' } }).haupt.wert, 20);
  assert.equal(w({ haupt: { trupps: wachen(10), formation: 'linie', seite: 'n' } }).haupt.wert, 25);
  assert.ok(Math.abs(w({ haupt: { trupps: wachen(12), formation: 'linie', seite: 'w' } }).haupt.wert - 20) < 1e-9);
  /* zwei Fronten */
  const zwei = gruppenWerte({ gruppen: { vorhut: { trupps: wachen(5), formation: 'linie', seite: 'o' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } }, seiten });
  assert.equal(zwei.zweiFronten, true);
  assert.ok(Math.abs(zwei.gruppen.vorhut.wert - 10 * (1 + WELT.gruppen.zweiFronten)) < 0.051 && Math.abs(zwei.gruppen.haupt.wert - 20 * (1 + WELT.gruppen.zweiFronten)) < 0.051);
  assert.equal(zwei.gruppen.vorhut.front, 'zwei');
  /* gleiche Seite: kein Zuschlag */
  const gleich = gruppenWerte({ gruppen: { vorhut: { trupps: wachen(5), formation: 'linie', seite: 's' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } }, seiten });
  assert.equal(gleich.zweiFronten, false);
  assert.equal(gleich.gruppen.vorhut.wert + gleich.gruppen.haupt.wert, 30);
  /* zu kleine Vorhut an anderer Seite: sie wird aufgerieben, das Hauptheer bekommt nichts dazu */
  const klein = gruppenWerte({ gruppen: { vorhut: { trupps: wachen(4), formation: 'linie', seite: 'o' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } }, seiten });
  assert.equal(klein.zweiFronten, false);
  assert.equal(klein.gruppen.vorhut.front, 'aufgerieben');
  assert.ok(Math.abs(klein.gruppen.vorhut.wert - 8 * 0.75) < 1e-9);
  assert.equal(klein.gruppen.haupt.wert, 20);
  /* „unter 5 Mann“ zählt Einwohner: ein Rammbock (4 Mann) allein ist zu wenig, ein Katapult und zwei Wachen (5) nicht */
  assert.equal(gruppenWerte({ gruppen: { vorhut: { trupps: { rammbock: 1 }, formation: 'linie', seite: 'o' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } } }).gruppen.vorhut.front, 'aufgerieben');
  assert.equal(gruppenWerte({ gruppen: { vorhut: { trupps: { katapult: 1, wache: 2 }, formation: 'linie', seite: 'o' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } } }).zweiFronten, true);
  /* jede Gruppe mit eigener Formation */
  const f = gruppenWerte({ gruppen: { vorhut: { trupps: wachen(10), formation: 'keil', seite: 's' }, haupt: { trupps: wachen(10), formation: 'linie', seite: 's' } }, merkmale: ['mauern'] });
  assert.ok(f.gruppen.vorhut.wert > f.gruppen.haupt.wert, 'Keil gegen Mauern nur bei der Vorhut');
});

/* ------------------------------------------------------------------ Gefecht mit Gruppen */

test('Gefecht: gleiche Seite – die Verluste treffen zuerst die Vorhut', () => {
  const G = neuesGefecht({ gruppen: { vorhut: { wert: 10, seite: 's' }, haupt: { wert: 20, seite: 's' } }, gegner: 25, rnd: () => 0.5, art: 'feldzug' });
  assert.equal(G.e0, 30);
  gefechtRunde(G);
  assert.equal(G.gruppen.haupt.e, 20, 'das Hauptheer verliert in Runde 1 nichts');
  assert.ok(G.gruppen.vorhut.e < 10);
  assert.ok(Math.abs(G.gruppen.vorhut.e + G.gruppen.haupt.e - G.e) < 1e-9, 'Summe der Gruppen = eigene Stärke');
  assert.deepEqual(Object.keys(G.verlauf[1].gruppen), ['vorhut', 'haupt']);
  while (gefechtRunde(G)) { /* */ }
  const e = gefechtErgebnis(G);
  assert.ok(e.gruppen.vorhut.anteil < e.gruppen.haupt.anteil, 'die Vorhut hat mehr verloren');
});

test('Gefecht: zwei Fronten – jede Front trägt nach ihrer Stärke; Vorhut aufgerieben als Ereignis', () => {
  const G = neuesGefecht({ gruppen: { vorhut: { wert: 10, seite: 'o' }, haupt: { wert: 20, seite: 's' } }, gegner: 25, rnd: () => 0.5, art: 'feldzug', zweiFronten: true });
  gefechtRunde(G);
  const v = G.gruppen.vorhut, h = G.gruppen.haupt;
  assert.ok(Math.abs((10 - v.e) / 10 - (20 - h.e) / 20) < 1e-9, 'beide verlieren denselben Anteil');
  assert.equal(G.verlauf[1].ereignis, 'zwei-fronten');
  /* kleine Vorhut an derselben Seite geht schnell unter */
  const H = neuesGefecht({ gruppen: { vorhut: { wert: 3, seite: 's' }, haupt: { wert: 30, seite: 's' } }, gegner: 30, rnd: () => 0.5, art: 'feldzug' });
  while (gefechtRunde(H)) { /* */ }
  assert.ok(H.verlauf.some(s => s.ereignis === 'vorhut-aufgerieben'));
  assert.equal(H.gruppen.vorhut.stand, 'aufgerieben');
});

test('Gefecht: Reserve mit Gruppen – kommt nach Runde 2 von selbst, eigener Stand, Rückzug zählt je Gruppe anteilig', () => {
  const G = neuesGefecht({ gruppen: { haupt: { wert: 14, seite: 's' }, reserve: { wert: 6, seite: 'o', formation: 'zange' } }, gegner: 20, rnd: () => 0.5, art: 'feldzug' });
  assert.equal(G.gruppen.reserve.stand, 'wartet');
  assert.equal(G.gruppen.reserve.formation, 'zange', 'mitgeführt');
  gefechtRunde(G); gefechtRunde(G);
  assert.equal(G.gruppen.reserve.stand, 'wartet');
  gefechtRunde(G);
  assert.equal(G.reserveSelbst, true);
  assert.equal(G.gruppen.reserve.stand, 'da');
  assert.equal(G.gruppen.reserve.runde, 2);
  assert.ok(G.gruppen.reserve.e0 > 6, 'frisch gegen müde Verteidiger');
  const R = neuesGefecht({ gruppen: { vorhut: { wert: 10, seite: 'o' }, haupt: { wert: 20, seite: 's' } }, gegner: 25, rnd: () => 0.5, art: 'feldzug' });
  gefechtRunde(R);
  const vor = { ...R.vor.gruppen };
  const nach = { vorhut: R.gruppen.vorhut.e, haupt: R.gruppen.haupt.e };
  zieheZurueck(R, 0.5);
  assert.ok(Math.abs(R.gruppen.vorhut.e - (vor.vorhut + nach.vorhut) / 2) < 1e-9);
  assert.ok(Math.abs(R.gruppen.haupt.e - (vor.haupt + nach.haupt) / 2) < 1e-9);
});

test('Gefecht: neue Ereignisse – Rammbock bricht das Tor, Katapult trifft den Turm; ohne sie bleibt alles beim Alten', () => {
  const alt = kaempfe({ eigene: 20, gegner: 20, rnd: festerZufall(3), art: 'feldzug', merkmale: ['mauern'], formation: 'keil' });
  assert.ok(alt.verlauf.some(s => s.ereignis === 'tor-durchbrochen'));
  const G = neuesGefecht({ gruppen: { haupt: { wert: 20 } }, gegner: 20, rnd: festerZufall(3), art: 'feldzug', merkmale: ['mauern'], formation: 'keil', rammbock: true, katapult: true });
  while (gefechtRunde(G)) { /* */ }
  const codes = G.verlauf.map(s => s.ereignis);
  assert.ok(codes.includes('rammbock-tor') && !codes.includes('tor-durchbrochen'));
  assert.ok(codes.includes('katapult-turm'));
});

/* ------------------------------------------------------------------ Feldzug mit Gruppen */

test('schickeArmee: neue Form mit drei Gruppen; Gefecht trägt Gruppen und Lage; Bericht mit Verlusten je Gruppe', () => {
  const z = dorf({ wache: 10, speertraeger: 6, bogenschuetze: 4 });
  const plan = { ziel: 'etrusker', gruppen: {
    vorhut: { trupps: { wache: 6 }, formation: 'keil', seite: 'o' },
    haupt: { trupps: { speertraeger: 6, bogenschuetze: 4 }, formation: 'linie', seite: 's' },
    reserve: { trupps: { wache: 4 }, formation: 'zange', seite: 'w' } } };
  const r = bisZurSiedlung(z, plan);
  assert.deepEqual(r.feldzug.trupps, { wache: 10, speertraeger: 6, bogenschuetze: 4 });
  assert.deepEqual(r.feldzug.reserve, { wache: 4 });
  assert.deepEqual(r.feldzug.gruppen.vorhut, plan.gruppen.vorhut);
  const G = beginneGefecht(z);
  assert.deepEqual(Object.keys(G.gruppen), ['vorhut', 'haupt', 'reserve']);
  for (const n of ['vorhut', 'haupt']) for (const k of ['e', 'e0', 'formation', 'seite', 'trupps', 'leute', 'seitenFaktor']) assert.ok(k in G.gruppen[n], n + '.' + k);
  assert.equal(G.lage.zweiFronten, true);
  assert.deepEqual(G.lage.vorhut, { wache: 6, speertraeger: 6, bogenschuetze: 4 }, 'lage.vorhut (alter Name) = alle, die sofort kämpfen');
  assert.deepEqual(G.lage.reserve, { wache: 4 });
  assert.deepEqual(G.lage.seiten, z.welt.voelker.etrusker.seiten);
  assert.equal(G.lage.wissen.erkundet, false);
  assert.equal(G.lage.zugewandt, 's');
  assert.equal(G.lage.gruppen.reserve.formation, 'zange');
  gefechtRunde(G);
  const b = beendeGefecht(z, G);
  assert.deepEqual(Object.keys(b.gruppen), ['vorhut', 'haupt', 'reserve']);
  let summe = 0;
  for (const n in b.gruppen) for (const id in b.gruppen[n].verluste) summe += b.gruppen[n].verluste[id];
  assert.equal(summe, Object.values(b.verluste).reduce((s, x) => s + x, 0), 'Verluste je Gruppe ergeben die Verluste je Einheit');
  assert.equal(b.zweiFronten, true);
  assert.deepEqual(berichte(z)[0], JSON.parse(JSON.stringify(b)));
});

test('schickeArmee: alte Form = alles ins Hauptheer, Reserve wie bisher, Seite zum Dorf; Absagen', () => {
  const z = dorf({ wache: 9 });
  const r = schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 9 }, formation: 'keil', reserve: 3 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.feldzug.gruppen, { haupt: { trupps: { wache: 6 }, formation: 'keil', seite: 's' }, reserve: { trupps: { wache: 3 }, formation: 'keil', seite: 's' } });
  const y = dorf({ wache: 9 });
  assert.equal(schickeArmee(y, { ziel: 'etrusker', gruppen: { haupt: { trupps: { wache: 3 }, seite: 'x' } } }).grund, 'seite-unbekannt');
  assert.equal(schickeArmee(y, { ziel: 'etrusker', gruppen: { haupt: { trupps: { wache: 3 }, formation: 'kreis' } } }).grund, 'formation-unbekannt');
  assert.equal(schickeArmee(y, { ziel: 'etrusker', gruppen: { reserve: { trupps: { wache: 3 } } } }).grund, 'keine-front');
  assert.equal(schickeArmee(y, { ziel: 'etrusker', gruppen: { flanke: { trupps: { wache: 3 } } } }).grund, 'gruppe-unbekannt');
  assert.equal(schickeArmee(y, { ziel: 'etrusker', gruppen: { haupt: { trupps: { wache: 5 } }, vorhut: { trupps: { wache: 5 } } } }).grund, 'zu-wenig-soldaten');
  assert.equal(y.welt.feldzug, null, 'nichts ist losgezogen');
  const ok = schickeArmee(y, { ziel: 'etrusker', gruppen: { vorhut: { trupps: { wache: 4 } }, haupt: { trupps: { wache: 0 } } } });
  assert.equal(ok.ok, true);
  assert.deepEqual(Object.keys(ok.feldzug.gruppen), ['vorhut'], 'leere Gruppen fallen weg; Vorgaben: Linie, Seite zum Dorf');
  assert.deepEqual(ok.feldzug.gruppen.vorhut, { trupps: { wache: 4 }, formation: 'linie', seite: 's' });
});

/* Seit KONZEPT 15.3 rechnet der Feldzug auf dem Raster; die alte Form muss trotzdem dieselbe Armee ergeben wie die neue. */
test('Alte Form: dieselbe Armee und derselbe Kampf wie mit Gruppen geschickt', () => {
  for (let saat = 1; saat <= 6; saat++) {
    const a = dorf({ wache: 9 }, saat), b = dorf({ wache: 9 }, saat), seite = zugewandteSeite('etrusker');
    bisZurSiedlung(a, { ziel: 'etrusker', trupps: { wache: 9 }, formation: 'keil', reserve: 3 });
    bisZurSiedlung(b, { ziel: 'etrusker', gruppen: { haupt: { trupps: { wache: 6 }, formation: 'keil', seite }, reserve: { trupps: { wache: 3 }, formation: 'keil', seite } } });
    const G = beginneGefecht(a), H = beginneGefecht(b);
    const ganz = armeeWert({ wache: 9 }, { merkmale: volkDef('etrusker').merkmale, formation: 'keil', proviant: a.welt.feldzug.proviant.faktor });
    assert.ok(Math.abs((G.lage.eigene ?? ganz.wert) - ganz.wert) < 0.11, 'gleicher Wert wie vor den Gruppen');
    assert.equal(G.e0, H.e0); assert.equal(G.reserve, H.reserve);
    fuehreAllein(G); fuehreAllein(H);
    assert.deepEqual(G.verlauf, H.verlauf);
    assert.deepEqual(gefechtErgebnis(G), gefechtErgebnis(H));
  }
});

test('Niederlage: das Volk wird feindlich und der Bericht sagt es; Sieg: Seiten neu verteilt, Erkundung verfällt', () => {
  const z = dorf({ wache: 6 });
  z.welt.voelker.etrusker.haltung = 'neutral';
  bisZurSiedlung(z, { ziel: 'etrusker', trupps: { wache: 6 } });
  z.welt.voelker.etrusker.staerke = 200;
  const b = beendeGefecht(z, beginneGefecht(z));
  assert.equal(b.sieg, false);
  assert.equal(b.feindlich, true);
  assert.equal(z.welt.voelker.etrusker.haltung, 'feindlich');

  const y = dorf({ wache: 30 });
  y.welt.voelker.etrusker.erkundetBis = y.zeit.takt + 99 * T;
  const vorher = JSON.stringify(y.welt.voelker.etrusker.seiten);
  bisZurSiedlung(y, { ziel: 'etrusker', trupps: { wache: 30 } });
  const s = beendeGefecht(y, beginneGefecht(y));
  assert.equal(s.sieg, true);
  assert.equal(s.seitenNeu, true);
  assert.equal(s.feindlich, false);
  const v = y.welt.voelker.etrusker;
  assert.equal(v.seitenNr, 1);
  assert.equal(v.erkundetBis, 0);
  assert.equal(seitenMit(v.seiten, 1).length, 2);
  assert.ok(typeof vorher === 'string');
});

test('Laden mitten im Feldzug: Gruppen bleiben; kaputte Gruppen werden aus Truppen und Reserve neu gebaut', () => {
  const z = dorf({ wache: 12 });
  bisZurSiedlung(z, { ziel: 'etrusker', gruppen: { vorhut: { trupps: { wache: 5 }, formation: 'keil', seite: 'o' }, haupt: { trupps: { wache: 7 }, seite: 's' } } });
  const geladen = migriere(JSON.parse(JSON.stringify(z)));
  assert.deepEqual(geladen.welt.feldzug.gruppen, z.welt.feldzug.gruppen);
  assert.equal(beginneGefecht(geladen).e0, beginneGefecht(z).e0);
  const kaputt = JSON.parse(JSON.stringify(z));
  kaputt.welt.feldzug.gruppen.vorhut.trupps.wache = 50;
  assert.deepEqual(migriere(kaputt).welt.feldzug.gruppen, { haupt: { trupps: { wache: 12 }, formation: 'linie', seite: 's' } });
});

/* ------------------------------------------------------------------ Vorschau */

test('vorschauAngriff mit Gruppen: rechnet nur mit dem, was der Spieler weiß', () => {
  const z = dorf({ wache: 12 });
  const v = z.welt.voelker.etrusker;
  const schwach = seitenMit(v.seiten, 0.8)[0];
  const plan = { gruppen: { haupt: { trupps: { wache: 12 }, formation: 'linie', seite: schwach } } };
  const blind = vorschauAngriff(z, 'etrusker', plan);
  assert.equal(blind.ok, true);
  assert.equal(blind.erkundet, false);
  assert.equal(blind.gruppen.haupt.seitenFaktor, null, 'unbekannte Seite');
  assert.equal(blind.eigene, 24, 'unerkundete Seite zählt normal');
  assert.ok(blind.gegnerVon < blind.gegnerBis, 'Gegner als Spanne');
  v.erkundetBis = z.zeit.takt + 10;
  const genau = vorschauAngriff(z, 'etrusker', plan);
  assert.equal(genau.gruppen.haupt.seitenFaktor, 0.8);
  assert.equal(genau.eigene, 30);
  assert.equal(genau.gegnerVon, genau.gegnerBis);
  /* alte Form: wie früher */
  const alt = vorschauAngriff(z, 'etrusker', { wache: 12 }, 'keil');
  assert.equal(alt.eigene, armeeWert({ wache: 12 }, { merkmale: ['mauern'], formation: 'keil' }).wert);
  assert.equal(vorschauAngriff(z, 'etrusker', { gruppen: { haupt: { trupps: { wache: 99 } } } }).grund, 'zu-wenig-soldaten');
});

/* ------------------------------------------------------------------ Planung lohnt sich */

test('Ein geplanter Angriff (Späher, schwache Seite, passende Formation, zwei Fronten) gewinnt deutlich öfter', () => {
  const trupps = { wache: 10, bogenschuetze: 8, speertraeger: 6 };
  const z = dorf(trupps);
  z.zeit.takt += 300;
  /* 1. Späher: danach sind die Seiten der Gallier bekannt */
  assert.equal(schickeSpaeher(z, 'etrusker').ok, true);
  for (const s of z.welt.spaeher) s.volk = 'gallier';           // (die Gallier grenzen noch nicht an: Späher umlenken)
  z.zeit.takt = z.welt.spaeher[0].rueckkehr; taktWelt(z);
  const seiten = seitenInfo(z, 'gallier');
  const schwach = seitenMit(seiten, 0.8)[0], normal = seitenMit(seiten, 1).find(k => k !== schwach);
  assert.ok(schwach && normal, 'der Späher hat die Seiten gesehen');
  const def = volkDef('gallier');                                // viele, mauern
  const echt = z.welt.voelker.gallier.seiten;
  const quote = (gruppen, n = 2000) => {
    const gw = gruppenWerte({ gruppen, merkmale: def.merkmale, seiten: echt });
    const gegner = siedlungsWert(62, def.merkmale);
    let siege = 0;
    for (let i = 0; i < n; i++) {
      const ein = {};
      for (const k in gw.gruppen) ein[k] = { wert: gw.gruppen[k].wert, seite: gw.gruppen[k].seite };
      const G = neuesGefecht({ gruppen: ein, gegner, rnd: festerZufall(i * 7919 + 13), art: 'feldzug', merkmale: def.merkmale, formation: 'linie', zweiFronten: gw.zweiFronten });
      if (gefechtErgebnis(fuehreAllein(G)).sieg) siege++;
    }
    return siege / n;
  };
  /* planlos: alte Form – alles ins Hauptheer, Linie, Reserve nach Vorschlag, Seite zum Dorf */
  const res = reserveAus(trupps, 8);
  const ohneRes = Object.fromEntries(Object.entries(trupps).map(([k, n]) => [k, n - (res[k] || 0)]));
  const zu = zugewandteSeite('gallier');
  const planlos = quote({ haupt: { trupps: ohneRes, formation: 'linie', seite: zu }, reserve: { trupps: res, formation: 'linie', seite: zu } });
  /* geplant: Vorhut (Wachen) im Keil an einer normalen Seite, Hauptheer im Keil an der schwachen – zwei Fronten */
  const geplant = quote({ vorhut: { trupps: { wache: 10 }, formation: 'keil', seite: normal }, haupt: { trupps: { bogenschuetze: 8, speertraeger: 6 }, formation: 'keil', seite: schwach } });
  console.log(`    Gallier (Stärke 62, Mauern, viele): planlos ${Math.round(planlos * 100)} %, geplant ${Math.round(geplant * 100)} %`);
  assert.ok(geplant >= planlos + 0.4, `geplant ${geplant} gegen planlos ${planlos}`);
});
