/* Tests: Veteranen (KONZEPT 14.5) und Chronik (KONZEPT 14.6).
   Aufruf: node --test test/veteranen-chronik.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner, erzeugeGebaeude } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { pruefeStand } from '../src/kern/speicher.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { leuteJe } from '../src/daten/einheiten.js';
import { ZEIT } from '../src/daten/zeit.js';
import { soldaten, entlasse } from '../src/dorf/militaer.js';
import {
  VETERANEN, BEINAMEN, rangNach, rangVon, staerkeFaktor, zaehleUeberlebt, meldeBefoerderte, erfahrungVon, erfahrungImDorf,
  erfahrungFuerTrupps, gefalleneAus, anzeigeName, vollerName, raengeJeEinheit
} from '../src/dorf/veteranen.js';
import { CHRONIK, GEWICHT, stand, schreibe, eintraege, jahre, starteChronik } from '../src/dorf/chronik.js';
import { taktWelt, schickeArmee, vorschauAngriff, armeeStaerke, berichte, verteidigungInfo } from '../src/welt/welt.js';
import { armeeWert, gruppenWerte } from '../src/welt/kampf.js';
import { eintragText, gefallenSatz, befoerdertSaetze } from '../src/ui/fenster-chronik.js';
import { text, hatText } from '../src/texte.js';

const T = TAKTE_PRO_TAG;
const bis = (z, takt) => { z.zeit.takt = takt; taktWelt(z); };

function lausche(namen, fn) {
  const liste = [], ab = namen.map(n => bus.an(n, d => liste.push({ name: n, daten: d })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

function soldat(z, einheit = 'wache', kaempfe = 0) {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  if (kaempfe) e.kaempfe = kaempfe;
  return e;
}

/** Dorf auf Forum 3 im zweiten Jahr, Etrusker als Ziel, n Wachen, Brot. */
function dorf(n = 8, saat = 1) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 3;
  z.zeit.takt = 25 * T + 300;
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  z.welt.ruheBis = 1e12;
  Object.assign(z.lager, { brot: 300 });
  for (let i = 0; i < n; i++) soldat(z);
  return z;
}

/** Ein Feldzug bis zur Heimkehr. → Bericht */
function feldzug(z, trupps, staerke) {
  z.welt.voelker.etrusker.haltung = 'neutral';
  z.welt.voelker.etrusker.staerke = staerke;
  const p = schickeArmee(z, { ziel: 'etrusker', trupps, formation: 'linie' });
  assert.ok(p.ok, 'Feldzug: ' + p.grund);
  bis(z, z.welt.feldzug.ankunft);
  const b = berichte(z).find(x => x.art === 'feldzug');      // der neueste Bericht kann auch vom Rivalen stammen
  if (z.welt.feldzug) bis(z, z.welt.feldzug.heimkehr);
  return b;
}

/* ================================================================== Veteranen */

test('Ränge: ab 2 erfahren (+10 %), ab 5 Veteran (+20 %); alte Einwohner ohne Feld zählen 0', () => {
  assert.equal(VETERANEN.erfahrenAb, 2);
  assert.equal(VETERANEN.veteranAb, 5);
  assert.deepEqual([0, 1, 2, 4, 5, 9].map(rangNach), [null, null, 'erfahren', 'erfahren', 'veteran', 'veteran']);
  assert.equal(rangVon({}), null);
  assert.equal(rangVon({ kaempfe: 'x' }), null);
  assert.equal(staerkeFaktor({}), 1);
  assert.equal(staerkeFaktor({ kaempfe: 2 }), 1.1);
  assert.equal(staerkeFaktor({ kaempfe: 5 }), 1.2);
});

