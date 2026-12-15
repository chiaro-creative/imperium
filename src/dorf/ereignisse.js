/* Kleine Ereignisse im Dorf (KONZEPT 14.4): Takt, Auswahl, Wirkung. Reine Spiellogik ohne Browser.
   Daten: daten/ereignisse.js · Texte: texte/ereignisse.js · Anzeige: ui/ereignis.js, grafik/ereignis-figur.js
   Beschreibung und Schnittstellen: doku/ereignisse.md

   Ablauf:
   - Alle 3 bis 6 Minuten Spielzeit (EREIGNIS_REGELN.abstand, gewürfelt aus der eigenen Saat, die beim ersten Zugriff aus
     z.saat abgeleitet wird – der Spielzufall z.saat wird dabei NICHT weitergedreht) erscheint eine Figur mit Zeichen.
   - Immer nur eines. Die Uhr bis zum nächsten läuft erst, wenn das vorige vorbei ist.
   - Nach einem Spieltag (EREIGNIS_REGELN.dauer) geht die Figur einfach – ohne Folgen.
   - Nicht im Tutorial (z.statistik.bedienung.tutorial ist eine Zahl), nicht in den ersten zehn Minuten eines neuen Spiels,
     nicht während Überfall (angekündigt oder im Gange) oder Kampf vor einer Siedlung, nicht, solange die Bedienung
     ereignisHaken.warten() sagt (Weltkarte, Kampfbild, Tutorial-Kapitel) und nicht während ereignisRuhe (Abwesenheit):
     Dann stehen beide Uhren still – es wartet.
   - Wahl: Preis wird genommen, Nutzen gegeben, Meldung 'dorf-ereignis' { schluessel, wahl, auffaellig? } (KONZEPT 14.9).
     „Nein danke“ und Ablauf melden 'dorf-ereignis-vorbei' { schluessel, grund: 'nein' | 'abgelaufen' }.

   Im Zustand (angelegt beim ersten Zugriff mit stand(z), alte Spielstände haben es nicht):
     z.ereignisse = {
       saat,          eigener Zufall (Mulberry, wie kern/zufall.js)
       naechstIn,     Takte bis zum nächsten Ereignis (läuft nur, solange keines offen ist und nichts wartet)
       offen:         null oder { schluessel, rest (Takte bis es geht), stufe (Forum-Stufe beim Erscheinen),
                                  ort: { kx, ky, x, y, gebaeude }, wahlen: [ { nr, kosten, waren, bau?, zuzug?, freude? } ] }
       letzte:        [ schluessel ] die letzten (kommen nicht gleich wieder)
       zahl,          so viele sind erschienen
       gewaehlt       so viele wurden angenommen (eine der zwei Wahlen)
     } */

import { KACHEL, KARTE } from '../kern/konstanten.js';
import { bus } from '../kern/bus.js';
import { festerZufall } from '../kern/zufall.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { baufeld, gebaeudeAuf, inKarte, imBaufeld } from '../kern/raster.js';
import { erzeugeEinwohner } from '../kern/zustand.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { EREIGNISSE, EREIGNIS_REGELN, MASS, ereignisDef } from '../daten/ereignisse.js';
import { menge, hat, nimm, gib, platz, fehlt } from './lager.js';
import { einwohnerZahl, wohnplaetze } from './einwohner.js';
import { gibZufriedenheitAufZeit } from './zufriedenheit.js';
import { istAbwesend } from '../kern/abwesenheit.js';

const R = EREIGNIS_REGELN;
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

/** Die Bedienung hängt sich hier ein: warten() → true hält beide Uhren an (Weltkarte, Kampfbild, Tutorial). */
export const ereignisHaken = { warten: null };

/* Abwesenheit (KONZEPT 14.7): Während das Dorf „ohne dich“ weiterläuft, entstehen keine Ereignisse und keines läuft ab. */
let ruhe = false;
/** setzeEreignisRuhe(true) vor dem Nachrechnen der Abwesenheit, danach setzeEreignisRuhe(false). */
export function setzeEreignisRuhe(an) { ruhe = !!an; }

/* ------------------------------------------------------------------ Zustand */

