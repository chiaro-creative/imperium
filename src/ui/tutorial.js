/* Einführung mit Decimus, dem Hauptmann der Wache (er hat in der Vorgeschichte die Fackeln zuerst gesehen).
   Wunsch nach dem ersten Spieltest: eine Person mit Dialogfenster sagt, was zu tun ist; man kommt nur weiter,
   indem man es tut; gebaut wird auf ein markiertes Feld; und Decimus erklärt, was nach innen und was nach außen
   gehört – denn im Winter kommen die Angreifer wieder.

   Aufbau: Die Schritte unten sind Daten. Was der Spieler gerade tun soll („Phase“), wird laufend aus dem Spielstand
   und dem Zustand der Bedienung abgeleitet – egal auf welchem Weg er dorthin kam, das Tutorial kann nicht hängen:
     lesen       Decimus spricht; Tippen irgendwo blättert weiter (die Zeit steht solange)
     knopf       „Tippe auf Bauen“ – nur dieser Knopf geht
     waehlen     im Laden: nur die Karte des gesuchten Gebäudes (und die Reiter) gehen
     platzieren  Geist auf das markierte Feld ziehen, Haken – woanders sagt Decimus, dass es nicht stimmt
     warten      die Bauleute arbeiten (Baubalken)
     antippen    ein bestimmtes Gebäude antippen
     aktion      ein bestimmter Knopf am gewählten Gebäude

   Gesperrt wird an zwei Stellen: Tipper auf die Bedienung fängt ein Lauscher vor allen anderen ab (nur erlaubte
   Ziele kommen durch), Handlungen auf der Welt fragen tutorialErlaubt() (tutorial-haken.js).
   Stand: z.statistik.bedienung.tutorial = Nummer des Schritts oder 'fertig' (wird mit gespeichert).
   Prüfen: ?pruef&tutorial (von vorn) oder &tutorial=3 (ab Schritt 3).

   Nach Fabrices Spieltest (14.12.2026) gibt es drei Kapitel:
     dorf      die Einführung oben; am Ende zeigt Decimus die Weltkarte und sagt, wofür das alles ist
     truppe    kommt von selbst, sobald die ersten Soldaten stehen: was Angriff und Verteidigung bedeuten und
               wie stark der schwächste Nachbar ist
     feldzug   kommt von selbst, sobald die Truppe einen Nachbarn sicher schlagen kann: Decimus führt durch den
               ersten Angriff (Karte öffnen, Volk antippen, Angreifen, Losmarschieren) und erklärt, was er bringt
   Stand der neuen Kapitel: bedienung.truppe / bedienung.feldzug = 'fertig'. Prüfen: &tutorial=truppe | feldzug.
   Die Weltkarte gibt ihren Zustand über tutorialHaken.welt (tutorial-haken.js). Neue Phasen:
     volk      ein bestimmtes Volk auf der Karte antippen
   Tippt man auf etwas Gesperrtes, wackelt der Dialog und es klingt dumpf – sonst wirkt der Knopf kaputt.

   Hinweise am Ort (15.12.2026, ui/hinweise.js): ein viertes, kurzes Kapitel „hinweis“ mit höchstens drei Blasen.
   Es kommt von selbst, wenn etwas Neues dran ist, schließt dabei nichts (Fenster, Karte, Kampfbild bleiben offen) und
   wird beim Start im Spielstand vermerkt (bedienung.hinweise), kommt also nie wieder. Prüfen: ?pruef&hinweise.
   Außerdem holt die Schleife das Fenster „Forum Stufe …“ nach, wenn es beim Ausbau nicht aufgehen konnte. */

import { KACHEL } from '../kern/konstanten.js';
import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { baufeld } from '../kern/raster.js';
import { GEBAEUDE, GRUPPEN } from '../daten/gebaeude.js';
import { kannBauen, brauchtWeg, hatLagerAnschluss, wegZumLager } from '../dorf/bauen.js';
import { feldZustand } from '../dorf/produktion.js';
import { auftraege, kannErfuellen, erfuelle } from '../dorf/auftraege.js';
import { zeichneFigurBau } from '../grafik/figuren.js';
import { zeichneBlase } from '../grafik/zeichen.js';
import { ui, setzeUi, beendeModus } from './uizustand.js';
import { zeige, begrenze, weltZuSchirm } from './kamera.js';
import { findePlatz, bauGeste } from './baumodus.js';
import { tutorialHaken } from './tutorial-haken.js';
import { bedienStand } from './fenster-menue.js';
import { el, setzeText } from './dom.js';
import { text } from '../texte.js';
import { weltInfo, kannAngreifen, vorschauAngriff, feldzugInfo, ueberfallInfo, berichte, armeeStaerke, verteidigungInfo } from '../welt/welt.js';
import { soldaten } from '../dorf/militaer.js';
import { EINHEITEN_IDS } from '../daten/einheiten.js';
import { volkDef } from '../daten/voelker.js';
import { WELT } from '../daten/welt.js';
import { spiele } from '../ton/ton.js';
import { introLaeuft } from '../intro/intro.js';
import { naechsterHinweis, merkeHinweis } from './hinweise.js';

/* ------------------------------------------------------------------ Die Schritte */

