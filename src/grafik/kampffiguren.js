/* Figuren des Kampfbilds (KONZEPT 13.5): Reiter auf dem Pferd, Rammbock, Katapult, dazu die Gegner – Krieger,
   Schützen, Phalanx, Reiter, Streitwagen und Elefanten – in den Farben ihres Volkes.

   Eigene Zeichnungen im Stil der Dorf-Figuren (grafik/figuren.js): Blockkopf, dunkle Kontur, feste Palette, Licht von
   oben rechts, Bodenschatten als flache Ellipse. Fußsoldaten (Krieger, Schützen, Phalanx) und die Reiter oben auf
   ihren Tieren kommen aus figurRaster() und werden nur umgefärbt; Tiere, Wagen und Belagerungsgerät entstehen hier
   aus Rechtecken in einem kleinen Zeichen-Raster.

   Jedes Bild wird EINMAL in eine eigene kleine Leinwand gemalt und gemerkt (Schlüssel aus allem, was das Aussehen
   bestimmt); gezeichnet wird je Bild nur noch ein drawImage. Nur das Katapult malt seinen Wurfarm jedes Bild neu
   (ein paar Rechtecke).

   Maße: Fußsoldaten 12 × 17 wie im Dorf. Reiter ~24 hoch und 23 lang, Streitwagen ~40 lang, Elefant ~34 lang und
   27 hoch (wenige, groß), Rammbock ~34 lang mit 4 Mann, Katapult ~30 lang mit 3 Mann.

   Blickrichtung wie bei den Dorf-Figuren: 0 unten (zum Betrachter), 1 links, 2 rechts, 3 oben (Rücken). Streitwagen
   und Elefanten gibt es nur von der Seite (bei 0 und 3 bleibt die letzte Seite). */

import { PAL } from './palette.js';
import { figurRaster } from './figuren.js';

/* ------------------------------------------------------------------ Zeichen-Raster */

/** Raster mit Ursprung (ox, oy) = Fußpunkt; Koordinaten relativ dazu, y nach unten. */
class Raster {
  constructor(b, h, ox, oy) { this.b = b; this.h = h; this.ox = ox; this.oy = oy; this.p = new Array(b * h).fill('.'); }
  setze(x, y, z, hinter) {
    const X = x + this.ox, Y = y + this.oy;
    if (z === '.' || X < 0 || Y < 0 || X >= this.b || Y >= this.h) return;
    const i = Y * this.b + X;
    if (hinter && this.p[i] !== '.') return;
    this.p[i] = z;
  }
  hole(x, y) {
    const X = x + this.ox, Y = y + this.oy;
    return X < 0 || Y < 0 || X >= this.b || Y >= this.h ? '.' : this.p[Y * this.b + X];
  }
  rechteck(x, y, b, h, z, hinter) { for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) this.setze(x + i, y + j, z, hinter); }
  /** Dunkle Kontur um alles, was schon da ist (4er-Nachbarschaft). */
  umriss() {
    const neu = [];
    for (let Y = 0; Y < this.h; Y++) for (let X = 0; X < this.b; X++) {
      if (this.p[Y * this.b + X] !== '.') continue;
      const n = (x, y) => x >= 0 && y >= 0 && x < this.b && y < this.h && this.p[y * this.b + x] !== '.' && this.p[y * this.b + x] !== 'k';
      if (n(X - 1, Y) || n(X + 1, Y) || n(X, Y - 1) || n(X, Y + 1)) neu.push(Y * this.b + X);
    }
    for (const i of neu) this.p[i] = 'k';
  }
  /** Spiegelt waagerecht um den Ursprung (rechts ↔ links). */
  spiegle() {
    const q = this.p.slice();
    this.p.fill('.');
    for (let Y = 0; Y < this.h; Y++) for (let X = 0; X < this.b; X++) {
      const z = q[Y * this.b + X];
      if (z === '.') continue;
      const x2 = 2 * this.ox - X;
      if (x2 >= 0 && x2 < this.b) this.p[Y * this.b + x2] = z;
    }
  }
  /** Legt Zeilen (Text) mit linker oberer Ecke (x, y) ins Raster; farben = Umfärbung; nur Nicht-Leeres. */
  karte(zeilen, x, y, farben) {
    for (let j = 0; j < zeilen.length; j++) for (let i = 0; i < zeilen[j].length; i++) {
      const z = zeilen[j][i];
      if (z !== '.') this.setze(x + i, y + j, (farben && farben[z]) || z);
    }
  }
}

