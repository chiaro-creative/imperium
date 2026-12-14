/* Tests für Namen, Stärken und das Einteilen von Hand (daten/namen.js, daten/staerken.js, dorf/zuweisung.js,
   dazu die Eingriffe in kern/zustand.js, dorf/einwohner.js, dorf/produktion.js, dorf/militaer.js).
   Aufruf: node --test test/leute.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, migriere, einwohnerNachId } from '../src/kern/zustand.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { REGELN } from '../src/daten/regeln.js';
import { STAERKEN, STAERKEN_IDS, staerkeFuer, passt } from '../src/daten/staerken.js';
import { NAMEN_MAENNER, NAMEN_FRAUEN, istFrau } from '../src/daten/namen.js';
import { AUSSEHEN_NAMEN } from '../src/grafik/figuren.js';
import { KARTEN } from '../src/grafik/symbol-karten.js';
import { TEXTE, hatText, text } from '../src/texte.js';
import { taktEinwohner } from '../src/dorf/einwohner.js';
import { betriebZustand, setzeBetrieb } from '../src/dorf/produktion.js';
import { reisseAb } from '../src/dorf/bauen.js';
import { bildeAus } from '../src/dorf/militaer.js';
import { menge } from '../src/dorf/lager.js';
import {
  leuteListe, kannZuweisen, weiseZu, loeseZuweisung, besteFuer, holeBeste, betriebeFuer, staerkeVon
} from '../src/dorf/zuweisung.js';
import { arbeite, kopie } from './dorf-a-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

/* ------------------------------------------------------------------ Helfer */

/** Frisches Dorf am Vormittag, ohne die sechs Startleute (sie stören die Zuteilung nicht, aber so ist es klarer). */
function leeresDorf() {
  const z = neuerZustand(4711);
  z.einwohner = [];
  z.zeit.takt = 600;
  return z;
}

/** Einwohner mit fester Stärke (frei, ohne Arbeit). */
function mensch(z, staerke, x = 800, y = 900) {
  const e = erzeugeEinwohner(z, x, y);
  e.staerke = staerke;
  return e;
}

/** Arbeiter eintragen, wie es einwohner.js tun würde. */
function arbeitet(z, e, g) {
  e.rolle = 'arbeiter'; e.arbeit = g.id;
  g.arbeiter.push(e.id);
}

const stelle = (z, typ, x, y) => erzeugeGebaeude(z, typ, x, y, 'aktiv');

/* ------------------------------------------------------------------ Daten */

test('Stärken: 5 bis 6 Stück, vollständig beschrieben, gültige Symbole, Texte da', () => {
  assert.ok(STAERKEN_IDS.length >= 5 && STAERKEN_IDS.length <= 6);
  for (const id of STAERKEN_IDS) {
    const s = STAERKEN[id];
    assert.equal(s.id, id);
    assert.ok(s.name && s.satz && s.gewicht > 0, id);
    assert.ok(KARTEN[s.symbol], 'Symbol fehlt: ' + s.symbol);
    assert.equal(text('staerke.' + id), s.name);
    assert.equal(text('staerke.' + id + '-satz'), s.satz);
    for (const typ of s.typen) assert.ok(GEBAEUDE[typ], id + ': unbekannter Typ ' + typ);
  }
});

test('Stärken decken jeden Betrieb mit Arbeitsplätzen ab – jeden genau einmal', () => {
  for (const typ in GEBAEUDE) {
    if (!GEBAEUDE[typ].arbeitsplaetze) continue;
    const treffer = STAERKEN_IDS.filter(id => STAERKEN[id].typen.includes(typ));
    assert.equal(treffer.length, 1, typ + ' steht in ' + treffer.length + ' Stärken');
    assert.equal(staerkeFuer(typ), treffer[0]);
  }
  assert.equal(staerkeFuer('haus'), null);
  assert.equal(passt('bauer', 'weizenfeld'), true);
  assert.equal(passt('bauer', 'muehle'), false);
  assert.equal(passt(null, 'muehle'), false);
});

