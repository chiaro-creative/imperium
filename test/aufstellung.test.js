/* Tests für dorf/aufstellung.js: drei gespeicherte Lagen des Dorfs und der Umbau-Plan. Aufruf: node --test test/aufstellung.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migriere } from '../src/kern/zustand.js';
import { baufeld, imBaufeld, gebaeudeAuf } from '../src/kern/raster.js';
import { KARTE } from '../src/kern/konstanten.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { versetze, reisseAb, legeWeg } from '../src/dorf/bauen.js';
import {
  aufstellungen, aufstellungLage, speichereAufstellung, benenneAufstellung, loescheAufstellung, kannLaden, ladeAufstellung,
  planAusZustand, planRaeumeAb, planSetze, planWeg, planPruefe, wendePlanAn, NAME_LAENGE
} from '../src/dorf/aufstellung.js';
import { dorf, stelle, lausche, kopie } from './dorf-a-hilfe.js';

const lage = z => Object.fromEntries(z.gebaeude.map(g => [g.id, [g.x, g.y]]));
const wegeSortiert = z => Object.keys(z.wege).filter(k => z.wege[k]).sort();
const nach = (z, typ) => z.gebaeude.find(g => g.typ === typ);

/** Überlappt sich etwas, oder ragt etwas aus dem Baufeld? → Liste der Fehler */
function fehlerDerLage(z) {
  const feld = new Map(), fehler = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
      const k = (g.x + dx) + ',' + (g.y + dy);
      if (!imBaufeld(z, g.x + dx, g.y + dy)) fehler.push('draußen ' + g.id);
      if (feld.has(k)) fehler.push('Überlappung ' + feld.get(k) + '/' + g.id + ' bei ' + k);
      feld.set(k, g.id);
    }
  }
  return fehler;
}

/** Erste freie Stelle (Zeile für Zeile) im Baufeld. */
function freiePlatzSuche(z, typ, start = 0) {
  const def = GEBAEUDE[typ], f = baufeld(z);
  let n = 0;
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
    let frei = true;
    for (let dy = 0; dy < def.t && frei; dy++) for (let dx = 0; dx < def.b && frei; dx++) if (gebaeudeAuf(z, x + dx, y + dy)) frei = false;
    if (frei && n++ >= start) return [x, y];
  }
  return null;
}

/* ------------------------------------------------------------------ Grundlagen */

test('neues Spiel: drei leere Aufstellungen, keine aktiv', () => {
  const z = dorf();
  const liste = aufstellungen(z);
  assert.deepEqual(liste.map(a => a.nr), [1, 2, 3]);
  for (const a of liste) assert.deepEqual(a, { nr: a.nr, name: null, belegt: false, gebaeude: 0, wege: 0, aktiv: false });
  assert.deepEqual(kannLaden(z, 1), { ok: false, grund: 'leer' });
  assert.equal(kannLaden(z, 4).grund, 'unbekannt');
  assert.equal(speichereAufstellung(z, 0).grund, 'unbekannt');
  assert.equal(speichereAufstellung(z, 'x').grund, 'unbekannt');
});

test('speichern → umstellen → laden ergibt genau die alte Lage samt Straßen', () => {
  const z = dorf();
  stelle(z, 'holzfaeller', 17, 17);
  const vorher = lage(z), wegeVorher = wegeSortiert(z);
  const s = speichereAufstellung(z, 1, 'Mein Dorf');
  assert.equal(s.ok, true);
  assert.equal(s.gebaeude, z.gebaeude.length);
  assert.equal(aufstellungen(z)[0].aktiv, true);
  /* umstellen */
  assert.equal(versetze(z, nach(z, 'holzfaeller').id, 31, 17).ok, true);
  assert.equal(versetze(z, nach(z, 'lager').id, 17, 31).ok, true);
  z.lager.holz = 500;
  legeWeg(z, 20, 20);
  assert.equal(aufstellungen(z)[0].aktiv, false, 'nach dem Umstellen nicht mehr aktiv');
  const lagerVorher = { ...z.lager };
  const k = kannLaden(z, 1);
  assert.deepEqual(k, { ok: true, fehlen: 0, neu: 0, dazu: 0, versetzt: 2 });
  const r = ladeAufstellung(z, 1);
  assert.equal(r.ok, true);
  assert.deepEqual(lage(z), vorher);
  assert.deepEqual(wegeSortiert(z), wegeVorher);
  assert.deepEqual(z.lager, lagerVorher, 'Straßen kosten nichts und geben nichts zurück');
  assert.equal(aufstellungen(z)[0].aktiv, true);
  assert.equal(aufstellungen(z)[0].name, 'Mein Dorf');
});

