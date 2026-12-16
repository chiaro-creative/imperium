/* Feste Größen des Spiels. Zahlen zur Balance stehen in src/daten/, nicht hier. */

export const KACHEL = 32;            // Weltpixel je Kachel
export const KARTE = 52;             // Kacheln je Seite der ganzen Dorfkarte (Baufeld liegt mittig darin)
export const TAKTE_PRO_SEKUNDE = 10; // feste Simulation
export const STAND_VERSION = 2;      // Version des Spielstands (1 = Fassung 13 und früher, siehe dorf/uebernahme.js)

/* Blickrichtungen der Figuren */
export const UNTEN = 0, LINKS = 1, RECHTS = 2, OBEN = 3;

/* Jahreszeiten */
export const FRUEHLING = 0, SOMMER = 1, HERBST = 2, WINTER = 3;
export const JAHRESZEITEN = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
