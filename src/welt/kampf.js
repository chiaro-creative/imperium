/* Kampfmodell: reine Rechnung ohne Spielzustand. Läuft in Node und im Browser.
   Zufall kommt als Funktion herein (rnd() → 0 … 1), damit der Aufrufer den Generator des Spielstands benutzt
   und gleiche Eingaben gleiche Kämpfe ergeben.

   Ablauf eines Kampfes (KONZEPT 6.4, vereinfacht):
   1. Jede Seite bekommt eine Tagesform (± WELT.kampf.glueck). So bleibt ein knapper Kampf offen,
      ein klar überlegener aber fast sicher.
   2. Bis zu WELT.kampf.runden Runden: Jede Seite verliert hieb × Stärke des Gegners (± rundenStreuung).
      Fällt eine Seite unter abbruchUnter ihrer Anfangsstärke, ist der Kampf früher vorbei.
   3. Gewonnen hat, wem anteilig mehr bleibt.
   Der Verlauf hat 4–6 Schritte { eigene, gegner, ereignis } zum Abspielen in der Oberfläche.

   Seit KONZEPT 13.4 greift die eigene Armee in bis zu drei Gruppen an (gruppenWerte, neuesGefecht mit `gruppen`):
   Vorhut und Hauptheer kämpfen von Anfang an, jede an ihrer Seite (n, o, s, w) mit ihrer Formation; die Reserve
   wartet. Die Rechnung bleibt dieselbe – eine eigene Stärke gegen eine gegnerische –, nur wird die eigene Stärke aus
   den Gruppen zusammengesetzt und die Verluste werden auf die Gruppen verteilt:
   - Verschiedene Seiten (zwei Fronten): die Verteidiger teilen sich nach der Stärke der Gruppen auf, beide Gruppen
     +5 % (WELT.gruppen.zweiFronten), mehr, wenn die Wachen dafür falsch stehen (WELT.gruppen.lagen). Hat eine der beiden weniger als 5 Mann, gibt es keine zwei Fronten: Sie wird
     aufgerieben (−25 %), die andere kämpft ohne Zuschlag.
   - Gleiche Seite: Verluste treffen zuerst die Vorhut, erst was sie nicht mehr tragen kann, das Hauptheer.
   - Seite: Die Verteidigung der Seite (× 0,8 / 1 / 1,2) teilt den Angriff der Gruppe (schwache Seite = × 1,25).
   Ohne Vorhut, mit Reserve in gleicher Formation an derselben Seite und Seitenfaktor 1 ergibt das genau den
   Kampf von früher. Docs: doku/militaer.md */

import { WELT, MERKMALE, FORMATIONEN } from '../daten/welt.js';
import { EINHEITEN, leuteJe } from '../daten/einheiten.js';
import { stadtRunde, stadtRueckzug, haeuserZu } from './stadtgefecht.js';

/** Die drei Gruppen eines Angriffs und die vier Seiten einer Siedlung. */
export const GRUPPEN = ['vorhut', 'haupt', 'reserve'];
export const SEITEN = ['n', 'o', 's', 'w'];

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

/** Zahl der Einwohner in trupps (Einheiten × leute, Rammbock 4, Katapult 3). Für Proviant und „unter 5 Mann“. */
export function leuteIn(trupps) {
  let n = 0;
  for (const id in trupps || {}) if (EINHEITEN[id] && trupps[id] > 0) n += Math.floor(trupps[id]) * leuteJe(id);
  return n;
}

/** Wie viel vom Mauer-Vorteil des Gegners die Rammböcke einer Gruppe aufheben (0 … 1): Jeder Rammbock öffnet das Tor
    für EINHEITEN.rammbock.mauerBrecher (20) Mann seiner Gruppe; die Mannschaft der Rammböcke selbst zählt nicht mit. */
