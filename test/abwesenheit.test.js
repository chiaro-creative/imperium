/* Während du weg warst (KONZEPT 14.7, kern/abwesenheit.js): Invarianten über viele Saaten und Lagen (nichts
   Schlimmes geschieht), Grenzen (5 Minuten, 2 Stunden, ein Viertel), Zeitpunkt merken und verbrauchen, alte
   Spielstände, gespeicherter Stand nie „abwesend“, Nachholen in Stücken = auf einmal, Vergleich mit dem Dorf
   ohne Welt, Zeilen für das Fenster. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, migriere } from '../src/kern/zustand.js';
import { spielTakt, spuleVor } from '../src/kern/spiel.js';
import { pruefeStand } from '../src/kern/speicher.js';
import { bus } from '../src/kern/bus.js';
import { TAKTE_PRO_TAG, taktZeit } from '../src/kern/zeit.js';
import { festerZufall } from '../src/kern/zufall.js';
import { VOLK_IDS, nachbarnVon, richtungVon } from '../src/daten/voelker.js';
import { schliesseAlleAn, taktBauen } from '../src/dorf/bauen.js';
import { taktRodung } from '../src/dorf/rodung.js';
import { taktProduktion } from '../src/dorf/produktion.js';
import { taktMilitaer, soldaten } from '../src/dorf/militaer.js';
import { taktEinwohner, einwohnerZahl } from '../src/dorf/einwohner.js';
import { taktZufriedenheit } from '../src/dorf/zufriedenheit.js';
import { taktMiete } from '../src/dorf/miete.js';
import { taktAuftraege } from '../src/dorf/auftraege.js';
import { richteWeltEin, schickeArmee, feldzugInfo } from '../src/welt/welt.js';
import {
  ABWESENHEIT, istAbwesend, wirdNachgeholt, abreiseZufriedenheit, takteFuer, merkeAbreise, rueckkehr, holeNach,
  beginneNachholen, kannNachholen, imTutorial, stand
} from '../src/kern/abwesenheit.js';
import { SZENEN } from '../pruef/szenen.js';

const kopie = z => JSON.parse(JSON.stringify(z));

/* Einführung vorbei (sonst wird nichts nachgeholt) */
function bereit(z) {
  z.statistik = z.statistik || {};
  z.statistik.bedienung = { begruesst: 1, naechte: 3, tutorial: 'fertig' };
  return z;
}

/* Das gewachsene Prüfdorf (Forum 3, rund 40 Einwohner) */
function dorf(saat = 20261213) {
  const z = neuerZustand(saat);
  SZENEN.dorf(z);
  schliesseAlleAn(z);
  bereit(z);
  spuleVor(z, 60);
  return z;
}

function lausche(namen, fn) {
  const aus = [], ab = namen.map(n => bus.an(n, d => aus.push({ name: n, daten: d })));
  try { return { wert: fn(), ereignisse: aus }; } finally { for (const a of ab) a(); }
}

const SCHLIMM = ['ueberfall-angekommen', 'ueberfall-angekuendigt', 'ueberfall-vorbei', 'tribut-verloren', 'volk-abgefallen',
  'volk-unterworfen', 'volk-feindlich', 'tribut-bedroht', 'feldzug-angekommen', 'feldzug-kampf'];
const LAUSCHEN = [...SCHLIMM, 'meldung'];
const schlimme = liste => liste.filter(e => SCHLIMM.includes(e.name) || (e.name === 'meldung' && e.daten.code === 'einwohner-zieht-weg'));

/* Eine späte, gefährliche Lage je Saat: Jahr 5 (KI-Reiche unterwerfen, Nachbarn nicht mehr geschützt), starke feindliche
   Nachbarn, Tributpflichtige mit wenig Loyalität, KI-Reiche mit Untertanen, je nach Saat ein angekündigter Überfall, eine
   Drohung gegen einen Tributpflichtigen, ein Feldzug auf dem Hinweg, ein Dorf ohne Essen. */
