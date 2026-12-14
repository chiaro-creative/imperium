/* Entwicklerwerkzeug: zum Durchschauen und Prüfen, nicht für normale Spieler.

   Einschalten (bleibt auf dem Gerät gemerkt):
     - Adresse mit ?dev öffnen (?dev=0 schaltet es wieder aus), oder
     - im Menü fünfmal schnell auf die unterste Zeile „Imperium · Meilenstein 1“ tippen (an und aus).
     Auf dem iPhone hat die App vom Home-Bildschirm einen eigenen Speicher: dort geht es nur über das Menü.

   Dann steht links ein kleiner Knopf „DEV“. Er öffnet:
     Zeit       Tag, Jahreszeit, Uhrzeit · Tempo 1× bis 60× · Pause
     Vorspulen  +1 Stunde, +½ Tag, +1 Tag, +1 Jahreszeit
     Zurück     −1 Stunde, −1 Tag und eine Zeitleiste: Jede Spielstunde wird der Stand gemerkt (nur im Speicher
                dieser Sitzung, nicht im Spielstand). Zurückspringen verwirft, was danach kam.
     Abkürzung  Lager füllen · Baustellen sofort fertig · Vorgeschichte ansehen · Neues Spiel ohne Rückfrage */

import { spiel, setzeZustand } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { spuleVor } from '../kern/spiel.js';
import { TAKTE_PRO_TAG, zeitInfo, uhrzeitText } from '../kern/zeit.js';
import { neuerZustand } from '../kern/zustand.js';
import { loesche } from '../kern/speicher.js';
import { ZEIT } from '../daten/zeit.js';
import { WAREN_IDS } from '../daten/waren.js';
import { kapazitaet, platz } from '../dorf/lager.js';
import { ui, setzeUi } from './uizustand.js';
import { el } from './dom.js';
import { melde, leereMeldungen } from './meldungen.js';
import { spieleVorgeschichte } from '../intro/intro.js';

const SCHLUESSEL = 'imperium-dev';
const STUNDE = Math.round(TAKTE_PRO_TAG * ZEIT.nachtAb / 15);      // eine Spielstunde am Tag (6–21 Uhr) in Takten
const SPRUENGE = [['+1 Std', STUNDE], ['+½ Tag', TAKTE_PRO_TAG / 2], ['+1 Tag', TAKTE_PRO_TAG], ['+1 Jahreszeit', TAKTE_PRO_TAG * ZEIT.tageProJahreszeit]];
const TEMPI = [1, 2, 5, 20, 60];
const MAX_STAENDE = 300;

let wurzel = null, panel = null, an = false;
let staende = [];          // [{ takt, json }] alt → neu
let springt = false;

