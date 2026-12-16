/* Tests für die Logik des Angriffsplaners (ui/planer.js, KONZEPT 13.4) – ohne Browser:
   Verteilen ohne Überbuchen, Anpassen an weniger Truppen, Vorschlag ergibt einen gültigen Plan, Plan wird gemerkt,
   alter Spielstand ohne gemerkten Plan, Gründe.
   Aufruf: node --test test/planer.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeEinwohner, migriere } from '../src/kern/zustand.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { leuteJe, EINHEITEN_IDS } from '../src/daten/einheiten.js';
import { WELT } from '../src/daten/welt.js';
import { soldaten } from '../src/dorf/militaer.js';
import { soldatenIn, GRUPPEN } from '../src/welt/kampf.js';
import { lageVon } from '../src/welt/stadt.js';
import { schickeArmee, feldzugInfo, zugewandteSeite, seitenInfo, vorschauAngriff } from '../src/welt/welt.js';
import {
  leererPlan, startPlan, setzeAnzahl, frei, nochMoeglich, zugeteilt, passePlanAn, vorschlag, planGruende, merkePlan, gemerkterPlan
} from '../src/ui/planer.js';

const T = TAKTE_PRO_TAG;

function dorf(trupps = { wache: 8, bogenschuetze: 6, legionaer: 4, rammbock: 1 }) {
  const z = neuerZustand();
  z.welt.saat = 1;
  z.forum.stufe = 5;
  z.zeit.takt = 25 * T + 300;
  z.welt.tag = 25;
  z.welt.erster.stand = 'vorbei';
  Object.assign(z.lager, { brot: 300 });
  for (const id in trupps) for (let i = 0; i < trupps[id] * leuteJe(id); i++) { const e = erzeugeEinwohner(z, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = id; }
  return z;
}

/* nie mehr verteilt, als da ist */
function pruefeKeinUeberbuchen(plan, da) {
  for (const id of EINHEITEN_IDS) assert.ok(zugeteilt(plan, id) <= (da[id] || 0), id + ': ' + zugeteilt(plan, id) + ' > ' + (da[id] || 0));
}

const plan2 = p => ({ gruppen: JSON.parse(JSON.stringify(p.gruppen)) });

test('Verteilen: was eine Gruppe nimmt, fehlt den anderen – nie mehr, als da ist', () => {
  const z = dorf();
  const da = soldaten(z);
  const plan = leererPlan('etrusker');
  assert.equal(setzeAnzahl(plan, 'haupt', 'wache', 99, da), 8);
  assert.equal(frei(plan, da, 'wache'), 0);
  assert.equal(setzeAnzahl(plan, 'vorhut', 'wache', 3, da), 0, 'Hauptheer hat schon alle Wachen');
  assert.equal(setzeAnzahl(plan, 'haupt', 'wache', 5, da), 5);
  assert.equal(setzeAnzahl(plan, 'vorhut', 'wache', 10, da), 3);
  assert.equal(setzeAnzahl(plan, 'reserve', 'wache', 1, da), 0);
  assert.equal(setzeAnzahl(plan, 'reserve', 'legionaer', -4, da), 0);
  assert.equal(setzeAnzahl(plan, 'reserve', 'unsinn', 4, da), 0);
  /* viele zufällige Schritte: nie überbucht */
  let s = 7;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 2000; i++) {
    const g = GRUPPEN[Math.floor(r() * 3)], id = EINHEITEN_IDS[Math.floor(r() * EINHEITEN_IDS.length)];
    setzeAnzahl(plan, g, id, (plan.gruppen[g].trupps[id] || 0) + Math.floor(r() * 7) - 3, da);
    pruefeKeinUeberbuchen(plan, da);
  }
});