function gefahr(saat) {
  const r = festerZufall(saat * 7919 + 1);
  const z = dorf(saat);
  const tag = 100;
  z.zeit.takt = tag * TAKTE_PRO_TAG + 300;
  const w = richteWeltEin(z);
  w.tag = tag;
  w.erster.stand = 'vorbei';
  /* Tributpflichtige: 3 bis 6 ferne Völker, Loyalität oft knapp */
  const nah = new Set(nachbarnVon('rom'));
  const fern = VOLK_IDS.filter(id => !nah.has(id));
  const tribut = [];
  for (const id of fern) if (tribut.length < 3 + Math.floor(r() * 4) && r() < 0.5) tribut.push(id);
  for (const id of tribut) Object.assign(w.voelker[id], { haltung: 'tribut', loyalitaet: 1 + Math.floor(r() * 40), herr: null, staerke: 5 });
  /* KI-Reiche: zwei Herren mit je einem Untertan, sehr stark */
  const frei = fern.filter(id => !tribut.includes(id));
  for (let i = 0; i + 1 < frei.length && i < 4; i += 2) {
    Object.assign(w.voelker[frei[i]], { haltung: 'neutral', herr: null, staerke: 400 });
    Object.assign(w.voelker[frei[i + 1]], { haltung: 'neutral', herr: frei[i] });
  }
  /* Nachbarn: einer feindlich und stark (plant Überfälle), einer neutral und stark (würde feindlich) */
  const [a, b] = [...nah].filter(id => id !== 'rom');
  Object.assign(w.voelker[a], { haltung: 'feindlich', staerke: 300, herr: null });
  if (b) Object.assign(w.voelker[b], { haltung: 'neutral', staerke: 300, herr: null });
  if (r() < 0.5) w.ueberfall = { von: a, richtung: richtungVon(a), ankunft: z.zeit.takt + 100 + Math.floor(r() * 3000), staerke: 120, erster: false };
  if (r() < 0.6 && tribut.length && frei.length) {
    const herr = frei[0];
    w.voelker[tribut[0]].droht = { von: herr, tag: w.tag + 1 + Math.floor(r() * 2) };
  }
  if (r() < 0.5 && b) {
    w.voelker[b].haltung = 'neutral';
    const s = soldaten(z), trupps = {};
    for (const id in s) if (s[id] > 0) trupps[id] = s[id];
    const p = schickeArmee(z, { ziel: b, trupps });
    if (p.ok) w.feldzug.ankunft = z.zeit.takt + 200 + Math.floor(r() * 2000);
  }
  if (r() < 0.4) for (const ware of ['brot', 'weizen', 'mehl', 'fisch']) z.lager[ware] = 0;   // Hunger
  if (r() < 0.3) z.zufriedenheit.wert = 30 + Math.floor(r() * 10);                             // schon unzufrieden
  return z;
}

function bild(z) {
  const w = z.welt;
  return {
    takt: z.zeit.takt, tag: w.tag, einwohner: einwohnerZahl(z), zufrieden: z.zufriedenheit.wert,
    tribut: VOLK_IDS.filter(id => w.voelker[id].haltung === 'tribut'),
    herren: Object.fromEntries(VOLK_IDS.map(id => [id, w.voelker[id].herr])),
    haltung: Object.fromEntries(VOLK_IDS.map(id => [id, w.voelker[id].haltung])),
    droht: Object.fromEntries(VOLK_IDS.filter(id => w.voelker[id].droht).map(id => [id, w.voelker[id].droht.tag - w.tag])),
    ueberfall: w.ueberfall ? { von: w.ueberfall.von, abstand: w.ueberfall.ankunft - z.zeit.takt } : null,
    feldzug: w.feldzug ? { ziel: w.feldzug.ziel, phase: w.feldzug.phase } : null
  };
}

/* ------------------------------------------------------------------ Grenzen und Zahlen */

