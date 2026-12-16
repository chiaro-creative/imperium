/* Übernahme alter Spielstände (KONZEPT 15.4). Reine Spiellogik ohne Browser.

   Ein Stand der Version 1 (Fassung 13 und früher) wird einmal auf die heutigen Regeln gebracht. Was der Spieler erreicht
   hat, bleibt: Forum-Stufe, Land, Eroberungen, Verträge, Rivale, Soldaten samt Erfahrung, Chronik, Statistik, Zeit,
   Einführung und alle Münzen. Die Gebäude werden auf das Maß der Stufe gebracht (daten/stufen.js erlaubteGebaeude), und der
   Spieler stellt sie neu auf (ui/uebernahme.js, Umbau aus KONZEPT 15.2).

   Der Ablauf:
     brauchtUebernahme(z)      Version 1? (migriere hebt die Version NICHT an – nur die Übernahme tut das)
     uebernimm(z)              rechnet z um; danach ist z.version = STAND_VERSION und z.uebernahme.phase = 'setzen'
     uebernahmeLaeuft(z)       phase 'setzen': Der Spieler stellt gerade auf. Die Zeit steht (kern/spiel.js, kern/abwesenheit.js)
     schliesseUebernahmeAb(z)  alles steht: phase 'fertig', das Spiel läuft weiter
     uebernahmeSaetze(z)       was bleibt, entfällt und dazukommt, als fertige Sätze
   Das Sichern des alten Stands und der Ablauf beim Laden stehen in kern/speicher.js.

   Im Zustand:
     z.uebernahme = {
       vonVersion, takt, forum,          wann und womit übernommen wurde
       phase: 'setzen' | 'fertig',
       zusammenfassung: { gebaeude, soldaten, muenzen, bleibt { typ: n }, entfaellt { typ: n }, gesenkt { typ: n }, dazu { typ: n },
         hausstufen, warenWeg { ware: n }, warenGekuerzt { ware: n }, warenDazu { ware: n }, ausgezogen, ausbildung, auftraege,
         fertiggebaut, ueberfall: true|false }
     }
   Fehlt bei neuen Spielen. Die Gebäude stehen während 'setzen' weiter an gültigen Plätzen in z.gebaeude; „ungesetzt“ sind sie
   nur im Entwurf ohne Platznummer (z.aufstellungen.ohne, dorf/aufstellung.js). So ist der Stand in jedem Augenblick heil:
   Schließen und Wiederöffnen verliert nichts, und wer nichts aufstellt, hat trotzdem ein laufendes Dorf. */

import { STAND_VERSION, WINTER, SOMMER } from '../kern/konstanten.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../kern/zeit.js';
import { bus } from '../kern/bus.js';
import { baufeld, istFrei, hatWeg, gebaeudeMitte } from '../kern/raster.js';
import { geaendert, erzeugeGebaeude } from '../kern/zustand.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { ZEIT } from '../daten/zeit.js';
import { VOLK } from '../daten/volk.js';
import { erlaubteGebaeude, hoechsteStufe, koepfeJeFeld } from '../daten/stufen.js';
import { AUFTRAEGE } from '../daten/auftraege.js';
import { text } from '../texte.js';
import { kapazitaet, menge, gib } from './lager.js';
import { gibArbeiterFrei, schliesseAlleAn } from './bauen.js';
import { festerPlatzAuf, raeumeFesteStrasse } from './hafen.js';

/** Die Zahlen der Übernahme. */
export const UEBERNAHME = {
  ruheTage: 6,          // so lange greift danach niemand an (die Mauern stehen ja neu)
  brotTage: 6,          // so viele Tage reicht das Brot mindestens sofort
  lagerTage: 4,         // Brot für so viele Tage soll ins Lager passen
  backTage: 1.5,        // Tage vom reifen Feld bis zum Brot
  feldzugTakte: 600,    // ein Heer, das gerade kämpft, kommt erst so viele Takte später an
  zufrieden: 60,        // Zufriedenheit und Bedürfnisse liegen danach mindestens hier (wie bei einem neuen Spiel)
  holz: 20,             // mindestens so viel Holz für die Öfen
  ausgewachsen: 12      // ab so vielen Leuten hat ein Dorf auf Forum 1 die Einführung längst hinter sich (Start: 6)
};

/* Ohne diese kommt ein Dorf nicht aus. Dazu gibt es sie nur, wenn es sie schon auf einer früheren Forum-Stufe gab. Auf der
   ersten baut man sie mit der Einführung selbst – außer das Dorf ist darüber hinaus (ausgewachsen). */