function istAn() {
  try { return localStorage.getItem(SCHLUESSEL) === '1'; } catch { return false; }
}
function merke(wert) {
  try { if (wert) localStorage.setItem(SCHLUESSEL, '1'); else localStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Schaltet das Werkzeug an oder aus (Menü: fünfmal tippen). */
export function schalteEntwickler() {
  an = !an;
  merke(an);
  zeigeKnopf();
  melde(an ? 'Entwicklerwerkzeug an (Knopf „DEV“ links)' : 'Entwicklerwerkzeug aus', 'info');
}

export function starteEntwickler(uiEl) {
  const p = new URLSearchParams(location.search);
  if (p.has('dev')) merke(p.get('dev') !== '0');
  an = istAn();
  wurzel = el('div', 'dev');
  uiEl.appendChild(wurzel);
  zeigeKnopf();

  /* Jede Spielstunde den Stand merken */
  setInterval(() => { if (an && !springt) merkeStand(false); }, 400);
  bus.an('spiel-geladen', () => { if (!springt) staende = []; merkeStand(true); });
  merkeStand(true);
}

function merkeStand(immer) {
  const z = spiel.z;
  if (!z) return;
  const letzter = staende[staende.length - 1];
  if (!immer && letzter && z.zeit.takt - letzter.takt < STUNDE) return;
  if (letzter && letzter.takt === z.zeit.takt) return;
  staende.push({ takt: z.zeit.takt, json: JSON.stringify(z) });
  /* Zu viele: ältere Stunden ausdünnen, nur je Tag den ersten Stand behalten */
  if (staende.length > MAX_STAENDE) {
    const grenze = staende[staende.length - 1].takt - TAKTE_PRO_TAG * 2;
    const neu = [];
    let tag = -1;
    for (const s of staende) {
      const t = Math.floor(s.takt / TAKTE_PRO_TAG);
      if (s.takt >= grenze || t !== tag) neu.push(s);
      tag = t;
    }
    staende = neu.slice(-MAX_STAENDE);
  }
}

function zeigeKnopf() {
  wurzel.textContent = '';
  panel = null;
  if (!an) return;
  const k = el('button', 'dev-knopf', 'DEV');
  k.type = 'button';
  k.setAttribute('aria-label', 'Entwicklerwerkzeug öffnen');
  k.addEventListener('click', () => (panel ? schliesse() : oeffne()));
  wurzel.appendChild(k);
}

function schliesse() { panel?.remove(); panel = null; }

function knopf(beschriftung, beiTipp, klasse = '') {
  const b = el('button', 'dev-b ' + klasse, beschriftung);
  b.type = 'button';
  b.addEventListener('click', beiTipp);
  return b;
}

function zeitText(takt) {
  const z = { zeit: { takt } };
  const i = zeitInfo(z);
  return `Jahr ${i.jahr} · ${i.jahreszeitName} Tag ${i.tag} · ${uhrzeitText(z)}`;
}

function oeffne() {
  panel = el('div', 'dev-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Entwicklerwerkzeug');
  const kopf = el('div', 'dev-kopf');
  kopf.append(el('strong', '', 'Entwickler'), knopf('✕', schliesse, 'dev-zu'));
  const zeit = el('p', 'dev-zeit');

  const tempo = el('div', 'dev-reihe');
  for (const t of TEMPI) tempo.appendChild(knopf(t + '×', () => setzeUi({ tempo: t, pause: false }), 'dev-tempo'));
  tempo.appendChild(knopf('Pause', () => setzeUi({ pause: !ui.pause }), 'dev-pause'));

  const vor = el('div', 'dev-reihe');
  for (const [name, n] of SPRUENGE) vor.appendChild(knopf(name, () => springe(n)));

  const zurueck = el('div', 'dev-reihe');
  zurueck.append(knopf('−1 Std', () => zurueckUm(STUNDE)), knopf('−1 Tag', () => zurueckUm(TAKTE_PRO_TAG)));
  const leiste = el('div', 'dev-leiste');

  const mehr = el('div', 'dev-reihe');
  mehr.append(
    knopf('Lager füllen', fuelleLager),
    knopf('Baustellen fertig', bausteFertig),
    knopf('Vorgeschichte', () => { schliesse(); spieleVorgeschichte(); }),
    knopf('Neues Spiel', neuesSpiel, 'dev-gefahr')
  );

  panel.append(kopf, zeit, el('h3', '', 'Tempo'), tempo, el('h3', '', 'Vorspulen'), vor,
    el('h3', '', 'Zurückspulen'), zurueck, leiste, el('h3', '', 'Abkürzungen'), mehr);
  wurzel.appendChild(panel);

  let stand = '';
  const erneuere = () => {
    if (!panel) { clearInterval(uhr); return; }
    const z = spiel.z;
    zeit.textContent = zeitText(z.zeit.takt) + (springt ? ' · spult …' : '');
    for (const b of tempo.querySelectorAll('.dev-tempo')) b.classList.toggle('an', b.textContent === ui.tempo + '×' && !ui.pause);
    tempo.querySelector('.dev-pause').classList.toggle('an', ui.pause);
    /* Zeitleiste: neueste oben, nur neu bauen, wenn sich etwas geändert hat */
    const s = staende.length + '|' + (staende[staende.length - 1]?.takt ?? '');
    if (s === stand) return;
    stand = s;
    leiste.textContent = '';
    for (let i = staende.length - 1; i >= 0; i--) {
      const st = staende[i];
      if (st.takt === z.zeit.takt) continue;
      leiste.appendChild(knopf(zeitText(st.takt), () => stelleHer(i), 'dev-stand'));
    }
    if (!leiste.childElementCount) leiste.appendChild(el('p', 'dev-leer', 'Noch keine früheren Stände – jede Spielstunde kommt einer dazu.'));
  };
  erneuere();
  const uhr = setInterval(erneuere, 300);
}

/** Vorspulen in Stücken, damit das Bild nicht einfriert. */
async function springe(n) {
  if (springt) return;
  springt = true;
  merkeStand(true);
  const pauseVorher = ui.pause;
  ui.pause = true;
  const z = spiel.z;
  try {
    for (let rest = n; rest > 0; rest -= 600) {
      spuleVor(z, Math.min(600, rest));
      await new Promise(r => setTimeout(r, 0));
    }
  } catch (f) { console.error('Vorspulen', f); }
  ui.pause = pauseVorher;
  springt = false;
  merkeStand(true);
  bus.melde('speichern');
}

function zurueckUm(takte) {
  const ziel = spiel.z.zeit.takt - takte;
  let i = -1;
  for (let k = staende.length - 1; k >= 0; k--) if (staende[k].takt <= ziel) { i = k; break; }
  if (i < 0) i = 0;
  if (!staende.length || staende[i].takt >= spiel.z.zeit.takt) { melde('So weit zurück gibt es keinen Stand.', 'info'); return; }
  stelleHer(i);
}

function stelleHer(i) {
  const st = staende[i];
  if (!st) return;
  springt = true;
  staende = staende.slice(0, i + 1);
  leereMeldungen();
  setzeUi({ menue: null, auswahl: null, modus: 'normal', bauTyp: null, versetzeId: null, vorschau: null });
  setzeZustand(JSON.parse(st.json));
  springt = false;
  bus.melde('speichern');
  melde('Zurück auf ' + zeitText(st.takt), 'info');
}

function fuelleLager() {
  const z = spiel.z;
  const kap = kapazitaet(z);
  for (const w of WAREN_IDS) {
    if (platz(z, w) === Infinity) z.lager[w] = (z.lager[w] || 0) + 500;
    else z.lager[w] = Math.max(z.lager[w] || 0, kap);
  }
  melde('Lager gefüllt', 'gut');
}

function bausteFertig() {
  const z = spiel.z;
  let n = 0;
  for (const g of z.gebaeude) if (g.status !== 'aktiv') { g.rest = 1; n++; }
  if (n) spuleVor(z, 1);
  melde(n ? n + ' Baustelle(n) fertig' : 'Keine Baustellen', 'info');
}

async function neuesSpiel() {
  await loesche();
  schliesse();
  leereMeldungen();
  setzeUi({ menue: null, auswahl: null, modus: 'normal', bauTyp: null, versetzeId: null, vorschau: null, pause: false });
  setzeZustand(neuerZustand(Math.floor(Math.random() * 2147483647)));
  bus.melde('speichern');
}
