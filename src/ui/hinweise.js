/* Hinweise am Ort: Decimus erklärt Neues aus KONZEPT 13 genau dann, wenn es dran ist – kurz, einmal, am Ort.
   Gezeigt werden sie über die Tutorial-Figur (tutorial.js, Kapitel „hinweis“): höchstens drei Sprechblasen, jede
   lässt sich wegtippen. Dieses Modul ist ohne Browser: Es sagt nur, welcher Hinweis jetzt dran wäre.

   Zwei Arten:
     am Ort     kommt, sobald der Spieler die Stelle offen hat (Gebäude mit Wahl gewählt, Tafel eines Volks mit
                „Angriff planen“, Kampfbild mit zwei Fronten) – nur kurze Pause nach dem letzten Hinweis
     Zustand    kommt, wenn im Dorf etwas Neues da ist (Werkzeug, Luxus, Hafen …) und der Spieler gerade nichts
                anderes offen hat – mit langer Pause dazwischen, damit ein alter Spielstand die Hinweise nicht alle
                auf einmal bekommt
   Stand im Spielstand: z.statistik.bedienung.hinweise = { id: 1 } (gesehen). Fehlt in alten Ständen = nichts gesehen.

   lage (aus tutorial.js, beschreibt die Bedienung):
     { ort: 'dorf' | 'welt' | 'kampf' | 'anderes', auswahl: Gebäude-ID | null, weltModus, planerKnopf, spaeherKnopf,
       kampfVor, kampfSprung, kampfArt: 'feldzug' | 'ueberfall', feldzugFertig }
   Jede Zeile: { schluessel, werte?, zeigeAuf? (CSS-Auswahl), feld? ({ x, y, b, t } markieren und zeigen) } */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { VOLK } from '../daten/volk.js';
import { WELT } from '../daten/welt.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../kern/zeit.js';
import { menge, kapazitaet } from '../dorf/lager.js';
import { hafenVon, hatHafen } from '../dorf/hafen.js';
import { hatMarkt, handelInfo } from '../welt/handel.js';
import { weltInfo, ueberfallInfo } from '../welt/welt.js';
import { rivaleInfo } from '../welt/rivale.js';
import { warenName, warenNamenText } from './format.js';
import { VETERANEN, rangVon, kaempfeVon, anzeigeName } from '../dorf/veteranen.js';
import { RODUNG } from '../daten/rodung.js';
import { rodungInfo, streifen } from '../dorf/rodung.js';
import { istWinter } from '../welt/winter.js';                 // Jahreszeiten (KONZEPT 14.8)
import { festInfo } from '../dorf/erntefest.js';
import { ZEIT } from '../daten/zeit.js';
import { koepfeJeFeld } from '../daten/stufen.js';
import { wahlListe } from '../dorf/ausbau.js';

/* Pausen in echten Millisekunden */
export const HINWEIS_PAUSE = {
  nachStart: 20000,     // nach dem Laden so lange keine Zustands-Hinweise
  zustand: 45000,       // zwischen zwei Zustands-Hinweisen
  amOrt: 2000           // ein Hinweis am Ort darf gleich nach dem vorigen kommen
};

export const KARTEN_KNOPF = '.leiste-knopf[data-id="weltkarte"]';

function zahl(z, typ, fertig = false) {
  return (z.gebaeude || []).filter(g => g.typ === typ && (!fertig || g.status !== 'bau')).length;
}
function warDa(z, ware) {
  return menge(z, ware) > 0 || (z.statistik?.produktion?.erzeugt?.[ware] || 0) > 0;
}
const prozent = x => Math.round(x * 100);

