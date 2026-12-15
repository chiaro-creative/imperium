/* Tests zu Diplomatie und Rivale (KONZEPT 14.1, 14.2):
   Gunst, Geschenke (Wert, „sucht“ doppelt, eines je Tag, höchstens +40, nie mehr genommen als nötig), Verfall, Frieden,
   Bündnis (Nachbarn, Schwelle, kein Zufall), Verbündete zählen wie Tributpflichtige, Rivale (Wahl nach Saat, nie
   Nachbar, Wachstum nach Plan, Meldungen, Drohung, Fall und Befreiung, Stillstand), alte Spielstände ohne die Felder.
   Aufruf: node --test test/diplomatie.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { pruefeStand } from '../src/kern/speicher.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { VOELKER, VOLK_IDS, SPIELER, volkDef, nachbarnVon } from '../src/daten/voelker.js';
import { WELT } from '../src/daten/welt.js';
import { WARENWERT } from '../src/daten/handel.js';
import { PAL } from '../src/grafik/palette.js';
import { DIPLOMATIE as D, RIVALE as R, ANFUEHRER } from '../src/daten/diplomatie.js';
import {
  taktWelt, eigenesGebiet, alleTributpflichtig, weltInfo, schickeArmee, beginneGefecht, beendeGefecht, fuehreAllein, richteWeltEin
} from '../src/welt/welt.js';
import { handelInfo } from '../src/welt/handel.js';
import {
  stand as diploStand, gunst, schwelle, preisJePunkt, stueckWert, kannSchenken, schenke, mengeFuer, kannBuendnis, bieteBuendnis,
  istVerbuendet, verbuendete, diplomatieInfo, geschenkListe, nachbarLage
} from '../src/welt/diplomatie.js';
import { stand as rivaleStand, waehleRivale, rivaleInfo, rivaleRuht, istRivale } from '../src/welt/rivale.js';
import { anfuehrerKarte, BILD_B, BILD_H } from '../src/grafik/anfuehrer.js';
import { text, hatText } from '../src/texte.js';

const T = TAKTE_PRO_TAG;

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/* Ein Dorf im zweiten Jahr, Forum 3, ohne Überfälle (alle Völker schwach, nichts im Lager außer Münzen) */
function dorf({ tag = 30, muenzen = 5000 } = {}) {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.zeit.takt = tag * T + 300;
  z.welt.tag = tag;
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.haltung = 'neutral';
  z.lager = { muenzen };
  return z;
}

/* Einen Tag weiter (nur die Welt) */
function tagWeiter(z, n = 1) { for (let i = 0; i < n; i++) { z.zeit.takt += T; taktWelt(z); } }

function tribut(z, ...ids) { for (const id of ids) { const v = z.welt.voelker[id]; v.haltung = 'tribut'; v.loyalitaet = 80; v.herr = null; } }

/* ------------------------------------------------------------------ Daten */

test('Daten: Rivale-Kandidaten sind groß und nie direkte Nachbarn des Dorfs; jeder hat einen Anführer mit Bild', () => {
  const nachbarn = nachbarnVon(SPIELER.id);
  assert.ok(nachbarn.length > 0);
  for (const id of R.kandidaten) {
    assert.ok(volkDef(id), id);
    assert.ok(!nachbarn.includes(id), id + ' grenzt nicht an das Dorf');
    assert.ok(volkDef(id).staerke >= 70, id + ' ist ein großes Volk');
    const a = ANFUEHRER[id];
    assert.ok(a && a.name && a.beiname, id + ': Anführer mit Namen');
    const karte = anfuehrerKarte(id);
    assert.equal(karte.length, BILD_H);
    for (const zeile of karte) {
      assert.equal(zeile.length, BILD_B, id + ': ' + zeile);
      for (const c of zeile) assert.ok(c === '.' || PAL[c], id + ': Farbe ' + c + ' in der Palette');
    }
    assert.ok(karte.join('').split('').filter(c => c !== '.').length > 120, id + ': das Bild ist gefüllt');
  }
  assert.equal(new Set(R.kandidaten.map(id => ANFUEHRER[id].name)).size, R.kandidaten.length, 'jeder Name einmal');
});

