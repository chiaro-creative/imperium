/* Tests für dorf/militaer.js: Kaserne, Ausbildung, Entlassen – jede Regel und jeder grund-Code.
   Aufruf: node --test test/militaer.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeGebaeude, erzeugeEinwohner } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import { EINHEITEN, EINHEITEN_IDS, MILITAER } from '../src/daten/einheiten.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { REGELN } from '../src/daten/regeln.js';

/* Diese Datei prüft den Mechanismus „Umzugszeit“ (Gebäude ruht nach dem Versetzen). Im Spiel steht die Zeit
   seit 14.12.2026 auf 0 (Versetzen geht sofort); hier gelten die früheren Werte, damit der Mechanismus geprüft bleibt.
   Dass es im Spiel sofort geht, prüft test/versetzen-sofort.test.js. */
REGELN.umzugTakte = 1200;
REGELN.umzugMauerTakte = 2400;
import { versetze, reisseAb } from '../src/dorf/bauen.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import {
  kannAusbilden, bildeAus, brichAusbildungAb, entlasse, soldaten, soldatenGrenze, ausbildungsListe, taktMilitaer
} from '../src/dorf/militaer.js';
import { dorf, stelle, besetze, takte, arbeite, lausche, kopie } from './dorf-a-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

const WACHE = EINHEITEN.wache;
/* Seit Stall und Werkstatt (KONZEPT 13.3) kennt soldaten(z) sieben Einheiten; die neuen stehen hier auf 0. */
const KEINE = Object.fromEntries(EINHEITEN_IDS.map(id => [id, 0]));

/** Dorf auf Forum 2 mit fertiger Kaserne, 6 freien Einwohnern und vollem Lager. */
function mitKaserne(stufe = 2) {
  const z = dorf();
  z.forum.stufe = stufe;
  Object.assign(z.lager, { bretter: 100, bogen: 10, waffen: 10 });
  const k = stelle(z, 'kaserne', 16, 16);
  return { z, k };
}

const rollen = z => z.einwohner.map(e => e.rolle).join(',');

/* ------------------------------------------------------------------ Prüfung */

test('kannAusbilden: unbekannte Einheit → unbekannt (auch bei Unsinn)', () => {
  const { z } = mitKaserne();
  for (const einheit of ['ritter', 'constructor', '', null, undefined, 3, {}]) {
    assert.deepEqual(kannAusbilden(z, einheit), { ok: false, grund: 'unbekannt' });
    assert.deepEqual(bildeAus(z, einheit), { ok: false, grund: 'unbekannt' });
  }
});

test('kannAusbilden: ohne Kaserne → keine-kaserne; Kaserne im Bau oder im Umzug → im-bau', () => {
  const z = dorf();
  z.forum.stufe = 2; z.lager.bretter = 100;
  assert.equal(kannAusbilden(z, 'wache').grund, 'keine-kaserne');
  const k = erzeugeGebaeude(z, 'kaserne', 16, 16, 'bau');
  assert.equal(kannAusbilden(z, 'wache').grund, 'im-bau');
  arbeite(z, GEBAEUDE.kaserne.bauzeit);
  assert.equal(kannAusbilden(z, 'wache').ok, true);
  versetze(z, k.id, 20, 16);
  assert.equal(kannAusbilden(z, 'wache').grund, 'im-bau');
  arbeite(z, REGELN.umzugTakte);
  assert.equal(kannAusbilden(z, 'wache').ok, true);
  reisseAb(z, k.id);
  assert.equal(kannAusbilden(z, 'wache').grund, 'keine-kaserne');
});

test('kannAusbilden: Forum-Stufe zu niedrig → forum-stufe (Wache ab 2, Bogenschütze und Speerträger ab 3)', () => {
  const { z } = mitKaserne(2);
  assert.equal(kannAusbilden(z, 'wache').ok, true);
  for (const einheit of ['bogenschuetze', 'speertraeger']) {
    assert.deepEqual(kannAusbilden(z, einheit), { ok: false, grund: 'forum-stufe', abForum: 3 });
  }
  z.forum.stufe = 3;
  assert.equal(kannAusbilden(z, 'bogenschuetze').ok, true);
  assert.equal(kannAusbilden(z, 'speertraeger').ok, true);
  z.forum.stufe = 1;                                   // Kaserne steht (z. B. aus einem alten Spielstand), Forum zu klein
  assert.equal(kannAusbilden(z, 'wache').grund, 'forum-stufe');
});