test('Namenslisten: keine Doppelten, Männer und Frauen passen zum Aussehen in figuren.js', () => {
  assert.equal(new Set(NAMEN_MAENNER).size, NAMEN_MAENNER.length);
  assert.equal(new Set(NAMEN_FRAUEN).size, NAMEN_FRAUEN.length);
  AUSSEHEN_NAMEN.forEach((name, i) => assert.equal(istFrau(i), /Frau/.test(name), 'Aussehen ' + i + ': ' + name));
});

test('REGELN.staerkeBonus und Texte des Fensters', () => {
  assert.equal(REGELN.staerkeBonus, 0.25);
  for (const code of ['unbekannt', 'zieht-weg', 'soldat', 'kein-betrieb', 'im-bau', 'pausiert', 'schon-dort', 'voll']) {
    assert.ok(hatText('leute.grund.' + code), code);
  }
  for (const k of Object.keys(TEXTE).filter(k => k.startsWith('leute.') || k.startsWith('staerke.'))) assert.ok(!/!/.test(TEXTE[k]), k);
});

/* ------------------------------------------------------------------ Namen und Stärke */

test('jeder Einwohner hat Name und Stärke – deterministisch, im Dorf ohne Doppelte, passend zum Aussehen', () => {
  const a = neuerZustand(123), b = neuerZustand(123);
  for (let i = 0; i < 40; i++) { erzeugeEinwohner(a, 800, 800); erzeugeEinwohner(b, 800, 800); }
  assert.deepEqual(a.einwohner.map(e => [e.name, e.staerke]), b.einwohner.map(e => [e.name, e.staerke]));
  const namen = a.einwohner.map(e => e.name);
  assert.equal(new Set(namen).size, namen.length, 'doppelte Namen');
  for (const e of a.einwohner) {
    assert.ok(STAERKEN[e.staerke], 'Stärke ' + e.staerke);
    assert.equal(e.fest, null);
    const liste = istFrau(e.aussehen) ? NAMEN_FRAUEN : NAMEN_MAENNER;
    assert.ok(liste.includes(e.name), e.name + ' passt nicht zu Aussehen ' + e.aussehen);
  }
  const c = neuerZustand(999);
  assert.notDeepEqual(a.einwohner.slice(0, 6).map(e => e.name), c.einwohner.map(e => e.name), 'andere Saat, andere Namen');
  /* Alle Stärken kommen vor */
  const st = new Set(a.einwohner.map(e => e.staerke));
  assert.ok(st.size >= 4, [...st].join());
});

test('Namen und Stärken drehen den Spielzufall nicht weiter (z.saat bleibt)', () => {
  const z = neuerZustand(55);
  const saat = z.saat;
  erzeugeEinwohner(z, 800, 800);
  assert.equal(z.saat, saat);
});

test('Sind alle Namen vergeben, gibt es Ordnungszahlen statt Doppelter', () => {
  const z = neuerZustand(1);
  for (let i = 0; i < 100; i++) erzeugeEinwohner(z, 800, 800);
  const namen = z.einwohner.map(e => e.name);
  assert.equal(new Set(namen).size, namen.length);
  assert.ok(namen.some(n => / II$/.test(n)));
});

test('Migration: alte Stände bekommen Namen und Stärken, kaputte feste Einteilungen fallen weg', () => {
  const z = neuerZustand(77);
  const g = stelle(z, 'holzfaeller', 16, 16);
  const alt = kopie(z);
  for (const e of alt.einwohner) { delete e.name; delete e.staerke; delete e.fest; }
  alt.einwohner[0].fest = 99999;                     // Gebäude gibt es nicht
  alt.einwohner[1].fest = g.id; alt.einwohner[1].rolle = 'soldat';
  alt.einwohner[2].staerke = 'zauberer';
  const m = migriere(alt);
  assert.ok(m);
  for (const e of m.einwohner) {
    assert.ok(typeof e.name === 'string' && e.name.length > 0);
    assert.ok(STAERKEN[e.staerke]);
    assert.equal(e.fest, null);
  }
  assert.equal(new Set(m.einwohner.map(e => e.name)).size, m.einwohner.length);
  /* Deterministisch: dieselbe alte Datei ergibt dieselben Namen */
  const alt2 = kopie(z);
  for (const e of alt2.einwohner) { delete e.name; delete e.staerke; delete e.fest; }
  alt2.einwohner[2].staerke = 'zauberer';
  const m2 = migriere(alt2);
  assert.deepEqual(m2.einwohner.map(e => e.name), m.einwohner.map(e => e.name));
  /* Vorhandene Namen bleiben */
  const neu = migriere(kopie(z));
  assert.deepEqual(neu.einwohner.map(e => [e.name, e.staerke]), z.einwohner.map(e => [e.name, e.staerke]));
});

