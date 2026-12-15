/* Diplomatie: Gunst, Geschenke, Bündnis, Frieden (KONZEPT 14.1). Reine Spiellogik ohne Browser.
   Zahlen in daten/diplomatie.js (DIPLOMATIE), Texte in texte/diplomatie.js.

   Regeln:
     - Jedes Volk hat eine Gunst 0 … 100 (Start 0). Sie sinkt jeden Morgen um 2.
     - Geschenke heben sie: Münzen (1 je Münze) und Waren nach ihrem Handelswert (daten/handel.js WARENWERT); was das
       Volk sucht, zählt doppelt. Ein Gunstpunkt kostet Stärke × 0,2 an Wert (mindestens 2). Ein Geschenk je Volk und
       Tag, höchstens +40 Gunst; wer zu viel gibt, dem wird nur genommen, was nötig ist.
     - Schenken kann man jedem bekannten, erreichbaren Volk, das nicht schon Tribut zahlt, nicht zu einem KI-Reich
       gehört und nicht der Rivale ist (ab Forum 2).
     - Feindliche Völker werden ab Gunst 30 neutral (Ereignis 'frieden') und werden nicht wieder von selbst feindlich,
       solange die Gunst so hoch ist (welt.js werdenFeindlich).
     - Bündnis: Volk nicht feindlich, erreichbar, kein Untertan, nicht der Rivale, mindestens zwei seiner Nachbarn
       zahlen dir Tribut (dein Dorf zählt als einer) und die Gunst hat die Schwelle erreicht. Dann gelingt es sicher –
       kein Zufall. Ein Verbündeter zählt wie ein Tributpflichtiger (haltung 'tribut': Tribut, Handel, Gebiet, Sieg),
       Loyalität 60. Er ist nur so lange verbündet, wie er ohne Unterbrechung Tribut zahlt.
     - Schwelle: 30 + Stärke × 0,2 − 8 je tributpflichtigem Nachbarn über die zwei nötigen, 25 … 90.

   Zustand z.welt.diplomatie (nur JSON, fehlt in alten Spielständen – stand(z) legt es beim ersten Zugriff an):
     { gunst: { volkId: Zahl }, geschenk: { volkId: Tag des letzten Geschenks }, verbuendet: { volkId: { tag, nr } } }
     nr = seitenNr des Volks beim Bündnis; nach jeder Eroberung ist sie größer – so zählt ein später besiegtes früheres
     Bündnisvolk nicht mehr als verbündet.

   Ereignisse: 'geschenk' { volk, ware, menge, gunst (neu), plus }, 'frieden' { volk }, 'buendnis' { volk },
   'welt-geeint' (wie welt.js, wenn das Bündnis das letzte Volk bringt). */

import { DIPLOMATIE as D } from '../daten/diplomatie.js';
import { WARENWERT } from '../daten/handel.js';
import { WELT } from '../daten/welt.js';
import { VOLK_IDS, SPIELER, volkDef, nachbarnVon } from '../daten/voelker.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { bus } from '../kern/bus.js';
import { menge as lagerMenge, nimm } from '../dorf/lager.js';
import { erreichbar, richteWeltEin, alleTributpflichtig } from './welt.js';
import { istAbwesend } from '../kern/abwesenheit.js';

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const tagVon = z => Math.floor(z.zeit.takt / TAKTE_PRO_TAG);

function welt(z) { return obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z); }

/** Der Diplomatie-Zustand (legt ihn an und bringt ihn in Ordnung). */
export function stand(z) {
  const w = welt(z);
  let d = w.diplomatie;
  if (!obj(d)) d = w.diplomatie = { gunst: {}, geschenk: {}, verbuendet: {} };
  for (const k of ['gunst', 'geschenk', 'verbuendet']) if (!obj(d[k])) d[k] = {};
  for (const id in d.gunst) {
    if (!volkDef(id) || !zahl(d.gunst[id])) delete d.gunst[id];
    else d.gunst[id] = Math.max(0, Math.min(D.hoechstens, Math.round(d.gunst[id])));
  }
  for (const id in d.geschenk) if (!volkDef(id) || !zahl(d.geschenk[id])) delete d.geschenk[id];
  for (const id in d.verbuendet) {
    const b = d.verbuendet[id];
    if (!volkDef(id) || !obj(b) || !zahl(b.nr) || !istGueltig(w, id, b)) delete d.verbuendet[id];
  }
  return d;
}

