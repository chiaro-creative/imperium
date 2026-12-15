/* Die Welt: 20 KI-Völker, Überfälle auf das Dorf, eigene Feldzüge, Tribut. KONZEPT.md 5 und 6 (vereinfachter Ausschnitt).
   Reine Spiellogik ohne Browser. Zahlen in daten/welt.js und daten/voelker.js, Texte in welt/texte-welt.js.

   Zustand z.welt (nur JSON):
     saat               eigener Zufallsstand (gleicher Generator wie kern/zufall.js, eigener Strom – so ändert die Welt
                        nicht den Zufall der Einwohner, und gleiche Spielstände laufen gleich weiter)
     tag                zuletzt verarbeiteter Spieltag (die meiste Arbeit geschieht einmal je Tag)
     voelker { id: { staerke, haltung: 'feindlich' | 'neutral' | 'tribut', loyalitaet (0–100 oder null),
                     herr (null oder ID des KI-Volks, das es unterworfen hat), erkundetBis (Takt; Platz für Späher),
                     gewarnt (Rebellion wurde schon angekündigt) } }
     erster { ankunft, stand: 'offen' | 'angekuendigt' | 'vorbei' }   der feste Überfall der Etrusker im ersten Winter
     ueberfall          null oder { von, richtung, ankunft (Takt), staerke, erster }
     geeint             null/fehlt oder { takt, tag }: alle 20 Völker waren gleichzeitig tributpflichtig (einmal, KONZEPT 13.9)
     handel             Tagesreste des Handels (gehört welt/handel.js)
     feldzug            null oder { ziel, phase: 'hin' | 'zurueck', start, ankunft, heimkehr, reisetage, weg: 'land' | 'see', trupps { einheit: n },
                        formation, proviant { bedarf, mit, faktor }, leute: [Einwohner], beute { ware: n } | null }
                        leute = die ausgerückten Soldaten. Sie sind so lange aus z.einwohner herausgenommen (zählen also
                        weder für Sicherheit noch Verteidigung noch soldaten(z)) und kommen bei der Heimkehr zurück.
     ruheBis            vor diesem Takt kein neuer Überfall
     schaeden           Zahl der beschädigten Gebäude (zum billigen Herunterzählen)
     berichte           die letzten Berichte, neueste zuerst (höchstens WELT.berichteHoechstens)
     naechsterBericht   laufende Nummer

   Am Gebäude: g.schaden = Takte, bis es repariert ist (0 oder fehlt = heil). Beschädigte Betriebe und Felder arbeiten
   nicht (dorf/produktion.js, Grund 'beschaedigt'). */

import { WELT, FORMATIONEN } from '../daten/welt.js';
import { VOELKER, VOLK_IDS, SPIELER, volkDef, nachbarnVon, reisetage, richtungVon } from '../daten/voelker.js';
import { seetage } from '../daten/handel.js';
import { EINHEITEN, EINHEITEN_IDS } from '../daten/einheiten.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { ZEIT } from '../daten/zeit.js';
import { KARTE, KACHEL, WINTER } from '../kern/konstanten.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../kern/zeit.js';
import { zufall, festerZufall } from '../kern/zufall.js';
import { bus } from '../kern/bus.js';
import { geaendert } from '../kern/zustand.js';
import { gebaeudeMitte } from '../kern/raster.js';
import { menge, nimm, gib } from '../dorf/lager.js';
import { soldaten } from '../dorf/militaer.js';
import { kaempfe, armeeWert, siedlungsWert, soldatenIn, reserveAus, neuesGefecht, gefechtRunde, sendeReserve, gefechtErgebnis } from './kampf.js';

const TPT = TAKTE_PRO_TAG;
const TAGE_JAHR = ZEIT.tageProJahreszeit * 4;
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const zwei = w => Math.round(w * 100) / 100;
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const HALTUNGEN = ['feindlich', 'neutral', 'tribut'];

/* ================================================================== Zustand anlegen und nachrüsten */

/* Ankunft des ersten Überfalls: der erste Wintertag (WELT.ueberfall.erster), der mindestens die Vorwarnung entfernt
   liegt. Bei einem neuen Spiel ist das der 1. Wintertag im Jahr 1; ein alter Spielstand, der schon weiter ist,
   bekommt ihn im nächsten Winter. */
function ersteAnkunft(takt) {
  const E = WELT.ueberfall.erster;
  let tag = E.tag;
  while (Math.round((tag + E.uhr) * TPT) - WELT.ueberfall.vorwarnung < takt) tag += TAGE_JAHR;
  return Math.round((tag + E.uhr) * TPT);
}

function neuesVolk(def) {
  return { staerke: def.staerke, haltung: def.haltung || 'neutral', loyalitaet: null, herr: null, erkundetBis: 0, gewarnt: false };
}

/** Frische Welt für den Spielstand z (braucht z.saat und z.zeit.takt). */
export function neueWelt(z) {
  const takt = zahl(z.zeit?.takt) ? z.zeit.takt : 0;
  const voelker = {};
  for (const def of VOELKER) voelker[def.id] = neuesVolk(def);
  return {
    saat: ((zahl(z.saat) ? z.saat : 1) ^ 0x5EED17) | 0,
    tag: Math.floor(takt / TPT),
    voelker,
    erster: { ankunft: ersteAnkunft(takt), stand: 'offen' },
    ueberfall: null,
    feldzug: null,
    ruheBis: 0,
    schaeden: 0,
    berichte: [],
    naechsterBericht: 1
  };
}

/** Bringt z.welt in Ordnung (alter Spielstand ohne Welt, kaputte Felder). Wird von migriere() und notfalls vom Takt
    aufgerufen. Gibt z.welt zurück. */
