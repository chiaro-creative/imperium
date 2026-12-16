/* Angriffsplaner (KONZEPT 13.4): ein eigener Schirm über der Weltkarte, auf dem man einen Angriff vorbereitet.

     links   Lagebild der Siedlung von oben (grafik/planbild.js) mit ihren vier Seiten – eine Seite antippen schickt
             die gewählte Gruppe dorthin. Darunter der Späher.
     Mitte   drei Gruppen als Reiter (Vorhut, Hauptheer, Reserve); für die gewählte: Truppen mit − / + / alle·keine
             (langes Drücken zählt schnell) und die fünf Formationen als Bild mit einem Halbsatz.
     rechts  was der Plan bringt: Aussichten, eigene Stärke gegen die Spanne des Gegners, die wichtigsten Gründe.
     unten   „Vorschlag“ (verteilt nach einer einfachen Regel), Absage in einem Satz, „Losmarschieren“.

   Der letzte Plan je Volk bleibt im Spielstand unter z.ui.plaene[volk] (alte Spielstände haben ihn nicht – dann
   beginnt der Planer mit „alles im Hauptheer“). Die Rechnung kommt aus welt/welt.js (vorschauAngriff, schickeArmee);
   hier wird nur verteilt, erklärt und gezeichnet.

   Für die Tafel des Volks (ui/weltschirm.js): oeffnePlaner(volk, { nachLos }), spaeherTeil(z, v), spaeherSig(z, v).
   Reine Planer-Logik ohne Browser (für Tests): leererPlan, startPlan, setzeAnzahl, frei, nochMoeglich, passePlanAn, vorschlag,
   planGruende, merkePlan, gemerkterPlan. */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { volkDef } from '../daten/voelker.js';
import { FORMATION_IDS, FORMATIONEN, WELT } from '../daten/welt.js';
import { EINHEITEN, EINHEITEN_IDS, leuteJe } from '../daten/einheiten.js';
import { soldatenIn, leuteIn, armeeWert, reserveAus, reserveVorschlag, formationsBonus, GRUPPEN, SEITEN } from '../welt/kampf.js';
import { soldaten } from '../dorf/militaer.js';
import {
  vorschauAngriff, schickeArmee, kannSpaehen, schickeSpaeher, spaeherInfo, seitenInfo, zugewandteSeite, weltInfo, stadtInfo
} from '../welt/welt.js';
import { wegInDieStadt } from '../welt/stadt.js';
import { textWelt } from '../welt/texte-welt.js';
import { formationsBild } from '../grafik/kampfszene.js';
import { oeffneStadtansicht, schliesseStadtansicht, stadtansichtOffen } from './stadtansicht.js';
import { zeichnePlanbild, seiteBei, GRUPPEN_FARBEN } from '../grafik/planbild.js';
import { el, knopf, setzeText, setzeKlasse, setzeVerborgen } from './dom.js';
import { warenText, uhrText } from './format.js';
import { melde } from './meldungen.js';
import { tageText, wegText } from './handel.js';
import { rangVon } from '../dorf/veteranen.js';
import { text } from '../texte.js';

const T = textWelt;
const kopie = x => JSON.parse(JSON.stringify(x));
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
const prozent = x => Math.round(Math.abs(x) * 100);

/* ================================================================== Planer-Logik (ohne Browser) */

/** Ein leerer Plan: alle drei Gruppen ohne Truppen, Linie, an der Seite zum Dorf. */
export function leererPlan(volk) {
  const seite = zugewandteSeite(volk);
  const g = {};
  for (const n of GRUPPEN) g[n] = { trupps: {}, formation: 'linie', seite };
  return { gruppen: g };
}

/** Wie viele Einheiten dieser Art stecken schon in den Gruppen (ohne die Gruppe ohne)? */
export function zugeteilt(plan, id, ohne = null) {
  let n = 0;
  for (const g of GRUPPEN) if (g !== ohne) n += plan.gruppen[g].trupps[id] || 0;
  return n;
}

/** Wie viele dieser Einheit sind noch frei (in keiner Gruppe)? da = soldaten(z) */
export function frei(plan, da, id) { return Math.max(0, (da[id] || 0) - zugeteilt(plan, id)); }

/** Setzt die Zahl einer Einheit in einer Gruppe – nie mehr, als nach den anderen Gruppen noch da ist.
    Mit ausHauptheer (so arbeitet der Planer) leihen Vorhut und Reserve beim Hauptheer und geben dorthin zurück.
    → die Zahl, die jetzt gilt */
export function setzeAnzahl(plan, gruppe, id, zahl, da, { ausHauptheer = false } = {}) {
  const g = plan.gruppen[gruppe];
  if (!g || !EINHEITEN[id]) return 0;
  const h = plan.gruppen.haupt;
  const leihen = ausHauptheer && gruppe !== 'haupt';
  const max = Math.max(0, (da[id] || 0) - zugeteilt(plan, id, gruppe) + (leihen ? h.trupps[id] || 0 : 0));
  const n = Math.max(0, Math.min(max, Math.floor(Number(zahl) || 0)));
  /* Vorhut und Reserve leihen beim Hauptheer (es hält zu Beginn alle Soldaten): Reicht das Freie nicht, gibt das
     Hauptheer ab; was sie wieder hergeben, geht ins Hauptheer zurück. */
  const vorher = g.trupps[id] || 0;
  const fehlt = n - vorher - frei(plan, da, id);
  if (leihen && fehlt > 0) { h.trupps[id] -= fehlt; if (!h.trupps[id]) delete h.trupps[id]; }
  if (leihen && n < vorher) h.trupps[id] = (h.trupps[id] || 0) + vorher - n;
  if (n > 0) g.trupps[id] = n; else delete g.trupps[id];
  return n;
}

