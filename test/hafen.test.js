/* Fluss und Hafen im Dorf (KONZEPT 13.7, dorf/hafen.js): Wasser ist weder bebaubar noch begehbar, der Hafen steht
   einmal, nur an seinem Platz, ab Forum 4; seine Straße entsteht von selbst; mit Anschluss ans Lager fängt er Fisch;
   alte Spielstände laden. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { KARTE } from '../src/kern/konstanten.js';
import { begehbar, baufeld } from '../src/kern/raster.js';
import { migriere, neuerZustand } from '../src/kern/zustand.js';
import { menge } from '../src/dorf/lager.js';
import { findeWeg } from '../src/dorf/wege.js';
import { kannBauen, baue, kannVersetzen, reisseAb, kannWegEntfernen, entferneWeg, hatLagerAnschluss, legeWeg } from '../src/dorf/bauen.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import { FLUSS, istFluss, hatHafen, festeStrasse, istFesteStrasse, legeFesteStrasse, HAFEN_STRASSE_X } from '../src/dorf/hafen.js';
import { naturPlan } from '../src/grafik/welt/natur.js';
import { amFluss, wasserNord, wasserSued } from '../src/grafik/welt/fluss.js';
import { dorf, stelle, besetze, arbeite, strasseZumLager, kopie } from './dorf-a-hilfe.js';

const PLATZ = GEBAEUDE.hafen.festerPlatz;
const reich = z => Object.assign(z.lager, { bretter: 500, quader: 500, muenzen: 500 });
function dorfAb(stufe) { const z = dorf(); z.forum.stufe = stufe; reich(z); return z; }

test('Fluss: Wasserreihen liegen unter der Karte, die Uferreihe gehört zur Karte', () => {
  assert.equal(FLUSS.ufer, KARTE - 1);
  assert.ok(istFluss(10, FLUSS.y0) && istFluss(10, FLUSS.y1) && !istFluss(10, FLUSS.ufer));
  /* Wasserkante liegt überall unter der Mitte der Uferreihe und über der Kartengrenze plus 3 Kacheln */
  for (let x = 0; x < 4096; x += 7) {
    assert.ok(wasserNord(x) > (FLUSS.ufer + 0.5) * 32 + 4, 'Ufer bleibt trocken bei x ' + x);
    assert.ok(wasserSued(x) - wasserNord(x) > 2.3 * 32, 'Fluss ist rund drei Kacheln breit bei x ' + x);
  }
});

test('Fluss: nicht begehbar, kein Weg hindurch, nichts baubar', () => {
  const z = dorfAb(8);
  for (let x = 0; x < KARTE; x += 5) for (let y = FLUSS.y0; y <= FLUSS.y1; y++) {
    assert.equal(begehbar(z, x, y), false, 'Wasser ' + x + ',' + y);
    assert.equal(kannBauen(z, 'haus', x, y).ok, false);
  }
  assert.equal(begehbar(z, 10, FLUSS.ufer), true, 'Ufer ist begehbar');
  assert.equal(findeWeg(z, 10, FLUSS.ufer, 10, FLUSS.y0 + 1), null, 'kein Weg ins Wasser');
  assert.equal(kannBauen(z, 'hafen', PLATZ.x, FLUSS.y0).ok, false, 'auch der Hafen nicht im Wasser');
});

test('Hafen: erst ab Forum 5, nur an seinem Platz, nur einmal', () => {
  const z4 = dorfAb(4);
  assert.equal(kannBauen(z4, 'hafen', PLATZ.x, PLATZ.y).grund, 'forum-stufe');
  const z = dorfAb(5);
  assert.equal(kannBauen(z, 'hafen', PLATZ.x - 1, PLATZ.y).grund, 'fester-platz');
  assert.equal(kannBauen(z, 'hafen', 16, 16).grund, 'fester-platz');
  assert.equal(kannBauen(z, 'hafen', PLATZ.x, PLATZ.y).ok, true);
  assert.ok(baue(z, 'hafen', PLATZ.x, PLATZ.y).ok);
  assert.equal(kannBauen(z, 'hafen', PLATZ.x, PLATZ.y).grund, 'einmalig');
  /* der Platz liegt außerhalb auch des größten Felds, ans Ufer grenzend */
  const z8 = dorfAb(8), f = baufeld(z8);
  assert.equal(PLATZ.y, f.y1 + 1);
  assert.equal(PLATZ.y + GEBAEUDE.hafen.t, FLUSS.ufer);
});

