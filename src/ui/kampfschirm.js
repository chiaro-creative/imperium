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
           window.kampf = { stand(), angriff(), reserve(), rueckzug(), ereignis(code), szene(), springe(gruppe), ziehe(dx, dy) }

   Überfall auf das eigene Dorf (KONZEPT 13.6): Kommt ein Überfall an ('ueberfall-angekommen') und ist der Schirm frei
   und die Seite zu sehen, übernimmt er auch diesen Kampf. Weltkarte, Bau-Modus und Fenster gehen vorher zu. Dieselbe
   Szene zeigt dann das eigene Dorf, die Rollen sind getauscht („Dorf“ gegen das Volk). Statt Rückzug und Reserve gibt
   es „In die Häuser“ (links, zweimal tippen) und „Alle an die Mauer“ (rechts). Ergebnis: gehalten oder geplündert, was
   fehlt, was beschädigt ist, wer gefallen ist, was die Befehle gekostet haben.
   Prüfen: ?pruef&szene=voll&ueberfall=gallier&ring=zu|stein|offen|kein&soldaten=6&bogen=2&gegner=24&richtung=westen
           &tuerme=2&ballisten=1&fallen=3&kampftempo=1 – window.kampf.mauer() / haeuser() / verteidigen() */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { erzeugeEinwohner, geaendert, erzeugeGebaeude } from '../kern/zustand.js';
import { KACHEL } from '../kern/konstanten.js';
import { EINHEITEN, leuteJe } from '../daten/einheiten.js';
import { WELT, FORMATIONEN } from '../daten/welt.js';
import { VOELKER } from '../daten/voelker.js';
import { beginneGefecht, beendeGefecht, schickeArmee, zugewandteSeite, istAngreifbar, beginneUeberfall, beendeUeberfall } from '../welt/welt.js';
import { gefechtRunde, sendeReserve, zieheZurueck, soldatenIn, leuteIn, reserveAus, rufeMiliz, inDieHaeuser, kannMiliz } from '../welt/kampf.js';
import { richtungVon } from '../daten/voelker.js';
import { stand as rivaleStand } from '../welt/rivale.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { text, hatText } from '../texte.js';
import { ui, setzeUi, beendeModus } from './uizustand.js';
import { tutorialHaken } from './tutorial-haken.js';
import { textWelt } from '../welt/texte-welt.js';
import {
  neueSzene, szeneStart, szeneSoll, szeneReserve, szeneEreignis, szeneEnde, szeneSchritt, zeichneSzene, szeneStand, szeneVerwundete,
  szeneZiehe, szeneSpringe, szeneZoom, szeneFrontSichtbar, szeneMiliz
} from '../grafik/kampfszene.js';
import { el, knopf, setzeText, setzeKlasse } from './dom.js';
import { warenText } from './format.js';
import { gefallenSatz, befoerdertSaetze } from './fenster-chronik.js';    // Veteranen (KONZEPT 14.5)

const TW = textWelt;
/* Satz mit Schlusspunkt (wie ui/weltschirm.js mitPunkt) */
const mitPunkt = s => { s = String(s || '').trimEnd(); return !s || /[.!?:…]$/.test(s) ? s : s + '.'; };
const RUNDE_S = 10;          // Sekunden je Runde
const ANLAUF_S = 1.6;        // nach „Angriff“: so lange laufen die Reihen aufeinander zu
const FINALE_S = 3.4;        // nach dem Ende: Flucht oder Sturm, dann das Ergebnis
const FINALE_PLUENDERN_S = 5.5;   // Überfall verloren: Zeit für Plünderer mit Säcken und die ersten Flammen
const NAMEN = ['vorhut', 'haupt', 'reserve'];

