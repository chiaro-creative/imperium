/* Der Spielzustand: EIN einfaches Objekt (nur Zahlen, Texte, Listen, Objekte – kein Code, keine Klassen).
   Nur er wird gespeichert. Der genaue Aufbau steht in ARCHITEKTUR.md. */

import { KACHEL, STAND_VERSION } from './konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { START } from '../daten/start.js';
import { ZEIT } from '../daten/zeit.js';
import { TAKTE_PRO_TAG } from './zeit.js';
import { FORUM_MAX } from '../daten/forum.js';
import { neueWelt, richteWeltEin } from '../welt/welt.js';
import { neueAufstellungen, richteAufstellungenEin } from '../dorf/aufstellung.js';
import { richteHafenEin } from '../dorf/hafen.js';
import { richteUebernahmeEin } from '../dorf/uebernahme.js';
import { festerZufall } from './zufall.js';
import { waehleName } from '../daten/namen.js';
import { STAERKEN, STAERKEN_IDS, istStaerke } from '../daten/staerken.js';

/** Neue eindeutige Nummer für Gebäude, Einwohner, Aufträge. */
export function neueId(z) { return z.naechsteId++; }

/** MUSS nach jeder Änderung an z.gebaeude oder z.wege aufgerufen werden (Raster und Grafik merken es daran). */
export function geaendert(z) { z.rev = (z.rev || 0) + 1; }

/** Legt ein Gebäude an (ohne Prüfung, ohne Kosten). status: 'bau' oder 'aktiv'. */
export function erzeugeGebaeude(z, typ, x, y, status = 'aktiv') {
  const def = GEBAEUDE[typ];
  if (!def) throw new Error('Unbekanntes Gebäude: ' + typ);
  const g = {
    id: neueId(z), typ, x, y, stufe: 1,
    status,                                   // 'bau' | 'aktiv' | 'umzug' | 'ausbau' | 'beschaedigt'
    rest: status === 'bau' ? def.bauzeit : 0, // Takte bis der Status endet
    an: true,                                 // Betrieb läuft (Spieler kann pausieren)
    arbeiter: []                              // Einwohner-IDs
  };
  z.gebaeude.push(g);
  geaendert(z);
  return g;
}

/** Legt einen Einwohner an. x, y in Weltpixeln (Fußpunkt). */
export function erzeugeEinwohner(z, x, y) {
  const e = {
    id: neueId(z), x, y,
    richtung: 0,            // 0 unten, 1 links, 2 rechts, 3 oben
    aktion: 'steht',        // 'steht' | 'geht' | 'arbeitet' | 'traegt' | 'schlaeft' | 'plaudert' | 'zieht-weg'
    traegt: null,           // Waren-ID, die er sichtbar trägt
    rolle: 'frei',          // 'frei' | 'arbeiter' | 'soldat'
    einheit: null,          // bei Soldaten: Schlüssel aus daten/einheiten.js
    arbeit: null,           // Gebäude-ID des Arbeitsplatzes
    heim: null,             // Gebäude-ID des Hauses
    aussehen: z.naechsteId % 8, // 0 … 7, bleibt gleich
    sichtbar: true,         // false = gerade in einem Gebäude
    name: null,             // römischer Name (daten/namen.js), möglichst einmalig im Dorf
    staerke: null,          // genau eine Stärke (daten/staerken.js)
    fest: null              // Gebäude-ID, wenn der Spieler ihn dort fest eingeteilt hat (dorf/zuweisung.js)
  };
  vergibNameUndStaerke(z, e);
  z.einwohner.push(e);
  return e;
}

/* Name und Stärke kommen aus einem Nebenstrom des Spielzufalls: abgeleitet aus z.saat und der Nummer des
   Einwohners, ohne z.saat weiterzudrehen. So ist alles deterministisch (gleicher Stand → gleiche Namen), und
   der übrige Ablauf des Spiels (Zuzug, Wege, Überfälle) bleibt genau wie vor der Einführung der Namen. */
