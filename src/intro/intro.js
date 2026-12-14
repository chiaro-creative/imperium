/* Vorgeschichte beim ersten Start: sechs kurze Pixel-Szenen mit Text, danach Titel und Übergang ins Dorf.

   1  Winterabend im Grenzdorf Vicus Albus          4  Flucht durch den Regen (sechs Überlebende)
   2  Fackeln tauchen im Wald auf                   5  Frühlingsmorgen am Fluss, ein Bote aus Rom wartet
   3  Überfall, das Dorf brennt                     6  Der Brief des Senats
   Danach: Titel „IMPERIUM“ über dem echten Dorf, dann die Begrüßung.

   Die Szenen werden auf eine kleine Leinwand (224 × 252 Pixel) gemalt und ganzzahlig vergrößert, damit die
   Pixel scharf bleiben. Gebäude und Figuren kommen aus denselben Zeichnungen wie im Spiel.
   Tippen: Text sofort ganz zeigen, sonst nächste Szene. „Überspringen“ beendet sofort.
   Bei „Bewegung reduzieren“ (Systemeinstellung) stehen die Bilder still und der Text erscheint ganz.

   zeigeIntro({ beiEnde })  startet die Vorgeschichte (ein zweiter Aufruf, während sie läuft, wird ignoriert). */

import { PAL } from '../grafik/palette.js';
import { leinwand, silhouette } from '../grafik/pixel.js';
import { holeSprite } from '../grafik/sprites/register.js';
import { naturSprite } from '../grafik/welt/natur-sprites.js';
import { zeichneFigurBau } from '../grafik/figuren.js';
import { text } from '../texte.js';
import { bus } from '../kern/bus.js';
import { ui, setzeUi } from '../ui/uizustand.js';

const W = 224, H = 252;
const ZEICHEN_JE_SEKUNDE = 38;     // Schreibtempo des Textes
const NACH_TEXT = 2.4;             // so lange steht der fertige Text, bevor es von selbst weitergeht
const BLENDE = 0.45;               // Ab- und Aufblenden zwischen den Szenen (Sekunden)

/* ------------------------------------------------------------------ kleine Zeichenhilfen */

function zufall(i, k = 0) {
  let n = (Math.imul(i + 1, 374761393) + Math.imul(k + 7, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
const F = f => PAL[f] || f;
function px(c, f, x, y, b = 1, h = 1) { c.fillStyle = F(f); c.fillRect(Math.round(x), Math.round(y), b, h); }

/** Pixelgenaue gefüllte Scheibe (ohne Kantenglättung). */
function scheibe(c, f, x, y, r) {
  c.fillStyle = F(f);
  x = Math.round(x); y = Math.round(y); r = Math.max(0, Math.round(r));
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.6));
    c.fillRect(x - dx, y + dy, dx * 2 + 1, 1);
  }
}

/** Himmel aus waagerechten Bändern, an den Übergängen gerastert (keine weichen Verläufe). */
function himmel(c, baender, bis) {
  const summe = baender.reduce((s, b) => s + b[1], 0);
  let y = 0;
  baender.forEach(([f, anteil], i) => {
    const h = i === baender.length - 1 ? bis - y : Math.round(anteil / summe * bis);
    px(c, f, 0, y, W, h);
    y += h;
  });
  /* Übergänge: je vier Zeilen zu beiden Seiten der Grenze, nach außen immer dünner gestreut */
  y = 0;
  baender.forEach(([f, anteil], i) => {
    const h = i === baender.length - 1 ? bis - y : Math.round(anteil / summe * bis);
    const n = baender[i + 1];
    y += h;
    if (!n) return;
    for (const [dy, schritt, farbe] of [[-1, 2, n[0]], [-2, 3, n[0]], [-3, 5, n[0]], [-4, 8, n[0]], [0, 2, f], [1, 3, f], [2, 5, f], [3, 8, f]]) {
      c.fillStyle = F(farbe);
      for (let x = (y + dy) % schritt; x < W; x += schritt) c.fillRect(x, y + dy, 1, 1);
    }
  });
}

function sterne(c, t, n, bis) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(zufall(i, 11) * W), y = Math.floor(zufall(i, 12) * bis);
    const funkelt = Math.sin(t * (1 + zufall(i, 13) * 2) + i) > 0.6;
    px(c, funkelt ? 'W' : zufall(i, 14) < 0.5 ? '2' : 'l', x, y);
  }
}