test('Rivale: nach Saat gewählt, fest, nie ein direkter Nachbar – über 500 Saaten, alle Kandidaten kommen vor', () => {
  const gesehen = new Set();
  for (let s = -250; s < 250; s++) {
    const id = waehleRivale(s * 7919 + 13);
    assert.ok(R.kandidaten.includes(id), String(id));
    assert.ok(!nachbarnVon(SPIELER.id).includes(id));
    assert.equal(waehleRivale(s * 7919 + 13), id, 'gleiche Saat, gleicher Rivale');
    gesehen.add(id);
  }
  assert.equal(gesehen.size, R.kandidaten.length);
  /* Ein Stand, in dem ein Nachbar als Rivale steht (von Hand verdorben), bekommt einen richtigen */
  const z = dorf();
  z.welt.rivale = { volk: 'roemer' };
  assert.ok(!nachbarnVon(SPIELER.id).includes(rivaleStand(z).volk));
  /* Die Wahl rührt den Zufall der Welt nicht an */
  const z2 = dorf(), saat = z2.welt.saat;
  rivaleStand(z2);
  assert.equal(z2.welt.saat, saat);
});

/* ------------------------------------------------------------------ Alte Spielstände */

test('Alter Spielstand (imperium-11) ohne Diplomatie und Rivale lädt, läuft weiter und bekommt beides', () => {
  const z = dorf({ tag: 40 });
  erzeugeGebaeude(z, 'marktplatz', 30, 30, 'aktiv');
  for (let i = 0; i < 6; i++) erzeugeEinwohner(z, 26 * 32, 30 * 32);
  delete z.welt.diplomatie; delete z.welt.rivale;
  delete z.statistik.diplomatie;
  const json = JSON.stringify(z);
  assert.ok(!json.includes('"diplomatie"') && !json.includes('"rivale"'));
  const geladen = pruefeStand(json);
  assert.ok(geladen, 'pruefeStand nimmt den Stand an');
  spuleVor(geladen, 3 * T);
  assert.ok(geladen.welt.diplomatie && geladen.welt.rivale, 'beim ersten Tag angelegt');
  assert.ok(R.kandidaten.includes(geladen.welt.rivale.volk));
  assert.equal(gunst(geladen, 'gallier'), 0);
  /* kaputte Felder werden still repariert */
  geladen.welt.diplomatie = { gunst: { gallier: 'viel', nirgendwo: 5, iberer: 250 }, geschenk: 7, verbuendet: { gallier: { tag: 1, nr: 0 } } };
  geladen.welt.rivale = { volk: rivaleStand(geladen).volk, reich: 'x', naechsteTat: null, besiegt: 'ja' };
  const d = diploStand(geladen);
  assert.deepEqual(d.gunst, { iberer: 100 });
  assert.deepEqual(d.geschenk, {});
  assert.deepEqual(d.verbuendet, {}, 'gallier zahlen keinen Tribut: kein Bündnis');
  const r = rivaleStand(geladen);
  assert.deepEqual(r.reich, []);
  assert.equal(r.naechsteTat, R.abTag);
  spuleVor(geladen, T);
  assert.deepEqual(JSON.parse(JSON.stringify(geladen.welt)), geladen.welt);
  assert.ok(migriere(JSON.parse(JSON.stringify(geladen))));
});

/* ------------------------------------------------------------------ Geschenke */

test('Geschenk: Münzen nach Stärke, gesuchte Waren doppelt, eines je Volk und Tag', () => {
  const z = dorf();
  tribut(z, 'etrusker');                                  // Gallier und Illyrer grenzen an die Etrusker: erreichbar
  const preis = preisJePunkt(z, 'gallier');
  assert.equal(preis, Math.max(D.preisMindest, z.welt.voelker.gallier.staerke * D.preisJeStaerke));
  const n = Math.ceil(10 * preis);
  const ev = lausche(['geschenk'], () => assert.equal(schenke(z, 'gallier', 'muenzen', n).ok, true));
  assert.equal(gunst(z, 'gallier'), 10);
  assert.equal(z.lager.muenzen, 5000 - n);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].daten.plus, 10);
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', n).grund, 'schon-heute');
  assert.equal(kannSchenken(z, 'illyrer', 'muenzen', n).ok, true, 'anderes Volk am selben Tag geht');
  /* Was sie suchen, zählt doppelt (Gallier suchen Wein); anderes nach Handelswert */
  assert.ok(volkDef('gallier').handel.sucht.includes('wein'));
  assert.equal(stueckWert('gallier', 'wein'), WARENWERT.wein * D.suchtFaktor);
  assert.equal(stueckWert('gallier', 'stein'), WARENWERT.stein);
  assert.equal(stueckWert('gallier', 'muenzen'), 1);
  assert.equal(stueckWert('gallier', 'gibtsnicht'), 0);
  tagWeiter(z);
  assert.equal(gunst(z, 'gallier'), 10 - D.verfallJeTag, 'Gunst sinkt je Tag');
  z.lager.wein = 200;
  const preis2 = preisJePunkt(z, 'gallier');                 // die Gallier wachsen über Nacht: neuer Preis
  const p = kannSchenken(z, 'gallier', 'wein', 10);
  assert.equal(p.plus, Math.floor(10 * WARENWERT.wein * 2 / preis2 + 1e-9));
  assert.equal(mengeFuer(z, 'gallier', 'wein', 5), Math.ceil(5 * preis2 / (WARENWERT.wein * 2) - 1e-9));
});

