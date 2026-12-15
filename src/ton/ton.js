/* Der Ton des Spiels: Musik, Soundeffekte und Umgebung. Alles entsteht im Gerät (Web Audio), es gibt keine Tondateien.

     Musik      komponist.js erfindet Stücke, klang.js spielt sie. Die Stimmung folgt dem Spiel:
                Jahreszeit am Tag, Nacht, angekündigter Überfall (Gefahr), Vorgeschichte; auf der Weltkarte kommt
                die Schicht „episch“ (Trommel, tiefe Fläche) dazu. Zwischen den Stücken ist Stille – wie in Anno
                soll die Musik kommen und gehen und nie dudeln.
     Effekte    effekte.js, ausgelöst von den Ereignissen der Spiellogik (kern/bus.js) und vom Tippen auf Knöpfe
     Umgebung   Vögel am Tag, Grillen in der Nacht, Wind im Winter (gehört zum Schalter „Geräusche“)

   Browser lassen Ton erst nach der ersten Berührung zu: Bis dahin ist alles still. Ist die Seite nicht zu sehen,
   ruht der Ton. Am iPhone schweigt er außerdem, solange der Schalter an der Seite auf „lautlos“ steht.
   Einstellungen (Musik an/aus, Geräusche an/aus) liegen je Gerät im Browser-Speicher, nicht im Spielstand. */

import { bus } from '../kern/bus.js';
import { spiel } from '../kern/aktuell.js';
import { zeitInfo } from '../kern/zeit.js';
import { ueberfallInfo } from '../welt/welt.js';
import { komponiere } from './komponist.js';
import { spieleNote, hall, wind, ton as kurzTon } from './klang.js';
import { EFFEKTE, ABSTAND, EREIGNIS_EFFEKT } from './effekte.js';
import { wirdNachgeholt } from '../kern/abwesenheit.js';

/* Was die Oberfläche beisteuert (hud.js füllt das): Ist die Weltkarte offen? Läuft die Vorgeschichte? */
export const tonHaken = { welt: () => false, geschichte: () => false };

const SCHLUESSEL = 'imperium-ton';
export const tonStand = { musik: true, effekte: true };
try {
  const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null');
  if (roh && typeof roh === 'object') { tonStand.musik = roh.musik !== false; tonStand.effekte = roh.effekte !== false; }
} catch { /* kein Speicher: Vorgaben */ }

const PEGEL = { musik: 0.85, effekte: 0.9, umgebung: 0.8, hallMusik: 0.34, hallEffekte: 0.16, gesamt: 0.9 };

let c = null, graph = null, windTon = null;

/** Baut die Mischung in einem Audio-Kontext: Musik und Effekte, beide mit etwas Raumklang, dann ein sanfter Begrenzer.
    Auch für das Messen ohne Lautsprecher (OfflineAudioContext). */
export function baueGraph(ctx) {
  const musik = ctx.createGain(), effekte = ctx.createGain(), umgebung = ctx.createGain(), gesamt = ctx.createGain();
  const raum = hall(ctx), hallM = ctx.createGain(), hallE = ctx.createGain(), grenze = ctx.createDynamicsCompressor();
  musik.gain.value = PEGEL.musik; effekte.gain.value = PEGEL.effekte; umgebung.gain.value = PEGEL.umgebung;
  hallM.gain.value = PEGEL.hallMusik; hallE.gain.value = PEGEL.hallEffekte; gesamt.gain.value = PEGEL.gesamt;
  grenze.threshold.value = -12; grenze.knee.value = 10; grenze.ratio.value = 5; grenze.attack.value = 0.005; grenze.release.value = 0.25;
  musik.connect(gesamt); musik.connect(hallM); hallM.connect(raum);
  effekte.connect(gesamt); effekte.connect(hallE); hallE.connect(raum);
  umgebung.connect(effekte);
  raum.connect(gesamt); gesamt.connect(grenze); grenze.connect(ctx.destination);
  return { musik, effekte, umgebung, gesamt };
}

