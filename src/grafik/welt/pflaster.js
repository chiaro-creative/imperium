/* Straßen und Trampelspuren. Zwei Teile:

   1. wegPlan(z): reine Rechnung – wo liegt Pflaster, mit welchen Nachbarn ist es verbunden, wo laufen Trampelpfade
      von den Türen zur nächsten Straße. Läuft ohne Browser (wird in Node getestet).
   2. maleKachel(…): malt eine Kachel (32×32) des fertigen Bodens: Grund kopieren, Trampelspur, Pflaster.
      Jeder Bildpunkt hängt nur von seinem Ort und vom Plan ab. Darum kann boden.js nach einer Änderung
      nur die betroffenen Kacheln neu malen, und alles passt trotzdem nahtlos zusammen.

   Das Pflaster ist römisches Vieleck-Pflaster: unregelmäßige Platten in warmen Sandtönen mit erdbraunen Fugen.
   Es darf nie wie die Mauer aussehen (graue Quader in geraden Lagen) – darum keine Grautöne, keine Reihen. */

import { KACHEL, KARTE } from '../../kern/konstanten.js';
import { GEBAEUDE } from '../../daten/gebaeude.js';
import { tuer } from '../../kern/raster.js';
import { hash, rausch, FZ } from './pixelbild.js';

const N = KARTE;

/* Kennung je Kachel im Feld plan.weg */
export const W_DA = 1, W_OBEN = 2, W_RECHTS = 4, W_UNTEN = 8, W_LINKS = 16;   // W_OBEN usw.: an dieser Seite geht es weiter (kein Rand)
/* Kennung je Kachel im Feld plan.pfad (Trampelspur) */
export const P_DA = 1, P_OBEN = 2, P_RECHTS = 4, P_UNTEN = 8, P_LINKS = 16, P_TUER = 32, P_TUER_LINKS = 64;

const PFAD_WEITE = 5;        // so viele Kacheln weit sucht eine Tür die nächste Straße

/** Braucht dieses Gebäude einen Trampelpfad vor der Tür? (Mauern, Gräben, Deko und Plätze nicht) */
export function hatTuer(def) { return !def.mauer && !def.deko && !def.ziehbar && !def.begehbar; }

/** Rechnet aus dem Spielzustand, wo Pflaster und Trampelspuren liegen.
    Gibt { weg, pfad } zurück: zwei Felder mit KARTE×KARTE Kennungen (siehe oben). */