test('Geschenk: höchstens DIPLOMATIE.geschenkHoechstens je Geschenk, und genommen wird nur, was dafür nötig ist; Gunst höchstens 100', () => {
  const z = dorf();
  tribut(z, 'etrusker');
  const preis = preisJePunkt(z, 'illyrer');
  const r = schenke(z, 'illyrer', 'muenzen', 4000);
  assert.equal(r.ok, true);
  assert.equal(r.plus, D.geschenkHoechstens);
  assert.equal(r.menge, Math.ceil(D.geschenkHoechstens * preis - 1e-9));
  assert.equal(z.lager.muenzen, 5000 - r.menge, 'der Rest bleibt im Lager');
  /* bis an die 100 */
  diploStand(z).gunst.illyrer = 95;
  tagWeiter(z);                                             // 93
  const r2 = schenke(z, 'illyrer', 'muenzen', 4000);
  assert.equal(r2.plus, 100 - 93);
  assert.equal(gunst(z, 'illyrer'), 100);
  tagWeiter(z);
  diploStand(z).gunst.illyrer = 100;
  assert.equal(kannSchenken(z, 'illyrer', 'muenzen', 10).grund, 'gunst-voll');
});

test('Geschenk: jede Absage hat einen Grund', () => {
  const z = dorf({ muenzen: 3 });
  tribut(z, 'etrusker');
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', 1).grund, 'zu-wenig');
  assert.ok(kannSchenken(z, 'gallier', 'muenzen', 1).preis >= 1);
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', 10).grund, 'fehlt-ware');
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', 0).grund, 'menge');
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', 1.5).grund, 'menge');
  assert.equal(kannSchenken(z, 'gallier', 'gibtsnicht', 1).grund, 'nicht-schenkbar');
  assert.equal(kannSchenken(z, 'gibtsnicht', 'muenzen', 1).grund, 'unbekannt');
  assert.equal(kannSchenken(z, 'perser', 'muenzen', 1).grund, 'nicht-erreichbar');
  tribut(z, 'roemer');
  assert.equal(kannSchenken(z, 'roemer', 'muenzen', 1).grund, 'schon-tribut');
  z.welt.voelker.illyrer.herr = 'makedonen';
  assert.equal(kannSchenken(z, 'illyrer', 'muenzen', 1).grund, 'untertan');
  tribut(z, 'etrusker');
  z.forum.stufe = 1;
  assert.equal(kannSchenken(z, 'gallier', 'muenzen', 1).grund, 'forum-stufe');
  /* der Rivale nimmt nichts (von Hand erreichbar gemacht) */
  const z2 = dorf(), rv = rivaleStand(z2).volk;
  for (const id of VOLK_IDS) if (id !== rv) tribut(z2, id);
  assert.equal(kannSchenken(z2, rv, 'muenzen', 100).grund, 'rivale');
  assert.equal(kannBuendnis(z2, rv).grund, 'rivale');
  for (const k of ['schon-heute', 'gunst-voll', 'fehlt-ware', 'zu-wenig', 'menge', 'nicht-schenkbar', 'untertan', 'rivale', 'nicht-erreichbar',
    'forum-stufe', 'verbuendet', 'schon-tribut', 'unbekannt']) assert.ok(hatText('gunst.grund.' + k), k);
});

