/* Die Weltkarte: stilisierte Pixelkarte des antiken Mittelmeerraums mit den Siedlungen der Völker.

   Aufbau der Datei:
     1. Ausschnitt und Projektion  – KARTEN_B, KARTEN_H, ortZuPixel
     2. Erdkunde                   – Küsten als Vielecke in Länge/Breite, Inseln, Meerengen, Gebirge, Flüsse, Landschaften
     3. Landmaske                  – Vielecke → Pixelfeld (Zeilenfüllung), Küste leicht aufgeraut (ohne Browser, testbar)
     4. Kartengrund                – Meer, Gras, Steppe, Wüste, Wald, Berge, Flüsse als Pixelbild; einmal gebaut, gemerkt
     5. Siedlungssymbole           – je Volk ein kleines Bild (18×17), dazu der graue Schatten für den Nebel
     6. Markierungen               – Fahnen, Sockel, Ecken, Überfall-Zeichen, Marsch
     7. Zeichnen                   – zeichneWeltkarte, siedlungBei

   Maße: alles in Kartenpixeln, 1 Längengrad = 8 Pixel, 1 Breitengrad = 10,16 Pixel (stimmt bei 38° Breite).
   Der Aufrufer setzt Verschiebung und ganzzahligen Zoom (Transform) und malt die Namen selbst als HTML.
   Licht kommt wie im Dorf von oben rechts, Umrisse sind warmes Dunkelbraun (PAL.k), keine Verläufe – Übergänge sind
   gerasterte Pixel. Nur Farben der Palette und der Bodenfarben aus welt/pixelbild.js, dazu zwei eigene Meertöne (MEER). */

import { PAL } from './palette.js';
import { neuesBild, punkt, flaeche, umriss, FZ, farbZahl, hash, rausch, rasterwert } from './welt/pixelbild.js';

/* =====================================================================================
   1. Ausschnitt und Projektion
   ===================================================================================== */

const LON_W = -11, LON_O = 56, LAT_S = 20, LAT_N = 56;
const PX_LON = 8, PX_LAT = 10.16;
export const KARTEN_B = Math.round((LON_O - LON_W) * PX_LON);   // 536
export const KARTEN_H = Math.round((LAT_N - LAT_S) * PX_LAT);   // 366

const fx = lon => (lon - LON_W) * PX_LON;
const fy = lat => (LAT_N - lat) * PX_LAT;
const zuLon = x => LON_W + (x + 0.5) / PX_LON;
const zuLat = y => LAT_N - (y + 0.5) / PX_LAT;

/** Ort (Länge Ost positiv, Breite) → ganzzahlige Kartenpixel { x, y }. Dort steht der Fuß des Siedlungssymbols. */
export function ortZuPixel(lon, lat) {
  return { x: Math.round(fx(lon)), y: Math.round(fy(lat)) };
}

/* Lage der Symbole zum Ortspunkt (für Namen und Antippen): Das Bild reicht von y−15 bis y+1, Breite ±9.
   Namen setzt man am besten mittig unter den Ortspunkt (ab y+3). */
export const SYMBOL = { oben: -15, unten: 1, halbeBreite: 9, mitteY: -7 };

/* =====================================================================================
   2. Erdkunde (aus dem Kopf, bewusst vereinfacht). Je Vieleck: [Länge, Breite, Länge, Breite, …]
   ===================================================================================== */

/* Das Festland in einem Zug: Afrika (Atlantik, Nordküste), Levante, Kleinasien, über die Dardanellen nach Europa,
   Griechenland, Adria, Italien, Gallien, Iberien, Atlantikküste, Nordsee, Ostsee – dann außen herum zurück.
   Die Binnenmeere (Schwarzes Meer, Kaspisches Meer, Rotes Meer, Persischer Golf …) werden danach ausgeschnitten. */
const FESTLAND = [
  -12, 15, -12, 27.9, -11.1, 28.4, -10.2, 29.4, -9.6, 30.4, -9.9, 30.7, -9.8, 31.5, -9.2, 32.3, -8.5, 33.2, -7.6, 33.6,
  -6.8, 34.0, -6.2, 35.2, -5.9, 35.8, -5.4, 35.9, -5.25, 35.55, -4.4, 35.2, -3.9, 35.25, -2.9, 35.25, -2.2, 35.1,
  -1.3, 35.3, -0.6, 35.75, 0.1, 35.9, 1.3, 36.5, 2.2, 36.6, 3.0, 36.8, 4.0, 36.9, 5.1, 36.75, 5.8, 36.82, 6.4, 37.08,
  7.2, 36.92, 7.8, 36.95, 8.8, 36.97, 9.6, 37.25, 9.9, 37.32, 10.25, 37.05, 10.2, 36.82, 10.55, 36.9, 11.05, 37.08,
  10.65, 36.45, 10.6, 35.85, 11.05, 35.55, 11.15, 35.25, 10.75, 34.75, 10.1, 33.9, 10.7, 33.6, 11.5, 33.15, 12.1, 32.9,
  13.2, 32.9, 14.3, 32.65, 15.1, 32.4, 15.4, 31.9, 16.0, 31.3, 17.5, 30.9, 18.6, 30.4, 19.1, 30.3, 19.9, 30.8, 20.1, 31.6,
  20.05, 32.1, 20.4, 32.5, 20.9, 32.75, 21.6, 32.93, 22.2, 32.92, 22.6, 32.8, 23.2, 32.55, 23.95, 32.08, 24.9, 31.95,
  25.15, 31.6, 26.3, 31.55, 27.2, 31.35, 28.0, 31.1, 28.95, 30.85, 29.6, 31.0, 29.9, 31.2, 30.35, 31.5, 30.9, 31.55,
  31.6, 31.55, 31.85, 31.52, 32.3, 31.27, 32.6, 31.1, 33.2, 31.1, 33.8, 31.15, 34.25, 31.33, 34.45, 31.55, 34.75, 32.05,
  34.95, 32.8, 35.07, 32.92, 35.2, 33.27, 35.37, 33.56, 35.5, 33.9, 35.64, 34.12, 35.83, 34.44, 35.88, 34.89, 35.9, 35.25,
  35.78, 35.52, 35.85, 35.85, 35.95, 36.2, 36.15, 36.6, 36.2, 36.9, 35.9, 36.75, 35.4, 36.55, 34.6, 36.8, 33.9, 36.3,
  33.5, 36.15, 32.85, 36.03, 32.3, 36.25, 32.0, 36.55, 31.3, 36.8, 30.7, 36.88, 30.55, 36.6, 30.4, 36.25, 29.65, 36.18,
  29.1, 36.6, 28.6, 36.75, 28.3, 36.82, 27.5, 36.72, 28.1, 37.0, 27.25, 37.05, 27.2, 37.35, 27.25, 37.85, 26.95, 38.05,
  26.3, 38.25, 26.45, 38.45, 26.95, 38.45, 26.75, 38.6, 26.4, 38.65, 26.6, 38.85, 26.9, 38.9, 26.8, 39.15, 26.7, 39.3,
  26.95, 39.55, 26.6, 39.55, 26.05, 39.48, 26.15, 39.9, 26.2, 40.05,
  /* Europa ab Gallipoli */
  26.18, 40.08, 26.35, 40.3, 26.7, 40.5, 26.85, 40.62, 26.5, 40.63, 26.05, 40.72, 25.9, 40.85, 25.2, 40.93, 24.4, 40.93,
  23.8, 40.75, 23.85, 40.42, 24.4, 40.12, 23.95, 40.3, 23.95, 39.95, 23.7, 40.2, 23.7, 39.92, 23.35, 40.2, 22.95, 40.6,
  22.6, 40.4, 22.6, 40.0, 22.85, 39.6, 23.3, 39.15, 22.95, 39.3, 22.9, 38.95, 22.6, 38.85, 23.0, 38.6, 23.4, 38.35,
  23.75, 38.3, 24.12, 38.12, 24.1, 37.6, 23.75, 37.78, 23.45, 37.86, 23.0, 37.92, 23.15, 37.65, 23.5, 37.45, 23.25, 37.35,
  22.8, 37.55, 22.95, 37.0, 23.2, 36.45, 22.8, 36.65, 22.55, 36.78, 22.48, 36.38, 22.35, 36.85, 22.1, 37.02, 21.95, 36.85,
  21.88, 36.72, 21.68, 36.9, 21.65, 37.25, 21.3, 37.65, 21.12, 37.85, 21.35, 38.15, 21.73, 38.25, 22.1, 38.22, 22.6, 38.05,
  22.88, 37.95, 22.9, 38.08, 22.5, 38.18, 22.4, 38.4, 22.0, 38.35, 21.78, 38.32, 21.4, 38.4, 21.1, 38.35, 20.95, 38.7,
  20.75, 38.95, 20.45, 39.25, 20.25, 39.5, 20.0, 39.85, 19.45, 40.3, 19.3, 40.42, 19.45, 40.5, 19.4, 40.9, 19.45, 41.3,
  19.55, 41.6, 19.4, 41.85, 19.1, 42.1, 18.7, 42.4, 18.1, 42.65, 17.6, 42.92, 17.0, 43.3, 16.45, 43.5, 15.9, 43.73,
  15.23, 44.12, 14.95, 44.6, 14.9, 45.05, 14.43, 45.33, 14.2, 45.1, 14.0, 44.95, 13.85, 44.85, 13.6, 45.1, 13.5, 45.43,
  13.77, 45.65, 13.53, 45.8, 13.0, 45.65, 12.33, 45.43, 12.55, 44.95, 12.3, 44.45, 12.57, 44.06, 13.0, 43.85, 13.52, 43.62,
  14.21, 42.46, 14.7, 42.1, 14.99, 42.0, 15.6, 41.95, 16.18, 41.88, 15.92, 41.62, 16.29, 41.32, 16.87, 41.13, 17.4, 40.9,
  17.94, 40.64, 18.49, 40.15, 18.36, 39.8, 17.99, 40.05, 17.5, 40.3, 17.22, 40.47, 16.8, 40.36, 16.5, 39.75, 17.0, 39.4,
  17.13, 39.08, 17.15, 38.9, 16.55, 38.75, 16.55, 38.4, 16.15, 38.0, 16.06, 37.92, 15.64, 38.0, 15.64, 38.1, 15.72, 38.26,
  15.83, 38.62, 16.15, 38.73, 16.1, 39.0, 16.03, 39.36, 15.79, 39.81, 15.5, 40.07, 15.28, 40.03, 14.99, 40.35, 14.77, 40.68,
  14.5, 40.62, 14.33, 40.57, 14.45, 40.75, 14.25, 40.84, 14.05, 40.8, 13.57, 41.21, 13.05, 41.23, 12.62, 41.45, 12.27, 41.73,
  11.8, 42.1, 11.1, 42.4, 11.0, 42.5, 10.5, 42.93, 10.55, 43.3, 10.3, 43.55, 10.1, 43.95, 9.83, 44.08, 9.3, 44.32,
  8.93, 44.41, 8.48, 44.3, 8.03, 43.88, 7.5, 43.78, 7.27, 43.7, 7.0, 43.55, 6.65, 43.27, 6.2, 43.1, 5.93, 43.1, 5.37, 43.3,
  4.9, 43.38, 4.6, 43.35, 4.15, 43.55, 3.6, 43.35, 3.1, 43.15, 3.05, 42.7, 3.32, 42.32, 3.2, 41.9, 2.75, 41.65, 2.18, 41.38,
  1.25, 41.1, 0.9, 40.72, 0.6, 40.6, 0.0, 39.98, -0.33, 39.47, -0.15, 38.95, 0.23, 38.73, -0.48, 38.35, -0.7, 37.95,
  -1.0, 37.6, -1.65, 37.4, -2.2, 36.72, -2.45, 36.83, -3.4, 36.72, -4.42, 36.72, -4.9, 36.5, -5.35, 36.13, -5.6, 36.05,
  -6.0, 36.2, -6.3, 36.53, -6.4, 36.8, -6.95, 37.2, -7.4, 37.18, -7.93, 37.0, -8.6, 37.1, -8.99, 37.02, -8.8, 37.4,
  -8.87, 37.95, -8.7, 38.4, -9.2, 38.42, -9.2, 38.65, -9.5, 38.78, -9.38, 39.36, -9.0, 39.9, -8.75, 40.64, -8.67, 41.15,
  -8.85, 41.7, -8.9, 42.2, -9.1, 42.55, -9.27, 42.88, -9.2, 43.15, -8.4, 43.37, -7.68, 43.79, -7.0, 43.56, -5.66, 43.55,
  -4.5, 43.4, -3.8, 43.46, -2.93, 43.35, -2.0, 43.32, -1.56, 43.48, -1.35, 44.0, -1.25, 44.65, -1.15, 45.2, -1.1, 45.6,
  -1.2, 46.15, -1.8, 46.5, -2.2, 47.0, -2.2, 47.27, -2.55, 47.3, -3.1, 47.5, -3.4, 47.73, -4.2, 47.8, -4.73, 48.04,
  -4.6, 48.36, -4.8, 48.42, -4.7, 48.6, -4.0, 48.72, -3.0, 48.85, -2.5, 48.6, -2.0, 48.65, -1.6, 48.75, -1.6, 49.2,
  -1.85, 49.4, -1.95, 49.72, -1.62, 49.65, -1.26, 49.67, -1.1, 49.4, -0.35, 49.3, 0.1, 49.48, 0.6, 49.85, 1.08, 49.93,
  1.6, 50.25, 1.6, 50.73, 1.85, 50.95, 2.37, 51.05, 2.9, 51.22, 3.6, 51.45, 4.0, 51.95, 4.5, 52.4, 4.75, 52.96, 5.5, 53.4,
  7.0, 53.6, 7.2, 53.3, 8.1, 53.5, 8.7, 53.87, 8.9, 54.3, 8.6, 54.5, 8.7, 54.9, 8.6, 55.3, 8.45, 55.47, 8.1, 55.6, 8.15, 56.0,
  8.1, 57, 10.3, 57,
  /* Ostseeküste von Jütland nach Osten */
  10.3, 56.0, 10.0, 55.85, 9.8, 55.7, 9.7, 55.45, 9.75, 55.25, 9.6, 55.0, 9.45, 54.8, 10.0, 54.6, 10.2, 54.45, 11.1, 54.45,
  10.85, 54.0, 11.5, 54.0, 12.1, 54.2, 12.5, 54.45, 13.15, 54.55, 13.45, 54.68, 13.65, 54.4, 13.8, 54.15, 14.2, 53.95,
  15.6, 54.2, 16.6, 54.55, 17.6, 54.8, 18.4, 54.8, 18.8, 54.62, 18.65, 54.38, 19.5, 54.45, 19.9, 54.95, 20.6, 54.95,
  21.1, 55.7, 21.05, 56.0, 21.0, 57,
  60, 57, 60, 15
];