test('Vorhut und Reserve leihen beim Hauptheer und geben dorthin zurück (so arbeitet der Planer)', () => {
  const z = dorf();
  const da = soldaten(z);
  const plan = startPlan(z, 'etrusker');                    // alles im Hauptheer
  const mit = { ausHauptheer: true };
  assert.equal(nochMoeglich(plan, da, 'vorhut', 'wache'), 8);
  assert.equal(setzeAnzahl(plan, 'vorhut', 'wache', 5, da, mit), 5);
  assert.equal(plan.gruppen.haupt.trupps.wache, 3);
  assert.equal(setzeAnzahl(plan, 'reserve', 'wache', 9, da, mit), 3);
  assert.equal(plan.gruppen.haupt.trupps.wache, undefined);
  assert.equal(setzeAnzahl(plan, 'vorhut', 'wache', 1, da, mit), 1);
  assert.equal(plan.gruppen.haupt.trupps.wache, 4, 'zurück ins Hauptheer, nicht ins Dorf');
  /* das Hauptheer selbst gibt ins Dorf ab */
  assert.equal(setzeAnzahl(plan, 'haupt', 'wache', 0, da, mit), 0);
  assert.equal(frei(plan, da, 'wache'), 4);
  pruefeKeinUeberbuchen(plan, da);
  let s = 3;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = 0; i < 2000; i++) {
    const g = GRUPPEN[Math.floor(r() * 3)], id = EINHEITEN_IDS[Math.floor(r() * EINHEITEN_IDS.length)];
    setzeAnzahl(plan, g, id, (plan.gruppen[g].trupps[id] || 0) + Math.floor(r() * 9) - 4, da, mit);
    pruefeKeinUeberbuchen(plan, da);
  }
});

test('Weniger Soldaten als im Plan: zuerst fehlt es der Reserve, dann der Vorhut, zuletzt dem Hauptheer', () => {
  const plan = leererPlan('etrusker');
  plan.gruppen.haupt.trupps = { wache: 4 };
  plan.gruppen.vorhut.trupps = { wache: 3 };
  plan.gruppen.reserve.trupps = { wache: 2 };
  passePlanAn(plan, { wache: 6 });
  assert.deepEqual([plan.gruppen.haupt.trupps.wache, plan.gruppen.vorhut.trupps.wache || 0, plan.gruppen.reserve.trupps.wache || 0], [4, 2, 0]);
  passePlanAn(plan, { wache: 3 });
  assert.deepEqual([plan.gruppen.haupt.trupps.wache, plan.gruppen.vorhut.trupps.wache || 0], [3, 0]);
  /* neue Soldaten kommen nur auf Wunsch ins Hauptheer */
  passePlanAn(plan, { wache: 5, bogenschuetze: 2 });
  assert.equal(plan.gruppen.haupt.trupps.wache, 3);
  passePlanAn(plan, { wache: 5, bogenschuetze: 2 }, { neueInsHauptheer: true });
  assert.deepEqual(plan.gruppen.haupt.trupps, { wache: 5, bogenschuetze: 2 });
});

test('Ohne gemerkten Plan (alter Spielstand): alles im Hauptheer an der Seite zum Dorf, Vorhut und Reserve leer', () => {
  const z = dorf();
  delete z.ui;
  const z2 = migriere(JSON.parse(JSON.stringify(z)));
  assert.ok(z2, 'alter Spielstand lädt');
  assert.equal(gemerkterPlan(z2, 'etrusker'), null);
  const plan = startPlan(z2, 'etrusker');
  assert.deepEqual(plan.gruppen.haupt.trupps, { wache: 8, bogenschuetze: 6, legionaer: 4, rammbock: 1 });
  assert.equal(plan.gruppen.haupt.seite, zugewandteSeite('etrusker'));
  assert.equal(soldatenIn(plan.gruppen.vorhut.trupps) + soldatenIn(plan.gruppen.reserve.trupps), 0);
  /* so losgeschickt ist es der einfache Angriff */
  const r = schickeArmee(z2, { ziel: 'etrusker', gruppen: plan2(plan).gruppen });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(Object.keys(feldzugInfo(z2).gruppen), ['haupt']);
});

