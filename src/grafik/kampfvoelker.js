/* Völker-Looks für das Kampfbild (KONZEPT 7 und 13.5): Jedes der 20 Völker hat eigene Farben für Dächer, Banner und
   die Kleidung seiner Krieger, dazu je Kulturkreis ein bis zwei typische Bauten (Halle und Blickfang).

   Alles steht in einer kleinen Tabelle (VOLK_LOOK, KREISE); der Code kennt keine Sonderfälle je Volk.
   Farben sind Zeichen der Palette (grafik/palette.js):
     dach   [hell, mittel, dunkel]  ersetzt die Ziegelfarben o, r, R der Dorf-Gebäude (Haus, Taverne, Forum)
     banner [Grund, Zeichen]        Fahnen am Tor, Wimpel, Decken der Elefanten, Kasten der Streitwagen
     kleid  [hell, mittel, dunkel]  Gewand und Schild der Krieger (ersetzt deren Blau bzw. Rot)
     haut   [Aussehen …]            welche Gesichter (figuren.js AUSSEHEN, nur Männer) vorkommen
     pferd  [Fell, dunkel, Glanz, Mähne]  (wenn das Volk eigene Pferde hat)
     bauten [Halle, Blickfang]      überschreibt die Bauten des Kulturkreises

   Die Bauten selbst sind eigene Zeichnungen (Zeichenfunktionen unten), je 4 × 4 Kacheln groß. Die Halle steht in der
   Siedlung oben rechts, der Blickfang unten rechts (grafik/kampfszene.js). 'forum' und 'zypressen' benutzen die
   Gebäude des Dorfs. */

import { PAL } from './palette.js';

export const KREISE = {
  italisch: { name: 'italisch', bauten: ['forum', 'zypressen'] },
  griechisch: { name: 'griechisch', bauten: ['tempel', 'standbild'] },
  aegyptisch: { name: 'ägyptisch-nubisch', bauten: ['pylon', 'obelisken'] },
  punisch: { name: 'punisch', bauten: ['stufentempel', 'palmen'] },
  orientalisch: { name: 'orientalisch', bauten: ['saeulenhalle', 'feueraltar'] },
  keltisch: { name: 'keltisch-germanisch', bauten: ['langhaus', 'rundhaeuser'] },
  steppe: { name: 'Steppe', bauten: ['jurte', 'pfaehle'] }
};

const L = (kreis, dach, banner, kleid, mehr = {}) => ({ kreis, dach, banner, kleid, haut: [0, 2, 4, 6], ...mehr });
const DUNKEL = [2, 6], HELL = [0, 4];

export const VOLK_LOOK = {
  etrusker: L('italisch', ['o', 'r', 'R'], ['n', 'y'], ['6', 'u', 'U']),
  roemer: L('italisch', ['o', 'r', 'R'], ['u', 'a'], ['W', 'q', 's']),
  illyrer: L('keltisch', ['T', 'b', 'B'], ['X', 'q'], ['S', 'z', 'x']),
  gallier: L('keltisch', ['y', 'Y', 'A'], ['7', 'y'], ['L', '7', 'J'], { haut: HELL }),
  iberer: L('keltisch', ['e', 'd', 'D'], ['R', 'W'], ['q', 's', 'S']),
  britannier: L('keltisch', ['w', 'y', 'Y'], ['C', 'W'], ['u', 'U', 'X'], { haut: HELL }),
  numider: L('punisch', ['t', 'T', 'b'], ['y', 'N'], ['p', 'P', 'e'], { haut: DUNKEL, pferd: ['n', 'N', 'b', 'x'], bauten: ['jurte', 'palmen'] }),
  thraker: L('keltisch', ['H', 'b', 'B'], ['V', 'q'], ['2', '3', 'V']),
  phoenizier: L('punisch', ['p', 'P', '5'], ['v', 'a'], ['1', 'v', 'V']),
  germanen: L('keltisch', ['Y', 'A', 'n'], ['N', 'W'], ['8', 'b', 'B'], { haut: HELL }),
  daker: L('keltisch', ['T', 'b', 'n'], ['j', 'q'], ['L', 'O', 'j']),
  griechen: L('griechisch', ['o', 'r', 'R'], ['u', 'W'], ['l', 'c', 'C']),
  nabataeer: L('orientalisch', ['1', 'o', 'r'], ['d', 'y'], ['o', 'e', 'd'], { haut: DUNKEL, bauten: ['felsfassade', 'palmen'] }),
  karthager: L('punisch', ['P', '5', 'S'], ['V', 'a'], ['a', 'A', 'N'], { haut: DUNKEL }),
  makedonen: L('griechisch', ['e', 'd', 'D'], ['m', 'a'], ['H', 'b', 'B']),
  nubier: L('aegyptisch', ['e', 'd', 'D'], ['a', 'x'], ['W', 't', 'T'], { haut: DUNKEL, bauten: ['pylon', 'pyramide'] }),
  armenier: L('orientalisch', ['s', 'S', 'z'], ['R', 'a'], ['h', 'g', 'G']),
  skythen: L('steppe', ['t', 'T', 'b'], ['a', 'N'], ['e', 'd', 'D'], { pferd: ['t', 'T', 'w', 'N'] }),
  aegypter: L('aegyptisch', ['w', 'y', 'Y'], ['c', 'a'], ['W', 'q', '5'], { haut: DUNKEL }),
  perser: L('orientalisch', ['l', 'c', 'C'], ['v', 'y'], ['3', 'v', 'V'], { pferd: ['q', 's', 'W', 'S'] })
};