test('Geschenkliste: Münzen, gesuchte Waren, dann die wertvollsten übrigen (höchstens drei)', () => {
  const z = dorf();
  tribut(z, 'etrusker');
  Object.assign(z.lager, { toga: 50, stein: 400, holz: 5, quader: 100, eisen: 40, weizen: 2 });
  const liste = geschenkListe(z, 'gallier').map(r => r.ware);
  assert.equal(liste[0], 'muenzen');
  assert.deepEqual(liste.slice(1, 1 + volkDef('gallier').handel.sucht.length), volkDef('gallier').handel.sucht);
  const rest = liste.slice(1 + volkDef('gallier').handel.sucht.length);
  assert.ok(rest.length <= 3);
  assert.deepEqual(rest, ['toga', 'stein', 'eisen'], 'nach Gesamtwert, bei Gleichstand nach Namen');
});

/* ------------------------------------------------------------------ Frieden */

test('Frieden: feindliche Völker werden ab Gunst 30 neutral und danach nicht von selbst wieder feindlich', () => {
  const z = dorf();
  z.welt.voelker.etrusker.haltung = 'feindlich';
  const preis = preisJePunkt(z, 'etrusker');
  const r1 = schenke(z, 'etrusker', 'muenzen', Math.ceil((D.friedenAb - 1) * preis));
  assert.equal(r1.frieden, false);
  assert.equal(z.welt.voelker.etrusker.haltung, 'feindlich');
  tagWeiter(z);
  const ev = lausche(['frieden'], () => schenke(z, 'etrusker', 'muenzen', Math.ceil(10 * preis)));
  assert.equal(ev.length, 1);
  assert.equal(z.welt.voelker.etrusker.haltung, 'neutral');
  /* Die KI würde ihn sofort wieder feindlich machen (Chance 1) – mit Gunst nicht, ohne Gunst schon */
  const alt = { ...WELT.ki };
  try {
    Object.assign(WELT.ki, { feindlichChance: 1, feindlichUeberlegen: 0, feindlichAbTag: 0 });
    tagWeiter(z);
    assert.equal(z.welt.voelker.etrusker.haltung, 'neutral');
    diploStand(z).gunst.etrusker = 0;
    tagWeiter(z);
    assert.equal(z.welt.voelker.etrusker.haltung, 'feindlich');
  } finally { Object.assign(WELT.ki, alt); }
});

/* ------------------------------------------------------------------ Bündnis */

test('Bündnis: braucht zwei tributpflichtige Nachbarn (Dorf zählt), nennt die fehlenden, dann die Gunst', () => {
  const z = dorf();
  /* Gallier: Nachbarn Etrusker, Britannier, Iberer, Germanen – das Dorf ist kein Nachbar */
  tribut(z, 'etrusker');
  diploStand(z).gunst.gallier = 100;
  const a = kannBuendnis(z, 'gallier');
  assert.equal(a.grund, 'nachbarn');
  assert.equal(a.haben, 1);
  assert.deepEqual(a.fehlen.sort(), ['britannier', 'germanen', 'iberer']);
  assert.match(text('buendnis.grund.nachbarn-eins', { namen: 'x' }), /x/);
  /* Römer grenzen ans Dorf: das Dorf zählt als einer, die Etrusker als zweiter */
  const z2 = dorf();
  assert.equal(kannBuendnis(z2, 'roemer').grund, 'nachbarn');
  tribut(z2, 'etrusker');
  const b = kannBuendnis(z2, 'roemer');
  assert.equal(b.grund, 'gunst');
  assert.equal(b.schwelle, schwelle(z2, 'roemer'));
  assert.deepEqual(nachbarLage(z2, 'roemer').zahlen.sort(), ['etrusker', 'rom']);
  /* feindlich: erst Frieden */
  z2.welt.voelker.roemer.haltung = 'feindlich';
  assert.equal(kannBuendnis(z2, 'roemer').grund, 'feindlich');
  z2.welt.voelker.roemer.haltung = 'neutral';
  z2.welt.voelker.roemer.herr = 'illyrer';
  assert.equal(kannBuendnis(z2, 'roemer').grund, 'untertan');
});

test('Bündnis: gelingt sicher an der Schwelle, nie darunter – und würfelt nie', () => {
  for (let saat = 1; saat <= 30; saat++) {
    const z = dorf();
    z.welt.saat = saat;
    tribut(z, 'etrusker');
    const s = schwelle(z, 'roemer');
    diploStand(z).gunst.roemer = s - 1;
    const vorher = z.welt.saat;
    assert.equal(bieteBuendnis(z, 'roemer').grund, 'gunst');
    assert.equal(z.welt.voelker.roemer.haltung, 'neutral');
    diploStand(z).gunst.roemer = s;
    const ev = lausche(['buendnis'], () => assert.equal(bieteBuendnis(z, 'roemer').ok, true));
    assert.equal(z.welt.saat, vorher, 'kein Zufall verbraucht');
    assert.equal(ev.length, 1);
    assert.deepEqual(ev[0].daten, { volk: 'roemer' });
  }
  /* Auch Geschenke würfeln nicht */
  const z = dorf(), vorher = z.welt.saat;
  schenke(z, 'gallier', 'muenzen', 500);
  assert.equal(z.welt.saat, vorher);
});

