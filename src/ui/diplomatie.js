/* Bedienung zu Diplomatie und Rivale (KONZEPT 14.1, 14.2).

   - Tafel eines Volks (ui/weltschirm.js): gunstTeil(z, v) – Balken „Gunst 40 von 70“ mit Marke an der Schwelle,
     Knopf „Geschenk“ und Knopf „Bündnis anbieten“; geht das Bündnis noch nicht, steht darunter in einem Satz, warum
     (welche Nachbarn fehlen, wie viel Gunst fehlt). Bei Verbündeten ein Satz.
   - Geschenk-Fenster über der Karte: Münzen, die gesuchten Waren (zählen doppelt) und die wertvollsten übrigen Waren.
     Je Zeile −/+ und „Schenken +n“; die Menge steht anfangs auf dem, was bis zum Ziel fehlt (Bündnis-Schwelle oder
     Frieden), höchstens ein Geschenk voll. Die Zeile, die damit am meisten bringt, steht oben (geschenkZeilen).
     Der Balken oben zeigt, wohin das Geschenk die Gunst bringt. Unten angeschnitten: ein Rand zeigt „es geht weiter“
     (mehrUnten).
   - Kopfzeile der Weltkarte: rivaleKopf(knopfEl, z) – Bild des Anführers und „Rivale: Name · n Völker“.
   - Tafel des Rivalen: rivaleTeil(z, v) – Bild, Name, Reich, nächster Plan.
   - Meldungen: Bündnis, Frieden, der Rivale spricht (nur bei Meilensteinen, höchstens eine in zwei Tagen – das
     entscheidet welt/rivale.js über 'spricht'), sein Fall.

   Prüf-Adressen: ?pruef&szene=voll&welt=gallier (Tafel), &schenken=gallier (Fenster), &rivale=3 (Rivale mit drei
   Untertanen, zum Ansehen), &gunst=50 (Gunst aller Völker). */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { text } from '../texte.js';
import { volkDef, nachbarnVon, SPIELER } from '../daten/voelker.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { DIPLOMATIE } from '../daten/diplomatie.js';
import { WELT } from '../daten/welt.js';
import {
  diplomatieInfo, geschenkListe, kannSchenken, schenke, bieteBuendnis, mengeFuer, gunst as gunstVon, istVerbuendet, stand as diploStand,
  preisJePunkt, stueckWert
} from '../welt/diplomatie.js';
import { rivaleInfo, stand as rivaleStand } from '../welt/rivale.js';
import { anfuehrerBild } from '../grafik/anfuehrer.js';
import { el, knopf, symbolBild, setzeText, setzeKlasse } from './dom.js';
import { warenName, ganz } from './format.js';
import { baueRahmen } from './fenster.js';
import { melde } from './meldungen.js';
import { spiele } from '../ton/ton.js';

let ebene = null, offen = null, uhr = null;

const name = id => volkDef(id)?.name || String(id || '');
/* „für die Gallier“, „mit den Römern“: die Namen stehen schon in der Mehrzahl */

/* „Gallier, Germanen und Iberer“ */
function namenListe(ids) {
  const n = ids.map(name);
  return n.length <= 1 ? n.join('') : n.slice(0, -1).join(', ') + text('buendnis.und') + n[n.length - 1];
}

const dativ = n => (String(n).endsWith('n') ? String(n) : n + 'n');

function anfuehrerName(volkId) {
  const r = rivaleInfo(spiel.z);
  return r.volk === volkId ? r.anfuehrer.name : name(volkId);
}