/* Reihenfolge = Vorrang. */
export const HINWEISE = [
  /* ---------------- am Ort ---------------- */
  {
    id: 'kampf-gruppen', amOrt: true, hoch: true,
    wann: (z, l) => l.ort === 'kampf' && l.kampfVor && l.kampfSprung,
    zeilen: () => [
      { schluessel: 'hinweis.kampf-1' },
      { schluessel: 'hinweis.kampf-2', zeigeAuf: '.kampfschirm .kampf-sprung' }
    ]
  },
  {
    /* Kampf in der Stadt (KONZEPT 15.3): vor dem ersten eigenen Angriff und vor dem ersten Überfall mit neuer Regel */
    id: 'stadtkampf', amOrt: true, hoch: true,
    wann: (z, l) => l.ort === 'kampf' && l.kampfVor && l.kampfArt === 'feldzug',
    zeilen: (z, l) => l.kampfSprung ? [{ schluessel: 'hinweis.stadtkampf-1' }]      // davor kam schon „kampf-gruppen“
      : [{ schluessel: 'hinweis.stadtkampf-1' }, { schluessel: 'hinweis.stadtkampf-2' }]
  },
  {
    id: 'dorfkampf', amOrt: true, hoch: true,
    wann: (z, l) => l.ort === 'kampf' && l.kampfVor && l.kampfArt === 'ueberfall',
    zeilen: () => [{ schluessel: 'hinweis.dorfkampf-1' }, { schluessel: 'hinweis.dorfkampf-2' }]
  },
  {
    id: 'planer', amOrt: true,
    wann: (z, l) => l.ort === 'welt' && l.weltModus === 'volk' && l.planerKnopf && (l.feldzugFertig || z.forum.stufe >= 4),
    zeilen: (z, l) => [
      { schluessel: 'hinweis.planer-1', werte: { tage: WELT.spaeher.sichtTage }, zeigeAuf: l.spaeherKnopf ? '.welt-tafel .planer-spaeher-knopf' : null },
      { schluessel: 'hinweis.planer-2', werte: { prozent: prozent(1 - WELT.gruppen.seiteSchwach) } },
      { schluessel: 'hinweis.planer-3', zeigeAuf: '.welt-tafel .planer-oeffnen' }
    ]
  },
  {
    id: 'gunst', amOrt: true,                          // Diplomatie (KONZEPT 14.1): Tafel eines Volks mit Gunst-Balken
    wann: (z, l) => l.ort === 'welt' && l.weltModus === 'volk' && !!l.gunstTeil,
    zeilen: () => [
      { schluessel: 'hinweis.gunst-1', zeigeAuf: '.welt-tafel .gunst-geschenk' },
      { schluessel: 'hinweis.gunst-2', zeigeAuf: '.welt-tafel .gunst-balken' }
    ]
  },
  {
    id: 'rivale', amOrt: true,                         // Rivale (KONZEPT 14.2): Karte offen, er hat sein erstes Volk
    wann: (z, l) => l.ort === 'welt' && l.weltModus !== 'angriff' && rivaleInfo(z).voelker >= 2,
    zeilen: z => [
      { schluessel: 'hinweis.rivale-1', werte: { name: rivaleInfo(z).anfuehrer.name }, zeigeAuf: '.welt-kopf .welt-rivale' },
      { schluessel: 'hinweis.rivale-2' }
    ]
  },
  {
    id: 'wahl', amOrt: true,
    wann: (z, l) => {
      if (l.ort !== 'dorf' || l.auswahl == null) return false;
      const g = (z.gebaeude || []).find(x => x.id === l.auswahl);
      return !!g && g.status !== 'bau' && wahlListe(z, g).filter(w => w.frei).length > 1;       // Mine: erst ab Forum 6
    },
    zeilen: (z, l) => {
      const g = z.gebaeude.find(x => x.id === l.auswahl);
      const aus = [{ schluessel: 'hinweis.wahl-1', zeigeAuf: '.knopf-aktion.wahl' }];
      if (g.typ === 'mine') aus.push({ schluessel: 'hinweis.wahl-mine-gold' });
      else if (g.typ === 'weide' || g.typ === 'schmied') aus.push({ schluessel: 'hinweis.wahl-' + g.typ });
      return aus;
    }
  },

  /* ---------------- Zustand ---------------- */
  {
    id: 'ueberfall', eilig: true, auchWelt: true,
    wann: z => !!ueberfallInfo(z),
    zeilen: z => [
      { schluessel: 'hinweis.ueberfall-1', werte: { name: ueberfallInfo(z).name } },
      { schluessel: 'hinweis.ueberfall-2' },
      { schluessel: 'hinweis.ueberfall-3' }
    ]
  },
  {
    /* Dorf-Ereignisse (KONZEPT 14.4): beim ersten Besucher, im Dorf ohne offenes Fenster – zeigt auf ihn und auf den Eintrag links */
    id: 'ereignis',
    wann: z => !!z.ereignisse?.offen?.ort,
    zeilen: z => {
      const o = z.ereignisse?.offen?.ort, feld = o ? { x: o.kx, y: o.ky, b: 1, t: 1 } : null;
      return [
        { schluessel: 'hinweis.ereignis-1', feld, zeigeAuf: '.ereignis-eintrag' },
        { schluessel: 'hinweis.ereignis-2', feld },
        { schluessel: 'hinweis.ereignis-3' }
      ];
    }
  },
  {
    /* Miete (KONZEPT 15.1, dorf/miete.js): nach dem ersten Morgen, an dem sie kam.
       Erst ab Forum 2: Vorher stehen oben rechts noch keine Münzen, auf die der Hinweis zeigen könnte. */
    id: 'miete',
    wann: z => z.forum.stufe >= 2 && (z.miete?.gestern || 0) > 0,
    zeilen: z => {
      const h = (z.gebaeude || []).find(g => g.typ === 'haus' && g.status !== 'bau');
      return [
        { schluessel: 'hinweis.miete-1', werte: { zahl: z.miete.gestern }, zeigeAuf: '.chip-waren' },
        { schluessel: 'hinweis.miete-2', feld: h ? { x: h.x, y: h.y, b: GEBAEUDE.haus.b, t: GEBAEUDE.haus.t } : null }
      ];
    }
  },
  {
    /* Wintervorrat (KONZEPT 15.1): im ersten Sommer, solange Säen noch geht */
    id: 'vorrat',
    wann: z => zeitInfo(z).jahreszeit === 1,
    zeilen: z => [
      { schluessel: 'hinweis.vorrat-1', werte: { brot: Math.ceil((z.einwohner || []).length * VOLK.essen.proTag * VOLK.essen.winterFaktor * ZEIT.tageProJahreszeit / 10) * 10 } },
      { schluessel: 'hinweis.vorrat-2', werte: { koepfe: koepfeJeFeld() }, zeigeAuf: '.bau-ecke .leiste-knopf' },
      { schluessel: 'hinweis.vorrat-3', werte: { platz: kapazitaet(z) } }
    ]
  },
  {
    id: 'hafen-baubar',
    wann: z => !!GEBAEUDE.hafen && z.forum.stufe >= GEBAEUDE.hafen.abForum && !hafenVon(z),
    zeilen: () => {
      const d = GEBAEUDE.hafen, p = d.festerPlatz;
      const feld = p ? { x: p.x, y: p.y, b: d.b, t: d.t } : null;
      return [
        { schluessel: 'hinweis.hafen-1', feld, zeigeAuf: '.bau-ecke .leiste-knopf' },
        { schluessel: 'hinweis.hafen-2', feld }
      ];
    }
  },
  {
    id: 'hafen-fertig',
    wann: z => hatHafen(z),
    zeilen: z => {
      const aus = [{ schluessel: 'hinweis.hafen-fertig-1' }, { schluessel: 'hinweis.hafen-fertig-2', zeigeAuf: KARTEN_KNOPF }];
      const siederei = GEBAEUDE.garumsiederei;
      if (siederei) aus.splice(1, 0, siederei.abForum > z.forum.stufe
        ? { schluessel: 'hinweis.hafen-garum-spaeter', werte: { stufe: siederei.abForum } }
        : { schluessel: 'hinweis.hafen-garum' });
      return aus;
    }
  },
  {
    /* Land roden (dorf/rodung.js): sobald es zum ersten Mal geht; zeigt auf „Bauen“ und den Streifen im Norden */
    id: 'rodung',
    wann: z => z.forum.stufe >= RODUNG.abForum && rodungInfo(z).zahl === 0 && !rodungInfo(z).laeuft && rodungInfo(z).moeglich.length > 0,
    zeilen: z => {
      const st = streifen(z, 'norden') || streifen(z, rodungInfo(z).moeglich[0]);
      const feld = st ? { x: st.x0, y: st.y0, b: st.x1 - st.x0 + 1, t: st.y1 - st.y0 + 1 } : null;
      return [{ schluessel: 'hinweis.rodung-1', zeigeAuf: '.bau-ecke .leiste-knopf' }, { schluessel: 'hinweis.rodung-2', feld }];
    }
  },
  {
    /* Jahreszeiten (KONZEPT 14.8): der erste Winter, in dem es dich betrifft – mit Hafen oder mit Soldaten */
    id: 'winter',
    wann: z => istWinter(z) && (hatHafen(z) || (z.einwohner || []).some(e => e.rolle === 'soldat')),
    zeilen: z => {
      const aus = [];
      const h = hafenVon(z);
      if (h) aus.push({ schluessel: 'hinweis.winter-hafen', feld: { x: h.x, y: h.y, b: GEBAEUDE.hafen.b, t: GEBAEUDE.hafen.t } });
      if ((z.einwohner || []).some(e => e.rolle === 'soldat')) aus.push({ schluessel: 'hinweis.winter-armee', zeigeAuf: KARTEN_KNOPF });
      aus.push({ schluessel: 'hinweis.winter-ruhe' });
      return aus;
    }
  },
  {
    /* Jahreszeiten (KONZEPT 14.8): der erste Herbst, in dem das Erntefest geht (oder nur Brot/Wein fehlen) */
    id: 'erntefest',
    wann: z => { const m = festInfo(z).moeglich; return m.ok || m.grund === 'zu-teuer'; },
    zeilen: z => {
      const f = (z.gebaeude || []).find(g => g.typ === 'forum'), i = festInfo(z);
      return [
        { schluessel: 'hinweis.fest-1', feld: f ? { x: f.x, y: f.y, b: 4, t: 4 } : null },
        { schluessel: 'hinweis.fest-2', werte: { tage: i.tage, punkte: i.bonus } }
      ];
    }
  },
  {
    id: 'werkzeug',

    wann: z => warDa(z, 'werkzeug') || (z.gebaeude || []).some(g => g.werkzeug > 0),
    zeilen: () => [
      { schluessel: 'hinweis.werkzeug-1', werte: { prozent: prozent(REGELN.werkzeugBonus) } },
      { schluessel: 'hinweis.werkzeug-2', werte: { tage: Math.round(REGELN.werkzeugTakte / TAKTE_PRO_TAG * 10) / 10 } }
    ]
  },
  {
    id: 'luxus',
    wann: z => VOLK.luxus.waren.some(w => warDa(z, w)),
    zeilen: z => [
      { schluessel: 'hinweis.luxus-1', werte: { ware: warenName(VOLK.luxus.waren.find(w => warDa(z, w))) } },
      { schluessel: 'hinweis.luxus-2', werte: { waren: warenNamenText(VOLK.luxus.waren), max: VOLK.luxus.hoechstens } }
    ]
  },
  {
    id: 'handel',
    wann: z => !!handelsVolk(z),
    zeilen: z => [
      { schluessel: 'hinweis.handel-1', werte: { name: handelsVolk(z).name }, zeigeAuf: KARTEN_KNOPF },
      { schluessel: 'hinweis.handel-2' }
    ]
  },
  {
    /* Veteranen (KONZEPT 14.5): beim ersten Veteranen im Dorf */
    id: 'veteran',
    wann: z => !!ersterVeteran(z),
    zeilen: z => {
      const e = ersterVeteran(z);
      return [
        { schluessel: 'hinweis.veteran-1', werte: { name: e.name || '', zahl: kaempfeVon(e), voll: anzeigeName(e), prozent: prozent(VETERANEN.veteranBonus) } },
        { schluessel: 'hinweis.veteran-2', werte: { ab: VETERANEN.erfahrenAb, prozent: prozent(VETERANEN.erfahrenBonus) } },
        { schluessel: 'hinweis.veteran-3', zeigeAuf: '.leiste-knopf[data-id="menue"]' }
      ];
    }
  },
  {
    id: 'triumphbogen',
    wann: z => !!GEBAEUDE.triumphbogen && z.forum.stufe >= GEBAEUDE.triumphbogen.abForum && !zahl(z, 'triumphbogen'),
    zeilen: () => [
      { schluessel: 'hinweis.bogen-1' },
      { schluessel: 'hinweis.bogen-2', werte: { waren: warenNamenText(Object.keys(GEBAEUDE.triumphbogen.kosten)) }, zeigeAuf: KARTEN_KNOPF }
    ]
  },
  {
    id: 'geeint',
    wann: z => !!z.welt?.geeint,
    zeilen: z => [{ schluessel: zahl(z, 'triumphbogen', true) ? 'hinweis.geeint-fertig' : 'hinweis.geeint-bogen' }]
  },
  {
    /* Dorf bedienen (KONZEPT 15.2): sobald es genug zu überblicken gibt – auch für alte Spielstände */
    id: 'dorf-bedienen',
    wann: z => z.forum.stufe >= 2 && (z.gebaeude || []).filter(g => GEBAEUDE[g.typ]?.rezepte || GEBAEUDE[g.typ]?.feld).length >= 5,
    zeilen: () => [
      { schluessel: 'hinweis.dorf-bedienen-1', zeigeAuf: '.leiste-knopf[data-id="uebersicht"]' },
      { schluessel: 'hinweis.dorf-bedienen-2', zeigeAuf: '.bau-ecke .leiste-knopf' },
      { schluessel: 'hinweis.dorf-bedienen-3', zeigeAuf: '.leiste-knopf[data-id="menue"]' }
    ]
  }
];

