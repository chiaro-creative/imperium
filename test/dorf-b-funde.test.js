/* Tests zu den Funden der Prüfrunde vom 14.12.2026 (Dorf B): Belohnung bei vollem Lager, Taverne ohne Wirt,
   Hunger, Arbeiter im Gleichtakt, Feldarbeit im Feld, Helfer auf Baustellen, zurückgestellter Saat-Schritt. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../src/kern/zustand.js';
import { spuleVor, spielTakt } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../src/kern/zeit.js';
import { KACHEL } from '../src/kern/konstanten.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { VOLK } from '../src/daten/volk.js';
import { ERSTE_SCHRITTE, AUFTRAEGE } from '../src/daten/auftraege.js';
import { taktEinwohner } from '../src/dorf/einwohner.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { taktAuftraege, auftraege, erfuelle, lehneAb } from '../src/dorf/auftraege.js';
import { kapazitaet } from '../src/dorf/lager.js';
import { stelle, stelleUhr, lausche, unstimmig, falschStehende, kleinesDorf, grossesDorf, kopie } from './dorf-b-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

const K = KACHEL;
const nurEinwohner = (z, n) => { for (let i = 0; i < n; i++) { z.zeit.takt++; taktEinwohner(z); } };
const nurAuftraege = (z, n) => { for (let i = 0; i < n; i++) { z.zeit.takt++; taktAuftraege(z); } };

/* ------------------------------------------------------------------ 1  Belohnung bei vollem Lager */

test('Funde 1: erfüllbar heißt abholbar – Meldung und Abholen passen auch bei vollem Lager zusammen', () => {
  const z = neuerZustand();
  nurAuftraege(z, 1);
  stelle(z, 'holzfaeller', 17, 17);
  z.lager.holz = kapazitaet(z);                                       // gar kein Platz mehr für Holz
  const meldungen = lausche(['meldung'], () => nurAuftraege(z, 10));
  assert.deepEqual(meldungen.map(m => m.daten.code), ['auftrag-erfuellbar']);
  const a = auftraege(z)[0];
  assert.equal(a.erfuellbar, true);
  assert.equal(a.hinweis, null);
  assert.deepEqual(a.passtNicht, { holz: 20 });
  const ereignis = lausche(['auftrag-erfuellt'], () => assert.equal(erfuelle(z, a.id).ok, true));
  assert.deepEqual(ereignis[0].daten.belohnung, { stein: 10 }, 'gemeldet wird, was wirklich ins Lager kam');
  assert.deepEqual(ereignis[0].daten.uebrig, { holz: 20 });
  assert.equal(auftraege(z)[0].schluessel, 'es-weizenfeld');
});

test('Funde 1: ein Händler nimmt die Lieferung und zahlt, was passt (Platz der Lieferung zählt mit)', () => {
  const z = neuerZustand();
  z.auftraege = { offen: [], erledigt: 0, schritt: ERSTE_SCHRITTE.length, frei: [], letzte: [] };
  z.auftraege.offen.push({ id: 999, schluessel: 'h-stein', erste: false, seit: 0, ziele: [{ soll: 20, start: 0, erreicht: false }], belohnung: { muenzen: 5, bretter: 30 }, bereit: false });
  z.lager.stein = 50;
  z.lager.bretter = kapazitaet(z) - 10;
  const a = auftraege(z)[0];
  assert.equal(a.erfuellbar, true);
  assert.deepEqual(a.passtNicht, { bretter: 20 });
  const r = erfuelle(z, 999);
  assert.deepEqual([r.ok, r.belohnung, r.uebrig], [true, { muenzen: 5, bretter: 10 }, { bretter: 20 }]);
  assert.equal(z.lager.stein, 30);
  assert.equal(z.lager.bretter, kapazitaet(z));
});

/* ------------------------------------------------------------------ 2  Taverne ohne Wirt */