test('Abwesenheit: Zahlen – ab 5 Minuten, höchstens 2 Stunden, davon ein Viertel', () => {
  assert.equal(ABWESENHEIT.abSekunden, 300);
  assert.equal(ABWESENHEIT.hoechstSekunden, 7200);
  assert.equal(ABWESENHEIT.anteil, 0.25);
  assert.equal(takteFuer(299), 0);
  assert.equal(takteFuer(299.9), 0);
  assert.equal(takteFuer(300), 750);                  // 5 Minuten → 75 Sekunden Spielzeit
  assert.equal(takteFuer(3600), 9000);                // 1 Stunde → 15 Minuten
  assert.equal(takteFuer(7200), 18000);               // Deckel: 30 Minuten Spielzeit
  assert.equal(takteFuer(7201), 18000);
  assert.equal(takteFuer(86400 * 30), 18000);
  for (const unsinn of [-1, -7200, NaN, Infinity, -Infinity, '3600', null, undefined, {}]) assert.equal(takteFuer(unsinn), 0, String(unsinn));
});

test('Abwesenheit: unter 5 Minuten geschieht nichts, sonst genau ein Viertel der Zeit (Deckel 2 Stunden)', () => {
  const z = dorf();
  const vorher = kopie(z);
  const r = holeNach(z, 299);
  assert.equal(r.takte, 0);
  assert.deepEqual(r.zeilen, []);
  assert.deepEqual(z, vorher, 'nichts verändert');
  const t0 = z.zeit.takt;
  assert.equal(holeNach(z, 1200).takte, 3000);
  assert.equal(z.zeit.takt, t0 + 3000);
  const t1 = z.zeit.takt;
  assert.equal(holeNach(z, 5 * 3600).takte, 18000);
  assert.equal(z.zeit.takt, t1 + 18000);
});

test('Abwesenheit: Zeitpunkt merken, einmal verbrauchen; Uhr zurückgestellt → nichts', () => {
  const z = dorf();
  const t0 = 1765800000000;
  assert.equal(rueckkehr(z, t0), 0, 'ohne gemerkten Zeitpunkt');
  merkeAbreise(z, t0);
  assert.equal(z.abwesenheit.weg, t0);
  assert.equal(rueckkehr(z, t0 + 1800e3), 1800);
  assert.equal(z.abwesenheit.weg, null);
  assert.equal(rueckkehr(z, t0 + 1900e3), 0, 'zweimal hintereinander zurück zählt nicht doppelt');
  /* zweimal hintereinander zurück, je mit Nachholen: die Zeit kommt nur einmal */
  merkeAbreise(z, t0);
  const a = holeNach(z, rueckkehr(z, t0 + 3600e3));
  const b = holeNach(z, rueckkehr(z, t0 + 3600e3));
  assert.equal(a.takte, 9000);
  assert.equal(b.takte, 0);
  /* Uhr zurückgestellt */
  merkeAbreise(z, t0);
  assert.equal(rueckkehr(z, t0 - 60e3), 0);
  assert.equal(z.abwesenheit.weg, null, 'auch ein unsinniger Zeitpunkt wird verbraucht');
  /* unsinniger gemerkter Wert (kaputter Stand) */
  z.abwesenheit.weg = 'gestern';
  assert.equal(rueckkehr(z, t0), 0);
  z.abwesenheit = 17;
  assert.equal(rueckkehr(z, t0), 0);
  assert.deepEqual(z.abwesenheit, { weg: null });
});

test('Abwesenheit: der gemerkte Zeitpunkt übersteht Speichern und Laden', () => {
  const z = dorf();
  merkeAbreise(z, 1000);
  const geladen = pruefeStand(JSON.stringify(z));
  assert.ok(geladen);
  assert.equal(geladen.abwesenheit.weg, 1000);
  assert.equal(rueckkehr(geladen, 1000 + 600e3), 600);
});

test('Abwesenheit: Spielstand ohne die neuen Felder lädt, spielt weiter und holt nach', () => {
  const z = dorf();
  const alt = kopie(z);
  delete alt.abwesenheit;
  assert.ok(!('abwesenheit' in alt));
  const geladen = pruefeStand(JSON.stringify(alt));
  assert.ok(geladen, 'alter Stand lädt');
  spuleVor(geladen, 200);
  assert.equal(rueckkehr(geladen, Date.now()), 0, 'kein Zeitpunkt → nichts');
  assert.deepEqual(stand(geladen), { weg: null });
  const r = holeNach(geladen, 900);
  assert.equal(r.takte, 2250);
  const m = migriere(kopie(geladen));
  assert.ok(m);
});

