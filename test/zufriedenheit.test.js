import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, geaendert } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { VOLK } from '../src/daten/volk.js';
import { taktZufriedenheit, zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { taktEinwohner } from '../src/dorf/einwohner.js';
import { stelle, einwohnerAuf, stelleUhr, kopie, lausche } from './dorf-b-hilfe.js';

const Z = VOLK.zufriedenheit;
const codes = z => zufriedenheitInfo(z).gruende.map(g => g.code);
const grund = (z, code) => zufriedenheitInfo(z).gruende.find(g => g.code === code);

/* Nur die Zufriedenheit rechnen (ohne Einwohner, Produktion …): n Rechnungen = n Sekunden Spielzeit. */
function rechne(z, n) {
  for (let i = 0; i < n; i++) { z.zeit.takt += Z.rechneAlle - (z.zeit.takt % Z.rechneAlle); taktZufriedenheit(z); }
}
/* So lange rechnen, bis die Werte am Sollwert angekommen sind – das Lager wird dabei immer wieder aufgefüllt. */
function pendleEin(z, lager = null) {
  for (let i = 0; i < 700; i++) { if (lager) Object.assign(z.lager, lager); rechne(z, 1); }
  return zufriedenheitInfo(z);
}
function mitEinwohnern(z, n) {
  z.einwohner.length = Math.min(z.einwohner.length, n);
  for (let i = z.einwohner.length; i < n; i++) einwohnerAuf(z, 17 + (i % 16), 28);
}

/* ------------------------------------------------------------------ Start */

test('Zufriedenheit: am Anfang (6 Einwohner, 40 Brot, keine Mauer) stürzt nichts ab', () => {
  const z = neuerZustand();
  let tiefster = 100;
  for (let i = 0; i < 2 * TAKTE_PRO_TAG; i++) { spuleVor(z, 1); tiefster = Math.min(tiefster, z.zufriedenheit.wert); }
  const info = zufriedenheitInfo(z);
  assert.ok(tiefster >= 60, 'der Wert fällt nie unter den Startwert (tiefster ' + tiefster + ')');
  /* bis 15.12.2026: 65 … 85 – seit KONZEPT 15.1 vermisst auf Forum 1 niemand eine Taverne, die es noch nicht gibt */
  assert.ok(info.wert >= 85, 'nach zwei Tagen ist das Volk zufrieden (' + info.wert + ')');
  assert.equal(info.sicherheit, 100, 'ein kleines Dorf ist ohne Mauer sicher');
  assert.equal(info.essen, 100);
  assert.ok(grund(z, 'sicher').gut);
  assert.ok(!codes(z).includes('keine-mauer'), 'solange das Dorf sicher ist, wird keine Mauer verlangt');
  assert.ok(codes(z).includes('essen-gut'));
});

test('Zufriedenheit: die Auskunft hat die versprochene Form und verändert nichts', () => {
  const z = neuerZustand();
  spuleVor(z, 300);
  const vorher = kopie(z);
  const info = zufriedenheitInfo(z);
  assert.deepEqual(z, vorher);
  for (const k of ['wert', 'essen', 'sicherheit', 'vergnuegen']) {
    assert.ok(Number.isInteger(info[k]) && info[k] >= 0 && info[k] <= 100, k + ' ist eine ganze Zahl von 0 bis 100');
  }
  assert.ok([-1, 0, 1].includes(info.trend));
  assert.ok(Array.isArray(info.gruende) && info.gruende.length >= 3);
  for (const g of info.gruende) { assert.equal(typeof g.code, 'string'); assert.equal(typeof g.gut, 'boolean'); }
  const bekannt = ['essen-gut', 'essen-knapp', 'essen-fehlt', 'nur-getreide', 'wein', 'oel', 'sicher', 'unsicher', 'keine-mauer',
    'vergnuegen-gut', 'vergnuegen-fehlt', 'haeuser-ohne-vergnuegen', 'deko', 'winter'];
  for (const g of info.gruende) assert.ok(bekannt.includes(g.code), 'Code ' + g.code + ' steht in ARCHITEKTUR.md');
});

test('Zufriedenheit: auch ohne die eigenen Felder im Zustand (alter Spielstand) gibt es eine Auskunft', () => {
  const z = neuerZustand();
  z.zufriedenheit = { wert: 60, essen: 60, sicherheit: 50, vergnuegen: 50 };
  assert.doesNotThrow(() => zufriedenheitInfo(z));
  rechne(z, 3);
  assert.equal(z.zufriedenheit.kost, 1);
  assert.deepEqual(kopie(z), z);
});

/* ------------------------------------------------------------------ Essen */

test('Essen: jeder Einwohner isst ein Brot je Spieltag, über den Tag verteilt', () => {
  const z = neuerZustand();
  z.lager.brot = 100;
  const verlauf = [];
  for (let i = 0; i < 4; i++) { rechne(z, TAKTE_PRO_TAG / Z.rechneAlle / 4); verlauf.push(100 - z.lager.brot); }
  assert.deepEqual(verlauf, [1, 3, 4, 6], 'nach einem Vierteltag 1 oder 2, nach einem ganzen Tag 6 Brote');
  assert.equal(z.lager.weizen, 30, 'solange es Brot gibt, bleibt der Weizen liegen');
});

test('Essen: im Winter wird mehr gegessen', () => {
  const z = neuerZustand();
  z.lager.brot = 100;
  stelleUhr(z, 18, 0);                                     // Tag 18 = erster Wintertag
  rechne(z, TAKTE_PRO_TAG / Z.rechneAlle);
  assert.ok(Math.abs(100 - z.lager.brot - 6 * VOLK.essen.winterFaktor) <= 1, 'etwa neun statt sechs Brote am Tag');
  assert.ok(codes(z).includes('winter'));
  assert.equal(grund(z, 'winter').gut, false);
});

test('Essen: ohne Brot wird Getreide gegessen – das Bedürfnis ist dann nur halb erfüllt', () => {
  const z = neuerZustand();
  z.lager.brot = 0; z.lager.weizen = 100;
  const info = pendleEin(z, { weizen: 100 });
  assert.equal(info.essen, VOLK.essen.getreideWert);
  assert.ok(codes(z).includes('nur-getreide'));
  assert.equal(grund(z, 'nur-getreide').gut, false);
  z.lager.weizen = 100;
  rechne(z, TAKTE_PRO_TAG / Z.rechneAlle);
  assert.equal(100 - z.lager.weizen, 6 * VOLK.essen.weizenJeMahlzeit, 'eine Mahlzeit kostet zwei Weizen');
});

test('Essen: ist gar nichts da, fällt das Bedürfnis auf null – aber langsam', () => {
  const z = neuerZustand();
  pendleEin(z, { brot: 50 });
  assert.equal(z.zufriedenheit.essen, 100);
  z.lager.brot = 0; z.lager.weizen = 0;
  rechne(z, 60);                                           // eine Minute Spielzeit
  assert.ok(z.zufriedenheit.essen >= 100 - 60 * Z.faellt - 0.01 && z.zufriedenheit.essen < 100, 'nach einer Minute erst etwas gefallen (' + z.zufriedenheit.essen + ')');
  const info = pendleEin(z);
  assert.equal(info.essen, 0);
  assert.ok(codes(z).includes('essen-fehlt'));
  assert.ok(info.wert <= 100 * 2 / 3, 'ohne Essen höchstens zwei Drittel');
});

test('Essen: Wein und Öl sind eine Zugabe und werden mitverbraucht', () => {
  const z = neuerZustand();
  z.lager.brot = 0;
  const info = pendleEin(z, { weizen: 100, wein: 20, oel: 20 });
  assert.equal(info.essen, VOLK.essen.getreideWert + VOLK.essen.weinBonus + VOLK.essen.oelBonus);
  assert.ok(grund(z, 'wein').gut && grund(z, 'oel').gut);
  z.lager.wein = 20; z.lager.oel = 20;
  rechne(z, 5 * TAKTE_PRO_TAG / Z.rechneAlle);
  assert.equal(20 - z.lager.wein, Math.round(5 * 6 * VOLK.essen.weinProTag), 'Wein: 6 Einwohner, 5 Tage');
  assert.ok(Math.abs(20 - z.lager.oel - 5 * 6 * VOLK.essen.oelProTag) <= 1, 'Öl: 6 Einwohner, 5 Tage');
  const mitBrot = pendleEin(z, { brot: 50, wein: 20 });
  assert.equal(mitBrot.essen, 100, 'mehr als 100 gibt es nicht');
});

test('Essen: reicht das Brot nicht mehr für einen Tag, heißt es „knapp“', () => {
  const z = neuerZustand();
  z.lager.brot = 3;
  rechne(z, 2);
  assert.ok(codes(z).includes('essen-knapp'));
  assert.equal(grund(z, 'essen-knapp').gut, false);
  z.lager.brot = 30;
  assert.ok(codes(z).includes('essen-gut'));
});

test('Essen: Meldungen kommen, wenn es ernster wird – aber nicht bei jedem Brot neu', () => {
  const z = neuerZustand();
  z.lager.brot = 4; z.lager.weizen = 6;
  const meldungen = lausche(['meldung'], () => {
    for (let i = 0; i < 3 * TAKTE_PRO_TAG / Z.rechneAlle; i++) {
      rechne(z, 1);
      if (i % 40 === 39 && i < 200) z.lager.brot += 1;     // die Bäckerei liefert ab und zu ein Brot nach
    }
  }).map(m => m.daten.code).filter(c => ['brot-knapp', 'brot-aus', 'essen-aus'].includes(c));
  const stufen = meldungen.filter((c, i) => c !== meldungen[i - 1]);
  assert.deepEqual(stufen, ['brot-knapp', 'brot-aus', 'essen-aus'], 'erst knapp, dann aus, dann gar nichts mehr');
  assert.ok(meldungen.length <= 5, 'in drei Tagen nur wenige Meldungen, obwohl fünfmal Brot nachkam (' + meldungen.join(', ') + ')');
});

/* ------------------------------------------------------------------ Sicherheit */

test('Sicherheit: wird erst mit wachsender Größe wichtig', () => {
  const werte = [];
  for (const n of [6, 8, 12, 20, 40]) {
    const z = neuerZustand();
    z.forum.stufe = 2; geaendert(z);                       // vor der Kaserne vermisst niemand Schutz (KONZEPT 15.1)
    mitEinwohnern(z, n);
    werte.push(pendleEin(z, { brot: 100 }).sicherheit);
  }
  assert.equal(werte[0], 100);
  assert.equal(werte[1], 100);
  assert.ok(werte[2] < 100 && werte[2] > 50, '12 Einwohner: es wird Zeit für Wachen (' + werte[2] + ')');
  assert.ok(werte[3] < werte[2] && werte[4] < werte[3], 'je größer, desto unsicherer ohne Schutz: ' + werte.join(', '));
  assert.ok(werte[4] <= 25);
});

test('Sicherheit: Mauern, Türme und Soldaten helfen; Baustellen zählen nicht', () => {
  const z = neuerZustand();
  z.forum.stufe = 3; geaendert(z);
  mitEinwohnern(z, 40);
  const ohne = pendleEin(z, { brot: 100 });
  assert.ok(grund(z, 'unsicher') && !grund(z, 'unsicher').gut);
  assert.ok(codes(z).includes('keine-mauer'));
  for (let x = 16; x <= 35; x++) stelle(z, 'palisade', x, 16);
  const mitMauer = pendleEin(z, { brot: 100 });
  assert.ok(mitMauer.sicherheit > ohne.sicherheit);
  assert.ok(!codes(z).includes('keine-mauer'));
  const turm = stelle(z, 'wachturm', 17, 18);
  const mitTurm = pendleEin(z, { brot: 100 });
  assert.ok(mitTurm.sicherheit > mitMauer.sicherheit);
  turm.status = 'bau'; geaendert(z);
  assert.equal(zufriedenheitInfo(z).soll.sicherheit, mitMauer.sicherheit, 'ein Turm im Bau schützt noch nicht');
  turm.status = 'aktiv'; geaendert(z);
  for (const e of z.einwohner.slice(0, 3)) { e.rolle = 'soldat'; e.einheit = 'wache'; }
  const mitWachen = pendleEin(z, { brot: 100 });
  assert.ok(mitWachen.sicherheit > mitTurm.sicherheit, 'Soldaten zählen: ' + [ohne.sicherheit, mitMauer.sicherheit, mitTurm.sicherheit, mitWachen.sicherheit].join(' → '));
  assert.equal(mitWachen.zahlen.soldaten, 3);
  assert.ok(mitWachen.sicherheit >= VOLK.sicherheit.gutAb);
  assert.ok(grund(z, 'sicher').gut);
});

/* ------------------------------------------------------------------ Vergnügen */

test('Vergnügen: auf Forum 2 gibt es erst nur das Forum – den Häusern fehlt etwas', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);          // ab Forum 2 zählen Schutz und Taverne (KONZEPT 15.1)
  const info = pendleEin(z, { brot: 100 });
  assert.equal(info.vergnuegen, 20);
  assert.ok(codes(z).includes('vergnuegen-fehlt'));
});