export function richteWeltEin(z) {
  if (!obj(z.welt)) { z.welt = neueWelt(z); return z.welt; }
  const w = z.welt, frisch = neueWelt(z);
  if (!zahl(w.saat)) w.saat = frisch.saat;
  if (!zahl(w.tag)) w.tag = frisch.tag;
  if (!obj(w.voelker)) w.voelker = {};
  for (const def of VOELKER) {
    let v = w.voelker[def.id];
    if (!obj(v)) v = w.voelker[def.id] = neuesVolk(def);
    if (!zahl(v.staerke) || v.staerke <= 0) v.staerke = def.staerke;
    if (!HALTUNGEN.includes(v.haltung)) v.haltung = def.haltung || 'neutral';
    if (v.haltung === 'tribut') { if (!zahl(v.loyalitaet)) v.loyalitaet = WELT.feldzug.tributLoyalitaet; }
    else v.loyalitaet = null;
    if (v.herr != null && (!volkDef(v.herr) || v.herr === def.id)) v.herr = null;
    if (v.herr === undefined) v.herr = null;
    if (!zahl(v.erkundetBis)) v.erkundetBis = 0;
    v.gewarnt = !!v.gewarnt;
  }
  for (const id in w.voelker) if (!volkDef(id)) delete w.voelker[id];
  if (!obj(w.erster) || !zahl(w.erster.ankunft) || !['offen', 'angekuendigt', 'vorbei'].includes(w.erster.stand)) w.erster = frisch.erster;
  if (!obj(w.ueberfall) || !volkDef(w.ueberfall.von) || !zahl(w.ueberfall.ankunft) || !zahl(w.ueberfall.staerke)) w.ueberfall = null;
  else if (!['norden', 'osten', 'sueden', 'westen'].includes(w.ueberfall.richtung)) w.ueberfall.richtung = richtungVon(w.ueberfall.von);
  if (w.erster.stand === 'angekuendigt' && !w.ueberfall) w.erster.stand = 'vorbei';
  if (obj(w.feldzug)) {
    const f = w.feldzug;
    if (!volkDef(f.ziel) || !['hin', 'gefecht', 'zurueck'].includes(f.phase) || !Array.isArray(f.leute)) w.feldzug = null;
    else {
      f.leute = f.leute.filter(e => obj(e) && zahl(e.id));
      if (!obj(f.trupps)) f.trupps = zaehleLeute(f.leute);
      if (!FORMATIONEN[f.formation]) f.formation = 'linie';
      if (!zahl(f.ankunft)) f.ankunft = z.zeit.takt;
      if (f.phase === 'zurueck' && !zahl(f.heimkehr)) f.heimkehr = z.zeit.takt;
      if (!obj(f.proviant)) f.proviant = { bedarf: 0, mit: 0, faktor: 1 };
      if (f.weg !== 'see') f.weg = 'land';
      f.reserve = reserveAus(f.trupps, soldatenIn(obj(f.reserve) ? f.reserve : {}));
      if (f.phase === 'gefecht' && !zahl(f.kampfSaat)) f.kampfSaat = (w.saat ^ z.zeit.takt) | 0;
    }
  } else w.feldzug = null;
  if (!zahl(w.ruheBis)) w.ruheBis = 0;
  if (!Array.isArray(w.berichte)) w.berichte = [];
  w.berichte = w.berichte.filter(obj).slice(0, WELT.berichteHoechstens);
  if (!zahl(w.naechsterBericht)) w.naechsterBericht = w.berichte.length + 1;
  let n = 0;
  for (const g of z.gebaeude || []) {
    if (g.schaden !== undefined && !(zahl(g.schaden) && g.schaden >= 0)) g.schaden = 0;
    if (g.schaden > 0) n++;
  }
  w.schaeden = n;
  return w;
}

function welt(z) { return obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z); }

function rnd(w) { return zufall(w); }        // zufall() liest und schreibt .saat – hier die der Welt

/* ================================================================== Gebiet und Nachbarschaft */

/** Eigenes Gebiet: das Dorf und alle Tributpflichtigen. → ['rom', …] */
export function eigenesGebiet(z) {
  const w = welt(z), aus = [SPIELER.id];
  for (const id of VOLK_IDS) if (w.voelker[id].haltung === 'tribut') aus.push(id);
  return aus;
}

/* Alle Völker, die an das eigene Gebiet grenzen (ohne die eigenen). */
function grenzVoelker(z) {
  const w = welt(z), eigen = new Set(eigenesGebiet(z)), aus = new Set();
  for (const id of eigen) for (const n of nachbarnVon(id)) if (!eigen.has(n) && n !== SPIELER.id && w.voelker[n]) aus.add(n);
  return aus;
}

/** Darf der Spieler dieses Volk angreifen? Es ist erreichbar (grenzt an sein Gebiet oder liegt mit Hafen an der
    Küste, siehe erreichbar) und ist nicht tributpflichtig. */
export function istAngreifbar(z, id) {
  const w = welt(z);
  return !!w.voelker[id] && w.voelker[id].haltung !== 'tribut' && erreichbar(z, id).ok;
}

/* ------------------------------------------------------------------ Erreichbarkeit über Land und See (KONZEPT 13.7) */

/** Steht im Dorf ein fertiger Hafen? (Gebäude mit typ 'hafen', nicht mehr im Bau) */
export function hatHafen(z) {
  for (const g of z.gebaeude || []) if (g.typ === 'hafen' && g.status !== 'bau') return true;
  return false;
}

/** Wie kommt man vom Dorf zu diesem Volk? → { ok, weg: 'land' | 'see' | null, tage, grund? }
    Land: das Volk gehört zum eigenen Gebiet oder grenzt daran (Reisetage daten/voelker.js reisetage). See: das Volk
    liegt an der Küste und im Dorf steht ein fertiger Hafen (daten/handel.js seetage). Geht beides, gilt der schnellere
    Weg, bei Gleichstand Land. Gründe: 'unbekannt', 'braucht-hafen' (Küstenvolk ohne Landweg), 'nicht-erreichbar'.
    Bei ok: false steht in tage die Reisezeit über Land (zum Anzeigen). */
export function erreichbar(z, volkId) {
  const def = volkDef(volkId);
  if (!def) return { ok: false, weg: null, tage: 0, grund: 'unbekannt' };
  const land = eigenesGebiet(z).includes(volkId) || grenzVoelker(z).has(volkId) ? reisetage(volkId) : null;
  const see = def.kueste && hatHafen(z) ? seetage(volkId) : null;
  if (land != null && (see == null || land <= see)) return { ok: true, weg: 'land', tage: land };
  if (see != null) return { ok: true, weg: 'see', tage: see };
  return { ok: false, weg: null, tage: reisetage(volkId), grund: def.kueste ? 'braucht-hafen' : 'nicht-erreichbar' };
}

/** Zahlen alle 20 Völker gleichzeitig Tribut? (KONZEPT 13.9) */
export function alleTributpflichtig(z) {
  const w = welt(z);
  return VOLK_IDS.every(id => w.voelker[id].haltung === 'tribut');
}

/* Einmal im Spiel: alle 20 tributpflichtig → z.welt.geeint = { takt, tag } und Ereignis 'welt-geeint'. */
function pruefeGeeint(z, w) {
  if (w.geeint || !alleTributpflichtig(z)) return;
  w.geeint = { takt: z.zeit.takt, tag: Math.floor(z.zeit.takt / TPT) };
  bus.melde('welt-geeint', { geeint: { ...w.geeint } });
}

/* Untertanen eines KI-Volks */
function untertanen(w, herr) { return VOLK_IDS.filter(id => w.voelker[id].herr === herr); }

function reichStaerke(w, id) {
  let s = w.voelker[id].staerke;
  for (const u of untertanen(w, id)) s += w.voelker[u].staerke * WELT.ki.reichAnteil;
  return s;
}

/* Verteidigungswert einer Siedlung samt Hilfe ihres Herrn. */
function gegnerWert(w, id) {
  const v = w.voelker[id], def = volkDef(id);
  let wert = siedlungsWert(v.staerke, def.merkmale);
  if (v.herr && w.voelker[v.herr]) wert += w.voelker[v.herr].staerke * WELT.feldzug.herrHilfe;
  return wert;
}

/* Ohne Späher nur eine Spanne. Ab 20 auf Fünfer gerundet. */
function spanne(wert, genau) {
  if (genau) { const r = Math.round(wert); return [r, r]; }
  let von = wert * WELT.feldzug.spanneVon, bis = wert * WELT.feldzug.spanneBis;
  if (wert >= 20) { von = Math.floor(von / 5) * 5; bis = Math.ceil(bis / 5) * 5; }
  else { von = Math.floor(von); bis = Math.ceil(bis); }
  return [Math.max(1, von), Math.max(1, bis)];
}

/* ================================================================== Verteidigung des Dorfes */

const inBetrieb = g => g.status === 'aktiv' || g.status === 'ausbau';
const RICHTUNG = { norden: [0, -1], sueden: [0, 1], osten: [1, 0], westen: [-1, 0] };

/* Mauerring: Flutfüllung vom Forum aus über alle Kacheln ohne fertiges Mauerstück (Palisade, Steinmauer, Tor,
   Wachturm). Erreicht sie den Kartenrand, ist der Ring offen. Gemerkt bis sich z.rev ändert. */
