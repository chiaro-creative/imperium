/* Fenster „Dein Volk“ (ui.menue === 'volk'): Zufriedenheit mit den drei Bedürfnissen Essen, Sicherheit,
   Vergnügen, jeweils mit Balken und den Gründen (grün = hilft, rot = fehlt). Dazu Einwohner und Wohnplätze. */

import { VOLK } from '../daten/volk.js';
import { WAREN } from '../daten/waren.js';
import { zufriedenheitInfo } from '../dorf/zufriedenheit.js';
import { dorfZahl, einwohnerZahl, wohnplaetze, freieArbeiter } from '../dorf/einwohner.js';
import { text } from '../texte.js';
import { el, symbolBild, setzeSymbol, setzeText, setzeKlasse, setzeVerborgen, balken } from './dom.js';
import { warenName } from './format.js';

const BEDUERFNISSE = [
  { id: 'essen', codes: ['essen-gut', 'essen-knapp', 'essen-fehlt', 'nur-getreide', 'nur-fisch', 'wein', 'oel', 'winter'] },
  { id: 'sicherheit', codes: ['sicher', 'unsicher', 'keine-mauer'] },
  { id: 'vergnuegen', codes: ['vergnuegen-gut', 'vergnuegen-fehlt', 'haeuser-ohne-vergnuegen', 'taverne-ohne-wirt', 'deko', 'ohne-ware', 'erntefest'] },   // erntefest: KONZEPT 14.8

  /* Dorf-Ausbau: Luxus (Käse, Garum, Duftöl) kommt obendrauf – Zahl „+8“, Balken bis VOLK.luxus.hoechstens */
  { id: 'luxus', symbol: 'kaese', codes: ['luxus', 'luxus-fehlt'] }
];

/* „Brot reicht für 2,5 Tage.“ – bei genau einem Tag in der Einzahl */
function brotSatz(tage) {
  const zahl = tage < 10 ? String(Math.floor(tage * 10) / 10).replace('.', ',') : String(Math.floor(tage));
  return zahl === '1' ? text('fenster.volk-brot-1') : text('fenster.volk-brot', { tage: zahl });
}