/* ------------------------------------------------------------------ Merker und Malen */

const merker = new Map();
const SCHATTEN_FARBE = 'rgba(40,24,48,0.3)';

/* Malt ein Raster in eine eigene Leinwand, darunter den Bodenschatten (schatten = halbe Breite in Pixeln, 0 = keiner). */
function male(r, schatten) {
  const l = document.createElement('canvas');
  l.width = r.b; l.height = r.h;
  const c = l.getContext('2d');
  if (schatten) {
    c.fillStyle = SCHATTEN_FARBE;
    const x = r.ox - 1, y = r.oy;
    c.fillRect(x - schatten + 2, y - 2, schatten * 2 - 4, 1);
    c.fillRect(x - schatten, y - 1, schatten * 2, 1);
    c.fillRect(x - schatten + 2, y, schatten * 2 - 4, 1);
  }
  for (let Y = 0; Y < r.h; Y++) for (let X = 0; X < r.b; X++) {
    const z = r.p[Y * r.b + X];
    if (z === '.') continue;
    c.fillStyle = PAL[z] || '#f0f';
    c.fillRect(X, Y, 1, 1);
  }
  return { bild: l, ox: r.ox, oy: r.oy };
}

function gemerkt(schluessel, bau) {
  let b = merker.get(schluessel);
  if (!b) { b = bau(); merker.set(schluessel, b); }
  return b;
}

/** Wie viele Bilder schon gemalt sind (Prüfen). */
export function kampfBilderZahl() { return merker.size; }

/* ------------------------------------------------------------------ Fußsoldaten aus figuren.js */

/* figurRaster: Raster 28 × 30, Figur-Spalte 0 liegt bei x = 8, Zeile 0 bei y = 12; Fußpunkt (Spalte 6, Zeile 17). */
const FX = 8, FY = 12;

function figurZeilen(bau) { return figurRaster(bau).zeilen; }

/* Umfärben nach Volk: Gewand und Schild der Krieger sind blau (u, U, 6), die der Phalanx rot (m, M). */
function farbtausch(look) {
  const [hell, mittel, dunkel] = look.kleid;
  return { '6': hell, u: mittel, U: dunkel, m: mittel, M: dunkel };
}

/** Bild eines Fußsoldaten der Gegner. art: 'krieger' | 'schuetze' | 'phalanx'. */
function feindFuss(art, look, aussehen, richtung, pose, bild) {
  return gemerkt(['f', art, look.id, aussehen, richtung, pose, bild].join('|'), () => {
    const typ = art === 'phalanx' ? 'speertraeger' : art === 'schuetze' ? 'schuetze' : 'krieger';
    const z = figurZeilen({ typ, aussehen, richtung, pose, bild });
    const r = new Raster(28, 30, FX + 6, FY + 17);
    const tausch = farbtausch(look);
    r.karte(z.map(zeile => zeile.replace(/[6uUmM]/g, ch => tausch[ch] || ch)), -FX - 6, -FY - 17);
    if (art === 'phalanx') {
      /* die Sarisse: der Speer reicht weit über den Kopf (ein Wald aus Spitzen) */
      const sx = (richtung === 2 || richtung === 3 ? 11 : 0) - 6, oben = -17;
      for (let y = oben - 9; y <= oben - 4; y++) r.setze(sx, y, 'b');
      for (let y = oben - 12; y <= oben - 10; y++) r.setze(sx, y, 'i');
      r.setze(sx - 1, oben - 10, 'I'); r.setze(sx + 1, oben - 10, 'I');
    }
    return male(r, 5);
  });
}

/* Die obere Hälfte einer Figur (Kopf und Körper, Zeilen 0–13) für Reiter, Wagenlenker und Elefantenführer.
   (x, y) = wo die Hüfte (Mitte, Zeile 13) im Raster liegt. */
