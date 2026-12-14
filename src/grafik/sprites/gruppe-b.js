/* Grafik-Gruppe B: Felder und Rohstoff-Betriebe.
   weizenfeld · weinberg · olivenhain (flach, 4×3) · holzfaeller · steinbruch (3×2) · lehmgrube · mine

   Aufbau der Datei:
     1 Helfer (Pixel setzen, „Ebene“ für runde Formen mit Umriss, kleine Dinge wie Korb, Stein, Grasbüschel)
     2 Felder mit ihren Wachstums-Bildern
     3 Betriebe
     4 Bewegung (Kranlast, Wasser, Laterne, Rauch) und Anmeldung

   Regeln, die hier überall gelten: Ursprung (0,0) = linke obere Ecke der Grundfläche, Licht von oben rechts,
   nur ganze Pixel und Palettenfarben, dunkler Umriss 'k'. Jeder Zufall hat eine feste Saat, damit ein Feld
   beim Wachsen nicht „springt“ (Steine und Büschel bleiben, wo sie sind). */

import { registriereGebaeude } from './register.js';
import { PAL } from '../palette.js';
import { px, spr, rauschen } from '../pixel.js';
import { festerZufall } from '../../kern/zufall.js';
import { zeitInfo } from '../../kern/zeit.js';
import { feldZustand, betriebZustand } from '../../dorf/produktion.js';

/* Zwei Farben, die der Palette für das silbrige Olivenlaub fehlen (siehe Bericht an die Leitung). */
const OLIV_MITTE = '#93a37a';
const OLIV_SILBER = '#c3ccae';

/* ====================================================================== 1 Helfer */

/** Rechteck in Palettenfarbe f (kurze Schreibweise wie in der Stilprobe). */
const p = (c, f, x, y, b = 1, h = 1) => px(c, x, y, b, h, f);

/** Eine „Ebene“ ist ein kleines Pixelblatt im Speicher. Man malt Formen hinein (auch runde), lässt den
    Umriss und Licht/Schatten an den Kanten automatisch setzen und stempelt sie dann in das Bild.
    x0, y0 = linke obere Ecke in Sprite-Koordinaten, b × h = Größe. Alle Angaben in ganzen Pixeln. */
function ebene(x0, y0, b, h) {
  const d = new Array(b * h).fill(null);
  const drin = (x, y) => x >= x0 && y >= y0 && x < x0 + b && y < y0 + h;
  const e = {
    hole: (x, y) => (drin(x, y) ? d[(y - y0) * b + (x - x0)] : null),
    setze(f, x, y) { if (drin(x, y)) d[(y - y0) * b + (x - x0)] = f; },
    px(f, x, y, bb = 1, hh = 1) {
      for (let j = 0; j < hh; j++) for (let i = 0; i < bb; i++) e.setze(f, x + i, y + j);
    },
    /** Gefüllte Ellipse um (mx, my) mit Halbachsen rx, ry (dürfen halbe Werte sein). */
    ellipse(f, mx, my, rx, ry) {
      for (let y = Math.floor(my - ry); y <= Math.ceil(my + ry); y++) {
        for (let x = Math.floor(mx - rx); x <= Math.ceil(mx + rx); x++) {
          const dx = (x - mx) / rx, dy = (y - my) / ry;
          if (dx * dx + dy * dy <= 1) e.setze(f, x, y);
        }
      }
    },
    /** Zeichen-Karte wie bei spr(); ersetze = { alt: neu }. */
    karte(karte, x, y, ersetze, spiegeln) {
      for (let j = 0; j < karte.length; j++) {
        const zeile = karte[j], n = zeile.length;
        for (let i = 0; i < n; i++) {
          let f = zeile[spiegeln ? n - 1 - i : i];
          if (f === '.' || f === ' ') continue;
          if (ersetze && ersetze[f]) f = ersetze[f];
          e.setze(f, x + i, y + j);
        }
      }
    },
    /** Setzt um alles Gemalte einen 1 Pixel breiten Umriss. */
    umriss(f = 'k') {
      const neu = [];
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (e.hole(x, y) === null && (e.hole(x - 1, y) || e.hole(x + 1, y) || e.hole(x, y - 1) || e.hole(x, y + 1))) neu.push(x, y);
      }
      for (let i = 0; i < neu.length; i += 2) e.setze(f, neu[i], neu[i + 1]);
    },
    /** Licht von oben rechts: Pixel der Farbe „von“, die oben oder rechts an den Rand stoßen, werden „hell“,
        die unten oder links an den Rand stoßen „dunkel“. Rand = leer oder Umrissfarbe. */
    kanten(von, hell, dunkel, rand = 'k') {
      const alt = d.slice();
      const aussen = (x, y) => { const f = drin(x, y) ? alt[(y - y0) * b + (x - x0)] : null; return f === null || f === rand; };
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (alt[(y - y0) * b + (x - x0)] !== von) continue;
        if (hell && (aussen(x, y - 1) || aussen(x + 1, y))) e.setze(hell, x, y);
        else if (dunkel && (aussen(x, y + 1) || aussen(x - 1, y))) e.setze(dunkel, x, y);
      }
    },
    /** Jedes Pixel der Farbe „von“ besuchen: fn(x, y) gibt die neue Farbe zurück (oder nichts). */
    jedes(von, fn) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + b; x++) {
        if (d[(y - y0) * b + (x - x0)] !== von) continue;
        const f = fn(x, y);
        if (f) d[(y - y0) * b + (x - x0)] = f;
      }
    },
    /** Stempelt die Ebene ins Bild (gleichfarbige Pixel einer Zeile als ein Rechteck). */
    zeichne(c) {
      for (let j = 0; j < h; j++) {
        let i = 0;
        while (i < b) {
          const f = d[j * b + i];
          if (f === null) { i++; continue; }
          let n = 1;
          while (i + n < b && d[j * b + i + n] === f) n++;
          c.fillStyle = PAL[f] || f;
          c.fillRect(x0 + i, y0 + j, n, 1);
          i += n;
        }
      }
    }
  };
  return e;
}

/* Gras in den Farben der Jahreszeit (0 Frühling … 3 Winter). Es sind dieselben Töne wie der Rasen der Welt
   (grafik/welt/pixelbild.js), damit Grasbüschel und Felskuppen immer zum Boden passen. */
const GRAS = [
  { g: 'g', G: 'G', h: 'h', j: 'j' },
  { g: '#7c9c45', G: 'g', h: '#97ad52', j: 'G' },
  { g: '#7f8a40', G: '#63733a', h: '#958f42', j: 'j' },
  { g: '#8b9a78', G: '#74866a', h: '#a3ae8d', j: '#5d7460' }
];
const JZ_NAMEN = ['', 'sommer', 'herbst', 'winter'];

/** Jahreszeit (0 … 3) aus dem Varianten-Text lesen; ohne Angabe Frühling. */
function jzAus(variante) {
  const v = String(variante || '');
  return v.includes('winter') ? 3 : v.includes('herbst') ? 2 : v.includes('sommer') ? 1 : 0;
}

/** Varianten-Text für die Jahreszeit des Spiels. Ohne Spielzustand (Prüfseite, Baumenü) Frühling. */
function jzText(z) { return z ? JZ_NAMEN[zeitInfo(z).jahreszeit] : ''; }

/** Grasbüschel (3 Halme), Fuß bei (x, y), in den Farben der Jahreszeit jz; im Winter mit Reif an der Spitze. */
function halme(c, x, y, jz = 0) {
  const gr = GRAS[jz];
  p(c, gr.G, x, y - 2, 1, 3);
  p(c, jz === 3 ? '0' : gr.h, x + 1, y - 3, 1, 3);
  p(c, gr.g, x + 2, y - 1, 1, 2);
  p(c, gr.j, x - 1, y, 1, 1);
}

/** Kleiner Feldstein / Brocken mit Umriss. hell/mittel/dunkel = Farben. */
function brocken(c, x, y, b, h, hell = 'q', mittel = 's', dunkel = 'S') {
  const e = ebene(x - 1, y - 1, b + 2, h + 2);
  e.ellipse(mittel, x + (b - 1) / 2, y + (h - 1) / 2, b / 2, h / 2);
  e.px(mittel, x + 1, y + h - 1, Math.max(1, b - 2), 1);
  e.umriss();
  e.kanten(mittel, hell, dunkel);
  e.zeichne(c);
}

/** Fleck nackter Boden mit weich gewelltem Rand (kein harter Kasten). f = Farbe, sprenkel = Farben für
    wenige einzelne Punkte. Der äußerste Pixelrand ist gerastert, damit das Gras hindurchscheint. */
function erdfleck(c, x, y, b, h, f, z, sprenkel = '') {
  const s = [z() * 6, z() * 6, z() * 6, z() * 6];
  const welle = (i, n) => Math.round(1.2 + 1.2 * Math.sin(i * 0.23 + s[n]) + 0.8 * Math.sin(i * 0.61 + s[n] * 2));
  const drin = (i, j) => {
    if (i < 0 || j < 0 || i >= b || j >= h) return false;
    if (Math.min(i, b - 1 - i) + Math.min(j, h - 1 - j) < 4) return false;
    return j >= welle(i, 0) && h - 1 - j >= welle(i, 1) && i >= welle(j, 2) && b - 1 - i >= welle(j, 3);
  };
  const innen = (i, j) => drin(i - 1, j) && drin(i + 1, j) && drin(i, j - 1) && drin(i, j + 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) {
    if (!drin(i, j) || (!innen(i, j) && ((i + j) & 1))) continue;
    p(c, f, x + i, y + j);
  }
  if (sprenkel) {
    for (let n = Math.round(b * h * 0.02); n > 0; n--) {
      const i = 2 + Math.floor(z() * (b - 4)), j = 2 + Math.floor(z() * (h - 4));
      if (innen(i, j) && innen(i + 1, j)) p(c, sprenkel[Math.floor(z() * sprenkel.length)], x + i, y + j);
    }
  }
}

/** Gerasterte Ellipse (jedes zweite Pixel) – für Grasflecken und Schatten auf dem Boden. */
function rasterfleck(c, f, mx, my, rx, ry) {
  for (let y = Math.floor(my - ry); y <= Math.ceil(my + ry); y++) {
    for (let x = Math.floor(mx - rx); x <= Math.ceil(mx + rx); x++) {
      const dx = (x - mx) / rx, dy = (y - my) / ry;
      if (dx * dx + dy * dy <= 1 && ((x + y) & 1) === 0) p(c, f, x, y);
    }
  }
}

/* Korb aus Weidengeflecht. v/V = Inhalt (wird je nach Ware umgefärbt). */
const KORB = [
  '..kkkkkk..',
  '.kvVvvVvk.',
  'kYvvVvvvYk',
  'kAYAYAYAYk',
  'kYAYAYAYAk',
  'kAYAYAYAAk',
  '.kAYAYAAk.',
  '..kkkkkk..'
];
const KORB_LEER = { v: 'B', V: 'N' };
const KORB_TON = { v: 'r', V: 'R' };
const KORB_ERZ = { v: 'E', V: 'R' };
const KORB_OLIVEN = { v: 'V', V: 'J' };

/** Pfosten 4 breit mit Umriss; rechte Seite im Licht. */
function pfosten(c, x, y, h, frost) {
  p(c, 'k', x, y, 4, h);
  p(c, 'b', x + 1, y + 1, 1, h - 2);
  p(c, 'e', x + 2, y + 1, 1, h - 2);
  p(c, frost ? '0' : 'H', x + 1, y + 1, 2, 1);
}

/** Waagerechte Zaunlatte (3 hoch mit Umriss). */
function latte(c, x0, x1, y, z) {
  p(c, 'k', x0, y, x1 - x0, 3);
  p(c, 'b', x0, y + 1, x1 - x0, 1);
  for (let x = x0 + 2; x < x1 - 3; x += 5 + Math.floor(z() * 6)) p(c, 'e', x, y + 1, 3, 1);
}

/** Raureif als kurze helle Striche in einem Rechteck (ruhiger als einzelne Punkte). */
function raureif(c, x, y, b, h, anzahl, z) {
  for (let n = 0; n < anzahl; n++) {
    const l = 2 + Math.floor(z() * 3);
    p(c, '0', x + Math.floor(z() * (b - l)), y + Math.floor(z() * h), l, 1);
  }
}

