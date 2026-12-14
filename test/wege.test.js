import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geaendert } from '../src/kern/zustand.js';
import { begehbar } from '../src/kern/raster.js';
import { KARTE } from '../src/kern/konstanten.js';
import { findeWeg, findeWegFlach, erreichbar, istBegehbar, istStrasse } from '../src/dorf/wege.js';
import { leereKarte, stelle, strasse } from './dorf-b-hilfe.js';

/* Ein Weg ist in Ordnung, wenn er am Start beginnt, am Ziel endet, nur Schritte zur Nachbarkachel macht
   (nie schräg) und nur über begehbare Kacheln führt. */
function pruefeWeg(z, weg, von, nach) {
  assert.ok(Array.isArray(weg) && weg.length > 0, 'es gibt einen Weg');
  assert.deepEqual(weg[0], von);
  assert.deepEqual(weg[weg.length - 1], nach);
  for (let i = 0; i < weg.length; i++) {
    const [x, y] = weg[i];
    if (i > 0) assert.equal(Math.abs(x - weg[i - 1][0]) + Math.abs(y - weg[i - 1][1]), 1, 'Schritt ' + i + ' geht zur Nachbarkachel');
    if (i > 0 || begehbar(z, x, y)) assert.ok(begehbar(z, x, y), 'Kachel ' + x + ',' + y + ' ist begehbar');
  }
}

/* Geschlossener Ring aus Palisaden um das Rechteck x0…x1, y0…y1 (Ring liegt auf dem Rand). luecke = [x, y] bleibt frei. */
function ring(z, x0, y0, x1, y1, typ = 'palisade', luecke = null) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
    if (luecke && luecke[0] === x && luecke[1] === y) continue;
    stelle(z, typ, x, y);
  }
}

test('Wegsuche: über freie Wiese führt der kürzeste Weg zum Ziel', () => {
  const z = leereKarte();
  const weg = findeWeg(z, 20, 20, 26, 23);
  pruefeWeg(z, weg, [20, 20], [26, 23]);
  assert.equal(weg.length, 10, 'sechs Schritte nach rechts, drei nach unten, dazu die Startkachel');
});

test('Wegsuche: Start gleich Ziel ergibt einen Weg aus einer Kachel', () => {
  const z = leereKarte();
  assert.deepEqual(findeWeg(z, 20, 20, 20, 20), [[20, 20]]);
});

test('Wegsuche: Gebäude werden umgangen, nie durchquert', () => {
  const z = leereKarte();
  stelle(z, 'haus', 22, 19);            // 3×3 mitten im geraden Weg
  stelle(z, 'lager', 22, 22);
  const weg = findeWeg(z, 20, 21, 27, 21);
  pruefeWeg(z, weg, [20, 21], [27, 21]);
  assert.ok(weg.length > 8, 'der Weg ist länger als die Luftlinie');
});

test('Wegsuche: die Straße wird der Wiese vorgezogen, auch wenn sie etwas länger ist', () => {
  const z = leereKarte();
  strasse(z, 20, 22, 30, 22);
  strasse(z, 20, 20, 20, 22);
  strasse(z, 30, 20, 30, 22);
  const weg = findeWeg(z, 20, 20, 30, 20);
  pruefeWeg(z, weg, [20, 20], [30, 20]);
  assert.ok(weg.every(([x, y]) => istStrasse(z, x, y)), 'der ganze Weg liegt auf der Straße');
  assert.equal(weg.length, 15, 'zwei hinunter, zehn hinüber, zwei hinauf');
});

test('Wegsuche: für einen weiten Umweg lässt niemand die Wiese links liegen', () => {
  const z = leereKarte();
  strasse(z, 20, 20, 20, 32);
  strasse(z, 20, 32, 24, 32);
  strasse(z, 24, 20, 24, 32);
  const weg = findeWeg(z, 20, 20, 24, 20);
  assert.equal(weg.length, 5, 'vier Schritte über die Wiese statt 28 über die Straße');
});

