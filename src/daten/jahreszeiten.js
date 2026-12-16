/* Zahlen zu den Jahreszeiten (KONZEPT 14.8). Regeln: welt/winter.js (Marsch, Seewege), dorf/erntefest.js (Fest),
   dorf/hafen.js (Fisch). Begründungen und Messungen: doku/jahreszeiten.md. */

import { HERBST } from '../kern/konstanten.js';

export const JAHRESZEITEN_REGELN = {
  /* ---------- Winter ---------- */
  winter: {
    /* Armeen und Späher kommen über Land im Winter nur mit zaehler/nenner des Tempos voran (2/3). Als ganze Zahlen,
       damit Ankunftszeiten taktgenau und ohne Rundungsfehler sind. Über See gilt kein Abschlag (im Winter bricht
       dort niemand auf; wer schon fährt, kommt in der geplanten Zeit an). */
    marschZaehler: 2,
    marschNenner: 3
  },

  /* ---------- Erntefest (Herbst) ---------- */
  fest: {
    abForum: 3,                // ab Forum 3 (dann gibt es Wein)
    jahreszeit: HERBST,        // nur im Herbst, einmal je Spieljahr
    zufriedenheit: 15,         // hebt den Gesamtwert der Zufriedenheit um so viel …
    tage: 3,                   // … für so viele Spieltage
    /* Preis: je Einwohner im Dorf ein Festessen, dazu ein Grundstock; Wein ein Viertel davon. Aufgerundet.
       25 Einwohner: 35 Brot, 7 Wein · 60 Einwohner: 70 Brot, 15 Wein. */
    brotGrund: 10,
    brotJeEinwohner: 1,
    weinGrund: 0,
    weinJeEinwohner: 0.25,
    tische: 3,                 // so viele Tische stehen am Forum, solange das Fest läuft …
    feiernde: 6                // … und so viele Leute feiern dort (nur Bild, keine Einwohner)
  }
};
