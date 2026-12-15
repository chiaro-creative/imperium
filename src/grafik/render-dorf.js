/* Zeichnet das Dorf. Die Reihenfolge ist fest:
   1 Boden · 2 flache Gebäude (Felder, Plätze) · 3 Schatten auf dem Boden · 4 Gebäude, Figuren, Natur nach Tiefe sortiert
   5 Luft (Vögel, Rauch) · 6 Licht (Wolken, Abend, Nacht) · 7 Hinweiszeichen · 8 Bauhilfen (Raster, Geist, Auswahl)
   9 Baubalken über Baustellen (wie lange noch) · Zielfeld des Tutorials */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { FORUM } from '../daten/forum.js';
import { baufeld, gebaeudeAuf } from '../kern/raster.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { kamera, sicht } from '../ui/kamera.js';
import { ui } from '../ui/uizustand.js';
import { PAL } from './palette.js';
import { holeSpriteFuer, holeSprite, spriteArt } from './sprites/register.js';
import { zeichneBoden, naturObjekte } from './boden.js';
import { zeichneSchatten, zeichneLicht } from './licht.js';
import { zeichneFigur } from './figuren.js';
import { lebenObjekte, zeichneLuft } from './leben.js';
import { zeichneZeichen } from './zeichen.js';
import { ereignisObjekte, zeichneEreignisZeichen } from './ereignis-figur.js';
import { leinwand } from './pixel.js';
import { helligkeit } from '../kern/zeit.js';
import { festerZufall } from '../kern/zufall.js';
import { rodungObjekte, zeichneRodungHilfe } from './rodung.js';
import { festObjekte } from './erntefest.js';                      // Erntefest am Forum (KONZEPT 14.8)

/** c = Kontext der Welt-Leinwand, t = Sekunden seit Start, anteil = 0…1 zwischen zwei Takten,
    vorher = Map(Einwohner-ID → {x, y}) mit den Orten vor dem letzten Takt (für weiche Bewegung). */