const START_TAKT = Math.round(0.02 * TAKTE_PRO_TAG);       // daten/zeit.js startUhr: so beginnt jedes neue Spiel

/* Zahl 0 … 1 aus der eigenen Saat; dreht sie weiter (gleiche Schritte wie kern/zufall.js). */
function wurf(e) {
  const w = festerZufall(e.saat)();
  e.saat = (e.saat + 0x6D2B79F5) | 0;
  return w;
}
const ganz = (e, n) => Math.floor(wurf(e) * n);
const abstand = e => R.abstand[0] + ganz(e, R.abstand[1] - R.abstand[0] + 1);

/** Die eigenen Felder; legt sie beim ersten Zugriff an (neues Spiel, alter Spielstand). */
export function stand(z) {
  let e = z.ereignisse;
  if (obj(e) && zahl(e.saat) && zahl(e.naechstIn) && Array.isArray(e.letzte)) {
    if (e.offen !== null && !gueltigOffen(e.offen)) e.offen = null;
    return e;
  }
  e = z.ereignisse = { saat: ((z.saat | 0) ^ 0x5EED1404) | 0, naechstIn: 0, offen: null, letzte: [], zahl: 0, gewaehlt: 0 };
  const seit = Math.max(0, (z.zeit?.takt || 0) - START_TAKT);
  e.naechstIn = Math.max(R.ersteNach - seit + ganz(e, R.ersteStreuung + 1), abstand(e));
  return e;
}

function gueltigOffen(o) {
  return obj(o) && !!ereignisDef(o.schluessel) && zahl(o.rest) && obj(o.ort) && zahl(o.ort.x) && zahl(o.ort.y) && Array.isArray(o.wahlen) && o.wahlen.length >= 2;
}

/* ------------------------------------------------------------------ Lage des Dorfs */

const fertig = g => g.status !== 'bau';

/** Laufender Bau oder Ausbau mit der längsten Restzeit (dorthin geht eine Wahl „Bau schneller“) oder null. */
export function laufenderBau(z) {
  let best = null;
  for (const g of z.gebaeude) {
    if ((g.status !== 'bau' && g.status !== 'ausbau') || !(g.rest > 0)) continue;
    if (!best || g.rest > best.rest) best = g;
  }
  return best;
}

/** Hilfe für die Bedingungen in daten/ereignisse.js. */
export function lageFuer(z) {
  const stufe = Math.max(1, Math.min(8, z.forum?.stufe || 1));
  const da = new Set();
  for (const g of z.gebaeude) if (fertig(g)) da.add(g.typ);
  const bau = laufenderBau(z);
  return {
    stufe, mass: MASS[stufe] || 1,
    hat: typ => da.has(typ),
    menge: ware => menge(z, ware),
    bauLaeuft: !!bau && bau.rest >= 300,
    wohnFrei: wohnplaetze(z) > einwohnerZahl(z)
  };
}

/* Menge auf der Forum-Stufe: unter 10 ganz, darüber auf 5 gerundet. */
function skaliere(n, mass) {
  const w = n * mass;
  return w < 10 ? Math.max(1, Math.round(w)) : Math.round(w / 5) * 5;
}
function skaliereWaren(waren, mass) {
  const aus = {};
  for (const w in waren || {}) aus[w] = skaliere(waren[w], mass);
  return aus;
}

/** Die Wahlen eines Ereignisses, wie sie jetzt aussähen (höchstens zwei, Mengen auf der Forum-Stufe). */
export function wahlenFuer(z, def, h = lageFuer(z)) {
  const aus = [];
  def.wahlen.forEach((w, nr) => {
    if (aus.length >= 2) return;
    let gilt = true;
    try { gilt = !w.wenn || !!w.wenn(z, h); } catch { gilt = false; }
    if (!gilt) return;
    const v = { nr, kosten: skaliereWaren(w.kosten, h.mass), waren: skaliereWaren(w.waren, h.mass) };
    if (w.bau) v.bau = Math.min(R.baumax, w.bau);
    if (w.zuzug) v.zuzug = 1;
    if (w.freude) v.freude = { punkte: Math.min(R.freudeMax, w.freude.punkte), takte: Math.round(w.freude.tage * TAKTE_PRO_TAG) };
    aus.push(v);
  });
  return aus;
}