test('Laden meldet EIN Sammelereignis und kein gebaeude-versetzt; z.rev ändert sich', () => {
  const z = dorf();
  speichereAufstellung(z, 2);
  versetze(z, nach(z, 'lager').id, 17, 31);
  const rev = z.rev;
  const ereignisse = lausche(['aufstellung-geladen', 'gebaeude-versetzt', 'weg-geaendert', 'gebaeude-fertig'], () => ladeAufstellung(z, 2));
  assert.equal(ereignisse.length, 1);
  assert.equal(ereignisse[0].name, 'aufstellung-geladen');
  assert.deepEqual(ereignisse[0].daten, { nr: 2, versetzt: 1, umgesetzt: [] });
  assert.ok(z.rev > rev);
  assert.equal(gebaeudeAuf(z, 20, 29), nach(z, 'lager'), 'Raster ist frisch');
});

test('neue Gebäude nach dem Speichern bleiben stehen, wenn ihr Platz frei bleibt', () => {
  const z = dorf();
  speichereAufstellung(z, 1);
  const neu = stelle(z, 'muehle', 17, 17);
  versetze(z, nach(z, 'lager').id, 31, 31);
  const k = kannLaden(z, 1);
  assert.equal(k.dazu, 1);
  assert.equal(k.neu, 0);
  ladeAufstellung(z, 1);
  assert.deepEqual([neu.x, neu.y], [17, 17]);
  assert.deepEqual([nach(z, 'lager').x, nach(z, 'lager').y], [20, 29]);
});

test('neues Gebäude auf einem gespeicherten Platz: kommt an den nächsten freien Platz', () => {
  const z = dorf();
  speichereAufstellung(z, 1);
  versetze(z, nach(z, 'lager').id, 31, 31);
  const neu = stelle(z, 'muehle', 20, 29);       // genau dort, wo das Lager gespeichert ist
  const k = kannLaden(z, 1);
  assert.equal(k.ok, true);
  assert.equal(k.neu, 1);
  const r = ladeAufstellung(z, 1);
  assert.equal(r.neu, 1);
  assert.deepEqual([nach(z, 'lager').x, nach(z, 'lager').y], [20, 29]);
  assert.notDeepEqual([neu.x, neu.y], [20, 29]);
  /* nah am alten Platz, nicht irgendwo */
  assert.ok(Math.abs(neu.x - 20) + Math.abs(neu.y - 29) <= 6, 'neuer Platz ' + neu.x + ',' + neu.y);
  assert.deepEqual(fehlerDerLage(z), []);
});

test('abgerissene Gebäude werden übersprungen (fehlen zählt sie)', () => {
  const z = dorf();
  const h = stelle(z, 'holzfaeller', 17, 17);
  speichereAufstellung(z, 3);
  assert.equal(reisseAb(z, h.id).ok, true);
  versetze(z, nach(z, 'lager').id, 31, 31);
  const k = kannLaden(z, 3);
  assert.equal(k.fehlen, 1);
  const r = ladeAufstellung(z, 3);
  assert.equal(r.ok, true);
  assert.equal(r.fehlen, 1);
  assert.equal(z.gebaeude.some(g => g.id === h.id), false, 'kein Gebäude kommt zurück');
  assert.deepEqual([nach(z, 'lager').x, nach(z, 'lager').y], [20, 29]);
});

