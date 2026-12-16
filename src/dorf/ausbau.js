/* Dorf-Ausbau (KONZEPT 13.1, 13.2): Rezeptwahl, Werkzeug-Übersicht, verstärkte Mauern.
   Die Regeln selbst stecken dort, wo sie wirken: Wahl, Gold ab Forum 5 und Werkzeug in dorf/produktion.js,
   Luxus, Fisch und der Verbrauch von Badehaus und Theater in dorf/zufriedenheit.js, Balliste, Fallen und
   verstärkte Mauern in welt/welt.js (Verteidigung), das Ereignis 'triumphbogen-fertig' in dorf/bauen.js.

   Im Zustand:
     g.rezept     Nummer des gewählten Rezepts (nur Gebäude mit def.wahl: Weide, Mine, Schmied). Fehlt das Feld
                  (alter Spielstand), gilt 0 – Mine fördert Eisenerz, Schmied macht Waffen, Weide hält Rinder.
     g.werkzeug   restliche Arbeitstakte des Werkzeugs (dorf/produktion.js), fehlt oder 0 = kein Werkzeug
     z.statistik.produktion.werkzeug   so viele Werkzeuge wurden schon verbraucht
     z.statistik.bau.triumphbogen      Takt, an dem der Triumphbogen fertig wurde (das Ereignis kommt nur einmal)

   Ereignisse: 'rezept-gewaehlt' { gebaeude, rezept }, 'triumphbogen-fertig' { gebaeude } (einmal je Spielstand). */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { bus } from '../kern/bus.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { menge, gibAlle, hat, fehlt } from './lager.js';
import { gewaehltesRezept } from './produktion.js';
import { kannAusbauen, baueAus } from './bauen.js';

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

/* ------------------------------------------------------------------ Wahl */

/** Die Wahlmöglichkeiten eines Gebäudes: [{ nr, ware, raus, gewaehlt, frei, abForum }] – leer ohne def.wahl.
    ware = das Erzeugnis (erste Ware aus raus), frei = auf der jetzigen Forum-Stufe schon zu haben. */
export function wahlListe(z, g) {
  const def = g && GEBAEUDE[g.typ];
  if (!def || !def.wahl) return [];
  const jetzt = gewaehltesRezept(z, g);
  return def.rezepte.map((r, nr) => ({
    nr, ware: Object.keys(r.raus)[0], raus: r.raus, rein: r.rein, takte: r.takte,
    gewaehlt: nr === jetzt, frei: !(r.abForum > z.forum.stufe), abForum: r.abForum || def.abForum
  }));
}

/** Darf der Spieler dieses Rezept wählen? → { ok } oder { ok: false, grund: 'unbekannt' | 'nicht-moeglich' | 'forum-stufe' } */
export function kannRezept(z, id, nr) {
  const g = gebaeudeNachId(z, id);
  if (!g) return nein('unbekannt');
  const def = GEBAEUDE[g.typ];
  if (!def || !def.wahl || !Number.isInteger(nr) || !def.rezepte[nr]) return nein('nicht-moeglich');
  const r = def.rezepte[nr];
  if (r.abForum > z.forum.stufe) return nein('forum-stufe', { abForum: r.abForum });
  return { ok: true };
}

/** Wählt das Rezept. Läuft gerade ein anderer Durchgang, kommen seine Zutaten zurück ins Lager und der Betrieb
    fängt mit der neuen Wahl von vorn an. → { ok, rezept } */
export function setzeRezept(z, id, nr) {
  const p = kannRezept(z, id, nr);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id), def = GEBAEUDE[g.typ];
  if (gewaehltesRezept(z, g) === nr && g.rezept === nr) return { ok: true, rezept: nr };
  const lauf = g.prod && def.rezepte[g.prod.rezept];
  if (lauf && g.prod.rezept !== nr) {
    gibAlle(z, lauf.rein);
    g.prod.rezept = -1; g.prod.fort = 0;
  }
  g.rezept = nr;
  bus.melde('rezept-gewaehlt', { gebaeude: g, rezept: nr });
  return { ok: true, rezept: nr };
}