const ringMerker = new WeakMap();

function ringInfo(z) {
  const m = ringMerker.get(z);
  if (m && m.rev === z.rev && m.quelle === z.gebaeude) return m.info;
  const N = KARTE, mauer = new Uint8Array(N * N);
  let forum = null, stuecke = 0, stein = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def) continue;
    if (g.typ === 'forum') forum = g;
    if (!def.mauer || !inBetrieb(g)) continue;
    stuecke++;
    if (g.typ === 'steinmauer') stein++;
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
      const x = g.x + dx, y = g.y + dy;
      if (x >= 0 && y >= 0 && x < N && y < N) mauer[y * N + x] = 1;
    }
  }
  let geschlossen = false, innen = null;
  if (forum && stuecke >= 4) {
    const start = forum.y * N + forum.x;
    const besucht = new Uint8Array(N * N), stapel = [start];
    besucht[start] = 1;
    geschlossen = true;
    while (stapel.length) {
      const i = stapel.pop(), x = i % N, y = (i - x) / N;
      if (x === 0 || y === 0 || x === N - 1 || y === N - 1) { geschlossen = false; break; }
      for (const j of [i - 1, i + 1, i - N, i + N]) {
        if (!besucht[j] && !mauer[j]) { besucht[j] = 1; stapel.push(j); }
      }
    }
    if (geschlossen) innen = besucht;
  }
  const info = { geschlossen, innen, stuecke, stein, forum };
  ringMerker.set(z, { rev: z.rev, quelle: z.gebaeude, info });
  return info;
}

function liegtInnen(ring, g) {
  if (!ring.geschlossen) return false;
  const m = gebaeudeMitte(g);
  const x = Math.floor(m.x / KACHEL), y = Math.floor(m.y / KACHEL);
  return x >= 0 && y >= 0 && x < KARTE && y < KARTE && ring.innen[y * KARTE + x] === 1;
}

function einwohnerZahl(z) { let n = 0; for (const e of z.einwohner) if (!e.fort) n++; return n; }

/* Verteidigungswert und seine Teile. */
function verteidigung(z) {
  const V = WELT.verteidigung;
  const s = soldaten(z);
  let soldatenWert = 0, soldatenZahl = 0;
  for (const id in s) { soldatenZahl += s[id]; soldatenWert += s[id] * (EINHEITEN[id]?.verteidigung || 0); }
  let tuerme = 0, turmWert = 0, graeben = 0;
  for (const g of z.gebaeude) {
    if (!inBetrieb(g)) continue;
    if (g.typ === 'wachturm') { tuerme++; turmWert += stufenWert(GEBAEUDE.wachturm, g.stufe, 'turm', 1); }   // Stufe 2 zählt 1,5
    if (g.typ === 'graben') graeben++;
  }
  const ring = ringInfo(z);
  const steinRing = ring.geschlossen && ring.stein * 2 >= ring.stuecke;
  const faktor = ring.geschlossen ? (steinRing ? V.steinRingFaktor : V.ringFaktor) : 1;
  const miliz = V.milizGrund + V.milizJeEinwohner * einwohnerZahl(z);
  const mauerWert = ring.geschlossen ? (steinRing ? V.steinRingGrund : V.ringGrund) : Math.min(V.mauerOffenHoechstens, ring.stuecke * V.mauerOffen);
  const bauten = turmWert * V.turm + mauerWert + Math.min(V.grabenHoechstens, graeben * V.graben);
  const wert = miliz + soldatenWert * faktor + bauten;
  return {
    wert: zwei(wert), miliz: zwei(miliz), soldatenWert: zwei(soldatenWert * faktor), bauten: zwei(bauten),
    soldaten: s, soldatenZahl, tuerme, graeben, ring
  };
}

/* Wie weit liegt ein Gebäude „außen“ in Angriffsrichtung? (Kacheln, größer = mehr ausgesetzt) */
function aussenWert(z, g, richtung, ring, schutz) {
  const V = WELT.verteidigung, d = RICHTUNG[richtung] || RICHTUNG.norden;
  const m = gebaeudeMitte(g), f = ring.forum ? gebaeudeMitte(ring.forum) : { x: KARTE * KACHEL / 2, y: KARTE * KACHEL / 2 };
  let wert = ((m.x - f.x) * d[0] + (m.y - f.y) * d[1]) / KACHEL;
  for (const s of schutz) {
    if ((s.x - m.x) ** 2 + (s.y - m.y) ** 2 <= (s.r * KACHEL) ** 2) wert -= s.wert;
  }
  return wert;
}

/* Welche Gebäude trifft ein verlorener Überfall? Erst die außen liegenden und ungeschützten (in Angriffsrichtung,
   außerhalb des Mauerrings, fern von Türmen und Kaserne). Was innerhalb des Rings liegt – und das Forum – trifft es
   nur bei klarer Niederlage, und dann zuletzt. Ohne Ring zählt die dem Angreifer abgewandte Hälfte als innen.
   Mauern, Gräben, Deko und Baustellen werden nicht beschädigt. */
export function getroffeneGebaeude(z, richtung, verhaeltnis) {
  const U = WELT.ueberfall, V = WELT.verteidigung;
  if (verhaeltnis >= 1) return [];
  const anzahl = Math.max(1, Math.min(U.getroffenHoechstens, Math.round(U.getroffenGrund + U.getroffenJeUnterlegen * (1 - verhaeltnis))));
  const klar = verhaeltnis < U.klarUnter;
  const ring = ringInfo(z);
  const schutz = [];
  for (const g of z.gebaeude) {
    if (!inBetrieb(g)) continue;
    const m = gebaeudeMitte(g);
    if (g.typ === 'wachturm') schutz.push({ x: m.x, y: m.y, r: V.turmSchutz * stufenWert(GEBAEUDE.wachturm, g.stufe, 'turm', 1), wert: V.turmSchutzWert });
    if (g.typ === 'kaserne') schutz.push({ x: m.x, y: m.y, r: V.kaserneSchutz, wert: V.kaserneSchutzWert });
  }
  const aussen = [], innen = [];
  let forum = null;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || def.mauer || def.deko || g.typ === 'graben' || g.status === 'bau' || g.schaden > 0) continue;
    if (g.typ === 'forum') { forum = g; continue; }
    const wert = aussenWert(z, g, richtung, ring, schutz);
    const drin = ring.geschlossen ? liegtInnen(ring, g) : wert < 0;
    (drin ? innen : aussen).push({ g, wert });
  }
  const ordne = (a, b) => b.wert - a.wert || a.g.id - b.g.id;
  aussen.sort(ordne); innen.sort(ordne);
  let liste = aussen;
  if (klar) { liste = liste.concat(innen); if (forum) liste.push({ g: forum, wert: -Infinity }); }
  return liste.slice(0, anzahl).map(t => t.g);
}

/* ================================================================== Soldaten aus- und heimschicken */

function zaehleLeute(leute) {
  const t = {};
  for (const e of leute) if (e.einheit) t[e.einheit] = (t[e.einheit] || 0) + 1;
  return t;
}

/* Nimmt anzahl Soldaten der Einheit aus dem Dorf (die zuletzt Gekommenen zuerst). */
function holeSoldaten(z, einheit, anzahl) {
  const aus = [];
  for (let i = z.einwohner.length - 1; i >= 0 && aus.length < anzahl; i--) {
    const e = z.einwohner[i];
    if (e.rolle === 'soldat' && e.einheit === einheit && !e.fort) { aus.push(e); z.einwohner.splice(i, 1); }
  }
  return aus;
}