/** Spielt einen Takt eines Stücks ab der Zeit t. episch = die Schicht mit Trommel und Fläche auch außerhalb der C-Teile. */
export function spieleTakt(ctx, ziel, stueck, takt, t, episch = false) {
  for (const n of takt.noten) {
    if (n.e && !episch) continue;
    spieleNote(ctx, ziel, stueck.laut === 1 ? n : { ...n, l: n.l * stueck.laut }, Math.max(0, t + n.z * stueck.achtel), stueck.achtel);
  }
}

/* ------------------------------------------------------------------ Musik */

let stueck = null, taktNr = 0, naechste = 0, saat = (Date.now() % 90000) + 1;
const SOFORT = new Set(['gefahr', 'geschichte']);       // diese Stimmungen warten nicht auf das Ende eines Bogens

/** Die Stimmung, die jetzt zum Spiel passt. */
export function stimmung() {
  try {
    if (tonHaken.geschichte()) return 'geschichte';
    const z = spiel.z;
    if (!z) return 'fruehling';
    if (ueberfallInfo(z)) return 'gefahr';
    const zi = zeitInfo(z);
    if (zi.nacht) return 'nacht';
    return ['fruehling', 'sommer', 'herbst', 'winter'][zi.jahreszeit] || 'fruehling';
  } catch { return 'fruehling'; }
}

function planeMusik() {
  if (!c || c.state !== 'running' || !tonStand.musik) return;
  const jetzt = c.currentTime;
  if (naechste < jetzt) naechste = jetzt + 0.15;
  let runden = 0;
  while (naechste < jetzt + 0.6 && runden++ < 8) {
    const soll = stimmung(), episch = !!tonHaken.welt();
    const wechsel = stueck && soll !== stueck.stimmung &&
      (SOFORT.has(soll) || SOFORT.has(stueck.stimmung) || taktNr % 4 === 0 || stueck.takte[taktNr]?.teil === 'pause');
    if (!stueck || taktNr >= stueck.takte.length || wechsel) { stueck = komponiere(soll, ++saat); taktNr = 0; }
    const takt = stueck.takte[taktNr];
    if (takt.teil === 'pause' && episch) { taktNr = stueck.takte.length; continue; }     // auf der Karte keine Stille
    spieleTakt(c, graph.musik, stueck, takt, naechste, episch);
    naechste += 8 * stueck.achtel;
    taktNr++;
  }
}

/* ------------------------------------------------------------------ Effekte */

const zuletzt = {};
let jeAufgabe = 0;

/** Spielt einen Effekt aus effekte.js (Name), wenn Geräusche an sind und der Ton schon geweckt ist. */
export function spiele(name) {
  if (!name || !EFFEKTE[name] || !c || c.state !== 'running' || !tonStand.effekte) return;
  if (wirdNachgeholt()) return;                       // Während du weg warst: beim Nachholen kein Ton (KONZEPT 14.7)
  const jetzt = c.currentTime;
  if (zuletzt[name] != null && jetzt - zuletzt[name] < (ABSTAND[name] ?? 0.2)) return;
  /* Beim Schlafen und Vorspulen kommen viele Ereignisse in einem Rutsch: höchstens zwei Klänge davon */
  if (name !== 'tipp') {
    if (jeAufgabe >= 2) return;
    if (jeAufgabe++ === 0) setTimeout(() => { jeAufgabe = 0; }, 0);
  }
  zuletzt[name] = jetzt;
  try { EFFEKTE[name](c, graph.effekte, jetzt + 0.01); } catch (fehler) { console.warn('Ton:', fehler); }
}

/* ------------------------------------------------------------------ Umgebung */

let naechsterVogel = 0, naechsteGrille = 0;

function seite(wo) {
  if (!c.createStereoPanner) return graph.umgebung;
  const p = c.createStereoPanner();
  p.pan.value = wo;
  p.connect(graph.umgebung);
  return p;
}

function vogel(t) {
  const aus = seite(Math.random() * 1.6 - 0.8), grund = 2600 + Math.random() * 1700, rufe = 2 + Math.floor(Math.random() * 4);
  const auf = Math.random() < 0.6;
  for (let i = 0; i < rufe; i++) {
    const f = grund * (1 + (Math.random() - 0.5) * 0.12);
    kurzTon(c, aus, t + i * (0.1 + Math.random() * 0.03), f, f * (auf ? 1.28 : 0.8), 0.07, 0.02);
  }
}

