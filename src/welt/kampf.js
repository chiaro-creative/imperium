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

/** Teilt eine Reserve von zahl Soldaten gleichmäßig auf die Einheiten auf (größte Reste zuerst).
    Mindestens ein Soldat kämpft immer sofort. → { einheit: anzahl } */
export function reserveAus(trupps, zahl) {
  const gesamt = soldatenIn(trupps);
  const n = Math.max(0, Math.min(gesamt - 1, Math.floor(zahl || 0)));
  const aus = {};
  if (n <= 0) return aus;
  const reste = [];
  let vergeben = 0;
  for (const id in trupps) {
    const da = Math.max(0, Math.floor(trupps[id] || 0));
    if (!EINHEITEN[id] || !da) continue;
    const genau = da * n / gesamt, ganz = Math.floor(genau);
    if (ganz) aus[id] = ganz;
    vergeben += ganz;
    reste.push({ id, rest: genau - ganz, frei: da - ganz });
  }
  reste.sort((a, b) => b.rest - a.rest || (a.id < b.id ? -1 : 1));
  for (const r of reste) { if (vergeben >= n) break; if (r.frei > 0) { aus[r.id] = (aus[r.id] || 0) + 1; vergeben++; } }
  return aus;
}

/** Vorschlag für die Größe der Reserve (Soldaten). */
export function reserveVorschlag(trupps) {
  const gesamt = soldatenIn(trupps);
  return gesamt < 3 ? 0 : Math.floor(gesamt * WELT.feldzug.reserveAnteil);
}

/* ================================================================== Gefecht: ein Kampf in Runden

   Dieselbe Rechnung wie bisher, aber Runde für Runde – damit die Oberfläche den Angriff zeigen und der Spieler
   zweimal eingreifen kann (KONZEPT 6.4): die Reserve nachschicken und den Rückzug befehlen, jedes nur einmal.

     const G = neuesGefecht({ eigene, reserve, gegner, rnd, … });
     while (gefechtRunde(G)) { … zwischendurch sendeReserve(G) oder zieheZurueck(G) … }
     const ergebnis = gefechtErgebnis(G);

   - eigene = Stärke der Truppen, die sofort kämpfen; reserve = Stärke derer, die am Rand warten.
   - sendeReserve: Die Reserve ist „unterwegs“ und kämpft ab der nächsten Runde mit. Sie trifft auf müde
     Verteidiger: je schon gekämpfter Runde zählt sie mehr (WELT.feldzug.reserveFrisch…). Wer zu lange wartet,
     verliert dafür die Vorhut. Bricht die Vorhut oder beginnt die letzte Runde, bevor die Reserve gerufen ist,
     greift sie von selbst ein (G.reserveSelbst) – spät, und darum meist schlechter als ein guter Befehl.
     Ist der Gegner schon vorher gebrochen, bleibt die Reserve stehen und kommt unversehrt heim.
   - zieheZurueck(G, anteil): bricht sofort ab. anteil 0 … 1 = wie weit die laufende Runde schon gespielt ist
     (die Verluste dieser Runde zählen nur so weit). Der Kampf ist verloren, aber es sterben weniger.
   Ohne Reserve und ohne Eingriff ergibt das genau den alten Kampf (kaempfe unten). */

/** Beginnt ein Gefecht. eingabe wie kaempfe, dazu reserve (Stärke, die wartet; 0 = keine). */
export function neuesGefecht(eingabe) {
  const K = WELT.kampf, rnd = eingabe.rnd;
  const streu = s => 1 + (rnd() * 2 - 1) * s;
  const form = streu(K.glueck);                                  // Tagesform der eigenen Seite, gilt auch für die Reserve
  const e0 = Math.max(0.1, (eingabe.eigene || 0) * form);
  const g0 = Math.max(0.1, (eingabe.gegner || 0) * streu(K.glueck));
  const ueberfall = eingabe.art === 'ueberfall';
  const reserve = Math.max(0, (eingabe.reserve || 0) * form);
  return {
    streu, ueberfall, codes: rundenCodes(eingabe),
    runde: 0, rundenMax: K.runden, e: e0, g: g0, e0, g0, vor: { e: e0, g: g0 },
    reserve, reserveStand: reserve > 0 ? 'wartet' : 'keine', reservePlus: 0, reserveRunde: null, reserveSelbst: false,
    eigeneBricht: false,
    endeFaellig: false, fertig: false, rueckzug: false, sieg: null,
    verlauf: [{ eigene: eins(e0), gegner: eins(g0), ereignis: ueberfall ? 'angreifer-kommen' : 'aufmarsch' }]
  };
}

function schliesse(G) {
  G.fertig = true;
  G.sieg = !G.rueckzug && G.e / G.e0 >= G.g / G.g0;
  G.verlauf.push({
    eigene: eins(G.e), gegner: eins(G.g),
    ereignis: G.ueberfall ? (G.sieg ? 'angreifer-fliehen' : 'pluenderung') : (G.sieg ? 'gegner-flieht' : 'rueckzug')
  });
}

