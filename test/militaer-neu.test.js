/* Tests für die neuen Einheiten (KONZEPT 13.3): Legionär, Reiter, Rammbock, Katapult – Stall und
   Belagerungswerkstatt, Einheiten aus mehreren Einwohnern (leute), Soldatengrenze samt Feldzug, Überfall.
   Aufruf: node --test test/militaer-neu.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeEinwohner, erzeugeGebaeude, neuerZustand } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { EINHEITEN, EINHEITEN_IDS, leuteJe } from '../src/daten/einheiten.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { VOELKER } from '../src/daten/voelker.js';
import { MERKMALE } from '../src/daten/welt.js';
import {
  kannAusbilden, bildeAus, brichAusbildungAb, entlasse, soldaten, soldatenGrenze, unterWaffen, ausbildungsListe, taktMilitaer
} from '../src/dorf/militaer.js';
import { armeeWert, mauerAufgehoben, leuteIn } from '../src/welt/kampf.js';
import { schickeArmee, taktWelt, verteidigungInfo, feldzugInfo } from '../src/welt/welt.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { figurBau } from '../src/grafik/figuren.js';
import { REGELN } from '../src/daten/regeln.js';

REGELN.wegPflicht = false;
const T = TAKTE_PRO_TAG;

/** Dorf auf Forum 6 mit fertiger Kaserne (Stufe 3: 70 %), n freien Einwohnern, vollem Lager; Stall/Werkstatt auf Wunsch. */
function dorf({ n = 20, stall = false, werkstatt = false, stufe = 6 } = {}) {
  const z = neuerZustand();
  z.zeit.takt = 600;
  z.forum.stufe = stufe;
  Object.assign(z.lager, { bretter: 400, bogen: 20, waffen: 20, schilde: 20, pferde: 20, quader: 100, brot: 200 });
  const k = erzeugeGebaeude(z, 'kaserne', 16, 16, 'aktiv');
  k.stufe = 3;
  if (stall) erzeugeGebaeude(z, 'stall', 22, 16, 'aktiv');
  if (werkstatt) erzeugeGebaeude(z, 'werkstatt', 22, 20, 'aktiv');
  z.einwohner = [];
  for (let i = 0; i < n; i++) erzeugeEinwohner(z, 800, 800);
  return z;
}

function bilde(z, einheit) {
  const r = bildeAus(z, einheit);
  assert.equal(r.ok, true, einheit + ': ' + JSON.stringify(r));
  for (let i = 0; i < EINHEITEN[einheit].ausbildung + 5; i++) taktMilitaer(z);
  return r;
}

/* ------------------------------------------------------------------ Daten */

test('Einheiten: alle sieben mit ort, leute, mehrzahl; Merkmale in gegen gibt es wirklich', () => {
  assert.deepEqual(EINHEITEN_IDS, ['wache', 'bogenschuetze', 'speertraeger', 'legionaer', 'reiter', 'rammbock', 'katapult']);
  const merkmale = new Set(VOELKER.flatMap(v => v.merkmale));
  for (const id of EINHEITEN_IDS) {
    const d = EINHEITEN[id];
    assert.ok(['kaserne', 'stall', 'werkstatt'].includes(d.ort), id);
    assert.ok(Number.isInteger(d.leute) && d.leute >= 1, id);
    assert.equal(leuteJe(id), d.leute);
    assert.ok(typeof d.mehrzahl === 'string' && d.mehrzahl, id);
    for (const m in d.gegen) assert.ok(merkmale.has(m) && MERKMALE[m], id + ': ' + m);
  }
  assert.deepEqual([EINHEITEN.legionaer.ort, EINHEITEN.reiter.ort, EINHEITEN.rammbock.ort, EINHEITEN.katapult.ort], ['kaserne', 'stall', 'werkstatt', 'werkstatt']);
  assert.deepEqual([EINHEITEN.rammbock.leute, EINHEITEN.katapult.leute], [4, 3]);
  assert.deepEqual(EINHEITEN.legionaer.kosten, { waffen: 1, schilde: 1 });
  assert.deepEqual(EINHEITEN.reiter.kosten, { pferde: 1, waffen: 1 });
  assert.deepEqual(EINHEITEN.rammbock.kosten, { bretter: 20 });
  assert.deepEqual(EINHEITEN.katapult.kosten, { bretter: 30, quader: 10 });
  assert.equal(leuteJe('gibtsnicht'), 1);
});