/** Könnte dieses Ereignis jetzt erscheinen? */
export function passt(z, def, h = lageFuer(z)) {
  if (!def || h.stufe < (def.ab || 1)) return false;
  try { if (def.wenn && !def.wenn(z, h)) return false; } catch { return false; }
  return wahlenFuer(z, def, h).length >= 2;
}

/** Alle Ereignisse, die jetzt erscheinen könnten (Schlüssel). */
export function moegliche(z) {
  const h = lageFuer(z);
  return EREIGNISSE.filter(d => passt(z, d, h)).map(d => d.schluessel);
}

/** Muss gerade gewartet werden? → Grund oder null: 'ruhe' | 'tutorial' | 'ueberfall' | 'kampf' | 'bedienung'
    (Die ersten zehn Minuten eines neuen Spiels regelt die erste Uhr in stand().) */
export function wartegrund(z) {
  if (ruhe || istAbwesend(z)) return 'ruhe';        // „Während du weg warst“ (KONZEPT 14.7): kein Besuch kommt, keiner geht
  if (typeof z.statistik?.bedienung?.tutorial === 'number') return 'tutorial';
  const w = z.welt;
  if (w && w.ueberfall) return 'ueberfall';
  if (w && w.feldzug && w.feldzug.phase === 'gefecht') return 'kampf';
  try { if (ereignisHaken.warten && ereignisHaken.warten()) return 'bedienung'; } catch { /* Bedienung kaputt: nicht warten */ }
  return null;
}

/* ------------------------------------------------------------------ Ort der Figur */

const ORT_TYPEN = {
  forum: ['forum'], markt: ['marktplatz', 'forum'], taverne: ['taverne', 'forum'], feld: ['weizenfeld', 'weinberg', 'olivenhain', 'forum'],
  haus: ['haus', 'forum'], baeckerei: ['baeckerei', 'forum'], steinbruch: ['steinbruch', 'forum'], hafen: ['hafen', 'forum'],
  wald: ['holzfaeller', 'forum'], baustelle: [], ufer: []
};

/* Freie Kachel neben einem Gebäude: erst die Reihe unter ihm (vor der Tür), dann darüber, dann die Seiten. */
function kachelNeben(z, g, versatz) {
  const def = GEBAEUDE[g.typ];
  const liste = [];
  for (let i = -1; i <= def.b; i++) liste.push([g.x + i, g.y + def.t]);
  for (let i = -1; i <= def.b; i++) liste.push([g.x + i, g.y - 1]);
  for (let j = 0; j < def.t; j++) liste.push([g.x - 1, g.y + j], [g.x + def.b, g.y + j]);
  const n = liste.length;
  /* Am liebsten auf einer Straße und so, dass kein Gebäude davor (südlich) die Figur verdeckt; sonst nur frei */
  for (const streng of [2, 1, 0]) {
    for (let k = 0; k < n; k++) {
      const [x, y] = liste[(k + versatz) % n];
      if (!frei(z, x, y, g.typ === 'hafen')) continue;
      if (streng >= 1 && (gebaeudeAuf(z, x, y + 1) || gebaeudeAuf(z, x, y + 2))) continue;
      if (streng >= 2 && !z.wege[x + ',' + y]) continue;
      return { kx: x, ky: y };
    }
  }
  return null;
}

/* Darf die Figur auf dieser Kachel stehen? Kein Gebäude, auf der Karte, im Baufeld (am Hafen: auch am Ufer). */
function frei(z, x, y, ufer = false) {
  if (!inKarte(x, y) || gebaeudeAuf(z, x, y)) return false;
  return imBaufeld(z, x, y) || (ufer && y < KARTE);
}

/* Freie Kachel in der Nähe eines Punkts (Spirale nach außen), wenn möglich ohne Gebäude direkt davor. */
function kachelNah(z, kx, ky, ufer = false) {
  for (const streng of [1, 0]) {
    for (let r = 0; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = kx + dx, y = ky + dy;
        if (!frei(z, x, y, ufer)) continue;
        if (streng && (gebaeudeAuf(z, x, y + 1) || gebaeudeAuf(z, x, y + 2))) continue;
        return { kx: x, ky: y };
      }
    }
  }
  return null;
}

