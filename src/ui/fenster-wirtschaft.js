/* Übersicht (unten links und am Forum): Was habe ich, was fehlt, wo hakt es? (KONZEPT 15.2)
     oben      wie viele Betriebe arbeiten, mit welcher Leistung, Münzen am Tag (dorf/miete.js)
     Gebäude   je Typ Anzahl, Stufen und Zustand; ein Tipp springt hin, bei mehreren klappt die Liste auf
     Waren     je Ware ein Urteil (zu wenig, zu viel, passt) mit einem Satz warum (dorf/bilanz.js)
     Wo hakt es?   jeder Betrieb, der steht, mit dem Grund; ein Tipp springt hin
   Öffnen: setzeUi({ menue: 'wirtschaft', uebersicht: 'gebaeude' | 'waren' | 'engpass' }); ohne Angabe der zuletzt gewählte Reiter.
   Texte: texte/dorf-bedienen.js („uebersicht.…“), Stile: ui/uebersicht.css. */

import { spiel } from '../kern/aktuell.js';
import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { betriebZustand } from '../dorf/produktion.js';
import { werkzeugLage } from '../dorf/ausbau.js';
import { warenBilanz, gebaeudeBilanz } from '../dorf/bilanz.js';
import { muenzenJeTag } from '../dorf/miete.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, gebaeudeBildEl, setzeKlasse } from './dom.js';
import { kette } from '../daten/ketten.js';
import { warenName, warenNamenText } from './format.js';
import { ui, setzeUi } from './uizustand.js';
import { zeige } from './kamera.js';

const REITER = ['gebaeude', 'waren', 'engpass'];
let letzterReiter = 'gebaeude';

/** Zahlen zur Wirtschaft; auch für Tests und andere Fenster. */
export function wirtschaftsLage(z) {
  const je = {};                               // Ware → { rein, raus } je Tag
  const merke = (ware, feld, menge) => { (je[ware] ||= { rein: 0, raus: 0 })[feld] += menge; };
  const stehen = [];
  let betriebe = 0, laufen = 0, leistung = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !(def.rezepte || def.feld) || !def.arbeitsplaetze) continue;
    const b = betriebZustand(z, g);
    if (b.grund === 'im-bau') { stehen.push({ g, def, grund: 'im-bau', fehlt: [] }); continue; }
    betriebe++;
    const steht = b.grund && b.grund !== 'nacht';
    if (steht) { stehen.push({ g, def, grund: b.grund, fehlt: b.fehlt || [] }); continue; }
    const kraft = (b.plaetze ? b.besetzt / b.plaetze : 1) * (b.weg ? 1 + (REGELN.wegBonus || 0) : 1) * (1 + (b.staerke?.bonus || 0));
    if (def.rezepte && b.rezept) {
      laufen++; leistung += Math.min(1, b.plaetze ? b.besetzt / b.plaetze : 1);
      const jeTag = 2400 / b.rezept.takte * kraft;
      for (const w in b.rezept.rein) merke(w, 'rein', b.rezept.rein[w] * jeTag);
      for (const w in b.rezept.raus) merke(w, 'raus', b.rezept.raus[w] * jeTag);
    } else if (def.feld) {
      if (g.feld && g.feld.gesaet) { laufen++; leistung += 1; merke(def.feld.ware, 'raus', def.feld.ertrag * 2400 / def.feld.reifNach); }
      /* leer heißt: wartet auf die Saatzeit. Gesät wird von selbst (KONZEPT 15.2), also kein Engpass */
    }
  }
  return { betriebe, laufen, leistung: betriebe ? leistung / betriebe : 0, stehen, je };
}

function rund1(n) { return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10).replace('.', ','); }
const mitVorzeichen = n => (n > 0 ? '+' : n < 0 ? '−' : '') + rund1(Math.abs(n));

/** „+12“ für die Anzeige an den Münzen (ui/leisten.js). */
export function muenzenTagText(z) { return mitVorzeichen(muenzenJeTag(z).summe) || '0'; }

