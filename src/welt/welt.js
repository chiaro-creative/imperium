/* Die Welt: 20 KI-Völker, Überfälle auf das Dorf, eigene Feldzüge, Tribut. KONZEPT.md 5 und 6 (vereinfachter Ausschnitt).
   Reine Spiellogik ohne Browser. Zahlen in daten/welt.js und daten/voelker.js, Texte in welt/texte-welt.js.

   Zustand z.welt (nur JSON):
     saat               eigener Zufallsstand (gleicher Generator wie kern/zufall.js, eigener Strom – so ändert die Welt
                        nicht den Zufall der Einwohner, und gleiche Spielstände laufen gleich weiter)
     tag                zuletzt verarbeiteter Spieltag (die meiste Arbeit geschieht einmal je Tag)
     voelker { id: { staerke, haltung: 'feindlich' | 'neutral' | 'tribut', loyalitaet (0–100 oder null),
                     herr (null oder ID des KI-Volks, das es unterworfen hat), erkundetBis (Takt: bis dahin sieht der
                     Spieler Stärke und Seiten genau – setzt der heimgekehrte Späher),
                     gewarnt (Rebellion wurde schon angekündigt),
                     seiten { n, o, s, w } (Verteidigungsfaktor je Seite: einmal 0,8, einmal 1,2, zweimal 1; die dem Dorf
                     zugewandte Seite ist immer 1; fest je Spielstand aus der Welt-Saat, neu verteilt nach einer
                     Niederlage des Volks), seitenNr (wie oft) } }
     spaeher            [ { volk, start, ankunft, rueckkehr, einwohner } ]  Späher unterwegs (höchstens einer je Volk).
                        Der Einwohner ist so lange aus z.einwohner herausgenommen (fehlt als Arbeiter) und kommt bei
                        der Rückkehr zurück; erst dann gilt das Volk als erkundet.
     erster { ankunft, stand: 'offen' | 'angekuendigt' | 'vorbei' }   der feste Überfall der Etrusker im ersten Winter
     ueberfall          null oder { von, richtung, ankunft (Takt), staerke, erster }
     geeint             null/fehlt oder { takt, tag }: alle 20 Völker waren gleichzeitig tributpflichtig (einmal, KONZEPT 13.9)
     handel             Tagesreste des Handels (gehört welt/handel.js)
     feldzug            null oder { ziel, phase: 'hin' | 'gefecht' | 'zurueck', start, ankunft, heimkehr, reisetage, weg: 'land' | 'see',
                        trupps { einheit: n } (alle), formation (des Hauptheers), reserve { einheit: n },
                        gruppen { vorhut?, haupt?, reserve? : { trupps, formation, seite } }, wissen { erkundet, seiten },
                        proviant { bedarf, mit, faktor }, leute: [Einwohner], beute { ware: n } | null,
                        zurueckAb (Takt, an dem der Rückweg begann; fehlt in alten Ständen) }
                        Ankunft und Heimkehr rechnet welt/winter.js aus (über Land im Winter langsamer, KONZEPT 14.8).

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
import { leuteJe } from '../daten/einheiten.js';
import { zaehleUeberlebt, meldeBefoerderte, erfahrungVon, erfahrungImDorf, erfahrungFuerTrupps, gefalleneAus } from '../dorf/veteranen.js';   // KONZEPT 14.5
import { DIPLOMATIE, RIVALE } from '../daten/diplomatie.js';          // KONZEPT 14.1/14.2
import { taeglichDiplomatie } from './diplomatie.js';
import { taeglichRivale, rivaleFaellt } from './rivale.js';
import { istAbwesend } from '../kern/abwesenheit.js';   // Während du weg warst (KONZEPT 14.7): nichts Schlimmes, Fristen verschieben sich
import { istWinter, ankunftNach, marschAnteil, echteReise } from './winter.js';   // KONZEPT 14.8: Winter-Marsch, Eis
import {
  armeeWert, siedlungsWert, soldatenIn, leuteIn, reserveAus, gefechtRunde, gefechtErgebnis,
  gruppenWerte, rundenCodes, GRUPPEN, SEITEN
} from './kampf.js';
import { neuerUeberfall, neuerSturm, stadtZuEnde } from './stadtgefecht.js';   // KONZEPT 15.3: der Kampf auf dem Raster
import { stadtVon, lageVon, bautenVomDorf } from './stadt.js';

const TPT = TAKTE_PRO_TAG;
const TAGE_JAHR = ZEIT.tageProJahreszeit * 4;
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const zwei = w => Math.round(w * 100) / 100;
const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const HALTUNGEN = ['feindlich', 'neutral', 'tribut'];
/* Nur eigene Schlüssel: 'constructor' oder 'toString' sind keine Einheit und keine Formation (Prüfung 15.12.) */
const istEinheit = id => Object.prototype.hasOwnProperty.call(EINHEITEN, id);
const istFormation = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(FORMATIONEN, id);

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

function neuesVolk(def, saat) {
  return { staerke: def.staerke, haltung: def.haltung || 'neutral', loyalitaet: null, herr: null, erkundetBis: 0, gewarnt: false,
    seiten: neueSeiten(saat, def.id, 0), seitenNr: 0 };
}

/* Verteilt die Seiten einer Siedlung: eine schwache, eine starke, zwei normale. Die Seite, die dem eigenen Dorf
   zugewandt ist, ist immer normal – wer ohne Plan angreift (alte Form, Tutorial), kämpft also genau wie früher;
   die schwache und die starke liegen an den drei anderen. Fester Zufall aus Saat, Volk und Nummer – rührt den
   Zufallsstrom der Welt nicht an. */
function neueSeiten(saat, volkId, nr) {
  let h = (saat | 0) ^ Math.imul(nr + 1, 0x9E3779B1);
  for (let i = 0; i < volkId.length; i++) h = Math.imul(h ^ volkId.charCodeAt(i), 16777619);
  const r = festerZufall(h | 0);
  r(); r();                                                 // die ersten Werte eines frischen Stroms sind ähnlich
  const andere = SEITEN.filter(k => k !== zugewandteSeite(volkId));
  const schwach = andere.splice(Math.floor(r() * andere.length), 1)[0];
  const stark = andere[Math.floor(r() * andere.length)];
  const aus = { n: 1, o: 1, s: 1, w: 1 };
  aus[schwach] = WELT.gruppen.seiteSchwach;
  aus[stark] = WELT.gruppen.seiteStark;
  return aus;
}

function seitenGueltig(s, volkId) {
  if (!obj(s) || s[zugewandteSeite(volkId)] !== 1) return false;
  const werte = SEITEN.map(k => s[k]).sort((a, b) => a - b);
  return werte.join() === [WELT.gruppen.seiteSchwach, 1, 1, WELT.gruppen.seiteStark].join();
}

/** Die Seite einer Siedlung, die dem eigenen Dorf zugewandt ist ('n' | 'o' | 's' | 'w'): Dorthin marschiert eine
    Armee, die nichts anderes vorhat. Liegt das Volk im Norden, ist es seine Südseite. */
export function zugewandteSeite(volkId) {
  return { norden: 's', sueden: 'n', osten: 'w', westen: 'o' }[richtungVon(volkId)] || 's';
}

