/* Finger und Maus auf der Welt. Vertrag: ARCHITEKTUR.md 5.11. Gehört Bedienung A.

   Finger (iPhone):
     ein Finger ziehen      Karte verschieben, beim Loslassen mit etwas Nachlauf
     zwei Finger            stufenlos zoomen und dabei verschieben; beim Loslassen rastet der Zoom auf eine ganze Stufe ein
     kurz tippen            Gebäude wählen (ganzes sichtbares Bild zählt), reifes Feld gleich ernten, ins Leere: schließen
     gewähltes Gebäude ziehen   versetzen (sofort, kostenlos) – wie in den Aufbauspielen von Supercell
     Gebäude lange halten   wählen und gleich greifen: weiterziehen versetzt es
   Maus (PC):
     links ziehen           wie ein Finger · rechts oder Mitte ziehen: immer Karte verschieben (auch im Linienmodus)
     Mausrad                eine Zoomstufe je Rast (Touchpad-Zoomgeste stufenlos, rastet danach ein)
     Pfeiltasten, WASD      verschieben · + und -: zoomen · Esc: Auswahl schließen
   In einem Baumodus fragt diese Datei erst bauGeste (baumodus.js), ob ein Ziehen oder Tippen dem Baumodus gehört.

   Wie eine Geste entschieden wird: Ein Finger ist erst „unentschieden“. Bewegt er sich weiter als SCHWELLE,
   wird er zum Verschieben (oder Ziehen im Baumodus); bleibt er ruhig und kurz, ist es ein Tippen.
   Kommt ein zweiter Finger dazu, wird alles Angefangene abgebrochen und gezoomt – so baut man nie aus Versehen.
   Alle Browser-Gesten (Seitenzoom, Gummiband, Markieren, Kontextmenü, Doppeltipp-Zoom) sind abgeschaltet. */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { spiel } from '../kern/aktuell.js';
import { ernte, feldZustand } from '../dorf/produktion.js';
import { symbolUrl } from '../grafik/symbole.js';
import { kamera, verschiebe, setzeZoom, zoomMin, zoomMax, begrenze } from './kamera.js';
import { ui, setzeUi } from './uizustand.js';
import { bauGeste, gebaeudeBei, grundText } from './baumodus.js';
import { umbauGeste } from './umbau.js';
import { rodungTippe } from './rodung.js';
import { tutorialErlaubt } from './tutorial-haken.js';
import { ereignisBei } from '../grafik/ereignis-figur.js';

const SCHWELLE_FINGER = 10;     // Punkte Bewegung, ab denen ein Finger nicht mehr tippt
const SCHWELLE_MAUS = 4;
const TIPP_DAUER = 700;         // ms: länger gehalten ist kein Tippen
const HALTE_DAUER = 380;        // ms: so lange ruhig auf einem Gebäude gehalten greift es zum Versetzen
const NACHLAUF_AB = 0.25;       // Punkte je ms: schneller losgelassen → Nachlauf
const NACHLAUF_ZEIT = 260;      // ms: so schnell klingt der Nachlauf ab (größer = länger)
const NACHLAUF_MAX = 4;         // Punkte je ms höchstens
const RAST_DAUER = 140;         // ms für das Einrasten des Zooms
const TASTEN_TEMPO = 0.7;       // Punkte je ms beim Verschieben mit Tasten
/* Wem die Gesten gehören: dem Umbau (ui/umbau.js) oder den Baumodi (baumodus.js). Beide haben dieselben Namen. */
const geste = () => ui.modus === 'umbau' ? umbauGeste : bauGeste;

const RAND = 44;                // Punkte: Rand des Bildes, an dem beim Ziehen im Baumodus die Karte mitläuft
const RAND_HIN = 12;            // Punkte auf den Rand zu, ab denen ein Strich, der schon am Rand begann, doch rollt
const RAND_TEMPO = 0.5;         // Punkte je ms am äußersten Rand