function oberkoerper(r, typ, aussehen, richtung, x, y, tausch) {
  const z = figurZeilen({ typ, aussehen, richtung, pose: 'steht', bild: 0 });
  for (let j = 0; j <= FY + 13; j++) {
    const zeile = z[j];
    for (let i = 0; i < zeile.length; i++) {
      const ch = zeile[i];
      if (ch === '.') continue;
      r.setze(x + i - FX - 6, y + j - FY - 13, (tausch && tausch[ch]) || ch);
    }
  }
}

/* ------------------------------------------------------------------ Pferd */

/* Farben: [Fell, Fell dunkel, Glanz, Mähne] */
const PFERD_EIGEN = ['b', 'B', 'e', 'N'];

/** Pferd von der Seite, schaut nach rechts. Fußpunkt (0, 0). schritt: -1 steht, 0 / 1 Galopp. */
function pferdSeite(r, f, schritt, dx = 0, dy = 0) {
  const [fell, dunkel, glanz, maehne] = f;
  const hoch = schritt === 1 ? -1 : 0;
  const R = (x, y, b, h, z) => r.rechteck(x + dx, y + dy + hoch, b, h, z);
  R(-7, -10, 13, 5, fell); R(-7, -6, 13, 1, dunkel); R(-6, -10, 10, 1, glanz);
  R(4, -12, 3, 3, fell); R(6, -14, 3, 3, fell); R(8, -15, 3, 3, fell); R(10, -13, 2, 2, dunkel);
  r.setze(9 + dx, -14 + dy + hoch, 'k'); r.setze(8 + dx, -16 + dy + hoch, dunkel);
  for (const [x, y] of [[4, -13], [5, -14], [6, -15], [7, -15], [3, -12]]) r.setze(x + dx, y + dy + hoch, maehne);
  /* Schweif: im Galopp weht er waagerecht */
  const schweif = schritt >= 0 ? [[-8, -10], [-9, -10], [-10, -9], [-11, -9], [-12, -8]] : [[-8, -10], [-9, -9], [-9, -8], [-10, -7], [-10, -6]];
  for (const [x, y] of schweif) r.setze(x + dx, y + dy + hoch, maehne);
  /* Beine */
  const bein = (pkte, z) => { for (const [x, y] of pkte) r.setze(x + dx, y + dy, z); };
  if (schritt < 0) {
    for (const x of [-6, -4, 3, 5]) bein([[x, -5], [x, -4], [x, -3], [x, -2]], dunkel);
  } else if (schritt === 0) {
    bein([[4, -5], [5, -4], [6, -3], [7, -2]], dunkel); bein([[2, -5], [3, -4], [4, -3], [5, -2]], dunkel);
    bein([[-5, -5], [-6, -4], [-7, -3], [-8, -2]], dunkel); bein([[-3, -5], [-4, -4], [-5, -3], [-6, -2]], dunkel);
  } else {
    bein([[3, -6], [3, -5], [2, -4], [3, -3]], dunkel); bein([[5, -6], [6, -5], [6, -4], [5, -3]], dunkel);
    bein([[-4, -6], [-4, -5], [-3, -4], [-3, -3]], dunkel); bein([[-6, -6], [-6, -5], [-6, -4], [-5, -3]], dunkel);
  }
}

/** Pferd von vorn (kommt auf den Betrachter zu) oder von hinten. */
function pferdVorn(r, f, schritt, hinten) {
  const [fell, dunkel, glanz, maehne] = f;
  const auf = schritt === 1 ? -1 : 0;
  if (hinten) {
    r.rechteck(-4, -11 + auf, 8, 6, fell); r.rechteck(-4, -11 + auf, 8, 1, glanz); r.rechteck(1, -10 + auf, 3, 4, glanz);
    for (let y = -10; y <= -4; y++) r.setze(0, y + auf, maehne);
  } else {
    r.rechteck(-4, -10 + auf, 8, 5, fell); r.rechteck(1, -10 + auf, 3, 2, glanz);
    r.rechteck(-2, -16 + auf, 4, 6, fell); r.rechteck(-2, -11 + auf, 4, 2, dunkel);
    r.setze(-2, -14 + auf, 'k'); r.setze(1, -14 + auf, 'k');
    r.setze(-2, -17 + auf, dunkel); r.setze(1, -17 + auf, dunkel);
    r.setze(-1, -16 + auf, maehne); r.setze(0, -16 + auf, maehne);
  }
  const lang = (x, n) => { for (let y = -5; y < -5 + n; y++) r.setze(x, y, dunkel); };
  if (schritt === 0) { lang(-3, 4); lang(2, 2); } else if (schritt === 1) { lang(-3, 2); lang(2, 4); } else { lang(-3, 4); lang(2, 4); }
}

