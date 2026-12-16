/* Probespieler für „Imperium“ (Tempo-Messung, doku/tempo.md; Grundlage war der Langzeit-Probespieler der Langzeit-Prüfung).
   Spielt die echte Spiellogik (spielTakt) über ihre öffentlichen Funktionen – so, wie ein vernünftiger Mensch
   spielen würde. Enthält keine eigenen Spielregeln; alles, was er tut, geht über baue/legeWeg/saee/ernte/
   baueAus/baueForumAus/bildeAus/entlasse/schickeArmee/erfuelle/lehneAb/setzeBetrieb/reisseAb.

   Benutzt von test/tempo.test.js (Spielweise „senat“: folgt den Ersten Schritten des Senats). Kein eigener Aufruf. */

import { zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { baufeld, gebaeudeAuf, hatWeg, tuer, inKarte } from '../src/kern/raster.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../src/daten/forum.js';
import { EINHEITEN, EINHEITEN_IDS } from '../src/daten/einheiten.js';
import { VOLK } from '../src/daten/volk.js';
import { WELT, FORMATION_IDS } from '../src/daten/welt.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import {
  baue, reisseAb, legeWeg, kannWegLegen, kannAusbauen, baueAus, kannForumAusbauen, baueForumAus,
  brauchtWeg, hatLagerAnschluss, schliesseAn, amLagerNetz
} from '../src/dorf/bauen.js';
import { saee, ernte, feldZustand, betriebZustand, setzeBetrieb } from '../src/dorf/produktion.js';
import { kannAusbilden, bildeAus, entlasse, soldaten, soldatenGrenze, ausbildungsListe } from '../src/dorf/militaer.js';
import { einwohnerZahl, wohnplaetze, freieArbeiter } from '../src/dorf/einwohner.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { auftraege, erfuelle, lehneAb } from '../src/dorf/auftraege.js';
import { weltInfo, ueberfallInfo, verteidigungInfo, vorschauAngriff, schickeArmee } from '../src/welt/welt.js';
import { reserveVorschlag } from '../src/welt/kampf.js';

const TPT = TAKTE_PRO_TAG;

/* ------------------------------------------------------------------ Spielweisen
   schritt     Takte zwischen zwei Handgriffen (30 = alle 3 Sekunden ein Tipper)
   verwaltet   teilt die Arbeit von Hand ein: hält Betriebe an, die gerade nichts bringen (keine Zutat, Lager voll,
               Feld außerhalb der Saison), damit die Leute dorthin gehen, wo sie fehlen – Essen zuerst
   schlaeft    überspringt jede Nacht mit „Schlafen“ (zählt dann nicht als gespielte Zeit)
   plan1/2/3   Wunschliste je Forum-Stufe, der Reihe nach (nicht blockierend – wer sparen muss, reserviert)
   wachenFrueh so viele Wachen gleich nach der Kaserne
   mut         'gut' = greift nur an, wenn die Vorschau „gut“ sagt; 'mittel' = schon ab der Mitte der Spanne + 10 %
   heimwache   so viele Soldaten bleiben beim Feldzug daheim
   soldatenAus 'grenze' = bildet bis zur Obergrenze aus und nimmt dafür auch Arbeiter (nur Essen bleibt besetzt);
               'frei'   = nur freie Einwohner, und erst wenn der Plan keine Leute mehr braucht
   blind       'grenze'-Spieler ohne Rücksicht aufs Essen (für den Sackgassen-Versuch „alle sind Soldaten“)
   minimal     der „faule Spieler“: nur das Nötigste, keine Ausbauten der Betriebe, kein Dauerwachstum über den Plan hinaus
   geduld      wartet der Plan so viele Takte auf eine Ware, baut er den Betrieb dafür noch einmal */

const F1 = [['holzfaeller', 1], ['weizenfeld', 1], ['muehle', 1], ['baeckerei', 1], ['saegewerk', 1], ['haus', 3], ['saegewerk', 2], ['steinbruch', 1]];

export const STILE = {
  wirtschaft: {
    name: 'Wirtschaft zuerst', schritt: 30, geduld: 900, verwaltet: true, schlaeft: false, wachenFrueh: 3, mut: 'gut', heimwache: 0, soldatenAus: 'frei',
    plan1: [...F1, ['FORUM', 2]],
    plan2: [['taverne', 1], ['lehmgrube', 1], ['ziegelei', 1], ['steinbruch', 2], ['kaserne', 1], ['WACHEN', 3],
      ['lager', 2], ['marktplatz', 1], ['FORUM', 3], ['HAUSAUSBAU', 99]],
    plan3: [['steinmetz', 1], ['wachturm', 1], ['AUSBAU', 'kaserne', 2], ['steinmetz', 2], ['FORUM', 4], ['mine', 1], ['schmelze', 1], ['schmied', 1], ['AUSBAU', 'kaserne', 3], ['bogner', 1], ['AUSBAU', 'lager', 3], ['AUSBAU', 'taverne', 3],
      ['olivenhain', 1], ['oelpresse', 1], ['weinberg', 1], ['kelterei', 1], ['AUSBAU', 'wachturm', 2], ['WERKAUSBAU', 3], ['mine', 2], ['schmelze', 2], ['schmied', 2]]
  },
  militaer: {
    name: 'Militär zuerst', schritt: 30, geduld: 900, verwaltet: true, schlaeft: false, wachenFrueh: 99, mut: 'mittel', heimwache: 0, soldatenAus: 'grenze',
    plan1: [...F1, ['FORUM', 2]],
    plan2: [['kaserne', 1], ['WACHEN', 99], ['taverne', 1], ['lehmgrube', 1], ['ziegelei', 1], ['steinbruch', 2],
      ['FORUM', 3], ['marktplatz', 1], ['lager', 2], ['HAUSAUSBAU', 99]],
    plan3: [['steinmetz', 1], ['AUSBAU', 'kaserne', 2], ['wachturm', 1], ['steinmetz', 2], ['FORUM', 4], ['mine', 1], ['schmelze', 1], ['schmied', 1], ['AUSBAU', 'kaserne', 3], ['bogner', 1], ['mine', 2], ['schmelze', 2], ['schmied', 2],
      ['AUSBAU', 'lager', 3], ['AUSBAU', 'taverne', 3], ['WERKAUSBAU', 3]]
  },
  faul: {
    name: 'Fauler Spieler', schritt: 150, geduld: 1e9, verwaltet: false, schlaeft: true, wachenFrueh: 3, mut: 'gut', heimwache: 0, soldatenAus: 'frei', minimal: true,
    plan1: [...F1, ['FORUM', 2]],
    plan2: [['taverne', 1], ['lehmgrube', 1], ['ziegelei', 1], ['kaserne', 1], ['WACHEN', 3], ['FORUM', 3]],
    plan3: [['steinmetz', 1], ['FORUM', 4], ['mine', 1], ['schmelze', 1], ['schmied', 1]]
  }
};
/* Tempo-Auftrag (15.12.2026): der zielstrebige Anfänger folgt den Ersten Schritten des Senats, baut danach Kaserne,
   bildet Wachen aus, bis die Vorschau gegen den schwächsten Nachbarn „gut“ sagt (ZIELWACHEN), und baut nebenher
   Richtung Forum 3. Er teilt keine Arbeit von Hand ein (das tut ein Anfänger nicht). */
