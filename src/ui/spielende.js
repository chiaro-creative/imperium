/* Siegbild (KONZEPT 13.9): Sind alle 20 Völker gleichzeitig tributpflichtig, meldet welt/welt.js einmal 'welt-geeint'.
   Dann zeigt dieses Modul einen kleinen Pixel-Triumphzug (eigene Leinwand, Figuren aus grafik/figuren.js),
   die Überschrift, ein paar Zahlen des Spielstands und „Weiterspielen“. Einmal der Ton „sieg“.
   Läuft gerade der Kampf (ui/kampfschirm.js), wartet das Siegbild, bis er zu ist.
   Dasselbe Bild mit anderen Worten kommt einmal je Spielstand, wenn der Triumphbogen steht ('triumphbogen-fertig'): Er ist
   das Ziel im Dorf, und bisher folgte darauf nichts. Es wartet, bis der Spieler nichts anderes offen hat.
   Prüfen: ?pruef&szene=voll&sieg · ?pruef&szene=voll&bogen */

import { bus } from '../kern/bus.js';
import { spiel } from '../kern/aktuell.js';
import { PAL } from '../grafik/palette.js';
import { zeichneFigurBau } from '../grafik/figuren.js';
import { text } from '../texte.js';
import { spielStand } from '../welt/handel.js';
import { el, knopf } from './dom.js';
import { kampfschirmOffen } from './kampfschirm.js';
import { tutorialLaeuft } from './tutorial.js';
import { abwesenheitHaeltAn } from './abwesenheit.js';
import { introLaeuft } from '../intro/intro.js';
import { weltInfo } from '../welt/welt.js';
import { SPIELER } from '../daten/voelker.js';
import { spiele } from '../ton/ton.js';
import { ui, setzeUi } from './uizustand.js';
import { chronikVonVorn } from './fenster-chronik.js';
import { schliesseWeltschirm, weltschirmOffen } from './weltschirm.js';

const BB = 200, BH = 112;           // Bild in Pixeln (wird ganzzahlig vergrößert)
const STRASSE_Y = 78;               // Fußlinie des Zugs

let schirm = null, leinwand = null, ctx = null, laeuft = false, wartet = false, start = 0;

export function starteSpielende(uiEl) {
  const hud = uiEl.querySelector('.hud') || uiEl;
  schirm = el('div', 'sieg-schirm');
  schirm.hidden = true;
  schirm.setAttribute('role', 'dialog');
  schirm.setAttribute('aria-modal', 'true');
  hud.appendChild(schirm);
  bus.an('welt-geeint', () => zeigeSiegbild());
  bus.an('triumphbogen-fertig', warteAufBogen);
  bus.an('spiel-geladen', warteAufBogen);
  const param = new URLSearchParams(location.search);
  if (param.has('pruef') && param.has('sieg')) setTimeout(() => zeigeSiegbild(), 500);
  if (param.has('pruef') && param.has('bogen')) setTimeout(() => zeigeSiegbild('bogen'), 500);
  else if (!param.has('pruef')) warteAufBogen();
  window.addEventListener('resize', () => { if (laeuft) passeAn(); });
}

export function siegbildOffen() { return laeuft; }

/** Steht das Fenster zum fertigen Triumphbogen noch aus? Einmal je Spielstand (z.statistik.bau.bogenGezeigt); dorf/bauen.js
    merkt sich in z.statistik.bau.triumphbogen, wann er fertig wurde. */
export function bogenFaellig(z) { return !!z?.statistik?.bau?.triumphbogen && !z.statistik.bau.bogenGezeigt; }

const nichtsOffen = () => !laeuft && !ui.menue && ui.auswahl == null && (ui.modus || 'normal') === 'normal'
  && !weltschirmOffen() && !kampfschirmOffen() && !tutorialLaeuft() && !introLaeuft() && !abwesenheitHaeltAn();

let bogenUhr = null;
function warteAufBogen() {
  if (bogenUhr || !bogenFaellig(spiel.z)) return;
  bogenUhr = setInterval(() => {
    if (!bogenFaellig(spiel.z)) { clearInterval(bogenUhr); bogenUhr = null; return; }
    if (!nichtsOffen()) return;
    clearInterval(bogenUhr); bogenUhr = null;
    spiel.z.statistik.bau.bogenGezeigt = 1;
    zeigeSiegbild('bogen');
  }, 1000);
}

/** Was nach dem Triumphbogen noch zu tun ist, in einem Satz. zahl von von Völkern zahlen Tribut. */
export function bogenHinweis(geeint, zahl, von) {
  return geeint || zahl >= von ? text('sieg.hinweis') : text('bogen.hinweis', { zahl, von });
}

