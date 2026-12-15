/* Kamera: welcher Ausschnitt der Welt ist zu sehen?
   kamera.x, kamera.y = Mitte des Bildes in Weltpixeln · kamera.zoom = Gerätepixel je Weltpixel.
   Im Ruhezustand ist der Zoom immer eine ganze Zahl, damit die Pixel scharf bleiben.
   „Schirm“-Koordinaten sind CSS-Pixel relativ zur Leinwand (wie clientX/clientY bei randloser Leinwand). */

import { KACHEL, KARTE } from '../kern/konstanten.js';
import { feldMitRodung } from '../dorf/rodung.js';
import { FLUSS } from '../dorf/hafen.js';

export const kamera = {
  x: KARTE * KACHEL / 2, y: KARTE * KACHEL / 2 + 2 * KACHEL,
  zoom: 3,
  breite: 0, hoehe: 0,   // Größe der Leinwand in Gerätepixeln
  dpr: 1
};

const RAND_KACHELN = 5;  // so weit darf man über das Baufeld hinaus schauen

export function zoomMin() { return 1; }
export function zoomMax() { return Math.max(3, Math.round(kamera.dpr * 2)); }

/** Passt die Leinwand an ihre Größe auf dem Bildschirm an. Gibt true zurück, wenn sich etwas geändert hat. */
export function passeAn(leinwandEl) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const b = Math.round(leinwandEl.clientWidth * dpr), h = Math.round(leinwandEl.clientHeight * dpr);
  if (b === kamera.breite && h === kamera.hoehe && dpr === kamera.dpr) return false;
  const erstes = kamera.breite === 0;
  kamera.breite = leinwandEl.width = b;
  kamera.hoehe = leinwandEl.height = h;
  kamera.dpr = dpr;
  if (erstes) kamera.zoom = Math.max(2, Math.round(dpr));
  return true;
}

/** Schirm (CSS-Pixel) → Weltpixel. */
export function schirmZuWelt(sx, sy) {
  return {
    x: kamera.x + (sx * kamera.dpr - kamera.breite / 2) / kamera.zoom,
    y: kamera.y + (sy * kamera.dpr - kamera.hoehe / 2) / kamera.zoom
  };
}

/** Weltpixel → Schirm (CSS-Pixel). */
export function weltZuSchirm(wx, wy) {
  return {
    x: ((wx - kamera.x) * kamera.zoom + kamera.breite / 2) / kamera.dpr,
    y: ((wy - kamera.y) * kamera.zoom + kamera.hoehe / 2) / kamera.dpr
  };
}

/** Kachel unter einem Schirmpunkt. */
export function kachelBei(sx, sy) {
  const w = schirmZuWelt(sx, sy);
  return { x: Math.floor(w.x / KACHEL), y: Math.floor(w.y / KACHEL) };
}

/** Sichtbarer Ausschnitt in Weltpixeln. */
export function sicht() {
  const hb = kamera.breite / 2 / kamera.zoom, hh = kamera.hoehe / 2 / kamera.zoom;
  return { x0: kamera.x - hb, y0: kamera.y - hh, x1: kamera.x + hb, y1: kamera.y + hh };
}

/* Im Modus „Land roden“ darf man weiter hinaus schauen: der gewählte Streifen soll zwischen den Leisten liegen (ui/rodung.js). */
let randExtra = 0;
export function setzeRandExtra(kacheln) { randExtra = Math.max(0, kacheln | 0); }

/** Hält die Kamera in der Nähe des Baufelds. */
export function begrenze(z) {
  const f = feldMitRodung(z);                  // Baufeld samt dem Streifen, der gerade gerodet wird (dorf/rodung.js)
  const R = RAND_KACHELN + randExtra;
  const x0 = (f.x0 - R) * KACHEL, x1 = (f.x1 + 1 + R) * KACHEL;
  /* nach Süden immer bis über den Fluss hinaus (dorf/hafen.js: FLUSS), damit man ihn und den Hafen sieht */
  const y0 = (f.y0 - R) * KACHEL, y1 = Math.max((f.y1 + 1 + R) * KACHEL, (FLUSS.y1 + 4) * KACHEL);
  const hb = kamera.breite / 2 / kamera.zoom, hh = kamera.hoehe / 2 / kamera.zoom;
  kamera.x = x1 - x0 <= hb * 2 ? (x0 + x1) / 2 : Math.min(x1 - hb, Math.max(x0 + hb, kamera.x));
  kamera.y = y1 - y0 <= hh * 2 ? (y0 + y1) / 2 : Math.min(y1 - hh, Math.max(y0 + hh, kamera.y));
}

/** Verschiebt die Kamera um Schirm-Pixel (Finger zieht die Welt mit). */
export function verschiebe(dxSchirm, dySchirm) {
  kamera.x -= dxSchirm * kamera.dpr / kamera.zoom;
  kamera.y -= dySchirm * kamera.dpr / kamera.zoom;
}

/** Zoomt auf einen Wert (während einer Geste auch krumm), der Punkt unter (sx, sy) bleibt stehen. */
export function setzeZoom(zoom, sx, sy) {
  zoom = Math.min(zoomMax(), Math.max(zoomMin(), zoom));
  if (sx === undefined) { kamera.zoom = zoom; return; }
  const vorher = schirmZuWelt(sx, sy);
  kamera.zoom = zoom;
  const nachher = schirmZuWelt(sx, sy);
  kamera.x += vorher.x - nachher.x;
  kamera.y += vorher.y - nachher.y;
}

/** Nach einer Geste: auf die nächste ganze Zoomstufe einrasten. */
export function rasteZoom(sx, sy) { setzeZoom(Math.round(kamera.zoom), sx, sy); }

/** Kamera auf einen Weltpunkt richten. */
export function zeige(wx, wy) { kamera.x = wx; kamera.y = wy; }