test('gewachsenes Baufeld: alte Aufstellung passt weiter; ungültige Plätze gehen an den nächsten freien', () => {
  const z = dorf();
  speichereAufstellung(z, 1);
  z.forum.stufe = 2;
  const g = stelle(z, 'holzfaeller', baufeld(z).x0, baufeld(z).y0);   // nur im großen Feld möglich
  versetze(z, nach(z, 'lager').id, baufeld(z).x1 - 2, baufeld(z).y1 - 2);
  assert.equal(ladeAufstellung(z, 1).ok, true);
  assert.deepEqual([nach(z, 'lager').x, nach(z, 'lager').y], [20, 29]);
  assert.deepEqual([g.x, g.y], [baufeld(z).x0, baufeld(z).y0], 'neues Gebäude am Rand bleibt');
  /* Ein gespeicherter Platz, der außerhalb liegt (z. B. aus einem Spielstand mit größerem Feld) */
  z.aufstellungen[1].gebaeude[nach(z, 'lager').id] = [2, 2, 'lager'];
  const k = kannLaden(z, 1);
  assert.equal(k.ok, true);
  assert.equal(k.neu, 1);
  ladeAufstellung(z, 1);
  const l = nach(z, 'lager');
  assert.ok(imBaufeld(z, l.x, l.y) && imBaufeld(z, l.x + 2, l.y + 2));
  assert.deepEqual(fehlerDerLage(z), []);
});

test('Straßen: jetzige werden ersetzt, Straßen unter Gebäuden entfallen', () => {
  const z = dorf();
  z.wege = {};
  for (let x = 17; x <= 22; x++) z.wege[x + ',18'] = 1;
  speichereAufstellung(z, 1);
  z.wege = { '30,33': 1, '31,33': 1 };
  const neu = stelle(z, 'muehle', 17, 17);          // steht auf zwei gespeicherten Straßenfeldern (17,18 und 18,18)
  ladeAufstellung(z, 1);
  assert.deepEqual([neu.x, neu.y], [17, 17]);
  assert.deepEqual(wegeSortiert(z), ['19,18', '20,18', '21,18', '22,18']);
});

test('Felder behalten ihre Saat, Arbeiter bleiben', () => {
  const z = dorf();
  const feld = stelle(z, 'weizenfeld', 17, 17);
  feld.feld = { gesaet: true, wuchs: 0.5, rest: 300 };
  feld.arbeiter = [99];
  speichereAufstellung(z, 1);
  /* von Hand versetzen (versetze würde die Saat verwerfen) */
  feld.x = 29; feld.y = 17; z.rev++;
  const ereignisse = lausche(['ernte-verloren'], () => ladeAufstellung(z, 1));
  assert.deepEqual([feld.x, feld.y], [17, 17]);
  assert.deepEqual(feld.feld, { gesaet: true, wuchs: 0.5, rest: 300 });
  assert.deepEqual(feld.arbeiter, [99]);
  assert.equal(ereignisse.length, 0);
});

