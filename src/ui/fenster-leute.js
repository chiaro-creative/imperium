/* Fenster „Leute“ (ui.menue === 'leute'): alle Einwohner mit Namen, Stärke und Arbeit – und von Hand einteilen
   (Vorbild Fallout Shelter). Logik: dorf/zuweisung.js, Stärken: daten/staerken.js, Stile: ui/leute.css.

   Drei Ansichten im selben Fenster:
     liste    alle Leute; Tipp auf einen → wahl
     wahl     wohin mit diesem einen? Betriebe mit freiem oder tauschbarem Platz, passende zuerst; Tipp teilt ein.
              Dazu „Wieder automatisch“, wenn er fest eingeteilt ist.
     betrieb  geöffnet mit ui.leuteFuer = Gebäude-ID: wer dort arbeitet, wer besser passen würde, „Beste Leute holen“.
   Das DOM einer Ansicht wird nur neu gebaut, wenn sich ihr Inhalt ändert (Signatur), sonst bleibt es stehen. */

import { spiel } from '../kern/aktuell.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { STAERKEN } from '../daten/staerken.js';
import { gebaeudeNachId, einwohnerNachId } from '../kern/zustand.js';
import { leuteListe, betriebeFuer, weiseZu, loeseZuweisung, besteFuer, holeBeste, staerkeVon, staerkeFuer } from '../dorf/zuweisung.js';
import { betriebZustand } from '../dorf/produktion.js';
import { zeichneFigurBau } from '../grafik/figuren.js';
import { text } from '../texte.js';
import { ui } from './uizustand.js';
import { el, knopf, symbolBild, gebaeudeBildEl } from './dom.js';
import { melde } from './meldungen.js';
import { rangVon, kaempfeVon, anzeigeName, VETERANEN } from '../dorf/veteranen.js';      // Veteranen (KONZEPT 14.5)
import { rangZeichen } from './fenster-chronik.js';

/* Eigene Stile: hängen sich selbst ein, solange index.html leute.css noch nicht lädt. */
if (typeof document !== 'undefined' && !document.querySelector('link[href$="leute.css"]')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./leute.css', import.meta.url).href;
  document.head.appendChild(l);
}

/* ------------------------------------------------------------------ kleine Helfer */

export const staerkeName = id => (id && STAERKEN[id] ? text('staerke.' + id) : '');
const staerkeSatz = id => (id && STAERKEN[id] ? text('staerke.' + id + '-satz') : '');
const prozent = b => Math.round(b * 100);

/* Name eines Betriebs; gibt es den Typ mehrmals, mit Nummer (Weizenfeld 2). */
export function betriebName(z, g) {
  if (!g) return '';
  const gleiche = z.gebaeude.filter(b => b.typ === g.typ);
  const name = GEBAEUDE[g.typ]?.name || g.typ;
  return gleiche.length > 1 ? name + ' ' + (gleiche.indexOf(g) + 1) : name;
}

/* Kleines Bild der Figur (Pixel 2-fach), gezeichnet mit grafik/figuren.js. */
export function figurBild(aussehen, einheit) {
  const c = el('canvas', 'leute-figur');
  c.width = 14; c.height = 19;
  c.setAttribute('aria-hidden', 'true');
  try {
    const g = c.getContext('2d');
    if (g) zeichneFigurBau(g, { typ: einheit || 'volk', aussehen: aussehen | 0 }, 7, 18);
  } catch { /* ohne Bild geht es auch */ }
  return c;
}

/* Rang und Name samt Beiname (Veteranen, KONZEPT 14.5) an die Zeile der Liste hängen. */
function mitRang(z, p) {
  const e = einwohnerNachId(z, p.id);
  const rang = e ? rangVon(e) : null;
  return rang ? { ...p, rang, kaempfe: kaempfeVon(e), name: anzeigeName(e) } : p;
}

/* Name mit kleinem Rangzeichen davor */
export function nameMitRang(p, klasse = 'leute-name') {
  const n = el('span', klasse, p.name);
  const zeichen = p.rang ? rangZeichen(p.rang) : null;
  if (!zeichen) return n;
  const reihe = el('span', 'leute-name-reihe');
  reihe.append(zeichen, n);
  return reihe;
}

/* Marke „passt“ / „passt nicht“ / „eingeteilt“ */
function marke(art, inhalt) { return el('span', 'leute-marke ' + art, inhalt); }

