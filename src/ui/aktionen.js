/* Gewähltes Gebäude: unten in der Mitte stehen sein Name, ein Satz zu seiner Lage (nur wenn etwas hakt) und
   die Knöpfe, die zu ihm passen. Vorbild: die Aufbauspiele von Supercell – alles hängt am Gebäude.

     Info        Blatt mit allen Einzelheiten (karte.js), dort auch „Abreißen“
     Ausbauen    wo es eine nächste Stufe gibt; die Kosten stehen über dem Knopf
     Forum       „Volk“  ·  Lager „Lager“  ·  Auftragstafel „Aufträge“  ·  Kaserne „Truppen“
     Feld        „Säen“ oder „Ernten“  ·  Betrieb „Pause“

   Versetzt wird ohne Knopf: das gewählte Gebäude mit dem Finger ziehen (eingabe.js).
   baueAktionen(eltern) → { zeige(id), aktualisiere(z) }. Neu gebaut wird nur, wenn sich das Gebäude grundlegend
   ändert; sonst ändern sich nur Texte und Klassen. */

import { spiel } from '../kern/aktuell.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../daten/forum.js';
import { kannAusbauen, baueAus } from '../dorf/bauen.js';
import { feldZustand, betriebZustand, kannSaeen, saee, kannErnten, ernte, setzeBetrieb } from '../dorf/produktion.js';
import { ui, setzeUi } from './uizustand.js';
import { text, hatText } from '../texte.js';
import { el, knopf, setzeText, setzeKlasse, setzeSymbol, kostenZeile } from './dom.js';
import { grundText, warenNamenText, dauerText } from './format.js';
import { melde } from './meldungen.js';
import { festZeit, festPreis, kannFeiern, feiere } from '../dorf/erntefest.js';   // Erntefest (KONZEPT 14.8)
import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';

/* Zusätzliche Knöpfe je Gebäudetyp hängen sich hier ein (z. B. die Weltkarte an der Kaserne):
   aktionenHaken.push((z, g, def) => [{ symbol, text, haupt, klasse, tun(z, g) }])   (klasse: z. B. 'gedrueckt', 'aus') */
export const aktionenHaken = [];

