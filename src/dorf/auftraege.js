/* Aufträge von Senat und Händlern. Vertrag: ARCHITEKTUR.md 5.6, KONZEPT.md 4.7.
   Alle Texte, Mengen und Belohnungen stehen in daten/auftraege.js – hier ist nur der Ablauf.

   Ablauf:
   - Am Anfang hängt immer genau ein Auftrag der Folge „Erste Schritte“ aus (nicht ablehnbar). Wird er erfüllt,
     folgt sofort der nächste. Neben dem letzten, langen Schritt hängen schon gemischte Aufträge (Feld „daneben“).
   - Danach hängen bis zu AUFTRAG_REGELN.plaetze gemischte Aufträge aus, passend zur Forum-Stufe und zum Dorf.
     Ein erfüllter Platz füllt sich nach einem Tag wieder, ein abgelehnter nach einem halben.
   - Erfüllt wird nie von selbst: Der Spieler holt die Belohnung mit erfuelle() ab. Sobald ein Auftrag erfüllbar
     ist, kommt einmal die Meldung 'auftrag-erfuellbar'.
   - Der Fortschritt wird immer aus dem Spielzustand abgelesen (gibt es eine fertige Mühle? wie viel Brot liegt
     im Lager?), nicht aus Ereignissen – deshalb stimmt er auch nach dem Laden.

   Im Zustand (alles JSON):
     z.auftraege = {
       offen:   [ { id, schluessel, erste, seit, ziele: [ { soll, start, erreicht } ], belohnung: { ware: n }, bereit } ],
                  schluessel  verweist auf den Eintrag in daten/auftraege.js (Titel und Text werden von dort gelesen)
                  erste       true = gehört zu den „Ersten Schritten“
                  ziele       je Ziel des Auftrags: soll = ausgewürfelte Menge, start = Stand beim Aushängen (für „neu dazu“),
                              erreicht = einmal erfüllt und bleibt es (nur beim Säen)
                  bereit      die Meldung „erfüllbar“ ist schon gekommen
       erledigt,              Zahl der erfüllten Aufträge
       schritt,               Nummer des laufenden Schritts der „Ersten Schritte“ (≥ Länge der Folge: vorbei)
       frei:    [ takt, … ],  freie Plätze an der Tafel: ab diesem Takt hängt dort ein neuer Auftrag
       letzte:  [ schluessel ] die zuletzt ausgehängten (kommen nicht gleich wieder)
     }
     z.statistik.auftraege = { erfuellt, abgelehnt } */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { FORUM } from '../daten/forum.js';
import { REGELN } from '../daten/regeln.js';
import { VOLK } from '../daten/volk.js';
import { AUFTRAG_REGELN, WARENWERT, ERSTE_SCHRITTE, AUFTRAEGE, ZIEL_TEXTE } from '../daten/auftraege.js';
import { bus } from '../kern/bus.js';
import { neueId } from '../kern/zustand.js';
import { zufall } from '../kern/zufall.js';
import { zeitInfo } from '../kern/zeit.js';
import { menge, nimm, gib, platz } from './lager.js';
import { hatLagerAnschluss } from './bauen.js';

const R = AUFTRAG_REGELN;
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

/* Alle Aufträge aus den Daten, über ihren Schlüssel zu finden. */
const DEF = new Map();
for (const def of ERSTE_SCHRITTE) DEF.set(def.schluessel, def);
for (const def of AUFTRAEGE) DEF.set(def.schluessel, def);

/* ------------------------------------------------------------------ Zustand */

/* Legt die eigenen Felder an, falls sie fehlen (neues Spiel, alter Spielstand). */
function stand(z) {
  let a = z.auftraege;
  if (!a || typeof a !== 'object') a = z.auftraege = { offen: [], erledigt: 0 };
  if (!Array.isArray(a.offen)) a.offen = [];
  if (!(a.erledigt >= 0)) a.erledigt = 0;
  if (!(a.schritt >= 0)) a.schritt = 0;
  if (!Array.isArray(a.frei)) a.frei = [];
  if (!Array.isArray(a.letzte)) a.letzte = [];
  if (!Array.isArray(a.ausgelassen)) a.ausgelassen = [];
  if (!Array.isArray(a.spaeter)) a.spaeter = [];
  return a;
}

