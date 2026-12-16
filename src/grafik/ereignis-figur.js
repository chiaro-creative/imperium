/* Die Figur eines Dorf-Ereignisses (KONZEPT 14.4): ein Besucher im Stil der Einwohner (grafik/figuren.js), der winkt,
   und über seinem Kopf eine kleine Blase mit einem Zeichen (Münze, Fragezeichen, Kiste, Hammer, Becher, Pfote).
   Die Blase ist größer als die Hinweiszeichen und hat einen goldenen Rand (wie der Eintrag links), damit ein Besuch zwischen
   vielen „Arbeiter fehlt“ auffällt. Beim zugelaufenen Esel steht ein Esel da (figur.tier in daten/ereignisse.js).
   Kein Leuchten: Die Blase wird nach dem Licht gezeichnet (wie die Hinweiszeichen), damit sie nachts lesbar bleibt.

   render-dorf.js holt sich die Figur mit ereignisObjekte() in die Tiefensortierung und zeichnet die Blase mit
   zeichneEreignisZeichen() nach den Hinweiszeichen. ui/eingabe.js fragt ereignisBei(), ob ein Tipper sie traf. */

import { PAL } from './palette.js';
import { leinwand } from './pixel.js';
import { zeichneFigurBau, FIGUR_HOEHE } from './figuren.js';
import { blasenMassstab } from './zeichen.js';
import { kamera, weltZuSchirm } from '../ui/kamera.js';
import { ui } from '../ui/uizustand.js';
import { ereignisDef } from '../daten/ereignisse.js';

/* Blase 18×20, Spitze unten in der Mitte. 'a'/'A' goldener Rand (A = Schattenseite), '#' Fläche, '+' Schattenseite. */
const BLASE = [
  '..kkkkkkkkkkkkkk..',
  '.kaaaaaaaaaaaaaak.',
  'kAaaaaaaaaaaaaaaak',
  'kAa############aak',
  'kAa############aak',
  'kA+############aak',
  'kA+############aak',
  'kA+############aak',
  'kA+############aak',
  'kA+############aak',
  'kA+############aak',
  'kA+############aak',
  'kAA+###########aak',
  'kAA++++++++++++aak',
  'kAAAAAAAAAAAAAAaak',
  '.kAAAAAAAAAAAAAAk.',
  '..kkkkkkAakkkkkk..',
  '.......kAak.......',
  '........kak.......',
  '.........k........'
];
const BB = 18, BH = 20, BILD_X = 4, BILD_Y = 3;

/* Der Esel, 24×19, schaut nach rechts. Zweites Bild: Ohren und Schwanz zucken. */
const ESEL_UNTEN = [
  '..............kkSSSSkk..',
  '.............kNkSSSSSSk.',
  '............kNkSSSSxSSSk',
  '............kNSSSSSSSqqk',
  '..kkkkkkkkkkNSSSSSSkqxqk',
  '.kSSssssSSSSSSSSSk.kkkk.',
  'kzSssssssSSNSSSSSk......',
  'kzSSssssSSSNSSSSk.......',
  'kzzSSSSSSSSNSSSSk.......',
  'k.kzSqqqqqSSSSSk........',
  'k.kzSSkkkkkkSSzk........',
  '..kzSk.....kzSkk........',
  '..kzSk.....kzSk.........',
  '..kzSk.....kzSk.........',
  '..kkkk.....kkkk.........',
  '..kkkk.....kkkk.........'
];
const ESEL = [
  ['...............kk..kk...', '...............kSk.kSk..', '...............kSkkkSk..', ...ESEL_UNTEN],
  ['........................', '.............kkk...kk...', '.............kSSk.kSk...',
    ...ESEL_UNTEN.map((r, i) => (i === 9 || i === 10 ? '.' + r.slice(1) : i === 8 ? 'k' + r.slice(1) : r))]
];
const ESEL_B = 24, ESEL_H = 19;
const eselBilder = [];
function eselBild(nr) {
  if (eselBilder[nr]) return eselBilder[nr];
  const { leinwand: l, c } = leinwand(ESEL_B, ESEL_H);
  ESEL[nr].forEach((reihe, y) => { for (let x = 0; x < reihe.length; x++) if (reihe[x] !== '.') { c.fillStyle = PAL[reihe[x]] || '#f0f'; c.fillRect(x, y, 1, 1); } });
  return (eselBilder[nr] = l);
}