/* Inseln (groß genug für ein Vieleck) */
const INSELN = [
  /* Britannien bis zum Firth of Forth */
  [-2.5, 56.4, -2.6, 56.0, -2.0, 55.8, -1.6, 55.3, -1.4, 54.9, -1.15, 54.6, -0.4, 54.3, -0.1, 54.1, 0.1, 53.6, 0.35, 53.05,
    0.0, 52.85, 0.5, 52.95, 1.3, 52.95, 1.75, 52.5, 1.6, 52.1, 1.0, 51.8, 0.6, 51.5, 1.4, 51.35, 1.4, 51.15, 0.9, 50.92,
    0.3, 50.75, -0.8, 50.75, -1.3, 50.8, -2.0, 50.6, -2.45, 50.55, -3.0, 50.7, -3.5, 50.6, -3.65, 50.22, -4.2, 50.35,
    -5.05, 50.0, -5.7, 50.05, -5.0, 50.55, -4.5, 51.0, -3.4, 51.2, -3.0, 51.4, -3.2, 51.5, -4.0, 51.6, -5.25, 51.75,
    -4.6, 52.1, -4.1, 52.4, -4.1, 52.85, -4.75, 52.8, -4.3, 53.15, -4.55, 53.4, -3.3, 53.35, -3.0, 53.6, -3.05, 53.82,
    -2.85, 54.1, -3.6, 54.5, -3.3, 54.95, -4.0, 54.85, -4.85, 54.65, -5.15, 55.0, -4.85, 55.6, -4.9, 55.9, -5.6, 55.3,
    -5.6, 56.4],
  /* Irland */
  [-6.0, 55.2, -5.45, 54.35, -6.0, 53.95, -6.1, 53.35, -6.0, 52.95, -6.35, 52.2, -7.0, 52.15, -8.3, 51.8, -9.5, 51.45,
    -10.3, 51.75, -10.4, 52.15, -9.7, 52.55, -9.3, 53.1, -10.1, 53.5, -9.95, 54.25, -8.6, 54.3, -8.6, 54.65, -8.25, 55.2,
    -7.3, 55.38, -6.9, 55.2],
  /* Sizilien */
  [12.45, 37.8, 12.5, 38.0, 12.73, 38.18, 13.35, 38.12, 14.0, 38.04, 14.75, 38.15, 15.24, 38.27, 15.6, 38.27, 15.55, 38.19,
    15.28, 37.85, 15.1, 37.5, 15.3, 37.07, 15.1, 36.68, 14.85, 36.72, 14.25, 37.06, 13.93, 37.1, 13.55, 37.28, 13.08, 37.5,
    12.6, 37.65],
  /* Sardinien */
  [9.15, 41.25, 9.5, 40.92, 9.7, 40.57, 9.7, 40.38, 9.7, 39.93, 9.6, 39.3, 9.53, 39.13, 9.1, 39.2, 8.65, 38.87, 8.4, 39.0,
    8.4, 39.5, 8.45, 39.9, 8.4, 40.05, 8.3, 40.55, 8.15, 40.57, 8.25, 41.05, 8.4, 40.85, 8.7, 40.92],
  /* Korsika */
  [9.15, 41.38, 9.3, 41.6, 9.4, 41.85, 9.55, 42.1, 9.45, 42.7, 9.4, 43.0, 9.3, 42.85, 9.3, 42.68, 8.75, 42.57, 8.6, 42.27,
    8.73, 41.92, 8.85, 41.65, 9.0, 41.45],
  /* Kreta */
  [23.55, 35.3, 24.0, 35.52, 24.47, 35.37, 25.13, 35.34, 25.72, 35.19, 26.1, 35.2, 26.3, 35.27, 26.15, 35.0, 25.73, 35.0,
    24.9, 34.93, 24.75, 34.99, 24.4, 35.18, 23.6, 35.22],
  /* Zypern */
  [32.4, 34.75, 32.3, 35.08, 33.3, 35.35, 34.0, 35.4, 34.6, 35.68, 33.95, 35.12, 34.07, 34.96, 33.62, 34.92, 33.05, 34.67,
    32.95, 34.57],
  /* Euböa */
  [22.85, 38.95, 23.35, 39.0, 23.6, 38.75, 24.15, 38.65, 24.6, 38.15, 24.3, 38.15, 23.6, 38.4, 23.2, 38.6, 22.9, 38.8],
  /* Mallorca, Menorca, Ibiza */
  [2.35, 39.6, 2.95, 39.95, 3.47, 39.7, 3.25, 39.3, 2.7, 39.5, 2.4, 39.5],
  [3.8, 40.0, 4.33, 39.85, 4.25, 39.8, 3.8, 39.92],
  [1.2, 39.05, 1.6, 39.12, 1.55, 38.88, 1.3, 38.85],
  /* Rhodos, Lesbos, Chios, Kefalonia, Korfu */
  [27.75, 36.45, 28.25, 36.45, 27.75, 35.88, 27.7, 36.15],
  [25.85, 39.3, 26.4, 39.4, 26.6, 39.0, 26.1, 39.05],
  [25.85, 38.6, 26.15, 38.6, 26.15, 38.2, 25.9, 38.3],
  [20.4, 38.45, 20.8, 38.35, 20.6, 38.1, 20.4, 38.15],
  [19.65, 39.8, 20.1, 39.65, 20.05, 39.4, 19.85, 39.5],
  /* Seeland, Fünen, Lolland, Südschweden */
  [10.9, 55.75, 11.2, 55.2, 11.9, 54.95, 12.45, 55.25, 12.6, 55.7, 12.3, 56.1, 11.8, 56.1],
  [9.7, 55.45, 10.4, 55.6, 10.8, 55.3, 10.6, 55.05, 10.0, 55.1],
  [11.0, 54.85, 12.1, 54.85, 11.9, 54.6, 11.2, 54.7],
  [12.7, 56.5, 12.75, 56.05, 12.95, 55.6, 13.15, 55.35, 13.8, 55.42, 14.35, 55.55, 14.3, 55.95, 14.7, 56.15, 16.5, 56.5]
];

/* Kleine Inseln als Punkte [Länge, Breite, Radius in Pixeln]: Kykladen, Dodekanes, Nordägäis, Malta, Elba, Djerba */
const INSELCHEN = [
  [25.4, 37.05, 1.6], [25.15, 37.05, 1.2], [24.85, 37.85, 1.4], [25.15, 37.6, 1.1], [25.35, 37.45, 0.9], [24.4, 36.7, 1.2],
  [25.43, 36.42, 1.0], [27.15, 35.6, 1.2], [27.1, 36.85, 1.1], [26.8, 37.72, 1.3], [25.25, 39.9, 1.5], [24.7, 40.7, 1.3],
  [25.55, 40.47, 1.0], [14.42, 35.9, 1.1], [10.25, 42.78, 1.1], [10.9, 33.8, 1.3], [22.95, 36.25, 1.0], [26.55, 37.35, 0.9]
];

/* Binnenmeere und Buchten, die aus dem Festland geschnitten werden */
const MEERE = [
  /* Schwarzes Meer */
  [29.1, 41.22, 28.4, 41.5, 28.0, 41.87, 27.47, 42.5, 27.95, 43.2, 28.47, 43.36, 28.65, 44.17, 29.0, 44.75, 29.7, 45.3,
    30.4, 46.1, 30.75, 46.48, 31.5, 46.6, 32.0, 46.55, 32.5, 46.1, 32.9, 46.1, 33.7, 46.15, 33.6, 45.9, 32.5, 45.35,
    33.35, 45.2, 33.55, 44.95, 33.5, 44.6, 33.75, 44.38, 34.17, 44.5, 34.97, 44.84, 35.4, 45.03, 35.9, 45.0, 36.45, 45.1,
    36.5, 45.25, 36.6, 45.45, 36.7, 45.25, 36.75, 45.1, 37.3, 44.9, 37.8, 44.72, 38.4, 44.35, 39.08, 44.1, 39.73, 43.58,
    40.3, 43.2, 41.0, 43.0, 41.5, 42.5, 41.67, 42.15, 41.63, 41.64, 40.52, 41.03, 39.72, 41.0, 38.4, 40.92, 37.88, 40.98,
    37.3, 41.1, 36.9, 41.35, 36.33, 41.28, 35.95, 41.72, 35.15, 42.02, 34.95, 42.1, 33.75, 41.98, 33.0, 41.9, 32.4, 41.75,
    31.8, 41.45, 31.4, 41.28, 30.65, 41.12, 30.25, 41.18, 29.6, 41.18],
  /* Asowsches Meer */
  [36.6, 45.4, 35.5, 45.3, 34.95, 45.75, 34.8, 46.17, 35.4, 46.5, 36.8, 46.75, 37.55, 47.1, 38.4, 47.15, 39.25, 47.25,
    38.9, 46.95, 38.27, 46.7, 37.9, 46.2, 38.0, 46.0, 37.6, 45.6, 37.4, 45.3, 36.8, 45.35],
  /* Marmarameer */
  [26.7, 40.4, 27.5, 40.97, 28.25, 41.07, 28.98, 41.0, 29.1, 40.95, 29.2, 40.88, 29.9, 40.75, 29.4, 40.7, 29.15, 40.43,
    28.88, 40.38, 27.97, 40.35, 27.85, 40.5, 27.8, 40.4, 27.3, 40.4, 26.7, 40.3],
  /* Kaspisches Meer */
  [47.9, 46.0, 49.0, 46.6, 50.5, 46.9, 52.5, 46.9, 53.1, 46.6, 53.0, 45.6, 51.3, 45.2, 50.3, 44.6, 51.15, 43.65, 52.3, 42.0,
    53.0, 41.6, 53.0, 40.0, 53.6, 39.3, 53.9, 37.6, 54.0, 37.0, 53.0, 36.75, 52.0, 36.65, 50.5, 37.0, 49.45, 37.47,
    48.87, 38.45, 48.85, 38.75, 49.3, 39.4, 49.85, 40.37, 50.4, 40.42, 49.5, 40.75, 49.0, 41.4, 48.3, 42.05, 47.5, 42.98,
    47.5, 43.6, 47.1, 44.2, 47.0, 45.0, 47.4, 45.4, 47.8, 45.6, 48.6, 46.0],
  /* Rotes Meer mit den Golfen von Suez und Akaba */
  [32.45, 30.0, 32.45, 29.6, 32.95, 28.4, 33.75, 27.3, 34.3, 26.1, 34.9, 25.1, 35.5, 24.0, 35.8, 23.8, 35.6, 23.3, 36.5, 22.2,
    37.2, 21.0, 37.3, 19.5, 37.5, 15.0, 42.0, 15.0, 40.3, 20.0, 39.2, 21.4, 39.0, 22.8, 38.1, 24.0, 37.3, 25.0, 36.5, 26.2,
    35.7, 27.3, 35.15, 28.0, 34.85, 28.6, 34.95, 29.3, 35.0, 29.55, 34.85, 29.5, 34.65, 28.95, 34.52, 28.5, 34.3, 27.85,
    34.25, 27.72, 33.7, 28.25, 33.3, 29.05, 32.95, 29.75, 32.75, 30.0],
  /* Persischer Golf, an der Straße von Hormus zum Rand hin offen */
  [48.5, 29.95, 49.5, 30.0, 50.3, 29.4, 50.85, 28.9, 51.4, 27.9, 52.6, 27.4, 53.7, 26.8, 54.6, 26.5, 55.6, 26.75, 56.3, 27.15,
    58, 27.2, 58, 26.3, 56.35, 26.4, 56.1, 26.05, 55.9, 25.75, 55.3, 25.25, 54.4, 24.45, 53.5, 24.1, 52.3, 24.0, 51.6, 24.0,
    51.6, 25.3, 51.25, 26.15, 50.85, 25.6, 50.75, 24.75, 50.2, 25.8, 50.1, 26.4, 49.6, 27.1, 48.85, 27.9, 48.4, 28.5,
    48.0, 29.1, 47.75, 29.4, 48.0, 29.95]
];

/* Meerengen, die nach dem Aufrauen sicher offen bleiben müssen (Linien in Länge/Breite) */
const MEERENGEN = [
  [-6.1, 35.92, -5.1, 35.98],                 // Gibraltar
  [26.15, 40.03, 26.4, 40.2, 26.7, 40.38],    // Dardanellen
  [29.02, 40.98, 29.1, 41.24],                // Bosporus
  [15.62, 37.98, 15.66, 38.3],                // Straße von Messina
  [36.58, 45.2, 36.6, 45.45]                  // Straße von Kertsch
];

/* Flüsse [Länge, Breite, …] – breit = 2 bei Nil-Unterlauf. fruchtbar = grünes Band im Trockenland. */
const FLUESSE = [
  { name: 'nil', fruchtbar: 2.2, pkt: [30.5, 20, 30.9, 21.0, 31.35, 21.8, 31.9, 22.4, 32.5, 23.3, 32.9, 24.1, 32.9, 25.0, 32.65, 25.7,
    32.7, 26.0, 32.2, 26.2, 31.6, 26.6, 31.2, 27.2, 30.8, 28.0, 31.0, 29.0, 31.25, 30.05] },
  { name: 'nil-rosette', fruchtbar: 1, pkt: [31.25, 30.05, 30.9, 30.6, 30.55, 31.1, 30.4, 31.45] },
  { name: 'nil-damiette', fruchtbar: 1, pkt: [31.25, 30.05, 31.35, 30.6, 31.6, 31.1, 31.85, 31.5] },
  { name: 'donau', pkt: [8.5, 48.0, 10.0, 48.4, 12.0, 48.9, 13.5, 48.5, 16.4, 48.2, 17.1, 48.1, 18.8, 47.8, 19.0, 47.5,
    18.9, 46.0, 19.5, 45.3, 20.4, 44.8, 21.5, 44.7, 22.5, 44.6, 22.8, 43.8, 24.0, 43.7, 25.0, 43.65, 26.5, 44.0, 27.9, 44.1,
    28.1, 45.3, 28.8, 45.25, 29.7, 45.2] },
  { name: 'rhein', pkt: [9.6, 47.6, 8.6, 47.6, 7.6, 47.6, 7.8, 48.5, 8.4, 49.0, 8.5, 49.5, 8.2, 50.0, 7.6, 50.35, 7.0, 50.9,
    6.6, 51.5, 5.9, 51.85, 4.5, 51.9] },
  { name: 'tiber', pkt: [12.0, 43.5, 12.4, 43.1, 12.6, 42.5, 12.5, 41.9, 12.25, 41.73] },
  { name: 'po', pkt: [7.5, 45.0, 9.0, 45.1, 10.5, 45.0, 11.6, 45.05, 12.4, 44.95] },
  { name: 'rhone', pkt: [6.1, 46.2, 5.4, 45.9, 4.85, 45.75, 4.8, 44.8, 4.7, 44.0, 4.6, 43.45] },
  { name: 'euphrat', fruchtbar: 1.4, pkt: [38.5, 39.4, 38.3, 38.0, 38.0, 36.8, 39.0, 36.0, 40.5, 34.8, 41.5, 34.4, 43.0, 33.4,
    44.4, 32.5, 45.5, 31.5, 46.5, 31.0, 47.4, 31.0, 48.0, 30.5, 48.5, 30.0] },
  { name: 'tigris', fruchtbar: 1.4, pkt: [40.5, 38.4, 41.0, 37.9, 42.2, 37.3, 43.1, 36.35, 43.7, 35.0, 44.4, 33.3, 45.5, 32.5,
    46.5, 31.7, 47.4, 31.0] },
  { name: 'dnepr', pkt: [30.6, 52.0, 30.5, 50.5, 31.5, 49.5, 33.5, 49.0, 35.0, 48.0, 34.0, 47.4, 33.0, 46.8, 32.1, 46.6] },
  { name: 'don', pkt: [40.5, 50.5, 41.5, 49.0, 41.0, 48.0, 40.0, 47.5, 39.25, 47.25] },
  { name: 'wolga', pkt: [46.0, 51.0, 45.5, 49.0, 44.5, 48.6, 46.5, 47.6, 47.9, 46.0] }
];
/* Das Nildelta als grünes Dreieck */
const DELTA = [31.25, 29.95, 29.85, 31.2, 30.4, 31.55, 31.9, 31.55, 32.35, 31.2];

