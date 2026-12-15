/* Bild des Rivalen-Anführers (KONZEPT 14.2): ein kleines Brustbild 14×16 Pixel, im Code zusammengesetzt aus Gesicht,
   Kopfbedeckung, Bart und Kleid (daten/diplomatie.js ANFUEHRER). Eigene Erfindungen, keine historischen Personen.
   Licht von oben rechts: die linke Seite liegt im Schatten. Nur Farben der Palette (grafik/palette.js).

   anfuehrerKarte(volkId) → Zeichen-Karte (16 Zeilen à 14 Zeichen, '.' = durchsichtig), ohne Browser testbar.
   anfuehrerBild(volkId, faktor) → <canvas> (faktor × Größe), im Browser; gemerkt. */

import { PAL } from './palette.js';
import { ANFUEHRER } from '../daten/diplomatie.js';

export const BILD_B = 14, BILD_H = 16;

/* Gesicht, Hals und Schultern. Platzhalter: H Haut, h Hautschatten, C Kleid, c Kleidschatten, r Saum, x Auge, M Mund */
const GESICHT = [
  '..............',
  '..............',
  '..............',
  '..............',
  '..............',
  '...khHHHHHHk..',
  '...khxHHHxHk..',
  '...khHHhHHHk..',
  '...khHHHHHHk..',
  '...khHMMMHHk..',
  '....khHHHHk...',
  '.....khHHk....',
  '..kccrrrrrCCk.',
  '.kcccCrrrCCCCk',
  '.kcccCCrCCCCCk',
  '.kcccCCrCCCCCk'
];

/* Kopfbedeckungen, Zeilen 0–4 (5 und 6 dürfen das Gesicht an den Seiten überdecken: dann als Zeile 5/6 angegeben) */
const KOEPFE = {
  muetze: [               // spitze Purpurmütze mit Goldband
    '......kkk.....',
    '.....kVvvk....',
    '....kVvvvvk...',
    '...kVvvvvvvk..',
    '...kAaaaaaak..'
  ],
  helm: [                 // Bronzehelm mit rotem Busch
    '.....kmmmk....',
    '....kMmmmmk...',
    '...kAaaaaaak..',
    '...kAaaawaak..',
    '...kAkkkkkak..',
    '...kAhHHHHak..'
  ],
  tuch: [                 // gestreiftes Kopftuch, fällt bis auf die Schultern
    '.....kkkkk....',
    '....kUauauk...',
    '...kUauauauk..',
    '..kUauauauauk.',
    '..kUkkkkkkkuk.',
    '..kUkhHHHHHkuk'
  ],
  pelz: [                 // runde Pelzmütze
    '..............',
    '....kkkkkk....',
    '...kdeeeeek...',
    '..kDdedeedek..',
    '..kDddddddek..'
  ],
  haube: [                // spitze Filzhaube mit Ohrenklappen
    '.......kk.....',
    '......kRrk....',
    '.....kRrrrk...',
    '...kRRrrrrrk..',
    '..kRRrrrrrrrk.',
    '..kRkhHHHHHkrk'
  ],
  tiara: [                // hohe, gerade Kappe mit Goldband
    '...kkkkkkkk...',
    '...kVvvvvvk...',
    '...kVv3v3vk...',
    '...kVvvvvvvk..',
    '...kAaaaaaak..'
  ]
};

const HAUT = { hell: ['f', 'F'], mittel: ['F', 'e'], dunkel: ['e', 'd'] };
const KLEID = {          // hell, Schatten, Saum
  v: ['v', 'V', 'a'], m: ['m', 'M', 'a'], W: ['W', 'q', 'a'], '7': ['7', 'j', 'y'], '8': ['8', 'd', 't'], u: ['u', 'U', 'a']
};

/** Zeichen-Karte des Anführers eines Volks (null, wenn das Volk keinen hat). */
export function anfuehrerKarte(volkId) {
  const a = ANFUEHRER[volkId];
  if (!a) return null;
  const [hell, schatten] = HAUT[a.haut] || HAUT.hell;
  const [kh, ks, saum] = KLEID[a.kleid] || KLEID.m;
  const feld = GESICHT.map(z => z.split('').map(c => ({ H: hell, h: schatten, C: kh, c: ks, r: saum, x: 'x', M: 'M' }[c] || c)));
  /* Bart: über Kinn und Wangen (Zeilen 8–11), der Mund bleibt als dunkle Linie */
  if (a.bart) {
    const bart = a.bart, bartHell = bart === 'x' ? 'N' : bart === 'N' ? 'n' : 'B';
    for (let y = 8; y <= 11; y++) for (let x = 0; x < BILD_B; x++) {
      const c = feld[y][x];
      if (c === hell || c === schatten) feld[y][x] = (x + y) % 3 === 0 ? bartHell : bart;
    }
    feld[9] = feld[9].map((c, x) => GESICHT[9][x] === 'M' ? 'x' : c);
  }
  const kopf = KOEPFE[a.kopf] || KOEPFE.muetze;
  kopf.forEach((zeile, y) => zeile.split('').forEach((c, x) => {
    if (c === '.') return;
    feld[y][x] = c === 'H' ? hell : c === 'h' ? schatten : c;
  }));
  /* Kopftuch fällt seitlich bis auf die Schultern */
  if (a.kopf === 'tuch') for (let y = 6; y <= 11; y++) {
    feld[y][2] = 'U'; feld[y][1] = 'k'; feld[y][12] = 'u'; feld[y][13] = 'k';
    for (let x = 3; x <= 11; x++) if (feld[y][x] === '.') feld[y][x] = x < 7 ? 'U' : 'u';
  }
  return feld.map(z => z.join(''));
}

const merker = new Map();

/** Brustbild als <canvas> (BILD_B × faktor breit). Gemerkt je Volk und Faktor. */
export function anfuehrerBild(volkId, faktor = 3) {
  const schluessel = volkId + '|' + faktor;
  if (merker.has(schluessel)) return merker.get(schluessel);
  const karte = anfuehrerKarte(volkId);
  const leinwand = document.createElement('canvas');
  leinwand.width = BILD_B * faktor; leinwand.height = BILD_H * faktor;
  const c = leinwand.getContext('2d');
  if (karte) for (let y = 0; y < BILD_H; y++) for (let x = 0; x < BILD_B; x++) {
    const z = karte[y][x];
    if (z === '.') continue;
    c.fillStyle = PAL[z];
    c.fillRect(x * faktor, y * faktor, faktor, faktor);
  }
  merker.set(schluessel, leinwand);
  return leinwand;
}
