/* Forum-Stufen: Feldgröße, Ausbaukosten und Bauzeit (Takte). Index 0 = Stufe 1.
   Was eine Stufe freischaltet, steht bei jedem Gebäude in gebaeude.js (abForum).
   Stufe 2 und 3 sind durchgerechnet (test/balance.test.js): Stufe 2 steht nach etwa 15–25 Minuten Spielzeit,
   Stufe 3 nach etwa 45–70. Ab Stufe 4 sind es noch die Startwerte aus KONZEPT.md (kommt mit Meilenstein 2). */

export const FORUM = [
  { stufe: 1, feld: 20, kosten: null },
  { stufe: 2, feld: 24, kosten: { bretter: 120, stein: 80 }, bauzeit: 1200 },
  { stufe: 3, feld: 28, kosten: { bretter: 120, quader: 100, ziegel: 60, muenzen: 50 }, bauzeit: 1800 },
  { stufe: 4, feld: 32, kosten: { quader: 150, ziegel: 120, wein: 40 }, bauzeit: 2400 },
  { stufe: 5, feld: 36, kosten: { quader: 200, waffen: 50, toga: 40 }, bauzeit: 2400 },
  { stufe: 6, feld: 40, kosten: { quader: 250, muenzen: 100 }, bauzeit: 3600 },
  { stufe: 7, feld: 44, kosten: { quader: 300, muenzen: 200 }, bauzeit: 3600 },
  { stufe: 8, feld: 44, kosten: { quader: 400, muenzen: 400 }, bauzeit: 4800 }
];

/* Höchste Stufe, die in diesem Meilenstein erreichbar ist. */
export const FORUM_MAX = 3;

export function feldGroesse(stufe) { return FORUM[Math.min(stufe, FORUM.length) - 1].feld; }