export function mauerAufgehoben(trupps) {
  let brecher = 0, leute = 0;
  for (const id in trupps || {}) {
    const def = EINHEITEN[id], n = Math.floor(trupps[id]);
    if (!def || !(n > 0)) continue;
    if (def.mauerBrecher) brecher += n * def.mauerBrecher;
    else leute += n * leuteJe(id);
  }
  if (!brecher) return 0;
  return leute > 0 ? Math.min(1, brecher / leute) : 1;
}

/** Angriffswert einer Armee (oder einer Gruppe).
    → { grund (Summe der Angriffswerte), wert (mit Formation, Merkmalen, Proviant, Rammböcken, Seite, Front),
        bonus (mittlerer Zuschlag), soldaten (Einheiten), leute (Einwohner), mauerAuf (0 … 1, siehe mauerAufgehoben) }
    optionen: { merkmale = [], formation = 'linie', proviant = 1 (Faktor), seite = 1 (Verteidigungsfaktor der Seite,
                teilt den Wert), front = 1 (Faktor aus zwei Fronten), zangeSoldaten (Zahl für die Zangen-Regel, sonst
                die eigenen),
                erfahrung = { einheit: Faktor } (Veteranen, dorf/veteranen.js; fehlt = 1) } */
export function armeeWert(trupps, { merkmale = [], formation = 'linie', proviant = 1, seite = 1, front = 1, zangeSoldaten, erfahrung = null } = {}) {
  const soldaten = soldatenIn(trupps);
  const fb = formationsBonus(formation, merkmale, zangeSoldaten ?? soldaten);
  let grund = 0, wert = 0;
  for (const id in trupps || {}) {
    const def = EINHEITEN[id], n = Math.floor(trupps[id]);
    if (!def || !(n > 0)) continue;
    const roh = n * (def.angriff || 0) * erfahrungsFaktor(erfahrung, id);
    grund += roh;
    wert += roh * (1 + begrenze(fb + bonusGegen(def.gegen, merkmale), WELT.feldzug.bonusSpanne));
  }
  const mauerAuf = (merkmale || []).includes('mauern') ? mauerAufgehoben(trupps) : 0;
  if (mauerAuf > 0) wert *= 1 + ((MERKMALE.mauern.verteidigung || 1) - 1) * mauerAuf;
  wert *= proviant;
  if (seite !== 1 && seite > 0) wert /= seite;
  if (front !== 1) wert *= front;
  return { grund: eins(grund), wert: eins(wert), bonus: grund > 0 ? Math.round((wert / grund / proviant - 1) * 100) / 100 : 0, soldaten,
    leute: leuteIn(trupps), mauerAuf: Math.round(mauerAuf * 100) / 100 };
}

/** Stärke-Faktor der Veteranen für eine Einheit (KONZEPT 14.5): erfahrung[einheit], sonst 1. */
export function erfahrungsFaktor(erfahrung, id) {
  const f = erfahrung ? erfahrung[id] : null;
  return typeof f === 'number' && f > 0 && Number.isFinite(f) ? f : 1;
}

/** Die Werte der Gruppen eines Angriffs (reine Rechnung, auch für die Vorschau).
    plan = { gruppen: { vorhut?, haupt, reserve? } mit je { trupps, formation, seite }, merkmale, proviant (Faktor),
             seiten: { n, o, s, w } (Verteidigungsfaktor je Seite; fehlt oder null je Seite = 1),
             erfahrung: { einheit: Faktor } (Veteranen, für alle Gruppen gleich; fehlt = 1),
             lage: Aufstellung der Wachen (welt/stadt.js lageVon), null = der Spieler kennt sie nicht }
    → { gruppen: { name: { wert, grund, soldaten, leute, formation, seite, seitenFaktor, front: 'zwei' | 'aufgerieben' | null,
                           bonus, mauerAuf, trupps } }, zweiFronten (bool), eigene (Vorhut + Hauptheer), reserve, gesamt }
    Ohne Vorhut und mit der Reserve in gleicher Formation an gleicher Seite wird wie früher die ganze Armee auf einmal
    gerechnet und nach Angriffswerten geteilt (gleiche Zahlen wie vor den Gruppen). */