let leinwand = null;
const zeiger = new Map();       // pointerId → Finger (siehe neuerFinger)
let pinch = null;               // { a, b, abstand0, zoom0, welt: { x, y } }
let nachlauf = null;            // { vx, vy } in Punkten je ms
let rast = null;                // { von, nach, sx, sy, t0 }
let radSumme = 0, radZiel = null, radRastUhr = 0;
const tasten = new Set();
let schleifeLaeuft = false, letzteZeit = 0;
const wenigBewegung = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Startet Finger- und Mausbedienung auf der Welt-Leinwand. */
export function starteEingabe(leinwandEl) {
  leinwand = leinwandEl;
  leinwand.addEventListener('pointerdown', fingerAb);
  addEventListener('pointermove', fingerBewegt, { passive: true });
  addEventListener('pointerup', e => fingerAuf(e, false));
  addEventListener('pointercancel', e => fingerAuf(e, true));
  leinwand.addEventListener('lostpointercapture', e => { if (zeiger.has(e.pointerId) && e.pointerType !== 'mouse') setTimeout(() => { if (zeiger.has(e.pointerId)) fingerAuf(e, true); }, 0); });
  leinwand.addEventListener('wheel', rad, { passive: false });
  leinwand.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !zeiger.size) setzeZeiger(punkt(e)); });
  addEventListener('keydown', tasteAb);
  addEventListener('keyup', e => tasten.delete(richtungsTaste(e)));
  addEventListener('blur', allesLos);
  document.addEventListener('visibilitychange', () => { if (document.hidden) allesLos(); });
  sperreBrowserGesten();
}

/* ================================================================== Finger und Maus */

