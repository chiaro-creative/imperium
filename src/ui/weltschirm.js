/* Die Weltkarte als eigener Bildschirm über dem Dorf (Knopf unten links, oder „Karte“ an der Kaserne).
   Von Anfang an offen: 20 Völker rund ums Mittelmeer, die meisten noch im Nebel. Das große Ziel steht oben:
   alle Völker tributpflichtig machen.

     Karte        ein Finger verschiebt, zwei Finger oder Mausrad zoomen (ganze Stufen, Pixel bleiben scharf)
     Volk tippen  Tafel rechts: Haltung, Stärke, Marschzeit, Eigenheiten, Tribut – und „Angreifen“
     Angreifen    Soldaten wählen, Formation wählen, Vorschau (Stärke gegen Stärke, Aussichten, Proviant), Losmarschieren
     eigenes Dorf Verteidigung: Wert, was fehlt
     Berichte     Überfälle, Feldzüge, Tribut – der Kampf Schritt für Schritt

   Im Dorf selbst kommt von hier: die Warnung „Überfall in …“ oben in der Mitte, die Meldungen zu allem, was in der
   Welt geschieht, und das Fenster mit dem Kampfbericht (ui.menue === 'bericht').
   Grafik: grafik/weltkarte.js · Logik: welt/welt.js · Texte: welt/texte-welt.js (textWelt). */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { VOELKER, SPIELER, volkDef, ortVon, nachbarnVon } from '../daten/voelker.js';
import { FORMATION_IDS, FORMATIONEN } from '../daten/welt.js';
import { soldatenIn, reserveVorschlag } from '../welt/kampf.js';
import { formationsBild } from '../grafik/kampfszene.js';
import { EINHEITEN, EINHEITEN_IDS } from '../daten/einheiten.js';
import { soldaten } from '../dorf/militaer.js';
import {
  weltInfo, ueberfallInfo, verteidigungInfo, feldzugInfo, armeeStaerke, vorschauAngriff, kannAngreifen, schickeArmee, berichte
} from '../welt/welt.js';
import { textWelt } from '../welt/texte-welt.js';
import { KARTEN_B, KARTEN_H, ortZuPixel, zeichneWeltkarte, siedlungBei, SYMBOL } from '../grafik/weltkarte.js';
import { ui, setzeUi } from './uizustand.js';
import { el, knopf, setzeText, symbolBild } from './dom.js';
import { warenText, uhrText } from './format.js';
import { melde } from './meldungen.js';
import { weltHaken } from './leisten.js';
import { aktionenHaken } from './aktionen.js';
import { tutorialLaeuft } from './tutorial.js';
import { tutorialHaken, tutorialErlaubt } from './tutorial-haken.js';
import { kampfschirmOffen } from './kampfschirm.js';
import { starteHandel, wegText, handelTeil, zielInhalt, handelSig, schliesseHandel } from './handel.js';
import { starteSpielende } from './spielende.js';
import { hatHafen } from '../welt/welt.js';
import { startePlaner, oeffnePlaner, schliessePlaner, spaeherTeil, spaeherSig, erfahreneJe, erfahrenText } from './planer.js';
import { text } from '../texte.js';
import { WELT } from '../daten/welt.js';
import { gefallenSatz, befoerdertSaetze } from './fenster-chronik.js';    // Veteranen (KONZEPT 14.5)
import { starteDiplomatie, gunstTeil, gunstSig, haltungText, rivaleKopf, rivaleSig, rivaleTeil, schliesseGeschenk, mehrUnten } from './diplomatie.js';
import { rivaleInfo } from '../welt/rivale.js';
import { istVerbuendet } from '../welt/diplomatie.js';
import { istWinter } from '../welt/winter.js';                         // Jahreszeiten (KONZEPT 14.8)


const MEER = '#2f5f7a';
/* Auf der Karte stehen Rom und die Etrusker sonst übereinander (nur 17 Kartenpixel Abstand): Die Etrusker rücken
   für die Anzeige ein Stück nach Nordwesten in den Apennin. Die Logik (Marschzeit) rechnet weiter mit dem echten Ort. */
const ANZEIGE_ORT = { etrusker: { lon: 10.5, lat: 44.3 } };
const anzeigeOrt = v => ANZEIGE_ORT[v.id] || v.ort;
const TW = textWelt;

let schirm = null, leinwand = null, namenEl = null, tafel = null, zielEl = null, warnung = null, hud = null, rivaleKnopf = null;
let offen = false;
let zoom = 6, ox = 0, oy = 0;         // Gerätepixel je Kartenpixel; Verschiebung in Gerätepixeln
let dpr = 1, B = 0, H = 0;
let gewaehlt = null;                  // Volk-ID oder 'rom'
let modus = 'volk';                   // 'volk' | 'angriff' | 'berichte' | 'bericht'
let trupps = {}, formation = 'linie', berichtId = null;
let reserve = null;                   // Soldaten in der Reserve; null = Vorschlag (ein Drittel)
let lage = { siedlungen: [], wege: [], marsch: null };
let tafelSig = '', namenSig = '';

/* ------------------------------------------------------------------ Start */