function istGueltig(w, id, b) {
  const v = w.voelker[id];
  return !!v && v.haltung === 'tribut' && (v.seitenNr || 0) === b.nr;
}

/** Gunst eines Volks (0 … 100). */
export function gunst(z, id) {
  const n = welt(z).diplomatie?.gunst?.[id];
  return zahl(n) ? Math.max(0, Math.min(D.hoechstens, n)) : 0;
}

function setzeGunst(z, id, wert) {
  const d = stand(z);
  d.gunst[id] = Math.max(0, Math.min(D.hoechstens, Math.round(wert)));
  if (d.gunst[id] === 0) delete d.gunst[id];
}

/** Ist dieses Volk dein Verbündeter (zahlt Tribut, weil es ein Bündnis geschlossen hat)? */
export function istVerbuendet(z, id) {
  const w = welt(z), b = w.diplomatie?.verbuendet?.[id];
  return obj(b) && istGueltig(w, id, b);
}

/** Alle Verbündeten. → [ids] */
export function verbuendete(z) { return VOLK_IDS.filter(id => istVerbuendet(z, id)); }

/* Aktiver Rivale (welt/rivale.js legt ihn an) – hier nur gelesen, damit es keinen Kreis gibt. */
function rivaleId(w) { return obj(w.rivale) && !w.rivale.besiegt ? w.rivale.volk : null; }

/** Nachbarn eines Volks und wer davon Tribut zahlt. → { nachbarn [ids], zahlen [ids], fehlen [ids], noetig, haben }
    Dein Dorf ('rom') zählt als zahlender Nachbar. fehlen = Nachbarn, die noch nicht zahlen (ohne 'rom'). */
export function nachbarLage(z, id) {
  const w = welt(z), nachbarn = nachbarnVon(id);
  const zahlen = nachbarn.filter(n => n === SPIELER.id || w.voelker[n]?.haltung === 'tribut');
  const fehlen = nachbarn.filter(n => !zahlen.includes(n));
  return { nachbarn: [...nachbarn], zahlen, fehlen, noetig: D.nachbarnNoetig, haben: zahlen.length };
}

/** Schwelle für ein Bündnis (Gunst, ab der es sicher gelingt). */
export function schwelle(z, id) {
  const v = welt(z).voelker[id];
  if (!v) return D.schwelleMax;
  const extra = Math.max(0, nachbarLage(z, id).haben - D.nachbarnNoetig);
  const s = Math.round(D.schwelleGrund + v.staerke * D.schwelleJeStaerke - D.schwelleJeNachbar * extra);
  return Math.max(D.schwelleMin, Math.min(D.schwelleMax, s));
}

/** Münz-Wert eines Gunstpunkts bei diesem Volk. */
export function preisJePunkt(z, id) {
  const v = welt(z).voelker[id];
  return Math.max(D.preisMindest, (v ? v.staerke : 0) * D.preisJeStaerke);
}

/** Wert eines Stücks als Geschenk für dieses Volk (Münzen 1, Waren Handelswert, gesucht × 2). 0 = nicht schenkbar. */
export function stueckWert(id, ware) {
  if (ware === 'muenzen') return 1;
  if (!Object.prototype.hasOwnProperty.call(WARENWERT, ware)) return 0;
  const sucht = volkDef(id)?.handel?.sucht || [];
  return WARENWERT[ware] * (sucht.includes(ware) ? D.suchtFaktor : 1);
}