const STANDARD = L('italisch', ['o', 'r', 'R'], ['u', 'q'], ['6', 'u', 'U']);

/** Look eines Volks (unbekannte Völker: blaue Krieger, Ziegeldächer wie bisher). → { id, kreis, dach, banner, kleid, haut, pferd?, bauten } */
export function lookVon(volkId) {
  const l = VOLK_LOOK[volkId] || STANDARD;
  return { id: VOLK_LOOK[volkId] ? volkId : 'standard', ...l, bauten: l.bauten || KREISE[l.kreis].bauten };
}

/* ------------------------------------------------------------------ Umfärben der Dorf-Gebäude */

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const umgefaerbt = new WeakMap();

/** Gibt das Bild mit den Dachfarben des Volks zurück (einmal gerechnet, dann gemerkt). bild = Leinwand eines Sprites. */
export function dachBild(bild, look) {
  if (!look || look.dach.join() === 'o,r,R') return bild;
  return umfaerben(bild, ['o', 'r', 'R'], look.dach);
}

/** Wachturm mit dem Banner des Volks statt des roten Banners Roms. */
export function turmBild(bild, look) {
  if (!look) return bild;
  const [f, g] = look.banner;
  return umfaerben(bild, ['m', 'M', 'a', 'A'], [f, f, g, g]);
}

function umfaerben(bild, von, nach) {
  let je = umgefaerbt.get(bild);
  if (!je) { je = new Map(); umgefaerbt.set(bild, je); }
  const schluessel = von.join() + '>' + nach.join();
  if (je.has(schluessel)) return je.get(schluessel);
  const l = document.createElement('canvas');
  l.width = bild.width; l.height = bild.height;
  const c = l.getContext('2d');
  c.drawImage(bild, 0, 0);
  try {
    const d = c.getImageData(0, 0, l.width, l.height), p = d.data;
    const a = von.map(z => rgb(PAL[z])), b = nach.map(z => rgb(PAL[z]));
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      for (let k = 0; k < a.length; k++) {
        if (p[i] === a[k][0] && p[i + 1] === a[k][1] && p[i + 2] === a[k][2]) { p[i] = b[k][0]; p[i + 1] = b[k][1]; p[i + 2] = b[k][2]; break; }
      }
    }
    c.putImageData(d, 0, 0);
  } catch (fehler) { /* ohne Pixelzugriff bleibt das Bild, wie es ist */ }
  je.set(schluessel, l);
  return l;
}

/* ------------------------------------------------------------------ Typische Bauten (eigene Zeichnungen)

   Jede Zeichenfunktion malt in Koordinaten der Grundfläche: (0, 0) = linke obere Ecke, 128 × 128 (4 × 4 Kacheln);
   Hohes ragt nach oben (negative y). Licht von oben rechts: rechte Seiten heller, linke dunkler.
   Sie gibt die Grundrisse für den Schatten zurück: [[x, y, breite, tiefe, höhe], …]. */

const BAU_B = 128, BAU_OBEN = 120, BAU_RAND = 70;      // Leinwand: links 70 für Schatten, oben 120 für Höhe

