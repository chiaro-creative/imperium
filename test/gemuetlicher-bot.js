/* Der gemütliche Spieler (KONZEPT 15.1): spielt so, wie der Besitzer Fassung 13 gespielt hat. Anders als der
   Senats-Spieler aus tempo-bot.js kennt er keine beste Reihenfolge:
     – er baut alles, sobald es frei wird (je Gebäude der Stufe eins), und erst danach das Forum,
     – er tut alle zehn Sekunden einen Handgriff und liest nach jeder neuen Forum-Stufe eine Minute,
     – er schaut nur alle Minute nach seinen Feldern,
     – er erfüllt nur etwa die Hälfte der Aufträge, die anderen lehnt er ab,
     – er teilt keine Arbeit ein und bildet nur Leute aus, die ohne Arbeit sind.
   „vorsorge“: true = er legt Felder nach Kopfzahl an (so, wie es die Hilfe rät); false = er baut ein Feld erst, wenn das
   Brot knapp wird. Enthält keine Spielregeln; alles geht über die öffentlichen Funktionen des Spiels.

   spieleGemuetlich(saat, { tage, vorsorge, saatAuto }) → Messwerte (siehe unten). Tests: test/balance-15.test.js. */

import { neuerZustand } from '../src/kern/zustand.js';
import { spielTakt } from '../src/kern/spiel.js';
import { zeitInfo, TAKTE_PRO_TAG as TPT } from '../src/kern/zeit.js';
import { baufeld } from '../src/kern/raster.js';
import { bus } from '../src/kern/bus.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../src/daten/forum.js';
import { EINHEITEN } from '../src/daten/einheiten.js';
import { VOLK } from '../src/daten/volk.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import { kannAusbauen, baueAus, kannForumAusbauen, baueForumAus, brauchtWeg, hatLagerAnschluss, schliesseAn, legeWeg, baue, schliesseAlleAn } from '../src/dorf/bauen.js';
import { saee, ernte, feldZustand, kannSaeen } from '../src/dorf/produktion.js';
import { wahlListe, setzeRezept } from '../src/dorf/ausbau.js';
import { kannAusbilden, bildeAus, soldatenGrenze, ausbildungsListe } from '../src/dorf/militaer.js';
import { einwohnerZahl, wohnplaetze, freieArbeiter } from '../src/dorf/einwohner.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { auftraege, erfuelle, lehneAb } from '../src/dorf/auftraege.js';
import { zahl, offeneStellen, stellenImBau, unterWaffen, unterwegs, baueIrgendwo, engpassBetrieb, waehleEinheit, feldzug } from './tempo-bot.js';

const SCHRITT = 100, LESEN = 600, FELDRUNDE = 600;
const imBau = (z, typ) => z.gebaeude.some(g => g.typ === typ && g.status === 'bau');
const wuerfel = n => ((n * 2654435761) >>> 0) / 4294967296;              // fester Würfel je Nummer

/* Vergleichswerte der Wirtschaft: die Wahl an Weide, Mine und Schmied, wie ein Spieler sie stellt, der von jedem eins will */
const WAHL_FOLGE = { weide: [1, 0, 3, 2], mine: [0, 1], schmied: [0, 1] };

function fehltNur(z, kosten) {
  const aus = [];
  for (const w in kosten) if (menge(z, w) < kosten[w]) aus.push(w);
  return aus;
}