/** Färbt das ganze Bild ein (multiply = Abend/Nacht/Morgen). */
function toene(c, farbe, art = 'multiply') {
  c.save();
  c.globalCompositeOperation = art;
  c.fillStyle = farbe;
  c.fillRect(0, 0, W, H);
  c.restore();
}

/** Warmes Licht in drei harten Stufen (wie die Lampen im Spiel). liste: [{ x, y, r, s (Flackern 0.85 … 1.1), a (Stärke) }] */
function lichter(c, liste) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const l of liste) {
    const a = l.a ?? 1;
    scheibe(c, `rgba(110,46,12,${0.32 * a})`, l.x, l.y, l.r * (l.s || 1));
    scheibe(c, `rgba(140,72,22,${0.3 * a})`, l.x, l.y, l.r * 0.64 * (l.s || 1));
    scheibe(c, `rgba(170,110,40,${0.3 * a})`, l.x, l.y, l.r * 0.36 * (l.s || 1));
  }
  c.restore();
}

/** Boden einer Szene: einmal gemalt und gemerkt. flecken: [[Farbe, Dichte]], extra(c) malt Wege usw. dazu. */
const boeden = new Map();
function boden(c, name, y0, grund, flecken, extra) {
  let b = boeden.get(name);
  if (!b) {
    const { leinwand: l, c: bc } = leinwand(W, H - y0);
    bc.fillStyle = F(grund);
    bc.fillRect(0, 0, W, H - y0);
    let i = 0;
    for (const [f, dichte] of flecken) {
      const n = Math.round(W * (H - y0) * dichte);
      bc.fillStyle = F(f);
      for (let k = 0; k < n; k++, i++) {
        bc.fillRect(Math.floor(zufall(i, 21) * W), Math.floor(zufall(i, 22) * (H - y0)), zufall(i, 23) < 0.35 ? 2 : 1, 1);
      }
    }
    if (extra) extra(bc, y0);
    b = l;
    boeden.set(name, b);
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
    px(c, p < 0.4 ? 'Z' : 'Q', x + zufall(i, saat + 2) * b + p * 34 + Math.sin(t * 3 + i) * 3, y - p * 120);
  }
  c.globalAlpha = 1;
}

function regen(c, t, n = 110) {
  c.fillStyle = 'rgba(143,199,216,0.42)';
  for (let i = 0; i < n; i++) {
    const tempo = 230 + zufall(i, 31) * 90;
    const y = (zufall(i, 32) * H + t * tempo) % (H + 8) - 8;
    const x = ((zufall(i, 33) * (W + 40) + y * 0.18 + t * 12) % (W + 40)) - 20;
    c.fillRect(Math.round(x), Math.round(y), 1, 4);
  }
}

/* Gerastertes Abblenden (4 × 4 Bayer-Muster): staerke 0 = nichts, 1 = ganz dunkel. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const muster = [];
function abblenden(c, staerke) {
  const stufe = Math.max(0, Math.min(16, Math.round(staerke * 16)));
  if (!stufe) return;
  if (stufe === 16) { px(c, '#120b0e', 0, 0, W, H); return; }
  if (!muster[stufe]) {
    const { leinwand: l, c: mc } = leinwand(4, 4);
    mc.fillStyle = '#120b0e';
    for (let i = 0; i < 16; i++) if (BAYER[i] < stufe) mc.fillRect(i % 4, i >> 2, 1, 1);
    muster[stufe] = c.createPattern(l, 'repeat');
  }
  c.fillStyle = muster[stufe];
  c.fillRect(0, 0, W, H);
}

/* Weg von a nach b in der Zeit von t0 bis t1 (danach steht man bei b). */
function weg(t, t0, t1, a, b) {
  const p = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
  return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, laeuft: p > 0 && p < 1 };
}
const schritt = (t, i, tempo = 6) => Math.floor(t * tempo + i * 1.7) % 4;

/* ------------------------------------------------------------------ das Dorf Vicus Albus (Szenen 1–3) */

const HORIZONT = 70;
const TOR = { x: 100, b: 18 };     // Lücke in der Palisade
const PALISADE_Y = 110;            // Fußlinie der Pfähle
const HAEUSER = [                  // linke obere Ecke der Grundfläche (ein Haus ist 3 × 3 Kacheln = 96 Pixel)
  { v: 'a1', x: 158, y: 112 },
  { v: 'a0', x: -32, y: 118 }
];
const STRASSE_Y = 222;             // Weg quer vor den Häusern