const SCHRITTE = [
  { art: 'lesen', zeilen: ['tut.hallo-1', 'tut.hallo-2', 'tut.hallo-3'] },
  { art: 'bauen', typ: 'holzfaeller', lage: 'aussen-links', vorher: ['tut.holz-1', 'tut.holz-2'], platz: 'tut.holz-platz', strasse: ['tut.strasse-1', 'tut.strasse-2'] },
  { art: 'bauen', typ: 'weizenfeld', lage: 'aussen-rechts', vorher: ['tut.feld-1'], platz: 'tut.feld-platz' },
  { art: 'saeen', typ: 'weizenfeld', zeilen: ['tut.saat-1', 'tut.saat-2'] },
  { art: 'bauen', typ: 'muehle', lage: 'innen', vorher: ['tut.muehle-1', 'tut.muehle-2'], platz: 'tut.muehle-platz' },
  { art: 'lesen', zeilen: ['tut.zeichen-1', 'tut.zeichen-2', 'tut.zeichen-3'], zeichen: true },
  { art: 'karte', vorher: ['tut.ziel-1'], zeilen: ['tut.karte-1', 'tut.karte-2', 'tut.karte-3', 'tut.karte-4'] },
  { art: 'lesen', zeilen: ['tut.ziel-2', 'tut.ziel-3'] }
];

const KAPITEL = {
  dorf: SCHRITTE,
  truppe: [{ art: 'lesen', zeilen: ['tut.truppe-1', 'tut.truppe-2', 'tut.truppe-3'], werte: z => truppenWerte(z) }],
  feldzug: [{ art: 'feldzug' }]
};
const KARTEN_KNOPF = '.leiste-knopf[data-id="weltkarte"]';
const ABBRUCH = { abbruch: true };
const SAAT_WARTEN = 600;        // Takte (1 Minute), dann geht es auch ohne Saat weiter

/* ------------------------------------------------------------------ Zustand */

let uiEl = null, hud = null;
let dialog = null, textEl = null, weiterEl = null, zeichenEl = null, faenger = null, rahmen = null, pfeil = null;
const dunkel = [];
let laeuft = false;
let kapitel = 'dorf';
let lese = {};          // gelesene Zeilen je Abschnitt in den Kapiteln mit Karte
let fzZiel = null;      // Volk des ersten Feldzugs
let nr = 0;             // Schritt
let zeile = 0;          // gelesene Zeilen im Schritt (lesen und „vorher“)
let phase = null;       // { art, … } – siehe oben
let phaseSchluessel = '';
let ort = null;         // { x, y, b, t } – markiertes Feld des laufenden Bau-Schritts
let saatSeit = null;    // Takt, ab dem das erste Feld fertig war (Schritt „saeen“)
let falsch = 0;         // Zeitpunkt des letzten Hakens am falschen Platz
let pauseVorher = null;
let hinweis = null;     // laufender Hinweis am Ort: { id, hoch, zeilen }
let hinweisEnde = 0;    // Zeitpunkt, an dem die letzte Einführung oder der letzte Hinweis endete
let geladenUm = Date.now();

export function tutorialLaeuft() { return laeuft; }

/** Einmal beim Start der Bedienung. */
export function starteTutorial(uiElement) {
  uiEl = uiElement;
  hud = uiEl.querySelector('.hud') || uiEl;

  faenger = el('div', 'tut-faenger');
  faenger.hidden = true;
  faenger.addEventListener('click', blaettere);
  for (let i = 0; i < 4; i++) { const d = el('div', 'tut-dunkel'); d.hidden = true; dunkel.push(d); }
  rahmen = el('div', 'tut-rahmen'); rahmen.hidden = true;
  pfeil = el('div', 'tut-pfeil'); pfeil.hidden = true;

  dialog = el('div', 'tut-dialog');
  dialog.hidden = true;
  dialog.setAttribute('role', 'status');
  dialog.setAttribute('aria-live', 'polite');
  const bild = el('div', 'tut-bild');
  bild.appendChild(portraet());
  const rechts = el('div', 'tut-rechts');
  rechts.appendChild(el('div', 'tut-name', text('tut.name')));
  textEl = el('p', 'tut-text');
  zeichenEl = el('div', 'tut-zeichen');
  zeichenEl.hidden = true;
  weiterEl = el('div', 'tut-weiter', text('tut.weiter'));
  rechts.append(textEl, zeichenEl, weiterEl);
  dialog.append(bild, rechts);
  dialog.addEventListener('click', blaettere);

  hud.append(...dunkel, faenger, rahmen, pfeil, dialog);

  /* Tipper auf die Bedienung: nur das erlaubte Ziel kommt durch */
  for (const name of ['pointerdown', 'click']) {
    uiEl.addEventListener(name, e => {
      if (!laeuft || !phase) return;
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('.tut-dialog, .tut-faenger, .entwickler, .dreh-hinweis')) return;
      if ((phase.durch || []).some(s => t.closest(s))) return;
      e.stopPropagation();
      e.preventDefault();
      if (name === 'click') gesperrt();
    }, true);
  }

  tutorialHaken.erlaubt = (aktion, wert) => {
    if (!laeuft || !phase) return true;
    if (aktion === 'bau-typ') return phase.art === 'waehlen' && wert === phase.typ;
    if (aktion === 'bau-ort') {
      const ok = phase.art === 'platzieren' && ort && wert.x === ort.x && wert.y === ort.y;
      if (!ok) { falsch = Date.now(); zeichne(); }
      return ok;
    }
    if (aktion === 'auswahl') {
      const ok = (phase.art === 'antippen' || phase.art === 'aktion') && wert.id === phase.gebaeude;
      if (!ok && phase.art !== 'lesen') gesperrt();
      return ok;
    }
    if (aktion === 'versetzen') return false;
    if (aktion === 'welt') return !!phase.welt;
    if (aktion === 'welt-volk') { const ok = phase.art === 'volk' && wert === phase.volk; if (!ok && phase.art !== 'lesen') gesperrt(); return ok; }
    return true;
  };

  bus.an('ui-geaendert', pruefe);
  bus.an('spiel-geladen', () => { if (laeuft) beende(false); geladenUm = Date.now(); merkeForumStufe(); });
  merkeForumStufe();
  setInterval(pruefe, 200);
  setInterval(pruefeStart, 1500);
  setInterval(pruefeHinweise, 1000);
  addEventListener('resize', zeichne);
}

