/* Übernahme alter Spielstände (KONZEPT 15.4): dorf/uebernahme.js und der Ablauf beim Laden in kern/speicher.js.
   test/altstaende/ enthält echte Stände, gespielt mit Fassung 13 (Commit 934da98) und gepackt. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { STAND_VERSION } from '../src/kern/konstanten.js';
import { spielTakt } from '../src/kern/spiel.js';
import { bus } from '../src/kern/bus.js';
import { kannNachholen } from '../src/kern/abwesenheit.js';
import { baufeld } from '../src/kern/raster.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import * as speicher from '../src/kern/speicher.js';
import { brauchtUebernahme, uebernahmeLaeuft, schliesseUebernahmeAb, uebernahmeSaetze, uebernimm, UEBERNAHME } from '../src/dorf/uebernahme.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { erlaubteGebaeude, hoechsteStufe } from '../src/daten/stufen.js';
import { kapazitaet } from '../src/dorf/lager.js';
import { wohnplaetze } from '../src/dorf/einwohner.js';
import { kannErnten, ernte, kannSaeen, saee } from '../src/dorf/produktion.js';
import { entwurf, merkeEntwurf, planRest, planSetze, planPasst, uebernehmeEntwurf } from '../src/dorf/aufstellung.js';
import { brauchtWeg, hatLagerAnschluss } from '../src/dorf/bauen.js';
import { festerPlatzAuf, festerPlatz } from '../src/dorf/hafen.js';

const { uebernommen, pruefeStand, exportiereText, importiereText } = speicher;
const T = TAKTE_PRO_TAG;
const kopie = v => JSON.parse(JSON.stringify(v));
const ordner = new URL('./altstaende/', import.meta.url);
const ALTE = readdirSync(ordner).filter(n => n.endsWith('.gz'));
const lies = name => gunzipSync(readFileSync(new URL(name, ordner))).toString('utf8');
const allesSoldaten = z => [...z.einwohner, ...(z.welt.feldzug?.leute || [])].filter(e => e.rolle === 'soldat').sort((a, b) => a.id - b.id);

/* Ein übervolles altes Dorf: von jedem Gebäude mehr, als erlaubt ist, alles auf der höchsten Ausbaustufe, jede Ware da. */
function altesDorf(stufe, { leute = 20 + stufe * 18, soldaten = 4 * stufe, tag = 2, nur = null } = {}) {
  const z = neuerZustand(stufe * 7 + 1);
  z.version = 1;
  z.forum.stufe = stufe;
  z.zeit.takt = tag * T + 200;
  z.gebaeude.find(g => g.typ === 'forum').stufe = stufe;
  const f = baufeld(z), belegt = new Set();
  const felder = (x, y, d) => { const aus = []; for (let j = 0; j < d.t; j++) for (let i = 0; i < d.b; i++) aus.push((x + i) + ',' + (y + j)); return aus; };
  for (const g of z.gebaeude) felder(g.x, g.y, GEBAEUDE[g.typ]).forEach(k => belegt.add(k));
  for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) if (((y - f.y0) % 5 === 4 || (x - f.x0) % 13 === 12) && !belegt.has(x + ',' + y)) z.wege[x + ',' + y] = 1;   // ein Netz aus Straßen
  Object.keys(z.wege).forEach(k => belegt.add(k));
  const stelle = typ => {
    const d = GEBAEUDE[typ];
    for (let y = f.y0; y + d.t - 1 <= f.y1; y++) for (let x = f.x0; x + d.b - 1 <= f.x1; x++) {
      const k = felder(x, y, d);
      if (k.some(q => belegt.has(q) || festerPlatzAuf(...q.split(',').map(Number)))) continue;
      k.forEach(q => belegt.add(q));
      const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
      g.stufe = (d.stufen || []).length + 1;
      return g;
    }
    return null;
  };
  const typen = nur || Object.keys(GEBAEUDE).filter(t => t !== 'forum' && !GEBAEUDE[t].festerPlatz && !(GEBAEUDE[t].einmalig && t === 'auftragstafel'));
  const p = festerPlatz('hafen');
  if (stufe >= 4) erzeugeGebaeude(z, 'hafen', p.x, p.y, 'aktiv');
  for (let runde = 0; runde < 12; runde++) for (const t of typen) if (!(GEBAEUDE[t].einmalig && runde)) stelle(t);
  for (let i = z.einwohner.length; i < leute; i++) erzeugeEinwohner(z, 26 * 32, 28 * 32);
  const einheiten = ['wache', 'legionaer', 'bogenschuetze', 'speertraeger', 'reiter'];
  for (let i = 0; i < soldaten; i++) Object.assign(z.einwohner[z.einwohner.length - 1 - i], { rolle: 'soldat', einheit: einheiten[i % 5], erfahrung: i % 4 });
  for (const w in WAREN) z.lager[w] = 5000;
  z.lager.brot = 3; z.lager.mehl = 0; z.lager.weizen = 0; z.lager.fisch = 0;
  geaendert(z);
  return z;
}