test('nie Überlappung: 50 Zufallsläufe mit neuen, abgerissenen und versetzten Gebäuden', () => {
  let s = 12345;
  const rnd = n => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return (s >>> 8) % n; };
  const typen = ['holzfaeller', 'muehle', 'haus', 'weizenfeld', 'steinbruch', 'palisade', 'busch', 'taverne', 'lager'];
  let geladen = 0, umgesetztSumme = 0;
  for (let lauf = 0; lauf < 50; lauf++) {
    const z = dorf();
    z.forum.stufe = 1 + rnd(3);
    for (let i = 0; i < 6 + rnd(14); i++) {
      const typ = typen[rnd(typen.length)], p = freiePlatzSuche(z, typ, rnd(40));
      if (p) stelle(z, typ, p[0], p[1]);
    }
    for (let i = 0; i < 6; i++) { const x = 16 + rnd(20), y = 16 + rnd(20); if (!gebaeudeAuf(z, x, y)) z.wege[x + ',' + y] = 1; }
    const nr = 1 + rnd(3);
    speichereAufstellung(z, nr);
    const gespeichert = lage(z);
    /* durcheinanderbringen */
    for (const g of z.gebaeude.slice()) {
      const w = rnd(4);
      if (w === 0 && g.typ !== 'forum') reisseAb(z, g.id);
      else if (w === 1) {
        const alt = [g.x, g.y], p = freiePlatzSuche(z, g.typ, rnd(60));
        if (p && versetze(z, g.id, p[0], p[1]).ok && rnd(2)) {
          /* auf den frei gewordenen, gespeicherten Platz etwas Neues stellen: es muss beim Laden weichen */
          const typ = ['palisade', 'busch', 'holzfaeller'][rnd(3)];
          if (!gebaeudeAuf(z, alt[0], alt[1]) && !gebaeudeAuf(z, alt[0] + 1, alt[1] + 1) && !gebaeudeAuf(z, alt[0] + 1, alt[1]) && !gebaeudeAuf(z, alt[0], alt[1] + 1)
              && imBaufeld(z, alt[0] + 1, alt[1] + 1)) stelle(z, typ, alt[0], alt[1]);
        }
      }
    }
    for (let i = 0; i < 1 + rnd(6); i++) {
      const typ = typen[rnd(typen.length)], p = freiePlatzSuche(z, typ, rnd(80));
      if (p) stelle(z, typ, p[0], p[1]);
    }
    if (rnd(2)) z.forum.stufe = Math.min(3, z.forum.stufe + 1);
    const anzahl = z.gebaeude.length, vorherLage = lage(z);
    const r = ladeAufstellung(z, nr);
    assert.equal(z.gebaeude.length, anzahl, 'Lauf ' + lauf + ': kein Gebäude verschwindet');
    if (!r.ok) {
      assert.equal(r.grund, 'kein-platz', 'Lauf ' + lauf);
      assert.deepEqual(lage(z), vorherLage, 'Lauf ' + lauf + ': bei Absage bleibt alles');
      continue;
    }
    assert.deepEqual(fehlerDerLage(z), [], 'Lauf ' + lauf);
    geladen++; umgesetztSumme += r.neu;
    /* jedes gespeicherte Gebäude, das nicht umgesetzt werden musste, steht an seinem Platz */
    const umgesetzt = new Set();
    for (const g of z.gebaeude) if (gespeichert[g.id] && (g.x !== gespeichert[g.id][0] || g.y !== gespeichert[g.id][1])) umgesetzt.add(g.id);
    assert.ok(umgesetzt.size <= r.neu, 'Lauf ' + lauf + ': ' + umgesetzt.size + ' > ' + r.neu);
    for (const k in z.wege) assert.equal(gebaeudeAuf(z, ...k.split(',').map(Number)), null, 'Lauf ' + lauf + ': Straße unter Gebäude');
  }
  assert.ok(geladen >= 40, 'geladen ' + geladen);
  assert.ok(umgesetztSumme > 0, 'die Läufe prüfen auch das Umsetzen');});

test('alles oder nichts: findet ein Gebäude keinen Platz, bleibt alles, wie es war', () => {
  const z = dorf();
  /* Feld randvoll mit Palisaden, dann speichern */
  for (let y = 16; y <= 35; y++) for (let x = 16; x <= 35; x++) if (!gebaeudeAuf(z, x, y)) stelle(z, 'palisade', x, y);
  speichereAufstellung(z, 1);
  /* Aufstellung (künstlich) so ändern, dass eine Palisade mitten im Lager steht und das Lager einen ungültigen
     Platz hat: Das Lager (3×3) bräuchte einen neuen Platz, frei wird aber nur 1 Kachel. */
  const lager = nach(z, 'lager'), p = nach(z, 'palisade');
  z.aufstellungen[1].gebaeude[p.id] = [21, 30, 'palisade'];
  z.aufstellungen[1].gebaeude[lager.id] = [2, 2, 'lager'];
  z.wege = { '35,35': 1 };
  const vorher = kopie(z);
  assert.deepEqual(kannLaden(z, 1), { ok: false, grund: 'kein-platz', id: lager.id });
  const ereignisse = lausche(['aufstellung-geladen'], () => assert.equal(ladeAufstellung(z, 1).grund, 'kein-platz'));
  assert.equal(ereignisse.length, 0);
  assert.deepEqual(z, vorher, 'nichts verändert');
});

test('angekündigter Überfall sperrt das Laden', () => {
  const z = dorf();
  speichereAufstellung(z, 1);
  z.welt.ueberfall = { von: 'x', richtung: 'norden', ankunft: 99999, staerke: 5, erster: false };
  assert.deepEqual(kannLaden(z, 1), { ok: false, grund: 'ueberfall' });
  assert.equal(ladeAufstellung(z, 1).grund, 'ueberfall');
  assert.equal(planPruefe(z, planAusZustand(z)).grund, 'ueberfall');
  assert.equal(wendePlanAn(z, planAusZustand(z)).ok, false);
  z.welt.ueberfall = null;
  assert.equal(kannLaden(z, 1).ok, true);
});