test('Zählen: Beförderung, Beiname fest aus der Liste, bleibt nach dem Entlassen, Ereignis veteran { id, name, rang }', () => {
  const z = dorf(3);
  const [a, b] = z.einwohner.filter(e => e.rolle === 'soldat');
  b.kaempfe = 3;
  let neu = zaehleUeberlebt(z, [a, b]);
  assert.equal(a.kaempfe, 1);
  assert.deepEqual(neu, []);
  neu = zaehleUeberlebt(z, [a, b]);
  assert.equal(neu.length, 2, 'a wird erfahren, b Veteran');
  const nb = neu.find(x => x.id === b.id);
  assert.equal(nb.rang, 'veteran');
  assert.ok(BEINAMEN.includes(b.beiname));
  assert.equal(nb.name, anzeigeName(b));
  assert.ok(/ (der|die) /.test(nb.name), nb.name);
  /* gleicher Stand → gleicher Beiname (Saat), und er bleibt bei weiteren Kämpfen */
  const z2 = dorf(3);
  const b2 = z2.einwohner.filter(e => e.rolle === 'soldat')[1];
  b2.kaempfe = 4;
  zaehleUeberlebt(z2, [b2]);
  assert.equal(b2.beiname, b.beiname);
  const beiname = b.beiname;
  zaehleUeberlebt(z, [b]);
  assert.equal(b.beiname, beiname);
  /* Ereignis */
  const ev = lausche(['veteran'], () => meldeBefoerderte(neu));
  assert.equal(ev.length, 2);
  for (const e of ev) assert.ok(e.daten.id != null && e.daten.name && ['erfahren', 'veteran'].includes(e.daten.rang));
  /* Entlassen: Rang und Name bleiben */
  b.rolle = 'frei'; b.einheit = null;
  assert.equal(rangVon(b), 'veteran');
  assert.equal(anzeigeName(b), nb.name);
});

test('Beinamen: zwei Veteranen bekommen verschiedene', () => {
  const z = dorf(0);
  const leute = [];
  for (let i = 0; i < 10; i++) leute.push(soldat(z, 'wache', 4));
  zaehleUeberlebt(z, leute);
  assert.equal(new Set(leute.map(e => e.beiname)).size, 10);
});

test('Stärke: armeeWert mit und ohne Veteranen, Rammbock und Katapult im Durchschnitt der Mannschaft', () => {
  const t = { wache: 10, bogenschuetze: 5 };
  const ohne = armeeWert(t, { merkmale: ['bogen'], formation: 'keil' });
  const mitLeer = armeeWert(t, { merkmale: ['bogen'], formation: 'keil', erfahrung: {} });
  assert.deepEqual(mitLeer, ohne, 'ohne Veteranen genau wie vorher');
  const mit = armeeWert(t, { merkmale: ['bogen'], formation: 'keil', erfahrung: { wache: 1.2, bogenschuetze: 1.1 } });
  assert.ok(Math.abs(mit.grund - (10 * 2 * 1.2 + 5 * 4 * 1.1)) < 0.06, 'grund ' + mit.grund);
  assert.ok(mit.wert > ohne.wert * 1.1 && mit.wert < ohne.wert * 1.2, 'wert ' + mit.wert + ' / ' + ohne.wert);
  /* Rammbock: 4 Leute, 2 davon Veteranen → Faktor 1,1 */
  const ramm = [0, 0, 5, 6].map(k => ({ einheit: 'rammbock', kaempfe: k }));
  assert.equal(erfahrungVon(ramm).rammbock, 1.1);
  const kat = [2, 2, 0].map(k => ({ einheit: 'katapult', kaempfe: k }));
  assert.equal(erfahrungVon(kat).katapult, Math.round((1.1 + 1.1 + 1) / 3 * 1000) / 1000);
  /* gruppenWerte reicht den Faktor an alle Gruppen weiter */
  const g = { vorhut: { trupps: { wache: 5 }, formation: 'linie', seite: 'n' }, haupt: { trupps: { wache: 5 }, formation: 'linie', seite: 'o' } };
  const a = gruppenWerte({ gruppen: g }), b = gruppenWerte({ gruppen: g, erfahrung: { wache: 1.2 } });
  assert.ok(Math.abs(b.gesamt - a.gesamt * 1.2) < 0.2, b.gesamt + ' / ' + a.gesamt);
});

