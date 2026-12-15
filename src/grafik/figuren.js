/* Figuren: Einwohner und Soldaten. Vertrag: ARCHITEKTUR.md 5.8.

   So entsteht ein Bild:
   1. Jede Figur wird aus Zeichen-Karten zusammengesetzt (Beine, Körper, Kopf, dazu Last, Werkzeug oder Waffen).
      Das passiert in einem kleinen Raster aus Palettenzeichen, noch ohne Leinwand (darum läuft es auch im Test).
   2. Das fertige Raster wird EINMAL in ein Fach einer Sammel-Leinwand gemalt und gemerkt.
   3. zeichneFigur() kopiert je Bild nur noch dieses Fach (ein drawImage je Figur, der Bodenschatten ist schon drin).

   Maße: Die Figur selbst ist 12 breit und 17 hoch (Kopf 9, Körper 5, Beine 3). Nur Getragenes und Waffen ragen hinaus.
   Spalten zählen von 0 (links) bis 11, Zeilen von 0 (Scheitel) bis 16 (Sohle).

   Zeichen in den Karten, die je Aussehen umgefärbt werden:
     n N  Haar hell/dunkel      f F  Haut hell/dunkel      t T  Gewand hell/dunkel     u U  Saum (meist wie Gewand)
     g    Gürtel                b    Schuhe                c C  Kopftuch               h H  Helm, Kappe
     ^ v  oberes/unteres Pixel eines Auges (Augen sind zwei Pixel hoch)                k    Umriss
   Alle anderen Zeichen sind feste Palettenfarben. */

import { PAL } from './palette.js';
import { leinwand } from './pixel.js';
import { ui } from '../ui/uizustand.js';

export const FIGUR_BREITE = 12, FIGUR_HOEHE = 17, AUSSEHEN_ZAHL = 8;

/* Raster: links und rechts 8, oben 12 Pixel Luft für Lasten, Speer, Werkzeug; unten 1 für den Schatten. */
const UX = 8, UY = 12;
const RB = UX * 2 + FIGUR_BREITE, RH = UY + FIGUR_HOEHE + 1;

/* ------------------------------------------------------------------ Raster-Helfer */

function neuesRaster() { return new Array(RB * RH).fill('.'); }

/** Setzt ein Pixel (Figur-Koordinaten). hinter = nur wenn dort noch nichts ist (liegt dann „hinter“ der Figur). */
function setze(r, x, y, zeichen, hinter) {
  const X = x + UX, Y = y + UY;
  if (zeichen === '.' || X < 0 || Y < 0 || X >= RB || Y >= RH) return;
  if (hinter && r[Y * RB + X] !== '.') return;
  r[Y * RB + X] = zeichen;
}

function leer(r, x, y) {
  const X = x + UX, Y = y + UY;
  return X >= 0 && Y >= 0 && X < RB && Y < RH && r[Y * RB + X] === '.';
}

/** Legt eine Zeichen-Karte ins Raster. farben = Umfärbung, hinter wie bei setze(). */
function karte(r, zeilen, x, y, farben, hinter) {
  for (let j = 0; j < zeilen.length; j++) {
    const zeile = zeilen[j];
    for (let i = 0; i < zeile.length; i++) {
      const zch = zeile[i];
      if (zch === '.') continue;
      setze(r, x + i, y + j, (farben && farben[zch]) || zch, hinter);
    }
  }
}

function flaeche(r, x, y, b, h, zeichen, hinter) {
  for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) setze(r, x + i, y + j, zeichen, hinter);
}

/** Setzt mehrere Pixel einer Farbe und zieht den dunklen Umriss dort, wo daneben noch nichts ist. */
function teil(r, zellen, zeichen, hinter) {
  for (const [x, y] of zellen) setze(r, x, y, zeichen, hinter);
  umrande(r, zellen);
}

function umrande(r, zellen) {
  for (const [x, y] of zellen) {
    if (leer(r, x - 1, y)) setze(r, x - 1, y, 'k');
    if (leer(r, x + 1, y)) setze(r, x + 1, y, 'k');
    if (leer(r, x, y - 1)) setze(r, x, y - 1, 'k');
    if (leer(r, x, y + 1)) setze(r, x, y + 1, 'k');
  }
}

/** Spiegelt das ganze Raster (aus „schaut nach rechts“ wird „schaut nach links“). */
function spiegle(r) {
  for (let y = 0; y < RH; y++) {
    for (let x = 0; x < RB / 2; x++) {
      const a = y * RB + x, b = y * RB + (RB - 1 - x);
      const m = r[a]; r[a] = r[b]; r[b] = m;
    }
  }
}

/* ------------------------------------------------------------------ Köpfe (9 Zeilen) */