/** Wo steht die Figur dieses Ereignisses? → { kx, ky, x, y (Fußpunkt in Weltpixeln), gebaeude (ID oder null) } */
export function findeOrt(z, def, versatz = 0) {
  const f = baufeld(z);
  let k = null, gid = null;
  if (def.ort === 'baustelle') {
    const b = laufenderBau(z);
    if (b) { k = kachelNeben(z, b, versatz); gid = b.id; }
  } else if (def.ort === 'ufer') {
    k = kachelNah(z, 21, KARTE - 1, true);          // die Uferwiese am Fluss, links neben dem Platz des Hafens
  } else if (def.ort === 'wald') {
    /* am Rand des Baufelds, auf der Seite, die dem Holzfäller am nächsten ist (dahinter steht der Wald) */
    const h = z.gebaeude.find(g => g.typ === 'holzfaeller' && fertig(g));
    if (h) {
      const mx = h.x + GEBAEUDE.holzfaeller.b / 2, my = h.y + GEBAEUDE.holzfaeller.t / 2;
      const seiten = [[f.x0, Math.round(my), mx - f.x0], [f.x1, Math.round(my), f.x1 - mx], [Math.round(mx), f.y0, my - f.y0]];
      seiten.sort((a, b) => a[2] - b[2]);
      k = kachelNah(z, seiten[0][0], seiten[0][1]);
      gid = h.id;
    }
  }
  if (!k) {
    for (const typ of ORT_TYPEN[def.ort] || ['forum']) {
      const kandidaten = z.gebaeude.filter(g => g.typ === typ && fertig(g));
      if (!kandidaten.length) continue;
      const g = kandidaten[versatz % kandidaten.length];
      k = kachelNeben(z, g, versatz);
      if (k) { gid = g.id; break; }
    }
  }
  if (!k) {
    const forum = z.gebaeude.find(g => g.typ === 'forum');
    k = (forum && kachelNeben(z, forum, versatz)) || kachelNah(z, Math.round((f.x0 + f.x1) / 2), f.y1) || { kx: f.x0, ky: f.y1 };
    gid = forum ? forum.id : null;
  }
  return { kx: k.kx, ky: k.ky, x: (k.kx + 0.5) * KACHEL, y: (k.ky + 0.75) * KACHEL, gebaeude: gid };
}

/* ------------------------------------------------------------------ Takt */

/** Ein Takt (aus kern/spiel.js spielTakt). */
export function taktEreignisse(z) {
  const e = stand(z);
  if (wartegrund(z)) return;
  if (e.offen) {
    if (--e.offen.rest <= 0) beende(z, e, 'abgelaufen');
    else if (z.zeit.takt % 50 === 0 && gebaeudeAuf(z, e.offen.ort.kx, e.offen.ort.ky)) {
      e.offen.ort = findeOrt(z, ereignisDef(e.offen.schluessel), e.zahl);     // dort wurde inzwischen gebaut
    }
    return;
  }
  if (--e.naechstIn > 0) return;
  const liste = moegliche(z).filter(s => !e.letzte.includes(s));
  if (!liste.length) { e.naechstIn = R.nochmalNach; return; }
  starte(z, liste[ganz(e, liste.length)]);
}

/** Lässt ein Ereignis erscheinen (auch zum Prüfen). erzwinge: auch wenn die Bedingung nicht gilt (die Wahlen kommen dann
    aus allen, deren wenn gilt, notfalls aus den ersten zwei). → { ok, offen } */
export function starte(z, schluessel, { erzwinge = false } = {}) {
  const e = stand(z), def = ereignisDef(schluessel);
  if (!def) return nein('unbekannt');
  const h = lageFuer(z);
  if (!erzwinge && !passt(z, def, h)) return nein('passt-nicht');
  let wahlen = wahlenFuer(z, def, h);
  if (wahlen.length < 2) {
    const alle = def.wahlen.map((w, nr) => ({ ...w, wenn: undefined, nr }));
    wahlen = wahlenFuer(z, { ...def, wahlen: alle }, h);
  }
  if (e.offen) beende(z, e, 'abgelaufen');
  e.zahl++;
  e.offen = { schluessel, rest: R.dauer, stufe: h.stufe, ort: findeOrt(z, def, e.zahl), wahlen };
  e.letzte = [schluessel, ...e.letzte.filter(s => s !== schluessel)].slice(0, R.nichtWieder);
  e.naechstIn = abstand(e);
  bus.melde('dorf-ereignis-neu', { schluessel });
  return { ok: true, offen: e.offen };
}