/** Festgetretener Pfad durch ein Gatter oder einen Durchgang: helle Erde, läuft unten gerastert ins Gras aus. */
function trampelpfad(c, x, y, b, h, z) {
  for (let j = 0; j < h; j++) {
    const ein = j < 2 ? 2 - j : 0;                        // oben schmaler: der Pfad verliert sich im Feld
    for (let i = ein; i < b - ein; i++) {
      const rand = i === ein || i === b - 1 - ein;
      if (((i + j) & 1) && (j >= h - 2 || (j >= h - 4 && rand))) continue;
      p(c, 'e', x + i, y + j);
    }
  }
  for (let n = Math.round(b * h / 30); n > 0; n--) {
    p(c, n % 2 ? 'P' : 'd', x + 2 + Math.floor(z() * (b - 4)), y + 2 + Math.floor(z() * (h - 6)));
  }
}

/* ====================================================================== 2 Felder */

const FELD_STUFEN = ['leer', 'w1', 'w2', 'reif'];

/** Liest aus dem Varianten-Text, was zu zeichnen ist.
    Erlaubt: 'leer' | 'w1' | 'w2' | 'reif', dazu '-sommer' oder '-herbst' (anderes Gras; beim Weinberg buntes Laub)
    oder 'winter' (kahl, mit Raureif).
    Ohne Angabe (Baumenü, Bau-Geist) wird das reife Feld gezeigt, weil man es so am besten erkennt. */
function feldArt(variante) {
  const v = String(variante || '');
  const winter = v.includes('winter');
  let stufe = FELD_STUFEN.findIndex(s => v.startsWith(s));
  if (stufe < 0) stufe = 3;
  if (winter) stufe = 0;
  return { stufe, winter, herbst: !winter && v.includes('herbst'), jz: jzAus(v) };
}

/** Wählt das Bild eines Feldes aus Wachstum und Jahreszeit (z. B. 'w2-sommer', 'reif-herbst', 'winter'). */
function feldVariante(geb, z) {
  const jz = zeitInfo(z).jahreszeit;
  if (jz === 3) return 'winter';
  const f = feldZustand(z, geb) || {};
  const stufe = f.phase === 'reif' ? 3 : Math.max(0, Math.min(3, f.wachstum | 0));
  return FELD_STUFEN[stufe] + (jz ? '-' + JZ_NAMEN[jz] : '');
}

/* ---------------------------------------------------------------- Weizenfeld */

const SCHEUCHE = [
  '....kkkkk....',
  '...kYyyyYk...',
  '.kkkYYYYYkkk.',
  '.kAYYYYYYYAk.',
  '..kkkkkkkkk..',
  '....kttTk....',
  '....ktkTk....',
  '....kttTk....',
  'kkkkkkkkkkkkk',
  'kHkttttttTkHk',
  'kkkmttttTTkkk',
  '...kttttTTk..',
  '...ktttTtTk..',
  '...ktTttTTk..',
  '...kTktkTkk..',
  '....kkbkk....',
  '.....kbk.....',
  '.....kbk.....',
  '.....kbk.....'
];

function zeichneWeizenfeld(c, info) {
  const { stufe, winter, jz } = feldArt(info.variante);
  const z = festerZufall(11);

  /* Acker mit Furchen: heller Kamm, dunkle Rille */
  p(c, 'k', 2, 3, 124, 89);
  p(c, 'd', 3, 4, 122, 87);
  rauschen(c, 3, 4, 122, 87, 'De', 0.04, z);
  const kaemme = [];
  for (let y = 10; y <= 88; y += 6) {
    kaemme.push(y);
    p(c, 'D', 3, y, 122, 2);
    for (let x = 3; x < 125;) {
      const l = Math.min(4 + Math.floor(z() * 10), 125 - x);
      p(c, 'e', x, y - 1, l, 1);
      x += l + 1;
    }
    for (let n = 0; n < 7; n++) p(c, 'd', 4 + Math.floor(z() * 119), y + 1, 2, 1);
  }
  /* Erdklumpen und ein paar Steine */
  for (let n = 0; n < 16; n++) {
    const x = 5 + Math.floor(z() * 116), y = 6 + Math.floor(z() * 80);
    p(c, 'e', x, y, 2, 1); p(c, 'D', x, y + 1, 2, 1);
  }
  for (let n = 0; n < 5; n++) {
    const x = 6 + Math.floor(z() * 114), y = 7 + Math.floor(z() * 78);
    p(c, 's', x, y, 2, 1); p(c, 'S', x, y + 1, 2, 1);
  }
  if (winter) {
    /* Raureif auf den Kämmen, Stoppeln vom letzten Jahr */
    for (const y of kaemme) {
      for (let x = 3; x < 124;) { const l = 2 + Math.floor(z() * 6); p(c, '0', x, y - 1, Math.min(l, 124 - x), 1); x += l + 1 + Math.floor(z() * 4); }
      for (let x = 5; x < 123; x += 3 + Math.floor(z() * 5)) p(c, 'Y', x, y - 3, 1, 2);
    }
  }

  /* Zaun hinten und an den Seiten (liegt hinter dem Getreide) */
  latte(c, 2, 126, -3, z); latte(c, 2, 126, 1, z);
  for (const x of [0, 18, 36, 54, 70, 88, 106, 124]) pfosten(c, x, -5, 10, winter);
  for (const x of [1, 124]) {
    p(c, 'k', x, 4, 3, 83); p(c, x === 1 ? 'b' : 'e', x + 1, 4, 1, 83);
    for (let y = 22; y < 80; y += 20) pfosten(c, x === 1 ? 0 : 124, y, 9, winter);
  }

  /* Getreide, Reihe für Reihe von hinten nach vorn; die Vogelscheuche steht mittendrin */
  const scheucheY = 47;
  let scheucheDa = false;
  const zz = festerZufall(5);
  kaemme.forEach((y, reihe) => {
    if (!scheucheDa && y > scheucheY) { spr(c, SCHEUCHE, 86, scheucheY - 18); scheucheDa = true; }
    if (y > 86) return;                     // vorderste Rille bleibt frei für den Zaun
    if (stufe === 3) {
      /* reifer Bestand steht dicht: zwischen den Halmen dunkles Gold statt Erde, unten ein Schattenstrich */
      for (const [x0, x1] of y > 80 ? [[4, 57], [71, 124]] : [[4, 124]]) {
        p(c, 'A', x0, y - 6, x1 - x0, 5); p(c, 'd', x0, y - 1, x1 - x0, 1);
      }
    }
    for (let x = 5 + (reihe % 2); x < 122; x += 3) {
      const v = zz() < 0.25 ? 1 : 0, w = zz();
      if (x > 55 && x < 71 && y > 80) continue;                       // Trampelpfad am Gatter
      if (stufe === 1 && w > 0.1) {                                   // frische Saat: kleine Spitzen
        p(c, 'g', x, y - 2, 1, 2); p(c, 'h', x + v, y - 3, 1, 1);
      } else if (stufe === 2 && w > 0.04) {                           // halb hoch, saftig grün
        p(c, 'G', x, y - 4, 1, 4); p(c, 'g', x + v, y - 7, 1, 4); p(c, 'h', x + v, y - 7, 1, 1);
        p(c, 'g', x + 1, y - 3, 1, 2);
        if (w > 0.75) p(c, 'L', x + v, y - 7, 1, 2);
      } else if (stufe === 3) {                                       // reif: goldene Ähren
        /* sanfte Wellen im Bestand: manche Büschel stehen etwas höher (unbewegt) */
        const hoch = Math.sin(x * 0.15 + y * 0.27) + Math.sin(x * 0.05 - y * 0.11) > 0.9 ? 1 : 0;
        p(c, w > 0.9 ? 'A' : 'Y', x, y - 6, 1, 6);
        if (w < 0.45) p(c, 'Y', x + 1, y - 5 + Math.floor(w * 6), 1, 3);          // zweiter Halm dahinter
        p(c, 'y', x + v, y - 9 - hoch, 1, 3 + hoch); p(c, 'w', x + v, y - 9 - hoch, 1, 1 + hoch);
        p(c, 'A', x + v + 1, y - 8, 1, 1);
      }
    }
  });
  if (stufe === 3) {
    /* Mohn und Kornblumen zwischen den Ähren */
    const bl = festerZufall(77);
    for (let n = 0; n < 10; n++) {
      const x = 8 + Math.floor(bl() * 112), y = 4 + 6 * Math.floor(1 + bl() * 12);
      p(c, n % 3 === 2 ? 'u' : 'm', x, y, 2, 1); p(c, n % 3 === 2 ? '6' : 'o', x, y, 1, 1);
    }
  }
  if (winter) { p(c, '0', 90, scheucheY - 17, 5, 1); p(c, '0', 88, scheucheY - 15, 9, 1); }

  /* Trampelpfad und Zaun vorn mit offenem Gatter in der Mitte (dort ist die „Tür“) */
  trampelpfad(c, 57, 78, 14, 20, z);
  latte(c, 2, 56, 86, z); latte(c, 72, 126, 86, z);
  latte(c, 2, 56, 90, z); latte(c, 72, 126, 90, z);
  for (const x of [0, 18, 36, 53, 71, 88, 106, 124]) pfosten(c, x, 84, 11, winter);
  /* Feldrain: Büschel am Zaun */
  for (const x of [8, 27, 44, 80, 97, 115]) halme(c, x + Math.floor(z() * 4), 95, jz);
}

/* ---------------------------------------------------------------- Weinberg */

const TRAUBE = [
  '.vv.',
  'v3vV',
  'vvvV',
  '.vV.',
  '.V..'
];
const TRAUBE_GRUEN = [
  'Lh',
  'LL',
  '.L'
];

/** Niedrige Trockenmauer, quer: oben die helle Krone, darunter zwei Lagen Bruchstein. */
function mauerQuer(c, x, b, y, z, frost) {
  p(c, 'k', x, y, b, 9);
  p(c, 'S', x + 1, y + 1, b - 2, 7);
  for (let xx = x + 1; xx < x + b - 1;) {                 // Krone von oben
    const l = Math.min(4 + Math.floor(z() * 5), x + b - 1 - xx);
    p(c, frost && z() < 0.6 ? '0' : 'q', xx, y + 1, l, 1); p(c, 's', xx, y + 2, l, 1);
    xx += l + 1;
  }
  for (const [yy, hh] of [[y + 3, 2], [y + 5, 3]]) {      // zwei Lagen
    for (let xx = x + 1 + Math.floor(z() * 3); xx < x + b - 1;) {
      const l = Math.min(4 + Math.floor(z() * 5), x + b - 1 - xx), w = z();
      p(c, w < 0.6 ? 's' : w < 0.85 ? '5' : 'q', xx, yy, l, hh - 1);
      p(c, w < 0.6 ? '5' : 'S', xx, yy + hh - 1, l, 1);
      xx += l + 1;
    }
  }
  p(c, 'z', x + 1, y + 7, b - 2, 1);
}

/** Dieselbe Mauer längs (läuft in die Tiefe): man sieht nur die Krone von oben. */
function mauerLaengs(c, x, y, h, z, frost) {
  p(c, 'k', x, y, 6, h);
  p(c, 'S', x + 1, y, 4, h);
  for (let yy = y; yy < y + h;) {
    const l = Math.min(4 + Math.floor(z() * 4), y + h - yy);
    if (l < 2) break;                                     // Rest von 1 Pixel bleibt Fuge
    p(c, 's', x + 1, yy, 2, l - 1); p(c, frost && z() < 0.5 ? '0' : 'q', x + 3, yy, 2, l - 1);
    if (z() < 0.3) p(c, 's', x + 3, yy + 1, 1, 1);
    yy += l;
  }
}

/* Wo die Pfähle einer Rebzeile stehen (linke Kante, jeder Pfahl ist 3 breit). An jedem wächst ein Rebstock. */
const REB_PFAEHLE = [14, 30, 46, 62, 78, 94, 110];

/** Eine Zeile Reben. yb = Bodenlinie, reihe = Nummer der Zeile (0 hinten).
    Jeder Stock wächst an seinem Pfahl hoch und legt zwei Arme an die Querlatte. */