STILE.senat = {
  name: 'Senat folgen', engpassBis: 3, folgsam: true, pausiertVoll: true, felderTrotzdem: true, schritt: 30, geduld: 900, verwaltet: false, schlaeft: false, wachenFrueh: 3, mut: 'gut', heimwache: 0, soldatenAus: 'grenze',
  plan1: [['holzfaeller', 1], ['weizenfeld', 1], ['muehle', 1], ['baeckerei', 1], ['saegewerk', 1], ['haus', 3], ['saegewerk', 2], ['steinbruch', 1], ['holzfaeller', 2], ['FORUM', 2]],
  plan2: [['taverne', 1], ['kaserne', 1], ['lehmgrube', 1], ['ziegelei', 1], ['steinbruch', 2], ['FORUM', 3], ['ZIELWACHEN', 0], ['marktplatz', 1]],
  plan3: [['steinmetz', 1], ['FORUM', 4], ['mine', 1], ['schmelze', 1], ['schmied', 1]]
};
/* Wie „Senat folgen“, greift aber schon an, wenn die Vorschau „offen“ sagt und die eigene Stärke über der Mitte liegt */
STILE.mutig = { ...STILE.senat, name: 'Senat, mutig', mut: 'mittel' };
/* Der nachlässige Spieler: halb so viele Felder, keine Taverne, kümmert sich nicht um die Stimmung, tippt selten */
STILE.nachlaessig = { ...STILE.senat, name: 'nachlässig', schritt: 100, felderJe: 14, keineTaverne: true, keineStimmung: true,
  plan1: STILE.senat.plan1.filter(([t]) => t !== 'taverne') };
/* Sackgassen-Versuch: wie „Militär zuerst“, aber ohne Rücksicht aufs Essen und ohne Arbeit einzuteilen */
STILE.blind = { ...STILE.militaer, name: 'Alle zu den Waffen', verwaltet: false, blind: true };

/* ------------------------------------------------------------------ kleine Helfer */

const zahl = (z, typ, fertig = false) => { let n = 0; for (const g of z.gebaeude) if (g.typ === typ && (!fertig || g.status !== 'bau')) n++; return n; };
const imBau = (z, typ) => z.gebaeude.some(g => g.typ === typ && g.status === 'bau');
const unterWaffen = z => { let n = 0; for (const e of z.einwohner) if (e.rolle === 'soldat' || e.rolle === 'rekrut') n++; return n; };
const soldatenZahl = z => { const s = soldaten(z); let n = 0; for (const id in s) n += s[id]; return n; };
const unterwegs = z => (z.welt.feldzug ? z.welt.feldzug.leute.length : 0);
const zivilisten = z => { let n = 0; for (const e of z.einwohner) if ((e.rolle === 'arbeiter' || e.rolle === 'frei') && !e.fort) n++; return n; };

/* Offene Arbeitsplätze, die gerade niemand besetzt (fertige, nicht pausierte Betriebe). */
function offeneStellen(z) {
  let n = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (def.arbeitsplaetze && g.status === 'aktiv' && g.an !== false) n += Math.max(0, def.arbeitsplaetze - (g.arbeiter || []).length);
  }
  return n;
}
/* Arbeitsplätze, die mit den Baustellen und Ausbauten (wieder) dazukommen. */
function stellenImBau(z) {
  let n = 0;
  for (const g of z.gebaeude) if (g.status === 'bau' || (g.status === 'ausbau' && g.an !== false)) n += GEBAEUDE[g.typ].arbeitsplaetze || 0;
  return n;
}

/* ------------------------------------------------------------------ Bauplatz
   Dicht, aber begehbar: Grundfläche frei und ohne Straße, die eigene Tür-Kachel frei, keine fremde Tür zugebaut.
   Felder an den Rand (sie brauchen keine Straße), Häuser um Forum und Taverne, Betriebe südlich am Lager. */

function kandidaten(z, typ) {
  const def = GEBAEUDE[typ], f = baufeld(z);
  const tueren = new Set();
  for (const g of z.gebaeude) {
    const d = GEBAEUDE[g.typ];
    if (d.feld || (d.b === 1 && d.t === 1) || d.flach) continue;
    const t = tuer(g); tueren.add(t.kx + ',' + t.ky);
  }
  const klein = def.b === 1 && def.t === 1;
  const aus = [];
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
    let ok = true;
    for (let dy = 0; dy < def.t && ok; dy++) for (let dx = 0; dx < def.b; dx++) {
      const kx = x + dx, ky = y + dy;
      if (gebaeudeAuf(z, kx, ky) || hatWeg(z, kx, ky) || tueren.has(kx + ',' + ky)) { ok = false; break; }
    }
    if (!ok) continue;
    if (!def.feld && !klein && !def.flach) {
      const kx = x + Math.floor(def.b / 2), ky = y + def.t;
      if (!inKarte(kx, ky) || gebaeudeAuf(z, kx, ky)) continue;
    }
    aus.push({ x, y });
  }
  return aus;
}