/* Gebirge als Kämme: art (schnee/fels/sand), groesse 0…2, Punkte */
const GEBIRGE = [
  { art: 'schnee', g: 2, pkt: [5.6, 44.1, 6.8, 45.0, 7.0, 45.9, 8.5, 46.4, 10.0, 46.5, 11.5, 46.7, 13.0, 46.5, 14.5, 47.1, 15.8, 47.4] },
  { art: 'fels', g: 1, pkt: [6.4, 44.6, 7.4, 44.4, 8.6, 46.0, 10.4, 46.0, 12.0, 46.2, 13.5, 46.1] },
  { art: 'schnee', g: 1, pkt: [-1.8, 43.0, -0.5, 42.8, 0.8, 42.65, 2.2, 42.45] },
  { art: 'fels', g: 0, pkt: [-7.0, 43.0, -5.5, 43.05, -4.0, 43.1] },
  { art: 'fels', g: 0, pkt: [-5.2, 37.0, -3.6, 37.1, -2.6, 37.2] },
  { art: 'fels', g: 0, pkt: [-4.5, 40.3, -3.0, 40.9, -1.8, 41.4] },
  { art: 'fels', g: 1, pkt: [9.0, 44.5, 10.4, 44.2, 11.6, 43.9, 12.5, 43.3, 13.4, 42.5, 14.2, 41.8, 15.0, 41.1, 15.7, 40.4, 16.1, 39.4] },
  { art: 'fels', g: 1, pkt: [15.2, 45.0, 16.5, 44.3, 17.7, 43.6, 19.0, 42.9, 20.2, 42.2, 20.8, 41.2, 21.3, 40.2, 21.7, 39.3, 22.0, 38.7] },
  { art: 'fels', g: 0, pkt: [22.6, 43.35, 24.0, 42.8, 25.5, 42.7, 26.6, 42.65] },
  { art: 'fels', g: 0, pkt: [22.4, 41.3, 23.6, 41.6, 24.5, 41.6] },
  { art: 'fels', g: 1, pkt: [19.3, 49.3, 21.0, 49.2, 22.6, 48.8, 24.3, 47.9, 25.5, 46.8, 25.8, 45.8, 24.5, 45.45, 23.0, 45.45, 22.1, 45.1] },
  { art: 'fels', g: 1, pkt: [28.4, 37.2, 30.0, 37.0, 31.8, 37.0, 33.5, 37.2, 35.0, 37.3, 36.6, 37.8, 38.5, 38.3, 40.5, 38.5, 42.5, 38.4] },
  { art: 'fels', g: 0, pkt: [30.5, 40.6, 33.0, 41.1, 35.5, 40.9, 38.0, 40.5, 40.0, 40.4] },
  { art: 'schnee', g: 1, pkt: [41.0, 39.8, 42.4, 39.6, 44.3, 39.7] },
  { art: 'schnee', g: 2, pkt: [38.0, 44.2, 39.5, 43.6, 41.0, 43.3, 42.5, 43.0, 44.0, 42.6, 45.5, 42.1, 47.0, 41.6, 48.5, 41.0] },
  { art: 'fels', g: 0, pkt: [43.0, 41.4, 44.8, 41.0, 46.0, 40.5] },
  { art: 'fels', g: 1, abstand: 1.1, pkt: [44.6, 37.2, 46.0, 35.6, 47.2, 34.2, 48.5, 32.8, 50.0, 31.3, 51.5, 30.0, 53.0, 28.9, 55.0, 28.0] },
  { art: 'schnee', g: 1, pkt: [47.5, 37.6, 49.5, 36.9, 51.0, 36.0, 52.5, 36.0, 54.0, 36.5, 55.5, 37.2] },
  { art: 'fels', g: 0, pkt: [35.85, 33.4, 36.2, 34.2, 36.5, 34.9] },
  { art: 'schnee', g: 2, pkt: [-9.0, 30.8, -7.5, 31.2, -6.0, 31.9, -4.6, 32.5, -3.2, 33.1] },
  { art: 'fels', g: 0, pkt: [-6.5, 30.6, -4.8, 31.1, -3.5, 31.6] },
  { art: 'fels', g: 1, pkt: [-5.5, 33.0, -4.2, 33.6, -3.0, 34.1] },
  { art: 'sand', g: 1, abstand: 1.5, pkt: [-2.0, 33.6, 0.0, 34.2, 2.0, 34.6, 4.0, 35.2, 6.0, 35.3, 8.0, 35.4, 9.3, 35.6] },
  { art: 'fels', g: 0, pkt: [-5.3, 35.1, -4.0, 35.0, -3.2, 34.9] },
  { art: 'fels', g: 0, pkt: [1.5, 36.3, 3.5, 36.5, 5.5, 36.4, 7.0, 36.4] },
  { art: 'sand', g: 0, pkt: [33.6, 28.8, 34.1, 28.5] },
  { art: 'sand', g: 0, abstand: 2.4, pkt: [33.0, 27.4, 33.7, 26.2, 34.6, 24.8, 35.5, 23.2] },
  { art: 'sand', g: 1, abstand: 2.0, pkt: [36.2, 28.3, 37.3, 26.6, 38.4, 25.0, 39.5, 23.3, 40.4, 21.8, 41.0, 20.4] },
  { art: 'sand', g: 0, pkt: [43.0, 36.8, 44.5, 37.1] },
  { art: 'fels', g: 0, pkt: [23.75, 35.3, 24.8, 35.2, 25.6, 35.15] },
  { art: 'fels', g: 0, pkt: [32.7, 34.95, 33.2, 34.95] },
  { art: 'fels', g: 0, pkt: [14.6, 37.9, 15.0, 37.75] },
  { art: 'fels', g: 0, pkt: [9.0, 42.1, 9.1, 42.5] },
  { art: 'fels', g: 0, pkt: [9.2, 40.0, 9.25, 40.4] },
  { art: 'fels', g: 0, pkt: [-4.0, 54.4, -3.3, 54.5] },
  { art: 'fels', g: 0, pkt: [3.0, 45.5, 2.8, 44.9] }
];

/* Landschaften als weiche Flecken { lon, lat, rx, ry, s }: s = Stärke. Wert = max über alle Flecken. */
const WUESTEN = [
  { lon: 8, lat: 25, rx: 26, ry: 7, s: 1 }, { lon: 28, lat: 25.5, rx: 9, ry: 6.6, s: 1 }, { lon: 33.5, lat: 24, rx: 5, ry: 6, s: 1 },
  { lon: 34, lat: 29.7, rx: 2.2, ry: 2, s: 1 }, { lon: 44, lat: 24, rx: 12, ry: 8.5, s: 1 }, { lon: 40.5, lat: 33, rx: 4.3, ry: 2.8, s: 1 },
  { lon: 55, lat: 33.5, rx: 4.5, ry: 3.2, s: 1 }, { lon: 56, lat: 40.5, rx: 3.6, ry: 3, s: 1 }, { lon: 18, lat: 31, rx: 5, ry: 1.2, s: 0.9 },
  { lon: -6, lat: 23, rx: 7, ry: 5, s: 1 }, { lon: 52.5, lat: 23, rx: 5, ry: 4, s: 1 }, { lon: 47, lat: 28.5, rx: 2.5, ry: 1.5, s: 0.8 }
];
const STEPPEN = [
  { lon: 38, lat: 47.6, rx: 12.5, ry: 3.4, s: 1 }, { lon: 50, lat: 46.5, rx: 6, ry: 3.5, s: 1 }, { lon: 34, lat: 39, rx: 4.6, ry: 1.6, s: 1 },
  { lon: -3.8, lat: 40, rx: 3.2, ry: 2.2, s: 0.8 }, { lon: 2, lat: 33.6, rx: 7.5, ry: 1.5, s: 1 }, { lon: 40, lat: 36.2, rx: 4.6, ry: 1.6, s: 1 },
  { lon: 50.5, lat: 34.2, rx: 5, ry: 2.6, s: 1 }, { lon: 10, lat: 33.4, rx: 2.5, ry: 1.2, s: 1 }, { lon: 37, lat: 31.8, rx: 1.6, ry: 2.6, s: 0.9 },
  { lon: 44.5, lat: 32.6, rx: 3, ry: 2, s: 1 }, { lon: 22, lat: 32.2, rx: 2.4, ry: 0.8, s: 0.7 }, { lon: 13.5, lat: 32.2, rx: 2.5, ry: 0.8, s: 0.8 },
  { lon: 0, lat: 37.8, rx: 2.2, ry: 1.0, s: 0.6 }, { lon: 54, lat: 28.8, rx: 4, ry: 2.2, s: 1 },
  { lon: -2, lat: 32.4, rx: 6.5, ry: 1.6, s: 1 }, { lon: 6, lat: 33.0, rx: 4, ry: 1.4, s: 1 }, { lon: 12.5, lat: 31.6, rx: 3, ry: 1.0, s: 1 }, { lon: 26, lat: 45.0, rx: 3, ry: 1.0, s: 0.6 }
];
const WAELDER = [
  { lon: 12, lat: 51.8, rx: 8.5, ry: 4.4, s: 1 }, { lon: 2, lat: 47, rx: 5, ry: 3.6, s: 0.75 }, { lon: 25, lat: 46.6, rx: 3.6, ry: 2.2, s: 1 },
  { lon: 22, lat: 50.5, rx: 6.5, ry: 3, s: 0.85 }, { lon: 32, lat: 53.8, rx: 10, ry: 2.8, s: 0.7 }, { lon: 20, lat: 43.6, rx: 4.5, ry: 2.4, s: 0.55 },
  { lon: -2, lat: 53, rx: 3, ry: 3, s: 0.45 }, { lon: -6, lat: 42.9, rx: 3.2, ry: 1, s: 0.5 }, { lon: 42, lat: 42.4, rx: 3.6, ry: 1.4, s: 0.6 },
  { lon: 36, lat: 41.0, rx: 6, ry: 0.9, s: 0.5 }, { lon: 10, lat: 46.5, rx: 4.5, ry: 1.3, s: 0.45 }, { lon: 13.5, lat: 42.5, rx: 1.6, ry: 2, s: 0.3 },
  { lon: 16.3, lat: 39.2, rx: 0.8, ry: 0.9, s: 0.5 }, { lon: 35.9, lat: 34.0, rx: 0.5, ry: 0.8, s: 0.6 }, { lon: 51, lat: 36.7, rx: 3, ry: 0.6, s: 0.7 },
  { lon: -8, lat: 53.3, rx: 2, ry: 2, s: 0.3 }, { lon: 27, lat: 41.8, rx: 1.6, ry: 0.8, s: 0.45 }, { lon: 24.5, lat: 44.5, rx: 2, ry: 0.6, s: 0.35 }
];

function fleckWert(liste, lon, lat, steil) {
  let w = 0;
  for (const f of liste) {
    const dx = (lon - f.lon) / f.rx, dy = (lat - f.lat) / f.ry;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1) w = Math.max(w, Math.min(1, (1 - d) * steil) * f.s);
  }
  return w;
}

/* =====================================================================================
   3. Landmaske (ohne Browser)
   ===================================================================================== */

/** Füllt ein Vieleck (Länge/Breite) in ein Feld: Pixel, deren Mitte innen liegt, bekommen wert.
    Gibt die Zahl der gefüllten Pixel zurück; sammle = Liste, in die die Indizes kommen (oder null). */
function fuelleVieleck(feld, liste, wert, sammle = null) {
  let anzahl = 0;
  const n = liste.length / 2, xs = new Float64Array(n), ys = new Float64Array(n);
  for (let i = 0; i < n; i++) { xs[i] = fx(liste[2 * i]); ys[i] = fy(liste[2 * i + 1]); }
  const schnitt = [];
  for (let y = 0; y < KARTEN_H; y++) {
    const yc = y + 0.5;
    schnitt.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const y0 = ys[j], y1 = ys[i];
      if ((y0 <= yc) !== (y1 <= yc)) schnitt.push(xs[j] + (yc - y0) / (y1 - y0) * (xs[i] - xs[j]));
    }
    schnitt.sort((a, b) => a - b);
    for (let k = 0; k + 1 < schnitt.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(schnitt[k] - 0.5)), x1 = Math.min(KARTEN_B, Math.ceil(schnitt[k + 1] - 0.5));
      for (let x = x0; x < x1; x++) { feld[y * KARTEN_B + x] = wert; if (sammle) sammle.push(y * KARTEN_B + x); }
      anzahl += Math.max(0, x1 - x0);
    }
  }
  return anzahl;
}

