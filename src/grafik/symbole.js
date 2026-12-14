/* Symbole: kleine Pixelbilder (16×16) für Waren und Bedienung, dazu die Gebäudebilder für Menüs.
   Die Bilder selbst stehen als Zeichen-Karten in symbol-karten.js. Hier werden sie gezeichnet und gemerkt.

   symbol(name)            → Leinwand 16×16 (für drawImage)
   symbolUrl(name)         → dasselbe als data:-Adresse für <img> und CSS
   gebaeudeUrl(typ, stufe) → Bild eines Gebäudes als data:-Adresse (ohne leeren Rand)
   gebaeudeBild(typ, stufe)→ { url, breite, hoehe } wenn man die Größe in Weltpixeln braucht
   Unbekannte Namen geben ein neutrales Ersatzsymbol, nie einen Fehler. */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { PAL } from './palette.js';
import { leinwand } from './pixel.js';
import { holeSprite } from './sprites/register.js';
import { KARTEN, ERSATZ, BEDIEN_SYMBOLE } from './symbol-karten.js';

export const SYMBOL_GROESSE = 16;
export { BEDIEN_SYMBOLE };

/** Alle Namen, zu denen es ein eigenes Symbol gibt. */
export const SYMBOL_NAMEN = Object.keys(KARTEN);

export function hatSymbol(name) { return Object.prototype.hasOwnProperty.call(KARTEN, name); }

/** Fertige Karte eines Symbols mit dunklem Umriss: Liste aus 16 Texten. Braucht keinen Browser (für Tests).
    Jedes leere Pixel, das oben, unten, links oder rechts an eine Farbe grenzt, wird Umriss (k).
    Ein 'k' in der Karte selbst zählt als Linie und zieht keinen Umriss nach sich. */
export function fertigeKarte(name) {
  const karte = hatSymbol(name) ? KARTEN[name] : ERSATZ;
  const n = SYMBOL_GROESSE;
  const farbig = (x, y) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return false;
    const z = karte[y][x];
    return z !== '.' && z !== 'k';
  };
  const zeilen = [];
  for (let y = 0; y < n; y++) {
    let zeile = '';
    for (let x = 0; x < n; x++) {
      const z = karte[y][x];
      if (z !== '.') zeile += z;
      else zeile += (farbig(x - 1, y) || farbig(x + 1, y) || farbig(x, y - 1) || farbig(x, y + 1)) ? 'k' : '.';
    }
    zeilen.push(zeile);
  }
  return zeilen;
}

const bilder = new Map();    // name → Leinwand
const adressen = new Map();  // name → data:-Adresse

function male(name) {
  const { leinwand: l, c } = leinwand(SYMBOL_GROESSE, SYMBOL_GROESSE);
  const zeilen = fertigeKarte(name);
  for (let y = 0; y < zeilen.length; y++) {
    for (let x = 0; x < zeilen[y].length; x++) {
      const z = zeilen[y][x];
      if (z === '.') continue;
      c.fillStyle = PAL[z] || '#f0f';
      c.fillRect(x, y, 1, 1);
    }
  }
  return l;
}

/** Symbol als Leinwand 16×16. Wird einmal gezeichnet und dann gemerkt. */
export function symbol(name) {
  const schluessel = hatSymbol(name) ? name : '';   // alle unbekannten Namen teilen sich das Ersatzbild
  let bild = bilder.get(schluessel);
  if (!bild) bilder.set(schluessel, bild = male(schluessel));
  return bild;
}

/** Symbol als Bild-Adresse für <img src> oder CSS (gemerkt).
    Anzeigen mit image-rendering: pixelated und ganzzahliger Vergrößerung (16 → 32 → 48). */
export function symbolUrl(name) {
  const schluessel = hatSymbol(name) ? name : '';
  let adresse = adressen.get(schluessel);
  if (!adresse) adressen.set(schluessel, adresse = symbol(schluessel).toDataURL());
  return adresse;
}

/* ---------- Gebäudebilder für Baumenü und Karten ---------- */

const gebaeudeMerker = new Map();   // "typ|stufe" → { quelle, url, breite, hoehe }

/** Bild eines Gebäudes aus dem Sprite-Verzeichnis, auf den sichtbaren Teil beschnitten.
    Gibt { url, breite, hoehe } zurück (Maße in Weltpixeln, für ganzzahlige Vergrößerung im Menü).
    Gemerkt wird je Sprite-Bild: Meldet ein Sprite-Team sein Gebäude später an oder zeichnet es neu,
    liefert das Verzeichnis ein neues Bild, und hier entsteht von selbst eine neue Adresse. */
export function gebaeudeBild(typ, stufe = 1) {
  const def = GEBAEUDE[typ];
  const variante = def?.feld ? 'reif' : '';        // Felder im Menü mit reifer Frucht zeigen
  const sprite = holeSprite(typ, stufe, variante);
  const schluessel = typ + '|' + stufe;
  let m = gebaeudeMerker.get(schluessel);
  if (!m || m.quelle !== sprite.bild) {
    m = { quelle: sprite.bild, ...beschnitten(sprite.bild) };
    gebaeudeMerker.set(schluessel, m);
  }
  return m;
}

/** Gebäudebild als Bild-Adresse für Menüs. Mit image-rendering: pixelated anzeigen. */
export function gebaeudeUrl(typ, stufe = 1) { return gebaeudeBild(typ, stufe).url; }

/* Schneidet den durchsichtigen Rand eines Sprites weg. Läuft einmal je Bild, nie je Zeichenbild. */
function beschnitten(bild) {
  const b = bild.width, h = bild.height;
  let x0 = b, y0 = h, x1 = -1, y1 = -1;
  try {
    const daten = bild.getContext('2d').getImageData(0, 0, b, h).data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < b; x++) {
        if (daten[(y * b + x) * 4 + 3] === 0) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  } catch { /* Bild nicht lesbar: unbeschnitten nehmen */ x0 = 0; y0 = 0; x1 = b - 1; y1 = h - 1; }
  if (x1 < x0) { x0 = 0; y0 = 0; x1 = b - 1; y1 = h - 1; }   // ganz leeres Bild
  const breite = x1 - x0 + 1, hoehe = y1 - y0 + 1;
  const { leinwand: l, c } = leinwand(breite, hoehe);
  c.drawImage(bild, -x0, -y0);
  return { url: l.toDataURL(), breite, hoehe };
}
