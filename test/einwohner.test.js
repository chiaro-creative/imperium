import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, geaendert, erzeugeGebaeude } from '../src/kern/zustand.js';
import { spuleVor, spielTakt, schlafeBisMorgen } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../src/kern/zeit.js';
import { KACHEL, KARTE } from '../src/kern/konstanten.js';
import { kachelVon, tuer } from '../src/kern/raster.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { REGELN } from '../src/daten/regeln.js';

/* Diese Datei prüft den Mechanismus „Umzugszeit“ (Gebäude ruht nach dem Versetzen). Im Spiel steht die Zeit
   seit 14.12.2026 auf 0 (Versetzen geht sofort); hier gelten die früheren Werte, damit der Mechanismus geprüft bleibt.
   Dass es im Spiel sofort geht, prüft test/versetzen-sofort.test.js. */
REGELN.umzugTakte = 1200;
REGELN.umzugMauerTakte = 2400;
import { VOLK } from '../src/daten/volk.js';
import { taktEinwohner, einwohnerZahl, wohnplaetze, freieArbeiter, arbeitsplaetzeGesamt, besetzung } from '../src/dorf/einwohner.js';
import { istStrasse } from '../src/dorf/wege.js';
import { reisseAb, versetze } from '../src/dorf/bauen.js';
import { setzeBetrieb } from '../src/dorf/produktion.js';
import { bildeAus } from '../src/dorf/militaer.js';
import { stelle, strasse, einwohnerAuf, stelleUhr, kopie, lausche, unstimmig, falschStehende, kleinesDorf, grossesDorf } from './dorf-b-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

const typ = (z, name) => z.gebaeude.find(g => g.typ === name);
const nurEinwohner = (z, n) => { for (let i = 0; i < n; i++) { z.zeit.takt++; taktEinwohner(z); } };

/* ------------------------------------------------------------------ Zahlen und Wohnungen */

test('Einwohner: Startdorf hat 6 Einwohner, 8 Wohnplätze, niemand arbeitet', () => {
  const z = neuerZustand();
  taktEinwohner(z);
  assert.equal(einwohnerZahl(z), 6);
  assert.equal(wohnplaetze(z), 8);
  assert.equal(freieArbeiter(z), 6);
  assert.equal(arbeitsplaetzeGesamt(z), 0);
  assert.ok(z.einwohner.every(e => e.heim != null), 'jeder hat ein Heim');
  const jeHaus = {};
  for (const e of z.einwohner) jeHaus[e.heim] = (jeHaus[e.heim] || 0) + 1;
  for (const id in jeHaus) assert.ok(jeHaus[id] <= 4, 'kein Haus ist überbelegt');
});

test('Einwohner: Wohnplätze zählen nur fertige Häuser und wachsen mit der Stufe', () => {
  const z = neuerZustand();
  const baustelle = erzeugeGebaeude(z, 'haus', 17, 17, 'bau');
  assert.equal(wohnplaetze(z), 8, 'ein Haus im Bau zählt nicht');
  baustelle.status = 'aktiv'; geaendert(z);
  assert.equal(wohnplaetze(z), 12);
  baustelle.stufe = 2; geaendert(z);
  assert.equal(wohnplaetze(z), 14);
});

test('Einwohner: wird ein Haus abgerissen, ziehen die Bewohner in ein anderes – wer keinen Platz findet, bleibt ohne Heim', () => {
  const z = neuerZustand();
  taktEinwohner(z);
  const haus = typ(z, 'haus');
  assert.equal(reisseAb(z, haus.id).ok, true);
  nurEinwohner(z, 2);
  assert.equal(wohnplaetze(z), 4);
  const anderes = typ(z, 'haus').id;
  assert.equal(z.einwohner.filter(e => e.heim === anderes).length, 4);
  assert.equal(z.einwohner.filter(e => e.heim == null).length, 2);
  assert.ok(z.einwohner.every(e => e.heim == null || e.heim === anderes));
  stelle(z, 'haus', 17, 17);
  nurEinwohner(z, 2);
  assert.ok(z.einwohner.every(e => e.heim != null), 'mit einem neuen Haus hat wieder jeder ein Heim');
});

/* ------------------------------------------------------------------ Arbeitsverteilung */

test('Arbeit: freie Einwohner besetzen offene Stellen von selbst – und zählen sofort, nicht erst bei Ankunft', () => {
  const z = neuerZustand();
  const g = stelle(z, 'holzfaeller', 33, 17);            // weit weg von allen
  z.zeit.takt++; taktEinwohner(z);
  assert.equal(g.arbeiter.length, 1);
  const e = z.einwohner.find(e => e.id === g.arbeiter[0]);
  assert.equal(e.rolle, 'arbeiter');
  assert.equal(e.arbeit, g.id);
  assert.notEqual(e.drin, g.id, 'er ist noch unterwegs');
  assert.deepEqual(besetzung(z, g), { ist: 1, soll: 1 });
  assert.equal(freieArbeiter(z), 5);
  assert.equal(arbeitsplaetzeGesamt(z), 1);
  assert.deepEqual(unstimmig(z), []);
});