test('kannAusbilden: zu wenig Waren → zu-teuer mit dem, was fehlt; nichts wird verändert', () => {
  const { z } = mitKaserne(3);
  z.lager.bretter = WACHE.kosten.bretter - 2;
  z.lager.bogen = 0;
  const vorher = kopie(z);
  assert.deepEqual(kannAusbilden(z, 'wache'), { ok: false, grund: 'zu-teuer', fehlt: { bretter: 2 } });
  assert.deepEqual(bildeAus(z, 'bogenschuetze'), { ok: false, grund: 'zu-teuer', fehlt: { bogen: 1, bretter: 2 } });   // Bogenschütze kostet seit 13.3 auch 5 Bretter
  assert.deepEqual(z, vorher);
  z.lager.bretter = WACHE.kosten.bretter;
  assert.deepEqual(kannAusbilden(z, 'wache'), { ok: true, kosten: WACHE.kosten, dauer: WACHE.ausbildung });
  assert.equal(menge(z, 'bretter'), WACHE.kosten.bretter, 'die Prüfung nimmt nichts');
});

test('kannAusbilden: niemand da → keine-einwohner (Soldaten, Rekruten und Wegziehende zählen nicht)', () => {
  const { z } = mitKaserne();
  /* genug Einwohner für die Obergrenze, aber keiner ist zu haben */
  z.einwohner.forEach((e, i) => { if (i < 1) { e.rolle = 'soldat'; e.einheit = 'wache'; } else e.aktion = 'zieht-weg'; });
  assert.equal(kannAusbilden(z, 'wache').grund, 'keine-einwohner');
  z.einwohner[5].aktion = 'steht'; z.einwohner[5].fort = true;       // so kennzeichnet Dorf B Wegziehende
  assert.equal(kannAusbilden(z, 'wache').grund, 'keine-einwohner');
  z.einwohner[5].fort = false;
  assert.equal(kannAusbilden(z, 'wache').ok, true);
  z.einwohner.length = 0;
  assert.equal(kannAusbilden(z, 'wache').grund, 'zu-viele-soldaten', 'leeres Dorf: Obergrenze 0');
});

test('Obergrenze: höchstens MILITAER.hoechstAnteil der Einwohner (abgerundet), Rekruten zählen mit → zu-viele-soldaten', () => {
  const { z } = mitKaserne();
  assert.equal(z.einwohner.length, 6);
  const grenze = Math.floor(6 * MILITAER.hoechstAnteil);
  assert.equal(soldatenGrenze(z), grenze);
  for (let i = 0; i < grenze; i++) assert.equal(bildeAus(z, 'wache').ok, true, 'Rekrut ' + (i + 1));
  assert.deepEqual(kannAusbilden(z, 'wache'), { ok: false, grund: 'zu-viele-soldaten', grenze });
  assert.equal(bildeAus(z, 'wache').grund, 'zu-viele-soldaten');
  arbeite(z, WACHE.ausbildung * grenze);
  assert.equal(soldaten(z).wache, grenze);
  assert.equal(kannAusbilden(z, 'wache').grund, 'zu-viele-soldaten');
  erzeugeEinwohner(z, 800, 800);                       // 7 Einwohner: immer noch abgerundet dieselbe Grenze
  assert.equal(soldatenGrenze(z), Math.floor(7 * MILITAER.hoechstAnteil));
  erzeugeEinwohner(z, 800, 800); erzeugeEinwohner(z, 800, 800);
  assert.equal(soldatenGrenze(z), Math.floor(9 * MILITAER.hoechstAnteil));
  z.einwohner[8].fort = true; z.einwohner[7].fort = true;   // zwei ziehen gerade weg: zählen nicht mit
  assert.equal(soldatenGrenze(z), Math.floor(7 * MILITAER.hoechstAnteil));
  z.einwohner[8].fort = false; z.einwohner[7].fort = false;
  assert.equal(kannAusbilden(z, 'wache').ok, soldatenGrenze(z) > grenze);
  assert.deepEqual(entlasse(z, 'wache').ok, true);     // einer weniger → wieder Platz
  assert.equal(kannAusbilden(z, 'wache').ok, true);
});