const KOPF = {
  /* kurzes Haar */
  kurz: {
    vorn: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnnnk.', '.kNffffffnk.', '.kNf^ff^fnk.', '.kffvffvffk.', '.kFfffffffk.', '.kkFffffFkk.', '..kkkkkkkk..'],
    seite: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnffk.', '.kNnnfffffk.', '.kNnffff^fk.', '.kNnffffvfk.', '.kNfffffffk.', '.kkFfffffFk.', '..kkkkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnnnk.', '.kNnnnnnnnk.', '.kNNnnnnnnk.', '.kNNnnnnnnk.', '.kFNNnnnnfk.', '.kkFffffFkk.', '..kkkkkkkk..']
  },
  /* langes, offenes Haar (fällt über die Schultern, siehe kopfZusatz) */
  lang: {
    vorn: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnnnk.', '.kNnnffnnnk.', '.kNf^ff^fnk.', '.kNfvffvfnk.', '.kNffffffnk.', '.kNnFffFnnk.', '.kNkkkkkknk.'],
    seite: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnnfk.', '.kNnnnnfffk.', '.kNnnnff^fk.', '.kNnnnffvfk.', '.kNnnfffffk.', '.kNnnFfffFk.', '.kNnnkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnnnk.', '.kNnnNnnnnk.', '.kNnnNnnNnk.', '.kNNnnnnNnk.', '.kNNnNnnnnk.', '.kNNnNnnnnk.', '.kkNnnnNnkk.']
  },
  /* Haar zum Knoten gebunden */
  dutt: {
    vorn: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnffnnnk.', '.kNffffffnk.', '.kff^ff^ffk.', '.kffvffvffk.', '.kFfffffffk.', '.kkFffffFkk.', '..kkkkkkkk..'],
    seite: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnnnnnffk.', '.kNnnfffffk.', '.kNnffff^fk.', '.kNnffffvfk.', '.kNfffffffk.', '.kkFfffffFk.', '..kkkkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kNnnnnnnnk.', '.kNnNNNNnnk.', '.kNnNnnNnnk.', '.kNnNNNNnnk.', '.kNNnnnnnnk.', '.kFNNnnnnfk.', '.kkFffffFkk.', '..kkkkkkkk..']
  },
  /* Halbglatze mit Bart (alter Mann) */
  glatze: {
    vorn: ['..kkkkkkkk..', '.kFfffffffk.', '.kNffffffnk.', '.kNffffffnk.', '.kNf^ff^fnk.', '.kffvffvffk.', '.kNnnffnnnk.', '.kkNnnnnnkk.', '..kkkkkkkk..'],
    seite: ['..kkkkkkkk..', '.kFfffffffk.', '.kNnffffffk.', '.kNnnfffffk.', '.kNnnfff^fk.', '.kNnffffvfk.', '.kNffffnnnk.', '.kkFffnnnnk.', '..kkkkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kFfffffffk.', '.kFfffffffk.', '.kNnffffnnk.', '.kNnnnnnnnk.', '.kNNnnnnnnk.', '.kFNNnnnnfk.', '.kkFffffFkk.', '..kkkkkkkk..']
  },
  /* Kopftuch (alte Frau) */
  tuch: {
    vorn: ['..kkkkkkkk..', '.kCccccccck.', '.kCccccccck.', '.kCnnnnnnck.', '.kCf^ff^fck.', '.kCfvffvfck.', '.kCffffffck.', '.kkCFffFckk.', '..kkkkkkkk..'],
    seite: ['..kkkkkkkk..', '.kCccccccck.', '.kCcccccnnk.', '.kCccccnffk.', '.kCcccff^fk.', '.kCcccffvfk.', '.kCccfffffk.', '.kkCccFffFk.', '..kkkkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kCccccccck.', '.kCccccccck.', '.kCccccccck.', '.kCCcccccck.', '.kCCcccccck.', '.kCCCccccck.', '.kkCCcccCkk.', '..kkCCcckk..']
  },
  /* Kappe oder einfacher Helm ohne Busch (Wache, Bogenschütze) */
  kappe: {
    vorn: ['..kkkkkkkk..', '.kHhhhhhhhk.', '.kHhhhhhhhk.', '.kHHHHHHHHk.', '.kNf^ff^fnk.', '.kffvffvffk.', '.kFfffffffk.', '.kkFffffFkk.', '..kkkkkkkk..'],
    seite: ['..kkkkkkkk..', '.kHhhhhhhhk.', '.kHhhhhhhhk.', '.kHHHHHHHHk.', '.kNnffff^fk.', '.kNnffffvfk.', '.kNfffffffk.', '.kkFfffffFk.', '..kkkkkkkk..'],
    hinten: ['..kkkkkkkk..', '.kHhhhhhhhk.', '.kHhhhhhhhk.', '.kHHHHHHHHk.', '.kNNnnnnnnk.', '.kNNnnnnnnk.', '.kFNNnnnnfk.', '.kkFffffFkk.', '..kkkkkkkk..']
  },
  /* Legionärshelm mit rotem Busch und Wangenklappen */
  helm: {
    vorn: ['....Mmmm....', '.kkkkkkkkkk.', '.kIiiiiiiik.', '.kIiiiiiiIk.', '.kIffffffIk.', '.kIf^ff^fIk.', '.kIfvffvfIk.', '.kIffffffIk.', '.kkffFFffkk.'],
    seite: ['...Mmmmmm...', '.kkkkkkkkkk.', '.kIiiiiiiik.', '.kIiiiiiiik.', '.kIiifff^fk.', '.kIiIfffvfk.', '.kIiIIffffk.', '.kkIIIfffFk.', '..kkkkkkkk..'],
    hinten: ['....Mmmm....', '.kkkkkkkkkk.', '.kIiiiiiiik.', '.kIiiiiiiik.', '.kIiiiiiiik.', '.kIIiiiiiik.', '.kIIIIIIIIk.', '.kkIiiiiikk.', '..kkffffkk..']
  }
};

/** Was vom Haar über den Kopf hinausgeht (wird nach Körper und Kopf gesetzt). y = Zeile des Scheitels. */
function kopfZusatz(r, art, ansicht, y, f) {
  if (art === 'lang') {
    if (ansicht === 'vorn') { setze(r, 2, y + 9, f.N); setze(r, 9, y + 9, f.n); }
    else if (ansicht === 'seite') {
      setze(r, 1, y + 9, 'k'); setze(r, 2, y + 9, f.N); setze(r, 3, y + 9, f.n);
      setze(r, 1, y + 10, 'k'); setze(r, 2, y + 10, f.N);
    } else {
      karte(r, ['NnnNnn'], 3, y + 9, f); karte(r, ['NnnN'], 4, y + 10, f);
    }
  } else if (art === 'dutt' && ansicht === 'seite') {
    /* der Knoten steht als kleiner Höcker am Hinterkopf, bleibt aber in den 12 Pixeln Breite */
    setze(r, 0, y + 3, 'k'); setze(r, 1, y + 3, f.n);
    setze(r, 0, y + 4, 'k'); setze(r, 1, y + 4, f.N);
  } else if (art === 'tuch' && ansicht === 'hinten') {
    setze(r, 5, y + 9, f.C); setze(r, 6, y + 9, f.c);
  }
}

/* ------------------------------------------------------------------ Körper (5 Zeilen) */

/* von vorn und von hinten: Arme hängen außen (Spalte 2 und 9) */
const RUMPF = {
  ruhe: ['.kTtttttttk.', '.kFTttttTfk.', '.kFTttttTfk.', '.kFggggggfk.', '.kkUuuuuukk.'],
  /* beim Gehen: linker Arm vorn (länger), rechter hinten (kürzer) – und umgekehrt */
  links: ['.kTtttttttk.', '.kFTttttTfk.', '.kFTttttTfk.', '.kFggggggk..', '.kFUuuuuuk..'],
  rechts: ['.kTtttttttk.', '.kFTttttTfk.', '.kFTttttTfk.', '..kggggggfk.', '..kUuuuuufk.'],
  /* beide Hände vor der Brust (hält eine Last) */
  halt: ['.kTtttttttk.', '.kFTttttTfk.', '.kkFfttffkk.', '..kggggggk..', '..kUuuuuuk..'],
  /* rechter Arm fehlt (wird gehoben gezeichnet: Werkzeug, Geste) */
  ohne: ['.kTtttttttk.', '.kFTtttttk..', '.kFTtttttk..', '.kFggggggk..', '.kkUuuuuuk..']
};
/* von der Seite (schaut nach rechts): der Arm liegt als dunkler Streifen mit Hand in der Mitte */
const RUMPF_SEITE = {
  ruhe: ['..kTtTTttk..', '..kTtFfttk..', '..kTtFfttk..', '..kggFfggk..', '..kUuuuuuk..'],
  vor: ['..kTtTTttk..', '..kTtFfttk..', '..kTttFftk..', '..kggggFfk..', '..kUuuuuuk..'],
  rueck: ['..kTtTTttk..', '..kTtFfttk..', '..kTFftttk..', '..kFfggggk..', '..kUuuuuuk..'],
  halt: ['..kTtTTttk..', '..kTtFfttk..', '..kTttFffk..', '..kggggggk..', '..kUuuuuuk..'],
  ohne: ['..kTtttttk..', '..kTtttttk..', '..kTtttttk..', '..kggggggk..', '..kUuuuuuk..']
};
/* Legionär: Schienenpanzer, darunter die rote Tunika */
const RUMPF_LEGIO = {
  vorn: ['kkiiiiiiiikk', 'kFkIIIIIIkfk', 'kFkiiiiiikfk', 'kFkmmmmmmkfk', '.kkMmmMmmkk.'],
  seite: ['..kiiiiiik..', '..kIIiiIIk..', '..kiiffiik..', '..kmmffmmk..', '..kMmmMmmk..']
};
/* zusätzliche Zeile des langen Kleids (Zeile 14) */
const ROCK = '.kUuuuuuuuk.';

