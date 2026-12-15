/* Bedienung zu Handel und Seewegen (KONZEPT 13.7, 13.8).

   - Handelsfenster: auf der Tafel eines Volks (Weltkarte) „Handeln“ → Fenster über der Karte mit zwei Listen
     (Kaufen: was sie anbieten; Verkaufen: was sie suchen). Je Zeile Symbol, Name, Preis je Stück, Rest für heute,
     eigener Bestand, −5 / +5 und „Kaufen“ bzw. „Verkaufen“ mit der Summe. Unten der Münzen-Stand und die letzte
     Rückmeldung (jede Absage in einem Satz). Der Handel wirkt sofort.
   - Für die Tafel (ui/weltschirm.js): wegText(v) „über See, 2 Tage“, handelTeil(z, v) (Knopf oder Absage),
     zielInhalt(el, z, zahl, von) (beide Ziele).
   - Meldungen, wenn ein KI-Reich nach einem Tributpflichtigen greift.

   Das Fenster baut sein DOM einmal je Volk und ändert danach nur Texte (Tipper gehen nicht verloren). */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { text } from '../texte.js';
import { volkDef } from '../daten/voelker.js';
import { HANDEL } from '../daten/handel.js';
import { handelInfo, kannHandeln, kaufe, verkaufe, summe, hatMarkt, triumphbogenSteht } from '../welt/handel.js';
import { el, knopf, symbolBild, setzeText, setzeKlasse } from './dom.js';
import { warenName, warenText, ganz } from './format.js';
import { baueRahmen } from './fenster.js';
import { melde } from './meldungen.js';
import { spiele } from '../ton/ton.js';

let ebene = null, offen = null, uhr = null;

const name = id => volkDef(id)?.name || String(id || '');
/* „mit den Römern“, „mit den Griechen“ */
const dativ = id => { const n = name(id); return n.endsWith('n') ? n : n + 'n'; };

/** Einmal beim Start der Bedienung (aus ui/weltschirm.js). */
export function starteHandel(uiEl) {
  const hud = uiEl.querySelector('.hud') || uiEl;
  ebene = el('div', 'handel-ebene');
  hud.appendChild(ebene);
  bus.an('tribut-bedroht', d => (spiel.z && spiel.z.welt && spiel.z.welt.rivale && spiel.z.welt.rivale.volk === d.von) ? null : melde(text('meldung.tribut-bedroht', { volk: name(d.volk), von: name(d.von), tage: d.tage }), 'schlecht', { symbol: 'weltkarte' }));
  bus.an('tribut-gehalten', d => melde(text('meldung.tribut-gehalten', { volk: name(d.volk), von: name(d.von) }), 'gut', { symbol: 'weltkarte' }));
  bus.an('tribut-verloren', d => melde(text('meldung.tribut-verloren', { volk: name(d.volk), herr: name(d.herr) }), 'schlecht', { symbol: 'weltkarte' }));
  bus.an('spiel-geladen', () => schliesseHandel());
  const param = new URLSearchParams(location.search);
  if (param.has('pruef') && param.get('handel')) setTimeout(() => oeffneHandel(param.get('handel')), 400);
}

export function handelOffen() { return !!offen; }

/* ------------------------------------------------------------------ Texte für die Tafel */

/** „1 Tag“, „2½ Tage“ */
export function tageText(tage) {
  if (tage <= 1) return text('see.tag');
  return text('see.tage', { zahl: String(tage).replace('.5', '½') });
}

/** Weg und Reisezeit eines Volks aus weltInfo: „über See, 2 Tage“ · „2 Tage Marsch“ · Satz, wenn nur über See. */
export function wegText(v) {
  if (v.weg === 'see') return text('see.weg-see', { tage: tageText(v.reisetage) });
  if (v.weg === 'land') return text('see.weg-land', { tage: tageText(v.reisetage) }) + (v.winter ? text('winter.weg-zusatz') : '');   // KONZEPT 14.8
  if (v.erreichbarGrund === 'zugefroren') return text('winter.see-zu');
  if (v.erreichbarGrund === 'braucht-hafen') return text('see.braucht-hafen');

  if (v.erreichbarGrund === 'nicht-erreichbar') return text('see.kein-weg');
  return text('see.weg-land', { tage: tageText(v.reisetage) });
}