export function gruppenWerte({ gruppen = {}, merkmale = [], proviant = 1, seiten = null, erfahrung = null, lage = null } = {}) {
  const G = WELT.gruppen;
  const faktor = s => { const f = seiten ? seiten[s] : null; return typeof f === 'number' && f > 0 ? f : 1; };
  const aus = { gruppen: {}, zweiFronten: false, eigene: 0, reserve: 0, gesamt: 0 };
  const da = n => gruppen[n] && soldatenIn(gruppen[n].trupps) > 0;
  const v = da('vorhut') ? gruppen.vorhut : null, h = da('haupt') ? gruppen.haupt : null, r = da('reserve') ? gruppen.reserve : null;
  /* zwei Fronten? */
  const front = { vorhut: 1, haupt: 1 }, frontArt = { vorhut: null, haupt: null };
  if (v && h && v.seite !== h.seite) {
    const kleinV = leuteIn(v.trupps) < G.frontMindestLeute, kleinH = leuteIn(h.trupps) < G.frontMindestLeute;
    if (!kleinV && !kleinH) {
      aus.zweiFronten = true;
      front.vorhut = front.haupt = 1 + G.zweiFronten; frontArt.vorhut = frontArt.haupt = 'zwei';
    } else {
      if (kleinV) { front.vorhut = 1 + G.aufgerieben; frontArt.vorhut = 'aufgerieben'; }
      if (kleinH) { front.haupt = 1 + G.aufgerieben; frontArt.haupt = 'aufgerieben'; }
    }
  }
  const eintrag = (name, g, a) => {
    aus.gruppen[name] = { wert: a.wert, grund: a.grund, soldaten: a.soldaten, leute: a.leute, formation: FORMATIONEN[g.formation] ? g.formation : 'linie',
      seite: SEITEN.includes(g.seite) ? g.seite : null, seitenFaktor: faktor(g.seite), front: frontArt[name] ?? null, bonus: a.bonus,
      mauerAuf: a.mauerAuf, trupps: sauber(g.trupps) };
  };
  if (!v && h && (!r || (r.formation === h.formation && r.seite === h.seite))) {
    /* wie früher: alles auf einmal, die Reserve ist der Anteil ihrer Angriffswerte */
    const alle = r ? summe(h.trupps, r.trupps) : sauber(h.trupps);
    const ganz = armeeWert(alle, { erfahrung, merkmale, formation: h.formation, proviant, seite: faktor(h.seite) });
    const anteil = r && ganz.grund > 0 ? armeeWert(r.trupps, { erfahrung }).grund / ganz.grund : 0;
    eintrag('haupt', h, { ...armeeWert(h.trupps, { erfahrung, merkmale, formation: h.formation, proviant, seite: faktor(h.seite), zangeSoldaten: ganz.soldaten }), wert: ganz.wert * (1 - anteil) });
    if (r) eintrag('reserve', r, { ...armeeWert(r.trupps, { erfahrung, merkmale, formation: r.formation, proviant, seite: faktor(r.seite), zangeSoldaten: ganz.soldaten }), wert: ganz.wert * anteil });
  } else {
    if (v) eintrag('vorhut', v, armeeWert(v.trupps, { erfahrung, merkmale, formation: v.formation, proviant, seite: faktor(v.seite), front: front.vorhut }));
    if (h) eintrag('haupt', h, armeeWert(h.trupps, { erfahrung, merkmale, formation: h.formation, proviant, seite: faktor(h.seite), front: front.haupt }));
    if (r) eintrag('reserve', r, armeeWert(r.trupps, { erfahrung, merkmale, formation: r.formation, proviant, seite: faktor(r.seite) }));
  }
  passeAnLage(aus, G.lagen[lage]);
  for (const n in aus.gruppen) {
    if (n === 'reserve') aus.reserve += aus.gruppen[n].wert; else aus.eigene += aus.gruppen[n].wert;
  }
  aus.gesamt = aus.eigene + aus.reserve;
  return aus;
}