test('Funde 2: ist niemand frei, holt sich die Taverne ihren Wirt aus einem Baustoff-Betrieb', () => {
  const z = neuerZustand();
  const betriebe = [stelle(z, 'holzfaeller', 17, 17), stelle(z, 'saegewerk', 20, 17), stelle(z, 'steinbruch', 23, 17),
    stelle(z, 'holzfaeller', 27, 17), stelle(z, 'saegewerk', 30, 17), stelle(z, 'muehle', 17, 21)];
  nurEinwohner(z, 2);
  assert.ok(betriebe.every(g => g.arbeiter.length === 1), 'alle sechs arbeiten');
  const taverne = stelle(z, 'taverne', 24, 24);
  nurEinwohner(z, 1);
  assert.ok(zufriedenheitInfo(z).gruende.some(g => g.code === 'taverne-ohne-wirt'), 'Grund: der Taverne fehlt der Wirt');
  nurEinwohner(z, 20);
  assert.equal(taverne.arbeiter.length, 1, 'die Taverne hat ihren Wirt');
  assert.equal(betriebe[5].arbeiter.length, 1, 'die Mühle (Essen) behält ihren Arbeiter');
  assert.equal(betriebe.filter(g => g.arbeiter.length === 0).length, 1, 'ein Baustoff-Betrieb hat ihn abgegeben');
  assert.deepEqual(unstimmig(z), []);
  assert.ok(!zufriedenheitInfo(z).gruende.some(g => g.code === 'taverne-ohne-wirt'));
  nurEinwohner(z, 200);
  assert.equal(taverne.arbeiter.length, 1, 'kein Hin und Her');
  assert.equal(betriebe.filter(g => g.arbeiter.length === 0).length, 1);
});

test('Funde 2: aus der Essens-Kette wird niemand abgezogen', () => {
  const z = neuerZustand();
  for (const [typ, x] of [['muehle', 17], ['baeckerei', 20], ['muehle', 23], ['baeckerei', 26], ['muehle', 29], ['baeckerei', 32]]) stelle(z, typ, x, 17);
  nurEinwohner(z, 2);
  const taverne = stelle(z, 'taverne', 24, 24);
  nurEinwohner(z, 50);
  assert.equal(taverne.arbeiter.length, 0);
  assert.ok(zufriedenheitInfo(z).gruende.some(g => g.code === 'taverne-ohne-wirt'));
});

/* ------------------------------------------------------------------ 4/8  Hunger */

test('Funde 4/8: ohne jedes Essen fällt die Zufriedenheit unter die Wegzug-Grenze, Leute ziehen weg', () => {
  const z = neuerZustand();
  z.lager.brot = 0; z.lager.weizen = 0;
  const weg = lausche(['einwohner-weggezogen'], () => spuleVor(z, 3 * TAKTE_PRO_TAG));
  const info = zufriedenheitInfo(z);
  assert.equal(info.essen, 0);
  assert.ok(info.wert < VOLK.wegzug.unter, 'Zufriedenheit ' + info.wert);
  assert.ok(info.wert <= VOLK.essen.hungerDeckel);
  assert.ok(weg.length >= 1, 'mindestens einer ist weggezogen');
  assert.ok(z.einwohner.length >= VOLK.wegzug.mindestens);
});

test('Funde 4/8: gibt es wieder Brot, erholt sich der Wert (kein Deckel mehr)', () => {
  const z = neuerZustand();
  z.lager.brot = 0; z.lager.weizen = 0;
  spuleVor(z, TAKTE_PRO_TAG);
  assert.ok(z.zufriedenheit.wert <= VOLK.essen.hungerDeckel + 0.01);
  z.lager.brot = 100;
  spuleVor(z, TAKTE_PRO_TAG);
  assert.ok(z.zufriedenheit.wert > 60, 'nach einem Tag mit Brot: ' + z.zufriedenheit.wert);
});

test('Funde 4/8: nur Getreide (halb satt) deckelt nicht', () => {
  const z = neuerZustand();
  z.lager.brot = 0; z.lager.weizen = 400;
  spuleVor(z, 2 * TAKTE_PRO_TAG);
  const info = zufriedenheitInfo(z);
  assert.equal(info.essen, VOLK.essen.getreideWert);
  assert.ok(info.wert > VOLK.wegzug.unter);
});

/* ------------------------------------------------------------------ 3  Arbeiter nicht im Gleichtakt */

test('Funde 3: am zweiten Tag ist während der Arbeitszeit immer gut ein Drittel der Arbeiter zu sehen', () => {
  const z = grossesDorf(120, 80);
  spuleVor(z, Math.round(1.1 * TAKTE_PRO_TAG) - z.zeit.takt);
  let kleinster = 1, summe = 0, n = 0;
  const traeger = new Set();
  while (zeitInfo(z).tageszeit < 0.5) {
    spuleVor(z, 10);
    let arbeiter = 0, sichtbar = 0;
    for (const e of z.einwohner) {
      if (e.rolle !== 'arbeiter') continue;
      arbeiter++;
      if (e.sichtbar) sichtbar++;
      if (e.aktion === 'traegt') traeger.add(e.id);
    }
    kleinster = Math.min(kleinster, sichtbar / arbeiter); summe += sichtbar / arbeiter; n++;
  }
  assert.ok(kleinster >= 0.4, 'kleinster Anteil sichtbar ' + kleinster.toFixed(2));
  assert.ok(summe / n >= 0.5, 'mittlerer Anteil sichtbar ' + (summe / n).toFixed(2));
  assert.ok(traeger.size >= 15, traeger.size + ' verschiedene Träger');
});