export function wegPlan(z) {
  const weg = new Uint8Array(N * N), pfad = new Uint8Array(N * N);
  const fest = new Uint8Array(N * N);      // 0 frei · 1 Gebäude · 2 begehbarer Platz (Tor, Marktplatz) · 3 begehbare Deko
  const tuerOben = new Uint8Array(N * N);  // 1 = direkt über dieser Kachel liegt die Tür eines Hauses
  const innen = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def) continue;
    const art = def.begehbar ? (def.deko ? 3 : 2) : 1;
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) if (innen(g.x + dx, g.y + dy)) fest[(g.y + dy) * N + g.x + dx] = art;
  }
  for (const k in z.wege) {
    const komma = k.indexOf(','), x = Number(k.slice(0, komma)), y = Number(k.slice(komma + 1));
    if (innen(x, y) && fest[y * N + x] !== 1) weg[y * N + x] = W_DA;
  }
  /* Unter einem Tor liegt Pflaster, sobald eine Straße hinführt (man sieht es durch den Torbogen). */
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.tor || !innen(g.x, g.y)) continue;
    const an = (x, y) => innen(x, y) && z.wege[x + ',' + y];
    if (an(g.x, g.y - 1) || an(g.x, g.y + 1) || an(g.x - 1, g.y) || an(g.x + 1, g.y)) weg[g.y * N + g.x] = W_DA;
  }
  /* Türen: Dort reicht das Pflaster bis an die Schwelle. Bei gerader Hausbreite liegt die Tür zwischen zwei Kacheln. */
  const tueren = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !hatTuer(def)) continue;
    const t = tuer(g);
    if (!innen(t.kx, t.ky)) continue;
    tueren.push({ kx: t.kx, ky: t.ky, links: def.b % 2 === 0 });
    if (def.flach) continue;                       // Felder haben keine Schwelle
    tuerOben[t.ky * N + t.kx] = 1;
    if (def.b % 2 === 0) tuerOben[t.ky * N + t.kx - 1] = 1;
  }
  /* Verbindungen des Pflasters */
  const haelt = (x, y) => innen(x, y) && (weg[y * N + x] || fest[y * N + x] === 2);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (!weg[i]) continue;
    let m = W_DA;
    if (haelt(x, y - 1) || tuerOben[i]) m |= W_OBEN;
    if (haelt(x + 1, y)) m |= W_RECHTS;
    if (haelt(x, y + 1)) m |= W_UNTEN;
    if (haelt(x - 1, y)) m |= W_LINKS;
    weg[i] = m;
  }

  /* Trampelpfade: von allen Straßen und Plätzen aus zählen, wie weit jede freie Kachel entfernt ist … */
  const weit = new Uint8Array(N * N).fill(255);
  let rand = [];
  for (let i = 0; i < N * N; i++) if (weg[i] || fest[i] === 2) { weit[i] = 0; rand.push(i); }
  for (let schritt = 1; schritt <= PFAD_WEITE && rand.length; schritt++) {
    const neu = [];
    for (const i of rand) {
      const x = i % N, y = (i / N) | 0;
      for (const [nx, ny] of [[x, y + 1], [x - 1, y], [x + 1, y], [x, y - 1]]) {
        if (!innen(nx, ny)) continue;
        const j = ny * N + nx;
        if (fest[j] || weit[j] !== 255) continue;
        weit[j] = schritt; neu.push(j);
      }
    }
    rand = neu;
  }
  /* … dann von jeder Tür bergab zur Straße gehen und die Spur merken. */
  const RICHTUNG = [[0, 1, P_UNTEN, P_OBEN], [-1, 0, P_LINKS, P_RECHTS], [1, 0, P_RECHTS, P_LINKS], [0, -1, P_OBEN, P_UNTEN]];
  for (const t of tueren) {
    let x = t.kx, y = t.ky, i = y * N + x;
    if (fest[i] || weg[i]) continue;
    pfad[i] |= P_DA | P_TUER | (t.links ? P_TUER_LINKS : 0);
    while (weit[i] !== 255 && weit[i] > 0) {
      let weiter = false;
      for (const [dx, dy, hin, her] of RICHTUNG) {
        const nx = x + dx, ny = y + dy;
        if (!innen(nx, ny)) continue;
        const j = ny * N + nx;
        if (weit[j] !== weit[i] - 1) continue;
        pfad[i] |= hin;
        if (weit[j] > 0) pfad[j] |= P_DA | her;
        x = nx; y = ny; i = j; weiter = true;
        break;
      }
      if (!weiter) break;
    }
  }
  return { weg, pfad };
}

/* ------------------------------------------------------------------------------------------------------------------ */

const RASTER = 8;            // mittlere Plattengröße in Weltpixeln
const EINZUG = 3;            // an freien Seiten bleibt so viel Abstand zum Kachelrand
const ECKE = 10;             // Rundung an freien Ecken

/* Liegt der Punkt im Pflaster? einzug = Abstand zum Rand an freien Seiten. */
function imPflaster(weg, x, y, einzug) {
  const kx = x >> 5, ky = y >> 5;
  if (kx < 0 || ky < 0 || kx >= N || ky >= N) return false;
  const m = weg[ky * N + kx];
  if (!m) return false;
  const lx = x - (kx << 5), ly = y - (ky << 5), rx = KACHEL - 1 - lx, uy = KACHEL - 1 - ly;
  const o = !(m & W_OBEN), r = !(m & W_RECHTS), u = !(m & W_UNTEN), l = !(m & W_LINKS);
  if ((o && ly < einzug) || (u && uy < einzug) || (l && lx < einzug) || (r && rx < einzug)) return false;
  /* freie Ecken sind rund */
  const e = ECKE + einzug;
  let dx = -1, dy = -1;
  if (o && l && lx < e && ly < e) { dx = e - lx; dy = e - ly; }
  else if (o && r && rx < e && ly < e) { dx = e - rx; dy = e - ly; }
  else if (u && l && lx < e && uy < e) { dx = e - lx; dy = e - uy; }
  else if (u && r && rx < e && uy < e) { dx = e - rx; dy = e - uy; }
  return dx < 0 || dx * dx + dy * dy <= ECKE * ECKE;
}

/* Zu welcher Platte gehört der Punkt? Die Platten sind die Zellen um verwackelte Rasterpunkte.
   Gibt eine Nummer zurück (für jede Platte eindeutig) und legt deren Mittelpunkt in MITTE ab. */