/* Wie in der Bedienung: leeres Feld, auf Wunsch etwas selbst setzen, „Rest aufstellen“, „Übernehmen“ */
function stelleAllesAuf(z, setzeSelbst = null) {
  const plan = entwurf(z, null), stehen = Object.keys(plan.gebaeude).filter(id => plan.gebaeude[id][0] !== null);
  assert.ok(stehen.every(id => ['forum', 'hafen'].includes(z.gebaeude.find(g => g.id === Number(id)).typ)), 'das Feld ist leer bis auf Forum und Hafen');
  setzeSelbst?.(plan);
  assert.equal(planRest(z, plan).rest, 0, 'alles hat Platz');
  merkeEntwurf(z, null, plan);
  const r = uebernehmeEntwurf(z, null, { trotzUeberfall: true });
  assert.equal(r.ok, true);
  assert.equal(schliesseUebernahmeAb(z).ok, true);
  return r;
}

/* Lässt das Dorf laufen; der Spieler erntet nur. → { fort, hungrig } */
function spiele(z, tage) {
  let fort = 0, hungrig = 0;
  const ab = bus.an('einwohner-weggezogen', () => fort++);
  for (let i = 1; i <= tage * T; i++) {
    spielTakt(z);
    if (i % 300) continue;
    for (const g of z.gebaeude) if (GEBAEUDE[g.typ].feld) { if (kannErnten(z, g.id).ok) ernte(z, g.id); if (kannSaeen(z, g.id).ok) saee(z, g.id); }
    if ((z.lager.brot || 0) < 1 && (z.lager.fisch || 0) < 1 && (z.lager.weizen || 0) < 2) hungrig++;
  }
  ab();
  return { fort, hungrig };
}

/* Was nach jeder Übernahme gelten muss */
function pruefe(z, name) {
  const er = erlaubteGebaeude(z.forum.stufe), je = {}, f = baufeld(z), belegt = new Set();
  for (const g of z.gebaeude) {
    je[g.typ] = (je[g.typ] || 0) + 1;
    assert.ok(er[g.typ], name + ': ' + g.typ + ' gibt es auf der Stufe nicht');
    if (g.typ !== 'forum') assert.ok(g.stufe <= hoechsteStufe(g.typ, z.forum.stufe), name + ': ' + g.typ + ' zu hoch');
    if (g.typ !== 'forum' && g.typ !== 'triumphbogen') assert.equal(g.status, 'aktiv', name);
    const d = GEBAEUDE[g.typ];
    for (let y = g.y; y < g.y + d.t; y++) for (let x = g.x; x < g.x + d.b; x++) {
      assert.ok(!belegt.has(x + ',' + y), name + ': Überlappung bei ' + g.typ);
      belegt.add(x + ',' + y);
      if (!d.festerPlatz) assert.ok(x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1, name + ': ' + g.typ + ' außerhalb');
    }
    for (const id of g.arbeiter) assert.ok(z.einwohner.some(e => e.id === id && e.arbeit === g.id), name + ': Arbeiter');
  }
  for (const t in je) assert.ok(je[t] <= er[t].hoechstens, name + ': ' + t + ' ' + je[t] + ' von ' + er[t].hoechstens);
  const platz = kapazitaet(z), ids = new Set(z.gebaeude.map(g => g.id));
  for (const w in z.lager) {
    assert.ok(WAREN[w].ab <= z.forum.stufe, name + ': Ware ' + w);
    assert.ok(Number.isInteger(z.lager[w]) && z.lager[w] >= 0 && (w === 'muenzen' || z.lager[w] <= platz), name + ': ' + w + ' ' + z.lager[w]);
  }
  for (const e of z.einwohner) for (const k of ['arbeit', 'heim', 'fest', 'drin']) assert.ok(e[k] == null || ids.has(e[k]), name + ': ' + k);
  assert.equal(z.welt.ueberfall, null, name);
  assert.equal(z.version, STAND_VERSION);
  assert.ok(uebernahmeLaeuft(z));
}

