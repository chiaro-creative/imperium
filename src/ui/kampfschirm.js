/* Der Kampf als eigener Bildschirm: Man sieht den Angriff auf die fremde Siedlung und hat zwei Befehle, jeden nur
   einmal – „Helfer nachschicken“ (die Reserve) und „Rückzug“ (KONZEPT 6.4).

   Ablauf: Die Armee kommt an (Ereignis 'feldzug-angekommen') → dieser Bildschirm übernimmt den Kampf und öffnet sich.
   Erst eine Karte mit dem, was man wissen muss, und dem Knopf „Angriff“. Dann laufen die Runden des Gefechts
   (welt/kampf.js), jede RUNDE_S Sekunden lang; die Szene (grafik/kampfszene.js) zeigt, was die Rechnung ergibt.
   Am Ende steht das Ergebnis, „Zurück ins Dorf“ schließt. Das Dorf läuft dahinter weiter, gezeichnet wird es nicht.
   Wird mitten im Kampf neu geladen, öffnet sich der Bildschirm wieder und der Kampf beginnt von vorn (gleicher Zufall).

   Prüfen: ?pruef&szene=voll&kampf[=formation]&volk=etrusker&wachen=9&bogen=0&speer=0&reserve=3&gegner=14&kampftempo=1
           window.kampf = { stand(), angriff(), reserve(), rueckzug() } */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { erzeugeEinwohner } from '../kern/zustand.js';
import { KACHEL } from '../kern/konstanten.js';
import { EINHEITEN, leuteJe } from '../daten/einheiten.js';
import { WELT, FORMATIONEN } from '../daten/welt.js';
import { beginneGefecht, beendeGefecht, feldzugInfo, schickeArmee } from '../welt/welt.js';
import { gefechtRunde, sendeReserve, zieheZurueck, soldatenIn } from '../welt/kampf.js';
import { textWelt } from '../welt/texte-welt.js';
import {
  neueSzene, szeneStart, szeneSoll, szeneReserve, szeneEreignis, szeneEnde, szeneSchritt, zeichneSzene, szeneStand
} from '../grafik/kampfszene.js';
import { el, knopf, setzeText } from './dom.js';
import { warenText } from './format.js';

const TW = textWelt;
const RUNDE_S = 10;          // Sekunden je Runde
const ANLAUF_S = 1.6;        // nach „Angriff“: so lange laufen die Reihen aufeinander zu
const FINALE_S = 3.4;        // nach dem Ende: Flucht oder Sturm, dann das Ergebnis

let schirm = null, leinwand = null, hudEl = null;
let kopf, balkenE, balkenG, zahlE, zahlG, nameG, rundeEl, ereignisEl, knopfReserve, knopfRueckzug, karte;
let K = null;                // laufender Kampf: { G, S, phase, zeit, rundeZeit, vorE, vorG, … }
let letzte = 0, zeit = 0, tempo = 1, ereignisBis = 0, sicherBis = 0;

export function kampfschirmOffen() { return !!K; }