/* ------------------------------------------------------------------ Aufstieg des Forums */

/* Was eine neue Forum-Stufe bringt, das Wichtigste zuerst. Einträge: Gebäudetyp, 'einheit:<id>', 'rezept:<typ>'
   (neue Wahl am Gebäude) oder 'ausbau:<typ>' (neue Ausbaustufe). Das Fenster zeigt höchstens AUFSTIEG_ZEILEN davon
   mit einem Satz („aufstieg.<eintrag>“, sonst „gebaeude.<typ>“); alle übrigen neuen Gebäude stehen in einer Zeile
   „Außerdem“. Stufen ohne Eintrag zeigen alle neuen Gebäude. */
export const AUFSTIEG = {
  2: ['taverne', 'kaserne', 'ziegelei', 'ausbau:haus'],
  3: ['steinmetz', 'weinberg', 'palisade', 'wachturm'],
  4: ['mine', 'schmied', 'steinmauer', 'einheit:bogenschuetze'],
  5: ['weberei', 'weide', 'einheit:legionaer', 'hafen'],
  6: ['muenzpraegerei', 'olivenhain', 'stall', 'werkstatt'],
  7: ['kaeserei', 'garumsiederei', 'salbenkueche', 'badehaus'],
  8: ['triumphbogen', 'theater', 'balliste']
};
export const AUFSTIEG_ZEILEN = 4;

