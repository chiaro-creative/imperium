/* Balance-Rechnung von Dorf A: ein Probespieler („Bot“), der das Dorf mit denselben Aktionen aufbaut wie ein Mensch
   (baue, legeWeg, saee, ernte, baueForumAus …) und dabei mitschreibt, wann Forum 2 und Forum 3 erreicht werden.
   Enthält selbst keine Tests – die stehen in balance.test.js.

   Damit die Rechnung nicht davon abhängt, was andere Teams gerade umbauen, laufen hier nur die Takte von Dorf A
   (Zeit, Bauen, Produktion, Militär). Was sonst Dorf B erledigt, ist unten in wenigen Zeilen nachgebildet
   (Zahlen dazu aus daten/volk.js und daten/auftraege.js):
     Arbeit    freie Einwohner besetzen offene Stellen (Essen zuerst, dann Baustoffe, dann der Rest)
     Stimmung  Essen, Sicherheit, Vergnügen zu je einem Drittel – wie in dorf/zufriedenheit.js, nur ohne Feinheiten
     Zuzug     ein neuer Einwohner je Spieltag, solange die Stimmung über der Schwelle liegt und ein Wohnplatz frei ist
     Essen     ein Brot je Einwohner und Spieltag (im Winter mehr), notfalls Weizen
     Aufträge  die „Ersten Schritte“ des Senats mit ihren Belohnungen; dazu Händler: im Mittel 1 Münze je 48 s
               (so viel bringen Händleraufträge laut Probelauf mit dem ganzen Spiel: rund 75 Münzen je Stunde)
   Gegenprobe mit dem ganzen Spiel: spieleDurch(stil, { takt: spielTakt }) – dann entfällt das nachgebildete Volk. */