test('Wegsuche: eine geschlossene Mauer sperrt – es gibt keinen Weg', () => {
  const z = leereKarte();
  ring(z, 20, 20, 26, 26);
  assert.equal(findeWeg(z, 10, 10, 23, 23), null);
  assert.equal(findeWeg(z, 23, 23, 10, 10), null);
  assert.equal(erreichbar(z, 10, 10, 23, 23), false);
  assert.equal(findeWegFlach(z, 10, 10, 23, 23), null);
  pruefeWeg(z, findeWeg(z, 22, 22, 24, 24), [22, 22], [24, 24]);
});

test('Wegsuche: Steinmauer, Wachturm und Graben sperren genauso', () => {
  for (const typ of ['steinmauer', 'graben']) {
    const z = leereKarte();
    ring(z, 20, 20, 26, 26, typ);
    assert.equal(findeWeg(z, 10, 10, 23, 23), null, typ + ' sperrt');
  }
  const z = leereKarte();
  ring(z, 20, 20, 26, 26, 'palisade', [23, 20]);
  ring(z, 20, 20, 26, 26, 'palisade', [24, 20]);
  stelle(z, 'wachturm', 23, 19);         // 2×2: füllt die Lücke 23…24 in Zeile 20
  assert.equal(findeWeg(z, 10, 10, 23, 23), null, 'der Turm schließt die Lücke');
});

test('Wegsuche: ein Tor lässt durch – der Weg führt genau durch das Tor', () => {
  const z = leereKarte();
  ring(z, 20, 20, 26, 26, 'palisade', [23, 26]);
  stelle(z, 'tor', 23, 26);
  const weg = findeWeg(z, 23, 10, 23, 23);
  pruefeWeg(z, weg, [23, 10], [23, 23]);
  assert.ok(weg.some(([x, y]) => x === 23 && y === 26), 'der Weg geht durch das Tor');
  assert.equal(erreichbar(z, 23, 10, 23, 23), true);
});

test('Wegsuche: eine Lücke in der Mauer wird gefunden, auch wenn sie auf der Rückseite liegt', () => {
  const z = leereKarte();
  ring(z, 20, 20, 26, 26, 'palisade', [23, 26]);
  const weg = findeWeg(z, 23, 15, 23, 23);
  pruefeWeg(z, weg, [23, 15], [23, 23]);
  assert.ok(weg.some(([x, y]) => x === 23 && y === 26));
});

test('Wegsuche: Marktplatz und Blumenbeet sind begehbar, das Beet aber nur zur Not', () => {
  const z = leereKarte();
  stelle(z, 'marktplatz', 22, 20);
  pruefeWeg(z, findeWeg(z, 20, 21, 23, 21), [20, 21], [23, 21]);
  assert.equal(istStrasse(z, 23, 21), true, 'auf dem Marktplatz geht man schnell wie auf der Straße');
  const b = leereKarte();
  stelle(b, 'blumenbeet', 22, 20);
  const weg = findeWeg(b, 20, 20, 24, 20);
  assert.ok(!weg.some(([x, y]) => x === 22 && y === 20), 'um das Beet wird herumgegangen');
  assert.equal(istBegehbar(b, 22, 20), true);
});

test('Wegsuche: ein gesperrtes Ziel oder ein Ziel außerhalb der Karte ergibt keinen Weg (und keinen Fehler)', () => {
  const z = leereKarte();
  stelle(z, 'haus', 22, 20);
  assert.equal(findeWeg(z, 20, 20, 23, 21), null, 'Ziel liegt im Haus');
  assert.equal(findeWeg(z, 20, 20, -1, 5), null);
  assert.equal(findeWeg(z, 20, 20, 5, KARTE), null);
  assert.equal(findeWeg(z, -3, 20, 5, 5), null);
  assert.equal(erreichbar(z, 20, 20, 99, 99), false);
  assert.equal(istBegehbar(z, -1, 0), false);
});

test('Wegsuche: wer eingebaut wurde, darf aus der gesperrten Kachel heraustreten', () => {
  const z = leereKarte();
  stelle(z, 'haus', 22, 20);
  const weg = findeWeg(z, 22, 21, 18, 21);      // Start am linken Rand im Haus
  assert.ok(weg, 'es gibt einen Weg hinaus');
  assert.deepEqual(weg[0], [22, 21]);
  for (const [x, y] of weg.slice(1)) assert.ok(begehbar(z, x, y));
});