/* ------------------------------------------------------------------ Ausbildung */

test('bildeAus: nimmt Kosten und einen freien Einwohner; er wird Rekrut und steht in der Liste', () => {
  const { z, k } = mitKaserne();
  const bretter = menge(z, 'bretter');
  const erg = bildeAus(z, 'wache');
  assert.equal(erg.ok, true);
  const e = erg.einwohner;
  assert.equal(menge(z, 'bretter'), bretter - WACHE.kosten.bretter);
  assert.deepEqual([e.rolle, e.einheit, e.arbeit], ['rekrut', null, null]);
  assert.deepEqual(ausbildungsListe(z), [{ einheit: 'wache', rest: WACHE.ausbildung, dauer: WACHE.ausbildung }]);
  assert.equal(k.ausbildung.length, 1);
  assert.equal(k.ausbildung[0].einwohner, e.id);
  assert.deepEqual(soldaten(z), { ...KEINE, wache: 0, bogenschuetze: 0, speertraeger: 0 }, 'Rekruten sind noch keine Soldaten');
});

test('bildeAus: bevorzugt einen Freien; sonst wird ein Arbeiter sofort aus seiner Arbeit genommen', () => {
  const { z } = mitKaserne();
  const muehle = stelle(z, 'muehle', 22, 16), feld = stelle(z, 'weizenfeld', 26, 16);
  /* fünf arbeiten, einer ist frei */
  const [a, b, c, d, f, frei] = z.einwohner;
  for (const e of [a, b, c, d]) { e.rolle = 'arbeiter'; e.arbeit = 999; }
  f.rolle = 'arbeiter'; f.arbeit = muehle.id; muehle.arbeiter = [f.id];
  f.aktion = 'arbeitet'; f.sichtbar = false;
  assert.equal(bildeAus(z, 'wache').einwohner, frei, 'der Freie zuerst');
  assert.equal(betriebZustand(z, muehle).besetzt, 1);
  /* jetzt gibt es nur noch Arbeiter: der letzte in der Liste geht – und fehlt sofort im Betrieb */
  const erg = bildeAus(z, 'wache');
  assert.equal(erg.einwohner, f);
  assert.deepEqual([f.rolle, f.arbeit, f.aktion, f.sichtbar], ['rekrut', null, 'steht', true]);
  assert.deepEqual(muehle.arbeiter, []);
  assert.equal(betriebZustand(z, muehle).grund, 'keine-arbeiter');
  assert.equal(feld.arbeiter.length, 0);
});

test('taktMilitaer: nach genau der Ausbildungszeit ist der Rekrut Soldat (Ereignis einheit-ausgebildet)', () => {
  const { z } = mitKaserne();
  const e = bildeAus(z, 'wache').einwohner;
  arbeite(z, WACHE.ausbildung - 1);
  assert.equal(e.rolle, 'rekrut');
  assert.deepEqual(ausbildungsListe(z), [{ einheit: 'wache', rest: 1, dauer: WACHE.ausbildung }]);
  const gehoert = lausche(['einheit-ausgebildet'], () => arbeite(z, 1));
  assert.deepEqual([e.rolle, e.einheit, e.arbeit], ['soldat', 'wache', null]);
  assert.deepEqual(gehoert.map(x => [x.name, x.daten.einwohner, x.daten.einheit]), [['einheit-ausgebildet', e, 'wache']]);
  assert.deepEqual(ausbildungsListe(z), []);
  assert.deepEqual(soldaten(z), { ...KEINE, wache: 1, bogenschuetze: 0, speertraeger: 0 });
  assert.equal(z.statistik.militaer.ausgebildet.wache, 1);
  arbeite(z, 1000);
  assert.equal(soldaten(z).wache, 1);
});