test('Abwesenheit: Im Tutorial und mitten im Kampf wird nichts nachgeholt', () => {
  const z = neuerZustand();
  assert.equal(imTutorial(z), true, 'neues Spiel: noch nicht begrüßt');
  assert.equal(holeNach(z, 3600).takte, 0);
  z.statistik.bedienung = { begruesst: 1, tutorial: 3 };
  assert.equal(holeNach(z, 3600).takte, 0, 'Kapitel 1 offen');
  assert.equal(kannNachholen(z).grund, 'tutorial');
  z.statistik.bedienung.tutorial = 'fertig';
  assert.equal(imTutorial(z), false);
  const alt = { begruesst: 1 };                       // alter Stand aus der Zeit vor dem Tutorial
  z.statistik.bedienung = alt;
  assert.equal(imTutorial(z), false);
  const k = dorf();
  k.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: k.zeit.takt, staerke: 5, erster: false, phase: 'gefecht', kampfSaat: 1, angekommen: k.zeit.takt };
  assert.equal(kannNachholen(k).grund, 'kampf');
  assert.equal(holeNach(k, 3600).takte, 0);
});

/* ------------------------------------------------------------------ Gespeicherter Stand nie abwesend */

test('Abwesenheit: istAbwesend nur während des Nachholens, nie im gespeicherten Stand', () => {
  const z = dorf();
  assert.equal(istAbwesend(z), false);
  let gesehen = 0, imStand = 0;
  const ab = bus.an('tag-begonnen', () => {
    gesehen += istAbwesend(z) ? 1 : 0;
    const text = JSON.stringify(z);
    if (text.includes('"abwesend"') || JSON.parse(text).abwesend !== undefined) imStand++;
    if (!wirdNachgeholt()) imStand++;
    assert.ok(Number.isFinite(abreiseZufriedenheit(z)));
    const geladen = pruefeStand(text);              // ein Stand, der mitten im Nachholen gespeichert würde
    if (!geladen || istAbwesend(geladen)) imStand++;
  });
  try { holeNach(z, 7200); } finally { ab(); }
  assert.ok(gesehen >= 7, 'während des Nachholens ist das Dorf „abwesend“');
  assert.equal(imStand, 0);
  assert.equal(istAbwesend(z), false);
  assert.equal(wirdNachgeholt(), false);
  assert.equal(abreiseZufriedenheit(z), -Infinity);
  assert.ok(!JSON.stringify(z).includes('"abwesend"'));
  assert.ok(!istAbwesend(JSON.parse(JSON.stringify(z))));
});

/* ------------------------------------------------------------------ Nichts Schlimmes: Invarianten */