function mitteVon(z, typen) {
  let x = 0, y = 0, n = 0;
  for (const g of z.gebaeude) if (typen.includes(g.typ)) { const d = GEBAEUDE[g.typ]; x += g.x + d.b / 2; y += g.y + d.t / 2; n++; }
  return n ? { x: x / n, y: y / n } : null;
}

function bewerte(z, typ, p, ort) {
  const def = GEBAEUDE[typ], f = baufeld(z);
  const mx = p.x + def.b / 2, my = p.y + def.t / 2;
  const ab = (o) => Math.hypot(mx - o.x, my - o.y);
  if (ort) return ab(ort);
  if (def.feld) {
    const rand = Math.min(p.x - f.x0, p.y - f.y0, f.x1 - (p.x + def.b - 1), f.y1 - (p.y + def.t - 1));
    return rand * 10 - ab({ x: 26, y: 26 });                     // an den Rand, weg vom Forum
  }
  if (typ === 'palisade' || typ === 'steinmauer' || typ === 'graben' || typ === 'tor') {
    const rand = Math.min(p.x - f.x0, p.y - f.y0, f.x1 - p.x, f.y1 - p.y);
    return rand * 100 + (p.y - f.y0) * 3 + (p.x - f.x0);
  }
  if (def.deko) return ab(mitteVon(z, ['haus']) || { x: 26, y: 24 });
  if (typ === 'haus') return ab(mitteVon(z, ['taverne', 'marktplatz']) || { x: 26, y: 22 });
  if (def.vergnuegen) return ab(mitteVon(z, ['haus']) || { x: 26, y: 24 });
  if (typ === 'kaserne' || typ === 'wachturm') return ab({ x: 26, y: 21 });
  if (typ === 'lager') return ab({ x: 21, y: 33 });
  return ab({ x: 26, y: 32 });                                   // Betriebe: am Lager und an der Startstraße
}

/* Baut typ am besten Platz. Betriebe mit Straßenpflicht werden gleich angeschlossen; geht das nicht, wird die
   Baustelle wieder abgebrochen (volle Rückgabe) und der nächste Platz versucht. → Gebäude oder null */
function baueIrgendwo(z, m, typ, ort) {
  const liste = kandidaten(z, typ).map(p => ({ p, w: bewerte(z, typ, p, ort) })).sort((a, b) => a.w - b.w);
  if (!liste.length) { m.keinPlatz[typ] = (m.keinPlatz[typ] || 0) + 1; return null; }
  for (let i = 0; i < Math.min(12, liste.length); i++) {
    const { p } = liste[i];
    const r = baue(z, typ, p.x, p.y);
    if (!r.ok) return null;
    if (!brauchtWeg(typ)) return r.gebaeude;
    if (schliesseAn(z, r.gebaeude) >= 0) return r.gebaeude;
    reisseAb(z, r.gebaeude.id);
  }
  m.keinPlatz[typ] = (m.keinPlatz[typ] || 0) + 1;
  return null;
}

/* ------------------------------------------------------------------ Arbeit einteilen (nur Spielweisen mit „verwaltet“)
   Welche Betriebe sollen gerade laufen? Jeder Betrieb, der etwas bringt (Zutat da, Erzeugnis unter dem Wunschvorrat,
   Feld in der Saison), der Wichtigkeit nach – so viele, wie Leute da sind. Der Rest wird angehalten, seine Arbeiter
   besetzen dann von selbst die wichtigeren Stellen (die Automatik des Spiels: Essen zuerst). */

const VORRAT = { holz: 250, stein: 200, ton: 80, bretter: 250, quader: 250, ziegel: 150, eisenerz: 40, eisen: 30, waffen: 60, bogen: 12, mehl: 80 };
const RANG = { taverne: 0, weizenfeld: 1, baeckerei: 2, muehle: 3, schmied: 5, schmelze: 5, mine: 5, saegewerk: 6, steinmetz: 6, ziegelei: 6,
  holzfaeller: 7, steinbruch: 7, lehmgrube: 7, bogner: 8, kelterei: 8, oelpresse: 8, weinberg: 8, olivenhain: 8 };

/* → { soll: Map(Gebäude → an?), noetig: Stellen aller sinnvollen Betriebe, essen: Stellen für Taverne und Brot } */
function arbeitsPlan(z) {
  const kap = kapazitaet(z), jz = zeitInfo(z).jahreszeit;
  const ziel = w => Math.min(VORRAT[w] ?? 1e9, kap);
  const liste = [];
  let ersterHolzfaeller = true;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def.arbeitsplaetze || g.status !== 'aktiv') continue;
    let noetig = true, rang = RANG[g.typ] ?? 9;
    const laeuft = g.an !== false;
    if (def.feld) {
      const f = g.feld, gesaet = !!(f && f.gesaet);
      noetig = gesaet ? f.wuchs < def.feld.reifNach : def.feld.saeenIn.includes(jz);
    } else if (g.typ === 'muehle') noetig = menge(z, 'weizen') >= (laeuft ? 2 : 10) && menge(z, 'mehl') < ziel('mehl');
    else if (g.typ === 'baeckerei') noetig = menge(z, 'mehl') >= (laeuft ? 2 : 10) && menge(z, 'holz') >= 1 && menge(z, 'brot') < kap;
    else if (def.rezepte) {
      noetig = def.rezepte.some(r => {
        for (const w in r.rein) if (menge(z, w) < r.rein[w] * (laeuft ? 1 : 6)) return false;
        for (const w in r.raus) if (menge(z, w) >= ziel(w) * (laeuft ? 1 : 0.7)) return false;
        return true;
      });
      if (g.typ === 'holzfaeller' && ersterHolzfaeller) { ersterHolzfaeller = false; rang = 4; if (menge(z, 'holz') < 60) noetig = true; }
    }
    liste.push({ g, noetig, rang, plaetze: def.arbeitsplaetze });
  }
  liste.sort((a, b) => a.rang - b.rang || a.g.id - b.g.id);
  let leute = zivilisten(z), noetig = 0, essen = 0;
  const soll = new Map();
  for (const e of liste) {
    if (!e.noetig) { soll.set(e.g, false); continue; }
    noetig += e.plaetze;
    if (e.rang <= 4) essen += e.plaetze;
    if (leute >= e.plaetze) { soll.set(e.g, true); leute -= e.plaetze; } else soll.set(e.g, false);
  }
  return { soll, noetig, essen, ueber: leute };
}