/** Wie viele dieser Einheit kann die Gruppe noch dazunehmen (frei, für Vorhut und Reserve auch aus dem Hauptheer)? */
export function nochMoeglich(plan, da, gruppe, id) {
  return frei(plan, da, id) + (gruppe !== 'haupt' ? plan.gruppen.haupt.trupps[id] || 0 : 0);
}

/** Bringt einen Plan mit den Truppen in Einklang, die gerade da sind: Was fehlt, geht zuerst der Reserve ab, dann
    der Vorhut, dann dem Hauptheer. Mit neueInsHauptheer kommen Soldaten, die keine Gruppe hat, ins Hauptheer. */
export function passePlanAn(plan, da, { neueInsHauptheer = false } = {}) {
  for (const id of EINHEITEN_IDS) {
    let zuViel = zugeteilt(plan, id) - (da[id] || 0);
    for (const n of ['reserve', 'vorhut', 'haupt']) {
      if (zuViel <= 0) break;
      const t = plan.gruppen[n].trupps, weg = Math.min(zuViel, t[id] || 0);
      if (weg) { t[id] -= weg; zuViel -= weg; if (!t[id]) delete t[id]; }
    }
    if (neueInsHauptheer) {
      const rest = (da[id] || 0) - zugeteilt(plan, id);
      if (rest > 0) plan.gruppen.haupt.trupps[id] = (plan.gruppen.haupt.trupps[id] || 0) + rest;
    }
  }
  return plan;
}

/* Prüft einen gespeicherten Plan und füllt Lücken (kaputte Teile werden zur Vorgabe). */
function sauberPlan(roh, volk) {
  const plan = leererPlan(volk);
  if (!obj(roh) || !obj(roh.gruppen)) return null;
  for (const n of GRUPPEN) {
    const g = roh.gruppen[n];
    if (!obj(g)) continue;
    if (FORMATIONEN[g.formation]) plan.gruppen[n].formation = g.formation;
    if (SEITEN.includes(g.seite)) plan.gruppen[n].seite = g.seite;
    if (obj(g.trupps)) for (const id in g.trupps) {
      const k = Math.floor(Number(g.trupps[id]));
      if (EINHEITEN[id] && k > 0) plan.gruppen[n].trupps[id] = k;
    }
  }
  return plan;
}

/** Merkt sich den Plan für dieses Volk im Spielstand (z.ui.plaene). */
export function merkePlan(z, volk, plan) {
  if (!obj(z.ui)) z.ui = {};
  if (!obj(z.ui.plaene)) z.ui.plaene = {};
  z.ui.plaene[volk] = kopie({ gruppen: plan.gruppen });
}

/** Der gemerkte Plan für dieses Volk (geprüft) oder null. */
export function gemerkterPlan(z, volk) {
  const roh = obj(z?.ui) && obj(z.ui.plaene) ? z.ui.plaene[volk] : null;
  return roh ? sauberPlan(roh, volk) : null;
}

/** Womit der Planer beginnt: der gemerkte Plan (an die Truppen angepasst, neue Soldaten ins Hauptheer) oder alles
    im Hauptheer an der Seite zum Dorf. */
export function startPlan(z, volk) {
  const da = soldaten(z);
  const gemerkt = gemerkterPlan(z, volk);
  if (gemerkt) return passePlanAn(gemerkt, da, { neueInsHauptheer: true });
  const plan = leererPlan(volk);
  for (const id of EINHEITEN_IDS) if (da[id] > 0) plan.gruppen.haupt.trupps[id] = da[id];
  return plan;
}

/* Die Formation, die für diese Truppen gegen diese Merkmale am meisten bringt (bei Gleichstand die erste: Linie). */
function besteFormation(trupps, merkmale) {
  let beste = 'linie', wert = -1;
  for (const f of FORMATION_IDS) {
    const w = armeeWert(trupps, { merkmale, formation: f }).wert;
    if (w > wert + 1e-9) { wert = w; beste = f; }
  }
  return beste;
}

const BELAGERUNG = id => !!EINHEITEN[id]?.mauerBrecher || id === 'katapult';

/** Vorschlag nach dem, was der Spieler weiß – eine einfache Regel, die man erklären kann:
      1. Ein Drittel der Feldtruppen bleibt als Reserve zurück (wie beim schnellen Angriff), Belagerungsgerät nie.
      2. Das Hauptheer greift an der schwächsten bekannten Seite an (unerkundet: an der Seite zum Dorf).
      3. Reicht es für zwei Fronten (beide mindestens 5 Mann), nimmt die Vorhut die billigsten Truppen (etwa 40 %)
         und greift an einer anderen, nicht starken Seite an – aber nur, wenn das laut Vorschau mehr bringt.
      4. Jede Gruppe bekommt die Formation, die mit ihren Truppen gegen dieses Volk am meisten bringt.
      5. Kennt der Späher die Aufstellung der Wachen (WELT.gruppen.lagen), richtet sich der Plan danach: überall gleich →
         alles auf die schwache Seite; schwache Seite bewacht → ohne Reserve an zwei normalen Seiten; große Leibwache →
         die halbe Armee als Reserve an einer anderen Seite.
    → Plan wie leererPlan, nie mehr verteilt, als da ist */
/* „zu den Etruskern“, „zu den Griechen“ */
const dativ = n => { n = String(n); return n.endsWith('n') ? n : n + 'n'; };

export function vorschlag(z, volk) {
  const lage = vorschauAngriff(z, volk, {}).lage;
  if (lage === 'bewacht') return besser(z, volk, planFuer(z, volk, { front: true }), planFuer(z, volk, { einzeln: true }));
  if (lage === 'leibwache') return besser(z, volk, planFuer(z, volk, { ruecken: true }), planFuer(z, volk, { einzeln: true }));
  return planFuer(z, volk, { einzeln: lage === 'verteilt' });
}