test('Schwelle: wächst mit der Stärke, sinkt mit jedem weiteren tributpflichtigen Nachbarn, bleibt in ihren Grenzen', () => {
  const z = dorf();
  const v = z.welt.voelker.gallier;
  v.staerke = 40;
  const s40 = schwelle(z, 'gallier');
  v.staerke = 120;
  const s120 = schwelle(z, 'gallier');
  assert.ok(s120 > s40);
  tribut(z, 'etrusker', 'iberer');
  const zwei = schwelle(z, 'gallier');
  tribut(z, 'germanen');
  const drei = schwelle(z, 'gallier');
  assert.equal(zwei - drei, D.schwelleJeNachbar);
  v.staerke = 100000;
  assert.equal(schwelle(z, 'gallier'), D.schwelleMax);
  assert.ok(D.schwelleMax <= D.hoechstens, 'jede Schwelle ist erreichbar');
  v.staerke = 1; tribut(z, 'britannier');
  assert.equal(schwelle(z, 'gallier'), D.schwelleMin);
});

test('Verbündete zählen wie Tributpflichtige: Gebiet, Tribut, Handel, Sieg; Loyalität 60', () => {
  const z = dorf();
  erzeugeGebaeude(z, 'marktplatz', 30, 30, 'aktiv');
  tribut(z, 'etrusker');
  diploStand(z).gunst.roemer = 100;
  assert.equal(bieteBuendnis(z, 'roemer').ok, true);
  const v = z.welt.voelker.roemer;
  assert.equal(v.haltung, 'tribut');
  assert.equal(v.loyalitaet, D.buendnisLoyalitaet);
  assert.ok(istVerbuendet(z, 'roemer'));
  assert.deepEqual(verbuendete(z), ['roemer']);
  assert.ok(eigenesGebiet(z).includes('roemer'));
  assert.equal(handelInfo(z, 'roemer').tribut, true);
  assert.equal(weltInfo(z).voelker.find(x => x.id === 'roemer').haltung, 'tribut');
  assert.equal(kannBuendnis(z, 'roemer').grund, 'verbuendet');
  assert.equal(kannSchenken(z, 'roemer', 'muenzen', 10).grund, 'verbuendet');
  assert.equal(diplomatieInfo(z, 'roemer').verbuendet, true);
  /* Tribut zur nächsten Jahreszeit */
  const tag = z.welt.tag, bis = Math.ceil((tag + 1) / 6) * 6;
  const ev = lausche(['tribut-erhalten'], () => tagWeiter(z, bis - tag));
  assert.ok(ev.some(e => e.daten.liste.some(l => l.volk === 'roemer')), 'Verbündete zahlen Tribut');
  /* Das letzte Volk per Bündnis: Welt geeint, sofort */
  const z2 = dorf();
  for (const id of VOLK_IDS) if (id !== 'roemer') tribut(z2, id);
  diploStand(z2).gunst.roemer = 100;
  const geeint = lausche(['welt-geeint'], () => bieteBuendnis(z2, 'roemer'));
  assert.equal(geeint.length, 1);
  assert.ok(alleTributpflichtig(z2) && z2.welt.geeint);
});

test('Verbündet nur ohne Unterbrechung: nach Abfall und neuer Eroberung kein Bündnis mehr', () => {
  const z = dorf();
  tribut(z, 'etrusker');
  diploStand(z).gunst.roemer = 100;
  bieteBuendnis(z, 'roemer');
  const v = z.welt.voelker.roemer;
  v.loyalitaet = 0.5;
  tagWeiter(z);                                                   // Loyalität 0: fällt ab
  assert.equal(v.haltung, 'feindlich');
  assert.equal(istVerbuendet(z, 'roemer'), false);
  v.haltung = 'tribut'; v.loyalitaet = 60; v.seitenNr += 1;       // wie nach einem Sieg (welt.js beendeGefecht)
  assert.equal(istVerbuendet(z, 'roemer'), false);
  tagWeiter(z);
  assert.deepEqual(diploStand(z).verbuendet, {});
});