/* Soldaten fallen bei der Verteidigung (die zuletzt Gekommenen zuerst). → { einheit: n } */
function verliereSoldaten(z, anzahl) {
  const tote = {};
  for (let i = z.einwohner.length - 1; i >= 0 && anzahl > 0; i--) {
    const e = z.einwohner[i];
    if (e.rolle !== 'soldat' || e.fort) continue;
    tote[e.einheit] = (tote[e.einheit] || 0) + 1;
    z.einwohner.splice(i, 1);
    anzahl--;
  }
  return tote;
}

/* Heimkehrer kommen am Kartenrand in Richtung des Ziels an und laufen ins Dorf (Wohnung und Posten verteilt dorf/einwohner.js). */
function setzeHeim(z, leute, richtung) {
  const d = RICHTUNG[richtung] || RICHTUNG.norden, mitte = KARTE / 2;
  const kx = Math.round(mitte + d[0] * (mitte - 2)), ky = Math.round(mitte + d[1] * (mitte - 2));
  let i = 0;
  for (const e of leute) {
    const versatz = (i++ % 5) - 2;
    e.x = (kx + (d[0] === 0 ? versatz : 0)) * KACHEL + KACHEL / 2;
    e.y = (ky + (d[1] === 0 ? versatz : 0)) * KACHEL + KACHEL / 2;
    e.pfad = null; e.pi = 0; e.ziel = null; e.drin = null;
    e.sichtbar = true; e.aktion = 'steht'; e.traegt = null;
    e.heim = null; e.arbeit = null; e.rolle = 'soldat';
    e.bis = z.zeit.takt;
    z.einwohner.push(e);
  }
}

/* ================================================================== Berichte */

function neuerBericht(w, bericht) {
  bericht.id = w.naechsterBericht++;
  w.berichte.unshift(bericht);
  if (w.berichte.length > WELT.berichteHoechstens) w.berichte.length = WELT.berichteHoechstens;
  return bericht;
}

/* ================================================================== Takt */

/** Ein Takt der Welt (in kern/spiel.js nach taktMilitaer). Je Takt nur ein paar Vergleiche; Ankündigung, Kampf,
    Heimkehr bei Erreichen ihres Takts; Reparaturen alle 10 Takte; alles Übrige einmal je Spieltag. */
export function taktWelt(z) {
  const w = welt(z), takt = z.zeit.takt;
  if (w.schaeden > 0 && takt % 10 === 0) repariere(z, w, 10);
  if (w.erster.stand === 'offen' && takt >= w.erster.ankunft - WELT.ueberfall.vorwarnung) kuendigeErstenAn(z, w);
  if (w.ueberfall && takt >= w.ueberfall.ankunft) loeseUeberfall(z, w);
  const f = w.feldzug;
  if (f) {
    if (f.phase === 'hin' && takt >= f.ankunft) kommeAn(z, w);
    else if (f.phase === 'zurueck' && takt >= f.heimkehr) heimkehr(z, w);
  }
  const tag = Math.floor(takt / TPT);
  if (tag !== w.tag) { w.tag = tag; taeglich(z, w, tag); }
}

function repariere(z, w, schritt) {
  let rest = 0, fertig = false;
  for (const g of z.gebaeude) {
    if (!(g.schaden > 0)) continue;
    g.schaden = Math.max(0, g.schaden - schritt);
    if (g.schaden > 0) rest++;
    else { fertig = true; bus.melde('gebaeude-repariert', { gebaeude: g }); }
  }
  w.schaeden = rest;
  if (fertig) geaendert(z);
}

/* ------------------------------------------------------------------ Überfälle */

function kuendigeErstenAn(z, w) {
  const E = WELT.ueberfall.erster, v = w.voelker[E.von];
  if (!v || v.haltung === 'tribut' || w.ueberfall) { w.erster.stand = 'vorbei'; return; }
  w.erster.stand = 'angekuendigt';
  w.ueberfall = { von: E.von, richtung: richtungVon(E.von), ankunft: w.erster.ankunft, staerke: E.staerke, erster: true };
  bus.melde('ueberfall-angekuendigt', ueberfallInfo(z));
}

function reichtum(z) {
  let s = 0;
  for (const ware in z.lager) s += z.lager[ware] || 0;
  return s;
}

function planeUeberfall(z, w, tag) {
  const U = WELT.ueberfall;
  if (w.ueberfall || w.erster.stand !== 'vorbei' || tag < U.abTag || z.zeit.takt < w.ruheBis) return;
  if (reichtum(z) < U.reichAb) return;
  const vert = verteidigung(z).wert;
  const winter = zeitInfo(z).jahreszeit === WINTER;
  for (const id of grenzVoelker(z)) {
    const v = w.voelker[id];
    if (v.haltung !== 'feindlich') continue;
    const angriff = v.staerke * U.anteil;
    if (angriff <= vert * U.mutFaktor) continue;
    if (rnd(w) >= U.chance * (winter ? U.winterFaktor : 1)) continue;
    const staerke = zwei(angriff * (1 + (rnd(w) * 2 - 1) * U.streuung));
    w.ueberfall = { von: id, richtung: richtungVon(id), ankunft: z.zeit.takt + U.vorwarnung, staerke, erster: false };
    bus.melde('ueberfall-angekuendigt', ueberfallInfo(z));
    return;
  }
}

function aendereSicherheit(z, um) {
  const s = z.zufriedenheit;
  if (obj(s) && zahl(s.sicherheit)) s.sicherheit = Math.max(0, Math.min(100, s.sicherheit + um));
}

function loeseUeberfall(z, w) {
  const U = WELT.ueberfall, u = w.ueberfall, takt = z.zeit.takt;
  w.ueberfall = null;
  w.ruheBis = takt + U.ruheTage * TPT;
  if (u.erster) w.erster.stand = 'vorbei';
  const v = verteidigung(z), volk = w.voelker[u.von];
  const k = kaempfe({ eigene: v.wert, gegner: u.staerke, rnd: () => rnd(w), art: 'ueberfall', tuerme: v.tuerme, ring: v.ring.geschlossen });
  const toteAnteil = (1 - k.eigeneAnteil) * (k.sieg ? 0.3 : 0.5);
  const verluste = verliereSoldaten(z, Math.round(v.soldatenZahl * toteAnteil));
  const bericht = {
    art: 'ueberfall', takt, volk: u.von, richtung: u.richtung, sieg: k.sieg, verlauf: k.verlauf, verluste,
    verteidigung: v.wert, angriff: u.staerke, beute: null, gepluendert: {}, beschaedigt: [], ernteVerloren: []
  };
  if (k.sieg) {
    const beute = { bretter: Math.round(u.staerke * U.beuteBretter), muenzen: Math.round(u.staerke * U.beuteMuenzen) };
    bericht.beute = {};
    for (const ware in beute) { const n = gib(z, ware, beute[ware]); if (n > 0) bericht.beute[ware] = n; }
    if (volk) volk.staerke = zwei(volk.staerke * U.angreiferSchwaechung);
    aendereSicherheit(z, U.sicherheitSieg);
  } else {
    const getroffen = getroffeneGebaeude(z, u.richtung, k.verhaeltnis);
    let lagerGetroffen = false;
    for (const g of getroffen) {
      g.schaden = U.schadenTakte;
      bericht.beschaedigt.push(g.id);
      if (g.typ === 'lager' || g.typ === 'forum') lagerGetroffen = true;
      if (g.feld && g.feld.gesaet) {
        g.feld = { gesaet: false, wuchs: 0, rest: 0 };
        bericht.ernteVerloren.push(g.id);
        bus.melde('ernte-verloren', { gebaeude: g, anlass: 'ueberfall' });
      }
    }
    w.schaeden = z.gebaeude.filter(g => g.schaden > 0).length;
    if (getroffen.length) geaendert(z);
    /* Plündern: höchstens 25 %, eine Grundmenge je Ware bleibt (mehr mit jedem heilen Lager) */
    const anteil = Math.min(U.pluenderHoechstens,
      U.pluenderGrund + (lagerGetroffen ? U.pluenderLager : 0) + (k.verhaeltnis < U.klarUnter ? U.pluenderKlar : 0));
    let lager = 0;
    for (const g of z.gebaeude) if (g.typ === 'lager' && g.status !== 'bau' && !(g.schaden > 0)) lager++;
    const schutz = U.schutzGrund + U.schutzJeLager * lager;
    for (const ware of Object.keys(z.lager)) {
      const n = Math.floor(Math.max(0, menge(z, ware) - schutz) * anteil);
      if (n > 0 && nimm(z, { [ware]: n })) bericht.gepluendert[ware] = n;
    }
    bericht.pluenderAnteil = anteil;
    bericht.geschuetzt = schutz;
    aendereSicherheit(z, U.sicherheitNiederlage);
  }
  neuerBericht(w, bericht);
  bus.melde('ueberfall-vorbei', { bericht });
}

