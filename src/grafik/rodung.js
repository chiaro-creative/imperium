/* Land roden im Bild (KONZEPT 14.3): die Auswahl der Seite und die Arbeit selbst. Spiellogik: dorf/rodung.js.

   Auswahl (ui.modus 'roden', ui/rodung.js): An jeder Seite, an der noch Platz ist, liegt der nächste Streifen als
   helle Fläche mit Rahmen auf der Karte, der gewählte golden. Preis und Fläche stehen in den Schildern von ui/rodung.js.

   Arbeit: Sobald eine Rodung läuft, malt boden.js die Natur schon für das größere Feld (dorf/rodung.js: feldMitRodung).
   Alles, was dabei wegfällt (Bäume, Sträucher, Felsen, die alten Grenzsteine), malt dieses Modul selbst an seinem
   alten Platz weiter – bis die Arbeit es erreicht. Die Arbeit läuft an der Seite entlang von einem Ende zum anderen:
   Zwei Holzfäller schlagen den nächsten Baum, er kippt zur Seite, liegt als Stamm neben seinem Stumpf, dann trägt man
   ihn fort (ein Holz-Zeichen steigt auf: es kommt ins Lager). Die Stümpfe bleiben, bis der Tag um ist; dann wird der
   Streifen Rasen (boden.js malt neu). Alles hängt nur am Spielstand (z.rodung.laeuft und der Spielzeit): Wer mitten
   in der Arbeit lädt, sieht denselben Stand. */

import { KACHEL } from '../kern/konstanten.js';
import { baufeld } from '../kern/raster.js';
import { zeitInfo } from '../kern/zeit.js';
import { ui } from '../ui/uizustand.js';
import { laufendeRodung, streifen, feldMitRodung, SEITEN } from '../dorf/rodung.js';
import { naturPlan, feldInPixeln, istBaum, abstandZumFeld } from './welt/natur.js';
import { naturSprite } from './welt/natur-sprites.js';
import { zeichneFigurBau } from './figuren.js';
import { symbol } from './symbole.js';
import { hash } from './welt/pixelbild.js';

const FALL = 12;          // Takte, die ein Baum zum Umfallen braucht
const LIEGT = 110;        // so lange liegt der Stamm, dann ist er fort (ins Lager)
const STEIGT = 22;        // so lange steigt das Holz-Zeichen auf
const ENDE = 0.94;        // bis zu diesem Anteil des Tages ist alles gefällt; danach räumen die beiden auf
const NAH = KACHEL;       // Bäume bis so weit vor dem neuen Feldrand fällen die beiden (20 bis 40 am Tag); was weiter draußen weicht,
                          // steht bis zum Schluss (dann ist der Waldrand zurückgewichen)

let merk = null;          // { schluessel, weg: [Natur, die beim Roden wegfällt], dinge: [{ x, y, typ, v, baum, fall, links }] }

const ordne = (a, b) => a.y - b.y || a.x - b.x;

/* Natur vor und nach der Rodung (gemerkt je Rodung): weg = was im alten Plan steht und im neuen fehlt */
function vergleich(z, l, li) {
  const schluessel = [l.seite, l.nummer, l.start, l.x0, l.y0, l.x1, l.y1, li].join('|');
  if (merk && merk.schluessel === schluessel) return merk;
  const nf = feldInPixeln(feldMitRodung(z));
  const alt = naturPlan(feldInPixeln(baufeld(z)), li), neu = naturPlan(nf, li);
  const bleibt = new Set();
  for (const d of neu.nah) bleibt.add(d.x + ',' + d.y + d.typ);
  for (const d of neu.fern) bleibt.add(d.x + ',' + d.y + d.typ);
  const weg = alt.nah.filter(d => !bleibt.has(d.x + ',' + d.y + d.typ));
  merk = { schluessel, nf, neu, weg, dinge: null };
  return merk;
}

/** Für boden.js: der Natur-Plan des Felds. Läuft eine Rodung, ist es schon der Plan des größeren Felds – nur was
    weiter als NAH vor dem neuen Rand steht und dort wegfällt, bleibt bis zum Schluss stehen (mit Schatten und Wind).
    Was näher steht, fällt dieses Modul selbst (rodungObjekte). */
