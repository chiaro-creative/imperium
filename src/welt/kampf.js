/* Kampfmodell: reine Rechnung ohne Spielzustand. Läuft in Node und im Browser.
   Zufall kommt als Funktion herein (rnd() → 0 … 1), damit der Aufrufer den Generator des Spielstands benutzt
   und gleiche Eingaben gleiche Kämpfe ergeben.

   Ablauf eines Kampfes (KONZEPT 6.4, vereinfacht):
   1. Jede Seite bekommt eine Tagesform (± WELT.kampf.glueck). So bleibt ein knapper Kampf offen,
      ein klar überlegener aber fast sicher.
   2. Bis zu WELT.kampf.runden Runden: Jede Seite verliert hieb × Stärke des Gegners (± rundenStreuung).
      Fällt eine Seite unter abbruchUnter ihrer Anfangsstärke, ist der Kampf früher vorbei.
   3. Gewonnen hat, wem anteilig mehr bleibt.
   Der Verlauf hat 4–6 Schritte { eigene, gegner, ereignis } zum Abspielen in der Oberfläche. */

import { WELT, MERKMALE, FORMATIONEN } from '../daten/welt.js';
import { EINHEITEN } from '../daten/einheiten.js';

const begrenze = (w, [a, b]) => Math.max(a, Math.min(b, w));
const eins = w => Math.round(w * 10) / 10;

/** Summe der Zu- und Abschläge einer Tabelle { merkmal: bonus } gegen die Merkmale eines Volks. */
export function bonusGegen(tabelle, merkmale) {
  let s = 0;
  if (!tabelle) return 0;
  for (const m of merkmale || []) s += tabelle[m] || 0;
  return s;
}

/** Zu- oder Abschlag einer Formation gegen ein Volk (ohne Deckel). Unbekannte Formation zählt wie 'linie'. */
export function formationsBonus(formation, merkmale, soldatenZahl) {
  const f = FORMATIONEN[formation] || FORMATIONEN.linie;
  let b = bonusGegen(f.gegen, merkmale);
  if (formation === 'zange' && soldatenZahl < WELT.feldzug.zangeMindestSoldaten) b += WELT.feldzug.zangeZuWenig;
  return b;
}

/** Zahl der Soldaten in trupps { einheit: anzahl } (Unbekanntes und Unsinn zählen nicht). */
export function soldatenIn(trupps) {
  let n = 0;
  for (const id in trupps || {}) if (EINHEITEN[id] && trupps[id] > 0) n += Math.floor(trupps[id]);
  return n;
}

/** Angriffswert einer Armee.
    → { grund (Summe der Angriffswerte), wert (mit Formation, Merkmalen und Proviant), bonus (mittlerer Zuschlag), soldaten }
    optionen: { merkmale = [], formation = 'linie', proviant = 1 (Faktor) } */
export function armeeWert(trupps, { merkmale = [], formation = 'linie', proviant = 1 } = {}) {
  const soldaten = soldatenIn(trupps);
  const fb = formationsBonus(formation, merkmale, soldaten);
  let grund = 0, wert = 0;
  for (const id in trupps || {}) {
    const def = EINHEITEN[id], n = Math.floor(trupps[id]);
    if (!def || !(n > 0)) continue;
    const roh = n * (def.angriff || 0);
    grund += roh;
    wert += roh * (1 + begrenze(fb + bonusGegen(def.gegen, merkmale), WELT.feldzug.bonusSpanne));
  }
  wert *= proviant;
  return { grund: eins(grund), wert: eins(wert), bonus: grund > 0 ? Math.round((wert / grund / proviant - 1) * 100) / 100 : 0, soldaten };
}

/** Verteidigungswert einer Siedlung aus Stärke und Merkmalen (Mauern, Berge …). */
export function siedlungsWert(staerke, merkmale) {
  let f = 1;
  for (const m of merkmale || []) f *= MERKMALE[m]?.verteidigung || 1;
  return staerke * f;
}

