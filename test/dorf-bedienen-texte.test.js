/* Tests der Anzeige „Dorf bedienen“ (KONZEPT 15.2): Worte der Übersicht, Münzen am Tag, Auswahl der Rekruten, Texte der Absagen.
   Aufruf: node --test test/dorf-bedienen-texte.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../src/kern/zustand.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { gebaeudeBilanz, warenBilanz } from '../src/dorf/bilanz.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import { rekrutKandidaten, kannAusbilden } from '../src/dorf/militaer.js';
import { wirtschaftsLage, zustandText, stufenText, stehGrund, warumText, muenzenTeile, teilText } from '../src/ui/fenster-wirtschaft.js';
import { vorwahl, waehleUm, naechsterOhneArbeit } from '../src/ui/fenster-kaserne.js';
import { HINWEISE } from '../src/ui/hinweise.js';
import { grundText } from '../src/ui/format.js';
import { TEXTE_DORF_BEDIENEN } from '../src/texte/dorf-bedienen.js';
import { SZENEN } from '../pruef/szenen.js';

const dorf = () => { const z = neuerZustand(7); SZENEN.dorf(z); return z; };
const offenePlatzhalter = s => /\{[a-z]+\}/i.test(s) || /^uebersicht\./.test(s);

test('Gebäudeliste: jedes Gebäude ist gezählt, jeder Zustand hat Worte, das Forum nennt seine Stufe', () => {
  const z = dorf(), bilanz = gebaeudeBilanz(z);
  assert.equal(bilanz.reduce((n, e) => n + e.zahl, 0), z.gebaeude.length);
  for (const e of bilanz) {
    assert.ok(!offenePlatzhalter(zustandText(e)), e.typ + ': ' + zustandText(e));
    for (const t of e.teile) assert.ok(!offenePlatzhalter(teilText(t)), e.typ + ': ' + teilText(t));
  }
  assert.equal(stufenText(bilanz.find(e => e.typ === 'forum')), 'Stufe ' + z.forum.stufe);
  assert.equal(stufenText(bilanz.find(e => e.typ === 'haus')), 'Stufe 1 und 2');
  assert.equal(stufenText(bilanz.find(e => e.typ === 'palisade')), '');
});

test('Jeder Grund, aus dem ein Betrieb stehen kann, hat eigene Worte', () => {
  for (const g of ['ohne-strasse', 'keine-arbeiter', 'lager-voll', 'pausiert', 'beschaedigt', 'arbeit-ruht', 'zugefroren', 'im-bau']) {
    assert.notEqual(stehGrund(g), stehGrund('gibt-es-nicht'), g);
  }
  assert.equal(stehGrund('fehlt-ware', ['weizen']), 'es fehlt Weizen');
});

test('Warenliste: jedes „zu wenig“ und „zu viel“ sagt in einem Satz warum', () => {
  for (const name of ['dorf', 'voll']) {
    const z = neuerZustand(7);
    SZENEN[name](z);
    for (const w of warenBilanz(z)) {
      const s = warumText(z, w);
      assert.ok(!offenePlatzhalter(s), w.ware + ': ' + s);
      if (w.urteil !== 'passt') assert.ok(s.length > 5, w.ware + ' ist ' + w.urteil + ' ohne Begründung');
    }
  }
});

test('Ein leeres Feld gilt nicht als Engpass: Gesät wird von selbst', () => {
  const z = neuerZustand(7);
  z.gebaeude = []; geaendert(z);
  const f = erzeugeGebaeude(z, 'weizenfeld', 20, 20, 'aktiv');
  z.einwohner[0].arbeit = f.id; z.einwohner[0].rolle = 'arbeiter'; f.arbeiter = [z.einwohner[0].id];
  assert.equal(betriebZustand(z, f).grund, null);
  assert.deepEqual(wirtschaftsLage(z).stehen, []);
});

test('Münzen am Tag: nur was es gibt, Ausgaben mit Minus', () => {
  assert.equal(muenzenTeile({ miete: 8.4, tribut: 0, praegerei: 12.2, ausgaben: 3, summe: 17.6 }), 'Miete +8,4, Prägerei +12, Ausgaben −3');
  assert.equal(muenzenTeile({ miete: 0, tribut: 0, praegerei: 0, ausgaben: 0, summe: 0 }), '');
});

test('Rekruten wählen: vorgeschlagen werden die Besten ohne Arbeit; Antippen tauscht, wenn schon genug gewählt sind', () => {
  const z = dorf(), k = rekrutKandidaten(z);
  assert.deepEqual(vorwahl(k, 2), [k[0].id, k[1].id]);
  assert.ok(k[0].frei);
  assert.deepEqual(waehleUm([1], 2, 1), [2]);
  assert.deepEqual(waehleUm([1, 2], 3, 2), [2, 3]);
  assert.deepEqual(waehleUm([1, 2], 1, 2), [2]);
  assert.deepEqual(waehleUm([], 5, 1), [5]);
});

test('Absagen: ohne Auswahl, Platz 1, unvollständig – je ein eigener Satz', () => {
  for (const grund of ['auswahl', 'dorf', 'unvollstaendig']) {
    const s = grundText({ ok: false, grund });
    assert.notEqual(s, grundText({ ok: false, grund: 'gibt-es-nicht' }), grund);
    assert.equal((s.match(/[.!?]/g) || []).length, 1, s);
  }
  assert.equal(kannAusbilden(dorf(), 'wache', []).grund, 'auswahl');
});

test('Texte: kein Ausrufezeichen, kein doppelter Schlüssel mit den übrigen Texten', async () => {
  const { TEXTE } = await import('../src/texte.js');
  for (const [k, v] of Object.entries(TEXTE_DORF_BEDIENEN)) {
    assert.ok(!v.includes('!'), k);
    assert.equal(TEXTE[k], v, k + ' wird überschrieben');
  }
  assert.ok(GEBAEUDE.haus);
});

test('Kaserne: Nach dem Ausbilden wird nie still jemand mit Arbeit vorgewählt', () => {
  const k = [{ id: 1, frei: true }, { id: 2, frei: true }, { id: 3, frei: false }];
  assert.equal(naechsterOhneArbeit(k, 1), true);
  assert.equal(naechsterOhneArbeit(k, 2), true);
  assert.equal(naechsterOhneArbeit(k, 3), false);
  assert.equal(naechsterOhneArbeit(k.slice(2), 1), false);
  assert.equal(naechsterOhneArbeit([], 1), false);
});

test('Miete-Hinweis: erst ab Forum 2, vorher stehen oben keine Münzen', () => {
  const h = HINWEISE.find(h => h.id === 'miete');
  assert.equal(!!h.wann({ forum: { stufe: 1 }, miete: { gestern: 4 } }), false);
  assert.equal(!!h.wann({ forum: { stufe: 2 }, miete: { gestern: 4 } }), true);
  assert.equal(!!h.wann({ forum: { stufe: 2 } }), false);
});