function grille(t) {
  const aus = seite(Math.random() * 1.6 - 0.8), f = 4100 + Math.random() * 500;
  for (let i = 0; i < 3; i++) kurzTon(c, aus, t + i * 0.045, f, f, 0.03, 0.011);
}

function umgebungsTakt() {
  if (!c || c.state !== 'running' || !graph) return;
  const z = spiel.z, t = c.currentTime;
  const an = tonStand.effekte && z && !tonHaken.geschichte();
  let zi = null;
  try { zi = an ? zeitInfo(z) : null; } catch { zi = null; }
  const winter = zi && zi.jahreszeit === 3, karte = !!tonHaken.welt();
  if (windTon) windTon.regler.setTargetAtTime(!zi ? 0 : winter ? 0.05 : karte ? 0.02 : zi.nacht ? 0.012 : 0.005, t, 1.5);
  if (!zi || karte || winter) return;
  if (!zi.nacht && t >= naechsterVogel) {
    vogel(t + 0.05);
    naechsterVogel = t + (2.5 + Math.random() * 6) * (zi.jahreszeit === 2 ? 1.8 : 1);
  }
  if (zi.nacht && t >= naechsteGrille) {
    grille(t + 0.05);
    naechsteGrille = t + 0.8 + Math.random() * 1.7;
  }
}

/* ------------------------------------------------------------------ An, aus, wecken */

function wecke() {
  if (!tonStand.musik && !tonStand.effekte) return;
  if (!c) {
    const Art = window.AudioContext || window.webkitAudioContext;
    if (!Art) return;
    try {
      c = new Art();
      graph = baueGraph(c);
      windTon = wind(c, graph.umgebung);
      if (!tonStand.musik) graph.musik.gain.value = 0;
    } catch (fehler) { console.warn('Ton:', fehler); c = null; return; }
  }
  if (c.state !== 'running' && !document.hidden) c.resume().catch(() => {});
}

/** Stellt Musik und Geräusche an oder aus und merkt es sich auf diesem Gerät. Beispiel: setzeTon({ musik: false }) */
export function setzeTon(aenderung) {
  if ('musik' in aenderung) tonStand.musik = !!aenderung.musik;
  if ('effekte' in aenderung) tonStand.effekte = !!aenderung.effekte;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(tonStand)); } catch { /* dann eben nur für diese Sitzung */ }
  wecke();
  if (c && graph) {
    graph.musik.gain.setTargetAtTime(tonStand.musik ? PEGEL.musik : 0, c.currentTime, 0.12);
    if (tonStand.musik && 'musik' in aenderung) { stueck = null; naechste = 0; }       // neu ansetzen
  }
  bus.melde('ton-geaendert', tonStand);
}

/** Zum Nachsehen beim Prüfen: läuft der Ton, welche Stimmung spielt gerade? */
export function tonZustand() {
  return { kontext: c ? c.state : 'keiner', stimmung: stueck ? stueck.stimmung : null, takt: taktNr, teil: stueck?.takte[Math.max(0, taktNr - 1)]?.teil ?? null, soll: stimmung() };
}

/** Einmal beim Start: hängt den Ton an Ereignisse, Berührungen und die Sichtbarkeit der Seite. */
export function starteTon() {
  if (typeof window === 'undefined') return;
  for (const art of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(art, wecke, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!c) return;
    if (document.hidden) c.suspend().catch(() => {});
    else if (tonStand.musik || tonStand.effekte) c.resume().catch(() => {});
  });
  for (const ereignis in EREIGNIS_EFFEKT) {
    const eff = EREIGNIS_EFFEKT[ereignis];
    bus.an(ereignis, daten => spiele(typeof eff === 'function' ? eff(daten) : eff));
  }
  bus.an('geschlafen', () => spiele('morgen'));
  bus.an('spiel-geladen', () => { stueck = null; });
  /* Tippen auf Knöpfe */
  document.addEventListener('click', e => { if (e.target?.closest?.('button')) spiele('tipp'); }, true);
  setInterval(planeMusik, 150);
  setInterval(umgebungsTakt, 400);
}