/** Zeigt das Siegbild (wartet, solange der Kampfschirm offen ist). art: 'geeint' oder 'bogen' (der Triumphbogen steht). */
export function zeigeSiegbild(art = 'geeint') {
  if (!schirm || laeuft) return;
  if (kampfschirmOffen()) {
    if (!wartet) { wartet = true; const pruefe = () => { if (kampfschirmOffen()) setTimeout(pruefe, 500); else { wartet = false; zeigeSiegbild(art); } }; setTimeout(pruefe, 500); }
    return;
  }
  const z = spiel.z;
  if (!z) return;
  const s = spielStand(z), bogen = art === 'bogen';
  schirm.textContent = '';
  const karte = el('div', 'sieg-karte');
  leinwand = el('canvas', 'sieg-bild');
  leinwand.width = BB; leinwand.height = BH;
  ctx = leinwand.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const seite = el('div', 'sieg-seite');
  seite.append(el('h2', 'sieg-titel', text(bogen ? 'bogen.titel' : 'sieg.titel')), el('p', 'sieg-satz', text(bogen ? 'bogen.satz' : 'sieg.satz')));
  const zahlen = el('dl', 'sieg-zahlen');
  for (const [name, wert] of [[s.tage === 1 ? 'sieg.tag' : 'sieg.tage', s.tage], [s.kaempfe === 1 ? 'sieg.kampf' : 'sieg.kaempfe', s.kaempfe],['sieg.einwohner', s.einwohner], ['sieg.forum', s.forum],
    ...(bogen ? [] : [['sieg.bogen', text(s.bogen ? 'sieg.bogen-ja' : 'sieg.bogen-nein')]])]) {
    const z2 = el('div', 'sieg-zahl');
    z2.append(el('dd', '', String(wert)), el('dt', '', text(name)));
    zahlen.appendChild(z2);
  }
  let hinweis = text('sieg.hinweis');
  if (bogen) { const voelker = weltInfo(z).voelker; hinweis = bogenHinweis(!!s.geeint, voelker.filter(v => v.haltung === 'tribut' || v.herr === SPIELER.id).length, voelker.length); }
  const weiter = knopf('knopf-haupt sieg-weiter', text('sieg.weiter'), null, schliesse);
  const chronik = knopf('sieg-chronik', text('chronik.lesen'), 'auftraege', () => { schliesse(); schliesseWeltschirm(); chronikVonVorn(); setzeUi({ menue: 'chronik' }); });
  seite.append(zahlen, el('p', 'sieg-hinweis', hinweis), weiter, chronik);
  karte.append(leinwand, seite);
  schirm.appendChild(karte);
  schirm.hidden = false;
  laeuft = true;
  start = performance.now();
  passeAn();
  spiele('sieg');
  requestAnimationFrame(male);
}

function schliesse() {
  laeuft = false;
  if (schirm) { schirm.hidden = true; schirm.textContent = ''; }
}

/* Größe: ganzzahlig vergrößert, so groß es neben (Querformat) der Textspalte passt */
function passeAn() {
  if (!leinwand) return;
  const b = schirm.clientWidth || window.innerWidth, h = schirm.clientHeight || window.innerHeight;
  const platzB = b * 0.62 - 24, platzH = h - 48;
  const f = Math.max(1, Math.floor(Math.min(platzB / BB, platzH / BH)));
  leinwand.style.width = BB * f + 'px';
  leinwand.style.height = BH * f + 'px';
}

/* ------------------------------------------------------------------ Das Bild */

function r(x, y, b, h, f) { ctx.fillStyle = PAL[f] || f; ctx.fillRect(x, y, b, h); }

/* Hintergrund: Himmel, ferne Stadtmauer mit Dächern, Wiese, Straße aus Steinplatten */
function grund() {
  r(0, 0, BB, BH, 'l');
  /* ein paar Wolken als flache Pixelbänder */
  for (const [x, y, b] of [[18, 8, 22], [24, 6, 10], [120, 12, 26], [128, 10, 12], [168, 5, 18]]) r(x, y, b, 2, 'W');
  /* Stadt */
  r(0, 38, BB, 14, 'p'); r(0, 50, BB, 2, 'P');
  for (let x = 0; x < BB; x += 6) r(x, 36, 3, 2, 'p');
  for (const [x, b, h] of [[10, 18, 10], [40, 14, 14], [70, 22, 8], [104, 16, 12], [140, 20, 9], [172, 18, 13]]) {
    r(x, 38 - h, b, h, 'q'); r(x, 38 - h, 2, h, 's');
    r(x - 1, 37 - h, b + 2, 2, 'r'); r(x - 1, 37 - h, b + 2, 1, 'R');
    for (let fx = x + 4; fx < x + b - 2; fx += 5) r(fx, 41 - h, 2, 3, 'x');
  }
  /* Wiese und Straße */
  r(0, 52, BB, 18, 'g'); r(0, 52, BB, 1, 'G');
  r(0, 70, BB, 14, 's'); r(0, 70, BB, 1, 'q'); r(0, 83, BB, 1, 'S');
  for (let x = 0; x < BB; x += 8) { r(x, 74, 1, 3, 'S'); r(x + 4, 79, 1, 3, 'S'); }
  r(0, 84, BB, BH - 84, 'g'); r(0, 84, BB, 1, 'G');
  for (let x = 3; x < BB; x += 11) { r(x, 96 + (x % 3) * 4, 2, 1, 'h'); r(x + 5, 90 + (x % 4) * 3, 1, 1, 'G'); }
}