test('Vergnügen: eine besetzte Taverne in Reichweite der Häuser zählt, eine ohne Wirt oder pausierte nicht', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);          // ab Forum 2 zählen Schutz und Taverne (KONZEPT 15.1)
  const taverne = stelle(z, 'taverne', 25, 29);            // mittig: beide Häuser in Reichweite
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 20, 'ohne Wirt ist die Taverne zu');
  taktEinwohner(z);                                        // ein Freier wird Wirt
  assert.equal(taverne.arbeiter.length, 1);
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 80);
  assert.ok(codes(z).includes('vergnuegen-gut'));
  const info = pendleEin(z, { brot: 100 });
  assert.equal(info.vergnuegen, 80);
  assert.ok(info.wert >= 90);
  taverne.an = false;
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 20);
  taverne.an = true; taverne.status = 'bau';
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 20, 'eine Baustelle macht noch kein Vergnügen');
});

test('Vergnügen: ein Haus außerhalb der Reichweite geht leer aus', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);          // ab Forum 2 zählen Schutz und Taverne (KONZEPT 15.1)
  stelle(z, 'taverne', 17, 30);                            // links unten: nur das linke Haus in Reichweite
  taktEinwohner(z);
  const info = zufriedenheitInfo(z);
  assert.equal(info.soll.vergnuegen, 50, 'ein Haus mit 80, eines mit 20');
  const g = grund(z, 'haeuser-ohne-vergnuegen');
  assert.ok(g && !g.gut);
  assert.deepEqual(g.werte, { zahl: 1, von: 2 });
});