test('Stärke wirkt in Verteidigung, Vorschau, Planer-Vorschau und Kaserne – ohne Veteranen alles wie vorher', () => {
  const z = dorf(8);
  const vOhne = verteidigungInfo(z), sOhne = armeeStaerke(z, { wache: 8 });
  const pOhne = vorschauAngriff(z, 'etrusker', { wache: 8 }, 'linie');
  const gOhne = vorschauAngriff(z, 'etrusker', { gruppen: { haupt: { trupps: { wache: 8 } } } });
  assert.equal(sOhne, 16);
  for (const e of z.einwohner) if (e.rolle === 'soldat') e.kaempfe = 5;
  const vMit = verteidigungInfo(z), sMit = armeeStaerke(z, { wache: 8 });
  const pMit = vorschauAngriff(z, 'etrusker', { wache: 8 }, 'linie');
  const gMit = vorschauAngriff(z, 'etrusker', { gruppen: { haupt: { trupps: { wache: 8 } } } });
  assert.ok(Math.abs(vMit.soldatenWert - vOhne.soldatenWert * 1.2) < 0.05, 'Verteidigung ' + vMit.soldatenWert + ' / ' + vOhne.soldatenWert);
  assert.ok(Math.abs(sMit - 16 * 1.2) < 0.05);
  assert.ok(Math.abs(pMit.eigene - pOhne.eigene * 1.2) < 0.2, 'Vorschau ' + pMit.eigene + ' / ' + pOhne.eigene);
  assert.ok(Math.abs(gMit.eigene - gOhne.eigene * 1.2) < 0.2, 'Planer ' + gMit.eigene + ' / ' + gOhne.eigene);
  assert.equal(pMit.bonus, pOhne.bonus, 'der Bonus der Formation bleibt gleich');
  /* Vorschau rechnet mit genau denen, die mitzögen (die zuletzt Gekommenen) */
  const z2 = dorf(4);
  const s = z2.einwohner.filter(e => e.rolle === 'soldat');
  s[s.length - 1].kaempfe = 5;                   // der Letzte zöge mit
  assert.equal(erfahrungFuerTrupps(z2, { wache: 1 }, leuteJe).wache, 1.2);
  s[s.length - 1].kaempfe = 0; s[0].kaempfe = 5; // der Erste bliebe daheim
  assert.equal(erfahrungFuerTrupps(z2, { wache: 1 }, leuteJe).wache, 1);
  assert.equal(erfahrungImDorf(z2).wache, (1.2 + 3) / 4);
});

test('Feldzug: Überlebende zählen einen Kampf, gefallene Veteranen stehen beim Namen im Bericht', () => {
  const z = dorf(12);
  for (const e of z.einwohner) if (e.rolle === 'soldat') e.kaempfe = 4;
  let ev;
  let b;
  ev = lausche(['veteran'], () => { b = feldzug(z, { wache: 12 }, 120); });   // hoffnungslos: viele fallen
  const tot = Object.values(b.verluste).reduce((s, x) => s + x, 0);
  assert.ok(tot > 0, 'es fällt jemand');
  assert.ok(b.gefallene && b.gefallene.namen.length >= 1, 'Gefallene mit Rang beim Namen');
  assert.equal(b.gefallene.namen.length + b.gefallene.uebrige, tot);
  for (const n of b.gefallene.namen) assert.equal(n.rang, 'erfahren');
  const da = z.einwohner.filter(e => e.rolle === 'soldat');
  assert.equal(da.length, 12 - tot);
  for (const e of da) assert.equal(e.kaempfe, 5, 'Überlebende haben fünf Kämpfe');
  assert.equal(ev.length, da.length, 'jeder Überlebende wird Veteran und gemeldet');
  assert.equal(b.befoerdert.length, da.length);
  /* Ein zweiter Kampf: jetzt fallen Veteranen mit Beinamen */
  const b2 = feldzug(z, { wache: da.length }, 200);
  if (b2.gefallene) for (const n of b2.gefallene.namen) assert.ok(n.beiname, 'Veteran mit Beinamen');
  const satz = gefallenSatz(b2.gefallene) || gefallenSatz(b.gefallene);
  assert.ok(/^Gefallen: /.test(satz), satz);
});

