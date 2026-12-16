/* Forum-Stufen: Feldgröße, Ausbaukosten und Bauzeit (Takte). Index 0 = Stufe 1.
   Was eine Stufe freischaltet, steht bei jedem Gebäude in gebaeude.js (abForum).
   Stufe 2 und 3 sind durchgerechnet (test/balance.test.js): Stufe 2 steht nach etwa 8–12 Minuten Spielzeit,
   Stufe 3 nach etwa 20–30 (Tempo „zügig“, doku/tempo.md; test/tempo.test.js).
   Stufe 4–8 (Dorf-Ausbau, 15.12.2026) sind mit dem Probedorf aus test/dorf-ausbau-balance.js durchgespielt
   (test/ausbau-balance.test.js; Stufe für Stufe kommt dazu, was der Plan dort nennt):
     Forum 3→4  29 min  Engpass Quader und Bretter (dazu Neubauten); 20 Waffen statt 40 Wein, weil der Wein im
                        Winter ausgeht und das Volk ihn trinkt – die Waffen schafft der Schmied der Stufe 3 in drei Tagen
     Forum 4→5  28 min  Togen aus der ersten Weide (Schafe) und Weberei; Waffen 50
     Forum 5→6  32 min  100 Münzen und das Theater (50): Gold-Mine, zweite Schmelze und Münzprägerei
     Forum 6→7  31 min  250 Münzen, 300 Quader – dritter Steinmetz, die Prägerei läuft
     Forum 7→8  37 min  400 Münzen, 400 Quader (dazu Stadthäuser mit Togen); dafür braucht es ein Lager auf Stufe 3
   Zusammen gut zweieinhalb Stunden. Wer Werkzeug macht, Aufträge erfüllt und Tribut eintreibt, ist schneller. */

export const FORUM = [
  { stufe: 1, feld: 20, kosten: null },
  { stufe: 2, feld: 24, kosten: { bretter: 80, stein: 60 }, bauzeit: 900 },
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