test('Funde 3: wer morgens ankommt, geht zu verschiedenen Zeiten zum ersten Mal hinaus', () => {
  const z = grossesDorf(120, 80);
  spuleVor(z, Math.round(1.02 * TAKTE_PRO_TAG) - z.zeit.takt);
  const erste = new Map();
  while (zeitInfo(z).tageszeit < 0.35) {
    spielTakt(z);
    for (const e of z.einwohner) if (e.rolle === 'arbeiter' && e.aktion === 'traegt' && !erste.has(e.id)) erste.set(e.id, z.zeit.takt);
  }
  const zeiten = [...erste.values()].sort((a, b) => a - b);
  assert.ok(zeiten.length >= 15);
  const spanne = zeiten[Math.floor(zeiten.length * 0.9)] - zeiten[Math.floor(zeiten.length * 0.1)];
  assert.ok(spanne >= 300, 'die ersten Gänge verteilen sich über ' + spanne + ' Takte');
});

/* ------------------------------------------------------------------ 7  Feldarbeit im Feld */

test('Funde 7: der Feldarbeiter arbeitet im Feld, nicht am Zaun oder auf der Straße – und kommt wieder heraus', () => {
  const z = kleinesDorf();
  const feld = z.gebaeude.find(g => g.typ === 'weizenfeld'), def = GEBAEUDE.weizenfeld;
  const drin = e => e.x >= feld.x * K && e.x < (feld.x + def.b) * K && e.y >= feld.y * K && e.y < (feld.y + def.t) * K;
  let arbeitet = 0, draussen = 0, gegangen = 0;
  const orte = new Set();
  for (let i = 0; i < TAKTE_PRO_TAG; i++) {
    spielTakt(z);
    const falsch = falschStehende(z);
    if (falsch.length) assert.fail(falsch.join('\n'));
    const e = z.einwohner.find(e => e.arbeit === feld.id);
    if (!e) continue;
    if (e.aktion === 'arbeitet' && !e.pfad) { arbeitet++; if (drin(e)) orte.add(Math.round(e.x) + ',' + Math.round(e.y)); else draussen++; }
    if (e.pfad && drin(e)) gegangen++;
  }
  assert.ok(arbeitet > 300, 'es wird auf dem Feld gearbeitet (' + arbeitet + ')');
  assert.equal(draussen, 0, 'niemand arbeitet außerhalb des Felds');
  assert.ok(orte.size >= 3, 'er wechselt die Stelle (' + orte.size + ')');
  assert.ok(gegangen > 20, 'er geht durchs Feld');
  /* nachts ist er zu Hause, nicht im Feld */
  spuleVor(z, Math.round(1.9 * TAKTE_PRO_TAG) - z.zeit.takt);
  const e = z.einwohner.find(e => e.arbeit === feld.id);
  assert.equal(e.aktion, 'schlaeft');
});

test('Funde 7: wird das Feld abgerissen oder pausiert, während er darin steht, geht er hinaus', async () => {
  const { reisseAb } = await import('../src/dorf/bauen.js');
  const { setzeBetrieb } = await import('../src/dorf/produktion.js');
  for (const art of ['pause', 'abriss']) {
    const z = kleinesDorf();
    const feld = z.gebaeude.find(g => g.typ === 'weizenfeld'), def = GEBAEUDE.weizenfeld;
    const drin = e => e.x >= feld.x * K && e.x < (feld.x + def.b) * K && e.y >= feld.y * K && e.y < (feld.y + def.t) * K;
    let e = null;
    for (let i = 0; i < TAKTE_PRO_TAG && !(e && drin(e) && !e.pfad); i++) { spielTakt(z); e = z.einwohner.find(a => a.arbeit === feld.id); }
    assert.ok(e && drin(e), 'er steht im Feld');
    if (art === 'pause') setzeBetrieb(z, feld.id, false); else reisseAb(z, feld.id);
    for (let i = 0; i < 300; i++) spielTakt(z);
    if (art === 'pause') assert.ok(!drin(e) || e.pfad, art + ': er ist aus dem Feld heraus oder auf dem Weg hinaus');
    assert.deepEqual(falschStehende(z), []);
  }
});