const NOETIG = ['lager', 'auftragstafel', 'weizenfeld', 'muehle', 'baeckerei', 'holzfaeller', 'saegewerk', 'steinbruch', 'taverne'];
/* Und in diesen soll jemand arbeiten, das Wichtigste zuerst */
const BESETZT = ['baeckerei', 'muehle', 'weizenfeld', 'holzfaeller', 'taverne'];
const IMMER = new Set(['lager', 'auftragstafel']);
/* Was weicht, wenn für ein nötiges Gebäude kein Platz ist (in dieser Reihenfolge) */
const WEICHT = ['deko', 'verteidigung'];

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const plus = (ziel, k, n = 1) => { ziel[k] = (ziel[k] || 0) + n; };

/** Ist das ein Stand aus der Zeit vor KONZEPT 15? */
export function brauchtUebernahme(z) { return obj(z) && z.version < STAND_VERSION; }

/** Stellt der Spieler sein übernommenes Dorf gerade neu auf? Dann steht die Zeit. */
export function uebernahmeLaeuft(z) { return obj(z) && obj(z.uebernahme) && z.uebernahme.phase === 'setzen'; }

/** Für migriere: ein kaputtes z.uebernahme in Ordnung bringen. Ist die Phase unklar, geht das Spiel weiter. */
export function richteUebernahmeEin(z) {
  if (z.uebernahme === undefined) return;
  if (!obj(z.uebernahme) || brauchtUebernahme(z)) { delete z.uebernahme; return; }
  const u = z.uebernahme;
  if (u.phase !== 'setzen') u.phase = 'fertig';
  if (!obj(u.zusammenfassung)) u.zusammenfassung = {};
}

/* ------------------------------------------------------------------ Übernehmen */

/** Bringt einen alten Stand auf die heutigen Regeln. Verändert z (vorher sichern: kern/speicher.js). → Zusammenfassung oder
    null, wenn es nichts zu übernehmen gibt. z muss durch migriere gegangen sein. */
export function uebernimm(z) {
  if (!brauchtUebernahme(z)) return null;
  const stufe = z.forum.stufe, erlaubt = erlaubteGebaeude(stufe);
  const s = {
    gebaeude: 0, soldaten: 0, muenzen: 0, bleibt: {}, entfaellt: {}, gesenkt: {}, dazu: {}, hausstufen: 0, warenWeg: {}, warenGekuerzt: {},
    warenDazu: {}, ausgezogen: 0, ausbildung: 0, auftraege: 0, fertiggebaut: 0, ueberfall: false
  };

  beendeBauten(z, s);
  const vorher = zielStaende(z);
  beruhigeWelt(z, s);
  waehleGebaeude(z, erlaubt, s);
  brichVerboteneAusbildungAb(z, s);
  gibWohnraum(z, erlaubt, s);
  gibNoetiges(z, erlaubt, s);
  besetzeWichtiges(z);
  schliesseAn(z);
  passeLagerAn(z, s);
  gibEssen(z, s);
  passeAuftraegeAn(z, vorher, s);
  raeumeAufstellungenAuf(z);
  beruhigeVolk(z);

  for (const g of z.gebaeude) if (g.typ !== 'forum') plus(s.bleibt, g.typ);
  for (const typ in s.dazu) { s.bleibt[typ] = (s.bleibt[typ] || 0) - s.dazu[typ]; if (s.bleibt[typ] <= 0) delete s.bleibt[typ]; }
  s.gebaeude = z.gebaeude.length - 1;
  s.soldaten = alleLeute(z).filter(e => e.rolle === 'soldat').length;
  s.muenzen = menge(z, 'muenzen');
  z.uebernahme = { vonVersion: z.version, takt: z.zeit.takt, forum: stufe, phase: 'setzen', zusammenfassung: s };
  z.version = STAND_VERSION;
  geaendert(z);
  return s;
}

/** Alles steht wieder: Das Spiel läuft weiter. Ereignis 'uebernahme-fertig'. → { ok } */
export function schliesseUebernahmeAb(z) {
  if (!uebernahmeLaeuft(z)) return { ok: false, grund: 'laeuft-nicht' };
  z.uebernahme.phase = 'fertig';
  if (obj(z.abwesenheit)) z.abwesenheit.weg = null;      // die Pause beim Aufstellen zählt nicht als Abwesenheit
  bus.melde('uebernahme-fertig', {});
  return { ok: true };
}

/* Alle Betriebe hängen an der Straße. Die Zahl der selbst gelegten Straßen (Statistik, Auftrag) bleibt, wie sie war. */
function schliesseAn(z) {
  const bau = z.statistik.bau, wege = bau && bau.wege;
  schliesseAlleAn(z);
  if (!bau) delete z.statistik.bau; else bau.wege = wege;
}

/* Wer zum Dorf gehört, auch Soldaten im Feld und Späher unterwegs – sie brauchen nach der Heimkehr Haus und Brot. */
function alleLeute(z) {
  const w = z.welt || {}, aus = z.einwohner.slice();
  if (w.feldzug && Array.isArray(w.feldzug.leute)) aus.push(...w.feldzug.leute);
  for (const p of Array.isArray(w.spaeher) ? w.spaeher : []) if (p && obj(p.einwohner)) aus.push(p.einwohner);
  return aus;
}