/** Einmal beim Start der Bedienung (aus ui/weltschirm.js). */
export function starteDiplomatie(uiEl) {
  const hud = uiEl.querySelector('.hud') || uiEl;
  ebene = el('div', 'diplo-ebene');
  hud.appendChild(ebene);
  bus.an('buendnis', d => { melde(text('buendnis.geschlossen', { volk: name(d.volk), volkDat: dativ(name(d.volk)) }), 'gut', { symbol: 'weltkarte' }); spiele('sieg'); });
  bus.an('frieden', d => melde(text('gunst.frieden', { volk: name(d.volk) }), 'gut', { symbol: 'weltkarte' }));
  bus.an('rivale-tat', d => {
    if (!d.spricht || !spiel.z) return;
    const a = anfuehrerName(d.rivale);
    const k = d.art === 'unterwirft' ? (text('rivale.sagt.unterwirft-' + d.anzahl) !== 'rivale.sagt.unterwirft-' + d.anzahl ? 'rivale.sagt.unterwirft-' + d.anzahl : 'rivale.sagt.unterwirft') : 'rivale.sagt.' + d.art;
    const frist = d.art === 'droht' ? ' ' + text(WELT.ki.tributDrohTage === 1 ? 'rivale.frist-1' : 'rivale.frist', { tage: WELT.ki.tributDrohTage }) : '';
    melde(text(k, { anfuehrer: a, volk: name(d.volk), zahl: d.anzahl || 0 }) + frist, d.art === 'unterwirft' ? 'info' : 'schlecht', { symbol: 'weltkarte' });
  });
  bus.an('rivale-besiegt', d => {
    const a = anfuehrerName(d.volk), n = (d.befreit || []).length;
    melde(text(n ? 'rivale.sagt.besiegt' : 'rivale.sagt.besiegt-allein', { anfuehrer: a, zahl: n }), 'gut', { symbol: 'weltkarte' });
  });
  bus.an('spiel-geladen', () => schliesseGeschenk());

  const param = new URLSearchParams(location.search);
  if (param.has('pruef')) setTimeout(() => {
    const z = spiel.z;
    if (!z) return;
    if (param.has('gunst')) { const d = diploStand(z); for (const id in z.welt.voelker) d.gunst[id] = Math.max(0, Math.min(100, Number(param.get('gunst')) || 0)); }
    if (param.has('rivale')) zeigeRivalen(z, Number(param.get('rivale')) || 0);
    if (param.get('schenken')) oeffneGeschenk(param.get('schenken'));
  }, 400);
}

/* Prüfen: Der Rivale bekommt n Untertanen (die schwächsten Nachbarn seines Reichs), ohne dass Zeit vergeht. Wie im Spiel
   (welt/rivale.js unterwirf) bleiben die Nachbarn deines Dorfs bis Tag WELT.ki.nachbarnSicherBisTag verschont. */
export function zeigeRivalen(z, n) {
  const r = rivaleStand(z), w = z.welt;
  const geschuetzt = Math.floor(z.zeit.takt / TAKTE_PRO_TAG) < WELT.ki.nachbarnSicherBisTag ? nachbarnVon(SPIELER.id) : [];
  for (let i = 0; i < n; i++) {
    const reich = [r.volk, ...Object.keys(w.voelker).filter(id => w.voelker[id].herr === r.volk)];
    const ziel = Object.keys(w.voelker).filter(id => !reich.includes(id) && !geschuetzt.includes(id) && w.voelker[id].herr === null && w.voelker[id].haltung !== 'tribut'
      && reich.some(h => (volkDef(h)?.nachbarn || []).includes(id))).sort((a, b) => w.voelker[a].staerke - w.voelker[b].staerke)[0];
    if (!ziel) break;
    w.voelker[ziel].herr = r.volk;
  }
  r.reich = Object.keys(w.voelker).filter(id => w.voelker[id].herr === r.volk);
}

/* ------------------------------------------------------------------ Tafel eines Volks */

/** Für die Unterschrift der Tafel: ändert sich, wenn sich an Gunst, Schwelle oder Bündnis etwas ändert. */
export function gunstSig(z, v) {
  if (!v || !v.bekannt) return '';
  const i = diplomatieInfo(z, v.id);
  const r = rivaleInfo(z);
  return JSON.stringify([i && [i.gunst, i.schwelle, i.zeigen, i.verbuendet, i.schenken.ok, i.schenken.grund, i.buendnis.ok, i.buendnis.grund,
    i.nachbarn.haben], r.volk === v.id ? [r.voelker, r.naechsteTatTage, r.besiegt] : 0]);
}