/* Figur oder Tier, Füße bei x, y */
function zeichneBesuch(c, def, t, x, y) {
  if (def.figur?.tier === 'esel') c.drawImage(eselBild((t % 3.1) < 0.35 ? 1 : 0), x - ESEL_B / 2, y - ESEL_H + 1);
  else zeichneFigurBau(c, figurPlan(def, t), x, y);
}
/* Wo die Spitze der Blase steht, von den Füßen aus: über dem Kopf (der Esel trägt ihn vorn) */
const kopfVon = def => def.figur?.tier === 'esel' ? { x: 6, y: ESEL_H } : { x: 0, y: FIGUR_HOEHE + 2 };

/** Zeichen über dem Kopf: 10×10, ohne eigenen Rahmen. */
export const EREIGNIS_ZEICHEN = {
  handel: [ // Goldmünze
    '...kkkk...',
    '..kZaaak..',
    '.kZaaaaAk.',
    '.kaaAAaAk.',
    '.kaAaaaAk.',
    '.kaaAAaAk.',
    '.kaaaaAAk.',
    '..kAAAAk..',
    '...kkkk...',
    '..........'
  ],
  bitte: [ // rotes Fragezeichen
    '...kkkk...',
    '..kmmmmk..',
    '.kmmkkmmk.',
    '..kk.kmmk.',
    '....kmmk..',
    '...kmmk...',
    '...kmmk...',
    '....kk....',
    '...kmmk...',
    '...kkkk...'
  ],
  fund: [ // Kiste mit Schloss
    '..........',
    '.kkkkkkkk.',
    'kbHHHHHHbk',
    'kBbbbbbbBk',
    'kkkkaakkkk',
    'kbbbaAbbbk',
    'kbbbbbbbbk',
    'kBBBBBBBBk',
    '.kkkkkkkk.',
    '..........'
  ],
  arbeit: [ // Hammer
    '.kkkkkk...',
    'kiiiiiIk..',
    'kIIIIIIk..',
    '.kkkbkk...',
    '...kbk....',
    '...kbk....',
    '...kbk....',
    '...kbk....',
    '...kBk....',
    '...kkk....'
  ],
  fest: [ // Becher mit Wein
    '.kkkkkkkk.',
    '.kWvvvvVk.',
    '.kavvvVAk.',
    '..kaaaAk..',
    '...kaAk...',
    '....kk....',
    '....kk....',
    '...kaAk...',
    '..kkkkkk..',
    '..........'
  ],
  tier: [ // Pfote
    '..kk..kk..',
    '.kddkkddk.',
    '.kddkkddk.',
    'kkkkkkkkkk',
    'kdkkddkkdk',
    'kkkddddkkk',
    '..kddddk..',
    '..kddddk..',
    '...kkkk...',
    '..........'
  ]
};

const bilder = new Map();
function blasenBild(name) {
  let b = bilder.get(name);
  if (b) return b;
  const { leinwand: l, c } = leinwand(BB, BH);
  for (let y = 0; y < BH; y++) for (let x = 0; x < BB; x++) {
    const z = BLASE[y][x];
    if (z === '.') continue;
    c.fillStyle = PAL[z === '#' ? 'W' : z === '+' ? 'p' : z];
    c.fillRect(x, y, 1, 1);
  }
  const karte = EREIGNIS_ZEICHEN[name] || EREIGNIS_ZEICHEN.bitte;
  for (let y = 0; y < karte.length; y++) for (let x = 0; x < karte[y].length; x++) {
    const z = karte[y][x];
    if (z !== '.') { c.fillStyle = PAL[z] || '#f0f'; c.fillRect(BILD_X + x, BILD_Y + y, 1, 1); }
  }
  bilder.set(name, l);
  return l;
}

