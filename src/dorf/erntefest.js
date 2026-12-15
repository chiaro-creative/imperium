/* Erntefest (KONZEPT 14.8): einmal je Spieljahr im Herbst, Knopf am Forum. Kostet Brot und Wein (mit der Dorfgröße
   steigend), hebt die Zufriedenheit für drei Tage um 15; so lange stehen Tische und ein paar Feiernde am Forum
   (grafik/erntefest.js). Zahlen: daten/jahreszeiten.js (fest). Reine Spiellogik ohne Browser.

   Zustand z.erntefest (fehlt in alten Spielständen – wird beim ersten Fest angelegt, stand(z)):
     { jahr (Spieljahr des letzten Fests, 0 = noch nie), bis (Takt, bis zu dem es wirkt), zahl (wie viele Feste bisher) }
   Ereignis 'erntefest' { jahr } (KONZEPT 14.9; die Chronik schreibt es auf). */

import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';
import { JAHRESZEITEN } from '../kern/konstanten.js';
import { zeitInfo, TAKTE_PRO_TAG } from '../kern/zeit.js';
import { bus } from '../kern/bus.js';
import { menge, nimm } from './lager.js';

const FEST = JAHRESZEITEN_REGELN.fest;
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
/* wie geaendert() in kern/zustand.js – hier selbst, damit zufriedenheit.js dieses Modul ohne Kreis laden kann */
const geaendert = z => { z.rev = (z.rev || 0) + 1; };

/** Der eigene Zustand, beim ersten Zugriff angelegt und repariert. */
export function stand(z) {
  if (!obj(z.erntefest)) z.erntefest = { jahr: 0, bis: 0, zahl: 0 };
  const s = z.erntefest;
  if (!zahl(s.jahr)) s.jahr = 0;
  if (!zahl(s.bis)) s.bis = 0;
  if (!zahl(s.zahl)) s.zahl = 0;
  return s;
}

/* Einwohner im Dorf (ohne die, die gerade fort sind) */
function einwohner(z) {
  let n = 0;
  for (const e of z.einwohner || []) if (!e.fort) n++;
  return n;
}

/** Was das Fest jetzt kostet: { brot, wein } (aufgerundet, mit der Zahl der Einwohner steigend). */
export function festPreis(z) {
  const n = einwohner(z), aus = {};
  const brot = Math.ceil(FEST.brotGrund + n * FEST.brotJeEinwohner - 1e-9);
  const wein = Math.ceil(FEST.weinGrund + n * FEST.weinJeEinwohner - 1e-9);
  if (brot > 0) aus.brot = brot;
  if (wein > 0) aus.wein = wein;
  return aus;
}

/** Läuft gerade ein Fest? (verändert nichts) */
export function festLaeuft(z) {
  const s = z.erntefest;
  return obj(s) && zahl(s.bis) && s.bis > z.zeit.takt;
}

/** Wie viel das Fest gerade zur Zufriedenheit gibt (0 oder FEST.zufriedenheit). Für dorf/zufriedenheit.js. */
export function festBonus(z) { return festLaeuft(z) ? FEST.zufriedenheit : 0; }

/** Ist Festzeit? (Herbst und Forum hoch genug – dann zeigt das Forum den Knopf, auch wenn schon gefeiert wurde.) */
export function festZeit(z) {
  return (z.forum?.stufe || 1) >= FEST.abForum && zeitInfo(z).jahreszeit === FEST.jahreszeit;
}

/** Kann jetzt gefeiert werden? Verändert nichts.

    → { ok: true, preis, jahr } oder { ok: false, grund, … } – Gründe in dieser Reihenfolge:
      'forum-stufe' (abForum), 'kein-herbst' (jahreszeit: Name der Jahreszeit jetzt), 'schon-gefeiert' (jahr),
      'zu-teuer' (fehlt { ware: n }, preis) */
export function kannFeiern(z) {
  const zi = zeitInfo(z);
  if ((z.forum?.stufe || 1) < FEST.abForum) return nein('forum-stufe', { abForum: FEST.abForum });
  if (zi.jahreszeit !== FEST.jahreszeit) return nein('kein-herbst', { jahreszeit: JAHRESZEITEN[zi.jahreszeit] });
  if (obj(z.erntefest) && z.erntefest.jahr === zi.jahr) return nein('schon-gefeiert', { jahr: zi.jahr });
  const preis = festPreis(z), fehlt = {};
  for (const ware in preis) { const f = preis[ware] - Math.floor(menge(z, ware)); if (f > 0) fehlt[ware] = f; }
  if (Object.keys(fehlt).length) return nein('zu-teuer', { fehlt, preis });
  return { ok: true, preis, jahr: zi.jahr };
}

/** Feiert das Erntefest: nimmt Brot und Wein, wirkt FEST.tage Tage. Ereignis 'erntefest' { jahr }.
    → { ok, jahr, bis (Takt), preis } oder Absage wie kannFeiern. */
export function feiere(z) {
  const p = kannFeiern(z);
  if (!p.ok) return p;
  if (!nimm(z, p.preis)) return nein('zu-teuer', { fehlt: { ...p.preis }, preis: p.preis });
  const s = stand(z);
  s.jahr = p.jahr;
  s.bis = z.zeit.takt + Math.round(FEST.tage * TAKTE_PRO_TAG);
  s.zahl += 1;
  geaendert(z);
  bus.melde('erntefest', { jahr: p.jahr });
  return { ok: true, jahr: p.jahr, bis: s.bis, preis: p.preis };
}

/** Alles für Karte, Hinweis und Bild. Verändert nichts.
    → { laeuft, restTakte, bonus, tage, preis, moeglich (kannFeiern), jahr (letztes Fest, 0 = nie), zahl } */
export function festInfo(z) {
  const s = obj(z.erntefest) ? z.erntefest : { jahr: 0, bis: 0, zahl: 0 };
  const laeuft = festLaeuft(z);
  return {
    laeuft, restTakte: laeuft ? s.bis - z.zeit.takt : 0, bonus: FEST.zufriedenheit, tage: FEST.tage,
    preis: festPreis(z), moeglich: kannFeiern(z), jahr: s.jahr || 0, zahl: s.zahl || 0
  };
}
