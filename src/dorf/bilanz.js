/* Bilanz des Dorfs (KONZEPT 15.2): Wovon gibt es zu wenig, wovon zu viel? Und: welche Gebäude stehen, in welchem Zustand?
   Nur Lesen, verändert z nie. Angezeigt wird beides in ui/fenster-wirtschaft.js.

   warenBilanz(z) rechnet je Ware und Spieltag:
     herein   was die besetzten Betriebe liefern, gebremst, wenn ihnen Zutaten fehlen. Felder: alle Ernten des Jahres auf den
              Tag umgelegt (im Winter wächst nichts, das Lager überbrückt es)
     braucht  was das Volk isst (im Jahresschnitt, der Winter zählt mehr), was Badehaus, Theater und Werkzeug schlucken, und was
              die besetzten Betriebe verarbeiten könnten, wenn genug da wäre
   Daraus das Urteil:
     'zu-wenig'  es fließt mehr ab als zu, und der Vorrat reicht keine VORRAT_TAGE mehr
     'zu-viel'   das Lager ist (fast) voll, und es kommt noch mehr nach – oder eine Ware, mit der man nichts bauen kann, entsteht
                 doppelt so schnell, wie sie gebraucht wird, und liegt schon reichlich da
     'passt'     alles andere
   Eine Ausnahme ist das Brot: Solange keine Ernte ansteht (Herbst, Winter, früher Frühling), muss der Vorrat bis dahin reichen.
   Brot, Mehl und Weizen zählen zusammen; reicht es nicht, ist es 'zu-wenig', auch wenn es übers Jahr gerechnet passt; ein volles Lager ist dann nie 'zu-viel'.
   Laune, Nacht-Anzeige und Winter-Stopp des Hafens bleiben draußen: Das Urteil soll nicht mit der Uhr springen. */

import { TAKTE_PRO_TAG, zeitInfo } from '../kern/zeit.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { WAREN, WAREN_IDS } from '../daten/waren.js';
import { VOLK } from '../daten/volk.js';
import { ZEIT } from '../daten/zeit.js';
import { kapazitaet, menge } from './lager.js';
import { betriebZustand, feldZustand } from './produktion.js';
import { werkzeugLage } from './ausbau.js';

export const VORRAT_TAGE = 4;                   // reicht der Vorrat länger, ist es kein „zu wenig“
const VOLL_AB = 0.9;                            // ab diesem Anteil gilt das Lager als voll
const REICHLICH_AB = 0.5;
const BAUVORRAT = 10;                           // weniger Baustoff ist so gut wie keiner

const ARBEIT_JE_TAG = TAKTE_PRO_TAG * (ZEIT.nachtAb + (1 - ZEIT.nachtAb) * ZEIT.nachtTempoProduktion);
const TAGE_IM_JAHR = ZEIT.tageProJahreszeit * 4;

/* Waren, die man zum Bauen, Ausbauen oder für Soldaten braucht: Ein Vorrat davon ist nie „zu viel“, solange Platz ist. */
let zumBauen = null;
function bauWaren() {
  if (zumBauen) return zumBauen;
  zumBauen = new Set();
  const merke = kosten => { for (const w in kosten || {}) zumBauen.add(w); };
  for (const typ in GEBAEUDE) { merke(GEBAEUDE[typ].kosten); for (const s of GEBAEUDE[typ].stufen || []) merke(s.kosten); }
  for (const e in EINHEITEN) merke(EINHEITEN[e].kosten);
  return zumBauen;
}

/** Ernte eines Feldes je Tag, über das ganze Jahr gemittelt. */
export function ernteJeTag(feld) {
  const saatTakte = feld.saeenIn.length * ZEIT.tageProJahreszeit * TAKTE_PRO_TAG;
  return (Math.floor((saatTakte - 1) / feld.reifNach) + 1) * feld.ertrag / TAGE_IM_JAHR;
}

