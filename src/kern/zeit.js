/* Zeit: zählt Takte und leitet Tag, Jahreszeit und Jahr daraus ab.
   Gespeichert wird nur z.zeit.takt. Alles andere rechnet zeitInfo(z) aus. */

import { TAKTE_PRO_SEKUNDE, JAHRESZEITEN } from './konstanten.js';
import { ZEIT } from '../daten/zeit.js';
import { bus } from './bus.js';

export const TAKTE_PRO_TAG = ZEIT.tagSekunden * TAKTE_PRO_SEKUNDE;

/** Alles Wissenswerte zur aktuellen Zeit. */
export function zeitInfo(z) {
  const takt = z.zeit.takt;
  const tagNr = Math.floor(takt / TAKTE_PRO_TAG);               // 0, 1, 2 … seit Spielbeginn
  const tageszeit = (takt % TAKTE_PRO_TAG) / TAKTE_PRO_TAG;     // 0 … 1, 0 = Sonnenaufgang
  const jzNr = Math.floor(tagNr / ZEIT.tageProJahreszeit);
  const jahreszeit = jzNr % 4;
  return {
    takt, tagNr, tageszeit,
    tag: (tagNr % ZEIT.tageProJahreszeit) + 1,                  // Tag in der Jahreszeit, 1 … 6
    jahreszeit,                                                  // 0 Frühling … 3 Winter
    jahreszeitName: JAHRESZEITEN[jahreszeit],
    jahr: Math.floor(jzNr / 4) + 1,
    nacht: tageszeit >= ZEIT.nachtAb
  };
}

export function istNacht(z) { return zeitInfo(z).nacht; }
export function jahreszeit(z) { return zeitInfo(z).jahreszeit; }
export function tagNr(z) { return Math.floor(z.zeit.takt / TAKTE_PRO_TAG); }

/** Takte in Tage umrechnen und zurück (für Daten in „Tagen“). */
export function tageZuTakten(tage) { return Math.round(tage * TAKTE_PRO_TAG); }

/** Uhrzeit als Text „14:30“. Der Tag (0 … nachtAb) zeigt 6–21 Uhr, die Nacht 21–6 Uhr. */
export function uhrzeitText(z) {
  const { tageszeit } = zeitInfo(z);
  let stunden;
  if (tageszeit < ZEIT.nachtAb) stunden = 6 + (tageszeit / ZEIT.nachtAb) * 15;
  else stunden = 21 + ((tageszeit - ZEIT.nachtAb) / (1 - ZEIT.nachtAb)) * 9;
  stunden %= 24;
  const h = Math.floor(stunden), m = Math.floor((stunden - h) * 60 / 10) * 10;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

/** Helligkeit 0 (tiefe Nacht) … 1 (Tag), mit weichem Übergang am Abend und Morgen. Für die Grafik. */
export function helligkeit(z) {
  const { tageszeit } = zeitInfo(z);
  const a = ZEIT.nachtAb;
  if (tageszeit < 0.04) return 0.55 + 0.45 * (tageszeit / 0.04);            // Morgenrot
  if (tageszeit < a - 0.08) return 1;
  if (tageszeit < a) return 1 - 0.5 * ((tageszeit - (a - 0.08)) / 0.08);     // Dämmerung
  if (tageszeit < a + 0.05) return 0.5 - 0.35 * ((tageszeit - a) / 0.05);
  if (tageszeit > 0.96) return 0.15 + 0.4 * ((tageszeit - 0.96) / 0.04);
  return 0.15;
}

/** Ein Takt Zeit. Meldet tag-begonnen, nacht-begonnen, jahreszeit-begonnen, jahr-begonnen. */
export function taktZeit(z) {
  const vorher = zeitInfo(z);
  z.zeit.takt++;
  const jetzt = zeitInfo(z);
  if (jetzt.tagNr !== vorher.tagNr) {
    bus.melde('tag-begonnen', jetzt);
    if (jetzt.jahreszeit !== vorher.jahreszeit) bus.melde('jahreszeit-begonnen', jetzt);
    if (jetzt.jahr !== vorher.jahr) bus.melde('jahr-begonnen', jetzt);
  }
  if (jetzt.nacht && !vorher.nacht) bus.melde('nacht-begonnen', jetzt);
}

/** Schlafen ist ab dem Abend erlaubt. */
export function kannSchlafen(z) { return zeitInfo(z).nacht; }

/** Takte bis zum nächsten Morgen. */
export function takteBisMorgen(z) { return TAKTE_PRO_TAG - (z.zeit.takt % TAKTE_PRO_TAG); }