let schirm = null, leinwand = null, hudEl = null;
let kopf, balkenE, balkenG, zahlE, zahlG, nameE, nameG, rundeEl, markenEl, ereignisEl, knopfReserve, knopfRueckzug, karte, sprungEl, sprungV, sprungH;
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
  balkenE = e.f; zahlE = e.z; balkenG = g.f; zahlG = g.z; nameE = e.n; nameG = g.n;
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
  /* Ein Überfall kommt an: zusehen, wenn der Schirm frei ist und jemand die Seite sieht – sonst kämpft das Dorf allein */
  bus.an('ueberfall-angekommen', d => { if (K || document.hidden) return; d.uebernimm(); setTimeout(oeffne, 0); });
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
      verteidigen: beginneAngriff, mauer: tippeReserve, haeuser: () => { sicherBis = Infinity; tippeRueckzug(); },
      art: () => K && K.art, bericht: () => K && K.bericht,
      ereignis: code => K && szeneEreignis(K.S, code), szene: () => K && K.S,
      springe, ziehe: (dx, dy) => K && szeneZiehe(K.S, dx, dy)
    };
    if (param.has('kampf')) setTimeout(() => pruefKampf(param), 200);
    else if (param.has('ueberfall')) setTimeout(() => pruefUeberfall(param), 200);
  }
}

/* Prüfen: stellt Soldaten ins Dorf, schickt sie los und lässt sie sofort ankommen. */
function pruefKampf(param) {
  rivaleStand(spiel.z);        // den Rivalen festlegen, bevor der Kampf den Zufall der Welt weiterdreht (sonst ein anderer als ohne &kampf)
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
  if (!G) { const U = beginneUeberfall(z); if (U) oeffneUeberfall(z, U); return; }
  const S = neueSzene(z, G.lage, z.welt?.feldzug?.kampfSaat || 1);
  K = { art: 'feldzug', G, S, phase: 'vor', zeit: 0, rundeZeit: 0, vorE: G.e, vorG: G.g, bericht: null, reserveGerufen: false, reserveDa: false };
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
  const war = K;
  K = null; zug = null;
  schirm.hidden = true;
  hudEl.classList.remove('kampf-offen');
  karte.replaceChildren();
  markenEl.replaceChildren(); marken = {};
  if (war.art === 'ueberfall') {
    schirm.classList.remove('ueberfall');
    setzeText(nameE, TW('kampf.du'));
    /* das Bericht-Fenster, das die Weltkarte zum Überfall geöffnet hat, steht schon hier auf der Karte */
    if (ui.menue === 'bericht' && (!war.bericht || ui.bericht === war.bericht.id)) setzeUi({ menue: null });
  }
  setTimeout(oeffne, 0);                     // wartet noch ein Kampf (z. B. ein Feldzug kam während des Überfalls an)?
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
  if (K && K.art === 'ueberfall') { beginneVerteidigung(); return; }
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
  if (K && K.art === 'ueberfall') { tippeMauer(); return; }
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
  const ueberfall = K.art === 'ueberfall';
  /* Rückzug (und „In die Häuser“) ist endgültig: erst beim zweiten Tippen (innerhalb von 3 Sekunden) */
  if (zeit > sicherBis) {
    sicherBis = zeit + 3;
    setzeText(knopfRueckzug.querySelector('.knopf-text'), ueberfall ? text('ueberfall.knopf-haeuser-sicher') : TW('kampf.knopf-rueckzug-sicher'));
    knopfRueckzug.classList.add('sicher');
    return;
  }
  const anteil = K.phase === 'laeuft' ? Math.min(1, K.rundeZeit / RUNDE_S) : 1;
  if (ueberfall) inDieHaeuser(K.G, anteil); else zieheZurueck(K.G, anteil);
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
  if (K.art === 'ueberfall' && !K.milizGerufen && !kannMiliz(G)) knopfReserve.disabled = true;     // schon entschieden
  setzeText(rundeEl, TW('kampf.runde', { zahl: G.runde, von: Math.max(G.runde, WELT.kampf.runden) }));
}