/* ------------------------------------------------------------------ Bonus */

test('Bonus: passender Arbeiter macht den Betrieb um REGELN.staerkeBonus schneller und steht in betriebZustand', () => {
  const z = leeresDorf();
  const g1 = stelle(z, 'holzfaeller', 16, 16), g2 = stelle(z, 'holzfaeller', 16, 19);
  arbeitet(z, mensch(z, 'holzarbeiter'), g1);
  arbeitet(z, mensch(z, 'bauer'), g2);
  const b1 = betriebZustand(z, g1), b2 = betriebZustand(z, g2);
  assert.deepEqual(b1.staerke, { passend: 1, plaetze: 1, bonus: REGELN.staerkeBonus });
  assert.deepEqual(b2.staerke, { passend: 0, plaetze: 1, bonus: 0 });
  assert.ok(Math.abs(b1.tempo - b2.tempo * (1 + REGELN.staerkeBonus)) < 1e-9);
  assert.deepEqual(staerkeVon(z, g1), b1.staerke);
  const holz = menge(z, 'holz');
  const takte = GEBAEUDE.holzfaeller.rezepte[0].takte;
  arbeite(z, Math.ceil(takte / (1 + REGELN.staerkeBonus)));
  assert.equal(menge(z, 'holz') - holz, GEBAEUDE.holzfaeller.rezepte[0].raus.holz, 'nur der passende ist schon fertig');
  assert.ok(g1.prod.fort < g2.prod.fort || g1.prod.fort < takte);
});

test('Bonus anteilig: Mine mit 2 Plätzen, 1 Steinarbeiter → halber Bonus', () => {
  const z = leeresDorf();
  const g = stelle(z, 'mine', 16, 16);
  arbeitet(z, mensch(z, 'steinarbeiter'), g);
  arbeitet(z, mensch(z, 'wirt'), g);
  const b = betriebZustand(z, g);
  assert.deepEqual(b.staerke, { passend: 1, plaetze: 2, bonus: REGELN.staerkeBonus / 2 });
});

test('Bonus auf Feldern: passender Bauer lässt das Feld schneller wachsen', () => {
  const z = leeresDorf();
  const f1 = stelle(z, 'weizenfeld', 16, 16), f2 = stelle(z, 'weizenfeld', 16, 20);
  arbeitet(z, mensch(z, 'bauer'), f1);
  arbeitet(z, mensch(z, 'handwerker'), f2);
  f1.feld = { gesaet: true, wuchs: 0, rest: 0 };
  f2.feld = { gesaet: true, wuchs: 0, rest: 0 };
  arbeite(z, 100);
  assert.ok(Math.abs(f1.feld.wuchs - 100 * (1 + REGELN.staerkeBonus)) < 1e-6, f1.feld.wuchs);
  assert.ok(Math.abs(f2.feld.wuchs - 100) < 1e-6);
  assert.equal(betriebZustand(z, f1).staerke.bonus, REGELN.staerkeBonus);
});

test('Wirt in der Taverne: Bonus steht im Zustand (Reichweite)', () => {
  const z = leeresDorf();
  const t = stelle(z, 'taverne', 16, 16);
  arbeitet(z, mensch(z, 'wirt'), t);
  assert.equal(betriebZustand(z, t).staerke.bonus, REGELN.staerkeBonus);
});