/* ------------------------------------------------------------------ Die Übernahme */

test('echte Stände aus Fassung 13: alles Erreichte bleibt, das Dorf passt zur Stufe und lebt zwölf Tage', () => {
  assert.ok(ALTE.length >= 8);
  for (const name of ALTE) {
    const roh = lies(name), alt = pruefeStand(roh), z = uebernommen(roh);
    assert.ok(alt && z, name);
    assert.equal(alt.version, 1, name + ': migriere hebt die Version nicht an');
    pruefe(z, name);
    assert.equal(z.forum.stufe, alt.forum.stufe);
    assert.equal(z.zeit.takt, alt.zeit.takt);
    for (const k of ['rodung', 'statistik', 'chronik']) assert.deepEqual(z[k], alt[k], name + ': ' + k);
    for (const k of ['voelker', 'berichte', 'rivale', 'spaeher', 'geeint']) assert.deepEqual(z.welt[k], alt.welt[k], name + ': welt.' + k);
    const wer = e => [e.id, e.name, e.einheit, e.erfahrung];
    assert.deepEqual(allesSoldaten(z).map(wer), allesSoldaten(alt).map(wer), name + ': Soldaten');
    assert.ok((z.lager.muenzen || 0) >= (alt.lager.muenzen || 0), name + ': Münzen');
    assert.deepEqual(stelleAllesAuf(z).strassen.ohne, [], name + ': alle Betriebe haben eine Straße');
    const r = spiele(z, 12);
    assert.deepEqual(r, { fort: 0, hungrig: 0 }, name);
  }
});

test('übervolle Dörfer auf jeder Forum-Stufe: nichts Verbotenes bleibt, niemand hungert', () => {
  for (let stufe = 1; stufe <= 8; stufe++) {
    const tag = [2, 20, 16, 8][stufe % 4], alt = altesDorf(stufe, { tag, nur: stufe % 2 ? ['haus', 'weizenfeld', 'muehle', 'baeckerei', 'wachturm', 'mine', 'busch', 'steinmauer'] : null }), name = 'Forum ' + stufe + ', Tag ' + tag;
    const z = uebernommen(JSON.stringify(alt));
    assert.ok(z, name);
    pruefe(z, name);
    assert.equal(z.lager.muenzen, 5000);
    assert.equal(allesSoldaten(z).length, 4 * stufe, name);
    assert.ok(wohnplaetze(z) >= z.einwohner.length, name + ': ' + z.einwohner.length + ' Leute, ' + wohnplaetze(z) + ' Plätze');
    stelleAllesAuf(z);
    assert.deepEqual(spiele(z, 10), { fort: 0, hungrig: 0 }, name);
  }
});

test('je Art bleiben die am weitesten ausgebauten, und die Zusammenfassung stimmt mit dem Dorf überein', () => {
  const alt = altesDorf(3, { nur: ['saegewerk', 'haus', 'weizenfeld', 'mine'] }), werke = alt.gebaeude.filter(g => g.typ === 'saegewerk'), hoechstens = erlaubteGebaeude(3).saegewerk.hoechstens;
  assert.ok(werke.length > hoechstens);
  werke.forEach((g, i) => { g.stufe = i < werke.length - hoechstens ? 1 : 2; });
  const z = uebernommen(JSON.stringify(alt)), s = z.uebernahme.zusammenfassung;
  assert.deepEqual(z.gebaeude.filter(g => g.typ === 'saegewerk').map(g => g.id), werke.slice(-hoechstens).map(g => g.id));
  assert.equal(s.entfaellt.saegewerk, werke.length - hoechstens);
  const summe = o => Object.values(o).reduce((a, b) => a + b, 0);
  assert.equal(summe(s.bleibt) + summe(s.dazu), z.gebaeude.length - 1);
  assert.equal(summe(s.bleibt) + summe(s.entfaellt), alt.gebaeude.length - 1);
  assert.ok(s.warenWeg.eisen > 0 && s.warenGekuerzt.holz > 0);
  const t = uebernahmeSaetze(z);
  for (const teil of ['bleibt', 'entfaellt']) assert.ok(t[teil].length > 0 && t[teil].every(x => typeof x === 'string' && x.length > 5 && !x.includes('{')), teil);
});