/* ------------------------------------------------------------------ 11  Helfer auf Baustellen */

test('Funde 11: Freie packen tagsüber auf einer Baustelle mit an – am Rand, höchstens zwei, bis sie fertig ist', () => {
  const z = neuerZustand();
  const bau = erzeugeGebaeude(z, 'muehle', 23, 18, 'bau');
  bau.rest = 5 * TAKTE_PRO_TAG;
  geaendert(z);
  const def = GEBAEUDE.muehle;
  let gesehen = 0, zuViele = 0;
  for (let i = 0; i < 0.5 * TAKTE_PRO_TAG; i++) {
    spielTakt(z);
    const helfer = z.einwohner.filter(e => e.ziel && e.ziel.art === 'bau' && e.aktion === 'arbeitet' && !e.pfad);
    if (helfer.length > VOLK.freizeit.bauHelfer) zuViele++;
    for (const e of helfer) {
      gesehen++;
      const kx = Math.floor(e.x / K), ky = Math.floor(e.y / K);
      const amRand = kx >= bau.x - 1 && kx <= bau.x + def.b && ky >= bau.y - 1 && ky <= bau.y + def.t;
      const darin = kx >= bau.x && kx < bau.x + def.b && ky >= bau.y && ky < bau.y + def.t;
      assert.ok(amRand && !darin, 'Helfer steht am Rand der Baustelle');
    }
  }
  assert.ok(gesehen > 100, 'auf der Baustelle wird gearbeitet (' + gesehen + ')');
  assert.equal(zuViele, 0);
  bau.status = 'aktiv'; bau.rest = 0; geaendert(z);
  for (let i = 0; i < 3; i++) spielTakt(z);
  assert.equal(z.einwohner.filter(e => e.ziel && e.ziel.art === 'bau' && e.aktion === 'arbeitet').length, 0, 'fertig: niemand hämmert mehr');
  assert.deepEqual(falschStehende(z), []);
  assert.deepEqual(kopie(z), z, 'der Zustand bleibt reines JSON');
});

/* ------------------------------------------------------------------ 9/10/6  Erste Schritte */

test('Funde 9: der Straßen-Schritt nennt den Knopf so, wie er im Baumenü heißt', () => {
  const s = ERSTE_SCHRITTE.find(s => s.schluessel === 'es-strasse');
  assert.ok(s.text.includes('Bauen → Straße'), s.text);
});

test('Funde 6: vor dem Forum führt ein Schritt zum zweiten Sägewerk, der Forum-Text nennt die Bretter als Engpass', () => {
  const i = ERSTE_SCHRITTE.findIndex(s => s.schluessel === 'es-forum');
  assert.equal(ERSTE_SCHRITTE[i - 1].schluessel, 'es-bretter');
  assert.deepEqual(ERSTE_SCHRITTE[i - 1].ziele, [{ art: 'gebaeude', typ: 'saegewerk', soll: 2 }]);
  assert.ok(ERSTE_SCHRITTE[i].text.includes('Bretter'));
  assert.ok(!ERSTE_SCHRITTE[i].text.includes('für den Stein hilft'));
  /* Seit KONZEPT 15.1 gibt es die Taverne erst ab Forum 2: aus dem Schritt wurde der erste Senats-Auftrag der Stufe */
  assert.ok(!ERSTE_SCHRITTE.some(s => s.schluessel === 'es-taverne'));
  const t = AUFTRAEGE.find(s => s.schluessel === 's-taverne');
  assert.ok(t.text.includes('Wirt'), 'der Taverne-Auftrag erwähnt den Wirt');
  assert.ok(t.zuerst && t.abForum === 2, 'er kommt auf Forum 2 zuerst');
});

test('Funde 6: ein älterer Spielstand mit dem Forum-Schritt an Stelle 9 springt nicht zurück und bekommt nichts doppelt', () => {
  const z = neuerZustand();
  z.forum.stufe = 2;
  const forum = ERSTE_SCHRITTE.find(s => s.schluessel === 'es-forum');
  z.auftraege = { offen: [{ id: 500, schluessel: 'es-forum', erste: true, seit: 0, ziele: [{ soll: 2, start: 0, erreicht: false }], belohnung: { ...forum.belohnung }, bereit: false }],
    erledigt: 9, schritt: 9, frei: [], letzte: [] };
  nurAuftraege(z, 10);
  assert.equal(auftraege(z).find(a => a.schritt).schritt.nr, ERSTE_SCHRITTE.length);
  assert.equal(erfuelle(z, 500).ok, true);
  nurAuftraege(z, 10);
  assert.equal(auftraege(z).filter(a => a.schritt).length, 0, 'die Folge ist vorbei');
  assert.ok(!auftraege(z).some(a => a.schluessel === 'es-forum'));
});