/* Ein Schalter je Handgriff: erst anhalten (macht Leute frei), dann anfahren. */
function verwalteArbeit(z, m) {
  const plan = m.arbeit;
  for (const [g, an] of plan.soll) if (!an && g.an !== false) { setzeBetrieb(z, g.id, false); return { art: 'pause', was: g.typ }; }
  for (const [g, an] of plan.soll) if (an && g.an === false) { setzeBetrieb(z, g.id, true); return { art: 'weiter', was: g.typ }; }
  return null;
}

/* ------------------------------------------------------------------ Wünsche */

/* Welcher Betrieb stellt eine Ware her – und liegt der Engpass vielleicht eine Stufe davor? */
const HERSTELLER = { holz: 'holzfaeller', stein: 'steinbruch', ton: 'lehmgrube', bretter: 'saegewerk', quader: 'steinmetz', ziegel: 'ziegelei',
  eisenerz: 'mine', eisen: 'schmelze', waffen: 'schmied', bogen: 'bogner', mehl: 'muehle', brot: 'baeckerei' };
function engpassBetrieb(z, ware, tiefe = 0) {
  const typ = HERSTELLER[ware];
  if (!typ || tiefe > 3) return null;
  for (const g of z.gebaeude) {
    if (g.typ !== typ || g.status !== 'aktiv') continue;
    const b = betriebZustand(z, g);
    if (b.grund === 'keine-arbeiter') return null;                 // es fehlen Leute, nicht Betriebe
    if (b.grund === 'fehlt-ware' && b.fehlt && b.fehlt.length) return engpassBetrieb(z, b.fehlt[0], tiefe + 1) || typ;
  }
  return typ;
}

/* Beste Einheit, die gerade ausgebildet werden kann: Speerträger vor Bogenschütze vor Wache. */
function waehleEinheit(z) {
  if (z.forum.stufe >= 4) {
    if (menge(z, 'waffen') >= 1) return 'speertraeger';
    if (menge(z, 'bogen') >= 1) return 'bogenschuetze';
  }
  return 'wache';
}

/* Was der Spieler gerade gern täte, in der Reihenfolge der Wichtigkeit.
   Jeder Wunsch: { id, art, kosten, tu() → true/false, spart (reserviert seine Kosten, solange er nicht bezahlbar ist),
                   sperre (Grund, warum es gerade gar nicht geht), danach() } */