/** Haltung für die Marke auf der Tafel: „verbündet“ statt „tributpflichtig“. → Text oder null (= wie bisher) */
export function haltungText(z, v) {
  return v && v.haltung === 'tribut' && istVerbuendet(z, v.id) ? text('haltung.verbuendet') : null;
}

/* Balken 0 … 100 mit Marke an der Schwelle und hellem Stück für ein geplantes Geschenk */
function gunstBalken() {
  const b = el('div', 'gunst-balken');
  const fuell = el('span', 'gunst-fuell'), vor = el('span', 'gunst-vor'), marke = el('span', 'gunst-marke');
  b.append(fuell, vor, marke);
  b.setAttribute('role', 'meter');
  b.setAttribute('aria-valuemin', '0');
  b.setAttribute('aria-valuemax', String(DIPLOMATIE.hoechstens));
  return {
    el: b,
    setze(g, schwelle, plus = 0) {
      const H = DIPLOMATIE.hoechstens;
      fuell.style.width = (g / H * 100) + '%';
      vor.style.left = (g / H * 100) + '%';
      vor.style.width = (Math.max(0, Math.min(H - g, plus)) / H * 100) + '%';
      marke.style.left = 'calc(' + (schwelle / H * 100) + '% - 1px)';
      setzeKlasse(b, 'reicht', g >= schwelle);
      b.setAttribute('aria-valuenow', String(g));
    }
  };
}

/* Absage des Bündnisses als ein Satz */
function buendnisGrund(i) {
  const b = i.buendnis;
  if (b.grund === 'nachbarn') {
    const fehlt = b.noetig - b.haben;
    return text(fehlt === 1 ? 'buendnis.grund.nachbarn-eins' : 'buendnis.grund.nachbarn', { zahl: fehlt, namen: namenListe(b.fehlen) });
  }
  if (b.grund === 'gunst') return text('buendnis.grund.gunst', { gunst: b.gunst, schwelle: b.schwelle });
  if (b.grund === 'feindlich') return text('buendnis.grund.feindlich', { frieden: i.friedenAb });
  if (b.grund === 'untertan') return text('buendnis.grund.untertan', { herr: name(b.herr) });
  const k = 'buendnis.grund.' + b.grund;
  return text(k, { abForum: b.abForum ?? DIPLOMATIE.abForum }) === k ? text('buendnis.grund.unbekannt') : text(k, { abForum: b.abForum ?? DIPLOMATIE.abForum });
}

/** Teil der Tafel zur Diplomatie (null = nichts zeigen). nachher() baut die Tafel neu. */
export function gunstTeil(z, v, nachher = () => {}) {
  if (!v || !v.bekannt) return null;
  const i = diplomatieInfo(z, v.id);
  if (!i) return null;
  if (i.verbuendet) return el('p', 'welt-zeile gut gunst-verbuendet', text('buendnis.verbuendet'));
  if (!i.zeigen) return null;
  const teil = el('div', 'gunst-teil');
  const kopf = el('div', 'gunst-kopf');
  kopf.append(el('span', 'gunst-zahl', text(i.feindlich ? 'gunst.balken-frieden' : 'gunst.balken',
    { gunst: i.gunst, schwelle: i.schwelle, frieden: i.friedenAb })));
  const balken = gunstBalken();
  balken.setze(i.gunst, i.feindlich ? i.friedenAb : i.schwelle);
  teil.append(kopf, balken.el);
  const reihe = el('div', 'gunst-knoepfe');
  const geschenk = knopf('gunst-geschenk', text(i.schenken.ok ? 'gunst.knopf' : i.schenken.grund === 'schon-heute' ? 'gunst.knopf-heute' : 'gunst.knopf'), 'muenzen',
    () => oeffneGeschenk(v.id, nachher));
  setzeKlasse(geschenk, 'aus', !i.schenken.ok);
  const bund = knopf('knopf-haupt gunst-buendnis', text('buendnis.knopf'), null, () => {
    const r = bieteBuendnis(spiel.z, v.id);
    if (!r.ok) { spiele('geht_nicht'); melde(buendnisGrund({ ...i, buendnis: r }), 'info'); return; }
    nachher();
  });
  setzeKlasse(bund, 'aus', !i.buendnis.ok);
  bund.setAttribute('aria-disabled', String(!i.buendnis.ok));
  reihe.append(geschenk, bund);
  teil.appendChild(reihe);
  teil.appendChild(el('p', 'welt-zeile ' + (i.buendnis.ok ? 'gut' : 'leise') + ' gunst-grund', i.buendnis.ok ? text('buendnis.satz') : buendnisGrund(i)));
  if (!i.schenken.ok && i.schenken.grund !== 'schon-heute' && i.schenken.grund !== 'gunst-voll'
    && !(!i.buendnis.ok && i.buendnis.grund === i.schenken.grund && i.schenken.grund === 'zugefroren')) {
    teil.appendChild(el('p', 'welt-zeile leise', schenkGrund(i.schenken)));
  }
  return teil;
}