function rebzeile(c, yb, reihe, stufe, winter, herbst, z) {
  /* Querlatte, daran sind die Reben gebunden */
  p(c, 'B', 15, yb - 13, 97, 1);
  if (winter) for (let x = 17; x < 108; x += 5 + Math.floor(z() * 7)) p(c, '0', x, yb - 14, 2 + Math.floor(z() * 3), 1);
  const laub = ebene(4, yb - 21, 120, 17);
  REB_PFAEHLE.forEach((px_, nr) => {
    const s = (nr + reihe) % 2 ? -1 : 1;                 // jeder zweite Stock ist gespiegelt
    const m = px_ + 1;                                   // Mitte des Pfahls
    const q = (dx, dy, b = 1, h = 1, f = 'N') => p(c, f, s > 0 ? m + dx : m - dx - b + 1, yb + dy, b, h);
    /* Pfahl */
    p(c, 'k', px_, yb - 18, 3, 18);
    p(c, 'H', px_ + 1, yb - 17, 1, 16);
    p(c, winter ? '0' : 'w', px_ + 1, yb - 17, 1, 1);
    /* knorriger Stamm vor dem Pfahl: unten dick, mit Knicken, oben ein Kopf mit zwei Armen an der Latte */
    q(-2, -1, 6, 1);
    q(-1, -4, 4, 3); q(2, -4, 1, 3, 'n');
    q(0, -7, 3, 3); q(2, -7, 1, 2, 'n');
    q(-1, -9, 3, 2); q(1, -9, 1, 2, 'n');
    q(-2, -12, 5, 3); q(0, -12, 2, 1, 'n'); q(2, -11, 1, 1, 'n');
    q(-7, -12, 5, 1); q(3, -12, 6, 1);
    /* Zapfen vom Rückschnitt */
    q(-7, -14, 1, 2); q(-4, -15, 1, 3); q(4, -14, 1, 2); q(8, -15, 1, 3); q(1, -14, 1, 2, 'n');
    if (stufe === 1) {
      /* erste Blätter treiben an den Zapfen aus */
      for (const [dx, dy] of [[-8, -16], [-5, -17], [0, -16], [4, -16], [8, -17], [-2, -14], [6, -14]]) {
        const x = s > 0 ? m + dx : m - dx - 1;
        laub.px('h', x, yb + dy, 2, 2); laub.setze('g', x, yb + dy + 1); laub.setze('G', x + 1, yb + dy + 2);
      }
    } else if (stufe >= 2) {
      /* Laubwand an der Latte: ein durchgehendes Band, oben und unten unruhig (keine Baumkronen) */
      laub.px('g', m - 8, yb - 16, 17, 6);
      laub.ellipse('g', m - 5 + Math.floor(z() * 3), yb - 16, 3, 1.8);
      laub.ellipse('g', m + 3 + Math.floor(z() * 3), yb - 16, 3.4, 2 + Math.floor(z() * 2) * 0.6);
      laub.ellipse('g', m - 6 + Math.floor(z() * 4), yb - 10, 2.6, 1.6);
      laub.ellipse('g', m + 3 + Math.floor(z() * 4), yb - 10, 2.2, 1.4 + Math.floor(z() * 2));
    }
  });
  const stockBei = x => Math.max(0, Math.min(REB_PFAEHLE.length - 1, Math.round((x - 15) / 16)));
  if (stufe >= 2) {
    laub.umriss('J');
    laub.kanten('g', 'h', 'G', 'J');
    /* einzelne Blätter: heller Fleck mit dunklem Fuß */
    const t = festerZufall(yb * 31 + stufe);
    for (let n = 0; n < 150; n++) {
      const x = 5 + Math.floor(t() * 117), y = yb - 20 + Math.floor(t() * 15);
      if (laub.hole(x, y) !== 'g' || laub.hole(x + 1, y) !== 'g' || laub.hole(x, y + 1) !== 'g' || laub.hole(x + 1, y + 1) !== 'g') continue;
      if (t() < 0.62) { laub.px('h', x, y, 2, 1); laub.setze('G', x, y + 1); }
      else { laub.px('G', x, y, 2, 1); laub.setze('j', x, y + 1); }
    }
    if (herbst) {
      /* Herbstlaub, stockweise: die meisten gelb, einige rot, einzelne noch olivgrün */
      const zacken = [0, 3, -2, 4, -3, 1, -4];           // die Farben greifen ineinander, keine gerade Grenze
      const art = (x, y) => { const i = (stockBei(x + zacken[((y + reihe * 2) % 7 + 7) % 7]) * 5 + reihe * 3) % 7; return i === 0 || i === 3 ? 1 : i === 6 ? 2 : 0; };
      const farben = { h: ['y', 'o', 'L'], g: ['Y', 'r', 'O'], G: ['A', 'R', 'j'], j: ['A', 'R', 'j'] };
      for (const von of ['h', 'g', 'G', 'j']) laub.jedes(von, (x, y) => farben[von][art(x, y)]);
    }
  } else if (stufe === 1 && herbst) {
    laub.jedes('h', () => 'y'); laub.jedes('g', () => 'Y'); laub.jedes('G', () => 'A');
  }
  laub.zeichne(c);
  /* die Pfähle ragen oben aus dem Laub */
  if (stufe >= 2) for (const px_ of REB_PFAEHLE) { p(c, 'k', px_, yb - 21, 3, 5); p(c, 'H', px_ + 1, yb - 20, 1, 4); p(c, 'w', px_ + 1, yb - 20, 1, 1); }
  /* Trauben hängen unter dem Laub: reif dunkelblau und dicht, vorher wenige kleine grüne */
  if (stufe >= 2) {
    const t = festerZufall(yb * 17 + 3);
    REB_PFAEHLE.forEach((px_, nr) => {
      const m = px_ + 1;
      if (stufe === 3) {
        for (const dx of [-8, -4, 3, 6]) {
          if (dx === -4 && t() < 0.3) continue;
          spr(c, TRAUBE, m + dx + Math.floor(t() * 2), yb - 11 + Math.floor(t() * 3));
        }
      } else {
        spr(c, TRAUBE_GRUEN, m - 6 + (nr % 2) * 2, yb - 9);
        if (nr % 3 !== 1) spr(c, TRAUBE_GRUEN, m + 4, yb - 10);
      }
    });
  }
}

function zeichneWeinberg(c, info) {
  const { stufe, winter, herbst, jz } = feldArt(info.variante);
  const z = festerZufall(23);

  /* Boden: heller und steiniger als der Acker, mit Fahrspuren zwischen den Zeilen */
  p(c, 'e', 5, 4, 118, 84);
  rauschen(c, 5, 4, 118, 84, 'd', 0.035, z);
  for (const y of [28, 48, 68]) {
    for (let x = 7; x < 121;) { const l = 3 + Math.floor(z() * 8); p(c, 'd', x, y + Math.floor(z() * 2), Math.min(l, 121 - x), 1); x += l + 2 + Math.floor(z() * 4); }
  }
  for (let n = 0; n < 10; n++) { const x = 8 + Math.floor(z() * 110), y = 8 + Math.floor(z() * 76); p(c, 's', x, y, 2, 1); p(c, 'S', x, y + 1, 1, 1); }
  if (winter) raureif(c, 7, 6, 114, 80, 46, z);

  /* Mauer hinten und an den Seiten */
  mauerQuer(c, 0, 128, -4, z, winter);
  mauerLaengs(c, 0, 5, 82, z, winter);
  mauerLaengs(c, 122, 5, 82, z, winter);

  /* vier Zeilen Reben */
  const zr = festerZufall(29);
  [25, 45, 65, 85].forEach((yb, i) => {
    rebzeile(c, yb, i, stufe, winter, herbst, zr);
    if (i < 3) for (let n = 0; n < 3; n++) halme(c, 12 + Math.floor(zr() * 104), yb + 4 + Math.floor(zr() * 2), jz);
  });

  /* Mauer vorn mit Durchgang in der Mitte */
  trampelpfad(c, 57, 86, 14, 12, z);
  mauerQuer(c, 0, 57, 86, z, winter);
  mauerQuer(c, 71, 57, 86, z, winter);
  /* Moos und Büschel an der Mauer */
  if (!winter) for (const [x, y] of [[10, 92], [31, 93], [48, 91], [79, 93], [96, 92], [112, 93], [40, 0], [88, 1]]) { p(c, GRAS[jz].G, x, y, 3, 1); p(c, GRAS[jz].g, x + 1, y - 1, 1, 1); }
  for (const x of [4, 22, 39, 84, 101, 118]) halme(c, x + Math.floor(z() * 3), 96, jz);
  /* Lesekörbe am Durchgang, wenn die Trauben reif sind */
  if (stufe === 3) { spr(c, KORB, 74, 87); spr(c, KORB, 83, 89); }
  else if (!winter) spr(c, KORB, 76, 88, { ersetze: KORB_LEER });
}

/* ---------------------------------------------------------------- Olivenhain */

const OLIVENSTAMM = [
  '.kSk...k9k..',
  '.k9Sk.k9Sk..',
  '..k9SkN9Sk..',
  '..kN9999Sk..',
  '...kN99Sk...',
  '...kN9SSk...',
  '..kN99S9Sk..',
  '.kN9k99kSSk.',
  'kNNk.kNk.k9k'
];

/* Wo die Bäume stehen: [Fußlinie, [Stammmitten]] – drei versetzte Reihen. */
const OLIVEN_REIHEN = [[31, [18, 49, 80, 111]], [60, [33, 64, 95]], [89, [18, 49, 80, 111]]];
/* Stellen in der Krone (von der Kronenmitte aus), an denen ein Blatt aufblitzen darf. */
const OLIVEN_GLANZ = [[3, -4], [6, -1], [-1, -4], [7, -3], [1, -2], [-4, -3]];