/** Inhalt des Aufstiegs-Fensters für eine Stufe. → { zeilen: [{ eintrag, art, typ?, einheit? }], ausserdem: [typ] } */
export function aufstiegInhalt(stufe, einheiten = {}) {
  const neu = Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].abForum === stufe && !GEBAEUDE[t].nichtBaubar);
  const liste = (AUFSTIEG[stufe] || neu).filter(e => {
    const [art, id] = e.includes(':') ? e.split(':') : ['gebaeude', e];
    if (art === 'einheit') return einheiten[id]?.abForum === stufe;
    if (art === 'rezept') return (GEBAEUDE[id]?.rezepte || []).some(r => r.abForum === stufe);
    if (art === 'ausbau') return (GEBAEUDE[id]?.stufen || []).some(s => s.abForum === stufe);
    return GEBAEUDE[id]?.abForum === stufe;
  });
  const zeilen = liste.slice(0, AUFSTIEG_ZEILEN).map(e => {
    const [art, id] = e.includes(':') ? e.split(':') : ['gebaeude', e];
    return art === 'einheit' ? { eintrag: e, art, einheit: id } : { eintrag: e, art, typ: id };
  });
  const gezeigt = new Set(zeilen.filter(z => z.art === 'gebaeude').map(z => z.typ));
  return { zeilen, ausserdem: neu.filter(t => !gezeigt.has(t)) };
}