test('Jede Einheit hat ihren Platz: keine ist nur eine schlechtere, teurere andere', () => {
  /* B „schlägt“ A, wenn B in allem mindestens so gut ist (Angriff, Verteidigung, jeder Zuschlag, Mauerbrecher) und
     höchstens so viel kostet (Waren, Einwohner, Forum-Stufe, Ausbildung). */
  const schlaegt = (b, a) => {
    const B = EINHEITEN[b], A = EINHEITEN[a];
    if (B.angriff < A.angriff || B.verteidigung < A.verteidigung) return false;
    if ((B.mauerBrecher || 0) < (A.mauerBrecher || 0)) return false;
    for (const m of new Set([...Object.keys(A.gegen), ...Object.keys(B.gegen)])) if ((B.gegen[m] || 0) < (A.gegen[m] || 0)) return false;
    if (B.leute > A.leute || B.abForum > A.abForum || B.ausbildung > A.ausbildung) return false;
    for (const w in B.kosten) if (B.kosten[w] > (A.kosten[w] || 0)) return false;
    return true;
  };
  for (const a of EINHEITEN_IDS) for (const b of EINHEITEN_IDS) if (a !== b) assert.ok(!schlaegt(b, a), b + ' macht ' + a + ' überflüssig');
  /* der alte Fehler: Wache war schlechter als der billigere Bogenschütze */
  const W = EINHEITEN.wache, B = EINHEITEN.bogenschuetze, S = EINHEITEN.speertraeger;
  assert.deepEqual(Object.keys(W.kosten), ['bretter'], 'Wache kostet nur Bretter');
  assert.ok(W.abForum < B.abForum && W.ausbildung < B.ausbildung, 'Wache kommt früher und schneller');
  assert.ok(B.kosten.bretter >= W.kosten.bretter && S.kosten.bretter >= W.kosten.bretter, 'Bogenschütze und Speerträger kosten zusätzlich Bretter');
  assert.ok(B.angriff > S.angriff, 'Bogenschütze: der Angreifer');
  assert.ok(S.verteidigung > B.verteidigung && S.verteidigung === 5, 'Speerträger: der Verteidiger');
  assert.ok(EINHEITEN.legionaer.verteidigung > S.verteidigung, 'Legionär: beste Fußtruppe in der Verteidigung');
  assert.ok(EINHEITEN.reiter.verteidigung <= 2 && EINHEITEN.rammbock.verteidigung === 0, 'Reiter und Rammbock taugen hinter der Mauer wenig');
  assert.ok(EINHEITEN.katapult.gegen.mauern >= 0.4 && EINHEITEN.katapult.gegen.berge >= 0.4 && EINHEITEN.katapult.gegen.reiter < 0);
  assert.ok(EINHEITEN.reiter.gegen.bogen > 0 && EINHEITEN.reiter.gegen.phalanx < 0 && EINHEITEN.reiter.gegen.mauern < 0);
});

test('Gebäude: Stall 3×2 und Belagerungswerkstatt 3×3 ab Forum 6, beide einmalig', () => {
  const s = GEBAEUDE.stall, w = GEBAEUDE.werkstatt;
  assert.deepEqual([s.name, s.b, s.t, s.abForum, s.einmalig, s.gruppe], ['Stall', 3, 2, 6, true, 'militaer']);
  assert.deepEqual([w.name, w.b, w.t, w.abForum, w.einmalig, w.gruppe], ['Belagerungswerkstatt', 3, 3, 6, true, 'militaer']);
  assert.ok(s.bauzeit > 0 && w.bauzeit > 0 && Object.keys(s.kosten).length && Object.keys(w.kosten).length);
});