const besser = (z, volk, a, b) => ((vorschauAngriff(z, volk, { gruppen: b.gruppen }).eigene || 0) > (vorschauAngriff(z, volk, { gruppen: a.gruppen }).eigene || 0) ? b : a);

/* Ein Plan nach den Regeln oben. front: beide Gruppen meiden die schwache Seite, keine Reserve; ruecken: halbe Armee als
   Reserve an einer anderen Seite; einzeln: keine Vorhut. */
function planFuer(z, volk, { front = false, ruecken = false, einzeln = false } = {}) {
  const da = soldaten(z), def = volkDef(volk);
  const merkmale = def?.merkmale || [];
  const zu = zugewandteSeite(volk);
  const seiten = seitenInfo(z, volk);
  const bekannt = SEITEN.every(s => typeof seiten[s] === 'number');
  let hauptSeite = zu;
  if (front) hauptSeite = [zu, ...SEITEN].find(s => seiten[s] === 1);
  else if (bekannt) hauptSeite = SEITEN.reduce((a, s) => (seiten[s] < seiten[a] - 1e-9 ? s : a), zu);
  const reihe = [zu, ...SEITEN.filter(s => s !== zu)];
  const vorhutSeite = reihe.find(s => s !== hauptSeite && (front || ruecken ? seiten[s] === 1 : !bekannt || seiten[s] <= 1)) || reihe.find(s => s !== hauptSeite);

  /* 1. Reserve aus den Feldtruppen */
  const alle = {}, feld = {};
  for (const id of EINHEITEN_IDS) if (da[id] > 0) { alle[id] = da[id]; if (!BELAGERUNG(id)) feld[id] = da[id]; }
  const resZahl = front ? 0 : Math.min(Math.max(0, soldatenIn(feld) - 1), ruecken ? Math.floor(soldatenIn(alle) / 2) : reserveVorschlag(alle));
  const reserve = reserveAus(feld, resZahl);
  const vorne = {};
  for (const id in alle) { const n = alle[id] - (reserve[id] || 0); if (n > 0) vorne[id] = n; }

  const baue = vorhut => {
    const plan = leererPlan(volk);
    const haupt = {};
    for (const id in vorne) { const n = vorne[id] - (vorhut[id] || 0); if (n > 0) haupt[id] = n; }
    plan.gruppen.haupt = { trupps: haupt, formation: besteFormation(haupt, merkmale), seite: hauptSeite };
    plan.gruppen.vorhut = { trupps: { ...vorhut }, formation: soldatenIn(vorhut) ? besteFormation(vorhut, merkmale) : 'linie', seite: soldatenIn(vorhut) ? vorhutSeite : hauptSeite };
    plan.gruppen.reserve = { trupps: { ...reserve }, formation: soldatenIn(reserve) ? besteFormation(reserve, merkmale) : 'linie', seite: ruecken ? vorhutSeite : hauptSeite };
    return plan;
  };
  const einfach = baue({});
  if (einzeln || ruecken) return einfach;

  /* 3. Vorhut aus den billigsten Truppen (kleinster Angriffswert zuerst) */
  const mindest = WELT.gruppen.frontMindestLeute;
  const leuteVorne = leuteIn(vorne);
  if (leuteVorne < 2 * mindest) return einfach;
  const ziel = Math.max(mindest, Math.round(leuteVorne * 0.4));
  const billig = Object.keys(vorne).filter(id => !BELAGERUNG(id)).sort((a, b) => EINHEITEN[a].angriff - EINHEITEN[b].angriff || EINHEITEN_IDS.indexOf(a) - EINHEITEN_IDS.indexOf(b));
  const vorhut = {};
  let vl = 0;
  for (const id of billig) {
    while (vl < ziel && (vorhut[id] || 0) < vorne[id]) {
      const je = leuteJe(id);
      if (leuteVorne - vl - je < mindest) break;
      vorhut[id] = (vorhut[id] || 0) + 1; vl += je;
    }
    if (vl >= ziel) break;
  }
  if (vl < mindest) return einfach;
  const geteilt = baue(vorhut);
  const a = vorschauAngriff(z, volk, { gruppen: einfach.gruppen }), b = vorschauAngriff(z, volk, { gruppen: geteilt.gruppen });
  return front || (b.eigene || 0) > (a.eigene || 0) ? geteilt : einfach;
}

/** Die Gründe, die gerade wirken oder fehlen, das Wichtigste zuerst (höchstens vier).
    → [ { art: 'gut' | 'warn' | 'tipp', text } ] */