function wuensche(z, m) {
  const stil = m.stil, W = [];
  const F = z.forum.stufe, pop = einwohnerZahl(z), plaetze = wohnplaetze(z);
  const frei = freieArbeiter(z), offen = offeneStellen(z) + stellenImBau(z);
  const info = zufriedenheitInfo(z);
  const sold = unterWaffen(z) + unterwegs(z);
  /* wirklich frei: ohne Arbeit und von keinem laufenden oder entstehenden Betrieb gebraucht.
     Wer die Arbeit von Hand einteilt, rechnet mit allen, die über die sinnvollen Betriebe hinaus da sind. */
  const uebrig = m.arbeit ? m.arbeit.ueber - stellenImBau(z) : frei - offen;
  const bauWunsch = (typ, opt = {}) => {
    const def = GEBAEUDE[typ];
    if (def.abForum > F) return;
    if (def.einmalig && zahl(z, typ) > 0) return;
    const w = { id: 'bau:' + typ, art: 'bau', kosten: def.kosten, tu: () => !!baueIrgendwo(z, m, typ, opt.ort), spart: true, ...opt };
    /* Kein neuer Betrieb, wenn niemand frei ist, der dort arbeiten könnte (außer es ist ausdrücklich verlangt) */
    if (def.arbeitsplaetze && !opt.trotzdem && !stil.felderTrotzdem && uebrig < def.arbeitsplaetze) w.sperre = 'arbeiter';
    W.push(w);
  };
  const ausbauWunsch = (g, opt = {}) => {
    const p = kannAusbauen(z, g.id);
    if (!p.ok && p.grund !== 'zu-teuer') return false;
    const kosten = GEBAEUDE[g.typ].stufen[g.stufe - 1].kosten;
    W.push({ id: 'ausbau:' + g.typ, art: 'ausbau', kosten, tu: () => baueAus(z, g.id).ok, spart: true, ...opt });
    return true;
  };
  const ausbildWunsch = (einheit, id, opt = {}) => W.push({ id: id || 'ausbildung:' + einheit, art: 'ausbildung', kosten: EINHEITEN[einheit].kosten, tu: () => bildeAus(z, einheit).ok, ...opt });
  const kaserneDa = z.gebaeude.some(g => g.typ === 'kaserne' && g.status !== 'bau');
  const essenStellen = m.arbeit ? m.arbeit.essen : 6;

  /* --- 1. Überfall angekündigt: Wachen, so viel geht */
  const u = ueberfallInfo(z);
  if (u && kaserneDa && verteidigungInfo(z).wert < u.staerkeBis) {
    const p = kannAusbilden(z, 'wache');
    if (p.ok || p.grund === 'zu-teuer') ausbildWunsch('wache', 'wache:ueberfall', { spart: true });
  }

  /* --- 2. Wohnraum: immer mindestens ein Platz frei, sonst kommt niemand */
  const hausImBau = imBau(z, 'haus');
  if (plaetze - pop <= 1 && !hausImBau) {
    const alt = F >= 2 && (!stil.minimal || m.keinPlatz.haus) ? z.gebaeude.find(g => g.typ === 'haus' && g.status === 'aktiv' && g.stufe === 1) : null;
    if (alt && !z.gebaeude.some(g => g.typ === 'haus' && g.status === 'ausbau') && kannAusbauen(z, alt.id).ok) ausbauWunsch(alt);
    else bauWunsch('haus');
  }

  /* --- 3. Essen: Felder nach Kopfzahl, dazu Mühlen und Bäckereien */
  const koepfe = pop + unterwegs(z);
  const felder = zahl(z, 'weizenfeld');
  const felderSoll = Math.max(1, Math.ceil((koepfe + 2) / (stil.felderJe || 7)));
  if (felder < felderSoll && felder === zahl(z, 'weizenfeld', true)) bauWunsch('weizenfeld', { trotzdem: stil.felderTrotzdem || felder < Math.ceil(koepfe / 9) });
  if (zahl(z, 'muehle') >= 1 && zahl(z, 'muehle') < Math.ceil(felder / 4) && !imBau(z, 'muehle')) bauWunsch('muehle', { trotzdem: true });
  if (zahl(z, 'baeckerei') >= 1 && zahl(z, 'baeckerei') < Math.ceil(felder / 3) && !imBau(z, 'baeckerei')) bauWunsch('baeckerei', { trotzdem: true });

  /* --- 4. Stimmung: was am tiefsten steht, wird behoben (nur wenn der Zuzug in Gefahr ist) */
  if (!stil.keineStimmung && info.soll.wert < VOLK.zuzug.ab + 6 && zahl(z, 'taverne', true)) {
    const s = info.soll;
    if (s.vergnuegen < 100 && s.vergnuegen <= s.sicherheit && s.vergnuegen <= s.essen) {
      const tav = z.gebaeude.find(g => g.typ === 'taverne' && g.status === 'aktiv' && g.stufe < 3);
      if (F >= 2 && !zahl(z, 'marktplatz')) bauWunsch('marktplatz');
      else if (info.zahlen && info.zahlen.haeuserOhneVergnuegen > 0 && !imBau(z, 'taverne') && zahl(z, 'taverne') < 4) {
        const h = [...z.gebaeude].reverse().find(g => g.typ === 'haus');
        bauWunsch('taverne', { trotzdem: true, ort: { x: h.x + 1.5, y: h.y + 1.5 } });
      } else if (!(tav && !stil.minimal && ausbauWunsch(tav)) && zahl(z, 'zypresse') < 8) bauWunsch('zypresse');
    } else if (s.sicherheit < 100 && s.sicherheit <= s.vergnuegen && s.sicherheit <= s.essen) {
      if (kaserneDa && kannAusbilden(z, 'wache').ok && frei > 0) ausbildWunsch(waehleEinheit(z), 'wache:sicherheit');
      else if (F >= 2 && !imBau(z, 'wachturm') && zahl(z, 'wachturm') < 4) bauWunsch('wachturm');
      else if (F < 2 && zahl(z, 'palisade') < 16) bauWunsch('palisade');
    }
  }

  /* --- 5. Der Plan der Spielweise */
  /* folgsam: Solange die Ersten Schritte laufen, baut er nur, was der Senat gerade verlangt (Abschnitt 6) – den Plan
     erst ab dem letzten Schritt (Forum ausbauen). */
  const ersterSchritt = m.auftraege.find(a => a.schritt && !a.ablehnbar);
  const folgt = stil.folgsam && ersterSchritt && ersterSchritt.schluessel !== 'es-forum';
  const plan = folgt ? [] : [...stil.plan1, ...(F >= 2 ? stil.plan2 : []), ...(F >= 3 ? stil.plan3 : [])];
  let planOffen = 0;
  for (const [was, n, n2] of plan) {
    if (was === 'FORUM') {
      if (F >= n || F >= FORUM_MAX) continue;
      const p = kannForumAusbauen(z);
      if (p.ok || p.grund === 'zu-teuer') { planOffen++; W.push({ id: 'forum:' + n, art: 'forum', kosten: FORUM[F].kosten, tu: () => baueForumAus(z).ok, spart: true }); }
      else if (p.grund === 'im-bau') planOffen++;
      continue;
    }
    if (was === 'WACHEN') {
      if (!kaserneDa) continue;
      const soll = Math.min(n, soldatenGrenze(z) + unterwegs(z));
      if (sold >= soll || ausbildungsListe(z).length >= 3) continue;
      if (unterWaffen(z) >= soldatenGrenze(z)) continue;
      if (stil.soldatenAus === 'frei' && frei === 0 && sold >= stil.wachenFrueh) continue;
      /* Arbeiter nur abziehen, solange Taverne und Brot besetzt bleiben und zwei für Holz und Bretter */
      if (!stil.blind && frei === 0 && zivilisten(z) - 1 < essenStellen + 2) { W.push({ id: 'ausbildung', art: 'ausbildung', kosten: {}, tu: () => false, sperre: 'arbeiter' }); planOffen++; continue; }
      const einheit = waehleEinheit(z);
      const p = kannAusbilden(z, einheit);
      if (!(p.ok || p.grund === 'zu-teuer')) continue;
      planOffen++;
      ausbildWunsch(einheit, null, { spart: sold < 7 });
      continue;
    }
    if (was === 'ZIELWACHEN') {
      /* so viele, bis die Vorschau gegen den schwächsten Nachbarn „gut“ sagt (zählt Rekruten mit) */
      if (!kaserneDa || ausbildungsListe(z).length >= 3 || unterWaffen(z) >= soldatenGrenze(z)) { if (kaserneDa && !m.zielErreicht) planOffen++; continue; }
      if (zielGut(z, m)) { m.zielErreicht = true; continue; }
      if (!stil.blind && freieArbeiter(z) === 0 && zivilisten(z) - 1 < essenStellen) { W.push({ id: 'ausbildung', art: 'ausbildung', kosten: {}, tu: () => false, sperre: 'arbeiter' }); planOffen++; continue; }
      const einheit = waehleEinheit(z);
      const p = kannAusbilden(z, einheit);
      if (!(p.ok || p.grund === 'zu-teuer')) continue;
      planOffen++;
      ausbildWunsch(einheit, null, { spart: true });
      continue;
    }
    if (was === 'AUSBAU') {
      const g = z.gebaeude.find(g => g.typ === n && g.stufe < n2 && g.status === 'aktiv');
      if (g && ausbauWunsch(g)) planOffen++;
      continue;
    }
    if (was === 'HAUSAUSBAU') {
      if (z.gebaeude.some(g => g.typ === 'haus' && g.status === 'ausbau')) continue;
      const g = z.gebaeude.find(g => g.typ === 'haus' && g.stufe === 1 && g.status === 'aktiv');
      if (g && plaetze - pop <= 3 && ausbauWunsch(g, { spart: false })) planOffen++;
      continue;
    }
    if (was === 'WERKAUSBAU') {
      /* Betriebe ausbauen, die gerade laufen (mehr Ausstoß ohne mehr Leute) – einer nach dem anderen */
      if (z.gebaeude.some(o => o.status === 'ausbau' && GEBAEUDE[o.typ].rezepte)) continue;
      const g = z.gebaeude.find(g => GEBAEUDE[g.typ].rezepte && g.status === 'aktiv' && g.an !== false && g.stufe < Math.min(n, F) && (g.arbeiter || []).length > 0 && kannAusbauen(z, g.id).grund !== 'hoechste-stufe' && kannAusbauen(z, g.id).grund !== 'nicht-moeglich');
      if (g && ausbauWunsch(g, { spart: false })) planOffen++;
      continue;
    }
    if (zahl(z, was) >= n) continue;
    if (GEBAEUDE[was].abForum > F) continue;
    planOffen++;
    if (zahl(z, was) > zahl(z, was, true)) continue;             // einer ist schon im Bau: erst abwarten
    bauWunsch(was, { trotzdem: stil.felderTrotzdem || F1.some(([t, k]) => t === was && k >= n) });
  }
  m.planOffen = planOffen;

  /* --- 5b. Engpass: Worauf wartet der Plan schon länger? Davon noch einen Betrieb (wenn jemand frei ist) */
  if (m.engpass && z.zeit.takt - m.engpass.seit > stil.geduld) {
    const typ = engpassBetrieb(z, m.engpass.ware);
    if (typ && GEBAEUDE[typ].abForum <= F && zahl(z, typ) < (stil.engpassBis || 5) && zahl(z, typ) === zahl(z, typ, true)) bauWunsch(typ, { spart: false, danach: () => { m.engpass.seit = z.zeit.takt; } });
  }

  /* --- 6. Was der Senat verlangt (Bauaufträge) */
  for (const a of m.auftraege) {
    if (a.art !== 'bauen' || a.erfuellbar) continue;
    for (const ziel of a.ziele) {
      if (ziel.erreicht || !ziel.typ) continue;
      const def = GEBAEUDE[ziel.typ];
      if (!def || def.abForum > F) continue;
      if (a.schluessel === 's-hausstufe') {
        const g = z.gebaeude.find(g => g.typ === 'haus' && g.stufe === 1 && g.status === 'aktiv');
        if (g && !z.gebaeude.some(g => g.typ === 'haus' && g.status === 'ausbau')) ausbauWunsch(g, { spart: false });
        continue;
      }
      if (imBau(z, ziel.typ)) continue;
      if (stil.keineTaverne && ziel.typ === 'taverne') continue;
      if (ziel.typ === 'steinmauer' && menge(z, 'quader') < 60) continue;
      bauWunsch(ziel.typ, { spart: false, senat: true });
    }
    if (a.schluessel === 's-deko' && !a.ziele[0].erreicht) bauWunsch('busch', { spart: false });
    if (a.schluessel === 'es-strasse' && a.ziele.some(zl => !zl.erreicht)) W.push({ id: 'strasse', art: 'bau', kosten: {}, tu: () => legeEinStueck(z) });
  }

  /* --- 7. Dauerziele nach dem Plan: wachsen, solange Platz ist */
  const planDurch = F >= FORUM_MAX && planOffen === 0;
  if (planDurch) m.planFertigSeit ??= z.zeit.takt;
  if (planDurch && !stil.minimal) {
    if (!hausImBau && plaetze - pop <= 3) bauWunsch('haus', { spart: false });
    const g = z.gebaeude.find(g => g.typ === 'haus' && g.stufe === 1 && g.status === 'aktiv');
    if (g && !z.gebaeude.some(g => g.typ === 'haus' && g.status === 'ausbau')) ausbauWunsch(g, { spart: false });
  }
  /* Lager, wenn Ernte oder Tribut nicht mehr hineinpassen */
  if (m.lagerVoll > 0 && !imBau(z, 'lager') && !z.gebaeude.some(g => g.typ === 'lager' && g.status === 'ausbau')) {
    const l = stil.minimal ? null : z.gebaeude.find(g => g.typ === 'lager' && g.stufe < Math.min(3, F) && g.status === 'aktiv');
    const fertig = () => { m.lagerVoll = 0; };
    if (!(l && ausbauWunsch(l, { spart: false, danach: fertig })) && zahl(z, 'lager') < 4) bauWunsch('lager', { spart: false, danach: fertig });
  }

  /* --- 8. Armee: weiter ausbilden, Wachen gegen Bessere tauschen */
  if (kaserneDa && ausbildungsListe(z).length < 3 && !(stil.plan2.some(([w]) => w === 'ZIELWACHEN') && !m.feldzuege)) {
    const grenze = soldatenGrenze(z), daheim = unterWaffen(z);
    const einheit = waehleEinheit(z);
    const planBrauchtLeute = W.some(w => w.sperre === 'arbeiter' && !w.senat && w.id !== 'ausbildung');
    const essenSicher = stil.blind || zivilisten(z) - 1 >= essenStellen + (stil.soldatenAus === 'grenze' ? 2 : 5);
    /* Wer dem Senat folgt, zieht niemanden aus den Betrieben ab, solange das Forum auf eine Ware wartet,
       und lässt Neue zuerst die leeren Betriebe besetzen (sonst steht die Ziegelei leer) */
    const darf = stil.folgsam && frei <= offen && F < 3 ? false : frei > 0 ? (stil.soldatenAus === 'grenze' || !planBrauchtLeute || planDurch) : (essenSicher && (stil.soldatenAus === 'grenze' || planDurch));
    if (daheim < grenze && darf && !(stil.minimal && sold >= 12)) {
      const p = kannAusbilden(z, einheit);
      if (p.ok || p.grund === 'zu-teuer') ausbildWunsch(einheit);
    } else if (daheim >= grenze && einheit !== 'wache' && soldaten(z).wache > 0 && ausbildungsListe(z).length === 0 && bezahlbar(z, EINHEITEN[einheit].kosten)) {
      W.push({ id: 'tausch:wache→' + einheit, art: 'ausbildung', kosten: EINHEITEN[einheit].kosten, tu: () => entlasse(z, 'wache').ok && bildeAus(z, einheit).ok });
    }
  }
  return W;
}

