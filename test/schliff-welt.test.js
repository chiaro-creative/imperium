/* Tests zum Schliff von Weltkarte und Kampf (Paket W, SCHLIFF.md):
   W2 Geschenk-Fenster belegt die beste Zeile zuerst, W3 Bündnis und Frieden stehen in den Berichten (auch bei alten
   Ständen ohne Liste), W6 Planer und Angriffs-Tafel zählen die Erfahrenen wie der Abmarsch, W9 Schlusspunkte,
   W15 Einzahl, W16 Prüf-Adresse &rivale verschont die Dorf-Nachbarn wie das Spiel.
   Aufruf: node --test test/schliff-welt.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { SPIELER, nachbarnVon } from '../src/daten/voelker.js';
import { WELT } from '../src/daten/welt.js';
import { leuteJe } from '../src/daten/einheiten.js';
import { stand as diploStand, schenke, bieteBuendnis, preisJePunkt, kannSchenken } from '../src/welt/diplomatie.js';
import { stand as rivaleStand } from '../src/welt/rivale.js';
import { geschenkZeilen, zeigeRivalen } from '../src/ui/diplomatie.js';
import { erfahreneJe, erfahrenText } from '../src/ui/planer.js';
import { berichtTitel, mitPunkt } from '../src/ui/weltschirm.js';
import { text } from '../src/texte.js';
import { textWelt } from '../src/welt/texte-welt.js';

const T = TAKTE_PRO_TAG;

function dorf({ tag = 30, lager = { muenzen: 5000 } } = {}) {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.zeit.takt = tag * T + 300;
  z.welt.tag = tag;
  z.welt.erster.stand = 'vorbei';
  z.welt.voelker.etrusker.haltung = 'neutral';
  z.lager = { ...lager };
  return z;
}

function soldat(z, einheit, kaempfe = 0) {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  if (kaempfe) e.kaempfe = kaempfe;
  return e;
}

/* ------------------------------------------------------------------ W2 Geschenk */

test('W2 Geschenk: die Zeile mit dem größten Plus steht oben – wenige Münzen verdrängen nicht die gute Ware', () => {
  const z = dorf({ lager: { muenzen: 20, wein: 400, getreide: 400 } });
  const zeilen = geschenkZeilen(z, 'etrusker');
  assert.ok(zeilen.length >= 2, 'mehrere Waren');
  for (const r of zeilen) {
    assert.ok(r.menge >= 0 && r.menge <= Math.floor(r.bestand), r.ware + ': nie mehr als im Lager');
    const p = r.menge > 0 ? kannSchenken(z, 'etrusker', r.ware, r.menge) : null;
    if (p && p.ok) assert.equal(r.plus, p.plus, r.ware + ': Plus wie die Rechnung');
  }
  for (let i = 1; i < zeilen.length; i++) assert.ok(zeilen[i - 1].plus >= zeilen[i].plus, 'absteigend nach Plus');
  const muenzen = zeilen.find(r => r.ware === 'muenzen');
  assert.ok(muenzen && muenzen.plus <= 2, 'mit 20 Münzen gibt es kaum etwas');
  assert.notEqual(zeilen[0].ware, 'muenzen', 'die Münzen stehen nicht mehr oben');
  assert.ok(zeilen[0].plus > muenzen.plus);
});

test('W2 Geschenk: bei gleichem Plus bleibt die alte Reihenfolge (Münzen zuerst); verändert nichts', () => {
  const z = dorf({ lager: { muenzen: 100000 } });
  geschenkZeilen(z, 'etrusker');                        // legt (wie jede Anzeige) den Diplomatie-Stand an
  const vorher = JSON.stringify(z);
  const zeilen = geschenkZeilen(z, 'etrusker');
  assert.equal(zeilen[0].ware, 'muenzen');
  assert.ok(zeilen[0].plus > 0);
  assert.equal(JSON.stringify(z), vorher, 'nur gelesen');
  assert.deepEqual(geschenkZeilen(z, 'gibtsnicht'), []);
});

/* ------------------------------------------------------------------ W3 Berichte */

test('W3 Berichte: Frieden und Bündnis stehen als Eintrag in den Berichten der Karte, mit Titel ohne Platzhalter', () => {
  const z = dorf();
  z.welt.voelker.etrusker.haltung = 'feindlich';
  const n0 = (z.welt.berichte || []).length;
  schenke(z, 'etrusker', 'muenzen', Math.ceil(40 * preisJePunkt(z, 'etrusker')));
  assert.equal(z.welt.voelker.etrusker.haltung, 'neutral');
  assert.equal(z.welt.berichte.length, n0 + 1);
  const f = z.welt.berichte[0];
  assert.equal(f.art, 'frieden'); assert.equal(f.volk, 'etrusker'); assert.equal(f.takt, z.zeit.takt);
  assert.ok(f.id > 0);
  assert.equal(berichtTitel(f), 'Frieden mit den Etruskern');

  /* Bündnis mit den Römern: Etrusker tributpflichtig, Gunst an der Schwelle */
  const v = z.welt.voelker.etrusker; v.haltung = 'tribut'; v.loyalitaet = 80; v.herr = null;
  diploStand(z).gunst.roemer = 100;
  assert.equal(bieteBuendnis(z, 'roemer').ok, true);
  const b = z.welt.berichte[0];
  assert.equal(b.art, 'buendnis'); assert.equal(b.volk, 'roemer');
  assert.ok(b.id > f.id, 'fortlaufend nummeriert');
  assert.equal(berichtTitel(b), 'Bündnis mit den Römern');
  for (const s of [berichtTitel(f), berichtTitel(b), textWelt('bericht.buendnis-satz'), textWelt('bericht.frieden-satz')]) assert.doesNotMatch(s, /[{}]/);
  /* ein gewöhnliches Geschenk ohne Frieden schreibt keinen Bericht */
  const n = z.welt.berichte.length;
  z.zeit.takt += T;
  schenke(z, 'gallier', 'muenzen', 50);
  assert.equal(z.welt.berichte.length, n);
});