test('Arbeit: Essen und Wirt zuerst, dann Baustoffe, dann der Rest', () => {
  const z = neuerZustand();
  z.einwohner.length = 4;
  const taverne = stelle(z, 'taverne', 17, 17);
  const saege = stelle(z, 'saegewerk', 20, 17);
  const holz = stelle(z, 'holzfaeller', 23, 17);
  const muehle = stelle(z, 'muehle', 26, 17);
  const baecker = stelle(z, 'baeckerei', 29, 17);
  z.zeit.takt++; taktEinwohner(z);
  assert.equal(muehle.arbeiter.length, 1, 'Mühle (Essen) ist besetzt');
  assert.equal(baecker.arbeiter.length, 1, 'Bäckerei (Essen) ist besetzt');
  assert.equal(taverne.arbeiter.length, 1, 'die Taverne bekommt ihren Wirt (ohne ihn kein Vergnügen, kein Zuzug)');
  assert.equal(saege.arbeiter.length + holz.arbeiter.length, 1, 'der Vierte geht zu den Baustoffen');
  assert.equal(freieArbeiter(z), 0);
  assert.deepEqual(unstimmig(z), []);
});

test('Arbeit: Betriebe mit zwei Plätzen werden erst alle einmal besetzt, dann aufgefüllt', () => {
  const z = neuerZustand();
  z.forum.stufe = 3; geaendert(z);
  z.einwohner.length = 3;
  const a = stelle(z, 'mine', 17, 17), b = stelle(z, 'mine', 20, 17);
  z.zeit.takt++; taktEinwohner(z);
  assert.deepEqual([a.arbeiter.length, b.arbeiter.length].sort(), [1, 2]);
  assert.deepEqual(besetzung(z, a).soll, 2);
});

test('Arbeit: Baustellen, pausierte und versetzte Betriebe bekommen niemanden', () => {
  const z = neuerZustand();
  const bau = erzeugeGebaeude(z, 'muehle', 17, 17, 'bau');
  const pause = stelle(z, 'baeckerei', 20, 17); pause.an = false;
  const umzug = stelle(z, 'saegewerk', 23, 17); umzug.status = 'umzug'; umzug.rest = 500;
  nurEinwohner(z, 3);
  assert.deepEqual([bau.arbeiter.length, pause.arbeiter.length, umzug.arbeiter.length], [0, 0, 0]);
  assert.equal(arbeitsplaetzeGesamt(z), 0);
  assert.deepEqual(besetzung(z, pause), { ist: 0, soll: 1 });
  assert.equal(freieArbeiter(z), 6);
});

test('Arbeit: Abriss, Pause und Umzug machen die Arbeiter frei – auch wenn niemand Bescheid sagt', () => {
  const z = neuerZustand();
  const a = stelle(z, 'holzfaeller', 17, 17), b = stelle(z, 'muehle', 20, 17), c = stelle(z, 'baeckerei', 23, 17), d = stelle(z, 'saegewerk', 26, 17);
  nurEinwohner(z, 2);
  assert.equal(freieArbeiter(z), 2);
  /* hart, ohne die Aktionen von Dorf A: einfach aus dem Zustand nehmen bzw. umstellen */
  z.gebaeude.splice(z.gebaeude.indexOf(a), 1); geaendert(z);
  b.an = false;
  c.status = 'umzug'; c.rest = 300; geaendert(z);
  nurEinwohner(z, 1);
  assert.deepEqual(unstimmig(z), []);
  assert.equal(freieArbeiter(z), 5);
  assert.deepEqual([b.arbeiter.length, c.arbeiter.length, d.arbeiter.length], [0, 0, 1]);
  assert.ok(z.einwohner.every(e => e.arbeit !== a.id), 'niemand arbeitet mehr im abgerissenen Betrieb');
  /* und wieder zurück: alles wird neu besetzt */
  b.an = true; c.status = 'aktiv'; c.rest = 0; geaendert(z);
  nurEinwohner(z, 1);
  assert.deepEqual([b.arbeiter.length, c.arbeiter.length, d.arbeiter.length], [1, 1, 1]);
  assert.deepEqual(unstimmig(z), []);
});

test('Arbeit: die Aktionen von Dorf A (abreißen, pausieren, versetzen, ausbilden) lassen alles stimmig', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; z.lager.bretter = 50; geaendert(z);
  einwohnerAuf(z, 20, 28); einwohnerAuf(z, 21, 28);       // 8 Einwohner: beide Häuser voll, es zieht niemand zu
  const a = stelle(z, 'holzfaeller', 17, 17), b = stelle(z, 'muehle', 20, 17), c = stelle(z, 'baeckerei', 23, 17);
  const d = stelle(z, 'saegewerk', 26, 17), e = stelle(z, 'steinbruch', 29, 17), f = stelle(z, 'taverne', 33, 17);
  stelle(z, 'kaserne', 17, 20);
  spuleVor(z, 300);
  assert.equal(freieArbeiter(z), 2);
  assert.deepEqual(unstimmig(z), []);
  assert.equal(reisseAb(z, a.id).ok, true);
  assert.equal(setzeBetrieb(z, b.id, false).ok, true);
  assert.equal(versetze(z, c.id, 23, 21).ok, true);
  spuleVor(z, 1);
  assert.deepEqual(unstimmig(z), []);
  assert.equal(freieArbeiter(z), 5);
  /* vier Rekruten: Die Kaserne nimmt zuerst Freie. Solange sie ausgebildet werden, arbeiten sie nirgends. */
  for (let i = 0; i < 4; i++) assert.equal(bildeAus(z, 'wache').ok, true);
  spuleVor(z, 1);
  assert.deepEqual(unstimmig(z), []);
  assert.equal(freieArbeiter(z), 1);
  spuleVor(z, 1500);
  assert.deepEqual(unstimmig(z), []);
  assert.equal(z.einwohner.length, 8);
  const soldaten = z.einwohner.filter(k => k.rolle === 'soldat');
  assert.equal(soldaten.length, 4);
  assert.ok(soldaten.every(k => k.arbeit == null && k.einheit === 'wache'));
  assert.equal(d.arbeiter.length + e.arbeiter.length + f.arbeiter.length, 3, 'wer Arbeit hatte, hat sie behalten');
  assert.equal(c.status, 'aktiv', 'der Umzug ist vorbei');
  assert.equal(c.arbeiter.length, 1, 'der letzte Freie arbeitet jetzt in der versetzten Bäckerei');
  assert.equal(b.arbeiter.length, 0, 'die pausierte Mühle bleibt leer');
  assert.equal(freieArbeiter(z), 0);
});