/* Welche Stufen das Fenster zeigt: alle seit dem zuletzt gezeigten Fenster (bedienung.forumGezeigt, setzt
   ui/fenster-menue.js). So passen Meldung und Fenster auch, wenn mehrere Stufen auf einmal dazukommen. → { von, bis } */
export function forumSpanne(z) {
  const bis = z.forum.stufe, gezeigt = z.statistik?.bedienung?.forumGezeigt;
  const von = Number.isInteger(gezeigt) && gezeigt < bis ? Math.max(2, gezeigt + 1) : bis;
  return { von, bis };
}

/** Der Veteran mit den meisten Kämpfen, der gerade als Soldat im Dorf ist, oder null. */
export function ersterVeteran(z) {
  let best = null;
  for (const e of z.einwohner || []) {
    if (e && e.rolle === 'soldat' && !e.fort && rangVon(e) === 'veteran' && (!best || kaempfeVon(e) > kaempfeVon(best))) best = e;
  }
  return best;
}

/** Das erste Volk, mit dem man jetzt handeln könnte (bekannt, erreichbar, nicht feindlich). → { id, name } | null */
export function handelsVolk(z) {
  if (!hatMarkt(z)) return null;
  for (const v of weltInfo(z).voelker) {
    if (!v.bekannt) continue;
    const h = handelInfo(z, v.id);
    if (h.ok && (h.kaufen.length || h.verkaufen.length)) return { id: v.id, name: v.name };
  }
  return null;
}