/** Ein kleiner Olivenbaum. x = Stammmitte, y = Fußlinie, nr = laufende Nummer (macht jeden Baum etwas anders). */
function olivenbaum(c, x, y, nr, stufe, winter) {
  const z = festerZufall(300 + nr * 17);
  const e = ebene(x - 15, y - 27, 30, 28);
  e.karte(OLIVENSTAMM, x - 6, y - 8, null, nr % 2 === 1);
  /* Krone: breit und locker, aus mehreren Ballen */
  const my = y - 16;
  e.ellipse('O', x, my, 10.5, 5);
  e.ellipse('O', x - 7 + Math.floor(z() * 2), my + 2, 5, 3.6);
  e.ellipse('O', x + 7 - Math.floor(z() * 2), my + 1, 5, 4);
  e.ellipse('O', x - 4 + Math.floor(z() * 3), my - 4, 5.5, 3.6);
  e.ellipse('O', x + 4 + Math.floor(z() * 2), my - 3, 5, 3.5);
  e.ellipse('O', x - 1 + Math.floor(z() * 3), my - 6, 3.5, 2.5);
  /* Lücke unten in der Krone, durch die man die Äste sieht */
  e.px(null, x - 2 + (nr % 2 ? 3 : -3), my + 4, 3, 2);
  /* Licht von oben rechts: silbrige Seite, dunkle Unterseite links */
  e.jedes('O', (px_, py) => {
    const lage = (px_ - x) * 0.5 - (py - my) * 1.2;
    if (lage > 2.5) return OLIV_MITTE;
    if (lage < -5.5) return 'j';
    return null;
  });
  e.umriss();
  e.kanten('O', null, 'j');
  e.kanten(OLIV_MITTE, OLIV_SILBER, null);
  /* Blätter: kurze Striche, hell im Licht, dunkel im Schatten */
  for (let n = 0; n < 34; n++) {
    const bx = x - 11 + Math.floor(z() * 22), by = my - 8 + Math.floor(z() * 14);
    const f = e.hole(bx, by), g = e.hole(bx + 1, by);
    if (f === OLIV_MITTE && g === OLIV_MITTE) { const n2 = z() < 0.6 ? OLIV_SILBER : 'O'; e.setze(n2, bx, by); e.setze(n2, bx + 1, by); }
    else if (f === 'O' && g === 'O') { const n2 = z() < 0.55 ? OLIV_MITTE : 'j'; e.setze(n2, bx, by); e.setze(n2, bx + 1, by); }
    else if (f === 'j' && g === 'j' && z() < 0.5) e.setze('O', bx, by);
  }
  if (winter) e.kanten(OLIV_SILBER, '0', null);
  else if (stufe === 0) {
    /* leerer Hain: das Laub wirkt fahl und gräulich, ohne Blüten und Früchte; die Krone ist lichter */
    e.jedes('O', () => OLIV_MITTE);
    e.jedes('j', () => 'O');
    const zl = festerZufall(700 + nr * 13);
    for (let n = 0; n < 14; n++) {
      const lx = x - 9 + Math.floor(zl() * 18), ly = my - 5 + Math.floor(zl() * 9);
      if (e.hole(lx, ly) === OLIV_MITTE || e.hole(lx, ly) === OLIV_SILBER) e.setze(zl() < 0.5 ? 's' : 'S', lx, ly);
    }
  }
  /* Blüten, grüne oder reife Oliven */
  const fz = festerZufall(500 + nr * 7);
  const laub = f => f === 'O' || f === OLIV_MITTE || f === OLIV_SILBER || f === 'j';
  const tupfen = (n, fn) => {
    for (let i = 0, versuch = 0; i < n && versuch < 300; versuch++) {
      const fx = x - 10 + Math.floor(fz() * 20), fy = my - 6 + Math.floor(fz() * 11);
      if (laub(e.hole(fx, fy)) && laub(e.hole(fx + 1, fy)) && laub(e.hole(fx, fy + 1)) && laub(e.hole(fx + 1, fy + 1)) && laub(e.hole(fx, fy - 1))) { fn(fx, fy); i++; }
    }
  };
  if (stufe === 1) tupfen(10, (fx, fy) => { e.setze('W', fx, fy); e.setze('w', fx + 1, fy); });
  /* grüne Oliven: deutliche 2×2-Tupfen mit Glanzpunkt und dunkler Unterkante, damit man „halb gewachsen“ erkennt */
  if (stufe === 2) tupfen(15, (fx, fy) => { e.px('h', fx, fy, 2, 2); e.setze('w', fx + 1, fy); e.setze('J', fx, fy + 1); });
  if (stufe === 3) tupfen(13, (fx, fy) => { e.px('V', fx, fy, 2, 2); e.setze('v', fx + 1, fy); e.setze('x', fx, fy + 1); });
  e.zeichne(c);
}

/** Erntetuch unter einem Baum: helles Leinen mit Falten, eine Ecke umgeschlagen, darauf gefallene Oliven. */
function erntetuch(c, x, y, z) {
  const tuch = ebene(x - 14, y - 6, 28, 13);
  tuch.px('t', x - 10, y - 3, 20, 1); tuch.px('t', x - 12, y - 2, 24, 5);
  tuch.px('t', x - 11, y + 3, 21, 1); tuch.px('t', x - 9, y + 4, 16, 1);
  tuch.umriss('T');
  tuch.kanten('t', 'p', 'P', 'T');
  /* Falten und die umgeschlagene Ecke rechts vorn */
  for (const [fx, fy, l] of [[x - 8, y - 1, 4], [x - 5, y + 2, 3], [x + 4, y - 2, 3], [x + 6, y + 1, 4]]) tuch.px('P', fx, fy, l, 1);
  tuch.px('T', x + 8, y + 3, 3, 1); tuch.px('p', x + 9, y + 2, 3, 1);
  tuch.zeichne(c);
  for (let n = 0; n < 11; n++) {
    const ox = x - 10 + Math.floor(z() * 20), oy = y - 2 + Math.floor(z() * 5);
    p(c, n % 3 ? 'V' : 'x', ox, oy); if (n % 4 === 0) p(c, 'v', ox + 1, oy);
  }
}

function zeichneOlivenhain(c, info) {
  const { stufe, winter, jz } = feldArt(info.variante);
  const z = festerZufall(37);

  /* Trockener, heller Boden mit weichem Rand und dürren Grasflecken */
  erdfleck(c, 0, 0, 128, 95, 'T', z, 'tte');
  const zg = festerZufall(38);
  for (let n = 0; n < 11; n++) rasterfleck(c, winter ? '0' : 'O', 10 + Math.floor(zg() * 108), 10 + Math.floor(zg() * 76), 4 + Math.floor(zg() * 6), 2 + Math.floor(zg() * 2));
  for (let n = 0; n < 9; n++) { const x = 6 + Math.floor(zg() * 114), y = 6 + Math.floor(zg() * 82); p(c, 's', x, y, 2, 1); p(c, 'S', x, y + 1, 1, 1); }
  if (winter) raureif(c, 6, 6, 116, 82, 30, zg);

  /* Grenzsteine an den Ecken und Rändern */
  for (const [x, y, b, h] of [[1, 0, 7, 5], [121, 1, 6, 5], [0, 88, 7, 5], [120, 89, 7, 5], [60, -1, 6, 4], [1, 44, 5, 5], [122, 46, 5, 4], [28, 0, 4, 3], [96, 0, 5, 3]]) brocken(c, x, y, b, h);

  /* Bäume in versetzten Reihen (so pflanzten die Römer), hinten zuerst */
  let nr = 0;
  for (const [y, xs] of OLIVEN_REIHEN) {
    for (const x of xs) {
      /* gehackte Baumscheibe und Schatten am Boden (unten links) */
      const s = ebene(x - 10, y - 5, 20, 10);
      if (stufe === 0 && !winter) {
        /* leer: frisch gehackte, dunkle Baumscheibe – der Hain wartet auf die Pflege */
        s.ellipse('D', x, y - 1, 8.5, 3.4);
        s.ellipse('d', x, y - 1, 7.5, 2.8);
        s.zeichne(c);
        const zs = festerZufall(800 + nr);
        for (let n = 0; n < 6; n++) p(c, n % 2 ? 'D' : 'e', x - 7 + Math.floor(zs() * 14), y - 3 + Math.floor(zs() * 4), 2, 1);
      } else {
        s.ellipse('e', x, y - 1, 6, 2.5);
        s.zeichne(c);
      }
      rasterfleck(c, 'D', x - 6, y + 1, 8, 2.4);
      if (stufe === 3 && nr % 3 === 1) {
        /* Erntetuch unter dem Baum mit gefallenen Oliven */
        erntetuch(c, x, y, z);
      }
      olivenbaum(c, x, y, nr, stufe, winter);
      if (stufe === 3 && nr % 4 === 2) for (let n = 0; n < 4; n++) p(c, 'V', x - 7 + Math.floor(z() * 14), y + 1 + Math.floor(z() * 3));
      nr++;
    }
    /* Büschel zwischen den Reihen */
    for (let n = 0; n < 4; n++) halme(c, 8 + Math.floor(z() * 110), y + 5 + Math.floor(z() * 3), jz);
  }

  /* zur Ernte: Leiter am Baum vorn und Körbe am Eingang */
  if (stufe === 3) {
    for (let j = 0; j < 18; j++) {
      const lx = 92 + Math.floor(j / 6);
      p(c, 'k', lx, 72 + j, 7, 1);
      p(c, 'H', lx + 1, 72 + j, 1, 1); p(c, 'b', lx + 5, 72 + j, 1, 1);
      p(c, j % 4 === 1 ? 'H' : '9', lx + 2, 72 + j, 3, 1);
    }
    spr(c, KORB, 58, 85, { ersetze: KORB_OLIVEN });
    spr(c, KORB, 67, 87, { ersetze: KORB_OLIVEN });
  } else if (!winter) spr(c, KORB, 62, 86, { ersetze: KORB_LEER });
}

/* ====================================================================== 3 Betriebe */

/* ---------------------------------------------------------------- Holzfäller */

const HACKKLOTZ = [
  '...kkkkkkkk...',
  '.kkHHHHHHHHkk.',
  'kHHHYYYYYYHHHk',
  'kHHYHHHbHHYHHk',
  'kbHHYYYYYYHHek',
  'kBbbHHHHHHeeek',
  'kBbBbbebbebeek',
  'kBbBbbebbebeek',
  'kBbBbbebbebeek',
  'kNbBbbebbebeek',
  'kNBBbbbbbbbbbk',
  '.kkNBBBBBBbkk.',
  '...kkkkkkkk...'
];
const AXT = [
  '..........kk.',
  '.........kHHk',
  '........kHbk.',
  '.......kHbk..',
  '......kHbk...',
  '.....kHbk....',
  '.kkkkHbk.....',
  'kIiiiIkk.....',
  'kiiiiiIk.....',
  'kWiiiIk......',
  'kWWiIk.......',
  '.kkkk........'
];
const STAMMENDE = [
  '..kkkkk..',
  '.kHHHHwk.',
  'kHHYYYHHk',
  'kHYHHHYHk',
  'kHYHbHYHk',
  'kHYHHHYHk',
  'kYHYYYHHk',
  '.kYHHHHk.',
  '..kkkkk..'
];

/** Dicker Baumstamm, der in die Tiefe liegt: vorn die helle Schnittfläche mit Jahresringen, dahinter Rinde.
    x, y = linke obere Ecke der Schnittfläche (9 × 9), tiefe = wie viel Rinde man dahinter sieht. */
function stammVorn(c, x, y, tiefe) {
  p(c, 'k', x, y - tiefe + 1, 9, tiefe + 3); p(c, 'k', x + 1, y - tiefe, 7, 1);
  p(c, 'n', x + 1, y - tiefe + 1, 7, tiefe + 3);
  p(c, 'N', x + 1, y - tiefe + 1, 2, tiefe + 3);
  p(c, 'b', x + 6, y - tiefe + 1, 2, tiefe + 2);
  p(c, 'b', x + 2, y - tiefe + 1, 5, 1);
  for (let yy = y - tiefe + 3; yy < y; yy += 3) p(c, 'B', x + 3 + (yy & 1), yy, 1, 2);
  spr(c, STAMMENDE, x, y);
}

/** Gestapelte Scheite von vorn: helle Schnittflächen im Raster. */
function scheitstapel(c, x, y, spalten, reihen, z) {
  p(c, 'k', x, y, spalten * 4 + 1, reihen * 4 + 1);
  for (let r = 0; r < reihen; r++) for (let s = 0; s < spalten; s++) {
    const sx = x + 1 + s * 4, sy = y + 1 + r * 4, w = z();
    p(c, 'B', sx, sy, 3, 3);
    if (w < 0.5) { p(c, 'H', sx, sy, 3, 3); p(c, 'Y', sx, sy + 2, 2, 1); p(c, 'w', sx + 2, sy, 1, 1); }
    else if (w < 0.8) { p(c, 'H', sx, sy, 3, 2); p(c, 'H', sx + 1, sy + 2, 2, 1); p(c, 'b', sx + 1, sy + 1, 1, 1); }
    else { p(c, 'Y', sx, sy, 3, 3); p(c, 'H', sx + 1, sy, 2, 2); }
  }
}

/** Wo der Rauch der Holzfäller-Hütte austritt. */
const RAUCHLOCH = { x: 35, y: -5 };

/** Eine Lage Strohdach von oben: Grundton mit einzelnen senkrechten Halmen (hell und golden), unten ausgefranst,
    darunter die Schattenkante auf die nächste Lage. farben = [Grund, hell, golden]. */
function strohlage(c, x, y, b, h, farben, z, schatten) {
  p(c, farben[0], x, y, b, h - 1);
  for (let i = 0; i < b; i++) {
    const w = z(), lang = 2 + Math.floor(z() * (h - 3));
    if (w < 0.24) p(c, farben[1], x + i, y + (z() < 0.5 ? 0 : h - 1 - lang), 1, lang);
    else if (w < 0.38) p(c, farben[2], x + i, y + h - 1 - lang, 1, lang);
    p(c, schatten, x + i, y + h - 1, 1, 1);
    if (z() < 0.3) p(c, schatten, x + i, y + h - 2, 1, 1);          // ausgefranste Unterkante
  }
}