/* Wünsche in seiner Reihenfolge: [{ id, kosten, tu }] */
function wuensche(z, m) {
  const W = [], F = z.forum.stufe, pop = einwohnerZahl(z), koepfe = pop + unterwegs(z);
  const bau = (typ, ort) => W.push({ id: 'bau:' + typ, kosten: GEBAEUDE[typ].kosten, tu: () => !!baueWahl(z, m, typ, ort) });
  const ausbau = (g, id) => { const p = kannAusbauen(z, g.id); if (p.ok || p.grund === 'zu-teuer') W.push({ id: id || 'ausbau:' + g.typ, kosten: GEBAEUDE[g.typ].stufen[g.stufe - 1].kosten, tu: () => baueAus(z, g.id).ok }); };
  const frei = freieArbeiter(z) - offeneStellen(z) - stellenImBau(z);

  /* 1. Wohnraum: voll → Haus; gibt es fünf Häuser, baut er lieber eins aus */
  if (wohnplaetze(z) - pop <= 2 && !imBau(z, 'haus') && !z.gebaeude.some(g => g.typ === 'haus' && g.status === 'ausbau')) {
    const alt = z.gebaeude.filter(g => g.typ === 'haus' && g.status === 'aktiv').sort((a, b) => a.stufe - b.stufe).find(g => { const p = kannAusbauen(z, g.id); return p.ok || p.grund === 'zu-teuer'; });
    if (alt && zahl(z, 'haus') >= 5) ausbau(alt);
    if (!alt || zahl(z, 'haus') < 5 || m.wartetHaus > 4) bau('haus');
    m.wartetHaus = (m.wartetHaus || 0) + 1;
  } else m.wartetHaus = 0;

  /* 2. Essen */
  const felder = zahl(z, 'weizenfeld'), winter = zeitInfo(z).jahreszeit === 3;
  const brotTage = (menge(z, 'brot') + 1.5 * menge(z, 'mehl')) / Math.max(1, koepfe);
  /* ohne Vorsorge: erst wenn das Brot fast aus ist, ein Feld dazu – und dann wartet er vier Tage, ob es reicht */
  if (!m.vorsorge && brotTage < 1.5 && z.zeit.takt > 6 * TPT && !(z.zeit.takt - m.feldSeit < 4 * TPT)) { m.feldMehr = felder + 1; m.feldSeit = z.zeit.takt; }
  const felderSoll = m.vorsorge ? Math.ceil(koepfe / m.jeFeld) : m.feldMehr || 1;
  if (felder < felderSoll && !imBau(z, 'weizenfeld') && !winter) bau('weizenfeld');
  if (felder && zahl(z, 'muehle') < Math.ceil(felder / 4) && !imBau(z, 'muehle')) bau('muehle');
  if (felder && zahl(z, 'baeckerei') < Math.ceil(felder / 3) && !imBau(z, 'baeckerei')) bau('baeckerei');

  /* 3. Stimmung, wenn der Zuzug stockt */
  const info = zufriedenheitInfo(z), s = info.soll;
  if (s.wert < VOLK.zuzug.ab + 6) {
    if (s.vergnuegen <= s.sicherheit && s.vergnuegen <= s.essen) {
      if (F >= GEBAEUDE.taverne.abForum && info.zahlen.haeuserOhneVergnuegen > 0 && !imBau(z, 'taverne') && zahl(z, 'taverne') < 4) {
        const h = [...z.gebaeude].reverse().find(g => g.typ === 'haus'); bau('taverne', { x: h.x + 1.5, y: h.y + 1.5 });
      } else if (zahl(z, 'busch') < 8) bau('busch');
    } else if (s.sicherheit <= s.essen) {
      if (F >= GEBAEUDE.wachturm.abForum && !imBau(z, 'wachturm') && zahl(z, 'wachturm') < 5) bau('wachturm');
      else if (F >= GEBAEUDE.palisade.abForum && zahl(z, 'palisade') < 24) bau('palisade');
    }
  }

  /* 4. alles Neue, sobald es frei wird – in der Reihenfolge des Baumenüs */
  let offen = 0;
  for (let st = 1; st <= F; st++) for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ];
    if (def.abForum !== st || def.nichtBaubar || def.ziehbar || (def.gruppe === 'deko' && typ !== 'brunnen' && typ !== 'triumphbogen') || zahl(z, typ)) continue;
    offen++;
    bau(typ);
  }
  /* die zweite Weide, zweite Mine, zweites Sägewerk … sobald Leute frei sind */
  const zweite = { saegewerk: [1, 2], haus: [1, 3], holzfaeller: [2, 2], steinbruch: [3, 2], weide: [GEBAEUDE.kaeserei.abForum, 2], mine: [GEBAEUDE.muenzpraegerei.abForum, 2], schmelze: [GEBAEUDE.muenzpraegerei.abForum, 2], steinmetz: [4, 2], ziegelei: [4, 2] };
  for (const typ in zweite) if (GEBAEUDE[typ].abForum <= F && zweite[typ][0] <= F && zahl(z, typ) === zweite[typ][1] - 1 && frei > 0 && !(typ === 'mine' && zahl(z, 'muenzpraegerei') === 0)) bau(typ);

  /* 5. Forum, sobald alles Neue steht */
  const p = kannForumAusbauen(z);
  if (F < FORUM_MAX && (p.ok || p.grund === 'zu-teuer') && offen <= 1) W.push({ id: 'forum:' + (F + 1), kosten: FORUM[F].kosten, tu: () => baueForumAus(z).ok, spart: true });

  /* 6. Verschönern und Ausbauen: von jeder Art eins nach dem anderen */
  if (!z.gebaeude.some(g => g.status === 'ausbau' && g.typ !== 'forum')) {
    for (const typ of ['lager', 'taverne', 'kaserne', 'wachturm', 'steinmetz', 'saegewerk', 'muehle', 'baeckerei', 'steinbruch', 'holzfaeller', 'ziegelei']) {
      const g = z.gebaeude.find(g => g.typ === typ && g.status === 'aktiv' && kannAusbauen(z, g.id).grund !== 'forum-stufe' && kannAusbauen(z, g.id).grund !== 'hoechste-stufe');
      if (g) ausbau(g);
    }
  }
  if (m.lagerVoll > 2 && zahl(z, 'lager') < 3 && !imBau(z, 'lager')) bau('lager');

  /* 7. Worauf wartet er schon länger als einen Tag? Davon noch einen Betrieb, wenn jemand frei ist */
  if (m.engpass && z.zeit.takt - m.engpass.seit > TPT && frei > 0) {
    const typ = engpassBetrieb(z, m.engpass.ware);
    if (typ && GEBAEUDE[typ].abForum <= F && zahl(z, typ) < 3 && !imBau(z, typ)) W.push({ id: 'bau:' + typ, kosten: GEBAEUDE[typ].kosten, tu: () => { const g = baueWahl(z, m, typ); if (g) m.engpass = null; return !!g; } });
  }

  /* 8. Wer ohne Arbeit ist, wird Soldat – ein paar lässt er frei herumlaufen */
  const k = z.gebaeude.find(g => g.typ === 'kaserne' && g.status === 'aktiv');
  if (k && frei > 1 && ausbildungsListe(z).length < 2 && unterWaffen(z) < soldatenGrenze(z)) {
    const einheit = waehle(z), q = kannAusbilden(z, einheit);
    if (q.ok || q.grund === 'zu-teuer') W.push({ id: 'soldat', kosten: EINHEITEN[einheit].kosten, tu: () => bildeAus(z, einheit).ok });
  }
  return W;
}