test('karges Dorf: fehlende Gebäude, Brot und Plätze kommen dazu', () => {
  const z0 = neuerZustand(5);
  z0.version = 1;
  z0.forum.stufe = 4; z0.gebaeude.find(g => g.typ === 'forum').stufe = 4;
  z0.gebaeude = z0.gebaeude.filter(g => g.typ === 'forum' || g.typ === 'haus');
  for (let i = 0; i < 34; i++) erzeugeEinwohner(z0, 26 * 32, 28 * 32);
  z0.lager = { muenzen: 12 };
  const z = uebernommen(JSON.stringify(z0)), s = z.uebernahme.zusammenfassung;
  pruefe(z, 'karg');
  for (const t of ['lager', 'weizenfeld', 'muehle', 'baeckerei', 'holzfaeller', 'taverne', 'auftragstafel']) assert.ok(s.dazu[t] > 0, t);
  assert.ok(s.hausstufen > 0 && s.warenDazu.brot > 0 && z.lager.brot >= 40 * UEBERNAHME.brotTage);
  assert.equal(s.ausgezogen, 0);
  stelleAllesAuf(z);
  assert.deepEqual(spiele(z, 10), { fort: 0, hungrig: 0 });
});

test('mehr Leute, als die Häuser fassen: Soldaten bleiben, es ziehen nur so viele fort wie nötig', () => {
  const alt = altesDorf(2, { leute: 130, soldaten: 40 }), z = uebernommen(JSON.stringify(alt));
  assert.equal(allesSoldaten(z).length, 40);
  assert.equal(z.einwohner.length, wohnplaetze(z));
  assert.equal(z.uebernahme.zusammenfassung.ausgezogen, 130 - z.einwohner.length);
  /* nur Soldaten: niemand kann gehen, vier Leute bleiben für die Arbeit */
  const voll = altesDorf(1, { leute: 64, soldaten: 60 }), z2 = uebernommen(JSON.stringify(voll));
  assert.equal(allesSoldaten(z2).length, 60);
  assert.equal(z2.einwohner.length, 64);
});

test('ein Dorf fast nur aus Soldaten behält genug Hände für das Brot und kommt über das Jahr', () => {
  const alt = altesDorf(8, { leute: 320, soldaten: 231 }), z = uebernommen(JSON.stringify(alt));
  assert.equal(allesSoldaten(z).length, 231);
  assert.ok(z.einwohner.length > wohnplaetze(z), 'lieber eng als ohne Brot');
  for (const typ of ['weizenfeld', 'muehle', 'baeckerei', 'holzfaeller']) assert.ok(z.gebaeude.some(g => g.typ === typ && g.arbeiter.length), typ);
  stelleAllesAuf(z);
  assert.deepEqual(spiele(z, 24), { fort: 0, hungrig: 0 });
});

test('Rest aufstellen mauert keinen Betrieb ein, auch wenn das Forum woanders steht', () => {
  const z = uebernommen(lies('d2-ende.json.gz'));
  const r = stelleAllesAuf(z, plan => {
    const f = z.gebaeude.find(g => g.typ === 'forum');
    assert.ok(planPasst(z, plan, f.id, f.x + 3, f.y).ok);
    planSetze(plan, f.id, f.x + 3, f.y);
  });
  assert.deepEqual(r.strassen.ohne, []);
  assert.ok(z.gebaeude.every(g => !brauchtWeg(g.typ) || hatLagerAnschluss(z, g)));
});