/* Darf man diesem Volk heute überhaupt etwas schenken? → { ok, grund? } */
function grundlage(z, id) {
  const def = volkDef(id);
  if (!def) return nein('unbekannt');
  const w = welt(z), v = w.voelker[id];
  if ((z.forum?.stufe || 1) < D.abForum) return nein('forum-stufe', { abForum: D.abForum });
  if (v.haltung === 'tribut') return nein(istVerbuendet(z, id) ? 'verbuendet' : 'schon-tribut');
  if (rivaleId(w) === id) return nein('rivale');
  if (v.herr) return nein('untertan', { herr: v.herr });
  if (!erreichbar(z, id).ok) return nein(erreichbar(z, id).grund === 'zugefroren' ? 'zugefroren' : 'nicht-erreichbar');   // Winter: Seeweg zu (KONZEPT 14.8)
  if (stand(z).geschenk[id] === tagVon(z)) return nein('schon-heute');
  if (gunst(z, id) >= D.hoechstens) return nein('gunst-voll');
  return { ok: true };
}

/** Kann man dieses Geschenk machen? Verändert nichts. ware = 'muenzen' oder eine Ware, anzahl = ganze Zahl ≥ 1.
    → { ok: true, menge (so viel wird genommen – nie mehr als nötig), plus (Gunst dazu), gunst (danach) }
    oder { ok: false, grund, … }. Gründe: 'unbekannt', 'forum-stufe' (abForum), 'verbuendet', 'schon-tribut', 'rivale',
    'untertan' (herr), 'nicht-erreichbar', 'schon-heute', 'gunst-voll', 'nicht-schenkbar', 'menge', 'fehlt-ware'
    (bestand), 'zu-wenig' (bringt nicht einmal einen Punkt; preis = Wert eines Punkts). */
export function kannSchenken(z, id, ware, anzahl) {
  const g = grundlage(z, id);
  if (!g.ok) return g;
  const einzel = stueckWert(id, ware);
  if (!(einzel > 0)) return nein('nicht-schenkbar');
  if (!(Number.isInteger(anzahl) && anzahl >= 1)) return nein('menge');
  if (lagerMenge(z, ware) < anzahl) return nein('fehlt-ware', { bestand: Math.floor(lagerMenge(z, ware)) });
  const preis = preisJePunkt(z, id), jetzt = gunst(z, id);
  const erlaubt = Math.min(D.geschenkHoechstens, D.hoechstens - jetzt);
  let n = anzahl, plus = Math.floor(n * einzel / preis + 1e-9);
  if (plus < 1) return nein('zu-wenig', { preis: Math.ceil(preis / einzel) });
  if (plus > erlaubt) { n = Math.min(anzahl, Math.ceil(erlaubt * preis / einzel - 1e-9)); plus = erlaubt; }
  return { ok: true, menge: n, plus, gunst: jetzt + plus };
}

/** Wie viel von einer Ware braucht es für plus Gunstpunkte bei diesem Volk? (aufgerundet) */
export function mengeFuer(z, id, ware, plus) {
  const einzel = stueckWert(id, ware);
  if (!(einzel > 0) || plus <= 0) return 0;
  return Math.ceil(plus * preisJePunkt(z, id) / einzel - 1e-9);
}

/* Eintrag in den Berichten der Karte (dieselbe Liste und Nummerierung wie welt.js neuerBericht): Bündnis und Frieden
   stehen dort neben Kämpfen und Tribut. */
function bericht(w, b) {
  if (!Array.isArray(w.berichte)) w.berichte = [];
  if (!zahl(w.naechsterBericht)) w.naechsterBericht = w.berichte.length + 1;
  b.id = w.naechsterBericht++;
  w.berichte.unshift(b);
  if (w.berichte.length > WELT.berichteHoechstens) w.berichte.length = WELT.berichteHoechstens;
  return b;
}

/** Schenkt einem Volk etwas. → { ok, menge (genommen), plus, gunst, frieden (true = das Volk ist jetzt nicht mehr feindlich) }
    oder Absage wie kannSchenken. */