/* Bauplan der Figur (für zeichneFigurBau): Sie schaut nach vorn, steht, nickt und hebt ab und zu die Hand (winkt). */
function figurPlan(def, t) {
  const f = def.figur || {};
  const u = (t / 2.6) % 1;
  const bild = u < 0.5 ? 0 : u < 0.56 ? 1 : u < 0.7 ? 0 : (Math.floor(t * 3) % 2 ? 2 : 3);
  const tragend = !!(f.last || f.buendel);
  return {
    typ: 'volk', aussehen: f.aussehen | 0, richtung: 0,
    pose: f.werkzeug ? 'arbeitet' : tragend ? 'steht' : 'plaudert',
    bild: f.werkzeug ? ((t * 0.9) % 1 < 0.6 ? 0 : 1) : tragend ? (Math.sin(t * 1.3) > 0.7 ? 1 : 0) : bild,
    last: f.last || null, buendel: !!f.buendel, werkzeug: f.werkzeug || null, gesenkt: false, augenZu: (t % 3.3) < 0.12
  };
}

/** Das offene Ereignis aus dem Spielstand (ohne etwas anzulegen) oder null. */
function offen(z) {
  const o = z && z.ereignisse && z.ereignisse.offen;
  return o && o.ort && ereignisDef(o.schluessel) ? o : null;
}

/** Für die Tiefensortierung in render-dorf.js: [{ y, zeichne(c, t) }] – leer, wenn nichts offen oder nicht zu sehen. */
export function ereignisObjekte(z, si) {
  const o = offen(z);
  if (!o) return [];
  const { x, y } = o.ort;
  if (x < si.x0 - 24 || x > si.x1 + 24 || y < si.y0 - 8 || y > si.y1 + 40) return [];
  const def = ereignisDef(o.schluessel);
  return [{ y, zeichne: (c, t) => zeichneBesuch(c, def, t, Math.round(x), Math.round(y)) }];
}

/** Die Blase über dem Kopf (nach dem Licht, nur ohne Baumodus). */
export function zeichneEreignisZeichen(c, z, t) {
  if (ui.modus !== 'normal') return;
  const o = offen(z);
  if (!o) return;
  const k = blasenMassstab();
  const zoom = kamera.zoom || 1;
  const wippen = Math.round(Math.sin(t * 1.7) * 1.5 * (kamera.dpr || 1)) / zoom;
  const def = ereignisDef(o.schluessel), kopf = kopfVon(def), spitze = o.ort.y - kopf.y;
  c.drawImage(blasenBild(def.zeichen), Math.round(o.ort.x + kopf.x - BB / 2 * k), spitze - BH * k - wippen, BB * k, BH * k);
}

/** Traf ein Tipper (Schirm-Punkte, wie in ui/eingabe.js) die Figur oder ihre Blase? Die Tippfläche ist mindestens
    44 × 44 Punkte groß, auch wenn weit herausgezoomt ist. */
export function ereignisBei(z, sx, sy) {
  const o = offen(z);
  if (!o) return false;
  const k = blasenMassstab();
  const fuss = weltZuSchirm(o.ort.x, o.ort.y);
  const kopf = weltZuSchirm(o.ort.x, o.ort.y - kopfVon(ereignisDef(o.schluessel)).y - BH * k);
  const halb = Math.max(22, (BB * k / 2) * (kamera.zoom || 1) / (kamera.dpr || 1));
  const oben = Math.min(kopf.y, fuss.y - 44), unten = fuss.y + 6;
  return sx >= fuss.x - halb && sx <= fuss.x + halb && sy >= oben && sy <= unten;
}

/** Bildnis für die Karte: die Figur groß in eine kleine Leinwand (scharfe Pixel). */
export function zeichneBildnis(leinwandEl, schluessel, t = 0, fach = 3) {
  const def = ereignisDef(schluessel);
  if (!def) return;
  const c = leinwandEl.getContext('2d');
  leinwandEl.width = 28 * fach; leinwandEl.height = 30 * fach;
  c.setTransform(fach, 0, 0, fach, 0, 0);
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, 28, 30);
  zeichneBesuch(c, def, t, 14, 29);
}
