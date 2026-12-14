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
   betroffenen Kacheln ausgetauscht. Je Bild kostet der Boden darum nur ein einziges drawImage. */

import { KACHEL, KARTE } from '../kern/konstanten.js';
import { zeitInfo } from '../kern/zeit.js';
import { kamera } from '../ui/kamera.js';
import { naturPlan, istBaum, WELT } from './welt/natur.js';
import { naturSprite } from './welt/natur-sprites.js';
import { erzeugeGrundSchritte, toene } from './welt/wiese.js';
import { wegPlan, maleKachel } from './welt/pflaster.js';
import { neuesBild } from './welt/pixelbild.js';

let stand = null;      // alles Gemerkte zur aktuellen Forum-Stufe und Jahreszeit
let bau = null;        // Grund im Bau (neue Jahreszeit, Forum-Ausbau): { stufe, jz, schritte }
const BAU_ZEIT = 5;    // Millisekunden je Bild, die der neue Grund nebenher bekommt

/* bauen = true nur aus zeichneBoden: der neue Grund bekommt genau einmal je Bild seine Zeit. */
function hole(z, bauen = false) {
  const jz = zeitInfo(z).jahreszeit, stufe = z.forum.stufe;
  if (!stand) uebernimm(fertigBauen(neuerGrund(stufe, jz, z)));       // Start: sofort
  else if (bauen && (stand.stufe !== stufe || stand.jz !== jz)) baueWeiter(stufe, jz, z);
  if (stand.z !== z || stand.rev !== z.rev) { tauscheKacheln(wegPlan(z)); stand.z = z; stand.rev = z.rev; }
  return stand;
}

/* Neue Jahreszeit oder Forum-Stufe: Der Grund wird in Teilen gemalt, je Bild nur BAU_ZEIT Millisekunden.
   Bis er fertig ist (etwa eine Sekunde), bleibt der alte zu sehen. Dann wird in einem Bild umgeschaltet. */
function baueWeiter(stufe, jz, z) {
  if (!bau || bau.stufe !== stufe || bau.jz !== jz) bau = { stufe, jz, schritte: neuerGrund(stufe, jz, z) };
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
function* neuerGrund(stufe, jz, z) {
  const plan = naturPlan(stufe);
  const { bild, zone } = yield* erzeugeGrundSchritte(plan, jz);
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
  return { stufe, jz, plan, grund: bild, zone, ton, fertig, wege, z, rev, natur };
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
  stand = {
    stufe: neu.stufe, jz: neu.jz, plan: neu.plan, grund: neu.grund, zone: neu.zone, ton: neu.ton, leinwand, c,
    wege: neu.wege,                               // der Plan, der gerade auf der Leinwand zu sehen ist
    kachel: neuesBild(KACHEL, KACHEL), kachelDaten: c.createImageData(KACHEL, KACHEL),
    z: neu.z, rev: neu.rev,
    natur: neu.natur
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
  const x0 = Math.max(0, Math.floor(sicht.x0)), y0 = Math.max(0, Math.floor(sicht.y0));
  const x1 = Math.min(WELT, Math.ceil(sicht.x1)), y1 = Math.min(WELT, Math.ceil(sicht.y1));
  if (x1 <= x0 || y1 <= y0) return;
  c.drawImage(s.leinwand, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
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