test('Laufendes: Bauten fertig, Überfall abgesagt, Ausbildung zu früher Einheiten abgebrochen, Heer bleibt unterwegs', () => {
  const alt = altesDorf(4), takt = alt.zeit.takt;
  const je = t => alt.gebaeude.filter(g => g.typ === t);
  Object.assign(je('haus')[0], { stufe: 1, status: 'bau', rest: 200 });
  Object.assign(je('muehle')[0], { stufe: 1, status: 'ausbau', rest: 300 });
  Object.assign(je('wachturm')[0], { status: 'beschaedigt', rest: 900, schaden: 900 });
  je('baeckerei').forEach(g => { g.an = false; });
  const frei = alt.einwohner.filter(e => e.rolle === 'frei'), kaserne = je('kaserne')[0];
  frei[0].rolle = frei[1].rolle = 'rekrut';
  kaserne.ausbildung = [{ einheit: 'reiter', einwohner: frei[0].id, rest: 50, dauer: 100, kosten: { muenzen: 7, pferde: 1 } }, { einheit: 'wache', einwohner: frei[1].id, rest: 50, dauer: 100, kosten: { holz: 1 } }];
  alt.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: takt + 100, staerke: 9, erster: true, phase: 'gefecht', kampfSaat: 5, angekommen: takt - 5 };
  alt.welt.erster = { ankunft: takt, stand: 'angekuendigt' };
  alt.welt.arbeitRuhtBis = takt + 1000;
  const leute = alt.einwohner.filter(e => e.rolle === 'soldat').slice(0, 5);
  alt.einwohner = alt.einwohner.filter(e => !leute.includes(e));
  alt.welt.feldzug = { ziel: 'latiner', phase: 'gefecht', ankunft: takt - 3, leute, formation: 'linie', kampfSaat: 9 };
  alt.ereignisse = { saat: 1, naechstIn: 5, offen: { schluessel: 'x', rest: 9, ort: { x: 1, y: 1 }, wahlen: [1, 2] }, letzte: [], zahl: 0, gewaehlt: 0 };
  const muenzen = alt.lager.muenzen, z = uebernommen(JSON.stringify(alt)), s = z.uebernahme.zusammenfassung;
  pruefe(z, 'Laufendes');
  assert.ok(z.gebaeude.every(g => g.an === true && !g.schaden));
  assert.equal(s.ueberfall, true);
  assert.equal(z.welt.erster.stand, 'offen');
  assert.ok(z.welt.erster.ankunft >= takt + 5 * T && z.welt.ruheBis >= takt + 5 * T && !z.welt.arbeitRuhtBis);
  if (alt.welt.feldzug && z.welt.feldzug) { assert.equal(z.welt.feldzug.phase, 'hin'); assert.ok(z.welt.feldzug.ankunft > takt); }
  const liste = z.gebaeude.find(g => g.typ === 'kaserne').ausbildung;
  assert.deepEqual(liste.map(a => a.einheit), ['wache']);
  assert.equal(z.einwohner.find(e => e.id === frei[1].id).rolle, 'rekrut');
  assert.notEqual(z.einwohner.find(e => e.id === frei[0].id)?.rolle, 'rekrut');
  assert.equal(z.lager.muenzen, muenzen + 7);
  assert.equal(z.ereignisse.offen, null);
});

test('Forum und Triumphbogen bauen nach dem Aufstellen weiter', () => {
  const alt = altesDorf(3);
  Object.assign(alt.gebaeude.find(g => g.typ === 'forum'), { status: 'ausbau', rest: 500 });
  const z = uebernommen(JSON.stringify(alt));
  stelleAllesAuf(z);
  let stufe = 0;
  const ab = bus.an('forum-ausgebaut', d => { stufe = d.stufe; });
  spiele(z, 1); ab();
  assert.equal(stufe, 4);
  assert.equal(z.forum.stufe, 4);
});

test('Aufträge: Erste Schritte bleiben, Unmögliches geht, schon Geschafftes zählt weiter', () => {
  const alt = altesDorf(3), zahl = alt.gebaeude.filter(g => g.typ === 'haus').length;
  const auftrag = (id, schluessel, ziele, mehr) => ({ id, schluessel, erste: false, seit: 0, ziele, belohnung: {}, bereit: false, ...mehr });
  alt.auftraege = { offen: [
    auftrag(90001, 'h-waffen', [{ soll: 5, start: 0, erreicht: false }]),
    auftrag(90002, 's-haus', [{ soll: 3, start: zahl - 2, erreicht: false }]),
    auftrag(90003, 'es-forum', [{ soll: 2, start: 0, erreicht: false }], { erste: true })
  ], erledigt: 3, schritt: 9 };
  const z = uebernommen(JSON.stringify(alt)), offen = z.auftraege.offen;
  assert.deepEqual(offen.map(o => o.schluessel), ['s-haus', 'es-forum']);
  const jetzt = z.gebaeude.filter(g => g.typ === 'haus').length;
  assert.equal(jetzt - offen[0].ziele[0].start, 2, 'zwei von drei Häusern waren schon gebaut');
});