test('Überfall: Verteidiger zählen einen Kampf, Gefallene beim Namen', () => {
  const z = dorf(0);
  for (let i = 0; i < 6; i++) soldat(z, 'wache', 4);
  z.welt.ueberfall = { von: 'gallier', richtung: 'norden', ankunft: z.zeit.takt + 3, staerke: 60, erster: false };
  const ev = lausche(['veteran'], () => bis(z, z.zeit.takt + 3));
  const b = berichte(z)[0];
  assert.equal(b.art, 'ueberfall');
  const da = z.einwohner.filter(e => e.rolle === 'soldat');
  for (const e of da) assert.equal(e.kaempfe, 5);
  const tot = Object.values(b.verluste).reduce((s, x) => s + x, 0);
  if (tot) assert.equal(b.gefallene.namen.length + b.gefallene.uebrige, tot);
  assert.equal(ev.length, da.length);
});

test('Gefallene: Text „Gefallen: Marcus der Standhafte, dazu 3 Soldaten“, Beförderte in einem Satz', () => {
  const g = gefalleneAus([
    { id: 1, name: 'Marcus', kaempfe: 6, beiname: 'Standhafte', aussehen: 0 },
    { id: 2, name: 'Julia', kaempfe: 3, aussehen: 1 },
    { id: 3, name: 'Titus' }, { id: 4, name: 'Gaius' }, { id: 5, name: 'Aulus' }
  ]);
  assert.equal(g.uebrige, 3);
  assert.equal(gefallenSatz(g), 'Gefallen: Marcus der Standhafte, Julia, dazu 3 Soldaten');
  assert.equal(gefallenSatz({ namen: [{ name: 'Julia', beiname: 'Kühne', w: 1 }], uebrige: 1 }), 'Gefallen: Julia die Kühne, dazu ein Soldat');
  assert.equal(gefallenSatz({ namen: [], uebrige: 4 }), null);
  assert.equal(gefalleneAus([]), null);
  assert.deepEqual(befoerdertSaetze([{ name: 'Marcus', beiname: 'Alte', rang: 'veteran' }, { name: 'Gaius', rang: 'erfahren' }, { name: 'Titus', rang: 'erfahren' }]),
    ['Neuer Veteran: Marcus der Alte.', '2 Soldaten sind jetzt erfahren.']);
  assert.equal(vollerName({ name: 'Marcus' }), 'Marcus');
});

test('Kaserne zählt die Ränge je Einheit', () => {
  const z = dorf(0);
  soldat(z, 'wache', 5); soldat(z, 'wache', 2); soldat(z, 'wache', 0); soldat(z, 'bogenschuetze', 7);
  assert.deepEqual(raengeJeEinheit(z), { wache: { erfahren: 1, veteran: 1 }, bogenschuetze: { erfahren: 0, veteran: 1 } });
  assert.equal(soldaten(z).wache, 3);
  assert.ok(entlasse(z, 'wache').ok);
});

/* ================================================================== Chronik */

test('Chronik: neues Spiel beginnt mit der Gründung', () => {
  const z = neuerZustand();
  const c = stand(z);
  assert.equal(c.eintraege.length, 1);
  const e = c.eintraege[0];
  assert.equal(e.art, 'gruendung');
  assert.deepEqual(Object.keys(e).sort(), ['art', 'jahr', 'jahreszeit', 'tag', 'werte']);
  assert.equal(e.jahr, 1);
  assert.equal(stand(z), c, 'zweiter Zugriff legt nichts neu an');
});

test('Spielstand ohne Veteranen- und Chronik-Felder lädt, spielt weiter und beginnt „Hier beginnt die Chronik“', () => {
  const z = dorf(6);
  z.forum.stufe = 4;
  z.welt.voelker.etrusker.haltung = 'tribut';
  z.welt.voelker.gallier.haltung = 'tribut';
  const alt = JSON.parse(JSON.stringify(z));
  assert.ok(!('chronik' in alt));
  for (const e of alt.einwohner) { assert.ok(!('kaempfe' in e)); assert.ok(!('beiname' in e)); }
  const geladen = pruefeStand(JSON.stringify(alt));
  assert.ok(geladen, 'Stand lädt');
  spuleVor(geladen, 200);
  const c = stand(geladen);
  const arten = c.eintraege.map(e => e.art);
  assert.deepEqual(arten, ['start', 'forum', 'tribut-stand']);
  assert.equal(c.eintraege[1].werte.stufe, 4);
  assert.deepEqual(c.eintraege[2].werte.voelker.sort(), ['etrusker', 'gallier']);
  assert.equal(c.winter, true, 'Jahr 2: der erste Winter liegt schon hinter ihm');
  assert.equal(eintragText(c.eintraege[0]).startsWith('Hier beginnt die Chronik'), true);
  assert.equal(eintragText(c.eintraege[2]), 'Tribut zahlen: Etrusker und Gallier.');
  /* Veteranen-Rechnung auf dem alten Stand */
  assert.equal(verteidigungInfo(geladen).soldaten, 6);
  const b = feldzug(geladen, { wache: 4 }, 5);
  assert.equal(b.sieg, true);
});