/* Tipper auf etwas, das gerade nicht dran ist: Der Dialog wackelt kurz, damit klar ist, wo es weitergeht. */
let zuletztGesperrt = 0;
function gesperrt() {
  const jetzt = Date.now();
  if (jetzt - zuletztGesperrt < 350 || !dialog) return;
  zuletztGesperrt = jetzt;
  dialog.classList.remove('wackel'); void dialog.offsetWidth; dialog.classList.add('wackel');
  spiele('geht_nicht');
}

/* ------------------------------------------------------------------ Kapitel 2 und 3: Truppe und erster Feldzug */

function weltStand() { try { return tutorialHaken.welt ? tutorialHaken.welt() : null; } catch (f) { console.error(f); return null; } }

function alleTrupps(z) {
  const s = soldaten(z), trupps = {};
  let zahl = 0;
  for (const id of EINHEITEN_IDS) { trupps[id] = s[id] || 0; zahl += trupps[id]; }
  return { trupps, zahl };
}

/** Das schwächste Volk, das man jetzt angreifen kann. nurSicher: nur mit guten Aussichten. → { id, name, von, bis } | null */
function findeZiel(z, nurSicher) {
  const { trupps, zahl } = alleTrupps(z);
  let best = null;
  for (const v of weltInfo(z).voelker) {
    if (!v.bekannt || !kannAngreifen(z, v.id).ok) continue;
    const p = vorschauAngriff(z, v.id, trupps, 'linie');
    if (p.gegnerBis == null) continue;
    if (nurSicher && (zahl === 0 || !p.ok || p.chance !== 'gut')) continue;
    if (!best || p.gegnerBis < best.bis) best = { id: v.id, name: v.name, von: Math.round(p.gegnerVon), bis: Math.round(p.gegnerBis) };
  }
  return best;
}

function truppenWerte(z) {
  const { trupps } = alleTrupps(z), ziel = findeZiel(z, false);
  return {
    angriff: Math.round(armeeStaerke(z, trupps)), verteidigung: Math.round(verteidigungInfo(z).wert),
    name: ziel ? ziel.name : 'Nachbarn', von: ziel ? ziel.von : '?', bis: ziel ? ziel.bis : '?'
  };
}

/* Laufend, solange keine Einführung läuft: Ist es Zeit für das nächste Kapitel? */
const PRUEF_OHNE = typeof location !== 'undefined' && /[?&]pruef\b/.test(location.search) && !/[?&]tutorial\b/.test(location.search);
function pruefeStart() {
  const z = spiel.z;
  if (!z || laeuft || !dialog || document.hidden || PRUEF_OHNE) return;      // in Prüfszenen nur auf Wunsch (&tutorial)
  let st;
  try { st = bedienStand(z); } catch { return; }
  if (typeof st.tutorial === 'number') return;                         // Kapitel 1 ist noch offen
  if (st.feldzug === 'fertig') return;
  if (ui.modus !== 'normal' || ui.menue || ui.auswahl != null) return;   // nicht mitten in eine Handlung platzen
  if (z.forum.stufe < WELT.feldzug.abForum) return;
  const w = weltStand();
  if (!w || w.offen) return;
  try {
    if (feldzugInfo(z) || berichte(z).some(b => b.art === 'feldzug')) { st.truppe = st.feldzug = 'fertig'; return; }   // schon selbst losgezogen
    if (alleTrupps(z).zahl === 0 || ueberfallInfo(z)) return;
    if (findeZiel(z, true)) beginneKapitel('feldzug');
    else if (st.truppe !== 'fertig') beginneKapitel('truppe');
  } catch (fehler) { console.error(fehler); }
}

/* ------------------------------------------------------------------ Kapitel 4: Hinweise am Ort */

const HINWEISE_AUS = typeof location !== 'undefined' && /[?&]pruef\b/.test(location.search) && !/[?&]hinweise\b/.test(location.search);

