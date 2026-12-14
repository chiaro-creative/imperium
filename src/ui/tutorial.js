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
   Prüfen: ?pruef&tutorial (von vorn) oder &tutorial=3 (ab Schritt 3). */

import { KACHEL } from '../kern/konstanten.js';
import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { baufeld } from '../kern/raster.js';
import { GEBAEUDE, GRUPPEN } from '../daten/gebaeude.js';
import { kannBauen } from '../dorf/bauen.js';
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

/* ------------------------------------------------------------------ Die Schritte */

const SCHRITTE = [
  { art: 'lesen', zeilen: ['tut.hallo-1', 'tut.hallo-2', 'tut.hallo-3'] },
  { art: 'bauen', typ: 'holzfaeller', lage: 'aussen-links', vorher: ['tut.holz-1', 'tut.holz-2'], platz: 'tut.holz-platz' },
  { art: 'bauen', typ: 'weizenfeld', lage: 'aussen-rechts', vorher: ['tut.feld-1'], platz: 'tut.feld-platz' },
  { art: 'saeen', typ: 'weizenfeld' },
  { art: 'bauen', typ: 'muehle', lage: 'innen', vorher: ['tut.muehle-1', 'tut.muehle-2'], platz: 'tut.muehle-platz' },
  { art: 'lesen', zeilen: ['tut.zeichen-1', 'tut.zeichen-2', 'tut.zeichen-3'], zeichen: true },
  { art: 'lesen', zeilen: ['tut.ziel-1', 'tut.ziel-2', 'tut.ziel-3'] }
];

/* ------------------------------------------------------------------ Zustand */

let uiEl = null, hud = null;
let dialog = null, textEl = null, weiterEl = null, zeichenEl = null, faenger = null, rahmen = null, pfeil = null;
const dunkel = [];
let laeuft = false;
let nr = 0;             // Schritt
let zeile = 0;          // gelesene Zeilen im Schritt (lesen und „vorher“)
let phase = null;       // { art, … } – siehe oben
let phaseSchluessel = '';
let ort = null;         // { x, y, b, t } – markiertes Feld des laufenden Bau-Schritts
let falsch = 0;         // Zeitpunkt des letzten Hakens am falschen Platz
let pauseVorher = null;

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
    if (aktion === 'auswahl') return (phase.art === 'antippen' || phase.art === 'aktion') && wert.id === phase.gebaeude;
    if (aktion === 'versetzen') return false;
    return true;
  };

  bus.an('ui-geaendert', pruefe);
  bus.an('spiel-geladen', () => { if (laeuft) beende(false); });
  setInterval(pruefe, 200);
  addEventListener('resize', zeichne);
}

/** Beginnt die Einführung (oder setzt sie fort). ab = Schritt, bei dem es losgeht. */
export function beginneTutorial(ab = null) {
  const z = spiel.z;
  if (!z || !dialog) return;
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
  if (fertig && spiel.z) bedienStand(spiel.z).tutorial = 'fertig';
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
  if (lage === 'aussen-links') { x = f.x0 + 1; y = f.y0 + Math.floor(f.groesse / 2) - 4; }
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
  for (;;) {
    const s = SCHRITTE[nr];
    if (!s) return null;
    const zeilen = leseZeilen(s);

    if (s.art === 'lesen') {
      if (zeile < zeilen.length) return { art: 'lesen', schluessel: zeilen[zeile], zeichen: !!s.zeichen && zeile === 0 };
      weiter(z);
      continue;
    }

    if (s.art === 'bauen') {
      if (zahl(z, s.typ) > 0) { weiter(z); continue; }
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
      const f = feldZustand(z, feld);
      if (f.phase !== 'leer' || !f.kannSaeen) { weiter(z); continue; }     // schon gesät oder keine Saatzeit
      if (ui.auswahl === feld.id) {
        return { art: 'aktion', gebaeude: feld.id, schluessel: 'tut.tippe-saeen',
          durch: ['.knopf-aktion[data-aktion="saeen"]'], zeigeAuf: '.knopf-aktion[data-aktion="saeen"]' };
      }
      return { art: 'antippen', gebaeude: feld.id, schluessel: 'tut.tippe-feld', feld: flaeche, sieh: feld };
    }
    weiter(z);
  }
}

/** Nächster Schritt. Was der Senat für den erledigten Schritt versprochen hat, kommt gleich ins Lager. */
function weiter(z) {
  nr++;
  zeile = 0;
  ort = null;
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
  zeile++;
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
        const zurMitte = mx < (baufeld(z).x0 + baufeld(z).groesse / 2) * KACHEL ? 1 : -1;
        zeige(mx + zurMitte * 4 * KACHEL, my - 2 * KACHEL);          // Ziel in der unteren Bildhälfte: oben steht der Dialog
        begrenze(z);
        const s = weltZuSchirm(mx + zurMitte * 6 * KACHEL, my + 0.5 * KACHEL);
        bauGeste.tippe(s.x, s.y);
      }
      else if (neu.sieh) { const d = GEBAEUDE[neu.sieh.typ]; zeige((neu.sieh.x + d.b / 2) * KACHEL, (neu.sieh.y + d.t / 2 - 2.5) * KACHEL); begrenze(z); }
      /* Baumodus und Fenster, die nicht zur Phase gehören, gehen zu */
      if (neu.art !== 'platzieren' && ui.modus !== 'normal') beendeModus();
      if (neu.art !== 'waehlen' && ui.menue) setzeUi({ menue: null });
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
    for (const [name, schluessel] of [['arbeiter', 'tut.z-arbeiter'], ['ware', 'tut.z-ware'], ['lager', 'tut.z-lager']]) {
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
  const r = ziel && ziel.getBoundingClientRect();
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