export function schenke(z, id, ware, anzahl) {
  const p = kannSchenken(z, id, ware, anzahl);
  if (!p.ok) return p;
  if (!nimm(z, { [ware]: p.menge })) return nein('fehlt-ware', { bestand: Math.floor(lagerMenge(z, ware)) });
  const d = stand(z), w = welt(z), v = w.voelker[id];
  d.geschenk[id] = tagVon(z);
  setzeGunst(z, id, p.gunst);
  const st = z.statistik || (z.statistik = {});
  const s = obj(st.diplomatie) ? st.diplomatie : (st.diplomatie = { geschenke: 0, wert: 0, buendnisse: 0 });
  s.geschenke = (s.geschenke || 0) + 1;
  s.wert = Math.round(((s.wert || 0) + p.menge * stueckWert(id, ware)) * 100) / 100;
  bus.melde('geschenk', { volk: id, ware, menge: p.menge, gunst: p.gunst, plus: p.plus });
  let frieden = false;
  if (v.haltung === 'feindlich' && p.gunst >= D.friedenAb) {
    v.haltung = 'neutral';
    frieden = true;
    bericht(w, { art: 'frieden', takt: z.zeit.takt, volk: id });
    bus.melde('frieden', { volk: id });
  }
  return { ok: true, menge: p.menge, plus: p.plus, gunst: p.gunst, frieden };
}

/** Kann man diesem Volk jetzt ein Bündnis anbieten? Verändert nichts.
    → { ok: true } oder { ok: false, grund, … }. Gründe in dieser Reihenfolge: 'unbekannt', 'forum-stufe', 'verbuendet',
    'schon-tribut', 'rivale', 'untertan' (herr), 'feindlich', 'nicht-erreichbar',
    'nachbarn' (fehlen [ids], noetig, haben), 'gunst' (gunst, schwelle). Kein Zufall: Wer ok bekommt, dem gelingt es. */
export function kannBuendnis(z, id) {
  const def = volkDef(id);
  if (!def) return nein('unbekannt');
  const w = welt(z), v = w.voelker[id];
  if ((z.forum?.stufe || 1) < D.abForum) return nein('forum-stufe', { abForum: D.abForum });
  if (v.haltung === 'tribut') return nein(istVerbuendet(z, id) ? 'verbuendet' : 'schon-tribut');
  if (rivaleId(w) === id) return nein('rivale');
  if (v.herr) return nein('untertan', { herr: v.herr });
  if (v.haltung === 'feindlich') return nein('feindlich', { friedenAb: D.friedenAb });
  if (!erreichbar(z, id).ok) return nein(erreichbar(z, id).grund === 'zugefroren' ? 'zugefroren' : 'nicht-erreichbar');   // Winter (KONZEPT 14.8)
  const n = nachbarLage(z, id);
  if (n.haben < n.noetig) return nein('nachbarn', { fehlen: n.fehlen, noetig: n.noetig, haben: n.haben });
  const s = schwelle(z, id), g = gunst(z, id);
  if (g < s) return nein('gunst', { gunst: g, schwelle: s });
  return { ok: true };
}

/** Schließt das Bündnis. → { ok: true } oder Absage wie kannBuendnis. */
export function bieteBuendnis(z, id) {
  const p = kannBuendnis(z, id);
  if (!p.ok) return p;
  const w = welt(z), v = w.voelker[id], d = stand(z);
  v.haltung = 'tribut'; v.loyalitaet = D.buendnisLoyalitaet; v.gewarnt = false; v.herr = null;
  delete v.droht;
  d.verbuendet[id] = { tag: tagVon(z), nr: v.seitenNr || 0 };
  delete d.gunst[id];
  const st = z.statistik || (z.statistik = {});
  const s = obj(st.diplomatie) ? st.diplomatie : (st.diplomatie = { geschenke: 0, wert: 0, buendnisse: 0 });
  s.buendnisse = (s.buendnisse || 0) + 1;
  bericht(w, { art: 'buendnis', takt: z.zeit.takt, volk: id });
  bus.melde('buendnis', { volk: id });
  if (!w.geeint && alleTributpflichtig(z)) {                    // wie welt.js pruefeGeeint
    w.geeint = { takt: z.zeit.takt, tag: tagVon(z) };
    bus.melde('welt-geeint', { geeint: { ...w.geeint } });
  }
  return { ok: true };
}