export function starteKampfschirm(uiEl) {
  hudEl = uiEl.querySelector('.hud') || uiEl;
  schirm = el('div', 'kampfschirm');
  schirm.hidden = true;
  leinwand = document.createElement('canvas');
  leinwand.className = 'kampf-bild';

  kopf = el('div', 'kampf-kopf');
  const seite = (klasse, name) => {
    const s = el('div', 'kampf-seite ' + klasse), n = el('span', 'kampf-name', name), z = el('span', 'kampf-zahl', '');
    const b = el('div', 'kampf-balken'), f = el('span', 'kampf-fuellung');
    b.appendChild(f); s.append(n, b, z);
    return { s, n, z, f };
  };
  const e = seite('eigen', TW('kampf.du')), g = seite('gegner', '');
  balkenE = e.f; zahlE = e.z; balkenG = g.f; zahlG = g.z; nameG = g.n;
  rundeEl = el('div', 'kampf-runde', '');
  kopf.append(e.s, rundeEl, g.s);
  ereignisEl = el('div', 'kampf-ereignis', '');
  ereignisEl.hidden = true;

  knopfRueckzug = knopf('kampf-knopf kampf-rueckzug', TW('kampf.knopf-rueckzug'), null, tippeRueckzug);
  knopfReserve = knopf('knopf-haupt kampf-knopf kampf-reserve', TW('kampf.knopf-reserve'), 'armee', tippeReserve);
  knopfReserve.appendChild(el('small', 'kampf-knopf-klein', ''));
  karte = el('div', 'kampf-karte');
  schirm.append(leinwand, kopf, ereignisEl, knopfRueckzug, knopfReserve, karte);
  for (const art of ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart']) schirm.addEventListener(art, ev => ev.stopPropagation());
  hudEl.appendChild(schirm);

  /* Die Armee steht vor der Siedlung: übernehmen und zusehen */
  bus.an('feldzug-angekommen', d => { d.uebernimm(); setTimeout(oeffne, 0); });
  bus.an('spiel-geladen', () => { schliesse(); setTimeout(oeffne, 0); });
  setTimeout(oeffne, 0);                     // Spielstand mitten im Kampf geladen

  const param = new URLSearchParams(location.search);
  if (param.has('pruef')) {
    tempo = Number(param.get('kampftempo')) || 1;
    window.kampf = {
      stand: () => K ? { phase: K.phase, runde: K.G.runde, fertig: K.G.fertig, sieg: K.G.sieg, reserve: K.G.reserveStand, szene: szeneStand(K.S), e: K.G.e, g: K.G.g } : null,
      angriff: beginneAngriff, reserve: tippeReserve, rueckzug: () => { sicherBis = Infinity; tippeRueckzug(); },
      ereignis: code => K && szeneEreignis(K.S, code), szene: () => K && K.S
    };
    if (param.has('kampf')) setTimeout(() => pruefKampf(param), 200);
  }
}

/* Prüfen: stellt Soldaten ins Dorf, schickt sie los und lässt sie sofort ankommen. */
function pruefKampf(param) {
  const z = spiel.z, zahl = (name, sonst) => param.has(name) ? Math.max(0, Number(param.get(name)) || 0) : sonst;
  const trupps = { wache: zahl('wachen', 9), bogenschuetze: zahl('bogen', 0), speertraeger: zahl('speer', 0),
    legionaer: zahl('legio', 0), reiter: zahl('reiter', 0), rammbock: zahl('ramm', 0), katapult: zahl('katapult', 0) };
  for (const id in trupps) for (let i = 0; i < trupps[id] * leuteJe(id); i++) { const e = erzeugeEinwohner(z, 26 * KACHEL, 30 * KACHEL); e.rolle = 'soldat'; e.einheit = id; }
  z.forum.stufe = Math.max(2, z.forum.stufe);
  Object.assign(z.lager, { brot: (z.lager.brot || 0) + 200 });
  if (z.welt.feldzug) z.welt.feldzug = null;
  const ziel = param.get('volk') || 'etrusker';
  if (param.has('gegner')) z.welt.voelker[ziel].staerke = Number(param.get('gegner'));
  z.welt.voelker[ziel].haltung = 'feindlich';
  const formation = FORMATIONEN[param.get('kampf')] ? param.get('kampf') : 'linie';
  const r = schickeArmee(z, { ziel, trupps, formation, reserve: zahl('reserve', 3) });
  if (!r.ok) { console.error('Prüfkampf: ', r); return; }
  z.welt.feldzug.ankunft = z.zeit.takt + 2;
}

/* ------------------------------------------------------------------ Öffnen, Schließen */

function oeffne() {
  const z = spiel.z;
  if (K || !z || !schirm) return;
  const G = beginneGefecht(z);
  if (!G) return;
  const S = neueSzene(z, G.lage, z.welt?.feldzug?.kampfSaat || 1);
  K = { G, S, phase: 'vor', zeit: 0, rundeZeit: 0, vorE: G.e, vorG: G.g, bericht: null, reserveGerufen: false, reserveDa: false, B: 0, H: 0 };
  schirm.hidden = false;
  hudEl.classList.add('kampf-offen');
  setzeText(nameG, G.lage.name);
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  ereignisEl.hidden = true;
  setzeText(rundeEl, '');
  zeigeVorKarte();
  letzte = 0; sicherBis = 0;
  aktualisiereKopf(1);
  requestAnimationFrame(bild);
}

function schliesse() {
  if (!K) return;
  K = null;
  schirm.hidden = true;
  hudEl.classList.remove('kampf-offen');
  karte.replaceChildren();
}

const MEHRZAHL = Object.fromEntries(Object.entries(EINHEITEN).map(([id, def]) => [id, def.mehrzahl || def.name]));

function soldatenText(trupps) {
  return Object.keys(trupps).filter(id => trupps[id] > 0)
    .map(id => trupps[id] + ' ' + (trupps[id] === 1 ? EINHEITEN[id]?.name || id : MEHRZAHL[id] || EINHEITEN[id]?.name || id)).join(', ');
}

function zeigeVorKarte() {
  const L = K.G.lage, vorn = soldatenIn(L.vorhut), hinten = soldatenIn(L.reserve);
  karte.replaceChildren();
  karte.className = 'kampf-karte';
  karte.append(el('div', 'kampf-titel', TW('kampf.titel', { volk: L.name })));
  karte.append(el('p', 'kampf-zeile', TW('formation.' + L.formation) + ' · ' + (vorn === 1 ? TW('kampf.vorhut-1') : TW('kampf.vorhut', { zahl: vorn })) + ' · ' +
    (hinten === 0 ? TW('kampf.keine-reserve') : hinten === 1 ? TW('kampf.reserve-wartet-1') : TW('kampf.reserve-wartet', { zahl: hinten }))));
  if (hinten > 0) karte.append(el('p', 'kampf-zeile leise', TW('kampf.hilfe-reserve')));
  karte.append(el('p', 'kampf-zeile leise', TW('kampf.hilfe-rueckzug') + ' ' + TW('kampf.hilfe-einmal')));
  karte.append(knopf('knopf-haupt kampf-los', TW('kampf.los'), 'armee', beginneAngriff));
  karte.hidden = false;
}

function beginneAngriff() {
  if (!K || K.phase !== 'vor') return;
  K.phase = 'anlauf'; K.zeit = 0;
  karte.hidden = true;
  szeneStart(K.S);
  const hinten = soldatenIn(K.G.lage.reserve);
  knopfReserve.hidden = knopfRueckzug.hidden = false;
  knopfReserve.disabled = hinten === 0;
  setzeText(knopfReserve.querySelector('.knopf-text'), hinten ? TW('kampf.knopf-reserve') : TW('kampf.knopf-keine'));
  setzeText(knopfReserve.querySelector('.kampf-knopf-klein'), hinten ? (hinten === 1 ? TW('kampf.reserve-wartet-1') : TW('kampf.reserve-wartet', { zahl: hinten })) : '');
  knopfRueckzug.disabled = false;
  setzeText(knopfRueckzug.querySelector('.knopf-text'), TW('kampf.knopf-rueckzug'));
  zeigeEreignis(TW('ereignis.aufmarsch'));
}

/* ------------------------------------------------------------------ Die zwei Befehle */

function tippeReserve() {
  if (!K || (K.phase !== 'anlauf' && K.phase !== 'laeuft') || K.reserveGerufen) return;
  if (!sendeReserve(K.G)) return;
  rufeReserve(TW('kampf.reserve-los'));
}

function rufeReserve(satz) {
  K.reserveGerufen = true;
  szeneReserve(K.S);
  knopfReserve.disabled = true;
  setzeText(knopfReserve.querySelector('.knopf-text'), TW('kampf.knopf-reserve-weg'));
  setzeText(knopfReserve.querySelector('.kampf-knopf-klein'), '');
  zeigeEreignis(satz);
}

function tippeRueckzug() {
  if (!K || (K.phase !== 'anlauf' && K.phase !== 'laeuft')) return;
  /* Rückzug ist endgültig: erst beim zweiten Tippen (innerhalb von 3 Sekunden) */
  if (zeit > sicherBis) {
    sicherBis = zeit + 3;
    setzeText(knopfRueckzug.querySelector('.knopf-text'), TW('kampf.knopf-rueckzug-sicher'));
    knopfRueckzug.classList.add('sicher');
    return;
  }
  zieheZurueck(K.G, K.phase === 'laeuft' ? Math.min(1, K.rundeZeit / RUNDE_S) : 1);
  beende();
}

/* ------------------------------------------------------------------ Ablauf */

function naechsteRunde() {
  const G = K.G;
  const schritt = gefechtRunde(G);
  if (!schritt) { beende(); return; }
  K.rundeZeit = 0;
  K.vorE = G.vor.e; K.vorG = G.vor.g;
  if (G.reserveStand === 'da') K.reserveDa = true;
  if (G.reserveSelbst && !K.reserveGerufen) rufeReserve(TW('kampf.reserve-selbst'));
  else zeigeEreignis(TW('ereignis.' + schritt.ereignis));
  szeneEreignis(K.S, schritt.ereignis);
  setzeText(rundeEl, TW('kampf.runde', { zahl: G.runde, von: Math.max(G.runde, WELT.kampf.runden) }));
}

function beende() {
  if (!K || K.phase === 'finale' || K.phase === 'ergebnis') return;
  const G = K.G;
  if (!G.fertig) while (gefechtRunde(G)) { /* sollte nicht vorkommen */ }
  K.ausgang = G.rueckzug ? 'rueckzug' : G.sieg ? 'sieg' : 'niederlage';
  K.phase = 'finale'; K.zeit = 0;
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  knopfRueckzug.classList.remove('sicher');
  aktualisiereKopf(1);
  szeneEnde(K.S, K.ausgang);
  zeigeEreignis(TW('ereignis.' + (K.ausgang === 'sieg' ? 'gegner-flieht' : 'rueckzug')));
  K.bericht = beendeGefecht(spiel.z, G);
}

function zeigeErgebnis() {
  K.phase = 'ergebnis';
  const b = K.bericht || {}, L = K.G.lage;
  karte.replaceChildren();
  karte.className = 'kampf-karte ergebnis ' + K.ausgang;
  karte.append(el('div', 'kampf-titel', TW('kampf.' + K.ausgang)));
  karte.append(el('p', 'kampf-zeile', TW('kampf.' + K.ausgang + '-satz', { volk: L.name })));
  const tote = b.verluste || {};
  karte.append(el('p', 'kampf-zeile', soldatenIn(tote) ? TW('kampf.gefallen', { text: soldatenText(tote) }) : TW('kampf.niemand-gefallen')));
  if (b.reserveZahl > 0 && b.reserve !== 'da') karte.append(el('p', 'kampf-zeile', TW('kampf.reserve-unversehrt')));
  if (b.beute && Object.keys(b.beute).length) karte.append(el('p', 'kampf-zeile gut', TW('bericht.beute', { waren: warenText(b.beute) })));
  karte.append(knopf('knopf-haupt kampf-los', TW('kampf.heim'), 'ok', schliesse));
  karte.hidden = false;
  ereignisEl.hidden = true;
}

function zeigeEreignis(satz) {
  setzeText(ereignisEl, satz);
  ereignisEl.hidden = false;
  ereignisBis = zeit + 3.2;
}

const stehen = (n, anteil) => anteil <= 0.001 ? 0 : Math.max(1, Math.ceil(n * Math.min(1, anteil) - 0.001));

/* p = wie weit die laufende Runde gespielt ist (0 … 1) */
function aktualisiereKopf(p) {
  const G = K.G, S = K.S;
  const e = K.vorE + (G.e - K.vorE) * p, g = K.vorG + (G.g - K.vorG) * p;
  const ae = Math.max(0, Math.min(1, e / G.e0)), ag = Math.max(0, Math.min(1, g / G.g0));
  balkenE.style.width = Math.round(ae * 100) + '%';
  balkenG.style.width = Math.round(ag * 100) + '%';
  setzeText(zahlE, Math.round(ae * 100) + ' %');
  setzeText(zahlG, Math.round(ag * 100) + ' %');
  const eigene = K.reserveDa ? stehen(S.zahlVorhut + S.zahlReserve, ae) : stehen(S.zahlVorhut, ae) + (K.reserveGerufen ? S.zahlReserve : 0);
  szeneSoll(S, eigene, stehen(S.zahlG, ag));
}

function bild(jetzt) {
  if (!K) return;
  const dt = (letzte ? Math.min(0.1, (jetzt - letzte) / 1000) : 0) * tempo;
  letzte = jetzt;
  zeit += dt;
  K.zeit += dt;
  if (K.phase === 'anlauf' && K.zeit >= ANLAUF_S) { K.phase = 'laeuft'; naechsteRunde(); }
  else if (K.phase === 'laeuft') {
    K.rundeZeit += dt;
    if (K.rundeZeit >= RUNDE_S) naechsteRunde();
    if (K && K.phase === 'laeuft') aktualisiereKopf(Math.min(1, K.rundeZeit / RUNDE_S));
  } else if (K.phase === 'finale' && K.zeit >= FINALE_S) zeigeErgebnis();
  if (!K) return;
  if (!ereignisEl.hidden && zeit > ereignisBis) ereignisEl.hidden = true;
  if (sicherBis && zeit > sicherBis && knopfRueckzug.classList.contains('sicher')) {
    knopfRueckzug.classList.remove('sicher');
    setzeText(knopfRueckzug.querySelector('.knopf-text'), TW('kampf.knopf-rueckzug'));
  }
  szeneSchritt(K.S, dt);

  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const r = schirm.getBoundingClientRect();
  const B = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
  if (leinwand.width !== B || leinwand.height !== H) { leinwand.width = B; leinwand.height = H; }
  try { zeichneSzene(leinwand.getContext('2d'), K.S, B, H, zeit); } catch (fehler) { console.error(fehler); }
  requestAnimationFrame(bild);
}