test('Arbeit: wird ein Arbeiter Soldat, ohne dass ihn jemand aus der Liste nimmt, räumt der Takt auf', () => {
  const z = neuerZustand();
  const g = stelle(z, 'muehle', 17, 17);
  nurEinwohner(z, 1);
  const e = z.einwohner.find(e => e.id === g.arbeiter[0]);
  e.rolle = 'soldat'; e.einheit = 'wache';
  nurEinwohner(z, 1);
  assert.equal(e.arbeit, null);
  assert.equal(g.arbeiter.length, 1, 'ein anderer hat die Stelle übernommen');
  assert.notEqual(g.arbeiter[0], e.id);
  assert.deepEqual(unstimmig(z), []);
});

test('Arbeit: kaputte Listen und IDs, die es nicht mehr gibt, bringen den Takt nicht aus dem Tritt', () => {
  const z = neuerZustand();
  const g = stelle(z, 'muehle', 17, 17), h = stelle(z, 'baeckerei', 20, 17);
  nurEinwohner(z, 1);
  g.arbeiter = [9999, g.arbeiter[0], g.arbeiter[0]];      // gibt es nicht, doppelt
  delete h.arbeiter;                                       // Liste fehlt ganz
  z.einwohner[5].arbeit = 4242; z.einwohner[5].rolle = 'arbeiter';   // Arbeitsplatz gibt es nicht
  z.einwohner[4].heim = 777;                               // Haus gibt es nicht
  z.einwohner[3].drin = 555; z.einwohner[3].sichtbar = false;        // steckt in einem Gebäude, das es nicht gibt
  assert.doesNotThrow(() => nurEinwohner(z, 3));
  assert.deepEqual(unstimmig(z), []);
  assert.ok(z.einwohner.every(e => e.heim == null || z.gebaeude.some(k => k.id === e.heim)));
  assert.equal(z.einwohner[3].sichtbar, true);
  assert.equal(g.arbeiter.length, 1);
  assert.equal(h.arbeiter.length, 1);
});

test('Arbeit: Einwohner ohne die eigenen Felder (frisch angelegt, alter Spielstand) laufen einfach mit', () => {
  const z = neuerZustand();
  const neu = einwohnerAuf(z, 20, 28);
  assert.equal(neu.bis, undefined);
  spuleVor(z, 50);
  assert.equal(typeof neu.bis, 'number');
  assert.equal(neu.fort, false);
  assert.deepEqual(kopie(z), z, 'der Zustand ist reines JSON');
});

test('Arbeit: ist der Betrieb nicht erreichbar, zählt der Arbeiter trotzdem – und niemand sucht jeden Takt neu', () => {
  const z = neuerZustand();
  const g = stelle(z, 'holzfaeller', 17, 17);
  for (let x = 16; x <= 19; x++) for (let y = 16; y <= 20; y++) {
    if (x >= 17 && x <= 18 && y >= 17 && y <= 19) continue;       // Betrieb und die Kachel vor der Tür bleiben frei
    stelle(z, 'palisade', x, y);
  }
  stelle(z, 'palisade', 17, 19);
  spuleVor(z, 600);
  assert.equal(g.arbeiter.length, 1, 'die Wirtschaft hängt nicht am Laufweg');
  const e = z.einwohner.find(e => e.id === g.arbeiter[0]);
  assert.notEqual(e.drin, g.id);
  assert.deepEqual(falschStehende(z), []);
  const t0 = performance.now();
  spuleVor(z, 2000);
  assert.ok(performance.now() - t0 < 1500, '2000 Takte bleiben billig');
});

/* ------------------------------------------------------------------ Bewegung */

test('Gehen: etwa 20 Weltpixel je Sekunde, auf der Straße schneller, nie Sprünge', () => {
  const z = neuerZustand();
  z.einwohner.length = 1;
  const e = z.einwohner[0];
  const g = stelle(z, 'holzfaeller', 33, 17);
  let weg = 0, takteWiese = 0, wegWiese = 0, takteStrasse = 0, wegStrasse = 0, groesster = 0;
  for (let i = 0; i < 900 && e.drin !== g.id; i++) {
    const vx = e.x, vy = e.y, aufStrasse = istStrasse(z, kachelVon(e.x), kachelVon(e.y));
    spielTakt(z);
    const d = Math.hypot(e.x - vx, e.y - vy);
    weg += d; groesster = Math.max(groesster, d);
    if (e.aktion === 'geht' && d > 0) { if (aufStrasse) { takteStrasse++; wegStrasse += d; } else { takteWiese++; wegWiese += d; } }
  }
  assert.equal(e.drin, g.id, 'er ist am Arbeitsplatz angekommen');
  assert.equal(e.sichtbar, false);
  assert.equal(e.aktion, 'arbeitet');
  assert.ok(weg > 300, 'er ist wirklich gelaufen');
  const max = VOLK.gehen.tempo * (1 + VOLK.gehen.streuung) * REGELN.wegTempo + 0.01;
  assert.ok(groesster <= max, 'größter Schritt ' + groesster.toFixed(2) + ' ≤ ' + max.toFixed(2));
  const jeTaktWiese = wegWiese / takteWiese;
  assert.ok(jeTaktWiese > 1.6 && jeTaktWiese < 2.4, 'auf der Wiese ' + jeTaktWiese.toFixed(2) + ' Weltpixel je Takt');
  if (takteStrasse > 5) assert.ok(wegStrasse / takteStrasse > jeTaktWiese * 1.3, 'auf der Straße deutlich schneller');
});