/** Spielt die nächste Runde. → der neue Schritt des Verlaufs { eigene, gegner, ereignis } oder null, wenn der Kampf vorbei ist. */
export function gefechtRunde(G) {
  if (G.fertig) return null;
  const K = WELT.kampf, F = WELT.feldzug;
  if (G.reserveStand === 'wartet' && (G.eigeneBricht || (!G.endeFaellig && G.runde === G.rundenMax - 1))) {
    G.reserveStand = 'unterwegs'; G.reserveSelbst = true;        // niemand hat sie gerufen: sie kommt von selbst
  }
  if (G.endeFaellig) {
    if (G.reserveStand !== 'unterwegs') { schliesse(G); return null; }
    G.endeFaellig = false;                                       // die Reserve kommt gerade noch: eine Runde mehr
  }
  let ereignis = null;
  if (G.reserveStand === 'unterwegs') {
    const frisch = 1 + Math.min(F.reserveFrischHoechstens, G.runde * F.reserveFrischJeRunde);
    G.reservePlus = G.reserve * frisch;
    G.e += G.reservePlus; G.e0 += G.reservePlus;
    G.reserveStand = 'da'; G.reserveRunde = G.runde;
    ereignis = 'reserve-greift-an';
  }
  const r = G.runde;
  G.vor = { e: G.e, g: G.g };
  const verlustE = G.g * K.hieb * G.streu(K.rundenStreuung);
  const verlustG = G.e * K.hieb * G.streu(K.rundenStreuung);
  G.e = Math.max(0, G.e - verlustE);
  G.g = Math.max(0, G.g - verlustG);
  G.runde++;
  const schritt = { eigene: eins(G.e), gegner: eins(G.g), ereignis: ereignis || G.codes[r] || 'nahkampf' };
  G.verlauf.push(schritt);
  const gegnerBricht = r >= 1 && G.g < G.g0 * K.abbruchUnter;
  G.eigeneBricht = r >= 1 && G.e < G.e0 * K.abbruchUnter && !gegnerBricht;
  if (G.eigeneBricht || gegnerBricht || G.runde >= G.rundenMax) G.endeFaellig = true;
  return schritt;
}

/** Ruft die Reserve (einmal). → true, wenn sie jetzt unterwegs ist. */
export function sendeReserve(G) {
  if (G.fertig || G.reserveStand !== 'wartet') return false;
  G.reserveStand = 'unterwegs';
  return true;
}

/** Rückzug (einmal, beendet den Kampf). anteil = wie weit die laufende Runde gespielt ist (1 = ganz). */
export function zieheZurueck(G, anteil = 1) {
  if (G.fertig) return false;
  const a = Math.max(0, Math.min(1, anteil));
  if (G.runde > 0 && a < 1) {
    G.e = G.vor.e + (G.e - G.vor.e) * a;
    G.g = G.vor.g + (G.g - G.vor.g) * a;
    const letzter = G.verlauf[G.verlauf.length - 1];
    letzter.eigene = eins(G.e); letzter.gegner = eins(G.g);
  }
  G.rueckzug = true;
  schliesse(G);
  return true;
}

/** Ergebnis eines beendeten Gefechts – wie kaempfe, dazu rueckzug, reserve ('keine' | 'wartet' | 'da') und
    reserveRunde (in welcher Runde sie kam). */
export function gefechtErgebnis(G) {
  const eigeneAnteil = G.e / G.e0, gegnerAnteil = G.g / G.g0;
  return {
    sieg: !!G.sieg, eigeneStart: eins(G.e0), gegnerStart: eins(G.g0), eigeneRest: eins(G.e), gegnerRest: eins(G.g),
    eigeneAnteil: Math.round(eigeneAnteil * 1000) / 1000, gegnerAnteil: Math.round(gegnerAnteil * 1000) / 1000,
    verhaeltnis: Math.round((G.e0 / G.g0) * 1000) / 1000, verlauf: G.verlauf,
    rueckzug: G.rueckzug, reserve: G.reserveStand === 'unterwegs' ? 'wartet' : G.reserveStand, reserveRunde: G.reserveRunde,
    reserveSelbst: G.reserveSelbst
  };
}

/** Ein Kampf ohne Eingriff, in einem Zug gerechnet.
    eingabe: { eigene, gegner (Stärken, Zahlen > 0), rnd (Funktion), art: 'feldzug' | 'ueberfall',
               merkmale (des Gegners), formation, tuerme (Überfall: Zahl der Türme), ring (Überfall: Ring geschlossen) }
    → { sieg, eigeneStart, gegnerStart, eigeneRest, gegnerRest, eigeneAnteil, gegnerAnteil (Rest ÷ Start),
        verhaeltnis (eigeneStart ÷ gegnerStart), verlauf: [ { eigene, gegner, ereignis } ] }
    „eigene“ ist immer die Seite des Spielers (beim Überfall der Verteidiger). */
export function kaempfe(eingabe) {
  const G = neuesGefecht({ ...eingabe, reserve: 0 });
  while (gefechtRunde(G)) { /* bis zum Ende */ }
  const { rueckzug, reserve, reserveRunde, reserveSelbst, ...ergebnis } = gefechtErgebnis(G);
  return ergebnis;
}