/* Baustellen und laufende Ausbauten sind bezahlt, also sofort fertig. Das Forum und der Triumphbogen bauen weiter: Ihre
   Fertigstellung ist ein Moment, den niemand verpassen soll. Beschädigtes ist repariert, und kein Betrieb ist angehalten –
   sonst lägen nach dem Aufstellen Felder brach, ohne dass man weiß, warum. */
function beendeBauten(z, s) {
  for (const g of z.gebaeude) {
    if (g.schaden) g.schaden = 0;
    g.an = true;
    if (g.typ === 'forum') { if (g.status !== 'ausbau') { g.status = 'aktiv'; g.rest = 0; } continue; }
    if (g.typ === 'triumphbogen' && g.status === 'bau') continue;
    if (g.status === 'bau' || g.status === 'ausbau') s.fertiggebaut++;
    if (g.status === 'ausbau' && g.stufe < hoechsteStufe(g.typ, z.forum.stufe)) g.stufe++;
    g.status = 'aktiv';
    g.rest = 0;
  }
  if (obj(z.welt)) z.welt.schaeden = 0;
}

/* Überfälle und Besucher sind abgesagt, Heer und Späher bleiben unterwegs. */
function beruhigeWelt(z, s) {
  const w = z.welt, takt = z.zeit.takt, ruhe = takt + UEBERNAHME.ruheTage * TAKTE_PRO_TAG;
  if (obj(z.ereignisse)) {
    z.ereignisse.offen = null;
    if (zahl(z.ereignisse.naechstIn)) z.ereignisse.naechstIn = Math.max(z.ereignisse.naechstIn, TAKTE_PRO_TAG);
  }
  if (!obj(w)) return;
  if (w.ueberfall) {
    if (w.ueberfall.erster) w.erster = { ankunft: ruhe, stand: 'offen' };     // der erste Überfall gehört zur Geschichte: Er kommt später
    w.ueberfall = null;
    s.ueberfall = true;
  } else if (w.erster && w.erster.stand === 'offen') w.erster.ankunft = Math.max(w.erster.ankunft, ruhe);
  w.ruheBis = Math.max(w.ruheBis || 0, ruhe);
  delete w.arbeitRuhtBis;
  const f = w.feldzug;
  if (f && f.phase === 'gefecht') { f.phase = 'hin'; f.ankunft = takt + UEBERNAHME.feldzugTakte; }
}

/* Je Typ bleiben die besten: höchste Stufe zuerst, dann das Feld mit der weitesten Saat, dann der Betrieb mit Werkzeug. */
function waehleGebaeude(z, erlaubt, s) {
  const jeTyp = new Map(), weg = new Set();
  for (const g of z.gebaeude) { if (!jeTyp.has(g.typ)) jeTyp.set(g.typ, []); jeTyp.get(g.typ).push(g); }
  const saat = g => (g.feld && g.feld.gesaet ? 1 + (g.feld.wuchs || 0) : 0);
  for (const [typ, liste] of jeTyp) {
    if (typ === 'forum') continue;
    const e = erlaubt[typ];
    liste.sort((a, b) => (b.stufe || 1) - (a.stufe || 1) || saat(b) - saat(a) || (b.werkzeug || 0) - (a.werkzeug || 0) || a.id - b.id);
    liste.slice(e ? e.hoechstens : 0).forEach(g => weg.add(g));
    if (e) for (const g of liste.slice(0, e.hoechstens)) if (g.stufe > e.stufe) { g.stufe = e.stufe; plus(s.gesenkt, typ); }
  }
  nimmWeg(z, weg, s);
  /* Eine Wahl, die es auf dieser Stufe noch nicht gibt (Gold in der Mine), geht auf die erste zurück */
  for (const g of z.gebaeude) {
    const r = GEBAEUDE[g.typ].rezepte;
    if (!r) continue;
    const zuFrueh = nr => !!r[nr] && r[nr].abForum > z.forum.stufe;
    if (zuFrueh(g.rezept)) delete g.rezept;
    if (obj(g.prod) && zuFrueh(g.prod.rezept)) { g.prod.rezept = -1; g.prod.fort = 0; }
  }
}