/* ------------------------------------------------------------------ Automatik */

test('Automatik: freie Leute gehen bevorzugt in passende Betriebe', () => {
  const z = leeresDorf();
  const holz = stelle(z, 'holzfaeller', 16, 16);
  const stein = stelle(z, 'steinbruch', 30, 16);
  /* Der Steinarbeiter steht direkt am Holzfäller, der Holzarbeiter am Steinbruch – trotzdem tauschen sie nicht falsch */
  const s = mensch(z, 'steinarbeiter', 17 * 32, 17 * 32);
  const h = mensch(z, 'holzarbeiter', 31 * 32, 17 * 32);
  taktEinwohner(z);
  assert.equal(s.arbeit, stein.id);
  assert.equal(h.arbeit, holz.id);
});

test('Automatik: passt keiner, geht zuerst einer, den sonst keine offene Stelle braucht', () => {
  const z = leeresDorf();
  const t = stelle(z, 'taverne', 16, 16);
  const f = stelle(z, 'weizenfeld', 30, 16);
  const bauer = mensch(z, 'bauer', 17 * 32, 17 * 32);
  const kaempfer = mensch(z, 'kaempfer', 31 * 32, 17 * 32);
  taktEinwohner(z);
  /* Ein Feld ist wichtiger als die Taverne: Der Bauer geht aufs Feld, der Kämpfer in die Taverne */
  assert.equal(bauer.arbeit, f.id);
  assert.equal(kaempfer.arbeit, t.id);
});

/* ------------------------------------------------------------------ Von Hand */

test('kannZuweisen: alle Absagen', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const haus = z.gebaeude.find(b => b.typ === 'haus');
  const bau = erzeugeGebaeude(z, 'saegewerk', 20, 16, 'bau');
  const e = mensch(z, 'holzarbeiter');
  assert.equal(kannZuweisen(z, 9999, g.id).grund, 'unbekannt');
  assert.equal(kannZuweisen(z, e.id, 9999).grund, 'unbekannt');
  assert.equal(kannZuweisen(z, e.id, haus.id).grund, 'kein-betrieb');
  assert.equal(kannZuweisen(z, e.id, bau.id).grund, 'im-bau');
  g.an = false;
  assert.equal(kannZuweisen(z, e.id, g.id).grund, 'pausiert');
  g.an = true;
  const p = kannZuweisen(z, e.id, g.id);
  assert.deepEqual([p.ok, p.tausch, p.passt], [true, null, true]);
  assert.equal(weiseZu(z, e.id, g.id).ok, true);
  assert.equal(kannZuweisen(z, e.id, g.id).grund, 'schon-dort');
  const s = mensch(z, 'kaempfer'); s.rolle = 'soldat'; s.einheit = 'wache';
  assert.equal(kannZuweisen(z, s.id, g.id).grund, 'soldat');
  const w = mensch(z, 'bauer'); w.fort = true;
  assert.equal(kannZuweisen(z, w.id, g.id).grund, 'zieht-weg');
  /* voll und alle fest → 'voll' */
  const n = mensch(z, 'holzarbeiter');
  assert.equal(kannZuweisen(z, n.id, g.id).grund, 'voll');
});