/* Passt der Plan zur Aufstellung der Wachen? (WELT.gruppen.lagen) Jede Gruppe bekommt lageFaktor (steckt schon im wert),
   aus.lagePlan sagt, welcher Zuschlag gilt: 'front' | 'ruecken' | null. */
function passeAnLage(aus, L) {
  const { vorhut: v, haupt: h, reserve: r } = aus.gruppen;
  aus.lagePlan = null;
  if (L) {
    if (L.front > 0 && aus.zweiFronten && v.seitenFaktor >= 1 && h.seitenFaktor >= 1) aus.lagePlan = 'front';
    else if (L.ruecken > 0 && r && h && r.seite !== h.seite && (!v || r.seite !== v.seite)) aus.lagePlan = 'ruecken';
  }
  for (const n in aus.gruppen) {
    const g = aus.gruppen[n];
    let f = 1;
    if (L) {
      f = L.grund * (g.seitenFaktor < 1 ? L.schwach : 1) * (aus.lagePlan === 'ruecken' ? 1 + L.ruecken : 1);
      if (aus.zweiFronten && n !== 'reserve') f *= (aus.lagePlan === 'front' ? 1 + L.front : 1) / (1 + WELT.gruppen.zweiFronten);
    }
    g.lageFaktor = f;
    if (f !== 1) g.wert = eins(g.wert * f);
  }
}

function sauber(trupps) {
  const t = {};
  for (const id in trupps || {}) { const n = Math.floor(trupps[id]); if (EINHEITEN[id] && n > 0) t[id] = n; }
  return t;
}

function summe(a, b) {
  const t = sauber(a);
  for (const id in sauber(b)) t[id] = (t[id] || 0) + Math.floor(b[id]);
  return t;
}

/** Verteidigungswert einer Siedlung aus Stärke und Merkmalen (Mauern, Berge …). */
export function siedlungsWert(staerke, merkmale) {
  let f = 1;
  for (const m of merkmale || []) f *= MERKMALE[m]?.verteidigung || 1;
  return staerke * f;
}