/* ------------------------------------------------------------------ Feldzug */

function proviantFuer(z, soldatenZahl, tage) {
  const F = WELT.feldzug;
  const winter = zeitInfo(z).jahreszeit === WINTER;
  const bedarf = Math.ceil(soldatenZahl * tage * F.brotJeSoldatUndTag * (winter ? F.winterFaktor : 1));
  const vorhanden = menge(z, 'brot');
  const mit = Math.min(bedarf, vorhanden);
  const faktor = bedarf > 0 ? F.proviantMindest + (1 - F.proviantMindest) * (mit / bedarf) : 1;
  return { bedarf, vorhanden, mit, faktor: zwei(faktor), winter };
}

/** Kann der Spieler dieses Volk mit diesen Truppen angreifen? trupps { einheit: anzahl } darf fehlen (dann nur das Ziel prüfen).
    → { ok: true } oder { ok: false, grund } – Gründe: 'unbekannt', 'forum-stufe' (abForum), 'schon-tribut',
    'feldzug-laeuft', 'nicht-angreifbar', 'keine-truppen', 'zu-wenig-soldaten' (fehlt { einheit: n }) */
export function kannAngreifen(z, volkId, trupps) {
  const w = welt(z);
  if (!volkDef(volkId)) return nein('unbekannt');
  if (z.forum.stufe < WELT.feldzug.abForum) return nein('forum-stufe', { abForum: WELT.feldzug.abForum });
  if (w.voelker[volkId].haltung === 'tribut') return nein('schon-tribut');
  if (w.feldzug) return nein('feldzug-laeuft');
  if (!istAngreifbar(z, volkId)) return nein('nicht-angreifbar');
  if (trupps === undefined) return { ok: true };
  if (!obj(trupps)) return nein('keine-truppen');
  for (const id in trupps) {
    if (!EINHEITEN[id] || !(typeof trupps[id] === 'number' && trupps[id] >= 0)) return nein('unbekannt');
  }
  if (soldatenIn(trupps) === 0) return nein('keine-truppen');
  const da = soldaten(z), fehlt = {};
  for (const id in trupps) { const d = Math.floor(trupps[id]) - (da[id] || 0); if (d > 0) fehlt[id] = d; }
  if (Object.keys(fehlt).length) return nein('zu-wenig-soldaten', { fehlt });
  return { ok: true };
}

/** Schickt eine Armee los. { ziel, trupps: { einheit: anzahl }, formation = 'linie' }
    Nimmt den Proviant (Brot, so viel da ist) und die Soldaten aus dem Dorf. → { ok, feldzug: feldzugInfo } */
export function schickeArmee(z, { ziel, trupps, formation = 'linie', reserve = 0 } = {}) {
  if (!FORMATIONEN[formation]) return nein('formation-unbekannt');
  const p = kannAngreifen(z, ziel, trupps);
  if (!p.ok) return p;
  const w = welt(z), takt = z.zeit.takt;
  const sauber = {};
  for (const id in trupps) { const n = Math.floor(trupps[id]); if (n > 0) sauber[id] = n; }
  const { tage, weg } = erreichbar(z, ziel);
  const pr = proviantFuer(z, soldatenIn(sauber), tage);
  if (pr.mit > 0) nimm(z, { brot: pr.mit });
  const leute = [];
  for (const id in sauber) leute.push(...holeSoldaten(z, id, sauber[id]));
  w.feldzug = {
    ziel, phase: 'hin', start: takt, ankunft: takt + Math.round(tage * TPT), heimkehr: null, reisetage: tage, weg,
    trupps: zaehleLeute(leute), formation, proviant: { bedarf: pr.bedarf, mit: pr.mit, faktor: pr.faktor }, leute, beute: null,
    reserve: reserveAus(zaehleLeute(leute), reserve)
  };
  const info = feldzugInfo(z);
  bus.melde('feldzug-gestartet', { feldzug: info });
  return { ok: true, feldzug: info };
}

/* Die Armee steht vor der Siedlung. Wer zusehen will (ui/kampfschirm.js), ruft im Ereignis uebernimm() – dann wartet
   die Logik, bis die Oberfläche beendeGefecht() meldet. Übernimmt niemand (Tests, Probelauf), kämpft die Armee allein. */
function kommeAn(z, w) {
  const f = w.feldzug;
  f.phase = 'gefecht';
  f.kampfSaat = Math.floor(rnd(w) * 2147483647);
  let uebernommen = false;
  bus.melde('feldzug-angekommen', { volk: f.ziel, uebernimm: () => { uebernommen = true; } });
  if (!uebernommen && w.feldzug === f && f.phase === 'gefecht') kaempfeAllein(z);
}

function vorhut(f) {
  const aus = {};
  for (const id in f.trupps) { const n = f.trupps[id] - (f.reserve?.[id] || 0); if (n > 0) aus[id] = n; }
  return aus;
}

/** Beginnt den Kampf vor der Siedlung (nur in der Phase 'gefecht'). → Gefecht G (welt/kampf.js) oder null.
    Dazu G.lage = { volk, name, merkmale, formation, vorhut { einheit: n }, reserve { einheit: n }, eigene, gegner (Stärken) }.
    Der Zufall hängt an der Ankunft (f.kampfSaat): Neu laden würfelt nicht neu. */
export function beginneGefecht(z) {
  const w = welt(z), f = w.feldzug;
  if (!f || f.phase !== 'gefecht') return null;
  const def = volkDef(f.ziel);
  const gesamt = armeeWert(f.trupps, { merkmale: def.merkmale, formation: f.formation, proviant: f.proviant.faktor });
  const reserve = f.reserve || {};
  const anteil = gesamt.grund > 0 ? armeeWert(reserve).grund / gesamt.grund : 0;
  const gegner = gegnerWert(w, f.ziel);
  const G = neuesGefecht({
    eigene: gesamt.wert * (1 - anteil), reserve: gesamt.wert * anteil, gegner, rnd: festerZufall(f.kampfSaat),
    art: 'feldzug', merkmale: def.merkmale, formation: f.formation
  });
  G.lage = { volk: f.ziel, name: def.name, merkmale: [...def.merkmale], formation: f.formation, vorhut: vorhut(f), reserve: { ...reserve },
    eigene: zwei(gesamt.wert), gegner: zwei(gegner) };
  return G;
}