import { neuerZustand, erzeugeEinwohner } from '../src/kern/zustand.js';
import { taktZeit, zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { baufeld, gebaeudeAuf, hatWeg, tuer, gebaeudeMitte } from '../src/kern/raster.js';
import { WAREN } from '../src/daten/waren.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM } from '../src/daten/forum.js';
import { EINHEITEN } from '../src/daten/einheiten.js';
import { VOLK } from '../src/daten/volk.js';
import { ERSTE_SCHRITTE } from '../src/daten/auftraege.js';
import { menge, hat, nimm, gibAlle } from '../src/dorf/lager.js';
import {
  baue, kannAusbauen, baueAus, kannForumAusbauen, baueForumAus, taktBauen, brauchtWeg, hatWegAnschluss, legeWeg
} from '../src/dorf/bauen.js';
import { taktProduktion, saee, ernte, feldZustand, betriebZustand, setzeBetrieb } from '../src/dorf/produktion.js';
import { taktMilitaer, kannAusbilden, bildeAus } from '../src/dorf/militaer.js';
import { strasseZumLager } from './dorf-a-hilfe.js';

/* ------------------------------------------------------------------ Spielweisen */

/* Drei Spielweisen. Jede hat eine Wunschliste je Forum-Stufe: [Gebäude, so viele sollen stehen], der Reihe nach.
   Sonderwünsche: 'wache' (Soldaten ausbilden), 'hausausbau' (ein Haus auf Stufe 2).
     schritt   Takte zwischen zwei Handgriffen (30 = alle 3 Sekunden)
     strasse   legt an jeden neuen Betrieb ein Stück Straße (Bonus aus REGELN.wegBonus)
     haeltAn   hält Betriebe an, denen die Zutat fehlt, damit ihr Arbeiter woanders hilft
     geduld    wartet er so viele Takte auf eine Ware, baut er den Betrieb dafür noch einmal (höchstens „linien“ Stück)
   zuegig      kennt das Spiel: handelt sofort, nutzt Straßen, baut gleich zwei Holzfäller und Sägewerke
               und nur, was dem Forum dient.
   normal      spielt aufmerksam: nutzt Straßen (der Senat erklärt sie), merkt nach zwei Minuten Warten, was fehlt,
               und baut nebenher Kaserne und Marktplatz.
   gemuetlich  probiert alles aus: keine Straßen, erst jeden neuen Betrieb einmal samt Kaserne, Wachen, Marktplatz
               und Hausausbau; merkt erst nach vier Minuten Warten, was fehlt.
   Alle drei bauen ein Haus, sobald die Wohnplätze voll sind, und sorgen für Schutz, wenn die Stimmung kippt. */
const GRUND = [['holzfaeller', 1], ['weizenfeld', 1], ['steinbruch', 1], ['muehle', 1], ['baeckerei', 1], ['saegewerk', 1], ['haus', 3]];
const KETTE = [['taverne', 1], ['lehmgrube', 1], ['ziegelei', 1], ['weizenfeld', 2]];
export const SPIELWEISEN = {
  zuegig: {
    name: 'zügig', schritt: 30, strasse: true, haeltAn: true, geduld: 300, linien: 3,
    forum1: [...GRUND, ['holzfaeller', 2], ['saegewerk', 2]],
    forum2: [...KETTE, ['steinbruch', 2]]
  },
  normal: {
    name: 'normal', schritt: 80, strasse: true, haeltAn: false, geduld: 1200, linien: 2,
    forum1: GRUND,
    forum2: [...KETTE, ['kaserne', 1], ['marktplatz', 1]]
  },
  gemuetlich: {
    name: 'gemütlich', schritt: 120, strasse: false, haeltAn: false, geduld: 2400, linien: 2,
    forum1: GRUND,
    forum2: [...KETTE, ['kaserne', 1], ['wache', 2], ['marktplatz', 1], ['hausausbau', 1]]
  }
};

/* Welcher Betrieb stellt eine Ware her? (für „worauf warte ich – davon baue ich noch einen“) */
const HERSTELLER = { holz: 'holzfaeller', stein: 'steinbruch', ton: 'lehmgrube', bretter: 'saegewerk', quader: 'steinmetz', ziegel: 'ziegelei' };

/* Zahlen von Dorf B (mit Ersatzwert, falls dort ein Feld umbenannt wird). */
const V = {
  zuzugAb: VOLK.zuzug?.ab ?? 70,
  zuzugAbstand: VOLK.zuzug?.abstand ?? 2400,
  ersterZuzug: VOLK.zuzug?.ersterNach ?? 800,
  essenProTag: VOLK.essen?.proTag ?? 1,
  winterFaktor: VOLK.essen?.winterFaktor ?? 1.5,
  weizenJeMahlzeit: VOLK.essen?.weizenJeMahlzeit ?? 2,
  sicherGrund: VOLK.sicherheit?.grund ?? 8,
  sicherJeKopf: VOLK.sicherheit?.proEinwohner ?? 1,
  dekoMax: VOLK.vergnuegen?.dekoMax ?? 20
};
const RANG = VOLK.arbeit?.rang ?? {
  weizenfeld: 1, muehle: 1, baeckerei: 1, weinberg: 1, kelterei: 1, olivenhain: 1, oelpresse: 1,
  holzfaeller: 2, saegewerk: 2, steinbruch: 2, steinmetz: 2, lehmgrube: 2, ziegelei: 2
};

/* ------------------------------------------------------------------ Nachbildung von Dorf B */

function verteileArbeit(z) {
  const da = new Map(z.einwohner.map(e => [e.id, e]));
  const offene = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    const soll = def.arbeitsplaetze && g.status === 'aktiv' && g.an !== false ? def.arbeitsplaetze : 0;
    g.arbeiter = (g.arbeiter || []).filter(id => da.get(id)?.rolle === 'arbeiter' && da.get(id).arbeit === g.id).slice(0, soll);
    if (g.arbeiter.length < soll) offene.push(g);
  }
  for (const e of z.einwohner) {
    if (e.rolle !== 'arbeiter') continue;
    const g = z.gebaeude.find(g => g.id === e.arbeit);
    if (!g || !g.arbeiter.includes(e.id)) { e.rolle = 'frei'; e.arbeit = null; }
  }
  offene.sort((a, b) => (RANG[a.typ] || 3) - (RANG[b.typ] || 3) || a.id - b.id);
  for (const e of z.einwohner) {
    if (e.rolle !== 'frei' || !offene.length) continue;
    const g = offene[0];
    e.rolle = 'arbeiter'; e.arbeit = g.id; g.arbeiter.push(e.id);
    if (g.arbeiter.length >= GEBAEUDE[g.typ].arbeitsplaetze) offene.shift();
  }
}

