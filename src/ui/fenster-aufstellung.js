/* Fenster „Aufstellungen“: drei Plätze für Lagen des Dorfs (Logik: dorf/aufstellung.js).
   Je Platz eine Karte: Name (änderbar), Mini-Karte der gemerkten Lage, „Speichern“ und „Laden“ (beide mit Rückfrage).
   Querformat: die drei Karten stehen nebeneinander in der Tafel (höchstens 560 Punkte breit). Stile: ui/aufstellung.css. */

import { spiel } from '../kern/aktuell.js';
import { baufeld } from '../kern/raster.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { aufstellungen, aufstellungLage, speichereAufstellung, benenneAufstellung, kannLaden, ladeAufstellung, NAME_LAENGE } from '../dorf/aufstellung.js';
import { text } from '../texte.js';
import { el, knopf, setzeText, setzeKlasse, setzeAttr } from './dom.js';
import { rueckfrage } from './fenster.js';
import { melde } from './meldungen.js';

const PX = 4;                        // Bildpunkte je Kachel in der Mini-Karte

/* Farben aus ui/stil.css (Canvas kennt keine CSS-Variablen) */
const FARBE = {
  rand: '#3b2424', aussen: '#655a50', feld: '#44743a', weg: '#e2d8c4',
  forum: '#b8302c', zentrum: '#e9bd4c', wohnen: '#cdb487', rohstoffe: '#8a5a33', handwerk: '#b9ae9b',
  vergnuegen: '#a57a28', militaer: '#1b2238', verteidigung: '#2a1a1c', deko: '#5f9440'
};

function nameVon(a) { return a.name || text('aufstellung.name', { nr: a.nr }); }

function grundText(grund) {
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
    let stand = 0;                   // zählt eigene Änderungen (Speichern, Laden, Namen), damit neu gezeichnet wird
    let beschaeftigt = false;        // während einer Rückfrage keine zweite
    const karten = [];

    for (const nr of [1, 2, 3]) {
      const karte = el('section', 'aufst-karte');
      const name = el('input', 'aufst-name');
      name.type = 'text';
      name.maxLength = NAME_LAENGE;
      name.autocomplete = 'off';
      name.spellcheck = false;
      name.enterKeyHint = 'done';
      name.placeholder = text('aufstellung.name', { nr });
      name.setAttribute('aria-label', text('aufstellung.name-feld', { nr }));
      name.addEventListener('change', () => { benenneAufstellung(spiel.z, nr, name.value); stand++; });
      name.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); });
      const bild = el('canvas', 'aufst-bild');
      bild.setAttribute('role', 'img');
      bild.setAttribute('aria-label', text('aufstellung.vorschau', { nr }));
      const info = el('p', 'aufst-info');
      const knoepfe = el('div', 'aufst-knoepfe');
      const speichern = knopf('aufst-knopf', text('aufstellung.speichern'), null, () => speichere(nr));
      const laden = knopf('aufst-knopf knopf-haupt', text('aufstellung.laden'), null, () => lade(nr));
      knoepfe.append(speichern, laden);
      karte.append(name, bild, info, knoepfe);
      reihe.appendChild(karte);
      karten.push({ nr, karte, name, bild, info, speichern, laden, sig: null });
    }

    async function speichere(nr) {
      if (beschaeftigt) return;
      const z = spiel.z, a = aufstellungen(z)[nr - 1];
      if (a.belegt) {
        beschaeftigt = true;
        const ja = await rueckfrage({ frage: text('aufstellung.speichern-frage', { name: nameVon(a) }), erklaerung: text('aufstellung.speichern-text'), ja: text('aufstellung.speichern-ja'), nein: text('knopf.abbrechen') });
        beschaeftigt = false;
        if (!ja) return;
      }
      if (speichereAufstellung(spiel.z, nr).ok) melde(text('aufstellung.gespeichert', { name: nameVon(a) }), 'gut');
      stand++;
      aktualisiere(spiel.z);
    }

    async function lade(nr) {
      if (beschaeftigt) return;
      const z = spiel.z, a = aufstellungen(z)[nr - 1], k = kannLaden(z, nr);
      if (!k.ok) { melde(grundText(k.grund), 'schlecht'); return; }
      const saetze = [text('aufstellung.laden-text')];
      if (k.neu > 0) saetze.push(text('aufstellung.laden-neu', { zahl: k.neu }));
      if (k.fehlen > 0) saetze.push(text('aufstellung.laden-fehlen', { zahl: k.fehlen }));
      beschaeftigt = true;
      const ja = await rueckfrage({ frage: text('aufstellung.laden-frage', { name: nameVon(a) }), erklaerung: saetze.join(' '), ja: text('aufstellung.laden-ja'), nein: text('knopf.abbrechen'), gefahr: false });
      beschaeftigt = false;
      if (!ja) return;
      const r = ladeAufstellung(spiel.z, nr);
      if (r.ok) melde(text('aufstellung.geladen', { name: nameVon(a) }), 'gut');
      else melde(grundText(r.grund), 'schlecht');
      stand++;
      aktualisiere(spiel.z);
    }

    function aktualisiere(z) {
      const liste = aufstellungen(z);
      const ueberfall = !!z.welt?.ueberfall;
      for (const k of karten) {
        const a = liste[k.nr - 1];
        /* nur neu rechnen, wenn sich Dorf, Feld, Platz oder Überfall geändert haben (kannLaden plant die ganze Lage) */
        const sig = z.rev + '|' + z.forum.stufe + '|' + stand + '|' + ueberfall + '|' + (spiel.z === z);
        if (document.activeElement !== k.name) {
          const soll = a.name || '';
          if (k.name.value !== soll) k.name.value = soll;
        }
        if (sig === k.sig) continue;
        k.sig = sig;
        zeichneVorschau(k.bild, z, k.nr);
        const kl = a.belegt ? kannLaden(z, k.nr) : { ok: false, grund: 'leer' };
        let info;
        if (!a.belegt) info = text('aufstellung.leer');
        else if (a.aktiv) info = text('aufstellung.aktiv');
        else if (!kl.ok) info = grundText(kl.grund);
        else info = text('aufstellung.gebaeude', { zahl: a.gebaeude });
        setzeText(k.info, info);
        setzeKlasse(k.karte, 'aktiv', a.aktiv);
        setzeKlasse(k.karte, 'leer', !a.belegt);
        setzeKlasse(k.info, 'warnung', a.belegt && !kl.ok);
        setzeKlasse(k.laden, 'aus', !kl.ok || a.aktiv);
        setzeAttr(k.laden, 'aria-disabled', !kl.ok || a.aktiv);
      }
    }
    return { aktualisiere };
  }
};