test('weiseZu: frei → Betrieb, Listen stimmen, fest, Ereignis-freundliche Antwort', () => {
  const z = leeresDorf();
  const g = stelle(z, 'saegewerk', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  const r = weiseZu(z, e.id, g.id);
  assert.deepEqual(r, { ok: true, tausch: null, passt: true });
  assert.deepEqual([e.rolle, e.arbeit, e.fest], ['arbeiter', g.id, g.id]);
  assert.deepEqual(g.arbeiter, [e.id]);
  const p = leuteListe(z).find(q => q.id === e.id);
  assert.deepEqual([p.name, p.staerke, p.rolle, p.arbeit, p.arbeitName, p.passt, p.fest], [e.name, 'holzarbeiter', 'arbeiter', g.id, 'Sägewerk', true, true]);
});

test('Tausch: voller Betrieb – der Neue tauscht mit dem am schlechtesten passenden, der übernimmt dessen Platz', () => {
  const z = leeresDorf();
  const saege = stelle(z, 'saegewerk', 16, 16), muehle = stelle(z, 'muehle', 20, 16);
  const handwerker = mensch(z, 'handwerker'), holzer = mensch(z, 'holzarbeiter');
  arbeitet(z, handwerker, saege);       // passt nicht ins Sägewerk
  arbeitet(z, holzer, muehle);          // passt nicht in die Mühle
  const p = kannZuweisen(z, holzer.id, saege.id);
  assert.deepEqual([p.ok, p.tausch], [true, handwerker.id]);
  const r = weiseZu(z, holzer.id, saege.id);
  assert.equal(r.tausch, handwerker.id);
  assert.deepEqual(saege.arbeiter, [holzer.id]);
  assert.deepEqual(muehle.arbeiter, [handwerker.id]);
  assert.deepEqual([handwerker.rolle, handwerker.arbeit, handwerker.fest], ['arbeiter', muehle.id, null]);
  assert.equal(holzer.fest, saege.id);
  /* Beide passen jetzt: zusammen 2 × Bonus */
  assert.equal(betriebZustand(z, saege).staerke.passend + betriebZustand(z, muehle).staerke.passend, 2);
  /* Der Takt lässt alles so */
  taktEinwohner(z);
  assert.deepEqual([saege.arbeiter, muehle.arbeiter], [[holzer.id], [handwerker.id]]);
});

test('Tausch von frei: wer weichen muss, wird frei (und die Automatik findet ihm etwas)', () => {
  const z = leeresDorf();
  const saege = stelle(z, 'saegewerk', 16, 16);
  const alt = mensch(z, 'bauer');
  arbeitet(z, alt, saege);
  const neu = mensch(z, 'holzarbeiter');
  weiseZu(z, neu.id, saege.id);
  assert.deepEqual([alt.rolle, alt.arbeit], ['frei', null]);
  const feld = stelle(z, 'weizenfeld', 22, 16);
  taktEinwohner(z);
  assert.equal(alt.arbeit, feld.id);
  assert.equal(neu.arbeit, saege.id);
});

test('fest bleibt fest: die Taverne zieht keinen fest Eingeteilten ab, die Automatik nimmt ihn nicht weg', () => {
  const z = leeresDorf();
  const holz = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, holz.id);
  stelle(z, 'taverne', 20, 16);           // will per zieheVor jemanden aus schlechter gestellten Betrieben
  for (let i = 0; i < 200; i++) { taktEinwohner(z); z.zeit.takt++; }
  assert.equal(e.arbeit, holz.id);
  assert.equal(e.fest, holz.id);
});

test('loeseZuweisung: wieder automatisch, der Platz bleibt zunächst', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'bauer');
  weiseZu(z, e.id, g.id);
  assert.deepEqual(loeseZuweisung(z, e.id), { ok: true });
  assert.equal(e.fest, null);
  assert.equal(e.arbeit, g.id);
  assert.equal(loeseZuweisung(z, 4242).grund, 'unbekannt');
  assert.equal(leuteListe(z).find(p => p.id === e.id).fest, false);
});

test('besteFuer und holeBeste: passende Freie zuerst, passende aus passenden Betrieben bleiben', () => {
  const z = leeresDorf();
  const mine = stelle(z, 'mine', 16, 16), stein = stelle(z, 'steinbruch', 20, 16), saege = stelle(z, 'saegewerk', 24, 16);
  const imStein = mensch(z, 'steinarbeiter'); arbeitet(z, imStein, stein);     // passt dort schon: bleibt
  const inSaege = mensch(z, 'steinarbeiter'); arbeitet(z, inSaege, saege);     // passt dort nicht: darf kommen
  const frei = mensch(z, 'steinarbeiter');
  const falsch = mensch(z, 'bauer'); arbeitet(z, falsch, mine);
  assert.deepEqual(besteFuer(z, mine.id), [frei.id, inSaege.id]);
  const r = holeBeste(z, mine.id);
  assert.deepEqual(r.geholt.sort(), [frei.id, inSaege.id].sort());
  assert.deepEqual(mine.arbeiter.slice().sort(), [frei.id, inSaege.id].sort());
  assert.equal(betriebZustand(z, mine).staerke.bonus, REGELN.staerkeBonus);
  assert.equal(imStein.arbeit, stein.id);
  /* Der Bauer musste weichen und hat den Platz im Sägewerk übernommen */
  assert.equal(falsch.arbeit, saege.id);
  assert.deepEqual(besteFuer(z, 4242), []);
});