function schenkGrund(r) {
  if (r.grund === 'zu-wenig') return text('gunst.grund.zu-wenig', { zahl: r.preis ?? 1 });
  if (r.grund === 'untertan') return text('gunst.grund.untertan', { herr: name(r.herr) });
  const k = 'gunst.grund.' + r.grund;
  const t = text(k, { abForum: r.abForum ?? DIPLOMATIE.abForum });
  return t === k ? text('gunst.grund.unbekannt') : t;
}

/* ------------------------------------------------------------------ Rivale: Kopfzeile und Tafel */

/** Füllt den Knopf in der Kopfzeile der Weltkarte: Bild des Anführers und „Rivale: Name · n Völker“. */
export function rivaleKopf(knopfEl, z) {
  const r = rivaleInfo(z);
  if (!knopfEl.firstChild || knopfEl.dataset.volk !== r.volk) {
    knopfEl.textContent = '';
    knopfEl.dataset.volk = r.volk;
    const bild = anfuehrerBild(r.volk, 2).cloneNode();
    bild.getContext('2d').drawImage(anfuehrerBild(r.volk, 2), 0, 0);
    bild.className = 'rivale-bild';
    bild.setAttribute('aria-hidden', 'true');
    knopfEl.append(bild, el('span', 'rivale-text'));
  }
  const unter = Math.max(0, r.voelker - 1);            // ohne seine Hauptstadt – so viele nennt auch die Tafel
  const zahl = unter === 0 ? text('rivale.kein-volk') : unter === 1 ? text('rivale.ein-volk') : text('rivale.voelker', { zahl: unter });
  setzeText(knopfEl.lastChild, r.besiegt ? text('rivale.kopf-besiegt', { name: r.anfuehrer.name }) : text('rivale.kopf', { name: r.anfuehrer.name, zahl }));
  setzeKlasse(knopfEl, 'besiegt', r.besiegt);
  return r;
}

/** Für die Unterschrift der Kopfzeile */
export function rivaleSig(z) { const r = rivaleInfo(z); return r.volk + r.voelker + (r.besiegt ? 'b' : ''); }