/* ------------------------------------------------------------------ Werkzeug */

/** Werkzeug im ganzen Dorf (für die Übersicht am Forum):
    → { betriebe, mit, ohne: [g…], imLager, proTag, reichtTage }
    betriebe = fertige Betriebe mit Rezept, mit = davon mit Werkzeug, proTag = Verbrauch, wenn alle welches haben,
    reichtTage = so lange reicht der Vorrat bei diesem Verbrauch (null, wenn nichts verbraucht wird). */
export function werkzeugLage(z) {
  let betriebe = 0, mit = 0;
  const ohne = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.rezepte || g.status === 'bau') continue;
    betriebe++;
    if (g.werkzeug > 0) mit++; else ohne.push(g);
  }
  const proTag = REGELN.werkzeugTakte > 0 ? betriebe * 2400 / REGELN.werkzeugTakte : 0;
  const imLager = menge(z, 'werkzeug');
  return { betriebe, mit, ohne, imLager, proTag, reichtTage: proTag > 0 ? imLager / proTag : null };
}

/* ------------------------------------------------------------------ Mauer verstärken */

/** Steinmauer-Stücke, die sich gerade verstärken ließen (Stufe 1, fertig) – und was das zusammen kostet.
    → { ok, zahl, kosten, fehlt, grund } – ok, wenn wenigstens ein Stück bezahlbar ist. */
export function kannMauerVerstaerken(z) {
  const st = GEBAEUDE.steinmauer.stufen && GEBAEUDE.steinmauer.stufen[0];
  if (!st) return nein('nicht-moeglich');
  if (st.abForum > z.forum.stufe) return nein('forum-stufe', { abForum: st.abForum });
  const stuecke = z.gebaeude.filter(g => g.typ === 'steinmauer' && g.status === 'aktiv' && (g.stufe || 1) === 1);
  if (!stuecke.length) return nein('hoechste-stufe');
  const kosten = {};
  for (const w in st.kosten) kosten[w] = st.kosten[w] * stuecke.length;
  if (!hat(z, st.kosten)) return nein('zu-teuer', { fehlt: fehlt(z, st.kosten), zahl: stuecke.length, kosten });
  return { ok: true, zahl: stuecke.length, kosten };
}

/** Für die Rückfrage vor „Ganze Mauer“: wie viele Stücke jetzt bezahlbar sind und was genau die kosten.
    → { ok, zahl, von (alle, die sich verstärken lassen), kosten } oder die Absage von kannMauerVerstaerken */
export function mauerAngebot(z) {
  const p = kannMauerVerstaerken(z);
  if (!p.ok) return p;
  const je = GEBAEUDE.steinmauer.stufen[0].kosten, kosten = {};
  let zahl = p.zahl;
  for (const w in je) if (je[w] > 0) zahl = Math.min(zahl, Math.floor(menge(z, w) / je[w]));
  for (const w in je) kosten[w] = je[w] * zahl;
  return { ok: true, zahl, von: p.zahl, kosten };
}

/** Verstärkt so viele Steinmauer-Stücke, wie sich bezahlen lassen (die dem Forum nächsten zuerst). → { ok, zahl } */
export function verstaerkeMauer(z) {
  const p = kannMauerVerstaerken(z);
  if (!p.ok) return p;
  const forum = z.gebaeude.find(g => g.typ === 'forum');
  const abstand = g => forum ? Math.abs(g.x - forum.x) + Math.abs(g.y - forum.y) : 0;
  const stuecke = z.gebaeude.filter(g => g.typ === 'steinmauer' && g.status === 'aktiv' && (g.stufe || 1) === 1)
    .sort((a, b) => abstand(a) - abstand(b));
  let zahl = 0;
  for (const g of stuecke) {
    if (!kannAusbauen(z, g.id).ok) break;
    if (baueAus(z, g.id).ok) zahl++;
  }
  return { ok: zahl > 0, zahl };
}
