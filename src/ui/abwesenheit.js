/* Während du weg warst (KONZEPT 14.7): Rückkehr erkennen, nachholen ohne das Handy zu blockieren, Fenster zeigen.
   Die Regeln stehen in kern/abwesenheit.js und doku/abwesenheit.md.

   Ablauf: main.js merkt beim Verstecken/Schließen den Zeitpunkt (merkeAbreise) und speichert. Wird die Seite wieder
   sichtbar oder startet das Spiel mit einem geladenen Stand, wird die Zeit verbraucht (rueckkehr) und nachgeholt.
   Das Nachholen läuft in Stücken von höchstens STUECK_MS Millisekunden; dauert es länger als ein Stück, steht
   „Einen Moment …“ da. Solange nachgeholt wird oder das Fenster offen ist, steht die Spielzeit (haeltAn).
   Meldungen werden in dieser Zeit gesammelt (wie beim Schlafen) und nach dem Fenster gezeigt, Töne schweigen.

   Prüfen: ?pruef&szene=voll&weg=<minuten> (in ?pruef sonst nie). Zum Nachsehen: window.spiel.abwesenheit(minuten). */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { beginneNachholen, rueckkehr, kannNachholen } from '../kern/abwesenheit.js';
import { el, knopf, symbolBild } from './dom.js';
import { text } from '../texte.js';
import { sammleMeldungen, zeigeGesammelte } from './meldungen.js';

/* Tipps zu Tages- und Jahreszeit, die während des Nachholens anfielen, sind bei der Rückkehr überholt */
const VERALTET = ['nacht', 'jahreszeit'];
import { tutorialLaeuft } from './tutorial.js';

const STUECK_MS = 12;            // so lange rechnet ein Stück höchstens, dann darf die Seite wieder zeichnen
const PROBE = 200;               // Takte im ersten Stück, daraus wird das Tempo gemessen

let ebene = null, kasten = null;
let auftrag = null;              // laufendes Nachholen
let offen = false;               // Fenster offen

/** Steht die Spielzeit wegen des Nachholens oder des Fensters? (main.js) */
export function abwesenheitHaeltAn() { return !!auftrag || offen; }

/** Einmal beim Start, nach starteHud. pruef: ?pruef (dann nie von selbst), wegMinuten: Prüf-Adresse &weg= */
export function starteAbwesenheit(uiEl, { pruef = false, wegMinuten = null } = {}) {
  const hud = uiEl.querySelector('.hud') || uiEl;
  ebene = el('div', 'abw-ebene');
  ebene.hidden = true;
  hud.appendChild(ebene);

  if (pruef) {
    const min = Number(wegMinuten);
    if (wegMinuten != null && Number.isFinite(min)) setTimeout(() => pruefNachholen(min * 60), 0);
  } else {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) zurueck(); });
    setTimeout(zurueck, 0);            // Start mit geladenem Stand
  }
  window.spiel && (window.spiel.abwesenheit = minuten => pruefNachholen(minuten * 60));
}

/* Prüfen: so tun, als wäre die Einführung vorbei (Prüfszenen haben keinen Stand der Bedienung). */
function pruefNachholen(sekunden) {
  const z = spiel.z;
  if (!z) return;
  if (!z.statistik) z.statistik = {};
  const st = z.statistik.bedienung || (z.statistik.bedienung = {});
  st.begruesst = 1;
  if (typeof st.tutorial === 'number' || st.tutorial == null) st.tutorial = 'fertig';
  holeNachInStuecken(sekunden);
}

function zurueck() {
  const z = spiel.z;
  if (!z || auftrag) return;
  const sekunden = rueckkehr(z);               // verbraucht den gemerkten Zeitpunkt – auch wenn nichts nachgeholt wird
  if (sekunden <= 0 || tutorialLaeuft()) return;
  holeNachInStuecken(sekunden);
}

function holeNachInStuecken(sekunden) {
  const z = spiel.z;
  if (!z || auftrag || !kannNachholen(z).ok) return;
  const a = beginneNachholen(z, sekunden);
  if (!a) return;
  auftrag = a;
  sammleMeldungen();
  const beginn = performance.now();
  a.schritt(Math.min(PROBE, a.rest));
  let jeMs = PROBE / Math.max(0.05, performance.now() - beginn);      // Takte je Millisekunde auf diesem Gerät
  const weiter = () => {
    if (auftrag !== a) return;
    const t0 = performance.now(), n = Math.max(50, Math.floor(jeMs * STUECK_MS));
    const fertig = a.schritt(n);
    jeMs = n / Math.max(0.05, performance.now() - t0);                 // nachmessen: das Tempo schwankt (Zuzug, Wege)
    if (fertig) beende(a);
    else setTimeout(weiter, 0);
  };
  /* Reicht ein Stück (schnelles Gerät, kurze Abwesenheit), ist es sofort fertig – sonst „Einen Moment …“ */
  if (a.rest <= Math.floor(jeMs * STUECK_MS)) { a.schritt(a.rest); beende(a); return; }
  zeigeMoment();
  setTimeout(weiter, 0);
}

function beende(a) {
  const r = a.ende();
  auftrag = null;
  bus.melde('speichern');                       // sofort sichern: wer jetzt abstürzt, bekommt die Zeit nicht doppelt
  if (r.takte > 0 && r.nennenswert) zeigeFenster(r);
  else { schliesse(); zeigeGesammelte(VERALTET); }
}

function leere() {
  ebene.textContent = '';
  ebene.classList.remove('rechnet');
  kasten = el('div', 'abw-kasten');
  kasten.setAttribute('role', 'dialog');
  kasten.setAttribute('aria-modal', 'true');
  ebene.appendChild(kasten);
  ebene.hidden = false;
}

/* Solange gerechnet wird, deckt das Blatt alles zu: Sonst rasen im Bild Tag und Nacht vorbei, während die Uhr oben nur
   ab und zu nachspringt. Danach passen Uhr und Bild wieder zusammen. */
function zeigeMoment() {
  leere();
  ebene.classList.add('rechnet');
  kasten.classList.add('abw-moment');
  kasten.append(el('h2', 'abw-titel', text('abw.moment')), el('p', 'abw-klein', text('abw.moment-klein')));
}

function zeigeFenster(r) {
  leere();
  offen = true;
  const kopf = el('header', 'abw-kopf');
  kopf.append(symbolBild('zeit', 32), el('h2', 'abw-titel', text('abw.titel')));
  const liste = el('ul', 'abw-liste');
  r.zeilen.forEach((z, i) => {
    const li = el('li', 'abw-zeile' + (i === 0 ? ' abw-dauer' : ''));
    li.append(symbolBild(r.symbole?.[i] || 'ok', 24), el('span', 'abw-text', z));
    liste.appendChild(li);
  });
  const weiter = knopf('knopf-haupt abw-weiter', text('abw.weiter'), null, () => { schliesse(); zeigeGesammelte(VERALTET); });
  kasten.append(kopf, liste, weiter);
  setTimeout(() => weiter.focus?.({ preventScroll: true }), 0);
}

function schliesse() {
  offen = false;
  if (!ebene) return;
  ebene.hidden = true;
  ebene.textContent = '';
}