/* ------------------------------------------------------------------ Ausbildung */

test('Reiter nur mit fertigem Stall, Rammbock und Katapult nur mit fertiger Werkstatt; Forum-Stufe zuerst', () => {
  const z = dorf();
  assert.equal(kannAusbilden(z, 'legionaer').ok, true, 'Legionär: Kaserne genügt');
  assert.equal(kannAusbilden(z, 'reiter').grund, 'kein-stall');
  assert.equal(kannAusbilden(z, 'rammbock').grund, 'keine-werkstatt');
  assert.equal(kannAusbilden(z, 'katapult').grund, 'keine-werkstatt');
  const stall = erzeugeGebaeude(z, 'stall', 22, 16, 'bau');
  assert.equal(kannAusbilden(z, 'reiter').grund, 'stall-im-bau');
  stall.status = 'aktiv'; z.rev++;
  assert.equal(kannAusbilden(z, 'reiter').ok, true);
  const w = erzeugeGebaeude(z, 'werkstatt', 22, 20, 'bau');
  assert.equal(kannAusbilden(z, 'katapult').grund, 'werkstatt-im-bau');
  w.status = 'aktiv'; z.rev++;
  assert.equal(kannAusbilden(z, 'katapult').ok, true);
  z.forum.stufe = 5;
  assert.deepEqual(kannAusbilden(z, 'rammbock'), { ok: false, grund: 'forum-stufe', abForum: 6 });
  assert.deepEqual(kannAusbilden(z, 'reiter'), { ok: false, grund: 'forum-stufe', abForum: 6 });
  z.forum.stufe = 4;
  assert.deepEqual(kannAusbilden(z, 'legionaer'), { ok: false, grund: 'forum-stufe', abForum: 5 });
  z.gebaeude = z.gebaeude.filter(g => g.typ !== 'kaserne'); z.rev++;
  assert.equal(kannAusbilden(z, 'reiter').grund, 'keine-kaserne', 'ohne Kaserne keine Ausbildung, auch nicht im Stall');
});

test('Rammbock bindet vier Einwohner: Rekruten, Warteschlange, fertig, Entlassen', () => {
  const z = dorf({ werkstatt: true });
  const p = kannAusbilden(z, 'rammbock');
  assert.equal(p.ok, true);
  assert.equal(p.leute, 4);
  const r = bildeAus(z, 'rammbock');
  assert.equal(r.ok, true);
  assert.equal(r.helfer.length, 3);
  assert.equal(z.einwohner.filter(e => e.rolle === 'rekrut').length, 4);
  assert.equal(z.gebaeude.find(g => g.typ === 'kaserne').ausbildung[0].helfer.length, 3);
  assert.equal(ausbildungsListe(z).length, 1, 'eine Einheit, ein Eintrag');
  assert.equal(unterWaffen(z), 4);
  for (let i = 0; i < EINHEITEN.rammbock.ausbildung + 5; i++) taktMilitaer(z);
  assert.equal(soldaten(z).rammbock, 1);
  assert.equal(z.einwohner.filter(e => e.rolle === 'soldat' && e.einheit === 'rammbock').length, 4);
  const weg = entlasse(z, 'rammbock');
  assert.equal(weg.ok, true);
  assert.equal(weg.leute.length, 4);
  assert.equal(soldaten(z).rammbock, 0);
  assert.equal(z.einwohner.filter(e => e.rolle === 'soldat').length, 0);
  assert.equal(entlasse(z, 'rammbock').grund, 'nicht-moeglich');
});

test('Rammbock abbrechen: alle vier werden frei, die Bretter kommen zurück', () => {
  const z = dorf({ werkstatt: true });
  z.lager.bretter = 100;
  const vorher = z.lager.bretter;
  bildeAus(z, 'rammbock');
  assert.equal(z.lager.bretter, vorher - 20);
  assert.equal(brichAusbildungAb(z, 0).ok, true);
  assert.equal(z.lager.bretter, vorher);
  assert.equal(z.einwohner.filter(e => e.rolle === 'rekrut').length, 0);
});

