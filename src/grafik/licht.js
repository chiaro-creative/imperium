/* Schatten und Licht.

   SCHATTEN liegen nur auf dem Boden: render-dorf.js zeichnet sie nach dem Boden und VOR allen Gebäuden, Bäumen und
   Figuren. Was davor steht, verdeckt sie also – ein Schatten kann nie auf ein Haus fallen.
   So entstehen sie:
     1. Aus dem Umriss jedes Bildes (Gebäude-Sprite oder Baum) werden EINMAL zwei weiche Formen gemacht und gemerkt:
        „kippe“  = der ganze Umriss, nach unten links umgelegt und flach gedrückt (zeigt Giebel, Zinnen, Baumkrone)
        „koerper“ = der untere Teil des Umrisses, also die Fläche, auf der das Gebäude steht. Er wird beim Malen
                   ein Stück nach unten links gezogen; das ergibt den Schatten der Seitenwand.
     2. Alle Formen werden in EINE Schatten-Leinwand für die ganze Karte gemalt (1 Pixel = 1 Weltpixel, ohne Glättung aufgelegt: die weiche Kante bleibt im Pixelraster der Sprites). Das passiert nur,
        wenn sich etwas ändert (z.rev, Baufortschritt, Jahreszeit, Forum-Stufe) und während der Dämmerung etwa alle
        halbe Sekunde, weil die Schatten dann länger werden. Nach dem Bauen werden nur die Gebäude neu gemalt (die Natur
        liegt fertig in einer eigenen Leinwand); Dämmerung, Jahreszeit und Forum-Stufe backen alles neu, aber in Teilen
        über mehrere Bilder in einer zweiten Leinwand, während die alte noch gezeigt wird – so ruckelt nichts.
     3. Je Bild wird nur der sichtbare Ausschnitt dieser Leinwand mit einem einzigen drawImage aufgelegt.
   Weil alle Schatten in derselben Leinwand liegen, werden überlappende Schatten nicht doppelt dunkel.

   LICHT wird ganz zum Schluss über das fertige Bild gelegt: langsame Wolkenschatten, Abendrot und Nachtblau
   (ein Rechteck im Modus „multiply“) und warme Lichtflecken an Fenstern und Feuern. Am hellen Tag liegt nichts
   über dem Bild außer den Wolkenschatten. Die Zahlen dazu stehen in welt/lichtwerte.js. */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { helligkeit, zeitInfo } from '../kern/zeit.js';
import { leinwand, weichFuellen } from './pixel.js';
import { holeSpriteFuer, spriteArt } from './sprites/register.js';
import { naturFuerSchatten } from './boden.js';
import { naturPixel } from './welt/natur-sprites.js';
import { WELT } from './welt/natur.js';
import {
  SCHATTEN_X, SCHATTEN_Y, SCHATTEN_DECKUNG, SCHATTEN_FARBE, schattenWerte, toenung, lampenStaerke, wolkenStaerke,
  WOLKEN_ZAHL, wolke, umrissZeilen, koerperMasse
} from './welt/lichtwerte.js';

const TEIL = 1;        // 1 Pixel der Schatten-Leinwand = 1 Weltpixel: Schattenkanten liegen im selben Raster wie alle Sprites
const RAND = 6;        // Luft um jede Schattenform in Weltpixeln (Platz für die weiche Kante)
const SCHRAEGE = SCHATTEN_X / SCHATTEN_Y;

/* ---------- 1. Schattenform aus einem Umriss ---------- */

/* umriss = { hoch, zeilen } aus umrissZeilen(), breite = Bildbreite, hoehe = wahre Höhe des Dings.
   Gibt { bild, links } zurück: bild liegt so, dass seine linke obere Ecke (links + RAND) links und RAND über der Standlinie sitzt. */
