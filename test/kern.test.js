import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { gebaeudeAuf, baufeld, imBaufeld, begehbar, tuer } from '../src/kern/raster.js';
import { hat, nimm, gib, menge, kapazitaet } from '../src/dorf/lager.js';
import { exportiereText, importiereText } from '../src/kern/speicher.js';
import { zufall } from '../src/kern/zufall.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { FORUM } from '../src/daten/forum.js';

test('neuer Zustand ist reines JSON und hat ein Forum', () => {
  const z = neuerZustand();
  assert.deepEqual(JSON.parse(JSON.stringify(z)), z);
  assert.equal(z.gebaeude.filter(g => g.typ === 'forum').length, 1);
  assert.ok(z.einwohner.length > 0);
});

test('Zeit: ein Tag hat 2400 Takte, 6 Tage sind eine Jahreszeit', () => {
  const z = neuerZustand();
  z.zeit.takt = 0;
  assert.equal(TAKTE_PRO_TAG, 2400);
  spuleVor(z, TAKTE_PRO_TAG * 6);
  const i = zeitInfo(z);
  assert.equal(i.jahreszeit, 1);
  assert.equal(i.tag, 1);
  spuleVor(z, TAKTE_PRO_TAG * 18);
  assert.equal(zeitInfo(z).jahr, 2);
});

test('Raster kennt Gebäude, Baufeld und Tür', () => {
  const z = neuerZustand();
  const forum = z.gebaeude.find(g => g.typ === 'forum');
  assert.equal(gebaeudeAuf(z, forum.x + 1, forum.y + 1), forum);
  assert.equal(begehbar(z, forum.x, forum.y), false);
  const f = baufeld(z);
  assert.equal(f.groesse, 20);
  assert.ok(imBaufeld(z, f.x0, f.y0) && !imBaufeld(z, f.x0 - 1, f.y0));
  const g = erzeugeGebaeude(z, 'haus', 16, 16);
  assert.equal(gebaeudeAuf(z, 18, 18), g);
  assert.equal(tuer(g).ky, 19);
});

test('Lager: nehmen ganz oder gar nicht, Obergrenze', () => {
  const z = neuerZustand();
  assert.equal(nimm(z, { holz: 10, stein: 99999 }), false);
  const vorher = menge(z, 'holz');
  assert.equal(nimm(z, { holz: 10 }), true);
  assert.equal(menge(z, 'holz'), vorher - 10);
  const k = kapazitaet(z);
  gib(z, 'holz', 99999);
  assert.equal(menge(z, 'holz'), k);
  assert.ok(hat(z, { holz: k }));
});

test('Spielstand sichern und wieder einlesen', () => {
  const z = neuerZustand();
  spuleVor(z, 50);
  const zurueck = importiereText(exportiereText(z));
  zurueck.rev = z.rev;
  assert.deepEqual(zurueck, z);
  assert.equal(importiereText('Unsinn'), null);
});

test('Zufall ist wiederholbar', () => {
  const a = neuerZustand(5), b = neuerZustand(5);
  assert.equal(zufall(a), zufall(b));
});

test('Daten: alle Kosten und Rezepte nennen bekannte Waren', () => {
  const pruefe = (waren, wo) => { for (const w in waren || {}) assert.ok(WAREN[w], 'unbekannte Ware ' + w + ' bei ' + wo); };
  for (const typ in GEBAEUDE) {
    const d = GEBAEUDE[typ];
    pruefe(d.kosten, typ);
    for (const r of d.rezepte || []) { pruefe(r.rein, typ); pruefe(r.raus, typ); }
    if (d.feld) assert.ok(WAREN[d.feld.ware]);
    for (const s of d.stufen || []) pruefe(s.kosten, typ);
  }
  for (const f of FORUM) pruefe(f.kosten, 'Forum ' + f.stufe);
});