export function planGruende(z, volk, plan, vorschau = vorschauAngriff(z, volk, { gruppen: plan.gruppen })) {
  const G = WELT.gruppen, def = volkDef(volk), merkmale = def?.merkmale || [];
  const liste = [];
  const dazu = (gewicht, art, schluessel, werte = {}) => liste.push({ gewicht, art, text: T(schluessel, werte) });
  const vg = vorschau.gruppen || {};
  const v = vg.vorhut, h = vg.haupt;
  const erkundet = !!vorschau.erkundet;
  const seiten = vorschau.seiten || {};

  for (const n of ['vorhut', 'haupt']) {
    if (vg[n]?.front === 'aufgerieben') dazu(100, 'warn', 'planer.grund.aufgerieben', { gruppe: T('gruppe.' + n) });
  }
  if (vorschau.proviant && vorschau.proviant.faktor < 1) dazu(90, 'warn', 'planer.grund.proviant');
  if (erkundet) {
    for (const n of ['haupt', 'vorhut']) {
      const g = vg[n];
      if (g && g.seitenFaktor > 1) { dazu(85, 'warn', 'planer.grund.stark', { zahl: prozent(G.seiteStark - 1) }); break; }
    }
    const schwach = SEITEN.find(s => seiten[s] < 1);
    const benutzt = ['haupt', 'vorhut'].some(n => vg[n] && vg[n].seite === schwach);
    /* Wo stehen die Wachen? Der wichtigste Satz nach einem Späher: Er sagt, welcher Plan hier passt. */
    const L = G.lagen[vorschau.lage] || {}, heer = (v?.leute || 0) + (h?.leute || 0) + (vg.reserve?.leute || 0), zweiMoeglich = !heer || heer >= 2 * G.frontMindestLeute;
    if (vorschau.lagePlan === 'front') dazu(95, 'gut', 'planer.lage.bewacht-gut', { zahl: prozent(L.front) });
    else if (vorschau.lagePlan === 'ruecken') dazu(95, 'gut', 'planer.lage.leibwache-gut', { zahl: prozent(L.ruecken) });
    else if (vorschau.lage === 'bewacht') dazu(95, 'tipp', zweiMoeglich ? 'planer.lage.bewacht' : 'planer.lage.bewacht-klein');
    else if (vorschau.lage === 'leibwache') dazu(95, 'tipp', 'planer.lage.leibwache');
    else if (vorschau.lage === 'verteilt') dazu(v && h && v.seite !== h.seite ? 95 : 54, v && h && v.seite !== h.seite ? 'tipp' : 'gut', 'planer.lage.verteilt');
    if (vorschau.lage === 'bewacht') { /* die schwache Seite ist hier keine Hilfe */ }
    else if (benutzt) dazu(58, 'gut', 'planer.grund.schwach', { zahl: prozent(1 - G.seiteSchwach) });
    else if (schwach) dazu(66, 'tipp', 'planer.grund.schwach-frei', { seite: T('seite.' + schwach), zahl: prozent(1 - G.seiteSchwach) });
  } else {
    const unterwegs = spaeherInfo(z).some(s => s.volk === volk);
    dazu(80, 'tipp', unterwegs ? 'planer.grund.unbekannt-bald' : 'planer.grund.unbekannt');
  }
  if (vorschau.zweiFronten && erkundet) { /* steht schon oben bei den Wachen */ }
  else if (vorschau.zweiFronten) dazu(60, 'gut', 'planer.grund.zwei-fronten', { zahl: prozent(G.zweiFronten) });
  else if (v && h && v.seite === h.seite) dazu(30, 'tipp', 'planer.grund.gleiche-seite');
  /* Nach einem Späher sagt der Satz zu den Wachen, ob zwei Fronten lohnen. Ohne Späher Tipp „zwei Fronten“ nur, wenn die Vorhut dabei nicht den Rammbock verliert (er öffnet nur das Tor seiner Gruppe) */
  else if (!erkundet && !v && h && !vg.reserve?.leute && h.leute >= 2 * G.frontMindestLeute && !(merkmale.includes('mauern') && h.mauerAuf > 0)) dazu(45, 'tipp', 'planer.grund.zwei-fronten-frei', { zahl: prozent(G.zweiFronten) });
  if (merkmale.includes('mauern')) {
    const auf = Math.max(v?.mauerAuf || 0, h?.mauerAuf || 0);
    if (auf >= 0.999) dazu(55, 'gut', 'planer.grund.rammbock');
    else if (auf > 0) dazu(55, 'gut', 'planer.grund.rammbock-teil');
    else if (h && h.formation !== 'keil') dazu(40, 'tipp', 'planer.grund.mauer');
  }
  /* Formationen von Hauptheer und Vorhut */
  const formGesehen = new Set();
  for (const n of ['haupt', 'vorhut']) {
    const g = vg[n];
    if (!g || formGesehen.has(g.formation)) continue;
    formGesehen.add(g.formation);
    if (g.formation === 'zange' && g.soldaten < WELT.feldzug.zangeMindestSoldaten) { dazu(72, 'warn', 'planer.grund.zange-klein'); continue; }
    const b = formationsBonus(g.formation, merkmale, g.soldaten);
    const werte = { formation: T('formation.' + g.formation), volk: def?.name || volk };
    if (b > 0.001) dazu(50, 'gut', 'planer.grund.form-gut', werte);
    else if (b < -0.001) dazu(70, 'warn', 'planer.grund.form-schlecht', werte);
  }
  liste.sort((a, b) => b.gewicht - a.gewicht);
  return liste.slice(0, 4).map(({ art, text }) => ({ art, text }));
}

/** Veteranen (KONZEPT 14.5) für Tafel und Planer: Wie viele der Leute, die mit diesen Truppen losmarschieren würden,
    haben einen Rang (erfahren oder Veteran)? Dieselbe Wahl wie welt/welt.js holeSoldaten und
    dorf/veteranen.js erfahrungFuerTrupps (die zuletzt Gekommenen zuerst) – so passt die Zahl zur Stärke in der Vorschau.
    → { einheit: Zahl der Leute mit Rang } (nur Einheiten mit mindestens einem) */
export function erfahreneJe(z, trupps) {
  const aus = {};
  const leute = z && Array.isArray(z.einwohner) ? z.einwohner : [];
  for (const id in trupps || {}) {
    const soll = Math.max(0, Math.floor(trupps[id] || 0)) * leuteJe(id);
    let n = 0, rang = 0;
    for (let i = leute.length - 1; i >= 0 && n < soll; i--) {
      const e = leute[i];
      if (!e || e.rolle !== 'soldat' || e.einheit !== id || e.fort) continue;
      n++;
      if (rangVon(e)) rang++;
    }
    if (rang) aus[id] = rang;
  }
  return aus;
}

/** Kurzes Wort dazu: „davon 3 erfahren“ (bei Rammbock und Katapult: „2 der Mannschaft erfahren“), sonst ''. */
export function erfahrenText(id, zahl) {
  if (!(zahl > 0)) return '';
  return leuteJe(id) > 1 ? text('veteranen.mannschaft-erfahren', { zahl }) : text('veteranen.davon-nur-erfahren', { zahl });
}