/** Gesehene Hinweise im Spielstand: { id: 1 }. */
export function hinweisStand(z) {
  if (!z.statistik) z.statistik = {};
  const b = z.statistik.bedienung && typeof z.statistik.bedienung === 'object' ? z.statistik.bedienung : (z.statistik.bedienung = { begruesst: 0, naechte: 0 });
  if (!b.hinweise || typeof b.hinweise !== 'object') b.hinweise = {};
  return b.hinweise;
}

export function hinweisGesehen(z, id) { return !!hinweisStand(z)[id]; }
export function merkeHinweis(z, id) { hinweisStand(z)[id] = 1; }

/** Welcher Hinweis ist jetzt dran? zeit = { seitStart, seitLetztem } (ms). nur = nur diesen prüfen (zum Prüfen).
    → { id, hoch, zeilen } | null */
export function naechsterHinweis(z, lage, zeit = { seitStart: Infinity, seitLetztem: Infinity }, nur = null) {
  const gesehen = hinweisStand(z);
  for (const h of HINWEISE) {
    if (gesehen[h.id] || (nur && h.id !== nur)) continue;
    if (h.amOrt) { if (zeit.seitLetztem < HINWEIS_PAUSE.amOrt) continue; }
    else {
      const ortOk = lage.ort === 'dorf' && lage.auswahl == null || (h.auchWelt && lage.ort === 'welt');
      if (!ortOk) continue;
      if (h.eilig) { if (zeit.seitLetztem < HINWEIS_PAUSE.amOrt) continue; }
      else if (zeit.seitStart < HINWEIS_PAUSE.nachStart || zeit.seitLetztem < HINWEIS_PAUSE.zustand) continue;
    }
    let ja = false;
    try { ja = !!h.wann(z, lage); } catch (f) { console.error('Hinweis ' + h.id, f); }
    if (!ja) continue;
    return { id: h.id, hoch: !!h.hoch, zeilen: h.zeilen(z, lage).slice(0, 3) };
  }
  return null;
}
