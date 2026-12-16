/* Fenster „Aufstellungen“ (KONZEPT 15.2, Logik: dorf/aufstellung.js).
   Karte 1 zeigt immer das Dorf, wie es steht. Die Karten 2 und 3 sind Entwürfe: leer → „Leeres Feld“ oder „Dorf kopieren“;
   angefangen → „Weiter planen“ (öffnet ui/umbau.js), „Übernehmen“ (erst wenn alles steht) und „Verwerfen“. Eine vierte Karte gibt
   es nur, wenn ein alter Spielstand auf allen drei Plätzen etwas hatte. Stile: ui/aufstellung.css. */

import { spiel } from '../kern/aktuell.js';
import { baufeld } from '../kern/raster.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { aufstellungen, aufstellungLage, speichereAufstellung, benenneAufstellung, loescheAufstellung, kannLaden, uebernehmeEntwurf, dorfGemerkt, NAME_LAENGE } from '../dorf/aufstellung.js';
import { text } from '../texte.js';
import { el, knopf, setzeText, setzeKlasse, setzeAttr, setzeVerborgen } from './dom.js';
import { rueckfrage } from './fenster.js';
import { melde } from './meldungen.js';
import { oeffneUmbau, meldeUmgestellt } from './umbau.js';

const PX = 4;                        // Bildpunkte je Kachel in der Mini-Karte

/* Farben aus ui/stil.css (Canvas kennt keine CSS-Variablen) */
const FARBE = {
  rand: '#3b2424', aussen: '#655a50', feld: '#44743a', weg: '#e2d8c4',
  forum: '#b8302c', zentrum: '#e9bd4c', wohnen: '#cdb487', rohstoffe: '#8a5a33', handwerk: '#b9ae9b',
  vergnuegen: '#a57a28', militaer: '#1b2238', verteidigung: '#2a1a1c', deko: '#5f9440'
};

const nameVon = a => a.dorf ? text('aufstellung.dorf') : a.name || text('aufstellung.name', { nr: a.nr - 1 });

function grundText(p) {
  const grund = p.grund;
  if (grund === 'unvollstaendig') return text('aufstellung.grund-unvollstaendig', { offen: p.offen });
  if (grund === 'leer') return text('aufstellung.grund-leer');
  if (grund === 'ueberfall') return text('aufstellung.grund-ueberfall');
  if (grund === 'im-bau') return text('aufstellung.grund-im-bau');
  if (grund === 'kein-platz') return text('aufstellung.grund-kein-platz');
  if (grund === 'land-fehlt') return text('aufstellung.grund-land-fehlt');
  return text('grund.nicht-moeglich');
}