/* ------------------------------------------------------------------ Beine */

const BEINE = {
  /* kurze Tunika: 3 Zeilen (14–16) */
  tunika: {
    vorn: {
      steh: ['..kffkkffk..', '..kbbkkbbk..', '..kkkkkkkk..'],
      a: ['..kffkkbbk..', '..kbbkkkkk..', '..kkkk......'],
      b: ['..kbbkkffk..', '..kkkkkbbk..', '......kkkk..']
    },
    seite: {
      steh: ['...kffffk...', '...kbbbbbk..', '...kkkkkkk..'],
      a: ['.kffk.kFFk..', '.kbbk.kbbbk.', '.kkkk.kkkkk.'],
      b: ['.kFFk.kffk..', '.kbbk.kbbbk.', '.kkkk.kkkkk.']
    }
  },
  /* langes Kleid: nur die Schuhe schauen heraus, 2 Zeilen (15–16) */
  kleid: {
    vorn: {
      steh: ['.kkbbkkbbkk.', '..kkkkkkkk..'],
      a: ['.kkbbkkkkkk.', '..kkkk......'],
      b: ['.kkkkkkbbkk.', '......kkkk..'],
      tief: ['............', '.kkkkkkkkkk.']
    },
    seite: {
      steh: ['.kkkbbbbbkk.', '...kkkkkkk..'],
      a: ['.kbbkkkbbbk.', '.kkkk.kkkkk.'],
      b: ['.kbbkkkbbbk.', '.kkkk.kkkkk.'],
      tief: ['............', '.kkkkkkkkkk.']
    }
  }
};

/* ------------------------------------------------------------------ Aussehen */

/* 8 Einwohner: Männer und Frauen, jung und alt. Reihenfolge = e.aussehen. */
const AUSSEHEN = [
  { name: 'junger Mann, Leinen', kopf: 'kurz', gewand: 'tunika', f: { n: 'n', N: 'N', f: 'f', F: 'F', t: 't', T: 'T', g: 'b', b: 'b' } },
  { name: 'blonde Frau, blau', kopf: 'lang', gewand: 'kleid', f: { n: 'y', N: 'Y', f: 'f', F: 'F', t: 'u', T: 'U', g: 'q', b: 'b' } },
  { name: 'dunkler Mann, Ziegelrot', kopf: 'kurz', gewand: 'tunika', f: { n: 'N', N: 'x', f: 'F', F: '8', t: 'r', T: 'R', g: 'B', b: 'B' } },
  { name: 'Frau mit Knoten, grün', kopf: 'dutt', gewand: 'kleid', f: { n: 'n', N: 'N', f: 'f', F: 'F', t: '7', T: 'J', g: 'y', b: 'b' } },
  { name: 'alter Mann, hell', kopf: 'glatze', gewand: 'kleid', f: { n: '4', N: '5', f: 'f', F: 'F', t: 'q', T: 's', g: 'M', b: 'b' } },
  { name: 'junge Frau, rotbraun, hellblau', kopf: 'lang', gewand: 'kleid', f: { n: 'e', N: 'd', f: 'f', F: 'F', t: '6', T: 'u', g: 'W', b: 'b' } },
  { name: 'Mann, schwarz, Ocker', kopf: 'kurz', gewand: 'tunika', f: { n: 'z', N: 'x', f: 'F', F: '8', t: 'y', T: 'Y', g: 'n', b: 'B' } },
  { name: 'alte Frau, blaues Kopftuch', kopf: 'tuch', gewand: 'kleid', f: { n: '4', N: '5', f: 'f', F: 'F', t: 'e', T: 'd', g: 'B', b: 'B', c: 'u', C: 'U' } }
];

/* Soldaten: Kopfbedeckung und Farben überschreiben das Aussehen (Haut und Haar bleiben). */
const SOLDAT = {
  wache: { kopf: 'kappe', f: { h: 'a', H: 'A', t: '8', T: 'b', g: 'B', b: 'B' } },                    // Bronzehelm, Lederwams, Saum in eigener Farbe
  bogenschuetze: { kopf: 'kappe', f: { h: '7', H: 'J', t: '7', T: 'J', u: '7', U: 'J', g: 'b', b: 'B' } }, // grüne Kappe und Tunika
  speertraeger: { kopf: 'helm', f: { b: 'B' } },                                                        // Legionär
  /* Einheiten ab Forum 4 und 5 (KONZEPT 13.3) – vorläufig zu Fuß; Pferd, Rammbock und Katapult zeichnet das Kampfbild */
  legionaer: { kopf: 'helm', f: { b: 'B' } },                                                           // großer Schild, hoher Busch, Kurzschwert
  reiter: { kopf: 'kappe', f: { h: 'a', H: 'A', t: 'r', T: 'R', u: 'r', U: 'R', g: '8', b: 'B' } },     // Bronzehelm, rote Tunika, Umhang, Lanze
  rammbock: { kopf: 'kappe', f: { h: '8', H: 'b', t: 't', T: 'T', u: 't', U: 'T', g: 'B', b: 'B' } },   // Lederkappe, Lederschurz, Hammer
  katapult: { kopf: 'kappe', f: { h: 's', H: 'S', t: 'L', T: 'O', u: 'L', U: 'O', g: 'B', b: 'B' } },   // graue Filzkappe, olivgrün, Lederschurz
  /* Gegner in der Kampfszene (grafik/kampfszene.js): Eisenkappe und blaues Wams, damit man die Seiten sofort unterscheidet */
  krieger: { kopf: 'kappe', f: { h: 'I', H: 'E', t: 'u', T: 'U', u: 'u', U: 'U', g: 'z', b: 'N' } },
  schuetze: { kopf: 'kappe', f: { h: 'S', H: 'z', t: '6', T: 'u', u: '6', U: 'u', g: 'N', b: 'N' } }
};

function farbenFuer(aussehen, soldat, augen) {
  const a = AUSSEHEN[aussehen].f;
  const f = { c: a.t, C: a.T, h: a.n, H: a.N, ...a };
  f.u = a.t; f.U = a.T;
  if (soldat) Object.assign(f, SOLDAT[soldat].f);
  /* Augen: offen, geschlossen (Blinzeln) oder gesenkt */
  f['^'] = augen === 'offen' ? 'k' : f.f;
  f.v = augen === 'zu' ? f.F : 'k';
  return f;
}

/* ------------------------------------------------------------------ Lasten */