function schattenForm(umriss, breite, hoehe) {
  const { hoch, zeilen } = umriss;
  const jeZeileX = SCHATTEN_X * hoehe / hoch, jeZeileY = SCHATTEN_Y * hoehe / hoch;
  const weit = jeZeileX * hoch, lang = jeZeileY * hoch;
  const b = Math.ceil((breite + weit + RAND * 2) / TEIL), h = Math.ceil((lang + RAND * 2) / TEIL) + 1;
  const roh = leinwand(b, h);
  roh.c.setTransform(1 / TEIL, 0, 0, 1 / TEIL, (weit + RAND) / TEIL, RAND / TEIL);
  roh.c.fillStyle = SCHATTEN_FARBE;
  const dick = Math.max(jeZeileY, 1.4);
  for (let r = 0; r < zeilen.length; r++) {
    const lauf = zeilen[r];
    for (let i = 0; i < lauf.length; i += 2) roh.c.fillRect(lauf[i] - jeZeileX * (r + 1), jeZeileY * r, lauf[i + 1] - lauf[i], dick);
  }
  return { bild: weichKopie(weichKopie(roh.leinwand)), links: weit + RAND };
}

/* Einmal weich machen: neun leicht versetzte Kopien, zusammen genau so deckend wie eine. */
function weichKopie(quelle) {
  const weich = leinwand(quelle.width, quelle.height);
  weich.c.globalCompositeOperation = 'lighter';
  for (const [dx, dy, anteil] of [[0, 0, 0.2], [1, 0, 0.14], [-1, 0, 0.14], [0, 1, 0.14], [0, -1, 0.14], [1, 1, 0.06], [-1, 1, 0.06], [1, -1, 0.06], [-1, -1, 0.06]]) {
    weich.c.globalAlpha = anteil;
    weich.c.drawImage(quelle, dx, dy);
  }
  return weich.leinwand;
}

/* Die Standfläche: die untersten „tiefe“ Zeilen des Umrisses, unverändert (nur weich). */
function koerperForm(umriss, breite, tiefe) {
  const t = Math.min(Math.round(tiefe), umriss.hoch);
  const roh = leinwand(Math.ceil((breite + RAND * 2) / TEIL), Math.ceil((t + RAND * 2) / TEIL) + 1);
  roh.c.setTransform(1 / TEIL, 0, 0, 1 / TEIL, RAND / TEIL, RAND / TEIL);
  roh.c.fillStyle = SCHATTEN_FARBE;
  for (let r = 0; r < t; r++) {
    const lauf = umriss.zeilen[r];
    for (let i = 0; i < lauf.length; i += 2) roh.c.fillRect(lauf[i], t - 1 - r, lauf[i + 1] - lauf[i], 1.5);
  }
  return { bild: weichKopie(weichKopie(roh.leinwand)), tiefe: t };
}

const gebaeudeFormen = new WeakMap();     // Sprite-Leinwand → Form (oder null)
const naturFormen = new Map();            // 'typ|v|jz' → Form (oder null)

/* Geht mit jedem Sprite: gebraucht wird nur das fertige Bild und die Grundfläche. */
function formFuerSprite(sprite, def) {
  const bild = sprite.bild;
  let f = gebaeudeFormen.get(bild);
  if (f !== undefined) return f;
  f = null;
  try {
    const b = bild.width, h = bild.height;
    const daten = bild.getContext('2d').getImageData(0, 0, b, h).data;     // einmal je Sprite, nie je Bild
    const voll = (x, y) => daten[(y * b + x) * 4 + 3] > 60;
    /* Standlinie: Unterkante der Grundfläche – oder die unterste gefüllte Zeile, wenn das Ding früher endet */
    let fuss = Math.min(h, sprite.oy + def.t * KACHEL);
    const leer = y => { for (let x = 0; x < b; x++) if (voll(x, y)) return false; return true; };
    while (fuss > 0 && leer(fuss - 1)) fuss--;
    const umriss = umrissZeilen(voll, b, h, fuss);
    if (umriss && umriss.hoch > 3) {
      const duenn = def.b === 1 && def.t === 1 && !def.mauer;
      const masse = koerperMasse(umriss.hoch, Math.max(0, sprite.oy - (fuss - umriss.hoch)), duenn);
      f = schattenForm(umriss, b, masse.hoehe);
      f.fuss = fuss; f.hoehe = masse.hoehe;
      f.koerper = masse.tiefe >= 3 ? koerperForm(umriss, b, masse.tiefe) : null;
    }
  } catch (fehler) { f = null; }
  gebaeudeFormen.set(bild, f);
  return f;
}