/** Wie steht es mit dem Späher zu diesem Volk?
    → { art: 'unterwegs' | 'erkundet' | 'bereit' | 'nein' | null, text, preis?, grund? } (null = nichts zeigen) */
export function spaeherLage(z, volk) {
  const unterwegs = spaeherInfo(z).find(s => s.volk === volk);
  if (unterwegs) return { art: 'unterwegs', text: T('planer.spaeher.unterwegs', { zeit: uhrText(unterwegs.restTakte) }) };
  const v = weltInfo(z).voelker.find(x => x.id === volk);
  if (!v || !v.bekannt) return { art: null, text: '' };
  if (v.erkundet) {
    const rest = Math.max(0, v.erkundetBis - z.zeit.takt);
    const tage = Math.ceil(rest / TAKTE_PRO_TAG);
    return { art: 'erkundet', text: rest < TAKTE_PRO_TAG ? T('planer.spaeher.erkundet-kurz', { zeit: uhrText(rest) }) : T('planer.spaeher.erkundet', { tage: tageText(tage) }) };
  }
  const p = kannSpaehen(z, volk);
  if (p.ok) return { art: 'bereit', text: T('planer.spaeher.knopf'), preis: T('planer.spaeher.preis', { brot: p.brot, dauer: tageText(Math.round(p.rueckkehrTakte / TAKTE_PRO_TAG * 2) / 2) }) };
  if (p.grund === 'nicht-angreifbar' || p.grund === 'unbekannt' || p.grund === 'forum-stufe' || p.grund === 'zugefroren') return { art: null, text: '' };   // steht schon auf der Tafel

  const text = p.grund === 'zu-teuer' ? T('grund.zu-teuer', { fehlt: warenText(p.fehlt || {}) })
    : p.grund === 'keine-einwohner' ? T('planer.spaeher.keine-einwohner') : T('grund.' + p.grund);
  return { art: 'nein', text: T('planer.spaeher.knopf') + ': ' + text, grund: p.grund };
}

/* ================================================================== Späher-Teil (Tafel und Planer) */

/** Signatur für die Tafel: ändert sich, wenn der Späher-Teil neu gebaut werden muss. */
export function spaeherSig(z, v) {
  const l = spaeherLage(z, v.id);
  return l.art + '|' + l.text + '|' + (l.preis || '');
}

/** Element für die Tafel oder den Planer: Knopf „Späher schicken“ mit Preis, sonst der Stand in einem Satz.
    null = nichts zeigen. */
export function spaeherTeil(z, v, klasse = '') {
  const l = spaeherLage(z, v.id);
  if (!l.art) return null;
  if (l.art === 'bereit') {
    const b = knopf('planer-spaeher-knopf ' + klasse, l.text, null, () => {
      const r = schickeSpaeher(spiel.z, v.id);
      if (!r.ok) melde(spaeherLage(spiel.z, v.id).text || T('grund.' + r.grund), 'info');
      aktualisiere();
    });
    b.appendChild(el('span', 'planer-spaeher-preis', l.preis));
    return b;
  }
  return el('p', 'welt-zeile planer-spaeher-stand ' + (l.art === 'nein' ? 'warn' : l.art === 'erkundet' ? 'gut' : '') + ' ' + klasse, l.text);
}

/* ================================================================== Schirm */

let hud = null, schirm = null, uhr = null;
let offen = null;      // { volk, plan, aktiv, nachLos, teile… }

export function planerOffen() { return !!offen; }

/** Einmal beim Start der Bedienung (aus ui/weltschirm.js). */
export function startePlaner(uiEl) {
  hud = uiEl.querySelector('.hud') || uiEl;
  schirm = el('div', 'planer');
  schirm.hidden = true;
  schirm.addEventListener('pointerdown', e => e.stopPropagation());
  hud.appendChild(schirm);
  addEventListener('keydown', e => {
    if (offen && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (stadtansichtOffen()) schliesseStadtansicht(); else schliessePlaner(); }
  }, true);
  bus.an('spiel-geladen', () => schliessePlaner());
  bus.an('spaeher-los', d => melde(T('meldung.spaeher-los', { volk: dativ(volkDef(d.volk)?.name || d.volk) }), 'info', { symbol: 'weltkarte' }));
  bus.an('spaeher-zurueck', d => melde(T('meldung.spaeher-zurueck', { volk: volkDef(d.volk)?.name || d.volk }), 'gut', { symbol: 'weltkarte' }));
}

/** Öffnet den Planer für ein Volk. nachLos() wird gerufen, wenn die Armee losmarschiert ist. */
export function oeffnePlaner(volk, { nachLos = null } = {}) {
  const z = spiel.z;
  if (!z || !volkDef(volk) || !schirm) return;
  schliessePlaner();
  offen = { volk, plan: startPlan(z, volk), aktiv: 'haupt', nachLos, sig: {} };
  baue(z);
  schirm.hidden = false;
  aktualisiere();
  uhr = setInterval(aktualisiere, 400);
}

/** Schließt den Planer; der Plan bleibt für den nächsten Versuch gemerkt. */
export function schliessePlaner() {
  if (uhr) { clearInterval(uhr); uhr = null; }
  schliesseStadtansicht();
  if (!offen) return;
  if (spiel.z) merkePlan(spiel.z, offen.volk, offen.plan);
  offen = null;
  schirm.hidden = true;
  schirm.textContent = '';
}

/* ------------------------------------------------------------------ Aufbau (einmal je Öffnen) */