test('Funde 10: im Herbst wird „Säen“ zurückgestellt – die Nummern springen nicht, im Frühling hängt es wieder aus', () => {
  const z = neuerZustand();
  stelleUhr(z, 13, 0.3);                                             // Herbst
  nurAuftraege(z, 1);
  stelle(z, 'holzfaeller', 17, 17); const feld = stelle(z, 'weizenfeld', 20, 17);
  const L = ERSTE_SCHRITTE.length;
  assert.deepEqual(auftraege(z)[0].schritt, { nr: 1, von: L });
  erfuelle(z, auftraege(z)[0].id);
  assert.deepEqual(auftraege(z)[0].schritt, { nr: 2, von: L });
  erfuelle(z, auftraege(z)[0].id);
  const muehle = auftraege(z)[0];
  assert.equal(muehle.schluessel, 'es-muehle');
  assert.deepEqual(muehle.schritt, { nr: 3, von: L - 1 }, 'Schritt 3 von ' + (L - 1) + ' statt Sprung auf 4');
  assert.deepEqual(z.auftraege.spaeter, ['es-saeen']);

  /* Winter: noch nichts. Frühling: der Schritt hängt als Auftrag des Senats aus, außerhalb der Folge. */
  stelleUhr(z, 19, 0.3); nurAuftraege(z, 20);
  assert.ok(!auftraege(z).some(a => a.schluessel === 'es-saeen'));
  stelleUhr(z, 24, 0.3);
  const neu = lausche(['auftrag-neu'], () => nurAuftraege(z, 20));
  const saat = auftraege(z).find(a => a.schluessel === 'es-saeen');
  assert.ok(saat, 'im Frühling hängt „Die erste Saat“ wieder aus');
  assert.ok(neu.some(n => n.daten.auftrag.schluessel === 'es-saeen'));
  assert.equal(saat.schritt, null);
  assert.equal(saat.von, 'senat');
  assert.equal(saat.ablehnbar, true);
  assert.equal(auftraege(z).find(a => a.schritt).schluessel, 'es-muehle', 'die Folge läuft daneben weiter');
  assert.deepEqual(z.auftraege.spaeter, []);
  const freiVorher = z.auftraege.frei.length;
  feld.feld = { gesaet: true, wuchs: 0, rest: 0 };
  nurAuftraege(z, 10);
  const r = erfuelle(z, saat.id);
  assert.equal(r.ok, true);
  assert.deepEqual(r.belohnung, ERSTE_SCHRITTE.find(s => s.schluessel === 'es-saeen').belohnung);
  assert.equal(z.auftraege.frei.length, freiVorher, 'belegt keinen Platz an der Tafel');
  assert.ok(!auftraege(z).some(a => a.schluessel === 'es-saeen'));
});

test('Funde 10: wer inzwischen schon selbst gesät hat, bekommt den Schritt nicht nochmal; ablehnen geht ohne Folgen', () => {
  const z = neuerZustand();
  stelleUhr(z, 13, 0.3);
  nurAuftraege(z, 1);
  stelle(z, 'holzfaeller', 17, 17); const feld = stelle(z, 'weizenfeld', 20, 17);
  erfuelle(z, auftraege(z)[0].id); erfuelle(z, auftraege(z)[0].id);
  const kopieZ = kopie(z);
  /* a) schon gesät */
  stelleUhr(z, 24, 0.3);
  feld.feld = { gesaet: true, wuchs: 0, rest: 0 };
  nurAuftraege(z, 20);
  assert.ok(!auftraege(z).some(a => a.schluessel === 'es-saeen'));
  assert.deepEqual(z.auftraege.spaeter, []);
  /* b) abgelehnt (nach dem Laden eines Spielstands) */
  const y = JSON.parse(JSON.stringify(kopieZ));
  stelleUhr(y, 24, 0.3);
  nurAuftraege(y, 20);
  const saat = auftraege(y).find(a => a.schluessel === 'es-saeen');
  assert.ok(saat);
  const frei = y.auftraege.frei.length;
  assert.equal(lehneAb(y, saat.id).ok, true);
  assert.equal(y.auftraege.frei.length, frei);
  nurAuftraege(y, 50);
  assert.ok(!auftraege(y).some(a => a.schluessel === 'es-saeen'), 'kommt nach dem Ablehnen nicht wieder');
});