function schrittVon(geht, t, takt) { return geht ? (Math.floor(t * 8 + takt * 3) % 2) : -1; }

/** Reiter (eigene oder Gegner). */
function reiterBild(eigen, look, aussehen, richtung, schritt) {
  return gemerkt(['r', eigen ? 'e' : look.id, aussehen, richtung, schritt].join('|'), () => {
    const r = new Raster(40, 44, 20, 41);
    const f = eigen ? PFERD_EIGEN : (look.pferd || PFERD_EIGEN);
    const typ = eigen ? 'reiter' : 'krieger', tausch = eigen ? null : farbtausch(look);
    if (richtung === 0) {
      oberkoerper(r, typ, aussehen, 0, 0, -9, tausch);
      pferdVorn(r, f, schritt, false);
    } else if (richtung === 3) {
      pferdVorn(r, f, schritt, true);
      oberkoerper(r, typ, aussehen, 3, 0, -10, tausch);
    } else {
      pferdSeite(r, f, schritt);
      r.umriss();
      oberkoerper(r, typ, aussehen, 2, -1, -9, tausch);
      r.setze(-1, -7, eigen ? 'r' : tausch.u); r.setze(-1, -6, 'b'); r.setze(-2, -7, 'k'); r.setze(0, -7, 'k'); r.setze(-2, -6, 'k'); r.setze(0, -6, 'k');
      if (richtung === 1) r.spiegle();
      return male(r, 9);
    }
    r.umriss();
    return male(r, 5);
  });
}

/* ------------------------------------------------------------------ Streitwagen */