export function zeichneDorf(c, z, t, anteil = 1, vorher = null) {
  const s = kamera.zoom;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = PAL.J;
  c.fillRect(0, 0, kamera.breite, kamera.hoehe);
  const ox = Math.round(kamera.breite / 2 - kamera.x * s), oy = Math.round(kamera.hoehe / 2 - kamera.y * s);
  c.setTransform(s, 0, 0, s, ox, oy);
  c.imageSmoothingEnabled = false;
  const si = sicht();

  sicher(() => zeichneBoden(c, z, si, t), 'Boden');

  /* sichtbare Gebäude sammeln */
  const flach = [], hoch = [], flachOben = [];
  for (const geb of z.gebaeude) {
    const def = GEBAEUDE[geb.typ];
    const x = geb.x * KACHEL, y = geb.y * KACHEL;
    if (x - 48 > si.x1 || x + def.b * KACHEL + 48 < si.x0 || y - 170 > si.y1 || y + def.t * KACHEL + 48 < si.y0) continue;
    const o = { geb, def, sprite: holeSpriteFuer(geb, z), x, y, fuss: y + def.t * KACHEL };
    /* Marktplatz: flach, aber mit aufrechten Ständen – kommt nach den Schatten, damit kein Hausschatten auf die Stände fällt */
    (def.flach ? (geb.typ === 'marktplatz' && geb.status !== 'bau' ? flachOben : flach) : hoch).push(o);
  }

  for (const o of flach) zeichneGebaeude(c, o, t, z);

  sicher(() => zeichneSchatten(c, z, si, t, hoch), 'Schatten');
  wiederher(c, s, ox, oy);
  for (const o of flachOben) zeichneGebaeude(c, o, t, z);

  /* nach Tiefe sortieren */
  const liste = [];
  for (const o of hoch) liste.push({ y: o.fuss, o });
  for (const e of z.einwohner) {
    if (!e.sichtbar) continue;
    let x = e.x, y = e.y;
    const v = vorher?.get(e.id);
    if (v && anteil < 1 && Math.abs(v.x - x) < 24 && Math.abs(v.y - y) < 24) {
      x = v.x + (x - v.x) * anteil; y = v.y + (y - v.y) * anteil;
    }
    if (x < si.x0 - 24 || x > si.x1 + 24 || y < si.y0 - 8 || y > si.y1 + 40) continue;
    liste.push({ y, e, x: Math.round(x * s) / s, fy: Math.round(y * s) / s });
  }
  sicher(() => { for (const n of naturObjekte(z, si)) liste.push(n); }, 'Natur');
  sicher(() => { for (const n of lebenObjekte(z, si)) liste.push(n); }, 'Leben');
  sicher(() => { for (const n of rodungObjekte(z, si, anteil)) liste.push(n); }, 'Rodung');   // Land roden: Bäume fallen
  sicher(() => { for (const n of ereignisObjekte(z, si)) liste.push(n); }, 'Ereignis');   // Besucher (KONZEPT 14.4)
  sicher(() => { for (const n of festObjekte(z, si)) liste.push(n); }, 'Erntefest');          // Tische und Feiernde am Forum

  liste.sort((a, b) => a.y - b.y);

  for (const n of liste) {
    if (n.o) zeichneGebaeude(c, n.o, t, z);
    else if (n.e) sicher(() => zeichneFigur(c, n.e, n.x, n.fy, t, z), 'Figur');
    else if (n.zeichne) sicher(() => n.zeichne(c, t), 'Objekt');
  }

  sicher(() => zeichneLuft(c, z, si, t), 'Luft');
  wiederher(c, s, ox, oy);
  sicher(() => zeichneLicht(c, z, si, t, hoch.concat(flach, flachOben)), 'Licht');
  wiederher(c, s, ox, oy);
  sicher(() => zeichneSchadenNacht(c, z, hoch.concat(flach, flachOben), t), 'Schaden');   // Flammen leuchten nachts
  wiederher(c, s, ox, oy);

  for (const o of flach) sicher(() => zeichneZeichen(c, z, o.geb, t), 'Zeichen');
  for (const o of hoch) sicher(() => zeichneZeichen(c, z, o.geb, t), 'Zeichen');
  sicher(() => zeichneEreignisZeichen(c, z, t), 'Ereignis-Zeichen');
  wiederher(c, s, ox, oy);

  zeichneBauhilfen(c, z, si, t);
  sicher(() => zeichneRodungHilfe(c, z, si, t), 'Rodung-Auswahl');
  wiederher(c, s, ox, oy);
}

function zeichneGebaeude(c, o, t, z) {
  const { sprite, geb } = o;
  /* Wird gerade versetzt: am alten Platz nur noch blass – das Gebäude „hängt am Finger“ */
  const blass = ui.modus === 'versetzen' && geb.id === ui.versetzeId;
  if (blass) c.globalAlpha = 0.28;
  c.drawImage(sprite.bild, o.x - sprite.ox, o.y - sprite.oy);
  if (blass) { c.globalAlpha = 1; return; }
  if (geb.status === 'aktiv' || geb.status === 'ausbau') {
    const art = spriteArt(geb.typ);
    if (art?.animation) {
      c.save();
      c.translate(o.x, o.y);
      sicher(() => art.animation(c, geb, t, z), 'Animation ' + geb.typ);
      c.restore();
    }
  }
  if (geb.status === 'aktiv' && geb.schaden > 0) sicher(() => zeichneSchaden(c, o, t), 'Schaden');
}

/* Stellt nach fremdem Code den Zeichenzustand wieder her. */
function wiederher(c, s, ox, oy) {
  c.setTransform(s, 0, 0, s, ox, oy);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.imageSmoothingEnabled = false;
  c.shadowColor = 'transparent';
  c.shadowBlur = 0;
  c.shadowOffsetX = 0;
  c.filter = 'none';
}

const gemeldet = new Set();
function sicher(fn, name) {
  try { fn(); } catch (fehler) {
    if (!gemeldet.has(name)) { gemeldet.add(name); console.error('Zeichenfehler (' + name + '):', fehler); }
  }
}