/* Nimmt Gebäude ohne Rückgabe aus dem Dorf und löst alles, was auf sie zeigt. */
function nimmWeg(z, weg, s) {
  if (!weg.size) return;
  for (const g of weg) {
    gibArbeiterFrei(z, g);
    for (const e of z.einwohner) {
      if (e.heim === g.id) e.heim = null;
      if (e.fest === g.id) e.fest = null;
      if (e.drin === g.id) { e.drin = null; e.sichtbar = true; }
    }
    if (Array.isArray(g.ausbildung)) for (const a of g.ausbildung) { brichAusbildungAb(z, a); s.ausbildung++; }
    if (obj(z.zufriedenheit.verbrauchBedarf)) delete z.zufriedenheit.verbrauchBedarf[g.id];
    plus(s.entfaellt, g.typ);
  }
  z.gebaeude = z.gebaeude.filter(g => !weg.has(g));
  for (const g of weg) if (GEBAEUDE[g.typ].festerPlatz) raeumeFesteStrasse(z, g.typ);
  geaendert(z);
}

/* Die Rekruten sind wieder frei, die Kosten kommen zurück (was nicht ins Lager passt, kürzt passeLagerAn). */
function brichAusbildungAb(z, a) {
  if (!obj(a)) return;
  const ids = [a.einwohner, ...(Array.isArray(a.helfer) ? a.helfer : [])];
  for (const e of z.einwohner) if (ids.includes(e.id) && e.rolle === 'rekrut') e.rolle = 'frei';
  for (const w in obj(a.kosten) ? a.kosten : {}) if (WAREN[w] && zahl(a.kosten[w])) gib(z, w, a.kosten[w]);
}

/* Was erst auf einer späteren Stufe ausgebildet wird, bricht ab. Fertige Soldaten bleiben. */
function brichVerboteneAusbildungAb(z, s) {
  for (const g of z.gebaeude) {
    if (!Array.isArray(g.ausbildung)) continue;
    g.ausbildung = g.ausbildung.filter(a => {
      const def = obj(a) && EINHEITEN[a.einheit];
      if (def && def.abForum <= z.forum.stufe) return true;
      brichAusbildungAb(z, a);
      s.ausbildung++;
      return false;
    });
  }
}

/* ------------------------------------------------------------------ Wohnen */

const plaetzeIn = g => { const w = GEBAEUDE[g.typ].wohnplaetze; return w ? w[Math.min(g.stufe, w.length) - 1] : 0; };
const plaetze = z => z.gebaeude.reduce((n, g) => n + plaetzeIn(g), 0);

/* Alle sollen wohnen bleiben: erst Häuser aufstocken (das kostet keinen Platz), dann Häuser dazu, und erst wenn das
   Dorf seine Höchstzahl hat, ziehen Einwohner fort. Soldaten nie. */
function gibWohnraum(z, erlaubt, s) {
  const leute = alleLeute(z).length;
  while (plaetze(z) < leute) {
    const h = z.gebaeude.filter(g => g.typ === 'haus' && g.stufe < erlaubt.haus.stufe).sort((a, b) => a.stufe - b.stufe || a.id - b.id)[0];
    if (!h) break;
    h.stufe++;
    s.hausstufen++;
  }
  while (plaetze(z) < leute && zahlVon(z, 'haus') < erlaubt.haus.hoechstens) {
    const g = stelleDazu(z, 'haus', s);
    if (!g) break;
    g.stufe = erlaubt.haus.stufe;
  }
  /* zuletzt Zugezogene zuerst, Leute ohne Arbeit vor Arbeitern, fest Eingeteilte zuletzt */
  const rang = e => (e.rolle === 'frei' ? 0 : 1) + (e.fest != null ? 2 : 0);
  const liste = z.einwohner.filter(e => e.rolle === 'frei' || e.rolle === 'arbeiter').sort((a, b) => rang(a) - rang(b) || b.id - a.id);
  /* Ein Dorf fast nur aus Soldaten braucht trotzdem Hände für das Brot: So viele bleiben, auch wenn es eng wird */
  const haende = BESETZT.reduce((n, typ) => n + (erlaubt[typ] ? Math.min(erlaubt[typ].hoechstens, noetigeZahl(z, typ, leute)) : 0), 0);
  const zuViel = Math.min(leute - plaetze(z), liste.length - Math.max(VOLK.wegzug.mindestens, haende));
  if (zuViel <= 0) return;
  const fort = new Set(liste.slice(0, zuViel).map(e => e.id));
  z.einwohner = z.einwohner.filter(e => !fort.has(e.id));
  for (const g of z.gebaeude) g.arbeiter = g.arbeiter.filter(id => !fort.has(id));
  s.ausgezogen = fort.size;
}

const zahlVon = (z, typ) => z.gebaeude.reduce((n, g) => n + (g.typ === typ ? 1 : 0), 0);

/* ------------------------------------------------------------------ Nötige Gebäude */

/* So viele Durchgänge schafft ein Betrieb am Tag, nachts mit halber Kraft. */
const durchgaenge = r => TAKTE_PRO_TAG * (ZEIT.nachtAb + (1 - ZEIT.nachtAb) * ZEIT.nachtTempoProduktion) / r.takte;
const tempo = g => (g.stufe > 1 ? GEBAEUDE[g.typ].stufen[g.stufe - 2].tempo || 1 : 1);

