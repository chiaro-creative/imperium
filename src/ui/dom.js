/* Bausteine für die Bedienung: Elemente anlegen, Symbole, Gebäudebilder, Kostenzeilen, Balken.
   Regel für alle Teile der Bedienung: Das DOM wird einmal gebaut und danach nur noch in Text und Attributen
   geändert (setze… unten ändern nur, wenn sich wirklich etwas ändert). So gehen keine Tipper verloren. */

import { symbolUrl, gebaeudeBild } from '../grafik/symbole.js';
import { menge } from '../dorf/lager.js';
import { warenName, ganz } from './format.js';

export const PRUEF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pruef');

/** Element anlegen: el('div', 'klasse', 'Text') */
export function el(tag, klasse = '', inhalt = null) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (inhalt != null) e.textContent = inhalt;
  return e;
}

/** Hängt Kinder an und gibt das Elternelement zurück. */
export function dazu(eltern, ...kinder) {
  for (const k of kinder) if (k) eltern.appendChild(k);
  return eltern;
}

/** Knopf mit Symbol (freiwillig) und Beschriftung. beiTipp bekommt das Ereignis. */
export function knopf(klasse, beschriftung, symbolName, beiTipp) {
  const b = el('button', 'knopf ' + (klasse || ''));
  b.type = 'button';
  if (symbolName) b.appendChild(symbolBild(symbolName));
  const s = el('span', 'knopf-text', beschriftung);
  b.appendChild(s);
  if (beiTipp) b.addEventListener('click', e => { e.stopPropagation(); beiTipp(e); });
  return b;
}

/** Nur ändern, wenn anders (spart dem Browser Arbeit und lässt Tipper in Ruhe). */
export function setzeText(e, t) {
  const s = String(t ?? '');
  if (e.textContent !== s) e.textContent = s;
}
export function setzeKlasse(e, klasse, an) {
  if (e.classList.contains(klasse) !== !!an) e.classList.toggle(klasse, !!an);
}
export function setzeVerborgen(e, verborgen) {
  if (e.hidden !== !!verborgen) e.hidden = !!verborgen;
}
export function setzeAttr(e, name, wert) {
  const s = String(wert);
  if (e.getAttribute(name) !== s) e.setAttribute(name, s);
}

/** Scroll-Zeichen: Klasse „mehr-unten“, solange unten noch etwas versteckt ist – das CSS zeichnet dann am unteren
    Rand einen schlichten Streifen in Pergament-Farben (Fenster und Gebäudekarte in stil.css, Tafel der Weltkarte). */
export function mehrUnten(e) {
  if (!e || !e.isConnected) return;
  const mehr = e.scrollHeight - e.scrollTop - e.clientHeight > 4;
  if (e.classList.contains('mehr-unten') !== mehr) e.classList.toggle('mehr-unten', mehr);
}

/** Symbol als <img> (16 Bildpunkte, angezeigt in 16 oder 32 CSS-Pixeln: Klasse „s16“ / „s32“). */
export function symbolBild(name, groesse = 32) {
  const i = el('img', 'sym s' + groesse);
  i.alt = '';
  i.draggable = false;
  i.src = symbolUrl(name);
  return i;
}
export function setzeSymbol(img, name) {
  const url = symbolUrl(name);
  if (img.getAttribute('src') !== url) img.src = url;
}

/** Gebäudebild, so vergrößert, dass jeder Weltpixel eine ganze Zahl Gerätepixel wird (scharfe Pixel)
    und das Bild in maxB × maxH CSS-Pixel passt. */
export function gebaeudeBildEl(typ, stufe = 1, maxB = 64, maxH = 56) {
  const i = el('img', 'geb-bild');
  i.alt = '';
  i.draggable = false;
  setzeGebaeudeBild(i, typ, stufe, maxB, maxH);
  return i;
}
export function setzeGebaeudeBild(img, typ, stufe = 1, maxB = 64, maxH = 56) {
  let bild;
  try { bild = gebaeudeBild(typ, stufe); } catch { return; }
  const dpr = Math.max(1, Math.round((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) * 2) / 2);
  /* ganzzahlig, solange es passt; ist das Bild schon bei 1 Gerätepixel je Weltpixel zu groß (hohe Türme),
     wird es kleiner gerechnet, statt aus dem Bildfeld zu ragen */
  const roh = Math.min(maxB * dpr / bild.breite, maxH * dpr / bild.hoehe);
  const fach = roh >= 1 ? Math.floor(roh) : roh;
  if (img.getAttribute('src') !== bild.url) img.src = bild.url;
  img.style.width = (bild.breite * fach / dpr) + 'px';
  img.style.height = (bild.hoehe * fach / dpr) + 'px';
}

/** Kostenzeile: je Ware Symbol und Menge. Was im Lager fehlt, wird rot.
    Gibt { el, aktualisiere(z) } zurück. */
export function kostenZeile(kosten, klasse = '') {
  const zeile = el('span', 'kosten ' + klasse);
  const teile = [];
  for (const ware in kosten || {}) {
    const t = el('span', 'kosten-teil');
    t.title = warenName(ware);
    t.appendChild(symbolBild(ware, 16));
    const n = el('span', 'zahl', String(kosten[ware]));
    t.appendChild(n);
    zeile.appendChild(t);
    teile.push({ ware, soll: kosten[ware], t });
  }
  return {
    el: zeile,
    aktualisiere(z) { for (const k of teile) setzeKlasse(k.t, 'fehlt', ganz(menge(z, k.ware)) < k.soll); }
  };
}

/** Waren als Gewinn: „+20 [Holz]“ – ohne Rot. */
export function warenZeile(waren, vorzeichen = '') {
  const zeile = el('span', 'kosten');
  for (const ware in waren || {}) {
    const t = el('span', 'kosten-teil');
    t.title = warenName(ware);
    t.appendChild(symbolBild(ware, 16));
    t.appendChild(el('span', 'zahl', vorzeichen + waren[ware]));
    zeile.appendChild(t);
  }
  return zeile;
}

/** Balken 0 … 1. Gibt { el, setze(anteil) } zurück. */
export function balken(klasse = '') {
  const b = el('span', 'balken ' + klasse);
  const f = el('span', 'balken-fuell');
  b.appendChild(f);
  let alt = -1;
  return {
    el: b,
    setze(a) {
      const w = Math.round(Math.max(0, Math.min(1, a || 0)) * 1000) / 10;
      if (w !== alt) { alt = w; f.style.width = w + '%'; }
    }
  };
}