test('Warteschlange: Es wird einer nach dem anderen ausgebildet, in der Reihenfolge der Aufträge', () => {
  const { z } = mitKaserne(3);
  const a = bildeAus(z, 'wache').einwohner, b = bildeAus(z, 'bogenschuetze').einwohner, c = bildeAus(z, 'speertraeger').einwohner;
  assert.deepEqual(ausbildungsListe(z).map(x => x.einheit), ['wache', 'bogenschuetze', 'speertraeger']);
  arbeite(z, WACHE.ausbildung);
  assert.deepEqual([a.rolle, b.rolle, c.rolle], ['soldat', 'rekrut', 'rekrut']);
  assert.deepEqual(ausbildungsListe(z).map(x => x.rest), [EINHEITEN.bogenschuetze.ausbildung, EINHEITEN.speertraeger.ausbildung], 'die Wartenden haben noch nicht begonnen');
  arbeite(z, EINHEITEN.bogenschuetze.ausbildung);
  assert.deepEqual([b.rolle, b.einheit, c.rolle], ['soldat', 'bogenschuetze', 'rekrut']);
  arbeite(z, EINHEITEN.speertraeger.ausbildung);
  assert.deepEqual(soldaten(z), { ...KEINE, wache: 1, bogenschuetze: 1, speertraeger: 1 });
  assert.deepEqual([menge(z, 'bogen'), menge(z, 'waffen')], [9, 9]);
});

test('Ausbildung ruht, solange die Kaserne umzieht, und läuft danach weiter', () => {
  const { z, k } = mitKaserne();
  const e = bildeAus(z, 'wache').einwohner;
  arbeite(z, 100);
  versetze(z, k.id, 20, 16);
  arbeite(z, REGELN.umzugTakte - 1);
  assert.equal(ausbildungsListe(z)[0].rest, WACHE.ausbildung - 100);
  assert.equal(e.rolle, 'rekrut');
  arbeite(z, 1 + WACHE.ausbildung - 100);
  assert.equal(e.rolle, 'soldat');
});

test('brichAusbildungAb: Rekrut wird wieder frei, die Kosten kommen zurück; unbekannte Stelle → unbekannt', () => {
  const { z } = mitKaserne();
  const bretter = menge(z, 'bretter');
  const a = bildeAus(z, 'wache').einwohner, b = bildeAus(z, 'wache').einwohner;
  assert.equal(brichAusbildungAb(z, 5).grund, 'unbekannt');
  assert.equal(brichAusbildungAb(z, -1).grund, 'unbekannt');
  assert.equal(brichAusbildungAb(z, 'x').grund, 'unbekannt');
  assert.deepEqual(brichAusbildungAb(z, 1), { ok: true });
  assert.deepEqual([a.rolle, b.rolle], ['rekrut', 'frei']);
  assert.equal(menge(z, 'bretter'), bretter - WACHE.kosten.bretter);
  assert.equal(ausbildungsListe(z).length, 1);
  assert.equal(brichAusbildungAb(dorf(), 0).grund, 'unbekannt', 'ohne Kaserne');
});

test('Kaserne abreißen mitten in der Ausbildung: Rekruten werden frei, ihre Kosten kommen zurück, Soldaten bleiben', () => {
  const { z, k } = mitKaserne();
  const soldat = bildeAus(z, 'wache').einwohner;
  arbeite(z, WACHE.ausbildung);
  const a = bildeAus(z, 'wache').einwohner, b = bildeAus(z, 'wache').einwohner;
  arbeite(z, 50);
  const bretter = menge(z, 'bretter');
  const erg = reisseAb(z, k.id);
  assert.equal(erg.ok, true);
  assert.deepEqual([a.rolle, b.rolle, soldat.rolle, soldat.einheit], ['frei', 'frei', 'soldat', 'wache']);
  assert.equal(menge(z, 'bretter'), bretter + 2 * WACHE.kosten.bretter + erg.zurueck.bretter);
  assert.deepEqual(ausbildungsListe(z), []);
  assert.doesNotThrow(() => arbeite(z, 200));
  assert.equal(soldaten(z).wache, 1);
});