/** Teil der Tafel, wenn das Volk der Rivale ist (oder war). → Element oder null */
export function rivaleTeil(z, v) {
  const r = rivaleInfo(z);
  if (!v || r.volk !== v.id) return null;
  const k = el('div', 'welt-kasten rivale-kasten');
  const kopf = el('div', 'rivale-tafel-kopf');
  const bild = anfuehrerBild(r.volk, 3).cloneNode();
  bild.getContext('2d').drawImage(anfuehrerBild(r.volk, 3), 0, 0);
  bild.className = 'rivale-bild gross';
  bild.setAttribute('aria-hidden', 'true');
  const spalte = el('div', 'rivale-spalte');
  spalte.append(el('div', 'welt-titel2', text('rivale.tafel-titel')),
    el('span', 'rivale-name', text('rivale.tafel-name', { name: r.anfuehrer.name, beiname: r.anfuehrer.beiname, volk: r.name })));
  kopf.append(bild, spalte);
  k.appendChild(kopf);
  if (r.besiegt) { k.appendChild(el('p', 'welt-zeile gut', text('rivale.tafel-besiegt'))); return k; }
  k.appendChild(el('p', 'welt-zeile', r.untertanen.length ? text('rivale.tafel-reich', { namen: namenListe(r.untertanen) }) : text('rivale.tafel-allein')));
  if (r.naechsteTatTage == null) k.appendChild(el('p', 'welt-zeile warn', text('rivale.tafel-voll')));
  else k.appendChild(el('p', 'welt-zeile leise', r.naechsteTatTage <= 1 ? text('rivale.tafel-plan-bald') : text('rivale.tafel-plan', { zahl: r.naechsteTatTage })));
  k.appendChild(el('p', 'welt-zeile leise', text('rivale.tafel-sieg')));
  return k;
}

/* ------------------------------------------------------------------ Geschenk-Fenster */

export function geschenkOffen() { return !!offen; }

/** Scroll-Zeichen (Tafel der Karte, Geschenk-Fenster): Klasse „mehr-unten“, solange unten noch etwas versteckt ist –
    das CSS zeichnet dann am unteren Rand einen schlichten Streifen in Pergament-Farben. */
export function mehrUnten(e) {
  if (!e || !e.isConnected) return;
  const mehr = e.scrollHeight - e.scrollTop - e.clientHeight > 4;
  if (e.classList.contains('mehr-unten') !== mehr) e.classList.toggle('mehr-unten', mehr);
}

