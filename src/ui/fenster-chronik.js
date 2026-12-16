/* Fenster „Chronik“ (ui.menue === 'chronik', KONZEPT 14.6): ein Buch, nach Jahren geblättert. Links und rechts eine
   Seite (zwei Spalten), je Jahreszeit eine kleine Überschrift, je Eintrag eine kurze Zeile „Tag 3 · Satz“.
   Die Einträge schreibt dorf/chronik.js, die Sätze entstehen hier aus den Texten in src/texte/chronik.js.

   Dazu kleine Helfer für die Veteranen (KONZEPT 14.5), die Leute-Fenster, Kaserne, Kampfschirm und Berichte nutzen:
     rangZeichen(rang)          kleines Pixel-Zeichen (Winkel: silbern = erfahren, zwei goldene = Veteran)
     gefallenSatz(gefallene)    „Gefallen: Marcus der Standhafte, dazu 3 Soldaten“ oder null (niemand mit Rang)
     befoerdertSaetze(liste)    „Neuer Veteran: …“ / „2 Soldaten sind jetzt erfahren.“ */

import { spiel } from '../kern/aktuell.js';
import { PAL } from '../grafik/palette.js';
import { ZEIT } from '../daten/zeit.js';
import { volkDef } from '../daten/voelker.js';
import { ANFUEHRER } from '../daten/diplomatie.js';
import { text, hatText } from '../texte.js';
import { eintraege, jahre, GEWICHT, namenAus } from '../dorf/chronik.js';
import { vollerName } from '../dorf/veteranen.js';
import { el, knopf, symbolBild } from './dom.js';

/* Eigene Stile: hängen sich selbst ein (index.html bleibt unberührt). */
if (typeof document !== 'undefined' && document.head && !document.querySelector('link[href$="chronik.css"]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./chronik.css', import.meta.url).href;
  document.head.appendChild(l);
}

/* ------------------------------------------------------------------ Helfer für Namen und Völker */

const volkName = id => volkDef(id)?.name || String(id ?? '');
const dativ = n => (n.endsWith('n') ? n : n + 'n');

/** „A, B und C“ */
export function aufzaehlung(liste) {
  const l = liste.filter(Boolean);
  return l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l[l.length - 1];
}

/** Gefallene mit Rang beim Namen: „Gefallen: Marcus der Standhafte, dazu 3 Soldaten“. Ohne Namen → null. */
export function gefallenSatz(g) {
  if (!g || !Array.isArray(g.namen) || !g.namen.length) return null;
  const namen = g.namen.map(vollerName).join(', ');
  const rest = g.uebrige | 0;
  const teil = rest > 1 ? text('veteranen.dazu', { namen, zahl: rest }) : rest === 1 ? text('veteranen.dazu-1', { namen }) : namen;
  return text('veteranen.gefallen', { namen: teil });
}

/** Sätze zu den Beförderten eines Kampfs (höchstens zwei): neue Veteranen beim Namen, Erfahrene als Zahl. */
export function befoerdertSaetze(liste) {
  const aus = [];
  if (!Array.isArray(liste) || !liste.length) return aus;
  const vet = liste.filter(b => b.rang === 'veteran'), erf = liste.filter(b => b.rang === 'erfahren');
  if (vet.length) aus.push(text(vet.length > 1 ? 'veteranen.neu-veteranen' : 'veteranen.neu-veteran', { namen: aufzaehlung(vet.map(vollerName)) }));
  if (erf.length) aus.push(erf.length > 1 ? text('veteranen.neu-erfahren', { zahl: erf.length }) : text('veteranen.neu-erfahren-1', { name: erf[0].name || '' }));
  return aus;
}

/* ------------------------------------------------------------------ Rangzeichen */

/* Ein Winkel, 10 × 6 Pixel; a/A werden in der Farbe des Rangs gezeichnet. Licht von oben rechts: rechts heller. */
const WINKEL = [
  '....kk....',
  '...kaak...',
  '..kaAaak..',
  '.kaAkkaak.',
  'kaAk..kaak',
  'kkk....kkk'
];
const RANG_FARBEN = { erfahren: { a: 'i', A: 'I' }, veteran: { a: 'a', A: 'A' } };