function formFuerNatur(typ, v, jz) {
  const k = typ + '|' + v + '|' + jz;
  let f = naturFormen.get(k);
  if (f !== undefined) return f;
  const p = naturPixel(typ, v, jz), bild = p.bild;
  const umriss = umrissZeilen((x, y) => bild.d[y * bild.b + x] !== 0, bild.b, bild.h, p.oy);
  f = null;
  if (umriss && umriss.hoch > 3) {
    f = schattenForm(umriss, bild.b, koerperMasse(umriss.hoch, 0, true).hoehe);
    f.ox = p.ox; f.koerper = null;
  }
  naturFormen.set(k, f);
  return f;
}

/* ---------- 2. Schatten-Leinwand für die ganze Karte ---------- */

const schicht = {
  natur: null, alles: null, arbeit: null,  // { leinwand, c }: nur Natur · Natur und Gebäude (wird gezeigt) · in Arbeit
  naturStand: '', naturLaenge: 1,       // womit die Natur-Leinwand gemalt ist
  stand: '',                           // Natur-Stand, mit dem „alles“ gebacken ist
  z: null, rev: -1,
  gebacken: new Map(),                 // Gebäude-ID → Sprite-Leinwand, mit der sein Schatten gemalt wurde
  arbeitet: null                       // laufendes Neubacken über mehrere Bilder: { schritte }
};
/* Neubacken in Teilen: je Bild ein Stück. Gezählt wird in Dingen, nicht in Millisekunden, weil die Leinwand die
   eigentliche Malarbeit erst später erledigt (die Zeit in JavaScript sagt darüber wenig). */
const JE_BILD_NATUR = 150, JE_BILD_GEBAEUDE = 15;

/* Malt den Schatten eines Dings in die Schatten-Leinwand.
   x0 = linke Bildkante, yFuss = Standlinie (Weltpixel), laenge = 1 am Tag, abends mehr. */
function maleForm(c, form, x0, yFuss, laenge) {
  const k = form.koerper;
  if (k) {
    /* Standfläche in kleinen Schritten nach unten links ziehen */
    const lx = SCHATTEN_X * form.hoehe * laenge, ly = SCHATTEN_Y * form.hoehe * laenge;
    const n = Math.max(1, Math.ceil(Math.hypot(lx, ly) / 4));
    for (let i = 0; i <= n; i++) {
      c.setTransform(1, 0, 0, 1, (x0 + SL - RAND - lx * i / n) / TEIL, (yFuss + SO - k.tiefe - RAND + ly * i / n) / TEIL);
      c.drawImage(k.bild, 0, 0);
    }
  }
  /* umgelegter Umriss; abends wird er über eine Scherung länger */
  const schub = -(laenge - 1) * SCHRAEGE;
  c.setTransform(1, 0, schub, laenge, (x0 + SL - form.links) / TEIL - schub * RAND / TEIL, (yFuss + SO - laenge * RAND) / TEIL);
  c.drawImage(form.bild, 0, 0);
}

/* Die Schatten-Leinwand ist etwas größer als die Karte: Bäume am Kartenrand (ab Forum-Stufe 6 steht die Natur dort)
   werfen ihre Schatten nach links unten über den Rand auf den Außenwald. SL/SO = Rand links/oben, SR = rechts/unten. */
const SL = 72, SO = 8, SR = 32;
function breiteS() { return Math.ceil((WELT + SL + SR) / TEIL); }
function hoeheS() { return Math.ceil((WELT + SO + SR) / TEIL); }

function leere(l) {
  l.c.setTransform(1, 0, 0, 1, 0, 0);
  l.c.clearRect(0, 0, breiteS(), hoeheS());
}

function neueSchicht() {
  const l = leinwand(breiteS(), hoeheS());
  l.c.imageSmoothingEnabled = true;
  return l;
}

/* Malt alle Gebäudeschatten in c. Gibt die Bilder zurück, mit denen gemalt wurde. */
function maleGebaeude(c, z, laenge) {
  const gebacken = new Map();
  for (const geb of z.gebaeude) maleEinGebaeude(c, z, geb, laenge, gebacken);
  return gebacken;
}