function punkt(e) {
  const r = leinwand.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function fingerAb(e) {
  const maus = e.pointerType === 'mouse';
  if (maus && e.button > 2) return;
  e.preventDefault();
  try { leinwand.setPointerCapture(e.pointerId); } catch { /* künstliche Ereignisse lassen sich nicht einfangen */ }

  /* Ein Finger auf schneller Fahrt hält nur an, er tippt nicht */
  const stopper = !!nachlauf && Math.hypot(nachlauf.vx, nachlauf.vy) > 0.15;
  nachlauf = null;
  if (rast) beendeRast();

  const p = punkt(e);
  const f = {
    id: e.pointerId, maus, knopf: e.button,
    x: p.x, y: p.y, sx: p.x, sy: p.y, lx: p.x, ly: p.y, t0: performance.now(),
    verlauf: [{ x: p.x, y: p.y, t: performance.now() }],
    rolle: null,      // null = unentschieden · 'kamera' · 'bau' · 'pinch' · 'extra'
    stopper, nachPinch: false
  };
  if (maus) {
    for (const [id, alt] of zeiger) if (alt.maus) zeiger.delete(id);       // nie zwei Mauszeiger
    if (e.button !== 0) f.rolle = 'kamera';                                // rechts/Mitte: immer verschieben
  }
  zeiger.set(e.pointerId, f);
  /* Lange halten: Gebäude greifen (nur mit einem Finger, nur im Normalzustand) */
  if (!maus && !stopper && ui.modus === 'normal' && !ui.menue) {
    f.halteUhr = setTimeout(() => {
      f.halteUhr = 0;
      if (zeiger.get(f.id) !== f || f.rolle !== null || zeiger.size !== 1 || ui.modus !== 'normal' || !spiel.z) return;
      const g = gebaeudeBei(spiel.z, f.sx, f.sy);
      if (!g || !tutorialErlaubt('auswahl', g)) return;
      if (ui.auswahl !== g.id) setzeUi({ auswahl: g.id, info: false, menue: null });
      if (geste().greife(g.id, f.sx, f.sy, false)) { f.rolle = 'bau'; f.gegriffen = true; starteSchleife(); setzeZeiger(); }
    }, HALTE_DAUER);
  }

  const finger = [...zeiger.values()].filter(z => !z.maus && z.rolle !== 'extra');
  if (!maus && finger.length === 2) beginnePinch(finger[0], finger[1]);
  else if (!maus && finger.length > 2) f.rolle = 'extra';
  setzeZeiger();
}

function fingerBewegt(e) {
  const f = zeiger.get(e.pointerId);
  if (!f) return;
  const p = punkt(e);
  if (p.x === f.x && p.y === f.y) return;
  f.x = p.x; f.y = p.y;
  const jetzt = performance.now();
  f.verlauf.push({ x: p.x, y: p.y, t: jetzt });
  while (f.verlauf.length > 2 && jetzt - f.verlauf[0].t > 120) f.verlauf.shift();

  if (f.rolle === 'pinch') { bewegePinch(); return; }
  if (f.rolle === 'extra') return;

  if (f.rolle === null) {
    const schwelle = f.maus ? SCHWELLE_MAUS : SCHWELLE_FINGER;
    if (Math.hypot(f.x - f.sx, f.y - f.sy) < schwelle) return;
    clearTimeout(f.halteUhr);
    /* Das gewählte Gebäude ziehen: versetzen */
    if (!f.nachPinch && ui.modus === 'normal' && ui.auswahl != null && !ui.menue && spiel.z && (!f.maus || f.knopf === 0)) {
      const g = gebaeudeBei(spiel.z, f.sx, f.sy);
      if (g && g.id === ui.auswahl && geste().greife(g.id, f.sx, f.sy, f.maus)) {
        f.rolle = 'bau';
        geste().ziehe(f.x, f.y);
        starteSchleife();
        setzeZeiger();
        return;
      }
    }
    /* Entscheidung: gehört das Ziehen dem Baumodus (Geist, Linie) oder der Kamera? */
    if (!f.nachPinch && geste().aktiv() && geste().beginne(f.sx, f.sy, f.maus)) {
      f.rolle = 'bau';
      geste().ziehe(f.x, f.y);
      starteSchleife();                       // für das Mitlaufen am Rand
      setzeZeiger();
      return;
    }
    f.rolle = 'kamera';
    setzeZeiger();
  }
  if (f.rolle === 'kamera') {
    verschiebe(f.x - f.lx, f.y - f.ly);
    f.lx = f.x; f.ly = f.y;
  } else if (f.rolle === 'bau') geste().ziehe(f.x, f.y);
}

function fingerAuf(e, abgebrochen) {
  const f = zeiger.get(e.pointerId);
  if (!f) return;
  zeiger.delete(e.pointerId);
  clearTimeout(f.halteUhr);
  try { leinwand.releasePointerCapture(e.pointerId); } catch { /* schon los */ }

  if (f.rolle === 'pinch') { beendePinch(); setzeZeiger(); return; }
  if (f.rolle === 'bau') { abgebrochen ? geste().abbrechen() : geste().ende(); setzeZeiger(); return; }
  if (f.rolle === 'kamera') {
    if (!abgebrochen) starteNachlauf(f);
    setzeZeiger();
    return;
  }
  /* unentschieden geblieben: Tippen? */
  if (f.rolle === null && !abgebrochen && !f.stopper && !f.nachPinch && (!f.maus || f.knopf === 0)
      && performance.now() - f.t0 < TIPP_DAUER) {
    tippe(f.x, f.y, f.maus);
  }
  setzeZeiger();
}

/** Alles loslassen (Fenster verliert den Fokus, App geht in den Hintergrund): nichts darf hängen bleiben. */
function allesLos() {
  for (const f of zeiger.values()) { clearTimeout(f.halteUhr); if (f.rolle === 'bau') geste().abbrechen(); }
  zeiger.clear();
  if (pinch) { pinch = null; rasteEin(kamera.breite / kamera.dpr / 2, kamera.hoehe / kamera.dpr / 2); }
  nachlauf = null;
  tasten.clear();
}

/* ================================================================== Zwei Finger: zoomen */

function beginnePinch(a, b) {
  /* Was der erste Finger angefangen hat, wird abgebrochen (keine halbe Linie, kein Tippen) */
  for (const f of [a, b]) {
    clearTimeout(f.halteUhr);
    if (f.rolle === 'bau') geste().abbrechen();
    f.rolle = 'pinch';
  }
  nachlauf = null;
  if (rast) beendeRast();
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  pinch = {
    a: a.id, b: b.id,
    abstand0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)),
    zoom0: kamera.zoom,
    welt: schirmZuWeltGenau(mx, my)
  };
}

