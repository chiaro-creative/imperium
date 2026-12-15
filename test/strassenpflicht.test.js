/* Straßenpflicht (Runde 2 nach Fabrices Spieltest): Ein Betrieb arbeitet nur, wenn eine Straße von ihm bis zu einem
   Lager oder zum Forum führt. Felder brauchen keine. Straßen kosten nichts.
   Startdorf: Forum 24,24 · Lager 20,29 · Straße auf Reihe 28 von x 17 bis 34 und Spalte 26 von y 29 bis 33. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGELN } from '../src/daten/regeln.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { menge } from '../src/dorf/lager.js';
import { legeWeg, entferneWeg, brauchtWeg, hatLagerAnschluss, amLagerNetz, reisseAb } from '../src/dorf/bauen.js';
import { betriebZustand, saee, feldZustand } from '../src/dorf/produktion.js';
import { waehleZeichen, ZEICHEN_KARTEN } from '../src/grafik/zeichen.js';
import { dorf, stelle, stelleUhr, besetze, arbeite, takte, strasseZumLager } from './dorf-a-hilfe.js';

const HOLZ = GEBAEUDE.holzfaeller.rezepte[0];

test('Regel: Straßen sind Pflicht und kosten nichts', () => {
  assert.equal(REGELN.wegPflicht, true);
  assert.deepEqual(REGELN.wegKosten, {});
});

test('brauchtWeg: Betriebe mit Rezept ja – Felder, Häuser, Kaserne, Lager nein', () => {
  for (const typ of ['holzfaeller', 'steinbruch', 'muehle', 'baeckerei', 'saegewerk', 'schmied', 'kelterei']) assert.equal(brauchtWeg(typ), true, typ);
  for (const typ of ['weizenfeld', 'weinberg', 'olivenhain', 'haus', 'kaserne', 'lager', 'forum', 'taverne', 'wachturm']) assert.equal(brauchtWeg(typ), false, typ);
  for (const typ in GEBAEUDE) if (GEBAEUDE[typ].feld) assert.equal(brauchtWeg(typ), false, typ + ' ist ein Feld');
});

test('Ohne Straße steht der Betrieb: kein Erzeugnis, Grund ohne-strasse, Zeichen weg', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  assert.equal(hatLagerAnschluss(z, g), false);
  arbeite(z, HOLZ.takte * 3);
  assert.equal(menge(z, 'holz'), holz);
  const b = betriebZustand(z, g);
  assert.deepEqual([b.laeuft, b.grund, b.weg], [false, 'ohne-strasse', false]);
  assert.equal(waehleZeichen(g, GEBAEUDE.holzfaeller, null, b), 'weg');
  assert.ok(ZEICHEN_KARTEN.weg, 'das Zeichen hat ein Bild');
});

test('Ein Stück Straße daneben reicht nicht – sie muss bis zum Lager oder Forum führen', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  legeWeg(z, 16, 18); legeWeg(z, 16, 19);
  assert.equal(hatLagerAnschluss(z, g), false);
  assert.equal(betriebZustand(z, g).grund, 'ohne-strasse');
  for (let y = 20; y <= 27; y++) legeWeg(z, 16, y);
  assert.equal(hatLagerAnschluss(z, g), false, 'endet eine Kachel neben der Startstraße (17,28): Ecken zählen nicht');
  legeWeg(z, 17, 27);
  assert.equal(hatLagerAnschluss(z, g), true);
  arbeite(z, HOLZ.takte);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
  assert.equal(betriebZustand(z, g).grund, null);
});

test('Straße weg: der Betrieb steht wieder, die angefangene Arbeit geht nicht verloren', () => {
  const z = dorf(), g = besetze(z, stelle(z, 'holzfaeller', 16, 16)), holz = menge(z, 'holz');
  assert.ok(strasseZumLager(z, g) > 0);
  arbeite(z, HOLZ.takte / 2);
  const fort = g.prod.fort;
  assert.ok(fort > 0);
  const weg = Object.keys(z.wege).find(k => { const [x, y] = k.split(',').map(Number); return (x === 16 || x === 17) && y === 18; });
  const [wx, wy] = weg.split(',').map(Number);
  entferneWeg(z, wx, wy);
  assert.equal(hatLagerAnschluss(z, g), false);
  arbeite(z, HOLZ.takte * 2);
  assert.equal(menge(z, 'holz'), holz);
  assert.equal(g.prod.fort, fort);
  legeWeg(z, wx, wy);
  arbeite(z, HOLZ.takte / 2);
  assert.equal(menge(z, 'holz'), holz + HOLZ.raus.holz);
});

test('Das Forum zählt wie ein Lager; ein zweites Lager schließt ein eigenes Netz an', () => {
  const z = dorf();
  for (const k of Object.keys(z.wege)) delete z.wege[k];        // alle Straßen weg
  z.rev++;
  const forum = z.gebaeude.find(g => g.typ === 'forum'), df = GEBAEUDE.forum;
  const g = besetze(z, stelle(z, 'saegewerk', forum.x + df.b + 1, forum.y));
  assert.equal(hatLagerAnschluss(z, g), false);
  legeWeg(z, forum.x + df.b, forum.y);                             // eine Kachel zwischen Forum und Sägewerk
  assert.equal(hatLagerAnschluss(z, g), true);
  assert.equal(amLagerNetz(z, forum.x + df.b, forum.y), true);
  /* weit weg: ein Betrieb neben einem neuen Lager, mit einer Kachel Straße dazwischen */
  const lager = stelle(z, 'lager', 16, 16), h = besetze(z, stelle(z, 'holzfaeller', 20, 16));
  assert.equal(hatLagerAnschluss(z, h), false);
  legeWeg(z, 19, 16);
  assert.equal(hatLagerAnschluss(z, h), true);
  reisseAb(z, lager.id);
  assert.equal(hatLagerAnschluss(z, h), false, 'ohne das Lager führt die Straße nirgends mehr hin');
});

