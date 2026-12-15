/* Boden des Dorfes: Wiese, Wege, Trampelspuren, Feldgrenze und die wilde Natur am Rand.

   So ist es aufgebaut (alles Weitere liegt im Ordner welt/):
     welt/natur.js          wo draußen Bäume, Felsen, Sträucher und Grenzsteine stehen (je Forum-Stufe)
     welt/natur-sprites.js  ihre Bilder in vier Jahreszeiten
     welt/wiese.js          malt den Grund der ganzen Karte (Rasen, Wildwiese, Wald, Blumen, Laub, Raureif)
     welt/pflaster.js       Straßenpflaster und Trampelspuren
     welt/pixelbild.js      Hilfen zum schnellen Malen einzelner Pixel

   Der Boden wird EINMAL in eine große Leinwand (1664×1664) gemalt und gemerkt. Neu gemalt wird der Grund nur,
   wenn die Jahreszeit oder die Forum-Stufe wechselt – dann in Teilen über etwa eine Sekunde verteilt, während der alte
   Grund noch zu sehen ist (sonst hinge das Bild an dieser Stelle spürbar). Ändern sich Wege oder Gebäude (z.rev), werden nur die
   betroffenen Kacheln ausgetauscht. Je Bild kostet der Boden darum nur ein einziges drawImage.

   Außerhalb der Karte geht der Wald endlos weiter: Dafür gibt es ein vorab gemaltes Musterbild (1025×1025, je Jahreszeit
   einmal, mit dem Grund zusammen gemalt), das nur über den sichtbaren Teil außerhalb der Karte gelegt wird – meist
   eine Handvoll drawImage. Der Kartenrand geht in genau dieses Muster über (welt/wiese.js), darum gibt es keine Kante.

   Am Südrand fließt der Fluss (welt/fluss.js, welt/flussbild.js): ein gemaltes Band, das sich nach 4096 Pixeln
   wiederholt und je Bild mit ein oder zwei drawImage über Grund und Außenwald gelegt wird; dazu ein paar wandernde
   Lichtstreifen. Steht ein Hafen (auch als Baustelle), ist der Wald um ihn gerodet (lichtung, neu gemalt wie beim
   Forum-Ausbau). */

import { KACHEL, KARTE } from '../kern/konstanten.js';
import { zeitInfo } from '../kern/zeit.js';
import { kamera } from '../ui/kamera.js';
import { istBaum, WELT, feldInPixeln } from './welt/natur.js';
import { baufeld } from '../kern/raster.js';
import { feldMitRodung } from '../dorf/rodung.js';
import { naturPlanMitRodung } from './rodung.js';
import { naturSprite } from './welt/natur-sprites.js';
import { erzeugeGrundSchritte, toene } from './welt/wiese.js';
import { wegPlan, maleKachel } from './welt/pflaster.js';
import { neuesBild } from './welt/pixelbild.js';
import { helligkeit } from '../kern/zeit.js';
import { flussBandSchritte, zeichneFlussLicht } from './welt/flussbild.js';

let stand = null;      // alles Gemerkte zum aktuellen Feld und zur Jahreszeit (stand.stufe = Kennung des Felds, siehe felder)
let bau = null;        // Grund im Bau (neue Jahreszeit, Forum-Ausbau): { stufe, jz, schritte }
const BAU_ZEIT = 5;    // Millisekunden je Bild, die der neue Grund nebenher bekommt

/* bauen = true nur aus zeichneBoden: der neue Grund bekommt genau einmal je Bild seine Zeit. */
function hole(z, bauen = false) {
  const jz = zeitInfo(z).jahreszeit, stufe = felder(z).schluessel, li = lichtung(z);
  if (!stand) uebernimm(fertigBauen(neuerGrund(stufe, jz, z, li)));       // Start: sofort
  else if (bauen && (stand.stufe !== stufe || stand.jz !== jz || stand.lichtung !== li)) baueWeiter(stufe, jz, z, li);
  if (stand.z !== z || stand.rev !== z.rev) { tauscheKacheln(wegPlan(z)); stand.z = z; stand.rev = z.rev; }
  return stand;
}

/* Neue Jahreszeit oder Forum-Stufe: Der Grund wird in Teilen gemalt, je Bild nur BAU_ZEIT Millisekunden.
   Bis er fertig ist (etwa eine Sekunde), bleibt der alte zu sehen. Dann wird in einem Bild umgeschaltet. */
function baueWeiter(stufe, jz, z, li) {
  if (!bau || bau.stufe !== stufe || bau.jz !== jz || bau.lichtung !== li) bau = { stufe, jz, lichtung: li, schritte: neuerGrund(stufe, jz, z, li) };
  const ende = performance.now() + BAU_ZEIT;
  do {
    const r = bau.schritte.next();
    if (r.done) { bau = null; uebernimm(r.value); return; }
  } while (performance.now() < ende);
}

