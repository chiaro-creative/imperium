/* Übersicht „Wirtschaft“ (am Forum: Knopf „Übersicht“): Wie gut läuft mein Dorf?
     oben    wie viele Betriebe arbeiten, mit welcher Leistung
     Engpässe  jeder Betrieb, der steht – mit dem Grund; ein Tipp springt hin
     Waren   was je Tag entsteht und verbraucht wird (gerechnet aus den Betrieben, wie sie jetzt besetzt sind;
             ohne Nacht und Laune, damit die Zahl nicht mit der Uhr springt)
   Das ist die Antwort auf „Wo hakt es?“ – der Weg zum effizienten Dorf. */

import { spiel } from '../kern/aktuell.js';
import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { WAREN_IDS } from '../daten/waren.js';
import { betriebZustand } from '../dorf/produktion.js';
import { werkzeugLage } from '../dorf/ausbau.js';
import { text } from '../texte.js';
import { el, knopf, symbolBild } from './dom.js';
import { warenName, warenNamenText } from './format.js';
import { setzeUi } from './uizustand.js';
import { zeige } from './kamera.js';

const GRUND = {
  'ohne-strasse': 'keine Straße zum Lager oder Forum',
  'keine-arbeiter': 'kein Arbeiter',
  'lager-voll': 'Lager voll',
  pausiert: 'pausiert',
  beschaedigt: 'beschädigt',
  'arbeit-ruht': 'Arbeit ruht nach dem Überfall',
  zugefroren: 'Fluss zugefroren',                 // Hafen im Winter (KONZEPT 14.8)

  'im-bau': 'im Bau'
};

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
      else stehen.push({ g, def, grund: 'brach', fehlt: [] });
    }
  }
  return { betriebe, laufen, leistung: betriebe ? leistung / betriebe : 0, stehen, je };
}

function rund1(n) { return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10).replace('.', ','); }

export const WIRTSCHAFT_FENSTER = {
  titel: () => 'Übersicht',
  symbol: 'lager',
  gross: true,
  baue(inhalt) {
    const kasten = el('div', 'wirtschaft');
    inhalt.appendChild(kasten);
    let sig = '';

    function aktualisiere(z) {
      const lage = wirtschaftsLage(z);
      const wz = werkzeugLage(z);
      const neu = JSON.stringify([wz.mit, wz.imLager, lage.betriebe, lage.laufen, Math.round(lage.leistung * 20), lage.stehen.map(s => s.g.id + s.grund + s.fehlt.join()),
        WAREN_IDS.map(w => lage.je[w] ? Math.round(lage.je[w].raus * 2) + ':' + Math.round(lage.je[w].rein * 2) : '')]);
      if (neu === sig) return;
      sig = neu;
      kasten.textContent = '';

      const werte = el('div', 'welt-werte');
      const w = (name, zahl) => { const e = el('div', 'welt-wert'); e.append(el('span', 'welt-wert-zahl', zahl), el('span', 'welt-wert-name', name)); return e; };
      werte.append(w('Betriebe arbeiten', lage.laufen + ' von ' + lage.betriebe), w('Leistung', Math.round(lage.leistung * 100) + ' %'), w('Engpässe', String(lage.stehen.filter(s => s.grund !== 'im-bau').length)));
      kasten.appendChild(werte);
      /* Werkzeug (Dorf-Ausbau): erst zeigen, wenn es eine Rolle spielt – ab Forum 4 oder sobald welches da ist */
      if (z.forum.stufe >= 4 || wz.mit || wz.imLager) {
        const zeile = el('p', 'fenster-hinweis werkzeug-lage' + (wz.betriebe && !wz.imLager && wz.mit < wz.betriebe ? ' schlecht' : ''));
        zeile.append(symbolBild('werkzeug', 16), el('span', '', text('ausbau.werkzeug-lage', {
          mit: wz.mit, von: wz.betriebe, bonus: Math.round(REGELN.werkzeugBonus * 100), lager: wz.imLager, proTag: rund1(wz.proTag)
        })));
        kasten.appendChild(zeile);
      }

      kasten.appendChild(el('h3', 'lager-bereich', 'Hier hakt es'));
      const haken = lage.stehen.filter(s => s.grund !== 'im-bau');
      if (!haken.length) kasten.appendChild(el('p', 'fenster-leer', lage.betriebe ? 'Alle Betriebe arbeiten.' : 'Noch kein Betrieb gebaut.'));
      for (const s of haken) {
        const grund = s.grund === 'fehlt-ware' ? 'es fehlt ' + (warenNamenText(s.fehlt) || 'Ware') : s.grund === 'brach' ? 'nicht gesät' : GRUND[s.grund] || s.grund;
        const b = knopf('wirtschaft-zeile', '', null, () => {
          zeige((s.g.x + s.def.b / 2) * KACHEL, (s.g.y + s.def.t / 2) * KACHEL);
          setzeUi({ menue: null, auswahl: s.g.id, info: false });
        });
        b.append(el('span', 'wirtschaft-name', s.def.name), el('span', 'wirtschaft-grund', grund), el('span', 'wirtschaft-hin', 'Zeigen'));
        kasten.appendChild(b);
      }

      kasten.appendChild(el('h3', 'lager-bereich', 'Je Tag'));
      const waren = WAREN_IDS.filter(id => lage.je[id]);
      if (!waren.length) kasten.appendChild(el('p', 'fenster-leer', 'Noch entsteht nichts.'));
      const tafel = el('div', 'wirtschaft-waren');
      for (const id of waren) {
        const j = lage.je[id], saldo = j.raus - j.rein;
        const z2 = el('div', 'wirtschaft-ware' + (saldo < -0.05 ? ' minus' : ''));
        z2.append(symbolBild(id, 24), el('span', 'wirtschaft-name', warenName(id)),
          el('span', 'wirtschaft-zahl', j.raus ? '+' + rund1(j.raus) : ''),
          el('span', 'wirtschaft-zahl', j.rein ? '−' + rund1(j.rein) : ''),
          el('span', 'wirtschaft-saldo', (saldo >= 0 ? '+' : '−') + rund1(Math.abs(saldo))));
        tafel.appendChild(z2);
      }
      kasten.appendChild(tafel);
      if (waren.length) kasten.appendChild(el('p', 'fenster-hinweis', 'Entsteht · wird verarbeitet · bleibt übrig. Gerechnet aus den Betrieben, wie sie jetzt besetzt sind. Was die Leute essen, kommt noch ab.'));
    }
    aktualisiere(spiel.z);
    return { aktualisiere };
  }
};