export function naturPlanMitRodung(z, li) {
  const l = z.rodung && z.rodung.laeuft;
  if (!l) return naturPlan(feldInPixeln(baufeld(z)), li);
  const m = vergleich(z, l, li);
  const nah = m.neu.nah.concat(m.weg.filter(d => abstandZumFeld(m.nf, d.x, d.y) > NAH)).sort(ordne);
  return { ...m.neu, nah };
}

/* Was die Holzfäller wegräumen: Natur bis NAH vor dem neuen Rand, in der Reihenfolge der Arbeit (an der Seite entlang). */
function dingeFuer(z, l) {
  const li = z.gebaeude.some(g => g.typ === 'hafen');
  const m = vergleich(z, l, li);
  if (m.dinge) return m.dinge;
  const quer = l.seite === 'norden' || l.seite === 'sueden';
  const dinge = m.weg.filter(d => abstandZumFeld(m.nf, d.x, d.y) <= NAH)
    .map(d => ({ x: d.x, y: d.y, typ: d.typ, v: d.v, baum: istBaum(d.typ), links: hash(d.x, d.y, 311) < 0.5, fall: 0 }))
    .sort((a, b) => quer ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x);
  /* Die Bäume geben den Takt vor; Kleines fällt mit dem nächsten Baum danach weg */
  const baeume = dinge.filter(d => d.baum), n = Math.max(1, baeume.length);
  baeume.forEach((d, i) => { d.fall = Math.round(l.dauer * ENDE * (i + 0.6) / n); });
  let naechster = Math.round(l.dauer * ENDE);
  for (let i = dinge.length - 1; i >= 0; i--) {
    if (dinge[i].baum) naechster = dinge[i].fall;
    else dinge[i].fall = naechster;
  }
  m.dinge = dinge;
  return dinge;
}

/* Ein Baum, um seinen Fuß gedreht (winkel 0 = steht, ±π/2 = liegt). */
function zeichneKippend(c, sp, x, y, winkel) {
  c.save();
  c.translate(x, y);
  c.rotate(winkel);
  c.drawImage(sp.leinwand, -sp.ox, -sp.oy);
  c.restore();
}

/** Was die Rodung je Bild zeigt, nach Tiefe zu sortieren (wie naturObjekte in boden.js): [{ y, zeichne(c, t) }].
    anteil = 0…1 zwischen zwei Takten (für weiches Umfallen). */
