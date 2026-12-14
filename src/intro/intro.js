/* Vorgeschichte beim ersten Start: sechs Pixel-Szenen mit Text, danach Titel und Übergang ins Dorf.

   1  Winterabend im Grenzdorf Vicus Albus          4  Flucht durch den Regen (sechs Überlebende)
   2  Fackeln tauchen im Wald auf                   5  Frühlingsmorgen am Fluss, ein Bote aus Rom wartet
   3  Überfall, das Dorf brennt                     6  Der Brief des Senats
   Danach: Titel „IMPERIUM“ über dem echten Dorf, dann die Begrüßung.

   Querformat, Vollbild: Die Szenen werden auf eine kleine Leinwand gemalt, die den ganzen Bildschirm füllt und
   ganzzahlig vergrößert wird (scharfe Pixel). Die Szenen sind für eine Entwurfshöhe von 200 Pixeln gebaut; die
   Leinwand ist je nach Gerät etwas höher oder niedriger (Mitte bleibt Mitte, Himmel und Boden reichen weiter).
   Die Breite folgt dem Fenster (zwischen 4:3 und 22:9); alles ist von der Bildmitte aus angeordnet.
   Gebäude und Figuren kommen aus denselben Zeichnungen wie im Spiel.

   Der Text steht in einem Feld unten im Bild und tippt sich. Weiter geht es nur per Tippen:
   erster Tipp zeigt den Text ganz, der nächste schaltet zur nächsten Szene. Solange gewartet wird, läuft die Szene
   in einem Dauerzustand weiter (Feuer, Regen, Fackeln). „Überspringen“ beendet sofort.
   Tasten: Leertaste/Enter/Pfeil rechts wie Tippen, Escape = Überspringen.
   Bei „Bewegung reduzieren“ (Systemeinstellung) stehen die Bilder still und der Text erscheint ganz.

   zeigeIntro({ beiEnde })  startet die Vorgeschichte (ein zweiter Aufruf, während sie läuft, wird ignoriert).
   Die Hochformat-Fassung liegt in spiel-rom/archiv/intro-hochformat/. */

import { PAL } from '../grafik/palette.js';
import { leinwand, silhouette } from '../grafik/pixel.js';
import { holeSprite } from '../grafik/sprites/register.js';
import { naturSprite } from '../grafik/welt/natur-sprites.js';
import { zeichneFigurBau } from '../grafik/figuren.js';
import { text } from '../texte.js';
import { bus } from '../kern/bus.js';
import { ui, setzeUi } from '../ui/uizustand.js';

const DH = 200;                    // Entwurfshöhe der Szenen (Pixel)
const RAND = 64;                   // so weit reichen Himmel und Boden über die Entwurfsfläche hinaus
const ZEICHEN_JE_SEKUNDE = 38;     // Schreibtempo des Textes
const BLENDE = 0.45;               // Ab- und Aufblenden zwischen den Szenen (Sekunden)

/* Größe der Leinwand (wird bei Größenänderung neu gesetzt) */
let W = 422;                       // Breite in Pixeln
let MX = 211;                      // Bildmitte
let VH = DH;                       // Höhe der Leinwand
let OY = 0;                        // Verschiebung der Entwurfsfläche in der Leinwand (Mitte bleibt Mitte)

/* ------------------------------------------------------------------ kleine Zeichenhilfen */

function zufall(i, k = 0) {
  let n = (Math.imul(i + 1, 374761393) + Math.imul(k + 7, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
const F = f => PAL[f] || f;
function px(c, f, x, y, b = 1, h = 1) { c.fillStyle = F(f); c.fillRect(Math.round(x), Math.round(y), b, h); }
/** Die ganze sichtbare Fläche füllen (mit Überstand oben und unten). */
function flaeche(c, f) { px(c, f, 0, -RAND, W, DH + RAND * 2); }

/** Pixelgenaue gefüllte Scheibe (ohne Kantenglättung). */
function scheibe(c, f, x, y, r) {
  c.fillStyle = F(f);
  x = Math.round(x); y = Math.round(y); r = Math.max(0, Math.round(r));
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.6));
    c.fillRect(x - dx, y + dy, dx * 2 + 1, 1);
  }
}

/** Himmel aus waagerechten Bändern, an den Übergängen gerastert (keine weichen Verläufe). Das oberste Band reicht nach oben weiter. */
function himmel(c, baender, bis) {
  const summe = baender.reduce((s, b) => s + b[1], 0);
  const hoehen = [];
  let y = 0;
  baender.forEach(([f, anteil], i) => {
    const h = i === baender.length - 1 ? bis - y : Math.round(anteil / summe * bis);
    hoehen.push(h);
    px(c, f, 0, i === 0 ? -RAND : y, W, i === 0 ? h + RAND : h);
    y += h;
  });
  /* Übergänge: je vier Zeilen zu beiden Seiten der Grenze, nach außen immer dünner gestreut */
  y = 0;
  baender.forEach(([f], i) => {
    const n = baender[i + 1];
    y += hoehen[i];
    if (!n) return;
    for (const [dy, schritt, farbe] of [[-1, 2, n[0]], [-2, 3, n[0]], [-3, 5, n[0]], [-4, 8, n[0]], [0, 2, f], [1, 3, f], [2, 5, f], [3, 8, f]]) {
      c.fillStyle = F(farbe);
      for (let x = (y + dy) % schritt; x < W; x += schritt) c.fillRect(x, y + dy, 1, 1);
    }
  });
}

function sterne(c, t, bis) {
  const n = Math.round(W * 0.2);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(zufall(i, 11) * W), y = Math.floor(zufall(i, 12) * (bis + 30)) - 30;
    const funkelt = Math.sin(t * (1 + zufall(i, 13) * 2) + i) > 0.6;
    px(c, funkelt ? 'W' : zufall(i, 14) < 0.5 ? '2' : 'l', x, y);
  }
}

/** Färbt das ganze Bild ein (multiply = Abend/Nacht/Morgen). */
function toene(c, farbe, art = 'multiply') {
  c.save();
  c.globalCompositeOperation = art;
  flaeche(c, farbe);
  c.restore();
}

/** Warmes Licht in drei harten Stufen (wie die Lampen im Spiel). liste: [{ x, y, r, s (Flackern 0.85 … 1.1), a (Stärke) }] */
function lichter(c, liste) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const l of liste) {
    if (!l) continue;
    const a = l.a ?? 1;
    scheibe(c, `rgba(110,46,12,${0.32 * a})`, l.x, l.y, l.r * (l.s || 1));
    scheibe(c, `rgba(140,72,22,${0.3 * a})`, l.x, l.y, l.r * 0.64 * (l.s || 1));
    scheibe(c, `rgba(170,110,40,${0.3 * a})`, l.x, l.y, l.r * 0.36 * (l.s || 1));
  }
  c.restore();
}

/** Boden einer Szene ab y0 bis unter den Bildrand: einmal je Breite gemalt und gemerkt.
    flecken: [[Farbe, Dichte]], extra(bc, y0) malt Wege usw. dazu (in Entwurfskoordinaten minus y0). */