function zaehler(z) {
  if (!z.statistik) z.statistik = {};
  if (!z.statistik.auftraege) z.statistik.auftraege = { erfuellt: 0, abgelehnt: 0 };
  return z.statistik.auftraege;
}

/* ------------------------------------------------------------------ Das Dorf zählen */

const fertig = g => g.status !== 'bau';

/* Fertige Gebäude eines Typs (ab einer Mindeststufe). */
function zahlGebaeude(z, typ, stufe = 1) {
  let n = 0;
  for (const g of z.gebaeude) if (g.typ === typ && fertig(g) && (g.stufe || 1) >= stufe) n++;
  return n;
}

/* Gebäude eines Typs, auch Baustellen. */
function zahlAuchImBau(z, typ) {
  let n = 0;
  for (const g of z.gebaeude) if (g.typ === typ) n++;
  return n;
}

function zahlDeko(z) {
  let n = 0;
  for (const g of z.gebaeude) if (fertig(g) && GEBAEUDE[g.typ]?.gruppe === 'deko') n++;
  return n;
}

/* Fertige Betriebe mit Rezept, die über eine Straße mit Lager oder Forum verbunden sind (nur die arbeiten). */
function zahlAnschluss(z) {
  let n = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (def && def.rezepte && fertig(g) && hatLagerAnschluss(z, g)) n++;
  }
  return n;
}

function zahlEinwohner(z) {
  let n = 0;
  for (const e of z.einwohner) if (!e.fort) n++;
  return n;
}

function zahlSoldaten(z, einheit) {
  let n = 0;
  for (const e of z.einwohner) if (e.rolle === 'soldat' && (!einheit || e.einheit === einheit)) n++;
  return n;
}

function istGesaet(z, typ) {
  for (const g of z.gebaeude) if (g.typ === typ && g.feld && g.feld.gesaet) return true;
  return false;
}

function inSaatzeit(z, typ) {
  const feld = GEBAEUDE[typ]?.feld;
  return !!feld && feld.saeenIn.includes(zeitInfo(z).jahreszeit);
}