/** Wie die Armee kämpft, wenn niemand zusieht: Sie ruft die Reserve nach der ersten Runde und zieht sich nie zurück. */
export function fuehreAllein(G) {
  for (;;) {
    if (G.runde === WELT.feldzug.reserveAllein) sendeReserve(G);
    if (!gefechtRunde(G)) break;
  }
  return G;
}

function kaempfeAllein(z) { return beendeGefecht(z, fuehreAllein(beginneGefecht(z))); }

/** Schließt den Kampf ab: Verluste, Beute, Haltung des Volks, Bericht, Rückmarsch. Ein noch laufendes Gefecht
    wird ohne weiteren Eingriff zu Ende gerechnet. → Bericht oder null */
export function beendeGefecht(z, G) {
  const w = welt(z), f = w.feldzug;
  if (!f || f.phase !== 'gefecht' || !G) return null;
  while (gefechtRunde(G)) { /* zu Ende */ }
  const F = WELT.feldzug, takt = z.zeit.takt;
  const v = w.voelker[f.ziel], def = volkDef(f.ziel);
  const k = gefechtErgebnis(G);

  /* Verluste: ein Teil der Kampfverluste stirbt, der Rest kommt verwundet heim. Beim Rückzug sterben am wenigsten.
     Eine Reserve, die nicht gekämpft hat, verliert niemanden. */
  const anteil = (1 - k.eigeneAnteil) * (k.rueckzug ? F.verlustRueckzug : k.sieg ? F.verlustSieg : F.verlustNiederlage);
  const dabei = k.reserve === 'da' ? f.trupps : vorhut(f);
  const verluste = {};
  for (const id in dabei) {
    const tote = Math.min(dabei[id], Math.round(dabei[id] * anteil));
    if (tote <= 0) continue;
    verluste[id] = tote;
    let weg = tote;
    for (let i = f.leute.length - 1; i >= 0 && weg > 0; i--) if (f.leute[i].einheit === id) { f.leute.splice(i, 1); weg--; }
  }
  const reserveZahl = soldatenIn(f.reserve || {});
  f.trupps = zaehleLeute(f.leute);
  f.reserve = {};

  const bericht = { art: 'feldzug', takt, volk: f.ziel, sieg: k.sieg, formation: f.formation, verlauf: k.verlauf, verluste,
    eigene: G.lage ? G.lage.eigene : k.eigeneStart, gegner: G.lage ? G.lage.gegner : k.gegnerStart, beute: null, herr: v.herr,
    rueckzug: k.rueckzug, reserve: k.reserve, reserveZahl, reserveSelbst: k.reserveSelbst };
  if (k.sieg) {
    const beute = { muenzen: Math.round(v.staerke * F.beuteMuenzen) };
    for (const ware in def.tribut) beute[ware] = (beute[ware] || 0) + def.tribut[ware] * F.beuteTribut;
    f.beute = beute;
    bericht.beute = { ...beute };
    const alterHerr = v.herr;
    v.haltung = 'tribut'; v.loyalitaet = F.tributLoyalitaet; v.gewarnt = false; v.herr = null;
    v.staerke = zwei(v.staerke * F.gegnerSchwaechungSieg);
    for (const u of untertanen(w, f.ziel)) w.voelker[u].herr = null;            // ein besiegter Herr verliert sein Reich
    if (alterHerr && w.voelker[alterHerr].haltung !== 'tribut') w.voelker[alterHerr].haltung = 'feindlich';
  } else {
    v.staerke = zwei(v.staerke * Math.max(0.5, k.gegnerAnteil + (1 - k.gegnerAnteil) * 0.5));
    v.haltung = 'feindlich';
  }
  const fertig = neuerBericht(w, bericht);
  f.phase = 'zurueck';
  f.heimkehr = takt + f.reisetage * TPT;
  bus.melde('feldzug-kampf', { bericht });
  if (k.sieg) bus.melde('volk-tributpflichtig', { volk: f.ziel });
  w.kaempfe = (zahl(w.kaempfe) ? w.kaempfe : 0) + 1;
  if (k.sieg) pruefeGeeint(z, w);
  if (f.leute.length === 0) heimkehr(z, w);
  return fertig || bericht;
}

function heimkehr(z, w) {
  const f = w.feldzug;
  w.feldzug = null;
  setzeHeim(z, f.leute, richtungVon(f.ziel));
  const beute = {};
  for (const ware in f.beute || {}) { const n = gib(z, ware, f.beute[ware]); if (n > 0) beute[ware] = n; }
  bus.melde('feldzug-heimgekehrt', { volk: f.ziel, heimgekehrt: zaehleLeute(f.leute), beute });
}

/* ------------------------------------------------------------------ einmal je Spieltag */

function taeglich(z, w, tag) {
  const K = WELT.ki;
  /* Wachstum */
  for (const def of VOELKER) {
    const v = w.voelker[def.id];
    v.staerke = zwei(Math.min(def.staerke * K.hoechstFaktor, Math.max(v.staerke, v.staerke * (1 + K.wachstum))));
  }
  /* Neue Jahreszeit: Tribut */
  if (tag > 0 && tag % ZEIT.tageProJahreszeit === 0) tribut(z, w);
  loyalitaet(z, w);
  if (tag >= K.unterwerfungAbTag) { unterwerfung(z, w); bedroheTribut(z, w); }
  pruefeGeeint(z, w);
  if (tag >= K.feindlichAbTag) werdenFeindlich(z, w);
  planeUeberfall(z, w, tag);
}

function tribut(z, w) {
  const liste = [], summe = {}, verfallen = {};
  for (const id of VOLK_IDS) {
    if (w.voelker[id].haltung !== 'tribut') continue;
    const waren = {};
    const t = volkDef(id).tribut;
    for (const ware in t) {
      const n = gib(z, ware, t[ware]);
      if (n > 0) { waren[ware] = n; summe[ware] = (summe[ware] || 0) + n; }
      if (n < t[ware]) verfallen[ware] = (verfallen[ware] || 0) + t[ware] - n;
    }
    liste.push({ volk: id, waren });
  }
  if (!liste.length) return;
  const bericht = neuerBericht(w, { art: 'tribut', takt: z.zeit.takt, volk: liste.length === 1 ? liste[0].volk : null, liste, waren: summe, verfallen });
  bus.melde('tribut-erhalten', { bericht, liste, waren: summe, verfallen });
}

function armeeGesamt(z, w) {
  let s = 0;
  const da = soldaten(z);
  for (const id in da) s += da[id] * (EINHEITEN[id]?.angriff || 0);
  for (const e of w.feldzug?.leute || []) s += EINHEITEN[e.einheit]?.angriff || 0;
  return s;
}