/** „Miete +8, Tribut +4, Ausgaben −2“ – nur, was es gibt. */
export function muenzenTeile(m) {
  return ['miete', 'tribut', 'praegerei'].filter(k => m[k] > 0).map(k => text('uebersicht.' + k) + ' +' + rund1(m[k]))
    .concat(m.ausgaben > 0 ? [text('uebersicht.ausgaben') + ' −' + rund1(m.ausgaben)] : []).join(', ');
}

/** Grund, warum ein Betrieb steht, in zwei, drei Worten. */
export function stehGrund(grund, fehlt = []) {
  const s = text('uebersicht.grund.' + grund, { ware: warenNamenText(fehlt) || text('fenster.lager') });
  return s === 'uebersicht.grund.' + grund ? text('uebersicht.grund.sonst') : s;
}

/* Gründe, gegen die man sofort etwas tun kann, zuerst; was der Spieler selbst so wollte oder nur die Zeit löst, zuletzt. */
const GRUND_RANG = ['beschaedigt', 'ohne-strasse', 'keine-arbeiter', 'fehlt-ware', 'lager-voll', 'arbeit-ruht', 'zugefroren', 'pausiert'];
const WARTET_AB = GRUND_RANG.indexOf('lager-voll');
const ESSEN = ['brot', 'weizen', 'mehl', 'fisch'];
export const ENGPASS_ZEILEN = 6;               // so viele zeigt der Reiter zuerst, der Rest kommt auf Knopfdruck

/** „Wo hakt es?“: gleiche Fälle (gleiches Gebäude, gleicher Grund) zusammen, das Dringendste zuerst: erst, was wenig da ist
    (Essen vor allem anderen), dann nach Grund, dann nach Zahl. bilanz = warenBilanz(z).
    → [{ typ, grund, fehlt, ids, ware (davon ist zu wenig da) | null }] */
export function engpaesse(stehen, bilanz) {
  const knapp = new Set(bilanz.filter(w => w.urteil === 'zu-wenig').map(w => w.ware));
  const je = new Map();
  for (const s of stehen) {
    if (s.grund === 'im-bau') continue;
    const k = [s.g.typ, s.grund, ...s.fehlt].join('|');
    if (!je.has(k)) {
      const raus = kette(s.g.typ).raus.filter(w => knapp.has(w));
      je.set(k, { typ: s.g.typ, grund: s.grund, fehlt: s.fehlt, ids: [], ware: raus.find(w => ESSEN.includes(w)) || raus[0] || null });
    }
    je.get(k).ids.push(s.g.id);
  }
  const rang = e => { const r = GRUND_RANG.indexOf(e.grund); return r < 0 ? GRUND_RANG.length : r; };
  const not = e => (rang(e) >= WARTET_AB ? 3 : !e.ware ? 2 : ESSEN.includes(e.ware) ? 0 : 1);
  return [...je.values()].sort((a, b) => not(a) - not(b) || rang(a) - rang(b) || b.ids.length - a.ids.length);
}

/** Zustand eines Gebäudes aus gebaeudeBilanz in Worten („steht: kein Arbeiter“); '' = nichts zu sagen (Haus, Mauer). */
export function teilText(t) {
  if (t.art === 'bau') return text('uebersicht.im-bau');
  if (t.art === 'ausbau') return text('uebersicht.im-ausbau');
  if (t.art === 'steht') return text('uebersicht.steht-eins', { grund: stehGrund(t.grund, t.fehlt) });
  if (t.art === 'ruhig') return t.grund === 'falsche-jahreszeit' ? text('uebersicht.ruht') : '';
  return t.grund === 'reif' ? text('uebersicht.reif') : text('uebersicht.arbeitet');
}

/** Zustand aller Gebäude eines Typs in einem Satzstück. */
export function zustandText(e) {
  if (e.zahl === 1) return teilText(e.teile[0]);
  if (e.steht) return text(e.steht === 1 ? 'uebersicht.steht-eins' : 'uebersicht.steht-mehr', { zahl: e.steht, grund: stehGrund(e.teile[0].grund, e.teile[0].fehlt) });
  if (e.bau) return text('uebersicht.im-bau-mehr', { zahl: e.bau });
  const t = e.teile.find(t => t.art === 'laeuft');
  return t ? (t.grund === 'reif' ? text('uebersicht.reif') : text('uebersicht.alle-arbeiten')) : teilText(e.teile[0]);
}