/* ------------------------------------------------------------------ Entlassen, Zählen */

test('entlasse: unbekannt, nicht-moeglich (kein solcher Soldat); sonst wird er frei und nichts kommt zurück', () => {
  const { z } = mitKaserne(3);
  assert.equal(entlasse(z, 'ritter').grund, 'unbekannt');
  assert.equal(entlasse(z, undefined).grund, 'unbekannt');
  assert.equal(entlasse(z, 'wache').grund, 'nicht-moeglich');
  const rekrut = bildeAus(z, 'wache').einwohner;
  assert.equal(entlasse(z, 'wache').grund, 'nicht-moeglich', 'ein Rekrut ist noch kein Soldat');
  arbeite(z, WACHE.ausbildung);
  assert.equal(entlasse(z, 'bogenschuetze').grund, 'nicht-moeglich', 'andere Einheit');
  const lager = kopie(z.lager);
  const erg = entlasse(z, 'wache');
  assert.deepEqual([erg.ok, erg.einwohner], [true, rekrut]);
  assert.deepEqual([rekrut.rolle, rekrut.einheit], ['frei', null]);
  assert.deepEqual(z.lager, lager, 'nichts zurück');
  assert.equal(soldaten(z).wache, 0);
  assert.equal(z.statistik.militaer.entlassen, 1);
});

test('soldaten: zählt fertige Soldaten je Einheit, kennt alle Einheiten, überliest Unsinn', () => {
  const z = dorf();
  assert.deepEqual(Object.keys(soldaten(z)), EINHEITEN_IDS);
  const [a, b, c, d] = z.einwohner;
  a.rolle = 'soldat'; a.einheit = 'wache';
  b.rolle = 'soldat'; b.einheit = 'bogenschuetze';
  c.rolle = 'soldat'; c.einheit = 'gibtsnicht';
  d.rolle = 'frei'; d.einheit = 'wache';
  assert.deepEqual(soldaten(z), { ...KEINE, wache: 1, bogenschuetze: 1, speertraeger: 0 });
  assert.deepEqual(ausbildungsListe(z), [], 'ohne Kaserne leer');
});

/* ------------------------------------------------------------------ Robustheit */

test('Verschwindet ein Rekrut (weggezogen), fällt sein Eintrag weg und die Kosten kommen zurück', () => {
  const { z } = mitKaserne();
  const bretter = menge(z, 'bretter');
  const a = bildeAus(z, 'wache').einwohner, b = bildeAus(z, 'wache').einwohner;
  z.einwohner.splice(z.einwohner.indexOf(b), 1);                 // der Wartende ist fort
  z.zeit.takt = 1000;                                            // durch 50 teilbar: jetzt wird aufgeräumt
  assert.doesNotThrow(() => arbeite(z, 1));
  assert.equal(ausbildungsListe(z).length, 1);
  assert.equal(menge(z, 'bretter'), bretter - WACHE.kosten.bretter);
  z.einwohner.splice(z.einwohner.indexOf(a), 1);                 // auch der, der gerade ausgebildet wird
  assert.doesNotThrow(() => takte(z, WACHE.ausbildung + 60));
  assert.deepEqual(ausbildungsListe(z), []);
  assert.equal(menge(z, 'bretter'), bretter);
  assert.equal(soldaten(z).wache, 0);
});

test('Die Warteschlange ist die Wahrheit: verstellte Rollen werden gerichtet, Rekruten ohne Kaserne wieder frei', () => {
  const { z, k } = mitKaserne();
  const muehle = stelle(z, 'muehle', 22, 16);
  const e = bildeAus(z, 'wache').einwohner;
  e.rolle = 'arbeiter'; e.arbeit = muehle.id; muehle.arbeiter = [e.id];     // jemand hat den Rekruten wieder eingeteilt
  z.zeit.takt = 1000;
  arbeite(z, 1);
  assert.deepEqual([e.rolle, e.arbeit, muehle.arbeiter], ['rekrut', null, []]);
  /* Kaserne verschwindet ohne Abriss (z. B. kaputter Spielstand): der Rekrut bleibt nicht ewig Rekrut */
  z.gebaeude.splice(z.gebaeude.indexOf(k), 1); z.rev++;
  z.zeit.takt = 2000;
  arbeite(z, 1);
  assert.equal(e.rolle, 'frei');
});

