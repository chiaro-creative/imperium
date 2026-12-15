/* Erntefest im Bild (KONZEPT 14.8): Solange das Fest läuft (dorf/erntefest.js), stehen vor dem Forum lange Tische mit
   Brot, Trauben und Weinkrügen, und ein paar Leute feiern daran (nur Bild – keine Einwohner, niemand fehlt bei der
   Arbeit). render-dorf.js sortiert die Objekte nach Tiefe ein wie Gebäude und Figuren.

   Wo: auf freien Kacheln (ohne Gebäude; Straßen und Plätze gehen) in der Reihe vor dem Forum, sonst in der Reihe
   darunter, sonst links und rechts vom Forum. Gezeichnet aus Rechtecken in Palettenfarben, Licht von oben rechts,
   Schatten nur auf den Boden, kein Leuchten. */

import { KACHEL, UNTEN, OBEN, LINKS, RECHTS } from '../kern/konstanten.js';
import { gebaeudeAuf, inKarte } from '../kern/raster.js';
import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';
import { festLaeuft } from '../dorf/erntefest.js';
import { zeichneFigurBau, AUSSEHEN_ZAHL } from './figuren.js';
import { PAL } from './palette.js';

const FEST = JAHRESZEITEN_REGELN.fest;
const SCHATTEN = 'rgba(40,24,48,0.3)';       // wie der Bodenschatten der Figuren (figuren.js)

let merk = null;                            // { schluessel, plaetze }

/** Kacheln für die Tische: [{ x, y }] (höchstens FEST.tische). Leer, wenn es kein Forum gibt. Ohne Browser. */
export function festPlaetze(z) {
  const forum = (z.gebaeude || []).find(g => g.typ === 'forum');
  if (!forum) return [];
  const schluessel = z.rev + '|' + forum.x + ',' + forum.y + '|' + z.gebaeude.length;
  if (merk && merk.schluessel === schluessel && merk.z === z) return merk.plaetze;
  const kandidaten = [];
  for (const dy of [4, 5]) for (const dx of [0, 1, 2, 3, -1, 4]) kandidaten.push([forum.x + dx, forum.y + dy]);   // vor dem Forum
  for (const dx of [-1, 4, -2, 5]) for (const dy of [1, 2, 0, 3]) kandidaten.push([forum.x + dx, forum.y + dy]);  // daneben
  const plaetze = [];
  for (const [x, y] of kandidaten) {
    if (plaetze.length >= FEST.tische) break;
    if (!inKarte(x, y) || gebaeudeAuf(z, x, y)) continue;
    if (plaetze.some(p => p.x === x && p.y === y)) continue;
    plaetze.push({ x, y });
  }
  merk = { schluessel, z, plaetze };
  return plaetze;
}

/* Ein Tisch, 24 × 10 Pixel; x, y = linke obere Ecke der Platte. nr wechselt, was darauf steht. */
function tisch(c, x, y, nr) {
  c.fillStyle = SCHATTEN;                                 // Schatten nach links unten
  c.fillRect(x - 2, y + 9, 24, 2);
  c.fillStyle = PAL.k;                                    // Umriss
  c.fillRect(x, y, 24, 6);
  c.fillRect(x + 1, y + 6, 2, 4); c.fillRect(x + 21, y + 6, 2, 4);
  c.fillStyle = PAL.H; c.fillRect(x + 1, y + 1, 22, 2);   // Platte, oben hell (Licht von oben rechts)
  c.fillStyle = PAL.b; c.fillRect(x + 1, y + 3, 22, 1);
  c.fillStyle = PAL.B; c.fillRect(x + 1, y + 4, 22, 1);   // Kante
  c.fillStyle = PAL.t; c.fillRect(x + 3, y + 1, 18, 2);   // Leinentuch
  c.fillStyle = PAL.T; c.fillRect(x + 3, y + 3, 18, 1);
  c.fillStyle = PAL.B; c.fillRect(x + 1, y + 6, 1, 3); c.fillRect(x + 22, y + 6, 1, 3);   // Beine
  /* auf dem Tisch: Brotlaib, Trauben, Weinkrug, Becher – je Tisch etwas anders angeordnet */
  const brot = nr % 2 ? 14 : 4, traube = nr % 2 ? 4 : 15, krug = nr % 3 === 2 ? 9 : 10;
  c.fillStyle = PAL.k; c.fillRect(x + brot - 1, y - 2, 6, 3);
  c.fillStyle = PAL.Y; c.fillRect(x + brot, y - 1, 4, 2);
  c.fillStyle = PAL.y; c.fillRect(x + brot + 1, y - 2, 2, 1);
  c.fillStyle = PAL.V; c.fillRect(x + traube, y - 1, 3, 2);
  c.fillStyle = PAL.v; c.fillRect(x + traube + 1, y - 2, 2, 2);
  c.fillStyle = PAL.k; c.fillRect(x + krug - 1, y - 6, 5, 7);           // Krug mit Henkel
  c.fillStyle = PAL.R; c.fillRect(x + krug, y - 4, 3, 4);
  c.fillStyle = PAL.r; c.fillRect(x + krug + 1, y - 5, 2, 4);
  c.fillStyle = PAL.k; c.fillRect(x + krug + 3, y - 4, 1, 2);
  c.fillStyle = PAL.q; c.fillRect(x + 20 - (nr % 2) * 13, y - 1, 1, 2); c.fillRect(x + 8 + (nr % 2) * 3, y - 1, 1, 2);   // Becher
}

/** Objekte für render-dorf.js (Tiefe y, zeichne(c, t)). Leer, solange kein Fest läuft. */
export function festObjekte(z, si) {
  if (!festLaeuft(z)) return [];
  const aus = [];
  const plaetze = festPlaetze(z);
  let wer = 0;
  const jeTisch = Math.ceil(FEST.feiernde / Math.max(1, plaetze.length));
  plaetze.forEach((p, nr) => {
    const x = p.x * KACHEL + 4, y = p.y * KACHEL + 14;
    if (x > si.x1 + 40 || x + 24 < si.x0 - 40 || y > si.y1 + 40 || y < si.y0 - 60) return;
    aus.push({ y: y + 9, zeichne: c => tisch(c, x, y, nr) });
    /* Feiernde: einer hinter dem Tisch (schaut her), einer davor (schaut zum Tisch), beim dritten Tisch einer daneben */
    const leute = [
      { fx: x + 7 + (nr % 2) * 8, fy: y + 1, richtung: UNTEN },
      { fx: x + 15 - (nr % 2) * 7, fy: y + 17, richtung: OBEN },
      { fx: nr % 2 ? x - 5 : x + 29, fy: y + 8, richtung: nr % 2 ? RECHTS : LINKS }
    ];
    for (const l of leute.slice(0, jeTisch)) {

      if (wer >= FEST.feiernde) break;
      const nummer = wer++, bau = { typ: 'volk', aussehen: (nummer * 3 + nr) % AUSSEHEN_ZAHL, richtung: l.richtung, pose: 'plaudert', bild: 0 };
      aus.push({ y: l.fy, zeichne: (c, t) => {
        /* wie figuren.js „plaudert“: steht, nickt, hebt ab und zu den Becher */
        const u = (t / 3.1 + nummer * 0.37) % 1;
        bau.bild = u < 0.4 ? 0 : u < 0.46 ? 1 : u < 0.6 ? 0 : u < 0.66 ? 1 : u < 0.78 ? 0 : (Math.floor(t * 3) % 2 ? 2 : 3);
        zeichneFigurBau(c, bau, l.fx, l.fy);
      } });
    }
  });
  return aus;
}
