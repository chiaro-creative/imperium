/* Sprite-Verzeichnis für Gebäude. Jede Grafik-Gruppe meldet ihre Gebäude hier an.
   Jedes Bild wird einmal gezeichnet und dann gemerkt (je Typ, Stufe, Variante, Größe).
   Für nicht angemeldete Typen gibt es einen Platzhalter – das Spiel läuft also immer. */

import { KACHEL } from '../../kern/konstanten.js';
import { GEBAEUDE } from '../../daten/gebaeude.js';
import { festerZufall } from '../../kern/zufall.js';
import { leinwand, px, rahmen, spr } from '../pixel.js';

const arten = new Map();
const merker = new Map();

/** Meldet die Grafik eines Gebäudetyps an.
    art = {
      hoehe:   Platz über der Grundfläche in Weltpixeln (Standard 64). Höher darf nicht gezeichnet werden.
      rand:    Platz links/rechts/unten neben der Grundfläche (Standard 8), z. B. für Dachüberstand.
      zeichne(c, info):  zeichnet das Gebäude. Ursprung (0,0) = linke obere Ecke der Grundfläche.
                         Die Grundfläche ist info.b*32 breit und info.t*32 tief; nach oben geht es bis -hoehe.
                         info = { typ, stufe, variante, b, t, breite, tiefe, def, zufall }
      variante(geb, z):  (freiwillig) Text für wechselnde Zustände, z. B. Wachstum, Nachbarn, Jahreszeit.
                         Jede Variante wird einmal gezeichnet. Wenige Varianten halten (unter ~40 je Typ).
      animation(c, geb, t, z): (freiwillig) wird jedes Bild direkt in die Welt gezeichnet (Rauch, Fahne, Mühlrad),
                         Ursprung wie oben. t = Sekunden. Sparsam bleiben, nur wenige Pixel.
      licht:   (freiwillig) [{ x, y, r }] Fenster/Feuer, die nachts leuchten; oder Funktion (geb, z) → Liste.
      eigeneStufen: (freiwillig) true = zeichne() malt die Ausbaustufen selbst (Haus, Lager, Taverne, Kaserne, Wachturm).
               Sonst bekommt ein ausgebautes Gebäude (def.stufen, info.stufe ≥ 2) hier die gemeinsame Kennzeichnung:
               vorn links ein Mast auf Steinsockel mit einem roten Wimpel je Ausbaustufe (stufenZeichen unten).
    } */
export function registriereGebaeude(typ, art) {
  arten.set(typ, art);
  for (const k of [...merker.keys()]) if (k.startsWith(typ + '|')) merker.delete(k);
}

export function spriteArt(typ) { return arten.get(typ) || null; }
export function istRegistriert(typ) { return arten.has(typ); }

/** Fertiges Bild holen: { bild, ox, oy } – zeichnen mit c.drawImage(bild, kachelX*32 - ox, kachelY*32 - oy).
    b, t nur angeben, wenn der Typ keine feste Größe hat (Baustelle); fuer = Typ, der auf der Baustelle entsteht (info.fuer). */
export function holeSprite(typ, stufe = 1, variante = '', b, t, fuer = '') {
  const def = GEBAEUDE[typ];
  b = b || def?.b || 1; t = t || def?.t || 1;
  const schluessel = typ + '|' + stufe + '|' + variante + '|' + b + 'x' + t + (fuer ? '|' + fuer : '');
  let s = merker.get(schluessel);
  if (s) return s;
  const art = arten.get(typ);
  const hoehe = art?.hoehe ?? 64, rand = art?.rand ?? 8;
  const { leinwand: bild, c } = leinwand(b * KACHEL + rand * 2, t * KACHEL + hoehe + rand);
  c.translate(rand, hoehe);
  const info = { typ, stufe, variante, b, t, breite: b * KACHEL, tiefe: t * KACHEL, def, fuer, zufall: festerZufall(hash(schluessel)) };
  try {
    if (art) art.zeichne(c, info); else platzhalter(c, info);
    if (stufe >= 2 && def?.stufen?.length && !art?.eigeneStufen) stufenZeichen(c, info);
  } catch (fehler) {
    console.error('Sprite-Fehler bei', schluessel, fehler);
    platzhalter(c, info);
  }
  s = { bild, ox: rand, oy: hoehe };
  merker.set(schluessel, s);
  return s;
}

