/* Tests zum Schliff der Dorf-Bedienung: Rückfrage „Ganze Mauer“, nichts zu früh nennen, „Wo hakt es?“, Erntefest-Preis,
   „Einen Moment …“, Miete am Haus, Triumphbogen, Absagen der Besucher. Aufruf: node --test test/schliff-dorf.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { EINHEITEN } from '../src/daten/einheiten.js';
import { EREIGNISSE } from '../src/daten/ereignisse.js';
import { JAHRESZEITEN_REGELN } from '../src/daten/jahreszeiten.js';
import { kette, hersteller, verwendung, hauptketten } from '../src/daten/ketten.js';
import { mauerAngebot, verstaerkeMauer } from '../src/dorf/ausbau.js';
import { festPreis } from '../src/dorf/erntefest.js';
import { mieteVon } from '../src/dorf/miete.js';
import { warenBilanz } from '../src/dorf/bilanz.js';
import { menge } from '../src/dorf/lager.js';
import { hatText, text } from '../src/texte.js';
import { woherText, wohinText, warenName } from '../src/ui/format.js';
import { engpaesse, warumText } from '../src/ui/fenster-wirtschaft.js';
import { freieWahl } from '../src/ui/wahl.js';
import { mieteSatz } from '../src/ui/karte.js';
import { bogenFaellig, bogenHinweis } from '../src/ui/spielende.js';
import { dorf, stelle, besetze, strasseZumLager } from './dorf-a-hilfe.js';

const quelle = n => readFileSync(new URL('../src/' + n, import.meta.url), 'utf8');

test('Ganze Mauer: Das Angebot nennt genau, was danach gebaut und bezahlt wird', () => {
  const z = dorf(), je = GEBAEUDE.steinmauer.stufen[0].kosten;
  z.forum.stufe = 8;
  for (let x = 10; x < 16; x++) stelle(z, 'steinmauer', x, 10);
  const fuelle = n => { for (const w in je) z.lager[w] = je[w] * n; };
  fuelle(0);
  assert.equal(mauerAngebot(z).grund, 'zu-teuer');
  fuelle(4);
  const p = mauerAngebot(z);
  assert.deepEqual([p.ok, p.zahl, p.von], [true, 4, 6]);
  for (const w in je) assert.equal(p.kosten[w], je[w] * 4);
  const vorher = { ...z.lager }, r = verstaerkeMauer(z);
  assert.equal(r.zahl, p.zahl);
  for (const w in p.kosten) assert.equal(vorher[w] - menge(z, w), p.kosten[w], w);
  fuelle(50);
  assert.deepEqual([mauerAngebot(z).zahl, mauerAngebot(z).von], [2, 2]);
  assert.match(quelle('ui/wahl.js'), /await rueckfrage\([\s\S]*verstaerkeMauer\(z\)/, 'erst fragen, dann bauen');
});

test('Nichts zu früh: Ketten, Sätze auf der Karte und Wahl nennen nur, was es auf der Forum-Stufe schon gibt', () => {
  assert.deepEqual(kette('mine', 4).raus, ['eisenerz']);
  assert.ok(kette('mine', 6).raus.includes('golderz'));
  assert.ok(kette('mine').raus.includes('golderz'), 'ohne Stufe zählt alles');
  for (let stufe = 1; stufe <= 8; stufe++) {
    const spaet = Object.keys(GEBAEUDE).filter(t => (GEBAEUDE[t].abForum || 1) > stufe);
    const da = Object.keys(GEBAEUDE).filter(t => !spaet.includes(t));
    const waren = new Set(da.flatMap(t => [...kette(t, stufe).raus]));
    for (const t of da) {
      for (const w of kette(t, stufe).rein) assert.ok(hersteller(w, stufe).length || kette(t).rein.includes(w));
      for (const r of GEBAEUDE[t].rezepte || []) if (r.abForum > stufe) for (const w in r.raus) if (!waren.has(w)) {
        assert.ok(!wohinText(t, stufe).includes(warenName(w)), `${t}, Forum ${stufe}: ${w}`);
        assert.ok(!woherText(t, stufe).includes(warenName(w)), `${t}, Forum ${stufe}: ${w}`);
      }
    }
    for (const w of waren) {
      const v = verwendung(w, stufe);
      for (const t of v.betriebe) assert.ok(!spaet.includes(t), `${w} → ${t} ab Forum ${stufe}`);
      for (const e of v.einheiten) assert.ok((EINHEITEN[e].abForum || 1) <= stufe);
    }
    for (const k of hauptketten(stufe)) for (const g of k.glieder) assert.ok(!spaet.includes(g.typ ?? g), `Kette mit ${g.typ ?? g} auf Forum ${stufe}`);
  }
  const z = dorf();
  const mine = stelle(z, 'mine', 10, 10), weide = stelle(z, 'weide', 20, 10);
  const namen = g => freieWahl(z, g).map(w => w.ware);
  z.forum.stufe = 5;
  assert.deepEqual(namen(mine), ['eisenerz']);
  assert.ok(!namen(weide).includes('pferde') && !namen(weide).includes('milch'));
  z.forum.stufe = 7;
  assert.equal(namen(mine).length, 2);
  assert.equal(namen(weide).length, 4);
  assert.doesNotMatch(text('gebaeude.weide'), /Pferd|Milch/);
});

test('Wo hakt es?: gleiche Fälle zusammen, Essen zuerst, dann anderes Knappes; was nur Zeit braucht, zuletzt', () => {
  const s = (id, typ, grund, fehlt = []) => ({ g: { id, typ }, grund, fehlt });
  const liste = engpaesse([
    s(1, 'steinbruch', 'lager-voll'), s(2, 'saegewerk', 'fehlt-ware', ['holz']), s(3, 'hafen', 'zugefroren'), s(4, 'holzfaeller', 'keine-arbeiter'),
    s(5, 'holzfaeller', 'keine-arbeiter'), s(6, 'baeckerei', 'fehlt-ware', ['mehl']), s(7, 'ziegelei', 'pausiert'), s(8, 'lehmgrube', 'im-bau'), s(9, 'lehmgrube', 'ohne-strasse')
  ], [{ ware: 'brot', urteil: 'zu-wenig' }, { ware: 'holz', urteil: 'zu-wenig' }, { ware: 'fisch', urteil: 'zu-wenig' }, { ware: 'ziegel', urteil: 'passt' }]);
  assert.deepEqual(liste.map(e => e.typ), ['baeckerei', 'holzfaeller', 'lehmgrube', 'saegewerk', 'steinbruch', 'hafen', 'ziegelei']);
  assert.deepEqual(liste[1].ids, [4, 5]);
  assert.deepEqual(liste.slice(0, 3).map(e => e.ware), ['brot', 'holz', null]);
});

test('Waren: Fehlt Milch und eine Weide steht da, heißt der Rat umstellen, nicht „niemand stellt es her“', () => {
  const z = dorf();
  z.forum.stufe = 7;
  const k = besetze(z, stelle(z, 'kaeserei', 10, 10)); strasseZumLager(z, k);
  const milch = () => warenBilanz(z).find(e => e.ware === 'milch');
  assert.equal(milch().grund, 'kein-betrieb');
  const weide = besetze(z, stelle(z, 'weide', 16, 10)); strasseZumLager(z, weide); weide.rezept = 1;
  assert.deepEqual([milch().grund, milch().gebaeude], ['umstellen', weide.id]);
  assert.match(warumText(z, milch()), /Weide/);
});

test('Erntefest: Wein kostet ein Viertel je Einwohner', () => {
  assert.equal(JAHRESZEITEN_REGELN.fest.weinJeEinwohner, 0.25);
  const z = dorf(), n = z.einwohner.filter(e => !e.fort).length;
  assert.equal(festPreis(z).wein, Math.ceil(n / 4));
});

test('„Einen Moment …“ deckt Uhr und Dorf ganz zu, das Fenster danach nicht mehr', () => {
  const js = quelle('ui/abwesenheit.js'), css = quelle('ui/abwesenheit.css');
  assert.match(js, /function zeigeMoment\(\) \{\s*leere\(\);\s*ebene\.classList\.add\('rechnet'\)/);
  assert.match(js, /function leere\(\) \{[^}]*classList\.remove\('rechnet'\)/);
  const farbe = css.match(/\.abw-ebene\.rechnet \{ background: var\((--[a-z]+)\); \}/);
  assert.ok(farbe, 'eigener Grund');
  assert.match(quelle('ui/stil.css'), new RegExp(farbe[1] + ': #[0-9a-f]{6};'), 'deckend, nicht durchsichtig');
});

test('Haus: Die Karte nennt die Miete am Tag, auch warum keine kommt', () => {
  const z = dorf(), haus = z.gebaeude.find(g => g.typ === 'haus');
  z.zufriedenheit.wert = 80;
  for (const e of z.einwohner) e.heim = haus.id;
  const m = mieteVon(z, haus);
  assert.ok(m.muenzen > 0);
  assert.equal(mieteSatz(m), text('karte.miete', { zahl: String(Math.round(m.muenzen * 10) / 10).replace('.', ',') }));
  assert.equal(mieteSatz({ ...m, muenzen: 1 }), text('karte.miete-1'));
  z.zufriedenheit.wert = 0;
  assert.equal(mieteSatz(mieteVon(z, haus)), text('karte.miete-unzufrieden'));
  for (const e of z.einwohner) e.heim = null;
  assert.equal(mieteSatz(mieteVon(z, haus)), text('karte.miete-leer'));
});

test('Triumphbogen: einmal fällig, der Hinweis nennt, was noch bleibt', () => {
  const z = dorf();
  assert.equal(bogenFaellig(z), false);
  z.statistik = { ...z.statistik, bau: { triumphbogen: 100 } };
  assert.equal(bogenFaellig(z), true);
  z.statistik.bau.bogenGezeigt = 1;
  assert.equal(bogenFaellig(JSON.parse(JSON.stringify(z))), false, 'auch nach dem Laden');
  assert.match(bogenHinweis(false, 3, 20), /3 von 20/);
  assert.equal(bogenHinweis(true, 20, 20), text('sieg.hinweis'));
});

test('Besuch: Jeder Besucher hat seinen eigenen Abschied, der Esel ist ein Esel', () => {
  for (const d of EREIGNISSE) {
    const k = 'ereignis.' + d.schluessel + '.nein';
    assert.ok(hatText(k), k);
    assert.doesNotMatch(text(k), /Figur|!/);
  }
  assert.equal(EREIGNISSE.find(d => d.schluessel === 'tier').figur.tier, 'esel');
});