function bewegePinch() {
  const a = zeiger.get(pinch.a), b = zeiger.get(pinch.b);
  if (!a || !b) return;
  const abstand = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  /* stufenlos zoomen; am Rand leicht nachgeben statt hart anzuschlagen */
  let zoom = pinch.zoom0 * abstand / pinch.abstand0;
  const lo = zoomMin(), hi = zoomMax();
  if (zoom < lo) zoom = lo - (lo - zoom) * 0.25;
  if (zoom > hi) zoom = hi + (zoom - hi) * 0.25;
  zoom = Math.max(lo * 0.8, Math.min(hi * 1.15, zoom));
  /* Der Weltpunkt, der am Anfang zwischen den Fingern lag, bleibt zwischen den Fingern: zoomen und verschieben in einem */
  kamera.zoom = zoom;
  kamera.x = pinch.welt.x - (mx * kamera.dpr - kamera.breite / 2) / zoom;
  kamera.y = pinch.welt.y - (my * kamera.dpr - kamera.hoehe / 2) / zoom;
}

function beendePinch() {
  const a = zeiger.get(pinch.a), b = zeiger.get(pinch.b);
  const bleibt = a || b;
  const mx = a && b ? (a.x + b.x) / 2 : bleibt ? bleibt.x : kamera.breite / kamera.dpr / 2;
  const my = a && b ? (a.y + b.y) / 2 : bleibt ? bleibt.y : kamera.hoehe / kamera.dpr / 2;
  pinch = null;
  rasteEin(mx, my);
  /* Der übrige Finger verschiebt ohne Sprung weiter, tippt aber nicht mehr */
  if (bleibt) { bleibt.rolle = 'kamera'; bleibt.nachPinch = true; bleibt.lx = bleibt.x; bleibt.ly = bleibt.y; bleibt.verlauf = []; }
  /* Liegt noch ein dritter Finger auf, wird er nicht wieder lebendig */
}

/** Zoom setzen, der Punkt unter sx, sy bleibt stehen – ohne Grenzen (für das Zurückfedern nach dem Zoomen). */
function zoomeUm(zoom, sx, sy) {
  const vorher = schirmZuWeltGenau(sx, sy);
  kamera.zoom = zoom;
  const nachher = schirmZuWeltGenau(sx, sy);
  kamera.x += vorher.x - nachher.x;
  kamera.y += vorher.y - nachher.y;
}

/** Schirm → Welt ohne Rundung (wie kamera.js schirmZuWelt). */
function schirmZuWeltGenau(sx, sy) {
  return {
    x: kamera.x + (sx * kamera.dpr - kamera.breite / 2) / kamera.zoom,
    y: kamera.y + (sy * kamera.dpr - kamera.hoehe / 2) / kamera.zoom
  };
}

/* ================================================================== Einrasten, Nachlauf, Tasten, Rand: eine Schleife */

/** Zoom auf die nächste ganze Stufe einrasten, um den Punkt sx, sy herum (kurz animiert). */
function rasteEin(sx, sy, ziel) {
  const nach = Math.min(zoomMax(), Math.max(zoomMin(), ziel ?? Math.round(kamera.zoom)));
  if (wenigBewegung || Math.abs(nach - kamera.zoom) < 0.01) { setzeZoom(nach, sx, sy); rast = null; return; }
  rast = { von: kamera.zoom, nach, sx, sy, t0: performance.now() };
  starteSchleife();
}

function beendeRast() {
  setzeZoom(rast.nach, rast.sx, rast.sy);
  rast = null;
}