/** Spieltage bis zur nächsten Weizenernte (0 = ein Feld ist reif), null ohne Weizenfeld. */
export function tageBisErnte(z) {
  const jz = zeitInfo(z).jahreszeit, tagImJahr = z.zeit.takt / TAKTE_PRO_TAG % TAGE_IM_JAHR;
  let tage = null;
  for (const g of z.gebaeude) {
    const feld = GEBAEUDE[g.typ]?.feld;
    if (!feld || feld.ware !== 'weizen' || g.status !== 'aktiv') continue;
    const wuchs = feld.reifNach / TAKTE_PRO_TAG;
    const t = g.feld?.gesaet && jz !== 3 ? Math.max(0, wuchs - (g.feld.wuchs || 0) / TAKTE_PRO_TAG)
      : feld.saeenIn.includes(jz) ? wuchs : TAGE_IM_JAHR - tagImJahr + wuchs;
    if (tage === null || t < tage) tage = t;
  }
  return tage;
}

/* Wie viele Brote im Lager stecken: Mehl und Weizen zählen mit, wenn Bäckerei und Mühle arbeiten */
function brotVorrat(z, liefert) {
  const je = (typ, rein, raus) => { const r = GEBAEUDE[typ].rezepte.find(r => r.rein[rein] && r.raus[raus]); return r ? r.raus[raus] / r.rein[rein] : 0; };
  let n = menge(z, 'brot');
  if (!liefert.has('brot')) return n;
  const jeMehl = je('baeckerei', 'mehl', 'brot');
  n += menge(z, 'mehl') * jeMehl;
  if (liefert.has('mehl')) n += menge(z, 'weizen') * je('muehle', 'weizen', 'mehl') * jeMehl;
  return n;
}

/* Was ein Betrieb ohne Wahl am Tag macht: Rezepte, die im selben Haus aufeinander aufbauen (Trauben → Most → Wein), bilden eine
   Kette und teilen sich die Zeit so, dass nichts liegen bleibt. Mehrere Ketten (Schmelze: Eisen, Gold) teilen sich den Tag. */
function ketten(def, rezepte) {
  const innen = w => rezepte.find(r => r.raus[w]);
  const genutzt = w => rezepte.some(r => r.rein[w]);
  const aus = [];
  for (const ende of rezepte) {
    if (Object.keys(ende.raus).some(genutzt)) continue;           // nur die letzten Glieder
    const k = { zeit: 0, rein: {}, raus: {} };
    const nimm = (r, laeufe) => {
      k.zeit += laeufe * r.takte;
      for (const w in r.raus) k.raus[w] = (k.raus[w] || 0) + r.raus[w] * laeufe;
      for (const w in r.rein) {
        k.rein[w] = (k.rein[w] || 0) + r.rein[w] * laeufe;
        const vor = innen(w);
        if (vor && vor !== r) nimm(vor, r.rein[w] * laeufe / vor.raus[w]);
      }
    };
    nimm(ende, 1);
    aus.push(k);
  }
  return aus;
}