function beende() {
  if (!K || K.phase === 'finale' || K.phase === 'ergebnis') return;
  const G = K.G;
  if (!G.fertig) while (gefechtRunde(G)) { /* sollte nicht vorkommen */ }
  if (K.art === 'ueberfall') { beendeVerteidigung(); return; }
  K.ausgang = G.rueckzug ? 'rueckzug' : G.sieg ? 'sieg' : 'niederlage';
  K.phase = 'finale'; K.zeit = 0;
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  knopfRueckzug.classList.remove('sicher');
  setzeText(rundeEl, TW('kampfbild.vorbei'));        // nicht weiter „Runde x von 4“
  aktualisiereKopf(1);
  szeneEnde(K.S, K.ausgang);
  zeigeEreignis(TW('ereignis.' + (K.ausgang === 'sieg' ? 'gegner-flieht' : 'rueckzug')));
  K.bericht = beendeGefecht(spiel.z, G);
  /* W13: von den umgefallenen Figuren bleiben nur so viele liegen, wie Soldaten gefallen sind – der Rest humpelt heim */
  const tot = {};
  for (const n in (K.bericht && K.bericht.gruppen) || {}) {
    const g = K.bericht.gruppen[n], fig = K.S.gruppen[n]?.figuren || 0, alle = soldatenIn(g.trupps || {});
    tot[n] = alle > 0 ? Math.round(fig * Math.min(1, soldatenIn(g.verluste || {}) / alle)) : 0;
  }
  szeneVerwundete(K.S, 'e', tot);
}

function zeigeErgebnis() {
  if (K.art === 'ueberfall') { zeigeUeberfallErgebnis(); return; }
  K.phase = 'ergebnis';
  const b = K.bericht || {}, L = K.G.lage;
  karte.replaceChildren();
  karte.className = 'kampf-karte ergebnis ' + K.ausgang;
  karte.append(el('div', 'kampf-titel', TW('kampf.' + K.ausgang)));
  karte.append(el('p', 'kampf-zeile', TW('kampf.' + K.ausgang + '-satz', { volk: L.name })));
  const tote = b.verluste || {}, namentlich = gefallenSatz(b.gefallene);         // Veteranen beim Namen (KONZEPT 14.5)
  karte.append(el('p', 'kampf-zeile', namentlich ? T('veteranen.kampf-gefallen', { satz: namentlich }) : soldatenIn(tote) ? TW('kampf.gefallen', { text: truppenText(tote) }) : TW('kampf.niemand-gefallen')));
  for (const satz of befoerdertSaetze(b.befoerdert)) karte.append(el('p', 'kampf-zeile befoerdert', satz));
  const gruppen = Object.keys(b.gruppen || {}).filter(n => NAMEN.includes(n));
  if (gruppen.length > 1 && soldatenIn(tote)) {
    const liste = NAMEN.filter(n => b.gruppen[n]).map(n => TW('kampfbild.gruppe-tote', { gruppe: TW('gruppe.' + n), zahl: soldatenIn(b.gruppen[n].verluste || {}) })).join(' · ');
    karte.append(el('p', 'kampf-zeile leise', TW('kampfbild.je-gruppe', { liste })));
  }
  if (b.reserveZahl > 0 && b.reserve !== 'da') karte.append(el('p', 'kampf-zeile', TW('kampf.reserve-unversehrt')));
  if (b.beute && Object.keys(b.beute).length) karte.append(el('p', 'kampf-zeile gut', mitPunkt(TW('bericht.beute', { waren: warenText(b.beute) }))));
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
  /* Überfall: die Gruppe in der Szene sind die Angreifer (Anteil des Gegners), die Verteidiger das Dorf */
  if (K.art === 'ueberfall') { szeneSoll(S, { haupt: stehen(S.gruppen.haupt.figuren, ag) }, stehen(S.zahlG, ae)); return; }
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
  } else if (K.phase === 'finale' && K.zeit >= (K.art === 'ueberfall' && K.ausgang !== 'gehalten' ? FINALE_PLUENDERN_S : FINALE_S)) zeigeErgebnis();
  if (!K) return;
  if (!ereignisEl.hidden && zeit > ereignisBis) ereignisEl.hidden = true;
  if (sicherBis && zeit > sicherBis && knopfRueckzug.classList.contains('sicher')) {
    knopfRueckzug.classList.remove('sicher');
    setzeText(knopfRueckzug.querySelector('.knopf-text'), K.art === 'ueberfall' ? text('ueberfall.knopf-haeuser') : TW('kampf.knopf-rueckzug'));
  }
  if (K.S.meldungen && K.S.meldungen.length) { if (K.S.meldungen.includes('falle') && K.phase !== 'finale') zeigeEreignis(text('ueberfall.falle')); K.S.meldungen.length = 0; }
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

