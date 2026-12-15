/* Der Kampf als eigener Bildschirm: Man sieht den Angriff auf die fremde Siedlung und hat zwei Befehle, jeden nur
   einmal – „Helfer nachschicken“ (die Reserve) und „Rückzug“ (KONZEPT 6.4 und 13.5).

   Ablauf: Die Armee kommt an (Ereignis 'feldzug-angekommen') → dieser Bildschirm übernimmt den Kampf und öffnet sich.
   Erst eine Karte mit den Gruppen (Seite, Formation, Leute) und dem Knopf „Angriff“. Dann laufen die Runden des
   Gefechts (welt/kampf.js), jede RUNDE_S Sekunden lang; die Szene (grafik/kampfszene.js) zeigt, was die Rechnung
   ergibt – je Gruppe fallen genau so viele Figuren, wie die Rechnung Stärke abzieht.
   Das Bild lässt sich mit Finger oder Maus verschieben; „Vorhut“ und „Hauptheer“ springen zur jeweiligen Front
   (nur wenn beide an verschiedenen Seiten kämpfen). Passiert an der anderen Front etwas, sagt es der Text-Balken.
   Am Ende steht das Ergebnis mit den Gefallenen je Einheit, „Zurück ins Dorf“ schließt. Das Dorf läuft dahinter
   weiter, gezeichnet wird es nicht. Wird mitten im Kampf neu geladen, öffnet sich der Bildschirm wieder.

   Prüfen: ?pruef&szene=voll&kampf[=formation]&volk=etrusker&wachen=9&bogen=0&speer=0&legio=0&reiter=0&ramm=0&katapult=0
           &reserve=3&gegner=14&kampftempo=1
           Gruppen und Seiten: &vorhut=4 (so viele Einheiten in die Vorhut) &vseite=n &seite=w (Hauptheer) &rseite=w
           &vform=linie &rform=linie
           window.kampf = { stand(), angriff(), reserve(), rueckzug(), ereignis(code), szene(), springe(gruppe), ziehe(dx, dy) } */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { erzeugeEinwohner } from '../kern/zustand.js';
import { KACHEL } from '../kern/konstanten.js';
import { EINHEITEN, leuteJe } from '../daten/einheiten.js';
import { WELT, FORMATIONEN } from '../daten/welt.js';
import { VOELKER } from '../daten/voelker.js';
import { beginneGefecht, beendeGefecht, schickeArmee, zugewandteSeite, istAngreifbar } from '../welt/welt.js';
import { gefechtRunde, sendeReserve, zieheZurueck, soldatenIn, leuteIn, reserveAus } from '../welt/kampf.js';
import { textWelt } from '../welt/texte-welt.js';
import {
  neueSzene, szeneStart, szeneSoll, szeneReserve, szeneEreignis, szeneEnde, szeneSchritt, zeichneSzene, szeneStand,
  szeneZiehe, szeneSpringe, szeneZoom, szeneFrontSichtbar
} from '../grafik/kampfszene.js';
import { el, knopf, setzeText, setzeKlasse } from './dom.js';
import { warenText } from './format.js';

const TW = textWelt;
const RUNDE_S = 10;          // Sekunden je Runde
const ANLAUF_S = 1.6;        // nach „Angriff“: so lange laufen die Reihen aufeinander zu
const FINALE_S = 3.4;        // nach dem Ende: Flucht oder Sturm, dann das Ergebnis
const NAMEN = ['vorhut', 'haupt', 'reserve'];