function rad(r, cx, cy, z) {
  for (const [x, y] of [[-1, -3], [0, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [-3, 0], [3, 0], [-3, 1], [3, 1], [-2, 2], [2, 2], [-1, 3], [0, 3], [1, 3]]) r.setze(cx + x, cy + y, z);
  for (const [x, y] of [[0, -2], [0, -1], [0, 1], [0, 2], [-2, 0], [-1, 0], [1, 0], [2, 0]]) r.setze(cx + x, cy + y, 'b');
  r.setze(cx, cy, 'I');
}

function wagenBild(look, aussehen, rechts, schritt) {
  return gemerkt(['w', look.id, aussehen, rechts, schritt].join('|'), () => {
    const r = new Raster(56, 44, 22, 41);
    const f = look.pferd || PFERD_EIGEN;
    const fern = [f[1], f[1], f[0], f[3]];
    pferdSeite(r, fern, schritt, 14, -2);
    pferdSeite(r, f, schritt === 0 ? 1 : schritt === 1 ? 0 : -1, 11, 0);
    /* Deichsel, Kasten, Rad */
    for (let x = -5; x <= 4; x++) r.setze(x, -8 + Math.round((x + 5) * -0.2), 'B');
    r.rechteck(-14, -12, 9, 6, 'b'); r.rechteck(-14, -12, 9, 1, 'H'); r.rechteck(-14, -7, 9, 1, 'B');
    r.rechteck(-13, -11, 2, 3, look.banner[0]); r.rechteck(-10, -11, 2, 3, look.banner[0]);
    r.umriss();
    rad(r, -10, -4, 'B');
    oberkoerper(r, 'krieger', aussehen, 2, -9, -12, farbtausch(look));
    r.rechteck(-14, -12, 9, 1, 'H');
    if (!rechts) r.spiegle();
    return male(r, 16);
  });
}

/* ------------------------------------------------------------------ Elefant */

function elefantBild(look, aussehen, rechts, schritt) {
  return gemerkt(['el', look.id, aussehen, rechts, schritt].join('|'), () => {
    const r = new Raster(48, 52, 18, 49);
    const auf = schritt === 1 ? -1 : 0;
    const R = (x, y, b, h, z) => r.rechteck(x, y + auf, b, h, z);
    R(-13, -20, 21, 11, 's'); R(-12, -21, 18, 1, 's'); R(-11, -20, 16, 1, 'q'); R(-13, -10, 21, 1, 'S');
    R(6, -24, 8, 12, 's'); R(7, -25, 6, 1, 's'); R(8, -24, 5, 1, 'q');
    R(4, -22, 5, 9, 'S'); R(4, -14, 4, 1, 'z');
    R(13, -15, 3, 4, 's'); R(14, -11, 2, 6, 's'); R(15, -5, 2, 1, 'S');
    r.setze(10, -20 + auf, 'k');
    for (const [x, y] of [[12, -13], [13, -12], [14, -11], [15, -11]]) r.setze(x, y + auf, 'W');
    for (let y = -18; y <= -13; y++) r.setze(-14, y + auf, 'S');
    /* Beine, im Schritt wechselnd */
    const bein = (x, kurz) => { r.rechteck(x, -9, 4, kurz ? 7 : 9, 's'); r.rechteck(x, kurz ? -3 : -1, 4, 1, 'q'); r.rechteck(x, -9, 1, kurz ? 7 : 9, 'S'); };
    bein(-12, schritt === 0); bein(-6, schritt === 1); bein(2, schritt === 1); bein(7, schritt === 0);
    /* Decke in den Farben des Volkes */
    R(-6, -23, 10, 3, look.banner[0]); R(-6, -21, 10, 1, look.banner[1]);
    r.umriss();
    oberkoerper(r, 'krieger', aussehen, 2, 1, -23 + auf, farbtausch(look));
    if (!rechts) r.spiegle();
    return male(r, 17);
  });
}

/* ------------------------------------------------------------------ Rammbock */

/** Rammbock ohne Mannschaft. ansicht: 'seite' (schaut nach rechts) | 'vorn' | 'hinten'; stoss 0…5 = wie weit der
    Balken vorschnellt; kaputt = zerbrochen am Boden. */
function rammBild(ansicht, rechts, stoss, kaputt) {
  return gemerkt(['ra', ansicht, rechts, stoss, kaputt].join('|'), () => {
    const r = new Raster(60, 44, 30, 41);
    if (kaputt) {
      r.rechteck(-14, -4, 12, 2, 'B'); r.rechteck(-3, -5, 9, 2, 'b'); r.rechteck(6, -3, 10, 2, '8');
      r.rechteck(-8, -7, 2, 3, 'n'); r.setze(9, -6, 'I'); r.setze(10, -6, 'E');
      r.umriss();
      return male(r, 0);
    }
    if (ansicht === 'seite') {
      for (const x of [-12, 0, 11]) r.rechteck(x, -19, 2, 13, 'B');
      r.rechteck(-14, -6, 28, 2, 'B');
      for (let x = -15; x <= 14; x++) { r.setze(x, -22, '8'); r.setze(x, -21, x % 3 ? '8' : 'b'); r.setze(x, -20, 'b'); }
      for (let x = -13; x <= 12; x++) r.setze(x, -23, 'H');
      for (const x of [-6, 6]) for (let y = -19; y <= -13; y++) r.setze(x, y, 't');
      r.rechteck(-16 + stoss, -12, 29, 3, 'n'); r.rechteck(-16 + stoss, -12, 29, 1, 'b');
      r.rechteck(13 + stoss, -13, 4, 5, 'I'); r.rechteck(13 + stoss, -10, 4, 2, 'E');
      r.umriss();
      for (const x of [-10, 0, 9]) rad(r, x, -3, 'B');
      if (!rechts) r.spiegle();
      return male(r, 16);
    }
    /* von vorn oder hinten: Giebel des Daches, Pfosten, Räder, Balkenkopf */
    for (let j = 0; j < 9; j++) { const w = 4 + j * 2; r.rechteck(-w / 2, -26 + j, w, 1, j < 2 ? 'H' : j % 3 ? '8' : 'b'); }
    r.rechteck(-11, -17, 22, 2, 'b');
    for (const x of [-10, 9]) r.rechteck(x, -15, 2, 11, 'B');
    r.rechteck(-12, -5, 24, 2, 'B');
    if (ansicht === 'vorn') { r.rechteck(-3, -13 + stoss, 6, 6, 'I'); r.rechteck(-3, -9 + stoss, 6, 2, 'E'); }
    else r.rechteck(-2, -13, 4, 4, 'n');
    for (const x of [-13, 12]) r.rechteck(x, -8, 2, 7, 'B');
    r.umriss();
    return male(r, 13);
  });
}

/* ------------------------------------------------------------------ Katapult (jedes Bild neu: der Arm bewegt sich) */

function linie(c, x0, y0, x1, y1, f, dicke = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  c.fillStyle = PAL[f];
  for (let i = 0; i <= n; i++) c.fillRect(Math.round(x0 + (x1 - x0) * i / n) - (dicke >> 1), Math.round(y0 + (y1 - y0) * i / n) - (dicke >> 1), dicke, dicke);
}

function kasten(c, x, y, b, h, f) {
  c.fillStyle = PAL.k; c.fillRect(x - 1, y - 1, b + 2, h + 2);
  c.fillStyle = PAL[f]; c.fillRect(x, y, b, h);
}

/** Katapult an (x, y). ansicht wie beim Rammbock; arm 0 = gespannt … 1 = hochgeschnellt; geladen = Stein im Löffel. */
export function zeichneKatapult(c, x, y, ansicht, rechts, arm, geladen, kaputt) {
  x = Math.round(x); y = Math.round(y);
  c.fillStyle = SCHATTEN_FARBE; c.fillRect(x - 15, y - 1, 30, 2);
  if (kaputt) {
    kasten(c, x - 12, y - 4, 10, 2, 'B'); kasten(c, x, y - 3, 12, 2, 'b'); kasten(c, x - 4, y - 7, 2, 4, 'n');
    return;
  }
  if (ansicht === 'seite') {
    const s = rechts ? 1 : -1, X = v => x + v * s - (s < 0 ? 1 : 0);
    const radX = [-9, 8];
    kasten(c, Math.min(X(-13), X(12)), y - 7, 26, 3, 'b');
    c.fillStyle = PAL.H; c.fillRect(Math.min(X(-13), X(12)), y - 7, 26, 1);
    /* Gestell mit Querbalken, gegen den der Arm schlägt */
    linie(c, X(-1), y - 6, X(3), y - 19, 'k', 3); linie(c, X(-1), y - 6, X(3), y - 19, 'B');
    linie(c, X(7), y - 6, X(3), y - 19, 'k', 3); linie(c, X(7), y - 6, X(3), y - 19, 'B');
    kasten(c, Math.min(X(0), X(6)), y - 18, 6, 2, 'n');
    /* Arm: dreht um die Achse hinten, von flach (gespannt) bis senkrecht */
    const w = Math.PI * (0.06 + 0.46 * arm), L = 17;
    const ax = X(-9), ay = y - 8;
    const tx = ax - s * Math.cos(w) * L, ty = ay - Math.sin(w) * L;
    linie(c, ax, ay, tx, ty, 'k', 3); linie(c, ax, ay, tx, ty, 'n');
    kasten(c, Math.round(tx) - 2, Math.round(ty) - 2, 4, 3, 'B');
    if (geladen) { c.fillStyle = PAL.S; c.fillRect(Math.round(tx) - 1, Math.round(ty) - 3, 3, 3); c.fillStyle = PAL.s; c.fillRect(Math.round(tx), Math.round(ty) - 3, 2, 1); }
    for (const rx of radX) { kasten(c, X(rx) - 2, y - 4, 5, 4, 'B'); c.fillStyle = PAL.I; c.fillRect(X(rx), y - 3, 1, 1); }
    return;
  }
  /* von vorn / hinten: Rahmen, Querbalken auf zwei Pfosten, der Arm als senkrechter Balken */
  kasten(c, x - 11, y - 7, 22, 3, 'b'); c.fillStyle = PAL.H; c.fillRect(x - 11, y - 7, 22, 1);
  kasten(c, x - 8, y - 19, 2, 12, 'B'); kasten(c, x + 6, y - 19, 2, 12, 'B');
  kasten(c, x - 8, y - 20, 16, 2, 'n');
  const spitze = ansicht === 'vorn' ? Math.round(y - 4 - arm * 18) : Math.round(y - 9 - arm * 13);
  const fuss = y - 7;
  kasten(c, x - 1, Math.min(spitze, fuss), 2, Math.abs(fuss - spitze) + 1, 'n');
  kasten(c, x - 2, spitze - 2, 4, 3, 'B');
  if (geladen) { c.fillStyle = PAL.S; c.fillRect(x - 1, spitze - 3, 3, 3); }
  for (const rx of [-12, 11]) kasten(c, x + rx, y - 6, 2, 6, 'B');
}

/* ------------------------------------------------------------------ Öffentliche Zeichenfunktionen */

function setzeBild(c, b, x, y) { c.drawImage(b.bild, Math.round(x) - b.ox, Math.round(y) - b.oy); }

/** Pose eines Fußsoldaten wie in figuren.js: gehen (4 Bilder, 6 je Sekunde) oder stehen und atmen. */
function poseVon(geht, t, takt) {
  if (geht) return ['geht', Math.floor(t * 6 + takt * 4) % 4];
  return ['steht', Math.sin(t * 1.6 + takt * 6.283) > 0.6 ? 1 : 0];
}

/** Zeichnet einen Gegner. art: 'krieger' | 'schuetze' | 'phalanx' | 'reiter' | 'streitwagen' | 'elefant'.
    (x, y) = Fußpunkt in Weltpixeln, richtung 0…3, geht (bool), seitlich (letzte Seitenrichtung 1 oder 2). */
export function zeichneFeind(c, art, look, aussehen, richtung, geht, t, takt, x, y, seitlich = 1) {
  if (art === 'reiter') return setzeBild(c, reiterBild(false, look, aussehen % 8, richtung, schrittVon(geht, t, takt)), x, y);
  if (art === 'streitwagen') return setzeBild(c, wagenBild(look, aussehen % 8, (richtung === 1 || richtung === 2 ? richtung : seitlich) === 2, schrittVon(geht, t, takt)), x, y);
  if (art === 'elefant') return setzeBild(c, elefantBild(look, aussehen % 8, (richtung === 1 || richtung === 2 ? richtung : seitlich) === 2, geht ? Math.floor(t * 3 + takt) % 2 : -1), x, y);
  const [pose, bild] = poseVon(geht, t, takt);
  setzeBild(c, feindFuss(art, look, aussehen % 8, richtung, pose, bild), x, y);
}

/** Eigener Reiter auf dem Pferd. */
export function zeichneEigenenReiter(c, aussehen, richtung, geht, t, takt, x, y) {
  setzeBild(c, reiterBild(true, null, aussehen % 8, richtung, schrittVon(geht, t, takt)), x, y);
}

/** Rammbock (ohne Mannschaft, die zeichnet die Szene als Figuren daneben). */
export function zeichneRammbock(c, ansicht, rechts, stoss, kaputt, x, y) {
  setzeBild(c, rammBild(ansicht, !!rechts, Math.max(0, Math.min(5, Math.round(stoss))), !!kaputt), x, y);
}

/** Wie breit (halb, in Weltpixeln) eine Figur im Nahkampf ist – so weit stehen sich zwei gegenüber. */
export function halbeBreite(art) {
  return { reiter: 9, streitwagen: 14, elefant: 15, rammbock: 15, katapult: 14 }[art] || 0;
}

/** Bild eines Gegners als Raster-Text (für Tests, ohne Leinwand). */
export function feindRasterText(art, look, aussehen = 0, richtung = 2) {
  const typ = art === 'phalanx' ? 'speertraeger' : art === 'schuetze' ? 'schuetze' : 'krieger';
  const tausch = farbtausch(look);
  return figurZeilen({ typ, aussehen, richtung, pose: 'steht', bild: 0 }).map(z => z.replace(/[6uUmM]/g, ch => tausch[ch] || ch));
}