/* Alte Spielstände (und neue Spiele): Das Forum-Fenster gilt bis zur jetzigen Stufe als gezeigt. */
function merkeForumStufe() {
  const z = spiel.z;
  if (!z) return;
  const st = bedienStand(z);
  if (!Number.isInteger(st.forumGezeigt)) st.forumGezeigt = z.forum.stufe;
}

/** Was hat der Spieler gerade offen? (für ui/hinweise.js) */
function hinweisLage(z) {
  const sicht = s => { const e = uiEl.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]'); };
  if (sicht('.frage-ebene') || sicht('.sieg-schirm')) return { ort: 'anderes' };
  if (sicht('.kampfschirm')) return { ort: 'kampf', kampfVor: sicht('.kampfschirm .kampf-karte.vor'), kampfSprung: sicht('.kampfschirm .kampf-sprung-knopf'),      // der erste ist „Vorhut“: nur bei zwei Fronten zu sehen
    kampfArt: uiEl.querySelector('.kampfschirm.ueberfall') ? 'ueberfall' : 'feldzug' };
  if (sicht('.planer') || uiEl.querySelector('.handel-ebene > *')) return { ort: 'anderes' };
  const w = weltStand();
  if (w && w.offen) {
    return { ort: 'welt', weltModus: w.modus, feldzugFertig: bedienStand(z).feldzug === 'fertig',
      planerKnopf: !!uiEl.querySelector('.welt-tafel .planer-oeffnen'), spaeherKnopf: !!uiEl.querySelector('.welt-tafel .planer-spaeher-knopf'),
      gunstTeil: !!uiEl.querySelector('.welt-tafel .gunst-teil') };     // Diplomatie (ui/diplomatie.js)
  }
  if (ui.menue || ui.modus !== 'normal') return { ort: 'anderes' };
  return { ort: 'dorf', auswahl: ui.auswahl ?? null };
}

/** Laufend: Ist ein Hinweis dran (oder das Fenster nach dem Forum-Ausbau nachzuholen)? */
function pruefeHinweise() {
  const z = spiel.z;
  if (!z || laeuft || !dialog || document.hidden || HINWEISE_AUS || introLaeuft()) return;
  try {
    const st = bedienStand(z);
    if (typeof st.tutorial === 'number') return;                         // erst die Einführung
    const lage = hinweisLage(z);
    if (lage.ort === 'dorf' && lage.auswahl == null && Number.isInteger(st.forumGezeigt) && st.forumGezeigt < z.forum.stufe) {
      setzeUi({ menue: 'forum' });
      return;
    }
    const jetzt = Date.now();
    const h = naechsterHinweis(z, lage, { seitStart: jetzt - geladenUm, seitLetztem: jetzt - hinweisEnde });
    if (h && h.zeilen.length) beginneHinweis(h);
  } catch (fehler) { console.error(fehler); }
}

function beginneHinweis(h) {
  merkeHinweis(spiel.z, h.id);
  hinweis = h;
  kapitel = 'hinweis';
  nr = 0; zeile = 0; lese = {}; fzZiel = null;
  laeuft = true;
  phase = null; phaseSchluessel = ''; ort = null;
  hud.classList.toggle('hinweis-hoch', !!h.hoch);
  hud.classList.add('hinweis-an');
  pruefe();
}

/** Zum Prüfen: einen Hinweis sofort zeigen (auch wenn er schon gesehen war). → true, wenn er gerade passt */
export function zeigeHinweis(id) {
  const z = spiel.z;
  if (!z || laeuft) return false;
  const st = bedienStand(z);
  if (st.hinweise) delete st.hinweise[id];
  const h = naechsterHinweis(z, hinweisLage(z), undefined, id);
  if (!h) return false;
  beginneHinweis(h);
  return true;
}

function beginneKapitel(name) {
  kapitel = name;
  nr = 0; zeile = 0; lese = {}; fzZiel = null;
  laeuft = true;
  phase = null; phaseSchluessel = ''; ort = null;
  hud.classList.add('tutorial-an');
  setzeUi({ menue: null, auswahl: null, info: false });
  pruefe();
}

function les(name, zeilen, werte) {
  const i = lese[name] || 0;
  return i < zeilen.length ? { art: 'lesen', schluessel: zeilen[i], werte, zaehler: name, welt: true } : null;
}

function phaseFeldzug(z) {
  const w = weltStand();
  if (!w) return null;
  const fz = feldzugInfo(z);
  if (fz) return les('los', ['tut.fz-los-1', 'tut.fz-los-2', 'tut.fz-los-3'], { name: fz.name });      // sie marschieren
  if (ueberfallInfo(z)) return ABBRUCH;
  if (!fzZiel || !kannAngreifen(z, fzZiel).ok) fzZiel = findeZiel(z, true)?.id || null;
  if (!fzZiel) return ABBRUCH;
  const werte = { name: volkDef(fzZiel)?.name || fzZiel };
  let l = les('start', ['tut.fz-1', 'tut.fz-2', 'tut.fz-3'], werte);
  if (l) return l;
  if (!w.offen) return { art: 'knopf', schluessel: 'tut.tippe-karte', durch: [KARTEN_KNOPF], zeigeAuf: KARTEN_KNOPF, dunkel: true, welt: true };
  if (w.gewaehlt !== fzZiel || (w.modus !== 'volk' && w.modus !== 'angriff')) {
    return { art: 'volk', volk: fzZiel, schluessel: 'tut.fz-tippe-volk', werte, durch: ['.welt-bild'], zeigeRect: () => weltStand()?.rechteck(fzZiel), welt: true };
  }
  if (w.modus === 'volk') {
    l = les('volk', ['tut.fz-volk-1', 'tut.fz-volk-2'], werte);
    if (l) return l;
    return { art: 'aktion', schluessel: 'tut.fz-tippe-angreifen', durch: ['.welt-tafel .knopf-haupt'], zeigeAuf: '.welt-tafel .knopf-haupt', welt: true };
  }
  l = les('angriff', ['tut.fz-angriff-1', 'tut.fz-angriff-2', 'tut.fz-angriff-3'], werte);
  if (l) return l;
  return { art: 'aktion', schluessel: 'tut.fz-tippe-los', durch: ['.welt-tafel'], zeigeAuf: '.welt-knoepfe .knopf-haupt', welt: true };
}