/** Teil der Tafel zum Handel: Knopf „Handeln“ oder ein Satz, warum nicht (null = nichts zeigen). */
export function handelTeil(z, v) {
  const i = handelInfo(z, v.id);
  if (i.ok) return knopf('welt-breit handel-oeffnen', text('handel.knopf'), 'muenzen', () => oeffneHandel(v.id));
  if (i.grund === 'kein-markt') return el('p', 'welt-zeile leise', text('handel.grund.kein-markt'));


  return null;                       // feindlich, nicht erreichbar: steht schon auf der Tafel
}

/** Füllt die Zielanzeige der Weltkarte: „x von 20 Völkern zahlen Tribut“ und „Triumphbogen steht (noch nicht)“. */
export function zielInhalt(ziel, z, zahl, von) {
  if (!ziel.classList.contains('zwei-ziele')) {
    ziel.classList.add('zwei-ziele');
    ziel.textContent = '';
    ziel.append(el('span', 'ziel-eins'), el('span', 'ziel-zwei'));
  }
  const bogen = triumphbogenSteht(z);
  setzeText(ziel.firstChild, text('ziel.tribut', { zahl, von }));
  setzeText(ziel.lastChild, text(bogen ? 'ziel.bogen-steht' : 'ziel.bogen-fehlt'));
  setzeKlasse(ziel, 'bogen-steht', bogen);
}

/** Für die Unterschrift der Tafel: ändert sich, wenn der Handel möglich wird (Marktplatz fertig). */
export function handelSig(z) { return hatMarkt(z) ? 1 : 0; }

/* ------------------------------------------------------------------ Fenster */

function zahlText(n) {
  const r = Math.round(n * 100) / 100;
  return String(r).replace('.', ',');
}

/** Öffnet das Handelsfenster für ein Volk (über der Weltkarte). */
export function oeffneHandel(volkId) {
  const z = spiel.z;
  if (!z || !volkDef(volkId) || !ebene) return;
  schliesseHandel();
  const rahmen = baueRahmen(ebene, {
    titel: text('handel.titel', { volk: dativ(volkId) }), symbol: 'muenzen', gross: true, klasse: 'handel',
    schliessen: schliesseHandel
  });
  offen = { volk: volkId, rahmen, mengen: {}, zeilen: [], rueck: null };
  baueInhalt(rahmen.inhalt, z);
  aktualisiere();
  uhr = setInterval(aktualisiere, 400);
}

export function schliesseHandel() {
  if (uhr) { clearInterval(uhr); uhr = null; }
  if (offen) { offen.rahmen.hinten.remove(); offen = null; }
}

function baueInhalt(inhalt, z) {
  const info = handelInfo(z, offen.volk);
  offen.absage = el('p', 'handel-absage');
  offen.tribut = el('p', 'handel-hinweis', text('handel.tribut'));
  inhalt.append(offen.absage, offen.tribut);
  const listen = el('div', 'handel-listen');
  for (const art of ['kaufen', 'verkaufen']) {
    const block = el('section', 'handel-block');
    block.appendChild(el('h3', 'handel-kopf', text(art === 'kaufen' ? 'handel.liste-kaufen' : 'handel.liste-verkaufen')));
    for (const r of info[art] || []) block.appendChild(baueZeile(art, r));
    listen.appendChild(block);
  }
  inhalt.appendChild(listen);
  const fuss = el('div', 'handel-fuss');
  offen.muenzen = el('span', 'handel-muenzen');
  offen.rueckEl = el('span', 'handel-rueck');
  fuss.append(symbolBild('muenzen', 32), offen.muenzen, offen.rueckEl);
  inhalt.appendChild(fuss);
  inhalt.appendChild(el('p', 'handel-hinweis', text('handel.tag')));
}

function baueZeile(art, r) {
  const schluessel = art + '|' + r.ware;
  offen.mengen[schluessel] = HANDEL.schritt;
  const zeile = el('div', 'handel-zeile');
  const nameEl = el('div', 'handel-name');
  const titel = el('span', 'handel-ware', warenName(r.ware));
  const klein = el('span', 'handel-klein');
  nameEl.append(titel, klein);
  const menge = el('span', 'handel-menge');
  const weniger = knopf('handel-schritt', '−' + HANDEL.schritt, null, () => aendere(art, r.ware, -1));
  const mehr = knopf('handel-schritt', '+' + HANDEL.schritt, null, () => aendere(art, r.ware, 1));
  weniger.setAttribute('aria-label', 'weniger');
  mehr.setAttribute('aria-label', 'mehr');
  const tun = knopf('knopf-haupt handel-tun', text(art === 'kaufen' ? 'handel.kaufen' : 'handel.verkaufen'), null, () => handle(art, r.ware));
  const summeEl = el('span', 'handel-summe');
  tun.appendChild(summeEl);
  zeile.append(symbolBild(r.ware, 32), nameEl, weniger, menge, mehr, tun);
  offen.zeilen.push({ art, ware: r.ware, schluessel, klein, menge, tun, summeEl, weniger, mehr });
  return zeile;
}

