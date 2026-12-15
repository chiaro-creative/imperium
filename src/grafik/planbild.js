/* Lagebild des Angriffsplaners (ui/planer.js): eine kleine Siedlung von oben mit ihren vier Seiten, im Pixel-Stil.

     zeichnePlanbild(leinwand, { seiten, zugewandt, gruppen, aktiv })
       seiten     { n, o, s, w }: Verteidigungsfaktor (0,8 schwach / 1 normal / 1,2 stark) oder null (unbekannt)
       zugewandt  Seite, an der der Weg vom eigenen Dorf ankommt (rote Fahne)
       gruppen    { vorhut?, haupt?, reserve? : { seite, soldaten } } – nur Gruppen mit Soldaten werden gezeichnet
       aktiv      Seite, die gerade gewählt ist (goldene Linie vor der Mauer), oder null

   Unbekannt: graue Mauer ohne Wachen, davor ein Fragezeichen. Schwach: Palisade mit Lücken, eine Wache.
   Normal: Steinmauer, zwei Wachen. Stark: dickere Mauer, zwei Türme am Tor, eine dichte Reihe Wachen.
   Die Zeichnung ist 80 × 80 Bildpunkte groß und wird ganzzahlig vergrößert (scharfe Pixel); der Rand bleibt Gras.
   Licht von oben rechts: Schatten fallen nach links unten, nur auf den Boden.
   seiteBei(leinwand, x, y) sagt, welche Seite an einer Stelle liegt: die Fläche wird an den Diagonalen in vier
   Dreiecke geteilt – jede Seite ist also ein großes Tippfeld. */

import { PAL } from './palette.js';

const L = 80, M = 40;          // Größe der Zeichnung, Mitte
const A = 25, B = 55;          // Mauerring von A bis B (Seitenlänge 30)
const H = 15;                  // halbe Mauerlänge
const GRUPPEN_FARBE = { vorhut: PAL.a, haupt: PAL.m, reserve: PAL.u };
const GRUPPEN_DUNKEL = { vorhut: PAL.A, haupt: PAL.M, reserve: PAL.U };

/** Farben der drei Gruppen (für die Marken der Bedienung). */
export const GRUPPEN_FARBEN = { ...GRUPPEN_FARBE };

