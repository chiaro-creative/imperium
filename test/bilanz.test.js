/* Tests für dorf/bilanz.js (Warenurteil, Gebäudeliste) und dorf/miete.js. Aufruf: node --test test/bilanz.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { kapazitaet } from '../src/dorf/lager.js';
import { warenBilanz, gebaeudeBilanz, gebaeudeZustand, ernteJeTag, tageBisErnte, VORRAT_TAGE } from '../src/dorf/bilanz.js';
import { muenzenJeTag } from '../src/dorf/miete.js';
import { dorf, stelle, besetze, kopie, strasseZumLager, arbeite, stelleUhr } from './dorf-a-hilfe.js';

const urteil = (z, ware) => warenBilanz(z).find(e => e.ware === ware);
function betrieb(z, typ, x, y) { const g = besetze(z, stelle(z, typ, x, y)); if (GEBAEUDE[typ].rezepte) strasseZumLager(z, g); return g; }

test('warenBilanz verändert nichts und nennt keine Münzen', () => {
  const z = dorf(), vorher = kopie(z);
  assert.equal(warenBilanz(z).some(e => e.ware === 'muenzen'), false);
  assert.deepEqual(z, vorher);
});

test('Brot: ohne Bäckerei zu wenig (kein-betrieb), sobald der Vorrat keine vier Tage reicht', () => {
  const z = dorf();
  z.lager.brot = 5;
  const e = urteil(z, 'brot');
  assert.deepEqual([e.urteil, e.grund, e.typ], ['zu-wenig', 'kein-betrieb', 'baeckerei']);
  assert.ok(e.reicht < VORRAT_TAGE);
  z.lager.brot = Math.ceil(e.braucht * (VORRAT_TAGE + 1));
  const f = urteil(z, 'brot');
  assert.deepEqual([f.urteil, f.grund], ['passt', 'reicht']);
});

test('zu wenig nennt den Betrieb, der steht, oder die Zutat, die fehlt', () => {
  const z = dorf();
  z.lager.brot = 0; z.lager.mehl = 0; z.lager.weizen = 0; z.lager.holz = 200;
  const b = stelle(z, 'baeckerei', 16, 16);
  strasseZumLager(z, b);
  let e = urteil(z, 'brot');
  assert.deepEqual([e.urteil, e.grund, e.gebaeude], ['zu-wenig', 'steht', b.id], 'niemand arbeitet dort');
  besetze(z, b);
  e = urteil(z, 'brot');
  assert.deepEqual([e.urteil, e.grund, e.zutat], ['zu-wenig', 'zutat', 'mehl']);
  assert.deepEqual([urteil(z, 'mehl').urteil, urteil(z, 'mehl').grund], ['zu-wenig', 'kein-betrieb']);
});

test('zu viel: volles Lager, und es kommt noch mehr; liefert keiner mehr nach, passt es', () => {
  const z = dorf(), h = betrieb(z, 'holzfaeller', 16, 16);
  z.lager.holz = kapazitaet(z);
  assert.deepEqual([urteil(z, 'holz').urteil, urteil(z, 'holz').grund], ['zu-viel', 'voll']);
  h.arbeiter = [];
  assert.equal(urteil(z, 'holz').urteil, 'passt');
});

test('Baustoff ist mit halb vollem Lager nie zu viel, aus dem Nichts aber zu wenig', () => {
  const z = dorf(), h = betrieb(z, 'holzfaeller', 16, 16);
  z.lager.holz = Math.round(kapazitaet(z) * 0.7);
  assert.equal(urteil(z, 'holz').urteil, 'passt');
  h.arbeiter = []; z.lager.holz = 0;
  assert.deepEqual([urteil(z, 'holz').urteil, urteil(z, 'holz').grund], ['zu-wenig', 'steht']);
});

test('Zwischenstufen im selben Haus (Most) gelten nicht als Mangel', () => {
  const z = dorf();
  z.forum.stufe = 3;
  betrieb(z, 'kelterei', 16, 16);
  z.lager.trauben = 100; z.lager.most = 0;
  assert.equal(urteil(z, 'most').urteil, 'passt');
  assert.ok(urteil(z, 'wein').herein > 5);
});

test('ernteJeTag: Weizen sät dreimal, Oliven zweimal im Jahr (je 24 Tage)', () => {
  assert.equal(ernteJeTag(GEBAEUDE.weizenfeld.feld), 3 * GEBAEUDE.weizenfeld.feld.ertrag / 24);
  assert.equal(ernteJeTag(GEBAEUDE.olivenhain.feld), 2 * GEBAEUDE.olivenhain.feld.ertrag / 24);
});

test('Das Urteil springt nicht mit der Uhr: nachts und im Winter dasselbe wie am Tag', () => {
  const z = dorf();
  betrieb(z, 'holzfaeller', 16, 16); betrieb(z, 'weizenfeld', 16, 20); betrieb(z, 'muehle', 30, 16);
  const bild = () => warenBilanz(z).map(e => [e.ware, e.urteil, e.herein.toFixed(2), e.braucht.toFixed(2)]);
  const tags = bild();
  stelleUhr(z, 1, 0.9);
  assert.deepEqual(bild(), tags);
  stelleUhr(z, 19, 0.3);
  const ohneBrot = l => l.filter(e => e[0] !== 'brot');
  assert.deepEqual(ohneBrot(bild()), ohneBrot(tags), 'nur Brot schaut auf die nächste Ernte');
});

test('tageBisErnte: wachsendes Feld, leeres Feld zur Saatzeit, Herbst und Winter bis nach der Frühlingssaat', () => {
  const z = dorf();
  stelleUhr(z, 0, 0);
  assert.equal(tageBisErnte(z), null, 'ohne Weizenfeld');
  const f = betrieb(z, 'weizenfeld', 16, 20), wuchs = GEBAEUDE.weizenfeld.feld.reifNach / 2400;
  f.feld = null;
  assert.equal(tageBisErnte(z), wuchs, 'im Frühling leer: säen und warten');
  f.feld = { gesaet: true, wuchs: 2400 };
  assert.equal(tageBisErnte(z), wuchs - 1);
  f.feld = null;
  stelleUhr(z, 20, 0);
  assert.equal(tageBisErnte(z), 4 + wuchs, 'Winter: noch vier Tage, dann säen');
});

test('Brot im Winter: zu wenig, wenn der Vorrat nicht bis zur Ernte reicht – Mehl und Weizen zählen mit', () => {
  const z = dorf();
  betrieb(z, 'weizenfeld', 16, 20); betrieb(z, 'muehle', 30, 16); betrieb(z, 'baeckerei', 34, 16);
  for (const g of z.gebaeude) if (g.typ === 'weizenfeld') g.feld = null;
  stelleUhr(z, 19, 0.3);
  Object.assign(z.lager, { brot: 5, mehl: 0, weizen: 0 });
  const e = urteil(z, 'brot');
  assert.equal(e.urteil, 'zu-wenig');
  if (e.grund === 'bis-ernte') assert.ok(e.reicht < e.ernte);
  Object.assign(z.lager, { brot: 20, mehl: 30, weizen: 0 });
  const knapp = urteil(z, 'brot');
  assert.deepEqual([knapp.urteil, knapp.grund], ['zu-wenig', 'bis-ernte']);
  z.lager.mehl = 300;
  assert.equal(urteil(z, 'brot').urteil, 'passt', 'Mehl wird zu Brot');
});

test('gebaeudeBilanz: je Art mit Zahl, Stufe und Zustand; was steht, kommt zuerst', () => {
  const z = dorf();
  const a = betrieb(z, 'muehle', 16, 16), b = stelle(z, 'muehle', 20, 16), c = stelle(z, 'muehle', 24, 16);
  a.stufe = 2; z.lager.weizen = 50;
  c.status = 'bau'; c.rest = 10;
  const m = gebaeudeBilanz(z).find(e => e.typ === 'muehle');
  assert.deepEqual([m.zahl, m.steht, m.bau], [3, 1, 1]);
  assert.deepEqual(m.teile.map(t => [t.id, t.stufe, t.art, t.grund]), [[b.id, 1, 'steht', 'ohne-strasse'], [c.id, 1, 'bau', null], [a.id, 2, 'laeuft', null]]);
  assert.equal(gebaeudeBilanz(z).reduce((n, e) => n + e.zahl, 0), z.gebaeude.length, 'jedes Gebäude genau einmal');
});

test('gebaeudeZustand: Felder und Häuser', () => {
  const z = dorf(), f = stelle(z, 'weizenfeld', 16, 16), h = z.gebaeude.find(g => g.typ === 'haus');
  assert.equal(gebaeudeZustand(z, h).art, 'ruhig');
  assert.deepEqual([gebaeudeZustand(z, f).art, gebaeudeZustand(z, f).grund], ['steht', 'keine-arbeiter']);
  besetze(z, f);
  arbeite(z, 2);
  assert.equal(gebaeudeZustand(z, f).art, 'laeuft');
  f.feld = { gesaet: false, wuchs: 0, rest: 0 };
  stelleUhr(z, 19);
  assert.deepEqual([gebaeudeZustand(z, f).art, gebaeudeZustand(z, f).grund], ['ruhig', 'falsche-jahreszeit']);
});

test('muenzenJeTag: die Schnittstelle zum Paket Balance – Summe aus den Teilen, verändert nichts', () => {
  const z = dorf(), vorher = kopie(z), m = muenzenJeTag(z);
  assert.deepEqual(Object.keys(m).sort(), ['ausgaben', 'miete', 'praegerei', 'summe', 'tribut']);
  for (const k in m) assert.ok(Number.isFinite(m[k]), k);
  assert.ok(Math.abs(m.miete + m.tribut + m.praegerei - m.ausgaben - m.summe) < 0.11);
  assert.deepEqual(z, vorher);
});