/** Beginnt die Einführung (oder setzt sie fort). ab = Schritt, bei dem es losgeht. */
export function beginneTutorial(ab = null) {
  const z = spiel.z;
  if (!z || !dialog) return;
  if (ab === 'truppe' || ab === 'feldzug') { beginneKapitel(ab); return; }       // zum Prüfen
  kapitel = 'dorf'; lese = {};
  const st = bedienStand(z);
  nr = ab != null ? ab : typeof st.tutorial === 'number' ? st.tutorial : 0;
  nr = Math.max(0, Math.min(SCHRITTE.length - 1, nr));
  zeile = 0;
  st.begruesst = 1;
  st.tutorial = nr;
  laeuft = true;
  phase = null; phaseSchluessel = ''; ort = null;
  hud.classList.add('tutorial-an');
  setzeUi({ menue: null, auswahl: null, info: false });
  pruefe();
}

function beende(fertig) {
  laeuft = false;
  phase = null;
  hinweisEnde = Date.now();
  hud.classList.remove('hinweis-hoch', 'hinweis-an');
  if (kapitel === 'hinweis') { hinweis = null; fertig = false; }
  if (fertig && spiel.z) {
    const st = bedienStand(spiel.z);
    if (kapitel === 'dorf') st.tutorial = 'fertig';
    else { st[kapitel] = 'fertig'; if (kapitel === 'feldzug') st.truppe = 'fertig'; }
  }
  hud.classList.remove('tutorial-an');
  dialog.hidden = true; faenger.hidden = true; rahmen.hidden = true; pfeil.hidden = true;
  for (const d of dunkel) d.hidden = true;
  if (pauseVorher !== null) { const p = pauseVorher; pauseVorher = null; setzeUi({ pause: p, zielfeld: null }); }
  else if (ui.zielfeld) setzeUi({ zielfeld: null });
}

/* ------------------------------------------------------------------ Was ist gerade dran? */

function zahl(z, typ) { return z.gebaeude.filter(g => g.typ === typ).length; }

/** Wo soll das Gebäude hin? Außen: Ecke des Baufelds; innen: neben dem Lager. Der nächste freie Platz dort. */
function sucheOrt(z, typ, lage) {
  const def = GEBAEUDE[typ], f = baufeld(z);
  let x, y;
  /* außen: am Rand des Baufelds, auf halber Höhe links (Waldrand) oder oben rechts – nie unter dem Dialog oben links */
  if (lage === 'aussen-links') { x = f.x0 + 1; y = f.y0 + Math.floor(f.hoehe / 2) - 4; }
  else if (lage === 'aussen-rechts') { x = f.x1 - def.b; y = f.y0 + 2; }
  else {
    const lager = z.gebaeude.find(g => g.typ === 'lager') || z.gebaeude.find(g => g.typ === 'forum');
    x = lager ? lager.x + GEBAEUDE[lager.typ].b : f.x0 + 8; y = lager ? lager.y : f.y0 + 8;
  }
  const p = findePlatz(z, x, y, (px, py) => kannBauen(z, typ, px, py), 6) || { x, y };
  return { x: p.x, y: p.y, b: def.b, t: def.t };
}

function leseZeilen(s) { return s.art === 'lesen' ? s.zeilen : s.vorher || []; }