/* Ereignis-Codes für die Runden – je nach Lage. Texte in welt/texte-welt.js (TEXTE_WELT.ereignis). */
function rundenCodes({ art, merkmale = [], formation = 'linie', tuerme = 0, ring = false }) {
  const c = [];
  const hat = m => merkmale.includes(m);
  if (art === 'ueberfall') {
    if (tuerme > 0) c.push('turm-schiesst');
    c.push(ring ? 'mauer-haelt' : 'durchbruch');
    return c;
  }
  if (hat('bogen')) c.push(formation === 'schildkroete' ? 'schildkroete-haelt' : 'pfeilhagel');
  if (hat('mauern')) c.push(formation === 'keil' ? 'tor-durchbrochen' : 'mauer-haelt');
  if (hat('berge')) c.push('bergpfad');
  if (hat('wald')) c.push('hinterhalt');
  if (hat('reiter')) c.push('reiterangriff');
  if (hat('elefanten')) c.push(formation === 'aufgeloest' ? 'elefanten-ausgewichen' : 'elefanten');
  if (hat('streitwagen')) c.push(formation === 'aufgeloest' ? 'streitwagen-ausgewichen' : 'streitwagen');
  if (hat('phalanx')) c.push(formation === 'zange' ? 'flanke' : 'speerwall');
  if (hat('viele')) c.push('uebermacht');
  if (formation === 'zange' && !c.includes('flanke')) c.push('flanke');
  return c;
}

/** Ein Kampf.
    eingabe: { eigene, gegner (Stärken, Zahlen > 0), rnd (Funktion), art: 'feldzug' | 'ueberfall',
               merkmale (des Gegners), formation, tuerme (Überfall: Zahl der Türme), ring (Überfall: Ring geschlossen) }
    → { sieg, eigeneStart, gegnerStart, eigeneRest, gegnerRest, eigeneAnteil, gegnerAnteil (Rest ÷ Start),
        verhaeltnis (eigeneStart ÷ gegnerStart), verlauf: [ { eigene, gegner, ereignis } ] }
    „eigene“ ist immer die Seite des Spielers (beim Überfall der Verteidiger). */
export function kaempfe(eingabe) {
  const K = WELT.kampf, rnd = eingabe.rnd;
  const streu = s => 1 + (rnd() * 2 - 1) * s;
  const e0 = Math.max(0.1, (eingabe.eigene || 0) * streu(K.glueck));
  const g0 = Math.max(0.1, (eingabe.gegner || 0) * streu(K.glueck));
  let e = e0, g = g0;
  const ueberfall = eingabe.art === 'ueberfall';
  const verlauf = [{ eigene: eins(e), gegner: eins(g), ereignis: ueberfall ? 'angreifer-kommen' : 'aufmarsch' }];
  const codes = rundenCodes(eingabe);
  for (let r = 0; r < K.runden; r++) {
    const verlustE = g * K.hieb * streu(K.rundenStreuung);
    const verlustG = e * K.hieb * streu(K.rundenStreuung);
    e = Math.max(0, e - verlustE);
    g = Math.max(0, g - verlustG);
    verlauf.push({ eigene: eins(e), gegner: eins(g), ereignis: codes[r] || 'nahkampf' });
    if (r >= 1 && (e < e0 * K.abbruchUnter || g < g0 * K.abbruchUnter)) break;
  }
  const eigeneAnteil = e / e0, gegnerAnteil = g / g0;
  const sieg = eigeneAnteil >= gegnerAnteil;
  verlauf.push({
    eigene: eins(e), gegner: eins(g),
    ereignis: ueberfall ? (sieg ? 'angreifer-fliehen' : 'pluenderung') : (sieg ? 'gegner-flieht' : 'rueckzug')
  });
  return {
    sieg, eigeneStart: eins(e0), gegnerStart: eins(g0), eigeneRest: eins(e), gegnerRest: eins(g),
    eigeneAnteil: Math.round(eigeneAnteil * 1000) / 1000, gegnerAnteil: Math.round(gegnerAnteil * 1000) / 1000,
    verhaeltnis: Math.round((e0 / g0) * 1000) / 1000, verlauf
  };
}