/** Frische Welt für den Spielstand z (braucht z.saat und z.zeit.takt). */
export function neueWelt(z) {
  const takt = zahl(z.zeit?.takt) ? z.zeit.takt : 0;
  const voelker = {};
  const saat = ((zahl(z.saat) ? z.saat : 1) ^ 0x5EED17) | 0;
  for (const def of VOELKER) voelker[def.id] = neuesVolk(def, saat);
  return {
    saat,
    stadtSaat: saat,                               // daraus sind die fremden Städte gebaut (KONZEPT 15.3), ändert sich nie
    tag: Math.floor(takt / TPT),
    voelker,
    erster: { ankunft: ersteAnkunft(takt), stand: 'offen' },
    ueberfall: null,
    feldzug: null,
    spaeher: [],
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
  if (!zahl(w.stadtSaat)) w.stadtSaat = w.saat | 0;                               // alter Spielstand: ab jetzt fest
  if (!zahl(w.tag)) w.tag = frisch.tag;
  if (!obj(w.voelker)) w.voelker = {};
  for (const def of VOELKER) {
    let v = w.voelker[def.id];
    if (!obj(v)) v = w.voelker[def.id] = neuesVolk(def, w.saat);
    if (!zahl(v.staerke) || v.staerke <= 0) v.staerke = def.staerke;
    if (!HALTUNGEN.includes(v.haltung)) v.haltung = def.haltung || 'neutral';
    if (v.haltung === 'tribut') { if (!zahl(v.loyalitaet)) v.loyalitaet = WELT.feldzug.tributLoyalitaet; }
    else v.loyalitaet = null;
    if (v.herr != null && (!volkDef(v.herr) || v.herr === def.id)) v.herr = null;
    if (v.herr === undefined) v.herr = null;
    if (!zahl(v.erkundetBis)) v.erkundetBis = 0;
    v.gewarnt = !!v.gewarnt;
    if (!zahl(v.seitenNr) || v.seitenNr < 0) v.seitenNr = 0;
    if (!seitenGueltig(v.seiten, def.id)) v.seiten = neueSeiten(w.saat, def.id, v.seitenNr);   // alter Spielstand: jetzt verteilen
  }
  for (const id in w.voelker) if (!volkDef(id)) delete w.voelker[id];
  if (!obj(w.erster) || !zahl(w.erster.ankunft) || !['offen', 'angekuendigt', 'vorbei'].includes(w.erster.stand)) w.erster = frisch.erster;
  if (!obj(w.ueberfall) || !volkDef(w.ueberfall.von) || !zahl(w.ueberfall.ankunft) || !zahl(w.ueberfall.staerke)) w.ueberfall = null;
  else if (!['norden', 'osten', 'sueden', 'westen'].includes(w.ueberfall.richtung)) w.ueberfall.richtung = richtungVon(w.ueberfall.von);
  if (w.ueberfall && w.ueberfall.phase === 'gefecht' && !zahl(w.ueberfall.kampfSaat)) delete w.ueberfall.phase;   // gesehener Überfall
  if (w.arbeitRuhtBis != null && !zahl(w.arbeitRuhtBis)) delete w.arbeitRuhtBis;
  if (w.erster.stand === 'angekuendigt' && !w.ueberfall) w.erster.stand = 'vorbei';
  if (obj(w.feldzug)) {
    const f = w.feldzug;
    if (!volkDef(f.ziel) || !['hin', 'gefecht', 'zurueck'].includes(f.phase) || !Array.isArray(f.leute)) w.feldzug = null;
    else {
      f.leute = f.leute.filter(e => obj(e) && zahl(e.id));
      if (!obj(f.trupps)) f.trupps = zaehleLeute(f.leute);
      if (!istFormation(f.formation)) f.formation = 'linie';
      if (!zahl(f.ankunft)) f.ankunft = z.zeit.takt;
      if (f.phase === 'zurueck' && !zahl(f.heimkehr)) f.heimkehr = z.zeit.takt;
      if (!obj(f.proviant)) f.proviant = { bedarf: 0, mit: 0, faktor: 1 };
      if (f.weg !== 'see') f.weg = 'land';
      f.reserve = reserveAus(f.trupps, soldatenIn(obj(f.reserve) ? f.reserve : {}));
      if (!gruppenPassen(f, f.phase !== 'zurueck')) f.gruppen = alteGruppen(f.trupps, f.reserve, f.formation, zugewandteSeite(f.ziel));
      if (!obj(f.wissen)) f.wissen = { erkundet: false, seiten: { n: null, o: null, s: null, w: null } };
      if (f.phase === 'gefecht' && !zahl(f.kampfSaat)) f.kampfSaat = (w.saat ^ z.zeit.takt) | 0;
    }
  } else w.feldzug = null;
  if (!Array.isArray(w.spaeher)) w.spaeher = [];
  const gesehen = new Set();
  w.spaeher = w.spaeher.filter(s => {
    if (!obj(s) || !obj(s.einwohner) || !zahl(s.einwohner.id)) return false;
    if (!volkDef(s.volk) || gesehen.has(s.volk)) s.volk = null;
    if (!zahl(s.rueckkehr)) s.rueckkehr = z.zeit.takt;
    if (!zahl(s.ankunft) || s.ankunft > s.rueckkehr) s.ankunft = s.rueckkehr;
    if (!zahl(s.start)) s.start = s.ankunft;
    if (s.volk) gesehen.add(s.volk);
    return true;
  });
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
    Weg, bei Gleichstand Land. Gründe: 'unbekannt', 'braucht-hafen' (Küstenvolk ohne Landweg), 'nicht-erreichbar',
    'zugefroren' (nur über See, und es ist Winter: tage = Seetage, KONZEPT 14.8).
    Bei ok: false steht in tage die Reisezeit über Land (zum Anzeigen). tage ist immer die Zeit bei vollem Tempo;
    was der Winter daraus macht, sagt echteReise (welt/winter.js). */
export function erreichbar(z, volkId) {
  const def = volkDef(volkId);
  if (!def) return { ok: false, weg: null, tage: 0, grund: 'unbekannt' };
  const land = eigenesGebiet(z).includes(volkId) || grenzVoelker(z).has(volkId) ? reisetage(volkId) : null;
  const see = def.kueste && hatHafen(z) ? seetage(volkId) : null;
  const zu = see != null && istWinter(z);                                    // im Winter bricht niemand über See auf
  if (land != null && (see == null || zu || land <= see)) return { ok: true, weg: 'land', tage: land };
  if (see != null && !zu) return { ok: true, weg: 'see', tage: see };
  if (zu) return { ok: false, weg: null, tage: see, grund: 'zugefroren' };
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
  let forum = null, stuecke = 0, stein = 0, verstaerkt = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def) continue;
    if (g.typ === 'forum') forum = g;
    if (!def.mauer || !inBetrieb(g)) continue;
    stuecke++;
    if (g.typ === 'steinmauer') { stein++; if ((g.stufe || 1) >= 2) verstaerkt++; }     // Dorf-Ausbau: verstärkte Steinmauer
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
  const info = { geschlossen, innen, stuecke, stein, verstaerkt, forum };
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
  const s = soldaten(z), erf = erfahrungImDorf(z);                  // erf: Veteranen (KONZEPT 14.5), je Einheit der Durchschnitt
  let soldatenWert = 0, soldatenZahl = 0;
  for (const id in s) { soldatenZahl += s[id]; soldatenWert += s[id] * (EINHEITEN[id]?.verteidigung || 0) * (erf[id] || 1); }
  let tuerme = 0, turmWert = 0, graeben = 0, ballisten = 0, fallen = 0;
  for (const g of z.gebaeude) {
    if (!inBetrieb(g)) continue;
    if (g.typ === 'wachturm') { tuerme++; turmWert += stufenWert(GEBAEUDE.wachturm, g.stufe, 'turm', 1); }   // Stufe 2 zählt 1,5
    if (g.typ === 'balliste') { tuerme++; ballisten++; turmWert += GEBAEUDE.balliste.turm || 1; }         // Dorf-Ausbau: wie zwei Türme
    if (g.typ === 'graben') graeben++;
    if (g.typ === 'fallen') fallen++;
  }
  const ring = ringInfo(z);
  const steinRing = ring.geschlossen && ring.stein * 2 >= ring.stuecke;
  const verstaerkt = steinRing && ring.verstaerkt * 2 >= ring.stuecke;     // Dorf-Ausbau: Ring überwiegend verstärkt
  const faktor = ring.geschlossen ? (verstaerkt ? V.verstaerktRingFaktor : steinRing ? V.steinRingFaktor : V.ringFaktor) : 1;
  const miliz = V.milizGrund + V.milizJeEinwohner * einwohnerZahl(z);
  const mauerWert = ring.geschlossen ? (verstaerkt ? V.verstaerktRingGrund : steinRing ? V.steinRingGrund : V.ringGrund) : Math.min(V.mauerOffenHoechstens, ring.stuecke * V.mauerOffen);
  const bauten = turmWert * V.turm + mauerWert + Math.min(V.grabenHoechstens, graeben * V.graben) + Math.min(V.fallenHoechstens, fallen * V.falle);
  const wert = miliz + soldatenWert * faktor + bauten;
  return {
    wert: zwei(wert), miliz: zwei(miliz), soldatenWert: zwei(soldatenWert * faktor), bauten: zwei(bauten),
    soldaten: s, soldatenZahl, tuerme, graeben, ring, ballisten, fallen, verstaerkt
  };
}

/* Wie weit liegt ein Gebäude „außen“ in Angriffsrichtung? (Kacheln, größer = mehr ausgesetzt) */
function aussenWert(g, richtung, ring) {
  const d = RICHTUNG[richtung] || RICHTUNG.norden;
  const m = gebaeudeMitte(g), f = ring.forum ? gebaeudeMitte(ring.forum) : { x: KARTE * KACHEL / 2, y: KARTE * KACHEL / 2 };
  return ((m.x - f.x) * d[0] + (m.y - f.y) * d[1]) / KACHEL;
}

/* ================================================================== Soldaten aus- und heimschicken */

/* Einheiten in einer Liste von Soldaten: { einheit: n } – Einwohner ÷ leute (Rammbock 4, Katapult 3), abgerundet. */
function zaehleLeute(leute) {
  const t = {};
  for (const e of leute) if (e.einheit) t[e.einheit] = (t[e.einheit] || 0) + 1;
  for (const id in t) { const n = Math.floor(t[id] / leuteJe(id)); if (n > 0) t[id] = n; else delete t[id]; }
  return t;
}

/* Nimmt anzahl Einheiten (anzahl × leute Einwohner) aus dem Dorf (die zuletzt Gekommenen zuerst). */
function holeSoldaten(z, einheit, anzahl) {
  const aus = [], soll = anzahl * leuteJe(einheit);
  for (let i = z.einwohner.length - 1; i >= 0 && aus.length < soll; i--) {
    const e = z.einwohner[i];
    if (e.rolle === 'soldat' && e.einheit === einheit && !e.fort) { aus.push(e); z.einwohner.splice(i, 1); }
  }
  return aus;
}

/* Nimmt tote Einheiten aus einer Liste von Einwohnern (je Einheit leute Einwohner, von hinten). */
function streicheAus(liste, einheit, tote) {
  let weg = tote * leuteJe(einheit);
  for (let i = liste.length - 1; i >= 0 && weg > 0; i--) if (liste[i].einheit === einheit) { liste.splice(i, 1); weg--; }
}

/* Einheiten fallen bei der Verteidigung, je ganze Einheit: die Unerfahrenen zuerst (KONZEPT 14.5), unter gleich
   Erfahrenen die zuletzt Gekommenen. Heimkehrer stehen hinten in der Liste – ohne diese Ordnung fielen gerade sie. → { einheit: n } */
function verliereSoldaten(z, anzahl) {
  const tote = {};
  while (anzahl > 0) {
    const stark = soldaten(z);
    let wahl = -1;
    for (let i = z.einwohner.length - 1; i >= 0; i--) {
      const e = z.einwohner[i];
      if (e.rolle !== 'soldat' || e.fort) continue;
      if (leuteJe(e.einheit) > 1 && stark[e.einheit] < 1) continue;   // Rest ohne ganze Einheit (räumt militaer.js auf)
      if (wahl < 0 || (e.kaempfe || 0) < (z.einwohner[wahl].kaempfe || 0)) wahl = i;
    }
    if (wahl < 0) break;
    const id = z.einwohner[wahl].einheit;
    tote[id] = (tote[id] || 0) + 1;
    /* die ganze Einheit: ihre Unerfahrensten, unter gleichen die zuletzt Gekommenen */
    const reihe = z.einwohner.map((e, i) => ({ e, i })).filter(p => p.e.rolle === 'soldat' && !p.e.fort && p.e.einheit === id)
      .sort((a, b) => (a.e.kaempfe || 0) - (b.e.kaempfe || 0) || b.i - a.i).slice(0, leuteJe(id)).map(p => p.i).sort((a, b) => b - a);
    for (const i of reihe) z.einwohner.splice(i, 1);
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
  if (istAbwesend(z)) verschiebeFristen(w);         // abwesend: Überfälle (auch der erste) kommen um so viel später
  if (w.schaeden > 0 && takt % 10 === 0) repariere(z, w, 10);
  if (w.erster.stand === 'offen' && takt >= w.erster.ankunft - WELT.ueberfall.vorwarnung) kuendigeErstenAn(z, w);
  if (w.ueberfall && w.ueberfall.phase !== 'gefecht' && takt >= w.ueberfall.ankunft) kommeUeberfall(z, w);
  else if (w.ueberfall && w.ueberfall.phase === 'gefecht' && takt >= (w.ueberfall.angekommen || 0) + 2 * TPT) {
    beendeUeberfall(z, beginneUeberfall(z));       // Notausgang: niemand hat den gesehenen Kampf zu Ende gebracht
  }
  const f = w.feldzug;
  if (f) {
    if (f.phase === 'hin' && takt >= f.ankunft) { if (!istAbwesend(z)) kommeAn(z, w); }   // abwesend: die Armee wartet vor dem Ziel
    else if (f.phase === 'zurueck' && takt >= f.heimkehr) heimkehr(z, w);
    else if (f.phase === 'gefecht' && takt >= Math.max(f.ankunft, zahl(f.angekommen) ? f.angekommen : 0) + 2 * TPT) kaempfeAllein(z);   // Notausgang wie beim Überfall
  }
  if (w.spaeher && w.spaeher.length) for (const s of w.spaeher) if (takt >= s.rueckkehr) { spaeherZurueck(z, w, s); break; }
  const tag = Math.floor(takt / TPT);
  if (tag !== w.tag) { w.tag = tag; taeglich(z, w, tag); }
}

/* Während du weg warst (KONZEPT 14.7): je nachgeholtem Takt rückt die Ankunft eines angekündigten Überfalls und die
   Ankündigung des ersten Überfalls um einen Takt nach hinten – der Abstand zum Spieler bleibt, wie er bei der Abreise war. */
function verschiebeFristen(w) {
  if (w.ueberfall && w.ueberfall.phase !== 'gefecht') w.ueberfall.ankunft++;
  if (w.erster.stand === 'offen') w.erster.ankunft++;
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
  if (istAbwesend(z)) return;                       // abwesend: kein neuer Überfall (KONZEPT 14.7)
  const U = WELT.ueberfall;
  if (w.ueberfall || w.erster.stand !== 'vorbei' || tag < U.abTag || z.zeit.takt < w.ruheBis) return;
  if (reichtum(z) < U.reichAb) return;
  if (istWinter(z)) return;                          // KONZEPT 14.8: im Winter beginnt kein Überfall (ein angekündigter kommt an)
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

/* Der Überfall kommt an (KONZEPT 13.6). Wer zusehen will (ui/kampfschirm.js), ruft im Ereignis uebernimm() – dann
   steht der Überfall in der Phase 'gefecht', bis die Oberfläche beendeUeberfall() meldet; der Zufall des Kampfs hängt
   an der Ankunft (kampfSaat). Übernimmt niemand (Tests, Probelauf beim Laden), kämpft das Dorf sofort allein und ohne
   Befehl – mit derselben kampfSaat. Zusehen ohne Befehl ergibt darum genau denselben Kampf wie Wegsehen. */
function kommeUeberfall(z, w) {
  const u = w.ueberfall;
  let uebernommen = false;
  bus.melde('ueberfall-angekommen', { volk: u.von, richtung: u.richtung, uebernimm: () => { uebernommen = true; } });
  if (w.ueberfall !== u) return;
  u.kampfSaat = Math.floor(rnd(w) * 2147483647);
  if (uebernommen) { u.phase = 'gefecht'; u.angekommen = z.zeit.takt; return; }
  beendeUeberfall(z, ueberfallGefecht(z, u));
}

const SEITE_VON = { norden: 'n', osten: 'o', sueden: 's', westen: 'w' };

/* Erwachsene Einwohner, die „an die Mauer“ können: alle außer Soldaten (und wer gerade fort ist). */
function milizLeute(z) {
  let n = 0;
  for (const e of z.einwohner) if (!e.fort && e.rolle !== 'soldat') n++;
  return n;
}

/* Das Gefecht eines Überfalls auf dem Raster: das Dorf, wie es dasteht, gegen die Angriffsstärke (welt/stadtgefecht.js). */
function ueberfallGefecht(z, u) {
  const v = verteidigung(z), def = volkDef(u.von);
  const G = neuerUeberfall({
    rnd: festerZufall(u.kampfSaat | 0), bauten: bautenVomDorf(z), innen: v.ring.geschlossen ? v.ring.innen : null, seite: SEITE_VON[u.richtung] || 'n',
    gegner: u.staerke, merkmale: def ? def.merkmale : [], soldaten: v.soldaten, erfahrung: erfahrungImDorf(z), miliz: v.miliz, ring: v.ring.geschlossen
  });
  const leute = milizLeute(z);
  G.vert = v;
  G.lage = {
    ueberfall: true, volk: u.von, name: def ? def.name : String(u.von), merkmale: def ? [...def.merkmale] : [],
    richtung: u.richtung, seite: SEITE_VON[u.richtung] || 'n', gegner: zwei(u.staerke), eigene: v.wert,
    soldaten: { ...v.soldaten }, soldatenZahl: v.soldatenZahl, tuerme: v.tuerme, ballisten: v.ballisten, fallen: v.fallen,
    ring: v.ring.geschlossen, steinRing: v.ring.geschlossen && v.ring.stein * 2 >= v.ring.stuecke, mauerStuecke: v.ring.stuecke,
    miliz: { grund: v.miliz, leute, wert: zwei(leute * WELT.ueberfall.mauer.jeEinwohner) }
  };
  return G;
}

/** Beginnt das sichtbare Gefecht eines Überfalls (nur in der Phase 'gefecht', also wenn die Oberfläche übernommen
    hat). → Gefecht G (welt/kampf.js, ohne Gruppen) oder null. Befehle: kampf.js rufeMiliz(G, G.lage.miliz.wert,
    G.lage.miliz.leute) und inDieHaeuser(G, anteil). Am Ende beendeUeberfall(z, G).
    G.lage = { ueberfall: true, volk, name, merkmale, richtung ('norden' …), seite ('n' | 'o' | 's' | 'w'), gegner (Angriff),
               eigene (Verteidigung), soldaten { einheit: n }, soldatenZahl, tuerme (mit Ballisten), ballisten, fallen,
               ring (geschlossen), steinRing, mauerStuecke, miliz { grund (Miliz, die immer kämpft), leute, wert } }
    Ein neu geladener Spielstand mitten im Überfall beginnt den Kampf neu (gleicher Zufall). */
export function beginneUeberfall(z) {
  const w = welt(z), u = w.ueberfall;
  if (!u || u.phase !== 'gefecht') return null;
  const G = ueberfallGefecht(z, u);
  G.gesehen = true;
  return G;
}

/* Einwohner fallen bei „Alle an die Mauer“ (keine Soldaten; die zuletzt Gekommenen zuerst). → [Namen] */
function verliereEinwohner(z, anzahl) {
  const namen = [];
  for (let i = z.einwohner.length - 1; i >= 0 && anzahl > 0; i--) {
    const e = z.einwohner[i];
    if (e.fort || e.rolle === 'soldat') continue;
    z.einwohner.splice(i, 1);
    for (const g of z.gebaeude) if (Array.isArray(g.arbeiter)) g.arbeiter = g.arbeiter.filter(id => id !== e.id);
    namen.push(e.name || '');
    anzahl--;
  }
  if (namen.length) geaendert(z);
  return namen;
}

/** Ist im Dorf gerade Arbeitsruhe (nach „Alle an die Mauer“)? dorf/produktion.js fragt z.welt.arbeitRuhtBis selbst ab. */
export function arbeitRuht(z) { return !!z.welt && zahl(z.welt.arbeitRuhtBis) && z.welt.arbeitRuhtBis > z.zeit.takt; }

/** Schließt einen Überfall ab: Verluste, Beute oder Plünderung und Schaden, Bericht, Ruhe. Ein noch laufendes Gefecht
    wird ohne weiteren Eingriff zu Ende gerechnet. → Bericht oder null.
    Beschädigt ist genau, was die Angreifer auf dem Raster erreicht und angezündet haben (höchstens
    WELT.ueberfall.getroffenHoechstens); nichts wird zerstört, Mauern und Tore sind danach wieder heil. Geplündert wird
    nur nach einer Niederlage: ein Grundanteil, dazu je erreichtem Lager, dazu wenn das Forum fällt.
    Neu im Bericht: erreicht { lager, lagerZahl, forum (gefallen), breschen, naehe (Kacheln bis zum Forum) }.
    Gesehene Überfälle (G aus beginneUeberfall) haben im Bericht zusätzlich: gesehen: true, befehle { mauer, haeuser },
    miliz { leute, wert, runde } | null, toteEinwohner [Namen], arbeitRuhtBis (Takt) | null. */
export function beendeUeberfall(z, G) {
  const w = welt(z), u = w.ueberfall;
  if (!u || !G || !G.vert) return null;
  stadtZuEnde(G);                                                              // auch das Plündern nach der Entscheidung
  const U = WELT.ueberfall, takt = z.zeit.takt;
  w.ueberfall = null;
  w.ruheBis = (zahl(u.angekommen) ? u.angekommen : takt) + U.ruheTage * TPT;
  if (u.erster) w.erster.stand = 'vorbei';
  const v = G.vert, volk = w.voelker[u.von];
  const k = gefechtErgebnis(G);
  const haeuser = !!G.haeuser, mauer = !!G.miliz && G.miliz.stand === 'da';
  const toteAnteil = (1 - k.eigeneAnteil) * (haeuser ? U.haeuser.verlust : k.sieg ? U.verlustSieg : U.verlustNiederlage);
  const imDorf = () => z.einwohner.filter(e => e.rolle === 'soldat' && !e.fort);
  const vorher = imDorf();                                                     // Veteranen: wer fällt, wer überlebt
  const verluste = verliereSoldaten(z, Math.round(v.soldatenZahl * toteAnteil));
  const ueberlebt = imDorf(), bleibt = new Set(ueberlebt);
  const gefallene = gefalleneAus(vorher.filter(e => !bleibt.has(e)));
  const befoerdert = zaehleUeberlebt(z, ueberlebt);
  const bericht = {
    art: 'ueberfall', takt, volk: u.von, richtung: u.richtung, sieg: k.sieg, verlauf: k.verlauf, verluste,
    verteidigung: v.wert, angriff: u.staerke, beute: null, gepluendert: {}, beschaedigt: [], ernteVerloren: []
  };
  if (gefallene) bericht.gefallene = gefallene;                                // Veteranen: { namen, uebrige }
  if (befoerdert.length) bericht.befoerdert = befoerdert.map(b => ({ ...b.teile, rang: b.rang }));
  if (G.gesehen) {
    const M = U.mauer;
    let tote = [];
    if (mauer && !k.sieg && !haeuser) {
      const soll = Math.min(M.toteHoechstens, Math.round(G.miliz.leute * (1 - k.eigeneAnteil) * M.toteFaktor));
      tote = verliereEinwohner(z, Math.max(0, Math.min(soll, einwohnerZahl(z) - M.bleibenMindestens)));
    }
    if (mauer) w.arbeitRuhtBis = takt + M.ruheTakte;
    Object.assign(bericht, { gesehen: true, befehle: { mauer, haeuser }, miliz: mauer ? { leute: G.miliz.leute, wert: zwei(G.miliz.wert), runde: G.miliz.runde } : null,
      toteEinwohner: tote, arbeitRuhtBis: mauer ? w.arbeitRuhtBis : null });
  }
  /* Was haben sie erreicht? Nur das ist beschädigt – nach einem Sieg kürzer, weil schnell gelöscht wird. */
  const erreicht = { lager: 0, lagerZahl: 0, forum: !!G.forumGefallen, breschen: G.feld.breschen, naehe: G.naehe };
  const nachId = new Map(z.gebaeude.map(g => [g.id, g]));
  for (const b of G.feld.bauten) {
    if (b.art !== 'haus' && b.art !== 'turm' && b.art !== 'sitz') continue;
    const g = nachId.get(b.id), heil = b.halt > 0;
    if (!g) continue;
    if (b.typ === 'lager') { if (heil || b.fiel > 0) erreicht.lagerZahl++; if (!heil && b.fiel > 0) erreicht.lager++; }
    if (heil || !(b.fiel > 0)) continue;
    g.schaden = k.sieg ? U.schadenSieg : U.schadenTakte;
    bericht.beschaedigt.push(g.id);
    if (g.feld && g.feld.gesaet) {
      g.feld = { gesaet: false, wuchs: 0, rest: 0 };
      bericht.ernteVerloren.push(g.id);
      bus.melde('ernte-verloren', { gebaeude: g, anlass: 'ueberfall' });
    }
  }
  bericht.erreicht = erreicht;
  w.schaeden = z.gebaeude.filter(g => g.schaden > 0).length;
  if (bericht.beschaedigt.length) geaendert(z);
  if (k.sieg) {
    const beute = { bretter: Math.round(u.staerke * U.beuteBretter), muenzen: Math.round(u.staerke * U.beuteMuenzen) };
    bericht.beute = {};
    for (const ware in beute) { const n = gib(z, ware, beute[ware]); if (n > 0) bericht.beute[ware] = n; }
    if (volk) volk.staerke = zwei(volk.staerke * U.angreiferSchwaechung);
    aendereSicherheit(z, U.sicherheitSieg);
  } else {
    /* Plündern: höchstens 25 %, eine Grundmenge je Ware bleibt (mehr mit jedem heilen Lager) */
    const anteil = zwei(Math.min(U.pluenderHoechstens, (bericht.beschaedigt.length ? U.pluenderGrund : U.pluenderNichts) +
      U.pluenderLager * erreicht.lager / Math.max(1, erreicht.lagerZahl) + (erreicht.forum ? U.pluenderKlar : 0)));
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
  const fertig = neuerBericht(w, bericht);
  bus.melde('ueberfall-vorbei', { bericht });
  meldeBefoerderte(befoerdert);
  return fertig;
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
  if (!istAngreifbar(z, volkId)) return nein(erreichbar(z, volkId).grund === 'zugefroren' ? 'zugefroren' : 'nicht-angreifbar');
  if (trupps === undefined) return { ok: true };
  if (!obj(trupps)) return nein('keine-truppen');
  for (const id in trupps) {
    if (!istEinheit(id) || !(typeof trupps[id] === 'number' && trupps[id] >= 0)) return nein('unbekannt');
  }
  if (soldatenIn(trupps) === 0) return nein('keine-truppen');
  const da = soldaten(z), fehlt = {};
  for (const id in trupps) { const d = Math.floor(trupps[id]) - (da[id] || 0); if (d > 0) fehlt[id] = d; }
  if (Object.keys(fehlt).length) return nein('zu-wenig-soldaten', { fehlt });
  return { ok: true };
}

/* ------------------------------------------------------------------ Gruppen (KONZEPT 13.4) */

function ohne(a, b) {
  const t = {};
  for (const id in a) { const n = a[id] - (b?.[id] || 0); if (n > 0) t[id] = n; }
  return t;
}

function plus(a, b) {
  const t = { ...a };
  for (const id in b || {}) t[id] = (t[id] || 0) + b[id];
  return t;
}

function gleich(a, b) {
  const k = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const id of k) if ((a?.[id] || 0) !== (b?.[id] || 0)) return false;
  return true;
}

/* Die Gruppen der alten Form: alles ins Hauptheer, die Reserve daneben, beide mit derselben Formation an der Seite,
   die dem Dorf zugewandt ist. */
function alteGruppen(trupps, reserve, formation, seite) {
  const g = { haupt: { trupps: ohne(trupps, reserve), formation, seite } };
  if (soldatenIn(reserve) > 0) g.reserve = { trupps: { ...reserve }, formation, seite };
  return g;
}

/* Passen die gespeicherten Gruppen zu den Truppen des Feldzugs? Auf dem Rückweg (vergleiche = false) nur, ob sie
   gültig sind: Nach dem Kampf zählen trupps die Überlebenden, die Gruppen bleiben, wie sie losgezogen sind. */
function gruppenPassen(f, vergleiche = true) {
  if (!obj(f.gruppen)) return false;
  let alle = {};
  for (const n in f.gruppen) {
    const g = f.gruppen[n];
    if (!GRUPPEN.includes(n) || !obj(g) || !obj(g.trupps) || !istFormation(g.formation) || !SEITEN.includes(g.seite)) return false;
    for (const id in g.trupps) if (!istEinheit(id) || !(Number.isInteger(g.trupps[id]) && g.trupps[id] > 0)) return false;
    alle = plus(alle, g.trupps);
  }
  return !vergleiche || (gleich(alle, f.trupps) && gleich(f.gruppen.reserve?.trupps || {}, f.reserve || {}));
}

/* Bringt einen Angriffsplan in die Form { gruppen: { name: { trupps, formation, seite } } } – neue Form oder alte
   ({ trupps, formation, reserve }). → { ok, gruppen, trupps (alle), formation (Hauptheer) } oder Absage */
function planAus(ziel, plan) {
  if (!obj(plan)) return nein('keine-truppen');
  if (obj(plan.gruppen)) {
    const gruppen = {};
    let alle = {};
    for (const n in plan.gruppen) {
      if (!GRUPPEN.includes(n)) return nein('gruppe-unbekannt');
      const g = plan.gruppen[n];
      if (g == null) continue;
      if (!obj(g) || !obj(g.trupps)) return nein('keine-truppen');
      const formation = g.formation ?? 'linie', seite = g.seite ?? zugewandteSeite(ziel);
      if (!istFormation(formation)) return nein('formation-unbekannt');
      if (!SEITEN.includes(seite)) return nein('seite-unbekannt');
      const t = {};
      for (const id in g.trupps) {
        if (!istEinheit(id) || !(typeof g.trupps[id] === 'number' && g.trupps[id] >= 0)) return nein('unbekannt');
        const k = Math.floor(g.trupps[id]);
        if (k > 0) t[id] = k;
      }
      if (soldatenIn(t) === 0) continue;
      gruppen[n] = { trupps: t, formation, seite };
      alle = plus(alle, t);
    }
    if (soldatenIn(alle) === 0) return nein('keine-truppen');
    if (!gruppen.vorhut && !gruppen.haupt) return nein('keine-front');
    return { ok: true, gruppen, trupps: alle, formation: (gruppen.haupt || gruppen.vorhut).formation };
  }
  const formation = plan.formation ?? 'linie';
  if (!istFormation(formation)) return nein('formation-unbekannt');
  if (!obj(plan.trupps)) return nein('keine-truppen');
  const t = {};
  for (const id in plan.trupps) {
    if (!istEinheit(id) || !(typeof plan.trupps[id] === 'number' && plan.trupps[id] >= 0)) return nein('unbekannt');
    const k = Math.floor(plan.trupps[id]);
    if (k > 0) t[id] = k;
  }
  if (soldatenIn(t) === 0) return nein('keine-truppen');
  return { ok: true, gruppen: alteGruppen(t, reserveAus(t, plan.reserve || 0), formation, zugewandteSeite(ziel)), trupps: t, formation };
}

/** Schickt eine Armee los. Zwei Formen:
      { ziel, gruppen: { vorhut?, haupt?, reserve? } }  je Gruppe { trupps { einheit: n }, formation = 'linie',
                                                        seite ('n' | 'o' | 's' | 'w', Vorgabe: die dem Dorf zugewandte) }
      { ziel, trupps, formation = 'linie', reserve = 0 } (alte Form: alles ins Hauptheer, Reserve = Zahl der Einheiten,
                                                        gleichmäßig verteilt; Seite = die dem Dorf zugewandte)
    Gruppen ohne Soldaten fallen weg; Vorhut oder Hauptheer muss Soldaten haben ('keine-front').
    Nimmt den Proviant (Brot je Einwohner und Reisetag, so viel da ist) und die Soldaten aus dem Dorf.
    → { ok, feldzug: feldzugInfo } oder Absage wie kannAngreifen, dazu 'formation-unbekannt', 'seite-unbekannt',
      'gruppe-unbekannt', 'keine-front' */
export function schickeArmee(z, angaben = {}) {
  const ziel = angaben?.ziel;
  const plan = planAus(ziel, angaben);
  if (!plan.ok && plan.grund === 'formation-unbekannt') return plan;
  const p = kannAngreifen(z, ziel, plan.ok ? plan.trupps : obj(angaben?.trupps) ? angaben.trupps : undefined);
  if (!p.ok) return p;
  if (!plan.ok) return plan;
  const w = welt(z), takt = z.zeit.takt;
  const { tage, weg } = erreichbar(z, ziel);
  const pr = proviantFuer(z, leuteIn(plan.trupps), tage);
  if (pr.mit > 0) nimm(z, { brot: pr.mit });
  const leute = [];
  for (const id in plan.trupps) leute.push(...holeSoldaten(z, id, plan.trupps[id]));
  w.feldzug = {
    ziel, phase: 'hin', start: takt, ankunft: ankunftNach(takt, tage * TPT, weg), heimkehr: null, reisetage: tage, weg,   // Winter: welt/winter.js
    trupps: zaehleLeute(leute), formation: plan.formation, proviant: { bedarf: pr.bedarf, mit: pr.mit, faktor: pr.faktor }, leute, beute: null,
    reserve: { ...(plan.gruppen.reserve?.trupps || {}) }, gruppen: plan.gruppen,
    wissen: { erkundet: takt < w.voelker[ziel].erkundetBis, seiten: seitenInfo(z, ziel) }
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
  f.angekommen = z.zeit.takt;
  f.kampfSaat = Math.floor(rnd(w) * 2147483647);
  let uebernommen = false;
  bus.melde('feldzug-angekommen', { volk: f.ziel, uebernimm: () => { uebernommen = true; } });
  if (!uebernommen && w.feldzug === f && f.phase === 'gefecht') kaempfeAllein(z);
}

/* Alles, was sofort kämpft (Vorhut und Hauptheer) – für G.lage.vorhut (alter Name, die Kampfszene liest ihn). */
function vorne(f) { return ohne(f.trupps, f.reserve); }

/* Die feste Stadt eines Volks (KONZEPT 15.3): aus stadtSaat, Volk und seinen vier Seiten. */
function lageFuer(w, volkId) { return lageVon(w.stadtSaat, volkId, w.voelker[volkId].seiten); }
function stadtFuer(w, volkId) {
  return stadtVon({ saat: w.stadtSaat, volk: volkId, merkmale: volkDef(volkId).merkmale, seiten: w.voelker[volkId].seiten });
}

/** Die Stadt eines Volks, wie der Spieler sie kennt. → { erkundet: true, stadt } nach einem Späher, sonst
    { erkundet: false, stadt } – dann stimmen nur Umriss, Tore und Sitz; die Seiten in stadt.seiten sind null und
    Türme, Gräben, Häuser und Wachen fehlen (zeigen darf man sie nicht). null bei unbekanntem Volk. */
export function stadtInfo(z, volkId) {
  const w = welt(z);
  if (!volkDef(volkId)) return null;
  const s = stadtFuer(w, volkId);
  if (z.zeit.takt < w.voelker[volkId].erkundetBis) return { erkundet: true, stadt: s, gegner: gegnerWert(w, volkId) };
  return { erkundet: false, stadt: { ...s, lage: null, seiten: { n: null, o: null, s: null, w: null }, wachen: [],
    bauten: s.bauten.filter(b => b.art === 'sitz' || ((b.art === 'mauer' || b.art === 'tor') && !b.kern)).map(b => ({ ...b, schwach: false, typ: b.art === 'mauer' ? (s.stein ? 'steinmauer' : 'palisade') : b.typ })) } };
}

/** Beginnt den Kampf vor der Siedlung (nur in der Phase 'gefecht'). → Gefecht G (welt/kampf.js) oder null.
    G.gruppen[name] = { e, e0, wartet, stand, wert, trupps, formation, seite, seitenFaktor, front, leute, … } (kampf.js).
    G.lage = { volk, name, merkmale, formation (Hauptheer), vorhut { einheit: n } (alter Name: alle, die sofort kämpfen,
               also Vorhut + Hauptheer), reserve { einheit: n }, eigene (Stärke aller), gegner (Stärke),
               gruppen { name: { trupps, formation, seite, seitenFaktor, front, leute, wert } }, zweiFronten,
               seiten { n, o, s, w } (die echten Faktoren), wissen { erkundet, seiten } (was der Spieler beim Aufbruch wusste),
               zugewandt (Seite zum eigenen Dorf) }.
    Der Zufall hängt an der Ankunft (f.kampfSaat): Neu laden würfelt nicht neu. */
export function beginneGefecht(z) {
  const w = welt(z), f = w.feldzug;
  if (!f || f.phase !== 'gefecht') return null;
  const def = volkDef(f.ziel), v = w.voelker[f.ziel];
  const gw = gruppenWerte({ gruppen: f.gruppen, merkmale: def.merkmale, proviant: f.proviant.faktor, seiten: v.seiten, erfahrung: erfahrungVon(f.leute), lage: lageFuer(w, f.ziel) });
  const gegner = gegnerWert(w, f.ziel);
  const ein = {}, lageGruppen = {};
  let rammbock = false, katapult = false;
  for (const n in gw.gruppen) {
    const g = gw.gruppen[n];
    /* Seite und Fronten sind auf dem Raster Wirklichkeit (Türme, Graben, geteilte Wachen) – hier zählt nur die Truppe selbst */
    const front = g.front === 'zwei' ? 1 + WELT.gruppen.zweiFronten : g.front === 'aufgerieben' ? 1 + WELT.gruppen.aufgerieben : 1;
    ein[n] = { wert: g.wert * g.seitenFaktor / front / g.lageFaktor, trupps: { ...g.trupps }, formation: g.formation, seite: g.seite, seitenFaktor: g.seitenFaktor, front: g.front, leute: g.leute };
    lageGruppen[n] = { trupps: { ...g.trupps }, formation: g.formation, seite: g.seite, seitenFaktor: g.seitenFaktor, front: g.front, leute: g.leute, wert: zwei(g.wert) };
    if (n !== 'reserve' && g.trupps.rammbock) rammbock = true;
    if (n !== 'reserve' && g.trupps.katapult) katapult = true;
  }
  const G = neuerSturm({
    gruppen: ein, gegner, rnd: festerZufall(f.kampfSaat), stadt: stadtFuer(w, f.ziel), merkmale: def.merkmale, zweiFronten: gw.zweiFronten,
    codes: rundenCodes({ merkmale: def.merkmale, formation: f.formation, zweiFronten: gw.zweiFronten, rammbock, katapult })
  });
  G.lage = { volk: f.ziel, name: def.name, merkmale: [...def.merkmale], formation: f.formation, vorhut: vorne(f), reserve: { ...(f.reserve || {}) },
    eigene: zwei(gw.gesamt), gegner: zwei(gegner), gruppen: lageGruppen, zweiFronten: gw.zweiFronten, seiten: { ...v.seiten },
    wissen: JSON.parse(JSON.stringify(f.wissen || { erkundet: false, seiten: {} })), zugewandt: zugewandteSeite(f.ziel) };
  return G;
}

/** Wie die Armee kämpft, wenn niemand zusieht: genau wie mit einem Zuschauer, der nichts befiehlt. Die Reserve greift von
    selbst ein (WELT.feldzug.reserveSelbstNach), zurückgezogen wird nie. */
export function fuehreAllein(G) {
  while (gefechtRunde(G)) { /* bis zum Ende */ }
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

  /* Verluste je Gruppe: ein Teil ihrer Kampfverluste stirbt, der Rest kommt verwundet heim. Beim Rückzug sterben am
     wenigsten. Eine Reserve, die nicht gekämpft hat, verliert niemanden; eine Vorhut, die den ersten Stoß abfängt, viel. */
  const faktor = k.rueckzug ? F.verlustRueckzug : k.sieg ? F.verlustSieg : F.verlustNiederlage;
  const verluste = {}, gruppen = {}, vorher = f.leute.slice();                 // vorher: Veteranen (wer fällt)
  for (const n of GRUPPEN) {
    const g = f.gruppen?.[n];
    if (!g) continue;
    const gk = k.gruppen?.[n];
    const anteil = gk && gk.stand !== 'wartet' ? (1 - gk.anteil) * faktor : 0;
    const tot = {};
    for (const id in g.trupps) {
      const tote = Math.min(g.trupps[id], Math.round(g.trupps[id] * anteil));
      if (tote <= 0) continue;
      tot[id] = tote;
      verluste[id] = (verluste[id] || 0) + tote;
      streicheAus(f.leute, id, tote);
    }
    gruppen[n] = { trupps: { ...g.trupps }, verluste: tot, formation: g.formation, seite: g.seite,
      stand: gk ? gk.stand : 'kaempft', anteil: gk ? gk.anteil : 1 };
  }
  const reserveZahl = soldatenIn(f.reserve || {});
  const bleibt = new Set(f.leute);
  const gefallene = gefalleneAus(vorher.filter(e => !bleibt.has(e)));
  const befoerdert = zaehleUeberlebt(z, f.leute);
  f.trupps = zaehleLeute(f.leute);
  f.reserve = {};

  const bericht = { art: 'feldzug', takt, volk: f.ziel, sieg: k.sieg, formation: f.formation, verlauf: k.verlauf, verluste,
    eigene: G.lage ? G.lage.eigene : k.eigeneStart, gegner: G.lage ? G.lage.gegner : k.gegnerStart, beute: null, herr: v.herr,
    rueckzug: k.rueckzug, reserve: k.reserve, reserveZahl, reserveSelbst: k.reserveSelbst,
    gruppen, zweiFronten: !!G.lage?.zweiFronten, wissen: G.lage?.wissen || null, feindlich: false, seitenNeu: false };
  if (gefallene) bericht.gefallene = gefallene;                                // Veteranen: { namen, uebrige }
  if (befoerdert.length) bericht.befoerdert = befoerdert.map(b => ({ ...b.teile, rang: b.rang }));
  if (k.sieg) {
    const beute = { muenzen: Math.round(v.staerke * F.beuteMuenzen) };
    for (const ware in def.tribut) beute[ware] = (beute[ware] || 0) + def.tribut[ware] * F.beuteTribut;
    f.beute = beute;
    bericht.beute = { ...beute };
    const alterHerr = v.herr;
    v.haltung = 'tribut'; v.loyalitaet = F.tributLoyalitaet; v.gewarnt = false; v.herr = null;
    v.staerke = zwei(v.staerke * F.gegnerSchwaechungSieg);
    v.seitenNr = (v.seitenNr || 0) + 1;                                          // nach der Niederlage bauen sie neu:
    v.seiten = neueSeiten(w.saat, f.ziel, v.seitenNr);                           // die Seiten werden neu verteilt …
    v.erkundetBis = 0;                                                           // … und was der Späher sah, gilt nicht mehr
    bericht.seitenNeu = true;
    const befreit = untertanen(w, f.ziel);
    for (const u of befreit) w.voelker[u].herr = null;                          // ein besiegter Herr verliert sein Reich
    rivaleFaellt(z, f.ziel, befreit);                                            // war es der Rivale: Untertanen frei (welt/rivale.js)
    if (alterHerr && w.voelker[alterHerr].haltung !== 'tribut') w.voelker[alterHerr].haltung = 'feindlich';
  } else {
    v.staerke = zwei(v.staerke * Math.max(0.5, k.gegnerAnteil + (1 - k.gegnerAnteil) * 0.5));
    bericht.feindlich = true;                                                    // wer angreift und verliert, hat einen Feind
    v.haltung = 'feindlich';
  }
  const fertig = neuerBericht(w, bericht);
  f.phase = 'zurueck';
  f.zurueckAb = takt;                                                            // Rückweg: über Land im Winter langsamer,
  f.heimkehr = ankunftNach(takt, f.reisetage * TPT, f.weg);                      // über See ohne Abschlag (welt/winter.js)
  bus.melde('feldzug-kampf', { bericht });
  if (k.sieg) bus.melde('volk-tributpflichtig', { volk: f.ziel });
  meldeBefoerderte(befoerdert);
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

/* ------------------------------------------------------------------ Späher (KONZEPT 13.4) */

/* Wer geht als Späher? Ein freier Einwohner, sonst ein Arbeiter, den niemand fest eingeteilt hat (der zuletzt
   Zugezogene), zuletzt ein fest Eingeteilter. Soldaten, Rekruten und Wegziehende nie. */
function findeSpaeher(z) {
  let wahl = null, best = -1;
  for (const e of z.einwohner) {
    if (e.fort || e.aktion === 'zieht-weg' || (e.rolle !== 'frei' && e.rolle !== 'arbeiter')) continue;
    const wert = e.rolle === 'frei' ? 2 : e.fest == null ? 1 : 0;
    if (wert >= best) { best = wert; wahl = e; }
  }
  return wahl;
}

/** Kann ein Späher zu diesem Volk? → { ok: true, brot, hinTakte, rueckkehrTakte } oder { ok: false, grund }.
    Gründe: 'unbekannt', 'forum-stufe' (abForum), 'nicht-angreifbar' (nicht erreichbar oder tributpflichtig – was
    erreichbar ist, sagt istAngreifbar), 'spaeher-unterwegs' (zu diesem Volk ist schon einer los), 'zu-teuer' (fehlt),
    'keine-einwohner' */
export function kannSpaehen(z, volkId) {
  const w = welt(z), S = WELT.spaeher;
  if (!volkDef(volkId)) return nein('unbekannt');
  if (z.forum.stufe < WELT.feldzug.abForum) return nein('forum-stufe', { abForum: WELT.feldzug.abForum });
  if (!istAngreifbar(z, volkId)) return nein(erreichbar(z, volkId).grund === 'zugefroren' ? 'zugefroren' : 'nicht-angreifbar');
  if ((w.spaeher || []).some(s => s.volk === volkId)) return nein('spaeher-unterwegs');
  const fehlt = menge(z, 'brot') < S.brot ? { brot: S.brot - menge(z, 'brot') } : null;
  if (fehlt) return nein('zu-teuer', { fehlt });
  if (!findeSpaeher(z)) return nein('keine-einwohner');
  const { takte, art } = spaeherWeg(volkId, z);
  /* Winter (KONZEPT 14.8): über Land taktgenau langsamer, auf dem Hinweg wie auf dem Rückweg */
  const ankunft = ankunftNach(z.zeit.takt, takte, art), rueckkehr = ankunftNach(ankunft, takte, art);
  return { ok: true, brot: S.brot, hinTakte: ankunft - z.zeit.takt, rueckkehrTakte: rueckkehr - z.zeit.takt };
}

/* Takte für einen Weg des Spähers bei vollem Tempo und wie er geht. → { takte, art: 'land' | 'see' } */
function spaeherWeg(volkId, z) {
  const S = WELT.spaeher;
  const er = z ? erreichbar(z, volkId) : null;                     // über See, wenn das der Weg ist (Hafen)
  return { takte: Math.round(Math.max(S.mindestTage, (er && er.ok ? er.tage : reisetage(volkId)) / S.tempo) * TPT),
    art: er && er.ok && er.weg === 'see' ? 'see' : 'land' };
}

/** Schickt einen Späher los: kostet WELT.spaeher.brot Brot, ein Einwohner verlässt das Dorf für Hin- und Rückweg.
    Ereignis 'spaeher-los' { volk, rueckkehrTakt }. → { ok, rueckkehrTakt } oder Absage wie kannSpaehen. */
export function schickeSpaeher(z, volkId) {
  const p = kannSpaehen(z, volkId);
  if (!p.ok) return p;
  const w = welt(z), takt = z.zeit.takt, e = findeSpaeher(z);
  nimm(z, { brot: p.brot });
  if (e.arbeit != null) {
    const g = z.gebaeude.find(g => g.id === e.arbeit);
    if (g && Array.isArray(g.arbeiter)) g.arbeiter = g.arbeiter.filter(id => id !== e.id);
  }
  e.arbeit = null;
  if (e.rolle === 'arbeiter') e.rolle = 'frei';
  z.einwohner.splice(z.einwohner.indexOf(e), 1);
  if (!Array.isArray(w.spaeher)) w.spaeher = [];
  w.spaeher.push({ volk: volkId, start: takt, ankunft: takt + p.hinTakte, rueckkehr: takt + p.rueckkehrTakte, einwohner: e });
  geaendert(z);
  bus.melde('spaeher-los', { volk: volkId, rueckkehrTakt: takt + p.rueckkehrTakte, einwohner: e.id });
  return { ok: true, rueckkehrTakt: takt + p.rueckkehrTakte };
}

/* Der Späher ist zurück: Er wohnt und arbeitet wieder im Dorf, das Volk gilt WELT.spaeher.sichtTage als erkundet. */
function spaeherZurueck(z, w, s) {
  w.spaeher.splice(w.spaeher.indexOf(s), 1);
  const e = s.einwohner, takt = z.zeit.takt;
  const d = RICHTUNG[s.volk ? richtungVon(s.volk) : 'norden'] || RICHTUNG.norden, mitte = KARTE / 2;
  e.x = Math.round(mitte + d[0] * (mitte - 2)) * KACHEL + KACHEL / 2;
  e.y = Math.round(mitte + d[1] * (mitte - 2)) * KACHEL + KACHEL / 2;
  e.pfad = null; e.pi = 0; e.ziel = null; e.drin = null;
  e.sichtbar = true; e.aktion = 'steht'; e.traegt = null;
  e.heim = null; e.arbeit = null; e.rolle = 'frei'; e.einheit = null;
  e.bis = takt;
  z.einwohner.push(e);
  let erkundetBis = 0;
  if (s.volk && w.voelker[s.volk]) {
    erkundetBis = takt + WELT.spaeher.sichtTage * TPT;
    w.voelker[s.volk].erkundetBis = Math.max(w.voelker[s.volk].erkundetBis || 0, erkundetBis);
  }
  geaendert(z);
  bus.melde('spaeher-zurueck', { volk: s.volk, erkundetBis, einwohner: e.id });
}

/** Späher unterwegs: [ { volk, phase: 'hin' | 'zurueck', ankunftTakt, rueckkehrTakt, restTakte, name (des Einwohners) } ] */
export function spaeherInfo(z) {
  const takt = z.zeit.takt;
  return (welt(z).spaeher || []).map(s => ({
    volk: s.volk, phase: takt < s.ankunft ? 'hin' : 'zurueck', ankunftTakt: s.ankunft, rueckkehrTakt: s.rueckkehr,
    restTakte: Math.max(0, s.rueckkehr - takt), name: s.einwohner?.name || null
  }));
}

/** Die Seiten einer Siedlung, so weit der Spieler sie kennt: { n, o, s, w } mit dem Verteidigungsfaktor (0,8 / 1 / 1,2),
    wenn das Volk gerade erkundet ist, sonst null je Seite. */
export function seitenInfo(z, volkId) {
  const w = welt(z), v = w.voelker[volkId];
  const genau = !!v && z.zeit.takt < v.erkundetBis;
  const aus = {};
  for (const k of SEITEN) aus[k] = genau ? v.seiten[k] : null;
  return aus;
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
  taeglichDiplomatie(z); taeglichRivale(z, tag);           // Gunst sinkt, der Rivale wächst (welt/diplomatie.js, welt/rivale.js)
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
  const da = soldaten(z), fort = zaehleLeute(w.feldzug?.leute || []);
  for (const id in da) s += da[id] * (EINHEITEN[id]?.angriff || 0);
  for (const id in fort) s += fort[id] * (EINHEITEN[id]?.angriff || 0);
  return s;
}

function loyalitaet(z, w) {
  if (istAbwesend(z)) return;                       // abwesend: Loyalität bleibt stehen, niemand fällt ab (KONZEPT 14.7)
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
  if (istAbwesend(z)) return;                       // abwesend: KI-Reiche unterwerfen niemanden (KONZEPT 14.7)
  const K = WELT.ki;
  if (rnd(w) >= K.unterwerfungChance) return;
  const frei = VOLK_IDS.filter(id => w.voelker[id].herr === null && w.voelker[id].haltung !== 'tribut');
  const herren = frei.filter(id => untertanen(w, id).length > 0);
  let kandidaten = herren.length >= K.reicheHoechstens ? herren : frei;
  const rivale = obj(w.rivale) && !w.rivale.besiegt ? w.rivale.volk : null;     // der Rivale wächst nach Plan (welt/rivale.js) …
  const hoechstens = rivale ? Math.min(K.untertanenHoechstens, RIVALE.andereReicheHoechstens) : K.untertanenHoechstens;   // … die anderen bleiben klein
  kandidaten = kandidaten.filter(id => untertanen(w, id).length < hoechstens && id !== rivale);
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
      && kraft >= v.staerke * K.unterwerfungUeberlegen && !geschuetzt.includes(id) && id !== rivale;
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
  if (istAbwesend(z)) { for (const id of VOLK_IDS) if (obj(w.voelker[id].droht)) w.voelker[id].droht.tag++; return; }   // abwesend: Drohungen verschieben sich um den Tag, keine neue
  const K = WELT.ki;
  for (const id of VOLK_IDS) {
    const v = w.voelker[id];
    if (!obj(v.droht)) { if (v.droht !== undefined) delete v.droht; continue; }
    const von = v.droht.von, herr = w.voelker[von];
    if (v.haltung !== 'tribut' || !herr || herr.haltung === 'tribut' || herr.herr !== null) { delete v.droht; continue; }
    if (w.tag < v.droht.tag) continue;
    delete v.droht;
    if (w.rivale && w.rivale.volk === von && untertanen(w, von).length >= RIVALE.untertanenHoechstens) {   // sein Reich ist voll
      bus.melde('tribut-gehalten', { volk: id, von }); continue;
    }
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
  if (istAbwesend(z)) return;                       // abwesend: niemand wird feindlich (KONZEPT 14.7)
  const K = WELT.ki, vert = verteidigung(z).wert;
  for (const id of grenzVoelker(z)) {
    const v = w.voelker[id];
    if (v.haltung !== 'neutral' || v.staerke * WELT.ueberfall.anteil < vert * K.feindlichUeberlegen) continue;
    if ((w.diplomatie?.gunst?.[id] || 0) >= DIPLOMATIE.friedenAb) continue;      // wer dich mag, wird nicht feindlich (KONZEPT 14.1)
    if (rnd(w) >= K.feindlichChance) continue;
    v.haltung = 'feindlich';
    bus.melde('volk-feindlich', { volk: id });
  }
}

/* ================================================================== Auskunft für die Oberfläche (verändert nichts) */

/** Alle Völker mit dem, was der Spieler sehen darf.
    → { voelker: [ { id, name, region, ort, haltung, herr, loyalitaet, staerkeVon, staerkeBis, bekannt, angreifbar,
                     reisetage, weg ('land' | 'see' | null), erreichbarGrund (null | 'braucht-hafen' | 'nicht-erreichbar'),
                     kueste, richtung, tribut, eigenheit, merkmale,
                     erkundet, erkundetBis, seiten, zugewandt, spaeher } ],
        eigenes: ['rom', …Tributpflichtige], reiche: [ { herr, mitglieder: [ids, Herr zuerst] } ], spieler: { id, name, ort } }
    bekannt = eigenes Gebiet und seine Nachbarn. Im Nebel sind nur id, name, region, ort, herr (Gerüchte) und reisetage
    gefüllt, alles andere null bzw. false. Erkundet (Späher zurück, KONZEPT 13.4): Stärke genau (staerkeVon = staerkeBis)
    und seiten { n, o, s, w } mit Faktoren; sonst seiten je Seite null. zugewandt = Seite zum Dorf;
    spaeher = true, solange ein Späher zu diesem Volk unterwegs ist (Einzelheiten: spaeherInfo). */
export function weltInfo(z) {
  const w = welt(z), eigen = eigenesGebiet(z), takt = z.zeit.takt;
  const voelker = VOELKER.map(def => {
    const v = w.voelker[def.id], er = erreichbar(z, def.id);
    const bekannt = eigen.includes(def.id) || er.ok || er.grund === 'zugefroren';   // Winter: bleibt bekannt, nur der Seeweg ist zu
    const reise = er.ok ? echteReise(takt, er.tage, er.weg) : { tage: er.tage, winter: false };   // KONZEPT 14.8: echte Reisezeit
    const basis = { id: def.id, name: def.name, region: def.region, ort: { ...def.ort }, herr: v.herr, bekannt, reisetage: reise.tage,
      weg: er.weg, erreichbarGrund: er.ok ? null : er.grund, kueste: !!def.kueste };
    if (reise.winter) basis.winter = true;                                     // die Reise dauert wegen des Winters länger
    if (!bekannt) {
      return { ...basis, haltung: null, loyalitaet: null, staerkeVon: null, staerkeBis: null, angreifbar: false,
        richtung: null, tribut: null, eigenheit: null, merkmale: null, erkundet: false, erkundetBis: 0, seiten: null, zugewandt: null, spaeher: false };
    }
    const [von, bis] = spanne(gegnerWert(w, def.id), takt < v.erkundetBis);
    return {
      ...basis, haltung: v.haltung, loyalitaet: v.haltung === 'tribut' ? Math.round(v.loyalitaet) : null,
      staerkeVon: von, staerkeBis: bis, angreifbar: v.haltung !== 'tribut' && er.ok,
      richtung: richtungVon(def.id), tribut: { ...def.tribut }, eigenheit: def.eigenheit, merkmale: [...def.merkmale],
      erkundet: takt < v.erkundetBis, erkundetBis: v.erkundetBis, seiten: seitenInfo(z, def.id), zugewandt: zugewandteSeite(def.id),
      spaeher: (w.spaeher || []).some(s => s.volk === def.id),
      droht: v.droht && v.haltung === 'tribut' ? { von: v.droht.von, name: volkDef(v.droht.von)?.name || String(v.droht.von), tage: Math.max(0, v.droht.tag - w.tag) } : null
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
  if (lager.some(g => v.ring.geschlossen ? !liegtInnen(v.ring, g) : aussenWert(g, richtung, v.ring) >= 0)) tipps.push('lager-aussen');
  if (w.feldzug) tipps.push('armee-unterwegs');
  return {
    wert: v.wert, soldaten: v.soldatenZahl, soldatenWert: v.soldatenWert, bauten: v.bauten, miliz: v.miliz,
    tuerme: v.tuerme, ringGeschlossen: v.ring.geschlossen, steinRing: v.ring.geschlossen && v.ring.stein * 2 >= v.ring.stuecke,
    einheiten: v.soldaten, tipps,
    ballisten: v.ballisten, fallen: v.fallen, verstaerkt: v.verstaerkt         // Dorf-Ausbau (tuerme zählt Ballisten mit)
  };
}

/** Laufender Feldzug oder null. → { ziel, name, phase: 'hin' | 'gefecht' | 'zurueck', restTakte, ankunftTakt, heimkehrTakt,
    reisetage, trupps { einheit: n }, reserve { einheit: n }, formation, proviant { bedarf, mit, faktor },
    gruppen { vorhut?, haupt?, reserve? : { trupps, formation, seite } } }
    'gefecht' = die Armee steht vor der Siedlung und der Spieler sieht zu (restTakte 0). */
export function feldzugInfo(z) {
  const f = welt(z).feldzug;
  if (!f) return null;
  const bis = f.phase === 'hin' ? f.ankunft : f.phase === 'gefecht' ? z.zeit.takt : f.heimkehr;
  /* Anteil des Wegs 0 … 1 (KONZEPT 14.8: im Winter über Land langsamer; alte Stände ohne zurueckAb: Rückweg ohne Winter) */
  const weg = f.weg === 'see' ? 'see' : 'land';
  const anteil = f.phase === 'gefecht' ? 1 : f.phase === 'hin' ? marschAnteil(f.start ?? f.ankunft, f.ankunft, z.zeit.takt, weg)
    : marschAnteil(zahl(f.zurueckAb) ? f.zurueckAb : f.heimkehr - f.reisetage * TPT, f.heimkehr, z.zeit.takt, weg);
  return {
    ziel: f.ziel, name: volkDef(f.ziel).name, phase: f.phase, restTakte: Math.max(0, bis - z.zeit.takt), anteil,
    ankunftTakt: f.ankunft, heimkehrTakt: f.heimkehr, reisetage: f.reisetage, weg: f.weg === 'see' ? 'see' : 'land', trupps: { ...f.trupps },
    formation: f.formation, proviant: { ...f.proviant }, reserve: { ...(f.reserve || {}) },
    gruppen: JSON.parse(JSON.stringify(f.gruppen || {}))
  };
}

/** Angriffswert von Truppen ohne Formation und Gegner (Summe der Angriffswerte, mit den Veteranen, die mitzögen). */
export function armeeStaerke(z, trupps) { return armeeWert(trupps, { erfahrung: erfahrungFuerTrupps(z, trupps, leuteJe) }).grund; }

/** Vorschau eines Angriffs, verändert nichts. Aufruf wie bisher vorschauAngriff(z, volk, trupps, formation) oder mit
    einem Plan wie für schickeArmee: vorschauAngriff(z, volk, { gruppen: { vorhut, haupt, reserve } }).
    Gerechnet wird nur mit dem, was der Spieler weiß: Seiten eines nicht erkundeten Volks zählen als normal (× 1), die
    Stärke des Gegners steht dann als Spanne da.
    → { ok, grund?, fehlt?, eigene (alle Gruppen samt Reserve), gegnerVon, gegnerBis, chance: 'schlecht' | 'offen' | 'gut',
        bonus, proviant { bedarf, vorhanden, faktor, winter }, reisetage, soldaten (Einheiten), leute (Einwohner),
        erkundet, seiten { n, o, s, w: Faktor oder null }, zweiFronten, lage ('verteilt' | 'bewacht' | 'leibwache' | null = unbekannt),
        lagePlan ('front' | 'ruecken' | null: der Plan nutzt die Aufstellung der Wachen aus),
        gruppen { name: { wert, soldaten, leute, formation, seite, seitenFaktor (null = unbekannt), front, bonus, mauerAuf } } }
    ok/grund wie kannAngreifen (dazu 'formation-unbekannt', 'seite-unbekannt', 'keine-front'); die Zahlen kommen
    trotzdem – außer bei unbekanntem Volk und bei Völkern im Nebel (dann nur { ok: false, grund: 'nicht-angreifbar', reisetage }). */
export function vorschauAngriff(z, volkId, trupps = {}, formation = 'linie') {
  const w = welt(z), def = volkDef(volkId);
  if (!def) return nein('unbekannt');
  const er = erreichbar(z, volkId);
  if (!er.ok) return nein(er.grund === 'zugefroren' ? 'zugefroren' : 'nicht-angreifbar', { reisetage: er.tage });   // im Nebel (oder Seeweg zu): keine Zahlen
  const plan = obj(trupps) && obj(trupps.gruppen) ? planAus(volkId, trupps) : planAus(volkId, { trupps, formation });
  const alle = plan.ok ? plan.trupps : obj(trupps) && !obj(trupps.gruppen) ? trupps : {};
  let p = plan.ok || plan.grund === 'keine-truppen' ? kannAngreifen(z, volkId, alle) : plan;
  if (p.ok && !plan.ok) p = plan;
  const tage = er.tage, n = soldatenIn(alle), leute = leuteIn(alle);
  const pr = proviantFuer(z, leute, tage);
  const erkundet = z.zeit.takt < w.voelker[volkId].erkundetBis;
  const seiten = seitenInfo(z, volkId);
  const erfahrung = erfahrungFuerTrupps(z, alle, leuteJe);                 // Veteranen, die mitzögen (KONZEPT 14.5)
  const gw = gruppenWerte({ gruppen: plan.ok ? plan.gruppen : { haupt: { trupps: alle, formation: FORMATIONEN[formation] ? formation : 'linie', seite: zugewandteSeite(volkId) } },
    merkmale: def.merkmale, proviant: pr.faktor, seiten, erfahrung, lage: erkundet ? lageFuer(w, volkId) : null });
  const [von, bis] = spanne(gegnerWert(w, volkId), erkundet);
  const F = WELT.feldzug;
  const eigene = Math.round(gw.gesamt * 10) / 10;
  const grund = armeeWert(alle, { erfahrung }).grund;
  const chance = eigene >= bis * (von === bis ? F.chanceGutErkundet : F.chanceGut) ? 'gut' : eigene < von * (von === bis ? F.chanceSchlechtErkundet : F.chanceSchlecht) ? 'schlecht' : 'offen';
  const gruppen = {};
  for (const name in gw.gruppen) {
    const g = gw.gruppen[name];
    gruppen[name] = { wert: Math.round(g.wert * 10) / 10, soldaten: g.soldaten, leute: g.leute, formation: g.formation, seite: g.seite,
      seitenFaktor: erkundet ? g.seitenFaktor : null, front: g.front, bonus: g.bonus, mauerAuf: g.mauerAuf };
  }
  const aus = { ok: p.ok, eigene, gegnerVon: von, gegnerBis: bis, chance,
    bonus: grund > 0 ? Math.round((eigene / grund / pr.faktor - 1) * 100) / 100 : 0,
    proviant: { bedarf: pr.bedarf, vorhanden: pr.vorhanden, faktor: pr.faktor, winter: pr.winter }, reisetage: tage, weg: er.weg, soldaten: n, leute,
    erkundet, seiten, zweiFronten: gw.zweiFronten, lage: erkundet ? lageFuer(w, volkId) : null, lagePlan: gw.lagePlan, gruppen };
  const reise = echteReise(z.zeit.takt, tage, er.weg);                    // KONZEPT 14.8: der Hinweg mit dem Winter
  if (reise.winter) { aus.reisetage = reise.tage; aus.winterMarsch = true; }
  if (!p.ok) {
 aus.grund = p.grund; if (p.fehlt) aus.fehlt = p.fehlt; if (p.abForum) aus.abForum = p.abForum; }
  return aus;
}

/** Die letzten Berichte, neueste zuerst (Kopien).
    Jeder: { id, art: 'ueberfall' | 'feldzug' | 'tribut' | 'unterwerfung' | 'abfall', takt, volk, … }
    ueberfall: sieg, richtung, verlauf, verluste { einheit: n }, beute | null, gepluendert { ware: n }, beschaedigt [Gebäude-IDs],
               ernteVerloren [IDs], verteidigung, angriff, pluenderAnteil?, geschuetzt?
    feldzug:   sieg, formation, verlauf, verluste, beute | null, eigene, gegner, herr
    beide zusätzlich (Veteranen, KONZEPT 14.5): gefallene { namen: [ { name, beiname?, w?, rang } ], uebrige } (nur wenn jemand
               fiel; uebrige = Einwohner ohne Rang), befoerdert [ { name, beiname?, w?, rang } ] (nur wenn jemand aufstieg)
    tribut:    liste [ { volk, waren } ], waren (Summe), verfallen; volk = das Volk, wenn es nur eins ist, sonst null
    unterwerfung: volk, herr (KI-Völker untereinander)
    abfall:    volk */
export function berichte(z) { return JSON.parse(JSON.stringify(welt(z).berichte)); }