function px(c, x, y, b, h, z) { c.fillStyle = PAL[z] || z; c.fillRect(Math.round(x), Math.round(y), Math.round(b), Math.round(h)); }
/** Fläche mit dunkler Kontur. */
function kx(c, x, y, b, h, z) { px(c, x - 1, y - 1, b + 2, h + 2, 'k'); px(c, x, y, b, h, z); }
/** Dreieck (Giebel) mit Kontur: Spitze oben bei (mx, y0), Grundlinie bei y1 von x0 bis x1. */
function giebel(c, x0, x1, y0, y1, z, rand = 'k') {
  const mx = (x0 + x1) / 2;
  for (let y = y0; y <= y1; y++) {
    const w = (x1 - x0) * (y - y0) / Math.max(1, y1 - y0);
    px(c, mx - w / 2 - 1, y, w + 2, 1, rand);
    if (y > y0) px(c, mx - w / 2, y, w, 1, z);
  }
}
/** Ellipse aus Zeilen (für Rundhaus, Jurte, Brunnen). */
function ellipse(c, mx, my, rx, ry, z, rand = 'k') {
  for (let y = -ry - 1; y <= ry + 1; y++) {
    const w = rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5))));
    if (w <= 0) continue;
    px(c, mx - w - 1, my + y, w * 2 + 2, 1, rand);
  }
  for (let y = -ry; y <= ry; y++) {
    const w = rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5))));
    if (w > 0) px(c, mx - w, my + y, w * 2, 1, z);
  }
}
function saeule(c, x, y, h, hell, dunkel, kopf) {
  kx(c, x, y, 6, h, hell); px(c, x, y, 2, h, dunkel);
  kx(c, x - 1, y - 2, 8, 2, kopf || hell); kx(c, x - 1, y + h, 8, 2, kopf || hell);
}
function fahne(c, x, y, look, hoch = 26) {
  px(c, x - 1, y - hoch, 3, hoch, 'k'); px(c, x, y - hoch + 1, 1, hoch - 1, 'B');
  kx(c, x + 2, y - hoch + 1, 9, 7, look.banner[0]); px(c, x + 5, y - hoch + 3, 3, 3, look.banner[1]);
}
function zypresse(c, x, y, h = 34) {
  for (let j = 0; j < h; j++) {
    const w = Math.max(2, Math.round(6 * Math.sin(Math.PI * Math.min(1, (j + 3) / h))));
    px(c, x - w / 2 - 1, y - j, w + 2, 1, 'k'); px(c, x - w / 2, y - j, w, 1, j % 5 < 2 ? 'G' : 'j');
    px(c, x + w / 2 - 2, y - j, 1, 1, 'g');
  }
  px(c, x - 1, y, 3, 3, 'B');
}