function baue(z) {
  const o = offen, def = volkDef(o.volk);
  schirm.textContent = '';
  const blatt = el('section', 'planer-blatt');
  blatt.setAttribute('role', 'dialog');
  blatt.setAttribute('aria-modal', 'true');

  /* Kopf */
  const kopf = el('header', 'planer-kopf');
  o.weg = el('span', 'planer-weg');
  const zu = knopf('knopf-zu planer-zu', '', 'abbruch', schliessePlaner);
  zu.setAttribute('aria-label', T('knopf.schliessen'));
  kopf.append(el('h2', 'planer-titel', T('planer.titel', { volk: def.name })), o.weg, zu);

  /* links: Lagebild */
  const lage = el('div', 'planer-lage');
  const karte = el('div', 'planer-karte');
  o.bild = document.createElement('canvas');
  o.bild.className = 'planer-bild';
  o.bild.setAttribute('role', 'img');
  o.bild.addEventListener('pointerup', e => {
    const r = o.bild.getBoundingClientRect();
    waehleSeite(seiteBei(o.bild, e.clientX - r.left, e.clientY - r.top));
  });
  karte.appendChild(o.bild);
  o.seitenEl = {};
  for (const s of SEITEN) {
    const m = el('span', 'planer-seite s-' + s);
    o.seitenEl[s] = m;
    karte.appendChild(m);
  }
  o.hinweis = el('p', 'planer-hinweis');
  o.spaeher = el('div', 'planer-spaeher');
  o.amWeg = el('p', 'planer-am-weg');
  lage.append(karte, o.amWeg, o.hinweis, o.spaeher);

  /* Mitte: Gruppen */
  const mitte = el('div', 'planer-gruppe');
  const reiter = el('div', 'planer-reiter');
  o.reiter = {};
  for (const n of GRUPPEN) {
    const b = knopf('planer-reiter-knopf', '', null, () => { o.aktiv = n; aktualisiere(); });
    b.textContent = '';
    const marke = el('span', 'planer-marke');
    marke.style.background = GRUPPEN_FARBEN[n];
    const texte = el('span', 'planer-reiter-texte');
    const name = el('span', 'planer-reiter-name', T('gruppe.' + n)), zahl = el('span', 'planer-reiter-zahl');
    texte.append(name, zahl);
    b.append(marke, texte);
    o.reiter[n] = { b, zahl };
    reiter.appendChild(b);
  }
  o.truppen = el('div', 'planer-truppen');
  const rahmen = el('div', 'planer-truppen-rahmen');
  o.mehr = knopf('planer-mehr', T('planer.mehr'), null, () => o.truppen.scrollBy({ top: o.truppen.clientHeight - 30, behavior: 'smooth' }));
  o.mehr.hidden = true;
  o.truppen.addEventListener('scroll', () => zeigeMehr());
  rahmen.append(o.truppen, o.mehr);
  o.zeilen = null; o.zeilenSig = '';
  const formen = el('div', 'planer-formen');
  o.formen = {};
  const passt = id => (def.merkmale || []).reduce((s, m) => s + (FORMATIONEN[id].gegen[m] || 0), 0);
  for (const id of FORMATION_IDS) {
    const w = passt(id);
    const b = knopf('planer-form' + (w > 0.001 ? ' passt' : w < -0.001 ? ' passt-nicht' : ''), '', null, () => {
      offen.plan.gruppen[offen.aktiv].formation = id; aktualisiere();
    });
    b.textContent = '';
    b.setAttribute('aria-label', T('formation.' + id));
    const bild = el('img', 'planer-form-bild');
    bild.alt = ''; bild.draggable = false; bild.src = formationsBild(id).toDataURL();
    b.appendChild(bild);
    o.formen[id] = b;
    formen.appendChild(b);
  }
  o.formSatz = el('p', 'planer-form-satz');
  mitte.append(reiter, rahmen, formen, o.formSatz);

  /* rechts: Vorhersage */
  o.vorhersage = el('div', 'planer-vorhersage');

  /* unten */
  const fuss = el('div', 'planer-fuss');
  const vor = knopf('planer-vorschlag', T('planer.vorschlag'), null, () => {
    const z2 = spiel.z;
    if (!z2) return;
    offen.plan = vorschlag(z2, offen.volk);
    offen.aktiv = 'haupt';
    melde(T('planer.vorschlag-gesetzt'), 'info');
    aktualisiere();
  });
  o.absage = el('p', 'planer-absage');
  o.los = knopf('knopf-haupt planer-los', T('planer.los'), 'armee', losmarschieren);
  fuss.append(vor, o.absage, o.los);

  const koerper = el('div', 'planer-koerper');
  koerper.append(lage, mitte, o.vorhersage, fuss);
  blatt.append(kopf, koerper);
  schirm.appendChild(blatt);
}

/* Truppenliste der gewählten Gruppe: Zeilen nur neu bauen, wenn sich Gruppe oder Einheiten ändern (sonst gehen
   lange Drücker verloren); sonst nur Zahlen setzen. */
function baueZeilen(z, da) {
  const o = offen;
  const ids = EINHEITEN_IDS.filter(id => da[id] > 0 || zugeteilt(o.plan, id) > 0);
  const sig = o.aktiv + '|' + ids.join(',');
  if (sig === o.zeilenSig) return;
  o.zeilenSig = sig;
  o.truppen.textContent = '';
  o.zeilen = {};
  if (!ids.length) { o.truppen.appendChild(el('p', 'welt-zeile warn', T('planer.keine-soldaten'))); return; }
  for (const id of ids) {
    const reihe = el('div', 'planer-trupp');
    const name = el('span', 'planer-trupp-name');
    const frei = el('span', 'planer-trupp-frei');
    const rang = el('span', 'planer-trupp-rang');          // Veteranen: „davon 3 erfahren“ (im ganzen Heer)
    name.append(el('span', '', EINHEITEN[id].name), frei, rang);
    const minus = knopf('planer-stufe', '−', null, null), plus = knopf('planer-stufe', '+', null, null);
    minus.setAttribute('aria-label', EINHEITEN[id].name + ' weniger');
    plus.setAttribute('aria-label', EINHEITEN[id].name + ' mehr');
    halte(minus, () => aendere(id, -1));
    halte(plus, () => aendere(id, +1));
    const zahl = el('span', 'planer-trupp-zahl');
    const alle = knopf('planer-alle', T('planer.alle'), null, () => {
      const z2 = spiel.z, d2 = soldaten(z2), n = offen.plan.gruppen[offen.aktiv].trupps[id] || 0;
      const mehr = nochMoeglich(offen.plan, d2, offen.aktiv, id);
      setzeAnzahl(offen.plan, offen.aktiv, id, mehr > 0 ? n + mehr : 0, d2, { ausHauptheer: true });
      aktualisiere();
    });
    reihe.append(name, minus, zahl, plus, alle);
    o.truppen.appendChild(reihe);
    o.zeilen[id] = { frei, rang, zahl, minus, plus, alle };
  }
}

