/* Lagebild des Angriffsplaners (ui/planer.js): die Stadt des Volks von oben, im Pixel-Stil. Es ist dieselbe Stadt, in der
   später gekämpft wird (welt/stadt.js): vier Bildpunkte je Kachel, gezeigt werden die Kacheln 12 bis 39.

     zeichnePlanbild(leinwand, { stadt, erkundet, zugewandt, gruppen, aktiv, weg })
       stadt      aus welt.js stadtInfo; ohne Späher enthält sie nur Mauerring, Tore und den Sitz des Anführers
       erkundet   false: graue Mauer, Fragezeichen vor jeder Seite, innen nur Dunst
       zugewandt  Seite, an der der Weg vom eigenen Dorf ankommt (rote Fahne)
       gruppen    { vorhut?, haupt?, reserve? : { seite, soldaten } } – nur Gruppen mit Soldaten werden gezeichnet
       aktiv      Seite, die gerade gewählt ist (goldene Linie vor der Mauer), oder null
       weg        [{ x, y }] Kacheln, über die die gewählte Gruppe zum Sitz geht (goldene Punkte), oder null

   Palisade braun, Steinmauer hell, ausgebesserte (schwache) Stücke mit Lücken, Türme groß mit Zinnen, Gräben dunkel,
   Wachen als Punkte mit Helm. Das Bild ist 112 × 112 Bildpunkte groß und wird ganzzahlig vergrößert (scharfe Pixel).
   Licht von oben rechts: Schatten fallen nach links unten, nur auf den Boden.
   seiteBei(leinwand, x, y) sagt, welche Seite an einer Stelle liegt: die Fläche wird an den Diagonalen in vier
   Dreiecke geteilt – jede Seite ist also ein großes Tippfeld. */

import { PAL } from './palette.js';
import { STADT_RING } from '../welt/stadt.js';

const P = 4, X0 = 12, ZAHL = 28, L = P * ZAHL;         // Bildpunkte je Kachel, erste Kachel, Kacheln, Größe der Zeichnung
const px = k => (k - X0) * P;
const A = px(STADT_RING.x0), B = px(STADT_RING.x1 + 1), M = px(STADT_RING.mitte) + P / 2;     // Mauerring außen, Mitte der Tore
const GRUPPEN_FARBE = { vorhut: PAL.a, haupt: PAL.m, reserve: PAL.u };
const GRUPPEN_DUNKEL = { vorhut: PAL.A, haupt: PAL.M, reserve: PAL.U };

/** Farben der drei Gruppen (für die Marken der Bedienung). */
export const GRUPPEN_FARBEN = { ...GRUPPEN_FARBE };