const ZEICHNE = {
  tempel(c, look) {
    for (let i = 0; i < 3; i++) kx(c, 6 + i * 3, 104 + i * 7, 116 - i * 6, 7, i % 2 ? '5' : '4');
    kx(c, 14, 28, 100, 76, '5');                                   // Cella hinter den Säulen
    px(c, 52, 64, 24, 40, 'x');
    for (let i = 0; i < 7; i++) saeule(c, 12 + i * 17, 40, 62, '4', '5', 'q');
    kx(c, 8, 22, 112, 16, '4'); px(c, 8, 30, 112, 5, look.banner[0]);
    for (let x = 12; x < 118; x += 8) px(c, x, 31, 3, 3, look.banner[1]);
    kx(c, 10, -34, 108, 54, look.dach[1]);                         // Dachfläche
    for (let y = -30; y < 20; y += 5) px(c, 10, y, 108, 1, look.dach[2]);
    px(c, 10, -34, 108, 2, look.dach[0]);
    giebel(c, 6, 122, -2, 22, '4'); giebel(c, 24, 104, 6, 20, 'q', '5');
    kx(c, 61, -6, 6, 5, look.banner[1]); kx(c, 4, 18, 5, 5, look.banner[1]); kx(c, 119, 18, 5, 5, look.banner[1]);
    return [[6, 20, 116, 104, 70]];
  },
  standbild(c, look) {
    zypresse(c, 18, 110, 40); zypresse(c, 110, 110, 40);
    kx(c, 50, 92, 28, 20, '4'); px(c, 50, 92, 4, 20, '5'); kx(c, 46, 88, 36, 5, 'q'); kx(c, 46, 111, 36, 5, '5');
    /* Krieger aus Bronze mit Speer und Schild */
    kx(c, 58, 56, 12, 32, 'A'); px(c, 64, 56, 5, 32, 'a');
    kx(c, 59, 44, 10, 11, 'A'); px(c, 64, 45, 4, 9, 'a'); kx(c, 60, 39, 8, 4, look.banner[0]);
    kx(c, 52, 60, 8, 14, 'A'); px(c, 54, 62, 4, 10, 'a');
    px(c, 74, 22, 2, 66, 'k'); px(c, 74, 23, 1, 64, 'A'); px(c, 73, 18, 4, 5, 'i');
    return [[46, 88, 36, 28, 60], [52, 40, 20, 50, 30]];
  },
  pylon(c, look) {
    for (const [x0, x1] of [[4, 56], [72, 124]]) {
      for (let y = 10; y <= 110; y++) {
        const ein = Math.round((110 - y) * 0.09);
        px(c, x0 + ein - 1, y, x1 - x0 - ein * 2 + 2, 1, 'k');
        px(c, x0 + ein, y, x1 - x0 - ein * 2, 1, y % 14 < 2 ? 'Y' : 'y');
        px(c, x0 + ein, y, 4, 1, 'Y'); px(c, x1 - ein - 4, y, 3, 1, 'w');
      }
      kx(c, x0 + 8, 4, x1 - x0 - 16, 7, 'w'); px(c, x0 + 8, 9, x1 - x0 - 16, 2, 'Y');
      kx(c, x0 + 16, 34, x1 - x0 - 32, 40, 'Y'); px(c, x0 + 20, 40, x1 - x0 - 40, 4, look.banner[0]); px(c, x0 + 20, 52, x1 - x0 - 40, 4, look.banner[1]);
      fahne(c, x0 + 10, 4, look, 30);
    }
    kx(c, 56, 40, 16, 70, 'Y'); px(c, 59, 56, 10, 54, 'x'); kx(c, 54, 36, 20, 6, 'w'); px(c, 58, 38, 12, 2, look.banner[0]);
    return [[4, 70, 52, 40, 100], [72, 70, 52, 40, 100]];
  },
  obelisken(c, look) {
    for (const mx of [36, 92]) {
      kx(c, mx - 12, 100, 24, 10, 'Y'); px(c, mx - 12, 100, 24, 2, 'w');
      for (let y = 0; y < 100; y++) {
        const w = 10 - Math.round(y * 0.04);
        px(c, mx - w / 2 - 1, y, w + 2, 1, 'k'); px(c, mx - w / 2, y, w, 1, 'y'); px(c, mx - w / 2, y, 2, 1, 'Y'); px(c, mx + w / 2 - 2, y, 1, 1, 'w');
      }
      giebel(c, mx - 6, mx + 6, -9, 0, 'a');
      for (let y = 20; y < 90; y += 12) px(c, mx - 2, y, 4, 4, look.banner[0]);
    }
    return [[24, 100, 24, 10, 100], [80, 100, 24, 10, 100]];
  },
  pyramide(c, look) {
    for (let y = -30; y <= 104; y++) {
      const w = (y + 30) * 0.62;
      px(c, 64 - w / 2 - 1, y, w + 2, 1, 'k');
      px(c, 64 - w / 2, y, w, 1, (y + 30) % 9 < 1 ? 'D' : 'e');
      px(c, 64, y, w / 2, 1, (y + 30) % 9 < 1 ? 'e' : 'H');
    }
    giebel(c, 56, 72, -36, -26, 'a');
    kx(c, 52, 84, 24, 22, 'd'); px(c, 58, 92, 12, 14, 'x'); kx(c, 50, 80, 28, 5, 'e'); px(c, 54, 81, 20, 2, look.banner[0]);
    return [[22, 20, 84, 86, 110]];
  },
  stufentempel(c, look) {
    const stufen = [[6, 66, 116, 46, 'p'], [22, 34, 84, 34, 'p'], [38, 8, 52, 28, 'q']];
    for (const [x, y, b, h, z] of stufen) {
      kx(c, x, y, b, h, z); px(c, x, y, 3, h, 'P'); px(c, x, y, b, 3, 'W');
      px(c, x, y + h - 8, b, 3, look.banner[0]);
    }
    for (let i = 0; i < 6; i++) kx(c, 52 + i * 2, 98 + i * 3, 24 - i * 4, 3, 'P');
    px(c, 56, 80, 16, 18, 'x');
    kx(c, 52, -10, 24, 18, 'p'); px(c, 58, -4, 12, 12, 'x');
    for (const x of [50, 74]) { px(c, x, -18, 4, 9, 'k'); px(c, x + 1, -17, 2, 8, look.banner[1]); }
    return [[6, 66, 116, 50, 46], [22, 34, 84, 34, 78], [38, 8, 52, 28, 112]];
  },
  palmen(c) {
    const palme = (x, y, h, neig) => {
      for (let j = 0; j < h; j += 2) { const xx = x + Math.round(neig * j * j / (h * 4)); px(c, xx - 2, y - j - 2, 5, 3, 'k'); px(c, xx - 1, y - j - 1, 3, 2, j % 6 < 2 ? 'n' : 'b'); }
      const kx0 = x + Math.round(neig * h / 4), ky = y - h;
      for (const [dx, dy] of [[-16, 6], [-12, -6], [0, -10], [12, -6], [16, 6], [-6, 9], [7, 10]]) {
        const n = 12;
        for (let i = 0; i <= n; i++) {
          const fx = kx0 + dx * i / n, fy = ky + dy * i / n + (i * i) / 30;
          px(c, fx - 1, fy - 1, 3, 3, 'k');
        }
        for (let i = 0; i <= n; i++) {
          const fx = kx0 + dx * i / n, fy = ky + dy * i / n + (i * i) / 30;
          px(c, fx, fy, 2, 1, i % 3 ? '7' : 'G');
        }
      }
      px(c, kx0 - 2, ky - 1, 4, 4, 'Y');
    };
    palme(28, 110, 56, 0.8); palme(70, 96, 70, -0.6); palme(104, 118, 48, 0.4);
    return [[24, 104, 8, 8, 56], [66, 90, 8, 8, 70], [100, 112, 8, 8, 48]];
  },
  saeulenhalle(c, look) {
    for (let i = 0; i < 2; i++) kx(c, 4 + i * 4, 104 + i * 8, 120 - i * 8, 8, 's');
    kx(c, 46, 104, 36, 18, 'q'); for (let y = 106; y < 122; y += 4) px(c, 46, y, 36, 1, 'S');
    kx(c, 10, 30, 108, 74, 'S'); px(c, 54, 60, 20, 44, 'x');
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 20;
      kx(c, x, 34, 5, 70, 'q'); px(c, x, 34, 2, 70, 's');
      kx(c, x - 3, 28, 11, 6, 'B'); px(c, x - 2, 29, 2, 2, 'n'); px(c, x + 5, 29, 2, 2, 'n');
    }
    kx(c, 6, -10, 116, 40, 'P'); px(c, 6, -10, 116, 3, 'p');
    kx(c, 6, 16, 116, 10, look.dach[1]);
    for (let x = 8; x < 120; x += 6) { px(c, x, 18, 3, 6, look.dach[0]); px(c, x + 3, 18, 3, 6, look.dach[2]); }
    px(c, 6, 14, 116, 2, 'y');
    for (let x = 10; x < 120; x += 10) { px(c, x, -16, 5, 6, 'k'); px(c, x + 1, -15, 3, 5, 'P'); }
    return [[6, 26, 116, 86, 60]];
  },
  feueraltar(c, look) {
    for (const x of [16, 104]) { kx(c, x - 6, 92, 12, 22, 'S'); kx(c, x - 7, 86, 14, 6, 's'); fahne(c, x, 86, look, 30); }
    kx(c, 40, 98, 48, 18, 'S'); kx(c, 46, 84, 36, 14, 's'); px(c, 46, 84, 36, 2, 'q');
    kx(c, 52, 66, 24, 18, 's'); px(c, 52, 66, 4, 18, 'S'); kx(c, 48, 60, 32, 6, 'q');
    kx(c, 54, 54, 20, 6, 'a'); px(c, 54, 58, 20, 2, 'A');
    return [[40, 84, 48, 32, 30], [52, 60, 24, 24, 50]];
  },
  felsfassade(c, look) {
    for (let y = -60; y < 110; y++) {
      const w = 124 - Math.max(0, -y) * 0.3;
      px(c, 64 - w / 2 - 1, y, w + 2, 1, 'k');
      px(c, 64 - w / 2, y, w, 1, (y * 7 + 3) % 23 < 4 ? 'r' : y % 11 < 6 ? 'o' : '1');
    }
    kx(c, 22, -30, 84, 132, '1'); px(c, 22, -30, 6, 132, 'o');
    for (let i = 0; i < 4; i++) saeule(c, 30 + i * 21, 34, 64, '1', 'o', 'o');
    giebel(c, 20, 108, 10, 30, '1', 'r'); px(c, 20, 30, 88, 4, 'r');
    kx(c, 50, -26, 28, 30, '1'); for (const x of [52, 72]) saeule(c, x, -22, 24, '1', 'o', 'o');
    giebel(c, 48, 80, -40, -26, '1', 'r');
    px(c, 54, 60, 20, 42, 'x'); px(c, 52, 58, 24, 2, 'r');
    px(c, 62, -36, 4, 6, look.banner[0]);
    return [[2, 70, 124, 40, 140]];
  },
  langhaus(c, look) {
    kx(c, 8, 50, 112, 56, 'e'); for (let x = 10; x < 118; x += 6) px(c, x, 52, 2, 52, 'd');
    px(c, 8, 98, 112, 8, 'D');
    px(c, 56, 70, 18, 36, 'x'); px(c, 54, 68, 22, 2, 'B');
    for (let y = -24; y <= 60; y++) {
      const ueber = y < 0 ? Math.round(-y * 0.25) : 0;
      px(c, 0 + ueber - 1, y, 128 - ueber * 2 + 2, 1, 'k');
      px(c, 0 + ueber, y, 128 - ueber * 2, 1, y < 0 ? look.dach[0] : y % 4 ? look.dach[1] : look.dach[2]);
    }
    px(c, 30, -24, 68, 3, look.dach[2]);
    for (let x = 4; x < 124; x += 5) px(c, x, 58 + (x % 3), 2, 4, look.dach[2]);
    fahne(c, 116, -10, look, 22);
    px(c, 22, -40, 4, 16, 'z'); px(c, 21, -46, 6, 6, 'S');
    return [[0, 20, 128, 86, 60]];
  },
  rundhaeuser(c, look) {
    const rund = (mx, my, r) => {
      ellipse(c, mx, my, r, r * 0.45, 'e'); px(c, mx - r, my - 14, r * 2, 14, 'e');
      for (let x = mx - r + 2; x < mx + r; x += 5) px(c, x, my - 14, 2, 14 + Math.round(r * 0.3), 'd');
      px(c, mx - 4, my - 6, 8, 12, 'x');
      for (let y = 0; y < r + 8; y++) {
        const w = (r + 4) * (y / (r + 8));
        px(c, mx - w - 1, my - 14 - (r + 8) + y, w * 2 + 2, 1, 'k');
        px(c, mx - w, my - 14 - (r + 8) + y, w * 2, 1, y % 4 ? look.dach[1] : look.dach[2]);
        px(c, mx, my - 14 - (r + 8) + y, w, 1, y % 4 ? look.dach[0] : look.dach[1]);
      }
    };
    rund(36, 96, 24); rund(94, 66, 20);
    return [[12, 80, 48, 30, 50], [74, 52, 40, 26, 44]];
  },
  jurte(c, look) {
    const jurte = (mx, my, r) => {
      ellipse(c, mx, my, r, Math.round(r * 0.4), 'P');
      kx(c, mx - r, my - 18, r * 2, 18, 'q');
      for (let x = mx - r + 3; x < mx + r - 2; x += 6) { px(c, x, my - 17, 1, 16, 't'); }
      px(c, mx - r, my - 10, r * 2, 3, look.banner[0]);
      for (let y = 0; y < r * 0.7; y++) {
        const w = r * Math.sqrt(1 - (y / (r * 0.7)) ** 2);
        px(c, mx - w - 1, my - 18 - y - 1, w * 2 + 2, 2, 'k');
        px(c, mx - w, my - 18 - y, w * 2, 1, y % 5 ? 'q' : 't');
        px(c, mx + w * 0.2, my - 18 - y, w * 0.6, 1, 'W');
      }
      kx(c, mx - 5, my - 18 - r * 0.7 - 2, 10, 4, 'B');
      kx(c, mx - 5, my - 14, 10, 14, look.banner[1]); px(c, mx - 3, my - 12, 6, 12, look.banner[0]);
    };
    jurte(64, 100, 46);
    return [[18, 70, 92, 40, 48]];
  },
  pfaehle(c, look) {
    const klein = (mx, my, r) => {
      ellipse(c, mx, my, r, 8, 'P'); kx(c, mx - r, my - 12, r * 2, 12, 'q'); px(c, mx - r, my - 7, r * 2, 2, look.banner[0]);
      for (let y = 0; y < 14; y++) { const w = r * Math.sqrt(1 - (y / 14) ** 2); px(c, mx - w - 1, my - 13 - y, w * 2 + 2, 2, 'k'); px(c, mx - w, my - 12 - y, w * 2, 1, y % 4 ? 'q' : 't'); }
      kx(c, mx - 3, my - 9, 6, 9, look.banner[1]);
    };
    klein(30, 104, 22); klein(98, 70, 20);
    for (const [x, y] of [[74, 118], [92, 118], [110, 112]]) {
      px(c, x - 1, y - 56, 3, 56, 'k'); px(c, x, y - 55, 1, 55, 'b');
      kx(c, x - 3, y - 60, 7, 4, 'a');
      for (let j = 0; j < 14; j++) px(c, x - 2 + (j % 3) - 1, y - 52 + j, 2, 1, j % 2 ? 'N' : 'x');
    }
    return [[8, 90, 44, 20, 26], [78, 58, 40, 20, 26], [72, 110, 40, 8, 56]];
  }
};