function zeichneBauhilfen(c, z, si, t) {
  const s = kamera.zoom, d = 1 / s;
  const f = baufeld(z);

  if (ui.modus !== 'normal') {
    /* feines Raster über dem Baufeld */
    c.fillStyle = 'rgba(255,250,230,0.16)';
    const x0 = Math.max(f.x0, Math.floor(si.x0 / KACHEL)), x1 = Math.min(f.x1 + 1, Math.ceil(si.x1 / KACHEL));
    const y0 = Math.max(f.y0, Math.floor(si.y0 / KACHEL)), y1 = Math.min(f.y1 + 1, Math.ceil(si.y1 / KACHEL));
    for (let x = x0; x <= x1; x++) c.fillRect(x * KACHEL, y0 * KACHEL, d, (y1 - y0) * KACHEL);
    for (let y = y0; y <= y1; y++) c.fillRect(x0 * KACHEL, y * KACHEL, (x1 - x0) * KACHEL, d);
    /* Rand des Baufelds */
    c.fillStyle = 'rgba(255,250,230,0.55)';
    const bx = f.x0 * KACHEL, by = f.y0 * KACHEL, bb = f.breite * KACHEL, bh = f.hoehe * KACHEL;   // Rechteck (gerodetes Land)
    c.fillRect(bx, by, bb, 2 * d); c.fillRect(bx, by + bh, bb, 2 * d);
    c.fillRect(bx, by, 2 * d, bh); c.fillRect(bx + bb, by, 2 * d, bh + 2 * d);
  }

  /* Geist */
  const teile = ui.vorschau?.teile;
  const abriss = ui.modus === 'abriss' || ui.vorschau?.art === 'abriss' || ui.vorschau?.art === 'entfernen';
  if (teile && abriss) {
    /* Abriss: rote Schraffur mit Rahmen, damit es nicht wie „passt hier nicht“ aussieht */
    for (const teil of teile) {
      const def = teil.typ ? GEBAEUDE[teil.typ] : null;
      const b = (teil.b || def?.b || 1) * KACHEL, h = (teil.t || def?.t || 1) * KACHEL;
      const x0 = teil.x * KACHEL, y0 = teil.y * KACHEL;
      c.fillStyle = 'rgba(200,40,30,0.22)';
      c.fillRect(x0, y0, b, h);
      c.fillStyle = 'rgba(230,60,45,0.75)';
      for (let i = -h; i < b; i += 6) for (let j = 0; j < h; j++) {
        const x = i + j;
        if (x >= 0 && x < b) c.fillRect(x0 + x, y0 + j, 2, 1);
      }
      c.fillStyle = 'rgba(255,220,210,0.95)';
      c.fillRect(x0, y0, b, 2 * d); c.fillRect(x0, y0 + h - 2 * d, b, 2 * d);
      c.fillRect(x0, y0, 2 * d, h); c.fillRect(x0 + b - 2 * d, y0, 2 * d, h);
    }
  } else if (teile) {
    for (const teil of teile) {
      const def = teil.typ ? GEBAEUDE[teil.typ] : null;
      const b = teil.b || def?.b || 1, tt = teil.t || def?.t || 1;
      c.fillStyle = teil.ok ? 'rgba(120,220,110,0.40)' : 'rgba(230,70,60,0.45)';
      c.fillRect(teil.x * KACHEL, teil.y * KACHEL, b * KACHEL, tt * KACHEL);
      c.fillStyle = teil.ok ? 'rgba(235,255,225,0.9)' : 'rgba(255,225,215,0.9)';
      c.fillRect(teil.x * KACHEL, teil.y * KACHEL, b * KACHEL, d); c.fillRect(teil.x * KACHEL, (teil.y + tt) * KACHEL - d, b * KACHEL, d);
      c.fillRect(teil.x * KACHEL, teil.y * KACHEL, d, tt * KACHEL); c.fillRect((teil.x + b) * KACHEL - d, teil.y * KACHEL, d, tt * KACHEL);
    }
    for (const teil of [...teile].sort((a, b) => a.y - b.y)) {
      if (!teil.typ || !GEBAEUDE[teil.typ]) continue;
      const sp = holeSprite(teil.typ, teil.stufe || 1, teil.variante || '');
      c.globalAlpha = teil.ok ? 0.8 : 0.5;
      c.drawImage(sp.bild, teil.x * KACHEL - sp.ox, teil.y * KACHEL - sp.oy);
      c.globalAlpha = 1;
    }
  }

  zeichneZielfeld(c, t);
  zeichneBaubalken(c, z, si);

  /* Auswahl: Ecken um das gewählte Gebäude */
  if (ui.auswahl != null && ui.modus === 'normal') {
    const geb = gebaeudeNachId(z, ui.auswahl);
    if (geb) {
      const def = GEBAEUDE[geb.typ];
      const p = Math.round((Math.sin(t * 4) * 0.5 + 0.5) * 2);
      const x = geb.x * KACHEL - 2 - p, y = geb.y * KACHEL - 2 - p;
      const b = def.b * KACHEL + 4 + p * 2, h = def.t * KACHEL + 4 + p * 2, l = 7;
      for (const [f2, v] of [[PAL.k, 1], [PAL.W, 0]]) {
        c.fillStyle = f2;
        const X = x - v, Y = y - v, B = b + v * 2, H = h + v * 2, st = 2;
        c.fillRect(X, Y, l, st); c.fillRect(X, Y, st, l);
        c.fillRect(X + B - l, Y, l, st); c.fillRect(X + B - st, Y, st, l);
        c.fillRect(X, Y + H - st, l, st); c.fillRect(X, Y + H - l, st, l);
        c.fillRect(X + B - l, Y + H - st, l, st); c.fillRect(X + B - st, Y + H - l, st, l);
      }
    }
  }
}

