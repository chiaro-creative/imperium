/* Startaufstellung eines neuen Spiels. Kachel-Koordinaten auf der 52×52-Karte (Baufeld Stufe 1: 16 … 35). */

export const START = {
  gebaeude: [
    { typ: 'forum', x: 24, y: 24 },
    { typ: 'haus', x: 19, y: 25 },
    { typ: 'haus', x: 30, y: 25 },
    { typ: 'lager', x: 20, y: 29 },
    { typ: 'auftragstafel', x: 28, y: 29 }
  ],
  /* Straße vor dem Forum */
  wege: (() => { const w = []; for (let x = 17; x <= 34; x++) w.push([x, 28]); for (let y = 29; y <= 33; y++) w.push([26, y]); return w; })(),
  einwohner: 6,
  /* Startlager. Holz und Stein reichen für die ersten sieben Bauten in jeder Reihenfolge (105 Holz, 45 Stein,
     siehe daten/gebaeude.js) und lassen etwas für Taverne und erste Straßen übrig – der erste Spieltag soll
     voller Bauen sein, nicht voller Warten. Weizen und Brot tragen das Dorf bis zur ersten Ernte am 5. Tag.
     Bretter gibt es erst aus dem eigenen Sägewerk. */
  lager: { weizen: 30, brot: 40, holz: 130, stein: 60, muenzen: 20 }
};