function waehle(z) {
  if (kannAusbilden(z, 'legionaer').ok) return 'legionaer';
  return ['speertraeger', 'bogenschuetze'].find(e => kannAusbilden(z, e).ok) || 'wache';
}

/* Baut und stellt die Wahl (Weide, Mine, Schmied) so, dass er von jedem eins hat */
function baueWahl(z, m, typ, ort) {
  if (GEBAEUDE[typ].festerPlatz) { const p = GEBAEUDE[typ].festerPlatz, r = baue(z, typ, p.x, p.y); if (r.ok) schliesseAlleAn(z); return r.ok ? r.gebaeude : null; }
  const g = baueIrgendwo(z, m, typ, ort);
  if (g && WAHL_FOLGE[typ]) {
    const da = z.gebaeude.filter(o => o.typ === typ && o !== g).map(o => o.rezept || 0);
    const frei = wahlListe(z, g).filter(w => w.frei).map(w => w.nr);
    const nr = WAHL_FOLGE[typ].find(n => frei.includes(n) && !da.includes(n));
    if (nr !== undefined) m.wahl.push([g.id, nr]);
  }
  return g;
}

/* Ein Handgriff → was er getan hat, oder null */
function handgriff(z, m) {
  /* Wahl an fertigen Betrieben stellen */
  for (let i = 0; i < m.wahl.length; i++) { const [id, nr] = m.wahl[i], r = setzeRezept(z, id, nr); if (r.ok || r.grund !== 'im-bau') { m.wahl.splice(i, 1); if (r.ok) return 'wahl'; } }
  /* Felder: nur alle Minute ein Rundgang */
  if (m.rundgang || z.zeit.takt - m.felderZuletzt >= FELDRUNDE) {
    m.rundgang = true;
    for (const g of z.gebaeude) {
      if (!GEBAEUDE[g.typ].feld || g.status !== 'aktiv') continue;
      const f = feldZustand(z, g);
      if (f.kannErnten) { const e = ernte(z, g.id); if (e.ok) { if (e.rest > 0) m.lagerVoll++; return 'ernte'; } }
      else if (f.phase === 'reif' && f.grund === 'lager-voll') m.lagerVoll++;
      if (f.kannSaeen && saee(z, g.id).ok) return 'saat';
    }
    m.rundgang = false; m.felderZuletzt = z.zeit.takt;
  }
  /* Aufträge: die Ersten Schritte macht er, von den anderen jeden zweiten */
  for (const a of auftraege(z)) {
    const will = !a.ablehnbar || wuerfel(a.id) < m.anteilAuftraege;
    if (!will) { if (z.zeit.takt - a.seit > TPT && lehneAb(z, a.id).ok) return 'ablehnen'; continue; }
    if (a.erfuellbar && (a.art !== 'liefern' || a.ziele.every(zl => !zl.ware || menge(z, zl.ware) - zl.soll >= (zl.ware === 'brot' ? einwohnerZahl(z) * 4 : 10)))) {
      const r = erfuelle(z, a.id);
      if (r.ok) { m.muenzenAuftrag += (r.belohnung && r.belohnung.muenzen) || 0; return 'auftrag'; }
    }
    if (a.ablehnbar && !a.erfuellbar && z.zeit.takt - a.seit > 4 * TPT && lehneAb(z, a.id).ok) return 'ablehnen';
  }
  /* einmal ein Stück Straße für den Senat */
  if (auftraege(z).some(a => a.schluessel === 'es-strasse' && !a.erfuellbar)) {
    const f = baufeld(z);
    for (let x = f.x0; x <= f.x1; x++) if (legeWeg(z, x, 28).ok) return 'strasse';
  }
  for (const g of z.gebaeude) if (g.status !== 'bau' && brauchtWeg(g.typ) && !hatLagerAnschluss(z, g) && schliesseAn(z, g) > 0) return 'strasse';

  const W = wuensche(z, m), reserviert = {}, nurMuenzen = new Set();
  let tat = null, wartet = null;
  for (const w of W) {
    const voll = {};
    for (const k in w.kosten) voll[k] = w.kosten[k] + (reserviert[k] || 0);
    const fehlt = fehltNur(z, w.kosten);
    if (fehlt.length === 1 && fehlt[0] === 'muenzen') nurMuenzen.add(w.id);
    if (!tat && !fehltNur(z, voll).length && w.tu()) { tat = w.id; continue; }
    if (fehlt.length && !wartet) wartet = fehlt.find(x => x !== 'muenzen') || fehlt[0];
    if (w.spart && fehlt.length) for (const k in w.kosten) reserviert[k] = (reserviert[k] || 0) + w.kosten[k];
  }
  /* Wie lange fehlen für etwas nur noch Münzen? */
  for (const id of nurMuenzen) if (!m.muenzSperre[id]) m.muenzSperre[id] = z.zeit.takt;
  for (const id in m.muenzSperre) if (!nurMuenzen.has(id)) { beendeSperre(z, m, id); }
  if (wartet) { if (!m.engpass || m.engpass.ware !== wartet) m.engpass = { ware: wartet, seit: z.zeit.takt }; } else m.engpass = null;
  if (!tat) { const f = feldzug(z, m); if (f) tat = 'feldzug'; }
  return tat;
}
function beendeSperre(z, m, id) {
  const tage = (z.zeit.takt - m.muenzSperre[id]) / TPT;
  delete m.muenzSperre[id];
  m.sperren.push({ id, tage: +tage.toFixed(2), forum: z.forum.stufe, bis: +(z.zeit.takt / TPT).toFixed(1) });
}