function bestimmePhase(z) {
  if (kapitel === 'hinweis') {
    const l = hinweis && hinweis.zeilen[zeile];
    if (!l) return null;
    return { art: 'lesen', schluessel: l.schluessel, werte: l.werte, zeigeAuf: l.zeigeAuf || null, feld: l.feld || null, amOrt: true, welt: true };
  }
  for (;;) {
    const s = KAPITEL[kapitel][nr];
    if (!s) return null;
    const zeilen = leseZeilen(s);

    if (s.art === 'lesen') {
      if (zeile < zeilen.length) return { art: 'lesen', schluessel: zeilen[zeile], zeichen: !!s.zeichen && zeile === 0, werte: s.werte ? s.werte(z) : undefined };
      weiter(z);
      continue;
    }

    /* Die Weltkarte zeigen: erst hinführen, dann auf der offenen Karte erklären, dann schließen lassen */
    if (s.art === 'karte') {
      const w = weltStand();
      if (!w) { weiter(z); continue; }
      if (zeile < zeilen.length) return { art: 'lesen', schluessel: zeilen[zeile] };
      const i = zeile - zeilen.length;
      if (i < s.zeilen.length) {
        if (!w.offen) return { art: 'knopf', schluessel: 'tut.tippe-karte', durch: [KARTEN_KNOPF], zeigeAuf: KARTEN_KNOPF, dunkel: true, welt: true };
        return { art: 'lesen', schluessel: s.zeilen[i], welt: true };
      }
      if (w.offen) return { art: 'knopf', schluessel: 'tut.schliesse-karte', durch: ['.welt-zu'], zeigeAuf: '.welt-zu', welt: true };
      weiter(z);
      continue;
    }

    if (s.art === 'feldzug') {
      const p = phaseFeldzug(z);
      if (p) return p;
      weiter(z);
      continue;
    }

    if (s.art === 'bauen') {
      if (zahl(z, s.typ) > 0) {
        /* Straßenpflicht: Ein Betrieb ist erst fertig eingerichtet, wenn seine Straße bis zum Lager führt */
        const p = phaseStrasse(z, s);
        if (p) return p;
        weiter(z); continue;
      }
      if (zeile < zeilen.length) return { art: 'lesen', schluessel: zeilen[zeile] };
      if (!ort || ort.typ !== s.typ) { ort = sucheOrt(z, s.typ, s.lage); ort.typ = s.typ; }
      const name = GEBAEUDE[s.typ].name;
      if (ui.modus === 'bauen' && ui.bauTyp === s.typ) {
        return { art: 'platzieren', typ: s.typ, schluessel: s.platz, feld: ort, durch: ['.bl-schwebe .bl-ja'], zeigeAuf: null };
      }
      if (ui.modus !== 'normal') return { art: 'platzieren', typ: s.typ, schluessel: 'tut.falscher-modus', durch: ['.bl-schwebe .bl-nein'] };
      if (ui.menue === 'bau') {
        return { art: 'waehlen', typ: s.typ, schluessel: 'tut.waehle', werte: { name },
          durch: ['.fenster-laden .bau-karte[data-typ="' + s.typ + '"]', '.fenster-laden .reiter-knopf'],
          zeigeAuf: '.fenster-laden .bau-karte[data-typ="' + s.typ + '"]' };
      }
      return { art: 'knopf', schluessel: 'tut.tippe-bauen', durch: ['.bau-ecke .leiste-knopf'], zeigeAuf: '.bau-ecke .leiste-knopf', dunkel: true };
    }

    if (s.art === 'saeen') {
      const feld = z.gebaeude.find(g => g.typ === s.typ);
      if (!feld) { weiter(z); continue; }
      const def = GEBAEUDE[feld.typ];
      const flaeche = { x: feld.x, y: feld.y, b: def.b, t: def.t };
      if (feld.status !== 'aktiv') return { art: 'warten', schluessel: 'tut.warten', feld: flaeche, sieh: feld };
      /* Das Feld sät sich selbst, sobald jemand dort arbeitet. Kurz darauf warten, aber nie hängen bleiben */
      const f = feldZustand(z, feld);
      if (saatSeit === null) saatSeit = z.zeit.takt;
      if (f.phase === 'leer' && (f.kannSaeen || f.grund === 'keine-arbeiter') && z.zeit.takt - saatSeit < SAAT_WARTEN) {
        return { art: 'warten', schluessel: 'tut.warten-saat', feld: flaeche, sieh: feld };
      }
      if (zeile < s.zeilen.length) return { art: 'lesen', schluessel: s.zeilen[zeile], sieh: feld };
    }
    weiter(z);
  }
}

/* Straße vom neuen Betrieb zum Lager: erst erklärt Decimus, dann Bauen → Straße → Linie ziehen → Haken.
   Fertig ist das, sobald die Straße wirklich bis zum Lager oder Forum führt (egal, wie man sie gezogen hat). */
function phaseStrasse(z, s) {
  const g = z.gebaeude.find(x => x.typ === s.typ && brauchtWeg(x.typ) && !hatLagerAnschluss(z, x));
  if (!g) return null;
  const zeilen = s.strasse || [], name = 'strasse-' + nr, i = lese[name] || 0;
  if (i < zeilen.length) return { art: 'lesen', schluessel: zeilen[i], zaehler: name, sieh: g };
  if (ui.modus === 'weg') {
    /* Liegt der kürzeste Weg auf einer geraden Linie, wird er markiert */
    const k = wegZumLager(z, g);
    let feld = null;
    if (k && k.length) {
      const xs = k.map(p => p[0]), ys = k.map(p => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), b = Math.max(...xs) - x0 + 1, t = Math.max(...ys) - y0 + 1;
      if (b === 1 || t === 1) feld = { x: x0, y: y0, b, t };
    }
    return { art: 'strasse', schluessel: feld ? 'tut.strasse-ziehe' : 'tut.strasse-ziehe-frei', werte: { name: GEBAEUDE[g.typ].name },
      feld, sieh: g, durch: ['.bl-schwebe .bl-ja'] };
  }
  if (ui.modus !== 'normal') return { art: 'platzieren', typ: s.typ, schluessel: 'tut.falscher-modus', durch: ['.bl-schwebe .bl-nein'] };
  if (ui.menue === 'bau') {
    return { art: 'werkzeug', schluessel: 'tut.waehle-strasse', durch: ['.fenster-laden [data-werkzeug="weg"]'], zeigeAuf: '.fenster-laden [data-werkzeug="weg"]' };
  }
  return { art: 'knopf', schluessel: 'tut.tippe-bauen-strasse', durch: ['.bau-ecke .leiste-knopf'], zeigeAuf: '.bau-ecke .leiste-knopf', dunkel: true };
}