export function starteWeltschirm(uiEl) {
  hud = uiEl.querySelector('.hud') || uiEl;

  schirm = el('div', 'weltschirm');
  schirm.hidden = true;
  leinwand = document.createElement('canvas');
  leinwand.className = 'welt-bild';
  namenEl = el('div', 'welt-namen');
  const kopf = el('div', 'welt-kopf');
  zielEl = el('div', 'welt-ziel');
  const berichteKnopf = knopf('welt-knopf', 'Berichte', 'auftraege', () => { modus = modus === 'berichte' ? 'volk' : 'berichte'; tafelSig = ''; });
  const zu = knopf('knopf-zu welt-zu', '', 'abbruch', schliesse);
  zu.setAttribute('aria-label', 'Schließen');
  /* Rivale (KONZEPT 14.2): Bild und „Rivale: Name · n Völker“; Antippen zeigt sein Volk (ui/diplomatie.js) */
  rivaleKnopf = knopf('welt-knopf welt-rivale', '', null, () => {
    const r = rivaleInfo(spiel.z);
    gewaehlt = r.volk; modus = 'volk'; zeigeVolk(r.volk); tafelSig = ''; takt();
  });
  kopf.append(zielEl, rivaleKnopf, berichteKnopf, zu);
  tafel = el('div', 'welt-tafel');
  tafel.addEventListener('pointerdown', e => e.stopPropagation());
  tafel.addEventListener('scroll', () => mehrUnten(tafel), { passive: true });
  schirm.append(leinwand, namenEl, kopf, tafel);
  hud.appendChild(schirm);

  /* Warnung im Dorf: Überfall angekündigt */
  warnung = knopf('welt-warnung', '', 'armee', () => oeffne('rom'));
  warnung.hidden = true;
  hud.appendChild(warnung);

  starteGesten();
  addEventListener('resize', () => { if (offen) passeAn(); });

  weltHaken.oeffne = () => oeffne();
  /* Für die Einführung: Zustand der Karte, Ort eines Volks auf dem Bildschirm, Karte dorthin schieben */
  tutorialHaken.welt = () => ({ offen, gewaehlt, modus, rechteck, zeige: zeigeVolk, schliesse });
  weltHaken.hinweis = z => !!ueberfallInfo(z);
  aktionenHaken.push((z, g) => g.typ === 'kaserne' ? [{ symbol: 'weltkarte', text: 'Karte', tun: () => oeffne() }] : []);

  haengeEreignisseAn();
  starteHandel(uiEl);          // Handelsfenster, Meldungen zu bedrohten Tributpflichtigen (ui/handel.js)
  starteSpielende(uiEl);       // Siegbild (ui/spielende.js)
  startePlaner(uiEl);          // Angriffsplaner (ui/planer.js)
  starteDiplomatie(uiEl);      // Geschenke, Bündnis, Rivale (ui/diplomatie.js)
  setInterval(takt, 250);

  /* Prüfen: ?pruef&welt (Karte offen), &welt=etrusker (Volk gewählt), &weltmodus=angriff|berichte */
  const param = new URLSearchParams(location.search);
  if (param.has('pruef') && param.has('welt')) setTimeout(() => {
    oeffne(param.get('welt') || null);
    if (param.get('weltmodus') === 'angriff') { const s = soldaten(spiel.z); for (const id of EINHEITEN_IDS) trupps[id] = s[id] || 0; modus = 'angriff'; }
    else if (param.get('weltmodus') === 'planer' && gewaehlt) oeffnePlaner(gewaehlt, { nachLos: () => { modus = 'volk'; tafelSig = ''; takt(); } });
    else if (param.get('weltmodus')) modus = param.get('weltmodus');
    tafelSig = ''; takt();
  }, 300);
}

/* Wo ein Volk gerade auf dem Bildschirm steht (CSS-Pixel), als Rechteck um sein Zeichen. */
function rechteck(id) {
  const s = lage.siedlungen.find(x => x.id === id);
  if (!s || !offen) return null;
  const p = ortZuPixel(s.lon, s.lat), r = schirm.getBoundingClientRect();
  const x = r.left + (p.x * zoom + ox) / dpr, y = r.top + (p.y * zoom + oy) / dpr, h = Math.max(22, 9 * zoom / dpr);
  return { left: x - h, top: y - h, right: x + h, bottom: y + h, width: 2 * h, height: 2 * h };
}

function zeigeVolk(id) {
  const v = VOELKER.find(x => x.id === id);
  if (!v || !offen) return;
  const p = ortZuPixel(anzeigeOrt(v).lon, anzeigeOrt(v).lat);
  ox = Math.round(B * 0.36 - p.x * zoom); oy = Math.round(H * 0.62 - p.y * zoom);      // links unten: oben steht Decimus, rechts die Tafel
  begrenze();
  namenSig = '';
}

function oeffne(auswahl = null) {
  if (!spiel.z || !tutorialErlaubt('welt')) return;
  setzeUi({ menue: null, auswahl: null, info: false });
  offen = true;
  schirm.hidden = false;
  hud.classList.add('welt-offen');
  gewaehlt = auswahl;
  modus = 'volk';
  tafelSig = ''; namenSig = '';
  passeAn(true);
  if (auswahl) zeigeVolk(auswahl);      // per Adresse, Warnung oder Knopf gewählt: das Volk ins Bild holen, nicht unter Kopf und Tafel
  requestAnimationFrame(zeichne);
  takt();
}

function schliesse() {
  schliesseHandel();
  schliessePlaner();
  schliesseGeschenk();
  offen = false;
  schirm.hidden = true;
  hud.classList.remove('welt-offen');
}

export function weltschirmOffen() { return offen; }
/** Die Karte von außen schließen (Siegbild → Chronik lesen). */
export function schliesseWeltschirm() { if (offen) schliesse(); }

/* ------------------------------------------------------------------ Ansicht */

function zoomMin() { return Math.max(2, Math.ceil(Math.max(B / KARTEN_B, H / KARTEN_H))); }
function zoomMax() { return zoomMin() + 5; }

function passeAn(neu = false) {
  dpr = Math.min(3, window.devicePixelRatio || 1);
  const r = schirm.getBoundingClientRect();
  B = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
  if (leinwand.width !== B || leinwand.height !== H) { leinwand.width = B; leinwand.height = H; }
  if (neu) {
    zoom = zoomMin() + 1;
    const p = ortZuPixel(SPIELER.ort.lon + 6, SPIELER.ort.lat - 2);       // Italien etwas links der Mitte: rechts steht die Tafel
    ox = Math.round(B / 2 - p.x * zoom); oy = Math.round(H / 2 - p.y * zoom);
  }
  begrenze();
  namenSig = '';
}