/* Welche Ware wie getragen wird. art: sack (auf dem Rücken) · korb (auf dem Kopf) · brett/stamm (auf der Schulter) ·
   amphore (im Arm) · block (im Tragegestell auf dem Rücken). Die Farben färben die Karte der Last. */
const LAST = {
  weizen: { art: 'sack', f: { a: 't', A: 'T' } },
  mehl: { art: 'sack', f: { a: 'q', A: 's' } },
  wolle: { art: 'sack', f: { a: 'W', A: '4' } },
  stoff: { art: 'sack', f: { a: '6', A: 'u' } },
  leder: { art: 'sack', f: { a: '8', A: 'b' } },
  brot: { art: 'korb', f: { C: 'Y', c: 'H' } },
  trauben: { art: 'korb', f: { C: 'v', c: '3' } },
  oliven: { art: 'korb', f: { C: 'O', c: 'L' } },
  stein: { art: 'korb', f: { C: 'S', c: 's' } },
  ton: { art: 'korb', f: { C: 'd', c: 'e' } },
  eisenerz: { art: 'korb', f: { C: 'z', c: 'r' } },
  golderz: { art: 'korb', f: { C: 'z', c: 'a' } },
  muenzen: { art: 'korb', f: { C: 'A', c: 'a' } },
  holz: { art: 'stamm', f: { a: 'b', A: 'B', e: 'H' } },
  bretter: { art: 'brett', f: { a: 'H', A: 'e', e: 'w' } },
  bogen: { art: 'brett', f: { a: 'b', A: 'B', e: 'e' } },
  wein: { art: 'amphore', f: { p: 'M' } },
  most: { art: 'amphore', f: { p: 'v' } },
  oel: { art: 'amphore', f: { p: 'L' } },
  quader: { art: 'block', karte: 'quader' },
  ziegel: { art: 'block', karte: 'ziegel' },
  eisen: { art: 'block', karte: 'eisen' },
  gold: { art: 'block', karte: 'gold' }
};
const LAST_KISTE = { art: 'block', karte: 'kiste' };   // alles Übrige: Waffen, Schilde, Toga …

/** Wie eine Ware getragen wird: { art, f, karte }. Unbekannte Waren kommen in die Kiste. */
export function trageArt(ware) { return LAST[ware] || LAST_KISTE; }

const SACK = ['..kkk.', '.kaaak', 'kAaaak', 'kAaaak', 'kAAaak', 'kAAaak', '.kAAak', '..kkk.'];
const KORB = ['..kkkkkk..', '.kCcCCcCk.', 'kbHbHHbHHk', '.kbbHbHHk.'];
const AMPHORE = ['.kkkkk.', '.kpppk.', '..kRk..', '.kkrkk.', 'kRroook', 'kRrooHk', 'kRrrook', '.kRrok.', '..kRk..', '..kkk..'];
const BLOCK = {
  quader: ['kkkkkk', 'ksqqqk', 'kSsssk', 'kSsssk', 'kSSSSk', 'kkkkkk'],
  ziegel: ['kkkkkk', 'kroook', 'kRRRRk', 'krorrk', 'kRRRRk', 'kkkkkk'],
  eisen: ['kkkkkk', 'kIiiik', 'kEEEEk', 'kIIiik', 'kEEEEk', 'kkkkkk'],
  gold: ['kkkkkk', 'kawwak', 'kAAAAk', 'kaawak', 'kAAAAk', 'kkkkkk'],
  kiste: ['kkkkkk', 'kbeeek', 'kBBBBk', 'kBbbbk', 'kBBBBk', 'kkkkkk']
};
const BUENDEL = ['.kkkk.', 'kPqqqk', 'kPPqqk', 'kPPPPk', '.kkkk.'];

/** Zeichnet die Last. y = Zeile des Scheitels (0 oder 1, wenn die Figur gerade einsinkt). */
function last(r, l, ansicht, y) {
  if (l.art === 'sack') {
    if (ansicht === 'seite') karte(r, SACK, -4, y + 3, l.f, true);
    else if (ansicht === 'vorn') karte(r, SACK, -3, y - 1, l.f, true);     // hängt auf dem Rücken, schaut links über die Schulter
    else karte(r, SACK, 3, y + 5, l.f);
  } else if (l.art === 'block') {
    const k = BLOCK[l.karte];
    if (ansicht === 'seite') { karte(r, k, -4, y + 5, null, true); setze(r, 2, y + 9, 'B'); setze(r, 2, y + 10, 'B'); }
    else if (ansicht === 'vorn') { karte(r, k, 3, y - 5, null, true); setze(r, 3, y + 9, 'B'); setze(r, 8, y + 9, 'B'); }
    else { karte(r, k, 3, y + 6); setze(r, 2, y + 9, 'B'); setze(r, 9, y + 9, 'B'); }
  } else if (l.art === 'korb') {
    karte(r, KORB, 1, y - 4, l.f);
  } else if (l.art === 'amphore') {
    /* im Arm vor der Hüfte, der Hals reicht bis ans Kinn */
    if (ansicht === 'hinten') karte(r, AMPHORE, -4, y + 5, l.f, true);
    else {
      karte(r, AMPHORE, 8, y + 5, l.f);
      setze(r, 8, y + 11, 'f'); setze(r, 9, y + 11, 'f');                // Hand hält den Bauch
    }
  } else {
    /* Brett oder Stamm auf der Schulter */
    const dick = l.art === 'stamm' ? 3 : 2;      // Stärke in Pixeln
    if (ansicht === 'seite') {
      /* liegt quer vor Hals und Schulter, vorn etwas höher */
      flaeche(r, -4, y + 8, 10, dick + 2, 'k'); flaeche(r, 5, y + 7, 10, dick + 2, 'k');
      flaeche(r, -3, y + 9, 9, dick, l.f.a); flaeche(r, 6, y + 8, 8, dick, l.f.a);
      flaeche(r, -3, y + 8 + dick, 9, 1, l.f.A); flaeche(r, 6, y + 7 + dick, 8, 1, l.f.A);
      flaeche(r, 13, y + 8, 1, dick, l.f.e);
      setze(r, 9, y + 8 + dick, l.f.A);
      teil(r, [[8, y + 8 + dick + 1], [9, y + 8 + dick + 1]], 'f');     // Hand stützt von unten
    } else {
      /* zeigt von uns weg, steht darum im Bild senkrecht neben dem Kopf */
      const x = ansicht === 'vorn' ? 9 : 1 - dick;
      flaeche(r, x, y - 3, dick + 2, 12, 'k');
      flaeche(r, x + 1, y - 2, dick, 10, l.f.a);
      flaeche(r, x + 1, y - 2, 1, 10, l.f.A);
      flaeche(r, x + 1, ansicht === 'vorn' ? y + 6 : y - 2, dick, 2, l.f.e);
      setze(r, ansicht === 'vorn' ? 9 : 2, y + 9, 'f');                   // Hand an der Schulter
    }
  }
}