/* höchste sinnvolle Menge: was heute geht und was du hast bzw. was ins Lager passt */
function hoechstens(info, art, ware) {
  const r = info[art].find(x => x.ware === ware);
  if (!r) return 0;
  return Math.max(0, art === 'kaufen' ? Math.min(r.rest, r.platz) : Math.min(r.rest, r.bestand));
}

function aendere(art, ware, richtung) {
  const z = spiel.z;
  if (!z || !offen) return;
  const info = handelInfo(z, offen.volk), k = art + '|' + ware, s = HANDEL.schritt;
  const alt = offen.mengen[k] || 0, max = hoechstens(info, art, ware);
  let neu = richtung > 0 ? Math.floor((alt + s) / s) * s : Math.ceil((alt - s) / s) * s;
  if (richtung > 0) neu = Math.min(neu, Math.max(max, alt));     // nie über das, was heute geht
  offen.mengen[k] = Math.max(0, neu);
  offen.rueck = null;
  aktualisiere();
}

function absageText(antwort, art) {
  const g = antwort.grund;
  if (g === 'tagesmenge') return text('handel.grund.tagesmenge-' + art, { rest: antwort.rest ?? 0 });
  if (g === 'zu-teuer') return text('handel.grund.zu-teuer', { zahl: antwort.fehlt?.muenzen ?? '?' });
  if (g === 'fehlt-ware') return text('handel.grund.fehlt-ware', { bestand: antwort.bestand ?? 0 });
  const k = 'handel.grund.' + g;
  return text(k) === k ? text('handel.grund.unbekannt') : text(k);
}

function handle(art, ware) {
  const z = spiel.z;
  if (!z || !offen) return;
  const n = offen.mengen[art + '|' + ware] || 0;
  const r = art === 'kaufen' ? kaufe(z, offen.volk, ware, n) : verkaufe(z, offen.volk, ware, n);
  if (r.ok) {
    spiele('muenzen');
    offen.rueck = { gut: true, text: text(art === 'kaufen' ? 'handel.gekauft' : 'handel.verkauft', { menge: r.menge, ware: warenName(ware), muenzen: warenText({ muenzen: r.muenzen }) || '0 Münzen' }) };
    /* nächste Menge: höchstens, was jetzt noch geht */
    const max = hoechstens(handelInfo(z, offen.volk), art, ware);
    offen.mengen[art + '|' + ware] = Math.min(n, max);
  } else {
    spiele('geht_nicht');
    offen.rueck = { gut: false, text: absageText(r, art) };
  }
  aktualisiere();
}

function aktualisiere() {
  const z = spiel.z;
  if (!z || !offen) return;
  const info = handelInfo(z, offen.volk);
  setzeText(offen.absage, info.ok ? '' : absageText(info, 'kaufen'));
  offen.absage.hidden = info.ok;
  offen.tribut.hidden = !info.tribut;
  for (const zl of offen.zeilen) {
    const r = info[zl.art].find(x => x.ware === zl.ware);
    if (!r) continue;
    const n = offen.mengen[zl.schluessel] || 0;
    setzeText(zl.klein, text('handel.je', { preis: zahlText(r.preis) }) + ' · ' + text('handel.rest', { zahl: r.rest }) + ' · ' + text('handel.bestand', { zahl: ganz(r.bestand) }));
    setzeText(zl.menge, String(n));
    setzeText(zl.summeEl, n > 0 ? String(summe(zl.ware, zl.art, n, info.tribut)) : '');
    const geht = n > 0 && kannHandeln(z, offen.volk, zl.art, zl.ware, n).ok;
    setzeKlasse(zl.tun, 'aus', !geht);
    setzeKlasse(zl.weniger, 'aus', n <= 0);
    setzeKlasse(zl.mehr, 'aus', n >= hoechstens(info, zl.art, zl.ware));
  }
  setzeText(offen.muenzen, text('handel.muenzen', { zahl: ganz(info.muenzen) }));
  const rueck = offen.rueck && !(offen.rueck.text === offen.absage.textContent) ? offen.rueck.text : '';
  setzeText(offen.rueckEl, rueck);
  setzeKlasse(offen.rueckEl, 'gut', !!offen.rueck?.gut);
  setzeKlasse(offen.rueckEl, 'schlecht', !!offen.rueck && !offen.rueck.gut);
}