test('Chronik hört auf den Bus: Forum, Winter, Feldzug mit Namen, Überfall, Tribut, Bogen, Welt geeint, Veteranen', () => {
  const z = dorf(0);
  for (let i = 0; i < 10; i++) soldat(z, 'wache', 4);
  const ab = starteChronik(() => z);
  try {
    stand(z);
    bus.melde('forum-ausgebaut', { stufe: 4 });
    bus.melde('forum-ausgebaut', { stufe: 4 });             // doppelt gemeldet: nur einmal
    const b = feldzug(z, { wache: 10 }, 150);
    bus.melde('triumphbogen-fertig', {});
    bus.melde('welt-geeint', {});
    bus.melde('tribut-verloren', { volk: 'gallier', herr: 'germanen' });
    bus.melde('volk-tributpflichtig', { volk: 'iberer' });
    const arten = eintraege(z).map(e => e.art);
    assert.equal(eintraege(z).filter(e => e.art === 'forum' && e.werte.stufe === 4).length, 1);
    for (const a of ['feldzug', 'veteran', 'triumphbogen', 'geeint', 'tribut-verloren', 'tribut-gewonnen']) assert.ok(arten.includes(a), a + ' fehlt: ' + arten);
    const f = eintraege(z).find(e => e.art === 'feldzug');
    assert.equal(f.werte.volk, 'etrusker');
    const tot = Object.values(b.verluste).reduce((s, x) => s + x, 0);
    assert.equal((f.werte.namen || []).length + (f.werte.uebrige || 0), tot, 'Namen und Zahl der Gefallenen');
    const v = eintraege(z).filter(e => e.art === 'veteran');
    assert.equal(v.length, 1, 'alle Veteranen eines Kampfs in einem Eintrag');
    assert.ok(v[0].werte.namen.length >= 1 && v[0].werte.namen.length <= CHRONIK.namenHoechstens);
    /* Winter: erst beim Frühling des zweiten Jahres – hier war er schon (Jahr 2), also nichts Neues */
    bus.melde('jahreszeit-begonnen', { jahreszeit: 0, jahr: 3 });
    /* Überfall */
    z.welt.ueberfall = { von: 'gallier', richtung: 'norden', ankunft: z.zeit.takt + 3, staerke: 30, erster: false };
    bis(z, z.zeit.takt + 3);
    assert.ok(eintraege(z).some(e => e.art === 'ueberfall' && e.werte.volk === 'gallier'));
    /* Feldzug-Sieg und Tribut im selben Augenblick: ein Eintrag */
    const n = eintraege(z).length;
    feldzug(z, { wache: Math.max(1, soldaten(z).wache) }, 1);
    const neu = eintraege(z).slice(n).map(e => e.art);
    assert.ok(neu.includes('feldzug') && !neu.includes('tribut-gewonnen'), neu.join(','));
  } finally { ab(); }
});

test('Chronik: erster überstandener Winter in einem neuen Spiel', () => {
  const z = neuerZustand();
  const ab = starteChronik(() => z);
  try {
    stand(z);
    bus.melde('jahreszeit-begonnen', { jahreszeit: 3, jahr: 1 });
    bus.melde('jahreszeit-begonnen', { jahreszeit: 0, jahr: 2 });
    bus.melde('jahreszeit-begonnen', { jahreszeit: 0, jahr: 3 });
    assert.equal(eintraege(z).filter(e => e.art === 'winter').length, 1);
  } finally { ab(); }
});