test('Soldatengrenze: eine Einheit braucht Platz für alle ihre Leute; zu wenige Einwohner → keine-einwohner', () => {
  const z = dorf({ n: 6, werkstatt: true });                   // 6 × 0,7 = 4
  assert.equal(soldatenGrenze(z), 4);
  bilde(z, 'wache');
  assert.equal(kannAusbilden(z, 'rammbock').grund, 'zu-viele-soldaten', '1 + 4 > 4');
  assert.equal(kannAusbilden(z, 'katapult').ok, true, '1 + 3 = 4');
  const y = dorf({ n: 3, werkstatt: true });
  for (const e of y.einwohner) e.rolle = 'frei';
  y.gebaeude.find(g => g.typ === 'kaserne').stufe = 1;
  /* 3 Einwohner: Grenze 1 – erst die Grenze, dann die Einwohner */
  assert.equal(kannAusbilden(y, 'katapult').grund, 'zu-viele-soldaten');
});

test('Soldaten auf dem Feldzug zählen für die Grenze: Nachausbilden geht nicht über die Grenze hinaus', () => {
  const z = dorf({ n: 10 });
  z.gebaeude.find(g => g.typ === 'kaserne').stufe = 1;          // 50 %: 5 von 10
  z.welt.erster.stand = 'vorbei';
  for (let i = 0; i < 5; i++) bilde(z, 'wache');
  assert.equal(kannAusbilden(z, 'wache').grund, 'zu-viele-soldaten');
  const r = schickeArmee(z, { ziel: 'etrusker', trupps: { wache: 5 } });
  assert.equal(r.ok, true);
  assert.equal(z.einwohner.length, 5, 'die Armee ist fort');
  assert.equal(soldatenGrenze(z), 5, 'die Grenze rechnet die Armee mit');
  assert.equal(unterWaffen(z), 5);
  assert.equal(kannAusbilden(z, 'wache').grund, 'zu-viele-soldaten', 'solange die Armee fort ist, kein Nachausbilden über die Grenze');
});

test('Figuren: jede neue Einheit hat ein eigenes Bild, alle sieben unterscheiden sich', () => {
  const z = { zufriedenheit: { wert: 60 }, gebaeude: [], rev: 1 };
  const typen = EINHEITEN_IDS.map(einheit => figurBau({ id: 3, x: 0, y: 0, richtung: 0, aktion: 'steht', rolle: 'soldat', einheit, aussehen: 1, sichtbar: true }, 0, z).typ);
  assert.deepEqual(typen, EINHEITEN_IDS);
});

/* ------------------------------------------------------------------ Kampfwerte und Überfall */

test('Rammbock hebt den Mauer-Vorteil für 20 Mann seiner Gruppe auf; Katapult stark gegen Mauern und Berge', () => {
  assert.equal(mauerAufgehoben({ legionaer: 20 }), 0);
  assert.equal(mauerAufgehoben({ legionaer: 20, rammbock: 1 }), 1);
  assert.equal(mauerAufgehoben({ legionaer: 40, rammbock: 1 }), 0.5);
  assert.equal(mauerAufgehoben({ rammbock: 2 }), 1);
  const ohne = armeeWert({ legionaer: 20 }, { merkmale: ['mauern'] }).wert;
  const mit = armeeWert({ legionaer: 20, rammbock: 1 }, { merkmale: ['mauern'] });
  assert.equal(mit.mauerAuf, 1);
  assert.ok(Math.abs(mit.wert - (ohne + 2) * MERKMALE.mauern.verteidigung) < 0.2, 'genau der Mauer-Faktor kommt zurück');
  assert.equal(armeeWert({ legionaer: 20, rammbock: 1 }).wert, armeeWert({ legionaer: 20 }).wert + 2, 'ohne Mauer zählt nur sein Angriff');
  assert.ok(armeeWert({ katapult: 2 }, { merkmale: ['mauern'] }).wert > armeeWert({ katapult: 2 }).wert * 1.4);
  assert.ok(armeeWert({ katapult: 2 }, { merkmale: ['berge'] }).wert > armeeWert({ katapult: 2 }).wert * 1.4);
  assert.ok(armeeWert({ katapult: 2 }, { merkmale: ['reiter'] }).wert < armeeWert({ katapult: 2 }).wert);
  assert.equal(leuteIn({ rammbock: 2, katapult: 1, wache: 3 }), 14);
});