function loyalitaet(z, w) {
  const T = WELT.tribut, armee = armeeGesamt(z, w);
  for (const id of VOLK_IDS) {
    const v = w.voelker[id];
    if (v.haltung !== 'tribut') continue;
    let l = v.loyalitaet + T.loyalitaetJeTag + (armee >= v.staerke * T.starkAb ? T.starkJeTag : 0);
    l = Math.max(0, Math.min(T.hoechstens, zwei(l)));
    v.loyalitaet = l;
    if (l <= 0) {
      v.haltung = 'feindlich'; v.loyalitaet = null; v.gewarnt = false;
      const bericht = neuerBericht(w, { art: 'abfall', takt: z.zeit.takt, volk: id });
      bus.melde('volk-abgefallen', { volk: id, bericht });
    } else if (l < T.warnungUnter && !v.gewarnt) {
      v.gewarnt = true;
      bus.melde('tribut-wackelt', { volk: id, loyalitaet: l });
    } else if (l >= T.warnungUnter + 5) v.gewarnt = false;
  }
}

/* Selten unterwirft ein starkes KI-Volk einen schwächeren Nachbarn. So entstehen mit der Zeit 2–3 große Reiche. */
function unterwerfung(z, w) {
  const K = WELT.ki;
  if (rnd(w) >= K.unterwerfungChance) return;
  const frei = VOLK_IDS.filter(id => w.voelker[id].herr === null && w.voelker[id].haltung !== 'tribut');
  const herren = frei.filter(id => untertanen(w, id).length > 0);
  let kandidaten = herren.length >= K.reicheHoechstens ? herren : frei;
  kandidaten = kandidaten.filter(id => untertanen(w, id).length < K.untertanenHoechstens);
  if (!kandidaten.length) return;
  /* Angreifer: zufällig, Starke häufiger */
  let summe = 0;
  for (const id of kandidaten) summe += reichStaerke(w, id);
  let r = rnd(w) * summe, angreifer = kandidaten[kandidaten.length - 1];
  for (const id of kandidaten) { r -= reichStaerke(w, id); if (r < 0) { angreifer = id; break; } }
  const kraft = reichStaerke(w, angreifer);
  const grenze = new Set();
  for (const id of [angreifer, ...untertanen(w, angreifer)]) for (const n of nachbarnVon(id)) grenze.add(n);
  const geschuetzt = w.tag < K.nachbarnSicherBisTag ? nachbarnVon(SPIELER.id) : [];
  const ziele = [...grenze].filter(id => {
    const v = w.voelker[id];
    return v && id !== angreifer && v.herr === null && v.haltung !== 'tribut' && untertanen(w, id).length === 0
      && kraft >= v.staerke * K.unterwerfungUeberlegen && !geschuetzt.includes(id);
  }).sort();
  if (!ziele.length) return;
  const ziel = ziele[Math.floor(rnd(w) * ziele.length)];
  const v = w.voelker[ziel];
  v.herr = angreifer;
  v.staerke = zwei(v.staerke * K.opferSchwaechung);
  const bericht = neuerBericht(w, { art: 'unterwerfung', takt: z.zeit.takt, volk: ziel, herr: angreifer });
  bus.melde('volk-unterworfen', { volk: ziel, herr: angreifer, bericht });
}

/* Ein KI-Reich greift nach deinen Tributpflichtigen (KONZEPT 5.3). Erst die Vorwarnung (v.droht = { von, tag },
   Ereignis 'tribut-bedroht'), nach WELT.ki.tributDrohTage der Angriff: Mit der Chance Loyalität/100 hält das Volk zu dir
   ('tribut-gehalten'), sonst gehört es zum Reich ('tribut-verloren', Bericht 'unterwerfung' mit warDein). */
function bedroheTribut(z, w) {
  const K = WELT.ki;
  for (const id of VOLK_IDS) {
    const v = w.voelker[id];
    if (!obj(v.droht)) { if (v.droht !== undefined) delete v.droht; continue; }
    const von = v.droht.von, herr = w.voelker[von];
    if (v.haltung !== 'tribut' || !herr || herr.haltung === 'tribut' || herr.herr !== null) { delete v.droht; continue; }
    if (w.tag < v.droht.tag) continue;
    delete v.droht;
    if (rnd(w) * 100 < v.loyalitaet) { bus.melde('tribut-gehalten', { volk: id, von }); continue; }
    v.haltung = 'neutral'; v.loyalitaet = null; v.gewarnt = false; v.herr = von;
    v.staerke = zwei(v.staerke * K.opferSchwaechung);
    const bericht = neuerBericht(w, { art: 'unterwerfung', takt: z.zeit.takt, volk: id, herr: von, warDein: true });
    bus.melde('tribut-verloren', { volk: id, herr: von, bericht });
  }
  const ziele = [];
  for (const herr of VOLK_IDS) {
    const h = w.voelker[herr];
    if (h.herr !== null || h.haltung === 'tribut' || !untertanen(w, herr).length) continue;
    const kraft = reichStaerke(w, herr);
    for (const reichId of [herr, ...untertanen(w, herr)]) for (const n of nachbarnVon(reichId)) {
      const v = w.voelker[n];
      if (v && v.haltung === 'tribut' && !v.droht && kraft >= v.staerke * K.unterwerfungUeberlegen && !ziele.some(x => x[0] === n)) ziele.push([n, herr]);
    }
  }
  if (!ziele.length || rnd(w) >= K.tributDrohChance) return;
  const [id, von] = ziele[Math.floor(rnd(w) * ziele.length)];
  w.voelker[id].droht = { von, tag: w.tag + K.tributDrohTage };
  bus.melde('tribut-bedroht', { volk: id, von, tage: K.tributDrohTage });
}

function werdenFeindlich(z, w) {
  const K = WELT.ki, vert = verteidigung(z).wert;
  for (const id of grenzVoelker(z)) {
    const v = w.voelker[id];
    if (v.haltung !== 'neutral' || v.staerke * WELT.ueberfall.anteil < vert * K.feindlichUeberlegen) continue;
    if (rnd(w) >= K.feindlichChance) continue;
    v.haltung = 'feindlich';
    bus.melde('volk-feindlich', { volk: id });
  }
}

/* ================================================================== Auskunft für die Oberfläche (verändert nichts) */

/** Alle Völker mit dem, was der Spieler sehen darf.
    → { voelker: [ { id, name, region, ort, haltung, herr, loyalitaet, staerkeVon, staerkeBis, bekannt, angreifbar,
                     reisetage, weg ('land' | 'see' | null), erreichbarGrund (null | 'braucht-hafen' | 'nicht-erreichbar'),
                     kueste, richtung, tribut, eigenheit, merkmale } ],
        eigenes: ['rom', …Tributpflichtige], reiche: [ { herr, mitglieder: [ids, Herr zuerst] } ], spieler: { id, name, ort } }
    bekannt = eigenes Gebiet und seine Nachbarn. Im Nebel sind nur id, name, region, ort, herr (Gerüchte) und reisetage
    gefüllt, alles andere null bzw. false. */