/* ------------------------------------------------------------------ Rivale */

/* Eine Welt, in der nur der Rivale handelt: alle KI-Zufälle aus, niemand überfällt das Dorf */
function stilleWelt(saat = 5) {
  const z = dorf({ tag: 1 });
  z.welt.saat = saat;
  return z;
}

function ohneKiZufall(fn) {
  const alt = { ...WELT.ki };
  try { Object.assign(WELT.ki, { unterwerfungChance: 0, tributDrohChance: 0, feindlichChance: 0 }); return fn(); } finally { Object.assign(WELT.ki, alt); }
}

test('Rivale wächst nach Plan: ab dem zweiten Jahr alle 7 Tage den schwächsten Nachbarn, höchstens 6, Hauptstadt stärker', () => {
  ohneKiZufall(() => {
    for (const saat of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const z = stilleWelt(saat);
      const rv = rivaleStand(z).volk, h = z.welt.voelker[rv];
      const taten = lausche(['rivale-tat'], () => {
        while (z.welt.tag < R.abTag - 1) tagWeiter(z);
        assert.equal(rivaleInfo(z).untertanen.length, 0, 'im ersten Jahr nichts');
        tagWeiter(z, 120);
      }).filter(e => e.daten.art === 'unterwirft');
      assert.ok(taten.length >= 2, saat + ': ' + rv + ' wächst (' + taten.length + ')');
      assert.ok(taten.length <= R.untertanenHoechstens);
      assert.ok(rivaleInfo(z).untertanen.length <= R.untertanenHoechstens);
      const tage = taten.map(e => e.daten.tag ?? null);
      void tage;
      for (const e of taten) {
        assert.ok(!nachbarnVon(SPIELER.id).includes(e.daten.volk) || z.welt.tag >= WELT.ki.nachbarnSicherBisTag);
        assert.equal(e.daten.rivale, rv);
      }
      assert.ok(h.staerke > volkDef(rv).staerke, 'Hauptstadt stärker als zu Beginn');
      assert.equal(istRivale(z, rv), true);
      /* zufällige KI-Reiche gibt es hier nicht – und nie wird der Rivale selbst Untertan */
      assert.equal(h.herr, null);
    }
  });
});

test('Rivale: feste Abstände, schwächstes Opfer zuerst, gleiche Welt = gleicher Verlauf', () => {
  ohneKiZufall(() => {
    const lauf = () => {
      const z = stilleWelt(3);
      const tage = [];
      const ab = bus.an('rivale-tat', d => { if (d.art === 'unterwirft') tage.push([z.welt.tag, d.volk, z.welt.voelker[d.volk].staerke]); });
      try { tagWeiter(z, 100); } finally { ab(); }
      return { z, tage };
    };
    const a = lauf(), b = lauf();
    assert.deepEqual(a.tage, b.tage);
    assert.equal(a.tage[0][0], R.abTag);
    for (let i = 1; i < a.tage.length; i++) assert.ok(a.tage[i][0] - a.tage[i - 1][0] >= R.abstandTage);
    assert.equal(a.tage[1][0] - a.tage[0][0], R.abstandTage, 'ohne Hindernis genau im Abstand');
  });
});

test('Rivale: meldet sich nur bei Meilensteinen, höchstens einmal in zwei Tagen', () => {
  ohneKiZufall(() => {
    const z = stilleWelt(2);
    const ev = lausche(['rivale-tat'], () => tagWeiter(z, 140));
    const spricht = ev.filter(e => e.daten.spricht);
    assert.ok(spricht.length >= 1);
    const tage = [];
    const z2 = stilleWelt(2);
    const ab = bus.an('rivale-tat', d => { if (d.spricht) tage.push(z2.welt.tag); });
    try { tagWeiter(z2, 140); } finally { ab(); }
    for (let i = 1; i < tage.length; i++) assert.ok(tage[i] - tage[i - 1] >= R.meldungAbstandTage);
    for (const e of spricht) if (e.daten.art === 'unterwirft') assert.ok(R.meilensteine.includes(e.daten.anzahl));
  });
});