/** Bündel am Stock (zieht weg). */
function buendel(r, ansicht, y) {
  if (ansicht === 'seite') {
    /* Stock liegt über der Schulter: vorn die Hand, hinten hängt das Bündel */
    for (const [x, yy] of [[8, 11], [7, 11], [6, 10], [5, 10], [4, 9], [3, 9]]) setze(r, x, y + yy, 'b');
    for (const [x, yy] of [[2, 8], [1, 8], [0, 7], [-1, 7], [-2, 6], [-3, 6]]) setze(r, x, y + yy, 'b', true);
    setze(r, 9, y + 11, 'f');
    karte(r, BUENDEL, -7, y + 6, null, true);
  } else if (ansicht === 'vorn') {
    /* der Stock liegt auf der rechten Schulter, das Bündel hängt hinten und schaut hinter dem Kopf hervor */
    karte(r, BUENDEL, 7, y - 3, null, true);
    for (let yy = 2; yy <= 9; yy++) { setze(r, 11, y + yy, 'b', true); setze(r, 12, y + yy, 'k', true); }
    setze(r, 11, y + 10, 'f'); setze(r, 12, y + 10, 'k', true); setze(r, 11, y + 11, 'k', true);
  } else {
    /* von hinten hängt es mitten auf dem Rücken, der Stock schaut über die Schulter */
    karte(r, BUENDEL, 3, y + 9, null);
    setze(r, 9, y + 9, 'b'); setze(r, 10, y + 8, 'b'); setze(r, 11, y + 7, 'b'); setze(r, 11, y + 8, 'k', true);
  }
}

/* ------------------------------------------------------------------ Werkzeug und gehobener Arm */

/** Hand des gehobenen Arms. vor = +1 (Arm rechts im Bild) oder -1 (links). Gibt die Hand zurück. */
function armHoch(r, ansicht, y, vor, hoehe) {
  const s = ansicht === 'seite';
  const x0 = vor > 0 ? (s ? 9 : 10) : 1;
  const zellen = hoehe === 'oben'
    ? [[x0, y + 9], [x0 + vor, y + 8], [x0 + vor, y + 7]]
    : hoehe === 'mitte' ? [[x0, y + 10], [x0 + vor, y + 9]]
      : [[x0, y + 10], [x0 + vor, y + 11]];
  teil(r, zellen, 'f');
  return zellen[zellen.length - 1];
}

/** Werkzeug an der Hand. stellung 'oben' = erhoben, 'unten' = zugeschlagen.
    Groß genug, dass man es auch am Handy erkennt: Stiel 5–6 Pixel, Kopf mindestens 3 × 2 mit dunklem Umriss.
    Zwischen erhoben und zugeschlagen wandert der Kopf um gut 8 Pixel. */
function werkzeug(r, art, hand, vor, stellung) {
  const [hx, hy] = hand;
  const v = vor;
  let stiel, kopf;
  if (stellung === 'oben') {
    /* erhoben: der Stiel steht eine Spalte neben der Hand senkrecht, damit er nicht am Kopf klebt */
    const x = hx + v;
    stiel = [[x, hy - 1], [x, hy - 2], [x, hy - 3], [x, hy - 4], [x, hy - 5], [x, hy - 6]];
    const o = hy - 8;                                             // oberste Zeile des Kopfs: über dem Scheitel der Figur
    if (art === 'hammer') kopf = [[x - 1, o], [x, o], [x + 1, o], [x - 1, o + 1], [x, o + 1], [x + 1, o + 1]];
    else if (art === 'axt') kopf = [[x + v, o], [x + 2 * v, o], [x + v, o + 1], [x + 2 * v, o + 1], [x + 3 * v, o + 1], [x + v, o + 2], [x + 2 * v, o + 2], [x + 3 * v, o + 2], [x + v, o + 3]];
    else if (art === 'hacke') kopf = [[x, o + 1], [x + v, o + 1], [x + 2 * v, o + 1], [x + 3 * v, o + 1], [x + 2 * v, o + 2], [x + 3 * v, o + 2], [x + 3 * v, o + 3]];
    else if (art === 'saege') {
      stiel = [[x, hy - 1], [x, hy - 2]];
      kopf = [];                                                  // Sägeblatt steht senkrecht über der Hand, Zähne vorn
      for (let i = 3; i <= 8; i++) { kopf.push([x, hy - i], [x + v, hy - i]); if (i % 2) kopf.push([x + 2 * v, hy - i]); }
    } else kopf = [[x, o + 1], [x - v, o + 1], [x + v, o + 1], [x + v, o + 2], [x + 2 * v, o + 2], [x + 3 * v, o + 3]];   // Spitzhacke: vorn lang und spitz, hinten kurz
  } else {
    /* zugeschlagen: der Stiel zeigt schräg nach vorn unten, der Kopf trifft den Boden vor den Füßen */
    stiel = [[hx + v, hy], [hx + 2 * v, hy], [hx + 3 * v, hy + 1], [hx + 4 * v, hy + 1]];
    const kx = hx + 5 * v, ky = hy + 1;
    if (art === 'hammer') kopf = [[kx, ky - 1], [kx, ky], [kx, ky + 1], [kx + v, ky - 1], [kx + v, ky], [kx + v, ky + 1]];
    else if (art === 'axt') kopf = [[kx, ky - 1], [kx, ky], [kx, ky + 1], [kx, ky + 2], [kx + v, ky], [kx + v, ky + 1], [kx + v, ky + 2], [kx - v, ky + 2]];
    else if (art === 'hacke') kopf = [[kx, ky], [kx, ky + 1], [kx, ky + 2], [kx + v, ky + 1], [kx + v, ky + 2], [kx - v, ky + 2]];
    else if (art === 'saege') {
      stiel = [[hx + v, hy]];
      kopf = [];                                                  // Sägeblatt liegt waagerecht vor der Figur, Zähne unten
      for (let i = 2; i <= 7; i++) { kopf.push([hx + i * v, hy], [hx + i * v, hy + 1]); if (i % 2) kopf.push([hx + i * v, hy + 2]); }
    } else kopf = [[kx, ky - 2], [kx, ky - 1], [kx, ky], [kx, ky + 1], [kx, ky + 2], [kx - v, ky - 3], [kx - v, ky + 3]];
  }
  teil(r, stiel, 'b');
  teil(r, kopf, 'I');
  setze(r, kopf[0][0], kopf[0][1], 'i');
}

/* ------------------------------------------------------------------ Waffen */