test('Gehen: die Blickrichtung folgt dem Weg', () => {
  const z = neuerZustand();
  z.einwohner.length = 1;
  const e = z.einwohner[0];
  e.x = 20 * KACHEL + 16; e.y = 28 * KACHEL + 16;
  stelle(z, 'holzfaeller', 32, 29);                       // Tür unten: erst nach rechts die Straße entlang
  const gesehen = new Set();
  for (let i = 0; i < 400 && e.drin == null; i++) { spielTakt(z); if (e.aktion === 'geht') gesehen.add(e.richtung); }
  assert.ok(gesehen.has(2), 'er schaut beim Gehen nach rechts');
  assert.ok([...gesehen].every(r => r >= 0 && r <= 3));
});

/* ------------------------------------------------------------------ Tagesablauf */

test('Tagesablauf über zwei Spieltage: niemand steht in einem Gebäude, niemand verlässt die Karte, alles bleibt stimmig', () => {
  const z = kleinesDorf();
  const gesehen = { traegt: 0, arbeitetDrin: 0, arbeitetDraussen: 0, plaudert: 0, inTaverne: 0, schlaeft: 0, geht: 0 };
  const taverne = typ(z, 'taverne');
  const warAmArbeitsplatz = new Set(), hatGetragen = new Set();
  let groessterSchritt = 0;
  const vorher = new Map();
  for (let i = 0; i < 2 * TAKTE_PRO_TAG; i++) {
    for (const e of z.einwohner) vorher.set(e.id, { x: e.x, y: e.y, sichtbar: e.sichtbar });
    spielTakt(z);
    const falsch = falschStehende(z);
    if (falsch.length) assert.fail(falsch.join('\n'));
    for (const e of z.einwohner) {
      const v = vorher.get(e.id);
      if (v && v.sichtbar && e.sichtbar) groessterSchritt = Math.max(groessterSchritt, Math.hypot(e.x - v.x, e.y - v.y));
      if (e.aktion === 'traegt') { gesehen.traegt++; hatGetragen.add(e.id); assert.ok(e.traegt, 'wer trägt, trägt eine Ware'); }
      if (e.aktion === 'arbeitet') { if (e.sichtbar) gesehen.arbeitetDraussen++; else gesehen.arbeitetDrin++; }
      if (e.aktion === 'plaudert') gesehen.plaudert++;
      if (e.aktion === 'schlaeft') { gesehen.schlaeft++; assert.equal(e.sichtbar, false); assert.equal(e.drin, e.heim, 'geschlafen wird zu Hause'); }
      if (e.aktion === 'geht') gesehen.geht++;
      if (e.drin === taverne.id && e.arbeit !== taverne.id) gesehen.inTaverne++;
      if (e.rolle === 'arbeiter' && e.drin === e.arbeit) warAmArbeitsplatz.add(e.id);
      if (!e.sichtbar) assert.ok(e.drin != null, 'wer unsichtbar ist, ist in einem Gebäude');
      assert.ok(e.richtung >= 0 && e.richtung <= 3);
    }
    if (i % 200 === 0) assert.deepEqual(unstimmig(z), []);
  }
  assert.ok(groessterSchritt < 4.5, 'niemand springt (größter Schritt ' + groessterSchritt.toFixed(2) + ')');
  assert.ok(gesehen.traegt > 100, 'Waren werden sichtbar getragen (' + gesehen.traegt + ' Takte)');
  assert.ok(hatGetragen.size >= 2, 'mehrere Arbeiter tragen Waren');
  assert.ok(gesehen.arbeitetDrin > 2000, 'gearbeitet wird meist im Gebäude');
  assert.ok(gesehen.arbeitetDraussen > 100, 'manche arbeiten sichtbar (Feld, Holzfäller)');
  assert.ok(gesehen.plaudert > 100, 'es wird geplaudert (' + gesehen.plaudert + ')');
  assert.ok(gesehen.inTaverne > 50, 'abends geht es in die Taverne (' + gesehen.inTaverne + ')');
  assert.ok(gesehen.schlaeft > 2000, 'nachts wird geschlafen');
  const arbeiter = z.einwohner.filter(e => e.rolle === 'arbeiter');
  assert.ok(arbeiter.length >= 5);
  for (const e of arbeiter) {
    const g = z.gebaeude.find(g => g.id === e.arbeit);
    if (!GEBAEUDE[g.typ].feld) assert.ok(warAmArbeitsplatz.has(e.id), 'Arbeiter ' + e.id + ' war in seinem Betrieb (' + g.typ + ')');
  }
  assert.deepEqual(kopie(z), z, 'der Zustand ist reines JSON geblieben');
});

test('Tagesablauf: tief in der Nacht schlafen alle im eigenen Haus, am Morgen kommen sie versetzt heraus', () => {
  const z = kleinesDorf();
  spuleVor(z, Math.round(0.93 * TAKTE_PRO_TAG) - z.zeit.takt);
  assert.equal(zeitInfo(z).nacht, true);
  for (const e of z.einwohner) {
    assert.equal(e.aktion, 'schlaeft', 'Einwohner ' + e.id + ' schläft');
    assert.equal(e.sichtbar, false);
    assert.equal(e.drin, e.heim);
  }
  const wachzeiten = new Set(z.einwohner.map(e => e.wach));
  assert.ok(wachzeiten.size >= z.einwohner.length - 1, 'fast jeder steht zu einer anderen Zeit auf');
  for (const w of wachzeiten) assert.ok(w >= TAKTE_PRO_TAG && w <= TAKTE_PRO_TAG * (1 + VOLK.tag.aufstehSpanne) + 1);
  /* am Morgen: nach der Aufsteh-Spanne sind alle draußen oder bei der Arbeit */
  spuleVor(z, Math.round(1.09 * TAKTE_PRO_TAG) - z.zeit.takt);
  assert.ok(z.einwohner.every(e => e.aktion !== 'schlaeft'), 'niemand schläft mehr');
  assert.ok(z.einwohner.filter(e => e.sichtbar).length >= 2, 'man sieht Leute auf dem Weg');
});