/* ================================================================== Überfall auf das eigene Dorf (KONZEPT 13.6) */

const T = text;
const SEITE_VON = { norden: 'n', osten: 'o', sueden: 's', westen: 'w' };

/* Bevor der Überfall sich zeigt: Weltkarte, Bau-Modus, Gebäudekarte und Fenster zu – danach ist man im Dorf. */
function raeumeAuf() {
  try { const w = tutorialHaken.welt && tutorialHaken.welt(); if (w && w.offen) w.schliesse(); } catch (fehler) { console.error(fehler); }
  if (ui.modus !== 'normal') beendeModus();
  if (ui.menue || ui.auswahl != null || ui.info) setzeUi({ menue: null, auswahl: null, info: false });
}

function oeffneUeberfall(z, G) {
  raeumeAuf();
  const S = neueSzene(z, G.lage, (z.welt?.ueberfall?.kampfSaat | 0) || 1);
  K = { art: 'ueberfall', G, S, phase: 'vor', zeit: 0, rundeZeit: 0, vorE: G.e, vorG: G.g, bericht: null, milizGerufen: false, reserveGerufen: false, reserveDa: false };
  schirm.hidden = false;
  schirm.classList.add('ueberfall');
  hudEl.classList.add('kampf-offen');
  setzeText(nameE, T('ueberfall.dorf'));
  setzeText(nameG, G.lage.name);
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  ereignisEl.hidden = true;
  setzeText(rundeEl, '');
  markenEl.replaceChildren(); marken = {}; markenEl.hidden = true;
  sprungEl.hidden = true;
  zeigeUeberfallKarte();
  letzte = 0; sicherBis = 0; zug = null;
  aktualisiereKopf(1);
  requestAnimationFrame(bild);
}

function besondereText(S) {
  const arten = [...new Set(S.einheiten.filter(u => u.seite === 'e' && ['reiter', 'streitwagen', 'elefant'].includes(u.art)).map(u => u.art))];
  return arten.map(a => T('ueberfall.besondere.' + a)).join(', ');
}

function zeigeUeberfallKarte() {
  const L = K.G.lage, S = K.S, ein = S.eingang;
  karte.replaceChildren();
  karte.className = 'kampf-karte vor ueberfall';
  karte.append(el('div', 'kampf-titel', T('ueberfall.titel', { volk: L.name })));
  karte.append(el('p', 'kampf-zeile kampf-gruppe haupt', T('ueberfall.eingang.' + ein.art, { von: T('ueberfall.von.' + ein.seite) })));
  const mit = besondereText(S);
  if (mit) karte.append(el('p', 'kampf-zeile kampf-gruppe haupt', T('ueberfall.mit', { liste: mit })));
  const nB = L.ballisten || 0, nT = Math.max(0, (L.tuerme || 0) - nB);      /* L.tuerme zählt die Ballisten mit */
  const tuerme = (nT === 1 ? T('ueberfall.tuerme-1') : nT > 1 ? T('ueberfall.tuerme', { zahl: nT }) : '') + (nB === 1 ? T('ueberfall.ballisten-1') : nB > 1 ? T('ueberfall.ballisten', { zahl: nB }) : '');
  karte.append(el('p', 'kampf-zeile kampf-gruppe vorhut', T('ueberfall.dein-dorf', {
    soldaten: soldatenIn(L.soldaten) ? truppenText(L.soldaten) : T('ueberfall.keine-soldaten'), tuerme
  })));
  karte.append(el('p', 'kampf-zeile leise', T('ueberfall.hilfe')));
  karte.append(knopf('knopf-haupt kampf-los', T('ueberfall.los'), 'armee', beginneVerteidigung));
  karte.hidden = false;
}