test('Rivale greift nach Tributpflichtigen an seiner Grenze: Drohung mit drei Tagen Warnung, dann entscheidet die Loyalität', () => {
  ohneKiZufall(() => {
    const z = stilleWelt(4);
    const rv = rivaleStand(z).volk;
    z.zeit.takt = R.drohAbTag * T + 100; z.welt.tag = R.drohAbTag;
    rivaleStand(z).naechsteTat = 9999;                          // er unterwirft hier niemanden
    const n = nachbarnVon(rv)[0];
    tribut(z, n);
    z.welt.voelker[n].staerke = 1; z.welt.voelker[n].loyalitaet = 50;
    const ev = lausche(['tribut-bedroht', 'rivale-tat', 'tribut-verloren'], () => tagWeiter(z, 5));
    const droh = ev.find(e => e.name === 'tribut-bedroht');
    assert.ok(droh, 'Drohung');
    assert.deepEqual({ volk: droh.daten.volk, von: droh.daten.von, tage: droh.daten.tage }, { volk: n, von: rv, tage: WELT.ki.tributDrohTage });
    assert.ok(ev.some(e => e.name === 'rivale-tat' && e.daten.art === 'droht'));
    /* Loyalität 50: halb und halb – wenn verloren, dann als Tat des Rivalen gemeldet */
    if (ev.some(e => e.name === 'tribut-verloren')) {
      assert.equal(z.welt.voelker[n].herr, rv);
      tagWeiter(z);
      assert.ok(rivaleStand(z).reich.includes(n));
    }
  });
});