test('Tagesablauf: nicht alle laufen gleichzeitig los', () => {
  const z = kleinesDorf();
  spuleVor(z, TAKTE_PRO_TAG - z.zeit.takt - 1);
  const start = new Map();
  for (let i = 0; i < 400; i++) {
    spielTakt(z);
    for (const e of z.einwohner) if (!start.has(e.id) && e.aktion !== 'schlaeft') start.set(e.id, z.zeit.takt);
  }
  assert.equal(start.size, z.einwohner.length, 'alle sind aufgestanden');
  const zeiten = [...start.values()];
  assert.ok(new Set(zeiten).size >= zeiten.length - 1, 'fast jeder zu einem anderen Takt');
  assert.ok(Math.max(...zeiten) - Math.min(...zeiten) > 30, 'über mehrere Sekunden verteilt');
});

test('Tagesablauf: wer abends in der Taverne war, liegt trotzdem vor dem Morgen im Bett', () => {
  const z = kleinesDorf();
  for (let tag = 0; tag < 4; tag++) {
    spuleVor(z, Math.round((tag + 0.97) * TAKTE_PRO_TAG) - z.zeit.takt);
    const wach = z.einwohner.filter(e => e.aktion !== 'schlaeft');
    assert.equal(wach.length, 0, 'Tag ' + tag + ': noch wach: ' + wach.map(e => e.id + ' ' + e.aktion).join(', '));
  }
});

test('Schlafen: die Nacht wird durchgerechnet, am Morgen stimmt alles', () => {
  const z = kleinesDorf();
  spuleVor(z, Math.round(0.78 * TAKTE_PRO_TAG) - z.zeit.takt);
  assert.equal(schlafeBisMorgen(z).ok, true);
  assert.equal(z.zeit.takt % TAKTE_PRO_TAG, 0);
  assert.deepEqual(unstimmig(z), []);
  assert.deepEqual(falschStehende(z), []);
  spuleVor(z, 300);
  assert.ok(z.einwohner.every(e => e.aktion !== 'schlaeft'));
});

test('Umbau: wer eingebaut wird, tritt heraus; wer unterwegs ist, sucht sich einen neuen Weg', () => {
  const z = neuerZustand();
  spuleVor(z, 200);
  /* mitten auf die Straße vor dem Forum ein Lager – dort stehen und gehen Leute */
  const auf = z.einwohner.filter(e => e.sichtbar).map(e => [kachelVon(e.x), kachelVon(e.y)]);
  assert.ok(auf.length > 0);
  const [kx, ky] = auf[0];
  for (let dx = 0; dx < 3; dx++) delete z.wege[(kx - 1 + dx) + ',' + ky];
  stelle(z, 'lager', kx - 1, ky);
  let schlimmster = 0;
  for (let i = 0; i < 60; i++) { spielTakt(z); schlimmster = Math.max(schlimmster, falschStehende(z).length); }
  assert.deepEqual(falschStehende(z), [], 'nach wenigen Sekunden steht niemand mehr im neuen Gebäude');
  spuleVor(z, 2400);
  assert.deepEqual(falschStehende(z), []);
});

test('Umbau: wird ein Gebäude versetzt oder abgerissen, in dem jemand ist, kommt er heraus', () => {
  const z = kleinesDorf();
  spuleVor(z, 700);
  const muehle = typ(z, 'muehle');
  const drin = z.einwohner.filter(e => e.drin === muehle.id);
  z.gebaeude.splice(z.gebaeude.indexOf(muehle), 1); geaendert(z);
  spuleVor(z, 1);
  for (const e of drin) { assert.equal(e.sichtbar, true); assert.equal(e.drin, null); }
  const haus = typ(z, 'haus');
  spuleVor(z, Math.round(0.9 * TAKTE_PRO_TAG) - z.zeit.takt);
  const schlaefer = z.einwohner.filter(e => e.drin === haus.id);
  assert.ok(schlaefer.length > 0);
  haus.x = 17; haus.y = 16; haus.status = 'umzug'; haus.rest = 100; geaendert(z);     // Haus zieht nachts um
  spuleVor(z, TAKTE_PRO_TAG + 300 - z.zeit.takt);
  assert.deepEqual(falschStehende(z), []);
  assert.ok(schlaefer.every(e => e.aktion !== 'schlaeft'), 'am Morgen sind sie aufgestanden');
});

/* ------------------------------------------------------------------ Soldaten */