test('W3 Berichte: alter Spielstand ohne Berichte-Liste und ohne Zähler – wird beim ersten Eintrag angelegt', () => {
  const z = dorf();
  delete z.welt.berichte; delete z.welt.naechsterBericht;
  z.welt.voelker.etrusker.haltung = 'feindlich';
  schenke(z, 'etrusker', 'muenzen', Math.ceil(40 * preisJePunkt(z, 'etrusker')));
  assert.equal(z.welt.berichte.length, 1);
  assert.equal(z.welt.berichte[0].id, 1);
  assert.equal(z.welt.naechsterBericht, 2);
});

/* ------------------------------------------------------------------ W6 Veteranen im Planer */

test('W6 Veteranen: gezählt werden die, die mitzögen (die zuletzt Gekommenen) – wie beim Abmarsch', () => {
  const z = dorf();
  const w = [soldat(z, 'wache', 5), soldat(z, 'wache'), soldat(z, 'wache', 2), soldat(z, 'wache', 3)];
  soldat(z, 'bogenschuetze', 1);
  assert.deepEqual(erfahreneJe(z, { wache: 2 }), { wache: 2 }, 'die beiden Letzten haben Rang');
  assert.deepEqual(erfahreneJe(z, { wache: 3 }), { wache: 2 });
  assert.deepEqual(erfahreneJe(z, { wache: 4 }), { wache: 3 }, 'mit allen auch der Veteran ganz vorn');
  assert.deepEqual(erfahreneJe(z, { bogenschuetze: 1 }), {}, 'ein Kampf ist noch kein Rang');
  w[3].fort = true;                                     // unterwegs: zählt nicht
  assert.deepEqual(erfahreneJe(z, { wache: 1 }), { wache: 1 });
  assert.deepEqual(erfahreneJe(z, {}), {});
  assert.deepEqual(erfahreneJe({}, { wache: 1 }), {}, 'ohne Einwohner kein Fehler');
  assert.equal(erfahrenText('wache', 3), 'davon 3 erfahren');
  assert.equal(erfahrenText('wache', 0), '');
  assert.ok(leuteJe('rammbock') > 1);
  assert.equal(erfahrenText('rammbock', 2), '2 der Mannschaft erfahren');
});

/* ------------------------------------------------------------------ W9, W15 Texte */

test('W9 Schlusspunkt: Fakten-Zeilen enden mit Punkt, vorhandene Satzzeichen bleiben', () => {
  assert.equal(mitPunkt('Gefallen: Kaeso, dazu 3 Soldaten'), 'Gefallen: Kaeso, dazu 3 Soldaten.');
  assert.equal(mitPunkt('Geplündert: 5 Wein und 2 weitere Waren'), 'Geplündert: 5 Wein und 2 weitere Waren.');
  assert.equal(mitPunkt('Schon fertig.'), 'Schon fertig.');
  assert.equal(mitPunkt('Achtung!'), 'Achtung!');
  assert.equal(mitPunkt('Beute: '), 'Beute:');
  assert.equal(mitPunkt(''), '');
});

test('W15 Einzahl: Siegbild und Brot-Satz kennen „1 Spieltag“, „1 Kampf“, „einen Tag“', () => {
  assert.equal(text('sieg.tag'), 'Spieltag');
  assert.equal(text('sieg.tage'), 'Spieltage');
  assert.equal(text('sieg.kampf'), 'Kampf');
  assert.equal(text('fenster.volk-brot-1'), 'Brot reicht für einen Tag.');
  assert.equal(textWelt('kampfbild.vorbei'), 'Kampf vorbei');
});

/* ------------------------------------------------------------------ W16 Prüf-Adressen */

test('W16 &rivale=n: Der Rivale nimmt vor Tag nachbarnSicherBisTag keine Nachbarn des Dorfs – wie im Spiel', () => {
  for (let saat = 1; saat <= 12; saat++) {
    const z = dorf({ tag: 10 });
    z.welt.saat = saat;
    const r = rivaleStand(z);
    zeigeRivalen(z, 6);
    const nachbarn = nachbarnVon(SPIELER.id);
    const reich = Object.keys(z.welt.voelker).filter(id => z.welt.voelker[id].herr === r.volk);
    assert.ok(reich.length > 0, 'saat ' + saat + ': er hat Untertanen');
    for (const id of nachbarn) assert.notEqual(z.welt.voelker[id]?.herr, r.volk, 'saat ' + saat + ': ' + id + ' bleibt frei');
  }
  assert.ok(WELT.ki.nachbarnSicherBisTag > 10);
});
