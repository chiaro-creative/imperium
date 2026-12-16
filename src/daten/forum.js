/* Forum-Stufen: Feldgröße, Ausbaukosten und Bauzeit (Takte). Index 0 = Stufe 1.
   Was eine Stufe freischaltet, steht bei jedem Gebäude in gebaeude.js (abForum).
   Verteilung und Kosten seit 16.12.2026 (KONZEPT 15.1): Jede Stufe kostet nur, was sich auf der Stufe davor herstellen
   lässt – Forum 3 also Ziegel, noch keine Quader; Waffen erst für Forum 5, Togen erst für Forum 6. Münzen kostet jede
   Stufe ab 3, so viel, wie Miete und ein paar Aufträge bis dahin bringen (dorf/miete.js).
   Geprüft mit drei Spielern: test/tempo.test.js (folgt dem Senat: Stufe 2 nach 8–9, Stufe 3 nach 23–28 Minuten),
   test/balance-15.test.js (gemütlich) und test/ausbau-balance.test.js (Probedorf für Stufe 3 bis 8).
   Gemessene Zeiten je Stufe: doku/balance-15.md. */

export const FORUM = [
  { stufe: 1, feld: 20, kosten: null },
  { stufe: 2, feld: 24, kosten: { bretter: 90, stein: 60 }, bauzeit: 900 },
  { stufe: 3, feld: 28, kosten: { bretter: 60, stein: 60, ziegel: 40, muenzen: 40 }, bauzeit: 1200 },
  { stufe: 4, feld: 32, kosten: { quader: 60, ziegel: 80, bretter: 60, muenzen: 80 }, bauzeit: 1800 },
  { stufe: 5, feld: 36, kosten: { quader: 120, ziegel: 80, waffen: 15, muenzen: 150 }, bauzeit: 2400 },
  { stufe: 6, feld: 40, kosten: { quader: 160, waffen: 30, toga: 30, muenzen: 220 }, bauzeit: 2400 },
  { stufe: 7, feld: 44, kosten: { quader: 220, ziegel: 100, muenzen: 300 }, bauzeit: 3600 },
  { stufe: 8, feld: 44, kosten: { quader: 300, ziegel: 100, muenzen: 500 }, bauzeit: 4800 }
];

/* Höchste Stufe, die in diesem Meilenstein erreichbar ist. */
export const FORUM_MAX = 8;

export function feldGroesse(stufe) { return FORUM[Math.min(stufe, FORUM.length) - 1].feld; }