function zeichneHolzfaeller(c, info) {
  const z = festerZufall(41);
  const jz = jzAus(info.variante);

  /* Hof rechts neben der Hütte: festgetretene Erde */
  erdfleck(c, 42, 26, 24, 40, 'e', z, 'Pd');

  /* Drei dicke Stämme, hinten rechts aufgeschichtet */
  stammVorn(c, 45, 22, 7);
  stammVorn(c, 54, 22, 9);
  p(c, 'k', 44, 30, 3, 2); p(c, 'k', 61, 30, 3, 2);        // Keile, damit nichts rollt
  stammVorn(c, 50, 14, 6);
  halme(c, 61, 12, jz);

  /* --- Hütte: Blockwand aus liegenden Stämmen --- */
  p(c, 'k', 1, 30, 44, 34);
  for (let i = 0; i < 6; i++) {
    const y = 31 + i * 5;
    p(c, 'b', 2, y, 42, 5);
    p(c, 'e', 2, y, 42, 1);
    p(c, 'B', 2, y + 4, 42, 1);
    for (let x = 4 + ((i * 7) % 9); x < 42; x += 9 + Math.floor(z() * 6)) p(c, 'B', x, y + 2, 3 + Math.floor(z() * 4), 1);
    for (let x = 6 + ((i * 5) % 11); x < 42; x += 13 + Math.floor(z() * 5)) p(c, 'H', x, y + 1, 2, 1);
  }
  /* Schatten unter der Traufe, linke Kante dunkler, rechte heller */
  p(c, 'n', 2, 31, 42, 2);
  p(c, 'B', 2, 33, 42, 1);
  p(c, 'B', 2, 33, 1, 28); p(c, 'e', 43, 33, 1, 28);
  /* Balkenköpfe an den Ecken (jeder zweite Stamm steht vor) */
  for (let i = 0; i < 6; i++) {
    const y = 31 + i * 5;
    for (const x of [0, 42]) {
      if ((i + (x ? 1 : 0)) % 2) continue;
      p(c, 'k', x, y, 4, 5); p(c, 'H', x + 1, y + 1, 2, 3); p(c, 'Y', x + 1, y + 2, 1, 1);
    }
  }
  /* Steinsockel */
  p(c, 'S', 2, 61, 42, 3);
  for (let x = 2; x < 43; x += 7) { p(c, 's', x, 61, 6, 1); p(c, 'z', x + 6, 61, 1, 2); }
  p(c, 'z', 2, 63, 42, 1);

  /* Tür in der Mitte der Grundfläche */
  p(c, 'k', 23, 34, 19, 4); p(c, 'H', 24, 35, 17, 1); p(c, 'b', 24, 36, 17, 1);
  p(c, 'k', 25, 37, 15, 27); p(c, 'x', 26, 38, 13, 26);
  for (let x = 26; x < 38; x += 4) { p(c, 'b', x, 39, 3, 25); p(c, 'e', x + 2, 39, 1, 25); }
  p(c, 'B', 38, 39, 1, 25);
  p(c, 'N', 26, 43, 13, 2); p(c, 'N', 26, 56, 13, 2);
  p(c, 'a', 36, 50, 2, 2); p(c, 'A', 36, 51, 1, 1);
  p(c, 'k', 23, 62, 19, 3); p(c, 'q', 24, 62, 17, 1); p(c, 's', 24, 63, 17, 1);

  /* Fenster mit Laden */
  p(c, 'k', 5, 37, 12, 11); p(c, 'H', 6, 38, 10, 9);
  p(c, 'x', 7, 39, 8, 7); p(c, 'N', 7, 43, 8, 3);
  p(c, 'H', 10, 39, 2, 7); p(c, 'H', 7, 42, 8, 1);
  p(c, 'k', 4, 48, 14, 2); p(c, 'H', 5, 48, 12, 1);
  p(c, 'k', 17, 37, 6, 11); p(c, 'b', 18, 38, 4, 9); p(c, 'e', 21, 38, 1, 9); p(c, 'N', 18, 40, 4, 1); p(c, 'N', 18, 44, 4, 1);

  /* Scheitstapel unter dem Fenster */
  scheitstapel(c, 3, 52, 5, 3, z);
  scheitstapel(c, 7, 48, 3, 1, z);

  /* --- Dach aus verwittertem Stroh, von oben gesehen: Lagen mit ausgefranster Unterkante --- */
  p(c, 'k', -1, -11, 48, 43);
  p(c, 'T', 0, -10, 46, 41);
  /* hinterer Hang (liegt im Licht, heller), darunter der First, dann vier Lagen des vorderen Hangs */
  strohlage(c, 0, -10, 46, 5, ['t', 'w', 'T'], z, 'T');
  strohlage(c, 0, -5, 46, 4, ['t', 'w', 'T'], z, 'T');
  for (let j = 0; j < 4; j++) strohlage(c, 0, 4 + j * 6, 46, 6, ['T', 't', 'A'], z, '9');
  /* Traufe: die Halme hängen über, darunter liegt die Wand im Schatten */
  for (let x = 0; x < 46; x++) { const w = z(); p(c, w < 0.5 ? 'T' : w < 0.8 ? 'A' : 't', x, 28, 1, 2); if (w > 0.3) p(c, '9', x, 29, 1, 1); }
  p(c, 'B', 0, 30, 46, 1);
  /* First: ein Wulst aus Stroh, mit Ruten festgebunden */
  p(c, 'w', 0, -1, 46, 1); p(c, 't', 0, 0, 46, 1); p(c, 'Y', 0, 1, 46, 1); p(c, 'A', 0, 2, 46, 1); p(c, '9', 0, 3, 46, 1);
  for (let x = 2; x < 46; x += 3 + Math.floor(z() * 4)) p(c, 'Y', x, 0, 1, 1);
  for (let x = 5; x < 46; x += 8) { p(c, 'B', x, -1, 1, 4); p(c, 'n', x + 1, 0, 1, 2); }
  /* Seiten: rechts im Licht, links im Schatten */
  p(c, 'w', 45, -10, 1, 9); p(c, 't', 45, 4, 1, 24); p(c, 'A', 0, -10, 1, 9); p(c, '9', 0, 4, 1, 26);
  /* Moos auf der Schattenseite */
  for (let n = 0; n < 26; n++) {
    const x = 1 + Math.floor(z() * z() * 18), y = 6 + Math.floor(z() * 21);
    p(c, z() < 0.6 ? 'G' : 'j', x, y, 1 + Math.floor(z() * 2), 1);
    if (z() < 0.3) p(c, 'g', x, y - 1, 1, 1);
  }
  if (jz === 3) {
    /* Winter: Raureif auf dem Stroh (um das warme Rauchloch ist er getaut) und auf den Stämmen */
    const zf = festerZufall(43);
    raureif(c, 1, -9, 28, 7, 7, zf); raureif(c, 1, 5, 44, 22, 16, zf);
    p(c, '0', 52, 8, 5, 1); p(c, '0', 46, 15, 4, 1); p(c, '0', 57, 13, 4, 1);
  }
  /* Rauchloch mit Lehmkranz */
  p(c, 'k', RAUCHLOCH.x - 4, RAUCHLOCH.y - 3, 9, 8);
  p(c, 'P', RAUCHLOCH.x - 3, RAUCHLOCH.y - 2, 7, 6); p(c, 'p', RAUCHLOCH.x - 3, RAUCHLOCH.y - 2, 7, 1); p(c, 'T', RAUCHLOCH.x - 3, RAUCHLOCH.y + 3, 7, 1);
  p(c, 'k', RAUCHLOCH.x - 2, RAUCHLOCH.y - 1, 5, 4); p(c, 'x', RAUCHLOCH.x - 1, RAUCHLOCH.y, 3, 2);

  /* --- vor dem Haus: Hackklotz mit Axt, Scheite, Späne --- */
  for (let n = 0; n < 12; n++) p(c, z() < 0.5 ? 'H' : 'w', 45 + Math.floor(z() * 18), 42 + Math.floor(z() * 21));
  spr(c, HACKKLOTZ, 48, 50);
  spr(c, AXT, 51, 41);
  for (const [x, y] of [[44, 59], [45, 45]]) { p(c, 'k', x, y, 6, 4); p(c, 'H', x + 1, y + 1, 4, 1); p(c, 'Y', x + 1, y + 2, 4, 1); }
}

/* ---------------------------------------------------------------- Fels (Steinbruch, Mine) */

/** Füllt eine Felsform spaltenweise: profil = [[x, yOben], …] – ab diesem x gilt yOben, bis x1; unten bei yUnten. */
function felsForm(e, profil, x1, yUnten, f) {
  for (let i = 0; i < profil.length; i++) {
    const [x, y] = profil[i], xe = i + 1 < profil.length ? profil[i + 1][0] : x1;
    e.px(f, x, y, xe - x, yUnten - y);
  }
}
/** Höhe des Profils an der Stelle x. */
function profilBei(profil, x) {
  let y = profil[0][1];
  for (const [px_, py] of profil) if (x >= px_) y = py;
  return y;
}

/** Fuge im Fels mit Relief: dunkle Linie, daneben eine helle Kante (das Licht kommt von oben rechts).
    Läuft von (x, y) aus; neigung = wie oft sie um ein Pixel springt (0 = gerade). Malt nur auf die Farben „auf“. */
function fuge(e, x, y, laenge, senkrecht, z, neigung = 0.12, auf = 's5') {
  const richtung = z() < 0.5 ? 1 : -1;
  for (let i = 0; i < laenge; i++) {
    const da = e.hole(x, y);
    if (da && auf.includes(da)) {
      e.setze('S', x, y);
      const nx = senkrecht ? x - 1 : x, ny = senkrecht ? y : y + 1;
      const n = e.hole(nx, ny);
      if (n && auf.includes(n)) e.setze('q', nx, ny);
    }
    if (senkrecht) { y++; if (z() < neigung) x += richtung; }
    else { x++; if (z() < neigung) y += richtung; }
  }
}

/** Gesteinsband: eine dunklere Schicht quer durch die Wand, mit gestuften Enden. */
function band(e, x, y, b, h, f = '5', auf = 's') {
  for (let j = 0; j < h; j++) for (let i = j; i < b - (h - 1 - j); i++) if (e.hole(x + i, y + j) === auf) e.setze(f, x + i, y + j);
}

/** Behauener Quader: helle Oberseite, Vorderseite, Umriss. */
function quader(c, x, y, b, h, oben = 4) {
  p(c, 'k', x, y, b, h);
  p(c, 'q', x + 1, y + 1, b - 2, oben - 1);
  p(c, 'W', x + 2, y + 1, b - 4, 1);
  p(c, 's', x + 1, y + oben, b - 2, h - oben - 1);
  p(c, 'S', x + 1, y + h - 2, b - 2, 1);
  p(c, 'S', x + 1, y + oben, 1, h - oben - 1);
  p(c, '5', x + 3, y + oben + 1, 2, 1); p(c, '5', x + b - 5, y + oben + 2, 2, 1);
}

/** Natürlicher Riss im Fels: läuft geknickt schräg nach unten – dunkle Linie, an der unteren linken Lippe etwas Licht. */
function riss(e, x, y, laenge, z, auf = 's5') {
  const dx = z() < 0.5 ? 1 : -1;
  let steil = z() < 0.5;
  for (let i = 0; i < laenge; i++) {
    const da = e.hole(x, y);
    if (da && auf.includes(da)) {
      e.setze('S', x, y);
      if (i % 3 !== 2) {
        const nx = steil ? x - 1 : x, ny = steil ? y : y + 1, n = e.hole(nx, ny);
        if (n && auf.includes(n)) e.setze('q', nx, ny);
      }
    }
    if (steil) { y++; if (z() < 0.4) x += dx; } else { x += dx; if (z() < 0.4) y++; }
    if (z() < 0.14) steil = !steil;
  }
}

/** Kleiner Absatz im Fels: helle Kante (liegt im Licht), darunter nach links versetzt ein Schattenstrich. */
function absatz(e, x, y, b, auf = 's5') {
  for (let i = 0; i < b; i++) {
    if (auf.includes(e.hole(x + i, y) || '-')) e.setze('q', x + i, y);
    if (i < b - 2 && auf.includes(e.hole(x + i, y + 1) || '-')) e.setze('S', x + i, y + 1);
  }
}

/* ---------------------------------------------------------------- Steinbruch */