/** Ruft fn(x, y) für jedes Pixel einer Linie durch die Punkte (Länge/Breite) auf. */
function linie(pkt, fn) {
  for (let i = 0; i + 3 < pkt.length; i += 2) {
    let x0 = Math.round(fx(pkt[i]) - 0.5), y0 = Math.round(fy(pkt[i + 1]) - 0.5);
    const x1 = Math.round(fx(pkt[i + 2]) - 0.5), y1 = Math.round(fy(pkt[i + 3]) - 0.5);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let fehler = dx + dy;
    for (;;) {
      fn(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * fehler;
      if (e2 >= dy) { fehler += dy; x0 += sx; }
      if (e2 <= dx) { fehler += dx; y0 += sy; }
    }
  }
}

let maskeGemerkt = null;

/** Landmaske der Karte: { b, h, land } mit land[y*b+x] = 1 für Land. Wird einmal gebaut. */
export function kartenMaske() {
  if (maskeGemerkt) return maskeGemerkt;
  const B = KARTEN_B, H = KARTEN_H;
  let land = new Uint8Array(B * H);
  fuelleVieleck(land, FESTLAND, 1);
  const kleineInseln = [];
  for (const insel of INSELN) {
    const pixel = [];
    if (fuelleVieleck(land, insel, 1, pixel) < 80) kleineInseln.push(pixel);
  }
  for (const meer of MEERE) fuelleVieleck(land, meer, 0);

  /* Küste aufrauen: Mehrheit der 3×3-Nachbarn, mit ruhigem Rauschen verschoben → leicht unregelmäßige Pixelkanten */
  const neu = land.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < B - 1; x++) {
    let n = 0;
    for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) n += land[(y + yy) * B + x + xx];
    if (n === 0 || n === 9) continue;
    const r = rausch(x, y, 3, 77) - 0.5;
    neu[y * B + x] = n + r * 4.2 >= 4.6 ? 1 : 0;
  }
  land = neu;
  /* kleine Inseln würden beim Aufrauen verschwinden: ihre Pixel wieder einsetzen */
  for (const pixel of kleineInseln) for (const i of pixel) land[i] = 1;

  /* Inselchen als kleine Kreise */
  for (const [lon, lat, rad] of INSELCHEN) {
    const cx = fx(lon), cy = fy(lat);
    for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
      const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) * 1.15;
      if (dx * dx + dy * dy <= rad * rad + 0.3 && x >= 0 && y >= 0 && x < B && y < H) land[y * B + x] = 1;
    }
  }

  /* Einzelne Wasserlöcher im Land füllen, einzelne Landpixel im Meer (außer Inselchen) entfernen */
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < B - 1; x++) {
    const i = y * B + x, n4 = land[i - 1] + land[i + 1] + land[i - B] + land[i + B];
    if (!land[i] && n4 === 4) land[i] = 1;
  }

  /* Meerengen offen halten */
  for (const enge of MEERENGEN) linie(enge, (x, y) => { if (x >= 0 && y >= 0 && x < B && y < H) land[y * B + x] = 0; });

  maskeGemerkt = { b: B, h: H, land };
  return maskeGemerkt;
}

/** Liegt das Kartenpixel an Land? (außerhalb: false) */
export function istLand(x, y) {
  const m = kartenMaske();
  return x >= 0 && y >= 0 && x < m.b && y < m.h && m.land[y * m.b + x] === 1;
}

/* =====================================================================================
   4. Kartengrund
   ===================================================================================== */

/* Eigene Farben (fehlen in PAL): zwei Meertöne zwischen den Wasserfarben der Palette */
const MEER = {
  welle: '#73a9c6',     // Wellenstrich auf mittlerem Blau (zwischen c und l)
  tief: '#2a5f80'       // tiefster Ozean (etwas dunkler als C)
};
const F = { ...FZ };
for (const k in MEER) F[k] = farbZahl(MEER[k]);

const GRAS = 1, STEPPE = 2, WUESTE = 3;

/* Abstand jedes Meerpixels zum nächsten Land in Pixeln (Chamfer 3/4, ergibt runde Bänder), Land = 0 */
function meerAbstand(land) {
  const B = KARTEN_B, H = KARTEN_H, d = new Float32Array(B * H);
  for (let i = 0; i < B * H; i++) d[i] = land[i] ? 0 : 1e6;
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {
    const i = y * B + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3);
    if (y > 0) {
      v = Math.min(v, d[i - B] + 3);
      if (x > 0) v = Math.min(v, d[i - B - 1] + 4);
      if (x < B - 1) v = Math.min(v, d[i - B + 1] + 4);
    }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = B - 1; x >= 0; x--) {
    const i = y * B + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x < B - 1) v = Math.min(v, d[i + 1] + 3);
    if (y < H - 1) {
      v = Math.min(v, d[i + B] + 3);
      if (x < B - 1) v = Math.min(v, d[i + B + 1] + 4);
      if (x > 0) v = Math.min(v, d[i + B - 1] + 4);
    }
    d[i] = v;
  }
  const ab = new Int16Array(B * H);
  for (let i = 0; i < B * H; i++) ab[i] = d[i] === 0 ? 0 : Math.min(999, Math.round(d[i] / 3));
  return ab;
}

/** Kleiner Pixelberg: Fuß bei (cx, fuss), Größe 0…2, mit Nebengipfel und leicht unruhigen Hängen.
    Licht rechts, Schatten links, dunkler Umriss oben und seitlich. */
const BERG_FARBEN = {
  schnee: { kappe: ['0', 'W'], schatten: 'S', licht: 's', kante: 'q', tief: 'z', kappeZeilen: 0.42 },
  fels: { kappe: ['S', 'q'], schatten: 'S', licht: 's', kante: 'q', tief: 'z', kappeZeilen: 0.2 },
  sand: { kappe: ['d', 'H'], schatten: 'd', licht: 'e', kante: 'H', tief: 'D', kappeZeilen: 0.2 },
  /* im Winter: Hochgebirge bis weit hinab verschneit, niedrigere Berge zur Hälfte */
  schneeWinter: { kappe: ['4', 'W'], schatten: 'S', licht: 's', kante: 'q', tief: 'z', kappeZeilen: 0.65 },
  felsWinter: { kappe: ['4', 'W'], schatten: 'S', licht: 's', kante: 'q', tief: 'z', kappeZeilen: 0.45 }
};
function maleBerg(bild, land, cx, fuss, g, art, z) {
  const flach = art === 'sand', f = BERG_FARBEN[art];
  const hoehe = (flach ? [3, 4, 5] : [4, 6, 8])[g], breit = (flach ? [4, 6, 7] : [3, 5, 6])[g];
  const steig = (hoehe - 1) / breit;
  const gipfel = [{ x: cx, h: hoehe }];
  if (g > 0 || z() < 0.5) {
    const seite = z() < 0.5 ? -1 : 1;
    gipfel.push({ x: cx + seite * Math.max(2, Math.round(breit * (0.6 + z() * 0.3))), h: Math.max(2, Math.round(hoehe * (0.5 + z() * 0.2))) });
  }
  const koerper = new Map();
  for (let x = cx - breit * 2 - 1; x <= cx + breit * 2 + 1; x++) {
    let best = null, top = 0;
    for (const p of gipfel) {
      const s = p.h - Math.abs(x - p.x) * steig;
      if (s > top) { top = s; best = p; }
    }
    if (!best) continue;
    top = Math.round(top - (hash(x, fuss, 71) < 0.3 && x !== best.x ? 1 : 0));
    for (let hy = 1; hy <= top; hy++) {
      const y = fuss - hy + 1, vonOben = best.h - hy;
      let farbe;
      if (vonOben < Math.ceil(best.h * f.kappeZeilen)) farbe = x < best.x ? f.kappe[0] : f.kappe[1];
      else if (x < best.x) farbe = hy <= 1 || x <= best.x - Math.floor((best.h - hy) / steig) ? f.tief : f.schatten;
      else farbe = x >= best.x + Math.floor((best.h - hy) / steig) ? f.kante : f.licht;
      koerper.set(y * KARTEN_B + x, farbe);
    }
  }
  /* ein paar Felsstriche im Licht */
  for (let k = 0; k < g + 1; k++) {
    const hy = 2 + Math.floor(z() * Math.max(1, hoehe - 3)), x = cx + 1 + Math.floor(z() * 2);
    const i = (fuss - hy + 1) * KARTEN_B + x;
    if (koerper.get(i) === f.licht) koerper.set(i, f.schatten);
  }
  for (const [i, farbe] of koerper) if (land[i]) bild.d[i] = F[farbe];
  for (const i of koerper.keys()) {
    const x = i % KARTEN_B, y = (i / KARTEN_B) | 0;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1]]) {
      const j = ny * KARTEN_B + nx;
      if (nx < 0 || ny < 0 || nx >= KARTEN_B || koerper.has(j) || !land[j]) continue;
      bild.d[j] = F.k;
    }
  }
}

/* Bäumchen 4×4 (Licht oben rechts) */
const BAUM = ['.gh.', 'Gggh', 'jGgg', '.jJ.'];
const BAUM_DUNKEL = ['.Gg.', 'jGGg', 'JjGG', '.JJ.'];
const BAUM_WINTER = ['.7G.', 'j77G', 'Jj77', '.JJ.'];           // gedämpft, ohne Schnee
const BAUM_VERSCHNEIT = ['.0W.', '770W', 'j770', '.jj.'];
const BAUM_KAHL = ['S.S.', '.zS.', '.zS.', '.z..'];
function maleBaum(bild, land, x, y, karte) {
  for (let r = 0; r < 4; r++) for (let s = 0; s < 4; s++) {
    const z = karte[r][s];
    if (z === '.') continue;
    const xx = x + s, yy = y + r;
    if (xx < 0 || yy < 0 || xx >= KARTEN_B || yy >= KARTEN_H || !land[yy * KARTEN_B + xx]) continue;
    bild.d[yy * KARTEN_B + xx] = F[z];
  }
}

/** Fester Zufall als Folge (wie in den Sprites) */
function folge(s) {
  let a = s >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* Winter auf der Karte: Wie kalt ist es wo? 0 = kein Schnee … 1 = alles weiß. Nach der geografischen Breite (nördlich
   der Alpen liegt Schnee, am Mittelmeer nicht), dazu rings um die Gebirge mehr. Auf dem groben Raster der Landschaften
   (alle 4 Pixel, RB × RH Werte); je Gebirgsstück werden nur die Rasterpunkte ringsum gerechnet. */
function kaelteRaster(RB, RH) {
  const feld = new Float32Array(RB * RH), dazu = new Float32Array(RB * RH);       // dazu = Zuschlag der Gebirge
  for (const kamm of GEBIRGE) {
    if (kamm.art === 'sand') continue;
    const hoch = kamm.art === 'schnee', p = kamm.pkt, weit = [4, 8, 13][kamm.g] + (hoch ? 3 : 0);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = fx(p[i]), ay = fy(p[i + 1]), bx = fx(p[i + 2]) - ax, by = fy(p[i + 3]) - ay;
      const x0 = Math.max(0, Math.floor((Math.min(ax, ax + bx) - weit) / 4)), x1 = Math.min(RB - 1, Math.ceil((Math.max(ax, ax + bx) + weit) / 4));
      const y0 = Math.max(0, Math.floor((Math.min(ay, ay + by) - weit) / 4)), y1 = Math.min(RH - 1, Math.ceil((Math.max(ay, ay + by) + weit) / 4));
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const x = gx * 4 - ax, y = gy * 4 - ay, t = Math.max(0, Math.min(1, (x * bx + y * by) / (bx * bx + by * by || 1)));
        const ab = Math.hypot(x - bx * t, y - by * t) / weit, j = gy * RB + gx;
        if (ab >= 1) continue;
        dazu[j] = Math.max(dazu[j], (1 - ab) * (hoch ? 0.8 : 0.45));
        if (hoch) feld[j] = Math.max(feld[j], 0.85 - ab * 0.9);                     // Hochgebirge: überall Schnee
      }
    }
  }
  for (let gy = 0; gy < RH; gy++) {
    const breite = (zuLat(gy * 4) - 41) / 11.5;
    for (let gx = 0; gx < RB; gx++) { const j = gy * RB + gx; feld[j] = Math.max(0, Math.min(1, Math.max(feld[j], breite + dazu[j]))); }
  }
  return feld;
}

/** Baut den Kartengrund als Pixelbild { b, h, d } (ohne Browser). winter = true: Schnee im Norden und auf den Bergen,
    das übrige Land gedämpft; Meer, Küsten und Gelände sind dieselben. */