/* Wie viele Gebäude dieses Typs müssen mindestens arbeiten, damit alle satt werden? Die Brotkette (mit Holz für die Öfen) nach
   Köpfen, die höchsten Stufen zuerst gezählt; Lager, bis Brot für ein paar Tage hineinpasst; alles andere einmal. */
function noetigeZahl(z, typ, leute) {
  const backen = GEBAEUDE.baeckerei.rezepte[0], mahlen = GEBAEUDE.muehle.rezepte[0], faellen = GEBAEUDE.holzfaeller.rezepte[0];
  const oefen = leute * VOLK.essen.proTag * (3 + VOLK.essen.winterFaktor) / 4 / backen.raus.brot;      // so oft wird am Tag gebacken
  const kraft = {
    weizenfeld: leute / koepfeJeFeld(),
    baeckerei: oefen / durchgaenge(backen),
    muehle: oefen * backen.rein.mehl / mahlen.raus.mehl / durchgaenge(mahlen),
    holzfaeller: oefen * backen.rein.holz * 2 / faellen.raus.holz / durchgaenge(faellen)               // die Hälfte geht ins Sägewerk
  };
  if (typ === 'lager') kraft.lager = Math.max(0.01, (leute * VOLK.essen.proTag * UEBERNAHME.lagerTage - GEBAEUDE.forum.lager) / GEBAEUDE.lager.lager);
  const leistet = g => (typ === 'lager' ? stufenWert(GEBAEUDE.lager, g.stufe, 'lager') / GEBAEUDE.lager.lager : kraft[typ] ? tempo(g) : 1);
  let rest = kraft[typ] || 1, n = 0;
  for (const g of nachStufe(z, typ)) { if (rest <= 1e-9) return n; rest -= leistet(g); n++; }
  return n + Math.max(0, Math.ceil(rest - 1e-9));
}

const nachStufe = (z, typ) => z.gebaeude.filter(g => g.typ === typ).sort((a, b) => b.stufe - a.stufe || a.id - b.id);

function gibNoetiges(z, erlaubt, s) {
  const leute = alleLeute(z).length, einfuehrung = z.forum.stufe === 1 && leute < UEBERNAHME.ausgewachsen;
  for (const typ of NOETIG) {
    if (!erlaubt[typ] || (!IMMER.has(typ) && (einfuehrung || (GEBAEUDE[typ].abForum >= z.forum.stufe && GEBAEUDE[typ].abForum > 1)))) continue;
    const soll = Math.min(erlaubt[typ].hoechstens, noetigeZahl(z, typ, leute));
    while (zahlVon(z, typ) < soll) if (!stelleDazu(z, typ, s)) break;
  }
}

/* Was satt macht, ist besetzt: Fehlen dort Leute, kommen freie, sonst welche aus dem unwichtigsten Betrieb. Den Rest verteilt
   das Dorf wie immer selbst (dorf/einwohner.js). */
function besetzeWichtiges(z) {
  const leute = alleLeute(z).length, nachId = new Map(z.gebaeude.map(g => [g.id, g]));
  const rang = g => (BESETZT.includes(g.typ) ? 0 : VOLK.arbeit.rang[g.typ] || VOLK.arbeit.rangSonst);
  for (const typ of BESETZT) {
    for (const g of nachStufe(z, typ).slice(0, noetigeZahl(z, typ, leute))) {
      if (g.arbeiter.length) continue;
      let wahl = null, best = 0;
      for (const e of z.einwohner) {
        const von = e.rolle === 'arbeiter' ? nachId.get(e.arbeit) : null;
        const w = e.rolle === 'frei' && e.fest == null ? 100 : e.rolle === 'arbeiter' && e.fest == null ? (von ? rang(von) : 100) : 0;
        if (w > best) { best = w; wahl = e; }
      }
      if (!wahl) return;
      const von = nachId.get(wahl.arbeit);
      if (von) von.arbeiter = von.arbeiter.filter(id => id !== wahl.id);
      wahl.rolle = 'arbeiter'; wahl.arbeit = g.id;
      g.arbeiter = [wahl.id];
    }
  }
}

/* Stellt ein Gebäude an den freien Platz, der dem Forum am nächsten liegt, am liebsten neben die Straßen statt darauf. Ist
   keiner frei, weichen Schmuck und Mauern, eins nach dem anderen. → das Gebäude oder null */