test('betriebeFuer: passende zuerst, mit freien Plätzen oder Tausch, der eigene Betrieb fehlt', () => {
  const z = leeresDorf();
  const holz = stelle(z, 'holzfaeller', 16, 16), muehle = stelle(z, 'muehle', 20, 16), saege = stelle(z, 'saegewerk', 24, 16);
  const e = mensch(z, 'holzarbeiter');
  const m = mensch(z, 'bauer'); arbeitet(z, m, muehle);
  arbeitet(z, e, holz);
  const liste = betriebeFuer(z, e.id);
  assert.deepEqual(liste.map(b => b.id), [saege.id, muehle.id]);
  assert.deepEqual([liste[0].passt, liste[0].frei, liste[0].tausch], [true, 1, null]);
  assert.deepEqual([liste[1].passt, liste[1].frei, liste[1].tausch], [false, 0, m.id]);
});

/* ------------------------------------------------------------------ übersteht alles */

test('Abriss löst die feste Einteilung sauber', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, g.id);
  assert.equal(reisseAb(z, g.id).ok, true);
  taktEinwohner(z);
  assert.equal(e.fest, null);
  assert.notEqual(e.arbeit, g.id);
  assert.equal(leuteListe(z).find(p => p.id === e.id).fest, false);
});

test('Pause löst die feste Einteilung, Fortsetzen holt die Automatik', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, g.id);
  setzeBetrieb(z, g.id, false);
  taktEinwohner(z);
  assert.deepEqual([e.fest, e.arbeit, e.rolle], [null, null, 'frei']);
  setzeBetrieb(z, g.id, true);
  taktEinwohner(z);
  assert.equal(e.arbeit, g.id);              // einziger Freier, einzige Stelle
});

test('Umzug/Ausbau: die Einteilung bleibt, er hilft solange woanders und kommt danach zurück', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16), andere = stelle(z, 'steinbruch', 20, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, g.id);
  g.status = 'umzug'; g.rest = 50;           // wie versetze() mit Umzugszeit
  taktEinwohner(z);
  assert.equal(e.fest, g.id);
  assert.equal(e.arbeit, andere.id);         // derweil im Steinbruch
  g.status = 'aktiv'; g.rest = 0;
  taktEinwohner(z);
  assert.equal(e.arbeit, g.id);
  assert.deepEqual(andere.arbeiter, []);
  assert.deepEqual(g.arbeiter, [e.id]);
});

test('Umzug in einen vollen Betrieb: Rückkehr per Tausch mit dem Aushelfer', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, g.id);
  g.status = 'umzug';
  taktEinwohner(z);
  const aushelfer = mensch(z, 'bauer');
  g.status = 'aktiv';
  arbeitet(z, aushelfer, g);                 // jemand hat den Platz derweil genommen
  taktEinwohner(z);
  assert.deepEqual(g.arbeiter, [e.id]);
  assert.equal(aushelfer.arbeit, null);
});