function beginneVerteidigung() {
  if (!K || K.art !== 'ueberfall' || K.phase !== 'vor') return;
  K.phase = 'anlauf'; K.zeit = 0;
  karte.hidden = true;
  szeneStart(K.S);
  const leute = K.G.lage.miliz.leute;
  knopfReserve.hidden = knopfRueckzug.hidden = false;
  knopfReserve.disabled = !(leute > 0);
  setzeText(knopfReserve.querySelector('.knopf-text'), T('ueberfall.knopf-mauer'));
  setzeText(knopfReserve.querySelector('.kampf-knopf-klein'), leute > 1 ? T('ueberfall.mauer-leute', { zahl: leute }) : leute === 1 ? T('ueberfall.mauer-leute-1') : T('ueberfall.mauer-keine'));
  knopfRueckzug.disabled = false;
  knopfRueckzug.classList.remove('sicher');
  setzeText(knopfRueckzug.querySelector('.knopf-text'), T('ueberfall.knopf-haeuser'));
  zeigeEreignis(TW('ereignis.angreifer-kommen'));
}

/* „Alle an die Mauer“: die Rechnung bekommt die Miliz ab der nächsten Runde, die Szene lässt die Leute zum Tor rennen */
function tippeMauer() {
  if (!K || (K.phase !== 'anlauf' && K.phase !== 'laeuft') || K.milizGerufen) return;
  const L = K.G.lage;
  if (!rufeMiliz(K.G, L.miliz.wert, L.miliz.leute)) {
    if (!kannMiliz(K.G)) { knopfReserve.disabled = true; zeigeEreignis(T('ueberfall.mauer-zu-spaet')); }
    return;
  }
  K.milizGerufen = true;
  szeneMiliz(K.S, L.miliz.leute);
  knopfReserve.disabled = true;
  setzeText(knopfReserve.querySelector('.knopf-text'), T('ueberfall.knopf-mauer-weg'));
  setzeText(knopfReserve.querySelector('.kampf-knopf-klein'), '');
  zeigeEreignis(T('ueberfall.mauer-los', { zahl: L.miliz.leute }));
}

function beendeVerteidigung() {
  const G = K.G;
  K.ausgang = G.haeuser ? 'haeuser' : G.sieg ? 'gehalten' : 'gepluendert';
  K.phase = 'finale'; K.zeit = 0;
  knopfReserve.hidden = knopfRueckzug.hidden = true;
  knopfRueckzug.classList.remove('sicher');
  setzeText(rundeEl, TW('kampfbild.vorbei'));        // nicht weiter „Runde x von 4“
  aktualisiereKopf(1);
  K.bericht = beendeUeberfall(spiel.z, G);
  szeneEnde(K.S, K.ausgang, { brennt: (K.bericht && K.bericht.beschaedigt) || [] });
  /* W13: wie beim Feldzug – liegen bleiben nur die Toten, Verwundete stehen auf und gehen ins Dorf */
  const eigene = K.S.einheiten.filter(u => u.seite === 'g' && u.rolle !== 'volk' && !u.belagerung).length;
  const alle = (G.vert && G.vert.soldatenZahl) || 0;
  szeneVerwundete(K.S, 'g', { alle: alle > 0 ? Math.round(eigene * Math.min(1, soldatenIn((K.bericht && K.bericht.verluste) || {}) / alle)) : 0 });
  zeigeEreignis(T('ueberfall.ende.' + K.ausgang));
}