test('Vergnügen: zwei Tavernen zählen nicht doppelt, Taverne und Marktplatz schon', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);
  stelle(z, 'taverne', 25, 29); stelle(z, 'taverne', 23, 20);
  taktEinwohner(z);
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 80);
  stelle(z, 'marktplatz', 25, 20);
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, 100, 'Forum 20 + Taverne 60 + Marktplatz 80, höchstens 100');
});

test('Vergnügen: Deko bringt ein wenig, aber nicht beliebig viel', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);          // ab Forum 2 zählen Schutz und Taverne (KONZEPT 15.1)
  const ohne = zufriedenheitInfo(z).soll.vergnuegen;
  for (let x = 17; x <= 22; x++) stelle(z, 'zypresse', x, 17);
  const mit = zufriedenheitInfo(z);
  assert.ok(mit.soll.vergnuegen > ohne && mit.soll.vergnuegen <= ohne + 3);
  assert.ok(grund(z, 'deko').gut);
  for (let y = 18; y <= 22; y++) for (let x = 16; x <= 35; x++) if (x < 19 || x > 33) stelle(z, 'zypresse', x, y);
  z.forum.stufe = 2; geaendert(z);
  for (let i = 0; i < 12; i++) stelle(z, 'brunnen', 14 + 2 * (i % 6), 36 + 2 * Math.floor(i / 6));
  assert.equal(zufriedenheitInfo(z).soll.vergnuegen, ohne + VOLK.vergnuegen.dekoMax, 'bei dekoMax ist Schluss');
});

