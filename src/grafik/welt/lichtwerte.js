/* Zahlen für Licht und Schatten: reine Rechnung ohne Browser (wird in Node getestet).
   Hier stellt man ein, wie dunkel die Nacht ist, wie lang Schatten fallen und wie Wolken ziehen. */

import { WELT } from './natur.js';

/* Ein Punkt in der Höhe h wirft seinen Schatten um h × SCHATTEN_X nach links und h × SCHATTEN_Y nach unten
   (Licht von oben rechts). */
export const SCHATTEN_X = 0.5, SCHATTEN_Y = 0.17;
export const SCHATTEN_DECKUNG = 0.72;            // Stärke am hellen Tag (der Boden wird mit SCHATTEN_FARBE malgenommen)
export const SCHATTEN_FARBE = '#74709c';         // kühles Blauviolett: Boden im Schatten bleibt farbig, wird nicht grau

/** Schatten je nach Helligkeit (1 = Tag … 0,15 = Nacht): { staerke 0…1, laenge 1…1,7 }.
    Abends länger und schwächer, nachts keine. */
export function schattenWerte(hell) {
  const k = Math.max(0, Math.min(1, (hell - 0.45) / 0.55));   // 1 am Tag, 0 ab der Dämmerung
  /* Die langen Abendschatten soll man noch sehen: Stärke fällt erst spät (Wurzel), Länge wächst bis 1,8 */
  const weich = k * k * (3 - 2 * k);
  return { staerke: Math.sqrt(weich), laenge: 1 + (1 - k) * 0.8 };
}

/* Farbe, mit der das fertige Bild malgenommen wird (Abendrot → Dämmerung → Nachtblau).
   Die Nacht ist bewusst nicht schwarz: Man muss das Dorf erkennen und bedienen können. */
const STUFEN = [
  [1.00, 255, 255, 255],
  [0.84, 255, 230, 198],   // goldenes Abendlicht
  [0.62, 246, 188, 160],   // Abendrot
  [0.42, 170, 138, 176],   // violette Dämmerung
  [0.15, 104, 122, 186]    // Nachtblau
];

/** Tönung für eine Helligkeit: { r, g, b } oder null, wenn es heller Tag ist (dann wird nichts übers Bild gelegt).
    morgens = true: Das Morgenrot ist blasser als das Abendrot (das Spiel beginnt am Morgen und soll nicht im Dunst starten). */
export function toenung(hell, morgens = false) {
  if (hell >= 0.995) return null;
  if (morgens) {
    const t = toenung(hell), k = Math.max(0, Math.min(1, (hell - 0.55) / 0.2)) * 0.55;
    return { r: Math.round(t.r + (255 - t.r) * k), g: Math.round(t.g + (255 - t.g) * k), b: Math.round(t.b + (255 - t.b) * k) };
  }
  for (let i = 1; i < STUFEN.length; i++) {
    const a = STUFEN[i - 1], b = STUFEN[i];
    if (hell >= b[0] || i === STUFEN.length - 1) {
      const k = Math.max(0, Math.min(1, (a[0] - hell) / (a[0] - b[0])));
      return { r: Math.round(a[1] + (b[1] - a[1]) * k), g: Math.round(a[2] + (b[2] - a[2]) * k), b: Math.round(a[3] + (b[3] - a[3]) * k) };
    }
  }
  return null;
}

/** Wie stark Fenster und Feuer leuchten (0 am Tag … 1 in der Nacht). */
export function lampenStaerke(hell) { return Math.max(0, Math.min(1, (0.62 - hell) / 0.3)); }

/** Wie stark Wolkenschatten zu sehen sind (1 am Tag, zur Dämmerung hin weg). */
export function wolkenStaerke(hell) { return Math.max(0, Math.min(1, (hell - 0.78) / 0.2)); }

/* Wolken: wenige große Schatten, die langsam von West nach Ost über die Karte ziehen. */
export const WOLKEN_ZAHL = 5;
const WOLKEN_TEMPO = 6;                          // Weltpixel je Sekunde
/* Die Wolken ziehen auch über den Außenwald hinter dem Kartenrand. Am Anfang und Ende ihres Weges blenden sie
   langsam ein und aus (über BLENDE Weltpixel), damit keine Wolke im Bild auftaucht oder verschwindet. */
const START = -990, SPANNE = WELT + 1380, BLENDE = 380;

/** Ort der Wolke nr zur Zeit t (Sekunden): { x, y, form, b, h, deckung } – x, y = linke obere Ecke in Weltpixeln,
    deckung 0 … 1 (am Anfang und Ende des Weges weniger). */
export function wolke(nr, t) {
  const form = nr % 3;
  const b = [520, 400, 620][form], h = [300, 240, 330][form];
  const tempo = WOLKEN_TEMPO * (0.85 + (nr % 4) * 0.1);
  const weg = (t * tempo + nr * SPANNE / WOLKEN_ZAHL + (nr % 2) * 170) % SPANNE;
  const x = weg + START;
  const y = ((nr * 0.37 + 0.11) % 1) * (WELT + 300 - h) - 330 + Math.sin(t * 0.021 + nr * 1.7) * 40;
  const deckung = Math.max(0, Math.min(1, weg / BLENDE, (SPANNE - weg) / BLENDE));
  return { x, y, form, b, h, deckung };
}

/** Vermisst ein Bild für seinen Schatten.
    voll(x, y) sagt, ob ein Pixel gefüllt ist; b, h = Bildgröße; fuss = Zeile der Standlinie (erste Zeile UNTER dem Ding).
    Gibt { hoch, zeilen } zurück: hoch = Zeilen über der Standlinie, zeilen[r] = [von, bis, von, bis …] für die Zeile r über der Standlinie
    – oder null, wenn über der Standlinie nichts ist. */
export function umrissZeilen(voll, b, h, fuss) {
  let oben = -1;
  for (let y = 0; y < Math.min(h, fuss) && oben < 0; y++) for (let x = 0; x < b; x++) if (voll(x, y)) { oben = y; break; }
  if (oben < 0) return null;
  const zeilen = [];
  for (let y = fuss - 1; y >= oben; y--) {
    const lauf = [];
    let start = -1;
    for (let x = 0; x <= b; x++) {
      const da = x < b && y < h && voll(x, y);
      if (da && start < 0) start = x;
      else if (!da && start >= 0) { lauf.push(start, x); start = -1; }
    }
    zeilen.push(lauf);
  }
  return { hoch: fuss - oben, zeilen };
}

/** Schätzt aus dem Umriss, wie hoch ein Gebäude wirklich ist und wie tief sein Körper nach hinten reicht.
    hoch = Höhe des Umrisses über der Standlinie, ueber = davon der Teil über der Grundfläche,
    duenn = schmales Ding ohne Tiefe (Baum, Tafel, Bank). Gibt { hoehe, tiefe } in Weltpixeln zurück.
    Hintergrund: Bei Häusern zeigt das Bild oben das Dach von oben (das ist Tiefe, nicht Höhe). */
export function koerperMasse(hoch, ueber, duenn) {
  if (duenn) return { hoehe: Math.min(70, hoch * 0.85), tiefe: 0 };
  const hoehe = Math.min(hoch, Math.max(ueber + 20, hoch * 0.4));
  return { hoehe, tiefe: Math.max(0, hoch - hoehe) };
}