function vergibNameUndStaerke(z, e) {
  const rnd = festerZufall(((z.saat | 0) ^ Math.imul(e.id | 0, 0x9E3779B1)) | 0);
  if (typeof e.name !== 'string' || !e.name) {
    const vergeben = new Set();
    for (const a of alleLeute(z)) if (a !== e && typeof a.name === 'string') vergeben.add(a.name);
    e.name = waehleName(e.aussehen, rnd, vergeben);
  }
  if (!istStaerke(e.staerke)) {
    let summe = 0;
    for (const id of STAERKEN_IDS) summe += STAERKEN[id].gewicht;
    let w = rnd() * summe;
    e.staerke = STAERKEN_IDS[STAERKEN_IDS.length - 1];
    for (const id of STAERKEN_IDS) { w -= STAERKEN[id].gewicht; if (w < 0) { e.staerke = id; break; } }
  }
}

/* Alle Einwohner samt der Soldaten, die gerade im Feldzug unterwegs sind, und der Späher (welt/welt.js). */
function alleLeute(z) {
  let fz = z.welt && z.welt.feldzug && Array.isArray(z.welt.feldzug.leute) ? z.welt.feldzug.leute : [];
  if (z.welt && Array.isArray(z.welt.spaeher)) fz = fz.concat(z.welt.spaeher.filter(s => s && s.einwohner && typeof s.einwohner === 'object').map(s => s.einwohner));
  return Array.isArray(z.einwohner) ? z.einwohner.concat(fz) : fz;
}

/** Ein frisches Spiel. */
export function neuerZustand(saat = 20261213) {
  const z = {
    version: STAND_VERSION,
    saat,
    naechsteId: 1,
    rev: 0,
    zeit: { takt: Math.round(ZEIT.startUhr * TAKTE_PRO_TAG) },
    forum: { stufe: 1 },
    lager: { ...START.lager },
    gebaeude: [],
    wege: {},                 // { "x,y": 1 }
    einwohner: [],
    zufriedenheit: { wert: 60, essen: 60, sicherheit: 50, vergnuegen: 50 },
    auftraege: { offen: [], erledigt: 0 },
    statistik: {},
    aufstellungen: neueAufstellungen()   // drei gespeicherte Lagen des Dorfs (dorf/aufstellung.js)
  };
  for (const g of START.gebaeude) erzeugeGebaeude(z, g.typ, g.x, g.y, 'aktiv');
  for (const [x, y] of START.wege) z.wege[x + ',' + y] = 1;
  for (let i = 0; i < START.einwohner; i++) {
    erzeugeEinwohner(z, (22 + i * 1.6) * KACHEL, 28 * KACHEL + KACHEL / 2);
  }
  z.welt = neueWelt(z);       // Völker, Überfälle, Feldzug (welt/welt.js)
  geaendert(z);
  return z;
}

export function gebaeudeNachId(z, id) { return z.gebaeude.find(g => g.id === id) || null; }
export function einwohnerNachId(z, id) { return z.einwohner.find(e => e.id === id) || null; }

/** Bringt einen geladenen Spielstand auf den heutigen Aufbau. Unbekannte/zu neue Stände → null.
    Die Version bleibt dabei, wie sie ist: Einen Stand der Version 1 hebt erst die Übernahme an (dorf/uebernahme.js). */