/* ------------------------------------------------------------------ Verlauf */

test('Verlauf: der Wert bewegt sich langsam auf den Sollwert zu, kein Springen', () => {
  const z = neuerZustand();
  z.forum.stufe = 2; geaendert(z);          // ab Forum 2 zählen Schutz und Taverne (KONZEPT 15.1)
  pendleEin(z, { brot: 100 });
  z.lager.brot = 0; z.lager.weizen = 0;
  mitEinwohnern(z, 40);                                    // plötzlich hungrig und unsicher
  let vorher = { ...z.zufriedenheit };
  for (let i = 0; i < 400; i++) {
    rechne(z, 1);
    const s = z.zufriedenheit;
    for (const k of ['essen', 'sicherheit', 'vergnuegen']) assert.ok(Math.abs(s[k] - vorher[k]) <= Math.max(Z.steigt, Z.faellt) + 1e-9, k + ' springt nicht');
    assert.ok(Math.abs(s.wert - vorher.wert) <= Z.wertTempo + 1e-9, 'der Gesamtwert springt nicht');
    vorher = { ...s };
  }
  assert.equal(zufriedenheitInfo(z).trend, -1, 'unterwegs zeigt der Trend nach unten');
  const unten = pendleEin(z);
  assert.equal(unten.trend, 0, 'angekommen: Trend ruhig');
  assert.equal(unten.wert, Math.round((unten.essen + unten.sicherheit + unten.vergnuegen) / 3), 'der Wert ist das Mittel der drei Bedürfnisse');
  z.lager.brot = 200;
  rechne(z, 30);
  assert.equal(zufriedenheitInfo(z).trend, 1, 'mit Brot geht es wieder aufwärts');
});