test('gemerkte Aufstellungen nennen nur noch, was es gibt', () => {
  const alt = altesDorf(2), ids = alt.gebaeude.map(g => g.id), forum = alt.gebaeude.find(g => g.typ === 'forum');
  const lage = {};
  for (const g of alt.gebaeude) lage[g.id] = [g.x, g.y, g.typ];
  alt.aufstellungen[2] = { name: 'Alt', gebaeude: lage, wege: ['20,20'], takt: 5 };
  alt.aufstellungen[3] = { name: null, gebaeude: { [forum.id]: [forum.x, forum.y, 'forum'], 777777: [1, 1, 'haus'] }, wege: [], takt: 5 };
  const z = uebernommen(JSON.stringify(alt)), da = new Set(z.gebaeude.map(g => String(g.id)));
  const alle = Object.keys(z.aufstellungen).map(nr => z.aufstellungen[nr]).filter(p => p && p.gebaeude);
  assert.equal(alle.length, 1);
  assert.equal(alle[0].name, 'Alt');
  assert.ok(Object.keys(alle[0].gebaeude).length < ids.length && Object.keys(alle[0].gebaeude).every(id => da.has(id)));
});

test('kaputte Felder im alten Stand: übernommen oder abgelehnt, nie ein Absturz', () => {
  const gut = JSON.stringify(altesDorf(5));
  const fehler = [
    z => { delete z.welt; }, z => { delete z.auftraege; }, z => { z.auftraege.offen = [null, 5, { schluessel: 'gibt-es-nicht' }, { schluessel: 's-haus' }]; },
    z => { z.lager = { holz: -3, gibtsnicht: 5, brot: 'viel', muenzen: 3.7 }; }, z => { delete z.zufriedenheit; }, z => { z.aufstellungen = 7; },
    z => { z.aufstellungen = { 1: null, 2: { gebaeude: { 1: 'x' } }, ohne: 4 }; }, z => { z.ereignisse = { offen: 3 }; }, z => { z.einwohner = []; },
    z => { z.einwohner.forEach(e => { e.arbeit = 1e9; e.heim = -1; e.fest = 'a'; }); }, z => { z.uebernahme = { phase: 'setzen' }; },
    z => { z.gebaeude.forEach(g => { g.stufe = 99; g.status = 'quatsch'; g.arbeiter = null; }); }, z => { z.wege = null; },
    z => { z.gebaeude.find(g => g.typ === 'kaserne').ausbildung = [null, {}, { einheit: 'drache', einwohner: 3 }]; },
    z => { z.gebaeude.filter(g => g.typ === 'weizenfeld').forEach(g => { g.feld = { gesaet: true }; }); },
    z => { z.welt.feldzug = { phase: 'gefecht' }; }, z => { z.welt.spaeher = [null, {}]; }, z => { z.volk = 3; }, z => { z.rodung = []; }
  ];
  fehler.forEach((aendere, i) => {
    const z = JSON.parse(gut);
    aendere(z);
    const neu = uebernommen(JSON.stringify(z));
    if (!neu) { assert.equal(pruefeStand(JSON.stringify(z)), null, 'Fall ' + i + ': lief vorher, lässt sich aber nicht übernehmen'); return; }
    pruefe(neu, 'Fall ' + i);
    assert.ok(Object.values(neu.lager).every(Number.isFinite), 'Fall ' + i);
    stelleAllesAuf(neu);
    spiele(neu, 0.2);
  });
  for (const t of ['', '{', 'null', '[]', '{"version":1}']) assert.equal(uebernommen(t), null);
});

/* ------------------------------------------------------------------ Zustand */