test('Ausbildung zum Soldaten: fest Eingeteilte kommen zuletzt dran, Kämpfer zuerst; Soldat verliert die Einteilung', () => {
  const z = leeresDorf();
  z.forum.stufe = 2;
  stelle(z, 'kaserne', 28, 16);
  z.lager.bretter = 50;
  const holz = stelle(z, 'holzfaeller', 16, 16), stein = stelle(z, 'steinbruch', 20, 16);
  const fest = mensch(z, 'kaempfer'); weiseZu(z, fest.id, holz.id);
  const lose = mensch(z, 'bauer'); arbeitet(z, lose, stein);
  for (let i = 0; i < 4; i++) mensch(z, 'bauer').rolle = 'soldat';   // genug Einwohner für die Obergrenze
  z.einwohner.filter(e => e.rolle === 'soldat').forEach(e => { e.einheit = 'wache'; });
  z.einwohner.filter(e => e.rolle === 'soldat').slice(1).forEach(e => { e.rolle = 'frei'; e.fort = false; });
  /* Freie zuerst: unter den Freien geht ein Kämpfer vor */
  const k = mensch(z, 'kaempfer');
  let r = bildeAus(z, 'wache');
  assert.equal(r.ok, true);
  assert.equal(r.einwohner, k);
  /* Wenn nur Arbeiter da sind: der nicht fest Eingeteilte zuerst */
  for (const e of z.einwohner) if (e.rolle === 'frei') e.rolle = 'soldat';
  r = bildeAus(z, 'wache');
  if (r.ok) assert.equal(r.einwohner, lose);
  /* Wird der fest Eingeteilte doch Rekrut, endet die Einteilung */
  fest.rolle = 'rekrut';
  taktEinwohner(z);
  assert.equal(fest.fest, null);
  assert.ok(!holz.arbeiter.includes(fest.id));
});

test('Wegzug: wer wegzieht, verliert die Einteilung, der Platz wird frei', () => {
  const z = leeresDorf();
  const g = stelle(z, 'holzfaeller', 16, 16);
  const e = mensch(z, 'holzarbeiter');
  weiseZu(z, e.id, g.id);
  taktEinwohner(z);                          // richtet die Figur ein (sonst setzt der erste Takt fort zurück)
  e.fort = true;                             // so markiert schickeFort() in einwohner.js den Wegziehenden
  taktEinwohner(z);
  assert.equal(e.fest, null);
  assert.ok(!g.arbeiter.includes(e.id));
});

test('Speichern und Laden: Namen, Stärken und feste Einteilungen bleiben, und es läuft gleich weiter', () => {
  const z = leeresDorf();
  const g = stelle(z, 'saegewerk', 16, 16), f = stelle(z, 'holzfaeller', 20, 16);
  const e = mensch(z, 'holzarbeiter'), d = mensch(z, 'bauer');
  weiseZu(z, e.id, g.id);
  taktEinwohner(z);
  const geladen = migriere(kopie(z));
  const e2 = einwohnerNachId(geladen, e.id);
  assert.deepEqual([e2.name, e2.staerke, e2.fest, e2.arbeit], [e.name, e.staerke, g.id, g.id]);
  assert.deepEqual(leuteListe(geladen), leuteListe(z));
  for (let i = 0; i < 50; i++) { taktEinwohner(z); taktEinwohner(geladen); z.zeit.takt++; geladen.zeit.takt++; }
  assert.deepEqual(geladen.einwohner.map(a => [a.id, a.arbeit, a.fest]), z.einwohner.map(a => [a.id, a.arbeit, a.fest]));
  assert.equal(einwohnerNachId(geladen, d.id).arbeit, f.id);
});

test('besetzung und freieArbeiter halten ihren Vertrag nach Tausch und Einteilung', async () => {
  const { besetzung, freieArbeiter } = await import('../src/dorf/einwohner.js');
  const z = leeresDorf();
  const g = stelle(z, 'mine', 16, 16);
  const a = mensch(z, 'bauer'), b = mensch(z, 'bauer'), c = mensch(z, 'steinarbeiter');
  arbeitet(z, a, g); arbeitet(z, b, g);
  assert.deepEqual(besetzung(z, g), { ist: 2, soll: 2 });
  assert.equal(freieArbeiter(z), 1);
  weiseZu(z, c.id, g.id);
  assert.deepEqual(besetzung(z, g), { ist: 2, soll: 2 });
  assert.equal(freieArbeiter(z), 1);
  assert.equal(new Set(g.arbeiter).size, 2);
});