test('Verlauf: Meldung, wenn das Volk unzufrieden oder zufrieden wird – ohne Flackern an der Grenze', () => {
  const z = neuerZustand();
  stelle(z, 'taverne', 25, 29);
  taktEinwohner(z);
  const hoch = lausche(['meldung'], () => pendleEin(z, { brot: 100 })).map(m => m.daten.code);
  assert.equal(hoch.filter(c => c === 'volk-zufrieden').length, 1);
  z.lager.brot = 0; z.lager.weizen = 0;
  mitEinwohnern(z, 60);
  z.gebaeude = z.gebaeude.filter(g => g.typ !== 'taverne'); geaendert(z);
  const runter = lausche(['meldung'], () => pendleEin(z)).map(m => m.daten.code);
  assert.equal(runter.filter(c => c === 'volk-unzufrieden').length, 1);
  assert.ok(z.zufriedenheit.wert < VOLK.wegzug.unter);
});

test('Verlauf: über viele Tage bleiben alle Werte zwischen 0 und 100 und der Zustand reines JSON', () => {
  const z = neuerZustand();
  stelle(z, 'taverne', 25, 29);
  for (let tag = 0; tag < 30; tag++) {
    spuleVor(z, TAKTE_PRO_TAG);
    const s = z.zufriedenheit;
    for (const k of ['wert', 'essen', 'sicherheit', 'vergnuegen']) assert.ok(Number.isFinite(s[k]) && s[k] >= 0 && s[k] <= 100, k + ' = ' + s[k] + ' an Tag ' + tag);
    assert.ok(z.lager.brot >= 0 && z.lager.weizen >= 0);
  }
  assert.deepEqual(kopie(z), z);
});

test('Laden: nach JSON.parse(JSON.stringify(z)) läuft die Zufriedenheit genauso weiter', () => {
  const z = neuerZustand();
  stelle(z, 'taverne', 25, 29);
  spuleVor(z, 1234);
  const geladen = kopie(z);
  spuleVor(z, 3 * TAKTE_PRO_TAG); spuleVor(geladen, 3 * TAKTE_PRO_TAG);
  assert.deepEqual(geladen.zufriedenheit, z.zufriedenheit);
  assert.deepEqual(geladen.lager, z.lager);
  assert.deepEqual(zufriedenheitInfo(geladen), zufriedenheitInfo(z));
});