test('Plan wird je Volk gemerkt, übersteht Speichern und Laden und wird an die Truppen angepasst', () => {
  const z = dorf();
  const plan = leererPlan('etrusker');
  plan.gruppen.vorhut = { trupps: { wache: 6 }, formation: 'keil', seite: 'n' };
  plan.gruppen.haupt = { trupps: { legionaer: 4, rammbock: 1 }, formation: 'keil', seite: 's' };
  plan.gruppen.reserve = { trupps: { bogenschuetze: 6 }, formation: 'linie', seite: 's' };
  merkePlan(z, 'etrusker', plan);
  plan.gruppen.vorhut.trupps.wache = 1;                     // gemerkt ist eine Kopie
  const z2 = migriere(JSON.parse(JSON.stringify(z)));
  const g = gemerkterPlan(z2, 'etrusker');
  assert.deepEqual(g.gruppen.vorhut, { trupps: { wache: 6 }, formation: 'keil', seite: 'n' });
  assert.equal(gemerkterPlan(z2, 'roemer'), null);
  /* zwei Wachen mehr (dazu die zwei, die keine Gruppe hatte): kommen ins Hauptheer; der Rest bleibt wie geplant */
  for (let i = 0; i < 2; i++) { const e = erzeugeEinwohner(z2, 26 * 32, 30 * 32); e.rolle = 'soldat'; e.einheit = 'wache'; }
  const s = startPlan(z2, 'etrusker');
  assert.deepEqual(s.gruppen.haupt.trupps, { legionaer: 4, rammbock: 1, wache: 4 });
  assert.equal(s.gruppen.vorhut.seite, 'n');
  pruefeKeinUeberbuchen(s, soldaten(z2));
  /* kaputte Einträge stören nicht */
  z2.ui.plaene.etrusker = { gruppen: { vorhut: { trupps: { wache: 'viele', drache: 3 }, formation: 'quadrat', seite: 'x' }, haupt: 7 } };
  const k = gemerkterPlan(z2, 'etrusker');
  assert.deepEqual(k.gruppen.vorhut, { trupps: {}, formation: 'linie', seite: zugewandteSeite('etrusker') });
  z2.ui = 'kaputt';
  assert.equal(gemerkterPlan(z2, 'etrusker'), null);
});

test('Vorschlag: gültiger Plan, nichts überbucht, losschickbar – mit und ohne Späher', () => {
  for (const trupps of [{ wache: 8, bogenschuetze: 6, legionaer: 4, rammbock: 1 }, { wache: 2 }, { wache: 1 }, { legionaer: 12, reiter: 4 }, { bogenschuetze: 5, katapult: 2 }]) {
    for (const erkundet of [false, true]) {
      const z = dorf(trupps);
      if (erkundet) z.welt.voelker.etrusker.erkundetBis = z.zeit.takt + 3 * T;
      const plan = vorschlag(z, 'etrusker');
      pruefeKeinUeberbuchen(plan, soldaten(z));
      const alle = GRUPPEN.reduce((n, g) => n + soldatenIn(plan.gruppen[g].trupps), 0);
      assert.equal(alle, soldatenIn(soldaten(z)), 'alle Soldaten sind verteilt ' + JSON.stringify(trupps));
      const r = schickeArmee(z, { ziel: 'etrusker', gruppen: plan2(plan).gruppen });
      assert.equal(r.ok, true, JSON.stringify([trupps, r]));
    }
  }
});

/* Sucht eine Saat, bei der die Römer ihre Wachen so aufstellen. */
function mitLage(z, lage) {
  for (let s = 1; s < 200; s++) { z.welt.stadtSaat = s; if (lageVon(s, 'roemer', z.welt.voelker.roemer.seiten) === lage) return; }
  assert.fail(lage);
}