/* „2 × Weizenfeld, Sägewerk“ */
function gebaeudeListe(ids) {
  const z = spiel.z, zahl = new Map();
  for (const id of ids || []) {
    const g = z.gebaeude.find(x => x.id === id);
    const name = g ? GEBAEUDE[g.typ]?.name || g.typ : '?';
    zahl.set(name, (zahl.get(name) || 0) + 1);
  }
  return [...zahl].map(([name, n]) => n > 1 ? n + ' × ' + name : name).join(', ');
}

function zeigeUeberfallErgebnis() {
  K.phase = 'ergebnis';
  const b = K.bericht || {}, L = K.G.lage;
  karte.replaceChildren();
  karte.className = 'kampf-karte ergebnis ueberfall ' + (b.sieg ? 'sieg' : 'niederlage');
  karte.append(el('div', 'kampf-titel', T(b.sieg ? 'ueberfall.gehalten' : 'ueberfall.gepluendert')));
  const satz = b.sieg ? 'ueberfall.gehalten-satz' : K.ausgang === 'haeuser' ? 'ueberfall.haeuser-satz' : 'ueberfall.gepluendert-satz';
  karte.append(el('p', 'kampf-zeile', T(satz, { volk: L.name })));
  const tote = b.verluste || {}, namentlich = gefallenSatz(b.gefallene);         // Veteranen beim Namen (KONZEPT 14.5)
  karte.append(el('p', 'kampf-zeile', namentlich ? T('veteranen.ueberfall-gefallen', { satz: namentlich }) : soldatenIn(tote) ? T('ueberfall.gefallen', { text: truppenText(tote) }) : T('ueberfall.niemand-gefallen')));
  for (const satz of befoerdertSaetze(b.befoerdert)) karte.append(el('p', 'kampf-zeile befoerdert', satz));
  if (b.toteEinwohner && b.toteEinwohner.length) karte.append(el('p', 'kampf-zeile schlecht', T('ueberfall.einwohner-gefallen', { namen: b.toteEinwohner.join(', ') })));
  if (b.gepluendert && Object.keys(b.gepluendert).length) {
    /* höchstens fünf Waren (die größten Mengen), der Rest als Zahl – sonst wird die Karte zu lang */
    const liste = Object.entries(b.gepluendert).sort((a, c) => c[1] - a[1]);
    const waren = warenText(Object.fromEntries(liste.slice(0, 5))) + (liste.length > 6 ? T('ueberfall.weitere', { zahl: liste.length - 5 }) : liste.length === 6 ? T('ueberfall.weitere-1') : '');
    karte.append(el('p', 'kampf-zeile schlecht', mitPunkt(TW('bericht.gepluendert', { waren }))));
  }
  if (b.beschaedigt && b.beschaedigt.length) karte.append(el('p', 'kampf-zeile schlecht', T('ueberfall.beschaedigt', { liste: gebaeudeListe(b.beschaedigt) })));
  if (b.ernteVerloren && b.ernteVerloren.length) karte.append(el('p', 'kampf-zeile', mitPunkt(TW('bericht.ernte-verloren', { zahl: b.ernteVerloren.length }))));
  if (b.beute && Object.keys(b.beute).length) karte.append(el('p', 'kampf-zeile gut', mitPunkt(TW('bericht.beute', { waren: warenText(b.beute) }))));
  if (b.befehle && b.befehle.mauer) karte.append(el('p', 'kampf-zeile leise', T('ueberfall.kosten-mauer', { zahl: b.miliz ? b.miliz.leute : L.miliz.leute })));
  if (b.befehle && b.befehle.haeuser) karte.append(el('p', 'kampf-zeile leise', T('ueberfall.kosten-haeuser')));
  karte.append(knopf('knopf-haupt kampf-los', T('ueberfall.heim'), 'ok', schliesse));
  karte.hidden = false;
  ereignisEl.hidden = true;
}

/* Prüfen: baut einen Mauerring (Kachel 12 … 39, je Seite ein Tor in der Mitte) um das Prüfdorf, stellt Soldaten,
   Türme, eine Balliste und Fallen an die Seite der Angreifer und lässt den Überfall in drei Takten ankommen. */