/** Zeichnet die gemerkte Lage (oder nur das leere Feld) in das Canvas. Größe = jetziges Baufeld. */
function zeichneVorschau(c, z, nr) {
  const f = baufeld(z);
  if (c.width !== f.breite * PX || c.height !== f.hoehe * PX) {
    c.width = f.breite * PX; c.height = f.hoehe * PX;
    c.style.aspectRatio = f.breite + ' / ' + f.hoehe;            // gerodetes Land (dorf/rodung.js): Feld ist ein Rechteck
  }
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const lage = aufstellungLage(z, nr);
  g.fillStyle = lage ? FARBE.feld : FARBE.aussen;
  g.fillRect(0, 0, c.width, c.height);
  if (!lage) return;
  g.fillStyle = FARBE.weg;
  for (const [x, y] of lage.wege) g.fillRect((x - f.x0) * PX, (y - f.y0) * PX, PX, PX);
  for (const b of lage.gebaeude) {
    const x = (b.x - f.x0) * PX, y = (b.y - f.y0) * PX, w = b.b * PX, h = b.t * PX;
    g.fillStyle = FARBE.rand;
    g.fillRect(x, y, w, h);
    g.fillStyle = b.typ === 'forum' ? FARBE.forum : (FARBE[GEBAEUDE[b.typ]?.gruppe] || FARBE.handwerk);
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

/* Die eigenen Stile hängen sich selbst ein, solange index.html sie noch nicht lädt (für den Offline-Betrieb gehört
   src/ui/aufstellung.css trotzdem in index.html und in die Liste von sw.js). */
function ladeStile() {
  if (typeof document === 'undefined' || document.querySelector('link[href$="ui/aufstellung.css"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./aufstellung.css', import.meta.url).href;
  document.head.appendChild(l);
}

export const AUFSTELLUNG_FENSTER = {
  titel: () => text('aufstellung.titel'),
  symbol: 'versetzen',
  gross: true,
  klasse: 'aufstellung',
  baue(inhalt) {
    ladeStile();
    inhalt.appendChild(el('p', 'fenster-hinweis aufst-erklaerung', text('aufstellung.erklaerung')));
    const reihe = el('div', 'aufst-reihe');
    inhalt.appendChild(reihe);
    let stand = 0;                   // zählt eigene Änderungen, damit neu gezeichnet wird
    let beschaeftigt = false;        // während einer Rückfrage keine zweite
    const karten = [];
    const platz = nr => aufstellungen(spiel.z).find(a => a.nr === nr);
    const frage = async f => { beschaeftigt = true; try { return await rueckfrage(f); } finally { beschaeftigt = false; } };

    function baueKarte(nr, dorf) {
      const karte = el('section', 'aufst-karte'), k = { nr, dorf, karte, sig: null };
      const bild = k.bild = el('canvas', 'aufst-bild');
      bild.setAttribute('role', 'img');
      bild.setAttribute('aria-label', dorf ? text('aufstellung.vorschau-dorf') : text('aufstellung.vorschau', { nr: nr - 1 }));
      k.info = el('p', 'aufst-info');
      if (dorf) {
        karte.append(el('h3', 'aufst-name aufst-dorf', text('aufstellung.dorf')), bild, k.info);
      } else {
        const name = k.name = el('input', 'aufst-name');
        name.type = 'text';
        name.maxLength = NAME_LAENGE;
        name.autocomplete = 'off';
        name.spellcheck = false;
        name.enterKeyHint = 'done';
        name.placeholder = text('aufstellung.name', { nr: nr - 1 });
        name.setAttribute('aria-label', text('aufstellung.name-feld', { nr: nr - 1 }));
        name.addEventListener('change', () => { benenneAufstellung(spiel.z, nr, name.value); stand++; });
        name.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); });
        const knoepfe = el('div', 'aufst-knoepfe');
        k.planen = knopf('aufst-knopf', '', null, () => { if (!beschaeftigt) oeffneUmbau({ nr, titel: nameVon(platz(nr)) }); });
        k.kopie = knopf('aufst-knopf', text('aufstellung.kopie'), null, () => kopiere(nr));
        k.laden = knopf('aufst-knopf knopf-haupt', text('aufstellung.laden'), null, () => uebernimm(nr));
        k.leeren = knopf('aufst-leeren', '', 'abriss', () => leere(nr));
        k.leeren.setAttribute('aria-label', text('aufstellung.leeren'));
        const kopf = el('div', 'aufst-kopf');
        kopf.append(name, k.leeren);
        knoepfe.append(k.planen, k.kopie, k.laden);
        karte.append(kopf, bild, k.info, knoepfe);
      }
      reihe.appendChild(karte);
      karten.push(k);
    }

    function kopiere(nr) {
      if (beschaeftigt) return;
      if (speichereAufstellung(spiel.z, nr).ok) melde(text('aufstellung.gespeichert', { name: nameVon(platz(nr)) }), 'gut');
      stand++;
      aktualisiere(spiel.z);
    }

    async function leere(nr) {
      if (beschaeftigt) return;
      if (!await frage({ frage: text('aufstellung.leeren-frage', { name: nameVon(platz(nr)) }), erklaerung: text('aufstellung.leeren-text'), ja: text('aufstellung.leeren'), nein: text('knopf.abbrechen') })) return;
      loescheAufstellung(spiel.z, nr);
      stand++;
      aktualisiere(spiel.z);
    }

    async function uebernimm(nr) {
      if (beschaeftigt) return;
      const z = spiel.z, name = nameVon(platz(nr)), p = kannLaden(z, nr);
      if (!p.ok) { melde(grundText(p), 'schlecht'); return; }
      const worte = text('aufstellung.laden-text') + (dorfGemerkt(z) ? '' : ' ' + text('aufstellung.laden-ungemerkt'));
      if (!await frage({ frage: text('aufstellung.laden-frage', { name }), erklaerung: worte, ja: text('aufstellung.laden'), nein: text('knopf.abbrechen'), gefahr: false })) return;
      const r = uebernehmeEntwurf(spiel.z, nr);
      if (r.ok) meldeUmgestellt(r, name);
      else melde(grundText(r.grund ? r : { grund: 'kein-platz' }), 'schlecht');
      stand++;
      aktualisiere(spiel.z);
    }

    function aktualisiere(z) {
      const liste = aufstellungen(z);
      if (liste.length !== karten.length) {
        reihe.textContent = ''; karten.length = 0;
        for (const a of liste) baueKarte(a.nr, a.dorf);
      }
      const ueberfall = !!z.welt?.ueberfall;
      for (const k of karten) {
        const a = liste.find(a => a.nr === k.nr);
        /* nur neu rechnen, wenn sich Dorf, Feld, Platz oder Überfall geändert haben (kannLaden plant die ganze Lage) */
        const sig = z.rev + '|' + z.forum.stufe + '|' + stand + '|' + ueberfall + '|' + (spiel.z === z);
        if (k.name && document.activeElement !== k.name) {
          const soll = a.name || '';
          if (k.name.value !== soll) k.name.value = soll;
        }
        if (sig === k.sig) continue;
        k.sig = sig;
        zeichneVorschau(k.bild, z, k.nr);
        setzeKlasse(k.karte, 'aktiv', a.aktiv);
        if (a.dorf) { setzeText(k.info, text('aufstellung.dorf-info')); continue; }
        const kl = a.belegt ? kannLaden(z, k.nr) : { ok: false, grund: 'leer' };
        setzeText(k.info, !a.belegt ? text('aufstellung.leer') : a.aktiv ? text('aufstellung.aktiv')
          : a.offen ? text('aufstellung.offen', { zahl: a.offen }) : !kl.ok ? grundText(kl) : text('aufstellung.gebaeude', { zahl: a.gebaeude }));
        setzeKlasse(k.karte, 'leer', !a.belegt);
        setzeKlasse(k.info, 'warnung', a.belegt && !kl.ok && !a.offen);
        setzeText(k.planen.querySelector('.knopf-text'), text(a.belegt ? 'aufstellung.weiter' : 'aufstellung.neu'));
        setzeKlasse(k.planen, 'knopf-haupt', !a.belegt);
        setzeVerborgen(k.kopie, a.belegt);
        setzeVerborgen(k.laden, !a.belegt);
        setzeVerborgen(k.leeren, !a.belegt);
        setzeKlasse(k.laden, 'aus', !kl.ok || a.aktiv);
        setzeAttr(k.laden, 'aria-disabled', !kl.ok || a.aktiv);
      }
    }
    return { aktualisiere };
  }
};