test('Überfall: neue Einheiten zählen mit ihrem Verteidigungswert; Verluste nehmen ganze Einheiten', () => {
  const z = dorf({ n: 30, stall: true, werkstatt: true });
  bilde(z, 'legionaer'); bilde(z, 'reiter'); bilde(z, 'rammbock');
  const v = verteidigungInfo(z);
  assert.equal(v.soldaten, 3, 'drei Einheiten');
  assert.deepEqual([v.einheiten.legionaer, v.einheiten.reiter, v.einheiten.rammbock], [1, 1, 1]);
  /* ohne Mauerring: Faktor 1 */
  assert.equal(v.soldatenWert, EINHEITEN.legionaer.verteidigung + EINHEITEN.reiter.verteidigung + EINHEITEN.rammbock.verteidigung);
  /* ein verlorener Überfall gegen eine Übermacht */
  z.welt.erster.stand = 'vorbei';
  z.welt.ueberfall = { von: 'gallier', richtung: 'norden', ankunft: z.zeit.takt, staerke: 500, erster: false };
  taktWelt(z);
  const rest = z.einwohner.filter(e => e.einheit === 'rammbock' && e.rolle === 'soldat').length;
  assert.ok(rest === 0 || rest === 4, 'vom Rammbock fallen alle vier oder keiner: ' + rest);
});

test('Sicherheit: zählt je Einwohner einer Einheit (Rammbock 4 × 0,5)', () => {
  const z = dorf({ n: 20, werkstatt: true });
  const vorher = zufriedenheitInfo(z).zahlen.sicherheitsPunkte;
  bilde(z, 'rammbock');
  const nachher = zufriedenheitInfo(z).zahlen.sicherheitsPunkte;
  assert.ok(Math.abs(nachher - vorher - 4 * EINHEITEN.rammbock.sicherheit) < 0.01, vorher + ' → ' + nachher);
});

test('Feldzug mit neuen Einheiten auf dem alten Weg: Proviant je Einwohner, Heimkehr mit ganzen Einheiten', () => {
  const z = dorf({ n: 30, stall: true, werkstatt: true });
  z.welt.erster.stand = 'vorbei';
  for (const id in z.welt.voelker) if (id !== 'etrusker') z.welt.voelker[id].staerke = 1;
  bilde(z, 'legionaer'); bilde(z, 'legionaer'); bilde(z, 'reiter'); bilde(z, 'katapult');
  const brot = z.lager.brot;
  const r = schickeArmee(z, { ziel: 'etrusker', trupps: { legionaer: 2, reiter: 1, katapult: 1 }, formation: 'keil', reserve: 1 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(brot - z.lager.brot, 6 * 1, 'Proviant für 6 Einwohner und einen Reisetag');
  assert.deepEqual(feldzugInfo(z).trupps, { legionaer: 2, reiter: 1, katapult: 1 });
  z.zeit.takt = r.feldzug.ankunftTakt; taktWelt(z);
  const f = feldzugInfo(z);
  assert.equal(f.phase, 'zurueck');
  z.zeit.takt = f.heimkehrTakt; taktWelt(z);
  const da = soldaten(z);
  assert.ok(da.katapult <= 1 && da.legionaer <= 2);
  assert.equal(z.einwohner.filter(e => e.einheit === 'katapult' && e.rolle === 'soldat').length, da.katapult * 3, 'Katapult: ganze Mannschaften');
});