/* Langes Drücken zählt schnell: erst ein Schritt, nach 0,4 s alle 0,15 s, dann alle 0,06 s. */
function halte(b, schritt) {
  let uhrH = null, n = 0;
  const stop = () => { if (uhrH) { clearTimeout(uhrH); uhrH = null; } };
  b.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    stop(); n = 0;
    if (!schritt()) return;
    const weiter = () => { n++; if (!offen || !schritt()) { stop(); return; } uhrH = setTimeout(weiter, n < 6 ? 150 : 60); };
    uhrH = setTimeout(weiter, 400);
  });
  for (const art of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(art, stop);
  b.addEventListener('click', e => { e.stopPropagation(); if (e.detail === 0) schritt(); });     // Tastatur
}

/* „mehr ▾“, solange die Truppenliste unten noch Zeilen versteckt */
function zeigeMehr() {
  const t = offen?.truppen;
  if (!t) return;
  setzeVerborgen(offen.mehr, !(t.scrollHeight > t.clientHeight + 4 && t.scrollTop + t.clientHeight < t.scrollHeight - 4));
}

function aendere(id, d) {
  const z = spiel.z;
  if (!z || !offen) return false;
  const g = offen.plan.gruppen[offen.aktiv], vorher = g.trupps[id] || 0;
  const n = setzeAnzahl(offen.plan, offen.aktiv, id, vorher + d, soldaten(z), { ausHauptheer: true });
  aktualisiere();
  return n !== vorher;
}

function waehleSeite(s) {
  if (!offen || !SEITEN.includes(s)) return;
  offen.plan.gruppen[offen.aktiv].seite = s;
  aktualisiere();
}

function losmarschieren() {
  const z = spiel.z, o = offen;
  if (!z || !o) return;
  const r = schickeArmee(z, { ziel: o.volk, gruppen: kopie(o.plan.gruppen) });
  if (!r.ok) { melde(T('grund.' + r.grund, { abForum: r.abForum ?? 2 }), 'info'); aktualisiere(); return; }
  merkePlan(z, o.volk, o.plan);
  const nachLos = o.nachLos;
  schliessePlaner();
  if (nachLos) nachLos(r);
}

/* ------------------------------------------------------------------ Laufend */

/* Die schwache Seite heißt „bewacht“, wenn dort die meisten Wachen stehen. */
function seitenWort(f, lage) {
  return typeof f !== 'number' ? T('planer.seite.unbekannt') : f < 1 && lage === 'bewacht' ? T('planer.seite.bewacht') : f < 1 ? T('planer.seite.schwach') : f > 1 ? T('planer.seite.stark') : T('planer.seite.normal');
}

/* Was steht der gewählten Gruppe im Weg? Ein Satz: „Am Weg: Graben, Tor, 2 Türme“ */
function amWegText(w) {
  const teile = [];
  if (w.graben) teile.push(T('planer.weg.graben'));
  if (w.tor) teile.push(T('planer.weg.tor'));
  if (w.mauer) teile.push(T('planer.weg.mauer'));
  teile.push(w.tuerme ? T(w.tuerme === 1 ? 'planer.weg.turm' : 'planer.weg.tuerme', { zahl: w.tuerme }) : T('planer.weg.kein-turm'));
  return T('planer.weg.satz', { liste: teile.join(', ') });
}