export function baueKartenGrundBild(winter = false) {
  const B = KARTEN_B, H = KARTEN_H;
  const { land } = kartenMaske();
  const bild = neuesBild(B, H), d = bild.d;
  const ab = meerAbstand(land);

  /* fruchtbare Bänder an Nil, Euphrat, Tigris und das Delta */
  const fruchtbar = new Uint8Array(B * H);
  fuelleVieleck(fruchtbar, DELTA, 1);
  for (const fl of FLUESSE) if (fl.fruchtbar) {
    const r = fl.fruchtbar, ri = Math.ceil(r);
    linie(fl.pkt, (x, y) => {
      for (let yy = -ri; yy <= ri; yy++) for (let xx = -ri; xx <= ri; xx++) {
        if (xx * xx + yy * yy > r * r + 0.5) continue;
        const nx = x + xx, ny = y + yy;
        if (nx >= 0 && ny >= 0 && nx < B && ny < H) fruchtbar[ny * B + nx] = 1;
      }
    });
  }

  /* Landschaftswerte auf einem groben Raster (alle 4 Pixel), dazwischen weich gemittelt – spart Rechenzeit */
  const RB = Math.ceil(B / 4) + 2, RH = Math.ceil(H / 4) + 2;
  const rW = new Float32Array(RB * RH), rSt = new Float32Array(RB * RH), rWa = new Float32Array(RB * RH), rKa = winter ? kaelteRaster(RB, RH) : null;
  for (let gy = 0; gy < RH; gy++) for (let gx = 0; gx < RB; gx++) {
    const lon = zuLon(gx * 4), lat = zuLat(gy * 4), j = gy * RB + gx;
    rW[j] = fleckWert(WUESTEN, lon, lat, 3.5); rSt[j] = fleckWert(STEPPEN, lon, lat, 2.2); rWa[j] = fleckWert(WAELDER, lon, lat, 3);
  }
  const mittel = (feld, x, y) => {
    const gx = x / 4, gy = y / 4, ix = gx | 0, iy = gy | 0, tx = gx - ix, ty = gy - iy, j = iy * RB + ix;
    return (feld[j] * (1 - tx) + feld[j + 1] * tx) * (1 - ty) + (feld[j + RB] * (1 - tx) + feld[j + RB + 1] * tx) * ty;
  };

  /* Gelände je Landpixel */
  const art = new Uint8Array(B * H), wald = new Float32Array(B * H), schnee = new Uint8Array(B * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < B; x++) {
      const i = y * B + x;
      const rw = rasterwert(x, y) - 0.5;
      if (!land[i]) {
        /* Meer: dunkle Küstenlinie, heller Saum, gerastert ins Mittelblau, draußen tief */
        const a = ab[i];
        let f;
        if (a === 1) f = F.k;
        else if (a === 2) f = F.l;
        else if (a === 3) f = rw < 0 ? F.l : F.c;
        else if (a === 4) f = rw < -0.3 ? F.l : F.c;
        else if (a < 11) f = F.c;
        else if (a < 13) f = rw < 0 ? F.C : F.c;
        else if (a < 22) f = F.C;
        else if (a < 25) f = rw < 0 ? F.tief : F.C;
        else f = F.tief;
        d[i] = f;
        continue;
      }
      const n1 = (rausch(x, y, 7, 3) - 0.5) * 0.8 + (rausch(x, y, 19, 4) - 0.5) * 1.1;
      const w = mittel(rW, x, y), st = mittel(rSt, x, y);
      let a = GRAS;
      if (!fruchtbar[i]) {
        /* Rauschen nur am Rand eines Gebiets (dort ist der Wert mittel), im Kern bleibt es ruhig */
        const rand = (v) => v + (n1 * 0.9 + rw * 0.25) * Math.min(1, v * (1 - v) * 4.5);
        const tr = Math.max(st * 0.9, w);
        if (rand(w) > 0.5) a = WUESTE;
        else if (rand(tr) > 0.45 || w > 0.35) a = STEPPE;
      }
      art[i] = a;
      const v = rausch(x, y, 6, 5) + rw * 0.18;
      if (a === GRAS) {
        wald[i] = mittel(rWa, x, y) * (0.75 + (rausch(x, y, 7, 11) - 0.5) * 0.9);
        d[i] = wald[i] > 0.55 ? (v < 0.5 ? F.G : F.rasenDunkel) : v < 0.34 ? F.rasenDunkel : v > 0.7 ? F.rasenHell : F.g;
        if (hash(x, y, 21) < 0.025) d[i] = F.G;
      } else if (a === STEPPE) {
        d[i] = v < 0.36 ? F.herbstHell : v > 0.72 ? F.sommerRasen : F.sommerHell;
        if (hash(x, y, 22) < 0.03) d[i] = F.herbstDunkel;
      } else {
        d[i] = v < 0.2 ? F.pflasterWarm : v > 0.78 ? F.pflasterHell : F.pflaster;
      }
      if (!winter) continue;
      /* Winter: wo es kalt genug ist, liegt Schnee (großflächig, Rand leicht gerastert); sonst fahles Gras */
      const kalt = mittel(rKa, x, y) + (rausch(x, y, 11, 81) - 0.5) * 0.65 + (v - 0.5) * 0.22;
      if (kalt > 0.5) {
        schnee[i] = 1;
        d[i] = kalt < 0.55 ? F.s : v < 0.3 ? F['4'] : v > 0.68 && kalt > 0.7 ? F.W : F['0'];
        if (wald[i] > 0.55) d[i] = v < 0.42 ? F.winterDunkel : v < 0.6 ? F.s : F['4'];       // Waldboden, halb verschneit
      } else if (a === GRAS) {
        if (fruchtbar[i]) d[i] = v < 0.4 ? F.G : F.rasenDunkel;
        else d[i] = wald[i] > 0.55 ? (v < 0.5 ? F.winterWald : F.winterWild) : v < 0.34 ? F.winterDunkel : v > 0.7 ? F.winterHell : F.winterRasen;
      } else if (a === STEPPE) {
        d[i] = v < 0.36 ? F.winterRasen : v > 0.72 ? F.T : F.winterHell;
      }
    }
  }

  /* Dünen: kleine Bögen, oben hell, darunter Schatten */
  for (let gy = 0; gy < H; gy += 4) for (let gx = (gy / 4) % 2 ? 3 : 0; gx < B; gx += 6) {
    if (hash(gx, gy, 31) > 0.5 + (rausch(gx, gy, 24, 34) - 0.5) * 0.9) continue;
    const x = gx + Math.floor(hash(gx, gy, 32) * 4), y = gy + Math.floor(hash(gx, gy, 33) * 3);
    let alle = true;
    for (let k = -1; k <= 4 && alle; k++) for (let r = -1; r <= 2 && alle; r++) {
      const j = (y + r) * B + x + k;
      if (y + r < 0 || y + r >= H || x + k < 0 || x + k >= B || art[j] !== WUESTE) alle = false;
    }
    if (!alle) continue;
    d[(y + 1) * B + x] = F.pflasterLicht; d[y * B + x + 1] = F.pflasterLicht; d[y * B + x + 2] = F.pflasterLicht;
    d[(y + 1) * B + x + 3] = F.pflasterLicht;
    d[(y + 1) * B + x + 1] = F.pflasterWarm; d[(y + 1) * B + x + 2] = F.T; d[(y + 2) * B + x + 2] = F.pflasterWarm;
  }

  /* Steppe: Grasbüschel als kurze Striche */
  for (let gy = 0; gy < H; gy += 4) for (let gx = (gy / 4) % 2 ? 2 : 0; gx < B; gx += 5) {
    if (hash(gx, gy, 41) > 0.45) continue;
    const x = gx + Math.floor(hash(gx, gy, 42) * 3), y = gy + Math.floor(hash(gx, gy, 43) * 3), i = y * B + x;
    if (y >= H - 1 || x >= B - 1 || art[i] !== STEPPE || art[i + 1] !== STEPPE || art[i - B] !== STEPPE) continue;
    const halm = schnee[i] ? F.S : F.herbstDunkel;
    d[i] = halm; d[i - B + 1] = halm; d[i + 1] = !winter ? F.sommerRasen : schnee[i] ? F.s : F.winterDunkel;
  }

  /* Wellen: kleine Bögen im offenen Meer, ruhig verteilt */
  for (let gy = 2; gy < H; gy += 7) for (let gx = (gy / 7) % 2 ? 5 : 0; gx < B; gx += 11) {
    if (hash(gx, gy, 51) > 0.55) continue;
    const x = gx + Math.floor(hash(gx, gy, 52) * 5), y = gy + Math.floor(hash(gx, gy, 53) * 3);
    let frei = true;
    for (let k = -1; k <= 4 && frei; k++) for (let r = -2; r <= 2 && frei; r++) {
      const j = (y + r) * B + x + k;
      if (y + r < 0 || y + r >= H || x + k < 0 || x + k >= B || land[j] || ab[j] < 5) frei = false;
    }
    if (!frei) continue;
    const grund = d[y * B + x], f = grund === F.c ? F.welle : F.c;
    d[y * B + x] = f; d[(y - 1) * B + x + 1] = f; d[(y - 1) * B + x + 2] = f; d[y * B + x + 3] = f;
  }

  /* Flüsse */
  const fluss = new Uint8Array(B * H);
  for (const fl of FLUESSE) linie(fl.pkt, (x, y) => {
    if (x < 0 || y < 0 || x >= B || y >= H) return;
    const i = y * B + x;
    if (!land[i]) return;
    d[i] = schnee[i] ? F.l : F.c; fluss[i] = 1;            // im Schnee zugefroren
  });
  /* Nil-Unterlauf und Delta-Arme etwas kräftiger: hellere Kante rechts */
  linie(FLUESSE[0].pkt, (x, y) => {
    const i = y * B + x + 1;
    if (x + 1 < B && y >= 0 && y < H && land[i] && !fluss[i]) { d[i] = F.l; fluss[i] = 1; }
  });

  /* Berge und Bäume, von hinten nach vorn */
  const dinge = [];
  const z = folge(4711);
  for (const kamm of GEBIRGE) {
    const pkt = kamm.pkt;
    for (let i = 0; i + 3 < pkt.length; i += 2) {
      const x0 = fx(pkt[i]), y0 = fy(pkt[i + 1]), x1 = fx(pkt[i + 2]), y1 = fy(pkt[i + 3]);
      const len = Math.hypot(x1 - x0, y1 - y0), schritt = [4.5, 5.5, 6.5][kamm.g] * (kamm.abstand || 1);
      const n = Math.max(1, Math.round(len / schritt));
      for (let k = 0; k < n; k++) {
        const t = (k + z() * 0.5) / n;
        const g = Math.max(0, Math.min(2, kamm.g - (z() < 0.35 ? 1 : 0)));
        const x = Math.round(x0 + (x1 - x0) * t + (z() - 0.5) * 3), y = Math.round(y0 + (y1 - y0) * t + (z() - 0.5) * 5);
        if (x < 2 || y < 2 || x >= B - 2 || y >= H - 1 || !land[y * B + x]) continue;
        dinge.push({ y, berg: true, x, g, art: kamm.art });
        /* breite Gebirge: kleinere Berge davor und dahinter */
        if (kamm.g === 2 && z() < 0.7) {
          const yy = y + (z() < 0.5 ? -4 : 4), xx = x + Math.round((z() - 0.5) * 5);
          if (yy > 1 && yy < H && land[yy * B + xx]) dinge.push({ y: yy, berg: true, x: xx, g: 0, art: kamm.art });
        }
      }
    }
  }
  const bergNah = new Uint8Array(B * H);
  for (const b of dinge) {
    for (let yy = -8; yy <= 1; yy++) for (let xx = -6; xx <= 6; xx++) {
      const nx = b.x + xx, ny = b.y + yy;
      if (nx >= 0 && ny >= 0 && nx < B && ny < H) bergNah[ny * B + nx] = 1;
    }
  }
  for (let gy = 0; gy < H; gy += 3) for (let gx = (gy / 3) % 2 ? 2 : 0; gx < B; gx += 4) {
    const x = gx + Math.floor(hash(gx, gy, 61) * 3), y = gy + Math.floor(hash(gx, gy, 62) * 2);
    if (x >= B - 4 || y >= H - 4) continue;
    const i = (y + 2) * B + x + 1;
    if (!land[i] || art[i] !== GRAS || fluss[i] || bergNah[i] || ab[i] !== 0) continue;
    let w = wald[i];
    if (hash(gx, gy, 63) > w * 1.25 - 0.1) continue;
    if (!land[y * B + x + 3] || !land[(y + 3) * B + x]) continue;
    const dunkel = w > 0.7 && hash(gx, gy, 64) < 0.5;
    dinge.push({ y: y + 3, baum: true, x, karte: !winter ? (dunkel ? BAUM_DUNKEL : BAUM)
      : hash(gx, gy, 65) < 0.3 ? BAUM_KAHL : schnee[i] ? BAUM_VERSCHNEIT : BAUM_WINTER });
  }
  dinge.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const ding of dinge) {
    if (ding.berg) maleBerg(bild, land, ding.x, ding.y, ding.g, winter && ding.art !== 'sand' ? ding.art + 'Winter' : ding.art, z);
    else maleBaum(bild, land, ding.x, ding.y - 3, ding.karte);
  }
  return bild;
}

const grundGemerkt = [null, null];          // [sonst, Winter]
let bauzeit = 0;

/** Kartengrund als Leinwand (Land, Meer, Gelände), winter = der verschneite. Wird beim ersten Aufruf gebaut und gemerkt. */
export function holeKartenGrund(winter = false) {
  const nr = winter ? 1 : 0;
  if (grundGemerkt[nr]) return grundGemerkt[nr];
  const t0 = performance.now();
  const bild = baueKartenGrundBild(!!winter);
  grundGemerkt[nr] = inNeueLeinwand(bild);
  bauzeit = performance.now() - t0;
  return grundGemerkt[nr];
}

/** Wie lange der Bau des Grundes gedauert hat (ms), 0 wenn noch nicht gebaut. */
export function grundBauzeit() { return bauzeit; }

function inNeueLeinwand(bild) {
  const l = document.createElement('canvas');
  l.width = bild.b; l.height = bild.h;
  const c = l.getContext('2d');
  const daten = c.createImageData(bild.b, bild.h);
  new Uint32Array(daten.data.buffer).set(bild.d);
  c.putImageData(daten, 0, 0);
  return l;
}

/* =====================================================================================
   5. Siedlungssymbole (18×17, Fuß = Ortspunkt bei Spalte 9, Zeile 15)
   ===================================================================================== */

const SYM_B = 18, SYM_H = 17, SYM_FX = 9, SYM_FY = 15;

/** Welches Bild zu welchem Volk gehört. Eine Siedlung kann es mit `art` überschreiben. */
export const SYMBOL_ART = {
  rom: 'dorf', roemer: 'stadt', etrusker: 'stadtTuff', griechen: 'tempel', makedonen: 'tempelGold', aegypter: 'pyramide',
  karthager: 'hafen', phoenizier: 'hafenPurpur', numider: 'zelte', skythen: 'jurten', gallier: 'huegel', britannier: 'huegelDunkel',
  daker: 'huegelStein', germanen: 'waldfestung', nabataeer: 'felsen', perser: 'palast', armenier: 'bergKegel', thraker: 'berg',
  illyrer: 'bergHolz', nubier: 'lehmPyramide', iberer: 'lehmMauer'
};

function symbolBild(zeichne) {
  const bild = neuesBild(SYM_B, SYM_H);
  const r = (x, y, b, h, f) => flaeche(bild, x, y, b, h, F[f]);
  const p = (x, y, f) => punkt(bild, x, y, F[f]);
  /* Dreieck mit Spitze (sx, sy), zeilen hoch, halbe Breite = floor(i * steig); links fL, rechts fR */
  const dreieck = (sx, sy, zeilen, steig, fL, fR) => {
    for (let i = 0; i < zeilen; i++) {
      const hb = Math.floor(i * steig);
      for (let x = sx - hb; x <= sx + hb; x++) punkt(bild, x, sy + i, F[x < sx ? fL : fR]);
    }
  };
  /* runde Krone: Licht oben rechts */
  const krone = (cx, cy, rad) => {
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      if (x * x + y * y > rad * rad + rad * 0.6) continue;
      const l = x - y;
      punkt(bild, cx + x, cy + y, F[l > rad ? 'h' : l > 0 ? 'g' : l > -rad ? 'G' : 'j']);
    }
  };
  zeichne(r, p, dreieck, krone);
  umriss(bild, F.k);
  return bild;
}