function maleEinGebaeude(c, z, geb, laenge, gebacken) {
  const def = GEBAEUDE[geb.typ];
  if (!def || def.flach) return;
  const sprite = holeSpriteFuer(geb, z);
  gebacken.set(geb.id, sprite.bild);
  const form = formFuerSprite(sprite, def);
  if (form) maleForm(c, form, geb.x * KACHEL - sprite.ox, geb.y * KACHEL - sprite.oy + form.fuss, laenge);
}

/* Sofort und ganz backen (beim Start und bei einem neuen Spielstand). */
function backe(z, nat, laenge) {
  if (!schicht.alles) { schicht.natur = neueSchicht(); schicht.alles = neueSchicht(); schicht.arbeit = neueSchicht(); }
  const naturStand = nat.stufe + '|' + nat.jz + '|' + laenge;
  if (schicht.naturStand !== naturStand) {
    leere(schicht.natur);
    for (const ding of nat.dinge) {
      const form = formFuerNatur(ding.typ, ding.v, nat.jz);
      if (form) maleForm(schicht.natur.c, form, ding.x - form.ox, ding.y, laenge);
    }
    schicht.naturStand = naturStand; schicht.naturLaenge = laenge;
  }
  backeGebaeude(z);
}

/* Nur die Gebäude neu (nach Bauen, Abriss, Baufortschritt): Die Natur liegt fertig in ihrer eigenen Leinwand. */
function backeGebaeude(z) {
  leere(schicht.alles);
  schicht.alles.c.drawImage(schicht.natur.leinwand, 0, 0);
  schicht.gebacken = maleGebaeude(schicht.alles.c, z, schicht.naturLaenge);
  schicht.stand = schicht.naturStand;
  schicht.z = z; schicht.rev = z.rev;
}

/* Neubacken in Teilen (Dämmerung: die Schatten werden länger; neue Jahreszeit; Forum-Ausbau).
   Gemalt wird in die Arbeits-Leinwand, gezeigt wird bis zum Schluss die alte. So gibt es keinen Ruckler. */
function* backeSchritte(z, nat, laenge) {
  const a = schicht.arbeit, naturStand = nat.stufe + '|' + nat.jz + '|' + laenge;
  leere(a);
  let n = 0;
  for (const ding of nat.dinge) {
    const form = formFuerNatur(ding.typ, ding.v, nat.jz);
    if (form) maleForm(a.c, form, ding.x - form.ox, ding.y, laenge);
    if (++n % JE_BILD_NATUR === 0) yield;
  }
  /* Die Natur ist fertig: als neue Natur-Leinwand merken (für schnelles Neubacken nach dem Bauen) */
  leere(schicht.natur);
  schicht.natur.c.drawImage(a.leinwand, 0, 0);
  schicht.naturStand = naturStand; schicht.naturLaenge = laenge;
  yield;
  const gebacken = new Map(), rev = z.rev;
  n = 0;
  for (const geb of z.gebaeude) {
    maleEinGebaeude(a.c, z, geb, laenge, gebacken);
    if (++n % JE_BILD_GEBAEUDE === 0) yield;
  }
  /* fertig: Arbeit und Anzeige tauschen */
  const alt = schicht.alles;
  schicht.alles = a; schicht.arbeit = alt;
  schicht.gebacken = gebacken; schicht.stand = naturStand; schicht.rev = rev;
}

let stups = null;      // 1×1-Leinwand: Ein Pixel der Arbeits-Leinwand dorthin kopieren lässt den Browser das
                       // eben Gemalte gleich ausführen, statt alles im letzten Bild nachzuholen
function arbeiteWeiter() {
  if (schicht.arbeitet.schritte.next().done) { schicht.arbeitet = null; return; }
  if (!stups) stups = leinwand(1, 1);
  stups.c.drawImage(schicht.arbeit.leinwand, 0, 0, 1, 1, 0, 0, 1, 1);
}