/* Würde die Armee samt Rekruten den schwächsten erreichbaren Nachbarn laut Vorschau sicher schlagen? */
function zielGut(z, m) {
  if (z.welt.feldzug) return true;
  const trupps = { ...soldaten(z) };
  for (const a of ausbildungsListe(z)) trupps[a.einheit] = (trupps[a.einheit] || 0) + 1;
  for (const id in trupps) if (!trupps[id]) delete trupps[id];
  if (!Object.keys(trupps).length) return false;
  for (const v of weltInfo(z).voelker) {
    if (!v.angreifbar) continue;
    for (const f of FORMATION_IDS) { const p = vorschauAngriff(z, v.id, trupps, f); if (p.chance === 'gut') return true; }
  }
  return false;
}

function bezahlbar(z, kosten) { for (const ware in kosten) if (menge(z, ware) < kosten[ware]) return false; return true; }

/* Ein Stück Straße neben das Netz (für den Senatsschritt „Straßen anlegen“). */
function legeEinStueck(z) {
  const f = baufeld(z);
  for (let y = f.y0; y <= f.y1; y++) for (let x = f.x0; x <= f.x1; x++) {
    if (!kannWegLegen(z, x, y).ok) continue;
    if (amLagerNetz(z, x + 1, y) || amLagerNetz(z, x - 1, y) || amLagerNetz(z, x, y + 1) || amLagerNetz(z, x, y - 1)) return legeWeg(z, x, y).ok;
  }
  return false;
}