const MITTE = [0, 0];
function platte(x, y) {
  const gx = Math.floor(x / RASTER), gy = Math.floor(y / RASTER);
  let best = 1e9, bx = 0, by = 0;
  for (let cy = gy - 1; cy <= gy + 1; cy++) for (let cx = gx - 1; cx <= gx + 1; cx++) {
    const sx = cx * RASTER + 1 + hash(cx, cy, 61) * (RASTER - 2), sy = cy * RASTER + 1 + hash(cx, cy, 62) * (RASTER - 2);
    /* etwas breiter als hoch: Die Platten liegen flach, wir schauen schräg von oben */
    const d = (x - sx) * (x - sx) * 0.8 + (y - sy) * (y - sy) * 1.25;
    if (d < best) { best = d; bx = cx; by = cy; MITTE[0] = sx; MITTE[1] = sy; }
  }
  return (by + 4) * 4096 + bx + 4;
}

/* Arbeitsfelder für eine Kachel mit 2 Pixeln Rand (damit Fugen und Kanten am Kachelrand stimmen) */
const R = 2, SEITE = KACHEL + R * 2;
const zelle = new Int32Array(SEITE * SEITE);

/* Sandtöne des Pflasters, hell → dunkel. Je Platte ein Grundton, die Oberkante einen Ton heller. */
const STEIN = ['pflasterLicht', 'pflasterHell', 'pflaster', 'pflasterWarm', 'pflasterDunkel'];

/** Malt die Kachel (kx, ky) nach ziel (Pixelbild) an die Stelle (zx, zy).
    grund = Pixelbild des ganzen Grunds, zone = Zonen aus wiese.js, plan = wegPlan(z), ton = toene(jz), jz = Jahreszeit. */