test('Chronik: Ereignisse aus 14.9 (andere Teile) mit ihren Feldern, selbst gemeldet', () => {
  const z = neuerZustand();
  const ab = starteChronik(() => z);
  try {
    stand(z);
    bus.melde('buendnis', { volk: 'gallier' });
    bus.melde('frieden', { volk: 'iberer' });
    bus.melde('rivale-tat', { art: 'unterworfen', volk: 'thraker' });
    bus.melde('rivale-tat', { art: 'etwas-neues', volk: 'daker' });
    bus.melde('rivale-besiegt', { volk: 'perser' });
    bus.melde('gerodet', { seite: 'n', nummer: 1 });
    bus.melde('gerodet', { seite: 'westen', nummer: 2 });
    bus.melde('erntefest', { jahr: 1 });
    bus.melde('dorf-ereignis', { schluessel: 'fest', wahl: 0 });
    bus.melde('dorf-ereignis', { schluessel: 'bitte-klein', wahl: 1 });                   // nicht auffällig
    bus.melde('dorf-ereignis', { schluessel: 'unbekannt', wahl: 1, auffaellig: true });
    bus.melde('abwesenheit', { takte: 100, zeilen: [] });                              // kommt nicht in die Chronik
    const e = eintraege(z).slice(1);
    assert.deepEqual(e.map(x => x.art), ['buendnis', 'frieden', 'rivale-tat', 'rivale-tat', 'rivale-besiegt', 'gerodet', 'gerodet', 'erntefest', 'dorf-ereignis', 'dorf-ereignis']);
    assert.deepEqual(e[2].werte, { art: 'unterworfen', volk: 'thraker' });
    assert.deepEqual(e[5].werte, { seite: 'n', nummer: 1 });
    const saetze = e.map(eintragText);
    assert.equal(saetze[0], 'Bündnis mit den Galliern.');
    assert.equal(saetze[2], 'Der Rivale unterwirft die Thraker.');
    assert.equal(saetze[3], 'Der Rivale greift nach den Dakern.');
    assert.equal(saetze[5], 'Im Norden wird Wald gerodet.');
    assert.equal(saetze[6], 'Im Westen wird Wald gerodet.');
    assert.equal(saetze[8], 'Das Dorf feiert ein Fest.');
    assert.equal(saetze[9], 'Im Dorf geschieht etwas Besonderes.');
  } finally { ab(); }
});

test('Chronik: jeder Eintrag ergibt einen Satz ohne offene Platzhalter', () => {
  const z = neuerZustand();
  const namen = [['Marcus', 'Standhafte'], ['Julia', 0, 1]];
  const faelle = [
    ['gruendung', { leute: 8 }], ['start', { leute: 30 }], ['forum', { stufe: 3 }], ['forum', { stufe: 3, stand: 1 }],
    ['tribut-stand', { voelker: ['gallier'] }], ['winter', {}], ['feldzug', { volk: 'gallier', sieg: 1, namen, uebrige: 2 }],
    ['feldzug', { volk: 'gallier', sieg: 0, uebrige: 1 }], ['feldzug', { volk: 'gallier', sieg: 0, rueckzug: 1 }],
    ['ueberfall', { volk: 'germanen', sieg: 0, namen, einwohner: 2 }], ['ueberfall', { volk: 'germanen', sieg: 1 }],
    ['tribut-gewonnen', { volk: 'iberer' }], ['tribut-verloren', { volk: 'iberer' }], ['triumphbogen', {}], ['geeint', {}],
    ['veteran', { namen }], ['veteran', { namen: namen.slice(0, 1) }], ['buendnis', { volk: 'perser' }], ['frieden', { volk: 'perser' }],
    ['rivale-tat', { art: 'droht', volk: 'perser' }], ['rivale-besiegt', { volk: 'perser' }], ['gerodet', { seite: 'x', nummer: 1 }],
    ['erntefest', { jahr: 2 }], ['dorf-ereignis', { schluessel: 'tier', wahl: 0 }]
  ];
  for (const [art, werte] of faelle) {
    assert.ok(art in GEWICHT, art + ' hat ein Gewicht');
    const satz = eintragText(schreibe(z, art, werte));
    assert.ok(satz && !satz.includes('{') && !/chronik\.|veteranen\./.test(satz) && !satz.includes('undefined'), art + ': ' + satz);
  }
  assert.equal(eintragText({ art: 'feldzug', werte: { volk: 'gallier', sieg: 1, namen, uebrige: 2 } }),
    'Sieg über die Gallier. Sie zahlen jetzt Tribut. Gefallen: Marcus der Standhafte, Julia, dazu 2 Soldaten.');
  assert.equal(eintragText({ art: 'veteran', werte: { namen } }), 'Marcus der Standhafte und Julia werden Veteranen.');
  for (const k of ['hilfe.veteranen', 'hilfe.veteranen-titel', 'hinweis.veteran-1', 'hinweis.veteran-2', 'hinweis.veteran-3', 'chronik.lesen', 'rang.veteran']) assert.ok(hatText(k), k);
  assert.ok(!text('hilfe.veteranen', { erfahren: 2, veteran: 5, pErfahren: 10, pVeteran: 20 }).includes('{'));
});