function fertigBauen(schritte) {
  for (;;) { const r = schritte.next(); if (r.done) return r.value; }
}

/* Malt den Grund samt Wegen in ein Pixelbild (noch nicht auf die Leinwand). Generator: hält nach jedem Stück an. */
/* Ist der Wald um den Hafen gerodet? Sobald ein Hafen steht oder gebaut wird. */
function lichtung(z) { return z.gebaeude.some(g => g.typ === 'hafen'); }

/* Feld des Bodens: Rasen wächst im Baufeld, die Natur weicht schon vor dem Streifen, der gerade gerodet wird
   (dorf/rodung.js; die Bäume darin fällt grafik/rodung.js nacheinander). Seit dem Roden ist das Feld ein Rechteck,
   darum ist die Kennung das Feld selbst und nicht mehr die Forum-Stufe. */
function felder(z) {
  const g = baufeld(z), n = feldMitRodung(z);
  const schluessel = [g.x0, g.y0, g.x1, g.y1, n.x0, n.y0, n.x1, n.y1].join(',');
  return { grund: feldInPixeln(g), natur: feldInPixeln(n), schluessel };
}

function* neuerGrund(stufe, jz, z, li = false) {
  const fe = felder(z);
  const plan = naturPlanMitRodung(z, li);
  const { bild, zone, muster } = yield* erzeugeGrundSchritte({ ...plan, feld: fe.grund }, jz);
  const ton = toene(jz);
  /* Wege und Trampelspuren gleich mit hinein, damit beim Umschalten nichts mehr zu tun bleibt */
  const fertig = neuesBild(WELT, WELT);
  fertig.d.set(bild.d);
  yield;
  const wege = wegPlan(z), rev = z.rev;
  const dran = kachelnZumMalen(null, wege);
  let n = 0;
  for (let i = 0; i < dran.length; i++) {
    if (!dran[i]) continue;
    maleKachel(fertig, (i % KARTE) * KACHEL, ((i / KARTE) | 0) * KACHEL, bild, zone, wege, ton, jz, i % KARTE, (i / KARTE) | 0);
    if (++n % 40 === 0) yield;
  }
  const natur = baueNatur(plan, jz);
  yield;
  const fluss = yield* flussBandSchritte(jz, ton);
  return { stufe, jz, lichtung: li, plan, grund: bild, zone, ton, fertig, wege, z, rev, natur, muster, fluss };
}

/* Bringt den fertig gemalten Grund auf die Leinwand. */
function uebernimm(neu) {
  let leinwand = stand?.leinwand, c = stand?.c;
  if (!leinwand) {
    leinwand = document.createElement('canvas');
    leinwand.width = leinwand.height = WELT;
    c = leinwand.getContext('2d');
  }
  const daten = c.createImageData(WELT, WELT);
  new Uint32Array(daten.data.buffer).set(neu.fertig.d);
  c.putImageData(daten, 0, 0);
  /* Musterbild des Außenwalds: nur neu auf die Leinwand, wenn es ein anderes ist (es hängt nur an der Jahreszeit) */
  let wald = stand?.wald;
  if (!wald || wald.quelle !== neu.muster) {
    const mb = neu.muster.bild;
    const l = wald?.leinwand || document.createElement('canvas');
    if (!wald) { l.width = mb.b; l.height = mb.h; }
    const wc = l.getContext('2d'), wd = wc.createImageData(mb.b, mb.h);
    new Uint32Array(wd.data.buffer).set(mb.d);
    wc.putImageData(wd, 0, 0);
    wald = { leinwand: l, quelle: neu.muster, p: neu.muster.p, s: neu.muster.s };
  }
  /* Band des Flusses: nur neu auf die Leinwand, wenn es ein anderes ist (es hängt nur an der Jahreszeit). In Stücken
     von FLUSS_STUECK Pixeln (+1 Spalte Überlappung): Leinwände über 4096 Pixel Breite zeichnen manche Grafikkarten
     nicht mehr selbst, das kostete je Bild mehrere Millisekunden. */
  let fluss = stand?.fluss;
  if (!fluss || fluss.quelle !== neu.fluss) {
    const fb = neu.fluss.bild, teile = [];
    for (let tx = 0, i = 0; tx < fb.b - 1; tx += FLUSS_STUECK, i++) {
      const b = Math.min(FLUSS_STUECK + 1, fb.b - tx);
      const l = fluss?.teile[i] || document.createElement('canvas');
      if (l.width !== b || l.height !== fb.h) { l.width = b; l.height = fb.h; }
      const fc = l.getContext('2d'), fd = fc.createImageData(b, fb.h), d = new Uint32Array(fd.data.buffer);
      for (let y = 0; y < fb.h; y++) d.set(fb.d.subarray(y * fb.b + tx, y * fb.b + tx + b), y * b);
      fc.putImageData(fd, 0, 0);
      teile.push(l);
    }
    fluss = { teile, h: fb.h, quelle: neu.fluss, y0: neu.fluss.y0, p: neu.fluss.p };
  }
  stand = {
    stufe: neu.stufe, jz: neu.jz, lichtung: neu.lichtung, plan: neu.plan, grund: neu.grund, zone: neu.zone, ton: neu.ton, leinwand, c,
    wege: neu.wege,                               // der Plan, der gerade auf der Leinwand zu sehen ist
    kachel: neuesBild(KACHEL, KACHEL), kachelDaten: c.createImageData(KACHEL, KACHEL),
    z: neu.z, rev: neu.rev,
    natur: neu.natur,
    wald, fluss
  };
}