/* ------------------------------------------------------------------ Routine: Aufträge, Felder, Betriebe */

const GRUNDRESERVE = { holz: 30, stein: 15, bretter: 10 };

function routine(z, m, reserviert) {
  const stil = m.stil, pop = einwohnerZahl(z);
  /* Aufträge abholen; Lieferungen nur aus dem Überschuss */
  for (const a of m.auftraege) {
    if (!a.erfuellbar) continue;
    if (a.art === 'liefern') {
      let ok = true;
      for (const ziel of a.ziele) {
        if (!ziel.ware) continue;
        const naechstesForum = FORUM[z.forum.stufe] && FORUM[z.forum.stufe].kosten || {};
        const behalten = (naechstesForum[ziel.ware] || 0) + (reserviert[ziel.ware] || 0) + (ziel.ware === 'brot' ? pop * 3 : (GRUNDRESERVE[ziel.ware] || 0));
        if (menge(z, ziel.ware) - ziel.soll < behalten) ok = false;
      }
      if (!ok) continue;
    }
    const r = erfuelle(z, a.id);
    if (r.ok) return { art: 'auftrag', was: a.schluessel, belohnung: r.belohnung };
  }
  /* Lieferaufträge, die seit zwei Tagen nicht zu schaffen sind, ablehnen */
  for (const a of m.auftraege) {
    if (!a.ablehnbar || a.erfuellbar || z.zeit.takt - a.seit < 2 * TPT) continue;
    if (a.art === 'liefern' && lehneAb(z, a.id).ok) return { art: 'ablehnen', was: a.schluessel };
  }
  /* Felder: ernten und säen */
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def.feld || g.status !== 'aktiv') continue;
    const f = feldZustand(z, g);
    if (f.kannErnten) {
      const e = ernte(z, g.id);
      if (e.ok) { if (e.rest > 0) m.lagerVoll++; return { art: 'ernte', was: e.ware, menge: e.menge }; }
    } else if (f.phase === 'reif' && f.grund === 'lager-voll') m.lagerVoll++;
    if (f.kannSaeen && saee(z, g.id).ok) return { art: 'saat', was: g.typ };
  }
  /* Arbeit einteilen */
  if (stil.verwaltet) { const t = verwalteArbeit(z, m); if (t) return t; }
  /* Leichte Verwaltung (wie ein Anfänger, der das Zeichen „Lager voll“ sieht): Betrieb mit vollem Lager anhalten,
     damit sein Arbeiter woanders hilft; wieder anschalten, wenn wieder Platz ist. */
  if (stil.pausiertVoll) {
    const kap = kapazitaet(z);
    for (const g of z.gebaeude) {
      const def = GEBAEUDE[g.typ];
      if (!def.rezepte || g.status !== 'aktiv') continue;
      if (g.an === false) {
        const raus = Object.keys(def.rezepte[0].raus);
        if (raus.every(w => menge(z, w) < kap * 0.7)) { setzeBetrieb(z, g.id, true); return { art: 'weiter', was: g.typ }; }
      } else if (betriebZustand(z, g).grund === 'lager-voll') { setzeBetrieb(z, g.id, false); return { art: 'pause', was: g.typ }; }
    }
  }
  /* Betriebe ohne Straße wieder anschließen (kann nach einem Bau nötig werden) */
  for (const g of z.gebaeude) {
    if (g.status !== 'bau' && brauchtWeg(g.typ) && !hatLagerAnschluss(z, g) && schliesseAn(z, g) > 0) return { art: 'strasse', was: g.typ };
  }
  return null;
}