/* runde Schrittweite: 1, 2, 5, 10, 20, 50 … */
function rundeSchritt(n) {
  if (n <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(n)), m = n / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/* Wie viel Gunst fehlt bis zum Ziel (Frieden bei Feinden, sonst die Schwelle), höchstens ein volles Geschenk */
function zielPlus(i) {
  const ziel = i.feindlich ? i.friedenAb : i.schwelle;
  const fehlt = ziel - i.gunst;
  return Math.max(1, Math.min(DIPLOMATIE.geschenkHoechstens, DIPLOMATIE.hoechstens - i.gunst, fehlt > 0 ? fehlt : DIPLOMATIE.geschenkHoechstens));
}

/** Zeilen des Geschenk-Fensters (ohne Browser, getestet): jede Ware aus geschenkListe mit der vorbelegten Menge
    (so viel, wie bis zum Ziel fehlt, höchstens ein volles Geschenk, nie mehr als im Lager) und dem Plus, das sie damit
    bringt (dieselbe Rechnung wie welt/diplomatie.js kannSchenken, auch wenn heute nicht geschenkt werden kann). Die Zeile mit dem größten Plus steht oben – so verschenkt der erste rote Knopf nie den Tag für einen Punkt
    (bei gleichem Plus bleibt die Reihenfolge: Münzen, Gesuchtes, Wertvollstes).
    → [ { ware, sucht, bestand, menge, plus } ] */
export function geschenkZeilen(z, volkId) {
  const i = diplomatieInfo(z, volkId);
  if (!i) return [];
  const ziel = zielPlus(i), preis = preisJePunkt(z, volkId);
  const erlaubt = Math.max(0, Math.min(DIPLOMATIE.geschenkHoechstens, DIPLOMATIE.hoechstens - i.gunst));
  return geschenkListe(z, volkId).map((r, nr) => {
    const menge = Math.min(Math.max(Math.floor(r.bestand), 0), mengeFuer(z, volkId, r.ware, ziel));
    const plus = preis > 0 ? Math.min(erlaubt, Math.floor(menge * stueckWert(volkId, r.ware) / preis + 1e-9)) : 0;
    return { ...r, menge, plus, nr };
  }).sort((a, b) => b.plus - a.plus || a.nr - b.nr).map(({ nr, ...r }) => r);
}

/** Öffnet das Geschenk-Fenster für ein Volk (über der Weltkarte). nachher() nach einem Geschenk. */
export function oeffneGeschenk(volkId, nachher = () => {}) {
  const z = spiel.z;
  if (!z || !volkDef(volkId) || !ebene) return;
  schliesseGeschenk();
  const rahmen = baueRahmen(ebene, {
    titel: text('gunst.fenster-titel', { volk: name(volkId) }), symbol: 'muenzen', gross: true, klasse: 'geschenk',
    schliessen: schliesseGeschenk
  });
  offen = { volk: volkId, rahmen, nachher, mengen: {}, zeilen: [], rueck: null, gewaehlt: null };
  const inhalt = rahmen.inhalt;
  const kopf = el('div', 'geschenk-kopf');
  offen.zahl = el('span', 'gunst-zahl');
  offen.balken = gunstBalken();
  offen.ziel = el('span', 'geschenk-ziel');
  kopf.append(offen.zahl, offen.balken.el, offen.ziel);
  offen.absage = el('p', 'geschenk-absage');
  inhalt.append(kopf, offen.absage);
  const liste = el('div', 'geschenk-liste');
  for (const r of geschenkZeilen(z, volkId)) {
    offen.mengen[r.ware] = r.menge;
    liste.appendChild(baueZeile(r));
  }
  inhalt.appendChild(liste);
  offen.rueckEl = el('p', 'geschenk-rueck');
  inhalt.append(offen.rueckEl, el('p', 'geschenk-hinweis', text('gunst.einmal', { zahl: DIPLOMATIE.geschenkHoechstens })));
  inhalt.addEventListener('scroll', () => mehrUnten(inhalt), { passive: true });
  aktualisiere();
  uhr = setInterval(aktualisiere, 400);
}

export function schliesseGeschenk() {
  if (uhr) { clearInterval(uhr); uhr = null; }
  if (offen) { offen.rahmen.hinten.remove(); offen = null; }
}

function baueZeile(r) {
  const zeile = el('div', 'geschenk-zeile' + (r.sucht ? ' sucht' : ''));
  const nameEl = el('div', 'geschenk-name');
  const klein = el('span', 'geschenk-klein');
  nameEl.append(el('span', 'geschenk-ware', r.ware === 'muenzen' ? text('gunst.muenzen') : warenName(r.ware)), klein);
  const menge = el('span', 'geschenk-menge');
  const weniger = knopf('geschenk-schritt', '−', null, () => aendere(r.ware, -1));
  const mehr = knopf('geschenk-schritt', '+', null, () => aendere(r.ware, 1));
  weniger.setAttribute('aria-label', 'weniger');
  mehr.setAttribute('aria-label', 'mehr');
  const tun = knopf('knopf-haupt geschenk-tun', text('gunst.schenken'), null, () => gib(r.ware));
  const plus = el('span', 'geschenk-plus');
  tun.appendChild(plus);
  zeile.append(symbolBild(r.ware, 32), nameEl, weniger, menge, mehr, tun);
  offen.zeilen.push({ ware: r.ware, sucht: r.sucht, klein, menge, tun, plus, weniger, mehr, zeile });
  return zeile;
}

function schritt(z, volkId, ware) { return rundeSchritt(mengeFuer(z, volkId, ware, 5)); }

function aendere(ware, richtung) {
  const z = spiel.z;
  if (!z || !offen) return;
  const s = schritt(z, offen.volk, ware), alt = offen.mengen[ware] || 0;
  const bestand = ganz(geschenkListe(z, offen.volk).find(r => r.ware === ware)?.bestand ?? 0);
  const voll = mengeFuer(z, offen.volk, ware, Math.min(DIPLOMATIE.geschenkHoechstens, DIPLOMATIE.hoechstens - gunstVon(z, offen.volk)));
  let neu = richtung > 0 ? Math.floor((alt + s) / s) * s : Math.ceil((alt - s) / s) * s;
  neu = Math.max(0, Math.min(neu, bestand, Math.max(voll, 0)));
  offen.mengen[ware] = neu;
  offen.gewaehlt = ware;
  offen.rueck = null;
  aktualisiere();
}

function gib(ware) {
  const z = spiel.z;
  if (!z || !offen) return;
  const n = offen.mengen[ware] || 0;
  const r = schenke(z, offen.volk, ware, n);
  if (r.ok) {
    spiele('muenzen');
    offen.rueck = { gut: true, text: text('gunst.geschenkt', { menge: r.menge, ware: ware === 'muenzen' ? text('gunst.muenzen') : warenName(ware), plus: r.plus })
      + (r.frieden ? ' ' + text('gunst.frieden', { volk: name(offen.volk) }) : '') };
    try { offen.nachher(); } catch (f) { console.error(f); }
  } else {
    spiele('geht_nicht');
    offen.rueck = { gut: false, text: schenkGrund(r) };
  }
  aktualisiere();
}

function aktualisiere() {
  const z = spiel.z;
  if (!z || !offen) return;
  const i = diplomatieInfo(z, offen.volk);
  const ziel = i.feindlich ? i.friedenAb : i.schwelle;
  const liste = geschenkListe(z, offen.volk);
  let vorschau = 0;
  for (const zl of offen.zeilen) {
    const r = liste.find(x => x.ware === zl.ware);
    const bestand = r ? r.bestand : 0;
    let n = offen.mengen[zl.ware] || 0;
    if (n > bestand) n = offen.mengen[zl.ware] = Math.max(0, Math.floor(bestand));
    setzeText(zl.menge, String(n));
    const p = n > 0 ? kannSchenken(z, offen.volk, zl.ware, n) : null;
    const knapp = p && !p.ok && p.grund === 'zu-wenig' ? ' · ' + text('gunst.zeile-zu-wenig', { zahl: p.preis ?? 1 }) : '';   // Absage mit Grund
    setzeText(zl.klein, (zl.sucht ? text('gunst.sucht') + ' · ' : '') + text('gunst.bestand', { zahl: ganz(bestand) }) + knapp);
    setzeText(zl.plus, p && p.ok ? text('gunst.plus', { zahl: p.plus }) : '');
    setzeKlasse(zl.tun, 'aus', !(p && p.ok));
    setzeKlasse(zl.weniger, 'aus', n <= 0);
    setzeKlasse(zl.mehr, 'aus', n >= bestand);
    setzeKlasse(zl.zeile, 'gewaehlt', offen.gewaehlt === zl.ware);
    if (p && p.ok && (offen.gewaehlt ? offen.gewaehlt === zl.ware : p.plus > vorschau)) vorschau = p.plus;
  }
  setzeText(offen.zahl, text(i.feindlich ? 'gunst.balken-frieden' : 'gunst.balken', { gunst: i.gunst, schwelle: i.schwelle, frieden: i.friedenAb }));
  offen.balken.setze(i.gunst, ziel, i.schenken.ok ? vorschau : 0);
  const fehlt = ziel - i.gunst;
  setzeText(offen.ziel, fehlt > 0 ? text(i.feindlich ? 'gunst.ziel-frieden' : 'gunst.ziel-buendnis', { zahl: fehlt }) : text(i.feindlich ? 'gunst.ziel-erreicht-frieden' : 'gunst.ziel-erreicht'));
  setzeText(offen.absage, i.schenken.ok ? '' : schenkGrund(i.schenken));
  offen.absage.hidden = i.schenken.ok;
  setzeText(offen.rueckEl, offen.rueck ? offen.rueck.text : '');
  setzeKlasse(offen.rueckEl, 'gut', !!offen.rueck?.gut);
  setzeKlasse(offen.rueckEl, 'schlecht', !!offen.rueck && !offen.rueck.gut);
  mehrUnten(offen.rahmen.inhalt);
}