/* Welche Kacheln neu gemalt werden müssen: die, deren Weg oder Trampelspur sich geändert hat, und ihre Nachbarn
   (weil Platten und Säume über die Kachelgrenze reichen). alt = null: alle mit Weg oder Spur. */
function kachelnZumMalen(alt, neu) {
  const N = KARTE;
  const dran = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (alt ? (alt.weg[i] === neu.weg[i] && alt.pfad[i] === neu.pfad[i]) : !(neu.weg[i] || neu.pfad[i])) continue;
    const x = i % N, y = (i / N) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && y + dy >= 0 && x + dx < N && y + dy < N) dran[(y + dy) * N + x + dx] = 1;
    }
  }
  return dran;
}

/* Tauscht auf der Leinwand genau die Kacheln aus, deren Weg oder Trampelspur sich geändert hat. */
function tauscheKacheln(neu) {
  const s = stand, N = KARTE;
  const dran = kachelnZumMalen(s.wege, neu);
  const ziel = new Uint32Array(s.kachelDaten.data.buffer);
  for (let i = 0; i < N * N; i++) {
    if (!dran[i]) continue;
    const x = i % N, y = (i / N) | 0;
    maleKachel(s.kachel, 0, 0, s.grund, s.zone, neu, s.ton, s.jz, x, y);
    ziel.set(s.kachel.d);
    s.c.putImageData(s.kachelDaten, x * KACHEL, y * KACHEL);
  }
  s.wege = neu;
}

/* ---------- Natur am Rand ---------- */

let wind = 0, zoom = 1;        // je Bild einmal gesetzt (naturObjekte), von allen Bäumen benutzt

/* Macht aus dem Plan fertige Zeichen-Objekte (einmal je Stufe und Jahreszeit). */
function baueNatur(plan, jz) {
  return plan.nah.map(ding => {
    const sp = naturSprite(ding.typ, ding.v, jz);
    const x = ding.x - sp.ox, y = ding.y - sp.oy;
    const o = { y: ding.y, x: ding.x, links: x, oben: y, hoehe: sp.h, breite: sp.b, zeichne: null };
    if (sp.teil > 0 && istBaum(ding.typ)) {
      /* Die Krone wiegt sich ganz leicht: oberer Teil etwas mehr als der mittlere, der Stamm steht. */
      const phase = (ding.x * 0.013 + ding.y * 0.007) % 6.283, mitte = Math.max(2, Math.round(sp.teil * 0.55));
      const gross = ding.typ === 'baeumchen' ? 0.7 : 1;
      o.zeichne = (c) => {
        const w = Math.sin(wind + phase) * gross;
        const dOben = Math.round(w * zoom) / zoom, dMitte = Math.round(w * 0.5 * zoom) / zoom;
        c.drawImage(sp.leinwand, 0, sp.teil, sp.b, sp.h - sp.teil, x, y + sp.teil, sp.b, sp.h - sp.teil);
        c.drawImage(sp.leinwand, 0, mitte, sp.b, sp.teil - mitte, x + dMitte, y + mitte, sp.b, sp.teil - mitte);
        c.drawImage(sp.leinwand, 0, 0, sp.b, mitte, x + dOben, y, sp.b, mitte);
      };
    } else {
      o.zeichne = (c) => { c.drawImage(sp.leinwand, x, y); };
    }
    return o;
  });
}

/* ---------- Vertrag (ARCHITEKTUR.md 5.9) ---------- */

