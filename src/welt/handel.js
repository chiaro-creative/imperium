/* Handel mit den Völkern (KONZEPT 13.8). Reine Spiellogik ohne Browser. Zahlen in daten/handel.js, was jedes Volk
   anbietet und sucht in daten/voelker.js (Feld handel).

   Regeln:
     - Handeln geht nur mit einem fertigen Marktplatz im Dorf, mit Völkern, die nicht feindlich sind und die man
       erreicht (welt.js erreichbar: Nachbar des eigenen Gebiets oder über See mit Hafen).
     - Kaufen kann man, was ein Volk anbietet; verkaufen, was es sucht. Bezahlt wird in Münzen, sofort (keine Timer).
     - Jede Ware hat je Volk eine Tagesmenge (kaufen wie verkaufen), die sich jeden Morgen wieder auffüllt.
     - Tributpflichtige geben 20 % bessere Preise. Jeder Kaufpreis liegt über jedem Verkaufspreis derselben Ware.

   Zustand z.welt.handel (nur JSON, fehlt in alten Spielständen – wird beim ersten Handel angelegt):
     { tag, rest: { volkId: { kaufen: { ware: n }, verkaufen: { ware: n } } } }
     tag = Spieltag, für den die Reste gelten; an einem neuen Tag ist rest leer (= alles wieder voll).
     Es steht nur drin, was heute schon gehandelt wurde.

   Ereignis 'handel' { volk, art: 'kaufen' | 'verkaufen', ware, menge, muenzen } – für Ton und Meldung. */

import { HANDEL, WARENWERT, tagesmenge, handelbar } from '../daten/handel.js';
import { volkDef } from '../daten/voelker.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { bus } from '../kern/bus.js';
import { menge, platz, nimm, gib } from '../dorf/lager.js';
import { erreichbar, richteWeltEin } from './welt.js';

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const ARTEN = ['kaufen', 'verkaufen'];

/** Steht im Dorf ein fertiger Marktplatz? */
export function hatMarkt(z) {
  for (const g of z.gebaeude || []) if (g.typ === 'marktplatz' && g.status !== 'bau') return true;
  return false;
}

/* Handels-Zustand von heute (legt ihn an, leert die Reste an einem neuen Tag) */
function stand(z) {
  const w = obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z);
  const tag = Math.floor(z.zeit.takt / TAKTE_PRO_TAG);
  if (!obj(w.handel) || w.handel.tag !== tag || !obj(w.handel.rest)) w.handel = { tag, rest: {} };
  return w.handel;
}

/* Rest für heute, ohne etwas zu verändern */
function restHeute(z, volkId, art, ware) {
  const h = z.welt?.handel, tag = Math.floor(z.zeit.takt / TAKTE_PRO_TAG);
  const n = obj(h) && h.tag === tag ? h.rest?.[volkId]?.[art]?.[ware] : undefined;
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : tagesmenge(ware);
}

/** Preis je Stück in Hundertstel-Münzen. art 'kaufen' | 'verkaufen'; tribut = Volk ist tributpflichtig. */
export function preisHundertstel(ware, art, tribut = false) {
  const wert = WARENWERT[ware] || 0;
  if (art === 'kaufen') return Math.ceil(wert * HANDEL.kaufen * (tribut ? HANDEL.tributKaufen : 1) * 100 - 1e-6);
  return Math.floor(wert * HANDEL.verkaufen * (tribut ? HANDEL.tributVerkaufen : 1) * 100 + 1e-6);
}

/** Summe in Münzen für eine Menge: Kauf aufgerundet, Verkauf abgerundet. */
export function summe(ware, art, menge, tribut = false) {
  const h = preisHundertstel(ware, art, tribut) * menge;
  return art === 'kaufen' ? Math.ceil(h / 100) : Math.floor(h / 100);
}

/* Darf man überhaupt mit diesem Volk handeln? → { ok, grund?, tribut, weg, tage } */
function grundlage(z, volkId) {
  const def = volkDef(volkId);
  if (!def) return nein('unbekannt');
  const w = obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z);
  const v = w.voelker[volkId];
  const er = erreichbar(z, volkId);
  const aus = { tribut: v.haltung === 'tribut', weg: er.weg, tage: er.tage };
  if (!hatMarkt(z)) return { ...aus, ...nein('kein-markt') };
  if (v.haltung === 'feindlich') return { ...aus, ...nein('feindlich') };
  if (!er.ok) return { ...aus, ...nein(er.grund === 'braucht-hafen' || er.grund === 'zugefroren' ? er.grund : 'nicht-erreichbar') };   // zugefroren: Winter, KONZEPT 14.8

  return { ...aus, ok: true };
}

/** Alles zum Handel mit einem Volk, verändert nichts.
    → { ok, grund?, volk, name, tribut, weg, tage, muenzen,
        kaufen:    [ { ware, preis (je Stück, Münzen), rest, bestand, platz } ],
        verkaufen: [ { ware, preis, rest, bestand } ] }
    Gründe: 'unbekannt', 'kein-markt', 'feindlich', 'braucht-hafen', 'nicht-erreichbar', 'zugefroren' (Winter, nur über
    See erreichbar – KONZEPT 14.8). Die Listen kommen auch bei

    einer Absage (zum Ansehen). */
