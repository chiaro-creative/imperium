/* Fenster: Rahmen für Baumenü, Aufträge, Lager, Volk, Kaserne, Menü – und die Rückfrage.

   Ein Fenster ist ein Blatt, das von unten kommt (Pergament, dunkler Rand, Kopf aus dunklem Holz).
   Welches Fenster offen ist, steht in ui.menue. Die Inhalte bauen die Module fenster-*.js und baumenue.js:
     export const FENSTER = { titel: () => '…', symbol: '…', gross: true|false (bis 78 % hoch), hoch: true (immer 78 %),
                              klasse: 'laden' (eigene Form, siehe stil.css),
                              baue(inhalt, z, rahmen) { …; return { aktualisiere(z) {} } } }
   Die Rückfrage legt sich über alles und wartet auf Ja oder Nein. */

import { el, knopf, symbolBild, setzeText, mehrUnten } from './dom.js';
import { text } from '../texte.js';

/** Baut den Rahmen eines Fensters. schliessen() wird beim Tipp auf ✕ oder auf den Hintergrund gerufen. */
export function baueRahmen(ebene, { titel, symbol, gross, hoch, klasse, schliessen }) {
  const hinten = el('div', 'fenster-hinten' + (klasse ? ' hinten-' + klasse : ''));
  hinten.addEventListener('click', e => { if (e.target === hinten) schliessen(); });
  const f = el('section', 'fenster' + (gross ? ' fenster-gross' : '') + (hoch ? ' fenster-hoch' : '') + (klasse ? ' fenster-' + klasse : ''));
  f.setAttribute('role', 'dialog');
  f.setAttribute('aria-modal', 'true');
  const kopf = el('header', 'fenster-kopf');
  if (symbol) kopf.appendChild(symbolBild(symbol, 32));
  const titelEl = el('h2', 'fenster-titel', titel);
  kopf.appendChild(titelEl);
  const zu = knopf('knopf-zu', '', 'abbruch', schliessen);
  zu.setAttribute('aria-label', text('knopf.schliessen'));
  kopf.appendChild(zu);
  const inhalt = el('div', 'fenster-inhalt');
  inhalt.addEventListener('scroll', () => mehrUnten(inhalt), { passive: true });      // Scroll-Zeichen (hud.js prüft es dazu viermal je Sekunde)
  f.append(kopf, inhalt);
  hinten.appendChild(f);
  ebene.appendChild(hinten);
  return { hinten, el: f, kopf, inhalt, setzeTitel: t => setzeText(titelEl, t) };
}

/* ------------------------------------------------------------------ Rückfrage */

let frageEbene = null;

export function starteRueckfrage(eltern) {
  frageEbene = el('div', 'frage-ebene');
  frageEbene.hidden = true;
  eltern.appendChild(frageEbene);
}

/** Fragt nach. → Promise<true | false>
    frage = Überschrift, erklaerung = ein Satz darunter, ja/nein = Beschriftungen, gefahr = Ja-Knopf in Rot. */
export function rueckfrage({ frage, erklaerung = '', ja = text('knopf.ja'), nein = text('knopf.nein'), gefahr = true }) {
  return new Promise(fertig => {
    if (!frageEbene) { fertig(false); return; }
    frageEbene.textContent = '';
    const kasten = el('div', 'frage');
    kasten.setAttribute('role', 'alertdialog');
    kasten.appendChild(el('h2', 'frage-titel', frage || text('fenster.rueckfrage')));
    if (erklaerung) kasten.appendChild(el('p', 'frage-text', erklaerung));
    const reihe = el('div', 'knopf-reihe');
    const ende = wert => { frageEbene.hidden = true; frageEbene.textContent = ''; fertig(wert); };
    reihe.append(
      knopf('', nein, null, () => ende(false)),
      knopf(gefahr ? 'knopf-rot' : 'knopf-haupt', ja, null, () => ende(true))
    );
    kasten.appendChild(reihe);
    frageEbene.appendChild(kasten);
    frageEbene.onclick = e => { if (e.target === frageEbene) ende(false); };
    frageEbene.hidden = false;
  });
}