/* Das Dreibein-Hebezeug: Mitte, Ruhelage der Last (Oberkante des Blocks) */
const HEBEZEUG = { x: 75, ruhe: 43 };

/** Die Last am Seil: Seil vom Flaschenzug bis zum Block. hub = wie weit der Block gehoben ist (Pixel). */
function kranlast(c, hub) {
  const x = HEBEZEUG.x, y = HEBEZEUG.ruhe - hub;
  p(c, 'k', x - 1, 14, 3, y - 14); p(c, 't', x, 14, 1, y - 14);
  /* Schlinge um den Block */
  p(c, 'k', x - 4, y - 1, 9, 2); p(c, 't', x - 3, y - 1, 7, 1);
  quader(c, x - 6, y, 13, 10, 4);
  p(c, 'T', x - 3, y + 1, 1, 8); p(c, 'T', x + 3, y + 1, 1, 8);
}

/** Ein schräges Bein des Hebezeugs in eine Ebene malen (3 breit: dunkel, mittel, hell). */
function bein(e, x0, y0, x1, y1, dunkel, mittel, hell) {
  for (let y = y0; y <= y1; y++) {
    const x = Math.round(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
    e.setze(dunkel, x - 1, y); e.setze(mittel, x, y); e.setze(hell, x + 1, y);
  }
}

function zeichneSteinbruch(c, info) {
  const z = festerZufall(61);
  const frei = String(info.variante).includes('frei');   // Last hängt nicht im Bild, sie wird bewegt gezeichnet
  const jz = jzAus(info.variante), gr = GRAS[jz];

  /* Sohle des Bruchs: heller Steinstaub mit weichem Rand */
  erdfleck(c, 0, 26, 96, 39, 'P', z, '4ts');
  for (let n = 0; n < 26; n++) { const x = 4 + Math.floor(z() * 88), y = 36 + Math.floor(z() * 25); p(c, 'q', x, y, 2, 1); p(c, 'T', x, y + 1, 2, 1); }

  /* --- Felswand hinten: oben Wiese, darunter gewachsener Fels, davor die Abbaustufen --- */
  const oben = [[0, -6], [2, -12], [6, -16], [13, -19], [24, -20], [41, -19], [53, -16], [64, -13], [76, -10], [86, -7], [91, -3], [94, 2]];
  const e = ebene(-2, -22, 100, 66);
  felsForm(e, oben, 96, 31, 's');
  for (let x = 0; x < 96; x++) {
    const y = profilBei(oben, x);
    e.px(gr.g, x, y, 1, 5); e.px('d', x, y + 5, 1, 1); e.px('q', x, y + 6, 1, 2);
  }
  /* Stufen: links eine hohe, rechts eine mittlere, vorn links eine niedrige */
  e.px('q', 0, 3, 34, 5); e.px('s', 0, 8, 34, 26); e.px(null, 0, 3, 1, 3);
  e.px('q', 62, 9, 34, 5); e.px('s', 62, 14, 34, 22); e.px(null, 95, 9, 1, 3);
  e.px('q', 0, 23, 19, 4); e.px('s', 0, 27, 19, 13);
  e.umriss();

  /* Wiese oben */
  const zg = festerZufall(62);
  e.jedes(gr.g, () => (zg() < 0.18 ? gr.G : zg() < 0.1 ? gr.h : jz === 3 && zg() < 0.14 ? '0' : null));
  /* gewachsener Fels: Gesteinsbänder, kleine Absätze, geknickte Risse */
  band(e, 2, -6, 40, 3); band(e, 50, 0, 44, 3); band(e, 36, 5, 22, 2);
  for (const [x, y, b] of [[14, -2, 8], [26, -9, 6], [55, -7, 9], [72, 3, 7], [40, 9, 8], [84, 5, 6]]) absatz(e, x, y, b);
  for (const [x, y, l] of [[9, -11, 11], [32, -12, 13], [47, -11, 15], [68, -6, 11], [88, -1, 8], [58, 2, 9]]) riss(e, x, y, l, z);
  /* behauene Flächen der Stufen: Lagen im Stein und Reihen kurzer Meißelspuren */
  band(e, 1, 13, 30, 4); band(e, 64, 19, 30, 4); band(e, 66, 29, 26, 3); band(e, 1, 31, 16, 3);
  for (const [x0, x1, y] of [[3, 32, 10], [3, 32, 20], [4, 31, 27], [65, 94, 16], [65, 94, 26], [2, 17, 29], [2, 17, 35]]) {
    for (let x = x0 + (y % 3); x < x1; x += 4) if (e.hole(x, y) === 's' && e.hole(x, y + 1) === 's') { e.setze('5', x, y); e.setze('5', x, y + 1); }
  }
  riss(e, 24, 9, 9, z); riss(e, 80, 15, 8, z); riss(e, 10, 28, 6, z);
  /* Arbeitsfläche in der Mitte: frisch geschnittene Blöcke, einer ist schon herausgebrochen */
  e.px('q', 35, 13, 27, 18);
  for (let x = 43; x < 61; x += 9) e.px('S', x, 13, 1, 18);
  e.px('S', 35, 21, 27, 1); e.px('s', 35, 13, 27, 1);
  e.px('W', 36, 14, 6, 1); e.px('W', 45, 14, 6, 1); e.px('W', 54, 14, 6, 1); e.px('W', 36, 22, 6, 1);
  e.px('s', 44, 22, 18, 9); e.px('S', 44, 22, 18, 2); e.px('5', 44, 24, 18, 2); e.px('S', 60, 24, 2, 7);
  for (const x of [37, 39, 41, 46, 48, 50, 55, 57, 59]) e.setze('S', x, 17);          // Keillöcher
  /* Kanten der Stufen: vorn im Licht (mit Lücken, damit es nicht wie ein gezeichneter Rahmen aussieht), darunter Schatten */
  for (const [x, y, b] of [[1, 7, 33], [62, 13, 33], [0, 26, 19]]) {
    for (let i = 0; i < b; i++) { e.setze((i * 7 + y) % 11 < 8 ? 'W' : 'q', x + i, y); e.setze((i * 5 + y) % 13 < 10 ? 'S' : '5', x + i, y + 1); }
  }
  for (let x = 0; x < 96; x++) { const y = profilBei(oben, x) + 8; if ('s5'.includes(e.hole(x, y) || '-')) e.setze('S', x, y); }
  /* Seiten der Stufen: rechte Seite hell, linke dunkel mit Schlagschatten in die Nische */
  e.px('q', 33, 8, 1, 25); e.px('q', 32, 9, 1, 5); e.px('q', 32, 22, 1, 6);
  e.px('S', 62, 14, 1, 22); e.px('5', 63, 15, 2, 21);
  e.px('q', 18, 27, 1, 12);
  /* linke Kante der Wand im Schatten */
  for (let y = -12; y < 40; y++) for (let x = 0; x < 3; x++) if ('s5q'.includes(e.hole(x, y) || '-') && y > profilBei(oben, x) + 5) e.setze(x < 2 ? 'S' : '5', x, y);
  e.zeichne(c);
  /* Gras hängt über die Kante */
  for (const x of [6, 20, 33, 50, 66, 80]) { const y = profilBei(oben, x); p(c, gr.G, x, y + 4, 1, 3); p(c, gr.g, x + 1, y + 5, 1, 2); }
  halme(c, 15, -18, jz); halme(c, 38, -18, jz); halme(c, 66, -11, jz);

  /* Geröll am Fuß der Wand */
  for (const [x, y, b, h] of [[20, 37, 6, 4], [27, 35, 4, 3], [36, 31, 5, 4], [43, 32, 4, 3], [50, 30, 6, 4], [91, 37, 4, 3], [2, 41, 5, 3]]) brocken(c, x, y, b, h);

  /* --- fertige Quader links vorn, einer mit Keillöchern --- */
  quader(c, 3, 50, 15, 11); quader(c, 19, 51, 14, 11);
  quader(c, 9, 41, 15, 11);
  for (let x = 12; x < 22; x += 3) p(c, 'z', x, 43, 1, 1);
  /* Schlägel lehnt am Stapel */
  for (let i = 0; i < 12; i++) { p(c, 'k', 33 + (i >> 2), 48 + i, 3, 1); p(c, 'H', 34 + (i >> 2), 48 + i, 1, 1); }
  p(c, 'k', 30, 45, 9, 5); p(c, 'I', 31, 46, 7, 3); p(c, 'i', 32, 46, 5, 1); p(c, 'E', 31, 48, 7, 1);

  /* --- Dreibein-Hebezeug rechts: drei zusammengebundene Stangen, Flaschenzug, Haspel; darunter der Schlitten --- */
  const hx = HEBEZEUG.x;
  /* hinteres Bein (steht weiter hinten, liegt im Schatten) */
  const hinten = ebene(hx - 4, -2, 20, 44);
  bein(hinten, hx + 1, 4, hx + 5, 35, 'N', 'B', 'n');
  hinten.umriss();
  hinten.zeichne(c);
  brocken(c, hx + 3, 35, 5, 3);
  /* Schlitten aus zwei Kufen und Querhölzern */
  p(c, 'k', hx - 12, 55, 25, 4); p(c, 'b', hx - 11, 56, 23, 1); p(c, 'B', hx - 11, 57, 23, 1);
  p(c, 'k', hx - 13, 53, 3, 3); p(c, 'b', hx - 12, 54, 1, 1); p(c, 'k', hx + 11, 53, 3, 3); p(c, 'e', hx + 12, 54, 1, 1);
  for (const x of [hx - 8, hx - 1, hx + 6]) { p(c, 'k', x, 53, 3, 3); p(c, 'H', x + 1, 54, 1, 1); }
  p(c, 'k', hx - 10, 59, 3, 2); p(c, 'k', hx + 8, 59, 3, 2);
  /* die beiden vorderen Beine, oben gekreuzt und mit Seil umwickelt */
  const k = ebene(hx - 20, -6, 42, 70);
  bein(k, hx + 2, -3, hx - 15, 61, 'B', 'b', 'H');
  bein(k, hx - 1, -3, hx + 15, 61, 'B', 'b', 'H');
  k.px('t', hx - 3, 3, 7, 5);
  for (const y of [4, 6]) k.px('T', hx - 3, y, 7, 1);
  k.umriss();
  k.zeichne(c);
  /* Keile an den Füßen */
  brocken(c, hx - 20, 60, 4, 3); brocken(c, hx + 17, 60, 4, 3);
  /* Flaschenzug hängt an der Spitze */
  p(c, 'k', hx - 2, 8, 5, 7); p(c, 'B', hx - 1, 9, 3, 5); p(c, 'I', hx, 10, 1, 3); p(c, 'i', hx, 10, 1, 1);
  /* Haspel am rechten Bein: Trommel mit aufgewickeltem Seil und Kurbel; das Zugseil läuft am Bein hinauf */
  for (let y = 5; y < 40; y++) p(c, 'A', Math.round(hx + 3.5 + (y + 3) * 0.25), y, 1, 1);
  p(c, 'k', hx + 13, 39, 7, 8); p(c, 'B', hx + 14, 40, 5, 6);
  p(c, 't', hx + 14, 41, 5, 1); p(c, 'T', hx + 14, 42, 5, 1); p(c, 't', hx + 14, 43, 5, 1); p(c, 'T', hx + 14, 44, 5, 1);
  p(c, 'k', hx + 20, 41, 4, 3); p(c, 'I', hx + 20, 42, 3, 1); p(c, 'k', hx + 21, 43, 3, 5); p(c, 'I', hx + 22, 43, 1, 4);

  if (!frei) kranlast(c, 0);
}

/* ---------------------------------------------------------------- Lehmgrube */

const SCHAUFEL = [
  '.kkkkk.',
  'kHHHHHk',
  '.kkHkk.',
  '..kHk..',
  '..kbk..',
  '..kHk..',
  '..kHk..',
  '..kbk..',
  '..kHk..',
  '..kHk..',
  '..kbk..',
  '.kkHkk.',
  'kIiiiIk',
  'kIiiIIk',
  'kIiiIIk',
  '.kIIIk.',
  '..kkk..'
];

/** Die Pfütze in der Grube (auch für das Glitzern gebraucht). */
const PFUETZE = { x: 11, y: 32, b: 17, h: 7 };

function zeichneLehmgrube(c, info) {
  const z = festerZufall(83);
  const jz = jzAus(info.variante);
  const e = ebene(-3, -3, 70, 70);
  const alle = fn => { for (let y = -3; y < 67; y++) for (let x = -3; x < 67; x++) fn(x, y); };

  /* Aushub rund um die Grube: unregelmäßiger Fleck Erde, der Rand ist gerastert (kein harter Kasten) */
  e.ellipse('e', 23, 28, 22, 26); e.ellipse('e', 41, 29, 22, 28); e.ellipse('e', 31, 40, 29, 22); e.ellipse('e', 38, 19, 22, 18);
  const weg = [];
  alle((x, y) => { if (e.hole(x, y) && ((x + y) & 1) && !(e.hole(x - 1, y) && e.hole(x + 1, y) && e.hole(x, y - 1) && e.hole(x, y + 1))) weg.push(x, y); });
  for (let i = 0; i < weg.length; i += 2) e.setze(null, weg[i], weg[i + 1]);
  const zr = festerZufall(84);
  e.jedes('e', () => (zr() < 0.07 ? 'd' : zr() < 0.04 ? 'P' : jz === 3 && zr() < 0.1 ? '0' : null));

  /* die Grube selbst: vorn bleibt mehr Rand stehen als hinten */
  e.ellipse('R', 23, 26, 17, 20); e.ellipse('R', 41, 27, 17, 22); e.ellipse('R', 31, 38, 24, 16); e.ellipse('R', 38, 17, 17, 12);
  /* Rückwand, Spalte für Spalte: Grasnarbe, Mutterboden, dann die Tonschichten, unten ein Schattenstrich */
  const schichten = 'kDDddorrrrRRN';
  const kante = {};
  for (let x = -3; x < 67; x++) {
    let y = -3;
    while (y < 67 && e.hole(x, y) !== 'R') y++;
    if (y >= 67) continue;
    kante[x] = y;
    for (let i = 0; i < schichten.length; i++) if (e.hole(x, y + i) === 'R') e.setze(schichten[i], x, y + i);
  }
  const sohle = (x, y) => kante[x] !== undefined && y >= kante[x] + schichten.length && e.hole(x, y) === 'R';
  /* Linsen und Wurzeln in der Wand */
  for (const [x, y, l] of [[14, 15, 9], [28, 13, 12], [44, 14, 9], [20, 17, 7]]) for (let i = 0; i < l; i++) if (e.hole(x + i, y) === 'r') e.setze('R', x + i, y);
  for (const [x, y, l] of [[22, 12, 4], [36, 11, 5], [48, 12, 3], [31, 15, 3]]) for (let i = 0; i < l; i++) if ('rR'.includes(e.hole(x + i, y) || '-')) e.setze('o', x + i, y);
  for (const x of [17, 27, 40, 50]) if (kante[x] !== undefined) { e.setze('d', x, kante[x] + 3); e.setze('d', x, kante[x] + 4); e.setze('D', x + 1, kante[x] + 3); }

  /* Sohle: hinten rechts eine abgestochene Stufe aus festem Ton, davor links eine niedrigere */
  const stufe = (x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (sohle(x, y)) e.setze(sohle(x, y - 1) || e.hole(x, y - 1) === 'r' || e.hole(x, y - 1) === 'o' ? 'r' : 'r', x, y);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) if (e.hole(x, y) === 'r' && e.hole(x, y - 1) !== 'r' && e.hole(x, y - 1) !== 'o') { e.setze('o', x, y); break; }
      if (sohle(x, y1 + 3)) e.setze('N', x, y1 + 3);                                  // Schatten am Fuß der Stufe
    }
    for (let y = y0 + 1; y <= y1 + 3; y++) if (sohle(x0 - 1, y)) e.setze('N', x0 - 1, y);                          // Schatten nach links
  };
  stufe(34, 58, 18, 30);
  stufe(27, 33, 26, 33);
  for (const x of [38, 44, 50]) { e.px('R', x, 26, 1, 5); e.px('o', x + 1, 26, 1, 3); }         // Spatenstiche
  e.px('R', 45, 31, 6, 2); e.px('N', 45, 33, 6, 1);                                             // hier fehlt schon ein Ballen
  /* nasser Schlamm um die Pfütze und vorn rechts */
  const nass = (mx, my, rx, ry) => { for (let y = Math.floor(my - ry); y <= my + ry; y++) for (let x = Math.floor(mx - rx); x <= mx + rx; x++) { const dx = (x - mx) / rx, dy = (y - my) / ry; if (dx * dx + dy * dy <= 1 && sohle(x, y)) e.setze('9', x, y); } };
  nass(19, 36, 11, 5.5); nass(14, 44, 5, 3); nass(46, 48, 8, 3);
  for (const [x, y, l] of [[24, 42, 5], [38, 41, 4], [16, 48, 4], [50, 44, 4], [14, 26, 4], [20, 22, 3]]) for (let i = 0; i < l; i++) if (sohle(x + i, y)) e.setze('r', x + i, y);
  /* Wände an den Seiten: links im Licht, rechts im Schatten; vorn die helle Kante des Randes */
  for (let y = 0; y < 60; y++) {
    let x0 = -3; while (x0 < 67 && !sohle(x0, y)) x0++;
    if (x0 >= 67) continue;
    let x1 = 66; while (x1 > x0 && !sohle(x1, y)) x1--;
    if (e.hole(x0 - 1, y) === 'e' || e.hole(x0 - 1, y) === 'd' || e.hole(x0 - 1, y) === 'P') { e.setze('o', x0, y); if (sohle(x0 + 1, y)) e.setze('r', x0 + 1, y); }
    if ('edP'.includes(e.hole(x1 + 1, y) || '-')) { e.setze('N', x1, y); if (sohle(x1 - 1, y)) e.setze('N', x1 - 1, y); }
  }
  alle((x, y) => { if ('ed'.includes(e.hole(x, y) || '-') && kante[x] !== undefined && y > kante[x] + 12 && 'R9rN'.includes(e.hole(x, y - 1) || '-')) e.setze('P', x, y); });
  e.zeichne(c);

  /* Erdklumpen und Steinchen auf dem Aushub, Büschel am Rand */
  for (const [x, y] of [[8, 9], [46, 2], [59, 40], [4, 36], [20, 58], [44, 59], [60, 20], [28, 2]]) { p(c, 'P', x, y, 2, 1); p(c, 'd', x, y + 1, 2, 1); }
  halme(c, 3, 18, jz); halme(c, 59, 9, jz); halme(c, 61, 48, jz); halme(c, 1, 46, jz); halme(c, 14, 3, jz);
  if (jz < 2) { p(c, '1', 60, 5, 1, 1); p(c, 'W', 15, -1, 1, 1); }                  // Blüten nur im Frühling und Sommer

  /* Pfütze */
  const w = ebene(PFUETZE.x - 2, PFUETZE.y - 2, PFUETZE.b + 4, PFUETZE.h + 4);
  w.ellipse('C', PFUETZE.x + 8, PFUETZE.y + 3, 8, 3);
  w.ellipse('C', PFUETZE.x + 4, PFUETZE.y + 4, 4, 2.5);
  w.umriss('N');
  w.kanten('C', 'c', null, 'N');
  if (jz === 3) { w.jedes('C', () => 'l'); w.jedes('c', () => 'W'); }               // im Winter zugefroren
  w.zeichne(c);
  if (jz === 3) { p(c, 'W', PFUETZE.x + 8, PFUETZE.y + 2, 5, 1); p(c, 'c', PFUETZE.x + 5, PFUETZE.y + 4, 2, 1); p(c, 'c', PFUETZE.x + 7, PFUETZE.y + 3, 1, 1); p(c, 'c', PFUETZE.x + 11, PFUETZE.y + 4, 3, 1); }
  else { p(c, 'l', PFUETZE.x + 9, PFUETZE.y + 2, 4, 1); p(c, 'c', PFUETZE.x + 4, PFUETZE.y + 4, 3, 1); }

  /* abgestochene Tonballen auf der Sohle */
  for (const [x, y] of [[41, 36], [47, 39], [42, 41], [12, 43]]) { p(c, 'k', x, y, 7, 5); p(c, 'o', x + 1, y + 1, 5, 1); p(c, 'r', x + 1, y + 2, 5, 2); p(c, 'R', x + 1, y + 3, 1, 1); }

  /* Bohlen-Rampe von vorn in die Grube (hier gehen die Arbeiter hinein): zwei Längsbalken, darauf quer
     genagelte Bretter wie Stufen. Unten (vorn, im Licht) hell, oben (tief in der Grube) im Schatten. */
  p(c, 'N', 24, 44, 2, 10); p(c, 'N', 26, 42, 12, 2);                // Schatten unter dem Ende der Rampe
  p(c, 'k', 26, 43, 12, 21); p(c, 'k', 25, 50, 14, 14);
  const bretter = [['B', 'n'], ['n', 'b'], ['b', 'b'], ['b', 'H'], ['b', 'H']];
  bretter.forEach(([f, kante], i) => {
    const y = 44 + i * 4, schmal = y < 50 ? 1 : 0;                   // die Rampe wird zur Grube hin schmaler
    p(c, f, 26 + schmal, y, 12 - schmal * 2, 3);
    p(c, kante, 26 + schmal, y, 12 - schmal * 2, 1);                // Vorderkante des Bretts im Licht
    p(c, i < 2 ? 'N' : 'B', 26 + schmal, y + 2, 1, 1);
    p(c, 'e', 36 - schmal, y + 1, 1, 1);
    p(c, 'I', 28 + schmal, y + 1, 1, 1); p(c, 'I', 35 - schmal, y + 1, 1, 1);   // Nägel
  });
  p(c, 'k', 25, 63, 14, 1);

  /* Tonhaufen rechts vorn, die Schaufel steckt darin */
  spr(c, SCHAUFEL, 50, 35);
  const hf = ebene(40, 44, 26, 22);
  hf.ellipse('r', 53, 60, 9.5, 8);
  hf.ellipse('r', 47, 62, 5, 4);
  hf.px(null, 40, 64, 26, 4);
  hf.umriss();
  hf.kanten('r', 'o', 'R');
  hf.jedes('r', (x, y) => ((x - 53) * 0.6 - (y - 58) > 3 ? 'o' : (x - 53) * 0.6 - (y - 58) < -4 ? 'R' : null));
  for (const [x, y] of [[50, 58], [56, 61], [47, 61], [53, 55]]) { hf.setze('R', x, y); hf.setze('o', x + 1, y - 1); }
  hf.zeichne(c);

  /* Körbe voll Ton links vorn */
  spr(c, KORB, 4, 51, { ersetze: KORB_TON });
  spr(c, KORB, 13, 55, { ersetze: KORB_TON });
  halme(c, 1, 62, jz);
}