test('Abwesenheit: Invarianten über viele Saaten – nichts Schlimmes geschieht (und ohne Abwesenheit schon)', () => {
  let schlimmOhne = 0, faelle = 0;
  const arten = {};
  for (let saat = 1; saat <= 14; saat++) {
    const z = gefahr(saat);
    const kontrolle = kopie(z);
    const vor = bild(z);
    const { wert: r, ereignisse } = lausche(LAUSCHEN, () => holeNach(z, 7200));
    const nach = bild(z);
    const tag = `Saat ${saat}`;
    assert.equal(r.takte, 18000, tag);
    assert.deepEqual(schlimme(ereignisse).map(e => e.name), [], tag + ': schlimme Ereignisse');
    assert.ok(nach.einwohner >= vor.einwohner, tag + ': nie weniger Einwohner');
    assert.ok(nach.zufrieden >= vor.zufrieden, tag + ': Zufriedenheit nicht tiefer');
    for (const id of vor.tribut) assert.ok(nach.tribut.includes(id), tag + ': Tributpflichtiger verloren: ' + id);
    assert.deepEqual(nach.herren, vor.herren, tag + ': keine neue Unterwerfung');
    assert.deepEqual(nach.haltung, vor.haltung, tag + ': niemand wird feindlich oder fällt ab');
    assert.deepEqual(nach.droht, vor.droht, tag + ': Drohungen verschieben sich');
    assert.deepEqual(nach.ueberfall, vor.ueberfall, tag + ': kein Überfall trifft ein oder beginnt, ein angekündigter verschiebt sich');
    if (vor.feldzug) {
      assert.deepEqual(nach.feldzug, { ziel: vor.feldzug.ziel, phase: 'hin' }, tag + ': die Armee wartet vor dem Ziel');
      assert.ok(feldzugInfo(z).restTakte === 0);
      arten.feldzug = (arten.feldzug || 0) + 1;
    }
    if (vor.ueberfall) arten.ueberfall = (arten.ueberfall || 0) + 1;
    if (Object.keys(vor.droht).length) arten.droht = (arten.droht || 0) + 1;
    /* Gegenprobe: dasselbe Dorf ohne Abwesenheit gespielt */
    const k = lausche(LAUSCHEN, () => spuleVor(kontrolle, 18000));
    schlimmOhne += schlimme(k.ereignisse).length;
    if (process.env.ABW_ZAHLEN) console.log(tag, JSON.stringify(vor.feldzug), JSON.stringify(vor.ueberfall), schlimme(k.ereignisse).map(e => e.name === 'meldung' ? 'wegzug' : e.name).join(','));
    faelle++;
  }
  assert.ok(arten.feldzug >= 2 && arten.ueberfall >= 2 && arten.droht >= 2, 'die Lagen kommen vor: ' + JSON.stringify(arten));
  assert.ok(schlimmOhne >= faelle, `ohne Abwesenheit wäre viel geschehen (${schlimmOhne} schlimme Ereignisse in ${faelle} Lagen)`);
});

test('Abwesenheit: ein wartender Feldzug kämpft gleich danach normal', () => {
  let geprueft = 0;
  for (let saat = 1; saat <= 30 && geprueft < 3; saat++) {
    const z = gefahr(saat);
    if (!z.welt.feldzug) continue;
    const ziel = z.welt.feldzug.ziel;
    const vergleich = kopie(z);
    holeNach(z, 7200);
    assert.equal(z.welt.feldzug.phase, 'hin');
    assert.ok(z.zeit.takt > z.welt.feldzug.ankunft);
    const { ereignisse } = lausche(['feldzug-angekommen', 'feldzug-kampf'], () => spielTakt(z));
    assert.deepEqual(ereignisse.map(e => e.name), ['feldzug-angekommen', 'feldzug-kampf'], 'der Kampf beginnt beim ersten Takt mit dem Spieler');
    assert.equal(z.welt.feldzug ? z.welt.feldzug.phase : 'heim', z.welt.feldzug ? 'zurueck' : 'heim');
    /* derselbe Feldzug ohne Abwesenheit: kämpft bei seiner Ankunft, gleiche Armee, gleiches Ziel */
    const k = lausche(['feldzug-kampf'], () => spuleVor(vergleich, vergleich.welt.feldzug.ankunft - vergleich.zeit.takt + 1));
    assert.equal(k.ereignisse.length, 1);
    assert.equal(k.ereignisse[0].daten.bericht.volk, ziel);
    assert.deepEqual(k.ereignisse[0].daten.bericht.gruppen.haupt?.trupps, ereignisse[1].daten.bericht.gruppen.haupt?.trupps);
    geprueft++;
  }
  assert.ok(geprueft >= 1, 'mindestens eine Lage mit Feldzug');
});