function stelleDazu(z, typ, s) {
  let ort = freierPlatz(z, typ);
  while (!ort) {
    const opfer = WEICHT.map(gruppe => z.gebaeude.filter(g => GEBAEUDE[g.typ].gruppe === gruppe && g.status === 'aktiv')).find(l => l.length);
    if (!opfer) return null;
    const flaeche = g => GEBAEUDE[g.typ].b * GEBAEUDE[g.typ].t;
    opfer.sort((a, b) => flaeche(a) - flaeche(b) || b.id - a.id);
    nimmWeg(z, new Set([opfer[0]]), s);
    ort = freierPlatz(z, typ);
  }
  const def = GEBAEUDE[typ];
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) delete z.wege[(ort[0] + dx) + ',' + (ort[1] + dy)];
  plus(s.dazu, typ);
  return erzeugeGebaeude(z, typ, ort[0], ort[1], 'aktiv');
}

function freierPlatz(z, typ) {
  const def = GEBAEUDE[typ], f = baufeld(z), forum = z.gebaeude.find(g => g.typ === 'forum'), fd = GEBAEUDE.forum;
  const mx = forum.x + fd.b / 2, my = forum.y + fd.t / 2;
  let best = null, bestWert = Infinity;
  for (let y = f.y0; y + def.t - 1 <= f.y1; y++) for (let x = f.x0; x + def.b - 1 <= f.x1; x++) {
    let wert = (x + def.b / 2 - mx) ** 2 + (y + def.t / 2 - my) ** 2, frei = true;
    for (let dy = 0; frei && dy < def.t; dy++) for (let dx = 0; frei && dx < def.b; dx++) {
      const fest = festerPlatzAuf(x + dx, y + dy);
      if (!istFrei(z, x + dx, y + dy) || (fest && fest !== typ)) frei = false;
      else if (hatWeg(z, x + dx, y + dy)) wert += 10000;
    }
    if (frei && wert < bestWert) { bestWert = wert; best = [x, y]; }
  }
  return best;
}

/* ------------------------------------------------------------------ Lager und Essen */

/* Waren, die es auf dieser Stufe nicht gibt, und was nicht ins Lager passt, entfällt. Münzen brauchen keinen Platz. */
function passeLagerAn(z, s) {
  const platz = kapazitaet(z);
  for (const ware of Object.keys(z.lager)) {
    const n = Math.floor(z.lager[ware]);
    if (!WAREN[ware]) { delete z.lager[ware]; continue; }
    if (WAREN[ware].ab > z.forum.stufe) { if (n > 0) s.warenWeg[ware] = n; delete z.lager[ware]; continue; }
    z.lager[ware] = n;
    if (ware !== 'muenzen' && n > platz) { s.warenGekuerzt[ware] = n - platz; z.lager[ware] = platz; }
  }
}

/* So viele Tage dauert es, bis aus eigener Ernte wieder Brot wird, und wie viele Ernten danach noch vor dem Winter liegen.
   Stehende Saat rechnet nur, wenn sie auf der Hälfte der Felder steht und vor dem Winter reif wird. */
function ernteplan(z) {
  const t = zeitInfo(z), tage = ZEIT.tageProJahreszeit, def = GEBAEUDE.weizenfeld.feld, wachsen = def.reifNach / TAKTE_PRO_TAG;
  const imJahr = t.jahreszeit * tage + t.tag - 1 + t.tageszeit, winter = WINTER * tage, bisFruehling = 4 * tage - imJahr + wachsen + UEBERNAHME.backTage;
  if (t.jahreszeit < WINTER) {
    const felder = z.gebaeude.filter(g => g.typ === 'weizenfeld');
    const rest = felder.filter(g => g.feld && g.feld.gesaet).map(g => (def.reifNach - (g.feld.wuchs || 0)) / TAKTE_PRO_TAG).sort((a, b) => a - b);
    const haelfte = rest[Math.ceil(felder.length / 2) - 1];
    const erste = haelfte !== undefined && imJahr + haelfte < winter ? haelfte : t.jahreszeit <= SOMMER ? wachsen : null;
    if (erste !== null) {
      let ernten = 0;                                                     // nachgesät wird bis zum Ende des Sommers
      for (let tag = imJahr + erste; tag < winter; tag += wachsen + 0.5) { ernten++; if (tag >= (SOMMER + 1) * tage) break; }
      return { tage: erste + UEBERNAHME.backTage, ernten, bisFruehling };
    }
  }
  return { tage: bisFruehling, ernten: 0, bisFruehling };
}

/* So viele Mahlzeiten isst das Dorf in dieser Zeit (im Winter mehr). */
function mahlzeiten(z, leute, tage) {
  const t = zeitInfo(z), je = ZEIT.tageProJahreszeit;
  let summe = 0, d = t.jahreszeit * je + t.tag - 1 + t.tageszeit;
  for (let rest = tage; rest > 0; rest -= 0.5, d += 0.5) {
    summe += Math.min(0.5, rest) * leute * VOLK.essen.proTag * (Math.floor(d / je) % 4 === WINTER ? VOLK.essen.winterFaktor : 1);
  }
  return summe;
}