test('Ein Tor in der Mauer unterbricht die Straße nicht', () => {
  const z = dorf();
  z.forum.stufe = 2;
  const g = besetze(z, stelle(z, 'holzfaeller', 18, 20));
  /* Straße von der Startstraße (18,28) nach oben, bei 18,25 steht ein Tor statt Straße */
  for (const y of [27, 26]) legeWeg(z, 18, y);
  stelle(z, 'tor', 18, 25);
  for (const y of [24, 23, 22]) legeWeg(z, 18, y);
  assert.equal(GEBAEUDE.tor.begehbar, true);
  assert.equal(hatLagerAnschluss(z, g), true);
});

test('Felder brauchen keine Straße: säen und wachsen geht frei auf der Wiese', () => {
  const z = dorf();
  stelleUhr(z, 0, 0.1);
  const feld = besetze(z, stelle(z, 'weizenfeld', 16, 16));
  assert.equal(saee(z, feld.id).ok, true);
  takte(z, 600);
  const f = feldZustand(z, feld);
  assert.ok(f.wachstum > 0 || f.fortschritt > 0, 'das Feld wächst');
  assert.notEqual(f.grund, 'ohne-strasse');
});

test('Startdorf: die Straße vor dem Forum führt zum Lager, ein Betrieb daran arbeitet sofort', () => {
  const z = dorf();
  assert.equal(amLagerNetz(z, 17, 28), true);
  assert.equal(amLagerNetz(z, 26, 33), true);
  const g = besetze(z, stelle(z, 'muehle', 23, 29));          // der Platz, den das Tutorial für die Mühle vorschlägt
  assert.equal(hatLagerAnschluss(z, g), true);
});

/* ------------------------------------------------------------------ Alte Spielstände und Ketten */

test('schliesseAlleAn: ein Dorf aus der Zeit vor der Straßenpflicht läuft nach dem Anschließen wieder', async () => {
  const { schliesseAlleAn, wegZumLager } = await import('../src/dorf/bauen.js');
  const z = dorf();
  const a = besetze(z, stelle(z, 'holzfaeller', 17, 22)), b = besetze(z, stelle(z, 'steinbruch', 31, 18)), c = besetze(z, stelle(z, 'muehle', 23, 29));
  assert.deepEqual(wegZumLager(z, c), [], 'die Mühle steht schon an der Startstraße');
  const strecke = wegZumLager(z, a);
  assert.ok(strecke.length > 0 && strecke.every(([x]) => x === strecke[0][0]), 'vom Holzfäller führt eine gerade Linie zur Straße: ' + JSON.stringify(strecke));
  const r = schliesseAlleAn(z);
  assert.deepEqual([r.betriebe, r.ohne], [2, 0]);
  assert.ok(r.kacheln >= strecke.length);
  for (const g of [a, b, c]) assert.equal(hatLagerAnschluss(z, g), true, g.typ);
  assert.deepEqual(schliesseAlleAn(z), { betriebe: 0, kacheln: 0, ohne: 0 }, 'beim zweiten Mal gibt es nichts mehr zu tun');
});

test('Warenketten: aus den Rezepten abgeleitet, jede endet bei einem fertigen Gut', async () => {
  const { kette, hersteller, abnehmer, verwendung, hauptketten } = await import('../src/daten/ketten.js');
  assert.deepEqual(kette('saegewerk'), { rein: ['holz'], raus: ['bretter'] });
  assert.deepEqual(kette('kelterei'), { rein: ['trauben'], raus: ['wein'] }, 'Most ist nur eine Zwischenstufe im selben Haus');
  assert.deepEqual(kette('weizenfeld'), { rein: [], raus: ['weizen'] });
  assert.deepEqual(kette('haus'), { rein: [], raus: [] });
  assert.deepEqual(hersteller('mehl'), ['muehle']);
  assert.ok(abnehmer('holz').includes('saegewerk') && abnehmer('holz').includes('baeckerei'));
  assert.equal(verwendung('brot').volk, 'essen');
  assert.deepEqual(verwendung('bogen').einheiten, ['bogenschuetze']);
  const ketten = hauptketten().map(k => k.glieder.map(g => g.typ).join('>') + '=' + k.ware);
  for (const soll of ['weizenfeld>muehle>baeckerei=brot', 'holzfaeller>saegewerk=bretter', 'mine>schmelze>schmied=waffen']) assert.ok(ketten.includes(soll), soll + ' fehlt in ' + ketten.join(' | '));
  /* jede Zutat eines Betriebs kann im Dorf hergestellt werden – sonst wäre die Kette nicht spielbar */
  /* Ausnahme bis der Hafen da ist (Auftrag „Fluss“, anderer Zweig): Fisch für die Garum-Siederei kommt vom Hafen. */
  const spaeter = GEBAEUDE.hafen ? [] : ['fisch'];
  for (const typ in GEBAEUDE) for (const w of kette(typ).rein) assert.ok(spaeter.includes(w) || hersteller(w).length > 0, typ + ' braucht ' + w + ', aber niemand stellt es her');
});