function starteNachlauf(f) {
  if (wenigBewegung || f.verlauf.length < 2) return;
  const jetzt = performance.now();
  const letzte = f.verlauf[f.verlauf.length - 1];
  if (jetzt - letzte.t > 70) return;                       // zuletzt stillgehalten: kein Nachlauf
  const erste = f.verlauf.find(v => letzte.t - v.t <= 100) || f.verlauf[0];
  const dt = Math.max(16, letzte.t - erste.t);
  let vx = (letzte.x - erste.x) / dt, vy = (letzte.y - erste.y) / dt;
  const v = Math.hypot(vx, vy);
  if (v < NACHLAUF_AB) return;
  if (v > NACHLAUF_MAX) { vx *= NACHLAUF_MAX / v; vy *= NACHLAUF_MAX / v; }
  nachlauf = { vx, vy };
  starteSchleife();
}

function starteSchleife() {
  if (schleifeLaeuft) return;
  schleifeLaeuft = true;
  letzteZeit = performance.now();
  naechstesBild();
}

/* Nächster Schritt mit dem nächsten Bild. Kommt kein Bild (manche Prüfumgebungen zeichnen nicht), springt nach
   50 ms eine Uhr ein – im echten Browser kommt das Bild immer vorher, die Uhr wird dann gelöscht. */
function naechstesBild() {
  let erledigt = false, uhr = 0;
  const lauf = () => { if (erledigt) return; erledigt = true; clearTimeout(uhr); schleife(performance.now()); };
  requestAnimationFrame(lauf);
  uhr = setTimeout(lauf, 50);
}

function schleife(jetzt) {
  const dt = Math.min(50, Math.max(0, jetzt - letzteZeit));
  letzteZeit = jetzt;
  let weiter = false;

  if (rast) {
    const a = Math.min(1, (jetzt - rast.t0) / RAST_DAUER);
    const e = 1 - (1 - a) * (1 - a) * (1 - a);
    if (a >= 1) beendeRast();
    else { zoomeUm(rast.von + (rast.nach - rast.von) * e, rast.sx, rast.sy); weiter = true; }
  }

  if (nachlauf) {
    verschiebe(nachlauf.vx * dt, nachlauf.vy * dt);
    const soll = { x: kamera.x, y: kamera.y };
    if (spiel.z) begrenze(spiel.z);
    /* am Rand der Karte angekommen: in dieser Richtung anhalten */
    if (Math.abs(kamera.x - soll.x) > 0.01) nachlauf.vx = 0;
    if (Math.abs(kamera.y - soll.y) > 0.01) nachlauf.vy = 0;
    const abklingen = Math.exp(-dt / NACHLAUF_ZEIT);
    nachlauf.vx *= abklingen; nachlauf.vy *= abklingen;
    if (Math.hypot(nachlauf.vx, nachlauf.vy) < 0.02) nachlauf = null;
    else weiter = true;
  }

  if (tasten.size) {
    let dx = 0, dy = 0;
    if (tasten.has('links')) dx += 1;
    if (tasten.has('rechts')) dx -= 1;
    if (tasten.has('hoch')) dy += 1;
    if (tasten.has('runter')) dy -= 1;
    const tempo = TASTEN_TEMPO * dt / (dx && dy ? Math.SQRT2 : 1);
    verschiebe(dx * tempo, dy * tempo);
    weiter = true;
  }

  /* Beim Ziehen im Baumodus: am Bildrand läuft die Karte mit */
  for (const f of zeiger.values()) {
    if (f.rolle !== 'bau') continue;
    weiter = true;
    /* freies Bild: unter der oberen Leiste (Bedienung B), über der Bauleiste */
    const b = kamera.breite / kamera.dpr, h = Math.min(kamera.hoehe / kamera.dpr, geste().leisteOben()), o = geste().hudUnten();
    /* Wer nah am Rand ansetzt und an ihm entlang zieht, will nicht rollen (sonst reißt man Reihen ab, die man nie berührt hat):
       Ein Rand zählt erst, wenn der Finger einmal außerhalb war oder deutlich auf ihn zu zieht. */
    const frei = f.raender || (f.raender = {});
    const kraft = (seite, abstand, hin) => {
      if (abstand >= RAND || hin > RAND_HIN) frei[seite] = true;
      return frei[seite] && abstand < RAND ? (1 - Math.max(0, abstand) / RAND) * RAND_TEMPO * dt : 0;
    };
    const dx = kraft('l', f.x, f.sx - f.x) - kraft('r', b - f.x, f.x - f.sx);
    const dy = kraft('o', f.y - o, f.sy - f.y) - kraft('u', h - f.y, f.y - f.sy);
    if (dx || dy) {
      verschiebe(dx, dy);
      if (spiel.z) begrenze(spiel.z);
      geste().ziehe(f.x, f.y);
    }
  }

  if (weiter) naechstesBild();
  else schleifeLaeuft = false;
}