/* Ereignis-Codes für die Runden – je nach Lage. Texte in welt/texte-welt.js (TEXTE_WELT.ereignis). */
export function rundenCodes({ art, merkmale = [], formation = 'linie', tuerme = 0, ring = false, mauerStuecke = -1, zweiFronten = false, rammbock = false, katapult = false }) {
  const c = [];
  const hat = m => merkmale.includes(m);
  if (art === 'ueberfall') {
    if (tuerme > 0) c.push('turm-schiesst');
    c.push(ring ? 'mauer-haelt' : mauerStuecke === 0 ? 'ohne-mauer' : 'durchbruch');
    return c;
  }
  if (zweiFronten) c.push('zwei-fronten');
  if (hat('bogen')) c.push(formation === 'schildkroete' ? 'schildkroete-haelt' : 'pfeilhagel');
  if (hat('mauern')) c.push(rammbock ? 'rammbock-tor' : formation === 'keil' ? 'tor-durchbrochen' : 'mauer-haelt');
  if (katapult && (hat('mauern') || hat('berge'))) c.push('katapult-turm');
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

/** Beginnt ein Gefecht. eingabe wie kaempfe, dazu reserve (Stärke, die wartet; 0 = keine) – oder statt eigene und
    reserve die Gruppen: gruppen = { vorhut?, haupt?, reserve? } mit je { wert (Stärke), seite?, formation?, … }
    (alles außer wert wird nur mitgeführt, z. B. aus gruppenWerte). zweiFronten, rammbock, katapult: für die Ereignisse.
    Im Gefecht G steht je Gruppe G.gruppen[name] = { e (jetzt), e0 (Start; Reserve: ab ihrer Ankunft, vorher 0),
    wartet (Stärke der wartenden Reserve), stand: 'kaempft' | 'aufgerieben' | 'wartet' | 'unterwegs' | 'da', …mitgeführt }.
    Mit gruppen trägt jeder Schritt im Verlauf zusätzlich gruppen { name: Stärke }. */
export function neuesGefecht(eingabe) {
  const K = WELT.kampf, rnd = eingabe.rnd;
  const streu = s => 1 + (rnd() * 2 - 1) * s;
  const form = streu(K.glueck);                                  // Tagesform der eigenen Seite, gilt auch für die Reserve
  const mitGruppen = !!eingabe.gruppen;
  const ein = mitGruppen ? eingabe.gruppen : { haupt: { wert: eingabe.eigene || 0 }, reserve: { wert: eingabe.reserve || 0 } };
  const gruppen = {};
  let summeVorn = 0;
  for (const name of GRUPPEN) {
    const g = ein[name];
    if (!g) continue;
    const wert = Math.max(0, (g.wert || 0) * form);
    if (name === 'reserve') { if (wert > 0) gruppen.reserve = { ...g, e: 0, e0: 0, wartet: wert, stand: 'wartet' }; continue; }
    if (wert <= 0 && !(name === 'haupt' && !ein.vorhut)) continue;
    gruppen[name] = { ...g, e: wert, e0: wert, stand: 'kaempft' };
    summeVorn += wert;
  }
  if (!gruppen.haupt && !gruppen.vorhut) gruppen.haupt = { e: 0, e0: 0, stand: 'kaempft' };
  const e0 = Math.max(0.1, summeVorn);
  if (summeVorn < e0) { const g = gruppen.haupt || gruppen.vorhut; g.e = g.e0 = g.e + e0 - summeVorn; }
  const g0 = Math.max(0.1, (eingabe.gegner || 0) * streu(K.glueck));
  const ueberfall = eingabe.art === 'ueberfall';
  const reserve = gruppen.reserve ? gruppen.reserve.wartet : 0;
  const G = {
    streu, ueberfall, codes: rundenCodes(eingabe), mitGruppen, gruppen,
    runde: 0, rundenMax: K.runden, e: e0, g: g0, e0, g0, vor: { e: e0, g: g0 },
    reserve, reserveStand: reserve > 0 ? 'wartet' : 'keine', reservePlus: 0, reserveRunde: null, reserveSelbst: false,
    eigeneBricht: false, vorhutAufgerieben: false,
    endeFaellig: false, fertig: false, rueckzug: false, sieg: null,
    verlauf: [{ eigene: eins(e0), gegner: eins(g0), ereignis: ueberfall ? 'angreifer-kommen' : 'aufmarsch' }]
  };
  if (mitGruppen) G.verlauf[0].gruppen = gruppenStand(G);
  return G;
}

/* Stand der Gruppen für einen Schritt im Verlauf: { name: Stärke } (die wartende Reserve mit ihrer wartenden Stärke). */
function gruppenStand(G) {
  const aus = {};
  for (const name in G.gruppen) {
    const g = G.gruppen[name];
    aus[name] = eins(name === 'reserve' && g.stand !== 'da' ? g.wartet : g.e);
  }
  return aus;
}

/* Verteilt die Verluste einer Runde auf die kämpfenden Gruppen. Fronten = Seiten; jede Front trägt nach ihrer Stärke;
   in einer Front fängt die Vorhut zuerst ab, der Rest geht nach Stärke an die anderen. */
function verteile(G, verlust) {
  const aktiv = [];
  for (const name of GRUPPEN) {
    const g = G.gruppen[name];
    if (g && g.e > 0 && (name !== 'reserve' || g.stand === 'da')) aktiv.push(name);
  }
  let summe = 0;
  for (const n of aktiv) summe += G.gruppen[n].e;
  if (summe <= 0) return;
  if (verlust >= summe) { for (const n of aktiv) G.gruppen[n].e = 0; return; }
  const fronten = new Map();
  for (const n of aktiv) {
    const s = G.gruppen[n].seite || '-';
    if (!fronten.has(s)) fronten.set(s, []);
    fronten.get(s).push(n);
  }
  for (const namen of fronten.values()) {
    let fe = 0;
    for (const n of namen) fe += G.gruppen[n].e;
    let anteil = verlust * fe / summe;
    if (namen.includes('vorhut') && namen.length > 1) {
      const v = G.gruppen.vorhut, weg = Math.min(v.e, anteil);
      v.e -= weg; anteil -= weg;
    }
    let rest = 0;
    for (const n of namen) if (!(n === 'vorhut' && namen.length > 1)) rest += G.gruppen[n].e;
    if (rest <= 0 || anteil <= 0) continue;
    for (const n of namen) {
      if (n === 'vorhut' && namen.length > 1) continue;
      const g = G.gruppen[n];
      g.e = Math.max(0, g.e - anteil * g.e / rest);
    }
  }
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
  if (G.stadt) return stadtRunde(G);                             // Kampf auf dem Raster (KONZEPT 15.3)
  const K = WELT.kampf, F = WELT.feldzug;
  if (G.reserveStand === 'wartet' && (G.eigeneBricht || (!G.endeFaellig && G.runde === Math.min(F.reserveSelbstNach, G.rundenMax - 1)))) {
    G.reserveStand = 'unterwegs'; G.reserveSelbst = true;        // niemand hat sie gerufen: sie kommt von selbst
    if (G.gruppen.reserve) G.gruppen.reserve.stand = 'unterwegs';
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
    const rg = G.gruppen.reserve;
    if (rg) { rg.e = rg.e0 = G.reservePlus; rg.stand = 'da'; rg.runde = G.runde; }
    ereignis = 'reserve-greift-an';
  }
  if (G.miliz && G.miliz.stand === 'unterwegs') {                // Überfall: „Alle an die Mauer“
    G.e += G.miliz.wert; G.e0 += G.miliz.wert;
    G.miliz.stand = 'da'; G.miliz.runde = G.runde;
    ereignis = ereignis || 'miliz-kommt';
  }
  const r = G.runde;
  G.vor = { e: G.e, g: G.g, gruppen: Object.fromEntries(Object.entries(G.gruppen).map(([n, g]) => [n, g.e])) };
  const verlustE = G.g * K.hieb * G.streu(K.rundenStreuung);
  const verlustG = G.e * K.hieb * G.streu(K.rundenStreuung);
  verteile(G, Math.min(verlustE, G.e));
  G.e = Math.max(0, G.e - verlustE);
  G.g = Math.max(0, G.g - verlustG);
  G.runde++;
  const v = G.gruppen.vorhut;
  if (v && v.stand === 'kaempft' && G.gruppen.haupt && v.e < v.e0 * K.abbruchUnter) {
    v.stand = 'aufgerieben';
    if (!G.vorhutAufgerieben) { G.vorhutAufgerieben = true; ereignis = ereignis || 'vorhut-aufgerieben'; }
  }
  const schritt = { eigene: eins(G.e), gegner: eins(G.g), ereignis: ereignis || G.codes[r] || 'nahkampf' };
  if (G.mitGruppen) schritt.gruppen = gruppenStand(G);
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
  if (G.gruppen.reserve) G.gruppen.reserve.stand = 'unterwegs';
  return true;
}

/** Rückzug (einmal, beendet den Kampf). anteil = wie weit die laufende Runde gespielt ist (1 = ganz). */
export function zieheZurueck(G, anteil = 1) {
  if (G.fertig) return false;
  if (G.stadt) { stadtRueckzug(G); return true; }
  const a = Math.max(0, Math.min(1, anteil));
  if (G.runde > 0 && a < 1) {
    G.e = G.vor.e + (G.e - G.vor.e) * a;
    G.g = G.vor.g + (G.g - G.vor.g) * a;
    for (const n in G.gruppen) if (G.vor.gruppen && n in G.vor.gruppen) G.gruppen[n].e = G.vor.gruppen[n] + (G.gruppen[n].e - G.vor.gruppen[n]) * a;
    const letzter = G.verlauf[G.verlauf.length - 1];
    letzter.eigene = eins(G.e); letzter.gegner = eins(G.g);
    if (letzter.gruppen) letzter.gruppen = gruppenStand(G);
  }
  G.rueckzug = true;
  schliesse(G);
  return true;
}

/* ------------------------------------------------------------------ Überfall auf das eigene Dorf (KONZEPT 13.6)
   Zwei Befehle, jeder einmal, nur wer zusieht (ui/kampfschirm.js) bekommt sie:
   - rufeMiliz: „Alle an die Mauer“ – die Einwohner kämpfen ab der nächsten Runde mit (wert = Stärke der Miliz,
     WELT.ueberfall.mauer.jeEinwohner × Leute). Sie zählen wie frische Kämpfer: e und e0 wachsen um wert.
     Geht nicht mehr, wenn der Kampf schon entschieden ist (endeFaellig).
   - inDieHaeuser: Der Kampf endet sofort als verloren, wie ein Rückzug (G.haeuser = true). */

/** Kann „Alle an die Mauer“ noch befohlen werden? */
export function kannMiliz(G) { return !!G && !G.fertig && !G.endeFaellig && !G.miliz; }

/** „Alle an die Mauer“. → true, wenn die Miliz jetzt kommt */
export function rufeMiliz(G, wert, leute = 0) {
  if (!kannMiliz(G) || !(wert > 0)) return false;
  G.miliz = { wert, leute, stand: 'unterwegs', runde: null };
  return true;
}

/** „In die Häuser“ (beendet den Kampf). anteil wie bei zieheZurueck. */
export function inDieHaeuser(G, anteil = 1) {
  if (!G || G.fertig) return false;
  if (G.stadt) { haeuserZu(G); return true; }
  G.haeuser = true;
  return zieheZurueck(G, anteil);
}

/** Ergebnis eines beendeten Gefechts – wie kaempfe, dazu rueckzug, reserve ('keine' | 'wartet' | 'da'),
    reserveRunde (in welcher Runde sie kam), reserveSelbst und gruppen { name: { start, rest, anteil (Rest ÷ Start, 1 wenn
    sie nicht gekämpft hat), stand ('kaempft' | 'aufgerieben' | 'wartet' | 'da') } }. */
export function gefechtErgebnis(G) {
  const eigeneAnteil = G.e / G.e0, gegnerAnteil = G.g / G.g0;
  const gruppen = {};
  for (const n in G.gruppen || {}) {
    const g = G.gruppen[n];
    const gekaempft = g.e0 > 0;
    gruppen[n] = { start: eins(gekaempft ? g.e0 : g.wartet || 0), rest: eins(gekaempft ? g.e : g.wartet || 0),
      anteil: gekaempft ? Math.round(g.e / g.e0 * 1000) / 1000 : 1, stand: g.stand === 'unterwegs' ? 'wartet' : g.stand };
  }
  return {
    sieg: !!G.sieg, eigeneStart: eins(G.e0), gegnerStart: eins(G.g0), eigeneRest: eins(G.e), gegnerRest: eins(G.g),
    eigeneAnteil: Math.round(eigeneAnteil * 1000) / 1000, gegnerAnteil: Math.round(gegnerAnteil * 1000) / 1000,
    verhaeltnis: Math.round((G.e0 / G.g0) * 1000) / 1000, verlauf: G.verlauf,
    rueckzug: G.rueckzug, reserve: G.reserveStand === 'unterwegs' ? 'wartet' : G.reserveStand, reserveRunde: G.reserveRunde,
    reserveSelbst: G.reserveSelbst, gruppen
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