/* Feldzug: das schwächste angreifbare Volk, beste Formation, alle Soldaten (bis auf die Heimwache). */
function feldzug(z, m) {
  const stil = m.stil;
  if (z.forum.stufe < WELT.feldzug.abForum || z.welt.feldzug) return null;
  const s = soldaten(z), gesamt = soldatenZahl(z);
  if (gesamt - stil.heimwache < 3) { m.feldzugGrund = 'keine-armee'; return null; }
  if (ueberfallInfo(z)) { m.feldzugGrund = 'ueberfall-droht'; return null; }
  const trupps = {};
  let rest = stil.heimwache;
  for (const id of EINHEITEN_IDS) { const daheim = Math.min(rest, s[id]); rest -= daheim; if (s[id] - daheim > 0) trupps[id] = s[id] - daheim; }
  let best = null, offen = 0;
  for (const v of weltInfo(z).voelker) {
    if (!v.angreifbar) continue;
    offen++;
    for (const f of FORMATION_IDS) {
      const p = vorschauAngriff(z, v.id, trupps, f);
      if (!p.ok) continue;
      const mitte = (p.gegnerVon + p.gegnerBis) / 2;
      const reicht = stil.mut === 'gut' ? p.chance === 'gut' : p.eigene >= mitte * 1.1;
      const w = { volk: v.id, formation: f, p, reicht, quote: p.eigene / p.gegnerBis };
      if (!best || (w.reicht && !best.reicht) || (w.reicht === best.reicht && w.quote > best.quote)) best = w;
    }
  }
  if (!best) { m.feldzugGrund = offen ? 'kein-ziel' : 'alle-nachbarn-tributpflichtig'; return null; }
  m.naechstesZiel = { volk: best.volk, eigene: best.p.eigene, von: best.p.gegnerVon, bis: best.p.gegnerBis, chance: best.p.chance };
  if (!best.reicht) { m.feldzugGrund = 'armee-zu-schwach'; return null; }
  /* Proviant: volles Brot mitgeben und das Dorf nicht leer essen; im Winter nur zu Nachbarn */
  if (best.p.proviant.vorhanden < best.p.proviant.bedarf + einwohnerZahl(z) * 2) { m.feldzugGrund = 'brot-fuer-proviant'; return null; }
  if (best.p.proviant.winter && best.p.reisetage > 1) { m.feldzugGrund = 'winter'; return null; }
  const reserve = reserveVorschlag(trupps);
  const r = schickeArmee(z, { ziel: best.volk, trupps, formation: best.formation, reserve });
  if (!r.ok) { m.feldzugGrund = 'abgelehnt:' + r.grund; return null; }
  m.feldzugGrund = null; m.feldzuege = (m.feldzuege || 0) + 1;
  return { art: 'feldzug', was: best.volk, formation: best.formation, soldaten: best.p.soldaten, trupps, eigene: best.p.eigene, gegner: [best.p.gegnerVon, best.p.gegnerBis], chance: best.p.chance, tage: best.p.reisetage };
}

/* ------------------------------------------------------------------ Ein Handgriff */

/** Ein Handgriff des Spielers. → { tat: { art, was, … } } oder { wartet: [ { id, grund } ], planDurch } */
export function handgriff(z, m) {
  m.auftraege = auftraege(z);
  m.arbeit = m.stil.verwaltet ? arbeitsPlan(z) : null;
  const W = wuensche(z, m);

  /* Was die wichtigen Wünsche reservieren (Lieferaufträge achten diese Reserve) */
  const reserviert = {};
  for (const w of W) {
    if (w.sperre || !w.spart) continue;
    let fehlt = false;
    for (const ware in w.kosten) if (menge(z, ware) - (reserviert[ware] || 0) < w.kosten[ware]) { fehlt = true; break; }
    if (fehlt) for (const ware in w.kosten) reserviert[ware] = (reserviert[ware] || 0) + w.kosten[ware];
  }
  let tat = routine(z, m, reserviert);
  const wartet = [];
  if (!tat) {
    for (const k in reserviert) delete reserviert[k];
    for (const w of W) {
      if (w.sperre) { wartet.push({ id: w.id, grund: w.sperre }); continue; }
      let fehlt = null;
      for (const ware in w.kosten) if (menge(z, ware) - (reserviert[ware] || 0) < w.kosten[ware]) { fehlt = ware; break; }
      if (!fehlt) {
        if (w.tu()) { if (w.danach) w.danach(); tat = { art: w.art, was: w.id }; break; }
        wartet.push({ id: w.id, grund: 'platz' });
        continue;
      }
      wartet.push({ id: w.id, grund: 'ware:' + fehlt });
      if (w.spart) for (const ware in w.kosten) reserviert[ware] = (reserviert[ware] || 0) + w.kosten[ware];
    }
  }
  if (!tat) tat = feldzug(z, m);
  if (tat) return { tat };
  const erste = wartet.find(w => w.grund.startsWith('ware:'));
  if (erste) { const ware = erste.grund.slice(5); if (!m.engpass || m.engpass.ware !== ware) m.engpass = { ware, seit: z.zeit.takt }; } else m.engpass = null;
  if (z.welt.feldzug) wartet.push({ id: 'feldzug', grund: 'armee-unterwegs' });
  else if (m.feldzugGrund) wartet.push({ id: 'feldzug', grund: m.feldzugGrund });
  return { wartet, planDurch: z.forum.stufe >= FORUM_MAX && m.planOffen === 0 };
}

export function neuerBot(stilName) {
  const stil = STILE[stilName];
  if (!stil) throw new Error('Unbekannte Spielweise ' + stilName);
  return { stil, stilName, auftraege: [], keinPlatz: {}, lagerVoll: 0, planOffen: 0, feldzugGrund: null, naechstesZiel: null, arbeit: null, engpass: null };
}

export { zahl, offeneStellen, stellenImBau, soldatenZahl, unterWaffen, unterwegs, zivilisten, baueIrgendwo, engpassBetrieb, waehleEinheit, feldzug, bezahlbar, TPT };