/* ------------------------------------------------------------------ Baubalken

   Über jeder Baustelle (Bau, Ausbau, Umzug) steht ein Balken: wie weit, und daneben die Zeit bis fertig
   (Minuten:Sekunden bei einfachem Tempo – dieselbe Angabe wie im Laden). */

const gesamtGemerkt = new WeakMap();   // Gebäude → größte gesehene Restzeit (falls die Daten keine Bauzeit nennen)

function bauGesamt(z, g) {
  const def = GEBAEUDE[g.typ];
  let gesamt = 0;
  if (g.status === 'bau') gesamt = def.bauzeit || 0;
  else if (g.status === 'ausbau') gesamt = g.typ === 'forum' ? (FORUM[z.forum.stufe]?.bauzeit || 0) : (def.stufen?.[(g.stufe || 1) - 1]?.bauzeit || 0);
  const gemerkt = Math.max(gesamtGemerkt.get(g) || 0, g.rest || 0);
  gesamtGemerkt.set(g, gemerkt);
  return Math.max(gesamt, gemerkt, 1);
}

const SCHADEN_TAKTE = 2400;      // wie daten/welt.js ueberfall.schadenTakte: so lange dauert die Reparatur
function zeichneBaubalken(c, z, si) {
  const s = kamera.zoom;
  const schrift = [];
  for (const g of z.gebaeude) {
    /* nach einem Überfall beschädigt (g.schaden, welt/welt.js): roter Balken, der sich bis zur Reparatur füllt */
    const schaden = g.status === 'aktiv' && g.schaden > 0;
    if (!schaden && g.status !== 'bau' && g.status !== 'ausbau' && g.status !== 'umzug') continue;
    if (!schaden && !(g.rest > 0)) continue;
    const def = GEBAEUDE[g.typ];
    if (!def || def.ziehbar && s < 2) continue;                    // Mauerstücke: weit weg kein Balken je Stück
    const mx = (g.x + def.b / 2) * KACHEL;
    const oben = g.y * KACHEL - Math.min(40, spriteArt(g.typ)?.hoehe ?? 16) - 8;
    if (mx < si.x0 - 40 || mx > si.x1 + 40 || oben < si.y0 - 40 || oben > si.y1 + 40) continue;
    const b = Math.max(18, Math.min(48, def.b * KACHEL - 6)), h = 5;
    const x = Math.round(mx - b / 2), y = Math.round(oben);
    const anteil = schaden ? Math.max(0, Math.min(1, 1 - g.schaden / SCHADEN_TAKTE)) : Math.max(0, Math.min(1, 1 - g.rest / bauGesamt(z, g)));
    c.fillStyle = PAL.k;
    c.fillRect(x - 1, y - 1, b + 2, h + 2);
    c.fillStyle = '#55321f';
    c.fillRect(x, y, b, h);
    c.fillStyle = schaden ? '#b83a2e' : '#e9bd4c';
    c.fillRect(x, y, Math.round(b * anteil), h);
    c.fillStyle = '#fbf6e6';
    c.fillRect(x, y, Math.round(b * anteil), 1);
    if (!def.ziehbar) schrift.push({ x: mx, y: y - 2, text: uhr(schaden ? g.schaden : g.rest) });
  }
  if (!schrift.length) return;
  /* Zeit in Bildschirm-Pixeln schreiben (scharf, egal wie weit gezoomt ist) */
  const ox = Math.round(kamera.breite / 2 - kamera.x * s), oy = Math.round(kamera.hoehe / 2 - kamera.y * s);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const px = Math.round(11 * kamera.dpr);
  c.font = '600 ' + px + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(2, Math.round(3 * kamera.dpr));
  c.strokeStyle = PAL.k;
  c.fillStyle = '#fbf6e6';
  for (const t of schrift) {
    const X = Math.round(t.x * s + ox), Y = Math.round(t.y * s + oy);
    c.strokeText(t.text, X, Y);
    c.fillText(t.text, X, Y);
  }
  c.setTransform(s, 0, 0, s, ox, oy);
}

