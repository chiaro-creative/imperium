/* Ein altes Dorf neu aufbauen (KONZEPT 15.4): das Fenster beim ersten Öffnen, danach der Umbau auf leerem Feld (ui/umbau.js).
   Regeln und Zustand: dorf/uebernahme.js. Sichern und Laden: kern/speicher.js. Stile: ui/uebernahme.css.

   - Solange z.uebernahme.phase 'setzen' ist, ist der Umbau offen. Das Fenster liegt beim ersten Mal darüber. Nach dem Neuladen
     geht es ohne Fenster beim gemerkten Entwurf weiter.
   - ui.modus ist die ganze Zeit 'umbau'. Darum kommt nichts dazwischen: Einführung und Hinweise warten auf 'normal', und ohne
     Spielzeit gibt es keine Ereignisse, Überfälle und Aufträge. Nachgeholt wird auch nichts (kern/abwesenheit.js).
   - Schließt sich der Umbau, ohne dass übernommen wurde, geht er gleich wieder auf. Sonst stünde die Zeit, und keiner wüsste, warum. */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { sicherungen, sicherungAlsText } from '../kern/speicher.js';
import { uebernahmeLaeuft, uebernahmeSaetze, schliesseUebernahmeAb } from '../dorf/uebernahme.js';
import { text } from '../texte.js';
import { setzeUi } from './uizustand.js';
import { oeffneUmbau, umbauOffen } from './umbau.js';
import { beginneTutorial } from './tutorial.js';
import { bedienStand } from './fenster-menue.js';
import { el, knopf, symbolBild } from './dom.js';

const SICHERN_MS = 1500;         // so oft wird nachgesehen, ob ein neues Stück steht, und dann gespeichert

let ebene = null, geplant = false, gesichert = '';

/** Einmal beim Start, VOR starteHud: So ist der Umbau dran, bevor die Begrüßung beginnt. */
export function starteUebernahme() {
  bus.an('spiel-geladen', () => {
    schliesseFenster();
    if (!uebernahmeLaeuft(spiel.z)) return;
    setzeUi({ modus: 'umbau', menue: null });        // hält die Einführung zurück, bis der Umbau gleich aufgeht
    plane();
  });
  bus.an('ui-geaendert', () => { if (uebernahmeLaeuft(spiel.z) && !umbauOffen()) plane(); });
  setInterval(sichereEntwurf, SICHERN_MS);
  if (uebernahmeLaeuft(spiel.z)) plane();
}

/* Erst im nächsten Augenblick: Wer gerade lädt, räumt danach noch die Bedienung auf und stellt die Kamera. */
function plane() {
  if (geplant) return;
  geplant = true;
  setTimeout(() => { geplant = false; oeffne(); }, 0);
}

const entwurfText = z => JSON.stringify(z.aufstellungen?.ohne ?? null);

function oeffne() {
  const z = spiel.z;
  if (!uebernahmeLaeuft(z) || umbauOffen()) return;
  /* Die Vorgeschichte hat hier nichts zu suchen. Im Menü gibt es sie weiter. */
  const st = bedienStand(z);
  if (!st.intro && !st.begruesst) st.intro = 1;
  const begonnen = !!z.aufstellungen?.ohne;
  gesichert = entwurfText(z);
  if (!oeffneUmbau({ nr: null, titel: text('uebernahme.leiste'), hinweis: text('uebernahme.hinweis'), abbrechbar: false, trotzUeberfall: true, beiFertig: fertig })) {
    console.error('Umbau geht nicht auf: Das Dorf bleibt, wie es steht.');
    fertig();
    return;
  }
  if (!begonnen && !ebene) zeigeFenster(z);
}

function fertig() {
  const z = spiel.z;
  schliesseFenster();
  schliesseUebernahmeAb(z);
  bus.melde('speichern');
  const st = bedienStand(z);
  if (!st.begruesst || typeof st.tutorial === 'number') beginneTutorial();       // die Einführung geht da weiter, wo sie war
}