/* Alle arbeitenden Betriebe: { g, rein, raus (je Tag bei voller Arbeit), faktor }; dazu je Ware die, die liefern könnten, aber stehen */
function betriebeJeTag(z) {
  const laufen = [], stehen = {};
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !(def.rezepte || def.feld)) continue;
    const b = betriebZustand(z, g);
    const frei = (def.rezepte || []).filter(r => !(r.abForum > z.forum.stufe));
    const rezepte = b.wahl >= 0 ? [def.rezepte[b.wahl]] : frei;
    const steht = ['im-bau', 'beschaedigt', 'pausiert', 'ohne-strasse', 'keine-arbeiter'].includes(b.grund) ? b.grund : null;
    if (steht) {
      const waren = def.feld ? [def.feld.ware] : rezepte.flatMap(r => Object.keys(r.raus));
      for (const w of new Set(waren)) (stehen[w] ||= []).push({ g, grund: steht });
      continue;
    }
    const kraft = (b.plaetze ? b.besetzt / b.plaetze : 1) * (1 + b.staerke.bonus);
    if (def.feld) { laufen.push({ g, rein: {}, raus: { [def.feld.ware]: ernteJeTag(def.feld) * kraft }, faktor: 1 }); continue; }
    const arbeit = ARBEIT_JE_TAG * kraft * stufenWert(def, g.stufe, 'tempo', 1) * (1 + (b.werkzeug?.bonus || 0));
    for (const k of ketten(def, rezepte)) laufen.push({ g, k, arbeit, rein: {}, raus: {}, faktor: 1 });
  }
  /* Mehrere Ketten in einem Haus: Der Tag wird unter denen aufgeteilt, für die es überhaupt Zutaten gibt */
  const gibtEs = new Set(WAREN_IDS.filter(w => menge(z, w) >= 1));
  for (const o of laufen) for (const w in o.k ? o.k.raus : o.raus) gibtEs.add(w);
  const jeHaus = new Map();
  for (const o of laufen) if (o.k) { const l = jeHaus.get(o.g) || []; l.push(o); jeHaus.set(o.g, l); }
  for (const liste of jeHaus.values()) {
    const kann = liste.filter(o => Object.keys(o.k.rein).every(w => gibtEs.has(w)));
    const teil = kann.length ? kann : liste.slice(0, 1);
    for (const o of liste) {
      const mal = teil.includes(o) ? o.arbeit / teil.length / o.k.zeit : 0;
      /* Zwischenstufen im selben Haus (Most) zählen nicht als Bedarf: Die Kette teilt sie sich selbst ein */
      for (const w in o.k.rein) if (!o.k.raus[w]) o.rein[w] = o.k.rein[w] * mal;
      for (const w in o.k.raus) o.raus[w] = o.k.raus[w] * mal;
    }
  }
  return { laufen: laufen.filter(o => Object.keys(o.raus).some(w => o.raus[w] > 0)), stehen };
}

/* Was das Volk und seine Einrichtungen je Tag verbrauchen (Regeln: dorf/zufriedenheit.js) */
function volkJeTag(z, liefert) {
  const E = VOLK.essen, L = VOLK.luxus, aus = {};
  const n = z.einwohner.filter(e => !e.fort).length;
  const dazu = (w, m) => { if (m > 0) aus[w] = (aus[w] || 0) + m; };
  const essen = n * E.proTag * (3 + E.winterFaktor) / 4;
  /* Solange es keine Bäckerei geben kann, isst das Volk Getreide */
  const brot = GEBAEUDE.baeckerei.abForum <= z.forum.stufe || menge(z, 'brot') >= 1 || liefert.has('brot');
  if (brot) dazu('brot', essen); else dazu('weizen', essen * E.weizenJeMahlzeit);
  const da = w => menge(z, w) >= 1 || liefert.has(w);
  if (da('wein')) dazu('wein', n * E.weinProTag);
  if (da('oel')) dazu('oel', n * E.oelProTag);
  if (L) for (const w of L.waren) if (da(w)) dazu(w, n * L.proTag);
  for (const g of z.gebaeude) {
    const v = GEBAEUDE[g.typ]?.verbraucht;
    if (v && g.status !== 'bau' && g.an !== false) dazu(v.ware, v.proTag);
  }
  const w = werkzeugLage(z);
  if (da('werkzeug')) dazu('werkzeug', w.proTag);
  return aus;
}

/** Bilanz je Ware (siehe oben), nur Waren, um die es im Dorf gerade geht; die dringendsten zuerst. Münzen nicht (dorf/miete.js).
    → [{ ware, menge, platz, herein, braucht, reicht (Tage, null = reicht), urteil, grund, gebaeude, zutat, typ }]
    grund  zu-wenig: 'steht' (gebaeude: ein Betrieb, der sie liefern könnte, steht), 'zutat' (zutat: die fehlt den Betrieben),
                     'kein-betrieb' (typ: der sie herstellt), 'umstellen' (gebaeude: macht gerade etwas anderes, könnte sie aber
                     liefern), 'mehr' (typ: davon braucht es noch einen), 'bis-ernte' (nur Brot; ernte: Tage bis zur nächsten)
           zu-viel:  'voll' oder 'mehr-als-noetig' · passt: 'reicht' (Vorrat hält reicht Tage), sonst null */