const boeden = new Map();
function boden(c, name, y0, grund, flecken, extra) {
  const schluessel = name + '|' + W;
  let b = boeden.get(schluessel);
  if (!b) {
    const h = DH + RAND - y0;
    const { leinwand: l, c: bc } = leinwand(W, h);
    bc.fillStyle = F(grund);
    bc.fillRect(0, 0, W, h);
    let i = 0;
    for (const [f, dichte] of flecken) {
      const n = Math.round(W * h * dichte);
      bc.fillStyle = F(f);
      for (let k = 0; k < n; k++, i++) {
        bc.fillRect(Math.floor(zufall(i, 21) * W), Math.floor(zufall(i, 22) * h), zufall(i, 23) < 0.35 ? 2 : 1, 1);
      }
    }
    if (extra) extra(bc, y0);
    b = l;
    boeden.set(schluessel, b);
  }
  c.drawImage(b, 0, y0);
}

function baum(c, typ, v, jz, x, y) {
  const s = naturSprite(typ, v, jz);
  c.drawImage(s.leinwand, Math.round(x - s.ox), Math.round(y - s.oy));
}

/** Gebäude aus dem Spiel. x, y = linke obere Ecke der Grundfläche. */
function bau(c, typ, x, y, variante = '') {
  const s = holeSprite(typ, 1, variante);
  c.drawImage(s.bild, Math.round(x - s.ox), Math.round(y - s.oy));
}
const haus = (c, variante, x, y) => bau(c, 'haus', x, y, variante);

/* Figuren wie im Spiel. x, y = Fußpunkt. */
const GRUND = { typ: 'volk', aussehen: 0, richtung: 0, pose: 'steht', bild: 0, last: null, buendel: false, werkzeug: null, gesenkt: false, augenZu: false };
function figur(c, bau, x, y) { zeichneFigurBau(c, { ...GRUND, ...bau }, Math.round(x), Math.round(y)); }

/* Dunkle Gestalten (die Angreifer): dieselben Figuren als Schattenriss. */
const risse = new Map();
function schattenriss(c, bau, x, y) {
  const b = { ...GRUND, ...bau };
  const k = JSON.stringify(b);
  let s = risse.get(k);
  if (!s) {
    const { leinwand: l, c: rc } = leinwand(28, 30);
    zeichneFigurBau(rc, b, 14, 29);
    s = silhouette(l, '#160d12');
    risse.set(k, s);
  }
  c.drawImage(s, Math.round(x) - 14, Math.round(y) - 29);
}

/** Fackel (Stiel und Flamme), gibt das Licht dazu zurück. */
function fackel(c, x, y, t, i) {
  x = Math.round(x); y = Math.round(y);
  px(c, 'B', x, y, 1, 6);
  const f = Math.floor(t * 10 + i * 3) % 3;
  px(c, 'R', x - 1, y - 2, 3, 2);
  px(c, 'Q', x - 1, y - 3 - (f === 1 ? 1 : 0), 3, 2);
  px(c, 'Z', x, y - 3 - (f === 0 ? 1 : 0), 1, 2);
  if (f === 2) px(c, 'o', x + 1, y - 5);
  return { x, y: y - 2, r: 11, s: 0.92 + 0.12 * Math.sin(t * 17 + i * 5) };
}

/** Großes Feuer (Dachbrand): Flammenzungen in fünf Farblagen, außen rot und hoch, innen gelb und niedrig. */
function brand(c, x, y, b, hoehe, t, saat, staerke = 1) {
  const lagen = [['R', 1, 0], ['r', 0.82, 1], ['o', 0.62, 2], ['Q', 0.42, 3], ['Z', 0.22, 5]];
  for (const [f, anteil, einzug] of lagen) {
    c.fillStyle = F(f);
    for (let i = einzug; i < b - einzug; i++) {
      const welle = 0.55 + 0.27 * Math.sin(i * 0.85 + t * 7.5 + saat) + 0.18 * Math.sin(i * 0.31 - t * 4.1 + saat * 2);
      const mitte = Math.min(1, Math.min(i, b - 1 - i) / (b * 0.3));     // an den Rändern niedriger
      const h = Math.round(hoehe * staerke * anteil * welle * (0.3 + 0.7 * mitte));
      if (h > 0) c.fillRect(Math.round(x + i), Math.round(y - h), 1, h);
    }
  }
  /* abgerissene Flammenfetzen */
  for (let i = 0; i < b / 3 * staerke; i++) {
    const p = (t * 1.5 + zufall(i, saat)) % 1;
    const xx = x + zufall(i, saat + 1) * b + Math.sin(t * 5 + i) * 1.5;
    const yy = y - hoehe * staerke * (0.55 + p * 0.65);
    px(c, p < 0.35 ? 'Q' : p < 0.7 ? 'o' : 'r', xx, yy, 2, p > 0.6 ? 1 : 2);
  }
}

/** Kleine Flammen über einer Fläche (x … x+b, Fuß bei y). */
function feuer(c, x, y, b, hoehe, t, saat, staerke = 1) {
  const n = Math.round(b * 1.7 * staerke);
  for (let i = 0; i < n; i++) {
    const p = (t * (1 + zufall(i, saat) * 0.9) + zufall(i, saat + 1)) % 1;
    const xx = x + zufall(i, saat + 2) * b + Math.sin(t * 7 + i) * p * 1.6;
    const yy = y - p * hoehe * (0.55 + zufall(i, saat + 3) * 0.6) * staerke;
    const f = p < 0.22 ? 'Z' : p < 0.5 ? 'Q' : p < 0.78 ? 'o' : 'r';
    const g = p < 0.45 ? 2 : 1;
    px(c, f, xx, yy, g, g + (p < 0.3 ? 1 : 0));
  }
}

/** Rauchsäule, die nach rechts abtreibt (der Wind weht im Spiel nach rechts). */
function rauch(c, x, y, t, saat, hoehe = 100, n = 14, hell = false) {
  for (let i = 0; i < n; i++) {
    const p = (t * 0.15 + i / n + zufall(i, saat) * 0.04) % 1;
    const xx = x + p * p * 46 + Math.sin(t * 0.8 + i) * 2 + (zufall(i, saat + 1) - 0.5) * 6;
    const yy = y - p * hoehe;
    c.globalAlpha = (hell ? 0.35 : 0.6) * (1 - p) * Math.min(1, p * 8);
    scheibe(c, hell ? (i % 2 ? 's' : 'q') : (i % 3 ? 'z' : 'E'), xx, yy, 2 + p * 8);
  }
  c.globalAlpha = 1;
}

function funken(c, x, y, b, t, saat, n = 16) {
  for (let i = 0; i < n; i++) {
    const p = (t * (0.3 + zufall(i, saat) * 0.25) + zufall(i, saat + 1)) % 1;
    c.globalAlpha = 1 - p;
    px(c, p < 0.4 ? 'Z' : 'Q', x + zufall(i, saat + 2) * b + p * 34 + Math.sin(t * 3 + i) * 3, y - p * 110);
  }
  c.globalAlpha = 1;
}