function pruefUeberfall(param) {
  rivaleStand(spiel.z);        // wie pruefKampf: derselbe Rivale wie ohne &ueberfall
  const z = spiel.z, zahl = (name, sonst) => param.has(name) ? Math.max(0, Number(param.get(name)) || 0) : sonst;
  const volk = z.welt.voelker[param.get('ueberfall')] ? param.get('ueberfall') : 'gallier';
  const richtung = SEITE_VON[param.get('richtung')] ? param.get('richtung') : richtungVon(volk);
  const s = SEITE_VON[richtung];
  const trupps = { wache: zahl('soldaten', 6), bogenschuetze: zahl('bogen', 2), speertraeger: zahl('speer', 0), legionaer: zahl('legio', 0), reiter: zahl('reiter', 0) };
  for (const id in trupps) for (let i = 0; i < trupps[id]; i++) { const e = erzeugeEinwohner(z, 26 * KACHEL, 30 * KACHEL); e.rolle = 'soldat'; e.einheit = id; }
  const platz = (typ, x, y) => {
    const def = GEBAEUDE[typ];
    z.gebaeude = z.gebaeude.filter(g => {
      const d = GEBAEUDE[g.typ];
      return g.typ === 'forum' || g.x + d.b <= x || g.x >= x + def.b || g.y + d.t <= y || g.y >= y + def.t;
    });
    return erzeugeGebaeude(z, typ, x, y, 'aktiv');
  };
  const ring = param.get('ring') || 'zu';
  const A = 12, B = 39, M = 26;
  const tor = { n: [M, A], s: [M, B], w: [A, M], o: [B, M] }[s];
  const aussen = { n: [0, -1], s: [0, 1], w: [-1, 0], o: [1, 0] }[s], quer = aussen[0] ? [0, 1] : [1, 0];
  const bei = (t, q) => [tor[0] + aussen[0] * t + quer[0] * q, tor[1] + aussen[1] * t + quer[1] * q];
  if (ring !== 'kein') {
    const typ = ring === 'stein' ? 'steinmauer' : 'palisade';
    const luecke = ring === 'offen' ? new Set([-3, -4, -5].map(q => bei(0, q).join(','))) : new Set();
    const tore = new Set([[M, A], [M, B], [A, M], [B, M]].map(p => p.join(',')));
    for (let i = A; i <= B; i++) for (const [x, y] of [[i, A], [i, B], [A, i], [B, i]]) {
      const k = x + ',' + y;
      if (luecke.has(k) || z.gebaeude.some(g => g.x === x && g.y === y && GEBAEUDE[g.typ].mauer)) continue;
      platz(tore.has(k) ? 'tor' : typ, x, y);
    }
  }
  /* Türme links und rechts hinter dem Tor, eine Balliste etwas weiter, Fallen davor */
  const innen = (t, q) => { const [x, y] = bei(-t, q); return [Math.min(x, x - (aussen[0] > 0 ? 1 : 0)), Math.min(y, y - (aussen[1] > 0 ? 1 : 0))]; };
  const tuerme = zahl('tuerme', 2), ballisten = zahl('ballisten', 1), fallen = zahl('fallen', 3);
  if (tuerme > 0) platz('wachturm', ...innen(1, -5));
  if (tuerme > 1) platz('wachturm', ...innen(1, 4));
  if (ballisten > 0) platz('balliste', ...innen(4, -2));
  for (let i = 0; i < fallen; i++) platz('fallen', ...bei(2 + i * 2, i % 2 ? 1 : 0));
  z.welt.erster.stand = 'vorbei';
  z.welt.feldzug = null;
  z.welt.ueberfall = { von: volk, richtung, ankunft: z.zeit.takt + (Number(param.get('ankunft')) || 3), staerke: Number(param.get('gegner')) || 24, erster: false };
  geaendert(z);
}
