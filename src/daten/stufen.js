/* Was ein vernünftiges Dorf je Forum-Stufe hat (KONZEPT 15.1) – und was dort erlaubt ist.

   DORF_JE_STUFE nennt, was auf einer Stufe dazukommt oder mehr wird (gilt weiter, bis eine spätere Stufe etwas anderes
   sagt). Geprüft in test/balance-15.test.js: Leute, Arbeit, Brot und Platz gehen auf; Tabelle in doku/balance-15.md.
   Felder rechnen mit rund 8 Köpfen je Weizenfeld (ein Feld ernährt im Jahr gut zehn, der Rest ist Wintervorrat).

   erlaubteGebaeude(stufe) ist für den Neuaufbau alter Spielstände (KONZEPT 15.4): welche Gebäude es auf der Stufe gibt,
   wie viele davon sinnvoll höchstens stehen und bis zu welcher Ausbaustufe. */

import { GEBAEUDE } from './gebaeude.js';
import { FORUM_MAX, feldGroesse } from './forum.js';
import { VOLK } from './volk.js';
import { ZEIT } from './zeit.js';

export const DORF_JE_STUFE = {
  1: { forum: 1, lager: 1, auftragstafel: 1, haus: 4, weizenfeld: 2, muehle: 1, baeckerei: 1, holzfaeller: 1, steinbruch: 1, saegewerk: 2, busch: 4 },
  2: { haus: 7, weizenfeld: 5, muehle: 2, baeckerei: 2, holzfaeller: 2, steinbruch: 2, lehmgrube: 1, ziegelei: 1, taverne: 1, marktplatz: 1, kaserne: 1, blumenbeet: 2 },
  3: { haus: 8, weizenfeld: 7, baeckerei: 3, lager: 2, steinmetz: 1, weinberg: 1, kelterei: 1, wachturm: 2 },
  4: { weizenfeld: 9, holzfaeller: 3, muehle: 3, steinmetz: 2, ziegelei: 2, mine: 1, schmelze: 1, schmied: 1, bogner: 1 },
  5: { haus: 9, weizenfeld: 12, baeckerei: 4, taverne: 2, weide: 2, weberei: 1, gerberei: 1, hafen: 1, brunnen: 1, zypresse: 4 },
  6: { weizenfeld: 15, muehle: 4, baeckerei: 5, mine: 2, schmelze: 2, olivenhain: 1, oelpresse: 1, muenzpraegerei: 1, stall: 1, werkstatt: 1, bank: 4 },
  7: { haus: 10, weizenfeld: 17, holzfaeller: 4, steinmetz: 3, steinbruch: 3, muehle: 5, baeckerei: 6, lager: 3, weide: 3, kaeserei: 1, garumsiederei: 1, salbenkueche: 1, badehaus: 1 },
  8: { weizenfeld: 19, muehle: 6, theater: 1, balliste: 2, triumphbogen: 1 }
};

/* Übliche Ausbaustufe der Häuser je Forum-Stufe: eine unter der höchsten, solange noch umgebaut wird */
export const HAUS_STUFE_JE_FORUM = [1, 2, 2, 3, 4, 4, 5, 6];

/** So viele Einwohner ernährt ein Weizenfeld übers Jahr (drei Ernten, im Winter isst jeder mehr), abgerundet. */
export function koepfeJeFeld() {
  const muehle = GEBAEUDE.muehle.rezepte[0], back = GEBAEUDE.baeckerei.rezepte[0], t = ZEIT.tageProJahreszeit;
  const brot = 3 * GEBAEUDE.weizenfeld.feld.ertrag * muehle.raus.mehl / muehle.rein.weizen * back.raus.brot / back.rein.mehl;
  return Math.floor(brot / (VOLK.essen.proTag * t * (3 + VOLK.essen.winterFaktor)));
}

const RING = new Set(['palisade', 'tor', 'steinmauer', 'graben']);

/** Höchste Ausbaustufe, die ein Gebäude auf dieser Forum-Stufe haben kann (1, wenn es keine Stufen hat). */
export function hoechsteStufe(typ, stufe) {
  let n = 1;
  for (const s of GEBAEUDE[typ].stufen || []) { if (s.abForum > stufe) break; n++; }
  return n;
}

/** Das vernünftige Dorf einer Forum-Stufe, ohne Mauerring. → { typ: Anzahl } */
export function dorfAuf(stufe) {
  const aus = {};
  for (let s = 1; s <= Math.min(stufe, FORUM_MAX); s++) Object.assign(aus, DORF_JE_STUFE[s]);
  return aus;
}

/** Was auf einer Forum-Stufe stehen darf. → { typ: { hoechstens, stufe } }; was fehlt, gibt es dort noch nicht.
    hoechstens: einmalige Gebäude 1, Mauerstücke ein ganzer Ring ums Feld, Betriebe und Häuser die Hälfte mehr als im
    vernünftigen Dorf (mindestens eins mehr), Schmuck zwölf je Art, Fallen zwanzig. stufe: höchste Ausbaustufe. */
export function erlaubteGebaeude(stufe) {
  const s = Math.max(1, Math.min(FORUM_MAX, stufe || 1)), dorf = dorfAuf(s), aus = {};
  for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ];
    if (def.abForum > s) continue;
    const n = dorf[typ] || 0;
    let hoechstens = Math.max(n + 1, Math.ceil(n * 1.5));
    if (def.einmalig) hoechstens = 1;
    else if (typ === 'tor') hoechstens = 8;
    else if (RING.has(typ)) hoechstens = 4 * feldGroesse(s);
    else if (typ === 'fallen') hoechstens = 20;
    else if (def.gruppe === 'deko') hoechstens = 12;
    aus[typ] = { hoechstens, stufe: hoechsteStufe(typ, s) };
  }
  return aus;
}