function regen(c, t) {
  const hoch = DH + RAND * 2, breit = W + 40;
  const n = Math.round(W * 0.62);
  c.fillStyle = 'rgba(143,199,216,0.42)';
  for (let i = 0; i < n; i++) {
    const tempo = 230 + zufall(i, 31) * 90;
    const y = (zufall(i, 32) * hoch + t * tempo) % (hoch + 8) - 8 - RAND;
    const x = ((zufall(i, 33) * breit + y * 0.18 + t * 12) % breit + breit) % breit - 20;
    c.fillRect(Math.round(x), Math.round(y), 1, 4);
  }
}

/* Gerastertes Abblenden (4 × 4 Bayer-Muster): staerke 0 = nichts, 1 = ganz dunkel. Gilt für die ganze Leinwand. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const muster = [];
function abblenden(c, staerke) {
  const stufe = Math.max(0, Math.min(16, Math.round(staerke * 16)));
  if (!stufe) return;
  if (stufe === 16) { c.fillStyle = '#120b0e'; c.fillRect(0, 0, W, VH); return; }
  if (!muster[stufe]) {
    const { leinwand: l, c: mc } = leinwand(4, 4);
    mc.fillStyle = '#120b0e';
    for (let i = 0; i < 16; i++) if (BAYER[i] < stufe) mc.fillRect(i % 4, i >> 2, 1, 1);
    muster[stufe] = c.createPattern(l, 'repeat');
  }
  c.fillStyle = muster[stufe];
  c.fillRect(0, 0, W, VH);
}

/* Weg von a nach b in der Zeit von t0 bis t1 (danach steht man bei b). */
function weg(t, t0, t1, a, b) {
  const p = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, laeuft: p > 0 && p < 1 };
}
const schritt = (t, i, tempo = 6) => Math.floor(t * tempo + i * 1.7) % 4;

/* ------------------------------------------------------------------ das Dorf Vicus Albus (Szenen 1–3)

   Von der Bildmitte aus: Tor in der Palisade genau in der Mitte, ein Weg führt vom Tor nach vorn zur Dorfstraße.
   Links vom Weg zwei Häuser (eins hinten am Tor, eins vorn am Rand), rechts der Feuerkorb, die Bank und ein Haus;
   auf breiten Bildschirmen kommen außen weitere Häuser dazu. Die Häuser stehen vorn (ihre Dächer liegen unter dem
   Waldrand, damit man die Fackeln im Wald sieht). Die Mitte unten liegt unter dem Textfeld, deshalb spielt alles
   Wichtige zwischen den Häusern oberhalb (Fußpunkte bis etwa 142). Figuren und Häuser werden nach ihrem Fußpunkt
   sortiert gemalt: wer hinter einem Haus steht, verschwindet dahinter. */

const HORIZONT = 52;
const PALISADE_Y = 92;             // Fußlinie der Pfähle
const STRASSE_Y = 188;             // Weg quer vor den Häusern
const TOR = () => ({ x: MX - 9, b: 18 });     // Lücke in der Palisade

/** Häuser (linke obere Ecke der Grundfläche; ein Haus ist 3 × 3 Kacheln = 96 Pixel). */
function haeuser() {
  return [
    { v: 'a2', x: MX - 112, y: 74 },
    { v: 'a0', x: MX - 214, y: 88 },
    { v: 'a1', x: MX + 98, y: 86 },
    { v: 'a2', x: MX + 206, y: 90 },
    { v: 'a1', x: MX - 318, y: 86 },
    { v: 'a0', x: MX + 310, y: 82 }
  ].filter(h => h.x + 104 > 0 && h.x - 8 < W);
}

const BANK = () => ({ x: MX + 34, y: 102 });
const STAPEL = () => ({ x: MX + 74, y: 140 });

/** Malt alles nach Fußpunkt sortiert. dinge: [{ y, male() }] */
function sortiert(dinge) {
  dinge.sort((a, b) => a.y - b.y);
  for (const d of dinge) d.male();
}
/** Häuser, Bank und Holzstapel als sortierbare Dinge. */
function dorfDinge(c) {
  const b = BANK(), s = STAPEL();
  const l = haeuser().map(h => ({ y: h.y + 96, male: () => haus(c, h.v, h.x, h.y) }));
  l.push({ y: b.y + 30, male: () => bau(c, 'bank', b.x, b.y) });
  l.push({ y: s.y, male: () => {
    for (let i = 0; i < 4; i++) {
      px(c, 'k', s.x + i * 2, s.y - 4 - i * 3, 16 - i * 4, 4);
      px(c, 'b', s.x + 1 + i * 2, s.y - 3 - i * 3, 14 - i * 4, 2);
      px(c, 'H', s.x + 1 + i * 2, s.y - 3 - i * 3, 2, 2);
    }
  } });
  return l;
}

/* Waldrand hinter dem Dorf: hinten junge Bäume (klein, weit weg), vorn Eichen und Pinien; im Winter kahl. */
let waldBreite = -1, wald = [];
function waldrand() {
  if (waldBreite === W) return wald;
  waldBreite = W;
  const l = [];
  for (let x = -12, i = 0; x < W + 14; x += 10 + Math.floor(zufall(i, 40) * 7), i++) {
    l.push({ typ: 'baeumchen', v: i % 2, x, y: HORIZONT + 2 + Math.floor(zufall(i, 44) * 4), reihe: 0 });
  }
  for (let x = -16, i = 0; x < W + 22; x += 22 + Math.floor(zufall(i, 41) * 14), i++) {
    const pinie = zufall(i, 43) < 0.3;
    l.push({ typ: pinie ? 'pinie' : 'eiche', v: pinie ? i % 2 : i % 3, x, y: HORIZONT + 17 + Math.floor(zufall(i, 45) * 6), reihe: 1 });
  }
  wald = l.sort((a, b) => a.y - b.y);
  return wald;
}

function dorfBoden(c) {
  const tor = TOR();
  boden(c, 'dorf', HORIZONT - 4, '9', [['D', 0.06], ['O', 0.05], ['z', 0.03], ['0', 0.012]], (bc, y0) => {
    /* Weg vom Tor nach vorn und quer vor den Häusern */
    const weg = (x, y, b, h) => {
      bc.fillStyle = F('e'); bc.fillRect(x, y - y0, b, h);
      bc.fillStyle = F('d');
      for (let i = 0; i < b * h * 0.18; i++) bc.fillRect(x + Math.floor(zufall(i, 51 + x) * b), y - y0 + Math.floor(zufall(i, 52 + y) * h), 1, 1);
    };
    weg(tor.x + 2, PALISADE_Y - 2, 14, STRASSE_Y - PALISADE_Y + 2);
    weg(0, STRASSE_Y, W, 14);
  });
}