test('Abwesenheit: heimkehrende Armee und Späher kommen an, fälliger Tribut kommt an', () => {
  const z = dorf();
  const w = z.welt;
  w.erster.stand = 'vorbei';
  /* Tribut: zwei Völker, eine Jahreszeit beginnt in einem halben Tag */
  for (const id of ['etrusker', 'roemer']) Object.assign(w.voelker[id], { haltung: 'tribut', loyalitaet: 50 });
  const tage = Math.ceil(z.zeit.takt / TAKTE_PRO_TAG / 6) * 6 + 6;
  z.zeit.takt = tage * TAKTE_PRO_TAG - 1200;
  w.tag = Math.floor(z.zeit.takt / TAKTE_PRO_TAG);
  for (const ware of ['weizen', 'ton', 'brot', 'bretter']) z.lager[ware] = 0;
  /* Armee auf dem Heimweg (als Feldzug in Phase 'zurueck' mit einem Soldaten) und ein Späher */
  const soldat = z.einwohner.find(e => e.rolle === 'soldat');
  z.einwohner.splice(z.einwohner.indexOf(soldat), 1);
  w.feldzug = { ziel: 'gallier', phase: 'zurueck', start: 0, ankunft: z.zeit.takt - 10, heimkehr: z.zeit.takt + 500, reisetage: 2, weg: 'land',
    trupps: { [soldat.einheit]: 1 }, formation: 'linie', proviant: { bedarf: 0, mit: 0, faktor: 1 }, leute: [soldat], beute: { muenzen: 7 } };
  richteWeltEin(z);
  const spaeher = z.einwohner.find(e => e.rolle === 'frei' || e.rolle === 'arbeiter');
  z.einwohner.splice(z.einwohner.indexOf(spaeher), 1);
  w.spaeher.push({ volk: 'iberer', start: z.zeit.takt - 100, ankunft: z.zeit.takt + 100, rueckkehr: z.zeit.takt + 700, einwohner: spaeher });
  const vorher = einwohnerZahl(z);
  const { wert: r, ereignisse } = lausche(['tribut-erhalten', 'feldzug-heimgekehrt', 'spaeher-zurueck'], () => holeNach(z, 3600));
  assert.deepEqual(ereignisse.map(e => e.name).sort(), ['feldzug-heimgekehrt', 'spaeher-zurueck', 'tribut-erhalten']);
  assert.equal(w.feldzug, null);
  assert.ok(z.einwohner.includes(soldat) && z.einwohner.includes(spaeher));
  assert.ok(einwohnerZahl(z) >= vorher + 2);
  assert.ok(z.lager.ton >= 10, 'Tribut im Lager');
  assert.ok(r.zeilen.some(t => t.startsWith('Tribut:')), r.zeilen.join(' | '));
  assert.ok(r.zeilen.length <= 6);
});

/* ------------------------------------------------------------------ Gleich wie normales Spielen */

test('Abwesenheit: in Stücken nachgeholt ergibt genau dasselbe wie auf einmal', () => {
  const a = gefahr(3), b = kopie(a);
  b.statistik.bedienung = { ...a.statistik.bedienung };
  const ra = holeNach(a, 5000);
  const auftrag = beginneNachholen(b, 5000);
  assert.ok(istAbwesend(b));
  while (!auftrag.schritt(997)) assert.ok(istAbwesend(b));
  const rb = auftrag.ende();
  assert.equal(istAbwesend(b), false);
  assert.deepEqual(rb.zeilen, ra.zeilen);
  assert.deepEqual(b, a);
  assert.equal(auftrag.ende(), rb, 'ein zweites ende() rechnet nichts mehr');
});

/* Nur das Dorf, ohne Welt (taktWelt fehlt) – wie kern/spiel.js spielTakt sonst */
function dorfTakt(z) {
  taktZeit(z); taktBauen(z); taktRodung(z); taktProduktion(z); taktMilitaer(z);
  taktEinwohner(z); taktZufriedenheit(z); taktMiete(z); taktAuftraege(z);
}

test('Abwesenheit: das Dorf arbeitet beim Nachholen genau wie beim normalen Spielen (Vergleich ohne Welt)', () => {
  for (const saat of [11, 12, 13]) {
    const z = dorf(saat);
    z.welt.erster.stand = 'vorbei';
    Object.assign(z.lager, { brot: 400, weizen: 200 });   // genug Essen: die Zufriedenheit fällt auch normal nicht
    const ohneWelt = kopie(z);
    const sekunden = 1800, n = takteFuer(sekunden);
    let tiefster = ohneWelt.zufriedenheit.wert;
    for (let i = 0; i < n; i++) { dorfTakt(ohneWelt); tiefster = Math.min(tiefster, ohneWelt.zufriedenheit.wert); }
    assert.ok(tiefster >= z.zufriedenheit.wert, 'Voraussetzung: auch ohne Abwesenheit sinkt die Zufriedenheit nicht');
    const r = holeNach(z, sekunden);
    assert.equal(r.takte, n);
    assert.deepEqual(z.lager, ohneWelt.lager, `Saat ${saat}: Lager gleich`);
    assert.equal(z.einwohner.length, ohneWelt.einwohner.length);
    assert.deepEqual(z.gebaeude, ohneWelt.gebaeude);
    assert.deepEqual(z.statistik.produktion, ohneWelt.statistik.produktion);
  }
});