/* Zufall mit fester Saat – das Bild sieht bei jedem Zeichnen gleich aus. */
function zufall(saat) {
  let s = saat >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const r4 = (c, farbe, x, y, b, h) => { c.fillStyle = farbe; c.fillRect(x, y, b, h); };

/* Rechteck im Band einer Seite: entlang (0 = Mitte des Tors), tiefe (0 = Außenkante der Mauer, positiv nach außen). */
function band(c, seite, entlang, tiefe, breite, dicke, farbe) {
  c.fillStyle = farbe;
  if (seite === 'n') c.fillRect(M + entlang, A - (tiefe + dicke), breite, dicke);
  else if (seite === 's') c.fillRect(M + entlang, B + tiefe, breite, dicke);
  else if (seite === 'w') c.fillRect(A - (tiefe + dicke), M + entlang, dicke, breite);
  else c.fillRect(B + tiefe, M + entlang, dicke, breite);
}

const FRAGE = ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'];

function zeichneBoden(c, stadt) {
  const r = zufall(7);
  r4(c, PAL.g, 0, 0, L, L);
  for (let i = 0; i < 620; i++) { const x = Math.floor(r() * L), y = Math.floor(r() * L); r4(c, r() < 0.6 ? PAL.G : PAL.h, x, y, 1, 1); }
  /* festgetretener Boden in der Stadt */
  for (let y = X0; y < X0 + ZAHL; y++) for (let x = X0; x < X0 + ZAHL; x++) if (stadt.innen[y * 52 + x]) r4(c, PAL.P, px(x), px(y), P, P);
  for (let i = 0; i < 160; i++) { const x = Math.floor(A + r() * (B - A)), y = Math.floor(A + r() * (B - A)); if (stadt.innen[(Math.floor(y / P) + X0) * 52 + Math.floor(x / P) + X0]) r4(c, PAL.e, x, y, 2, 1); }
  /* Straßen von den vier Toren zum Sitz und nach außen */
  r4(c, PAL.e, M - 2, 0, 4, L); r4(c, PAL.e, 0, M - 2, L, 4);
  for (let i = 0; i < L; i += 5) { r4(c, PAL.d, M - 2 + (i % 3), i, 1, 1); r4(c, PAL.d, i, M - 1 + (i % 2), 1, 1); }
}

const gleich = (stadt, b, dx, dy) => stadt.bauten.some(n => (n.art === 'mauer' || n.art === 'tor') && n.x === b.x + dx && n.y === b.y + dy);

function zeichneMauer(c, stadt, b, grau) {
  const x = px(b.x), y = px(b.y), stein = b.typ === 'steinmauer';
  if (grau) { r4(c, PAL.S, x, y, P, P); r4(c, PAL.z, x, y, P, P - 1); if ((b.x + b.y) % 2) r4(c, PAL.S, x + 1, y, 2, 1); return; }
  if (b.schwach) {                                              // ausgebessert: schiefe Pfähle mit Lücken
    r4(c, PAL.P, x, y, P, P);
    for (let i = 0; i < P; i += 2) { r4(c, PAL.b, x + i, y + (b.x + b.y + i) % 2, 1, P - 1); }
    return;
  }
  if (stein) { r4(c, PAL.S, x, y, P, P); r4(c, PAL.q, x, y, P, P - 1); if ((b.x + b.y) % 2) r4(c, PAL.s, x + 1, y, 2, 2); if (!gleich(stadt, b, 0, 1)) r4(c, PAL.S, x, y + P - 1, P, 1); return; }
  r4(c, PAL.B, x, y, P, P);
  for (let i = 0; i < P; i += 2) r4(c, PAL.b, x + i, y, 1, P);
  if ((b.x + b.y) % 2 === 0) r4(c, PAL.H, x, y, P, 1);
}

function zeichneHaus(c, b) {
  const x = px(b.x), y = px(b.y), w = b.b * P, h = b.t * P;
  const sitz = b.art === 'sitz', gross = b.bild === 'blickfang', lager = b.typ === 'lager';
  r4(c, PAL.S, x - 1, y + 2, w - 1, h - 1);                      // Schatten nach links unten
  r4(c, PAL.k, x, y, w - 1, h - 1);
  if (sitz || gross) {
    r4(c, PAL.q, x + 1, y + 1, w - 3, h - 3);
    r4(c, sitz ? PAL.m : PAL['4'], x + 2, y + 2, w - 5, h - 6);
    r4(c, sitz ? PAL.M : PAL.s, x + 2, y + Math.floor(h / 2) - 1, w - 5, 1);
    for (let i = 2; i < w - 3; i += 3) r4(c, PAL.s, x + i, y + h - 4, 1, 2);
    if (sitz) { r4(c, PAL.a, x + w / 2 - 2, y + h / 2 - 3, 3, 3); r4(c, PAL.A, x + w / 2 - 2, y + h / 2 - 1, 3, 1); }
    return;
  }
  const dach = lager ? [PAL.b, PAL.H, PAL.B] : [PAL.r, PAL.o, PAL.R];
  r4(c, dach[0], x + 1, y + 1, w - 3, h - 3);
  r4(c, dach[1], x + 1, y + 1, w - 3, 1);
  r4(c, dach[2], x + 1, y + Math.floor(h / 2), w - 3, 1);
  r4(c, dach[2], x + 1, y + h - 3, w - 3, 1);
}

function zeichneTurm(c, b) {
  const x = px(b.x), y = px(b.y), w = b.b * P;
  r4(c, PAL.S, x - 2, y + 2, w, w - 1);
  r4(c, PAL.k, x - 1, y - 1, w + 1, w + 1);
  r4(c, PAL.s, x, y, w - 1, w - 1);
  for (let i = 0; i < w - 1; i += 2) { r4(c, PAL.q, x + i, y, 1, 1); r4(c, PAL.q, x + i, y + w - 2, 1, 1); r4(c, PAL.q, x, y + i, 1, 1); r4(c, PAL.q, x + w - 2, y + i, 1, 1); }
  r4(c, PAL.S, x + 2, y + 2, w - 5, w - 5);
  r4(c, PAL.I, x + 3, y + 3, 1, 1);
}

/* Wache von oben: Helm und Schultern, 2 × 2 */
function wache(c, x, y) { r4(c, PAL.k, x, y, 2, 2); r4(c, PAL.I, x, y, 1, 1); }

function zeichneStadt(c, stadt, erkundet) {
  for (const b of stadt.bauten) if (b.art === 'graben') { r4(c, PAL.d, px(b.x), px(b.y), P, P); r4(c, PAL.k, px(b.x), px(b.y) + 1, P, P - 2); }
  for (const b of stadt.bauten) if (b.art === 'mauer') r4(c, PAL.S, px(b.x) - 1, px(b.y) + 1, P, P);           // Schatten zuerst
  for (const b of stadt.bauten) if (b.art === 'mauer') zeichneMauer(c, stadt, b, !erkundet);
  for (const b of [...stadt.bauten].sort((p, q) => p.y - q.y)) {
    if (b.art === 'haus' || b.art === 'sitz') zeichneHaus(c, b);
    else if (b.art === 'turm') zeichneTurm(c, b);
    else if (b.art === 'tor') { r4(c, PAL.k, px(b.x) - 1, px(b.y) - 1, P + 2, P + 2); r4(c, erkundet ? PAL.x : PAL.S, px(b.x), px(b.y), P, P); r4(c, PAL.k, px(b.x) + 2, px(b.y), 1, P); }
  }
  for (const w of stadt.wachen) {
    const n = Math.max(1, Math.round(w.anteil * 24)), r = 5;
    for (let i = 0; i < n; i++) {
      const q = (i % r - (Math.min(r, n) - 1) / 2) * 3, t = Math.floor(i / r) * 3, quer = w.seite === 'o' || w.seite === 'w';
      wache(c, Math.round(px(w.x) + (quer ? t : q)), Math.round(px(w.y) + (quer ? q : t)));
    }
  }
}

function zeichneFrage(c, seite) {
  for (let y = 0; y < FRAGE.length; y++) for (let x = 0; x < 5; x++) {
    if (FRAGE[y][x] !== '#') continue;
    const ax = { n: M + 6 + x, s: M + 6 + x, w: A - 9 + x, o: B + 4 + x }[seite], ay = { n: A - 10 + y, s: B + 3 + y, w: M + 6 + y, o: M + 6 + y }[seite];
    r4(c, PAL.k, ax - 1, ay + 1, 1, 1); r4(c, PAL.W, ax, ay, 1, 1);
  }
}

function zeichneAuswahl(c, seite) {
  const h = (B - A) / 2;
  band(c, seite, -h, 1, 2 * h, 1, PAL.a);
  band(c, seite, -h, 2, 2 * h, 1, PAL.A);
}

/* Der Weg der gewählten Gruppe: goldene Punkte von Kachel zu Kachel */
function zeichneWeg(c, weg) {
  for (let i = 0; i < weg.length; i += 2) { const x = px(weg[i].x) + 1, y = px(weg[i].y) + 1; if (x < 0 || y < 0 || x >= L || y >= L) continue; r4(c, PAL.k, x - 1, y, 3, 3); r4(c, PAL.a, x, y, 2, 2); }
}

/* Fahne des eigenen Volks am Weg, der vom Dorf kommt */
function zeichneFahne(c, seite) {
  band(c, seite, -25, 4, 3, 1, PAL.G);
  band(c, seite, -24, 4, 1, 12, PAL.k);
  band(c, seite, -23, 9, 6, 7, PAL.k);
  band(c, seite, -22, 10, 4, 5, PAL.m);
  band(c, seite, -21, 12, 1, 1, PAL.a);
}

/* Eine Gruppe als Reihe kleiner Soldaten vor ihrer Seite; die Reserve steht weiter draußen. */
function zeichneGruppe(c, name, seite, soldaten, reihe) {
  const res = name === 'reserve', zahl = Math.max(1, Math.min(10, Math.ceil(soldaten / 2)));
  for (let i = 0; i < zahl; i++) {
    const e = (res ? 6 : -17) + (i % 5) * 3, t = (res ? 11 : 5 + reihe * 6) + Math.floor(i / 5) * 3;
    band(c, seite, e, t, 2, 2, PAL.k);
    band(c, seite, e, t, 1, 1, GRUPPEN_FARBE[name]);
    band(c, seite, e + 1, t + 1, 1, 1, GRUPPEN_DUNKEL[name]);
  }
}

/** Zeichnet das Lagebild in die Leinwand (Größe aus dem Element, Pixeldichte eingerechnet). */
export function zeichnePlanbild(leinwand, { stadt, erkundet = false, zugewandt = 's', gruppen = {}, aktiv = null, weg = null } = {}) {
  const dpr = Math.min(3, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
  const r = leinwand.getBoundingClientRect();
  const BW = Math.max(L, Math.round(r.width * dpr)), BH = Math.max(L, Math.round(r.height * dpr));
  if (leinwand.width !== BW || leinwand.height !== BH) { leinwand.width = BW; leinwand.height = BH; }
  const fach = Math.max(1, Math.floor(Math.min(BW, BH) / L));
  const puffer = document.createElement('canvas');
  puffer.width = L; puffer.height = L;
  const p = puffer.getContext('2d');
  zeichneBoden(p, stadt);
  zeichneStadt(p, stadt, erkundet);
  if (!erkundet) for (const s of ['n', 'o', 's', 'w']) zeichneFrage(p, s);
  if (aktiv) zeichneAuswahl(p, aktiv);
  if (weg) zeichneWeg(p, weg);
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
  c.drawImage(puffer, Math.round((BW - L * fach) / 2), Math.round((BH - L * fach) / 2), L * fach, L * fach);
}

/** Welche Seite liegt an der Stelle (x, y) in CSS-Pixeln der Leinwand? → 'n' | 'o' | 's' | 'w' */
export function seiteBei(leinwand, x, y) {
  const r = leinwand.getBoundingClientRect();
  const dx = x - r.width / 2, dy = y - r.height / 2;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'o' : 'w';
  return dy > 0 ? 's' : 'n';
}