/** Nächster Schritt. Was der Senat für den erledigten Schritt versprochen hat, kommt gleich ins Lager. */
function weiter(z) {
  nr++;
  zeile = 0;
  ort = null;
  saatSeit = null;
  if (kapitel !== 'dorf') return;
  try {
    for (const a of auftraege(z)) {
      if (a.ablehnbar) continue;
      if (kannErfuellen(z, a.id).ok) erfuelle(z, a.id);
    }
  } catch (fehler) { console.error(fehler); }
  if (nr < SCHRITTE.length) bedienStand(z).tutorial = nr;
}

function blaettere(e) {
  if (!laeuft || !phase || phase.art !== 'lesen') return;
  if (e) e.stopPropagation();
  if (phase.zaehler) lese[phase.zaehler] = (lese[phase.zaehler] || 0) + 1;
  else zeile++;
  pruefe();
}

/* ------------------------------------------------------------------ Laufend prüfen und zeichnen */

let inPruefung = false;
function pruefe() {
  if (!laeuft || inPruefung) return;
  const z = spiel.z;
  if (!z) return;
  inPruefung = true;
  try {
    const neu = bestimmePhase(z);
    if (neu === ABBRUCH) { beende(false); return; }
    if (!neu) { beende(true); return; }
    phase = neu;
    const schluessel = nr + '|' + neu.art + '|' + neu.schluessel + '|' + (neu.gebaeude ?? '');
    const gewechselt = schluessel !== phaseSchluessel;
    phaseSchluessel = schluessel;

    /* Während Decimus spricht, steht die Zeit */
    const lesen = neu.art === 'lesen';
    if (lesen && pauseVorher === null) { pauseVorher = !!ui.pause; if (!ui.pause) setzeUi({ pause: true }); }
    else if (!lesen && pauseVorher !== null) { const p = pauseVorher; pauseVorher = null; if (ui.pause !== p) setzeUi({ pause: p }); }

    /* Markiertes Feld auf der Welt */
    const feld = neu.feld ? { x: neu.feld.x, y: neu.feld.y, b: neu.feld.b, t: neu.feld.t } : null;
    if (JSON.stringify(feld) !== JSON.stringify(ui.zielfeld || null)) setzeUi({ zielfeld: feld });

    if (gewechselt) {
      falsch = 0;
      /* Kamera: das Ziel ins Bild, etwas neben der Mitte (Dialog steht links oben) */
      if (neu.art === 'platzieren' && neu.feld) {
        /* Ziel ins Bild holen; der Geist steht daneben, damit man ihn wirklich ziehen muss */
        const mx = (neu.feld.x + neu.feld.b / 2) * KACHEL, my = (neu.feld.y + neu.feld.t / 2) * KACHEL;
        const zurMitte = mx < (baufeld(z).x0 + baufeld(z).breite / 2) * KACHEL ? 1 : -1;
        zeige(mx + zurMitte * 4 * KACHEL, my - 2 * KACHEL);          // Ziel in der unteren Bildhälfte: oben steht der Dialog
        begrenze(z);
        const s = weltZuSchirm(mx + zurMitte * 6 * KACHEL, my + 0.5 * KACHEL);
        bauGeste.tippe(s.x, s.y);
      }
      else if (neu.art === 'strasse' && neu.feld) {
        /* Die markierte Strecke gehört in den freien Streifen: rechts neben dem Dialog, über der Bauleiste */
        const mx = (neu.feld.x + neu.feld.b / 2) * KACHEL, my = (neu.feld.y + neu.feld.t / 2) * KACHEL;
        zeige(mx - 5 * KACHEL, my - 1.3 * KACHEL);          // so weit rechts wie möglich, Betrieb und Strecke unter dem Dialog
        begrenze(z);
      }
      else if (neu.art === 'volk') weltStand()?.zeige(neu.volk);
      else if (neu.amOrt && neu.feld && !weltStand()?.offen) { zeige((neu.feld.x + neu.feld.b / 2) * KACHEL, (neu.feld.y + neu.feld.t / 2 - 2.5) * KACHEL); begrenze(z); }
      else if (neu.sieh) { const d = GEBAEUDE[neu.sieh.typ]; zeige((neu.sieh.x + d.b / 2) * KACHEL, (neu.sieh.y + d.t / 2 - 2.5) * KACHEL); begrenze(z); }
      /* Baumodus und Fenster, die nicht zur Phase gehören, gehen zu – nicht bei Hinweisen am Ort */
      if (neu.amOrt) { /* alles bleibt offen */ }
      else if (neu.art !== 'platzieren' && neu.art !== 'strasse' && ui.modus !== 'normal') beendeModus();
      if (!neu.amOrt && neu.art !== 'waehlen' && neu.art !== 'werkzeug' && ui.menue) setzeUi({ menue: null });
      /* Soll man „Bauen“ antippen, darf kein Gebäude gewählt sein – sonst ist der Knopf ausgeblendet (nach dem Säen blieb das Feld gewählt) */
      if (!neu.amOrt && ui.auswahl != null && (neu.durch || []).some(s => s.startsWith('.bau-ecke'))) setzeUi({ auswahl: null, info: false });
      if (!neu.welt && weltStand()?.offen) weltStand().schliesse();
    }
    zeichne();
  } finally { inPruefung = false; }
}