export function wohnplaetze(z) {
  let n = 0;
  for (const g of z.gebaeude) {
    const w = GEBAEUDE[g.typ].wohnplaetze;
    if (w && g.status !== 'bau') n += w[Math.min(g.stufe, w.length) - 1];
  }
  return n;
}

/** Wohin die Zufriedenheit will: { essen, sicherheit, vergnuegen, wert } je 0 … 100 (wie dorf/zufriedenheit.js). */
export function stimmung(z) {
  const n = z.einwohner.length;
  /* Seit dem Dorf-Ausbau: Brot allein 80, Wein und Öl je +10 – wie dorf/zufriedenheit.js zählen sie auch, solange es
     sie auf dieser Forum-Stufe noch nicht geben kann (WAREN.ab). Ebenso (KONZEPT 15.1): vor der Kaserne vermisst niemand Schutz, vor der Taverne keine Taverne. */
  let essen = menge(z, 'brot') >= 1 ? (VOLK.essen?.brotWert ?? 100) : menge(z, 'weizen') >= V.weizenJeMahlzeit ? (VOLK.essen?.getreideWert ?? 50) : 0;
  const brot = menge(z, 'brot') >= 1;
  if (menge(z, 'wein') > 0 || (brot && z.forum.stufe < WAREN.wein.ab)) essen += VOLK.essen?.weinBonus ?? 0;
  if (menge(z, 'oel') > 0 || (brot && z.forum.stufe < WAREN.oel.ab)) essen += VOLK.essen?.oelBonus ?? 0;
  essen = Math.min(100, essen);
  let punkte = V.sicherGrund, deko = 0;
  const haeuser = [], orte = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (g.status === 'bau') continue;
    if (def.wohnplaetze) haeuser.push(g);
    if (g.status === 'umzug') continue;
    if (def.sicherheit) punkte += def.sicherheit;
    if (def.deko) deko += def.deko.zufriedenheit || 0;
    if (def.vergnuegen && g.an !== false && (!def.arbeitsplaetze || (g.arbeiter || []).length > 0)) orte.push(g);
  }
  for (const e of z.einwohner) if (e.rolle === 'soldat') punkte += EINHEITEN[e.einheit]?.sicherheit || 0;
  const sicherheit = n && z.forum.stufe >= GEBAEUDE.kaserne.abForum ? Math.min(100, 100 * punkte / (n * V.sicherJeKopf)) : 100;
  let summe = 0, gewicht = 0;
  for (const h of haeuser) {
    const hm = gebaeudeMitte(h), w = GEBAEUDE.haus.wohnplaetze, plaetze = w[Math.min(h.stufe, w.length) - 1];
    const arten = new Set();
    let wert = z.forum.stufe < GEBAEUDE.taverne.abForum ? VOLK.vergnuegen.vorTaverne : 0;
    for (const o of orte) {
      const v = GEBAEUDE[o.typ].vergnuegen, om = gebaeudeMitte(o);
      if ((om.x - hm.x) ** 2 + (om.y - hm.y) ** 2 > (v.radius * 32) ** 2 || arten.has(o.typ)) continue;
      arten.add(o.typ); wert += v.wert;
    }
    summe += Math.min(100, wert) * plaetze; gewicht += plaetze;
  }
  const vergnuegen = Math.min(100, (gewicht ? summe / gewicht : 0) + Math.min(V.dekoMax, deko));
  return { essen, sicherheit, vergnuegen, wert: (essen + sicherheit + vergnuegen) / 3 };
}

function taktVolk(z, m) {
  /* Essen */
  const winter = zeitInfo(z).jahreszeit === 3;
  m.hunger += z.einwohner.length * V.essenProTag * (winter ? V.winterFaktor : 1) / TAKTE_PRO_TAG;
  while (m.hunger >= 1) {
    m.hunger -= 1;
    if (!nimm(z, { brot: 1 })) { m.hungerMahlzeiten++; nimm(z, { weizen: V.weizenJeMahlzeit }); }
  }
  if (z.zeit.takt % 10 === 0) {
    verteileArbeit(z);
    /* Die Stimmung folgt ihrem Sollwert langsam (etwa 0,3 Punkte je Sekunde). */
    const soll = stimmung(z).wert;
    m.wert += Math.max(-0.3, Math.min(0.3, soll - m.wert));
    m.tiefsteStimmung = Math.min(m.tiefsteStimmung, m.wert);
  }
  /* Zuzug: nur bei guter Stimmung und freiem Wohnplatz */
  if (m.wert > V.zuzugAb && z.einwohner.length < wohnplaetze(z) && --m.zuzugIn <= 0) {
    m.zuzugIn = V.zuzugAbstand;
    erzeugeEinwohner(z, 26 * 32, 28 * 32);
  }
}