test('Soldaten: stehen sichtbar Wache an Turm, Tor und Kaserne und arbeiten nirgends', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);
  const turm = stelle(z, 'wachturm', 17, 31);
  stelle(z, 'kaserne', 30, 30);
  for (let x = 22; x <= 30; x++) stelle(z, x === 26 ? 'tor' : 'palisade', x, 34);
  stelle(z, 'holzfaeller', 17, 17);
  for (let i = 0; i < 3; i++) { z.einwohner[i].rolle = 'soldat'; z.einwohner[i].einheit = 'wache'; }
  const soldaten = z.einwohner.slice(0, 3);
  const orte = new Set();
  let wacheTakte = 0;
  for (let i = 0; i < TAKTE_PRO_TAG; i++) {
    spielTakt(z);
    const falsch = falschStehende(z);
    if (falsch.length) assert.fail(falsch.join('\n'));
    for (const s of soldaten) {
      assert.equal(s.arbeit, null);
      assert.equal(s.rolle, 'soldat');
      if (s.aktion === 'steht' && s.sichtbar && !s.pfad) { wacheTakte++; orte.add(Math.round(s.x) + ',' + Math.round(s.y)); }
    }
  }
  assert.ok(wacheTakte > TAKTE_PRO_TAG, 'die Soldaten stehen die meiste Zeit Wache (' + wacheTakte + ' Takte)');
  assert.ok(orte.size >= 3, 'an verschiedenen Posten (' + orte.size + ')');
  const t = tuer(turm);
  assert.ok([...orte].some(o => { const [x, y] = o.split(',').map(Number); return Math.abs(x - t.x) < 20 && Math.abs(y - t.y) < 20; }), 'auch vor dem Wachturm');
  assert.equal(typ(z, 'holzfaeller').arbeiter.length, 1, 'den Holzfäller besetzt ein anderer');
  assert.ok(!soldaten.some(s => typ(z, 'holzfaeller').arbeiter.includes(s.id)));
});

test('Soldaten: nachts wacht ein Teil, die anderen schlafen; mehr Soldaten als Posten stehen nicht ineinander', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);
  stelle(z, 'haus', 17, 17);
  for (let i = 0; i < 4; i++) einwohnerAuf(z, 20 + i, 28);
  for (const e of z.einwohner.slice(0, 8)) { e.rolle = 'soldat'; e.einheit = 'wache'; }   // fünf Posten: vor dem Forum und an den Straßenenden
  spuleVor(z, 700);
  const stehend = z.einwohner.filter(e => e.rolle === 'soldat' && e.sichtbar && !e.pfad);
  assert.ok(stehend.length >= 6);
  for (const a of stehend) for (const b of stehend) {
    if (a.id < b.id) assert.ok(Math.abs(a.x - b.x) >= 9 || Math.abs(a.y - b.y) >= 6, 'Soldaten ' + a.id + ' und ' + b.id + ' stehen nicht aufeinander');
  }
  spuleVor(z, Math.round(0.92 * TAKTE_PRO_TAG) - z.zeit.takt);
  const soldaten = z.einwohner.filter(e => e.rolle === 'soldat');
  const schlafend = soldaten.filter(e => e.aktion === 'schlaeft').length;
  assert.ok(schlafend >= 3 && schlafend <= 5, 'etwa die Hälfte schläft (' + schlafend + ' von 8)');
  assert.deepEqual(falschStehende(z), []);
});

/* ------------------------------------------------------------------ Zuzug und Wegzug */

test('Zuzug: bei Zufriedenheit über 70 und freiem Wohnplatz kommt etwa jede Minute ein Einwohner vom Kartenrand', () => {
  const z = neuerZustand();
  stelle(z, 'haus', 17, 17); stelle(z, 'haus', 21, 17);           // 16 Wohnplätze
  z.lager.brot = 150;
  const halteHoch = () => { z.zufriedenheit.wert = 90; };
  let erster = null;
  const ereignisse = lausche(['einwohner-zugezogen'], () => {
    for (let i = 0; i < TAKTE_PRO_TAG; i++) {     // Tempo „zügig“ (15.12.2026): Zuzug alle 600 Takte statt einmal am Tag
      halteHoch(); z.zeit.takt++; taktEinwohner(z);
      if (!erster && z.einwohner.length > 6) {
        erster = z.einwohner[z.einwohner.length - 1];
        const kx = kachelVon(erster.x), ky = kachelVon(erster.y);
        assert.ok(kx <= 1 || ky <= 1 || kx >= KARTE - 2 || ky >= KARTE - 2, 'der Neue erscheint am Kartenrand (' + kx + ',' + ky + ')');
      }
      if (i % 50 === 0) { const falsch = falschStehende(z); if (falsch.length) assert.fail(falsch.join('\n')); }
    }
  });
  const neu = z.einwohner.length - 6;
  assert.ok(neu >= 3 && neu <= 6, 'an einem Tag etwa vier Neue (' + neu + ')');
  assert.equal(ereignisse.length, neu);
  assert.equal(ereignisse[0].daten.einwohner.id, erster.id);
  assert.ok(erster.heim != null, 'der Neue hat ein Heim');
  const mitte = 26 * KACHEL;
  assert.ok(Math.abs(erster.x - mitte) < 12 * KACHEL && Math.abs(erster.y - mitte) < 12 * KACHEL, 'er ist im Dorf angekommen');
  assert.equal(z.statistik.volk.zugezogen, neu);
});

test('Zuzug: kein Wohnplatz frei oder Zufriedenheit nicht über 70 – niemand kommt', () => {
  const voll = neuerZustand();
  einwohnerAuf(voll, 20, 28); einwohnerAuf(voll, 21, 28);          // 8 Einwohner, 8 Plätze
  for (let i = 0; i < 3 * TAKTE_PRO_TAG; i++) { voll.zufriedenheit.wert = 95; voll.zeit.takt++; taktEinwohner(voll); }
  assert.equal(voll.einwohner.length, 8);
  const lau = neuerZustand();
  for (let i = 0; i < 3 * TAKTE_PRO_TAG; i++) { lau.zufriedenheit.wert = 70; lau.zeit.takt++; taktEinwohner(lau); }
  assert.equal(lau.einwohner.length, 6);
});