function zeichne() {
  if (!dialog) return;
  if (!laeuft || !phase) { dialog.hidden = true; return; }
  dialog.hidden = false;
  const p = phase;
  let s = text(p.schluessel, p.werte || {});
  if (p.art === 'platzieren' && falsch && Date.now() - falsch < 4000) s = text('tut.falscher-platz');
  setzeText(textEl, s);
  weiterEl.hidden = p.art !== 'lesen';
  faenger.hidden = p.art !== 'lesen';
  dialog.classList.toggle('lesen', p.art === 'lesen');
  if (p.zeichen && !zeichenEl.firstChild) {
    for (const [name, schluessel] of [['weg', 'tut.z-weg'], ['arbeiter', 'tut.z-arbeiter'], ['ware', 'tut.z-ware'], ['lager', 'tut.z-lager']]) {
      const eintrag = el('span', 'tut-z');
      eintrag.append(zeichenBild(name), el('span', '', text(schluessel)));
      zeichenEl.appendChild(eintrag);
    }
  }
  zeichenEl.hidden = !p.zeichen;

  /* Rahmen und Pfeil auf das Ziel in der Bedienung */
  let ziel = p.zeigeAuf ? uiEl.querySelector(p.zeigeAuf) : null;
  /* Im Laden liegt die gesuchte Karte vielleicht unter einem anderen Reiter: dorthin wechseln */
  if (!ziel && p.art === 'waehlen') {
    const gruppe = GRUPPEN.find(g => g.id === GEBAEUDE[p.typ].gruppe);
    const reiter = gruppe && [...uiEl.querySelectorAll('.fenster-laden .reiter-knopf')].find(b => b.textContent.trim() === gruppe.name);
    if (reiter && !reiter.classList.contains('aktiv')) { reiter.click(); ziel = uiEl.querySelector(p.zeigeAuf); }
  }
  if (ziel && p.art === 'waehlen') ziel.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  const r = p.zeigeRect ? p.zeigeRect() : ziel && ziel.getBoundingClientRect();
  const da = !!r && r.width > 0 && r.right > 0 && r.left < innerWidth;
  rahmen.hidden = !da; pfeil.hidden = !da;
  const h = hud.getBoundingClientRect();
  if (da) {
    const x = r.left - h.left, y = r.top - h.top;
    rahmen.style.cssText = 'left:' + (x - 5) + 'px;top:' + (y - 5) + 'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
    pfeil.style.cssText = 'left:' + (x + r.width / 2) + 'px;top:' + (p.art === 'waehlen' ? y + 34 : y - 12) + 'px' + (p.art === 'aktion' ? ';display:none' : '');
  }
  /* Abdunkeln um das Ziel (nur wo es gewünscht ist) */
  const dunkelAn = da && !!p.dunkel;
  for (const d of dunkel) d.hidden = !dunkelAn;
  if (dunkelAn) {
    const x0 = r.left - h.left - 6, y0 = r.top - h.top - 6, x1 = r.right - h.left + 6, y1 = r.bottom - h.top + 6;
    dunkel[0].style.cssText = 'left:0;top:0;right:0;height:' + Math.max(0, y0) + 'px';
    dunkel[1].style.cssText = 'left:0;top:' + y1 + 'px;right:0;bottom:0';
    dunkel[2].style.cssText = 'left:0;top:' + y0 + 'px;width:' + Math.max(0, x0) + 'px;height:' + (y1 - y0) + 'px';
    dunkel[3].style.cssText = 'left:' + x1 + 'px;top:' + y0 + 'px;right:0;height:' + (y1 - y0) + 'px';
  }
}

/* ------------------------------------------------------------------ Bilder */

/** Decimus: die Wache aus dem Spiel, groß gezogen (Brustbild). */
function portraet() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 20;
  c.className = 'tut-figur';
  try {
    const k = c.getContext('2d');
    k.imageSmoothingEnabled = false;
    zeichneFigurBau(k, { typ: 'wache', aussehen: 2, richtung: 0, pose: 'steht', bild: 0 }, 8, 19);
  } catch (fehler) { console.error(fehler); }
  return c;
}

/** Die Zeichen über den Gebäuden, als kleine Bilder für die Erklärung. */
function zeichenBild(name) {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 18;
  c.className = 'tut-zeichenbild';
  try {
    const k = c.getContext('2d');
    k.imageSmoothingEnabled = false;
    zeichneBlase(k, name, 8, 17, 0, 0, 1, true);
  } catch (fehler) { console.error(fehler); }
  return c;
}