test('Kaputte Zustände werfen nicht: fehlende Liste, Unsinn in der Liste, Kaserne ohne Feld ausbildung', () => {
  const { z, k } = mitKaserne();
  assert.equal(k.ausbildung, undefined, 'das Feld entsteht erst mit dem ersten Rekruten');
  assert.doesNotThrow(() => takte(z, 120));
  for (const kaputt of [null, 'abc', 7, {}]) {
    k.ausbildung = kaputt;
    assert.doesNotThrow(() => takte(z, 60));
    assert.deepEqual(ausbildungsListe(z), []);
  }
  assert.equal(bildeAus(z, 'wache').ok, true, 'danach geht es normal weiter');
  assert.equal(ausbildungsListe(z).length, 1);
  k.ausbildung.push({ einheit: 'wache', einwohner: 424242, rest: 5, dauer: 5, kosten: { bretter: 5 } });
  assert.doesNotThrow(() => takte(z, 1000));
  assert.equal(soldaten(z).wache, 1);
  assert.deepEqual(ausbildungsListe(z), []);
});

test('Lager voll: Die Erstattung überfüllt das Lager nicht', () => {
  const { z } = mitKaserne();
  bildeAus(z, 'wache');
  z.lager.bretter = kapazitaet(z) - 2;
  brichAusbildungAb(z, 0);
  assert.equal(menge(z, 'bretter'), kapazitaet(z));
});

/* ------------------------------------------------------------------ Speichern, Ablauf */

test('Speichern und Laden mitten in der Ausbildung: läuft genauso weiter', () => {
  const { z } = mitKaserne(3);
  bildeAus(z, 'wache'); bildeAus(z, 'bogenschuetze'); bildeAus(z, 'speertraeger');
  takte(z, 137);
  const geladen = kopie(z);
  assert.deepEqual(geladen, z, 'der Zustand ist reines JSON');
  takte(z, 2000); takte(geladen, 2000);
  assert.deepEqual(geladen, z);
  assert.deepEqual(soldaten(geladen), { ...KEINE, wache: 1, bogenschuetze: 1, speertraeger: 1 });
  assert.deepEqual(entlasse(geladen, 'wache').ok, true);
  assert.equal(kannAusbilden(geladen, 'wache').ok, true);
});

test('Ablauf im ganzen Spiel (spuleVor, zwei Spieltage): Soldaten bleiben Soldaten und arbeiten nirgends', () => {
  const { z } = mitKaserne();
  z.zeit.takt = 0;
  z.lager.brot = 200;
  const muehle = stelle(z, 'muehle', 22, 16), holz = stelle(z, 'holzfaeller', 22, 20);
  spuleVor(z, 100);                                                // Dorf B verteilt die Arbeit
  const gehoert = lausche(['einheit-ausgebildet'], () => {
    assert.equal(bildeAus(z, 'wache').ok, true);
    assert.equal(bildeAus(z, 'wache').ok, true);
    spuleVor(z, 2 * TAKTE_PRO_TAG);
  });
  assert.equal(gehoert.length, 2);
  assert.equal(soldaten(z).wache, 2);
  const ids = z.einwohner.filter(e => e.rolle === 'soldat').map(e => e.id);
  assert.equal(ids.length, 2);
  for (const g of z.gebaeude) for (const id of g.arbeiter || []) assert.ok(!ids.includes(id), 'Soldat steht in einer Arbeiterliste');
  for (const e of z.einwohner) if (e.rolle === 'soldat') assert.deepEqual([e.einheit, e.arbeit], ['wache', null]);
  assert.ok(!rollen(z).includes('rekrut'));
  assert.ok(betriebZustand(z, muehle).besetzt + betriebZustand(z, holz).besetzt >= 1, 'die übrigen Einwohner arbeiten weiter');
  assert.deepEqual(JSON.parse(JSON.stringify(z)), z, 'der Zustand ist noch reines JSON');
});