/** Alles für die Tafel eines Volks, verändert nichts.
    → { volk, gunst, schwelle, feindlich, friedenAb, verbuendet, schenken { ok, grund?, … } (heute möglich?),
        buendnis { ok, grund?, … }, nachbarn { nachbarn, zahlen, fehlen, noetig, haben }, preis (Wert je Punkt),
        sucht [Waren], zeigen (false = auf der Tafel nichts zeigen: Tributpflichtige, Untertanen, Rivale, Nebel) } */
export function diplomatieInfo(z, id) {
  const def = volkDef(id);
  if (!def) return null;
  const w = welt(z), v = w.voelker[id];
  const schenken = grundlage(z, id), buendnis = kannBuendnis(z, id);
  const er = erreichbar(z, id);
  const zeigen = (z.forum?.stufe || 1) >= D.abForum && v.haltung !== 'tribut' && !v.herr && rivaleId(w) !== id && (er.ok || er.grund === 'zugefroren');

  return {
    volk: id, gunst: gunst(z, id), schwelle: schwelle(z, id), feindlich: v.haltung === 'feindlich', friedenAb: D.friedenAb,
    verbuendet: istVerbuendet(z, id), schenken, buendnis, nachbarn: nachbarLage(z, id), preis: preisJePunkt(z, id),
    sucht: [...(def.handel?.sucht || [])], zeigen
  };
}

/** Was man diesem Volk schenken kann, für das Fenster: Münzen, dann die gesuchten Waren, dann die wertvollsten
    übrigen Waren im Lager (höchstens drei). → [ { ware, einzel (Wert je Stück), sucht, bestand, jePunkt (Stück je
    Gunstpunkt, gebrochen) } ] – auch Waren, die gerade fehlen (bestand 0), wenn das Volk sie sucht. */
export function geschenkListe(z, id) {
  const def = volkDef(id);
  if (!def) return [];
  const preis = preisJePunkt(z, id), sucht = def.handel?.sucht || [];
  const zeile = ware => ({ ware, einzel: stueckWert(id, ware), sucht: sucht.includes(ware), bestand: Math.floor(lagerMenge(z, ware)),
    jePunkt: preis / stueckWert(id, ware) });
  const aus = [zeile('muenzen')];
  for (const ware of sucht) if (stueckWert(id, ware) > 0) aus.push(zeile(ware));
  const andere = Object.keys(WARENWERT).filter(w => !sucht.includes(w) && lagerMenge(z, w) >= 1
      && lagerMenge(z, w) * WARENWERT[w] >= preis)                       // reicht wenigstens für einen Punkt
    .sort((a, b) => lagerMenge(z, b) * WARENWERT[b] - lagerMenge(z, a) * WARENWERT[a] || (a < b ? -1 : 1));
  for (const ware of andere.slice(0, 3)) aus.push(zeile(ware));
  return aus;
}

/* ------------------------------------------------------------------ einmal je Spieltag (aus welt.js taeglich) */

/** Morgens: Gunst sinkt, Bündnisse, die nicht mehr gelten, werden vergessen. */
export function taeglichDiplomatie(z) {
  if (istAbwesend(z)) return;                       // „Während du weg warst“ (KONZEPT 14.7): die Gunst sinkt nicht
  const d = stand(z);
  for (const id in d.gunst) {
    d.gunst[id] = Math.max(0, d.gunst[id] - D.verfallJeTag);
    if (d.gunst[id] === 0) delete d.gunst[id];
  }
}

/** Fällt der Rivale, kommen seine Untertanen frei: neutral und Gunst + befreitGunst (aus welt/rivale.js). */
export function befreie(z, ids) {
  const w = welt(z);
  for (const id of ids) {
    const v = w.voelker[id];
    if (!v || v.haltung === 'tribut') continue;
    v.haltung = 'neutral'; v.herr = null;
    setzeGunst(z, id, gunst(z, id) + D.befreitGunst);
  }
}