/** Kleines Rangzeichen (Leinwand 10 × 10, angezeigt doppelt groß) oder null ohne Rang. */
export function rangZeichen(rang) {
  if (!RANG_FARBEN[rang] || typeof document === 'undefined') return null;
  const c = el('canvas', 'rang-zeichen ' + rang);
  c.width = 10; c.height = 10;
  c.setAttribute('aria-hidden', 'true');
  try {
    const g = c.getContext('2d');
    const f = RANG_FARBEN[rang];
    const male = dy => WINKEL.forEach((zeile, y) => [...zeile].forEach((p, x) => {
      if (p === '.') return;
      g.fillStyle = PAL[f[p] || p];
      g.fillRect(x, y + dy, 1, 1);
    }));
    if (rang === 'veteran') { male(4); male(0); } else male(2);
  } catch { /* ohne Bild geht es auch */ }
  return c;
}

/* ------------------------------------------------------------------ Sätze der Chronik */

const SEITE = { n: 'n', nord: 'n', norden: 'n', o: 'o', ost: 'o', osten: 'o', s: 's', sued: 's', sueden: 's', süd: 's', süden: 's', w: 'w', west: 'w', westen: 'w' };

function gefallenTeil(w) {
  const g = { namen: namenAus(w.namen), uebrige: w.uebrige | 0 };
  const satz = gefallenSatz(g);
  if (satz) return satz + '.';
  if (g.uebrige > 0) return g.uebrige === 1 ? text('chronik.gefallen-zahl-1') : text('chronik.gefallen-zahl', { zahl: g.uebrige });
  return '';
}

/* Der Rivale beim Namen seines Anführers; alte Einträge ohne das Feld: „Der Rivale“. */
const rivaleName = id => (id && ANFUEHRER[id] && ANFUEHRER[id].name) || text('chronik.der-rivale');

/** Der Satz zu einem Eintrag der Chronik. */
export function eintragText(e) {
  const w = e && e.werte || {};
  const volk = volkName(w.volk), werte = { ...w, volk, volkDat: dativ(volk) };
  const und = (...teile) => teile.filter(Boolean).join(' ');
  switch (e && e.art) {
    case 'gruendung': return text('chronik.gruendung', werte);
    case 'start': return text('chronik.start', werte);
    case 'forum': return text(w.stand ? 'chronik.forum-stand' : 'chronik.forum', werte);
    case 'tribut-stand': return text('chronik.tribut-stand', { voelker: aufzaehlung((w.voelker || []).map(volkName)) });
    case 'winter': return text('chronik.winter');
    case 'feldzug': return und(text(w.rueckzug ? 'chronik.feldzug-rueckzug' : w.sieg ? 'chronik.feldzug-sieg' : 'chronik.feldzug-niederlage', werte), gefallenTeil(w));
    case 'ueberfall': return und(text(w.sieg ? 'chronik.ueberfall-sieg' : 'chronik.ueberfall-niederlage', werte), gefallenTeil(w),
      w.einwohner > 1 ? text('chronik.mauer', { zahl: w.einwohner }) : w.einwohner === 1 ? text('chronik.mauer-1') : '');
    case 'tribut-gewonnen': return text('chronik.tribut-gewonnen', werte);
    case 'tribut-verloren': return text('chronik.tribut-verloren', werte);
    case 'triumphbogen': return text('chronik.triumphbogen');
    case 'geeint': return text('chronik.geeint');
    case 'veteran': {
      const namen = namenAus(w.namen).map(vollerName);
      return text(namen.length > 1 ? 'chronik.veteran' : 'chronik.veteran-1', { namen: aufzaehlung(namen) });
    }
    case 'buendnis': return text('chronik.buendnis', werte);
    case 'frieden': return text('chronik.frieden', werte);
    case 'rivale-tat': return text(hatText('chronik.rivale-tat.' + w.art) ? 'chronik.rivale-tat.' + w.art : 'chronik.rivale-tat', { ...werte, wer: rivaleName(w.rivale) });
    case 'rivale-besiegt': return text('chronik.rivale-besiegt', { ...werte, wer: rivaleName(w.volk) });
    case 'gerodet': {
      const s = SEITE[String(w.seite ?? '').toLowerCase()];
      return s ? text('chronik.gerodet', { seite: text('chronik.seite.' + s) }) : text('chronik.gerodet-ohne');
    }
    case 'erntefest': return text('chronik.erntefest', werte);
    case 'dorf-ereignis': return text(hatText('chronik.dorf.' + w.schluessel) ? 'chronik.dorf.' + w.schluessel : 'chronik.dorf');
    default: return '';
  }
}