/* Ein Takt nur mit den Teilen von Dorf A und dem nachgebildeten Volk. */
function taktDorfA(z, m) {
  taktZeit(z); taktBauen(z); taktProduktion(z); taktMilitaer(z);
  taktVolk(z, m);
}

/* ------------------------------------------------------------------ Aufträge des Senats */

const anzahl = (z, typ, fertig = false) => z.gebaeude.filter(g => g.typ === typ && (!fertig || g.status !== 'bau')).length;

function zielErreicht(z, ziel) {
  switch (ziel.art) {
    case 'gebaeude': return anzahl(z, ziel.typ, true) >= ziel.soll;
    case 'gesaet': return (z.statistik.produktion?.gesaet || 0) > 0;
    case 'anschluss': return z.gebaeude.filter(g => GEBAEUDE[g.typ].rezepte && g.status === 'aktiv' && hatWegAnschluss(z, g)).length >= ziel.soll;
    case 'forum': return z.forum.stufe >= ziel.soll;
    default: return true;                       // unbekannte Ziele halten die Rechnung nicht auf
  }
}

/* Holt die Belohnung des laufenden Schritts ab, sobald sein Ziel erreicht ist (einer nach dem anderen). */
function holeBelohnung(z, m, log) {
  const schritt = ERSTE_SCHRITTE[m.auftrag];
  if (!schritt || !schritt.ziele.every(ziel => zielErreicht(z, ziel))) return false;
  gibAlle(z, schritt.belohnung || {});
  m.auftrag++;
  log('Auftrag „' + schritt.titel + '“ erfüllt');
  return true;
}

/* ------------------------------------------------------------------ Der Bot */

/* Wo ein Mensch das Gebäude hinstellen würde: Taverne und Marktplatz mitten zwischen die Häuser, Häuser nahe an
   die Taverne, Mauerstücke an den Rand, alles andere nahe ans Forum. → Punkt in Kacheln. */
function wunschOrt(z, typ) {
  const mitte = liste => {
    let x = 0, y = 0;
    for (const g of liste) { x += g.x + GEBAEUDE[g.typ].b / 2; y += g.y + GEBAEUDE[g.typ].t / 2; }
    return { x: x / liste.length, y: y / liste.length };
  };
  const haeuser = z.gebaeude.filter(g => g.typ === 'haus'), tavernen = z.gebaeude.filter(g => g.typ === 'taverne');
  if (GEBAEUDE[typ].vergnuegen && haeuser.length) return mitte(haeuser);
  if (typ === 'haus' && tavernen.length) return mitte(tavernen);
  if (GEBAEUDE[typ].mauer && GEBAEUDE[typ].b === 1) { const f = baufeld(z); return { x: f.x0, y: f.y1 + 1 }; }
  return { x: 26, y: 28 };
}

/* Sucht den freien Bauplatz, der dem Wunschort am nächsten liegt: Fläche frei, keine Straße darunter und
   rundherum eine Kachel Abstand zu anderen Gebäuden (damit Türen frei bleiben; nicht bei Mauerstücken). */
function findePlatz(z, typ) {
  const def = GEBAEUDE[typ], f = baufeld(z), ort = wunschOrt(z, typ), rand = def.mauer && def.b === 1 ? 0 : 1;
  let best = null, nah = Infinity;
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
    let frei = true;
    for (let dy = -rand; dy < def.t + rand && frei; dy++) for (let dx = -rand; dx < def.b + rand; dx++) {
      const innen = dx >= 0 && dy >= 0 && dx < def.b && dy < def.t;
      if (gebaeudeAuf(z, x + dx, y + dy) || (innen && hatWeg(z, x + dx, y + dy))) { frei = false; break; }
    }
    if (!frei) continue;
    const a = (x + def.b / 2 - ort.x) ** 2 + (y + def.t / 2 - ort.y) ** 2;
    if (a < nah) { nah = a; best = { x, y }; }
  }
  return best;
}

