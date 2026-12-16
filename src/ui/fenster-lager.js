/* Fenster „Lager“ (ui.menue === 'lager'): alle Waren mit Menge und Füllstand, nach Bereichen.
   Gezeigt wird, was ab der jetzigen Forum-Stufe vorkommt oder schon im Lager liegt. */

import { WAREN, WAREN_IDS } from '../daten/waren.js';
import { menge, kapazitaet } from '../dorf/lager.js';
import { text } from '../texte.js';
import { setzeUi } from './uizustand.js';
import { el, knopf, symbolBild, setzeText, setzeKlasse, balken } from './dom.js';
import { ganz } from './format.js';

const BEREICHE = [
  { titel: 'fenster.lager-gruppe-essen', waren: ['brot', 'weizen', 'mehl', 'fisch', 'wein', 'trauben', 'most', 'oel', 'oliven'] },
  { titel: 'fenster.lager-gruppe-bau', waren: ['holz', 'bretter', 'stein', 'quader', 'ton', 'ziegel'] },
  /* Dorf-Ausbau (Forum 4–8): Tiere und Handwerk, Luxus (Texte in texte/ausbau.js) */
  { titel: 'fenster.lager-gruppe-handwerk', waren: ['rinder', 'schafe', 'milch', 'leder', 'wolle', 'stoff', 'werkzeug', 'golderz', 'gold'] },
  { titel: 'fenster.lager-gruppe-luxus', waren: ['kaese', 'garum', 'duftoel', 'toga'] },
  { titel: 'fenster.lager-gruppe-armee', waren: ['eisenerz', 'eisen', 'waffen', 'bogen', 'schilde', 'pferde'] },
  { titel: 'fenster.lager-gruppe-geld', waren: ['muenzen'] }
];
const OHNE_GRENZE = ['muenzen'];
/* Waren aus späteren Meilensteinen kommen in den Bereich „Armee“ bzw. ans Ende, sobald welche da sind. */
const BEKANNT = new Set(BEREICHE.flatMap(b => b.waren));
const WEITERE = WAREN_IDS.filter(w => !BEKANNT.has(w));

function sichtbar(z, ware) { return (WAREN[ware]?.ab || 1) <= z.forum.stufe || menge(z, ware) > 0; }

export const LAGER_FENSTER = {
  titel: () => text('fenster.lager'),
  symbol: 'lager',
  gross: true,
  baue(inhalt) {
    const platz = el('p', 'fenster-hinweis');
    const liste = el('div', 'lager-liste');
    const fuss = el('p', 'fenster-fuss', text('fenster.lager-voll-hinweis'));
    inhalt.append(knopf('lager-uebersicht', text('uebersicht.aus-lager'), 'uebersicht', () => setzeUi({ menue: 'wirtschaft', uebersicht: 'waren' })), platz, liste, fuss);
    let sig = null, zeilen = [];

    function baueListe(z) {
      liste.textContent = '';
      zeilen = [];
      const bereiche = [...BEREICHE, { titel: null, waren: WEITERE }];
      for (const b of bereiche) {
        const waren = b.waren.filter(w => sichtbar(z, w));
        if (!waren.length) continue;
        if (b.titel) liste.appendChild(el('h3', 'lager-bereich', text(b.titel)));
        for (const ware of waren) {
          const zeile = el('div', 'lager-zeile');
          const n = el('span', 'zahl');
          const bk = OHNE_GRENZE.includes(ware) ? null : balken('balken-lager');
          zeile.append(symbolBild(ware, 32), el('span', 'lager-name', WAREN[ware]?.name || ware), n);
          if (bk) zeile.appendChild(bk.el); else zeile.appendChild(el('span', 'balken-platz'));
          liste.appendChild(zeile);
          if (ware === 'muenzen') liste.appendChild(el('p', 'fenster-hinweis', text('fenster.lager-muenzen')));
          zeilen.push({ ware, zeile, n, bk });
        }
      }
    }

    function aktualisiere(z) {
      const neu = WAREN_IDS.filter(w => sichtbar(z, w)).join(',');
      if (neu !== sig) { sig = neu; baueListe(z); }
      const kap = kapazitaet(z);
      setzeText(platz, text('fenster.lager-platz', { zahl: kap }));
      for (const r of zeilen) {
        const m = ganz(menge(z, r.ware));
        setzeText(r.n, r.bk ? m + ' / ' + kap : m);
        r.bk?.setze(kap > 0 ? m / kap : 0);
        setzeKlasse(r.zeile, 'voll', !!r.bk && kap > 0 && m >= kap);
        setzeKlasse(r.zeile, 'leer', m === 0);
      }
    }
    return { aktualisiere };
  }
};
