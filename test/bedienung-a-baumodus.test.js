/* Tests von Bedienung A: die Rechenteile der Baumodi (ohne Browser).
   Gesten, Leiste und Zusammenspiel mit dem Spiel prüft pruef/eingabe-ablauf.html im Browser. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../src/kern/zustand.js';
import { baufeld } from '../src/kern/raster.js';
import { kannBauen } from '../src/dorf/bauen.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import {
  abrissAuf, abrissListe, linieKacheln, planeLinie, findePlatz, insFeld, strasseDaneben, dauerText, grundText, warenText, wort
} from '../src/ui/baumodus.js';

test('Linie: waagerecht, senkrecht, schräg wird gerade, rückwärts, Höchstlänge', () => {
  assert.deepEqual(linieKacheln(3, 4, 6, 4), [[3, 4], [4, 4], [5, 4], [6, 4]]);
  assert.deepEqual(linieKacheln(3, 4, 3, 2), [[3, 4], [3, 3], [3, 2]]);
  assert.deepEqual(linieKacheln(3, 4, 7, 6), [[3, 4], [4, 4], [5, 4], [6, 4], [7, 4]]);   // mehr waagerecht gezogen
  assert.deepEqual(linieKacheln(3, 4, 4, 8).map(k => k[0]), [3, 3, 3, 3, 3]);              // mehr senkrecht
  assert.deepEqual(linieKacheln(5, 5, 5, 5), [[5, 5]]);
  assert.equal(linieKacheln(0, 0, 100, 0, 40).length, 40);
});

test('Linie planen: Kosten zählen der Reihe nach, zu teuer wird rot und nennt, was fehlt', () => {
  const z = neuerZustand(); z.forum.stufe = 3;         // Palisade ab Forum 3 (KONZEPT 15.1)
  z.lager.holz = 10;                                   // Palisade kostet 3 Holz → 3 Stück gehen
  const r = planeLinie(z, 'palisade', linieKacheln(17, 20, 21, 20));
  assert.equal(r.teile.length, 5);
  assert.equal(r.anzahl, 3);
  assert.deepEqual(r.kosten, { holz: 9 });
  assert.deepEqual(r.teile.map(t => t.ok), [true, true, true, false, false]);
  assert.equal(r.fehler['zu-teuer'], 2);
  assert.deepEqual(r.fehlt, { holz: 5 });              // 5 Stück × 3 = 15, da sind 10
  assert.equal(r.ersterFehler.grund, 'zu-teuer');
});

test('Linie planen: belegte Kacheln rot, gleiche Stücke schon da kosten nichts, Vorschau verbunden', () => {
  const z = neuerZustand(); z.forum.stufe = 3;
  erzeugeGebaeude(z, 'palisade', 18, 20, 'aktiv');
  const haus = erzeugeGebaeude(z, 'haus', 20, 19, 'aktiv');   // belegt 20…22 × 19…21
  geaendert(z);
  const r = planeLinie(z, 'palisade', linieKacheln(17, 20, 24, 20));
  const nach = Object.fromEntries(r.teile.map(t => [t.x, t]));
  assert.equal(nach[18].ok, true);                     // steht schon: grün, aber nicht gezählt
  assert.equal(r.schonDa, 1);
  for (const x of [20, 21, 22]) assert.equal(nach[x].ok, false);
  assert.equal(r.fehler.belegt, 3);
  assert.deepEqual(r.stuecke.map(k => k[0]), [17, 19, 23, 24]);
  assert.equal(r.anzahl, 4);
  assert.equal(nach[17].variante, '2');                // nur rechts ein Nachbar
  assert.equal(nach[19].variante, '10');               // links und rechts
  assert.equal(nach[24].variante, '8');
  assert.ok(haus);
});

test('Linie planen: Straße legen überspringt vorhandene Straße, Entfernen markiert nur Straße', () => {
  const z = neuerZustand();                             // Startstraße liegt auf Reihe 28 von x 17 bis 34
  z.lager.stein = 100;
  const legen = planeLinie(z, 'weg', linieKacheln(34, 26, 34, 30));
  assert.equal(legen.schonDa, 1);                       // 34,28 hat schon Straße
  assert.equal(legen.anzahl, 4);
  assert.deepEqual(legen.kosten, {});                   // Straßen kosten nichts (Straßenpflicht)
  const weg = planeLinie(z, 'weg', linieKacheln(15, 28, 19, 28), true);
  assert.deepEqual(weg.stuecke, [[17, 28], [18, 28], [19, 28]]);
  assert.ok(weg.teile.every(t => t.ok === false && t.typ === null));   // rot = verschwindet
  assert.deepEqual(weg.kosten, {});
});

test('Linie planen: Forum-Stufe zu klein für Steinmauer', () => {
  const z = neuerZustand();
  const r = planeLinie(z, 'steinmauer', linieKacheln(17, 20, 19, 20));
  assert.equal(r.anzahl, 0);
  assert.equal(r.ersterFehler.grund, 'forum-stufe');
  assert.match(grundText(r.ersterFehler), /4/);
});

test('Platz finden: nächster freier Platz, Waren zählen nicht, nichts frei → null', () => {
  const z = neuerZustand();
  const pruef = (x, y) => kannBauen(z, 'haus', x, y);
  const p = findePlatz(z, 24, 24, pruef);               // auf dem Forum: daneben suchen
  assert.ok(p);
  assert.equal(kannBauen(z, 'haus', p.x, p.y).ok, true);
  z.lager.holz = 0;
  const q = findePlatz(z, 24, 24, pruef);               // zu teuer, aber der Platz ist gut
  assert.equal(kannBauen(z, 'haus', q.x, q.y).grund, 'zu-teuer');
  assert.equal(findePlatz(z, 0, 0, () => ({ ok: false, grund: 'belegt' }), 3), null);
});

test('Ins Feld schieben: Fläche bleibt ganz im Baufeld', () => {
  const z = neuerZustand();
  const f = baufeld(z);
  assert.deepEqual(insFeld(z, 0, 0, 3, 3), { x: f.x0, y: f.y0 });
  assert.deepEqual(insFeld(z, 99, 99, 3, 3), { x: f.x1 - 2, y: f.y1 - 2 });
  assert.deepEqual(insFeld(z, 20, 21, 2, 2), { x: 20, y: 21 });
});

test('Straße daneben: Seiten zählen, Ecken nicht', () => {
  const z = neuerZustand();
  z.wege = { '10,10': 1 };
  assert.equal(strasseDaneben(z, 11, 9, 2, 2), true);   // links neben der Fläche (11…12 × 9…10)
  z.wege = { '10,8': 1 };
  assert.equal(strasseDaneben(z, 11, 9, 2, 2), false);  // Ecke oben links
  z.wege = { '11,11': 1 };
  assert.equal(strasseDaneben(z, 11, 9, 2, 2), true);   // unter der Fläche
});

test('Worte: Dauer, Waren, Gründe mit Werten, Rückfall ohne Text', () => {
  assert.match(dauerText(TAKTE_PRO_TAG / 2), /½ Tag/);
  assert.match(dauerText(TAKTE_PRO_TAG), /1 Tag/);
  assert.equal(dauerText(0), wort('bauleiste.dauer-sofort'));
  assert.equal(warenText({ holz: 5, stein: 3, ton: 0 }), '5 Holz, 3 Stein');
  assert.match(grundText({ ok: false, grund: 'zu-teuer', fehlt: { holz: 5 } }), /5 Holz/);
  assert.match(grundText({ ok: false, grund: 'forum-stufe', abForum: 2 }), /2/);
  assert.ok(grundText({ ok: false, grund: 'forum-stufe' }).length > 5);
  assert.ok(!/grund\./.test(grundText({ ok: false, grund: 'ganz-neuer-code' })));   // nie den Schlüssel zeigen
  assert.equal(grundText({ ok: true }), '');
  assert.equal(wort('bauleiste.gibt-es-nicht'), 'bauleiste.gibt-es-nicht');
  assert.equal(wort('bauleiste.stueck', { zahl: 4 }), '4 Stück');
});

test('Sammelabriss: Was liegt unter dem Strich? Gebäude je einmal, dazu Straßen; die Aufzählung lässt weg, was bleibt', () => {
  const z = neuerZustand();
  z.gebaeude = []; z.wege = {}; z.forum.stufe = 5; geaendert(z);
  const forum = erzeugeGebaeude(z, 'forum', 24, 24, 'aktiv'), haus = erzeugeGebaeude(z, 'haus', 20, 24, 'aktiv');
  const p1 = erzeugeGebaeude(z, 'palisade', 18, 25, 'aktiv'), p2 = erzeugeGebaeude(z, 'palisade', 19, 25, 'aktiv');
  z.wege['23,25'] = 1; geaendert(z);
  const a = abrissAuf(z, linieKacheln(17, 25, 26, 25, 60));
  assert.deepEqual(a.ids, [p1.id, p2.id, haus.id, forum.id]);
  assert.deepEqual(a.wege, ['23,25']);
  assert.equal(abrissListe(z, a.ids, a.wege).replace(/\u00a0/g, ' '), '2 × Palisade, 1 × Haus, 1 × ' + wort('bauleiste.weg'));
  assert.deepEqual(abrissAuf(z, [[14, 14]]), { ids: [], wege: [] });
});