const SCHILD = {
  rot: ['kkkkkk', 'kaaaak', 'kMmmmk', 'kMiimk', 'kMiimk', 'kMmmmk', 'kaaaak', 'kkkkkk'],        // Legionär, Vorderseite
  rotInnen: ['kkkkkk', 'kBbbbk', 'kBbbbk', 'kBzzbk', 'kBbbbk', 'kBbbbk', 'kBbbbk', 'kkkkkk'],
  holz: ['.kkkk.', 'kbeebk', 'kbiibk', 'kbIIbk', 'kBbbbk', '.kkkk.'],                           // Wache
  holzInnen: ['.kkkk.', 'kBbbbk', 'kBzzbk', 'kBbbbk', 'kBBBBk', '.kkkk.'],
  blau: ['.kkkk.', 'kuqquk', 'kuiiuk', 'kUIIUk', 'kUqqUk', '.kkkk.'],                           // Krieger der Gegner
  /* großer Langschild des Legionärs (scutum): 10 hoch, Buckel in der Mitte */
  scutum: ['kkkkkk', 'kmmmmk', 'kmaamk', 'kmmmmk', 'kMaaMk', 'kMaaMk', 'kmmmmk', 'kmaamk', 'kMMMMk', 'kkkkkk'],
  scutumInnen: ['kkkkkk', 'kBbbbk', 'kBbbbk', 'kBbbbk', 'kBzzbk', 'kBbbbk', 'kBbbbk', 'kBbbbk', 'kBBBBk', 'kkkkkk']
};

/** Kurzschwert: senkrecht, Griff oben auf Höhe der Hand. */
function schwert(r, x, y, hinter) {
  setze(r, x, y + 11, 'A', hinter);
  for (let yy = y + 12; yy <= y + 15; yy++) setze(r, x, yy, yy === y + 15 ? 'I' : 'i', hinter);
}