/** „Stufe 2“ oder „Stufe 1, 2 und 3“; '' für Gebäude ohne Stufen. */
export function stufenText(e) {
  if (e.typ !== 'forum' && !(GEBAEUDE[e.typ].stufen || []).length) return '';
  const s = [...new Set(e.teile.map(t => t.stufe))].sort((a, b) => a - b);
  return s.length === 1 ? text('uebersicht.stufe', { stufe: s[0] }) : text('uebersicht.stufen', { stufen: s.slice(0, -1).join(', ') + ' und ' + s.at(-1) });
}

/** Warum eine Ware zu wenig, zu viel oder passend da ist, in einem Satz ('' = nichts zu sagen). */
export function warumText(z, w) {
  if (!w.grund) return '';
  if (w.grund === 'bis-ernte' && w.reicht < 1) return text('uebersicht.warum.bis-ernte-leer', { ernte: Math.ceil(w.ernte) });
  const werte = { ernte: Math.ceil(w.ernte || 0), tage: Math.max(1, Math.round(w.reicht || 0)), ware: w.zutat ? warenName(w.zutat) : '', betrieb: w.typ ? GEBAEUDE[w.typ].name : '' };
  if (w.grund === 'steht') {
    const g = z.gebaeude.find(g => g.id === w.gebaeude), b = g && betriebZustand(z, g);
    werte.grund = b ? stehGrund(b.grund, b.fehlt) : '';
  }
  return text('uebersicht.warum.' + w.grund, werte);
}

function springeZu(id) {
  const g = spiel.z.gebaeude.find(g => g.id === id), def = g && GEBAEUDE[g.typ];
  if (!g) return;
  zeige((g.x + def.b / 2) * KACHEL, (g.y + def.t / 2) * KACHEL);
  setzeUi({ menue: null, auswahl: id, info: false });
}