/** Bank und Holzstapel zwischen den Häusern. */
function dorfMitte(c) {
  bau(c, 'bank', 124, 176);
  for (let i = 0; i < 4; i++) {                         // Holzstapel am linken Haus
    px(c, 'k', 66 + i * 2, 206 - i * 3, 16 - i * 4, 4);
    px(c, 'b', 67 + i * 2, 207 - i * 3, 14 - i * 4, 2);
    px(c, 'H', 67 + i * 2, 207 - i * 3, 2, 2);
  }
}

/* Waldrand hinter dem Dorf: zwei Reihen, im Winter kahl. */
const WALDRAND = (() => {
  const l = [];
  for (let reihe = 0; reihe < 2; reihe++) {
    for (let x = -14 + reihe * 6, i = 0; x < W + 20; x += 10 + Math.floor(zufall(i, 40 + reihe) * 7), i++) {
      const pinie = zufall(i, 42 + reihe) < 0.45;
      l.push({ typ: pinie ? 'pinie' : 'eiche', v: i % 2, x, y: HORIZONT + 6 + reihe * 9 + Math.floor(zufall(i, 44 + reihe) * 5), reihe });
    }
  }
  return l.sort((a, b) => a.y - b.y);
})();

function dorfBoden(c) {
  boden(c, 'dorf', HORIZONT - 4, '9', [['D', 0.06], ['O', 0.05], ['z', 0.03], ['0', 0.012]], (bc, y0) => {
    /* Weg vom Tor nach unten und quer vor den Häusern */
    const weg = (x, y, b, h) => {
      bc.fillStyle = F('e'); bc.fillRect(x, y - y0, b, h);
      bc.fillStyle = F('d');
      for (let i = 0; i < b * h * 0.18; i++) bc.fillRect(x + Math.floor(zufall(i, 51 + x) * b), y - y0 + Math.floor(zufall(i, 52 + y) * h), 1, 1);
    };
    weg(TOR.x + 2, PALISADE_Y - 2, 14, STRASSE_Y - PALISADE_Y + 2);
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
  px(c, 'k', x + 1 + Math.round(schief * 0), y - h, 2, 1);
}

function palisade(c, kaputt) {
  px(c, 'B', 0, PALISADE_Y - 10, TOR.x, 2);
  px(c, 'B', TOR.x + TOR.b, PALISADE_Y - 10, W - TOR.x - TOR.b, 2);
  for (let x = -2, i = 0; x < W; x += 4, i++) {
    if (x > TOR.x - 4 && x < TOR.x + TOR.b) continue;
    if (kaputt && x > TOR.x - 24 && x < TOR.x + TOR.b + 18 && zufall(i, 61) < 0.5) continue;   // eingerissen
    const h = 17 + Math.floor(zufall(i, 62) * 3);
    pfahl(c, x, PALISADE_Y, h, kaputt && x > TOR.x - 30 && x < TOR.x + TOR.b + 24 ? (zufall(i, 63) < 0.5 ? -3 : 3) : 0);
  }
  /* Torpfosten */
  pfahl(c, TOR.x - 5, PALISADE_Y + 1, 24);
  pfahl(c, TOR.x + TOR.b + 1, PALISADE_Y + 1, 24);
}

/** Feuerkorb am Tor. Gibt sein Licht zurück. */
function feuerkorb(c, t, brennt = true) {
  const x = TOR.x + TOR.b + 10, y = PALISADE_Y + 10;
  px(c, 'k', x - 1, y - 6, 8, 1);
  px(c, 'E', x, y - 6, 6, 3);
  px(c, 'k', x + 2, y - 3, 2, 3);
  px(c, 'k', x, y, 6, 1);
  if (!brennt) return null;
  feuer(c, x, y - 6, 6, 9, t, 70, 0.8);
  return { x: x + 3, y: y - 8, r: 22, s: 0.94 + 0.08 * Math.sin(t * 13) };
}

/** Das ganze Dorf. stimmung: 'abend' | 'nacht' | 'brand'. figuren(c) malt Leute dazwischen (vor den hinteren Häusern). */
function dorf(c, t, stimmung, figuren) {
  const nacht = stimmung !== 'abend';
  if (nacht) {
    himmel(c, [['X', 3], ['#232c4a', 2], ['#2c3558', 1]], HORIZONT);
    sterne(c, t, 38, HORIZONT - 6);
    scheibe(c, '0', 186, 18, 6);                    // Mond
    scheibe(c, 'X', 189, 16, 5);
  } else {
    himmel(c, [['3', 2], ['1', 1.4], ['o', 1.2], ['y', 0.8]], HORIZONT);
    scheibe(c, 'w', 40, HORIZONT - 2, 9);            // Sonne geht hinter dem Wald unter
    scheibe(c, 'Z', 40, HORIZONT - 2, 6);
  }
  dorfBoden(c);
  for (const b of WALDRAND) if (b.reihe === 0) baum(c, b.typ, b.v, 3, b.x, b.y);
  toene(c, 'rgba(60,70,110,0.35)', 'source-over');   // hintere Reihe verschwimmt im Dunst
  for (const b of WALDRAND) if (b.reihe === 1) baum(c, b.typ, b.v, 3, b.x, b.y);
  return { nacht };
}

/* ------------------------------------------------------------------ die Szenen */

const SZENEN = [
  /* 1 · Winterabend */
  {
    text: 'intro.1', dauer: 7,
    male(c, t) {
      dorf(c, t, 'abend');
      palisade(c, false);
      const licht = [feuerkorb(c, t)];
      figur(c, { typ: 'wache', richtung: 3 }, TOR.x + 9, PALISADE_Y + 4);
      dorfMitte(c);
      for (const h of HAEUSER) haus(c, h.v, h.x, h.y);
      /* Zwei plaudern vor der Bank, einer bringt Holz zum Stapel, eine Frau geht heim */
      figur(c, { aussehen: 5, richtung: 2, pose: 'plaudert', bild: Math.floor(t * 2.5) % 5 === 4 ? 2 : Math.floor(t * 2) % 3 === 2 ? 1 : 0 }, 122, 214);
      figur(c, { aussehen: 6, richtung: 1 }, 138, 214);
      const mann = weg(t, 0.2, 4.6, { x: TOR.x + 9, y: 150 }, { x: 84, y: 214 });
      figur(c, { aussehen: 1, richtung: mann.laeuft ? 0 : 1, pose: mann.laeuft ? 'geht' : 'steht', bild: schritt(t, 2, 5), last: mann.laeuft ? 'holz' : null }, mann.x, mann.y);
      const frau = weg(t, 0.3, 7.5, { x: -10, y: STRASSE_Y + 10 }, { x: 236, y: STRASSE_Y + 10 });
      figur(c, { aussehen: 3, richtung: 2, pose: 'geht', bild: schritt(t, 1, 5) }, frau.x, frau.y);
      toene(c, '#d9a27e');
      lichter(c, licht.map(l => ({ ...l, a: 0.6 })));
    }
  },
  /* 2 · Lichter im Wald */
  {
    text: 'intro.2', dauer: 7,
    male(c, t) {
      dorf(c, t, 'nacht');
      palisade(c, false);
      const licht = [feuerkorb(c, t)];
      /* Die Wache schaut zum Wald, dreht sich am Ende um und läuft ins Dorf */
      const flieht = t > 5;
      const w = weg(t, 5, 7.5, { x: TOR.x + 9, y: PALISADE_Y + 4 }, { x: TOR.x + 9, y: 236 });
      dorfMitte(c);
      for (const h of HAEUSER) haus(c, h.v, h.x, h.y);
      figur(c, { typ: 'wache', richtung: flieht ? 0 : 3, pose: w.laeuft ? 'geht' : 'steht', bild: schritt(t, 0, 9) }, w.x, w.y);
      figur(c, { aussehen: 5, richtung: 3 }, 128, 214);
      figur(c, { aussehen: 6, richtung: 3 }, 140, 216);
      toene(c, '#3a4778');
      /* Fackeln zwischen den Bäumen: erst eine, dann immer mehr, sie kommen langsam näher */
      const zahl = Math.min(22, Math.floor(1 + Math.max(0, t - 0.8) ** 1.6 * 2.2));
      for (let i = 0; i < zahl; i++) {
        const x = 8 + zufall(i, 81) * (W - 16);
        const y = HORIZONT + 6 + zufall(i, 82) * 12 + Math.max(0, t - 1 - i * 0.2) * 1.4;
        licht.push(fackel(c, x + Math.sin(t * 1.5 + i) * 1.5, y, t, i));
      }
      lichter(c, licht);
    }
  },
  /* 3 · Überfall */
  {
    text: 'intro.3', dauer: 7.5,
    male(c, t) {
      const beben = t < 0.7 ? Math.round(Math.sin(t * 60) * 1.5) : 0;
      c.save();
      c.translate(beben, 0);
      dorf(c, t, 'brand');
      palisade(c, true);
      dorfMitte(c);
      for (const h of HAEUSER) haus(c, h.v, h.x, h.y);
      const wachsen = Math.min(1, 0.4 + t / 2.5);
      rauch(c, HAEUSER[1].x + 50, HAEUSER[1].y + 10, t, 90, 130, 18, true);
      rauch(c, HAEUSER[0].x + 56, HAEUSER[0].y + 14, t + 2.3, 91, 130, 18, true);
      /* Angreifer kommen durchs Tor, Dorfbewohner fliehen über den Weg nach rechts */
      const licht = [];
      const angreifer = [
        { b: { x: 62, y: 178 }, t0: 0.3, t1: 3.0, typ: 'speertraeger' },
        { b: { x: 140, y: 172 }, t0: 0.9, t1: 3.4, typ: 'volk' },
        { b: { x: 96, y: 200 }, t0: 1.6, t1: 4.2, typ: 'volk' },
        { b: { x: 150, y: 206 }, t0: 2.4, t1: 5.2, typ: 'speertraeger' },
        { b: { x: 76, y: 156 }, t0: 3.2, t1: 5.8, typ: 'volk' }
      ];
      angreifer.forEach((a, i) => {
        if (t < a.t0) return;
        const p = weg(t, a.t0, a.t1, { x: TOR.x + 9, y: PALISADE_Y - 2 }, a.b);
        const richtung = !p.laeuft ? (a.b.x < TOR.x ? 1 : 2) : Math.abs(a.b.x - TOR.x - 9) < 14 ? 0 : a.b.x < TOR.x ? 1 : 2;
        schattenriss(c, { typ: a.typ, richtung, pose: p.laeuft ? 'geht' : 'steht', bild: schritt(t, i, 8) }, p.x, p.y);
        if (a.typ === 'volk') licht.push(fackel(c, p.x + (richtung === 1 ? -5 : 5), p.y - 19, t, i + 30));
      });
      const leute = [
        { a: { x: 40, y: STRASSE_Y + 8 }, t0: 0.1, t1: 3.4, aussehen: 2 },
        { a: { x: 4, y: STRASSE_Y + 12 }, t0: 0.5, t1: 4.2, aussehen: 4 },
        { a: { x: 120, y: STRASSE_Y + 9 }, t0: 0, t1: 2.0, aussehen: 7 },
        { a: { x: -16, y: STRASSE_Y + 10 }, t0: 1.6, t1: 5.6, aussehen: 1 }
      ];
      leute.forEach((l, i) => {
        const p = weg(t, l.t0, l.t1, l.a, { x: 240, y: l.a.y + 4 });
        figur(c, { aussehen: l.aussehen, richtung: 2, pose: 'geht', bild: schritt(t, i, 10), buendel: i === 1 }, p.x, p.y);
      });
      toene(c, '#45406e');
      /* Dachbrand: wächst in den ersten Sekunden */
      HAEUSER.forEach((h, i) => {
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
    text: 'intro.4', dauer: 7.5,
    male(c, t) {
      const blick = t * 11;                                   // die Kamera wandert mit den Leuten nach rechts
      himmel(c, [['X', 1], ['#262f4e', 1]], 40);
      boden(c, 'wald', 36, 'J', [['j', 0.06], ['9', 0.05], ['D', 0.03]], (bc, y0) => {
        bc.fillStyle = F('9'); bc.fillRect(0, 168 - y0, W, 22);
        bc.fillStyle = F('D');
        for (let i = 0; i < 260; i++) bc.fillRect(Math.floor(zufall(i, 201) * W), 168 - y0 + Math.floor(zufall(i, 202) * 22), 2, 1);
        bc.fillStyle = F('C');
        for (let i = 0; i < 9; i++) bc.fillRect(Math.floor(zufall(i, 203) * W), 172 - y0 + Math.floor(zufall(i, 204) * 14), 6 + Math.floor(zufall(i, 205) * 6), 1);
      });
      /* Bäume in Reihen: hinten langsam, vorn schneller (Tiefe) */
      const reihe = (yFuss, abstand, tempo, saat, schleier) => {
        const breite = W + 80;
        for (let i = 0; i < 12; i++) {
          const x = ((i * abstand + zufall(i, saat) * 10 - blick * tempo) % breite + breite) % breite - 40;
          baum(c, zufall(i, saat + 1) < 0.5 ? 'pinie' : 'eiche', i % 2, 3, x, yFuss + zufall(i, saat + 2) * 10);
        }
        if (schleier) toene(c, schleier, 'source-over');
      };
      reihe(104, 26, 0.5, 210, 'rgba(70,84,126,0.4)');
      reihe(136, 30, 0.8, 220, 'rgba(70,84,126,0.22)');
      reihe(164, 34, 1, 230, null);
      /* Sechs Überlebende mit Bündeln, gesenkte Köpfe */
      for (let i = 0; i < 6; i++) {
        const x = 46 + i * 17 + t * 3 + Math.sin(i * 2.3) * 3;
        const y = 182 + (i % 2) * 5;
        figur(c, { aussehen: i, richtung: 2, pose: 'geht', bild: schritt(t, i, 4), buendel: i !== 2, gesenkt: true, last: i === 2 ? 'weizen' : null }, x, y);
      }
      reihe(262, 44, 1.6, 240, null);
      toene(c, '#6474ab');
      regen(c, t);
    }
  },
  /* 5 · Frühlingsmorgen am Fluss */
  {
    text: 'intro.5', dauer: 7.5,
    male(c, t) {
      const HZ = 84;
      himmel(c, [['X', 0.8], ['3', 1.1], ['1', 1.2], ['o', 1], ['y', 0.7]], HZ);
      const sonne = HZ + 8 - Math.min(16, t * 2.4);
      scheibe(c, 'w', 150, sonne, 13);
      scheibe(c, 'Z', 150, sonne, 9);
      /* Hügel */
      for (let x = 0; x < W; x++) {
        const fern = Math.round(HZ - 10 + Math.sin(x / 23) * 4 + Math.sin(x / 9 + 1) * 1.5);
        px(c, 'O', x, fern, 1, HZ - fern + 2);
        const nah = Math.round(HZ - 2 + Math.sin(x / 31 + 2) * 3);
        px(c, 'G', x, nah, 1, HZ - nah + 6);
      }
      boden(c, 'fluss', HZ + 2, 'g', [['h', 0.05], ['G', 0.05], ['1', 0.006], ['2', 0.006], ['W', 0.004], ['y', 0.004]], (bc, y0) => {
        bc.fillStyle = F('e');                                  // Pfad zum Boten
        for (let x = 0; x < 176; x++) bc.fillRect(x, 168 - y0 + Math.round(Math.sin(x / 26) * 3), 1, 7);
        bc.fillStyle = F('e'); bc.fillRect(0, 202 - y0, W, 2);  // Ufer
        bc.fillStyle = F('C'); bc.fillRect(0, 204 - y0, W, 20);
        bc.fillStyle = F('c'); bc.fillRect(0, 206 - y0, W, 14);
        bc.fillStyle = F('e'); bc.fillRect(0, 224 - y0, W, 2);
      });
      /* Glitzern auf dem Wasser */
      for (let i = 0; i < 26; i++) {
        const x = ((zufall(i, 301) * W + t * 9) % W);
        const an = Math.sin(t * 3 + i * 1.7) > 0.2;
        if (an) px(c, i % 3 ? 'l' : 'W', x, 207 + Math.floor(zufall(i, 302) * 12), 2 + (i % 2), 1);
      }
      baum(c, 'pinie', 0, 0, 206, 122);
      baum(c, 'baeumchen', 0, 0, 22, 140);
      baum(c, 'baeumchen', 1, 0, 196, 160);
      /* Der Bote mit Feldzeichen */
      const fx = 184, fy = 172;
      px(c, 'B', fx, fy - 40, 1, 40);
      px(c, 'a', fx - 6, fy - 40, 13, 1);
      for (let s = 0; s < 12; s++) {
        const welle = Math.round(Math.sin(t * 3 - s * 0.6) * 1);
        px(c, s < 1 || s > 10 ? 'M' : 'm', fx - 6 + s, fy - 39 + welle, 1, 13);
        if (s > 1 && s < 10 && s % 3 === 0) px(c, 'a', fx - 6 + s, fy - 34 + welle, 1, 2);
      }
      figur(c, { typ: 'wache', richtung: 1 }, 170, 174);
      /* Die Sechs kommen von links und bleiben stehen */
      for (let i = 0; i < 6; i++) {
        const ziel = { x: 64 + i * 16, y: 170 + (i % 2) * 6 };
        const p = weg(t, 0, 4.4 + i * 0.15, { x: -40 + i * 16, y: ziel.y }, ziel);
        figur(c, { aussehen: i, richtung: 2, pose: p.laeuft ? 'geht' : 'steht', bild: schritt(t, i, 5), buendel: i !== 2, last: i === 2 ? 'weizen' : null }, p.x, p.y);
      }
      toene(c, `rgba(255,214,170,${Math.max(0, 0.7 - t * 0.08)})`);
      toene(c, '#ffeedd');
    }
  },
  /* 6 · Der Brief des Senats */
  {
    text: 'intro.6', dauer: 8,
    male(c, t) {
      px(c, '#120b0e', 0, 0, W, H);
      const offen = Math.min(1, t / 1.3);
      const b = 168, hVoll = 176, h = Math.max(6, Math.round(hVoll * (1 - (1 - offen) ** 3)));
      const x = Math.round((W - b) / 2), y = Math.round((H - h) / 2);
      px(c, 'k', x - 1, y, b + 2, h);
      px(c, 'p', x, y, b, h);
      px(c, 'P', x, y, 3, h); px(c, 'P', x + b - 3, y, 3, h);
      for (let i = 0; i < 90; i++) px(c, zufall(i, 401) < 0.5 ? 'P' : 't', x + 3 + zufall(i, 402) * (b - 6), y + zufall(i, 403) * h);
      /* Schriftzeilen (nur angedeutet, der Text steht darunter) */
      const zeilen = Math.floor((h - 40) / 8);
      c.fillStyle = F('D');
      for (let z = 0; z < zeilen; z++) {
        const grund = y + 20 + z * 8;
        const ende = x + b - 18 - (z === zeilen - 1 ? 64 : zufall(z, 404) * 14);
        let xx = x + 18, w = 0;
        while (xx < ende) {
          const wort = 5 + Math.floor(zufall(w + z * 31, 405) * 13);
          for (let i = 0; i < wort && xx + i < ende; i++) {
            const k = xx + i;
            c.fillRect(k, grund + Math.round(Math.sin(k * 1.3 + z) * 0.7), 1, 1);           // Schriftzug
            if (zufall(k, 406 + z) < 0.16) c.fillRect(k, grund - 2, 1, 2);                   // Oberlängen
            if (zufall(k, 407 + z) < 0.06) c.fillRect(k, grund + 1, 1, 2);                   // Unterlängen
          }
          xx += wort + 3; w++;
        }
      }
      if (offen >= 1) c.fillRect(x + b - 70, y + h - 22, 26, 1);                              // Unterschrift
      for (let k = 0; k < 24; k++) c.fillRect(x + b - 70 + k, y + h - 25 + Math.round(Math.sin(k * 0.8) * 1.5), 1, 1);
      /* Rollen oben und unten */
      for (const ry of [y - 5, y + h - 2]) {
        px(c, 'k', x - 6, ry, b + 12, 8);
        px(c, 'b', x - 5, ry + 1, b + 10, 6);
        px(c, 'H', x - 5, ry + 2, b + 10, 1);
        px(c, 'B', x - 5, ry + 6, b + 10, 1);
        px(c, 'n', x - 8, ry + 1, 3, 6); px(c, 'n', x + b + 5, ry + 1, 3, 6);
      }
      if (offen >= 1) {
        /* Siegel */
        const sx = x + b - 34, sy = y + h - 20;
        scheibe(c, 'M', sx, sy, 9);
        scheibe(c, 'm', sx, sy, 7);
        px(c, 'R', sx - 3, sy - 1, 7, 2); px(c, 'R', sx - 1, sy - 4, 2, 8);
        px(c, 'a', sx - 2, sy - 1, 5, 1); px(c, 'a', sx, sy - 3, 1, 5);
      }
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
  wurzel.innerHTML = `
    <button type="button" class="intro-ueberspringen">${text('intro.ueberspringen')}</button>
    <div class="intro-buehne"><canvas width="${W}" height="${H}" aria-hidden="true"></canvas></div>
    <div class="intro-text"><p class="intro-zeile" aria-hidden="true"></p><p class="intro-vorlesen" aria-live="polite"></p><span class="intro-tipp" aria-hidden="true"></span></div>
    <div class="intro-ende" hidden><p class="intro-name">${text('intro.spiel')}</p><p class="intro-unterzeile">${text('intro.unterzeile')}</p></div>`;
  document.body.appendChild(wurzel);
  const leinwandEl = wurzel.querySelector('canvas');
  const c = leinwandEl.getContext('2d');
  c.imageSmoothingEnabled = false;
  const zeile = wurzel.querySelector('.intro-zeile');
  const vorlesen = wurzel.querySelector('.intro-vorlesen');
  const tipp = wurzel.querySelector('.intro-tipp');
  const textEl = wurzel.querySelector('.intro-text');

  function passeAn() {
    const dpr = window.devicePixelRatio || 1;
    const breit = Math.min(innerWidth - 24, 560), hoch = innerHeight * 0.6;
    const s = Math.max(1, Math.floor(Math.min(breit * dpr / W, hoch * dpr / H)));
    const css = W * s / dpr;
    leinwandEl.style.width = css + 'px';
    leinwandEl.style.height = H * s / dpr + 'px';
    textEl.style.width = Math.max(css, Math.min(innerWidth - 32, 340)) + 'px';
  }
  passeAn();
  addEventListener('resize', passeAn);

  let nr = 0, start = performance.now(), wechselAb = null, fertig = false, ende = null;
  let gezeigt = -1, vorsprung = 0;     // vorsprung: Text wurde per Tippen ganz gezeigt (Sekunden, die er voraus ist)

  /* Zum Prüfen: ?pruef&intro&introSzene=3&introZeit=2.5 zeigt Szene 3 eingefroren nach 2,5 Sekunden */
  const adresse = new URLSearchParams(location.search);
  const festeZeit = adresse.has('introZeit') ? Number(adresse.get('introZeit')) : null;
  if (adresse.has('introSzene')) nr = Math.max(0, Math.min(SZENEN.length - 1, Number(adresse.get('introSzene')) - 1));

  function szenenText(i) { return text(SZENEN[i].text); }
  function textDauer(i) { return szenenText(i).length / ZEICHEN_JE_SEKUNDE; }
  function setzeText(i) {
    vorlesen.textContent = szenenText(i);
    textEl.classList.toggle('brief', i === SZENEN.length - 1);
    gezeigt = i;
  }

  function weiter() {
    if (ende) return;
    if (wechselAb !== null) return;
    if (nr >= SZENEN.length - 1) { schliesse(false); return; }
    wechselAb = performance.now();
  }

  function tippen(e) {
    if (e.target.closest('.intro-ueberspringen')) return;
    if (ende) { schliesse(true); return; }
    const t = (performance.now() - start) / 1000;
    if (!fertig && !ruhig && wechselAb === null && t + vorsprung < textDauer(nr)) { vorsprung = textDauer(nr) - t; return; }
    weiter();
  }
  wurzel.addEventListener('pointerup', tippen);
  wurzel.querySelector('.intro-ueberspringen').addEventListener('click', () => schliesse(true));
  function taste(e) {
    if (e.key === 'Escape') schliesse(true);
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); tippen({ target: wurzel }); }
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

    /* Szenenwechsel: abblenden, umschalten, aufblenden */
    let dunkel = 0;
    if (wechselAb !== null) {
      const w = (jetzt - wechselAb) / 1000;
      dunkel = Math.min(1, w / BLENDE);
      if (w >= BLENDE) { nr++; start = jetzt; wechselAb = null; t = 0; vorsprung = 0; setzeText(nr); }
    } else if (t < BLENDE && !ruhig) dunkel = 1 - t / BLENDE;
    if (!ende && wechselAb === null && !ruhig && t > SZENEN[nr].dauer && t + vorsprung > textDauer(nr) + NACH_TEXT) {
      if (nr < SZENEN.length - 1) weiter(); else schliesse(false);
    }

    const sz = SZENEN[nr];
    try { sz.male(c, ruhig ? 3 : t); } catch (f) { console.error('Vorgeschichte, Szene ' + (nr + 1), f); }
    abblenden(c, ruhig ? 0 : dunkel);

    /* Text tippt sich ein */
    const voll = szenenText(nr);
    const n = ruhig || ende ? voll.length : Math.min(voll.length, Math.floor((t + vorsprung) * ZEICHEN_JE_SEKUNDE));
    const sichtbar = wechselAb !== null ? zeile.textContent : voll.slice(0, n);
    if (zeile.textContent !== sichtbar) zeile.textContent = sichtbar;
    tipp.textContent = n >= voll.length && wechselAb === null && !ende ? '▸' : '';
    requestAnimationFrame(bild);
  }
  requestAnimationFrame(bild);
}