/* Kann das Dorf diese Ware liefern? Sie liegt im Lager oder ein fertiges Gebäude stellt sie her. */
function kennt(z, ware) {
  if (menge(z, ware) > 0) return true;
  for (const g of z.gebaeude) {
    if (!fertig(g)) continue;
    const def = GEBAEUDE[g.typ];
    if (def?.feld?.ware === ware) return true;
    for (const r of def?.rezepte || []) if (r.raus && r.raus[ware]) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ Ziele */

/* Stand eines Ziels jetzt (ohne Abzug des Startwerts). */
function roh(z, ziel) {
  switch (ziel.art) {
    case 'ware': return menge(z, ziel.ware);
    case 'gebaeude': case 'gebaeudeNeu': return zahlGebaeude(z, ziel.typ, ziel.stufe || 1);
    case 'dekoNeu': return zahlDeko(z);
    case 'gesaet': return istGesaet(z, ziel.typ) ? 1 : 0;
    case 'anschluss': return zahlAnschluss(z);
    case 'wegeNeu': return z.statistik?.bau?.wege || 0;
    case 'einwohner': return zahlEinwohner(z);
    case 'zufriedenheit': return Math.round(z.zufriedenheit ? z.zufriedenheit.wert : 0);   // gerundet wie in der Anzeige
    case 'forum': return z.forum.stufe;
    case 'soldatenNeu': return zahlSoldaten(z, ziel.einheit);
    default: return 0;
  }
}

/* Fortschritt eines Ziels: ziel = Eintrag aus den Daten, s = sein Stand im Auftrag { soll, start, erreicht }. */
function ist(z, ziel, s) {
  if (ziel.art === 'gesaet') return s.erreicht ? 1 : roh(z, ziel);
  return Math.max(0, roh(z, ziel) - (s.start || 0));
}

/* Ziele, bei denen nur zählt, was seit dem Aushängen dazukommt. */
const ZAEHLT_NEU = { gebaeudeNeu: 1, dekoNeu: 1, soldatenNeu: 1, wegeNeu: 1 };
/* Ziele, deren Stand über das Soll hinaus angezeigt wird (57 Brot von 20). */
const OHNE_DECKEL = { ware: 1, einwohner: 1, zufriedenheit: 1 };
const SYMBOL = {
  gebaeude: 'bauen', gebaeudeNeu: 'bauen', dekoNeu: 'bauen', gesaet: 'saeen', anschluss: 'weg', wegeNeu: 'weg',
  einwohner: 'einwohner', zufriedenheit: 'zufrieden', forum: 'ausbau', soldatenNeu: 'armee'
};

/* Würfelt eine Menge aus einer Spanne [von, bis] (oder nimmt die feste Zahl), mal faktor, gerundet auf „rund“. */
function wuerfle(z, wert, faktor = 1, rund = 1) {
  let n = Array.isArray(wert) ? wert[0] + zufall(z) * (wert[1] - wert[0]) : (wert ?? 1);
  n *= faktor;
  return Math.max(rund, Math.round(n / rund) * rund);
}

/* Legt den Stand eines Ziels beim Aushängen fest. */
function zielStand(z, def, ziel) {
  const s = { soll: 1, start: 0, erreicht: false };
  if (ziel.art === 'ware') {
    const mehr = def.erste ? 1 : 1 + R.mehrJeForumStufe * Math.max(0, z.forum.stufe - (def.abForum || 1));
    s.soll = wuerfle(z, ziel.soll, mehr, ziel.rund || 1);
  } else if (ziel.art === 'einwohner' && ziel.mehr !== undefined) {
    s.soll = zahlEinwohner(z) + wuerfle(z, ziel.mehr);
  } else if (ziel.art !== 'gesaet') {
    s.soll = wuerfle(z, ziel.soll);
  }
  if (ZAEHLT_NEU[ziel.art]) s.start = roh(z, ziel);
  return s;
}

/* Was der Auftrag einbringt: beim Senat fest, beim Händler aus dem Wert der Lieferung errechnet. */
function belohnungFuer(def, ziele) {
  if (!def.zahlt) return { ...(def.belohnung || {}) };
  let wert = 0;
  def.ziele.forEach((ziel, i) => { if (ziel.art === 'ware') wert += ziele[i].soll * (WARENWERT[ziel.ware] || 1); });
  wert *= R.haendlerAufschlag;
  const aus = {};
  for (const ware in def.zahlt) aus[ware] = Math.max(1, Math.round(wert * def.zahlt[ware] / (WARENWERT[ware] || 1)));
  return aus;
}

function zielText(ziel) {
  const name = ziel.ware ? WAREN[ziel.ware]?.name : ziel.typ ? GEBAEUDE[ziel.typ]?.name : ziel.einheit ? EINHEITEN[ziel.einheit]?.name : '';
  let art = ziel.art;
  if ((art === 'gebaeude' || art === 'gebaeudeNeu') && ziel.stufe > 1) art += 'Stufe';
  if (art === 'soldatenNeu' && ziel.einheit) art += 'Einheit';
  return (ZIEL_TEXTE[art] || art).replaceAll('{name}', name || '').replaceAll('{stufe}', ziel.stufe || '');
}

/* ------------------------------------------------------------------ Ansicht für die Bedienung */

function warenListe(kosten) {
  const teile = [];
  for (const ware in kosten || {}) teile.push(kosten[ware] + ' ' + (WAREN[ware]?.name || ware));
  return teile.join(', ');
}

/* Setzt die Platzhalter in einem Auftragstext ein. */
function fuelle(z, text) {
  if (!text.includes('{')) return text;
  const naechste = FORUM[z.forum.stufe];                       // Index 0 = Stufe 1, also ist das die nächste Stufe
  return text
    .replaceAll('{forumKosten}', warenListe(naechste && naechste.kosten))
    .replaceAll('{wegBonus}', Math.round(REGELN.wegBonus * 100) + ' %')
    .replaceAll('{zuzugAb}', VOLK.zuzug.ab);
}

/* Was von der Belohnung nicht mehr ins Lager passt ({ ware: n } oder null). Bei Lieferungen wird vorher Platz frei.
   Abholen geht trotzdem immer: Es wird eingelagert, was passt (ein voller Speicher soll weder die „Ersten Schritte“
   noch einen Händler blockieren). */
function passtNicht(z, def, o) {
  let aus = null;
  for (const ware in o.belohnung) {
    let frei = platz(z, ware);
    if (def.art === 'liefern') def.ziele.forEach((ziel, i) => { if (ziel.art === 'ware' && ziel.ware === ware) frei += o.ziele[i].soll; });
    const rest = o.belohnung[ware] - Math.max(0, frei);
    if (rest > 0) (aus ||= {})[ware] = rest;
  }
  return aus;
}

/* Schritte der „Ersten Schritte“, die übersprungen wurden (Säen außerhalb der Saatzeit): Sie zählen bei der
   Nummerierung nicht mit, damit „Schritt 2 von 10“ nicht ohne Erklärung auf „Schritt 4“ springt. */
function schrittNr(a, index) {
  const aus = a && Array.isArray(a.ausgelassen) ? a.ausgelassen : [];
  let vorher = 0, alle = 0;
  ERSTE_SCHRITTE.forEach((def, i) => { if (aus.includes(def.schluessel)) { alle++; if (i < index) vorher++; } });
  return { nr: index + 1 - vorher, von: ERSTE_SCHRITTE.length - alle };
}

/* Ein offener Auftrag, wie ihn die Bedienung braucht. Verändert nichts. */
function ansicht(z, o) {
  const def = DEF.get(o.schluessel);
  let erfuellbar = true;
  const ziele = def.ziele.map((ziel, i) => {
    const s = o.ziele[i], wert = ist(z, ziel, s);
    if (wert < s.soll) erfuellbar = false;
    return {
      text: zielText(ziel), ist: OHNE_DECKEL[ziel.art] ? wert : Math.min(wert, s.soll), soll: s.soll,
      symbol: ziel.art === 'ware' ? ziel.ware : SYMBOL[ziel.art] || 'auftraege',
      erreicht: wert >= s.soll, ware: ziel.ware || null, typ: ziel.typ || null
    };
  });
  return {
    id: o.id, schluessel: o.schluessel, art: def.art, titel: def.titel, text: fuelle(z, def.text), von: def.von || 'senat',
    ziele, belohnung: { ...o.belohnung }, erfuellbar, ablehnbar: !o.erste,
    /* Zugaben: hinweis = warum Abholen gerade nicht geht (zurzeit nie: Abholen geht immer) ·
       passtNicht = was von der Belohnung beim Abholen nicht mehr ins Lager passt ({ ware: n } oder null) ·
       schritt = Stelle in den „Ersten Schritte“ */
    hinweis: null,
    passtNicht: erfuellbar ? passtNicht(z, def, o) : null,
    schritt: o.erste ? schrittNr(z.auftraege, ERSTE_SCHRITTE.indexOf(def)) : null,
    seit: o.seit
  };
}

/** Alle offenen Aufträge für die Anzeige (zuerst der Schritt des Senats). Verändert nichts.
    → [ { id, art, titel, text, von, ziele: [ { text, ist, soll, symbol, erreicht } ], belohnung, erfuellbar, ablehnbar,
          hinweis: null | 'lager-voll', schritt: null | { nr, von } } ] */
export function auftraege(z) {
  const offen = z.auftraege && Array.isArray(z.auftraege.offen) ? z.auftraege.offen : [];
  const aus = [];
  for (const o of offen) if (gueltig(o)) aus.push(ansicht(z, o));
  aus.sort((a, b) => (a.ablehnbar ? 1 : 0) - (b.ablehnbar ? 1 : 0));
  return aus;
}

/** Überblick für die Anzeige: Plätze an der Tafel, Takte bis zum nächsten neuen Auftrag (null = keiner unterwegs),
    Stelle in den „Ersten Schritten“ (null = vorbei). Verändert nichts. */
export function auftragsLage(z) {
  const a = z.auftraege || {};
  const schritt = a.schritt >= 0 ? a.schritt : 0;
  let naechster = null;
  for (const t of a.frei || []) if (naechster === null || t < naechster) naechster = t;
  return {
    plaetze: R.plaetze,
    offen: (a.offen || []).length,
    erledigt: a.erledigt || 0,
    naechsterIn: naechster === null ? null : Math.max(0, naechster - z.zeit.takt),
    ersteSchritte: schritt < ERSTE_SCHRITTE.length ? schrittNr(a, schritt) : null
  };
}

/* ------------------------------------------------------------------ Aushängen */

/* Passt der gespeicherte Auftrag noch zu den Daten? (Schlüssel bekannt, gleiche Zahl von Zielen) */
function gueltig(o) {
  const def = o && DEF.get(o.schluessel);
  return !!def && Array.isArray(o.ziele) && o.ziele.length === def.ziele.length && !!o.belohnung;
}

function erfuellt(z, def, ziele) {
  return def.ziele.every((ziel, i) => ist(z, ziel, ziele[i]) >= ziele[i].soll);
}

/* Baut den Eintrag für den Zustand (noch ohne ihn auszuhängen). */
function entwurf(z, def, erste) {
  const ziele = def.ziele.map(ziel => zielStand(z, { ...def, erste }, ziel));
  return { id: 0, schluessel: def.schluessel, erste, seit: z.zeit.takt, ziele, belohnung: belohnungFuer(def, ziele), bereit: false };
}

function haengeAus(z, a, o) {
  o.id = neueId(z);
  a.offen.push(o);
  if (!o.erste && !o.nachgeholt) {
    a.letzte.push(o.schluessel);
    while (a.letzte.length > R.nichtWiederholen) a.letzte.shift();
  }
  bus.melde('auftrag-neu', { auftrag: ansicht(z, o) });
  return o;
}

/* Merkt sich einen übersprungenen Schritt: Er zählt bei der Nummerierung nicht mit und hängt in der nächsten
   Saatzeit als eigener Auftrag des Senats wieder aus (siehe nachholen). */
function zurueckstellen(a, schluessel) {
  if (!a.ausgelassen.includes(schluessel)) a.ausgelassen.push(schluessel);
  if (!a.spaeter.includes(schluessel)) a.spaeter.push(schluessel);
}

/* Sorgt dafür, dass der laufende Schritt der „Ersten Schritte“ aushängt. Der Schritt „Säen“ wird zurückgestellt,
   wenn gerade keine Saatzeit ist (sonst hinge die Folge bis zum Frühling fest). */
function ersteSchritte(z, a) {
  let offen = a.offen.find(o => o.erste) || null;
  if (offen) {
    const def = DEF.get(offen.schluessel);
    /* Die Stelle in der Folge kommt vom aushängenden Schritt (stimmt so auch, wenn in einem älteren Spielstand
       die Folge noch kürzer war) */
    const stelle = ERSTE_SCHRITTE.indexOf(def);
    if (stelle >= 0) a.schritt = stelle;
    if (def.nurInSaatzeit && !inSaatzeit(z, def.nurInSaatzeit) && !erfuellt(z, def, offen.ziele)) {
      a.offen.splice(a.offen.indexOf(offen), 1);
      zurueckstellen(a, def.schluessel);
      a.schritt++;
      offen = null;
    }
  }
  while (!offen && a.schritt < ERSTE_SCHRITTE.length) {
    const def = ERSTE_SCHRITTE[a.schritt];
    const o = entwurf(z, def, true);
    if (def.nurInSaatzeit && !inSaatzeit(z, def.nurInSaatzeit) && !erfuellt(z, def, o.ziele)) { zurueckstellen(a, def.schluessel); a.schritt++; continue; }
    offen = haengeAus(z, a, o);
  }
}

/* Zurückgestellte Schritte (Säen) hängen in ihrer Saatzeit als Auftrag des Senats aus – außerhalb der Folge, ohne
   Platz an der Tafel zu belegen, ablehnbar. Endet die Saatzeit vorher, werden sie wieder zurückgestellt.
   Hat der Spieler inzwischen schon von selbst gesät, entfällt der Schritt. */
function nachholen(z, a) {
  for (let i = a.offen.length - 1; i >= 0; i--) {
    const o = a.offen[i], def = o.nachgeholt ? DEF.get(o.schluessel) : null;
    if (!def || !def.nurInSaatzeit || inSaatzeit(z, def.nurInSaatzeit) || erfuellt(z, def, o.ziele)) continue;
    a.offen.splice(i, 1);
    if (!a.spaeter.includes(def.schluessel)) a.spaeter.push(def.schluessel);
  }
  for (let i = a.spaeter.length - 1; i >= 0; i--) {
    const def = DEF.get(a.spaeter[i]);
    if (!def) { a.spaeter.splice(i, 1); continue; }
    if (def.nurInSaatzeit && !inSaatzeit(z, def.nurInSaatzeit)) continue;
    a.spaeter.splice(i, 1);
    const o = entwurf(z, def, false);
    if (erfuellt(z, def, o.ziele)) continue;
    o.nachgeholt = true;
    haengeAus(z, a, o);
  }
}

/* So viele gemischte Aufträge dürfen gerade aushängen. */
function tafelPlaetze(a) {
  if (a.schritt >= ERSTE_SCHRITTE.length) return R.plaetze;
  return Math.min(R.plaetze - 1, ERSTE_SCHRITTE[a.schritt].daneben || 0);
}

/* Passt der Auftrag gerade zum Dorf? */
function passt(z, a, def) {
  const stufe = z.forum.stufe;
  if ((def.abForum || 1) > stufe || (def.bisForum || 99) < stufe) return false;
  if (def.nurOhne && zahlAuchImBau(z, def.nurOhne) > 0) return false;
  if (def.nurMit && zahlGebaeude(z, def.nurMit) === 0) return false;
  if (def.hoechstens && zahlAuchImBau(z, def.hoechstens.typ) > def.hoechstens.zahl) return false;
  if (a.letzte.includes(def.schluessel) || a.offen.some(o => o.schluessel === def.schluessel)) return false;
  if (def.art === 'liefern') {
    for (const ziel of def.ziele) if (ziel.art === 'ware' && !kennt(z, ziel.ware)) return false;
  }
  return true;
}

/* Sucht einen neuen gemischten Auftrag aus: abwechselnd Senat und Händler, nichts, was schon erfüllt wäre. */
function waehleAuftrag(z, a) {
  let moeglich = AUFTRAEGE.filter(def => passt(z, a, def));
  if (!moeglich.length) return null;
  let senat = 0, haendler = 0;
  for (const o of a.offen) { if (o.erste || o.nachgeholt) continue; if (DEF.get(o.schluessel)?.von === 'haendler') haendler++; else senat++; }
  /* Was in eine neue Stufe einführt (Taverne, Kaserne), kommt vor allem anderen – ein Platz bleibt dem Händler */
  const zuerst = senat < 2 || haendler > 0 ? moeglich.find(def => def.zuerst) : null;
  if (zuerst) { const o = entwurf(z, zuerst, false); if (!erfuellt(z, zuerst, o.ziele)) return o; }
  if (senat !== haendler) {
    const lieber = moeglich.filter(def => (def.von === 'haendler') === (haendler < senat));
    if (lieber.length) moeglich = lieber;
  }
  for (let versuch = 0; versuch < 6 && moeglich.length; versuch++) {
    const nr = Math.floor(zufall(z) * moeglich.length);
    const o = entwurf(z, moeglich[nr], false);
    if (moeglich[nr].art === 'liefern' || !erfuellt(z, moeglich[nr], o.ziele)) return o;
    moeglich.splice(nr, 1);                                    // wäre sofort erfüllt (z. B. Zufriedenheit schon über 80)
  }
  return null;
}

/* Füllt freie Plätze an der Tafel, sobald ihre Wartezeit um ist. */
function fuelleTafel(z, a, takt) {
  const erlaubt = tafelPlaetze(a);
  let gemischt = 0;
  for (const o of a.offen) if (!o.erste && !o.nachgeholt) gemischt++;
  while (gemischt + a.frei.length < erlaubt) a.frei.push(takt + (R.ersteNach[gemischt + a.frei.length] || 0));
  for (let i = 0; i < a.frei.length; i++) {
    if (a.frei[i] > takt) continue;
    if (gemischt >= erlaubt) { a.frei.splice(i--, 1); continue; }
    const o = waehleAuftrag(z, a);
    if (!o) { a.frei[i] = takt + R.wiederNach; continue; }
    a.frei.splice(i--, 1);
    haengeAus(z, a, o);
    gemischt++;
  }
}

/* ------------------------------------------------------------------ Takt und Aktionen */

/** Etwa einmal je Sekunde: Erste Schritte weiterführen, die Tafel füllen, erfüllbare Aufträge melden. */
export function taktAuftraege(z) {
  const frisch = !z.auftraege || !(z.auftraege.schritt >= 0);
  if (!frisch && z.zeit.takt % R.pruefeAlle !== 0) return;
  const a = stand(z), takt = z.zeit.takt;
  for (let i = a.offen.length - 1; i >= 0; i--) if (!gueltig(a.offen[i])) a.offen.splice(i, 1);   // passt nicht mehr zu den Daten
  /* Überholt: Das Forum ist über den Auftrag hinausgewachsen (bisForum). Er würde sonst für immer einen Platz belegen. */
  for (let i = a.offen.length - 1; i >= 0; i--) {
    const o = a.offen[i], def = DEF.get(o.schluessel);
    if (!o.erste && !o.bereit && (def.bisForum || 99) < z.forum.stufe) a.offen.splice(i, 1);
  }
  ersteSchritte(z, a);
  nachholen(z, a);
  fuelleTafel(z, a, takt);
  for (const o of a.offen) {
    const def = DEF.get(o.schluessel);
    def.ziele.forEach((ziel, i) => { if (ziel.art === 'gesaet' && !o.ziele[i].erreicht && roh(z, ziel) > 0) o.ziele[i].erreicht = true; });
    if (!o.bereit && erfuellt(z, def, o.ziele)) {
      o.bereit = true;
      bus.melde('meldung', { code: 'auftrag-erfuellbar', werte: { titel: def.titel }, art: 'gut' });
    }
  }
}

/** Kann der Auftrag jetzt erfüllt werden? Verändert nichts. → { ok, belohnung } */
export function kannErfuellen(z, id) {
  const o = z.auftraege && Array.isArray(z.auftraege.offen) ? z.auftraege.offen.find(o => o.id === id) : null;
  if (!o || !gueltig(o)) return nein('unbekannt');
  const sicht = ansicht(z, o);
  if (!sicht.erfuellbar) return nein('nicht-erfuellbar');
  if (sicht.hinweis) return nein(sicht.hinweis);
  return { ok: true, belohnung: sicht.belohnung, passtNicht: sicht.passtNicht };
}

/** Erfüllt den Auftrag: Bei 'liefern' werden die Waren genommen, die Belohnung kommt ins Lager – so viel davon
    hineinpasst. → { ok, belohnung (was wirklich ins Lager kam), uebrig ({ ware: n } was nicht mehr passte, oder null) }
    oder { ok: false, grund: 'unbekannt' | 'nicht-erfuellbar' } */
export function erfuelle(z, id) {
  const p = kannErfuellen(z, id);
  if (!p.ok) return p;
  const a = stand(z), takt = z.zeit.takt;
  const o = a.offen.find(o => o.id === id), def = DEF.get(o.schluessel);
  const sicht = ansicht(z, o);
  if (def.art === 'liefern') {
    const kosten = {};
    def.ziele.forEach((ziel, i) => { if (ziel.art === 'ware') kosten[ziel.ware] = (kosten[ziel.ware] || 0) + o.ziele[i].soll; });
    if (!nimm(z, kosten)) return nein('nicht-erfuellbar');
  }
  const erhalten = {};
  let uebrig = null;
  for (const ware in o.belohnung) {
    const rein = gib(z, ware, o.belohnung[ware]) || 0;
    if (rein > 0) erhalten[ware] = rein;
    if (rein < o.belohnung[ware]) (uebrig ||= {})[ware] = o.belohnung[ware] - rein;
  }
  a.offen.splice(a.offen.indexOf(o), 1);
  a.erledigt++;
  zaehler(z).erfuellt++;
  if (o.erste) a.schritt = Math.max(a.schritt, ERSTE_SCHRITTE.indexOf(def)) + 1;
  else if (!o.nachgeholt) a.frei.push(takt + R.neuNachErfuellt);
  bus.melde('auftrag-erfuellt', { auftrag: sicht, belohnung: erhalten, uebrig });
  if (o.erste) { ersteSchritte(z, a); fuelleTafel(z, a, takt); }   // der nächste Schritt hängt sofort aus
  return { ok: true, belohnung: erhalten, uebrig };
}

/** Darf der Auftrag abgelehnt werden? Die „Ersten Schritte“ nicht. Verändert nichts. */
export function kannAblehnen(z, id) {
  const o = z.auftraege && Array.isArray(z.auftraege.offen) ? z.auftraege.offen.find(o => o.id === id) : null;
  if (!o) return nein('unbekannt');
  if (o.erste) return nein('nicht-ablehnbar');
  return { ok: true };
}

/** Lehnt einen Auftrag ab. Der Platz an der Tafel füllt sich nach einem halben Tag wieder. */
export function lehneAb(z, id) {
  const p = kannAblehnen(z, id);
  if (!p.ok) return p;
  const a = stand(z);
  const i = a.offen.findIndex(o => o.id === id), nachgeholt = !!a.offen[i].nachgeholt;
  a.offen.splice(i, 1);
  if (!nachgeholt) a.frei.push(z.zeit.takt + R.neuNachAbgelehnt);   // ein nachgeholter Schritt belegt keinen Platz
  zaehler(z).abgelehnt++;
  return { ok: true };
}