test('Baustellen: bleiben sie am Platz, geht Laden; müssten sie umziehen → im-bau', () => {
  const z = dorf();
  const b = stelle(z, 'muehle', 17, 17);
  speichereAufstellung(z, 1);
  b.status = 'bau'; b.rest = 100;
  versetze(z, nach(z, 'lager').id, 31, 31);
  assert.equal(kannLaden(z, 1).ok, true);
  b.x = 29; b.y = 17; z.rev++;
  assert.deepEqual(kannLaden(z, 1), { ok: false, grund: 'im-bau', id: b.id });
});

test('JSON-Rundlauf: Aufstellungen überstehen Speichern, Laden und migriere', () => {
  const z = dorf();
  speichereAufstellung(z, 2, 'Burg');
  versetze(z, nach(z, 'lager').id, 31, 31);
  const z2 = migriere(kopie(z));
  assert.ok(z2);
  assert.equal(aufstellungen(z2)[1].name, 'Burg');
  assert.equal(aufstellungen(z2)[1].belegt, true);
  assert.equal(ladeAufstellung(z2, 2).ok, true);
  assert.deepEqual([nach(z2, 'lager').x, nach(z2, 'lager').y], [20, 29]);
  assert.equal(aufstellungen(z2)[1].aktiv, true);
  assert.equal(aufstellungen(migriere(kopie(z2)))[1].aktiv, true, 'aktiv übersteht JSON');
});

test('migriere: alter Stand ohne Aufstellungen und kaputte Einträge werden repariert', () => {
  const z = kopie(dorf());
  delete z.aufstellungen;
  const z2 = migriere(z);
  assert.deepEqual(aufstellungen(z2).map(a => a.belegt), [false, false, false]);
  const z3 = kopie(dorf());
  z3.aufstellungen = { 1: { name: 5, gebaeude: { 1: [1, 2, 'gibtsnicht'], 2: 'x', 3: [24, 24, 'forum'] }, wege: ['1,2', 7, 'a,b'] }, 2: 'kaputt', zuletzt: 9 };
  const z4 = migriere(z3);
  assert.deepEqual(z4.aufstellungen[1], { name: null, gebaeude: { 3: [24, 24, 'forum'] }, wege: ['1,2'], takt: 0 });
  assert.deepEqual(z4.aufstellungen[2], { name: null, gebaeude: null, wege: [], takt: 0 });
  assert.equal(z4.aufstellungen.zuletzt, null);
});

test('benennen, löschen, Lage für die Vorschau', () => {
  const z = dorf();
  assert.deepEqual(benenneAufstellung(z, 1, '  Winter   Lager  '), { ok: true, name: 'Winter Lager' });
  assert.equal(benenneAufstellung(z, 1, 'x'.repeat(60)).name.length, NAME_LAENGE);
  assert.equal(benenneAufstellung(z, 1, '   ').name, null);
  assert.equal(benenneAufstellung(z, 7, 'a').ok, false);
  assert.equal(aufstellungLage(z, 1), null);
  speichereAufstellung(z, 1);
  const l = aufstellungLage(z, 1);
  assert.equal(l.gebaeude.length, z.gebaeude.length);
  assert.deepEqual(l.gebaeude.find(g => g.typ === 'forum'), { id: nach(z, 'forum').id, typ: 'forum', x: 24, y: 24, b: 4, t: 4 });
  assert.equal(l.wege.length, wegeSortiert(z).length);
  assert.equal(loescheAufstellung(z, 1).ok, true);
  assert.equal(aufstellungen(z)[0].belegt, false);
  assert.equal(kannLaden(z, 1).grund, 'leer');
});

/* ------------------------------------------------------------------ Plan */