test('Vorschlag nutzt, was der Spieler weiß: Er richtet sich nach der Aufstellung der Wachen, nie an die starke Seite', () => {
  for (const lage of ['verteilt', 'bewacht', 'leibwache']) {
    const z = dorf({ wache: 10, bogenschuetze: 8, speertraeger: 6 });
    mitLage(z, lage);
    z.welt.voelker.roemer.erkundetBis = z.zeit.takt + 3 * T;
    const s = seitenInfo(z, 'roemer'), p = vorschlag(z, 'roemer'), g = p.gruppen, n = k => soldatenIn(g[k].trupps);
    pruefeKeinUeberbuchen(p, soldaten(z));
    assert.equal(n('vorhut') + n('haupt') + n('reserve'), 24, lage + ': alle sind verteilt');
    for (const k of GRUPPEN) if (n(k)) assert.ok(s[g[k].seite] <= 1, lage + ': ' + k);
    const vor = vorschauAngriff(z, 'roemer', { gruppen: g }), einfach = vorschauAngriff(z, 'roemer', { gruppen: startPlan(z, 'roemer').gruppen });
    assert.equal(vor.lage, lage);
    assert.ok(vor.eigene > einfach.eigene, lage + ': ' + vor.eigene + ' > ' + einfach.eigene);
    const gruende = planGruende(z, 'roemer', p);
    assert.equal(gruende[0].art, 'gut', JSON.stringify(gruende));
    if (lage === 'verteilt') { assert.equal(s[g.haupt.seite], 0.8); assert.equal(n('vorhut'), 0); }
    if (lage === 'bewacht') { assert.equal(vor.lagePlan, 'front'); assert.ok(s[g.haupt.seite] === 1 && s[g.vorhut.seite] === 1 && g.haupt.seite !== g.vorhut.seite && n('reserve') === 0); }
    if (lage === 'leibwache') { assert.equal(vor.lagePlan, 'ruecken'); assert.ok(g.reserve.seite !== g.haupt.seite && n('reserve') === 12); }
    if (lage !== 'verteilt') assert.equal(planGruende(z, 'roemer', startPlan(z, 'roemer'))[0].art, 'tipp', 'sonst steht der Rat ganz oben');
  }
});

test('Vorschlag ohne Späher und mit Späher bei gleich verteilten Wachen', () => {
  const z = dorf({ wache: 10, bogenschuetze: 8, speertraeger: 6 });
  mitLage(z, 'verteilt');
  const unerkundet = vorschlag(z, 'roemer');
  assert.equal(unerkundet.gruppen.haupt.seite, zugewandteSeite('roemer'), 'ohne Späher: die bekannte Seite zum Dorf');
  z.welt.voelker.roemer.erkundetBis = z.zeit.takt + 3 * T;
  const s = seitenInfo(z, 'roemer');
  const schwach = Object.keys(s).find(k => s[k] < 1), stark = Object.keys(s).find(k => s[k] > 1);
  const p = vorschlag(z, 'roemer');
  assert.equal(p.gruppen.haupt.seite, schwach);
  for (const g of GRUPPEN) if (soldatenIn(p.gruppen[g].trupps)) assert.notEqual(p.gruppen[g].seite, stark, g);
  /* die Vorschau ist besser als „alles im Hauptheer an der Seite zum Dorf“ */
  const vor = vorschauAngriff(z, 'roemer', { gruppen: p.gruppen });
  const einfach = vorschauAngriff(z, 'roemer', { gruppen: startPlan(z, 'roemer').gruppen });
  assert.ok(vor.eigene > einfach.eigene, vor.eigene + ' > ' + einfach.eigene);
});

test('Gründe: höchstens vier, das Wichtigste zuerst; Späher-Tipp ohne Erkundung, zwei Fronten und aufgerieben', () => {
  const z = dorf({ wache: 10, bogenschuetze: 8 });
  const plan = startPlan(z, 'roemer');
  let g = planGruende(z, 'roemer', plan);
  assert.ok(g.length >= 1 && g.length <= 4);
  assert.ok(g.some(x => x.text.includes('Späher')), JSON.stringify(g));
  /* zwei Fronten */
  setzeAnzahl(plan, 'haupt', 'wache', 0, soldaten(z));
  setzeAnzahl(plan, 'vorhut', 'wache', 10, soldaten(z));
  plan.gruppen.vorhut.seite = ['n', 'o', 's', 'w'].find(s => s !== plan.gruppen.haupt.seite);
  g = planGruende(z, 'roemer', plan);
  assert.ok(g.some(x => x.art === 'gut' && x.text.includes('Zwei Fronten')), JSON.stringify(g));
  /* Vorhut zu klein: steht ganz oben */
  setzeAnzahl(plan, 'vorhut', 'wache', 2, soldaten(z));
  g = planGruende(z, 'roemer', plan);
  assert.equal(g[0].art, 'warn');
  assert.ok(g[0].text.includes('Vorhut') && g[0].text.includes('aufgerieben'), JSON.stringify(g));
  assert.ok(WELT.gruppen.frontMindestLeute > 2);
});