function pfahl(c, x, y, h, schief = 0) {
  for (let i = 0; i < h; i++) {
    const dx = Math.round(schief * (h - i) / h);
    px(c, 'k', x + dx, y - i, 4, 1);
    px(c, i > h - 3 ? 'B' : 'b', x + dx + 1, y - i, 2, 1);
    if (i < h - 3) px(c, 'H', x + dx + 1, y - i, 1, 1);
  }
  px(c, 'k', x + 1, y - h, 2, 1);
}

function palisade(c, kaputt) {
  const tor = TOR();
  px(c, 'B', 0, PALISADE_Y - 10, tor.x, 2);
  px(c, 'B', tor.x + tor.b, PALISADE_Y - 10, W - tor.x - tor.b, 2);
  /* Pfähle von der Mitte aus gezählt, damit das Muster bei jeder Breite gleich um das Tor liegt */
  for (let k = -Math.ceil(MX / 4) - 1; k * 4 + MX < W + 4; k++) {
    const x = MX - 2 + k * 4, i = k + 200;
    if (x > tor.x - 4 && x < tor.x + tor.b) continue;
    if (kaputt && x > tor.x - 34 && x < tor.x + tor.b + 28 && zufall(i, 61) < 0.5) continue;   // eingerissen
    const h = 17 + Math.floor(zufall(i, 62) * 3);
    pfahl(c, x, PALISADE_Y, h, kaputt && x > tor.x - 40 && x < tor.x + tor.b + 34 ? (zufall(i, 63) < 0.5 ? -3 : 3) : 0);
  }
  /* Torpfosten */
  pfahl(c, tor.x - 5, PALISADE_Y + 1, 24);
  pfahl(c, tor.x + tor.b + 1, PALISADE_Y + 1, 24);
}

/** Feuerkorb am Tor. Gibt sein Licht zurück. */
function feuerkorb(c, t, brennt = true) {
  const tor = TOR();
  const x = tor.x + tor.b + 10, y = PALISADE_Y + 10;
  px(c, 'k', x - 1, y - 6, 8, 1);
  px(c, 'E', x, y - 6, 6, 3);
  px(c, 'k', x + 2, y - 3, 2, 3);
  px(c, 'k', x, y, 6, 1);
  if (!brennt) return null;
  feuer(c, x, y - 6, 6, 9, t, 70, 0.8);
  return { x: x + 3, y: y - 8, r: 22, s: 0.94 + 0.08 * Math.sin(t * 13) };
}

/** Himmel, Boden und Waldrand des Dorfs. stimmung: 'abend' | 'nacht' | 'brand'. */
function dorf(c, t, stimmung) {
  if (stimmung !== 'abend') {
    himmel(c, [['X', 3], ['#232c4a', 2], ['#2c3558', 1]], HORIZONT);
    sterne(c, t, HORIZONT - 6);
    const mx = Math.min(W - 24, MX + 150);
    scheibe(c, '0', mx, 14, 6);                       // Mond
    scheibe(c, 'X', mx + 3, 12, 5);
  } else {
    himmel(c, [['3', 2], ['1', 1.4], ['o', 1.2], ['y', 0.8]], HORIZONT);
    const sx = Math.max(24, MX - 150);
    scheibe(c, 'w', sx, HORIZONT - 2, 9);             // Sonne geht hinter dem Wald unter
    scheibe(c, 'Z', sx, HORIZONT - 2, 6);
  }
  dorfBoden(c);
  const baeume = waldrand();
  for (const b of baeume) if (b.reihe === 0) baum(c, b.typ, b.v, 3, b.x, b.y);
  toene(c, 'rgba(60,70,110,0.35)', 'source-over');   // hintere Reihe verschwimmt im Dunst
  for (const b of baeume) if (b.reihe === 1) baum(c, b.typ, b.v, 3, b.x, b.y);
}

/* ------------------------------------------------------------------ die Szenen
   male(c, t): t = Sekunden seit Szenenbeginn, beliebig groß (es wird gewartet, bis jemand tippt).
   Jede Szene endet in einem Dauerzustand. ruhig: Zeitpunkt für „Bewegung reduzieren“. */