/* Triumphbogen am rechten Rand, durch den der Zug zieht */
function bogen(vorne) {
  const x = 150, y = 30, b = 34, h = 52;
  if (!vorne) {
    r(x, y, b, h - 4, 'q'); r(x, y, 3, h - 4, 's');
    r(x - 2, y - 4, b + 4, 5, 'q'); r(x - 2, y - 4, b + 4, 1, 'W'); r(x - 2, y, b + 4, 1, 's');
    r(x + 10, y + 16, 14, h - 20, 'x');                // Durchgang (dunkel)
    r(x + 11, y + 14, 12, 2, 'x'); r(x + 12, y + 13, 10, 1, 'x');
    r(x + 4, y + 4, b - 8, 6, 'a'); r(x + 4, y + 4, b - 8, 1, 'w'); r(x + 4, y + 9, b - 8, 1, 'A');   // goldene Inschrift
    for (let ix = x + 7; ix < x + b - 7; ix += 3) r(ix, y + 6, 2, 2, 'A');
    r(x + 15, y - 9, 4, 5, 'S'); r(x + 13, y - 10, 8, 2, 's');                                      // Quadriga als Umriss
  } else {
    /* die vordere Säule verdeckt den Zug ein Stück */
    r(x + 24, y + 16, 10, h - 20, 'q'); r(x + 24, y + 16, 1, h - 20, 's'); r(x + 33, y + 16, 1, h - 20, 'S');
  }
}

/* Feldzeichen: Stange mit rotem Tuch und goldenem Adler */
function banner(x, y, t, i) {
  r(x, y - 34, 1, 26, 'B');
  const w = Math.floor(t * 3 + i) % 2;
  r(x - 4, y - 31, 9, 8 + w, 'm'); r(x - 4, y - 31, 9, 1, 'a'); r(x - 4, y - 24 + w, 9, 1, 'M');
  r(x - 1, y - 28, 3, 2, 'a');
  r(x - 1, y - 37, 3, 3, 'a'); r(x - 3, y - 36, 2, 1, 'a'); r(x + 2, y - 36, 2, 1, 'a');
}

const ZUG = ['banner', 'wache', 'wache', 'speertraeger', 'speertraeger', 'banner', 'bogenschuetze', 'wache', 'speertraeger', 'wache', 'banner', 'speertraeger'];

function male(jetzt) {
  if (!laeuft || !ctx) return;
  const t = (jetzt - start) / 1000;
  ctx.clearRect(0, 0, BB, BH);
  grund();
  bogen(false);
  /* Zuschauer hinter der Straße: jubeln (Hand hoch) */
  for (let i = 0; i < 16; i++) {
    const x = 6 + i * 12 + (i % 2) * 3, jubel = Math.floor(t * 3 + i * 0.7) % 2;
    if (x > 146 && x < 186) continue;
    zeichneFigurBau(ctx, { typ: 'volk', aussehen: i % 8, richtung: 0, pose: 'plaudert', bild: jubel ? 2 : 3 }, x, 63);
  }
  /* Blütenblätter fallen */
  for (let i = 0; i < 14; i++) {
    const x = (i * 37 + t * 6 * (1 + (i % 3) * 0.3)) % BB, y = (i * 23 + t * 14) % 70 + 20;
    r(Math.floor(x), Math.floor(y), 1, 1, i % 3 ? 'm' : 'W');
  }
  /* der Zug: läuft nach rechts durch den Bogen und kommt links wieder herein */
  const schritt = t * 14, laenge = ZUG.length * 14 + 40;
  for (let i = 0; i < ZUG.length; i++) {
    const x = Math.floor(((i * 14 + schritt) % laenge) - 30);
    if (x < -14 || x > BB + 10) continue;
    const art = ZUG[i] === 'banner' ? 'wache' : ZUG[i];
    zeichneFigurBau(ctx, { typ: art, aussehen: i % 8, richtung: 2, pose: 'geht', bild: Math.floor(t * 6 + i) % 4 }, x, STRASSE_Y + 2);
    if (ZUG[i] === 'banner') banner(x + 3, STRASSE_Y + 2, t, i);
  }
  bogen(true);
  /* Zuschauer vor der Straße (Rücken zum Betrachter wäre schöner – sie drehen sich zum Zug) */
  for (let i = 0; i < 9; i++) {
    const x = 14 + i * 21, jubel = Math.floor(t * 3 + i * 1.3) % 2;
    zeichneFigurBau(ctx, { typ: 'volk', aussehen: (i + 3) % 8, richtung: 3, pose: 'plaudert', bild: jubel ? 2 : 3 }, x, 104);
  }
  requestAnimationFrame(male);
}
