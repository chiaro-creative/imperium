/* Fenster „Aufträge“ (ui.menue === 'auftraege'): alle offenen Aufträge mit Zielen, Fortschritt und Belohnung.
   Abholen/Liefern ruft erfuelle(), Ablehnen lehneAb() (nur Händler und gemischte Aufträge des Senats). */

import { spiel } from '../kern/aktuell.js';
import { auftraege, auftragsLage, erfuelle, lehneAb } from '../dorf/auftraege.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild, setzeSymbol, setzeText, setzeKlasse, setzeVerborgen, warenZeile, balken } from './dom.js';
import { grundText, dauerText, warenText } from './format.js';
import { melde } from './meldungen.js';
import { rueckfrage } from './fenster.js';

export const AUFTRAEGE_FENSTER = {
  titel: () => text('fenster.auftraege'),
  symbol: 'auftraege',
  gross: true,
  baue(inhalt) {
    const liste = el('div', 'auftraege');
    const leer = el('p', 'fenster-leer', text('fenster.auftraege-leer'));
    const naechster = el('p', 'fenster-fuss');
    inhalt.append(liste, leer, naechster);

    let sig = null, karten = [];

    function baueListe(alle) {
      liste.textContent = '';
      karten = alle.map(a => baueKarte(a));
      for (const k of karten) liste.appendChild(k.el);
    }

    function aktualisiere(z) {
      const alle = auftraege(z);
      const neu = alle.map(a => a.id).join(',');
      if (neu !== sig) { sig = neu; baueListe(alle); }
      alle.forEach((a, i) => karten[i]?.aktualisiere(a));
      setzeVerborgen(leer, alle.length > 0);
      const lage = auftragsLage(z);
      setzeText(naechster, lage.naechsterIn != null ? text('fenster.auftraege-naechster', { dauer: dauerText(lage.naechsterIn) }) : '');
    }
    return { aktualisiere };
  }
};

function baueKarte(a) {
  const karte = el('article', 'auftrag');
  const kopf = el('div', 'auftrag-kopf');
  kopf.append(symbolBild(a.von === 'haendler' ? 'muenzen' : 'auftraege', 16),
    el('span', 'auftrag-von', a.schritt ? text('leiste.senat', a.schritt) : text(a.von === 'haendler' ? 'fenster.von-haendler' : 'fenster.von-senat')));
  karte.appendChild(kopf);
  karte.appendChild(el('h3', 'auftrag-titel', a.titel));
  karte.appendChild(el('p', 'auftrag-text', a.text));

  const ziele = el('ul', 'auftrag-ziele');
  const zielTeile = a.ziele.map(() => {
    const li = el('li', 'auftrag-ziel');
    const bild = symbolBild('auftraege', 16);
    const name = el('span', 'ziel-name');
    const zahl = el('span', 'zahl');
    const b = balken('balken-ziel');
    li.append(bild, name, zahl, b.el);
    ziele.appendChild(li);
    return { li, bild, name, zahl, b };
  });
  karte.appendChild(ziele);

  const fuss = el('div', 'auftrag-fuss');
  fuss.append(el('span', 'zeile-name', text('fenster.belohnung')), warenZeile(a.belohnung, '+'));
  karte.appendChild(fuss);

  const reihe = el('div', 'knopf-reihe');
  const grund = el('p', 'karte-grund');
  let aktuell = a;
  if (a.ablehnbar) {
    reihe.appendChild(knopf('', text('knopf.ablehnen'), null, async () => {
      const ja = await rueckfrage({ frage: aktuell.titel, erklaerung: text('meldung.abgelehnt'), ja: text('knopf.ablehnen'), nein: text('knopf.abbrechen') });
      if (!ja) return;
      const r = lehneAb(spiel.z, aktuell.id);
      if (!r.ok) melde(grundText(r), 'info');
    }));
  }
  const holen = knopf('knopf-haupt', text(a.art === 'liefern' ? 'knopf.liefern' : 'knopf.abholen'), 'ok', () => {
    if (!aktuell.erfuellbar) { melde(text('grund.nicht-erfuellbar'), 'info'); return; }
    if (aktuell.hinweis) { melde(grundText({ ok: false, grund: aktuell.hinweis }), 'info'); return; }
    const r = erfuelle(spiel.z, aktuell.id);
    if (!r.ok) melde(grundText(r), 'info');
  });
  reihe.appendChild(holen);
  karte.append(reihe, grund);

  return {
    el: karte,
    aktualisiere(neu) {
      aktuell = neu;
      neu.ziele.forEach((zl, i) => {
        const t = zielTeile[i];
        if (!t) return;
        setzeSymbol(t.bild, zl.symbol);
        setzeText(t.name, zl.text);
        setzeText(t.zahl, zl.ist + '/' + zl.soll);
        t.b.setze(zl.soll > 0 ? zl.ist / zl.soll : 1);
        setzeKlasse(t.li, 'erreicht', !!zl.erreicht);
      });
      const kann = neu.erfuellbar && !neu.hinweis;
      setzeKlasse(holen, 'aus', !kann);
      holen.setAttribute('aria-disabled', !kann);
      setzeKlasse(karte, 'bereit', kann);
      const rest = neu.erfuellbar && !neu.hinweis ? warenText(neu.passtNicht) : '';
      setzeText(grund, neu.erfuellbar && neu.hinweis ? grundText({ ok: false, grund: neu.hinweis })
        : rest ? text('fenster.passt-nicht', { waren: rest }) : '');
    }
  };
}