export function warenBilanz(z) {
  const { laufen, stehen } = betriebeJeTag(z);
  const liefert = new Set(laufen.flatMap(o => Object.keys(o.raus)));
  const volk = volkJeTag(z, liefert), kap = kapazitaet(z);
  const summe = (feld, gebremst) => {
    const s = {};
    for (const o of laufen) for (const w in o[feld]) s[w] = (s[w] || 0) + o[feld][w] * (gebremst ? o.faktor : 1);
    return s;
  };
  /* Betriebe ohne genug Zutaten liefern weniger; das setzt sich in der Kette fort */
  const bedarf = summe('rein', false);
  for (let i = 0; i < 8; i++) {
    const zu = summe('raus', true);
    for (const o of laufen) {
      let f = 1;
      for (const w in o.rein) if (o.rein[w] > 0) f = Math.min(f, ((zu[w] || 0) + menge(z, w) / VORRAT_TAGE) / (bedarf[w] + (volk[w] || 0)));
      o.faktor = f;
    }
  }
  const herein = summe('raus', true), aus = [];
  for (const ware of WAREN_IDS) {
    if (ware === 'muenzen') continue;
    const m = Math.floor(menge(z, ware)), h = herein[ware] || 0, b = (bedarf[ware] || 0) + (volk[ware] || 0);
    /* Baustoff, von dem nichts da ist, obwohl ein Betrieb dafür steht: auch ohne festen Verbrauch zu wenig */
    const ausgegangen = !h && m < BAUVORRAT && !!stehen[ware] && bauWaren().has(ware);
    if (!m && !h && !b && !ausgegangen) continue;
    const e = { ware, menge: m, platz: kap, herein: h, braucht: b, reicht: null, urteil: 'passt', grund: null, gebaeude: null, zutat: null, typ: null };
    const luecke = b - h;
    if (ausgegangen || luecke > Math.max(0.1, b * 0.05)) {
      if (luecke > 0) e.reicht = m / luecke;
      if (ausgegangen || e.reicht < VORRAT_TAGE) {
        e.urteil = 'zu-wenig';
        const macher = Object.keys(GEBAEUDE).find(t => GEBAEUDE[t].feld?.ware === ware || GEBAEUDE[t].rezepte?.some(r => r.raus[ware]));
        const gebremst = laufen.find(o => o.raus[ware] > 0 && o.faktor < 0.9);
        e.typ = macher || null;
        if (stehen[ware]) { e.grund = 'steht'; e.gebaeude = stehen[ware][0].g.id; e.typ = stehen[ware][0].g.typ; }
        else if (gebremst) {
          e.grund = 'zutat';
          e.zutat = Object.keys(gebremst.rein).sort((p, q) => knapp(p) - knapp(q))[0];
        } else if (liefert.has(ware)) e.grund = 'mehr';
        else {
          const andere = z.gebaeude.find(g => g.typ === macher && g.status === 'aktiv' && GEBAEUDE[macher].wahl);
          e.grund = andere ? 'umstellen' : 'kein-betrieb';
          if (andere) e.gebaeude = andere.id;
        }
      } else e.grund = 'reicht';
    } else if (kap > 0 && m >= kap * VOLL_AB && h > b) { e.urteil = 'zu-viel'; e.grund = 'voll'; }
    else if (kap > 0 && !bauWaren().has(ware) && h > 2 * b && m >= kap * REICHLICH_AB) { e.urteil = 'zu-viel'; e.grund = 'mehr-als-noetig'; }
    if (ware === 'brot' && e.urteil !== 'zu-wenig') {
      const zuViel = e.urteil === 'zu-viel';
      const E = VOLK.essen, ernte = tageBisErnte(z), winter = zeitInfo(z).jahreszeit === 3;
      const proTag = z.einwohner.filter(e => !e.fort).length * E.proTag * (winter ? E.winterFaktor : 1), reicht = proTag > 0 ? brotVorrat(z, liefert) / proTag : Infinity;
      if (ernte !== null && reicht < ernte) Object.assign(e, { urteil: 'zu-wenig', grund: 'bis-ernte', reicht, ernte, typ: 'weizenfeld' });
      /* Ein volles Lager vor und im Winter ist Vorsorge, kein Überfluss */
      else if (e.urteil === 'zu-viel' && ernte !== null && zeitInfo(z).jahreszeit >= 2) Object.assign(e, { urteil: 'passt', grund: 'reicht', reicht });
      e.satt = zuViel && e.urteil !== 'zu-wenig';
    }
    aus.push(e);
  }
  /* Gibt es mehr Brot, als das Dorf braucht, fehlt auch kein Weizen und kein Mehl: Dann stehen nur mehr Mühlen und Bäckereien da als nötig */
  if (aus.some(e => e.ware === 'brot' && e.satt)) {
    for (const e of aus) if ((e.ware === 'weizen' || e.ware === 'mehl') && e.urteil === 'zu-wenig') Object.assign(e, { urteil: 'passt', grund: null, gebaeude: null, zutat: null, typ: null, reicht: null });
  }
  for (const e of aus) delete e.satt;
  function knapp(w) { return ((herein[w] || 0) + menge(z, w) / VORRAT_TAGE) / ((bedarf[w] || 0) + (volk[w] || 0) || 1); }
  const rang = { 'zu-wenig': 0, 'zu-viel': 1, passt: 2 };
  return aus.sort((a, b) => rang[a.urteil] - rang[b.urteil]);
}