function beende(z, e, grund) {
  const s = e.offen && e.offen.schluessel;
  e.offen = null;
  if (s) bus.melde('dorf-ereignis-vorbei', { schluessel: s, grund });
}

/* ------------------------------------------------------------------ Wählen */

/** Das offene Ereignis mit allem für die Anzeige, oder null.
    → { schluessel, def, rest, ort, wahlen: [ { nr, kosten, waren, bau?, zuzug?, freude?, ok, grund?, fehlt?, bauZiel? } ] } */
export function offenesEreignis(z) {
  const e = stand(z);
  if (!e.offen) return null;
  const def = ereignisDef(e.offen.schluessel);
  return { schluessel: e.offen.schluessel, def, rest: e.offen.rest, ort: e.offen.ort, stufe: e.offen.stufe,
    wahlen: e.offen.wahlen.map(w => ({ ...w, ...kannWaehlen(z, w) })) };
}

/** Geht diese Wahl gerade? → { ok, grund?, fehlt?, bauZiel? }
    Gründe: 'fehlt' (fehlt { ware: n }), 'lager-voll' (ware), 'kein-bau', 'kein-wohnplatz'. */
export function kannWaehlen(z, w) {
  const bauZiel = w.bau ? laufenderBau(z) : null;
  if (!hat(z, w.kosten || {})) return nein('fehlt', { fehlt: fehlt(z, w.kosten || {}), bauZiel });
  for (const ware in w.waren || {}) {
    const zurueck = (w.kosten || {})[ware] || 0;
    if (platz(z, ware) + zurueck < w.waren[ware]) return nein('lager-voll', { ware, bauZiel });
  }
  if (w.bau && !bauZiel) return nein('kein-bau');
  if (w.zuzug && !(wohnplaetze(z) > einwohnerZahl(z))) return nein('kein-wohnplatz');
  return { ok: true, bauZiel };
}

/** Nimmt eine der zwei Wahlen an (nr = Nummer aus daten/ereignisse.js, wie in offen.wahlen). → { ok, grund?, … } */
export function waehle(z, nr) {
  const e = stand(z);
  if (!e.offen) return nein('kein-ereignis');
  const w = e.offen.wahlen.find(v => v.nr === nr);
  if (!w) return nein('unbekannt');
  const p = kannWaehlen(z, w);
  if (!p.ok) return p;
  nimm(z, w.kosten || {});
  for (const ware in w.waren || {}) gib(z, ware, w.waren[ware]);
  if (w.bau && p.bauZiel) p.bauZiel.rest = Math.max(1, p.bauZiel.rest - w.bau);
  if (w.freude) gibZufriedenheitAufZeit(z, w.freude.punkte, w.freude.takte, 'ereignis');
  let neu = null;
  if (w.zuzug) {
    neu = erzeugeEinwohner(z, e.offen.ort.x, e.offen.ort.y);              // die Figur bleibt und wird Einwohner
    bus.melde('einwohner-zugezogen', { einwohner: neu });
  }
  const def = ereignisDef(e.offen.schluessel);
  const schluessel = e.offen.schluessel;
  e.offen = null;
  e.gewaehlt = (e.gewaehlt || 0) + 1;
  const daten = { schluessel, wahl: nr };
  if (def.auffaellig) daten.auffaellig = true;
  bus.melde('dorf-ereignis', daten);
  return { ok: true, schluessel, wahl: nr, waren: { ...(w.waren || {}) }, kosten: { ...(w.kosten || {}) }, bau: w.bau || 0,
    bauZiel: p.bauZiel ? p.bauZiel.id : null, freude: w.freude || null, einwohner: neu ? neu.id : null };
}

/** „Nein danke“: Die Figur geht, nichts kostet etwas. */
export function lehneAb(z) {
  const e = stand(z);
  if (!e.offen) return nein('kein-ereignis');
  beende(z, e, 'nein');
  return { ok: true };
}