/* ------------------------------------------------------------------ Schaden nach einem Überfall (KONZEPT 13.6)

   Ein beschädigtes Gebäude (g.schaden > 0, zählt bis zur Reparatur herunter) zeigt das, ohne dass ein Sprite davon
   wissen muss: alles wird aus dem fertigen Bild des Gebäudes abgeleitet und je Bild einmal gemerkt.
     frisch (erstes Drittel der Reparaturzeit): kleine Flammen oben auf dem Gebäude, dunkler Rauch, viel Ruß
     danach: keine Flammen mehr, grauer, dann heller dünner Rauch; der Ruß wird mit der Reparatur weniger (3 Mengen)
   Je Bild und Gebäude: eine Kopie (Ruß), höchstens drei kleine Flammenbilder, höchstens fünf Rauch-Rechtecke.
   Nachts leuchten die Flammen schwach: nach dem Nachtlicht noch einmal gezeichnet, dazu ein kleiner warmer Fleck. */

/** Wie steht es um ein beschädigtes Gebäude? null = heil. brennt: Flammen; russ: 1–3 (Menge); rauch: 0 dünn, 1 grau, 2 dunkel. */
export function schadenPhase(schaden) {
  if (!(schaden > 0)) return null;
  const rest = Math.min(1, schaden / SCHADEN_TAKTE);
  if (rest > 2 / 3) return { brennt: true, russ: 3, rauch: 2 };
  if (rest > 1 / 3) return { brennt: false, russ: 2, rauch: 1 };
  return { brennt: false, russ: 1, rauch: 0 };
}

const SCHADEN_FLAMMEN = [   // 7 breit, 9 hoch, unten bündig
  ['...o...', '..oQ...', '..QQo..', '.oQZQo.', '.QZZQo.', 'oQZWZQo', 'oQZWZQr', '.rQZQr.', '..rrr..'],
  ['.......', '....o..', '...oQ..', '..oQZo.', '.oQZZQ.', 'oQZWZQo', 'rQZWZQo', '.rQZQr.', '..rrr..'],
  ['.......', '..o....', '.oQ..o.', '.QZo.Q.', 'oQZZQQo', 'oQZWZQo', 'oQZWZQr', '.rQZQr.', '..rrr..']
];
const RAUCH_FARBEN = [['4', 'q', 'W'], ['5', 's', '4'], ['z', 'E', 'I']];   // je Rauchart: jung → alt
const schadenMerker = new WeakMap();
let flammenBilder = null, nachtFleck = null;

function holeFlammen() {
  if (!flammenBilder) flammenBilder = SCHADEN_FLAMMEN.map(karte => {
    const { leinwand: l, c } = leinwand(7, 9);
    karte.forEach((zeile, y) => [...zeile].forEach((z, x) => { if (z !== '.') { c.fillStyle = PAL[z]; c.fillRect(x, y, 1, 1); } }));
    return l;
  });
  return flammenBilder;
}