/* Zufall mit fester Saat – das Bild sieht bei jedem Zeichnen gleich aus. */
function zufall(saat) {
  let s = saat >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* Rechteck im Band einer Seite: entlang (−H … H, links→rechts bzw. oben→unten), tiefe (0 = Außenkante der Mauer,
   positiv nach außen, negativ nach innen). */
function band(c, seite, entlang, tiefe, breite, dicke, farbe) {
  c.fillStyle = farbe;
  if (seite === 'n') c.fillRect(M + entlang, A - (tiefe + dicke), breite, dicke);
  else if (seite === 's') c.fillRect(M + entlang, B + tiefe, breite, dicke);
  else if (seite === 'w') c.fillRect(A - (tiefe + dicke), M + entlang, dicke, breite);
  else c.fillRect(B + tiefe, M + entlang, dicke, breite);
}

const FRAGE = ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'];

function zeichneBoden(c) {
  const r = zufall(7);
  c.fillStyle = PAL.g; c.fillRect(0, 0, L, L);
  for (let i = 0; i < 380; i++) {
    const x = Math.floor(r() * L), y = Math.floor(r() * L);
    c.fillStyle = r() < 0.6 ? PAL.G : PAL.h;
    c.fillRect(x, y, 1, 1);
  }
  /* Wege von den Toren nach außen */
  c.fillStyle = PAL.e;
  c.fillRect(M - 2, 0, 4, L); c.fillRect(0, M - 2, L, 4);
  c.fillStyle = PAL.d;
  for (let i = 0; i < L; i += 5) { c.fillRect(M - 2 + (i % 3), i, 1, 1); c.fillRect(i, M - 1 + (i % 2), 1, 1); }
}

function zeichneInneres(c) {
  /* gestampfter Boden, Häuser mit Ziegeldach, ein heller Bau in der Mitte */
  c.fillStyle = PAL.P; c.fillRect(A + 3, A + 3, B - A - 6, B - A - 6);
  c.fillStyle = PAL.e; c.fillRect(M - 2, A + 3, 4, B - A - 6); c.fillRect(A + 3, M - 2, B - A - 6, 4);
  const haeuser = [[A + 5, A + 5, 7, 6], [A + 19, A + 5, 6, 7], [A + 5, A + 19, 6, 7], [A + 18, A + 19, 7, 6],
    [A + 13, A + 4, 4, 3], [A + 4, A + 13, 3, 4], [A + 23, A + 13, 3, 4]];
  for (const [x, y, b, h] of haeuser) {
    c.fillStyle = PAL.S; c.fillRect(x - 1, y + 1, b, h);                 // Schatten nach links unten
    c.fillStyle = PAL.k; c.fillRect(x, y, b, h);
    c.fillStyle = PAL.r; c.fillRect(x + 1, y + 1, b - 2, h - 2);
    c.fillStyle = PAL.o; c.fillRect(x + 1, y + 1, b - 2, 1);
    c.fillStyle = PAL.R; c.fillRect(x + 1, y + h - 2, b - 2, 1);
  }
  c.fillStyle = PAL.S; c.fillRect(M - 4, M - 2, 7, 7);
  c.fillStyle = PAL.k; c.fillRect(M - 3, M - 3, 7, 7);
  c.fillStyle = PAL.q; c.fillRect(M - 2, M - 2, 5, 5);
  c.fillStyle = PAL['4']; c.fillRect(M - 2, M + 2, 5, 1);
}

/* Wache von oben: Helm und Schultern, 2 × 2 */
function wache(c, seite, entlang, tiefe) {
  band(c, seite, entlang, tiefe, 2, 2, PAL.k);
  band(c, seite, entlang, tiefe, 1, 1, PAL.I);
}

function zeichneSeite(c, seite, faktor) {
  const unbekannt = typeof faktor !== 'number';
  const schwach = !unbekannt && faktor < 1, stark = !unbekannt && faktor > 1;
  /* Schatten der Mauer auf den Boden: links und unten */
  if (seite === 'w' || seite === 's') band(c, seite, -H, 0, 2 * H, 1, PAL.G);
  if (schwach) {
    /* Palisade mit Lücken, eine Wache */
    band(c, seite, -H, -3, 2 * H, 3, PAL.P);
    for (let i = -H; i < H; i++) {
      if ([-11, -10, 6, 7, 12].includes(i) || (i >= -2 && i <= 1)) continue;
      band(c, seite, i, -3, 1, 3, i % 2 ? PAL.b : PAL.B);
      band(c, seite, i, -1, 1, 1, PAL.H);
    }
    wache(c, seite, -7, -2);
  } else {
    /* Steinmauer mit Zinnen; unbekannt: grau ohne Wachen */
    const dicke = stark ? 4 : 3;
    band(c, seite, -H, -dicke, 2 * H, dicke, unbekannt ? PAL.S : PAL.s);
    band(c, seite, -H, -1, 2 * H, 1, unbekannt ? PAL.z : PAL.q);
    for (let i = -H; i < H; i += 3) band(c, seite, i, -1, 1, 1, PAL.S);
    band(c, seite, -H, -dicke, 2 * H, 1, PAL.S);
    if (stark) for (let k = 0; k < 7; k++) { const e = -14 + k * 4; if (e < -7 || e > 5) wache(c, seite, e, -dicke + 1); }
    else if (!unbekannt) { wache(c, seite, -10, -2); wache(c, seite, 8, -2); }
  }
  /* Tor */
  band(c, seite, -2, schwach ? -3 : -4, 4, schwach ? 3 : 4, PAL.x);
  band(c, seite, -1, -1, 2, 1, PAL.n);
  if (stark) {
    /* zwei Türme neben dem Tor, mit Wache */
    for (const e of [-7, 3]) {
      band(c, seite, e, -5, 5, 7, PAL.k);
      band(c, seite, e + 1, -4, 3, 5, PAL.S);
      band(c, seite, e + 1, 0, 3, 1, PAL.q);
      wache(c, seite, e + 1, -2);
    }
  }
  if (unbekannt) {
    /* Fragezeichen vor der Mauer, rechts vom Tor */
    for (let y = 0; y < FRAGE.length; y++) for (let x = 0; x < 5; x++) {
      if (FRAGE[y][x] !== '#') continue;
      /* x läuft entlang der Seite, y von außen nach innen gelesen – für die Lesbarkeit immer aufrecht zeichnen */
      const ax = { n: M + 5 + x, s: M + 5 + x, w: A - 9 + x, o: B + 4 + x }[seite];
      const ay = { n: A - 10 + y, s: B + 3 + y, w: M + 5 + y, o: M + 5 + y }[seite];
      c.fillStyle = PAL.k; c.fillRect(ax - 1, ay + 1, 1, 1);
      c.fillStyle = PAL.W; c.fillRect(ax, ay, 1, 1);
    }
  }
}

function zeichneAuswahl(c, seite) {
  band(c, seite, -H - 1, 0, 2 * H + 2, 1, PAL.a);
  band(c, seite, -H - 1, 1, 2 * H + 2, 1, PAL.A);
}

/* Fahne des eigenen Volks am Weg, der vom Dorf kommt (links des Wegs, weit draußen) */
function zeichneFahne(c, seite) {
  band(c, seite, -19, 9, 3, 1, PAL.G);
  band(c, seite, -18, 9, 1, 10, PAL.k);
  band(c, seite, -17, 13, 5, 6, PAL.k);
  band(c, seite, -16, 14, 3, 4, PAL.m);
  band(c, seite, -15, 15, 1, 1, PAL.a);
}

/* Eine Gruppe als Reihe kleiner Soldaten vor ihrer Seite; die Reserve steht weiter draußen. */
function zeichneGruppe(c, name, seite, soldaten, reihe) {
  const res = name === 'reserve';
  const zahl = Math.max(1, Math.min(res ? 10 : 5, Math.ceil(soldaten / 3)));
  for (let i = 0; i < zahl; i++) {
    const r = Math.floor(i / 5), s = i % 5;
    const e = (res ? 4 : -13) + s * 3, t = (res ? 10 : 2 + reihe * 3) + r * 3;
    band(c, seite, e, t, 2, 2, PAL.k);
    band(c, seite, e, t, 1, 1, GRUPPEN_FARBE[name]);
    band(c, seite, e + 1, t + 1, 1, 1, GRUPPEN_DUNKEL[name]);
  }
}

/** Zeichnet das Lagebild in die Leinwand (Größe aus dem Element, Pixeldichte eingerechnet). */
export function zeichnePlanbild(leinwand, { seiten = {}, zugewandt = 's', gruppen = {}, aktiv = null } = {}) {
  const dpr = Math.min(3, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
  const r = leinwand.getBoundingClientRect();
  const BW = Math.max(L, Math.round(r.width * dpr)), BH = Math.max(L, Math.round(r.height * dpr));
  if (leinwand.width !== BW || leinwand.height !== BH) { leinwand.width = BW; leinwand.height = BH; }
  const fach = Math.max(1, Math.floor(Math.min(BW, BH) / L));
  const puffer = document.createElement('canvas');
  puffer.width = L; puffer.height = L;
  const p = puffer.getContext('2d');
  zeichneBoden(p);
  zeichneInneres(p);
  for (const s of ['n', 'o', 's', 'w']) zeichneSeite(p, s, seiten ? seiten[s] : null);
  if (aktiv) zeichneAuswahl(p, aktiv);
  zeichneFahne(p, zugewandt);
  /* Vorhut steht vor dem Hauptheer, wenn beide an derselben Seite sind */
  const vorne = {};
  for (const name of ['vorhut', 'haupt', 'reserve']) {
    const g = gruppen[name];
    if (!g || !(g.soldaten > 0) || !g.seite) continue;
    const reihe = name === 'reserve' ? 0 : (vorne[g.seite] = (vorne[g.seite] ?? -1) + 1);
    zeichneGruppe(p, name, g.seite, g.soldaten, reihe);
  }
  const c = leinwand.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = PAL.g; c.fillRect(0, 0, BW, BH);
  const x0 = Math.round((BW - L * fach) / 2), y0 = Math.round((BH - L * fach) / 2);
  c.drawImage(puffer, x0, y0, L * fach, L * fach);
}

/** Welche Seite liegt an der Stelle (x, y) in CSS-Pixeln der Leinwand? → 'n' | 'o' | 's' | 'w' */
export function seiteBei(leinwand, x, y) {
  const r = leinwand.getBoundingClientRect();
  const dx = x - r.width / 2, dy = y - r.height / 2;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'o' : 'w';
  return dy > 0 ? 's' : 'n';
}