/* ------------------------------------------------------------------ Fenster */

const JZ_SYMBOL = ['fruehling', 'sommer', 'herbst', 'winter'];
const JZ_NAME = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
let gewaehlt = null;                     // gewähltes Jahr, solange das Fenster offen ist (null = das letzte)

/** Öffnet die Chronik beim letzten Jahr (für den Knopf am Spielende). */
export function chronikVonVorn() { gewaehlt = null; }

export const CHRONIK_FENSTER = {
  titel: () => text('chronik.titel'),
  symbol: 'auftraege',
  gross: true,
  hoch: true,
  klasse: 'chronik',
  beimSchliessen() { gewaehlt = null; },
  baue(inhalt, z, rahmen) {
    const buch = el('div', 'chronik-buch');
    const kopf = el('div', 'chronik-kopf');
    const zurueck = knopf('knopf-klein chronik-blaettern', '‹', null, () => blaettere(-1));
    const weiter = knopf('knopf-klein chronik-blaettern', '›', null, () => blaettere(1));
    zurueck.setAttribute('aria-label', text('chronik.zurueck'));
    weiter.setAttribute('aria-label', text('chronik.weiter'));
    const jahrEl = el('span', 'chronik-jahr');
    kopf.append(zurueck, jahrEl, weiter);
    const seiten = el('div', 'chronik-seiten');
    /* Der Jahreswähler steht in der Titelleiste: Beim Lesen rollt nur die Seite darunter */
    if (rahmen) rahmen.kopf.insertBefore(kopf, rahmen.kopf.querySelector('.knopf-zu'));
    else buch.appendChild(kopf);
    buch.appendChild(seiten);
    inhalt.appendChild(buch);
    let sig = null;

    function blaettere(um) {
      const zz = spiel.z;
      if (!zz) return;
      const liste = jahre(zz);
      const jetzt = gewaehlt ?? liste[liste.length - 1];
      const i = Math.max(0, Math.min(liste.length - 1, liste.indexOf(jetzt) + um));
      gewaehlt = liste[i] ?? null;
      sig = null;
      aktualisiere(zz);
      inhalt.scrollTop = 0;
    }

    function aktualisiere(zz) {
      if (!zz) return;
      const alle = eintraege(zz), liste = jahre(zz);
      if (gewaehlt != null && !liste.includes(gewaehlt)) gewaehlt = null;
      const jahr = gewaehlt ?? liste[liste.length - 1] ?? 1;
      const imJahr = alle.filter(e => e.jahr === jahr);
      const neu = jahr + '|' + alle.length + '|' + JSON.stringify(imJahr[imJahr.length - 1] || null);
      if (neu === sig) return;
      sig = neu;
      const i = liste.indexOf(jahr);
      jahrEl.textContent = text('chronik.jahr', { jahr });
      zurueck.disabled = i <= 0;
      weiter.disabled = i < 0 || i >= liste.length - 1;
      zurueck.classList.toggle('aus', zurueck.disabled);
      weiter.classList.toggle('aus', weiter.disabled);
      seiten.textContent = '';
      if (!imJahr.length) { seiten.appendChild(el('p', 'chronik-leer', text('chronik.leer'))); return; }
      let jz = -1, block = null;
      for (const e of imJahr) {
        if (e.jahreszeit !== jz) {
          jz = e.jahreszeit;
          block = el('section', 'chronik-zeit');
          const t = el('h3', 'chronik-zeit-titel');
          t.append(symbolBild(JZ_SYMBOL[jz] || 'zeit', 16), el('span', '', JZ_NAME[jz] || ''));
          block.appendChild(t);
          seiten.appendChild(block);
        }
        const zeile = el('p', 'chronik-zeile' + ((GEWICHT[e.art] ?? 1) >= 3 ? ' wichtig' : ''));
        zeile.append(el('span', 'chronik-tag', String((e.tag % ZEIT.tageProJahreszeit) + 1)), el('span', 'chronik-satz', eintragText(e)));
        zeile.firstChild.setAttribute('aria-label', text('chronik.tag', { tag: (e.tag % ZEIT.tageProJahreszeit) + 1 }));
        block.appendChild(zeile);
      }
    }

    aktualisiere(z || spiel.z);
    return { aktualisiere };
  }
};