export function weltInfo(z) {
  const w = welt(z), eigen = eigenesGebiet(z), takt = z.zeit.takt;
  const voelker = VOELKER.map(def => {
    const v = w.voelker[def.id], er = erreichbar(z, def.id);
    const bekannt = eigen.includes(def.id) || er.ok;
    const basis = { id: def.id, name: def.name, region: def.region, ort: { ...def.ort }, herr: v.herr, bekannt, reisetage: er.tage,
      weg: er.weg, erreichbarGrund: er.ok ? null : er.grund, kueste: !!def.kueste };
    if (!bekannt) {
      return { ...basis, haltung: null, loyalitaet: null, staerkeVon: null, staerkeBis: null, angreifbar: false,
        richtung: null, tribut: null, eigenheit: null, merkmale: null };
    }
    const [von, bis] = spanne(gegnerWert(w, def.id), takt < v.erkundetBis);
    return {
      ...basis, haltung: v.haltung, loyalitaet: v.haltung === 'tribut' ? Math.round(v.loyalitaet) : null,
      staerkeVon: von, staerkeBis: bis, angreifbar: v.haltung !== 'tribut' && er.ok,
      richtung: richtungVon(def.id), tribut: { ...def.tribut }, eigenheit: def.eigenheit, merkmale: [...def.merkmale]
    };
  });
  const reiche = [];
  for (const id of VOLK_IDS) {
    const u = untertanen(w, id);
    if (u.length) reiche.push({ herr: id, mitglieder: [id, ...u] });
  }
  return { voelker, eigenes: eigen, reiche, spieler: { id: SPIELER.id, name: SPIELER.name, ort: { ...SPIELER.ort } } };
}

/** Laufender Überfall oder null.
    → { von, name, richtung, ankunftTakt, restTakte, staerkeVon, staerkeBis, gemeldet } */
export function ueberfallInfo(z) {
  const u = welt(z).ueberfall;
  if (!u) return null;
  const [von, bis] = spanne(u.staerke, false);
  return {
    von: u.von, name: volkDef(u.von).name, richtung: u.richtung, ankunftTakt: u.ankunft,
    restTakte: Math.max(0, u.ankunft - z.zeit.takt), staerkeVon: von, staerkeBis: bis, gemeldet: true
  };
}

/** Verteidigung des Dorfes für Anzeige und Tutorial.
    → { wert, soldaten (Zahl), soldatenWert, bauten, miliz, tuerme, ringGeschlossen, steinRing, einheiten { einheit: n },
        tipps: [codes] }  Tipps: 'keine-wachen', 'wenig-wachen', 'kein-ring', 'kein-turm', 'lager-aussen', 'armee-unterwegs' */
export function verteidigungInfo(z) {
  const w = welt(z), v = verteidigung(z), tipps = [];
  if (v.soldatenZahl === 0) tipps.push('keine-wachen');
  else if (v.soldatenZahl < WELT.verteidigung.wenigWachenUnter) tipps.push('wenig-wachen');
  if (!v.ring.geschlossen) tipps.push('kein-ring');
  if (v.tuerme === 0) tipps.push('kein-turm');
  const richtung = w.ueberfall ? w.ueberfall.richtung : 'norden';
  const lager = z.gebaeude.filter(g => g.typ === 'lager' && g.status !== 'bau');
  if (lager.some(g => v.ring.geschlossen ? !liegtInnen(v.ring, g) : aussenWert(z, g, richtung, v.ring, []) >= 0)) tipps.push('lager-aussen');
  if (w.feldzug) tipps.push('armee-unterwegs');
  return {
    wert: v.wert, soldaten: v.soldatenZahl, soldatenWert: v.soldatenWert, bauten: v.bauten, miliz: v.miliz,
    tuerme: v.tuerme, ringGeschlossen: v.ring.geschlossen, steinRing: v.ring.geschlossen && v.ring.stein * 2 >= v.ring.stuecke,
    einheiten: v.soldaten, tipps
  };
}

/** Laufender Feldzug oder null. → { ziel, name, phase: 'hin' | 'gefecht' | 'zurueck', restTakte, ankunftTakt, heimkehrTakt,
    reisetage, trupps { einheit: n }, reserve { einheit: n }, formation, proviant { bedarf, mit, faktor } }
    'gefecht' = die Armee steht vor der Siedlung und der Spieler sieht zu (restTakte 0). */
export function feldzugInfo(z) {
  const f = welt(z).feldzug;
  if (!f) return null;
  const bis = f.phase === 'hin' ? f.ankunft : f.phase === 'gefecht' ? z.zeit.takt : f.heimkehr;
  return {
    ziel: f.ziel, name: volkDef(f.ziel).name, phase: f.phase, restTakte: Math.max(0, bis - z.zeit.takt),
    ankunftTakt: f.ankunft, heimkehrTakt: f.heimkehr, reisetage: f.reisetage, weg: f.weg === 'see' ? 'see' : 'land', trupps: { ...f.trupps },
    formation: f.formation, proviant: { ...f.proviant }, reserve: { ...(f.reserve || {}) }
  };
}

/** Angriffswert von Truppen ohne Formation und Gegner (Summe der Angriffswerte). */
export function armeeStaerke(z, trupps) { return armeeWert(trupps).grund; }

/** Vorschau eines Angriffs, verändert nichts.
    → { ok, grund?, fehlt?, eigene, gegnerVon, gegnerBis, chance: 'schlecht' | 'offen' | 'gut', bonus,
        proviant { bedarf, vorhanden, faktor, winter }, reisetage, soldaten }
    ok/grund wie kannAngreifen; die Zahlen kommen trotzdem – außer bei unbekanntem Volk und bei Völkern im Nebel
    (dann nur { ok: false, grund: 'nicht-angreifbar', reisetage }). */
export function vorschauAngriff(z, volkId, trupps = {}, formation = 'linie') {
  const w = welt(z), def = volkDef(volkId);
  if (!def) return nein('unbekannt');
  const er = erreichbar(z, volkId);
  if (!er.ok) return nein('nicht-angreifbar', { reisetage: er.tage });   // im Nebel: keine Zahlen
  const p = FORMATIONEN[formation] ? kannAngreifen(z, volkId, trupps) : nein('formation-unbekannt');
  const tage = er.tage, n = soldatenIn(trupps);
  const pr = proviantFuer(z, n, tage);
  const a = armeeWert(trupps, { merkmale: def.merkmale, formation, proviant: pr.faktor });
  const [von, bis] = spanne(gegnerWert(w, volkId), z.zeit.takt < w.voelker[volkId].erkundetBis);
  const F = WELT.feldzug;
  const chance = a.wert >= bis * F.chanceGut ? 'gut' : a.wert < von * F.chanceSchlecht ? 'schlecht' : 'offen';
  const aus = { ok: p.ok, eigene: a.wert, gegnerVon: von, gegnerBis: bis, chance, bonus: a.bonus,
    proviant: { bedarf: pr.bedarf, vorhanden: pr.vorhanden, faktor: pr.faktor, winter: pr.winter }, reisetage: tage, weg: er.weg, soldaten: n };
  if (!p.ok) { aus.grund = p.grund; if (p.fehlt) aus.fehlt = p.fehlt; if (p.abForum) aus.abForum = p.abForum; }
  return aus;
}

/** Die letzten Berichte, neueste zuerst (Kopien).
    Jeder: { id, art: 'ueberfall' | 'feldzug' | 'tribut' | 'unterwerfung' | 'abfall', takt, volk, … }
    ueberfall: sieg, richtung, verlauf, verluste { einheit: n }, beute | null, gepluendert { ware: n }, beschaedigt [Gebäude-IDs],
               ernteVerloren [IDs], verteidigung, angriff, pluenderAnteil?, geschuetzt?
    feldzug:   sieg, formation, verlauf, verluste, beute | null, eigene, gegner, herr
    tribut:    liste [ { volk, waren } ], waren (Summe), verfallen; volk = das Volk, wenn es nur eins ist, sonst null
    unterwerfung: volk, herr (KI-Völker untereinander)
    abfall:    volk */
export function berichte(z) { return JSON.parse(JSON.stringify(welt(z).berichte)); }
