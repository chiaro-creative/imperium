/* Soundeffekte: kurze Klänge zu dem, was im Dorf geschieht. Sparsam – ein Klang je Anlass, nichts dudelt.
   Jeder Effekt ist eine Funktion (c, ziel, t): Audio-Kontext, Ausgang, Startzeit. Gebaut aus den Instrumenten in klang.js.
   ABSTAND: so viele Sekunden müssen zwischen zwei gleichen Effekten liegen (beim Vorspulen und Schlafen
   feuern viele Ereignisse auf einmal). */

import { leier, horn, trommel, ton, rausch } from './klang.js';

export const EFFEKTE = {
  /* Bedienung */
  tipp(c, z, t) { ton(c, z, t, 620, 430, 0.045, 0.085, 'triangle'); },
  geht_nicht(c, z, t) { ton(c, z, t, 170, 120, 0.12, 0.1, 'triangle'); },

  /* Bauen */
  setzen(c, z, t) {                       // Gebäude abgesetzt: dumpfer Schlag, zwei Hammerschläge
    ton(c, z, t, 130, 58, 0.16, 0.3);
    rausch(c, z, t + 0.14, 0.045, 0.2, 1900, 1500, 'bandpass', 2);
    rausch(c, z, t + 0.29, 0.045, 0.16, 2200, 1700, 'bandpass', 2);
  },
  fertig(c, z, t) {                       // Bau fertig: drei helle Leiertöne aufwärts
    leier(c, z, t, 69, 0.55, 1.4); leier(c, z, t + 0.09, 74, 0.6, 1.5); leier(c, z, t + 0.19, 81, 0.6, 1.8);
  },
  forum(c, z, t) {                        // Forum ausgebaut: kleines Signal
    horn(c, z, t, 62, 0.7, 0.2); horn(c, z, t + 0.22, 69, 0.75, 0.55);
    leier(c, z, t + 0.22, 62, 0.6, 2); leier(c, z, t + 0.26, 69, 0.6, 2); leier(c, z, t + 0.3, 74, 0.6, 2);
    trommel(c, z, t, 0, 0.8);
  },
  abriss(c, z, t) {
    rausch(c, z, t, 0.42, 0.22, 950, 180, 'lowpass', 0.7);
    ton(c, z, t + 0.05, 110, 50, 0.22, 0.26);
  },

  /* Feld */
  saat(c, z, t) { for (const [d, f] of [[0, 5200], [0.06, 6100], [0.13, 4700]]) rausch(c, z, t + d, 0.03, 0.07, f, f, 'highpass', 0.7); },
  ernte(c, z, t) {                        // Sense durch die Halme, dann ein Ton
    rausch(c, z, t, 0.2, 0.13, 1800, 5200, 'bandpass', 1.4);
    leier(c, z, t + 0.16, 74, 0.4, 1.2);
  },

  /* Lohn */
  muenzen(c, z, t) {
    for (const [d, f] of [[0, 2140], [0.07, 2420], [0.15, 2050]]) { ton(c, z, t + d, f, f * 0.995, 0.11, 0.07); ton(c, z, t + d, f * 1.51, f * 1.5, 0.08, 0.04); }
  },
  auftrag(c, z, t) { EFFEKTE.muenzen(c, z, t); leier(c, z, t + 0.2, 69, 0.45, 1.4); leier(c, z, t + 0.28, 74, 0.5, 1.6); },

  /* Leute */
  zuzug(c, z, t) { leier(c, z, t, 62, 0.4, 1.2); leier(c, z, t + 0.12, 69, 0.42, 1.4); },
  waffe(c, z, t) {                        // Soldat ausgebildet: Klinge an Schild
    for (const f of [1320, 2960, 4150]) ton(c, z, t, f, f * 0.99, 0.16, 0.05);
    rausch(c, z, t, 0.025, 0.12, 3800, 3800, 'highpass', 0.7);
  },

  /* Tag und Nacht */
  morgen(c, z, t) { [62, 64, 69, 74].forEach((m, i) => leier(c, z, t + i * 0.11, m, 0.4, 1.8)); },
  abend(c, z, t) { leier(c, z, t, 57, 0.4, 2.2); leier(c, z, t + 0.3, 50, 0.45, 2.6); },

  /* Krieg */
  warnung(c, z, t) {                      // Überfall angekündigt: Horn aus der Ferne, zwei Töne
    trommel(c, z, t, 0, 0.9);
    horn(c, z, t, 50, 0.85, 0.7); horn(c, z, t + 0.8, 57, 0.9, 1.1);
  },
  marsch(c, z, t) {
    trommel(c, z, t, 0, 0.9); trommel(c, z, t + 0.3, 0, 0.7); trommel(c, z, t + 0.6, 0, 0.9); trommel(c, z, t + 0.75, 1, 0.6);
    horn(c, z, t + 0.6, 57, 0.7, 0.25); horn(c, z, t + 0.9, 62, 0.8, 0.7);
  },
  sieg(c, z, t) {
    trommel(c, z, t, 0, 0.9); trommel(c, z, t + 0.5, 0, 0.9);
    horn(c, z, t, 62, 0.8, 0.14); horn(c, z, t + 0.17, 62, 0.8, 0.14); horn(c, z, t + 0.34, 69, 0.85, 0.2); horn(c, z, t + 0.58, 74, 0.9, 0.9);
    horn(c, z, t + 0.58, 66, 0.5, 0.9);
    [62, 69, 74, 78].forEach((m, i) => leier(c, z, t + 0.58 + i * 0.03, m, 0.5, 2.4));
  },
  niederlage(c, z, t) {
    trommel(c, z, t, 0, 0.8); trommel(c, z, t + 1.1, 0, 0.6);
    horn(c, z, t, 57, 0.7, 0.55); horn(c, z, t + 0.6, 53, 0.7, 0.55); horn(c, z, t + 1.2, 50, 0.75, 1.3);
  }
};

export const ABSTAND = {
  tipp: 0.05, geht_nicht: 0.3, setzen: 0.25, fertig: 1.2, forum: 3, abriss: 0.3, saat: 0.15, ernte: 0.25,
  muenzen: 0.6, auftrag: 1, zuzug: 2.5, waffe: 1, morgen: 5, abend: 5, warnung: 5, marsch: 3, sieg: 3, niederlage: 3
};

/* Welches Ereignis der Spiellogik (kern/bus.js) welchen Effekt auslöst. Funktion = hängt von den Daten ab. */
export const EREIGNIS_EFFEKT = {
  'gebaeude-gebaut': 'setzen',
  'gebaeude-versetzt': 'setzen',
  'aufstellung-geladen': 'setzen',
  'gebaeude-fertig': 'fertig',
  'forum-ausgebaut': 'forum',
  'gebaeude-abgerissen': 'abriss',
  'gesaet': d => d?.selbst ? null : 'saat',         // von selbst gesät: still
  'geerntet': 'ernte',
  'auftrag-erfuellt': 'auftrag',
  'tribut-erhalten': 'muenzen',
  'einwohner-zugezogen': 'zuzug',
  'einheit-ausgebildet': 'waffe',
  'tag-begonnen': 'morgen',
  'nacht-begonnen': 'abend',
  'ueberfall-angekuendigt': 'warnung',
  'feldzug-gestartet': 'marsch',
  'ueberfall-vorbei': d => d?.bericht?.sieg ? 'sieg' : 'niederlage',
  'feldzug-kampf': d => d?.bericht?.sieg ? 'sieg' : 'niederlage',
  'volk-tributpflichtig': 'forum'
};