/** Anteil des Baufelds, der belegt ist (Gebäude und Straßen im Feld; Hafen liegt außerhalb). */
export function belegung(z) {
  const f = baufeld(z), alle = (f.x1 - f.x0 + 1) * (f.y1 - f.y0 + 1);
  let n = 0;
  for (const g of z.gebaeude) if (!GEBAEUDE[g.typ].festerPlatz) n += GEBAEUDE[g.typ].b * GEBAEUDE[g.typ].t;
  for (const k in z.wege) { const [x, y] = k.split(',').map(Number); if (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) n++; }
  return n / alle;
}

/** Ein Lauf. → { saat, stufen: { n: { min, tag, einwohner, frei, soldaten, plaetze, stellen, muenzen, brot, belegt, zufrieden } } (Stand am Ende
    der Stufe, kurz vor dem nächsten Forum), forum: { n: Minute }, winter: [{ jahr, ohneBrot, ohneAlles (Anteil der Zeit), brotVorher }],
    sperren (nur Münzen fehlten: id, tage), feldzug, sieg (Minute), muenzen: [je Tag Bestand], verlauf } */
export function spieleGemuetlich(saat, { tage = 72, vorsorge = true, jeFeld = 8, anteilAuftraege = 0.5, saatAuto = false, bisForum = 99 } = {}) {
  const z = neuerZustand(saat), start = z.zeit.takt;
  const m = { stil: { mut: 'gut', heimwache: 0 }, vorsorge, jeFeld, anteilAuftraege, keinPlatz: {}, lagerVoll: 0, wahl: [], felderZuletzt: 0, rundgang: false, engpass: null, muenzSperre: {}, sperren: [], muenzenAuftrag: 0 };
  const aus = { saat, forum: {}, stufen: {}, winter: [], feldzug: null, sieg: null, siege: 0, einnahmen: {}, verlauf: [], z, m };
  const MIN = () => +((z.zeit.takt - start) / 600).toFixed(1);
  const melde = bus.melde;
  let pauseBis = 0;
  bus.melde = (name, d = {}) => {
    if (name === 'forum-ausgebaut') { aus.forum[d.stufe] = MIN(); pauseBis = z.zeit.takt + LESEN; }
    else if (name === 'feldzug-gestartet' && aus.feldzug === null) aus.feldzug = MIN();
    else if (name === 'feldzug-kampf' && d.bericht.sieg) { aus.siege++; if (aus.sieg === null) aus.sieg = MIN(); }
    const n = name === 'miete-gezahlt' ? ['miete', d.muenzen] : name === 'tribut-erhalten' ? ['tribut', d.waren.muenzen] : name === 'auftrag-erfuellt' ? ['auftrag', d.belohnung?.muenzen] : null;
    if (n && n[1]) { const e = aus.einnahmen[z.forum.stufe] ||= { miete: 0, tribut: 0, auftrag: 0 }; e[n[0]] += n[1]; }
    return melde.call(bus, name, d);
  };
  let w = null;
  try {
    for (let t = 0; t < tage * TPT && z.forum.stufe < bisForum; t++) {
      if (z.zeit.takt >= pauseBis && t % SCHRITT === 0) handgriff(z, m);
      if (saatAuto && t % 30 === 0) for (const g of z.gebaeude) if (GEBAEUDE[g.typ].feld && g.status === 'aktiv' && kannSaeen(z, g.id).ok) saee(z, g.id);
      spielTakt(z);
      if (t % 60 === 0) {
        const jz = zeitInfo(z).jahreszeit;
        if (jz === 3) {
          if (!w) aus.winter.push(w = { jahr: aus.winter.length + 1, n: 0, ohneBrot: 0, ohneAlles: 0, koepfe: einwohnerZahl(z), brotVorher: Math.round(menge(z, 'brot')), getreide: Math.round(menge(z, 'weizen') + menge(z, 'mehl')), platz: kapazitaet(z) });
        }
        /* Der Winter zählt bis zum vierten Frühlingstag: vorher ist keine Ernte reif */
        if (w) {
          w.n++; if (z.zufriedenheit.kost < 1) w.ohneBrot++; if (z.zufriedenheit.kost === 0) w.ohneAlles++;
          if (jz !== 3 && (z.zeit.takt / TPT) % 24 > 4) w = null;
        }
        aus.stufen[z.forum.stufe] = stand();
      }
      if (t % TPT === 0) aus.verlauf.push({ tag: t / TPT, ...stand() });
    }
  } finally { bus.melde = melde; }
  for (const id in m.muenzSperre) beendeSperre(z, m, id);
  for (const x of aus.winter) { x.ohneBrot = +(x.ohneBrot / x.n).toFixed(2); x.ohneAlles = +(x.ohneAlles / x.n).toFixed(2); }
  aus.sperren = m.sperren.sort((a, b) => b.tage - a.tage);
  return aus;
  function stand() {
    let stellen = 0;
    for (const g of z.gebaeude) if (g.status !== 'bau' && g.an !== false) stellen += GEBAEUDE[g.typ].arbeitsplaetze || 0;
    return { min: MIN(), einwohner: einwohnerZahl(z) + unterwegs(z), frei: freieArbeiter(z), soldaten: unterWaffen(z) + unterwegs(z), plaetze: wohnplaetze(z), stellen,
      muenzen: Math.round(menge(z, 'muenzen')), brot: Math.round(menge(z, 'brot')), belegt: +belegung(z).toFixed(2), zufrieden: Math.round(z.zufriedenheit.wert), haeuser: zahl(z, 'haus'), felder: zahl(z, 'weizenfeld') };
  }
}