/* ================================================================== Mausrad und Tasten */

function rad(e) {
  e.preventDefault();
  const p = punkt(e);
  const delta = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);
  if (e.ctrlKey) {
    /* Zoomgeste auf dem Touchpad: stufenlos, kurz danach einrasten */
    if (rast) beendeRast();
    setzeZoom(Math.min(zoomMax(), Math.max(zoomMin(), kamera.zoom * Math.exp(-delta * 0.01))), p.x, p.y);
    clearTimeout(radRastUhr);
    radRastUhr = setTimeout(() => rasteEin(p.x, p.y), 180);
    return;
  }
  /* Mausrad: eine ganze Stufe je Rast. Kleine Schritte (Touchpad) sammeln sich, bis es reicht. */
  radSumme += delta;
  if (Math.abs(radSumme) < 40) return;
  const richtung = radSumme < 0 ? 1 : -1;
  radSumme = 0;
  const basis = rast ? rast.nach : Math.round(kamera.zoom);
  radZiel = Math.min(zoomMax(), Math.max(zoomMin(), basis + richtung));
  if (rast) { rast.von = kamera.zoom; rast.t0 = performance.now(); rast.nach = radZiel; rast.sx = p.x; rast.sy = p.y; }
  else rasteEin(p.x, p.y, radZiel);
}

function richtungsTaste(e) {
  switch (e.key) {
    case 'ArrowLeft': case 'a': case 'A': return 'links';
    case 'ArrowRight': case 'd': case 'D': return 'rechts';
    case 'ArrowUp': case 'w': case 'W': return 'hoch';
    case 'ArrowDown': case 's': case 'S': return 'runter';
  }
  return null;
}

function tasteAb(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || istEingabefeld(e.target)) return;
  const r = richtungsTaste(e);
  if (r) { e.preventDefault(); tasten.add(r); starteSchleife(); return; }
  const mitte = () => ({ x: kamera.breite / kamera.dpr / 2, y: kamera.hoehe / kamera.dpr / 2 });
  if (e.key === '+' || e.key === '=') { e.preventDefault(); const m = mitte(); rasteEin(m.x, m.y, (rast ? rast.nach : Math.round(kamera.zoom)) + 1); }
  else if (e.key === '-' || e.key === '_') { e.preventDefault(); const m = mitte(); rasteEin(m.x, m.y, (rast ? rast.nach : Math.round(kamera.zoom)) - 1); }
  else if (e.key === 'Escape' && ui.modus === 'normal' && (ui.auswahl != null || ui.menue)) setzeUi({ auswahl: null, info: false, menue: null });
}

function istEingabefeld(ziel) {
  return !!ziel && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName || ''));
}

/* ================================================================== Tippen */