test('Rivale fällt: Hauptstadt besiegt → Untertanen frei, neutral, Gunst +30; er ist kein Rivale mehr', () => {
  const z = dorf();
  const r = rivaleStand(z), rv = r.volk;
  const frei = nachbarnVon(rv).slice(0, 1);
  for (const id of frei) { z.welt.voelker[id].herr = rv; z.welt.voelker[id].haltung = 'feindlich'; }
  r.reich = [...frei];
  /* Feldzug gegen den Rivalen: alle anderen tributpflichtig, damit er erreichbar ist */
  for (const id of VOLK_IDS) if (id !== rv && !frei.includes(id)) tribut(z, id);
  for (const id of frei) { z.welt.voelker[id].herr = rv; z.welt.voelker[id].haltung = 'feindlich'; }
  z.welt.voelker[rv].staerke = 1;
  for (let i = 0; i < 20; i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  z.lager.brot = 200;
  const los = schickeArmee(z, { ziel: rv, trupps: { wache: 20 } });
  assert.equal(los.ok, true, JSON.stringify(los));
  z.welt.feldzug.phase = 'gefecht'; z.welt.feldzug.kampfSaat = 7;
  const ev = lausche(['rivale-besiegt'], () => beendeGefecht(z, fuehreAllein(beginneGefecht(z))));
  assert.equal(z.welt.voelker[rv].haltung, 'tribut');
  assert.equal(ev.length, 1);
  assert.deepEqual(ev[0].daten.befreit.sort(), [...frei].sort());
  for (const id of frei) {
    assert.equal(z.welt.voelker[id].herr, null);
    assert.equal(z.welt.voelker[id].haltung, 'neutral');
    assert.equal(gunst(z, id), D.befreitGunst);
  }
  assert.equal(istRivale(z, rv), false);
  assert.equal(rivaleInfo(z).besiegt, true);
  const weiter = lausche(['rivale-tat', 'rivale-besiegt'], () => tagWeiter(z, 30));
  assert.equal(weiter.length, 0, 'ein besiegter Rivale tut nichts mehr');
});

test('Rivale steht still, solange er ruht (Abwesenheit), und macht danach im alten Abstand weiter', () => {
  ohneKiZufall(() => {
    const z = stilleWelt(3);
    tagWeiter(z, R.abTag);                                      // erste Tat
    const n0 = rivaleInfo(z).untertanen.length;
    assert.equal(n0, 1);
    rivaleRuht(z, z.zeit.takt + 20 * T);
    const ev = lausche(['rivale-tat'], () => tagWeiter(z, 20));
    assert.equal(ev.length, 0);
    assert.equal(rivaleInfo(z).untertanen.length, n0);
    tagWeiter(z, R.abstandTage);
    assert.equal(rivaleInfo(z).untertanen.length, n0 + 1);
  });
});

test('Die zufälligen KI-Reiche bleiben neben dem Rivalen klein, der Rivale ist nie ihr Opfer', () => {
  for (let saat = 1; saat <= 6; saat++) {
    const z = stilleWelt(saat);
    z.lager = {};
    tagWeiter(z, 200);
    const rv = rivaleStand(z).volk;
    for (const r of weltInfo(z).reiche) {
      if (r.herr === rv) continue;
      assert.ok(r.mitglieder.length - 1 <= R.andereReicheHoechstens, saat + ': ' + r.herr + ' hat ' + (r.mitglieder.length - 1));
    }
    assert.equal(z.welt.voelker[rv].herr, null);
    assert.deepEqual(JSON.parse(JSON.stringify(z.welt)), z.welt);
  }
});

/* ------------------------------------------------------------------ Texte */

test('Texte: Bündnis-Gründe, Meldungen des Rivalen und Hilfe sind da, ohne offene Platzhalter', () => {
  for (const k of ['buendnis.grund.feindlich', 'buendnis.grund.nachbarn', 'buendnis.grund.nachbarn-eins', 'buendnis.grund.gunst',
    'buendnis.grund.untertan', 'buendnis.grund.rivale', 'buendnis.grund.nicht-erreichbar', 'rivale.sagt.unterwirft-1',
    'rivale.sagt.unterwirft-3', 'rivale.sagt.unterwirft-5', 'rivale.sagt.droht', 'rivale.sagt.nimmt', 'rivale.sagt.besiegt',
    'hilfe.diplomatie', 'hilfe.rivale', 'hinweis.gunst-1', 'hinweis.gunst-2', 'hinweis.rivale-1', 'hinweis.rivale-2']) assert.ok(hatText(k), k);
  const t = text('rivale.sagt.unterwirft-3', { anfuehrer: 'A', volk: 'B', zahl: 3 });
  assert.ok(!t.includes('{'));
  void richteWeltEin; void VOELKER;
});

/* ---- nach dem Logik-Test der Fassung 12 ---- */
import { taeglichRivale } from '../src/welt/rivale.js';

test('Rivale: offene Drohungen zählen zu seinen sechs Plätzen, und ein volles Reich nimmt nichts mehr', () => {
  const z = dorf({ tag: 60 });
  const w = z.welt, r = rivaleStand(z);
  const frei = VOLK_IDS.filter(id => id !== r.volk && !nachbarnVon(SPIELER.id).includes(id));
  for (const id of frei.slice(0, R.untertanenHoechstens - 1)) { w.voelker[id].herr = r.volk; w.voelker[id].haltung = 'neutral'; }
  const bedroht = frei[R.untertanenHoechstens];
  tribut(z, bedroht);
  w.voelker[bedroht].droht = { von: r.volk, tag: w.tag + 2 };
  r.reich = frei.slice(0, R.untertanenHoechstens - 1);
  r.naechsteTat = 0; r.naechsteDrohung = 0;
  const zahl = () => VOLK_IDS.filter(id => w.voelker[id].herr === r.volk).length;
  taeglichRivale(z, w.tag);
  assert.equal(zahl(), R.untertanenHoechstens - 1, 'fünf Untertanen und eine Drohung: er unterwirft keinen sechsten');
  assert.equal(VOLK_IDS.filter(id => w.voelker[id].droht && w.voelker[id].droht.von === r.volk).length, 1, 'und droht keinem zweiten');
});

test('Rivale: ein Volk, das du ihm abgenommen hast, lässt er ein Jahr in Ruhe', () => {
  const z = dorf({ tag: 60 });
  const w = z.welt, r = rivaleStand(z);
  const nah = nachbarnVon(r.volk).find(id => !nachbarnVon(SPIELER.id).includes(id));
  w.voelker[nah].herr = r.volk; r.reich = [nah];
  taeglichRivale(z, w.tag);
  tribut(z, nah);                                   // du nimmst es ihm ab
  w.voelker[nah].staerke = 1; w.voelker[nah].loyalitaet = 1;
  r.naechsteDrohung = 0; r.naechsteTat = 9999;
  taeglichRivale(z, w.tag + 1);
  assert.equal(r.schonBis[nah], w.tag + 1 + R.schonTage);
  assert.ok(!(w.voelker[nah].droht && w.voelker[nah].droht.von === r.volk), 'keine Drohung in der Schonfrist');
  r.naechsteDrohung = 0;
  taeglichRivale(z, w.tag + 1 + R.schonTage);
  w.tag += 1 + R.schonTage;
  r.naechsteDrohung = 0;
  taeglichRivale(z, w.tag);
  assert.ok(w.voelker[nah].droht && w.voelker[nah].droht.von === r.volk, 'danach greift er wieder danach');
});