/* Reihenfolge der Liste: ohne Arbeit zuerst, dann wer nicht passt, dann wer passt, Soldaten zuletzt; dann nach Namen. */
function rang(p) {
  if (p.rolle === 'soldat' || p.rolle === 'rekrut') return 3;
  if (p.arbeit == null) return 0;
  return p.passt ? 2 : 1;
}

/* ------------------------------------------------------------------ Fenster */

export const LEUTE_FENSTER = {
  titel: () => {
    const z = spiel.z, g = z && ui.leuteFuer != null ? gebaeudeNachId(z, ui.leuteFuer) : null;
    return g ? text('leute.titel-betrieb', { name: betriebName(z, g) }) : text('leute.titel');
  },
  symbol: 'einwohner',
  gross: true,
  hoch: true,
  klasse: 'leute',
  beimSchliessen() { ui.leuteFuer = null; },
  baue(inhalt, z, rahmen) {
    let ansicht = ui.leuteFuer != null ? 'betrieb' : 'liste';
    let betriebId = ui.leuteFuer;
    let wahlId = null;                 // Einwohner, für den gerade ein Betrieb gewählt wird
    let zurueckZu = 'liste';           // wohin „Zurück“ aus der Wahl führt
    let sig = null;

    const koerper = el('div', 'leute-koerper');
    inhalt.appendChild(koerper);

    function wechsle(neu, mehr = {}) {
      if (neu === 'wahl') { zurueckZu = ansicht === 'wahl' ? zurueckZu : ansicht; wahlId = mehr.id; }
      if (neu === 'betrieb' && mehr.id != null) betriebId = mehr.id;
      if (neu === 'liste') { betriebId = null; ui.leuteFuer = null; }
      ansicht = neu;
      sig = null;
      inhalt.scrollTop = 0;
      aktualisiere(spiel.z);
    }

    function titelSetzen(z) {
      const g = ansicht === 'betrieb' && betriebId != null ? gebaeudeNachId(z, betriebId) : null;
      rahmen?.setzeTitel?.(g ? text('leute.titel-betrieb', { name: betriebName(z, g) }) : text('leute.titel'));
    }

    /* Eine Zeile je Einwohner (ganzer Knopf). */
    function personZeile(z, p, beiTipp) {
      const b = el('button', 'knopf leute-zeile' + (p.passt ? ' passend' : ''));
      b.type = 'button';
      b.addEventListener('click', e => { e.stopPropagation(); beiTipp(); });
      b.appendChild(figurBild(p.aussehen, p.rolle === 'soldat' ? p.einheit : null));
      const mitte = el('span', 'spalte leute-mitte');
      mitte.appendChild(nameMitRang(p));
      const st = el('span', 'zeile-klein leute-staerke');
      if (p.staerke && STAERKEN[p.staerke]) st.append(symbolBild(STAERKEN[p.staerke].symbol, 16), el('span', '', staerkeName(p.staerke)));
      mitte.appendChild(st);
      const rechts = el('span', 'spalte leute-rechts');
      let ort;
      if (p.rolle === 'soldat') ort = p.rang ? text('rang.' + p.rang) : text('leute.soldat');
      else if (p.rolle === 'rekrut') ort = text('leute.rekrut');
      else if (p.arbeit != null) ort = betriebName(z, gebaeudeNachId(z, p.arbeit)) || p.arbeitName;
      else ort = text('leute.ohne-arbeit');
      rechts.appendChild(el('span', 'leute-ort' + (p.arbeit == null ? ' leer' : ''), ort));
      const marken = el('span', 'leute-marken');
      if (p.arbeit != null) marken.appendChild(p.passt ? marke('gut', text('leute.passt')) : marke('schlecht', text('leute.passt-nicht')));
      if (p.fest) marken.appendChild(marke('fest', text('leute.fest')));
      if (marken.childNodes.length) rechts.appendChild(marken);
      b.append(mitte, rechts);
      b.setAttribute('aria-label', [p.name, staerkeName(p.staerke), ort, p.rang ? text('rang.' + p.rang + '-satz', { zahl: p.kaempfe, prozent: Math.round(100 * (p.rang === 'veteran' ? VETERANEN.veteranBonus : VETERANEN.erfahrenBonus)) }) : '', p.arbeit != null ? (p.passt ? text('leute.passt') : text('leute.passt-nicht')) : ''].filter(Boolean).join(', '));
      return b;
    }

    /* ---------------- Ansicht: alle Leute ---------------- */
    function baueListe(z, leute) {
      const arbeitend = leute.filter(p => p.rolle === 'arbeiter' && p.arbeit != null);
      koerper.appendChild(el('p', 'fenster-hinweis', text('leute.hinweis')));
      koerper.appendChild(el('p', 'leute-zahl', text('leute.zahl', {
        zahl: leute.length, passend: arbeitend.filter(p => p.passt).length,
        frei: leute.filter(p => p.rolle === 'frei').length
      })));
      if (!leute.length) { koerper.appendChild(el('p', 'fenster-leer', text('leute.leer'))); return; }
      const liste = el('div', 'leute-liste');
      const sortiert = leute.slice().sort((a, b) => rang(a) - rang(b) || a.name.localeCompare(b.name, 'de') || a.id - b.id);
      for (const p of sortiert) {
        const soldat = p.rolle === 'soldat' || p.rolle === 'rekrut';
        const zeile = personZeile(z, p, () => { if (!soldat) wechsle('wahl', { id: p.id }); });
        if (soldat) zeile.classList.add('gesperrt');
        liste.appendChild(zeile);
      }
      koerper.appendChild(liste);
    }

    /* ---------------- Ansicht: wohin mit einem ---------------- */
    function baueWahl(z, p, betriebe) {
      const kopf = el('div', 'leute-kopf');
      kopf.appendChild(figurBild(p.aussehen, null));
      const sp = el('div', 'spalte leute-mitte');
      sp.appendChild(nameMitRang(p, 'leute-name gross'));
      const st = el('span', 'zeile-klein leute-staerke');
      if (p.staerke && STAERKEN[p.staerke]) st.append(symbolBild(STAERKEN[p.staerke].symbol, 16), el('span', '', staerkeName(p.staerke)));
      sp.append(st, el('span', 'leute-satz', staerkeSatz(p.staerke)));
      kopf.appendChild(sp);
      koerper.appendChild(kopf);

      const knoepfe = el('div', 'knopf-reihe leute-knoepfe');
      knoepfe.appendChild(knopf('knopf-klein', text('leute.zurueck'), null, () => wechsle(zurueckZu)));
      if (p.fest) {
        knoepfe.appendChild(knopf('knopf-klein', text('leute.automatisch'), null, () => {
          const r = loeseZuweisung(spiel.z, p.id);
          if (r.ok) melde(text('leute.geloest', { name: p.name }), 'info', { symbol: 'einwohner' });
          sig = null; aktualisiere(spiel.z);
        }));
      }
      koerper.appendChild(knoepfe);

      koerper.appendChild(el('h3', 'lager-bereich', text('leute.wohin', { name: p.name })));
      if (!betriebe.length) { koerper.appendChild(el('p', 'fenster-leer', text('leute.keine-betriebe'))); return; }
      let teil = null;
      for (const b of betriebe) {
        if (teil !== b.passt) {
          teil = b.passt;
          koerper.appendChild(el('p', 'leute-teil', text(b.passt ? 'leute.wohin-passend' : 'leute.wohin-andere')));
        }
        const g = gebaeudeNachId(z, b.id);
        const k = el('button', 'knopf leute-betrieb' + (b.passt ? ' passend' : ''));
        k.type = 'button';
        const bild = el('span', 'leute-geb');
        bild.appendChild(gebaeudeBildEl(b.typ, g?.stufe || 1, 40, 32));
        const mitte = el('span', 'spalte leute-mitte');
        mitte.appendChild(el('span', 'leute-name', betriebName(z, g)));
        const wer = b.tausch != null ? einwohnerNachId(z, b.tausch) : null;
        mitte.appendChild(el('span', 'zeile-klein', wer ? text('leute.tausch', { name: wer.name || '' }) : text('leute.frei-plaetze', { zahl: b.frei })));
        k.append(bild, mitte);
        if (b.passt) k.appendChild(marke('gut', text('leute.passt')));
        k.addEventListener('click', e => {
          e.stopPropagation();
          const r = weiseZu(spiel.z, p.id, b.id);
          if (!r.ok) { melde(text('leute.grund.' + r.grund), 'info'); sig = null; aktualisiere(spiel.z); return; }
          const g2 = gebaeudeNachId(spiel.z, b.id);
          const anderer = r.tausch != null ? einwohnerNachId(spiel.z, r.tausch) : null;
          melde(anderer ? text('leute.getauscht', { name: p.name, anderer: anderer.name || '' })
            : text('leute.zugewiesen', { name: p.name, betrieb: betriebName(spiel.z, g2) }), 'gut', { symbol: STAERKEN[p.staerke]?.symbol || 'einwohner' });
          wechsle(zurueckZu);
        });
        koerper.appendChild(k);
      }
    }

    /* ---------------- Ansicht: ein Betrieb ---------------- */
    function baueBetrieb(z, g, leute) {
      const def = GEBAEUDE[g.typ];
      const sid = staerkeFuer(g.typ);
      const s = staerkeVon(z, g);
      const kopf = el('div', 'leute-kopf');
      const bild = el('span', 'leute-geb gross');
      bild.appendChild(gebaeudeBildEl(g.typ, g.stufe || 1, 56, 48));
      const sp = el('div', 'spalte leute-mitte');
      sp.appendChild(el('span', 'leute-name gross', betriebName(z, g)));
      if (sid) {
        const st = el('span', 'zeile-klein leute-staerke');
        st.append(symbolBild(STAERKEN[sid].symbol, 16), el('span', '', text('leute.passende-staerke', { name: staerkeName(sid) })));
        sp.appendChild(st);
      }
      if (s.bonus > 0) {
        const art = def.rezepte || def.feld ? 'leute.bonus' : 'leute.bonus-reichweite';
        sp.appendChild(el('span', 'leute-bonus', text(art, { prozent: prozent(s.bonus) })));
      }
      kopf.append(bild, sp);
      koerper.appendChild(kopf);

      koerper.appendChild(el('h3', 'lager-bereich', text('leute.dort')));
      const dort = leute.filter(p => p.rolle === 'arbeiter' && p.arbeit === g.id);
      if (!dort.length) koerper.appendChild(el('p', 'fenster-leer', text('leute.niemand')));
      for (const p of dort) koerper.appendChild(personZeile(z, p, () => wechsle('wahl', { id: p.id })));

      const beste = besteFuer(z, g.id).filter(id => !dort.some(p => p.id === id));
      const besser = beste.map(id => leute.find(p => p.id === id)).filter(p => p && STAERKEN[p.staerke] && p.staerke === sid);
      koerper.appendChild(el('h3', 'lager-bereich', text('leute.besser')));
      if (!besser.length) koerper.appendChild(el('p', 'fenster-leer', text('leute.keiner-besser')));
      for (const p of besser) koerper.appendChild(personZeile(z, p, () => wechsle('wahl', { id: p.id })));

      const knoepfe = el('div', 'knopf-reihe leute-knoepfe');
      const holen = knopf('knopf-haupt', text('leute.beste-holen'), null, () => {
        const r = holeBeste(spiel.z, g.id);
        melde(r.ok && r.geholt.length ? text('leute.geholt', { zahl: r.geholt.length }) : text('leute.keiner-besser'), r.ok && r.geholt.length ? 'gut' : 'info', { symbol: 'einwohner' });
        sig = null; aktualisiere(spiel.z);
      });
      if (!besser.length) { holen.classList.add('aus'); holen.setAttribute('aria-disabled', 'true'); }
      knoepfe.append(holen, knopf('knopf-klein', text('leute.alle-leute'), 'einwohner', () => wechsle('liste')));
      koerper.appendChild(knoepfe);
    }

    function aktualisiere(z) {
      if (!z) return;
      const leute = leuteListe(z).map(p => mitRang(z, p));
      let neu, bauen;
      if (ansicht === 'wahl') {
        const p = leute.find(q => q.id === wahlId);
        if (!p || p.rolle === 'soldat' || p.rolle === 'rekrut') { ansicht = zurueckZu; return aktualisiere(z); }
        const betriebe = betriebeFuer(z, wahlId);
        neu = 'w' + JSON.stringify([p, betriebe]);
        bauen = () => baueWahl(z, p, betriebe);
      } else if (ansicht === 'betrieb') {
        const g = betriebId != null ? gebaeudeNachId(z, betriebId) : null;
        if (!g || !GEBAEUDE[g.typ]?.arbeitsplaetze) { ansicht = 'liste'; betriebId = null; return aktualisiere(z); }
        const s = betriebZustand(z, g).staerke;
        neu = 'b' + JSON.stringify([g.id, g.status, g.an, g.stufe, s, leute, besteFuer(z, g.id)]);
        bauen = () => baueBetrieb(z, g, leute);
      } else {
        neu = 'l' + JSON.stringify(leute);
        bauen = () => baueListe(z, leute);
      }
      if (neu === sig) return;
      sig = neu;
      const oben = inhalt.scrollTop;
      koerper.textContent = '';
      titelSetzen(z);
      bauen();
      inhalt.scrollTop = oben;
    }

    aktualisiere(z || spiel.z);
    return { aktualisiere };
  }
};