function gibEssen(z, s) {
  const platz = kapazitaet(z), leute = alleLeute(z).length;
  const mahlen = GEBAEUDE.muehle.rezepte[0], backen = GEBAEUDE.baeckerei.rezepte[0];
  const ausMehl = backen.raus.brot / backen.rein.mehl, ausWeizen = ausMehl * mahlen.raus.mehl / mahlen.rein.weizen;
  const lege = (ware, n) => {
    const mehr = Math.min(Math.ceil(n), platz - menge(z, ware));
    if (!(mehr > 0)) return;
    z.lager[ware] = menge(z, ware) + mehr;
    plus(s.warenDazu, ware, mehr);
  };
  lege('brot', mahlzeiten(z, leute, UEBERNAHME.brotTage) - menge(z, 'brot'));
  const plan = ernteplan(z), ernte = plan.ernten * zahlVon(z, 'weizenfeld') * GEBAEUDE.weizenfeld.feld.ertrag * ausWeizen;
  const bedarf = Math.max(mahlzeiten(z, leute, plan.tage), mahlzeiten(z, leute, plan.bisFruehling) - ernte);     // bis zur nächsten Ernte und über den Winter
  const fehlt = () => bedarf - menge(z, 'brot') - menge(z, 'mehl') * ausMehl - menge(z, 'weizen') * ausWeizen;
  lege('brot', fehlt());
  lege('weizen', fehlt() / ausWeizen);
  lege('mehl', fehlt() / ausMehl);
  lege('holz', Math.max(UEBERNAHME.holz, mahlzeiten(z, leute, UEBERNAHME.brotTage) * backen.rein.holz / backen.raus.brot) - menge(z, 'holz'));
}

/* ------------------------------------------------------------------ Aufträge, Aufstellungen, Stimmung */

const AUFTRAG = new Map(AUFTRAEGE.map(def => [def.schluessel, def]));

/* Stand der Ziele, die zählen, was dazukommt (wie dorf/auftraege.js) */
function zielStand(z, ziel) {
  if (ziel.art === 'gebaeudeNeu') return z.gebaeude.filter(g => g.typ === ziel.typ && g.status !== 'bau' && (g.stufe || 1) >= (ziel.stufe || 1)).length;
  if (ziel.art === 'dekoNeu') return z.gebaeude.filter(g => g.status !== 'bau' && GEBAEUDE[g.typ].gruppe === 'deko').length;
  return null;
}

function zielStaende(z) {
  const aus = new Map();
  for (const o of z.auftraege.offen) {
    const def = obj(o) && AUFTRAG.get(o.schluessel);
    if (def) aus.set(o, def.ziele.map(ziel => zielStand(z, ziel)));
  }
  return aus;
}

/* Gibt es alles, was der Auftrag verlangt, auf dieser Stufe, und passt es ins Lager? */
function auftragPasst(z, o, def) {
  const stufe = z.forum.stufe;
  if ((def.abForum || 1) > stufe || (def.bisForum || 99) < stufe || !Array.isArray(o.ziele) || o.ziele.length !== def.ziele.length) return false;
  if (def.nurMit && !zahlVon(z, def.nurMit)) return false;
  return def.ziele.every((ziel, i) => obj(o.ziele[i])
    && (!ziel.ware || (WAREN[ziel.ware].ab <= stufe && (ziel.ware === 'muenzen' || o.ziele[i].soll <= kapazitaet(z))))
    && (!ziel.typ || (GEBAEUDE[ziel.typ].abForum <= stufe && (ziel.stufe || 1) <= hoechsteStufe(ziel.typ, stufe)))
    && (!ziel.einheit || EINHEITEN[ziel.einheit].abForum <= stufe));
}

/* Die „Ersten Schritte“ bleiben, sie lesen ihren Stand aus dem Dorf. Alle anderen nur, wenn sie noch zu schaffen sind. */
function passeAuftraegeAn(z, vorher, s) {
  z.auftraege.offen = z.auftraege.offen.filter(o => {
    if (!obj(o)) return false;
    if (o.erste) return true;
    const def = AUFTRAG.get(o.schluessel);
    if (!def || !auftragPasst(z, o, def)) { s.auftraege++; return false; }
    const alt = vorher.get(o) || [];
    def.ziele.forEach((ziel, i) => {
      const jetzt = zielStand(z, ziel);
      if (jetzt !== null && zahl(alt[i])) o.ziele[i].start = jetzt - (alt[i] - (o.ziele[i].start || 0));     // was schon geschafft war, zählt weiter
    });
    return true;
  });
}