const SZENEN = [
  /* 1 · Winterabend */
  {
    text: 'intro.1', ruhig: 5,
    male(c, t) {
      const tor = TOR(), bank = BANK(), stapel = STAPEL();
      dorf(c, t, 'abend');
      palisade(c, false);
      const licht = [feuerkorb(c, t)];
      const dinge = dorfDinge(c);
      const setze = (bau, x, y) => dinge.push({ y, male: () => figur(c, bau, x, y) });
      setze({ typ: 'wache', richtung: 3 }, tor.x + 9, PALISADE_Y + 4);
      /* Zwei plaudern vor der Bank */
      setze({ aussehen: 5, richtung: 2, pose: 'plaudert', bild: Math.floor(t * 2.5) % 5 === 4 ? 2 : Math.floor(t * 2) % 3 === 2 ? 1 : 0 }, bank.x + 4, bank.y + 38);
      setze({ aussehen: 6, richtung: 1, pose: Math.floor(t * 0.7) % 3 === 1 ? 'plaudert' : 'steht', bild: Math.floor(t * 2.2) % 3 }, bank.x + 20, bank.y + 38);
      /* Einer bringt Holz vom Tor zum Stapel und bleibt dort */
      const mann = weg(t, 0.2, 4.2, { x: tor.x + 9, y: PALISADE_Y + 10 }, { x: stapel.x - 6, y: stapel.y + 1 });
      setze({ aussehen: 1, richtung: mann.laeuft ? 2 : 1, pose: mann.laeuft ? 'geht' : 'steht', bild: schritt(t, 2, 5), last: mann.laeuft ? 'holz' : null }, mann.x, mann.y);
      /* Eine Frau geht über die Dorfstraße heim (zum Haus rechts) */
      const frau = weg(t, 0.3, 0.3 + (MX + 150) / 22, { x: -12, y: STRASSE_Y + 8 }, { x: MX + 138, y: STRASSE_Y + 8 });
      if (frau.laeuft || t < 0.3) setze({ aussehen: 3, richtung: 2, pose: 'geht', bild: schritt(t, 1, 5) }, frau.x, frau.y);
      /* Ein Kind läuft innen an der Palisade entlang (hinter den Häusern, kommt in Abständen wieder) */
      const runde = 16, p = ((t + 4) % runde) / runde;
      if (p < 0.6) setze({ aussehen: 4, richtung: 1, pose: 'geht', bild: schritt(t, 4, 8) }, W + 10 - p / 0.6 * (W + 20), PALISADE_Y + 6);
      sortiert(dinge);
      toene(c, '#d9a27e');
      lichter(c, licht.map(l => l && ({ ...l, a: 0.6 })));
    }
  },
  /* 2 · Lichter im Wald */
  {
    text: 'intro.2', ruhig: 4.8,
    male(c, t) {
      const tor = TOR(), bank = BANK();
      dorf(c, t, 'nacht');
      palisade(c, false);
      const licht = [feuerkorb(c, t)];
      const dinge = dorfDinge(c);
      const setze = (bau, x, y) => dinge.push({ y, male: () => figur(c, bau, x, y) });
      /* Die Wache schaut zum Wald, dreht sich nach einer Weile um und läuft ins Dorf (danach ist sie fort) */
      const flieht = t > 5;
      const w = weg(t, 5, 7.2, { x: tor.x + 9, y: PALISADE_Y + 4 }, { x: tor.x + 9, y: DH + 40 });
      if (w.y < DH + 36) setze({ typ: 'wache', richtung: flieht ? 0 : 3, pose: w.laeuft ? 'geht' : 'steht', bild: schritt(t, 0, 9) }, w.x, w.y);
      setze({ aussehen: 5, richtung: 3 }, bank.x + 4, bank.y + 38);
      setze({ aussehen: 6, richtung: t > 6 ? 0 : 3 }, bank.x + 18, bank.y + 40);
      sortiert(dinge);
      toene(c, '#3a4778');
      /* Fackeln zwischen den Bäumen: erst eine, dann immer mehr über die ganze Breite; sie kommen ein Stück näher und warten */
      const max = Math.round(W / 10);
      const zahl = Math.min(max, Math.floor(1 + Math.max(0, t - 0.8) ** 1.7 * 2.4));
      const daecher = haeuser().map(h => ({ l: h.x - 6, r: h.x + 102, o: h.y - 20 }));
      for (let i = 0; i < zahl; i++) {
        /* die ersten stehen nahe der Mitte, spätere verteilen sich nach außen; hinter einem Dach sieht man sie nicht */
        const seite = zufall(i, 81) - 0.5;
        const x = MX + seite * (i < 3 ? 80 : W - 12) + Math.sin(t * 1.5 + i) * 1.5;
        const y = HORIZONT + zufall(i, 82) * 12 + Math.min(4, Math.max(0, t - 1 - i * 0.15) * 1.2);
        if (daecher.some(d => x > d.l && x < d.r && y + 7 > d.o)) continue;
        const l = fackel(c, x, y, t, i);
        licht.push({ ...l, r: 8 });
      }
      lichter(c, licht);
    }
  },
  /* 3 · Überfall */
  {
    text: 'intro.3', ruhig: 6,
    male(c, t) {
      const beben = t < 0.7 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
      const tor = TOR();
      c.save();
      c.translate(beben, 0);
      dorf(c, t, 'brand');
      palisade(c, true);
      const liste = haeuser();
      const wachsen = Math.min(1, 0.4 + t / 2.5);
      const licht = [];
      const dinge = dorfDinge(c);
      /* Angreifer kommen durchs Tor: einige bleiben zwischen den Häusern, andere gehen vor die Häuser */
      const angreifer = [
        { b: { x: -2, y: 130 }, t0: 0.3, t1: 2.6, typ: 'speertraeger' },
        { b: { x: 58, y: 112 }, t0: 0.8, t1: 3.0, typ: 'volk' },
        { b: { x: 26, y: 146 }, t0: 1.4, t1: 3.8, typ: 'volk' },
        { b: { x: 88, y: 138 }, t0: 2.0, t1: 4.6, typ: 'speertraeger' },
        { b: { x: -172, y: 196 }, t0: 2.4, t1: 6.4, typ: 'volk' },
        { b: { x: 178, y: 198 }, t0: 3.0, t1: 7.0, typ: 'volk' },
        { b: { x: -246, y: 194 }, t0: 3.6, t1: 8.2, typ: 'speertraeger' },
        { b: { x: 250, y: 196 }, t0: 4.2, t1: 8.8, typ: 'speertraeger' }
      ];
      angreifer.forEach((a, i) => {
        if (t < a.t0) return;
        const ziel = { x: MX + a.b.x, y: a.b.y };
        const p = weg(t, a.t0, a.t1, { x: tor.x + 9, y: PALISADE_Y - 2 }, ziel);
        const richtung = !p.laeuft ? (a.b.x < 0 ? 1 : 2) : Math.abs(a.b.x) < 14 ? 0 : a.b.x < 0 ? 1 : 2;
        dinge.push({ y: p.y, male: () => {
          schattenriss(c, { typ: a.typ, richtung, pose: p.laeuft ? 'geht' : 'steht', bild: schritt(t, i, 8) }, p.x, p.y);
          if (a.typ === 'volk') licht.push(fackel(c, p.x + (richtung === 1 ? -5 : 5), p.y - 19, t, i + 30));
        } });
      });
      /* Dorfbewohner fliehen über die Straße nach rechts aus dem Bild */
      const leute = [
        { a: -150, t0: 0.1, aussehen: 2 },
        { a: -200, t0: 0.5, aussehen: 4 },
        { a: -40, t0: 0, aussehen: 7 },
        { a: -260, t0: 1.6, aussehen: 1 },
        { a: -330, t0: 2.2, aussehen: 0 }
      ];
      leute.forEach((l, i) => {
        const a = { x: MX + l.a, y: STRASSE_Y + 6 + (i % 3) * 2 };
        const b = { x: W + 16, y: a.y + 3 };
        const p = weg(t, l.t0, l.t0 + (b.x - a.x) / 44, a, b);
        if (p.laeuft || t < l.t0) dinge.push({ y: p.y, male: () => figur(c, { aussehen: l.aussehen, richtung: 2, pose: 'geht', bild: schritt(t, i, 10), buendel: i === 1 }, p.x, p.y) });
      });
      sortiert(dinge);
      liste.forEach((h, i) => rauch(c, h.x + 50, h.y + 10, t + i * 2.3, 90 + i, 120, 18, true));
      toene(c, '#45406e');
      /* Dachbrand: wächst in den ersten Sekunden, dann brennt es weiter */
      liste.forEach((h, i) => {
        brand(c, h.x + 10, h.y + 46, 78, 54, t, 100 + i * 13, wachsen);
        funken(c, h.x + 12, h.y + 10, 74, t, 140 + i * 10, Math.round(18 * wachsen));
        licht.push({ x: h.x + 48, y: h.y + 30, r: 44 * wachsen, a: 0.7, s: 0.95 + 0.06 * Math.sin(t * 9 + i * 2) });
      });
      toene(c, `rgba(120,44,12,${0.16 + 0.04 * Math.sin(t * 11)})`, 'screen');
      lichter(c, licht);
      c.restore();
    }
  },
  /* 4 · Flucht durch den Regen */
  {
    text: 'intro.4', ruhig: 3,
    male(c, t) {
      const blick = t * 11;                                   // die Kamera wandert mit den Leuten nach rechts
      himmel(c, [['X', 1], ['#262f4e', 1]], 30);
      boden(c, 'wald', 26, 'J', [['j', 0.06], ['9', 0.05], ['D', 0.03]], (bc, y0) => {
        bc.fillStyle = F('9'); bc.fillRect(0, 122 - y0, W, 22);
        bc.fillStyle = F('D');
        for (let i = 0; i < W * 1.2; i++) bc.fillRect(Math.floor(zufall(i, 201) * W), 122 - y0 + Math.floor(zufall(i, 202) * 22), 2, 1);
        bc.fillStyle = F('C');
        for (let i = 0; i < W / 22; i++) bc.fillRect(Math.floor(zufall(i, 203) * W), 126 - y0 + Math.floor(zufall(i, 204) * 14), 6 + Math.floor(zufall(i, 205) * 6), 1);
      });
      /* Bäume in Reihen: hinten langsam, vorn schneller (Tiefe) */
      const reihe = (yFuss, abstand, tempo, saat, schleier) => {
        const breite = W + 100;
        const n = Math.ceil(breite / abstand);
        for (let i = 0; i < n; i++) {
          const x = ((i * abstand + zufall(i, saat) * 10 - blick * tempo) % breite + breite) % breite - 50;
          baum(c, zufall(i, saat + 1) < 0.5 ? 'pinie' : 'eiche', i % 2, 3, x, yFuss + zufall(i, saat + 2) * 10);
        }
        if (schleier) toene(c, schleier, 'source-over');
      };
      reihe(62, 26, 0.5, 210, 'rgba(70,84,126,0.4)');
      reihe(94, 30, 0.8, 220, 'rgba(70,84,126,0.22)');
      reihe(118, 34, 1, 230, null);
      /* Sechs Überlebende mit Bündeln, gesenkte Köpfe; sie gehen im Bild mit, die Kamera folgt ihnen */
      for (let i = 0; i < 6; i++) {
        const x = MX - 78 + i * 31 + Math.sin(i * 2.3) * 4 + Math.sin(t * 0.6 + i * 1.3) * 3;
        const y = 136 + (i % 2) * 5;
        figur(c, { aussehen: i, richtung: 2, pose: 'geht', bild: schritt(t, i, 4), buendel: i !== 2, gesenkt: true, last: i === 2 ? 'weizen' : null }, x, y);
      }
      reihe(222, 46, 1.6, 240, null);
      toene(c, '#6474ab');
      regen(c, t);
    }
  },
  /* 5 · Frühlingsmorgen am Fluss */
  {
    text: 'intro.5', ruhig: 8,
    male(c, t) {
      const HZ = 54;
      himmel(c, [['X', 0.8], ['3', 1.1], ['1', 1.2], ['o', 1], ['y', 0.7]], HZ);
      const sonne = HZ + 8 - Math.min(18, t * 2.4);
      scheibe(c, 'w', MX + 46, sonne, 13);
      scheibe(c, 'Z', MX + 46, sonne, 9);
      /* Hügel */
      for (let x = 0; x < W; x++) {
        const fern = Math.round(HZ - 10 + Math.sin(x / 23) * 4 + Math.sin(x / 9 + 1) * 1.5);
        px(c, 'O', x, fern, 1, HZ - fern + 2);
        const nah = Math.round(HZ - 2 + Math.sin(x / 31 + 2) * 3);
        px(c, 'G', x, nah, 1, HZ - nah + 6);
      }
      /* Wiese, dahinter der breite Fluss quer durchs Bild, vorn der Pfad, auf dem die Sechs kommen */
      boden(c, 'fluss', HZ + 2, 'g', [['h', 0.05], ['G', 0.05], ['1', 0.006], ['2', 0.006], ['W', 0.004], ['y', 0.004]], (bc, y0) => {
        bc.fillStyle = F('e');                                                    // fernes Ufer
        for (let x = 0; x < W; x++) bc.fillRect(x, 84 - y0 + Math.round(Math.sin(x / 40) * 1.5), 1, 3);
        bc.fillStyle = F('C'); bc.fillRect(0, 87 - y0, W, 26);                     // Wasser
        bc.fillStyle = F('c'); bc.fillRect(0, 90 - y0, W, 20);
        bc.fillStyle = F('e');                                                    // nahes Ufer
        for (let x = 0; x < W; x++) bc.fillRect(x, 112 - y0 + Math.round(Math.sin(x / 33 + 1) * 1.5), 1, 3);
        bc.fillStyle = F('e');                                                    // Pfad zum Boten
        for (let x = 0; x < MX + 112; x++) bc.fillRect(x, 136 - y0 + Math.round(Math.sin(x / 26) * 3), 1, 7);
      });
      /* Glitzern auf dem Wasser */
      for (let i = 0, n = Math.round(W / 8); i < n; i++) {
        const x = ((zufall(i, 301) * W + t * 9) % W);
        const an = Math.sin(t * 3 + i * 1.7) > 0.2;
        if (an) px(c, i % 3 ? 'l' : 'W', x, 92 + Math.floor(zufall(i, 302) * 17), 2 + (i % 2), 1);
      }
      /* Bäume und Büsche am fernen Ufer (klein, weit weg) */
      for (let i = 0, x = 6 + Math.floor(zufall(0, 310) * 20); x < W + 10; i++, x += 26 + Math.floor(zufall(i, 311) * 64)) {
        if (Math.abs(x - MX - 46) < 22) continue;                                // die Sonne frei lassen
        const art = zufall(i, 312);
        if (art < 0.45) baum(c, 'baeumchen', i % 2, 0, x, 85);
        else baum(c, 'strauch', Math.floor(art * 7) % 3, 0, x, 86);
      }
      /* Der Bote mit Feldzeichen */
      const fx = MX + 132, fy = 140;
      px(c, 'B', fx, fy - 40, 1, 40);
      px(c, 'a', fx - 6, fy - 40, 13, 1);
      for (let s = 0; s < 12; s++) {
        const welle = Math.round(Math.sin(t * 3 - s * 0.6) * 1);
        px(c, s < 1 || s > 10 ? 'M' : 'm', fx - 6 + s, fy - 39 + welle, 1, 13);
        if (s > 1 && s < 10 && s % 3 === 0) px(c, 'a', fx - 6 + s, fy - 34 + welle, 1, 2);
      }
      figur(c, { typ: 'wache', richtung: 1 }, MX + 118, 142);
      /* Die Sechs kommen von links und bleiben vor dem Boten stehen */
      for (let i = 0; i < 6; i++) {
        const ziel = { x: MX - 40 + i * 24, y: 138 + (i % 2) * 6 };
        const p = weg(t, 0, 4.6 + i * 0.2, { x: -150 + i * 24, y: ziel.y }, ziel);
        figur(c, { aussehen: i, richtung: 2, pose: p.laeuft ? 'geht' : 'steht', bild: schritt(t, i, 5), buendel: i !== 2, last: i === 2 ? 'weizen' : null }, p.x, p.y);
      }
      /* Bäume vorn an den Seiten (vor den Leuten) */
      baum(c, 'pinie', 0, 0, Math.min(W - 18, MX + 176), 150);
      baum(c, 'baeumchen', 0, 0, Math.max(16, MX - 176), 152);
      if (W > 380) baum(c, 'eiche', 1, 0, MX - 236, 170);
      toene(c, `rgba(255,214,170,${Math.max(0, 0.7 - t * 0.08)})`);
      toene(c, '#ffeedd');
    }
  },
  /* 6 · Der Brief des Senats: eine Rolle auf dem Tisch, sie rollt sich zur Seite auf; daneben eine Kerze */
  {
    text: 'intro.6', ruhig: 3,
    male(c, t) {
      /* Tischplatte aus Brettern über die ganze Breite */
      flaeche(c, 'k');
      for (let y = -RAND, r = 0; y < DH + RAND; y += 15, r++) {
        px(c, 'B', 0, y + 1, W, 13);
        c.fillStyle = F('E');
        for (let i = 0; i < W / 9; i++) c.fillRect(Math.floor(zufall(i, 500 + r) * W), y + 2 + Math.floor(zufall(i, 520 + r) * 11), 3 + Math.floor(zufall(i, 540 + r) * 9), 1);
        for (let s = Math.floor(zufall(r, 560) * 90); s < W; s += 90 + Math.floor(zufall(s, 561 + r) * 60)) px(c, 'k', s, y + 1, 1, 13);   // Stöße
      }
      toene(c, '#5c4a56');
      const offen = Math.min(1, t / 1.3);
      const bVoll = Math.min(W - 92, 312), h = 84;
      const b = Math.max(8, Math.round(bVoll * (1 - (1 - offen) ** 3)));
      const x = Math.round((W - b) / 2), y = 32;          // unter „Überspringen“, über dem Textfeld
      /* Kerze links neben der Rolle */
      const licht = [];
      const kx = Math.round((W - bVoll) / 2) - 26;
      if (kx > 8) {
        px(c, 'k', kx - 5, y + 82, 14, 4);
        px(c, 'a', kx - 4, y + 83, 12, 2);
        px(c, '2', kx, y + 62, 4, 21);
        px(c, 'W', kx + 1, y + 62, 1, 20);
        const fl = Math.floor(t * 8) % 3;
        px(c, 'k', kx + 2, y + 60, 1, 2);
        px(c, 'o', kx + 1, y + 55 - (fl === 1 ? 1 : 0), 3, 4);
        px(c, 'Z', kx + 2, y + 56 - (fl === 0 ? 1 : 0), 1, 3);
        licht.push({ x: kx + 2, y: y + 58, r: 34, a: 0.75, s: 0.95 + 0.05 * Math.sin(t * 11) });
      }
      /* Papier */
      px(c, 'k', x, y - 1, b, h + 2);
      px(c, 'p', x, y, b, h);
      px(c, 'P', x, y, b, 3); px(c, 'P', x, y + h - 3, b, 3);
      for (let i = 0; i < b * 0.6; i++) px(c, zufall(i, 401) < 0.5 ? 'P' : 't', x + zufall(i, 402) * b, y + 3 + zufall(i, 403) * (h - 6));
      /* Schriftzeilen (nur angedeutet, der Text steht im Feld darunter); sie erscheinen, wo das Papier schon offen ist */
      const links = Math.round((W - bVoll) / 2) + 18, rechts = Math.round((W + bVoll) / 2) - 18;
      c.fillStyle = F('D');
      const zeilen = 7;
      for (let z = 0; z < zeilen; z++) {
        const grund = y + 16 + z * 9;
        const ende = rechts - (z === zeilen - 1 ? 110 : z === zeilen - 2 ? 36 : zufall(z, 404) * 20);   // Platz für Unterschrift und Siegel
        let xx = links, w = 0;
        while (xx < ende) {
          const wort = 5 + Math.floor(zufall(w + z * 31, 405) * 13);
          for (let i = 0; i < wort && xx + i < ende; i++) {
            const k = xx + i;
            if (k < x + 6 || k > x + b - 6) continue;
            c.fillRect(k, grund + Math.round(Math.sin(k * 1.3 + z) * 0.7), 1, 1);           // Schriftzug
            if (zufall(k, 406 + z) < 0.16) c.fillRect(k, grund - 2, 1, 2);                   // Oberlängen
            if (zufall(k, 407 + z) < 0.06) c.fillRect(k, grund + 1, 1, 2);                   // Unterlängen
          }
          xx += wort + 3; w++;
        }
      }
      if (offen >= 1) {
        /* Unterschrift und Siegel */
        for (let k = 0; k < 28; k++) c.fillRect(rechts - 74 + k, y + h - 16 + Math.round(Math.sin(k * 0.8) * 1.5), 1, 1);
        c.fillRect(rechts - 76, y + h - 12, 30, 1);
        const sx = rechts - 14, sy = y + h - 16;
        scheibe(c, 'M', sx, sy, 9);
        scheibe(c, 'm', sx, sy, 7);
        px(c, 'R', sx - 3, sy - 1, 7, 2); px(c, 'R', sx - 1, sy - 4, 2, 8);
        px(c, 'a', sx - 2, sy - 1, 5, 1); px(c, 'a', sx, sy - 3, 1, 5);
      }
      /* Rollen links und rechts */
      for (const rx of [x - 5, x + b - 3]) {
        px(c, 'k', rx, y - 6, 8, h + 12);
        px(c, 'b', rx + 1, y - 5, 6, h + 10);
        px(c, 'H', rx + 2, y - 5, 1, h + 10);
        px(c, 'B', rx + 6, y - 5, 1, h + 10);
        px(c, 'n', rx + 1, y - 9, 6, 3); px(c, 'n', rx + 1, y + h + 6, 6, 3);
      }
      lichter(c, licht);
    }
  }
];