export function migriere(z) {
  const zahl = v => typeof v === 'number' && Number.isFinite(v);
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(z) || !Array.isArray(z.gebaeude)) return null;
  if (!(z.version >= 1) || z.version > STAND_VERSION) return null;
  /* Gebäude: kaputte Einträge und unbekannte Typen fallen weg; ohne Forum ist es kein Spielstand */
  z.gebaeude = z.gebaeude.filter(g => obj(g) && GEBAEUDE[g.typ] && zahl(g.id) && Number.isInteger(g.x) && Number.isInteger(g.y));
  const forum = z.gebaeude.filter(g => g.typ === 'forum');
  if (forum.length !== 1) return null;
  for (const g of z.gebaeude) {
    if (!['bau', 'aktiv', 'umzug', 'ausbau', 'beschaedigt'].includes(g.status)) g.status = 'aktiv';
    if (!zahl(g.rest) || g.rest < 0) g.rest = 0;
    if (!Number.isInteger(g.stufe) || g.stufe < 1) g.stufe = 1;
    if (typeof g.an !== 'boolean') g.an = true;
    if (!Array.isArray(g.arbeiter)) g.arbeiter = [];
  }
  if (!obj(z.zeit) || !zahl(z.zeit.takt) || z.zeit.takt < 0) z.zeit = { ...(obj(z.zeit) ? z.zeit : {}), takt: Math.round(ZEIT.startUhr * TAKTE_PRO_TAG) };
  if (!obj(z.forum)) z.forum = {};
  const stufe = Math.round(Number(z.forum.stufe));
  z.forum.stufe = Math.max(1, Math.min(FORUM_MAX, Number.isFinite(stufe) ? stufe : 1));
  if (!zahl(z.saat)) z.saat = 20261213;
  z.rev = (zahl(z.rev) ? z.rev : 0) + 1;
  if (!obj(z.wege)) z.wege = {};
  if (!Array.isArray(z.einwohner)) z.einwohner = [];
  z.einwohner = z.einwohner.filter(e => obj(e) && zahl(e.id) && zahl(e.x) && zahl(e.y));
  if (!obj(z.lager)) z.lager = {};
  for (const ware in z.lager) if (!zahl(z.lager[ware]) || z.lager[ware] < 0) z.lager[ware] = 0;
  if (!obj(z.auftraege) || !Array.isArray(z.auftraege.offen)) z.auftraege = { offen: [], erledigt: 0 };
  if (!obj(z.zufriedenheit) || !zahl(z.zufriedenheit.wert)) z.zufriedenheit = { wert: 60, essen: 60, sicherheit: 50, vergnuegen: 50 };
  if (!obj(z.statistik)) z.statistik = {};
  /* Verweise auf verschwundene Gebäude oder Einwohner lösen */
  const gIds = new Set(z.gebaeude.map(g => g.id)), eIds = new Set(z.einwohner.map(e => e.id));
  for (const e of z.einwohner) {
    if (e.arbeit != null && !gIds.has(e.arbeit)) { e.arbeit = null; if (e.rolle === 'arbeiter') e.rolle = 'frei'; }
    if (e.heim != null && !gIds.has(e.heim)) e.heim = null;
  }
  for (const g of z.gebaeude) g.arbeiter = g.arbeiter.filter(id => eIds.has(id));
  /* Welt (Völker, Überfälle, Feldzug): alte Spielstände ohne z.welt bekommen sie hier nachgerüstet */
  richteWeltEin(z);
  /* Aufstellungen (dorf/aufstellung.js): alte Spielstände bekommen drei leere Plätze */
  richteAufstellungenEin(z);
  /* Hafen (seit 15.12.2026): steht an seinem festen Platz und hat seine Straße; alte Stände haben keinen – der Fluss ist einfach da */
  richteHafenEin(z);
  richteUebernahmeEin(z);
  /* Namen, Stärken und feste Einteilung (seit 14.12.2026): alte Stände bekommen Namen und Stärke nachgerüstet,
     eine feste Einteilung gilt nur für ein Gebäude, das es noch gibt */
  for (const e of alleLeute(z)) {
    if (!obj(e)) continue;
    if (typeof e.name !== 'string' || !e.name) e.name = null;
    vergibNameUndStaerke(z, e);
    if (e.fest != null && (!zahl(e.fest) || !gIds.has(e.fest) || (e.rolle !== 'frei' && e.rolle !== 'arbeiter'))) e.fest = null;
    if (e.fest === undefined) e.fest = null;
  }
  /* Nächste Nummer immer größer als alle vergebenen */
  let groesste = 0;
  for (const g of z.gebaeude) groesste = Math.max(groesste, g.id);
  for (const e of z.einwohner) groesste = Math.max(groesste, e.id);
  for (const e of z.welt.feldzug ? z.welt.feldzug.leute : []) groesste = Math.max(groesste, e.id);   // ausgerückte Soldaten
  for (const s of z.welt.spaeher || []) if (obj(s) && obj(s.einwohner) && zahl(s.einwohner.id)) groesste = Math.max(groesste, s.einwohner.id);   // Späher unterwegs
  for (const a of z.auftraege.offen) if (obj(a) && zahl(a.id)) groesste = Math.max(groesste, a.id);
  if (!zahl(z.naechsteId) || z.naechsteId <= groesste) z.naechsteId = groesste + 1;
  return z;
}