function tippe(sx, sy, maus) {
  const z = spiel.z;
  if (!z) return;
  if (geste().aktiv()) { geste().tippe(sx, sy, maus); return; }
  if (rodungTippe(sx, sy)) return;                 // Land roden: Seite wählen (ui/rodung.js)
  /* Besucher eines Dorf-Ereignisses (KONZEPT 14.4): seine Karte öffnen */
  if (ereignisBei(z, sx, sy)) { if (tutorialErlaubt('menue', 'ereignis')) setzeUi({ menue: 'ereignis', auswahl: null, info: false }); return; }

  const g = gebaeudeBei(z, sx, sy);
  if (!g) {
    if (ui.auswahl != null || ui.menue) setzeUi({ auswahl: null, info: false, menue: null });
    return;
  }
  if (!tutorialErlaubt('auswahl', g)) return;
  /* Reifes Feld: gleich ernten */
  const def = GEBAEUDE[g.typ];
  if (def?.feld) {
    const f = feldZustand(z, g);
    if (f.phase === 'reif') {
      const r = ernte(z, g.id);
      if (r.ok) {
        schwebe(sx, sy, '+' + r.menge, r.ware, 'gut');
        if (ui.menue) setzeUi({ menue: null });
        return;
      }
      schwebe(sx, sy, grundText(r), null, 'schlecht');       // z. B. Lager voll: Karte zeigt dann den Rest
    }
  }
  setzeUi(ui.auswahl === g.id ? { menue: null } : { auswahl: g.id, info: false, menue: null });
}

/** Kleine Zahl, die am Finger aufsteigt und verschwindet (Ernte, Absage). */
function schwebe(sx, sy, inhalt, ware, art) {
  const ziel = document.getElementById('ui') || document.body;
  const r = leinwand.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'bau-schwebe ' + art;
  d.style.left = (r.left + sx) + 'px';
  d.style.top = (r.top + sy) + 'px';
  if (ware) { const i = document.createElement('img'); i.src = symbolUrl(ware); i.alt = ''; d.appendChild(i); }
  const s = document.createElement('span');
  s.textContent = inhalt;
  d.appendChild(s);
  ziel.appendChild(d);
  setTimeout(() => d.remove(), art === 'gut' ? 1100 : 1800);
}

/* ================================================================== Mauszeiger und Browser-Gesten */

/** Mauszeiger passend zur Lage: greifen beim Ziehen, Hand über dem Geist, Fadenkreuz im Linienmodus. */
function setzeZeiger(maus) {
  if (!leinwand) return;
  const ziehen = [...zeiger.values()].some(f => f.rolle === 'kamera' || f.rolle === 'pinch' || f.rolle === 'bau');
  const c = ziehen ? 'grabbing' : geste().linienModus() ? 'crosshair'
    : maus && geste().ueberGeist(maus.x, maus.y) ? 'grab' : '';
  if (leinwand.style.cursor !== c) leinwand.style.cursor = c;
}

function sperreBrowserGesten() {
  /* Safari: Seitenzoom mit zwei Fingern */
  for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
  /* Doppeltipp-Zoom, Kontextmenü, Markieren – außer in Eingabefeldern (Spielstand einfügen) */
  document.addEventListener('dblclick', e => { if (!istEingabefeld(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (!istEingabefeld(e.target)) e.preventDefault(); });
  document.addEventListener('selectstart', e => { if (!istEingabefeld(e.target)) e.preventDefault(); });
  /* Auf der Welt nie eine Browser-Geste (Lupe, Doppeltipp); Zeigerereignisse kommen trotzdem */
  leinwand.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  /* Gummiband der Seite: Wischen nur dort erlauben, wo wirklich etwas rollt (Listen in Fenstern) */
  let darfRollen = false;
  document.addEventListener('touchstart', e => { darfRollen = e.touches.length === 1 && rolltDarin(e.target); }, { passive: true });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !darfRollen) e.preventDefault(); }, { passive: false });
}

/** Liegt das Ziel in etwas, das selbst rollen kann (oder in einem Eingabefeld)? */
function rolltDarin(ziel) {
  for (let n = ziel; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
    if (istEingabefeld(n)) return true;
    const s = getComputedStyle(n);
    if ((/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) ||
        (/(auto|scroll)/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1)) return true;
  }
  return false;
}