/* ---------------------------------------------------------------- Mine */

const LORE = [
  '....kkkk..kkkk....',
  '..kkEzEEkkRzEEkk..',
  '.kEzREEzEEoEzEREk.',
  'kkkkkkkkkkkkkkkkkk',
  'kHHHHHHHHHHHHHHHHk',
  'kbbbekbbbbekbbbbek',
  'kEEEEEEEEEEEEEEEEk',
  'kbbbekbbbbekbbbbek',
  'kBBBBkBBBBBkBBBBBk',
  'kkkkkkkkkkkkkkkkkk',
  '..kkkk......kkkk..',
  '.kBbbBk....kBbbBk.',
  'kBbIIbBk..kBbIIbBk',
  'kBbIIbBk..kBbIIbBk',
  '.kBbbBk....kBbbBk.',
  '..kkkk......kkkk..'
];
const PICKEL = [
  '..kkkkkkk..',
  '.kIiiiiiIk.',
  'kIkkkHkkkIk',
  'kIk.kHk.kIk',
  '.k..kbk..k.',
  '....kHk....',
  '....kHk....',
  '....kbk....',
  '....kHk....',
  '....kHk....',
  '....kbk....',
  '....kkk....'
];

/** Die Laterne am Stollen (auch für das Flackern gebraucht). */
const LATERNE = { x: 46, y: 37 };