test('Wegzug: unter 30 zieht alle zwei Tage einer fort – sichtbar zum Kartenrand, dann ist er weg', () => {
  const z = neuerZustand();
  einwohnerAuf(z, 20, 28); einwohnerAuf(z, 21, 28);
  let gesehen = null, amRand = false;
  const ereignisse = lausche(['einwohner-weggezogen'], () => {
    for (let i = 0; i < 4 * TAKTE_PRO_TAG; i++) {
      z.zufriedenheit.wert = 20; z.zeit.takt++; taktEinwohner(z);
      const fort = z.einwohner.find(e => e.aktion === 'zieht-weg');
      if (fort) {
        gesehen = fort;
        assert.equal(fort.sichtbar, true);
        assert.equal(fort.heim, null);
        assert.equal(fort.arbeit, null);
        const kx = kachelVon(fort.x), ky = kachelVon(fort.y);
        if (kx <= 0 || ky <= 0 || kx >= KARTE - 1 || ky >= KARTE - 1) amRand = true;
      }
      if (i % 50 === 0) { const falsch = falschStehende(z); if (falsch.length) assert.fail(falsch.join('\n')); }
    }
  });
  assert.ok(gesehen, 'man sieht jemanden wegziehen');
  assert.ok(amRand, 'er geht bis an den Kartenrand');
  assert.ok(ereignisse.length >= 1 && ereignisse.length <= 3, 'in vier Tagen ein bis drei Wegzüge (' + ereignisse.length + ')');
  assert.equal(z.einwohner.length, 8 - ereignisse.length);
  assert.equal(einwohnerZahl(z), z.einwohner.filter(e => !e.fort).length);
  assert.deepEqual(unstimmig(z), []);
});

test('Wegzug: es bleiben immer einige Einwohner, und Soldaten ziehen nicht fort', () => {
  const z = neuerZustand();
  z.einwohner[0].rolle = 'soldat'; z.einwohner[0].einheit = 'wache';
  for (let i = 0; i < 12 * TAKTE_PRO_TAG; i++) { z.zufriedenheit.wert = 5; z.zeit.takt++; taktEinwohner(z); }
  assert.equal(z.einwohner.length, VOLK.wegzug.mindestens);
  assert.ok(z.einwohner.some(e => e.rolle === 'soldat'));
});

test('Wegzug: wer wegzieht, gibt Arbeit und Wohnplatz sofort frei', () => {
  const z = neuerZustand();
  const g = stelle(z, 'taverne', 17, 17);
  for (let i = 0; i < 6; i++) einwohnerAuf(z, 18 + i, 28);
  stelle(z, 'haus', 21, 17);
  nurEinwohner(z, 2);
  let fort = null;
  for (let i = 0; i < 3 * TAKTE_PRO_TAG && !fort; i++) {
    z.zufriedenheit.wert = 10; z.zeit.takt++; taktEinwohner(z);
    fort = z.einwohner.find(e => e.fort);
  }
  assert.ok(fort);
  assert.equal(fort.rolle, 'frei', 'zuerst geht ein Freier, nicht der Wirt');
  assert.equal(g.arbeiter.length, 1);
  assert.equal(einwohnerZahl(z), 11);
  assert.deepEqual(unstimmig(z), []);
});

/* ------------------------------------------------------------------ Speichern, Laden, Leistung */

test('Speichern und Laden: nach JSON.parse(JSON.stringify(z)) läuft das Dorf genauso weiter', () => {
  const z = kleinesDorf();
  z.forum.stufe = 2; geaendert(z);
  stelle(z, 'wachturm', 33, 20);
  z.einwohner[0].rolle = 'soldat'; z.einwohner[0].einheit = 'wache';
  spuleVor(z, 1300);                                       // mitten am Tag: Leute unterwegs, in Betrieben, mit Waren
  assert.ok(z.einwohner.some(e => e.pfad), 'jemand ist gerade unterwegs');
  const geladen = kopie(z);
  assert.deepEqual(geladen, z, 'der Zustand ist reines JSON');
  for (let abschnitt = 0; abschnitt < 6; abschnitt++) {
    spuleVor(z, 800); spuleVor(geladen, 800);
    assert.deepEqual(geladen.einwohner, z.einwohner, 'Einwohner gleich nach ' + (abschnitt + 1) * 800 + ' Takten');
  }
  assert.deepEqual(geladen, z, 'nach zwei Spieltagen ist alles gleich');
  assert.deepEqual(unstimmig(geladen), []);
  assert.deepEqual(falschStehende(geladen), []);
});

test('Speichern und Laden: im Zustand stehen nur einfache Werte (kein undefined, NaN, Infinity)', () => {
  const z = grossesDorf(60, 30);
  spuleVor(z, 3000);
  const pruefe = (wert, pfad) => {
    if (wert === null) return;
    if (typeof wert === 'number') return assert.ok(Number.isFinite(wert), pfad + ' ist keine endliche Zahl');
    if (typeof wert === 'string' || typeof wert === 'boolean') return;
    assert.equal(typeof wert, 'object', pfad + ' ist ' + typeof wert);
    assert.ok(Array.isArray(wert) || Object.getPrototypeOf(wert) === Object.prototype, pfad + ' ist kein einfaches Objekt');
    for (const k in wert) pruefe(wert[k], pfad + '.' + k);
  };
  pruefe(z.einwohner, 'einwohner');
  pruefe(z.zufriedenheit, 'zufriedenheit');
  pruefe(z.auftraege, 'auftraege');
  pruefe(z.volk, 'volk');
  pruefe(z.statistik, 'statistik');
});