/* Jedes gesetzte Stück ist kurz darauf auf dem Gerät. Das Handy kann die Seite jederzeit schließen, ohne Bescheid zu sagen. */
function sichereEntwurf() {
  const z = spiel.z;
  if (!uebernahmeLaeuft(z) || !umbauOffen()) return;
  const jetzt = entwurfText(z);
  if (jetzt === gesichert) return;
  gesichert = jetzt;
  bus.melde('speichern');
}

/* ------------------------------------------------------------------ Fenster */

function zeigeFenster(z) {
  const s = uebernahmeSaetze(z);
  ebene = el('div', 'uebn-ebene');
  const kasten = el('div', 'uebn-kasten'), inhalt = el('div', 'uebn-inhalt'), teile = el('div', 'uebn-teile');
  kasten.setAttribute('role', 'dialog');
  kasten.setAttribute('aria-modal', 'true');
  kasten.setAttribute('aria-label', text('uebernahme.titel'));
  for (const [teil, symbol] of [['bleibt', 'ok'], ['entfaellt', 'abriss'], ['dazu', 'bauen']]) {
    if (!s[teil].length) continue;
    const spalte = el('section', 'uebn-teil'), kopf = el('h3', 'uebn-teil-titel');
    kopf.append(symbolBild(symbol, 16), el('span', '', text('uebernahme.teil-' + teil)));
    spalte.appendChild(kopf);
    for (const satz of s[teil]) spalte.appendChild(el('p', 'uebn-satz', satz));
    teile.appendChild(spalte);
  }
  inhalt.append(el('h2', 'uebn-titel', text('uebernahme.titel')), el('p', 'uebn-text', text('uebernahme.neu')), teile);
  const los = knopf('knopf-haupt uebn-los', text('uebernahme.los'), 'bauen', schliesseFenster);
  const fuss = el('div', 'uebn-fuss');
  fuss.append(el('p', 'uebn-klein', text('uebernahme.gesichert')), los);
  kasten.append(inhalt, fuss);
  ebene.appendChild(kasten);
  ebene.addEventListener('pointerdown', e => e.stopPropagation());
  (document.querySelector('#ui .hud') || document.getElementById('ui')).appendChild(ebene);
  setTimeout(() => los.focus?.({ preventScroll: true }), 0);
}

function schliesseFenster() { ebene?.remove(); ebene = null; }

/* ------------------------------------------------------------------ Menü: die Sicherung als Text */

/** Abschnitt fürs Menü. Bleibt unsichtbar, wenn es keine Sicherung gibt. kopiere(feld, text) und teile(text, dateiname) kommen
    von dort. Der Text wird gleich gelesen: Das iPhone kopiert nur, wenn er beim Tippen schon da ist. */
export function sicherungAbschnitt({ kopiere, teile }) {
  const teil = el('section', 'abschnitt');
  teil.hidden = true;
  (async () => {
    const neueste = (await sicherungen()).find(s => s.schluessel.startsWith('sicherung-v'));
    const inhalt = neueste && await sicherungAlsText(neueste.schluessel);
    if (!inhalt) return;
    const d = neueste.zeit, zwei = n => String(n).padStart(2, '0');
    const feld = el('textarea', 'spielstand-text'), reihe = el('div', 'knopf-reihe');
    feld.readOnly = true; feld.hidden = true; feld.rows = 3;
    reihe.append(
      knopf('', text('spielstand.kopieren'), 'auftraege', () => kopiere(feld, inhalt)),
      knopf('', text('spielstand.teilen'), 'lager', () => teile(inhalt, text('uebernahme.dateiname', { datum: d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()) })))
    );
    teil.append(el('h3', 'abschnitt-titel', text('uebernahme.sicherung')),
      el('p', 'abschnitt-text', text('uebernahme.sicherung-text', { datum: d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(), stufe: neueste.forum ?? '?' })), reihe, feld);
    teil.hidden = false;
  })().catch(fehler => console.error(fehler));
  return teil;
}