/** Zeichnet den Boden (Gras, Wege, Feldgrenze, Natur-Boden) für den sichtbaren Ausschnitt. */
export function zeichneBoden(c, z, sicht, t) {
  const s = hole(z, true);
  const vx0 = Math.floor(sicht.x0), vy0 = Math.floor(sicht.y0), vx1 = Math.ceil(sicht.x1), vy1 = Math.ceil(sicht.y1);
  const x0 = Math.max(0, vx0), y0 = Math.max(0, vy0);
  const x1 = Math.min(WELT, vx1), y1 = Math.min(WELT, vy1);
  if (x1 > x0 && y1 > y0) c.drawImage(s.leinwand, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  /* außerhalb der Karte: Außenwald in vier Streifen (oben und unten über die ganze Breite, links und rechts dazwischen) */
  if (vy0 < 0) aussenwald(c, s.wald, vx0, vy0, vx1, Math.min(0, vy1));
  if (vy1 > WELT) aussenwald(c, s.wald, vx0, Math.max(WELT, vy0), vx1, vy1);
  if (y1 > y0 && vx0 < 0) aussenwald(c, s.wald, vx0, y0, Math.min(0, vx1), y1);
  if (y1 > y0 && vx1 > WELT) aussenwald(c, s.wald, Math.max(WELT, vx0), y0, vx1, y1);
  /* der Fluss am Südrand: Band darüber, dann die wandernden Lichtstreifen */
  flussband(c, s.fluss, vx0, vy0, vx1, vy1);
  zeichneFlussLicht(c, sicht, t, helligkeit(z));
}

/* Legt das Band des Flusses über [x0, x1) × [y0, y1); es wiederholt sich nach f.p Pixeln (ein Pixel Überlappung wie
   beim Außenwald, damit bei krummem Zoom keine Haarlinie entsteht). */
const FLUSS_STUECK = 1024;
function flussband(c, f, x0, y0, x1, y1) {
  const ya = Math.max(y0, f.y0), yb = Math.min(y1, f.y0 + f.h);
  if (yb <= ya) return;
  for (let k = Math.floor(x0 / f.p); k * f.p < x1; k++) {
    const ax = Math.max(x0, k * f.p) - k * f.p, bx = Math.min(x1, (k + 1) * f.p) - k * f.p;     // im Band
    for (let i = Math.floor(ax / FLUSS_STUECK); i * FLUSS_STUECK < bx && i < f.teile.length; i++) {
      const a = Math.max(ax, i * FLUSS_STUECK), b = Math.min(bx, (i + 1) * FLUSS_STUECK);
      if (b <= a) continue;
      c.drawImage(f.teile[i], a - i * FLUSS_STUECK, ya - f.y0, b - a + 1, yb - ya, a + k * f.p, ya, b - a + 1, yb - ya);
    }
  }
}

/* Legt das Musterbild über das Rechteck [x0, x1) × [y0, y1) der Welt. Spalte k des Musters (x von k·p bis (k+1)·p) ist
   um k·s nach oben versetzt (siehe welt/natur.js). Jedes Stück wird ein Pixel größer gezeichnet, als es muss: Das
   Musterbild hat dafür eine Zeile und Spalte mehr, und überlappende Pixel sind gleich. So entsteht auch bei krummem
   Zoom (während einer Geste) keine Haarlinie zwischen den Stücken oder zur Karte. */
function aussenwald(c, w, x0, y0, x1, y1) {
  const p = w.p;
  for (let k = Math.floor(x0 / p); k * p < x1; k++) {
    const ax = Math.max(x0, k * p), bx = Math.min(x1, (k + 1) * p);
    if (bx <= ax) continue;
    let y = y0;
    while (y < y1) {
      const my = (((y + k * w.s) % p) + p) % p;          // Zeile im Musterbild
      const h = Math.min(y1 - y, p - my);
      c.drawImage(w.leinwand, ax - k * p, my, bx - ax + 1, h + 1, ax, y, bx - ax + 1, h + 1);
      y += h;
    }
  }
}

/** Feste Dinge der Natur außerhalb des Baufelds (Bäume, Felsen, Sträucher, Grenzsteine), die mit Gebäuden und
    Figuren nach Tiefe sortiert werden. Gibt { y, zeichne(c, t) } zurück; y = Fußlinie in Weltpixeln. */
export function naturObjekte(z, sicht) {
  const liste = hole(z).natur;
  wind = performance.now() / 1000 * 0.55;
  zoom = kamera.zoom || 1;
  /* Die Liste ist nach y geordnet: den ersten sichtbaren Eintrag suchen, dann bis unter den Bildrand gehen. */
  let a = 0, b = liste.length;
  while (a < b) { const m = (a + b) >> 1; if (liste[m].y < sicht.y0) a = m + 1; else b = m; }
  const aus = [];
  for (let i = a; i < liste.length; i++) {
    const o = liste[i];
    if (o.oben > sicht.y1) { if (o.y - 110 > sicht.y1) break; continue; }
    if (o.links > sicht.x1 || o.links + o.breite < sicht.x0) continue;
    aus.push(o);
  }
  return aus;
}

/** Für licht.js: die Natur-Dinge der aktuellen Stufe und Jahreszeit (für ihre Schatten am Boden). */
export function naturFuerSchatten(z) {
  const s = hole(z);
  return { stufe: s.stufe, jz: s.jz, dinge: s.plan.nah };
}