test('Hafen: Straße entsteht bis zum Feld, ist dort nicht entfernbar und geht mit dem Abriss', () => {
  const z = dorfAb(5), f = baufeld(z);
  const g = baue(z, 'hafen', PLATZ.x, PLATZ.y).gebaeude;
  const kacheln = festeStrasse(z);
  assert.equal(kacheln.length, PLATZ.y - f.y1 - 1);
  for (const [x, y] of kacheln) {
    assert.ok(z.wege[x + ',' + y], 'Straße auf ' + x + ',' + y);
    assert.equal(kannWegEntfernen(z, x, y).grund, 'fester-weg');
    assert.equal(entferneWeg(z, x, y).ok, false);
  }
  assert.equal(kacheln[0][1], f.y1 + 1);
  /* im Feld ist eine Straße in derselben Spalte eine gewöhnliche */
  assert.ok(legeWeg(z, HAFEN_STRASSE_X, f.y1).ok);
  assert.equal(kannWegEntfernen(z, HAFEN_STRASSE_X, f.y1).ok, true);
  /* fertig: versetzen geht nicht, abreißen schon – dann ist die Straße draußen weg */
  g.status = 'aktiv';
  assert.equal(kannVersetzen(z, g.id, PLATZ.x - 2, PLATZ.y).grund, 'fester-platz');
  assert.ok(reisseAb(z, g.id).ok);
  for (const [x, y] of kacheln) assert.ok(!z.wege[x + ',' + y]);
  assert.equal(istFesteStrasse(z, HAFEN_STRASSE_X, f.y1), false);
});

test('Hafen: bei Forum 8 grenzt er ans Feld, eine feste Straße braucht es nicht', () => {
  const z = dorfAb(8);
  assert.ok(baue(z, 'hafen', PLATZ.x, PLATZ.y).ok);
  assert.equal(festeStrasse(z).length, 0);
});

test('Hafen: fängt Fisch, sobald er ans Lager angeschlossen und besetzt ist', () => {
  const z = dorfAb(4);
  const g = besetze(z, stelle(z, 'hafen', PLATZ.x, PLATZ.y));
  legeFesteStrasse(z);                                  // wie beim Bauen (baue)
  assert.equal(hatHafen(z), true);
  assert.equal(hatLagerAnschluss(z, g), false, 'die feste Straße allein reicht nicht bis zum Lager');
  const rezept = GEBAEUDE.hafen.rezepte[0];
  arbeite(z, rezept.takte * 2);
  assert.equal(menge(z, 'fisch'), 0);
  assert.equal(betriebZustand(z, g).grund, 'ohne-strasse');
  assert.ok(strasseZumLager(z, g) > 0, 'der Spieler legt den Anschluss im Feld');
  assert.equal(hatLagerAnschluss(z, g), true);
  /* die gelegte Straße liegt nur im Feld; außerhalb ist es die feste */
  const f = baufeld(z);
  for (const k of Object.keys(z.wege)) { const [x, y] = k.split(',').map(Number); if (y > f.y1) assert.ok(istFesteStrasse(z, x, y)); }
  arbeite(z, rezept.takte + 1);
  assert.equal(menge(z, 'fisch'), rezept.raus.fisch);
  /* Träger finden einen Weg vom Hafen zum Lager */
  assert.ok(findeWeg(z, HAFEN_STRASSE_X, FLUSS.ufer, 26, 33), 'Weg von der Tür des Hafens (Ufer) zur Straße am Lager');
});

test('Hafen-Baustelle zählt nicht als Hafen', () => {
  const z = dorfAb(4);
  baue(z, 'hafen', PLATZ.x, PLATZ.y);
  assert.equal(hatHafen(z), false);
});

test('Alte Spielstände: ohne Hafen unverändert, mit Hafen bekommt er Platz und Straße', () => {
  const alt = kopie(neuerZustand());
  const wege = Object.keys(alt.wege).length;
  const z = migriere(kopie(alt));
  assert.equal(Object.keys(z.wege).length, wege);
  assert.equal(z.gebaeude.length, alt.gebaeude.length);
  const mit = kopie(alt);
  mit.forum.stufe = 4;
  mit.gebaeude.push({ ...kopie(alt.gebaeude.find(g => g.typ === 'lager')), id: 9999, typ: 'hafen', x: PLATZ.x, y: PLATZ.y, status: 'aktiv' });
  const z2 = migriere(mit);
  assert.ok(hatHafen(z2));
  for (const [x, y] of festeStrasse(z2)) assert.ok(z2.wege[x + ',' + y]);
});

test('Natur: keine Bäume im Fluss und am Ufer, mit Hafen eine Lichtung', () => {
  for (const stufe of [1, 4, 8]) {
    const p = naturPlan(stufe);
    for (const d of [...p.nah, ...p.fern]) assert.ok(!amFluss(d.x, d.y), 'Ding am Fluss: ' + d.typ + ' ' + d.x + ',' + d.y);
  }
  const ohne = naturPlan(4), mit = naturPlan(4, true);
  const imPlatz = p => [...p.nah, ...p.fern].filter(d => d.x > PLATZ.x * 32 && d.x < (PLATZ.x + 4) * 32 && d.y > PLATZ.y * 32 - 32).length;
  assert.ok(imPlatz(ohne) > 0, 'ohne Hafen steht dort Wald');
  assert.equal(imPlatz(mit), 0, 'mit Hafen ist der Platz frei');
});
