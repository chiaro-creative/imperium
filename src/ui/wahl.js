/* Dorf-Ausbau in der Bedienung: Rezeptwahl (Weide, Mine, Schmied), Werkzeug und verstärkte Mauer.
   – Knöpfe am Gebäude (ui/aktionen.js über aktionenHaken): je Wahl ein Knopf mit Bild und Warenname, die gewählte
     ist gedrückt; dazu an der Steinmauer ab Forum 7 „Ganze Mauer“ verstärken.
   – Teile für die Gebäudekarte (ui/karte.js): wahlZeile (dieselbe Wahl), werkzeugText (eine Zeile zum Werkzeug),
     verbrauchText (Badehaus heizt mit Holz, Theater braucht Stoff). Regeln: dorf/ausbau.js, dorf/produktion.js. */

import { spiel } from '../kern/aktuell.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { menge } from '../dorf/lager.js';
import { wahlListe, kannRezept, setzeRezept, kannMauerVerstaerken, mauerAngebot, verstaerkeMauer } from '../dorf/ausbau.js';
import { aktionenHaken } from './aktionen.js';
import { text } from '../texte.js';
import { el, knopf, setzeKlasse } from './dom.js';
import { warenName, warenText, grundText } from './format.js';
import { rueckfrage } from './fenster.js';
import { melde } from './meldungen.js';

/* Wahl treffen und sagen, was jetzt läuft (oder warum nicht). */
function waehle(z, g, nr) {
  const vorher = g.rezept || 0;
  const r = setzeRezept(z, g.id, nr);
  if (!r.ok) { melde(grundText(r), 'info'); return; }
  if (vorher !== nr) melde(text('ausbau.wahl-gesetzt', { name: GEBAEUDE[g.typ].name, ware: warenName(wahlListe(z, g)[nr].ware) }), 'gut', { symbol: wahlListe(z, g)[nr].ware });
}

/** Was man an diesem Gebäude jetzt schon wählen kann. Waren einer späteren Forum-Stufe (Golderz, Pferde, Milch) kommen erst
    dann dazu; das Fenster zum Aufstieg sagt es an. Ist nur eines übrig, gibt es nichts zu wählen. */
export function freieWahl(z, g) { return wahlListe(z, g).filter(w => w.frei); }

/* Knöpfe am Gebäude */
aktionenHaken.push((z, g) => {
  const aus = [], frei = freieWahl(z, g);
  for (const w of frei.length > 1 ? frei : []) {
    aus.push({
      symbol: w.ware, text: warenName(w.ware), klasse: 'wahl' + (w.gewaehlt ? ' gedrueckt' : ''),
      tun: (zz, gg) => waehle(zz, gg, w.nr)
    });
  }
  if (g.typ === 'steinmauer' && (g.stufe || 1) === 1) {
    const p = kannMauerVerstaerken(z);
    if (p.ok || p.grund === 'zu-teuer') aus.push({ symbol: 'ausbau', text: text('ausbau.mauer-ganz'), klasse: p.ok ? '' : 'aus', tun: zz => mauerVerstaerken(zz) });
  }
  return aus;
});

/* Erst fragen, dann bauen: Die ganze Mauer kostet viel auf einmal. Der Preis steht in der Frage. */
async function mauerVerstaerken(z) {
  const p = mauerAngebot(z);
  if (!p.ok) { melde(grundText(p), 'info'); return; }
  const ja = await rueckfrage({
    frage: text('ausbau.mauer-frage'),
    erklaerung: text(p.zahl < p.von ? 'ausbau.mauer-preis-teil' : p.zahl === 1 ? 'ausbau.mauer-preis-1' : 'ausbau.mauer-preis', { zahl: p.zahl, von: p.von, preis: warenText(p.kosten) }),
    ja: text('ausbau.mauer-ja'), nein: text('knopf.abbrechen'), gefahr: false
  });
  if (!ja || spiel.z !== z) return;
  const r = verstaerkeMauer(z);
  if (r.ok) melde(text('ausbau.mauer-begonnen', { zahl: r.zahl }), 'gut', { symbol: 'ausbau' });
  else melde(grundText(r), 'info');
}

/** Zeile mit einem Knopf (Bild und Name) je Wahl für die Gebäudekarte. → { el, aktualisiere(z, g) } oder null ohne Wahl. */
export function wahlZeile(id) {
  const z = spiel.z, g = gebaeudeNachId(z, id);
  const liste = freieWahl(z, g);
  if (liste.length < 2) return null;
  const zeile = el('div', 'karte-zeile wahl-zeile');
  zeile.setAttribute('role', 'group');
  zeile.setAttribute('aria-label', text('ausbau.wahl'));
  const knoepfe = liste.map(w => {
    const b = knopf('knopf-senk wahl', warenName(w.ware), w.ware, () => {
      const zz = spiel.z, gg = gebaeudeNachId(zz, id);
      if (!gg) return;
      const p = kannRezept(zz, gg.id, w.nr);
      if (!p.ok) { melde(grundText(p), 'info'); return; }
      waehle(zz, gg, w.nr);
    });
    zeile.appendChild(b);
    return b;
  });
  return {
    el: zeile,
    aktualisiere(z, g) {
      const jetzt = freieWahl(z, g);
      knoepfe.forEach((b, i) => {
        setzeKlasse(b, 'gedrueckt', !!jetzt[i]?.gewaehlt);
        b.setAttribute('aria-pressed', !!jetzt[i]?.gewaehlt);
      });
    }
  };
}

/** Werkzeug eines Betriebs als kurzer Satz (aus betriebZustand(z, g).werkzeug). */
export function werkzeugText(z, wz) {
  if (!wz) return '';
  const bonus = Math.round(REGELN.werkzeugBonus * 100);
  if (wz.hat) return text('ausbau.werkzeug-hat', { bonus, rest: Math.max(1, Math.round(wz.rest / REGELN.werkzeugTakte * 100)) });
  return menge(z, 'werkzeug') > 0 ? text('ausbau.werkzeug-nimmt', { bonus }) : text('ausbau.werkzeug-ohne', { bonus });
}

/** Was ein Vergnügungsbau verbraucht und ob es da ist: { text, fehlt } oder null. */
export function verbrauchText(z, def) {
  if (!def.verbraucht) return null;
  const { ware, proTag } = def.verbraucht;
  const da = menge(z, ware) > 0;
  return { text: text(da ? 'ausbau.verbraucht' : 'ausbau.verbraucht-fehlt', { ware: warenName(ware), menge: proTag }), fehlt: !da };
}