export function maleKachel(ziel, zx, zy, grund, zone, plan, ton, jz, kx, ky) {
  const x0 = kx * KACHEL, y0 = ky * KACHEL, G = grund.b;
  /* 1. Grund kopieren */
  for (let y = 0; y < KACHEL; y++) {
    const von = (y0 + y) * G + x0;
    ziel.d.set(grund.d.subarray(von, von + KACHEL), (zy + y) * ziel.b + zx);
  }
  const i = ky * N + kx;
  const setze = (lx, ly, f) => { ziel.d[(zy + ly) * ziel.b + zx + lx] = f; };

  /* 2. Trampelspur: schmaler, ausgetretener Pfad aus einzelnen Erdpunkten */
  const p = plan.pfad[i];
  if (p && !plan.weg[i]) {
    const tx = p & P_TUER_LINKS ? 0 : 16;
    for (let ly = 0; ly < KACHEL; ly++) for (let lx = 0; lx < KACHEL; lx++) {
      const x = x0 + lx, y = y0 + ly;
      if (zone[y * G + x] === 3) continue;                       // auf dem Feldweg ist schon Erde
      let d = 99;
      const ax = Math.abs(lx - 15.5), ay = Math.abs(ly - 15.5);
      if (p & P_OBEN && ly < 16) d = Math.min(d, ax);
      if (p & P_UNTEN && ly >= 16) d = Math.min(d, ax);
      if (p & P_LINKS && lx < 16) d = Math.min(d, ay);
      if (p & P_RECHTS && lx >= 16) d = Math.min(d, ay);
      if (p & (P_OBEN | P_UNTEN | P_LINKS | P_RECHTS)) d = Math.min(d, Math.hypot(ax, ay));
      if (p & P_TUER) {
        /* ausgetretene Stelle vor der Schwelle und der Weg von dort zur Kachelmitte */
        d = Math.min(d, Math.hypot((lx - tx) * 0.5, ly - 2) - 2.5);
        const k = Math.max(0, Math.min(1, ly / 15.5)), sx = tx + (15.5 - tx) * k;
        if (ly < 16) d = Math.min(d, Math.abs(lx - sx));
        if (!(p & (P_OBEN | P_UNTEN | P_LINKS | P_RECHTS))) d = Math.min(d, Math.hypot(ax * 0.6, ay) - 1);
      }
      d += (rausch(x, y, 9, 71) - 0.5) * 5 + (rausch(x, y, 31, 72) - 0.5) * 3;
      const h = hash(x, y, 73);
      /* innen blanke Erde, außen platt getretenes, helleres Gras */
      if (d < 1.8) setze(lx, ly, h < 0.5 ? ton.erdeHell : h < 0.78 ? ton.erde : ton.tritt);
      else if (d < 3.6) { if (h < 0.8) setze(lx, ly, h < 0.16 ? ton.erdeHell : h < 0.3 ? ton.erde : ton.tritt); }
      else if (d < 5.6) { if (h < 0.4) setze(lx, ly, h < 0.05 ? ton.erde : ton.tritt); }
      else if (d < 7.5) { if (h < 0.12) setze(lx, ly, ton.tritt); }
    }
  }

  /* 3. Pflaster. Liegt weder hier noch nebenan welches, sind wir fertig. */
  const weg = plan.weg;
  const hier = weg[i];
  const nachbar = (dx, dy) => { const x = kx + dx, y = ky + dy; return x >= 0 && y >= 0 && x < N && y < N && weg[y * N + x]; };
  if (!hier) {
    /* Saum: neben dem Pflaster ist das Gras ein, zwei Pixel weit abgetreten */
    const o = nachbar(0, -1), r = nachbar(1, 0), u = nachbar(0, 1), l = nachbar(-1, 0);
    if (!o && !r && !u && !l) return;
    for (let ly = 0; ly < KACHEL; ly++) for (let lx = 0; lx < KACHEL; lx++) {
      let d = 9;
      if (o) d = Math.min(d, ly + 1);
      if (u) d = Math.min(d, KACHEL - ly);
      if (l) d = Math.min(d, lx + 1);
      if (r) d = Math.min(d, KACHEL - lx);
      if (d > 2) continue;
      const h = hash(x0 + lx, y0 + ly, 74);
      if (h < (d === 1 ? 0.5 : 0.2)) setze(lx, ly, h < 0.12 ? ton.erdeHell : ton.erde);
    }
    return;
  }

  /* Platten bestimmen (mit Rand) */
  for (let ly = -R; ly < KACHEL + R; ly++) for (let lx = -R; lx < KACHEL + R; lx++) {
    const x = x0 + lx, y = y0 + ly;
    let nr = -1;
    if (imPflaster(weg, x, y, 1)) {
      const k = platte(x, y);
      if (imPflaster(weg, Math.round(MITTE[0]), Math.round(MITTE[1]), EINZUG)) nr = k;
    }
    zelle[(ly + R) * SEITE + lx + R] = nr;
  }
  const FROST = FZ['0'];
  const LAUB = [FZ.r, FZ.o, FZ.Y, FZ.d];
  for (let ly = 0; ly < KACHEL; ly++) for (let lx = 0; lx < KACHEL; lx++) {
    const x = x0 + lx, y = y0 + ly, zi = (ly + R) * SEITE + lx + R;
    const nr = zelle[zi], h = hash(x, y, 75);
    if (nr < 0) {
      /* zwischen Platten und Gras: festgetretene Erde, in die das Gras hineinwächst */
      if (!imPflaster(weg, x, y, 0)) { if (h < 0.3) setze(lx, ly, ton.erde); continue; }
      if (h < 0.2) continue;                                              // Grashalm bleibt stehen
      setze(lx, ly, h < 0.5 ? ton.erdeHell : h < 0.93 ? ton.erde : FZ.fugeDunkel);
      continue;
    }
    const rechts = zelle[zi + 1], unten = zelle[zi + SEITE], oben = zelle[zi - SEITE], links = zelle[zi - 1];
    /* Fuge: wo rechts oder unten eine andere Platte beginnt */
    if ((rechts >= 0 && rechts !== nr) || (unten >= 0 && unten !== nr)) {
      let f = h < 0.2 ? FZ.fugeDunkel : FZ.fuge;
      if (jz < 2 && h > 0.93) f = ton.halm;                                // Gras und Moos in den Fugen
      else if (jz === 3 && h > 0.9) f = FROST;
      setze(lx, ly, f);
      continue;
    }
    const cx = (nr % 4096) - 4, cy = ((nr / 4096) | 0) - 4;
    const wahl = hash(cx, cy, 63);
    let stufe = wahl < 0.36 ? 1 : wahl < 0.68 ? 2 : wahl < 0.88 ? 3 : wahl < 0.95 ? 4 : 1;
    /* Licht von oben rechts: Oberkante heller, an der Kante zum Gras unten und links dunkler */
    const kanteOben = oben !== nr, kanteUnten = unten < 0, kanteLinks = links < 0;
    if (kanteOben && hash(cx, cy, 64) < 0.75) stufe--;
    else if (kanteUnten || kanteLinks) stufe = Math.min(4, stufe + 1);
    else if (h < 0.07) stufe = Math.min(4, stufe + 1);                     // kleine Narben im Stein
    else if (h > 0.965) stufe = Math.max(0, stufe - 1);
    let f = FZ[STEIN[stufe]];
    if (jz === 3) { if (rausch(x, y, 3.5, 77) + (rausch(x, y, 13, 76) - 0.5) * 0.9 > 0.88) f = FROST; }   // Reif in kleinen Inseln
    else if (jz === 2 && h > 0.987) f = LAUB[(h * 4000 | 0) % 4];
    setze(lx, ly, f);
  }
}