test('Leistung: 10000 Takte mit 80 Einwohnern und 120 Gebäuden', () => {
  const z = grossesDorf(120, 80);
  assert.equal(z.gebaeude.length, 120);
  assert.equal(z.einwohner.length, 80);
  spuleVor(z, 200);                                        // Anlauf: Arbeit verteilen, erste Wege suchen
  let t0 = performance.now();
  for (let i = 0; i < 10000; i++) { z.zeit.takt++; taktEinwohner(z); }
  const nurVolk = performance.now() - t0;
  t0 = performance.now();
  spuleVor(z, 10000);
  const alles = performance.now() - t0;
  console.log('    Leistung: 10000 Takte nur Einwohner ' + nurVolk.toFixed(0) + ' ms (' + (nurVolk / 10).toFixed(1) + ' µs je Takt), ganzes Spiel ' + alles.toFixed(0) + ' ms');
  assert.ok(nurVolk < 4000, 'Einwohner: ' + nurVolk.toFixed(0) + ' ms für 10000 Takte (Ziel: weit unter 1 ms je Takt)');
  assert.ok(alles < 8000, 'ganzes Spiel: ' + alles.toFixed(0) + ' ms für 10000 Takte');
  assert.deepEqual(unstimmig(z), []);
  assert.deepEqual(falschStehende(z), []);
  assert.ok(z.einwohner.filter(e => e.rolle === 'arbeiter').length >= 25, 'die Betriebe sind besetzt');
});

test('Großes Dorf: ein ganzer Tag ohne Fehlstellungen, Figuren stehen nicht ineinander', () => {
  const z = grossesDorf(120, 80);
  let ineinander = 0, geprueft = 0;
  for (let i = 0; i < TAKTE_PRO_TAG; i++) {
    spielTakt(z);
    if (i % 25 === 0) {
      const falsch = falschStehende(z);
      if (falsch.length) assert.fail(falsch.join('\n'));
      const stehend = z.einwohner.filter(e => e.sichtbar && !e.pfad);
      for (let a = 0; a < stehend.length; a++) for (let b = a + 1; b < stehend.length; b++) {
        geprueft++;
        if (Math.abs(stehend[a].x - stehend[b].x) < 6 && Math.abs(stehend[a].y - stehend[b].y) < 4) ineinander++;
      }
    }
  }
  assert.ok(geprueft > 1000);
  assert.ok(ineinander / geprueft < 0.002, 'kaum jemand steht genau auf einem anderen (' + ineinander + ' von ' + geprueft + ' Paaren)');
  assert.deepEqual(unstimmig(z), []);
});

test('Großes Dorf: abends bleiben die Leute in der Nähe ihres Hauses – tief in der Nacht ist kaum noch jemand unterwegs', () => {
  const z = grossesDorf(120, 80);
  /* Wer zu dieser Zeit noch unterwegs ist, hängt vom Zufall ab: im Mittel über drei Abende höchstens 8 von 80,
     an keinem Abend mehr als 12. */
  const zahlen = [];
  for (let tag = 0; tag < 3; tag++) {
    spuleVor(z, Math.round((tag + 0.9) * TAKTE_PRO_TAG) - z.zeit.takt);
    const unterwegs = z.einwohner.filter(e => e.pfad && e.rolle !== 'soldat');
    assert.ok(unterwegs.length <= 12, 'Tag ' + tag + ', Tageszeit 0,9: noch ' + unterwegs.length + ' unterwegs');
    zahlen.push(unterwegs.length);
  }
  assert.ok(zahlen.reduce((a, b) => a + b, 0) / zahlen.length <= 8, 'unterwegs um 0,9: ' + zahlen.join(', '));
});

test('Wohnungen: Arbeiter tauschen nach und nach die Wohnung, bis sie nah bei ihrem Betrieb wohnen', () => {
  const z = grossesDorf(120, 80);
  const weg = () => {
    let summe = 0;
    for (const e of z.einwohner) {
      if (e.rolle !== 'arbeiter' || e.heim == null) continue;
      const g = z.gebaeude.find(g => g.id === e.arbeit), h = z.gebaeude.find(g => g.id === e.heim);
      summe += Math.abs(g.x - h.x) + Math.abs(g.y - h.y);
    }
    return summe;
  };
  spuleVor(z, 100);
  const bestEingeteilt = weg();                            // neue Einwohner bekommen gleich ein Haus nah am Betrieb
  /* Wohnungen durcheinanderwürfeln (wie nach Jahren mit Zuzug, Abriss und Stellenwechsel) */
  const arbeiter = z.einwohner.filter(e => e.rolle === 'arbeiter' && e.heim != null);
  const heime = arbeiter.map(e => e.heim).reverse();
  arbeiter.forEach((e, i) => { e.heim = heime[i]; });
  const vorher = weg();
  assert.ok(vorher > bestEingeteilt);
  spuleVor(z, 2 * TAKTE_PRO_TAG);
  const nachher = weg();
  assert.ok(nachher < vorher * 0.85, 'Arbeitswege zusammen ' + vorher + ' → ' + nachher + ' Kacheln');
  /* niemand wohnt doppelt, kein Haus ist überbelegt */
  const belegt = new Map();
  for (const e of z.einwohner) if (e.heim != null) belegt.set(e.heim, (belegt.get(e.heim) || 0) + 1);
  for (const [id, n] of belegt) {
    const h = z.gebaeude.find(g => g.id === id);
    assert.ok(n <= GEBAEUDE.haus.wohnplaetze[h.stufe - 1], 'Haus ' + id + ' mit ' + n + ' Bewohnern');
  }
  assert.deepEqual(unstimmig(z), []);
});
