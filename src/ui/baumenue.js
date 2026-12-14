/* Baumenü (ui.menue === 'bau'): oben Straße, Versetzen, Abreißen; darunter Reiter nach Gruppen und je Gebäude
   eine Karte mit Bild, Name und Kosten (was fehlt, ist rot). Gesperrte zeigen „ab Forum 2“.
   Tippen auf eine Karte startet den Baumodus von Bedienung A: setzeUi({ menue: null, modus: 'bauen', bauTyp }).
   Fehlt etwas, kommt stattdessen eine Meldung, was fehlt. Wünscht der Senat gerade ein Gebäude, ist es markiert. */

import { spiel } from '../kern/aktuell.js';
import { GEBAEUDE, GRUPPEN } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { fehlt } from '../dorf/lager.js';
import { auftraege } from '../dorf/auftraege.js';
import { setzeUi } from './uizustand.js';
import { text } from '../texte.js';
import { el, knopf, setzeText, setzeKlasse, gebaeudeBildEl, kostenZeile, symbolBild } from './dom.js';
import { warenText } from './format.js';
import { melde } from './meldungen.js';

let letzterReiter = null;

/* Welches Gebäude wünscht der Senat gerade (laufender Schritt, noch nicht gebaut)? */
function senatTyp(z) {
  const a = auftraege(z).find(a => a.schritt);
  const ziel = a && a.ziele.find(zl => zl.typ && !zl.erreicht && GEBAEUDE[zl.typ] && !GEBAEUDE[zl.typ].nichtBaubar);
  return ziel ? ziel.typ : null;
}

/* Kann dieser Typ gerade gebaut werden (ohne Ort)? → { ok, grund, … } – wie kannBauen, nur ohne Fläche. */
function baubar(z, typ) {
  const def = GEBAEUDE[typ];
  if (def.abForum > z.forum.stufe) return { ok: false, grund: 'forum-stufe', abForum: def.abForum };
  if (def.einmalig && z.gebaeude.some(g => g.typ === typ)) return { ok: false, grund: 'einmalig' };
  const f = fehlt(z, def.kosten);
  if (Object.keys(f).length) return { ok: false, grund: 'zu-teuer', fehlt: f };
  return { ok: true };
}

export const BAUMENUE = {
  titel: () => text('bau.titel'),
  symbol: 'bauen',
  gross: true,
  hoch: true,                  // feste Höhe: beim Wechsel der Reiter springt das Fenster nicht
  baue(inhalt, z) {
    /* Werkzeuge */
    const werkzeuge = el('div', 'werkzeuge');
    const weg = knopf('knopf-werkzeug', text('bau.weg'), 'weg', () => setzeUi({ menue: null, auswahl: null, modus: 'weg' }));
    weg.appendChild(el('small', 'werkzeug-klein', text('bau.weg-text', { kosten: warenText(REGELN.wegKosten) })));
    werkzeuge.append(
      weg,
      knopf('knopf-werkzeug', text('bau.versetzen'), 'versetzen', () => {
        setzeUi({ menue: null });
        melde(text('meldung.versetzen-hinweis'), 'info', { symbol: 'versetzen' });
      }),
      knopf('knopf-werkzeug', text('bau.abreissen'), 'abriss', () => setzeUi({ menue: null, auswahl: null, modus: 'abriss' }))
    );

    /* Reiter */
    const reiter = el('div', 'reiter');
    reiter.setAttribute('role', 'tablist');
    const raster = el('div', 'bau-raster');
    const wunsch = senatTyp(z);
    let aktiv = (wunsch && GEBAEUDE[wunsch].gruppe) || letzterReiter || 'rohstoffe';
    const reiterKnoepfe = {};
    for (const gr of GRUPPEN) {
      if (!Object.values(GEBAEUDE).some(d => d.gruppe === gr.id && !d.nichtBaubar)) continue;
      const r = knopf('reiter-knopf', gr.name, null, () => { aktiv = gr.id; letzterReiter = gr.id; zeigeGruppe(); });
      r.setAttribute('role', 'tab');
      reiterKnoepfe[gr.id] = r;
      reiter.appendChild(r);
    }

    let karten = [];
    function zeigeGruppe() {
      raster.textContent = '';
      karten = [];
      for (const id in reiterKnoepfe) {
        setzeKlasse(reiterKnoepfe[id], 'aktiv', id === aktiv);
        reiterKnoepfe[id].setAttribute('aria-selected', id === aktiv);
      }
      for (const typ in GEBAEUDE) {
        const def = GEBAEUDE[typ];
        if (def.gruppe !== aktiv || def.nichtBaubar) continue;
        const karte = knopf('bau-karte', '', null, () => waehle(typ));
        karte.querySelector('.knopf-text').remove();
        const bildFeld = el('span', 'bau-bild');
        bildFeld.appendChild(gebaeudeBildEl(typ, 1, 140, 88));
        const name = el('span', 'bau-name', def.name);
        const k = Object.keys(def.kosten).length ? kostenZeile(def.kosten) : null;
        const kostenEl = k ? k.el : el('span', 'kosten kostenlos', text('bau.kostenlos'));
        const schild = el('span', 'bau-schild');
        const schloss = symbolBild('schloss', 16);
        schloss.classList.add('bau-schloss');
        karte.append(bildFeld, name, kostenEl, schild, schloss);
        raster.appendChild(karte);
        karten.push({ typ, karte, k, schild, schloss });
      }
      aktualisiere(spiel.z);
      reiterKnoepfe[aktiv]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }

    function waehle(typ) {
      const z = spiel.z;
      const p = baubar(z, typ);
      if (!p.ok) {
        if (p.grund === 'forum-stufe') melde(text('grund.forum-stufe', { abForum: p.abForum }), 'info', { symbol: 'schloss' });
        else if (p.grund === 'einmalig') melde(text('grund.einmalig'), 'info');
        else melde(GEBAEUDE[typ].name + ': ' + text('grund.zu-teuer', { fehlt: warenText(p.fehlt) }), 'info');
        return;
      }
      setzeUi({ menue: null, auswahl: null, modus: 'bauen', bauTyp: typ });
    }

    function aktualisiere(z) {
      const wunschJetzt = senatTyp(z);
      for (const k of karten) {
        const def = GEBAEUDE[k.typ];
        const p = baubar(z, k.typ);
        k.k?.aktualisiere(z);
        const gesperrt = p.grund === 'forum-stufe';
        setzeKlasse(k.karte, 'gesperrt', gesperrt);
        setzeKlasse(k.karte, 'fehlt', p.grund === 'zu-teuer');
        setzeKlasse(k.karte, 'vorhanden', p.grund === 'einmalig');
        setzeKlasse(k.karte, 'senat', k.typ === wunschJetzt);
        k.schloss.hidden = !gesperrt;
        setzeText(k.schild,
          gesperrt ? text('bau.ab-forum', { stufe: def.abForum })
          : p.grund === 'einmalig' ? text('bau.steht-schon')
          : k.typ === wunschJetzt ? text('bau.senat') : '');
      }
      for (const id in reiterKnoepfe) setzeKlasse(reiterKnoepfe[id], 'senat', !!wunschJetzt && GEBAEUDE[wunschJetzt].gruppe === id);
    }

    inhalt.append(werkzeuge, reiter, raster);
    zeigeGruppe();
    return { aktualisiere };
  }
};