function begrenze() {
  zoom = Math.max(zoomMin(), Math.min(zoomMax(), Math.round(zoom)));
  const b = KARTEN_B * zoom, h = KARTEN_H * zoom;
  ox = b <= B ? Math.round((B - b) / 2) : Math.max(B - b, Math.min(0, Math.round(ox)));
  oy = h <= H ? Math.round((H - h) / 2) : Math.max(H - h, Math.min(0, Math.round(oy)));
}

function setzeZoom(neu, sx, sy) {
  neu = Math.max(zoomMin(), Math.min(zoomMax(), Math.round(neu)));
  if (neu === zoom) return;
  const kx = (sx - ox) / zoom, ky = (sy - oy) / zoom;
  zoom = neu;
  ox = sx - kx * zoom; oy = sy - ky * zoom;
  begrenze();
  namenSig = '';
}

/* ------------------------------------------------------------------ Gesten auf der Karte */

function starteGesten() {
  const finger = new Map();
  let abstand0 = 0, zoom0 = 0, bewegt = 0;
  const ort = e => { const r = leinwand.getBoundingClientRect(); return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr }; };
  leinwand.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { leinwand.setPointerCapture(e.pointerId); } catch { /* künstliches Ereignis */ }
    finger.set(e.pointerId, ort(e));
    bewegt = finger.size === 1 ? 0 : 99;
    if (finger.size === 2) { const [a, b] = [...finger.values()]; abstand0 = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); zoom0 = zoom; }
  });
  leinwand.addEventListener('pointermove', e => {
    const alt = finger.get(e.pointerId);
    if (!alt) return;
    const p = ort(e);
    finger.set(e.pointerId, p);
    if (finger.size === 1) {
      ox += p.x - alt.x; oy += p.y - alt.y;
      bewegt += Math.abs(p.x - alt.x) + Math.abs(p.y - alt.y);
      begrenze();
      namenSig = '';
    } else if (finger.size === 2) {
      const [a, b] = [...finger.values()];
      const abstand = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
      setzeZoom(zoom0 * abstand / abstand0, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  });
  const los = e => {
    const p = finger.get(e.pointerId);
    if (!p) return;
    finger.delete(e.pointerId);
    if (e.type === 'pointerup' && finger.size === 0 && bewegt < 10 * dpr) tippe(p.x, p.y);
  };
  leinwand.addEventListener('pointerup', los);
  leinwand.addEventListener('pointercancel', los);
  leinwand.addEventListener('wheel', e => {
    e.preventDefault();
    const p = ort(e);
    setzeZoom(zoom + (e.deltaY < 0 ? 1 : -1), p.x, p.y);
  }, { passive: false });
}

function tippe(sx, sy) {
  const kx = (sx - ox) / zoom, ky = (sy - oy) / zoom;
  const id = siedlungBei(lage, kx, ky, 14);
  if (!tutorialErlaubt('welt-volk', id)) return;
  gewaehlt = id;
  modus = 'volk';
  trupps = {}; formation = 'linie';
  tafelSig = '';
  takt();
}

/* ------------------------------------------------------------------ Lage für die Grafik */

function baueLage(z, info) {
  const u = ueberfallInfo(z), f = feldzugInfo(z);
  const siedlungen = [{
    id: SPIELER.id, lon: SPIELER.ort.lon, lat: SPIELER.ort.lat, haltung: 'eigen', nebel: false, angreifbar: false,
    gewaehlt: gewaehlt === SPIELER.id, bedroht: !!u
  }];
  for (const v of info.voelker) {
    siedlungen.push({
      id: v.id, lon: anzeigeOrt(v).lon, lat: anzeigeOrt(v).lat,
      haltung: !v.bekannt ? 'neutral' : v.herr === SPIELER.id || v.haltung === 'tribut' ? 'tribut' : v.haltung === 'feindlich' ? 'feindlich' : 'neutral',
      nebel: !v.bekannt, angreifbar: !!v.angreifbar && v.haltung !== 'tribut', gewaehlt: gewaehlt === v.id, bedroht: !!v.droht
    });
  }
  /* Wege: Nachbarschaften, jede einmal; nur wo mindestens ein Ende bekannt ist */
  const bekannt = new Set([SPIELER.id, ...info.voelker.filter(v => v.bekannt).map(v => v.id)]);
  const wege = [], gesehen = new Set();
  for (const a of [SPIELER.id, ...VOELKER.map(v => v.id)]) {
    for (const b of nachbarnVon(a) || []) {
      const k = a < b ? a + '|' + b : b + '|' + a;
      if (gesehen.has(k) || !(bekannt.has(a) && bekannt.has(b))) continue;
      gesehen.add(k);
      wege.push([a, b]);
    }
  }
  let marsch = null;
  if (f) {
    const gesamt = Math.max(1, (f.reisetage || 1) * 2400);
    const hin = f.phase !== 'zurueck';
    const anteil = f.phase === 'gefecht' ? 1 : Math.max(0, Math.min(1, f.anteil ?? 1 - f.restTakte / gesamt));   // anteil: mit dem Winter (welt/winter.js)

    marsch = hin ? { von: SPIELER.id, nach: f.ziel, anteil, eigen: true } : { von: f.ziel, nach: SPIELER.id, anteil, eigen: true };
    marsch.weg = f.weg;
  } else if (u) {
    marsch = { von: u.von, nach: SPIELER.id, anteil: Math.max(0, Math.min(1, 1 - u.restTakte / 2400)), eigen: false };
  }
  const r = rivaleInfo(z);                          // Rivale: Krone über seiner Hauptstadt, Zeichen bei seinen Untertanen
  /* Winter (KONZEPT 14.8): Hafen-Zeichen im Eis, der Seeweg zum gewählten Küstenvolk gesperrt gezeichnet */
  const zu = hatHafen(z) && istWinter(z), wahl = zu && info.voelker.find(v => v.id === gewaehlt);
  return { siedlungen, wege, marsch, hafen: hatHafen(z), rivale: r.besiegt ? null : { volk: r.volk, reich: r.untertanen },
    schnee: istWinter(z), winter: zu, seeZu: wahl && wahl.erreichbarGrund === 'zugefroren' ? wahl.id : null };

}

/* ------------------------------------------------------------------ Zeichnen */

function zeichne(jetzt) {
  if (!offen) return;
  const z = spiel.z;
  if (z) {
    const c = leinwand.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = MEER;
    c.fillRect(0, 0, B, H);
    c.setTransform(zoom, 0, 0, zoom, ox, oy);
    c.imageSmoothingEnabled = false;
    try { zeichneWeltkarte(c, lage, jetzt / 1000); } catch (fehler) { console.error(fehler); offen = false; }
    zeichneNamen();
  }
  requestAnimationFrame(zeichne);
}

function zeichneNamen() {
  const sig = zoom + '|' + ox + '|' + oy + '|' + lage.siedlungen.map(s => s.id + (s.nebel ? 'n' : '') + s.haltung).join(',');
  if (sig === namenSig) return;
  namenSig = sig;
  namenEl.textContent = '';
  for (const s of lage.siedlungen) {
    const p = ortZuPixel(s.lon, s.lat);
    const x = (p.x * zoom + ox) / dpr, y = ((p.y + SYMBOL.unten + 2) * zoom + oy) / dpr;
    if (x < -60 || y < -20 || x > B / dpr + 60 || y > H / dpr + 20) continue;
    const name = s.id === SPIELER.id ? SPIELER.name : volkDef(s.id)?.name || s.id;
    const n = el('span', 'welt-name' + (s.nebel ? ' nebel' : '') + ' h-' + s.haltung, name);
    n.style.left = Math.round(x) + 'px';
    n.style.top = Math.round(y) + 'px';
    namenEl.appendChild(n);
  }
}

/* ------------------------------------------------------------------ Laufend: Lage, Kopf, Tafel, Warnung */

function takt() {
  const z = spiel.z;
  if (!z) return;
  const u = ueberfallInfo(z);
  /* Warnung im Dorf */
  const zeigeWarnung = !!u && !offen;
  if (warnung.hidden === zeigeWarnung) warnung.hidden = !zeigeWarnung;
  hud.classList.toggle('warnung-an', zeigeWarnung);
  if (u) setzeText(warnung.querySelector('.knopf-text'), 'Überfall der ' + u.name + ' ' + TW('aus.' + u.richtung) + ' · in ' + uhrText(u.restTakte));
  if (!offen) return;

  const info = weltInfo(z);
  lage = baueLage(z, info);
  const tribut = info.voelker.filter(v => v.haltung === 'tribut' || v.herr === SPIELER.id).length;
  zielInhalt(zielEl, z, tribut, info.voelker.length);
  rivaleKopf(rivaleKnopf, z);
  baueTafel(z, info, u);
  mehrUnten(tafel);                     // Scroll-Zeichen unten an der Tafel
}

function zeile(klasse, inhalt) { return el('p', 'welt-zeile ' + (klasse || ''), inhalt); }

function baueTafel(z, info, u) {
  const f = feldzugInfo(z);
  const v = gewaehlt && gewaehlt !== SPIELER.id ? info.voelker.find(x => x.id === gewaehlt) : null;
  const sol = soldaten(z);
  const sig = JSON.stringify([modus, gewaehlt, v && [v.haltung, v.herr, v.bekannt, v.staerkeVon, v.staerkeBis, v.angreifbar, v.loyalitaet, v.droht && [v.droht.von, v.droht.tage]], trupps, formation, sol,
    u && [u.von, Math.ceil(u.restTakte / 100)], f && [f.ziel, f.phase, Math.ceil(f.restTakte / 100)], berichtId, berichte(z).length, z.forum.stufe,
    modus === 'angriff' ? Math.floor(z.lager?.brot || 0) : 0, handelSig(z), v && [v.weg, v.reisetage], v && v.bekannt ? spaeherSig(z, v) : '',
    v ? gunstSig(z, v) : '', rivaleSig(z)]);
  if (sig === tafelSig) return;
  tafelSig = sig;
  tafel.textContent = '';
  tafel.scrollTop = 0;

  if (modus === 'berichte') { tafelBerichte(z); return; }
  if (modus === 'bericht') { tafelBericht(z); return; }
  if (modus === 'angriff' && v) { tafelAngriff(z, v, sol); return; }

  /* Feldzug unterwegs: steht immer oben */
  if (f) {
    const k = el('div', 'welt-kasten');
    k.append(el('div', 'welt-titel2', 'Deine Armee: ' + TW('phase.' + f.phase)),
      zeile('', f.phase === 'gefecht' ? f.name : (f.phase === 'hin' ? 'Ziel: ' : 'Zurück von: ') + f.name + ' · noch ' + uhrText(f.restTakte)));
    tafel.appendChild(k);
  }
  if (u) {
    const k = el('div', 'welt-kasten gefahr');
    k.append(el('div', 'welt-titel2', 'Überfall der ' + u.name),
      zeile('', 'Sie kommen ' + TW('aus.' + u.richtung) + ', in ' + uhrText(u.restTakte) + '. Stärke etwa ' + rund(u.staerkeVon) + '–' + rund(u.staerkeBis) + '.'));
    tafel.appendChild(k);
  }

  if (!gewaehlt) {
    tafel.append(el('div', 'welt-titel', 'Weltkarte'),
      zeile('', 'Tippe ein Volk an. Angreifen kannst du, was an dein Gebiet grenzt (rote Ecken).'),
      zeile('leise', 'Wer besiegt ist, zahlt dir jede Jahreszeit Tribut – und seine Nachbarn rücken in Reichweite.'));
    return;
  }

  if (gewaehlt === SPIELER.id) { tafelEigenes(z, u); return; }
  if (!v) return;

  tafel.append(el('div', 'welt-titel', v.name), zeile('leise', v.region || ''));
  const rivale = rivaleTeil(z, v);                 // der Rivale: Bild, Reich, Plan (ui/diplomatie.js)
  if (rivale) tafel.appendChild(rivale);
  if (!v.bekannt) {
    tafel.append(zeile('', TW('karte.nebel')), zeile('leise', wegText(v)));
    return;
  }
  const herrName = v.herr && v.herr !== SPIELER.id ? volkDef(v.herr)?.name : null;
  const haltung = el('span', 'welt-marke h-' + (v.haltung || 'neutral'), haltungText(z, v) || (v.herr === SPIELER.id ? TW('haltung.tribut') : TW('haltung.' + (v.haltung || 'neutral'))));
  const marken = el('div', 'welt-marken');
  marken.appendChild(haltung);
  if (herrName) marken.appendChild(el('span', 'welt-marke', TW('karte.untertan', { herr: herrName })));
  tafel.appendChild(marken);
  /* Drohung eines Reichs gleich unter der Haltung: sie ist eilig und soll ohne Scrollen zu sehen sein */
  if (v.droht) tafel.appendChild(zeile('warn', TW('karte.droht', { herr: v.droht.name, wann: v.droht.tage <= 0 ? TW('karte.droht-heute') : v.droht.tage === 1 ? TW('karte.droht-morgen') : TW('karte.droht-tage', { zahl: v.droht.tage }) })));
  if (v.eigenheit) tafel.appendChild(zeile('', v.eigenheit));
  tafel.appendChild(zeile('zahl', (rund(v.staerkeVon) === rund(v.staerkeBis) ? TW('karte.staerke-genau', { zahl: rund(v.staerkeVon) }) : TW('karte.staerke', { von: rund(v.staerkeVon), bis: rund(v.staerkeBis) })) + ' · ' + wegText(v)));
  for (const m of v.merkmale || []) {
    const z2 = zeile('merkmal', '');
    z2.append(el('b', '', TW('merkmal.' + m) + ': '), document.createTextNode(TW('merkmal.' + m + '.satz')));
    tafel.appendChild(z2);
  }
  if (v.tribut) tafel.appendChild(zeile('leise', TW('karte.tribut', { waren: warenText(v.tribut) })));
  if (v.haltung === 'tribut' && v.loyalitaet != null) tafel.appendChild(zeile('zahl', TW('karte.loyalitaet', { zahl: Math.round(v.loyalitaet) })));

  const p = kannAngreifen(z, v.id);
  if (p.ok || p.grund === 'keine-truppen' || p.grund === 'zu-wenig-soldaten') {
    const gesamt = EINHEITEN_IDS.reduce((s, id) => s + (sol[id] || 0), 0);
    if (gesamt === 0) tafel.appendChild(zeile('warn', 'Du hast keine Soldaten. Bilde in der Kaserne welche aus.'));
    else {
      /* Angriff: der schnelle Weg (ein Schritt, wie das Tutorial ihn zeigt) und daneben der Planer (ui/planer.js) */
      const reihe = el('div', 'planer-tafel-knoepfe');
      reihe.append(knopf('knopf-haupt', TW('karte.angreifen'), null, () => {
        trupps = {}; for (const id of EINHEITEN_IDS) trupps[id] = sol[id] || 0;
        formation = 'linie'; modus = 'angriff'; tafelSig = ''; takt();
      }), knopf('planer-oeffnen', text('planer.knopf'), null, () => oeffnePlaner(v.id, { nachLos: () => { modus = 'volk'; tafelSig = ''; takt(); } })));
      tafel.appendChild(reihe);
    }
  } else {
    if (!(p.grund === 'schon-tribut' && istVerbuendet(z, v.id))) {      // Verbündete: das sagt schon der Satz „Ihr seid verbündet“
      tafel.appendChild(zeile(p.grund === 'schon-tribut' ? 'leise' : 'warn', TW('grund.' + p.grund, { abForum: p.abForum ?? 2 })));
    }
  }
  /* Späher: Knopf mit Preis und Dauer, unterwegs die Rückkehr, danach wie lange erkundet (ui/planer.js) */
  const spaeher = spaeherTeil(z, v, 'welt-breit');
  if (spaeher) {
    tafel.appendChild(spaeher);
    if (spaeher.tagName === 'BUTTON') tafel.appendChild(zeile('leise', text('planer.spaeher.wozu', { tage: WELT.spaeher.sichtTage + ' Tage' })));
  }
  const gunst = gunstTeil(z, v, () => { tafelSig = ''; takt(); });   // Gunst, Geschenk, Bündnis (ui/diplomatie.js)
  if (gunst) tafel.appendChild(gunst);
  const handel = handelTeil(z, v);
  if (handel) tafel.appendChild(handel);
}

function marschText(tage) { return tage === 1 ? TW('karte.reisetag') : TW('karte.reisetage', { zahl: String(tage).replace('.5', '\u00BD') }); }   // halbe Tage: See, Winter

function rund(n) { return Math.round(n || 0); }

/** Satz mit Schlusspunkt: „Gefallen: Kaeso, dazu 3 Soldaten.“ (steht schon ein Zeichen am Ende, bleibt es so) */
export function mitPunkt(s) { s = String(s || '').trimEnd(); return !s || /[.!?:…]$/.test(s) ? s : s + '.'; }

function tafelEigenes(z, u) {
  const vt = verteidigungInfo(z), sol = soldaten(z);
  const trupp = {}; for (const id of EINHEITEN_IDS) trupp[id] = sol[id] || 0;
  tafel.append(el('div', 'welt-titel', SPIELER.name), zeile('leise', SPIELER.region));
  const werte = el('div', 'welt-werte');
  werte.append(wert('Verteidigung', rund(vt.wert)), wert('Angriff', rund(armeeStaerke(z, trupp))), wert('Soldaten', vt.soldaten));
  tafel.appendChild(werte);
  tafel.appendChild(zeile('leise', (vt.ringGeschlossen ? (vt.steinRing ? 'Steinmauer geschlossen' : 'Palisade geschlossen') : 'Kein geschlossener Ring') + ' · ' + vt.tuerme + (vt.tuerme === 1 ? ' Wachturm' : ' Wachtürme')));
  if (u) tafel.appendChild(zeile(vt.wert >= u.staerkeBis ? 'gut' : vt.wert >= u.staerkeVon ? '' : 'warn',
    vt.wert >= u.staerkeBis ? 'Das sollte reichen.' : vt.wert >= u.staerkeVon ? 'Das wird knapp.' : 'Das reicht nicht. Sie werden plündern.'));
  for (const t of vt.tipps || []) tafel.appendChild(zeile('tipp', TW('tipp.' + t)));
}

function wert(name, zahl) {
  const w = el('div', 'welt-wert');
  w.append(el('span', 'welt-wert-zahl', String(zahl)), el('span', 'welt-wert-name', name));
  return w;
}

function tafelAngriff(z, v, sol) {
  tafel.append(el('div', 'welt-titel', 'Angriff auf die ' + v.name));
  for (const id of EINHEITEN_IDS) trupps[id] = Math.max(0, Math.min(sol[id] || 0, trupps[id] || 0));
  const erfahren = erfahreneJe(z, trupps);              // Veteranen, die mitziehen (KONZEPT 14.5): „davon 3 erfahren“
  for (const id of EINHEITEN_IDS) {
    const max = sol[id] || 0;
    if (!max && !trupps[id]) continue;
    const reihe = el('div', 'welt-trupp');
    const aendere = d => { trupps[id] = Math.max(0, Math.min(max, (trupps[id] || 0) + d)); tafelSig = ''; takt(); };
    const name = el('span', 'welt-trupp-name', EINHEITEN[id].name);
    if (erfahren[id]) name.appendChild(el('small', 'welt-trupp-rang', erfahrenText(id, erfahren[id])));
    reihe.append(name,
      knopf('welt-stufe', '−', null, () => aendere(-1)),
      el('span', 'welt-trupp-zahl', trupps[id] + ' / ' + max),
      knopf('welt-stufe', '+', null, () => aendere(1)));
    tafel.appendChild(reihe);
  }
  /* Reserve: wartet am Rand, bis man sie im Kampf nachschickt (einmal). Vorschlag: ein Drittel. */
  const gesamt = soldatenIn(trupps);
  const res = Math.max(0, Math.min(gesamt - 1, reserve ?? reserveVorschlag(trupps)));
  if (gesamt >= 2) {
    const reihe = el('div', 'welt-trupp welt-reserve');
    const aendere = d => { reserve = Math.max(0, Math.min(gesamt - 1, res + d)); tafelSig = ''; takt(); };
    reihe.append(el('span', 'welt-trupp-name', TW('karte.reserve')),
      knopf('welt-stufe', '−', null, () => aendere(-1)),
      el('span', 'welt-trupp-zahl', res + ' / ' + gesamt),
      knopf('welt-stufe', '+', null, () => aendere(1)));
    tafel.append(reihe, zeile('leise', TW('karte.reserve-satz')));
  }

  /* Formationen als Bild mit Namen; grüner Rand = passt zu diesem Gegner, roter = passt schlecht */
  tafel.appendChild(el('div', 'welt-titel2', 'Formation'));
  const formen = el('div', 'welt-formen');
  const passt = id => (v.merkmale || []).reduce((s, m) => s + (FORMATIONEN[id].gegen[m] || 0), 0);
  for (const id of FORMATION_IDS) {
    const wert = passt(id);
    const b = knopf('welt-form' + (id === formation ? ' aktiv' : '') + (wert > 0.001 ? ' passt' : wert < -0.001 ? ' passt-nicht' : ''), TW('formation.' + id), null,
      () => { formation = id; tafelSig = ''; takt(); });
    const bild = el('img', 'welt-form-bild');
    bild.alt = ''; bild.draggable = false; bild.src = formationsBild(id).toDataURL();
    b.prepend(bild);
    formen.appendChild(b);
  }
  tafel.append(formen, zeile('', TW('formation.' + formation + '.satz')));
  const gegen = FORMATIONEN[formation].gegen;
  const namen = f => Object.keys(gegen).filter(m => f(gegen[m])).map(m => TW('merkmal.' + m)).join(', ');
  if (namen(x => x > 0)) tafel.appendChild(zeile('leise', TW('formation.stark', { liste: namen(x => x > 0) })));
  if (namen(x => x < 0)) tafel.appendChild(zeile('leise', TW('formation.schwach', { liste: namen(x => x < 0) })));
  const hier = passt(formation);
  if (Math.abs(hier) > 0.001) tafel.appendChild(zeile(hier > 0 ? 'gut' : 'warn', TW(hier > 0 ? 'formation.passt' : 'formation.passt-nicht', { volk: v.name })));

  const p = vorschauAngriff(z, v.id, trupps, formation);
  const werte = el('div', 'welt-werte');
  werte.append(wert('Du', rund(p.eigene)), wert('Gegner', rund(p.gegnerVon) === rund(p.gegnerBis) ? rund(p.gegnerVon) : rund(p.gegnerVon) + '–' + rund(p.gegnerBis)));
  tafel.appendChild(werte);
  if (p.chance) tafel.appendChild(zeile(p.chance === 'gut' ? 'gut' : p.chance === 'schlecht' ? 'warn' : '', TW('chance.' + p.chance)));
  if (p.proviant) {
    tafel.appendChild(zeile('leise', TW('karte.proviant', { zahl: p.proviant.bedarf }) + ' (im Lager: ' + Math.floor(p.proviant.vorhanden) + ') · ' + marschText(p.reisetage)));
    if (p.proviant.faktor < 1) tafel.appendChild(zeile('warn', TW('karte.proviant-fehlt')));
    if (p.proviant.winter) tafel.appendChild(zeile('leise', TW('karte.winter')));
    if (p.winterMarsch) tafel.appendChild(zeile('leise', text('winter.marsch-zeile')));   // KONZEPT 14.8: langsamer im Winter

  }
  if (!p.ok && p.grund) tafel.appendChild(zeile('warn', TW('grund.' + p.grund, { abForum: p.abForum ?? 2 })));
  const knoepfe = el('div', 'welt-knoepfe');
  const los = knopf('knopf-haupt', 'Losmarschieren', 'armee', () => {
    const r = schickeArmee(spiel.z, { ziel: v.id, trupps: { ...trupps }, formation, reserve: res });
    if (!r.ok) { melde(TW('grund.' + r.grund, { abForum: r.abForum ?? 2 }), 'info'); return; }
    modus = 'volk'; reserve = null; tafelSig = ''; takt();
  });
  los.disabled = !p.ok;
  knoepfe.append(knopf('', 'Zurück', null, () => { modus = 'volk'; tafelSig = ''; takt(); }), los);
  tafel.appendChild(knoepfe);
}

/* ------------------------------------------------------------------ Berichte */

export function berichtTitel(b) {
  const name = b.volk ? volkDef(b.volk)?.name || b.volk : '';
  if (b.art === 'unterwerfung') return TW('bericht.unterwerfung', { herr: volkDef(b.herr)?.name || b.herr, volk: name });
  if (b.art === 'abfall') return TW('bericht.abfall', { volk: name });
  return TW('bericht.' + b.art, { volk: name, volkDat: name.endsWith('n') ? name : name + 'n' });   // Bündnis, Frieden: Dativ
}

function tafelBerichte(z) {
  tafel.appendChild(el('div', 'welt-titel', 'Berichte'));
  const liste = berichte(z);
  if (!liste.length) { tafel.appendChild(zeile('leise', 'Noch ist nichts geschehen.')); return; }
  for (const b of liste.slice(0, 14)) {
    const gut = b.sieg === true || b.art === 'buendnis' || b.art === 'frieden';
    const k = knopf('welt-bericht' + (b.sieg === false ? ' schlecht' : gut ? ' gut' : ''), berichtTitel(b), null, () => { berichtId = b.id; modus = 'bericht'; tafelSig = ''; takt(); });
    if (b.sieg != null) k.appendChild(el('small', '', b.sieg ? TW('bericht.sieg') : TW('bericht.niederlage')));
    tafel.appendChild(k);
  }
}

function tafelBericht(z) {
  const b = berichte(z).find(x => x.id === berichtId);
  tafel.appendChild(knopf('', 'Alle Berichte', null, () => { modus = 'berichte'; tafelSig = ''; takt(); }));
  if (b) fuelleBericht(tafel, b, false);
}

/** Füllt ein Element mit einem Bericht. Mit ablauf = true erscheinen die Schritte des Kampfs nacheinander. */
export function fuelleBericht(ziel, b, ablauf) {
  ziel.appendChild(el('div', 'welt-titel', berichtTitel(b)));
  if (b.sieg != null) ziel.appendChild(el('div', 'welt-ausgang ' + (b.sieg ? 'gut' : 'schlecht'), b.sieg ? TW('bericht.sieg') : TW('bericht.niederlage')));
  const danach = el('div', 'welt-danach');
  const fakten = [];
  const namentlich = gefallenSatz(b.gefallene);                                  // Veteranen beim Namen (KONZEPT 14.5)
  if (namentlich) fakten.push(namentlich);
  else if (b.verluste != null) { const n = typeof b.verluste === 'number' ? b.verluste : Object.values(b.verluste || {}).reduce((s, x) => s + (x || 0), 0); fakten.push(n > 0 ? TW('bericht.verluste', { zahl: n }) : TW('bericht.keine-verluste')); }
  fakten.push(...befoerdertSaetze(b.befoerdert));
  if (b.toteEinwohner?.length) fakten.push(TW('bericht.einwohner-gefallen', { namen: b.toteEinwohner.join(', ') }));
  if (b.befehle?.mauer) fakten.push(TW('bericht.mauer', { zahl: b.miliz?.leute ?? 0 }));
  if (b.befehle?.haeuser) fakten.push(TW('bericht.haeuser'));
  if (b.beute && Object.keys(b.beute).length) fakten.push(TW('bericht.beute', { waren: warenText(b.beute) }));
  if (b.gepluendert && Object.keys(b.gepluendert).length) fakten.push(TW('bericht.gepluendert', { waren: warenText(b.gepluendert) }));
  if (b.beschaedigt?.length) fakten.push(TW('bericht.beschaedigt', { zahl: b.beschaedigt.length }));
  if (b.erreicht) {                                                              // wie weit sie kamen (KONZEPT 15.3)
    const e = b.erreicht;
    if (e.forum) fakten.push(TW('bericht.forum-gefallen'));
    else if (e.naehe >= 2) fakten.push(TW('bericht.naehe', { zahl: Math.floor(e.naehe) }));
    if (e.lager) fakten.push(TW('bericht.lager-erreicht', { zahl: e.lager, von: e.lagerZahl }));
    else if (e.lagerZahl && !b.sieg) fakten.push(TW('bericht.lager-sicher'));
  }
  if (b.ernteVerloren?.length) fakten.push(TW(b.ernteVerloren.length === 1 ? 'bericht.ernte-verloren-1' : 'bericht.ernte-verloren', { zahl: b.ernteVerloren.length }));
  if (b.art === 'tribut' && b.waren && Object.keys(b.waren).length) fakten.push(warenText(b.waren));
  if (b.verfallen && Object.keys(b.verfallen).length) fakten.push(TW('bericht.verfallen', { waren: warenText(b.verfallen) }));
  const gruppen = Object.entries(b.gruppen || {});      /* Verluste je Gruppe (Auftrag Militär), nur wenn es mehrere gab */
  if (gruppen.length > 1) for (const [n, g] of gruppen) fakten.push(TW('bericht.gruppe', { gruppe: TW('gruppe.' + n), seite: TW('seite.' + g.seite), zahl: Object.values(g.verluste || {}).reduce((s, x) => s + x, 0) }));
  if (b.feindlich) fakten.push(TW('bericht.feindlich', { volk: volkName(b.volk) }));
  if (b.art === 'buendnis' || b.art === 'frieden') fakten.push(TW('bericht.' + b.art + '-satz'));   // Diplomatie (KONZEPT 14.1)
  for (const f of fakten) danach.appendChild(zeile('', mitPunkt(f)));

  const schritte = Array.isArray(b.verlauf) ? b.verlauf : [];
  if (!schritte.length) { ziel.appendChild(danach); return; }
  const max = Math.max(1, ...schritte.map(s => Math.max(s.eigene || 0, s.gegner || 0)));
  const liste = el('div', 'welt-verlauf');
  ziel.appendChild(liste);
  const eigenName = b.art === 'ueberfall' ? 'Dorf' : 'Du';
  const zeigeSchritt = i => {
    const s = schritte[i];
    const reihe = el('div', 'welt-schritt');
    const balken = el('div', 'welt-balken');
    const a = el('span', 'welt-balken-eigen'); a.style.width = Math.round((s.eigene || 0) / max * 100) + '%';
    const g = el('span', 'welt-balken-gegner'); g.style.width = Math.round((s.gegner || 0) / max * 100) + '%';
    const za = el('div', 'welt-balken-zeile'); za.append(el('span', 'welt-balken-name', eigenName), a, el('span', 'welt-balken-zahl', String(rund(s.eigene))));
    const zg = el('div', 'welt-balken-zeile'); zg.append(el('span', 'welt-balken-name', 'Gegner'), g, el('span', 'welt-balken-zahl', String(rund(s.gegner))));
    balken.append(za, zg);
    reihe.append(el('div', 'welt-schritt-text', TW('ereignis.' + s.ereignis)), balken);
    liste.appendChild(reihe);
    if (ablauf) reihe.scrollIntoView?.({ block: 'nearest' });
  };
  if (!ablauf) { schritte.forEach((_, i) => zeigeSchritt(i)); ziel.appendChild(danach); return; }
  let i = 0;
  const weiter = () => {
    if (!liste.isConnected) return;
    if (i < schritte.length) { zeigeSchritt(i++); setTimeout(weiter, 900); }
    else { ziel.appendChild(danach); danach.scrollIntoView?.({ block: 'nearest' }); }
  };
  weiter();
}

/** Fenster im Dorf: der Kampfbericht, Schritt für Schritt (ui.menue === 'bericht', ui.bericht = ID). */
export const BERICHT_FENSTER = {
  titel: () => 'Bericht',
  symbol: 'armee',
  gross: true,
  baue(inhalt, z) {
    const b = berichte(z).find(x => x.id === ui.bericht) || berichte(z)[0];
    const kasten = el('div', 'welt-berichtfenster');
    inhalt.appendChild(kasten);
    if (b) fuelleBericht(kasten, b, true);
    inhalt.appendChild(knopf('knopf-haupt welt-breit', 'Gut', 'ok', () => setzeUi({ menue: null })));
    return { aktualisiere() {} };
  }
};

/* ------------------------------------------------------------------ Was in der Welt geschieht → Meldungen */

function volkName(id) { return id === SPIELER.id ? SPIELER.name : volkDef(id)?.name || String(id || ''); }

function zeigeBericht(bericht) {
  if (!bericht || tutorialLaeuft()) return false;
  if (offen) { berichtId = bericht.id; modus = 'bericht'; tafelSig = ''; return true; }
  if (ui.modus !== 'normal') return false;
  setzeUi({ menue: 'bericht', bericht: bericht.id, auswahl: null, info: false });
  return true;
}

function haengeEreignisseAn() {
  bus.an('ueberfall-angekuendigt', u => melde(TW('meldung.ueberfall-angekuendigt', { volk: u.name, richtung: TW('aus.' + u.richtung) }), 'schlecht', { symbol: 'armee' }));
  bus.an('ueberfall-vorbei', ({ bericht }) => {
    if (!zeigeBericht(bericht)) melde(TW(bericht.sieg ? 'meldung.ueberfall-sieg' : 'meldung.ueberfall-niederlage', { volk: volkName(bericht.volk) }), bericht.sieg ? 'gut' : 'schlecht', { symbol: 'armee' });
  });
  bus.an('feldzug-gestartet', ({ feldzug }) => melde(TW('meldung.feldzug-gestartet', { volk: volkName(feldzug.ziel) }), 'info', { symbol: 'armee' }));
  bus.an('feldzug-kampf', ({ bericht }) => {
    if (kampfschirmOffen()) return;                 // der Spieler hat zugesehen: das Ergebnis steht dort
    if (!zeigeBericht(bericht)) melde(TW(bericht.sieg ? 'meldung.feldzug-sieg' : 'meldung.feldzug-niederlage', { volk: volkName(bericht.volk) }), bericht.sieg ? 'gut' : 'schlecht', { symbol: 'armee' });
  });
  bus.an('feldzug-heimgekehrt', () => melde(TW('meldung.feldzug-heimgekehrt'), 'gut', { symbol: 'armee' }));
  bus.an('tribut-erhalten', d => {
    if (d.waren && Object.keys(d.waren).length) melde(TW('meldung.tribut-erhalten', { waren: warenText(d.waren) }), 'gut', { symbol: 'muenzen' });
    if (d.verfallen && Object.keys(d.verfallen).length) melde(TW('meldung.tribut-verfallen'), 'schlecht', { symbol: 'lager' });
  });
  bus.an('tribut-wackelt', d => melde(TW('meldung.tribut-wackelt', { volk: volkName(d.volk) }), 'schlecht', { symbol: 'weltkarte' }));
  bus.an('volk-abgefallen', d => melde(TW('meldung.volk-abgefallen', { volk: volkName(d.volk) }), 'schlecht', { symbol: 'weltkarte' }));
  bus.an('volk-unterworfen', d => melde(TW('meldung.volk-unterworfen', { volk: volkName(d.volk), herr: volkName(d.herr) }), 'info', { symbol: 'weltkarte' }));
  bus.an('volk-feindlich', d => melde(TW('meldung.volk-feindlich', { volk: volkName(d.volk) }), 'schlecht', { symbol: 'weltkarte' }));
  bus.an('spiel-geladen', () => { if (offen) schliesse(); });
}

void symbolBild; void ortVon;