/* Gemerkte Lagen nennen nur noch, was es gibt. Bleibt nur das Forum, ist der Platz leer. Der Entwurf zum Aufstellen beginnt frisch. */
function raeumeAufstellungenAuf(z) {
  const a = z.aufstellungen, da = new Set(z.gebaeude.map(g => String(g.id))), forum = String(z.gebaeude.find(g => g.typ === 'forum').id);
  if (!obj(a)) return;
  delete a.ohne;
  a.zuletzt = null;
  for (const nr in a) {
    const p = a[nr];
    if (!obj(p) || !obj(p.gebaeude)) continue;
    for (const id in p.gebaeude) if (!da.has(id)) delete p.gebaeude[id];
    if (!Object.keys(p.gebaeude).some(id => id !== forum)) { p.gebaeude = null; p.wege = []; p.takt = 0; }
  }
}

/* Niemand hungert, niemand packt: Die Stimmung beginnt mindestens wie in einem neuen Spiel. Wer schon auf dem Weg hinaus war,
   bleibt. */
function beruhigeVolk(z) {
  const b = z.zufriedenheit;
  for (const k of ['wert', 'essen', 'sicherheit', 'vergnuegen']) b[k] = Math.max(zahl(b[k]) ? b[k] : 0, UEBERNAHME.zufrieden);
  if (b.hunger !== undefined) b.hunger = 0;
  if (b.kost !== undefined) b.kost = 1;
  if (obj(z.volk)) z.volk.wegzugIn = VOLK.wegzug.abstand / 2;
  const m = gebaeudeMitte(z.gebaeude.find(g => g.typ === 'forum'));
  for (const e of z.einwohner) {
    if (!e.fort) continue;
    e.fort = false;
    e.pfad = null; e.ziel = null; e.bis = 0;
    e.aktion = 'steht';
    e.x = m.x; e.y = m.y + 80;
  }
}

/* ------------------------------------------------------------------ Für das Fenster */

const liste = (zahlen, name, hoechstens = 5) => {
  const alle = Object.keys(zahlen).filter(k => zahlen[k] > 0).sort((a, b) => zahlen[b] - zahlen[a] || (a < b ? -1 : 1));
  const teile = alle.slice(0, hoechstens).map(k => name(k, zahlen[k]));
  if (alle.length > hoechstens) teile.push(text('uebernahme.weitere'));
  return teile.join(', ');
};
const gebaeudeName = (typ, n) => (n > 1 ? n + ' × ' : '') + (GEBAEUDE[typ]?.name || typ);
const warenName = (ware, n) => n + ' ' + ((n === 1 && WAREN[ware]?.einzahl) || WAREN[ware]?.name || ware);

/** Die Zusammenfassung als kurze Sätze. → { bleibt: [satz…], entfaellt: [satz…], dazu: [satz…] } (können leer sein) */
export function uebernahmeSaetze(z) {
  const u = obj(z.uebernahme) ? z.uebernahme : {}, s = obj(u.zusammenfassung) ? u.zusammenfassung : {};
  const teil = k => (obj(s[k]) ? s[k] : {}), hat = k => Object.keys(teil(k)).length > 0;
  const aus = { bleibt: [], entfaellt: [], dazu: [] };
  aus.bleibt.push(text(s.soldaten > 1 ? 'uebernahme.bleibt-soldaten' : 'uebernahme.bleibt', { stufe: u.forum || z.forum.stufe, soldaten: s.soldaten || 0, muenzen: s.muenzen || 0 }));
  if (s.gebaeude > 0) aus.bleibt.push(text('uebernahme.gebaeude', { zahl: s.gebaeude }));
  if (hat('entfaellt')) aus.entfaellt.push(text('uebernahme.entfaellt', { liste: liste(teil('entfaellt'), gebaeudeName) }));
  if (hat('gesenkt')) aus.entfaellt.push(text('uebernahme.gesenkt', { liste: liste(teil('gesenkt'), gebaeudeName) }));
  const waren = { ...teil('warenGekuerzt'), ...teil('warenWeg') };
  if (Object.keys(waren).length) aus.entfaellt.push(text('uebernahme.waren', { liste: liste(waren, warenName) }));
  if (s.ausgezogen > 0) aus.entfaellt.push(text(s.ausgezogen > 1 ? 'uebernahme.ausgezogen' : 'uebernahme.ausgezogen-1', { zahl: s.ausgezogen }));
  if (s.ausbildung > 0) aus.entfaellt.push(text('uebernahme.ausbildung'));
  if (hat('dazu')) aus.dazu.push(text('uebernahme.dazu', { liste: liste(teil('dazu'), gebaeudeName) }));
  if (s.hausstufen > 0) aus.dazu.push(text('uebernahme.hausstufen'));
  if (hat('warenDazu')) aus.dazu.push(text('uebernahme.waren-dazu', { liste: liste(teil('warenDazu'), warenName) }));
  if (s.ueberfall) aus.dazu.push(text('uebernahme.ueberfall'));
  return aus;
}
