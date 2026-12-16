/* Laden (ui.menue === 'bau'): ein Streifen unten über die ganze Breite. Im Kopf die Reiter nach Gruppen und rechts
   die Werkzeuge Straße und Abreißen; darunter in einer Reihe (seitlich wischen) je Gebäude eine Karte mit Bild,
   Name, Kosten (was fehlt, ist rot) und Bauzeit. Gesperrte zeigen „ab Forum 2“.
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
import { warenText, uhrText, warenName } from './format.js';
import { kette } from '../daten/ketten.js';
import { melde } from './meldungen.js';
import { tutorialErlaubt } from './tutorial-haken.js';
import { rodungsKarte } from './rodung.js';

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
  klasse: 'laden',
  baue(inhalt, z, rahmen) {
    /* Werkzeuge: rechts im Kopf */
    const weg = knopf('laden-werkzeug', text('bau.weg'), 'weg', () => setzeUi({ menue: null, auswahl: null, modus: 'weg' }));
    weg.title = text('bau.weg-text', { kosten: warenText(REGELN.wegKosten) });
    weg.dataset.werkzeug = 'weg';
    const abriss = knopf('laden-werkzeug', text('bau.abreissen'), 'abriss', () => setzeUi({ menue: null, auswahl: null, modus: 'abriss' }));
    abriss.dataset.werkzeug = 'abriss';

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

    let karten = [], rodung = null;
    function zeigeGruppe() {
      raster.textContent = '';
      karten = []; rodung = null;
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
        bildFeld.appendChild(gebaeudeBildEl(typ, 1, 124, 72));
        const name = el('span', 'bau-name', def.name);
        const k = Object.keys(def.kosten).length ? kostenZeile(def.kosten) : null;
        const kostenEl = k ? k.el : el('span', 'kosten kostenlos', text('bau.kostenlos'));
        const zeit = el('span', 'bau-zeit');
        zeit.append(symbolBild('zeit', 16), el('span', '', uhrText(def.bauzeit || 0)));
        const schild = el('span', 'bau-schild');
        const schloss = symbolBild('schloss', 16);
        schloss.classList.add('bau-schloss');
        karte.dataset.typ = typ;
        karte.append(bildFeld, name, kostenEl, zeit, schild, schloss);
        /* Warenkette im Bild: was der Betrieb braucht → was er macht */
        const kt = kette(typ, spiel.z.forum.stufe);
        if (kt.raus.length) {
          const kEl = el('span', 'bau-kette');
          for (const w of kt.rein) kEl.appendChild(symbolBild(w, 16));
          if (kt.rein.length) kEl.appendChild(el('span', 'pfeil', '→'));
          for (const w of kt.raus) kEl.appendChild(symbolBild(w, 16));
          kEl.title = (kt.rein.length ? text('bau.kette-braucht', { waren: kt.rein.map(warenName).join(', ') }) + ' ' : '') + text('bau.kette-macht', { waren: kt.raus.map(warenName).join(', ') });
          karte.appendChild(kEl);
        }
        raster.appendChild(karte);
        karten.push({ typ, karte, k, schild, schloss });
      }
      /* Land roden (ui/rodung.js): letzte Karte im Reiter Zentrum */
      if (aktiv === 'zentrum') { rodung = rodungsKarte(); raster.appendChild(rodung.karte); }
      aktualisiere(spiel.z);
      inhalt.scrollLeft = 0;
      reiterKnoepfe[aktiv]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }

    function waehle(typ) {
      const z = spiel.z;
      if (!tutorialErlaubt('bau-typ', typ)) return;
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
      rodung?.aktualisiere(z);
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

    /* Reiter und Werkzeuge stehen im Kopf des Ladens (spart im Querformat eine ganze Zeile) */
    const zu = rahmen && rahmen.kopf.querySelector('.knopf-zu');
    if (rahmen && zu) { rahmen.kopf.insertBefore(reiter, zu); rahmen.kopf.insertBefore(weg, zu); rahmen.kopf.insertBefore(abriss, zu); }
    else inhalt.append(reiter, weg, abriss);
    inhalt.appendChild(raster);
    zeigeGruppe();
    return { aktualisiere };
  }
};