test('Plan: Kopie verändert das Dorf nicht; Setzen, Prüfen, Anwenden', () => {
  const z = dorf();
  const vorher = kopie(z);
  const plan = planAusZustand(z);
  assert.deepEqual(planPruefe(z, plan), { ok: true, konflikte: [], draussen: [], ablage: [], imBau: [] });
  const lager = nach(z, 'lager'), haus = z.gebaeude.find(g => g.typ === 'haus');
  assert.equal(planSetze(plan, lager.id, haus.x, haus.y), true);       // auf ein Haus
  assert.equal(planSetze(plan, 9999, 1, 1), false);
  assert.equal(planSetze(plan, lager.id, 1.5, 2), false);
  assert.deepEqual(z, vorher, 'Plan fasst die echten Gebäude nicht an');
  const p = planPruefe(z, plan);
  assert.equal(p.ok, false);
  assert.deepEqual(p.konflikte, [haus.id, lager.id].sort((a, b) => a - b));
  assert.equal(wendePlanAn(z, plan).ok, false);
  assert.deepEqual(z, vorher, 'abgelehnter Plan ändert nichts');
  planSetze(plan, lager.id, 0, 0);
  assert.deepEqual(planPruefe(z, plan).draussen, [lager.id]);
  planSetze(plan, lager.id, 17, 17);
  planWeg(plan, 30, 33);
  planWeg(plan, 17, 17);                                               // liegt unter dem Lager → entfällt
  planWeg(plan, 26, 33, false);
  const ereignisse = lausche(['aufstellung-geladen', 'gebaeude-versetzt'], () => assert.deepEqual(wendePlanAn(z, plan), { ok: true, versetzt: 1 }));
  assert.deepEqual(ereignisse.map(e => e.name), ['aufstellung-geladen']);
  assert.equal(ereignisse[0].daten.nr, null);
  assert.deepEqual([lager.x, lager.y], [17, 17]);
  assert.equal(z.wege['30,33'], 1);
  assert.equal(z.wege['17,17'], undefined);
  assert.equal(z.wege['26,33'], undefined);
  assert.deepEqual(fehlerDerLage(z), []);
});

test('Plan: abräumen und neu aufstellen; Fertig erst mit leerer Ablage', () => {
  const z = dorf();
  const plan = planRaeumeAb(planAusZustand(z));
  const forum = nach(z, 'forum');
  const ablage = z.gebaeude.filter(g => g.typ !== 'forum').map(g => g.id);
  let p = planPruefe(z, plan);
  assert.equal(p.ok, false);
  assert.deepEqual(p.ablage, ablage);
  assert.deepEqual(plan.gebaeude[forum.id].slice(0, 2), [24, 24], 'Forum bleibt');
  /* alles in eine Reihe oben links stellen */
  let x = 16;
  for (const id of ablage) {
    const g = z.gebaeude.find(g => g.id === id);
    planSetze(plan, id, x, 16);
    x += GEBAEUDE[g.typ].b;
  }
  p = planPruefe(z, plan);
  assert.equal(p.ok, true, JSON.stringify(p));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(plan))), JSON.stringify(plan), 'Plan ist reines JSON');
  const r = wendePlanAn(z, plan);
  assert.equal(r.ok, true);
  assert.equal(r.versetzt, ablage.length);
  assert.deepEqual(fehlerDerLage(z), []);
  /* Abbrechen = Plan wegwerfen: ein neuer Plan zeigt die echte Lage */
  assert.deepEqual(planAusZustand(z).gebaeude[forum.id], [24, 24, 'forum']);
});

test('Plan: Gebäude, die nach dem Plan dazukamen, stehen dort, wo sie sind; weggefallene werden übersprungen', () => {
  const z = dorf();
  const plan = planAusZustand(z);
  const neu = stelle(z, 'muehle', 17, 17);
  const haus = z.gebaeude.find(g => g.typ === 'haus');
  reisseAb(z, haus.id);
  assert.equal(planPruefe(z, plan).ok, true);
  planSetze(plan, nach(z, 'lager').id, 17, 17);                        // auf die neue Mühle
  assert.deepEqual(planPruefe(z, plan).konflikte.sort(), [nach(z, 'lager').id, neu.id].sort());
  planSetze(plan, nach(z, 'lager').id, 31, 31);
  assert.equal(wendePlanAn(z, plan).ok, true);
  assert.deepEqual([neu.x, neu.y], [17, 17]);
  assert.equal(z.gebaeude.length, 5);
});
