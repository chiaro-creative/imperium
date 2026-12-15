/* Meldungen: kurze Hinweise oben unter der Leiste. Höchstens 3 gleichzeitig, sie verschwinden von selbst.
   Gleiche Meldungen (gleicher Schlüssel) werden zusammengefasst: „Palisade ist fertig. ×8“.
   Beim Schlafen wird gesammelt und danach das Wichtigste gezeigt (schlecht vor gut vor info).

   melde(text, art, { schluessel, symbol, summe }) – art: 'info' | 'gut' | 'schlecht'
     schluessel  gleiche Schlüssel werden zusammengefasst (Standard: der Text)
     summe       { zahl, text: n => '…' } – beim Zusammenfassen wird zahl addiert und der Text neu gebildet */

import { el, symbolBild, setzeText } from './dom.js';

const HOECHSTENS = 3;
const DAUER = { info: 4500, gut: 4500, schlecht: 7000 };
const RANG = { schlecht: 0, gut: 1, info: 2 };

let liste = null;           // Behälter im DOM
const offen = [];           // [{ schluessel, el, textEl, zahlEl, anzahl, summe, uhr, art }]
let sammeln = null;         // beim Schlafen: [{ text, art, mehr }]

export function starteMeldungen(eltern) {
  liste = el('div', 'meldungen');
  liste.setAttribute('role', 'status');
  liste.setAttribute('aria-live', 'polite');
  eltern.appendChild(liste);
}

/** Neue Meldung. */
export function melde(text, art = 'info', mehr = {}) {
  if (!text) return;
  if (sammeln) { sammeln.push({ text, art, mehr }); return; }
  zeige(text, art, mehr, 1);
}

function zeige(text, art, mehr, anzahl) {
  if (!liste) return;
  const schluessel = mehr.schluessel || text;
  const da = offen.find(m => m.schluessel === schluessel);
  if (da) {
    da.anzahl += anzahl;
    if (da.summe && mehr.summe) { da.summe.zahl += mehr.summe.zahl; setzeText(da.textEl, da.summe.text(da.summe.zahl)); }
    else setzeText(da.textEl, text);
    setzeText(da.zahlEl, da.anzahl > 1 && !da.summe ? '×' + da.anzahl : '');
    starteUhr(da);
    return;
  }
  while (offen.length >= HOECHSTENS) entferne(offen[0]);
  const m = { schluessel, anzahl, art, summe: mehr.summe ? { ...mehr.summe } : null };
  m.el = el('div', 'meldung meldung-' + art);
  if (mehr.symbol) m.el.appendChild(symbolBild(mehr.symbol, 32));
  m.textEl = el('span', 'meldung-text', m.summe ? m.summe.text(m.summe.zahl) : text);
  m.zahlEl = el('span', 'meldung-zahl', anzahl > 1 && !m.summe ? '×' + anzahl : '');
  m.el.append(m.textEl, m.zahlEl);
  m.el.addEventListener('click', e => { e.stopPropagation(); entferne(m); });
  liste.appendChild(m.el);
  offen.push(m);
  starteUhr(m);
}

function starteUhr(m) {
  clearTimeout(m.uhr);
  m.uhr = setTimeout(() => entferne(m), DAUER[m.art] || DAUER.info);
}

function entferne(m) {
  clearTimeout(m.uhr);
  const i = offen.indexOf(m);
  if (i >= 0) offen.splice(i, 1);
  m.el.remove();
}

/** Ab jetzt sammeln (vor dem Schlafen). */
export function sammleMeldungen() { if (!sammeln) sammeln = []; }

/** Gesammeltes zeigen: gleiche zusammenfassen, das Wichtigste zuerst, höchstens 3. */
export function zeigeGesammelte(ohne = []) {
  const s = (sammeln || []).filter(m => !ohne.includes(m.mehr.schluessel));
  sammeln = null;
  const gruppen = [];
  for (const m of s) {
    const schluessel = m.mehr.schluessel || m.text;
    const g = gruppen.find(x => x.schluessel === schluessel);
    if (g) {
      g.anzahl++; g.text = m.text;
      if (g.mehr.summe && m.mehr.summe) g.mehr = { ...g.mehr, summe: { ...g.mehr.summe, zahl: g.mehr.summe.zahl + m.mehr.summe.zahl } };
    } else gruppen.push({ schluessel, text: m.text, art: m.art, mehr: m.mehr, anzahl: 1, nr: gruppen.length });
  }
  gruppen.sort((a, b) => (RANG[a.art] ?? 2) - (RANG[b.art] ?? 2) || a.nr - b.nr);
  for (const g of gruppen.slice(0, HOECHSTENS)) zeige(g.text, g.art, g.mehr, g.anzahl);
}

/** Meldung mit diesem Schlüssel schließen (auch eine, die beim Schlafen gerade gesammelt wird). */
export function entferneMeldung(schluessel) {
  for (const m of offen.filter(m => m.schluessel === schluessel)) entferne(m);
  if (sammeln) sammeln = sammeln.filter(m => (m.mehr.schluessel || m.text) !== schluessel);
}

/** Alle Meldungen weg (neues Spiel, Laden). */
export function leereMeldungen() { while (offen.length) entferne(offen[0]); }