let schirm = null, leinwand = null, hudEl = null;
let kopf, balkenE, balkenG, zahlE, zahlG, nameG, rundeEl, markenEl, ereignisEl, knopfReserve, knopfRueckzug, karte, sprungEl, sprungV, sprungH;
let marken = {};
let K = null;                // laufender Kampf: { G, S, phase, zeit, rundeZeit, vorE, vorG, … }
let letzte = 0, zeit = 0, tempo = 1, ereignisBis = 0, sicherBis = 0, zug = null;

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
  markenEl = el('div', 'kampf-marken');
  ereignisEl = el('div', 'kampf-ereignis', '');
  ereignisEl.hidden = true;

  knopfRueckzug = knopf('kampf-knopf kampf-rueckzug', TW('kampf.knopf-rueckzug'), null, tippeRueckzug);
  knopfReserve = knopf('knopf-haupt kampf-knopf kampf-reserve', TW('kampf.knopf-reserve'), 'armee', tippeReserve);
  knopfReserve.appendChild(el('small', 'kampf-knopf-klein', ''));
  sprungEl = el('div', 'kampf-sprung');
  sprungV = knopf('kampf-sprung-knopf', TW('kampfbild.zur-vorhut'), null, () => springe('vorhut'));
  sprungH = knopf('kampf-sprung-knopf', TW('kampfbild.zum-haupt'), null, () => springe('haupt'));
  sprungEl.append(sprungV, sprungH);
  const unten = el('div', 'kampf-unten');
  unten.append(knopfRueckzug, sprungEl, knopfReserve);
  karte = el('div', 'kampf-karte');
  schirm.append(leinwand, kopf, markenEl, ereignisEl, unten, karte);
  for (const art of ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart']) schirm.addEventListener(art, ev => ev.stopPropagation());
  hudEl.appendChild(schirm);

  /* Bild verschieben: Finger oder Maus. Erst ab 6 Pixeln Weg gilt es als Ziehen; die Knöpfe liegen nicht auf der
     Leinwand, darum löst Ziehen nie einen Befehl aus und ein Tipp auf einen Knopf verschiebt nichts. */
  leinwand.addEventListener('pointerdown', ev => {
    if (!K) return;
    zug = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, aktiv: false };
    try { leinwand.setPointerCapture(ev.pointerId); } catch { /* alte Browser */ }
  });
  leinwand.addEventListener('pointermove', ev => {
    if (!K || !zug || ev.pointerId !== zug.id) return;
    const dx = ev.clientX - zug.x, dy = ev.clientY - zug.y;
    if (!zug.aktiv && Math.hypot(dx, dy) < 6) return;
    zug.aktiv = true;
    const f = (Math.min(3, window.devicePixelRatio || 1)) / szeneZoom(leinwand.width, leinwand.height);
    szeneZiehe(K.S, -dx * f, -dy * f);
    zug.x = ev.clientX; zug.y = ev.clientY;
  });
  const los = ev => { if (zug && ev.pointerId === zug.id) zug = null; };
  leinwand.addEventListener('pointerup', los);
  leinwand.addEventListener('pointercancel', los);
  leinwand.addEventListener('lostpointercapture', los);

  /* Die Armee steht vor der Siedlung: übernehmen und zusehen */
  bus.an('feldzug-angekommen', d => { d.uebernimm(); setTimeout(oeffne, 0); });
  bus.an('spiel-geladen', () => { schliesse(); setTimeout(oeffne, 0); });
  setTimeout(oeffne, 0);                     // Spielstand mitten im Kampf geladen

  const param = new URLSearchParams(location.search);
  if (param.has('pruef')) {
    tempo = Number(param.get('kampftempo')) || 1;
    window.kampf = {
      stand: () => K ? {
        phase: K.phase, runde: K.G.runde, fertig: K.G.fertig, sieg: K.G.sieg, reserve: K.G.reserveStand, szene: szeneStand(K.S), e: K.G.e, g: K.G.g,
        gruppen: gruppenStand(), sprung: !sprungEl.hidden
      } : null,
      angriff: beginneAngriff, reserve: tippeReserve, rueckzug: () => { sicherBis = Infinity; tippeRueckzug(); },
      ereignis: code => K && szeneEreignis(K.S, code), szene: () => K && K.S,
      springe, ziehe: (dx, dy) => K && szeneZiehe(K.S, dx, dy)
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
  Object.assign(z.lager, { brot: (z.lager.brot || 0) + 400 });
  if (z.welt.feldzug) z.welt.feldzug = null;
  const ziel = param.get('volk') || 'etrusker';
  if (!z.welt.voelker[ziel]) { console.error('Prüfkampf: unbekanntes Volk', ziel); return; }
  if (param.has('gegner')) z.welt.voelker[ziel].staerke = Number(param.get('gegner'));
  z.welt.voelker[ziel].haltung = 'feindlich';
  /* fernes Volk: ein Nachbar wird tributpflichtig, damit man hinkommt (nur zum Prüfen) */
  if (!istAngreifbar(z, ziel)) {
    const nachbar = (VOELKER.find(v => v.id === ziel)?.nachbarn || []).find(n => n !== 'rom' && z.welt.voelker[n]);
    if (nachbar) z.welt.voelker[nachbar].haltung = 'tribut';
  }
  const formation = FORMATIONEN[param.get('kampf')] ? param.get('kampf') : 'linie';
  const mitGruppen = ['vorhut', 'vseite', 'seite', 'rseite', 'vform', 'rform'].some(n => param.has(n));
  let r;
  if (mitGruppen) {
    const ohne = (a, b) => { const t = {}; for (const id in a) { const n = a[id] - (b[id] || 0); if (n > 0) t[id] = n; } return t; };
    const alle = Object.fromEntries(Object.entries(trupps).filter(([, n]) => n > 0));
    const vorhut = zahl('vorhut', 0) ? reserveAus(alle, zahl('vorhut', 0)) : {};
    let rest = ohne(alle, vorhut);
    const reserve = reserveAus(rest, zahl('reserve', 3));
    rest = ohne(rest, reserve);
    const zu = zugewandteSeite(ziel), form = n => FORMATIONEN[param.get(n)] ? param.get(n) : null;
    const seite = param.get('seite') || zu;
    r = schickeArmee(z, { ziel, gruppen: {
      vorhut: { trupps: vorhut, formation: form('vform') || formation, seite: param.get('vseite') || zu },
      haupt: { trupps: rest, formation, seite },
      reserve: { trupps: reserve, formation: form('rform') || 'linie', seite: param.get('rseite') || seite }
    } });
  } else r = schickeArmee(z, { ziel, trupps, formation, reserve: zahl('reserve', 3) });
  if (!r.ok) { console.error('Prüfkampf: ' + JSON.stringify(r)); return; }
  z.welt.feldzug.ankunft = z.zeit.takt + 2;
}

/* ------------------------------------------------------------------ Öffnen, Schließen */

function oeffne() {
  const z = spiel.z;
  if (K || !z || !schirm) return;
  const G = beginneGefecht(z);
  if (!G) return;
  const S = neueSzene(z, G.lage, z.welt?.feldzug?.kampfSaat || 1);
  K = { G, S, phase: 'vor', zeit: 0, rundeZeit: 0, vorE: G.e, vorG: G.g, bericht: null, reserveGerufen: false, reserveDa: false };
  schirm.hidden = false;
  hudEl.classList.add('kampf-offen');
  setzeText(nameG, G.lage.name);
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  ereignisEl.hidden = true;
  setzeText(rundeEl, '');
  baueMarken();
  /* Sprung-Knöpfe nur, wenn Vorhut und Hauptheer an verschiedenen Seiten kämpfen */
  sprungEl.hidden = !(S.gruppen.vorhut && S.gruppen.haupt && S.gruppen.vorhut.seite !== S.gruppen.haupt.seite);
  zeigeVorKarte();
  letzte = 0; sicherBis = 0; zug = null;
  aktualisiereKopf(1);
  requestAnimationFrame(bild);
}

function schliesse() {
  if (!K) return;
  K = null; zug = null;
  schirm.hidden = true;
  hudEl.classList.remove('kampf-offen');
  karte.replaceChildren();
  markenEl.replaceChildren(); marken = {};
}

const MEHRZAHL = Object.fromEntries(Object.entries(EINHEITEN).map(([id, def]) => [id, def.mehrzahl || def.name]));

function soldatenText(trupps) {
  return Object.keys(trupps).filter(id => trupps[id] > 0)
    .map(id => trupps[id] + ' ' + (trupps[id] === 1 ? EINHEITEN[id]?.name || id : MEHRZAHL[id] || EINHEITEN[id]?.name || id)).join(', ');
}

/** „9 Wachen, 1 Rammbock (13 Mann)“ – Leute nur dazu, wenn sie von der Zahl der Einheiten abweichen. */
function truppenText(trupps) {
  const einheiten = soldatenText(trupps), leute = leuteIn(trupps), n = soldatenIn(trupps);
  const mann = leute === 1 ? TW('kampfbild.leute-1') : TW('kampfbild.leute', { zahl: leute });
  return leute === n ? einheiten : TW('kampfbild.einheiten-leute', { einheiten, leute: mann });
}

function zeigeVorKarte() {
  const L = K.G.lage, S = K.S;
  karte.replaceChildren();
  karte.className = 'kampf-karte vor';
  karte.append(el('div', 'kampf-titel', TW('kampf.titel', { volk: L.name })));
  for (const name of NAMEN) {
    const g = S.gruppen[name];
    if (!g) continue;
    const zeile = el('p', 'kampf-zeile kampf-gruppe ' + name, TW('kampfbild.gruppe-zeile', {
      gruppe: TW('gruppe.' + name), seite: TW('seite.' + g.seite), formation: TW('formation.' + g.formation), truppen: truppenText(g.trupps)
    }));
    karte.append(zeile);
  }
  if (!S.gruppen.reserve) karte.append(el('p', 'kampf-zeile', TW('kampf.keine-reserve')));
  karte.append(el('p', 'kampf-zeile leise', TW('kampfbild.hilfe-kurz')));
  if (!sprungEl.hidden) karte.append(el('p', 'kampf-zeile leise', TW('kampfbild.hilfe-ziehen')));
  karte.append(knopf('knopf-haupt kampf-los', TW('kampf.los'), 'armee', beginneAngriff));
  karte.hidden = false;
  markenEl.hidden = true;                    // die Karte nennt die Gruppen schon; auf kleinen Schirmen lägen sie darunter
}

function beginneAngriff() {
  if (!K || K.phase !== 'vor') return;
  K.phase = 'anlauf'; K.zeit = 0;
  karte.hidden = true;
  markenEl.hidden = !Object.keys(marken).length;
  szeneStart(K.S);
  const hinten = soldatenIn(K.G.lage.reserve || {});
  knopfReserve.hidden = knopfRueckzug.hidden = false;
  knopfReserve.disabled = hinten === 0;
  setzeText(knopfReserve.querySelector('.knopf-text'), hinten ? TW('kampf.knopf-reserve') : TW('kampf.knopf-keine'));
  const leute = leuteIn(K.G.lage.reserve || {});
  setzeText(knopfReserve.querySelector('.kampf-knopf-klein'), hinten ? (leute === 1 ? TW('kampf.reserve-wartet-1') : TW('kampf.reserve-wartet', { zahl: leute })) : '');
  knopfRueckzug.disabled = false;
  setzeText(knopfRueckzug.querySelector('.knopf-text'), TW('kampf.knopf-rueckzug'));
  zeigeEreignis(TW('ereignis.aufmarsch'));
}

function springe(gruppe) {
  if (!K || !K.S.gruppen[gruppe]) return;
  szeneSpringe(K.S, gruppe);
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
  zeigeEreignis(ortSatz(K.S.gruppen.reserve?.seite, satz));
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

/* Ein Satz mit Ort davor, wenn er an einer Front spielt, die gerade nicht im Bild ist. */
function ortSatz(seite, satz) {
  if (!seite || !K || K.S.fronten.length + (K.S.gruppen.reserve && !K.S.fronten.includes(K.S.gruppen.reserve.seite) ? 1 : 0) < 2) return satz;
  if (szeneFrontSichtbar(K.S, seite, leinwand.width, leinwand.height)) return satz;
  return TW('kampfbild.anderswo', { ort: TW('kampfbild.ort.' + seite), satz });
}

function naechsteRunde() {
  const G = K.G;
  const schritt = gefechtRunde(G);
  if (!schritt) { beende(); return; }
  K.rundeZeit = 0;
  K.vorE = G.vor.e; K.vorG = G.vor.g;
  if (G.reserveStand === 'da') K.reserveDa = true;
  const seite = szeneEreignis(K.S, schritt.ereignis);
  if (G.reserveSelbst && !K.reserveGerufen) rufeReserve(TW('kampf.reserve-selbst'));
  else zeigeEreignis(ortSatz(seite, TW('ereignis.' + schritt.ereignis)));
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
  karte.append(el('p', 'kampf-zeile', soldatenIn(tote) ? TW('kampf.gefallen', { text: truppenText(tote) }) : TW('kampf.niemand-gefallen')));
  const gruppen = Object.keys(b.gruppen || {}).filter(n => NAMEN.includes(n));
  if (gruppen.length > 1 && soldatenIn(tote)) {
    const liste = NAMEN.filter(n => b.gruppen[n]).map(n => TW('kampfbild.gruppe-tote', { gruppe: TW('gruppe.' + n), zahl: soldatenIn(b.gruppen[n].verluste || {}) })).join(' · ');
    karte.append(el('p', 'kampf-zeile leise', TW('kampfbild.je-gruppe', { liste })));
  }
  if (b.reserveZahl > 0 && b.reserve !== 'da') karte.append(el('p', 'kampf-zeile', TW('kampf.reserve-unversehrt')));
  if (b.beute && Object.keys(b.beute).length) karte.append(el('p', 'kampf-zeile gut', TW('bericht.beute', { waren: warenText(b.beute) })));
  karte.append(knopf('knopf-haupt kampf-los', TW('kampf.heim'), 'ok', schliesse));
  karte.hidden = false;
  ereignisEl.hidden = true;
  sprungEl.hidden = true;
}

function zeigeEreignis(satz) {
  setzeText(ereignisEl, satz);
  ereignisEl.hidden = false;
  ereignisBis = zeit + 3.2;
}

/* ------------------------------------------------------------------ Kopf: Balken, Marken der Gruppen, Soll der Szene */

const stehen = (n, anteil) => anteil <= 0.001 ? 0 : Math.max(1, Math.ceil(n * Math.min(1, anteil) - 0.001));

function baueMarken() {
  markenEl.replaceChildren(); marken = {};
  for (const name of NAMEN) {
    const g = K.S.gruppen[name];
    if (!g) continue;
    const m = el('div', 'kampf-marke ' + name);
    const n = el('span', 'kampf-marke-name', TW('gruppe.' + name)), s = el('span', 'kampf-marke-seite', TW('seite.' + g.seite)), w = el('span', 'kampf-marke-wert', '');
    m.append(n, s, w);
    markenEl.append(m);
    marken[name] = { m, w };
  }
  markenEl.hidden = !Object.keys(marken).length;
}

/* Anteil (0 … 1) einer Gruppe, der laufenden Runde entsprechend (p = wie weit sie gespielt ist). null = wartet noch. */
function gruppenAnteil(name, p) {
  const G = K.G, g = G.gruppen?.[name];
  if (!g) {
    /* altes Gefecht ohne Gruppen: alles zählt wie das ganze Heer */
    if (name === 'reserve' && !K.reserveDa) return null;
    return Math.max(0, Math.min(1, (K.vorE + (G.e - K.vorE) * p) / G.e0));
  }
  if (name === 'reserve' && g.stand !== 'da') return null;
  if (!(g.e0 > 0)) return 1;
  const vor = G.vor?.gruppen && name in G.vor.gruppen ? G.vor.gruppen[name] : g.e0;
  return Math.max(0, Math.min(1, (vor + (g.e - vor) * p) / g.e0));
}

function gruppenStand() {
  const aus = {};
  for (const name of NAMEN) {
    const g = K.S.gruppen[name];
    if (!g) continue;
    const a = gruppenAnteil(name, K.phase === 'laeuft' ? Math.min(1, K.rundeZeit / RUNDE_S) : 1);
    aus[name] = { seite: g.seite, formation: g.formation, anteil: a == null ? null : Math.round(a * 1000) / 1000,
      stand: K.G.gruppen?.[name]?.stand || (name === 'reserve' ? K.G.reserveStand : 'kaempft'), figuren: g.figuren,
      stehen: K.S.einheiten.filter(u => u.gruppe === name && u.stand !== 'weg' && u.stand !== 'faellt').length };
  }
  return aus;
}

/* p = wie weit die laufende Runde gespielt ist (0 … 1) */
function aktualisiereKopf(p) {
  const G = K.G, S = K.S;
  const e = K.vorE + (G.e - K.vorE) * p, g = K.vorG + (G.g - K.vorG) * p;
  const ae = Math.max(0, Math.min(1, e / G.e0)), ag = Math.max(0, Math.min(1, g / G.g0));
  balkenE.style.width = Math.round(ae * 100) + '%';
  balkenG.style.width = Math.round(ag * 100) + '%';
  setzeText(zahlE, Math.round(ae * 100) + ' %');
  setzeText(zahlG, Math.round(ag * 100) + ' %');
  const soll = {};
  for (const name in S.gruppen) {
    const a = gruppenAnteil(name, p);
    soll[name] = a == null ? S.gruppen[name].figuren : stehen(S.gruppen[name].figuren, a);
    const m = marken[name];
    if (!m) continue;
    const gs = G.gruppen?.[name]?.stand;
    const wert = a == null ? TW(K.reserveGerufen || gs === 'unterwegs' ? 'kampfbild.marke-stuermt' : 'kampfbild.marke-wartet')
      : gs === 'aufgerieben' ? TW('kampfbild.marke-aufgerieben') : TW('kampfbild.marke-prozent', { zahl: Math.round(a * 100) });
    setzeText(m.w, wert);
    setzeKlasse(m.m, 'aus', a != null && a <= 0.001);
  }
  szeneSoll(S, soll, stehen(S.zahlG, ag));
}

/* ------------------------------------------------------------------ Bildschleife */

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
  if (!sprungEl.hidden) {
    setzeKlasse(sprungV, 'hier', szeneFrontSichtbar(K.S, K.S.gruppen.vorhut.seite, B, H));
    setzeKlasse(sprungH, 'hier', szeneFrontSichtbar(K.S, K.S.gruppen.haupt.seite, B, H));
  }
  requestAnimationFrame(bild);
}