const baumerker = new Map();

/** Bild eines typischen Baus (4 × 4 Kacheln) für einen Look. → { bild, schatten, ox, oy } oder null (Dorf-Gebäude).
    ox, oy = wo die linke obere Ecke der Grundfläche im Bild liegt. */
export function kreisBau(art, look) {
  if (!ZEICHNE[art]) return null;
  const schluessel = art + '|' + look.id;
  if (baumerker.has(schluessel)) return baumerker.get(schluessel);
  const b = document.createElement('canvas');
  b.width = BAU_B + BAU_RAND + 20; b.height = BAU_B + BAU_OBEN + 10;
  const c = b.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.translate(BAU_RAND, BAU_OBEN);
  const grund = ZEICHNE[art](c, look) || [];
  /* Schatten: die Grundrisse in Richtung des Lichts (nach links unten) verschoben */
  const s = document.createElement('canvas');
  s.width = b.width; s.height = b.height;
  const sc = s.getContext('2d');
  sc.translate(BAU_RAND, BAU_OBEN);
  sc.fillStyle = '#2c2656';
  for (const [x, y, bb, t, h] of grund) {
    for (let i = 0; i <= h; i += 2) sc.fillRect(Math.round(x - i * 0.42), Math.round(y + i * 0.16), bb, t);
  }
  const aus = { bild: b, schatten: s, ox: BAU_RAND, oy: BAU_OBEN };
  baumerker.set(schluessel, aus);
  return aus;
}

/** Alle Zeichen-Arten der typischen Bauten (für Tests). */
export const KREIS_BAU_ARTEN = Object.keys(ZEICHNE);

/** Ein wehendes Banner am Mast. (x, y) = Fuß des Masts in Weltpixeln, t = Sekunden. Langsam, zwei Bilder. */
export function zeichneBanner(c, x, y, look, t, hoch = 30) {
  x = Math.round(x); y = Math.round(y);
  const weh = Math.floor(t * 1.6 + x * 0.01) % 2;
  px(c, x - 1, y - hoch - 1, 3, hoch + 1, 'k'); px(c, x, y - hoch, 1, hoch, 'b');
  px(c, x - 1, y - hoch - 3, 3, 3, 'a');
  px(c, x + 1, y - hoch, 11, 9, 'k');
  px(c, x + 1, y - hoch + 1, 10 - weh, 7, look.banner[0]);
  px(c, x + 4, y - hoch + 3, 3, 3, look.banner[1]);
  if (weh) px(c, x + 10, y - hoch + 2, 1, 6, 'k');
  else px(c, x + 8, y - hoch + 1, 1, 7, look.banner[0] === 'k' ? 'x' : 'k');
}