export const VOLK_FENSTER = {
  titel: () => text('fenster.volk'),
  symbol: 'einwohner',
  gross: false,
  baue(inhalt) {
    /* Gesamtwert */
    const gesamt = el('div', 'volk-gesamt');
    const gesicht = symbolBild('neutral', 32);
    const spalte = el('div', 'spalte volk-spalte');
    const zeile = el('div', 'volk-zeile');
    const name = el('span', 'zeile-name', text('fenster.volk-zufriedenheit'));
    const zahl = el('span', 'zahl zahl-gross');
    const trend = el('span', 'trend-text');
    zeile.append(name, trend, zahl);
    const b = balken('balken-volk balken-gross');
    const marken = el('span', 'balken-marken');
    marken.style.setProperty('--unter', VOLK.wegzug.unter + '%');
    marken.style.setProperty('--ab', VOLK.zuzug.ab + '%');
    b.el.appendChild(marken);
    spalte.append(zeile, b.el);
    gesamt.append(gesicht, spalte);
    const regel = el('p', 'fenster-hinweis', text('fenster.volk-regel', { ab: VOLK.zuzug.ab, unter: VOLK.wegzug.unter }));
    const leute = el('p', 'volk-leute');
    inhalt.append(gesamt, regel, leute);

    /* Drei Bedürfnisse */
    const bloecke = BEDUERFNISSE.map(bd => {
      const block = el('section', 'beduerfnis');
      const kopf = el('div', 'volk-zeile');
      const n = el('span', 'zahl');
      kopf.append(symbolBild(bd.symbol || bd.id, 32), el('span', 'zeile-name', text('fenster.volk-' + bd.id)), n);
      const bk = balken('balken-beduerfnis');
      const gruende = el('ul', 'gruende');
      const zahlen = el('p', 'volk-zahlen');
      block.append(kopf, bk.el, gruende, zahlen);
      inhalt.appendChild(block);
      return { bd, n, bk, gruende, zahlen, sig: null, block };
    });

    function aktualisiere(z) {
      const info = zufriedenheitInfo(z);
      setzeSymbol(gesicht, info.wert > VOLK.zuzug.ab ? 'zufrieden' : info.wert < VOLK.wegzug.unter ? 'unzufrieden' : 'neutral');
      setzeText(zahl, info.wert);
      b.setze(info.wert / 100);
      setzeKlasse(b.el, 'gut', info.wert > VOLK.zuzug.ab);
      setzeKlasse(b.el, 'schlecht', info.wert < VOLK.wegzug.unter);
      setzeText(trend, info.trend > 0 ? '▲ ' + text('fenster.volk-steigt') : info.trend < 0 ? '▼ ' + text('fenster.volk-faellt') : '');
      setzeKlasse(trend, 'runter', info.trend < 0);
      const zahlen = info.zahlen || {};
      let t = text('fenster.volk-einwohner', { zahl: dorfZahl(z), plaetze: wohnplaetze(z), frei: freieArbeiter(z) });
      if (zahlen.soldaten) t += ' · ' + text('fenster.volk-soldaten', { zahl: zahlen.soldaten });
      const fern = dorfZahl(z) - einwohnerZahl(z);
      if (fern) t += ' · ' + text('fenster.volk-unterwegs', { zahl: fern });
      setzeText(leute, t);

      for (const bl of bloecke) {
        if (bl.bd.id === 'luxus') {
          const lx = info.luxus || { punkte: 0 }, hoechstens = VOLK.luxus ? VOLK.luxus.hoechstens : 0;
          setzeVerborgen(bl.block, !hoechstens || (z.forum.stufe < (WAREN[VOLK.luxus.waren[0]]?.ab || 4) && !lx.punkte));
          setzeText(bl.n, '+' + lx.punkte);
          bl.bk.setze(hoechstens ? lx.punkte / hoechstens : 0);
          setzeKlasse(bl.bk.el, 'gut', lx.punkte >= hoechstens);
          setzeKlasse(bl.bk.el, 'schlecht', !lx.punkte);
        } else {
          const wert = info[bl.bd.id];
          setzeText(bl.n, wert);
          bl.bk.setze(wert / 100);
          setzeKlasse(bl.bk.el, 'gut', wert >= 70);
          setzeKlasse(bl.bk.el, 'schlecht', wert < 40);
        }
        const gr = info.gruende.filter(g => bl.bd.codes.includes(g.code));
        const sig = JSON.stringify(gr);
        if (sig !== bl.sig) {
          bl.sig = sig;
          bl.gruende.textContent = '';
          for (const g of gr) {
            const li = el('li', 'grund ' + (g.gut ? 'gut' : 'schlecht'));
            li.appendChild(el('span', 'grund-marke'));
            const werte = { ...(g.werte || {}) };
            if (werte.ware) werte.ware = warenName(werte.ware);
            li.appendChild(el('span', '', text('zgrund.' + g.code, werte)));
            bl.gruende.appendChild(li);
          }
        }
        let zt = '';
        if (bl.bd.id === 'essen') zt = zahlen.brotTage == null ? '' : zahlen.brotTage > 0 ? brotSatz(zahlen.brotTage) : text('fenster.volk-brot-kein');
        if (bl.bd.id === 'sicherheit' && zahlen.sicherheitsBedarf != null) zt = text('fenster.volk-sicherheit-zahl', { ist: Math.round(zahlen.sicherheitsPunkte), soll: Math.round(zahlen.sicherheitsBedarf) });
        setzeText(bl.zahlen, zt);
        setzeVerborgen(bl.zahlen, !zt);
      }
    }
    return { aktualisiere };
  }
};