/** Das passende Bild für ein Gebäude im Spiel (beachtet Baustelle und Variante). */
export function holeSpriteFuer(geb, z) {
  const def = GEBAEUDE[geb.typ];
  if (geb.status === 'bau' || geb.status === 'umzug') {
    const anteil = geb.status === 'bau' && def.bauzeit ? 1 - geb.rest / def.bauzeit : 0.5;
    const phase = Math.min(2, Math.floor(anteil * 3));
    return holeSprite('baustelle', 1, def.flach ? 'flach' : String(phase), def.b, def.t, geb.typ);
  }
  const art = arten.get(geb.typ);
  const variante = art?.variante ? String(art.variante(geb, z) ?? '') : '';
  return holeSprite(geb.typ, geb.stufe || 1, variante);
}

/** Alle gemerkten Bilder vergessen (nach Änderungen an der Grafik im laufenden Betrieb). */
export function vergissSprites() { merker.clear(); }

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h | 0;
}

/* Gemeinsame Kennzeichnung ausgebauter Betriebe: vorn links auf der Grundfläche ein Steinsockel, darauf ein Mast
   mit goldenem Knauf und je Ausbaustufe ein roter Wimpel (Stufe 2: einer, Stufe 3: zwei). Weht nach rechts wie
   alle Fahnen, Licht von oben rechts. Gleiche Grundfläche, nur Palettenfarben, ganze Pixel. */
const WIMPEL = [   // 16 breit, 10 hoch; Spitze rechts, goldener Saum am Mast und ein goldener Streifen
  'kkkkkkkkkkkk....', 'kammmmmmmmmmkk..', 'kammmmmmmmmmmmkk', 'kaaaaaaaaaaaaaak', 'kamMmmmmmmmmmkk.',
  'kaMMmmmmmmmkk...', 'kaMMMmmmmkk.....', 'kaMMMmmkk.......', 'kaMMkk..........', 'kkkk............'
];

export function stufenZeichen(c, info) {
  const n = Math.min(2, Math.max(1, (info.stufe | 0) - 1));          // so viele Wimpel
  const unten = info.tiefe, mx = 4;                                 // Mast: x = mx … mx + 1
  const fuss = unten - 6, spitze = fuss - (n === 1 ? 32 : 42);
  /* Sockel aus Quadern, in Stufe 3 eine Lage breiter */
  const sb = n === 1 ? 10 : 12;
  px(c, 0, fuss, sb, 6, 'k'); px(c, 1, fuss + 1, sb - 2, 4, 's'); px(c, 1, fuss + 1, sb - 2, 1, 'q'); px(c, 1, fuss + 1, 1, 4, 'S');
  px(c, 5, fuss + 2, 1, 3, 'S'); px(c, sb - 2, fuss + 2, 1, 3, 'q');
  /* Mast */
  px(c, mx - 1, spitze, 4, fuss - spitze, 'k'); px(c, mx, spitze + 1, 2, fuss - spitze - 1, 'b'); px(c, mx + 1, spitze + 1, 1, fuss - spitze - 1, 'e');
  px(c, mx - 2, spitze - 4, 6, 5, 'k'); px(c, mx - 1, spitze - 3, 4, 3, 'a'); px(c, mx + 1, spitze - 3, 1, 1, 'w'); px(c, mx - 1, spitze - 1, 4, 1, 'A');   // Knauf
  for (let i = 0; i < n; i++) spr(c, WIMPEL, mx + 2, spitze + 2 + i * 12);
}

const GRUPPENFARBE = {
  zentrum: 'm', wohnen: 'r', rohstoffe: 'G', handwerk: 'b', vergnuegen: 'u',
  militaer: 'M', verteidigung: 'S', deko: 'h'
};

function platzhalter(c, info) {
  const { breite, tiefe, def, typ } = info;
  if (typ === 'baustelle') {
    px(c, 0, 0, breite, tiefe, 'e');
    rahmen(c, 0, 0, breite, tiefe, 'k');
    for (let x = 4; x < breite - 2; x += 12) px(c, x, 2, 2, tiefe - 4, 'H');
    return;
  }
  const f = GRUPPENFARBE[def?.gruppe] || 's';
  if (def?.flach) {
    px(c, 0, 0, breite, tiefe, f);
    rahmen(c, 0, 0, breite, tiefe, 'k');
  } else {
    const h = Math.min(40, 10 + tiefe / 2);
    px(c, 1, -h, breite - 2, tiefe + h - 2, f);
    px(c, 1, -h, breite - 2, 6, 'q');
    rahmen(c, 1, -h, breite - 2, tiefe + h - 2, 'k');
  }
  c.fillStyle = '#fff';
  c.font = '8px sans-serif';
  c.textAlign = 'center';
  c.fillText((def?.name || typ).slice(0, Math.max(3, Math.floor(breite / 5))), breite / 2, tiefe / 2);
}