export function baueAktionen(eltern) {
  const wurzel = el('div', 'aktionen');
  wurzel.hidden = true;
  const titel = el('div', 'aktionen-titel');
  const name = el('span', 'aktionen-name');
  const stufe = el('span', 'aktionen-stufe');
  titel.append(name, stufe);
  const lage = el('div', 'aktionen-lage');
  lage.setAttribute('aria-live', 'polite');
  const reihe = el('div', 'aktionen-reihe');
  wurzel.append(lage, titel, reihe);
  eltern.appendChild(wurzel);

  let id = null, sig = '', teile = [];

  function zeige(neueId) {
    if (neueId === id) return;
    id = neueId;
    sig = '';
    if (id == null) { wurzel.hidden = true; reihe.textContent = ''; teile = []; return; }
    aktualisiere(spiel.z);
  }

  function aktualisiere(z) {
    if (id == null || !z) return;
    const g = gebaeudeNachId(z, id);
    if (!g) { setzeUi({ auswahl: null, info: false }); return; }
    const def = GEBAEUDE[g.typ];
    if (!def) return;
    const neu = signatur(z, g, def);
    if (neu !== sig) { sig = neu; baue(z, g, def); }
    for (const t of teile) t(z, g);
    setzeText(lage, lageText(z, g, def));
  }

  function baue(z, g, def) {
    reihe.textContent = '';
    teile = [];
    setzeText(name, def.name);
    const stufeNr = g.typ === 'forum' ? z.forum.stufe : g.stufe || 1;
    setzeText(stufe, g.typ === 'forum' || (def.stufen && def.stufen.length) ? text('karte.stufe', { stufe: stufeNr }) : '');

    const k = (symbolName, beschriftung, tun, klasse = '') => {
      const b = knopf('knopf-aktion ' + klasse, beschriftung, symbolName, () => {
        const zz = spiel.z, gg = gebaeudeNachId(zz, id);
        if (gg) tun(zz, gg, b);
      });
      b.dataset.aktion = symbolName;
      reihe.appendChild(b);
      return b;
    };

    const info = k('hilfe', text('aktion.info'), () => setzeUi({ info: !ui.info }));
    teile.push(() => setzeKlasse(info, 'gedrueckt', !!ui.info));

    if (g.status === 'aktiv') {
      /* Ausbauen */
      const naechste = g.typ === 'forum' ? (z.forum.stufe < FORUM_MAX ? FORUM[z.forum.stufe] : null) : def.stufen && def.stufen[(g.stufe || 1) - 1];
      if (naechste) {
        const b = k('ausbau', text('knopf.ausbauen'), (zz, gg) => {
          const p = kannAusbauen(zz, gg.id);
          if (!p.ok) { melde(grundText(p), 'info'); return; }
          const r = baueAus(zz, gg.id);
          if (r.ok) melde(text('meldung.ausbau-begonnen'), 'gut', { symbol: 'ausbau' });
          else melde(grundText(r), 'info');
        });
        const kosten = kostenZeile(naechste.kosten || {});
        b.appendChild(kosten.el);
        teile.push((zz, gg) => { kosten.aktualisiere(zz); setzeKlasse(b, 'aus', !kannAusbauen(zz, gg.id).ok); });
      }

      if (g.typ === 'forum') {
        k('lager', text('aktion.uebersicht'), () => setzeUi({ menue: 'wirtschaft', auswahl: null, info: false }), 'haupt');
        k('zufrieden', text('aktion.volk'), () => setzeUi({ menue: 'volk', auswahl: null, info: false }));
        if (festZeit(z)) {                                   // Erntefest (KONZEPT 14.8): im Herbst ab Forum 2
          const b = k('wein', text('fest.knopf'), zz => {
            const r = feiere(zz);
            if (r.ok) melde(text('meldung.erntefest', { tage: JAHRESZEITEN_REGELN.fest.tage }), 'gut', { symbol: 'wein' });
            else melde(grundText(r), 'info');
          });
          const kosten = kostenZeile(festPreis(z));
          b.appendChild(kosten.el);
          teile.push(zz => { kosten.aktualisiere(zz); setzeKlasse(b, 'aus', !kannFeiern(zz).ok); });
        }
      }
      if (def.lager && g.typ !== 'forum') k('lager', text('knopf.lager'), () => setzeUi({ menue: 'lager', auswahl: null, info: false }), 'haupt');
      if (g.typ === 'auftragstafel') k('auftraege', text('knopf.auftraege'), () => setzeUi({ menue: 'auftraege', auswahl: null, info: false }), 'haupt');
      if (g.typ === 'kaserne') k('armee', text('aktion.truppen'), () => setzeUi({ menue: 'kaserne', auswahl: null, info: false }), 'haupt');

      if (def.feld) {
        const f = feldZustand(z, g);
        if (f.phase === 'leer') {
          const b = k('saeen', text('knopf.saeen'), (zz, gg) => {
            const p = kannSaeen(zz, gg.id);
            if (!p.ok) { melde(grundText(p), 'info'); return; }
            const r = saee(zz, gg.id);
            if (!r.ok) melde(grundText(r), 'info');
          }, 'haupt');
          teile.push((zz, gg) => setzeKlasse(b, 'aus', !kannSaeen(zz, gg.id).ok));
        } else if (f.phase === 'reif') {
          k('ernten', text('knopf.ernten'), (zz, gg) => {
            const p = kannErnten(zz, gg.id);
            if (!p.ok) { melde(grundText(p), 'info'); return; }
            const r = ernte(zz, gg.id);
            if (!r.ok) melde(grundText(r), 'info');
          }, 'haupt');
        }
      }

      if (def.arbeitsplaetze) {
        /* Wer arbeitet hier, wer würde besser passen? (fenster-leute.js) */
        k('einwohner', text('aktion.leute'), (zz, gg) => setzeUi({ menue: 'leute', leuteFuer: gg.id, auswahl: null, info: false }));
        const b = k('pause', text('knopf.pause'), (zz, gg) => {
          const r = setzeBetrieb(zz, gg.id, gg.an === false);
          if (!r.ok) melde(grundText(r), 'info');
          else if (!r.an) melde(text('karte.pausieren-hinweis'), 'info', { symbol: 'pause' });
        });
        teile.push((zz, gg) => {
          const aus = gg.an === false;
          setzeText(b.querySelector('.knopf-text'), text(aus ? 'knopf.weiter' : 'knopf.pause'));
          setzeSymbol(b.querySelector('img'), aus ? 'weiter' : 'pause');
          setzeKlasse(b, 'gedrueckt', aus);
        });
      }

      for (const haken of aktionenHaken) {
        let mehr = [];
        try { mehr = haken(z, g, def) || []; } catch (f) { console.error(f); }
        for (const m of mehr) k(m.symbol, m.text, (zz, gg) => m.tun(zz, gg), (m.haupt ? 'haupt' : '') + (m.klasse ? ' ' + m.klasse : ''));
      }
    }
    wurzel.hidden = false;
  }

  return { zeige, aktualisiere, el: wurzel };
}

/* Ein Satz zur Lage, nur wenn etwas hakt oder gebaut wird: was los ist und was man tun kann.
   Das sind dieselben Zustände, die als Zeichen über den Gebäuden stehen (grafik/zeichen.js). */
function lageText(z, g, def) {
  if (g.status === 'bau') return text('karte.baustelle', { dauer: dauerText(g.rest) });
  if (g.status === 'ausbau') return text('karte.ausbau', { dauer: dauerText(g.rest) });
  if (g.status === 'umzug') return text('karte.umzug', { dauer: dauerText(g.rest) });
  if (g.schaden > 0) return text('rat.beschaedigt', { dauer: dauerText(g.schaden) });
  if (g.an === false) return text('rat.pausiert');
  let grund = null, fehlt = null;
  if (def.feld) grund = feldZustand(z, g).grund;
  else if (def.rezepte || def.arbeitsplaetze) { const b = betriebZustand(z, g); grund = b.grund; fehlt = b.fehlt; }
  if (grund === 'keine-arbeiter') return text('rat.keine-arbeiter');
  if (grund === 'lager-voll') return text('rat.lager-voll');
  if (grund === 'fehlt-ware' && def.rezepte) return text('rat.fehlt-ware', { waren: warenNamenText(fehlt) });
  if (grund && hatText('rat.' + grund)) return text('rat.' + grund);
  return '';
}

function signatur(z, g, def) {
  let phase = '';
  if (def.feld && g.status === 'aktiv') phase = feldZustand(z, g).phase;
  return [g.id, g.status, g.stufe, z.forum.stufe, phase, aktionenHaken.length, g.rezept || 0, g.typ === 'forum' && festZeit(z)].join('|');

}