/* Baut ein Gebäude am besten freien Platz, wenn es bezahlbar ist. → true, wenn gebaut wurde. */
function baueWoPlatzIst(z, typ, stil, log) {
  const platz = findePlatz(z, typ);
  if (!platz) { log('KEIN PLATZ für ' + typ); return false; }
  const b = baue(z, typ, platz.x, platz.y);
  if (!b.ok) return false;
  log('Bau: ' + GEBAEUDE[typ].name + ' (' + anzahl(z, typ) + ')');
  /* Straßenpflicht: Jeder Betrieb braucht eine Straße bis zum Lager – auch der gemütliche Spieler legt sie */
  if (brauchtWeg(typ) && strasseZumLager(z, b.gebaeude) < 0) log('KEINE STRASSE möglich für ' + typ);
  return true;
}

/* Was fehlt für diesen Bau? (unabhängig vom Bauplatz) → { ware: n } */
function kostenFehlen(z, typ) {
  const aus = {}, kosten = GEBAEUDE[typ].kosten;
  for (const ware in kosten) if (menge(z, ware) < kosten[ware]) aus[ware] = kosten[ware] - menge(z, ware);
  return aus;
}

/* Woran hängt es bei dieser Ware wirklich? Fehlt dem Hersteller selbst die Zutat, liegt der Engpass davor. */
function engpass(z, ware, tiefe = 0) {
  const typ = HERSTELLER[ware];
  if (!typ || tiefe > 3) return null;
  for (const g of z.gebaeude) {
    if (g.typ !== typ || g.status !== 'aktiv') continue;
    const b = betriebZustand(z, g);
    if (b.grund === 'fehlt-ware' && b.fehlt.length) return engpass(z, b.fehlt[0], tiefe + 1) || typ;
  }
  return typ;
}

/* Der Spieler wartet auf Waren. Dauert es ihm zu lange, baut er den Betrieb dafür noch einmal –
   aber nur, wenn jemand frei ist, der dort arbeiten kann. → true, wenn gebaut wurde. */
function behebeEngpass(z, m, stil, fehlt, log) {
  const ware = Object.keys(fehlt || {})[0];
  if (!ware) return false;
  if (m.wartetAuf !== ware) { m.wartetAuf = ware; m.wartetSeit = z.zeit.takt; }
  if (z.zeit.takt - m.wartetSeit < stil.geduld) return false;
  const typ = engpass(z, ware);
  if (!typ || anzahl(z, typ) >= stil.linien || anzahl(z, typ) > anzahl(z, typ, true)) return false;
  if (GEBAEUDE[typ].abForum > z.forum.stufe || !z.einwohner.some(e => e.rolle === 'frei')) return false;
  if (!baueWoPlatzIst(z, typ, stil, log)) return false;
  m.wartetSeit = z.zeit.takt;
  return true;
}

/* Kippt die Stimmung Richtung „niemand zieht mehr zu“ und liegt es an der Sicherheit, sorgt der Spieler für
   Schutz: ab Forum 3 ein Wachturm (davor gibt es noch keine Bauten dafür). → true, wenn gebaut wurde. */
function sorgeFuerSchutz(z, stil, log) {
  const s = stimmung(z);
  if (s.wert >= V.zuzugAb + 5 || s.sicherheit >= 90 || s.sicherheit > s.vergnuegen) return false;
  if (z.gebaeude.some(g => GEBAEUDE[g.typ].sicherheit && g.status === 'bau')) return false;
  return z.forum.stufe >= GEBAEUDE.wachturm.abForum && baueWoPlatzIst(z, 'wachturm', stil, log);
}