/* ------------------------------------------------------------------ Was das Fenster sagt */

test('Abwesenheit: Zeilen – Dauer zuerst, höchstens sechs, Gebautes, Hergestelltes, Ausgebildetes, Zuzug', () => {
  const z = dorf();
  z.welt.erster.stand = 'vorbei';
  z.zufriedenheit.wert = 90;
  /* eine Baustelle, die bald fertig wird, und eine Wache in der Ausbildung */
  const haus = z.gebaeude.find(g => g.typ === 'haus');
  haus.status = 'bau'; haus.rest = 50;
  const { wert: r, ereignisse } = lausche(['abwesenheit'], () => holeNach(z, 4000));
  assert.equal(ereignisse.length, 1, 'Ereignis abwesenheit');
  assert.deepEqual(ereignisse[0].daten, { takte: r.takte, zeilen: r.zeilen });
  assert.ok(r.nennenswert);
  assert.ok(r.zeilen.length >= 2 && r.zeilen.length <= 6, r.zeilen.join(' | '));
  assert.equal(r.symbole.length, r.zeilen.length);
  assert.match(r.zeilen[0], /^Du warst 1 Std\. 7 Min\. weg\. Dein Dorf hat 17 Minuten \(4 Tage\) weitergearbeitet\.$/);
  assert.ok(r.zeilen.some(t => /^Fertig: .*Haus/.test(t)), r.zeilen.join(' | '));
  assert.ok(r.zeilen.some(t => t.startsWith('Hergestellt: ')), r.zeilen.join(' | '));
  const her = r.zeilen.find(t => t.startsWith('Hergestellt: '));
  assert.ok(her.split(', ').length <= 3, 'die größten Posten');
  for (const t of r.zeilen) assert.ok(t.length <= 110, 'kurz: ' + t);
});

test('Abwesenheit: wenn nichts Nennenswertes geschah, kein Fenster (nennenswert false)', () => {
  const z = neuerZustand();
  bereit(z);
  z.gebaeude = z.gebaeude.filter(g => g.typ === 'forum');
  for (const e of z.einwohner) { e.arbeit = null; e.rolle = 'frei'; }
  z.zufriedenheit.wert = 50;
  const r = holeNach(z, 600);
  assert.equal(r.takte, 1500);
  assert.equal(r.nennenswert, false, r.zeilen.join(' | '));
  assert.equal(r.zeilen.length, 1);
});

test('Abwesenheit: Zufriedenheit fällt nicht, niemand zieht weg, auch wenn das Essen ausgeht', () => {
  const z = dorf(5);
  z.welt.erster.stand = 'vorbei';
  for (const ware of ['brot', 'weizen', 'mehl', 'fisch']) z.lager[ware] = 0;
  z.zufriedenheit.wert = 38;                          // schon unter der Wegzug-Grenze
  const kontrolle = kopie(z);
  const vorher = einwohnerZahl(z);
  const { ereignisse } = lausche(['meldung'], () => holeNach(z, 7200));
  assert.ok(!ereignisse.some(e => e.daten.code === 'einwohner-zieht-weg'));
  assert.ok(einwohnerZahl(z) >= vorher);
  assert.ok(z.zufriedenheit.wert >= 38);
  const k = lausche(['meldung'], () => spuleVor(kontrolle, 18000));
  const weg = k.ereignisse.filter(e => e.daten.code === 'einwohner-zieht-weg').length;
  assert.ok(weg > 0 || kontrolle.zufriedenheit.wert < 38, `Gegenprobe: ohne Abwesenheit ziehen Leute weg oder die Zufriedenheit sinkt (${weg}, ${kontrolle.zufriedenheit.wert})`);
});