/* Flammenstellen und Rußbilder zu einem Sprite (einmal je Bild). */
function schadenBild(sprite) {
  let m = schadenMerker.get(sprite.bild);
  if (m) return m;
  const bild = sprite.bild, b = bild.width, h = bild.height;
  const daten = bild.getContext('2d').getImageData(0, 0, b, h).data;
  const voll = (x, y) => x >= 0 && y >= 0 && x < b && y < h && daten[(y * b + x) * 4 + 3] > 200;
  /* Flammen oben auf dem Gebäude: erste Zeile, in der das Bild 5 Pixel breit und 3 tief geschlossen ist (keine Fahnenstange) */
  const zahl = b >= 90 ? 3 : b >= 50 ? 2 : 1, punkte = [];
  for (let i = 0; i < zahl; i++) {
    const x0 = Math.round(b * (zahl === 1 ? 0.5 : 0.25 + 0.5 * i / (zahl - 1)));
    for (let y = 0; y < h - 3; y++) {
      let n = 0;
      for (let dx = -2; dx <= 2; dx++) if (voll(x0 + dx, y) && voll(x0 + dx, y + 3)) n++;
      if (n === 5) {                                        // etwas tiefer ins Dach, solange das Bild dort geschlossen ist
        let yy = y + 3;
        const ziel = y + Math.min(16, Math.round((h - y) * 0.18));
        while (yy < ziel && voll(x0 - 2, yy + 1) && voll(x0 + 2, yy + 1)) yy++;
        punkte.push([x0, yy]); break;
      }
    }
  }
  /* Ruß: dunkle, gerasterte Flecken nur auf dem Gebäude, in drei Mengen (jede Menge enthält die kleinere) */
  const zf = festerZufall(b * 131 + h * 7 + 3);
  const flecken = [], anzahl = Math.max(3, Math.min(12, Math.round(b * h / 900)));
  for (let v = 0; flecken.length < anzahl && v < 500; v++) {
    const x = Math.floor(zf() * b), y = Math.floor(zf() * h * 0.85);
    if (voll(x, y)) flecken.push([x, y, 3 + Math.floor(zf() * 3)]);
  }
  const russ = [1, 2, 3].map(menge => {
    const { leinwand: l, c } = leinwand(b, h);
    flecken.forEach(([fx, fy, r], i) => {
      if (i % 3 >= menge) return;
      const fz = festerZufall(i * 977 + b);
      /* flacher, gerasterter Fleck (breiter als hoch): innen dicht, außen locker – wie verrußter Putz, kein Klecks */
      const rx = Math.round(r * 1.5), ry = r;
      for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
        const d = Math.sqrt((dx / rx) * (dx / rx) + (dy / ry) * (dy / ry)), w = fz(), gerade = (fx + dx + fy + dy) % 2 === 0;
        if (d > 1) continue;
        const f = d < 0.35 ? (gerade || w < 0.4 ? 'k' : null) : d < 0.7 ? (gerade && w < 0.8 ? 'k' : null) : (gerade && w < 0.3 ? 'z' : null);
        if (f) { c.fillStyle = PAL[f]; c.fillRect(fx + dx, fy + dy, 1, 1); }
      }
    });
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(bild, 0, 0);
    return l;
  });
  m = { punkte, russ };
  schadenMerker.set(bild, m);
  return m;
}