/** Schatten auf dem Boden. Wird NACH dem Boden und VOR allen Gebäuden und Figuren gezeichnet.
    objekte = sichtbare hohe Gebäude [{ geb, def, sprite: { bild, ox, oy }, x, y, fuss }]. */
export function zeichneSchatten(c, z, sicht, t, objekte) {
  const werte = schattenWerte(helligkeit(z));
  if (werte.staerke < 0.02) return;                              // nachts keine Schatten
  const laenge = Math.round(werte.laenge * 40) / 40;
  const nat = naturFuerSchatten(z);
  const ziel = nat.stufe + '|' + nat.jz + '|' + laenge;
  if (!schicht.alles || schicht.z !== z) {
    schicht.arbeitet = null;
    backe(z, nat, laenge);                                       // Start oder neuer Spielstand: sofort
  } else {
    if (!schicht.arbeitet && schicht.stand !== ziel) schicht.arbeitet = { schritte: backeSchritte(z, nat, laenge) };
    if (schicht.arbeitet) arbeiteWeiter();
    if (!schicht.arbeitet) {
      /* Gebaut, abgerissen oder ein sichtbares Gebäude hat ein anderes Bild (Baufortschritt)? Dann nur die Gebäude neu. */
      let neu = schicht.rev !== z.rev;
      if (!neu && objekte) for (const o of objekte) if (schicht.gebacken.get(o.geb.id) !== o.sprite.bild) { neu = true; break; }
      if (neu) backeGebaeude(z);
    }
  }

  const x0 = Math.max(-SL, Math.floor(sicht.x0 / TEIL) * TEIL), y0 = Math.max(-SO, Math.floor(sicht.y0 / TEIL) * TEIL);
  const x1 = Math.min(WELT + SR, Math.ceil(sicht.x1 / TEIL) * TEIL), y1 = Math.min(WELT + SR, Math.ceil(sicht.y1 / TEIL) * TEIL);
  if (x1 <= x0 || y1 <= y0) return;
  c.imageSmoothingEnabled = false;
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = werte.staerke * SCHATTEN_DECKUNG;
  c.drawImage(schicht.alles.leinwand, (x0 + SL) / TEIL, (y0 + SO) / TEIL, (x1 - x0) / TEIL, (y1 - y0) / TEIL, x0, y0, x1 - x0, y1 - y0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.imageSmoothingEnabled = false;
}

/* ---------- 3. Licht ---------- */

const WOLKEN_MASS = 8;            // Wolkenbilder sind klein und werden weich vergrößert
const WOLKEN_FORM = [
  [[200, 150, 140, 78], [320, 128, 130, 72], [282, 186, 150, 58]],
  [[160, 120, 100, 60], [250, 126, 95, 54]],
  [[220, 150, 150, 84], [384, 172, 160, 88], [300, 214, 180, 58], [446, 128, 90, 48]]
];
const wolkenBilder = [];

function wolkenBild(form, b, h) {
  if (!wolkenBilder[form]) {
    const l = leinwand(b / WOLKEN_MASS, h / WOLKEN_MASS);
    l.c.scale(1 / WOLKEN_MASS, 1 / WOLKEN_MASS);
    weichFuellen(l.c, p => {
      for (const [x, y, rx, ry] of WOLKEN_FORM[form]) { p.moveTo(x + rx, y); p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
    }, '#2c2656', 5);
    wolkenBilder[form] = l.leinwand;
  }
  return wolkenBilder[form];
}

/* Warmer Lichtkegel als Pixelbild: drei Ringe in festen Stufen, an den Grenzen gerastert (kein Verlauf).
   Je Radius einmal gemalt und gemerkt; gezeichnet wird er pixelgenau ohne Glättung. */
const lampen = new Map();
const LAMPE_MAX = 12, LAMPE_DECKUNG = 0.4;
/** Radius des gemalten Lichtflecks in Weltpixeln zu einem Licht mit Radius r aus dem Sprite. */
export function lampenRadius(r) { return Math.min(LAMPE_MAX, Math.max(3, Math.round(r * 0.9))); }
const RASTER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function lampenBild(r) {
  let bild = lampen.get(r);
  if (!bild) {
    const seite = r * 2 + 1, l = leinwand(seite, seite);
    /* nur zwei Stufen und ein dunkler, gerasterter Rand: kein sichtbarer Kreis um das Fenster (KONZEPT: keine Glows) */
    const STUFEN = [[0.35, 'rgb(255,204,128)'], [0.7, 'rgb(150,98,46)'], [0.95, 'rgb(62,38,18)']];
    for (let y = 0; y < seite; y++) for (let x = 0; x < seite; x++) {
      const dx = x - r, dy = (y - r) * 1.25;                     // etwas flacher: das Licht liegt auf dem Boden
      const d = Math.sqrt(dx * dx + dy * dy) / r;
      const schwelle = (RASTER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 * 0.09;   // gerasterte Ringgrenze
      for (const [bis, farbe] of STUFEN) {
        if (d < bis - 0.045 + schwelle) { l.c.fillStyle = farbe; l.c.fillRect(x, y, 1, 1); break; }
      }
    }
    bild = l.leinwand;
    lampen.set(r, bild);
  }
  return bild;
}

/** Licht über allem: Wolkenschatten, Abend- und Nachtstimmung, leuchtende Fenster. Wird ganz zum Schluss gezeichnet.
    objekte = sichtbare Gebäude [{ geb, def, x, y, … }]. */
export function zeichneLicht(c, z, sicht, t, objekte) {
  const hell = helligkeit(z);
  c.imageSmoothingEnabled = true;

  /* Wolkenschatten: wenige große, weiche Flecken, die langsam ziehen */
  const ws = wolkenStaerke(hell);
  if (ws > 0.01) {
    for (let nr = 0; nr < WOLKEN_ZAHL; nr++) {
      const w = wolke(nr, t);
      if (w.deckung <= 0 || w.x > sicht.x1 || w.x + w.b < sicht.x0 || w.y > sicht.y1 || w.y + w.h < sicht.y0) continue;
      c.globalAlpha = 0.2 * ws * w.deckung;
      c.drawImage(wolkenBild(w.form, w.b, w.h), w.x, w.y, w.b, w.h);
    }
    c.globalAlpha = 1;
  }

  /* Abendrot und Nacht: das ganze Bild wird mit einer Farbe malgenommen */
  const ton = toenung(hell, zeitInfo(z).tageszeit < 0.5);
  if (ton) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = 'rgb(' + ton.r + ',' + ton.g + ',' + ton.b + ')';
    c.fillRect(sicht.x0 - 2, sicht.y0 - 2, sicht.x1 - sicht.x0 + 4, sicht.y1 - sicht.y0 + 4);
    c.globalCompositeOperation = 'source-over';
  }

  /* Fenster und Feuer leuchten warm, sobald es dämmert */
  const ls = lampenStaerke(hell);
  c.imageSmoothingEnabled = false;
  if (ls > 0.01 && objekte) {
    c.globalCompositeOperation = 'lighter';
    for (const o of objekte) {
      const status = o.geb.status;
      if (status !== 'aktiv' && status !== 'ausbau') continue;
      let lichter = spriteArt(o.geb.typ)?.licht;
      if (!lichter) continue;
      if (typeof lichter === 'function') { try { lichter = lichter(o.geb, z); } catch (fehler) { lichter = null; } }
      if (!Array.isArray(lichter)) continue;
      for (let i = 0; i < lichter.length; i++) {
        const l = lichter[i];
        if (!l || !(l.r > 0)) continue;
        /* ganz leichtes, langsames Flackern – jedes Licht in seinem eigenen Takt */
        const flackern = 0.9 + 0.1 * Math.sin(t * (1.3 + (i % 3) * 0.4) + o.geb.id * 2.1 + i);
        /* Lampenlicht, kein Hof: der Fleck bleibt klein (höchstens LAMPE_MAX) und dezent (LAMPE_DECKUNG) */
        const r = lampenRadius(l.r);
        c.globalAlpha = ls * LAMPE_DECKUNG * flackern;
        c.drawImage(lampenBild(r), Math.round(o.x + l.x) - r, Math.round(o.y + l.y) - r);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  c.imageSmoothingEnabled = false;
}
