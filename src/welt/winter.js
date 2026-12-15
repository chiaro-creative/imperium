/* Winter auf dem Weg (KONZEPT 14.8): Armeen und Späher kommen über Land im Winter nur mit zwei Dritteln des Tempos
   voran, der Fluss friert zu und über See bricht niemand auf. Reine Rechnung ohne Browser und ohne Spielzustand
   außer der Zeit – welt/welt.js ruft sie beim Aufbruch, beim Rückweg und für die Anzeige.

   Taktgenau: Die Jahreszeiten liegen fest auf der Zeitachse (daten/zeit.js: tageProJahreszeit), also steht beim
   Aufbruch schon fest, wann wer ankommt. Gerechnet wird in ganzen Teilen: Ein Takt außerhalb des Winters bringt
   marschNenner (3) Teile voran, ein Wintertakt marschZaehler (2). Wer bei vollem Tempo n Takte bräuchte, braucht
   n × marschNenner Teile. Wer im Herbst losgeht und in den Winter kommt, wird genau ab dem ersten Wintertakt
   langsamer; wer im Winter losgeht und in den Frühling kommt, ab dem ersten Frühlingstakt wieder schnell.
   Gespeichert wird wie bisher nur der Ankunftstakt – Speichern und Laden mitten im Marsch ändert nichts. */

import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';
import { ZEIT } from '../daten/zeit.js';
import { WINTER } from '../kern/konstanten.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';

const W = JAHRESZEITEN_REGELN.winter;
const JZ_TAKTE = ZEIT.tageProJahreszeit * TAKTE_PRO_TAG;     // Takte je Jahreszeit

/** Liegt dieser Takt im Winter? */
export function istWinterTakt(takt) { return ((Math.floor(takt / JZ_TAKTE) % 4) + 4) % 4 === WINTER; }

/** Ist gerade Winter? (Dann ist der Fluss zugefroren: kein Fisch, kein Aufbruch über See.) */
export function istWinter(z) { return istWinterTakt(z.zeit.takt); }

/** Ist der Fluss gerade zugefroren? (gleich istWinter – eigener Name für die Stellen, die vom Eis reden) */
export const flussZu = istWinter;

/* Teile je Takt */
const teile = takt => istWinterTakt(takt) ? W.marschZaehler : W.marschNenner;
/* erster Takt der nächsten Jahreszeit */
const naechsteGrenze = takt => (Math.floor(takt / JZ_TAKTE) + 1) * JZ_TAKTE;

/** Ankunftstakt über Land: Aufbruch zum Takt start, bei vollem Tempo bräuchte man takte Takte. */
export function landAnkunft(start, takte) {
  let t = start, rest = Math.max(0, Math.round(takte)) * W.marschNenner;
  while (rest > 0) {
    const r = teile(t), grenze = naechsteGrenze(t), moeglich = (grenze - t) * r;
    if (moeglich >= rest) return t + Math.ceil(rest / r);
    rest -= moeglich;
    t = grenze;
  }
  return t;
}

/** Ankunftstakt je Weg: über See ohne Abschlag, über Land mit dem Winter (landAnkunft). */
export function ankunftNach(start, takte, weg = 'land') {
  return weg === 'see' ? start + Math.max(0, Math.round(takte)) : landAnkunft(start, takte);
}

/* Teile, die man zwischen den Takten a und b zurücklegt */
function teileZwischen(a, b) {
  let t = a, s = 0;
  while (t < b) {
    const grenze = Math.min(b, naechsteGrenze(t));
    s += (grenze - t) * teile(t);
    t = grenze;
  }
  return s;
}

/** Wie weit ist ein Marsch? 0 … 1 (für das Bild auf der Weltkarte). Über Land langsamer im Winter, über See gleichmäßig. */
export function marschAnteil(start, ankunft, takt, weg = 'land') {
  if (!(ankunft > start) || takt >= ankunft) return 1;
  if (takt <= start) return 0;
  if (weg === 'see') return (takt - start) / (ankunft - start);
  return Math.min(1, teileZwischen(start, takt) / teileZwischen(start, ankunft));
}

/** Echte Reisezeit in Tagen ab jetzt (halbe Tage, aufgerundet) – für Tafel und Planer.
    → { tage, winter: true, wenn der Winter den Weg länger macht } */
export function echteReise(takt, tage, weg = 'land') {
  const voll = Math.round(tage * TAKTE_PRO_TAG);
  const echt = ankunftNach(takt, voll, weg) - takt;
  const winter = echt > voll;
  return { tage: winter ? Math.ceil(echt / TAKTE_PRO_TAG * 2 - 1e-9) / 2 : tage, winter };
}