test('während des Aufstellens steht die Zeit, nichts wird nachgeholt; danach läuft alles weiter', () => {
  const z = uebernommen(JSON.stringify(altesDorf(4))), vorher = JSON.stringify(z);
  for (let i = 0; i < 500; i++) spielTakt(z);
  assert.equal(JSON.stringify(z), vorher);
  assert.deepEqual(kannNachholen(z), { ok: false, grund: 'uebernahme' });
  z.abwesenheit = { weg: 5 };
  let gemeldet = 0;
  const ab = bus.an('uebernahme-fertig', () => gemeldet++);
  assert.equal(schliesseUebernahmeAb(z).ok, true);
  assert.equal(schliesseUebernahmeAb(z).ok, false);
  ab();
  assert.equal(gemeldet, 1);
  assert.equal(z.abwesenheit.weg, null);
  const takt = z.zeit.takt;
  spielTakt(z);
  assert.equal(z.zeit.takt, takt + 1);
});

test('mittendrin speichern und laden: derselbe Stand, keine zweite Übernahme', () => {
  const z = uebernommen(JSON.stringify(altesDorf(5)));
  const z2 = importiereText(exportiereText(z));
  assert.ok(uebernahmeLaeuft(z2) && !brauchtUebernahme(z2));
  assert.equal(uebernimm(z2), null);
  const ohneRev = o => { const k = kopie(o); delete k.rev; return k; };
  assert.deepEqual(ohneRev(z2), ohneRev(z));
  stelleAllesAuf(z2);
  const z3 = importiereText(exportiereText(z2));
  assert.equal(z3.uebernahme.phase, 'fertig');
  assert.ok(!uebernahmeLaeuft(z3) && !brauchtUebernahme(z3));
});

test('neue Spiele brauchen keine Übernahme', () => {
  const z = neuerZustand(3);
  assert.equal(z.version, STAND_VERSION);
  assert.ok(!brauchtUebernahme(z) && !uebernahmeLaeuft(z) && z.uebernahme === undefined);
});

/* ------------------------------------------------------------------ Laden und Sichern (nachgebauter Speicher) */

function nachbau({ ausfall = {} } = {}) {
  const daten = new Map(), lokal = new Map();
  const anfrage = (fn, tx) => { const a = {}; queueMicrotask(() => { try { a.result = fn(); } catch (f) { tx.error = f; tx.kaputt = true; } }); return a; };
  globalThis.indexedDB = {
    open() {
      const a = {};
      queueMicrotask(() => {
        if (ausfall.oeffnen > 0) { ausfall.oeffnen--; a.error = new Error('zu'); a.onerror(); return; }
        a.result = {
          close() {},
          transaction(name, art) {
            const tx = { error: null };
            const schreibt = fn => anfrage(() => { if (ausfall.schreiben) throw new Error('voll'); return fn(); }, tx);
            tx.objectStore = () => ({
              get: k => anfrage(() => daten.get(k), tx), getAllKeys: () => anfrage(() => [...daten.keys()], tx),
              put: (v, k) => schreibt(() => { daten.set(k, v); }), delete: k => schreibt(() => { daten.delete(k); }),
              add: (v, k) => schreibt(() => { if (daten.has(k)) throw new Error('gibt es'); daten.set(k, v); })
            });
            setTimeout(() => (tx.kaputt ? tx.onabort() : tx.oncomplete()), 0);
            return tx;
          }
        };
        a.onsuccess();
      });
      return a;
    }
  };
  globalThis.localStorage = {
    get length() { return lokal.size; }, key: i => [...lokal.keys()][i], getItem: k => lokal.get(k) ?? null,
    setItem(k, v) { if (ausfall.lokal) throw new Error('voll'); lokal.set(k, v); }, removeItem: k => lokal.delete(k)
  };
  return { daten, lokal, ausfall, ab() { delete globalThis.indexedDB; delete globalThis.localStorage; } };
}
const gesichert = s => [...s.daten.keys()].filter(k => k.startsWith('sicherung-v1-'));