export function aktualisiere() {
  const z = spiel.z, o = offen;
  if (!z || !o) return;
  const da = soldaten(z);
  passePlanAn(o.plan, da);
  const v = weltInfo(z).voelker.find(x => x.id === o.volk);
  setzeText(o.weg, v ? wegText(v) : '');
  const seiten = seitenInfo(z, o.volk), zu = zugewandteSeite(o.volk);
  const g = o.plan.gruppen;

  /* Reiter */
  for (const n of GRUPPEN) {
    const zahl = soldatenIn(g[n].trupps);
    setzeText(o.reiter[n].zahl, T(zahl ? 'planer.gruppe.zahl' : 'planer.gruppe.leer', { zahl, seite: T('seite.' + g[n].seite) }));
    setzeKlasse(o.reiter[n].b, 'aktiv', n === o.aktiv);
    setzeKlasse(o.reiter[n].b, 'leer', !zahl);
  }

  /* Truppen der gewählten Gruppe */
  baueZeilen(z, da);
  const ga = g[o.aktiv];
  const heer = {};
  for (const n of GRUPPEN) for (const id in g[n].trupps) heer[id] = (heer[id] || 0) + g[n].trupps[id];
  const erfahren = erfahreneJe(z, heer);                  // Veteranen, die mit diesem Plan mitziehen (KONZEPT 14.5)
  for (const id in o.zeilen || {}) {
    setzeText(o.zeilen[id].rang, erfahrenText(id, erfahren[id]));
    const zl = o.zeilen[id], n = ga.trupps[id] || 0, fr = frei(o.plan, da, id), mehr = nochMoeglich(o.plan, da, o.aktiv, id);
    const imHaupt = o.aktiv !== 'haupt' ? g.haupt.trupps[id] || 0 : 0;
    setzeText(zl.zahl, String(n));
    setzeText(zl.frei, fr > 0 || !imHaupt ? T('planer.frei', { zahl: fr }) : T('planer.im-hauptheer', { zahl: imHaupt }));
    setzeKlasse(zl.frei, 'null', mehr === 0);
    zl.minus.disabled = n <= 0;
    zl.plus.disabled = mehr <= 0;
    setzeText(zl.alle.querySelector('.knopf-text'), n > 0 && mehr === 0 ? T('planer.keine') : T('planer.alle'));
    zl.alle.disabled = n === 0 && mehr === 0;
  }

  zeigeMehr();

  /* Formation */
  for (const id of FORMATION_IDS) setzeKlasse(o.formen[id], 'aktiv', ga.formation === id);
  setzeText(o.formSatz, T('planer.form.' + ga.formation));

  /* Lagebild und Seiten */
  setzeText(o.hinweis, T('planer.tippe.' + o.aktiv));
  const r = o.bild.getBoundingClientRect();
  const stadtSig = JSON.stringify([seiten, !!v?.erkundet]);
  if (stadtSig !== o.sig.stadt) { o.sig.stadt = stadtSig; o.stadt = stadtInfo(z, o.volk); o.wege = {}; }
  const lage = o.stadt.stadt.lage;
  for (const s of SEITEN) {
    setzeText(o.seitenEl[s], T('seite.' + s) + ' ' + seitenWort(seiten[s], lage));
    setzeKlasse(o.seitenEl[s], 'zu', s === zu);
    setzeKlasse(o.seitenEl[s], 'gewaehlt', s === ga.seite);
    setzeKlasse(o.seitenEl[s], 'schwach', seiten[s] < 1 && lage !== 'bewacht');
    setzeKlasse(o.seitenEl[s], 'stark', seiten[s] > 1);
  }
  const weg = o.stadt.erkundet ? (o.wege[ga.seite] ??= wegInDieStadt(o.stadt.stadt, ga.seite)) : null;
  setzeText(o.amWeg, weg ? amWegText(weg) : T('planer.weg.unbekannt'));
  const bildSig = JSON.stringify([stadtSig, zu, o.aktiv, ga.seite, GRUPPEN.map(n => [g[n].seite, soldatenIn(g[n].trupps)]), Math.round(r.width), Math.round(r.height)]);
  if (bildSig !== o.sig.bild && r.width > 0) {
    o.sig.bild = bildSig;
    const gruppen = {};
    for (const n of GRUPPEN) gruppen[n] = { seite: g[n].seite, soldaten: soldatenIn(g[n].trupps) };
    zeichnePlanbild(o.bild, { ...o.stadt, zugewandt: zu, gruppen, aktiv: ga.seite, weg: weg?.weg });
    o.bild.setAttribute('aria-label', SEITEN.map(s => T('seite.' + s) + ' ' + seitenWort(seiten[s], lage)).join(', '));
  }

  /* Späher */
  const sSig = v ? spaeherSig(z, v) : '';
  if (sSig !== o.sig.spaeher) {
    o.sig.spaeher = sSig;
    o.spaeher.textContent = '';
    const teil = v ? spaeherTeil(z, v, 'planer-breit') : null;
    if (teil) o.spaeher.appendChild(teil);
    if (v && spaeherLage(z, v.id).art === 'erkundet') o.spaeher.appendChild(knopf('planer-stadt-knopf planer-breit', T('planer.stadt.knopf'), null, () => oeffneStadtansicht(o.volk, schirm)));
  }

  /* Vorhersage und Gründe */
  const p = vorschauAngriff(z, o.volk, { gruppen: g });
  const gruende = p.gegnerVon == null ? [] : planGruende(z, o.volk, o.plan, p);
  const vSig = JSON.stringify([p.chance, p.eigene, p.gegnerVon, p.gegnerBis, p.proviant, gruende, p.reisetage]);
  if (vSig !== o.sig.vorhersage) {
    o.sig.vorhersage = vSig;
    baueVorhersage(p, gruende, v);
  }

  /* Los */
  const absage = p.ok ? '' : T('grund.' + p.grund, { abForum: p.abForum ?? 2 });
  setzeText(o.absage, absage);
  setzeVerborgen(o.absage, !absage);
  o.los.disabled = !p.ok;
}

function wertKasten(name, zahl) {
  const w = el('div', 'welt-wert');
  w.append(el('span', 'welt-wert-zahl', String(zahl)), el('span', 'welt-wert-name', name));
  return w;
}

function baueVorhersage(p, gruende, v) {
  const o = offen, box = o.vorhersage;
  box.textContent = '';
  if (p.gegnerVon == null) return;
  box.appendChild(el('div', 'planer-chance ' + (p.chance || 'offen'), T('chance.' + (p.chance || 'offen'))));
  const werte = el('div', 'welt-werte');
  werte.append(wertKasten(T('planer.du'), Math.round(p.eigene || 0)),
    wertKasten(T('planer.gegner'), Math.round(p.gegnerVon) === Math.round(p.gegnerBis) ? String(Math.round(p.gegnerVon)) : Math.round(p.gegnerVon) + '–' + Math.round(p.gegnerBis)));
  box.appendChild(werte);
  if (p.proviant) box.appendChild(el('p', 'planer-proviant', T('planer.proviant', { zahl: p.proviant.bedarf, weg: v ? wegText(v) : '' })));
  const liste = el('ul', 'planer-gruende');
  for (const gr of gruende) liste.appendChild(el('li', 'planer-grund ' + gr.art, gr.text));
  box.appendChild(liste);
}