test('Chronik bleibt unter der Obergrenze, Kleinigkeiten fallen zuerst heraus, der Stand bleibt klein', () => {
  const z = neuerZustand();
  stand(z);
  const namen = [['Marcus', 'Standhafte'], ['Gaius'], ['Julia', 0, 1], ['Titus'], ['Aulus']];
  for (let i = 0; i < 400; i++) {
    z.zeit.takt += Math.round(T / 3);
    schreibe(z, 'dorf-ereignis', { schluessel: 'fest', wahl: 0 });
    schreibe(z, 'feldzug', { volk: 'gallier', sieg: i % 2, namen, uebrige: 12 });
    if (i % 50 === 0) schreibe(z, 'forum', { stufe: 2 + i / 50 });
  }
  const l = eintraege(z);
  assert.equal(l.length, CHRONIK.hoechstens);
  assert.equal(l.filter(e => e.art === 'dorf-ereignis').length, 0, 'Kleinigkeiten zuerst weg');
  assert.equal(l[0].art, 'gruendung', 'die Gründung bleibt');
  assert.equal(l.filter(e => e.art === 'forum').length, 8, 'Forum-Stufen bleiben');
  for (let i = 1; i < l.length; i++) assert.ok(l[i].tag >= l[i - 1].tag, 'Reihenfolge bleibt');
  const groesse = JSON.stringify(z.chronik).length;
  assert.ok(groesse < 60000, 'Chronik im Spielstand: ' + groesse + ' Zeichen');
  assert.ok(jahre(z).length > 1);
  assert.deepEqual(jahre(z), [...jahre(z)].sort((a, b) => a - b));
  const zi = zeitInfo(z);
  assert.equal(l[l.length - 1].jahr, zi.jahr);
  assert.equal(l[l.length - 1].jahreszeit, zi.jahreszeit);
  assert.ok(ZEIT.tageProJahreszeit > 0);
});

test('Chronik: ein ganzes Spiel lang angehängt – Takte laufen, nichts wirft, Probelauf beim Laden schreibt nichts', () => {
  const z = neuerZustand(5);
  const ab = starteChronik(() => z);
  try {
    stand(z);
    spuleVor(z, 3 * T);
    const n = eintraege(z).length;
    const probe = pruefeStand(JSON.stringify(z));                     // Probelauf: Bus stumm
    assert.ok(probe);
    assert.equal(eintraege(z).length, n);
    assert.equal(probe.chronik.eintraege.length, n);
  } finally { ab(); }
});

test('Überfall: die Unerfahrenen fallen zuerst – auch wenn die Veteranen hinten stehen wie Heimkehrer', () => {
  const z = dorf(0);
  for (let i = 0; i < 6; i++) soldat(z, 'wache', 0);
  for (let i = 0; i < 6; i++) soldat(z, 'wache', 5);           // zuletzt gekommen: früher fielen genau sie
  z.welt.ueberfall = { von: 'gallier', richtung: 'norden', ankunft: z.zeit.takt + 3, staerke: 400, erster: false };
  bis(z, z.zeit.takt + 3);
  const da = z.einwohner.filter(e => e.rolle === 'soldat');
  assert.ok(da.length < 12, 'es fällt jemand');
  const veteranen = da.filter(e => (e.kaempfe || 0) >= 5).length, neue = da.length - veteranen;
  assert.ok(veteranen === 6 || neue === 0, 'kein Veteran fällt, solange ein Neuling lebt: Veteranen ' + veteranen + ', Neue ' + neue);
});