test('Laden: alter Stand wird unverändert gesichert, übernommen und gespeichert – genau einmal', async () => {
  const s = nachbau(), alt = JSON.stringify(altesDorf(3));
  try {
    s.daten.set('spielstand', alt);
    const z = await speicher.lade();
    assert.ok(uebernahmeLaeuft(z));
    assert.equal(gesichert(s).length, 1);
    assert.equal(s.daten.get(gesichert(s)[0]), alt, 'die Sicherung ist Zeichen für Zeichen der alte Stand');
    assert.equal(JSON.parse(s.daten.get('spielstand')).version, STAND_VERSION);
    const z2 = await speicher.lade();
    assert.ok(uebernahmeLaeuft(z2));
    assert.equal(gesichert(s).length, 1);
    /* Neues Spiel löscht die Sicherung nicht, sie lässt sich als Text herausholen und wieder laden */
    await speicher.loesche();
    assert.equal(await speicher.lade(), null);
    const liste = await speicher.sicherungen();
    assert.equal(liste.length, 1);
    assert.equal(liste[0].forum, 3);
    assert.ok(liste[0].zeit instanceof Date && !Number.isNaN(liste[0].zeit.getTime()));
    const text = await speicher.sicherungAlsText();
    assert.equal(importiereText(text).version, 1);
    assert.ok(uebernahmeLaeuft(await speicher.ladeText(text)));
    assert.equal(gesichert(s).length, 1, 'derselbe Stand wird nicht doppelt gesichert');
    assert.ok(uebernahmeLaeuft(await speicher.ladeText(exportiereText(altesDorf(6)))));
    assert.equal(gesichert(s).length, 2);
    assert.equal(await speicher.ladeText('Unsinn'), null);
  } finally { s.ab(); }
});

test('Laden: schlägt das Sichern fehl, bleibt der alte Stand, wie er ist, und spielt weiter', async () => {
  const s = nachbau(), alt = JSON.stringify(altesDorf(2));
  try {
    s.daten.set('spielstand', alt);
    s.ausfall.schreiben = s.ausfall.lokal = true;
    const z = await speicher.lade();
    assert.ok(brauchtUebernahme(z) && !uebernahmeLaeuft(z));
    assert.equal(s.daten.get('spielstand'), alt);
    for (let i = 0; i < 100; i++) spielTakt(z);
    /* beim nächsten Mal klappt es */
    s.ausfall.schreiben = s.ausfall.lokal = false;
    assert.ok(uebernahmeLaeuft(await speicher.lade()));
    assert.equal(gesichert(s).length, 1);
    /* nur die IndexedDB ist voll: Sicherung und Stand gehen in den Ersatz */
    s.daten.set('spielstand', alt); s.daten.delete(gesichert(s)[0]);
    s.ausfall.schreiben = true;
    assert.ok(uebernahmeLaeuft(await speicher.lade()));
    assert.ok([...s.lokal.keys()].some(k => k.startsWith('imperium-sicherung-v1-') && s.lokal.get(k) === alt));
    assert.ok(uebernahmeLaeuft(await speicher.lade()), 'der neuere Stand im Ersatz gewinnt');
    assert.ok(await speicher.sicherungAlsText());
  } finally { s.ab(); }
});

test('Laden: antwortet der Speicher erst nicht, geht kein Stand verloren', async () => {
  const alt = JSON.stringify(altesDorf(2));
  let s = nachbau({ ausfall: { oeffnen: 2 } });
  try {
    s.daten.set('spielstand', alt);
    assert.ok(uebernahmeLaeuft(await speicher.lade()), 'beim dritten Versuch gelesen');
  } finally { s.ab(); }
  s = nachbau({ ausfall: { oeffnen: 3 } });
  try {
    s.daten.set('spielstand', alt);
    assert.equal(await speicher.lade(), null);
    assert.equal(await speicher.speichere(neuerZustand(4)), true);
    const weg = [...s.daten.keys()].find(k => k.startsWith('sicherung-fremd-'));
    assert.equal(s.daten.get(weg), alt, 'was vorher dort lag, ist gesichert');
    assert.equal(importiereText(await speicher.sicherungAlsText()).version, 1);
  } finally { s.ab(); }
  s = nachbau();
  try {
    s.daten.set('spielstand', '{"kaputt":');
    assert.equal(await speicher.lade(), null);
    assert.ok([...s.daten].some(([k, v]) => k.startsWith('sicherung-fremd-') && v === '{"kaputt":'));
  } finally { s.ab(); }
});