function zeichneMine(c, info) {
  const z = festerZufall(97);
  const jz = jzAus(info.variante), gr = GRAS[jz];
  /* Umriss der Felskuppe: links eine Schulter, dann der Gipfel, rechts fällt sie in Stufen ab */
  const oben = [[1, 13], [3, 8], [8, 5], [12, -3], [16, -8], [21, -16], [26, -20], [37, -21], [44, -18], [48, -11], [53, -8], [56, 0], [60, 4], [62, 12]];

  const e = ebene(-2, -25, 68, 91);
  felsForm(e, oben, 63, 64, 's');
  /* Oberseite (von oben gesehen): heller Fels, darauf Gras */
  const zg = festerZufall(98);
  for (let x = 1; x < 63; x++) {
    const y0 = profilBei(oben, x);
    const gras = (x >= 20 && x < 48) ? 6 + ((x * 5) % 3) : (x >= 4 && x < 12) || (x >= 53 && x < 60) ? 3 + (x % 2) : 0;
    for (let y = y0; y < y0 + 8; y++) e.setze('q', x, y);
    for (let y = y0; y < y0 + gras; y++) e.setze(zg() < 0.18 ? gr.G : zg() < 0.1 ? gr.h : jz === 3 && zg() < 0.14 ? '0' : gr.g, x, y);
    if (gras) e.setze('d', x, y0 + gras);
  }
  e.umriss();
  /* Wand: Gesteinsbänder, Fugen mit Relief, Schatten links und am Fuß */
  band(e, 8, 6, 18, 4); band(e, 30, -2, 22, 3); band(e, 2, 22, 20, 4); band(e, 42, 14, 20, 4);
  band(e, 44, 30, 18, 4); band(e, 2, 40, 16, 4); band(e, 46, 46, 16, 3);
  for (const [x, y, b] of [[10, 17, 9], [27, 8, 10], [47, 11, 7], [4, 34, 9], [49, 36, 9], [50, 53, 8], [5, 55, 8], [30, 20, 8]]) absatz(e, x, y, b);
  for (const [x, y, l] of [[16, 3, 14], [34, 0, 11], [7, 24, 13], [52, 19, 14], [57, 40, 12], [9, 44, 9], [43, 3, 8], [24, 12, 9]]) riss(e, x, y, l, z);
  for (let x = 1; x < 63; x++) {
    const y = profilBei(oben, x) + 8;
    if ('s5'.includes(e.hole(x, y) || '-')) e.setze('S', x, y);                 // Schattenstrich unter der Oberkante
    if (e.hole(x, y - 1) === 'q') e.setze('W', x, y - 1);
  }
  for (let y = -10; y < 64; y++) for (let x = 1; x < 4; x++) if ('s5q'.includes(e.hole(x, y) || '-') && y > profilBei(oben, x) + 8) e.setze(x < 3 ? 'S' : '5', x, y);
  for (let y = 12; y < 64; y++) if ('s5'.includes(e.hole(61, y) || '-')) e.setze('q', 61, y);
  e.px('S', 2, 62, 60, 1); e.px('z', 2, 63, 60, 1);
  e.zeichne(c);
  /* Brocken und Büschel auf der Kuppe */
  halme(c, 31, -15, jz); halme(c, 24, -17, jz); halme(c, 40, -18, jz); halme(c, 6, 7, jz); halme(c, 56, 2, jz);
  for (const x of [22, 31, 41]) { const y = profilBei(oben, x) + 7; p(c, gr.G, x, y, 1, 3); p(c, gr.g, x + 1, y + 1, 1, 2); }

  /* --- Stollen: dunkles Loch, weiter hinten ein zweiter Türstock, Bohlenweg --- */
  p(c, 'x', 24, 34, 16, 30);
  p(c, 'N', 27, 42, 10, 2); p(c, 'N', 27, 42, 2, 18); p(c, 'N', 35, 42, 2, 18);
  p(c, 'z', 25, 60, 14, 4); p(c, 'E', 27, 62, 10, 2);
  for (let y = 60; y < 64; y += 2) p(c, 'B', 28, y, 8, 1);
  /* Verbau über dem Sturz: kurze Bohlen halten das Gestein */
  p(c, 'k', 20, 24, 24, 7);
  for (let x = 21; x < 43; x += 4) { p(c, 'b', x, 25, 3, 5); p(c, 'e', x + 2, 25, 1, 5); p(c, 'B', x, 29, 3, 1); }
  /* Türstock: zwei Stempel und der Sturzbalken */
  for (const x of [19, 39]) {
    p(c, 'k', x, 35, 6, 29);
    p(c, 'B', x + 1, 35, 1, 28); p(c, 'b', x + 2, 35, 2, 28); p(c, 'H', x + 4, 35, 1, 28);
    for (let y = 40; y < 62; y += 7) p(c, 'B', x + 2, y, 1, 3);
  }
  p(c, 'k', 16, 29, 32, 7);
  p(c, 'H', 17, 30, 30, 1); p(c, 'b', 17, 31, 30, 3); p(c, 'B', 17, 34, 30, 1);
  for (const x of [17, 44]) { p(c, 'H', x, 30, 3, 5); p(c, 'Y', x + 1, 31, 1, 3); p(c, 'k', x + (x === 17 ? 3 : -1), 30, 1, 5); }
  for (let x = 24; x < 42; x += 7) p(c, 'B', x, 32, 4, 1);
  /* Kopfbänder in den Ecken */
  for (let i = 0; i < 4; i++) { p(c, 'b', 25 + i, 39 - i, 2, 1); p(c, 'k', 25 + i, 40 - i, 2, 1); p(c, 'b', 37 - i, 39 - i, 2, 1); p(c, 'k', 37 - i, 40 - i, 2, 1); }

  /* Laterne am rechten Stempel */
  p(c, 'k', 44, 35, 5, 1); p(c, 'k', 47, 35, 1, 2);
  p(c, 'k', LATERNE.x - 1, LATERNE.y, 5, 7); p(c, 'A', LATERNE.x, LATERNE.y + 1, 3, 1); p(c, 'A', LATERNE.x, LATERNE.y + 5, 3, 1);
  p(c, 'Q', LATERNE.x, LATERNE.y + 2, 3, 3); p(c, 'Z', LATERNE.x + 1, LATERNE.y + 3, 1, 2);

  /* --- vor der Wand: Lore mit Erz rechts, Körbe und Pickel links, Abraum --- */
  spr(c, LORE, 45, 48);
  p(c, 'i', 51, 49, 1, 1); p(c, 'o', 57, 50, 1, 1);
  spr(c, PICKEL, 8, 43);
  spr(c, KORB, 1, 54, { ersetze: KORB_ERZ });
  spr(c, KORB, 9, 56, { ersetze: KORB_ERZ });
  p(c, 'o', 4, 55, 1, 1); p(c, 'i', 13, 57, 1, 1);
  brocken(c, 0, 49, 5, 4, 's', 'E', 'z'); brocken(c, 39, 60, 5, 4, 's', 'E', 'z');
  p(c, 'R', 40, 61, 1, 1);
}

/* ====================================================================== 4 Bewegung und Anmeldung */

/* Läuft der Betrieb gerade? Wird höchstens alle 5 Takte neu gefragt (spart Rechenzeit).
   Ohne Spielzustand (Prüfseite) gilt der Betrieb als laufend. */
const laufMerker = new WeakMap();
function laeuft(geb, z) {
  if (!z) return true;
  const takt = z.zeit.takt;
  let m = laufMerker.get(geb);
  if (!m || takt - m.takt >= 5 || takt < m.takt) {
    let an = false;
    try { an = !!betriebZustand(z, geb).laeuft; } catch { an = false; }
    m = { takt, an };
    laufMerker.set(geb, m);
  }
  return m.an;
}

/** Ruhiger Rauch: drei kleine Wölkchen steigen von (x, y) auf und treiben mit dem Wind langsam nach rechts. */
function rauch(c, x, y, t, versatz) {
  for (let i = 0; i < 3; i++) {
    const a = (t * 0.2 + i / 3 + versatz) % 1;            // Lebenslauf eines Wölkchens, 0 … 1 in 5 Sekunden
    if (a > 0.9) continue;
    const gross = a < 0.2 ? 2 : 3;
    p(c, a < 0.55 ? '4' : 'q', x - 1 + Math.round(a * a * 6), y - 2 - Math.round(a * 13), gross, a > 0.7 ? 2 : gross);
  }
}

registriereGebaeude('weizenfeld', {
  hoehe: 6, rand: 2,
  zeichne: zeichneWeizenfeld,
  variante: feldVariante
  /* keine Bewegung: Weizen steht still */
});

registriereGebaeude('weinberg', {
  hoehe: 6, rand: 2,
  zeichne: zeichneWeinberg,
  variante: feldVariante
});

registriereGebaeude('olivenhain', {
  hoehe: 4, rand: 2,
  zeichne: zeichneOlivenhain,
  variante: feldVariante,
  animation(c, geb, t, z) {
    if (z && zeitInfo(z).nacht) return;
    /* Das Laub schimmert: je Baum blitzt ab und zu ein silbriges Blatt auf (zwei Pixel, wechselt alle paar Sekunden) */
    let nr = 0;
    c.fillStyle = OLIV_SILBER;
    for (const [y, xs] of OLIVEN_REIHEN) {
      for (const x of xs) {
        const i = Math.floor(t * 0.4 + nr * 2.3 + geb.id * 0.7) % 9;
        if (i < OLIVEN_GLANZ.length) c.fillRect(x + OLIVEN_GLANZ[i][0], y - 16 + OLIVEN_GLANZ[i][1], 2, 1);
        nr++;
      }
    }
  }
});

registriereGebaeude('holzfaeller', {
  hoehe: 14, rand: 4,
  zeichne: zeichneHolzfaeller,
  variante: (geb, z) => jzText(z),
  licht: [{ x: 11, y: 42, r: 9 }],
  animation(c, geb, t, z) {
    if (laeuft(geb, z)) rauch(c, RAUCHLOCH.x, RAUCHLOCH.y, t, geb.id * 0.37);
  }
});

registriereGebaeude('steinbruch', {
  hoehe: 24, rand: 4,
  zeichne: zeichneSteinbruch,
  /* Läuft der Betrieb, hängt die Last nicht im festen Bild, sondern wird bewegt gezeichnet. */
  variante(geb, z) { return (laeuft(geb, z) ? 'frei' : 'last') + jzText(z); },
  animation(c, geb, t, z) {
    if (!laeuft(geb, z)) return;
    /* Block wird langsam gehoben und wieder abgesetzt (eine Runde ≈ 12 Sekunden) */
    const welle = Math.sin(t * 0.52 + geb.id * 1.7);
    kranlast(c, Math.round(Math.max(0, welle) * 9));
  }
});

registriereGebaeude('lehmgrube', {
  hoehe: 4, rand: 4,
  zeichne: zeichneLehmgrube,
  variante: (geb, z) => jzText(z),
  animation(c, geb, t, z) {
    if (z && (zeitInfo(z).nacht || zeitInfo(z).jahreszeit === 3)) return;      // nachts dunkel, im Winter zugefroren
    /* Wasser glitzert: ein heller Punkt wandert langsam über die Pfütze */
    const schritt = Math.floor(t * 1.2 + geb.id * 3) % 9;
    if (schritt < 5) p(c, 'W', PFUETZE.x + 5 + schritt * 2, PFUETZE.y + 2 + (schritt & 1), 2, 1);
  }
});

registriereGebaeude('mine', {
  hoehe: 26, rand: 4,
  zeichne: zeichneMine,
  variante: (geb, z) => jzText(z),
  licht: [{ x: LATERNE.x + 1, y: LATERNE.y + 3, r: 12 }],
  animation(c, geb, t) {
    /* Laterne flackert ruhig */
    const f = Math.floor(t * 3 + geb.id) % 5;
    if (f === 1) p(c, 'Z', LATERNE.x, LATERNE.y + 2, 3, 2);
    else if (f === 3) { p(c, 'Q', LATERNE.x + 1, LATERNE.y + 3, 1, 2); p(c, 'Z', LATERNE.x + 1, LATERNE.y + 2, 1, 1); }
  }
});