const SYMBOLE_ZEICHNEN = {
  dorf: (r, p) => {
    r(9, 3, 7, 1, 'o'); r(9, 4, 7, 2, 'r'); r(9, 6, 7, 1, 'R');                 // hinteres Haus: Dach
    r(10, 7, 5, 3, 'p'); r(10, 7, 5, 1, 'P'); p(13, 8, 'x');
    r(2, 6, 11, 1, 'o'); r(2, 7, 11, 2, 'r'); r(2, 9, 11, 1, 'R');              // vorderes Haus
    p(5, 8, 'R'); p(9, 7, 'R');
    r(3, 10, 9, 5, 'p'); r(3, 10, 9, 1, 'P'); r(3, 10, 1, 5, 'P');
    r(6, 12, 2, 3, 'B'); p(4, 12, 'x'); p(10, 12, 'x'); p(10, 11, 'x'); p(4, 11, 'x');
    r(14, 7, 2, 8, 'j'); r(15, 6, 1, 1, 'j'); r(15, 8, 1, 6, 'G'); p(16, 10, 'G'); p(16, 11, 'j');   // Zypresse
  },
  stadt: (r, p) => stadtMalen(r, p, 's', 'S', 'q', 'r', 'o'),
  stadtTuff: (r, p) => stadtMalen(r, p, 'e', 'd', 'H', 'R', 'r'),
  tempel: (r, p, dreieck) => tempelMalen(r, p, dreieck, 'u', 'W', false),
  tempelGold: (r, p, dreieck) => tempelMalen(r, p, dreieck, 'a', 'A', true),
  pyramide: (r, p, dreieck) => {
    dreieck(5, 7, 9, 0.6, 'pflasterWarm', 'pflasterHell');
    r(0, 7, 1, 1, 'k');
    for (let i = 0; i < 13; i++) p(10 - Math.floor(i * 0.55) - 1, 3 + i, 'k');
    dreieck(10, 3, 13, 0.55, 'pflasterWarm', 'pflasterLicht');
    for (let y = 6; y < 16; y += 3) for (let x = 10; x <= 10 + Math.floor((y - 3) * 0.55); x++) if ((x + y) % 4) p(x, y, 'pflaster');
    for (let y = 7; y < 16; y += 3) for (let x = 10 - Math.floor((y - 3) * 0.55); x < 10; x++) if ((x + y) % 4 === 0) p(x, y, 'T');
    p(10, 3, 'a'); p(10, 4, 'a'); p(9, 4, 'A'); p(11, 4, 'a');
  },
  hafen: (r, p) => hafenMalen(r, p, 'W', 'q', 'm'),
  hafenPurpur: (r, p) => hafenMalen(r, p, 'v', 'V', 'a'),
  zelte: (r, p, dreieck) => {
    dreieck(6, 4, 11, 0.55, 'n', 'b');
    for (const y of [7, 10, 13]) for (let x = 6 - Math.floor((y - 4) * 0.55); x <= 6 + Math.floor((y - 4) * 0.55); x++) p(x, y, x < 6 ? 'e' : 'H');
    r(5, 11, 2, 4, 'x'); p(6, 3, 'b');
    dreieck(13, 8, 7, 0.6, 'T', 't');
    p(13, 13, 'x'); p(13, 14, 'x'); p(12, 14, 'x'); r(11, 11, 5, 1, 'm');
  },
  jurten: (r, p) => {
    r(4, 5, 3, 1, 't'); r(3, 6, 5, 1, 't'); r(2, 7, 7, 1, 't'); r(1, 8, 9, 7, 't');      // große Jurte
    r(1, 8, 3, 7, 'T'); r(2, 7, 2, 1, 'T'); p(3, 6, 'T'); p(5, 4, 'B'); r(7, 8, 2, 1, 'q');
    r(1, 9, 9, 1, 'm'); r(1, 12, 9, 1, 'M'); r(5, 11, 2, 4, 'B'); p(5, 11, 'm'); p(6, 11, 'm');
    r(13, 8, 2, 1, 't'); r(12, 9, 4, 1, 't'); r(11, 10, 6, 5, 't');                      // kleine Jurte
    r(11, 10, 2, 5, 'T'); p(12, 9, 'T'); p(13, 7, 'B'); r(15, 10, 1, 1, 'q');
    r(11, 11, 6, 1, 'm'); r(14, 13, 1, 2, 'B');
  },
  huegel: (r, p, dreieck) => huegelMalen(r, p, dreieck, 'holz', 'y', 'Y'),
  huegelDunkel: (r, p, dreieck) => huegelMalen(r, p, dreieck, 'holz', 'T', 'B'),
  huegelStein: (r, p, dreieck) => huegelMalen(r, p, dreieck, 'stein', 'b', 'B'),
  waldfestung: (r, p, dreieck, krone) => {
    krone(4, 5, 3); r(4, 8, 1, 3, 'B');
    krone(14, 4, 3); r(14, 7, 1, 3, 'B');
    r(7, 5, 5, 1, 'T'); r(6, 6, 7, 1, 'T'); r(5, 7, 9, 3, 'T');                  // Langhaus, Strohdach
    r(9, 5, 3, 1, 't'); r(9, 6, 4, 1, 't'); r(9, 7, 5, 3, 't'); r(5, 9, 9, 1, 'B');
    p(6, 4, 'H'); p(12, 4, 'H');
    r(6, 10, 7, 2, 'b'); p(9, 11, 'x');
    for (let x = 1; x <= 16; x++) { r(x, 12, 1, 3, x % 2 ? 'b' : 'B'); if (x % 2) p(x, 11, 'b'); }   // Palisade
  },
  felsen: (r, p) => {
    r(5, 1, 6, 1, 'F'); r(3, 2, 10, 1, 'F'); r(2, 3, 13, 1, 'F'); r(1, 4, 16, 12, 'F');
    r(1, 4, 2, 12, 'r'); r(2, 3, 2, 1, 'r'); r(3, 2, 1, 1, 'r');
    p(12, 2, 'f'); r(13, 3, 2, 1, 'f'); r(15, 4, 2, 3, 'f'); p(16, 7, 'f'); p(9, 1, 'f'); p(10, 1, 'f');
    p(3, 8, 'R'); p(4, 9, 'R'); p(15, 10, 'r'); p(14, 13, 'r'); p(3, 13, 'R');
    r(8, 4, 2, 1, 'f'); r(6, 5, 6, 1, 'f');                                       // Giebel
    r(5, 6, 8, 1, 'o'); r(5, 7, 8, 9, 'f');                                       // Fassade
    r(6, 8, 1, 8, 'F'); r(11, 8, 1, 8, 'F'); r(5, 7, 1, 9, 'F');
    r(8, 10, 2, 6, 'x'); r(8, 9, 2, 1, 'F');
  },
  palast: (r, p) => {
    r(2, 3, 14, 1, 'q'); r(2, 4, 14, 1, 'u'); for (let x = 3; x < 16; x += 2) p(x, 4, 'a');
    r(2, 5, 14, 7, 'z');
    for (const x of [2, 5, 8, 11, 14]) { r(x, 5, 2, 7, 'q'); r(x, 5, 1, 7, 's'); r(x, 5, 2, 1, 'a'); }
    r(1, 12, 16, 4, 's'); r(1, 12, 16, 1, 'q'); r(1, 15, 16, 1, 'S');
    r(7, 12, 4, 4, 'q'); r(7, 13, 4, 1, 'S'); r(7, 15, 4, 1, 'S');
    p(4, 2, 'a'); p(13, 2, 'a');
  },
  berg: (r, p) => bergMalen(r, p, 'zinnen'),
  bergKegel: (r, p) => bergMalen(r, p, 'kegel'),
  bergHolz: (r, p) => bergMalen(r, p, 'holz'),
  lehmPyramide: (r, p, dreieck) => {
    dreieck(14, 2, 8, 0.4, 'pflasterWarm', 'pflaster'); p(14, 2, 'a');
    dreieck(11, 4, 5, 0.4, 'pflasterWarm', 'pflaster');
    lehmMalen(r, p);
  },
  lehmMauer: (r, p) => {
    lehmMalen(r, p);
    r(1, 12, 16, 4, 's'); r(1, 15, 16, 1, 'S'); for (let x = 1; x <= 16; x += 2) p(x, 11, 's');
    for (let x = 2; x <= 15; x += 4) p(x, 13, 'S'); for (let x = 4; x <= 15; x += 4) p(x, 14, 'q');
    r(8, 12, 2, 4, 'x');
  }
};

function stadtMalen(r, p, wand, schatten, hell, dach, dachHell) {
  r(5, 6, 4, 1, dachHell); r(5, 7, 4, 2, dach);
  r(9, 3, 4, 1, dachHell); r(9, 4, 4, 5, dach); r(9, 4, 1, 5, 'R');
  for (const x0 of [1, 14]) {
    r(x0, 5, 3, 10, wand); r(x0, 5, 1, 10, schatten); p(x0, 4, wand); p(x0 + 2, 4, wand); p(x0 + 1, 7, 'x');
    p(x0 + 2, 9, hell);
  }
  r(4, 9, 10, 6, wand); for (let x = 4; x <= 13; x += 2) p(x, 8, wand);
  r(4, 14, 10, 1, schatten); r(4, 9, 10, 1, hell);
  r(8, 11, 2, 4, 'x'); p(6, 12, hell); p(11, 11, hell); p(12, 13, schatten); p(5, 10, schatten);
}

function tempelMalen(r, p, dreieck, fries, akzent, gold) {
  for (let i = 0; i < 4; i++) r(8 - 2 * i, 3 + i, 2 + 4 * i, 1, '4');
  r(6, 5, 6, 1, '5'); r(8, 4, 2, 1, '5');
  if (gold) { p(8, 5, 'a'); p(9, 5, 'a'); p(8, 2, 'a'); p(9, 2, 'a'); }
  r(2, 7, 14, 1, 'W'); r(2, 8, 14, 1, fries);
  for (let x = 3; x < 16; x += 3) p(x, 8, akzent);
  r(2, 9, 14, 5, 'z');
  for (const x of [2, 5, 8, 11, 14]) { r(x, 9, 1, 5, '4'); r(x + 1, 9, 1, 5, 'W'); }
  r(1, 14, 16, 1, 'W'); r(1, 15, 16, 1, '5');
}

function hafenMalen(r, p, segel, segelS, wimpel) {
  r(2, 2, 3, 10, 'q'); r(2, 2, 1, 10, 's'); p(2, 1, 'q'); p(4, 1, 'q'); p(3, 4, 'x'); p(3, 7, 'x');   // Leuchtturm
  r(5, 5, 5, 7, 'p'); r(5, 5, 1, 7, 'P'); r(5, 5, 5, 1, 'q'); p(7, 7, 'x'); p(8, 9, 'x'); p(6, 9, 'x');
  r(1, 12, 9, 2, 's'); r(1, 13, 9, 1, 'S'); p(3, 12, 'q'); p(7, 12, 'q');                               // Mole
  r(13, 3, 1, 10, 'B'); p(13, 2, wimpel); p(14, 2, wimpel);                                             // Mast
  r(10, 4, 6, 6, segel); r(10, 4, 1, 6, segelS); r(10, 9, 6, 1, segelS); p(15, 4, segelS);
  r(9, 12, 8, 1, 'b'); r(10, 13, 7, 1, 'B'); r(11, 14, 5, 1, 'B'); p(16, 11, 'b'); p(9, 11, 'b');      // Rumpf
  p(11, 12, 'H'); p(13, 12, 'H'); p(15, 12, 'H');
  r(1, 14, 8, 1, 'C'); p(2, 15, 'c'); p(6, 15, 'c');
}

function huegelMalen(r, p, dreieck, wall, dach, dachS) {
  dreieck(6, 2, 7, 0.75, dachS, dach);
  dreieck(12, 4, 5, 0.75, dachS, dach);
  r(5, 8, 3, 1, 'B'); r(11, 8, 3, 1, 'B');
  if (wall === 'stein') {
    r(3, 8, 12, 4, 's'); r(3, 8, 2, 4, 'S'); r(3, 11, 12, 1, 'S');
    for (let x = 3; x <= 14; x += 2) p(x, 7, 's');
    for (let x = 6; x <= 14; x += 3) p(x, 9, 'q');
    p(8, 10, 'x'); p(9, 10, 'x'); p(8, 9, 'x'); p(9, 9, 'x');
  } else {
    for (let x = 3; x <= 14; x++) { r(x, 8, 1, 4, x % 2 ? 'b' : 'B'); if (x % 2 === 0) p(x, 7, 'b'); }
    p(8, 10, 'x'); p(9, 10, 'x'); p(8, 11, 'x'); p(9, 11, 'x');
  }
  r(3, 12, 12, 1, 'g'); r(2, 13, 14, 1, 'g'); r(1, 14, 16, 2, 'G');
  r(9, 12, 6, 1, 'h'); r(11, 13, 5, 1, 'h'); r(1, 15, 5, 1, 'j'); r(2, 13, 2, 1, 'G');
}

function bergMalen(r, p, dach) {
  for (let i = 0; i < 7; i++) {
    const y = 9 + i, x0 = 6 - Math.floor(i * 0.85), x1 = 11 + Math.floor(i * 0.85);
    r(x0, y, x1 - x0 + 1, 1, 's');
    r(x0, y, Math.max(1, 8 - x0), 1, 'S');
    p(x0, y, 'z'); p(x1, y, 'q');
  }
  p(10, 12, 'S'); p(12, 13, 'S'); p(5, 14, 'z'); p(13, 15, 'S');
  const wand = dach === 'holz' ? 'p' : 'q', wandS = dach === 'holz' ? 'P' : 's';
  r(5, 6, 8, 3, wand); r(5, 6, 1, 3, wandS); r(5, 8, 8, 1, wandS);
  for (let x = 5; x <= 8; x += 2) p(x, 5, wand);
  r(9, 3, 3, 6, wand); r(9, 3, 1, 6, wandS); p(10, 5, 'x'); r(7, 7, 1, 2, 'x');
  if (dach === 'kegel') { r(9, 2, 3, 1, 'R'); p(10, 1, 'r'); p(11, 2, 'r'); }
  else if (dach === 'holz') { r(8, 2, 5, 1, 'n'); r(9, 1, 3, 1, 'n'); p(11, 1, 'b'); p(12, 2, 'b'); }
  else { p(9, 2, wand); p(11, 2, wand); }
}

function lehmMalen(r, p) {
  r(1, 9, 6, 6, 'H'); r(1, 9, 1, 6, 'e'); r(1, 9, 6, 1, 'pflasterLicht'); p(4, 12, 'x'); p(4, 13, 'x'); p(4, 14, 'x');
  r(6, 6, 6, 9, 'H'); r(6, 6, 1, 9, 'e'); r(6, 6, 6, 1, 'pflasterLicht'); p(8, 8, 'x'); p(10, 8, 'x'); r(8, 12, 2, 3, 'x');
  r(12, 10, 5, 5, 'e'); r(12, 10, 5, 1, 'H'); r(12, 10, 1, 5, 'd'); p(14, 13, 'x'); p(14, 14, 'x');
  p(11, 7, 'B'); p(5, 10, 'B'); p(16, 11, 'B');
}

let symbolCache = null;

/* Bild → Leinwand, dazu die graue Schattenfassung für den Nebel */
function holeSymbol(art) {
  if (!symbolCache) symbolCache = {};
  if (symbolCache[art]) return symbolCache[art];
  const bild = symbolBild(SYMBOLE_ZEICHNEN[art] || SYMBOLE_ZEICHNEN.lehmMauer);
  const grau = neuesBild(SYM_B, SYM_H);
  for (let i = 0; i < bild.d.length; i++) if (bild.d[i]) grau.d[i] = bild.d[i] === F.k ? F.z : (i % 2 + ((i / SYM_B) | 0) % 2) % 2 ? F['5'] : F.S;
  symbolCache[art] = { bunt: inNeueLeinwand(bild), grau: inNeueLeinwand(grau) };
  return symbolCache[art];
}

/* =====================================================================================
   6. Markierungen
   ===================================================================================== */

let markenCache = null;

function bildAusKarte(karte) {
  const bild = neuesBild(karte[0].length, karte.length);
  for (let y = 0; y < karte.length; y++) for (let x = 0; x < karte[y].length; x++) {
    const z = karte[y][x];
    if (z !== '.') bild.d[y * bild.b + x] = F[z];
  }
  return bild;
}

/* Fahne in drei Bildern: Tuch b×h, weht nach rechts. farbe/schatten/saum = Palettenzeichen */
function fahnenBilder(b, h, farbe, schatten, saum) {
  const bilder = [];
  for (let phase = 0; phase < 3; phase++) {
    const bild = neuesBild(b + 4, h + 4);
    for (let x = 0; x < b; x++) {
      const welle = Math.round(Math.sin(x * 1.1 - phase * 2.1) * 0.55 + (x > b / 2 ? 0.3 : 0));
      for (let y = 0; y < h; y++) {
        const yy = y + 2 + Math.max(0, welle);
        let f = Math.sin(x * 1.1 - phase * 2.1 + 0.8) > 0.35 ? schatten : farbe;
        if (saum && y === h - 1) f = saum;
        punkt(bild, x + 2, yy, F[f]);
      }
    }
    umriss(bild, F.k);
    bilder.push(inNeueLeinwand(bild));
  }
  return bilder;
}