/* ------------------------------------------------------------------ Gebäude */

/** Zustand eines Gebäudes in einem Wort, für die Liste: { art, grund, fehlt } – art: 'laeuft' | 'steht' | 'bau' | 'ausbau' | 'ruhig'
    (ruhig = hat nichts zu tun: Haus, Mauer, Deko, leeres Feld außerhalb der Saatzeit) */
export function gebaeudeZustand(z, g) {
  const def = GEBAEUDE[g.typ];
  if (g.status === 'bau' || g.status === 'ausbau' || g.status === 'umzug') return { art: g.status === 'umzug' ? 'bau' : g.status, grund: null, fehlt: [] };
  if (g.schaden > 0) return { art: 'steht', grund: 'beschaedigt', fehlt: [] };
  if (def.feld) {
    const f = feldZustand(z, g);
    if (f.phase === 'reif') return { art: 'laeuft', grund: 'reif', fehlt: [] };
    if (f.grund === 'falsche-jahreszeit') return { art: 'ruhig', grund: 'falsche-jahreszeit', fehlt: [] };
    return f.grund ? { art: 'steht', grund: f.grund, fehlt: [] } : { art: 'laeuft', grund: null, fehlt: [] };
  }
  if (!def.arbeitsplaetze) return { art: 'ruhig', grund: null, fehlt: [] };
  const b = betriebZustand(z, g);
  return b.grund && b.grund !== 'nacht' ? { art: 'steht', grund: b.grund, fehlt: b.fehlt } : { art: 'laeuft', grund: null, fehlt: [] };
}

/** Alle Gebäude nach Typ, in der Reihenfolge des Baumenüs.
    → [{ typ, gruppe, zahl, steht: n, bau: n, teile: [{ id, stufe, art, grund, fehlt }] }] (teile: was steht zuerst, dann nach Stufe) */
export function gebaeudeBilanz(z) {
  const je = new Map();
  for (const typ in GEBAEUDE) je.set(typ, null);
  for (const g of z.gebaeude) {
    if (!GEBAEUDE[g.typ]) continue;
    const e = je.get(g.typ) || { typ: g.typ, gruppe: GEBAEUDE[g.typ].gruppe, zahl: 0, steht: 0, bau: 0, teile: [] };
    const zu = gebaeudeZustand(z, g);
    e.zahl++;
    if (zu.art === 'steht') e.steht++;
    if (zu.art === 'bau' || zu.art === 'ausbau') e.bau++;
    e.teile.push({ id: g.id, stufe: g.typ === 'forum' ? z.forum.stufe : g.stufe || 1, ...zu });
    je.set(g.typ, e);
  }
  const rang = { steht: 0, bau: 1, ausbau: 2, laeuft: 3, ruhig: 4 };
  const aus = [...je.values()].filter(Boolean);
  for (const e of aus) e.teile.sort((a, b) => rang[a.art] - rang[b.art] || a.stufe - b.stufe || a.id - b.id);
  return aus;
}