/* Ein Handgriff des Spielers. Gibt true zurück, wenn etwas getan wurde. */
function handle(z, m, stil, log) {
  /* 1. immer zuerst: Belohnungen abholen, ernten, säen */
  if (holeBelohnung(z, m, log)) return true;
  for (const g of z.gebaeude) {
    if (!GEBAEUDE[g.typ].feld) continue;
    const f = feldZustand(z, g);
    if (f.kannErnten) { const e = ernte(z, g.id); log('Ernte: ' + e.menge + ' ' + e.ware); return true; }
    if (f.kannSaeen) { saee(z, g.id); return true; }
  }

  /* 2. Forum ausbauen, sobald es geht */
  const forum = kannForumAusbauen(z);
  if (forum.ok) {
    baueForumAus(z);
    m.forumStart[forum.stufe] = z.zeit.takt;
    m.wartetAuf = null;
    log('FORUM ' + forum.stufe + ' begonnen · Einwohner ' + z.einwohner.length + ' · Lager ' + lagerText(z));
    return true;
  }

  /* 3. Betriebe, denen die Zutat fehlt, anhalten (ihr Arbeiter wird woanders gebraucht) – und wieder starten */
  if (stil.haeltAn) {
    for (const g of z.gebaeude) {
      const def = GEBAEUDE[g.typ];
      if (!def.rezepte || g.status !== 'aktiv') continue;
      if (g.an === false) {
        if (def.rezepte.some(r => hat(z, r.rein))) { setzeBetrieb(z, g.id, true); return true; }
      } else if (betriebZustand(z, g).grund === 'fehlt-ware' && !z.einwohner.some(e => e.rolle === 'frei')) {
        setzeBetrieb(z, g.id, false); return true;
      }
    }
  }

  /* 4. Stimmung halten, sonst wächst das Dorf nicht mehr */
  if (sorgeFuerSchutz(z, stil, log)) return true;

  /* 5. die Wunschliste der Reihe nach; ganz vorn ein weiteres Haus, wenn alle Wohnplätze belegt sind */
  const liste = z.forum.stufe >= 2 ? [...stil.forum1, ...stil.forum2] : [...stil.forum1];
  const voll = z.einwohner.length >= wohnplaetze(z) && !z.gebaeude.some(g => g.typ === 'haus' && g.status === 'bau');
  if (voll && anzahl(z, 'haus') >= 3) liste.unshift(['haus', anzahl(z, 'haus') + 1]);
  for (const [typ, soll] of liste) {
    if (typ === 'wache') {
      if (z.einwohner.filter(e => e.rolle === 'soldat' || e.rolle === 'rekrut').length >= soll) continue;
      const p = kannAusbilden(z, 'wache');
      if (p.ok) { bildeAus(z, 'wache'); log('Wache in Ausbildung'); return true; }
      if (p.grund === 'zu-teuer') return behebeEngpass(z, m, stil, p.fehlt, log);
      continue;
    }
    if (typ === 'hausausbau') {
      if (z.gebaeude.some(g => g.typ === 'haus' && (g.stufe > 1 || g.status === 'ausbau'))) continue;
      const haus = z.gebaeude.find(g => g.typ === 'haus' && g.status === 'aktiv');
      const p = haus ? kannAusbauen(z, haus.id) : { ok: false };
      if (p.ok) { baueAus(z, haus.id); log('Haus wird ausgebaut'); return true; }
      return behebeEngpass(z, m, stil, p.fehlt, log);
    }
    if (anzahl(z, typ) >= soll) continue;
    if (baueWoPlatzIst(z, typ, stil, log)) { m.wartetAuf = null; return true; }
    /* zu teuer: sparen und nichts anderes anfangen – außer das Warten dauert zu lange */
    return behebeEngpass(z, m, stil, kostenFehlen(z, typ), log);
  }

  /* 6. alle Wünsche erfüllt: Es fehlt nur noch das Forum */
  return behebeEngpass(z, m, stil, forum.fehlt, log);
}

/* ------------------------------------------------------------------ Durchspielen */

/** Spielt ein neues Dorf, bis das Forum die Stufe bisStufe hat (oder maxTakte um sind).
    → { fertig: { 2: takt, 3: takt }, start: { 2: takt, 3: takt }, wach: { 2: takt, 3: takt }, einwohner: { 2: n, 3: n },
        protokoll: [text], hungerMahlzeiten, tiefsteStimmung, z }
    fertig = Takte seit Spielbeginn, bis die Stufe steht; start = bis der Ausbau begonnen wurde;
    wach = wie fertig, aber ohne die Nächte (für Spieler, die jede Nacht mit „Schlafen“ überspringen)
    optionen.takt(z)  eigener Takt (z. B. spielTakt des ganzen Spiels) – dann entfällt das nachgebildete Volk
    optionen.lager    z. B. { holz: 0 } überschreibt das Startlager (für „was wäre, wenn“) */