function zeichneSchaden(c, o, t) {
  const ph = schadenPhase(o.geb.schaden);
  if (!ph) return;
  const sb = schadenBild(o.sprite), bx = o.x - o.sprite.ox, by = o.y - o.sprite.oy;
  c.drawImage(sb.russ[ph.russ - 1], bx, by);
  if (ph.brennt) {
    const fl = holeFlammen();
    sb.punkte.forEach(([x, y], i) => c.drawImage(fl[(Math.floor(t * 5) + i * 2 + o.geb.id) % 3], bx + x - 3, by + y - 8));
  }
  /* Rauch aus der rechten Flammenstelle, treibt mit dem Wind nach rechts (so verdeckt ihn der Balken darüber kaum) */
  const [rx, ry] = sb.punkte[sb.punkte.length - 1] || [Math.round(o.sprite.bild.width / 2), 4];
  const farben = RAUCH_FARBEN[ph.rauch], n = ph.rauch === 2 ? 6 : ph.rauch === 1 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = ((t * 0.21 + i / n + o.geb.id * 0.37) % 1 + 1) % 1;
    if (a > 0.92) continue;
    const g = (ph.rauch === 0 ? 3 : 4) + Math.round(a * (ph.rauch === 0 ? 2 : 4));      // Wölkchen wachsen beim Steigen
    const x = bx + rx - 2 + Math.round(a * a * 22) + (i & 1), y = by + ry - 7 - Math.round(a * (ph.rauch === 0 ? 24 : 40));
    c.fillStyle = PAL[farben[Math.min(2, Math.floor(a * 3))]];
    c.fillRect(x, y, g, g - 1);
    c.fillRect(x + 1, y - 1, g - 2, 1);
  }
}

function zeichneSchadenNacht(c, z, objekte, t) {
  const dunkel = Math.max(0, Math.min(1, (0.6 - helligkeit(z)) / 0.4));
  if (dunkel < 0.02) return;
  if (!nachtFleck) {                                        // warmer Fleck in festen Ringen (kein Verlauf), einmal gemalt
    const { leinwand: l, c: lc } = leinwand(15, 13);
    for (let y = 0; y < 13; y++) for (let x = 0; x < 15; x++) {
      const d = Math.sqrt((x - 7) * (x - 7) + (y - 6) * (y - 6) * 1.4) / 7;
      const f = d < 0.4 ? 'rgb(255,176,96)' : d < 0.75 ? 'rgb(150,80,36)' : d < 1 && (x + y) % 2 ? 'rgb(70,36,16)' : null;
      if (f) { lc.fillStyle = f; lc.fillRect(x, y, 1, 1); }
    }
    nachtFleck = l;
  }
  const fl = holeFlammen();
  for (const o of objekte) {
    if (o.geb.status !== 'aktiv') continue;
    const ph = schadenPhase(o.geb.schaden);
    if (!ph || !ph.brennt) continue;
    const sb = schadenBild(o.sprite), bx = o.x - o.sprite.ox, by = o.y - o.sprite.oy;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.4 * dunkel;
    for (const [x, y] of sb.punkte) c.drawImage(nachtFleck, bx + x - 7, by + y - 9);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 0.75 * dunkel;
    sb.punkte.forEach(([x, y], i) => c.drawImage(fl[(Math.floor(t * 5) + i * 2 + o.geb.id) % 3], bx + x - 3, by + y - 8));
  }
  c.globalAlpha = 1;
}

function uhr(takte) {
  const sek = Math.max(0, Math.ceil(takte / 10));
  return Math.floor(sek / 60) + ':' + String(sek % 60).padStart(2, '0');
}

/* ------------------------------------------------------------------ Zielfeld (Tutorial)

   ui.zielfeld = { x, y, b, t } markiert die Kacheln, auf die der Spieler bauen soll: heller Rahmen, der atmet. */
function zeichneZielfeld(c, t) {
  const f = ui.zielfeld;
  if (!f) return;
  const d = 1 / kamera.zoom;
  const x = f.x * KACHEL, y = f.y * KACHEL, b = f.b * KACHEL, h = f.t * KACHEL;
  const p = Math.sin(t * 4) * 0.5 + 0.5;
  c.fillStyle = 'rgba(233,189,76,' + (0.18 + p * 0.14).toFixed(3) + ')';
  c.fillRect(x, y, b, h);
  const st = Math.max(2, 3 * d * kamera.dpr / 2);
  for (const [farbe, v] of [[PAL.k, st], ['#e9bd4c', 0]]) {
    c.fillStyle = farbe;
    const X = x - v - p * 2, Y = y - v - p * 2, B = b + (v + p * 2) * 2, H = h + (v + p * 2) * 2;
    c.fillRect(X, Y, B, st); c.fillRect(X, Y + H - st, B, st);
    c.fillRect(X, Y, st, H); c.fillRect(X + B - st, Y, st, H);
  }
}