function holeMarken() {
  if (markenCache) return markenCache;
  /* Sockel unter jeder Siedlung (wie eine Spielfigur): hebt das Bild vom Gelände ab. Eigenes Dorf: golden. */
  const sockel = (fuell, rand, glanz) => {
    const bild = neuesBild(24, 9);
    for (let y = 0; y < 9; y++) for (let x = 0; x < 24; x++) {
      const dx = (x + 0.5 - 12) / 11, dy = (y + 0.5 - 4.5) / 3.6, e = dx * dx + dy * dy;
      if (e > 1) continue;
      bild.d[y * 24 + x] = F[dy > 0.25 && e > 0.45 ? rand : dx > 0.35 && dy < -0.1 && e > 0.5 ? glanz : fuell];
    }
    umriss(bild, F.k);
    return inNeueLeinwand(bild);
  };
  /* Überfall: rotes Schild mit Ausrufezeichen */
  const gefahr = bildAusKarte([
    '.kkkkk.',
    'kmmWmmk',
    'kmmWmmk',
    'kmmWmmk',
    'kMmmmMk',
    'kMmWmMk',
    '.kMMMk.',
    '..kkk..'
  ]);
  /* Marsch: Feldzeichen und zwei kleine Krieger (T = Tuch, U = Tuch dunkel, K = Kleid, E = Helm) */
  const marsch = (tuch, tuchS, kleid, helm) => bildAusKarte([
    'kkkkk......',
    'kTTTk......',
    'kTaTk......',
    'kUUUk......',
    'kkkkk......',
    '..k....kkk.',
    '.kEk..kEEEk',
    'kkfkk.kfffk',
    'kKKKkkKKKKk',
    'kKaKkkKKaKk',
    'kKKKk.kKKKk',
    '.kBk...kBk.',
    '.kkk...kkk.'
  ].map(z => z.replace(/T/g, tuch).replace(/U/g, tuchS).replace(/K/g, kleid).replace(/E/g, helm)));
  markenCache = {
    sockel: sockel('P', 'T', 'q'),
    sockelEigen: sockel('a', 'A', 'w'),
    sockelNebel: sockel('5', 'S', '4'),
    gefahr: inNeueLeinwand(gefahr),
    fahneEigen: fahnenBilder(7, 4, 'm', 'M', 'a'),
    fahneTribut: fahnenBilder(5, 3, 'm', 'M', null),
    fahneFeind: fahnenBilder(5, 3, 'X', 'x', null),
    marschEigen: inNeueLeinwand(marsch('m', 'M', 'm', 'I')),
    marschFeind: inNeueLeinwand(marsch('X', 'x', 'n', 'E')),
    nebel: nebelBild(22),
    /* Rivale (KONZEPT 14.2): Krone über seiner Hauptstadt, kleine Krone bei seinen Untertanen */
    krone: inNeueLeinwand(bildAusKarte([
      '.k.k.k.',
      'kakakak',
      'kawaaak',
      'kAmAmAk',
      'kkkkkkk'
    ])),
    kroneKlein: inNeueLeinwand(bildAusKarte([
      'k.k.k',
      'kakak',
      'kAAAk',
      'kkkkk'
    ]))
  };
  return markenCache;
}

/* Nebel: gerasterte Pixel (kein Verlauf), innen dichter, Rand ausgefranst. Wird auf Vielfache von 4 gelegt,
   damit sich überlappende Nebel nicht verdoppeln. */
function nebelBild(rad) {
  const n = rad * 2 + 4, bild = neuesBild(n, n), farbe = F['4'], dunkel = F['5'];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - n / 2, dy = (y - n / 2) * 1.2, d = Math.sqrt(dx * dx + dy * dy) / rad;
    const rand = 1 - hash(x >> 1, y >> 1, 91) * 0.18;
    if (d > rand) continue;
    const r = rasterwert(x, y);
    if (r < (d < 0.6 ? 0.32 : 0.2)) bild.d[y * n + x] = (r < 0.07 && d < 0.6) ? dunkel : farbe;
  }
  return { leinwand: inNeueLeinwand(bild), halb: n / 2 };
}

/* =====================================================================================
   7. Zeichnen
   ===================================================================================== */

let ebeneCache = { schluessel: '', leinwand: null };

function ortVon(s) { return ortZuPixel(s.lon, s.lat); }

/* gestrichelte Pixellinie zwischen zwei Punkten, an den Enden um 'frei' Pixel gekürzt */
function strichLinie(c, a, b, frei, farbe, schatten, an = 2, aus = 2, nurBis = 1) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.max(Math.abs(dx), Math.abs(dy));
  if (len < 1) return;
  let zaehler = 0;
  for (let k = 0; k <= len * nurBis; k++) {
    const x = Math.round(a.x + dx * k / len), y = Math.round(a.y + dy * k / len);
    if (Math.hypot(x - a.x, y - a.y) < frei || Math.hypot(x - b.x, y - b.y) < frei) { zaehler = 0; continue; }
    if (zaehler++ % (an + aus) >= an) continue;
    if (schatten) { c.fillStyle = schatten; c.fillRect(x, y + 1, 1, 1); }
    c.fillStyle = farbe; c.fillRect(x, y, 1, 1);
  }
}

function ecken(c, x, y, b, h, l, farbeAussen, farbeInnen) {
  for (const [f, v] of [[farbeAussen, 1], [farbeInnen, 0]]) {
    c.fillStyle = f;
    const X = x - v, Y = y - v, B = b + v * 2, H = h + v * 2, st = 1 + v;
    c.fillRect(X, Y, l, st); c.fillRect(X, Y, st, l);
    c.fillRect(X + B - l, Y, l, st); c.fillRect(X + B - st, Y, st, l);
    c.fillRect(X, Y + H - st, l, st); c.fillRect(X, Y + H - l, st, l);
    c.fillRect(X + B - l, Y + H - st, l, st); c.fillRect(X + B - st, Y + H - l, st, l);
  }
}

/* Alles, was sich nur mit der Lage ändert (Wege, Nebel, Symbole, Sockel, Angriffsecken), als eigene Ebene gemerkt */
function baueEbene(lage) {
  const l = document.createElement('canvas');
  l.width = KARTEN_B; l.height = KARTEN_H;
  const c = l.getContext('2d');
  c.imageSmoothingEnabled = false;
  const marken = holeMarken();
  const nachId = new Map(lage.siedlungen.map(s => [s.id, s]));
  /* Wege */
  for (const [idA, idB] of lage.wege || []) {
    const a = nachId.get(idA), b = nachId.get(idB);
    if (!a || !b) continue;
    const pa = ortVon(a), pb = ortVon(b);
    pa.y += SYMBOL.mitteY + 2; pb.y += SYMBOL.mitteY + 2;
    strichLinie(c, pa, pb, 10, PAL.p, PAL.k);
  }
  /* Nebel */
  for (const s of lage.siedlungen) {
    if (!s.nebel) continue;
    const o = ortVon(s), n = marken.nebel;
    const x = Math.round((o.x - n.halb) / 4) * 4, y = Math.round((o.y + SYMBOL.mitteY - n.halb) / 4) * 4;
    c.drawImage(n.leinwand, x, y);
  }
  /* Siedlungen, von hinten nach vorn */
  const reihe = lage.siedlungen.slice().sort((a, b) => b.lat - a.lat);
  for (const s of reihe) {
    const o = ortVon(s);
    c.drawImage(s.nebel ? marken.sockelNebel : s.haltung === 'eigen' ? marken.sockelEigen : marken.sockel, o.x - 12, o.y - 5);
    const sym = holeSymbol(s.art || SYMBOL_ART[s.id] || 'lehmMauer');
    c.drawImage(s.nebel ? sym.grau : sym.bunt, o.x - SYM_FX, o.y - SYM_FY);
    if (s.angreifbar) ecken(c, o.x - 11, o.y - 17, 23, 21, 3, PAL.k, PAL.m);
  }
  return l;
}

/**
 * Zeichnet die Weltkarte in Kartenpixeln (der Aufrufer setzt Verschiebung und ganzzahligen Zoom).
 * lage = { siedlungen: [{ id, lon, lat, haltung: 'eigen'|'tribut'|'feindlich'|'neutral', nebel, angreifbar, gewaehlt, bedroht, art? }],
 *          wege: [[idA, idB], …], marsch: null | { von, nach, anteil 0…1, eigen, weg?: 'land' | 'see' },
 *          schnee?: true = verschneite Karte (Winter), winter?: true = der Hafen liegt im Eis,
 *          hafen?: true = Hafen-Zeichen bei Rom, rivale?: { volk, reich: [ids] } = Krone über dem Rivalen (KONZEPT 14.2) }
 * Über See (marsch.weg 'see') fährt ein Schiff auf der Seeroute (seeRoute), an Land marschiert der Trupp.
 * t = Sekunden (Fahnen wehen, Auswahl pulsiert, Überfall-Zeichen blinkt).
 */
export function zeichneWeltkarte(c, lage, t = 0) {
  const alt = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.drawImage(holeKartenGrund(!!(lage.schnee || lage.winter)), 0, 0);
  const siedlungen = lage.siedlungen || [];
  /* im Winter liegt der Hafen im Eis (KONZEPT 14.8) – unter Wegen und Siedlungen */
  const rom = lage.hafen && lage.winter && siedlungen.find(s => s.id === 'rom');
  if (rom) { const w = naechstesWasserGemerkt(ortVon(rom)); c.drawImage(eisfeldBei(w), w.x - EIS_R, w.y - EIS_R); }
  const schluessel = JSON.stringify([siedlungen.map(s => [s.id, s.lon, s.lat, s.haltung, !!s.nebel, !!s.angreifbar, s.art || '']), lage.wege || []]);
  if (ebeneCache.schluessel !== schluessel) ebeneCache = { schluessel, leinwand: baueEbene({ siedlungen, wege: lage.wege }) };
  c.drawImage(ebeneCache.leinwand, 0, 0);
  const marken = holeMarken();
  const nachId = new Map(siedlungen.map(s => [s.id, s]));

  /* Fahnen, Auswahl, Überfall */
  const bild = Math.floor(t * 2.5) % 3;
  for (const s of siedlungen) {
    const o = ortVon(s);
    if (!s.nebel && s.haltung && s.haltung !== 'neutral') {
      const eigen = s.haltung === 'eigen';
      const fahne = eigen ? marken.fahneEigen : s.haltung === 'tribut' ? marken.fahneTribut : marken.fahneFeind;
      const mastX = o.x + 7, oben = o.y - (eigen ? 24 : 21);
      c.fillStyle = PAL.k; c.fillRect(mastX, oben, 2, o.y - 8 - oben);
      c.fillStyle = PAL.b; c.fillRect(mastX + 1, oben + 1, 1, o.y - 10 - oben);
      c.fillStyle = PAL.a; c.fillRect(mastX, oben - 1, 1, 2);
      c.drawImage(fahne[(bild + (s.id.length % 3)) % 3], mastX - 1, oben - 1);
    }
    if (s.gewaehlt) {
      const p = Math.round((Math.sin(t * 4) * 0.5 + 0.5) * 2);
      ecken(c, o.x - 12 - p, o.y - 18 - p, 25 + p * 2, 23 + p * 2, 5, PAL.k, PAL.W);
    }
    if (s.bedroht && (t * 2) % 1 < 0.65) c.drawImage(marken.gefahr, o.x - 14, o.y - 22);
  }
  /* Rivale: Krone über der Hauptstadt, kleine Kronen bei den Untertanen (lage.rivale = { volk, reich: [ids] }) */
  if (lage.rivale && nachId.has(lage.rivale.volk)) {
    const o = ortVon(nachId.get(lage.rivale.volk));
    c.drawImage(marken.krone, o.x - 10, o.y - 25);
    for (const id of lage.rivale.reich || []) {
      if (!nachId.has(id)) continue;
      const u = ortVon(nachId.get(id));
      c.drawImage(marken.kroneKlein, u.x - 9, u.y - 22);
    }
  }
  /* Hafen-Zeichen bei Rom */
  if (lage.hafen && nachId.has('rom')) zeichneHafenZeichen(c, ortVon(nachId.get('rom')));
  /* Winter (KONZEPT 14.8): der Seeweg zum gewählten Küstenvolk ist zu – blasse Route mit Eisschollen */
  if (lage.seeZu && nachId.has('rom') && nachId.has(lage.seeZu)) zeichneSeewegZu(c, ortVon(nachId.get('rom')), ortVon(nachId.get(lage.seeZu)));
  /* Marsch: zurückgelegter Weg dicht gepunktet, Trupp an der Stelle 'anteil'. Über See: Schiff auf der Seeroute. */
  const m = lage.marsch;
  if (m && m.weg === 'see' && nachId.has(m.von) && nachId.has(m.nach)) {
    zeichneSeefahrt(c, ortVon(nachId.get(m.von)), ortVon(nachId.get(m.nach)), m, t, marken);
  } else if (m && nachId.has(m.von) && nachId.has(m.nach)) {
    const a = ortVon(nachId.get(m.von)), b = ortVon(nachId.get(m.nach));
    a.y += SYMBOL.mitteY + 2; b.y += SYMBOL.mitteY + 2;
    const anteil = Math.max(0, Math.min(1, m.anteil || 0));
    strichLinie(c, a, b, 10, m.eigen ? PAL.m : PAL.X, PAL.k, 1, 1, anteil);
    const x = Math.round(a.x + (b.x - a.x) * anteil), y = Math.round(a.y + (b.y - a.y) * anteil);
    const schritt = Math.floor(t * 4) % 2;
    c.drawImage(m.eigen ? marken.marschEigen : marken.marschFeind, x - 5, y - 10 - schritt);
  }

  c.imageSmoothingEnabled = alt;
}

/* =====================================================================================
   8. Seewege (KONZEPT 13.7): Route übers Wasser, Schiff, Hafen-Zeichen bei Rom
   ===================================================================================== */

let kuestenAbstand = null;

/* Abstand jedes Wasserpixels zur Küste (1 … 4, weiter weg = 5), einmal berechnet */
function holeKuestenAbstand() {
  if (kuestenAbstand) return kuestenAbstand;
  const { b, h, land } = kartenMaske();
  const d = new Uint8Array(b * h).fill(5);
  let rand = [];
  for (let i = 0; i < b * h; i++) if (land[i]) { d[i] = 0; rand.push(i); }
  for (let stufe = 1; stufe <= 4; stufe++) {
    const neu = [];
    for (const i of rand) {
      const x = i % b, y = (i / b) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= b || ny >= h) continue;
        const j = ny * b + nx;
        if (d[j] > stufe) { d[j] = stufe; neu.push(j); }
      }
    }
    rand = neu;
  }
  kuestenAbstand = d;
  return d;
}