export function rodungObjekte(z, si, anteil = 1) {
  const l = laufendeRodung(z);
  if (!l) return [];
  const jz = zeitInfo(z).jahreszeit, dinge = dingeFuer(z, l);
  const jetzt = (z.zeit.takt - l.start) + Math.min(1, Math.max(0, anteil));
  const aus = [];
  const sichtbar = (x, y, rand = 70) => x > si.x0 - rand && x < si.x1 + rand && y > si.y0 - 10 && y < si.y1 + 110;
  for (const d of dinge) {
    if (!sichtbar(d.x, d.y)) continue;
    if (!d.baum) {
      if (jetzt < d.fall) { const sp = naturSprite(d.typ, d.v, jz); aus.push({ y: d.y, zeichne: c => c.drawImage(sp.leinwand, d.x - sp.ox, d.y - sp.oy) }); }
      continue;
    }
    const seit = jetzt - d.fall, sp = naturSprite(d.typ, d.v, jz);
    if (seit < 0) { aus.push({ y: d.y, zeichne: c => c.drawImage(sp.leinwand, d.x - sp.ox, d.y - sp.oy) }); continue; }
    const stumpf = naturSprite('stumpf', 0, jz);
    aus.push({ y: d.y - 1, zeichne: c => c.drawImage(stumpf.leinwand, d.x - stumpf.ox, d.y - stumpf.oy) });
    const richtung = d.links ? -1 : 1;
    if (seit < FALL) {
      const u = seit / FALL;
      aus.push({ y: d.y, zeichne: c => zeichneKippend(c, sp, d.x, d.y, richtung * u * u * Math.PI / 2) });
    } else if (seit < FALL + LIEGT) {
      const stamm = naturSprite('stamm', 0, jz), sx = d.x + richtung * 14;
      aus.push({ y: d.y + 1, zeichne: c => c.drawImage(stamm.leinwand, sx - stamm.ox, d.y + 1 - stamm.oy) });
    }
    const hoch = seit - FALL - LIEGT;
    if (hoch >= 0 && hoch < STEIGT) {
      const bild = symbol('holz'), sx = d.x + richtung * 14 - 8, sy = d.y - 18 - hoch;
      aus.push({ y: d.y + 2, zeichne: c => { c.globalAlpha = Math.min(1, (STEIGT - hoch) / 8); c.drawImage(bild, sx, sy); c.globalAlpha = 1; } });
    }
  }
  /* Die beiden Holzfäller: am nächsten Baum, der noch steht – sonst räumen sie in der Mitte des Streifens auf */
  const baeume = dinge.filter(d => d.baum);
  const k = baeume.findIndex(d => d.fall > jetzt);
  const mitte = { x: (l.x0 + l.x1 + 1) * KACHEL / 2, y: (l.y0 + l.y1 + 1) * KACHEL / 2 };
  let ziel = k >= 0 ? baeume[k] : mitte, pose = k >= 0 ? 'arbeitet' : 'steht', blickLinks = null;
  if (k > 0) {
    const vor = baeume[k - 1], los = vor.fall + FALL, weg = Math.min(40, (ziel.fall - los) * 0.5);
    if (jetzt < los) { ziel = vor; pose = 'steht'; }                       // schauen zu, wie er fällt
    else if (jetzt < los + weg) {                                         // gehen zum nächsten
      const u = (jetzt - los) / weg;
      blickLinks = ziel.x < vor.x;
      ziel = { x: vor.x + (ziel.x - vor.x) * u, y: vor.y + (ziel.y - vor.y) * u };
      pose = 'geht';
    }
  }
  if (sichtbar(ziel.x, ziel.y)) {
    for (const [dx, aussehen, blick] of [[-11, 2, 2], [11, 5, 1]]) {
      const fx = Math.round(ziel.x + dx), fy = Math.round(ziel.y + 3);
      const bau = { aussehen, richtung: blickLinks === null ? blick : blickLinks ? 1 : 2, pose, werkzeug: pose === 'arbeitet' ? 'axt' : null };
      aus.push({ y: fy, zeichne: (c, t) => {
        bau.bild = pose === 'geht' ? Math.floor(t * 6 + aussehen) % 4 : pose === 'arbeitet' ? ((t * 0.9 + aussehen * 0.37) % 1 < 0.6 ? 0 : 1) : 0;
        zeichneFigurBau(c, bau, fx, fy);
      } });
    }
  }
  return aus;
}

/** Bauhilfe: im Modus 'roden' die möglichen Streifen (der gewählte golden). Nach den Bauhilfen von render-dorf.js. */
export function zeichneRodungHilfe(c, z, si, t) {
  if (ui.modus !== 'roden') return;
  const d = 1 / (c.getTransform ? Math.abs(c.getTransform().a) || 1 : 1);
  for (const seite of SEITEN) {
    const st = streifen(z, seite);
    if (!st) continue;
    const gewaehlt = ui.rodenSeite === seite;
    const x = st.x0 * KACHEL, y = st.y0 * KACHEL, b = (st.x1 - st.x0 + 1) * KACHEL, h = (st.y1 - st.y0 + 1) * KACHEL;
    if (x > si.x1 || y > si.y1 || x + b < si.x0 || y + h < si.y0) continue;
    c.fillStyle = gewaehlt ? 'rgba(233,189,76,0.34)' : 'rgba(255,250,230,0.20)';
    c.fillRect(x, y, b, h);
    /* Schraffur wie gesteckte Schnüre: alle 16 Pixel eine schräge Linie */
    c.fillStyle = gewaehlt ? 'rgba(255,236,170,0.55)' : 'rgba(255,250,230,0.30)';
    for (let i = -h; i < b; i += 16) for (let j = 0; j < h; j += 2) { const xx = i + j; if (xx >= 0 && xx < b) c.fillRect(x + xx, y + j, 2, 2); }
    c.fillStyle = gewaehlt ? '#e9bd4c' : 'rgba(255,250,230,0.85)';
    const r = (gewaehlt ? 3 : 2) * d;
    c.fillRect(x, y, b, r); c.fillRect(x, y + h - r, b, r); c.fillRect(x, y, r, h); c.fillRect(x + b - r, y, r, h);
  }
}
