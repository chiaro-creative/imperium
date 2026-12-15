/* Zahlen zu Handel und Seewegen (KONZEPT 13.7, 13.8). Was jedes Volk anbietet und sucht, steht in daten/voelker.js
   (Feld handel), ob es an der Küste liegt ebenda (Feld kueste). Logik: welt/handel.js, Reisezeit: welt/welt.js.

   Münz-Wert: was eine Ware „wert“ ist, in Münzen je Stück. Abgeleitet aus dem Aufwand der Kette (daten/gebaeude.js):
   Rohstoffe billig, jede Verarbeitung macht die Ware mindestens so viel wert wie ihre Zutaten (Test handel.test.js),
   Luxus am teuersten. Münzen selbst sind nicht handelbar.

   Preise je Stück:  kaufen = Wert × kaufen, verkaufen = Wert × verkaufen. Tributpflichtige geben 20 % bessere Preise
   (kaufen × 0,8, verkaufen × 1,2). Auch dann bleibt jeder Kaufpreis über jedem Verkaufspreis derselben Ware
   (0,8 > 0,72) – Kreisgeschäfte bringen nichts. Gerechnet wird in Hundertstel-Münzen; die Summe eines Kaufs wird auf-,
   die eines Verkaufs abgerundet. */

import { SPIELER, entfernungKm } from './voelker.js';

export const HANDEL = {
  kaufen: 1.0,              // du zahlst den Wert der Ware …
  verkaufen: 0.6,           // … und bekommst beim Verkauf 60 % davon
  tributKaufen: 0.8,        // Tributpflichtige: 20 % billiger …
  tributVerkaufen: 1.2,     // … und 20 % mehr beim Verkaufen
  /* Tagesmenge je Volk und Ware (kaufen wie verkaufen), nach Wert gestaffelt; füllt sich jeden Morgen wieder auf */
  tagesmenge: [
    { bisWert: 1, menge: 30 },
    { bisWert: 3, menge: 15 },
    { bisWert: 6, menge: 10 },
    { bisWert: Infinity, menge: 5 }
  ],
  schritt: 5                // Mengenknöpfe im Handelsfenster: −5 / +5
};

/** Münz-Wert je Stück */
export const WARENWERT = {
  /* Essen */
  weizen: 0.5, mehl: 0.8, brot: 1.2, trauben: 0.6, most: 1, wein: 2.5, oliven: 0.8, oel: 3, fisch: 0.6, milch: 0.6,
  /* Bauen */
  holz: 0.5, bretter: 1, stein: 0.6, quader: 2, ton: 0.5, ziegel: 1.2,
  /* Armee und Werkzeug */
  eisenerz: 1.5, eisen: 5, waffen: 8, bogen: 4, werkzeug: 7, schilde: 9, pferde: 10,
  /* Tiere und Stoffe */
  rinder: 3, leder: 3.5, schafe: 2.5, wolle: 1.5, stoff: 3.5,
  /* Gold und Luxus */
  golderz: 4, gold: 10, toga: 10, kaese: 6, garum: 8, duftoel: 10
};

/** Seewege (KONZEPT 13.7) */
export const SEE = {
  kmJeTag: 600,             // so weit marschiert eine Armee an einem Tag (wie daten/voelker.js reisetage) …
  tempo: 1.6,               // … Schiffe sind so viel schneller
  einschiffen: 0.5,         // Tage für Ein- und Ausschiffen
  umweg: 1.3,               // Schiffe fahren nicht in gerader Linie: Entfernung × umweg
  umwegVolk: { britannier: 2.2 },   // um Hispanien herum
  hoechstens: 6             // Tage
};

/** Reisetage über See vom Dorf zu einem Küstenvolk (auf halbe Tage aufgerundet, 1 bis SEE.hoechstens).
    Ob das Volk an der Küste liegt und ob es einen Hafen gibt, prüft welt/welt.js erreichbar(). */
export function seetage(nach) {
  const km = entfernungKm(SPIELER.id, nach) * (SEE.umwegVolk[nach] || SEE.umweg);
  const tage = km / (SEE.kmJeTag * SEE.tempo) + SEE.einschiffen;
  return Math.max(1, Math.min(SEE.hoechstens, Math.ceil(tage * 2 - 1e-9) / 2));
}

/** Tagesmenge einer Ware bei einem Volk. */
export function tagesmenge(ware) {
  const w = WARENWERT[ware] || 1;
  for (const s of HANDEL.tagesmenge) if (w <= s.bisWert) return s.menge;
  return 0;
}

/** Handelbar ist alles mit Münz-Wert (Münzen nicht). */
export function handelbar(ware) { return Object.prototype.hasOwnProperty.call(WARENWERT, ware); }