export const WIRTSCHAFT_FENSTER = {
  titel: () => text('uebersicht.titel'),
  symbol: 'uebersicht',
  gross: true,
  hoch: true,
  klasse: 'uebersicht',
  baue(inhalt) {
    const reiterEl = el('div', 'ueb-reiter'), werteEl = el('div', 'welt-werte'), muenzen = el('p', 'fenster-hinweis'), liste = el('div', 'ueb-liste');
    reiterEl.setAttribute('role', 'tablist');
    const knoepfe = {};
    let aktiv = REITER.includes(ui.uebersicht) ? ui.uebersicht : letzterReiter, offen = null, alle = false, sig = '';
    ui.uebersicht = null;
    for (const id of REITER) {
      const k = knoepfe[id] = knopf('reiter-knopf', text('uebersicht.reiter-' + id), null, () => { aktiv = id; offen = null; alle = false; inhalt.scrollTop = 0; aktualisiere(spiel.z); });
      k.setAttribute('role', 'tab');
      reiterEl.appendChild(k);
    }
    inhalt.append(reiterEl, werteEl, muenzen, liste);

    const wert = (name, zahl) => { const e = el('div', 'welt-wert'); e.append(el('span', 'welt-wert-zahl', zahl), el('span', 'welt-wert-name', name)); return e; };

    function zeile(klasse, beiTipp) {
      const b = beiTipp ? el('button', 'knopf ueb-zeile ' + klasse) : el('div', 'ueb-zeile ' + klasse);
      if (beiTipp) { b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); beiTipp(); }); }
      return b;
    }

    function baueGebaeude(bilanz) {
      for (const e of bilanz) {
        const def = GEBAEUDE[e.typ];
        /* Mauern und Deko springen gleich zum ersten Stück, alles andere klappt bei mehreren auf */
        const einzeln = e.zahl === 1 || def.ziehbar || def.gruppe === 'deko';
        const b = zeile('ueb-gebaeude' + (e.steht ? ' steht' : ''), () => {
          if (einzeln) springeZu(e.teile[0].id);
          else { offen = offen === e.typ ? null : e.typ; sig = ''; aktualisiere(spiel.z); }
        });
        const bild = el('span', 'ueb-bild'), mitte = el('span', 'ueb-mitte');
        bild.appendChild(gebaeudeBildEl(e.typ, e.teile.at(-1).stufe, 44, 38));
        const zust = zustandText(e), stufen = stufenText(e);
        mitte.append(el('span', 'ueb-name', def.name), el('span', 'ueb-klein', stufen));
        b.append(bild, el('span', 'ueb-zahl', String(e.zahl)), mitte, el('span', 'ueb-stand', zust), el('span', 'ueb-hin', einzeln ? text('uebersicht.zeigen') : offen === e.typ ? '▲' : '▼'));
        if (!einzeln) b.setAttribute('aria-expanded', String(offen === e.typ));
        liste.appendChild(b);
        if (offen !== e.typ || einzeln) continue;
        const teile = el('div', 'ueb-teile' + (e.teile.some(t => teilText(t)) ? '' : ' kurz'));      // nur Stufen: mehrere nebeneinander
        for (const t of e.teile) {
          const k = zeile('ueb-teil' + (t.art === 'steht' ? ' steht' : ''), () => springeZu(t.id));
          k.append(el('span', 'ueb-name', (def.stufen || []).length ? text('uebersicht.stufe', { stufe: t.stufe }) : def.name), el('span', 'ueb-stand', teilText(t)), el('span', 'ueb-hin', text('uebersicht.zeigen')));
          teile.appendChild(k);
        }
        liste.appendChild(teile);
      }
    }

    function baueWaren(z, bilanz) {
      if (!bilanz.length) { liste.appendChild(el('p', 'fenster-leer', text('uebersicht.waren-keine'))); return; }
      let urteil = null;
      for (const w of bilanz) {
        if (w.urteil !== urteil) { urteil = w.urteil; liste.appendChild(el('h3', 'ueb-urteil ' + urteil, text('uebersicht.urteil.' + urteil))); }
        const def = w.typ ? GEBAEUDE[w.typ] : null;
        const bauen = (w.grund === 'mehr' || w.grund === 'kein-betrieb') && def && !def.nichtBaubar && (def.abForum || 1) <= z.forum.stufe && !(def.einmalig && z.gebaeude.some(g => g.typ === w.typ));
        const tun = w.grund === 'steht' || w.grund === 'umstellen' ? () => springeZu(w.gebaeude) : bauen ? () => setzeUi({ menue: null, auswahl: null, modus: 'bauen', bauTyp: w.typ }) : null;
        const b = zeile('ueb-ware ' + w.urteil, tun);
        const mitte = el('span', 'ueb-mitte');
        mitte.append(el('span', 'ueb-name', warenName(w.ware)), el('span', 'ueb-klein', w.herein >= 0.05 || w.braucht >= 0.05 ? text('uebersicht.je-tag', { herein: rund1(w.herein), braucht: rund1(w.braucht) }) : ''));
        b.append(symbolBild(w.ware, 32), el('span', 'ueb-menge', w.menge + ' / ' + w.platz), mitte, el('span', 'ueb-stand', warumText(z, w)), el('span', 'ueb-hin', tun ? text(bauen ? 'uebersicht.bauen' : 'uebersicht.zeigen') : ''));
        liste.appendChild(b);
      }
      liste.appendChild(el('p', 'fenster-hinweis', text('uebersicht.waren-hinweis')));
    }

    function baueEngpass(z, lage, wz) {
      /* Werkzeug (Dorf-Ausbau): erst zeigen, wenn es eine Rolle spielt – ab Forum 4 oder sobald welches da ist */
      if (z.forum.stufe >= 4 || wz.mit || wz.imLager) {
        const p = el('p', 'fenster-hinweis werkzeug-lage' + (wz.betriebe && !wz.imLager && wz.mit < wz.betriebe ? ' schlecht' : ''));
        p.append(symbolBild('werkzeug', 16), el('span', '', text('ausbau.werkzeug-lage', {
          mit: wz.mit, von: wz.betriebe, bonus: Math.round(REGELN.werkzeugBonus * 100), lager: wz.imLager, proTag: rund1(wz.proTag)
        })));
        liste.appendChild(p);
      }
      const haken = engpaesse(lage.stehen, warenBilanz(z)), zeigen = alle || haken.length <= ENGPASS_ZEILEN + 1 ? haken : haken.slice(0, ENGPASS_ZEILEN);
      if (!haken.length) liste.appendChild(el('p', 'fenster-leer', text(lage.betriebe ? 'uebersicht.alle-laufen' : 'uebersicht.kein-betrieb')));
      for (const s of zeigen) {
        const g = z.gebaeude.find(g => g.id === s.ids[0]);
        const b = zeile('ueb-gebaeude steht', () => springeZu(s.ids[0])), bild = el('span', 'ueb-bild'), mitte = el('span', 'ueb-mitte');
        bild.appendChild(gebaeudeBildEl(s.typ, g?.stufe || 1, 44, 38));
        mitte.append(el('span', 'ueb-name', GEBAEUDE[s.typ].name), el('span', 'ueb-klein', s.ware ? text('uebersicht.knapp', { ware: warenName(s.ware) }) : ''));
        b.append(bild, el('span', 'ueb-zahl', s.ids.length > 1 ? String(s.ids.length) : ''), mitte, el('span', 'ueb-stand', stehGrund(s.grund, s.fehlt)), el('span', 'ueb-hin', text('uebersicht.zeigen')));
        liste.appendChild(b);
      }
      if (zeigen.length < haken.length) liste.appendChild(knopf('ueb-alle', text('uebersicht.alle-zeigen', { zahl: haken.length - zeigen.length }), null, () => { alle = true; sig = ''; aktualisiere(spiel.z); }));
    }

    function aktualisiere(z) {
      letzterReiter = aktiv;
      for (const id of REITER) { setzeKlasse(knoepfe[id], 'aktiv', id === aktiv); knoepfe[id].setAttribute('aria-selected', String(id === aktiv)); }
      const lage = wirtschaftsLage(z), m = muenzenJeTag(z), wz = werkzeugLage(z);
      const inhaltNeu = aktiv === 'gebaeude' ? gebaeudeBilanz(z) : aktiv === 'waren' ? warenBilanz(z) : null;
      /* nur neu bauen, wenn sich etwas Sichtbares ändert (Mengen springen sonst viermal in der Sekunde) */
      const neu = JSON.stringify([aktiv, offen, lage.betriebe, lage.laufen, Math.round(lage.leistung * 20), m,
        aktiv === 'waren' ? inhaltNeu.map(w => [w.ware, w.menge, w.platz, rund1(w.herein), rund1(w.braucht), w.urteil, w.grund, w.gebaeude, Math.round(w.reicht || 0)])
          : inhaltNeu || [alle, lage.stehen.map(s => [s.g.id, s.grund, s.fehlt]), wz]]);
      if (neu === sig) return;
      sig = neu;
      werteEl.textContent = '';
      werteEl.append(wert(text('uebersicht.betriebe'), text('uebersicht.von', { zahl: lage.laufen, alle: lage.betriebe })),
        wert(text('uebersicht.leistung'), Math.round(lage.leistung * 100) + ' %'), wert(text('uebersicht.muenzen'), mitVorzeichen(m.summe) || '0'));
      const teile = muenzenTeile(m);
      muenzen.textContent = teile ? text('uebersicht.muenzen-teile', { teile }) : '';
      muenzen.hidden = !teile;
      const oben = inhalt.scrollTop;
      liste.textContent = '';
      if (aktiv === 'gebaeude') baueGebaeude(inhaltNeu); else if (aktiv === 'waren') baueWaren(z, inhaltNeu); else baueEngpass(z, lage, wz);
      inhalt.scrollTop = oben;
    }
    aktualisiere(spiel.z);
    return { aktualisiere };
  }
};