/* Nächstes Wasserpixel zu einem Punkt (Suche in wachsenden Ringen) */
function naechstesWasser(p) {
  for (let r = 0; r <= 60; r++) {
    let beste = null, bd = Infinity;
    for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
      if (Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) !== r) continue;
      if (x < 0 || y < 0 || x >= KARTEN_B || y >= KARTEN_H || istLand(x, y)) continue;
      const dd = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (dd < bd) { bd = dd; beste = { x, y }; }
    }
    if (beste) return beste;
  }
  return { x: p.x, y: p.y };
}

/* kleiner Min-Heap für die Wegsuche */
function heapRein(h, k, v) {
  h.push([k, v]);
  let i = h.length - 1;
  while (i > 0) { const e = (i - 1) >> 1; if (h[e][0] <= h[i][0]) break; [h[e], h[i]] = [h[i], h[e]]; i = e; }
}
function heapRaus(h) {
  const oben = h[0], letzt = h.pop();
  if (h.length) {
    h[0] = letzt;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (r < h.length && h[r][0] < h[m][0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]]; i = m;
    }
  }
  return oben;
}

const routenCache = new Map();

/**
 * Seeroute zwischen zwei Kartenpunkten (Ortspunkten der Siedlungen): [{ x, y }, …] in Kartenpixeln.
 * Erster und letzter Punkt sind die Orte selbst (kurzer Weg an Land zum Wasser), dazwischen liegt alles auf dem
 * Wasser: kürzester Weg über das Meer, der Abstand zur Küste hält, danach geglättet. Ohne Browser nutzbar, gemerkt.
 */
export function seeRoute(a, b) {
  const schluessel = a.x + ',' + a.y + '|' + b.x + ',' + b.y;
  if (routenCache.has(schluessel)) return routenCache.get(schluessel);
  const { b: BR } = kartenMaske();
  const { kosten, von } = seeBaum(naechstesWasser(a));
  /* Landestelle: das erreichbare Wasserpixel, bei dem Seeweg plus Landweg (an Land langsamer) am kürzesten ist –
     so landet man für Ägypten im Nildelta und nicht am Roten Meer, das kein Schiff von Rom erreicht */
  let ziel = -1, besteK = Infinity;
  for (let r = 0; r <= 120 && ziel === -1; r += 30) {
    for (let y = b.y - r - 30; y <= b.y + r + 30; y++) for (let x = b.x - r - 30; x <= b.x + r + 30; x++) {
      if (x < 0 || y < 0 || x >= KARTEN_B || y >= KARTEN_H) continue;
      const k = kosten[y * BR + x];
      if (k === Infinity) continue;
      const gesamt = k + Math.hypot(x - b.x, y - b.y) * 30;
      if (gesamt < besteK) { besteK = gesamt; ziel = y * BR + x; }
    }
  }
  const roh = [];
  if (ziel !== -1) for (let i = ziel; i !== -1; i = von[i]) roh.push({ x: i % BR, y: (i / BR) | 0 });
  roh.reverse();
  /* ausdünnen, dann zweimal glätten (Chaikin), solange alles auf dem Wasser bleibt */
  let pkt = roh.filter((_, i) => i % 6 === 0 || i === roh.length - 1);
  for (let runde = 0; runde < 2 && pkt.length > 2; runde++) {
    const neu = [pkt[0]];
    for (let i = 0; i < pkt.length - 1; i++) {
      const p = pkt[i], q = pkt[i + 1];
      neu.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 }, { x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 });
    }
    neu.push(pkt[pkt.length - 1]);
    if (!streckeAufWasser(neu)) break;
    pkt = neu;
  }
  const route = [{ x: a.x, y: a.y }, ...pkt.map(p => ({ x: p.x, y: p.y })), { x: b.x, y: b.y }];
  routenCache.set(schluessel, route);
  return route;
}

let baumGemerkt = null;

/* Kürzeste Seewege von einem Wasserpixel zu allen erreichbaren (Dijkstra, Küstennähe kostet extra), gemerkt */
function seeBaum(s) {
  const { b: BR, h: HO } = kartenMaske();
  const start = s.y * BR + s.x;
  if (baumGemerkt && baumGemerkt.start === start) return baumGemerkt;
  const abstand = holeKuestenAbstand();
  const kosten = new Float64Array(BR * HO).fill(Infinity), von = new Int32Array(BR * HO).fill(-1);
  const strafe = [0, 40, 22, 10, 4, 0];
  const heap = [];
  kosten[start] = 0;
  heapRein(heap, 0, start);
  while (heap.length) {
    const [k, i] = heapRaus(heap);
    if (k > kosten[i]) continue;
    const x = i % BR, y = (i / BR) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= BR || ny >= HO) continue;
      const j = ny * BR + nx;
      if (!abstand[j]) continue;                                            // Land
      if (dx && dy && (!abstand[y * BR + nx] || !abstand[ny * BR + x])) continue;   // keine Ecke über Land schneiden
      const nk = k + (dx && dy ? 14 : 10) + strafe[abstand[j]];
      if (nk < kosten[j]) { kosten[j] = nk; von[j] = i; heapRein(heap, nk, j); }
    }
  }
  baumGemerkt = { start, kosten, von };
  return baumGemerkt;
}

/* Liegt der Linienzug ganz auf dem Wasser? (Pixel für Pixel) */
function streckeAufWasser(pkt) {
  for (let i = 0; i < pkt.length - 1; i++) {
    const p = pkt[i], q = pkt[i + 1], n = Math.ceil(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)));
    for (let k = 0; k <= n; k++) {
      const f = n ? k / n : 0;
      if (istLand(Math.round(p.x + (q.x - p.x) * f), Math.round(p.y + (q.y - p.y) * f))) return false;
    }
  }
  return true;
}

/* Punkt bei Anteil f (0 … 1) der Länge eines Linienzugs → { x, y, dx } */
function punktAuf(route, f) {
  let gesamt = 0;
  const laengen = [];
  for (let i = 0; i < route.length - 1; i++) { const l = Math.hypot(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y); laengen.push(l); gesamt += l; }
  let rest = Math.max(0, Math.min(1, f)) * gesamt;
  for (let i = 0; i < laengen.length; i++) {
    if (rest <= laengen[i] || i === laengen.length - 1) {
      const g = laengen[i] ? Math.min(1, rest / laengen[i]) : 0, p = route[i], q = route[i + 1];
      return { x: p.x + (q.x - p.x) * g, y: p.y + (q.y - p.y) * g, dx: q.x - p.x };
    }
    rest -= laengen[i];
  }
  return { x: route[0].x, y: route[0].y, dx: 1 };
}

let seeMarken = null;
function holeSeeMarken() {
  if (seeMarken) return seeMarken;
  /* Schiff mit rotem Streifen im Segel, Bug nach rechts (W Segel, m Streifen, b/B Rumpf) */
  const schiff = [
    '......k......',
    '.....kWk.....',
    '....kWmWk....',
    '...kWWmWWk...',
    '..kWWWmWWWk..',
    '..kkkkBkkkk..',
    'kkbbbbbbbbbbk',
    '.kBHbHbHbbBk.',
    '..kBBBBBBBk..',
    '...kkkkkkk...'
  ];
  const links = schiff.map(z => z.split('').reverse().join(''));
  /* Hafen-Zeichen: kleiner Steg mit Poller und Anker */
  const hafen = [
    '..kkk....',
    '..kqk....',
    '.kkqkk...',
    '..kqk..kk',
    'kqkqkqkHk',
    'kqqqqqkHk',
    '.kkkkkkHk',
    '.....kHHk',
    '.....kkkk'
  ];
  seeMarken = { rechts: inNeueLeinwand(bildAusKarte(schiff)), links: inNeueLeinwand(bildAusKarte(links)), hafen: inNeueLeinwand(bildAusKarte(hafen)) };
  return seeMarken;
}

function zeichneHafenZeichen(c, rom) {
  const w = naechstesWasserGemerkt(rom);
  c.drawImage(holeSeeMarken().hafen, w.x - 4, w.y - 4);
}

/* Eis im Winter (KONZEPT 14.8): eine geschlossene Eisdecke in der Bucht vor dem Hafen und kleine Schollen auf gesperrten
   Seewegen. Nur Palettenfarben, flach, ohne Glanz und ohne dunklen Umriss (der sah aus wie eine Sprechblase): Das Eis
   reicht bis an die Küstenlinie, hat wenige gezackte Risse, vorn eine blaue Kante (u) und am Rand ein paar lose Schollen. */
const EIS_R = 16;                       // halbe Größe des Eisfelds
let eisfeld = null;
function eisfeldBei(w) {
  const k = w.x + ',' + w.y;
  if (eisfeld && eisfeld.k === k) return eisfeld.bild;
  const n = EIS_R * 2 + 1, bild = neuesBild(n, n), welche = new Int32Array(n * n).fill(-1);
  const Z = 9;                          // ungefähre Größe einer Platte
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    /* nur offenes Wasser: Land und die dunkle Küstenlinie bleiben frei */
    let frei = true;
    for (let yy = -1; yy <= 1 && frei; yy++) for (let xx = -1; xx <= 1; xx++) if (istLand(w.x - EIS_R + x + xx, w.y - EIS_R + y + yy)) { frei = false; break; }
    if (!frei) continue;
    let best = 1e9, zweit = 1e9, bx = 0, by = 0, nr = 0;
    for (let gy = -1; gy <= n / Z + 1; gy++) for (let gx = -1; gx <= n / Z + 1; gx++) {
      const mx = gx * Z + (gy & 1 ? 4 : 0) + (hash(gx, gy, 91) - 0.5) * 6, my = gy * Z + (hash(gx, gy, 92) - 0.5) * 6;
      const ab = Math.hypot(x - mx, (y - my) * 1.2);
      if (ab < best) { zweit = best; best = ab; bx = mx; by = my; nr = (gy + 2) * 32 + gx + 2; } else if (ab < zweit) zweit = ab;
    }
    if (Math.hypot((bx - EIS_R) * 0.9, by - EIS_R) > 13 || Math.hypot(x - EIS_R, y - EIS_R) > 12 + hash(x >> 2, y >> 2, 96) * 4) continue;
    const riss = zweit - best < 1;
    welche[y * n + x] = riss ? -2 : nr;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nr = welche[y * n + x], j = y * n + x;
    if (nr === -1) continue;
    const kante = y + 1 >= n || welche[j + n] === -1;                         // vorn zum offenen Wasser
    bild.d[j] = kante ? F.u : nr === -2 ? F.l : hash(nr, 5, 94) < 0.45 || hash(x, y, 95) < 0.05 ? F['0'] : F.W;
  }
  eisfeld = { k, bild: inNeueLeinwand(bild) };
  return eisfeld.bild;
}

let eisMarken = null;
function holeEisMarken() {
  if (eisMarken) return eisMarken;
  const scholle = [
    '...0WWWW...',
    '..0WWWW....',
    '.0WWWWu.0WW',
    '.uuuuu.0WWu',
    '0W....0WWu.',
    'uu.0WWuuu..',
    '...uuu.....'
  ];
  eisMarken = { scholle: inNeueLeinwand(bildAusKarte(scholle)) };
  return eisMarken;
}

/* Gesperrter Seeweg: die ganze Route blass gepunktet (Raureif auf Stein), dazu Eisschollen auf offener See, nicht auf den
   Siedlungen – kein Schiff fährt. */
function zeichneSeewegZu(c, a, b) {
  const route = seeRoute(a, b);
  let zaehler = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const p = route[i], q = route[i + 1], n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y));
    for (let k = 0; k < n; k++) {
      const x = Math.round(p.x + (q.x - p.x) * k / n), y = Math.round(p.y + (q.y - p.y) * k / n);
      if (Math.hypot(x - a.x, y - a.y) < 10 || Math.hypot(x - b.x, y - b.y) < 8) continue;
      if (zaehler++ % 4) continue;
      c.fillStyle = PAL.I; c.fillRect(x, y + 1, 1, 1);
      c.fillStyle = PAL['0']; c.fillRect(x, y, 1, 1);
    }
  }
  const s = holeEisMarken().scholle;
  for (const f of [0.38, 0.62]) {
    const p = punktAuf(route, f);
    if (Math.hypot(p.x - b.x, p.y - b.y) < 16) continue;
    c.drawImage(s, Math.round(p.x) - 5, Math.round(p.y) - 3);
  }
}


let romWasser = null;
function naechstesWasserGemerkt(p) {
  if (!romWasser || romWasser.k !== p.x + ',' + p.y) romWasser = { k: p.x + ',' + p.y, w: naechstesWasser({ x: p.x - 16, y: p.y - 4 }) };
  return romWasser.w;
}

/* Seefahrt: zurückgelegte Strecke gepunktet, Schiff auf dem Wasser, an Land (Anfang/Ende) der Trupp */
function zeichneSeefahrt(c, a, b, m, t, marken) {
  const route = seeRoute(a, b);
  const anteil = Math.max(0, Math.min(1, m.anteil || 0));
  /* Strecke punkten (1 an, 2 aus), bis zum Anteil */
  let gesamt = 0;
  for (let i = 0; i < route.length - 1; i++) gesamt += Math.hypot(route[i + 1].x - route[i].x, route[i + 1].y - route[i].y);
  const bis = gesamt * anteil;
  let weg = 0, zaehler = 0;
  for (let i = 0; i < route.length - 1 && weg <= bis; i++) {
    const p = route[i], q = route[i + 1], l = Math.hypot(q.x - p.x, q.y - p.y), n = Math.ceil(l);
    for (let k = 0; k < n && weg + k * (l / n) <= bis; k++) {
      const x = Math.round(p.x + (q.x - p.x) * k / n), y = Math.round(p.y + (q.y - p.y) * k / n);
      if (Math.hypot(x - a.x, y - a.y) < 8 || Math.hypot(x - b.x, y - b.y) < 8) continue;
      if (zaehler++ % 3) continue;
      c.fillStyle = PAL.k; c.fillRect(x, y + 1, 1, 1);
      c.fillStyle = PAL.W; c.fillRect(x, y, 1, 1);
    }
    weg += l;
  }
  const p = punktAuf(route, anteil), x = Math.round(p.x), y = Math.round(p.y);
  if (istLand(x, y)) {
    const schritt = Math.floor(t * 4) % 2;
    c.drawImage(m.eigen ? marken.marschEigen : marken.marschFeind, x - 5, y - 10 - schritt);
  } else {
    const s = holeSeeMarken(), wippen = Math.floor(t * 2) % 2;
    c.drawImage(p.dx < 0 ? s.links : s.rechts, x - 6, y - 8 + wippen);
  }
}

/** Welche Siedlung liegt bei (kx, ky) in Kartenpixeln? Nächste innerhalb radius um die Symbolmitte, sonst null. */
export function siedlungBei(lage, kx, ky, radius = 11) {
  let beste = null, besterAbstand = Infinity;
  for (const s of lage.siedlungen || []) {
    const o = ortZuPixel(s.lon, s.lat);
    const d = Math.hypot(kx - o.x, ky - (o.y + SYMBOL.mitteY));
    if (d <= radius && d < besterAbstand) { beste = s.id; besterAbstand = d; }
  }
  return beste;
}