export function spieleDurch(stil, optionen = {}) {
  const { bisStufe = 3, maxTakte = 30 * TAKTE_PRO_TAG, takt = null, lager = null } = optionen;
  const z = neuerZustand();
  if (lager) Object.assign(z.lager, lager);
  const anfang = z.zeit.takt;
  const m = {
    hunger: 0, hungerMahlzeiten: 0, wert: z.zufriedenheit.wert, tiefsteStimmung: 100, zuzugIn: V.ersterZuzug,
    auftrag: 0, forumStart: {}, wartetAuf: null, wartetSeit: 0
  };
  const aus = { fertig: {}, start: m.forumStart, wach: {}, einwohner: {}, protokoll: [], hungerMahlzeiten: 0, tiefsteStimmung: 100, z };
  const log = text => aus.protokoll.push(((z.zeit.takt - anfang) / 600).toFixed(1).padStart(5) + ' min  ' + text);
  let stufe = z.forum.stufe, nachtTakte = 0;
  if (!takt) verteileArbeit(z);
  while (z.zeit.takt - anfang < maxTakte && z.forum.stufe < bisStufe) {
    if ((z.zeit.takt - anfang) % stil.schritt === 0) handle(z, m, stil, log);
    if (takt) takt(z); else taktDorfA(z, m);
    if ((z.zeit.takt - anfang) % 480 === 0) z.lager.muenzen = (z.lager.muenzen || 0) + 1;   // Händler (siehe oben)
    if (zeitInfo(z).nacht) nachtTakte++;
    if (z.forum.stufe !== stufe) {
      stufe = z.forum.stufe;
      aus.fertig[stufe] = z.zeit.takt - anfang;
      aus.wach[stufe] = aus.fertig[stufe] - nachtTakte;
      aus.einwohner[stufe] = z.einwohner.length;
      log('FORUM ' + stufe + ' fertig · Einwohner ' + z.einwohner.length + ' · Lager ' + lagerText(z));
    }
  }
  for (const s in m.forumStart) m.forumStart[s] -= anfang;
  aus.hungerMahlzeiten = m.hungerMahlzeiten;
  aus.tiefsteStimmung = takt ? z.zufriedenheit.wert : m.tiefsteStimmung;
  return aus;
}

export function lagerText(z) {
  return Object.keys(z.lager).filter(w => z.lager[w] >= 1).map(w => w + ' ' + Math.floor(z.lager[w])).join(', ');
}

/* ------------------------------------------------------------------ Rechnungen auf dem Papier */

/** Arbeit eines Spieltags in Takten: tagsüber volle, nachts verminderte Kraft. */
export function arbeitJeTag(nachtAb, nachtTempo) { return TAKTE_PRO_TAG * (nachtAb + (1 - nachtAb) * nachtTempo); }

/** Ausstoß eines voll besetzten Betriebs je Spieltag ohne Straße: { ware: menge } (erstes Rezept). */
export function ausstossJeTag(typ, arbeit) {
  const r = GEBAEUDE[typ].rezepte[0], aus = {};
  for (const ware in r.raus) aus[ware] = r.raus[ware] * arbeit / r.takte;
  return aus;
}

/** Verbrauch eines voll besetzten Betriebs je Spieltag ohne Straße: { ware: menge } (erstes Rezept). */
export function verbrauchJeTag(typ, arbeit) {
  const r = GEBAEUDE[typ].rezepte[0], aus = {};
  for (const ware in r.rein) aus[ware] = r.rein[ware] * arbeit / r.takte;
  return aus;
}

/** Summe der Kosten einer Liste von Gebäudetypen. */
export function kostenSumme(typen) {
  const summe = {};
  for (const typ of typen) for (const ware in GEBAEUDE[typ].kosten) summe[ware] = (summe[ware] || 0) + GEBAEUDE[typ].kosten[ware];
  return summe;
}

export const forumKosten = stufe => FORUM[stufe - 1].kosten;