test('Wegsuche: nach einem Umbau (geaendert) gilt die neue Lage', () => {
  const z = leereKarte();
  const vorher = findeWeg(z, 20, 23, 26, 23);
  assert.equal(vorher.length, 7);
  for (let y = 0; y < KARTE; y++) if (y !== 40) stelle(z, 'palisade', 23, y);
  const nachher = findeWeg(z, 20, 23, 26, 23);
  pruefeWeg(z, nachher, [20, 23], [26, 23]);
  assert.ok(nachher.some(([x, y]) => x === 23 && y === 40), 'der Weg führt jetzt durch die einzige Lücke');
  z.gebaeude = z.gebaeude.filter(g => g.typ !== 'palisade');
  geaendert(z);
  assert.equal(findeWeg(z, 20, 23, 26, 23).length, 7, 'ohne Mauer wieder der kurze Weg');
});

test('Wegsuche: neue Straßen ändern den Weg (auch sie zählen erst nach geaendert)', () => {
  const z = leereKarte();
  assert.equal(findeWeg(z, 20, 20, 30, 20).length, 11);
  strasse(z, 20, 21, 30, 21);
  const weg = findeWeg(z, 20, 20, 30, 20);
  assert.equal(weg.filter(([x, y]) => y === 21).length, 11, 'jetzt eine Zeile tiefer über die Straße');
});

test('Wegsuche: das Ergebnis ist eine eigene Liste – wer sie verändert, verdirbt den gemerkten Weg nicht', () => {
  const z = leereKarte();
  const a = findeWeg(z, 20, 20, 25, 20);
  a.length = 0;
  const flach = findeWegFlach(z, 20, 20, 25, 20);
  flach[0] = 99;
  const b = findeWeg(z, 20, 20, 25, 20);
  assert.equal(b.length, 6);
  assert.deepEqual(b[0], [20, 20]);
  assert.deepEqual(findeWegFlach(z, 20, 20, 25, 20), b.flat());
});

test('Wegsuche: gleiche Frage, gleiche Antwort – auch in einer Kopie des Zustands', () => {
  const z = leereKarte();
  stelle(z, 'haus', 22, 19); stelle(z, 'lager', 26, 22); strasse(z, 18, 25, 32, 25);
  const kopie = JSON.parse(JSON.stringify(z));
  for (const [a, b, c, d] of [[18, 18, 32, 27], [30, 30, 19, 19], [21, 20, 29, 23]]) {
    assert.deepEqual(findeWeg(kopie, a, b, c, d), findeWeg(z, a, b, c, d));
  }
});

test('Wegsuche: gemerkte Wege kosten fast nichts (wichtig fürs Schlafen)', () => {
  const z = leereKarte();
  for (let x = 14; x < 38; x += 4) for (let y = 14; y < 38; y += 4) stelle(z, 'muehle', x, y);
  strasse(z, 13, 28, 38, 28);
  const fragen = [];
  for (let i = 0; i < 300; i++) fragen.push([13 + (i * 7) % 25, 13 + (i * 11) % 4 * 4 + 3, 13 + (i * 13) % 25, 13 + (i * 5) % 4 * 4 + 3]);
  let t0 = performance.now();
  let gefunden = 0;
  for (const f of fragen) if (findeWegFlach(z, ...f)) gefunden++;
  const erstes = performance.now() - t0;
  t0 = performance.now();
  for (let runde = 0; runde < 20; runde++) for (const f of fragen) findeWegFlach(z, ...f);
  const gemerkt = (performance.now() - t0) / 20;
  assert.ok(gefunden > 250, 'fast alle Ziele sind erreichbar (' + gefunden + ')');
  assert.ok(erstes < 400, '300 neue Wege in ' + erstes.toFixed(1) + ' ms');
  assert.ok(gemerkt < 20, '300 gemerkte Wege in ' + gemerkt.toFixed(2) + ' ms');
});