/** Hammer der Rammbock-Mannschaft: Stiel mit Eisenkopf. */
function hammer(r, x, y, geht, hinter) {
  const unten = geht ? 15 : 16;
  for (let yy = y + 2; yy <= unten; yy++) setze(r, x, yy, 'b', hinter);
  for (const [dx, dy] of [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) setze(r, x + dx, y + dy, dy ? 'E' : 'I', hinter);
}

/** Umhang des Reiters: fällt hinter den Schultern herab (je nach Blickrichtung). */
function umhang(r, richtung, y) {
  if (richtung === 0) { for (let yy = y + 9; yy <= y + 14; yy++) { setze(r, 0, yy, 'M'); setze(r, 11, yy, 'M'); } }
  else if (richtung === 3) { for (let yy = y + 9; yy <= y + 15; yy++) for (let x = 1; x <= 10; x++) setze(r, x, yy, x === 1 || x === 10 ? 'k' : x < 4 ? 'M' : 'm'); }
  else {
    const hx = richtung === 2 ? 1 : 10, aussen = richtung === 2 ? 0 : 11;
    for (let yy = y + 9; yy <= y + 15; yy++) { setze(r, hx, yy, 'm'); setze(r, aussen, yy, yy === y + 15 ? 'k' : 'M'); }
  }
}

/** Lederschurz der Belagerungsmannschaft: vorn über der Tunika, von der Seite ein Streifen vorn. */
function schurz(r, richtung, y) {
  if (richtung === 0) karte(r, ['k8888k', 'k8bb8k', '.k88k.'], 3, y + 12, null);
  else if (richtung === 1) karte(r, ['k8', 'kb', 'k8'], 2, y + 12, null);
  else if (richtung === 2) karte(r, ['8k', 'bk', '8k'], 8, y + 12, null);
}

/** Speer: senkrecht, Spitze über dem Kopf. geht = wird beim Gehen leicht angehoben. */
function speer(r, x, y, geht, hinter) {
  const unten = geht ? 15 : 16;
  for (let yy = y - 3; yy <= unten; yy++) setze(r, x, yy, yy < y ? 'i' : 'b', hinter);
  setze(r, x - 1, y - 1, 'I', hinter); setze(r, x + 1, y - 1, 'I', hinter);
}

/** Bogen: Bauch zeigt nach außen (vor = +1 rechts im Bild), Sehne innen. */
function bogen(r, x, y, vor) {
  for (const [dx, dy] of [[0, 3], [1, 4], [1, 5], [2, 6], [2, 7], [2, 8], [2, 9], [2, 10], [1, 11], [1, 12], [0, 13]]) setze(r, x + dx * vor, y + dy, dy === 3 || dy === 13 ? 'B' : 'b');
  for (let dy = 4; dy <= 12; dy++) setze(r, x, y + dy, 'q');
}

/** Waffen und Schild je nach Blickrichtung (0 unten, 1 links, 2 rechts, 3 oben). Schild am linken Arm, Speer rechts. */
function ausruestung(r, typ, richtung, y, geht) {
  if (typ === 'bogenschuetze' || typ === 'schuetze') {
    if (richtung === 0) { bogen(r, 11, y, 1); for (const [x, yy] of [[8, 9], [7, 10], [6, 11], [5, 12]]) setze(r, x, y + yy, 'b'); }
    else if (richtung === 3) { bogen(r, 0, y, -1); karte(r, ['.qm.', 'k88k', 'k8bk', 'kbbk', '.kk.'], 4, y + 8, null); }
    else {
      const vor = richtung === 2 ? 1 : -1, v = richtung === 2 ? 11 : 0, h = richtung === 2 ? 1 : 10;
      bogen(r, v, y, vor);
      teil(r, [[h, y + 8], [h, y + 9], [h, y + 10], [h, y + 11], [h, y + 12]], '8', true);
      setze(r, h, y + 7, 'q', true); setze(r, h - vor, y + 7, 'm', true);
    }
    return;
  }
  if (typ === 'legionaer') {
    /* hoher Busch über dem Helm, großer Langschild, Kurzschwert */
    for (let x = 4; x <= 7; x++) setze(r, x, y - 1, x === 4 ? 'M' : 'm');
    const sy = y + 7;
    if (richtung === 0) { schwert(r, 1, y); karte(r, SCHILD.scutum, 6, sy, null); }
    else if (richtung === 3) { schwert(r, 10, y); karte(r, SCHILD.scutumInnen, 0, sy, null); }
    else if (richtung === 1) { schwert(r, 0, y, true); karte(r, SCHILD.scutum, 2, sy, null); }
    else { karte(r, SCHILD.scutumInnen, 4, sy, null, true); schwert(r, 11, y); }
    return;
  }
  if (typ === 'reiter') {
    umhang(r, richtung, y);
    speer(r, richtung === 1 ? 0 : 11, y, geht, richtung === 1);
    return;
  }
  if (typ === 'rammbock' || typ === 'katapult') {
    schurz(r, richtung, y);
    if (typ === 'rammbock') hammer(r, richtung === 1 || richtung === 0 ? 0 : 11, y + 3, geht, richtung === 1);
    return;
  }
  const legio = typ === 'speertraeger';
  const vorn = legio ? SCHILD.rot : typ === 'krieger' ? SCHILD.blau : SCHILD.holz, innen = legio ? SCHILD.rotInnen : SCHILD.holzInnen;
  const sy = y + (legio ? 8 : 9);
  if (richtung === 0) { speer(r, 0, y, geht); karte(r, vorn, 7, sy, null); }
  else if (richtung === 3) { speer(r, 11, y, geht); karte(r, innen, -1, sy, null); }
  else if (richtung === 1) { speer(r, 0, y, geht, true); karte(r, vorn, 3, sy, null); }
  else { karte(r, innen, 5, sy, null, true); speer(r, 11, y, geht); setze(r, 10, y + 11, 'f'); }
}

/* ------------------------------------------------------------------ Zusammenbau */

/** Baut das Raster einer Figur.
    bau = { typ: 'volk' | 'wache' | 'bogenschuetze' | 'speertraeger' | 'legionaer' | 'reiter' | 'rammbock' | 'katapult'
                 | 'krieger' | 'schuetze', aussehen 0…7, richtung 0…3,
            pose: 'steht' | 'geht' | 'arbeitet' | 'plaudert', bild: Nummer des Bewegungsbilds,
            last: Waren-ID oder null, buendel: true/false, werkzeug: 'hammer' | 'hacke' | 'axt' | 'spitzhacke' | 'saege',
            gesenkt: true/false, augenZu: true/false } */
function baue(bau) {
  const r = neuesRaster();
  const soldat = bau.typ !== 'volk' ? bau.typ : null;
  const look = AUSSEHEN[bau.aussehen];
  const f = farbenFuer(bau.aussehen, soldat, bau.augenZu ? 'zu' : bau.gesenkt ? 'gesenkt' : 'offen');
  const ansicht = bau.richtung === 0 ? 'vorn' : bau.richtung === 3 ? 'hinten' : 'seite';
  const seite = ansicht === 'seite';
  const gewand = soldat ? 'tunika' : look.gewand;
  const tragend = !soldat && (bau.last || bau.buendel);
  const l = !soldat && bau.last ? trageArt(bau.last) : null;

  /* Bewegungsbild: tief = Körper sinkt 1 Pixel ein, beine/arme = welche Karte */
  let tief = 0, nick = 0, beine = 'steh', arme = 'ruhe', hebt = null;
  if (bau.pose === 'geht') {
    if (bau.bild % 2) tief = 1;
    else if (bau.bild === 0) { beine = 'a'; arme = seite ? 'vor' : 'rechts'; }
    else { beine = 'b'; arme = seite ? 'rueck' : 'links'; }
  } else if (bau.pose === 'arbeitet') {
    arme = 'ohne'; hebt = bau.bild ? 'unten' : 'oben'; tief = bau.bild ? 1 : 0;
  } else if (bau.pose === 'plaudert') {
    if (bau.bild === 1) nick = 1;
    else if (bau.bild >= 2) { arme = 'ohne'; hebt = bau.bild === 2 ? 'mitte' : 'seitlich'; }
  } else if (bau.bild) tief = 1;
  if (tragend && (!l || l.art !== 'korb')) arme = 'halt';
  if (soldat) arme = 'ruhe';

  /* Beine */
  const b = BEINE[gewand][seite ? 'seite' : 'vorn'];
  if (gewand === 'kleid') karte(r, tief ? b.tief : b[beine], 0, 15, f);
  else karte(r, b[beine], 0, 14, f);

  /* Körper */
  const y = tief;
  if (bau.typ === 'speertraeger' || bau.typ === 'legionaer') karte(r, RUMPF_LEGIO[seite ? 'seite' : 'vorn'], 0, y + 9, f);
  else {
    karte(r, (seite ? RUMPF_SEITE : RUMPF)[arme], 0, y + 9, f);
    if (gewand === 'kleid') karte(r, [ROCK], 0, y + 14, f);
  }

  /* Kopf (gesenkt oder nickend: 1 Pixel tiefer) */
  const ky = y + (bau.gesenkt || nick ? 1 : 0);
  const kopfArt = soldat ? SOLDAT[soldat].kopf : look.kopf;
  karte(r, KOPF[kopfArt][ansicht], 0, ky, f);
  kopfZusatz(r, kopfArt, ansicht, ky, f);

  /* Dinge in den Händen. Alles ist für „schaut nach rechts“ gezeichnet und wird für links gespiegelt.
     Von hinten liegt der gehobene Arm auf der anderen Bildseite. */
  const vor = ansicht === 'hinten' ? -1 : 1;
  if (!soldat) {
    if (l) last(r, l, ansicht, y);
    if (bau.buendel) buendel(r, ansicht, y);
    if (hebt && !tragend) {
      if (ansicht === 'hinten') spiegle(r);       // Arm-Karte „ohne“ lässt die rechte Seite frei
      const hand = armHoch(r, ansicht, y, vor, hebt === 'seitlich' ? 'unten' : hebt);
      if (bau.pose === 'arbeitet') werkzeug(r, bau.werkzeug || 'hammer', hand, vor, hebt);
    }
  }
  if (bau.richtung === 1) spiegle(r);
  if (soldat) ausruestung(r, soldat, bau.richtung, y, bau.pose === 'geht');
  return r;
}

/** Das Raster einer Figur als Textzeilen (für Tests und die Prüfseite). */
export function figurRaster(bau) {
  const r = baue({ typ: 'volk', aussehen: 0, richtung: 0, pose: 'steht', bild: 0, ...bau });
  const zeilen = [];
  for (let y = 0; y < RH; y++) zeilen.push(r.slice(y * RB, y * RB + RB).join(''));
  return { zeilen, ursprungX: UX, ursprungY: UY };
}

/* ------------------------------------------------------------------ Welches Bild ist gerade dran? */

const WERKZEUG_NACH_TYP = {
  weizenfeld: 'hacke', weinberg: 'hacke', olivenhain: 'hacke', lehmgrube: 'hacke',
  holzfaeller: 'axt', bogner: 'axt', saegewerk: 'saege',
  steinbruch: 'spitzhacke', mine: 'spitzhacke', steinmetz: 'hammer', schmied: 'hammer'
};
const typMerker = new WeakMap();   // z → { rev, typen: Map(Gebäude-ID → Typ) }

function werkzeugFuer(e, z) {
  if (e.arbeit == null || !z || !z.gebaeude) return 'hammer';
  let m = typMerker.get(z);
  if (!m || m.rev !== z.rev) {
    m = { rev: z.rev, typen: new Map() };
    for (const g of z.gebaeude) m.typen.set(g.id, g.typ);
    typMerker.set(z, m);
  }
  return WERKZEUG_NACH_TYP[m.typen.get(e.arbeit)] || 'hammer';
}

const GEHT = { geht: 1, traegt: 1, 'zieht-weg': 1 };

/** Wählt aus Einwohner und Zeit das Bild: gibt den Bauplan für baue() zurück, oder null (nichts zeichnen).
    ziel = Objekt, das wiederverwendet wird (spart beim Zeichnen das Anlegen neuer Objekte). */
export function figurBau(e, t, z, ziel) {
  if (e.aktion === 'schlaeft') return null;
  const nr = e.id || 0;
  const versatz = (nr * 0.618) % 1;                   // jede Figur hat ihren eigenen Takt
  const typ = e.rolle === 'soldat' ? (SOLDAT[e.einheit] ? e.einheit : 'wache') : 'volk';
  const volk = typ === 'volk';
  const zieht = volk && e.aktion === 'zieht-weg';
  const traurig = volk && (zieht || !!(z && z.zufriedenheit && z.zufriedenheit.wert < 30));
  const bau = ziel || {};
  bau.typ = typ;
  bau.aussehen = ((e.aussehen | 0) % AUSSEHEN_ZAHL + AUSSEHEN_ZAHL) % AUSSEHEN_ZAHL;
  bau.richtung = e.richtung >= 0 && e.richtung <= 3 ? e.richtung | 0 : 0;
  bau.pose = 'steht'; bau.bild = 0;
  bau.last = volk && !zieht && e.traegt ? e.traegt : null;
  bau.buendel = zieht; bau.werkzeug = null; bau.gesenkt = traurig; bau.augenZu = false;
  if (GEHT[e.aktion]) {
    bau.pose = 'geht';
    bau.bild = Math.floor(t * (traurig ? 4 : 6) + versatz * 4) % 4;       // 3 Schritte je Sekunde, bedrückt 2
  } else if (volk && e.aktion === 'arbeitet' && !bau.last) {
    bau.pose = 'arbeitet';
    bau.werkzeug = werkzeugFuer(e, z);
    bau.bild = (t * 0.9 + versatz) % 1 < 0.6 ? 0 : 1;                     // ausholen, zuschlagen
  } else if (volk && e.aktion === 'plaudert' && !bau.last) {
    bau.pose = 'plaudert';
    const u = (t / 3.4 + versatz) % 1;                                    // steht, nickt, steht, nickt, hebt die Hand
    bau.bild = u < 0.4 ? 0 : u < 0.46 ? 1 : u < 0.56 ? 0 : u < 0.62 ? 1 : u < 0.72 ? 0 : (Math.floor(t * 3) % 2 ? 2 : 3);
  } else {
    bau.bild = Math.sin(t * (volk ? 1.3 : 1.6) + versatz * 6.283) > (volk ? 0.7 : 0.6) ? 1 : 0;   // atmet
    bau.augenZu = (t + versatz * 3.7) % 3.7 < 0.14;                       // blinzelt
  }
  return bau;
}

/* Jedes Bild bekommt eine Kennzahl aus allem, was sein Aussehen bestimmt. */
const TYP_NR = { volk: 0, wache: 1, bogenschuetze: 2, speertraeger: 3, krieger: 4, schuetze: 5, legionaer: 6, reiter: 7, rammbock: 8, katapult: 9 };
const POSE_NR = { steht: 0, geht: 1, arbeitet: 2, plaudert: 3 };
const WERKZEUG_NR = { hammer: 1, hacke: 2, axt: 3, spitzhacke: 4, saege: 5 };
const LAST_NR = {};
Object.keys(LAST).forEach((ware, i) => { LAST_NR[ware] = i + 2; });       // 0 = keine Last, 1 = Kiste (alles Unbekannte)

function kennzahl(b) {
  const last = b.last ? (LAST_NR[b.last] || 1) : 0;
  const zusatz = (b.buendel ? 1 : 0) + (b.gesenkt ? 2 : 0) + (b.augenZu ? 4 : 0);
  return ((((((TYP_NR[b.typ] | 0) * 8 + b.aussehen) * 4 + b.richtung) * 4 + (POSE_NR[b.pose] | 0)) * 4 + (b.bild & 3)) * 8 + zusatz) * 64 * 8 +
    last * 8 + (WERKZEUG_NR[b.werkzeug] | 0);
}

/* ------------------------------------------------------------------ Sammel-Leinwände */

/* Jedes Bild liegt in einem Fach (28 × 30 Pixel) einer Sammel-Leinwand. Ist eine Leinwand voll, kommt die nächste dazu. */
const SPALTEN = 36, REIHEN = 34, JE_BLATT = SPALTEN * REIHEN, BLAETTER_MAX = 6;
const blaetter = [];          // [{ leinwand, c }]
const faecher = new Map();    // Kennzahl → Nummer des Fachs
let naechstes = 0;

/* Bodenschatten: flache Ellipse aus drei Rechtecken, etwas nach links unten versetzt (Licht von oben rechts). */
const SCHATTEN = [[1, 15, 9], [-1, 16, 12], [0, 17, 9]];

function fach(b) {
  const k = kennzahl(b);
  let nr = faecher.get(k);
  if (nr !== undefined) return nr;
  if (naechstes >= JE_BLATT * BLAETTER_MAX) { faecher.clear(); naechstes = 0; }   // alles voll: von vorn (kommt praktisch nicht vor)
  nr = naechstes++;
  const blatt = Math.floor(nr / JE_BLATT), ort = nr % JE_BLATT;
  if (!blaetter[blatt]) blaetter[blatt] = leinwand(SPALTEN * RB, REIHEN * RH);
  const c = blaetter[blatt].c;
  const x0 = (ort % SPALTEN) * RB, y0 = Math.floor(ort / SPALTEN) * RH;
  c.clearRect(x0, y0, RB, RH);
  c.fillStyle = 'rgba(40,24,48,0.3)';
  for (const [x, y, breite] of SCHATTEN) c.fillRect(x0 + UX + x, y0 + UY + y, breite, 1);
  const r = baue(b);
  for (let y = 0; y < RH; y++) for (let x = 0; x < RB; x++) {
    const zch = r[y * RB + x];
    if (zch === '.') continue;
    c.fillStyle = PAL[zch] || '#f0f';
    c.fillRect(x0 + x, y0 + y, 1, 1);
  }
  faecher.set(k, nr);
  return nr;
}

function maleFach(c, nr, x, y) {
  const ort = nr % JE_BLATT;
  c.drawImage(blaetter[Math.floor(nr / JE_BLATT)].leinwand, (ort % SPALTEN) * RB, Math.floor(ort / SPALTEN) * RH, RB, RH, x - UX - 6, y - UY - FIGUR_HOEHE, RB, RH);
}

const arbeitsBau = {};   // wird bei jedem Aufruf neu gefüllt
let pauseZeit = null;    // Zeitpunkt, an dem die Pause begann

/** Zeichnet einen Einwohner oder Soldaten. x, y = Fußpunkt in Weltpixeln (schon geglättet), t = Sekunden. */
export function zeichneFigur(c, e, x, y, t, z) {
  /* In der Pause bleiben die Figuren mitten im Schritt stehen, statt auf der Stelle zu treten. */
  if (ui.pause) { if (pauseZeit === null) pauseZeit = t; t = pauseZeit; } else pauseZeit = null;
  const bau = figurBau(e, t, z, arbeitsBau);
  if (bau) maleFach(c, fach(bau), x, y);
}

const GRUNDBAU = { typ: 'volk', aussehen: 0, richtung: 0, pose: 'steht', bild: 0, last: null, buendel: false, werkzeug: null, gesenkt: false, augenZu: false };

/** Zeichnet eine Figur nach Bauplan (für die Prüfseite, ohne Einwohner-Objekt). */
export function zeichneFigurBau(c, bau, x, y) {
  maleFach(c, fach({ ...GRUNDBAU, ...bau }), x, y);
}

/** Wie viele verschiedene Bilder bisher gemalt wurden (für die Prüfseite). */
export function figurBilderZahl() { return faecher.size; }

export const AUSSEHEN_NAMEN = AUSSEHEN.map(a => a.name);