export function handelInfo(z, volkId) {
  const def = volkDef(volkId);
  if (!def) return nein('unbekannt');
  const g = grundlage(z, volkId);
  const t = g.tribut;
  const aus = {
    ok: g.ok, volk: volkId, name: def.name, tribut: t, weg: g.weg, tage: g.tage, muenzen: menge(z, 'muenzen'),
    kaufen: (def.handel?.bietet || []).filter(handelbar).map(ware => ({
      ware, preis: preisHundertstel(ware, 'kaufen', t) / 100, rest: restHeute(z, volkId, 'kaufen', ware),
      bestand: menge(z, ware), platz: Math.max(0, platz(z, ware))
    })),
    verkaufen: (def.handel?.sucht || []).filter(handelbar).map(ware => ({
      ware, preis: preisHundertstel(ware, 'verkaufen', t) / 100, rest: restHeute(z, volkId, 'verkaufen', ware),
      bestand: menge(z, ware)
    }))
  };
  if (!g.ok) aus.grund = g.grund;
  return aus;
}

/** Kann man kaufen (art 'kaufen') bzw. verkaufen (art 'verkaufen')? Verändert nichts.
    → { ok: true, menge, muenzen } oder { ok: false, grund, … }
    Gründe zusätzlich zu handelInfo: 'menge' (keine ganze Zahl ≥ 1), 'nicht-im-angebot' (das Volk handelt diese Ware
    nicht so), 'tagesmenge' (rest: was heute noch geht), 'zu-teuer' (fehlt { muenzen }), 'lager-voll' (platz),
    'fehlt-ware' (bestand), 'zu-wenig' (der Verkauf brächte keine ganze Münze). */
export function kannHandeln(z, volkId, art, ware, anzahl) {
  if (!ARTEN.includes(art)) return nein('unbekannt');
  const def = volkDef(volkId);
  if (!def) return nein('unbekannt');
  const g = grundlage(z, volkId);
  if (!g.ok) return nein(g.grund);
  const liste = art === 'kaufen' ? def.handel?.bietet : def.handel?.sucht;
  if (!handelbar(ware) || !(liste || []).includes(ware)) return nein('nicht-im-angebot');
  if (!(Number.isInteger(anzahl) && anzahl >= 1)) return nein('menge');
  const rest = restHeute(z, volkId, art, ware);
  if (anzahl > rest) return nein('tagesmenge', { rest });
  const muenzen = summe(ware, art, anzahl, g.tribut);
  if (art === 'kaufen') {
    if (menge(z, 'muenzen') < muenzen) return nein('zu-teuer', { fehlt: { muenzen: muenzen - menge(z, 'muenzen') } });
    const frei = platz(z, ware);
    if (frei < anzahl) return nein('lager-voll', { platz: Math.max(0, frei) });
  } else {
    if (menge(z, ware) < anzahl) return nein('fehlt-ware', { bestand: menge(z, ware) });
    if (muenzen < 1) return nein('zu-wenig');
  }
  return { ok: true, menge: anzahl, muenzen };
}

function handle(z, volkId, art, ware, anzahl) {
  const p = kannHandeln(z, volkId, art, ware, anzahl);
  if (!p.ok) return p;
  if (art === 'kaufen') { nimm(z, { muenzen: p.muenzen }); gib(z, ware, anzahl); }
  else { nimm(z, { [ware]: anzahl }); gib(z, 'muenzen', p.muenzen); }
  const h = stand(z);
  const r = h.rest[volkId] || (h.rest[volkId] = {});
  const liste = r[art] || (r[art] = {});
  liste[ware] = restHeute(z, volkId, art, ware) - anzahl;
  const st = z.statistik || (z.statistik = {});
  const s = obj(st.handel) ? st.handel : (st.handel = { gekauft: 0, verkauft: 0, ausgegeben: 0, eingenommen: 0 });
  if (art === 'kaufen') { s.gekauft += anzahl; s.ausgegeben += p.muenzen; } else { s.verkauft += anzahl; s.eingenommen += p.muenzen; }
  bus.melde('handel', { volk: volkId, art, ware, menge: anzahl, muenzen: p.muenzen });
  return { ok: true, menge: anzahl, muenzen: p.muenzen };
}

/** Kauft anzahl Stück einer Ware von einem Volk. → { ok, menge, muenzen (bezahlt) } oder Absage wie kannHandeln */
export function kaufe(z, volkId, ware, anzahl) { return handle(z, volkId, 'kaufen', ware, anzahl); }

/** Verkauft anzahl Stück einer Ware an ein Volk. → { ok, menge, muenzen (erhalten) } oder Absage wie kannHandeln */
export function verkaufe(z, volkId, ware, anzahl) { return handle(z, volkId, 'verkaufen', ware, anzahl); }

/* ------------------------------------------------------------------ Ziele und Spielende (KONZEPT 13.9) */

/** Steht ein fertiger Triumphbogen im Dorf? (zweites Ziel des Spiels) */
export function triumphbogenSteht(z) {
  for (const g of z.gebaeude || []) if (g.typ === 'triumphbogen' && g.status !== 'bau') return true;
  return false;
}

/** Zahlen für das Siegbild. → { tage, kaempfe, einwohner, forum, bogen, geeint } */
export function spielStand(z) {
  const w = obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z);
  const feldzuege = (w.berichte || []).filter(b => b && b.art === 'feldzug').length;
  const ueberfaelle = (w.berichte || []).filter(b => b && b.art === 'ueberfall').length;
  return {
    tage: Math.floor(z.zeit.takt / TAKTE_PRO_TAG) + 1,
    kaempfe: Math.max(typeof w.kaempfe === 'number' ? w.kaempfe : 0, feldzuege) + ueberfaelle,
    einwohner: (z.einwohner || []).length + (w.feldzug?.leute?.length || 0),
    forum: z.forum?.stufe || 1,
    bogen: triumphbogenSteht(z),
    geeint: obj(w.geeint) ? { ...w.geeint } : null
  };
}