/* ------------------------------------------------------------------ Ablauf und Bedienung */

let laeuft = false;

export function introLaeuft() { return laeuft; }

/** Spielt die Vorgeschichte; die Spielzeit steht so lange still. danach() läuft nach dem Ende (auch nach Überspringen). */
export function spieleVorgeschichte(danach) {
  if (laeuft) return;
  const pauseVorher = ui.pause;
  setzeUi({ pause: true, menue: null, auswahl: null });
  zeigeIntro({
    beiEnde() {
      setzeUi({ pause: pauseVorher });
      bus.melde('speichern');
      danach?.();
    }
  });
}

export function zeigeIntro({ beiEnde } = {}) {
  if (laeuft) return;
  laeuft = true;
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wurzel = document.createElement('div');
  wurzel.className = 'intro';
  wurzel.setAttribute('role', 'dialog');
  wurzel.setAttribute('aria-modal', 'true');
  wurzel.setAttribute('aria-label', text('intro.titel'));
  const tippText = text('intro.tipp');
  wurzel.innerHTML = `
    <canvas class="intro-bild" aria-hidden="true"></canvas>
    <button type="button" class="intro-ueberspringen">${text('intro.ueberspringen')}</button>
    <div class="intro-text">
      <p class="intro-zeile" aria-hidden="true"><span class="intro-mass"></span><span class="intro-sicht"></span></p>
      <p class="intro-vorlesen" aria-live="polite"></p>
      <span class="intro-tipp" aria-hidden="true" hidden>▸ ${tippText && tippText !== 'intro.tipp' ? tippText : 'Tippen'}</span>
    </div>
    <div class="intro-ende" hidden><p class="intro-name">${text('intro.spiel')}</p><p class="intro-unterzeile">${text('intro.unterzeile')}</p></div>`;
  document.body.appendChild(wurzel);
  const leinwandEl = wurzel.querySelector('canvas');
  const c = leinwandEl.getContext('2d');
  const mass = wurzel.querySelector('.intro-mass');
  const sicht = wurzel.querySelector('.intro-sicht');
  const vorlesen = wurzel.querySelector('.intro-vorlesen');
  const tipp = wurzel.querySelector('.intro-tipp');
  const textEl = wurzel.querySelector('.intro-text');

  /* Leinwand: ganzzahlige Vergrößerung, die den Bildschirm deckt (Mitte bleibt Mitte; was übersteht, ist höchstens
     ein Bruchteil eines Pixels). Im Hochformat steht das Bild oben, darunter bleibt es dunkel. */
  function passeAn() {
    const dpr = window.devicePixelRatio || 1;
    const gb = Math.round(innerWidth * dpr), gh = Math.round(innerHeight * dpr);
    let s = Math.max(1, Math.round(gh / DH));
    let b = Math.ceil(gb / s), h = Math.ceil(gh / s);
    const hoch = b < Math.ceil(h * 4 / 3);
    if (hoch) {
      /* zu schmal (Hochformat): nach der Breite richten, Höhe begrenzen, Bild oben */
      s = Math.max(1, Math.floor(gb / 267));
      b = Math.max(200, Math.ceil(gb / s));
      h = Math.min(Math.ceil(gh / s), DH + 20);
    } else if (b > Math.floor(h * 22 / 9)) {
      b = Math.floor(h * 22 / 9);                    // sehr breit: seitlich dunkel lassen
    }
    if (b !== W || h !== VH) {
      W = b; VH = h; MX = Math.round(W / 2);
      OY = Math.floor((VH - DH) / 2);
      boeden.clear();
    }
    if (leinwandEl.width !== W || leinwandEl.height !== VH) { leinwandEl.width = W; leinwandEl.height = VH; }
    leinwandEl.style.width = W * s / dpr + 'px';
    leinwandEl.style.height = VH * s / dpr + 'px';
    leinwandEl.style.left = Math.round((gb - W * s) / 2) / dpr + 'px';
    leinwandEl.style.top = (hoch ? 0 : Math.round((gh - VH * s) / 2) / dpr) + 'px';
    wurzel.classList.toggle('hoch', hoch);
  }
  passeAn();
  addEventListener('resize', passeAn);

  let nr = 0, start = performance.now(), wechselAb = null, fertig = false, ende = null;
  let gezeigt = -1, ganz = false;      // ganz: Text wurde per Tippen ganz gezeigt

  /* Zum Prüfen: ?pruef&intro&introSzene=3&introZeit=2.5 zeigt Szene 3 eingefroren nach 2,5 Sekunden */
  const adresse = new URLSearchParams(location.search);
  const festeZeit = adresse.has('introZeit') ? Number(adresse.get('introZeit')) : null;
  if (adresse.has('introSzene')) nr = Math.max(0, Math.min(SZENEN.length - 1, Number(adresse.get('introSzene')) - 1));

  function szenenText(i) { return text(SZENEN[i].text); }
  function setzeText(i) {
    const voll = szenenText(i);
    vorlesen.textContent = voll;
    mass.textContent = voll;                         // hält das Feld von Anfang an so groß wie der fertige Text
    sicht.textContent = '';
    textEl.classList.toggle('brief', i === SZENEN.length - 1);
    gezeigt = i;
  }
  function szenenZeit() { return festeZeit ?? (performance.now() - start) / 1000; }
  function textFertig() { return ruhig || ganz || ende || Math.floor(szenenZeit() * ZEICHEN_JE_SEKUNDE) >= szenenText(nr).length; }

  function weiter() {
    if (ende || wechselAb !== null) return;
    if (nr >= SZENEN.length - 1) { schliesse(false); return; }
    wechselAb = performance.now();
  }

  function tippen(e) {
    if (e.target?.closest?.('.intro-ueberspringen')) return;
    if (e.button > 0) return;
    if (ende) { schliesse(true); return; }
    if (wechselAb !== null) return;
    if (!textFertig()) { ganz = true; return; }
    weiter();
  }
  wurzel.addEventListener('pointerup', tippen);
  wurzel.querySelector('.intro-ueberspringen').addEventListener('click', () => schliesse(true));
  function taste(e) {
    if (e.key === 'Escape') { e.preventDefault(); schliesse(true); }
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      if (e.target?.closest?.('.intro-ueberspringen')) return;          // Enter auf dem Knopf überspringt
      e.preventDefault();
      if (!e.repeat) tippen({ target: wurzel });
    }
  }
  addEventListener('keydown', taste);

  /* Ende: Titel über dem echten Dorf, dann weg */
  function schliesse(sofort) {
    if (fertig) { if (sofort) aufraeumen(); return; }
    fertig = true;
    if (sofort) { aufraeumen(); return; }
    ende = performance.now();
    wurzel.classList.add('endet');
    wurzel.querySelector('.intro-ende').hidden = false;
    setTimeout(() => wurzel.classList.add('titel'), 30);
    setTimeout(aufraeumen, ruhig ? 2600 : 4200);
  }
  let weg_ = false;
  function aufraeumen() {
    if (weg_) return;
    weg_ = true;
    laeuft = false;
    removeEventListener('resize', passeAn);
    removeEventListener('keydown', taste);
    wurzel.remove();
    beiEnde?.();
  }

  function bild(jetzt) {
    if (weg_) return;
    let t = festeZeit ?? (jetzt - start) / 1000;
    if (gezeigt !== nr) setzeText(nr);

    /* Szenenwechsel (nur nach Tippen): abblenden, umschalten, aufblenden */
    let dunkel = 0;
    if (wechselAb !== null) {
      const w = (jetzt - wechselAb) / 1000;
      dunkel = Math.min(1, w / BLENDE);
      if (w >= BLENDE) { nr++; start = jetzt; wechselAb = null; ganz = false; t = festeZeit ?? 0; setzeText(nr); }
    } else if (t < BLENDE && !ruhig && festeZeit === null) dunkel = 1 - t / BLENDE;

    const sz = SZENEN[nr];
    c.setTransform(1, 0, 0, 1, 0, OY);
    c.imageSmoothingEnabled = false;
    try { sz.male(c, ruhig ? sz.ruhig : t); } catch (f) { console.error('Vorgeschichte, Szene ' + (nr + 1), f); }
    c.setTransform(1, 0, 0, 1, 0, 0);
    abblenden(c, ruhig ? 0 : dunkel);

    /* Text tippt sich ein */
    if (wechselAb === null) {
      const voll = szenenText(nr);
      const n = textFertig() ? voll.length : Math.min(voll.length, Math.floor(t * ZEICHEN_JE_SEKUNDE));
      const sichtbar = voll.slice(0, n);
      if (sicht.textContent !== sichtbar) sicht.textContent = sichtbar;
      const zeigen = n >= voll.length && !ende;
      if (tipp.hidden === zeigen) tipp.hidden = !zeigen;
    } else if (!tipp.hidden) tipp.hidden = true;
    requestAnimationFrame(bild);
  }
  requestAnimationFrame(bild);
}
