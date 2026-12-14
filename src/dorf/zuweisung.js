/* Leute von Hand einteilen (Vorbild Fallout Shelter). Die Automatik in dorf/einwohner.js bleibt: Wer nicht
   eingeteilt ist, sucht sich weiter selbst eine Stelle. Wen der Spieler einteilt, der ist „fest“:
     e.fest = Gebäude-ID   die Automatik nimmt ihn dort nicht weg (auch die Taverne zieht ihn nicht ab)
   Die feste Einteilung endet, wenn das Gebäude verschwindet (Abriss), pausiert wird, er Rekrut/Soldat wird oder
   wegzieht. Während eines Umzugs oder Ausbaus bleibt sie bestehen: er hilft solange woanders aus und kehrt zurück,
   sobald der Betrieb wieder läuft (pflegeFeste, jeden Takt aus dorf/einwohner.js).

   Vertrag:
     leuteListe(z)                    → [{ id, name, staerke, rolle, arbeit, arbeitName, passt, fest, aussehen, einheit }]
     kannZuweisen(z, einwohnerId, gebaeudeId)
                                      → { ok: true, tausch: einwohnerId | null, passt, bleibt }
                                        | { ok: false, grund: 'unbekannt' | 'zieht-weg' | 'soldat' | 'kein-betrieb'
                                                              | 'im-bau' | 'pausiert' | 'schon-dort' | 'voll' }
     weiseZu(z, einwohnerId, gebaeudeId)  → wie kannZuweisen; danach e.fest = gebaeudeId. Ereignis 'einwohner-zugewiesen'
     loeseZuweisung(z, einwohnerId)   → { ok } – wieder der Automatik überlassen (er bleibt erst einmal, wo er ist)
     besteFuer(z, gebaeudeId)         → [einwohnerId, …] die beste Besetzung (höchstens so viele wie Arbeitsplätze)
     holeBeste(z, gebaeudeId)         → { ok, geholt: [einwohnerId, …] } – teilt besteFuer() fest ein
     betriebeFuer(z, einwohnerId)     → [{ id, typ, name, passt, frei, tausch }] wohin er kann, passende zuerst
     staerkeVon(z, g)                 → { passend, plaetze, bonus } wie in betriebZustand */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { passt, staerkeFuer } from '../daten/staerken.js';
import { bus } from '../kern/bus.js';
import { gebaeudeNachId, einwohnerNachId } from '../kern/zustand.js';

const nein = grund => ({ ok: false, grund });

/* Arbeitsplätze, die ein Gebäude gerade bietet (wie stellen() in einwohner.js): nur fertig und nicht pausiert. */
function plaetzeJetzt(g) {
  const def = GEBAEUDE[g.typ];
  return def && def.arbeitsplaetze && g.status === 'aktiv' && g.an !== false ? def.arbeitsplaetze : 0;
}

const istVolk = e => !!e && !e.fort && (e.rolle === 'frei' || e.rolle === 'arbeiter');
const arbeitetIn = (e, g) => !!e && e.rolle === 'arbeiter' && e.arbeit === g.id;

/* Wer muss weichen, wenn der Betrieb voll ist? Wer nicht fest ist, am schlechtesten passt – bei Gleichstand
   der zuletzt Gekommene. null = alle dort sind fest eingeteilt. */
function wenTauschen(z, g, ausser, finde) {
  let wahl = null, schlecht = -1;
  for (const id of g.arbeiter || []) {
    const a = finde(id);
    if (!a || a === ausser || a.fest === g.id) continue;
    const w = passt(a.staerke, g.typ) ? 0 : 1;
    if (w >= schlecht) { schlecht = w; wahl = a; }
  }
  return wahl;
}

function ausDerArbeit(e) {
  if (e.aktion === 'arbeitet') { e.aktion = 'steht'; e.sichtbar = true; }
}

/* Setzt e in g ein. Ist g voll, tauscht er mit wenTauschen(); der muss weichen und übernimmt – wenn es geht –
   die alte Stelle von e. → der Getauschte oder null; false, wenn es nicht ging. */
function setzeEin(z, e, g, findeE, findeG) {
  const plaetze = plaetzeJetzt(g);
  if (!plaetze) return false;
  if (!Array.isArray(g.arbeiter)) g.arbeiter = [];
  g.arbeiter = g.arbeiter.filter(id => id !== e.id);
  let weg = null;
  if (g.arbeiter.length >= plaetze) {
    weg = wenTauschen(z, g, e, findeE);
    if (!weg) return false;
  }
  const alt = e.rolle === 'arbeiter' && e.arbeit != null ? findeG(e.arbeit) : null;
  if (alt && Array.isArray(alt.arbeiter)) alt.arbeiter = alt.arbeiter.filter(id => id !== e.id);
  if (weg) {
    g.arbeiter = g.arbeiter.filter(id => id !== weg.id);
    weg.arbeit = null; weg.rolle = 'frei';
    ausDerArbeit(weg);
    if (alt && alt !== g && plaetzeJetzt(alt) > alt.arbeiter.length) {
      weg.rolle = 'arbeiter'; weg.arbeit = alt.id;
      alt.arbeiter.push(weg.id);
    }
  }
  if (e.arbeit !== g.id) ausDerArbeit(e);
  e.rolle = 'arbeiter'; e.arbeit = g.id;
  g.arbeiter.push(e.id);
  return weg;
}

const findeIn = z => {
  const e = new Map(), g = new Map();
  for (const a of z.einwohner) e.set(a.id, a);
  for (const b of z.gebaeude) g.set(b.id, b);
  return [id => e.get(id) || null, id => g.get(id) || null];
};

/* ------------------------------------------------------------------ Auskünfte */

/** Passende Arbeiter und Bonus eines Betriebs. bonus = REGELN.staerkeBonus × passende ÷ Arbeitsplätze. */
export function staerkeVon(z, g) {
  const def = g ? GEBAEUDE[g.typ] : null;
  const plaetze = (def && def.arbeitsplaetze) || 0;
  let passend = 0;
  if (plaetze && Array.isArray(g.arbeiter)) {
    for (let i = 0; i < g.arbeiter.length && i < plaetze; i++) {
      const e = einwohnerNachId(z, g.arbeiter[i]);
      if (arbeitetIn(e, g) && passt(e.staerke, g.typ)) passend++;
    }
  }
  return { passend, plaetze, bonus: plaetze ? REGELN.staerkeBonus * passend / plaetze : 0 };
}

/** Alle Einwohner für die Anzeige (ohne die, die gerade wegziehen). */
export function leuteListe(z) {
  const [, findeG] = findeIn(z);
  const aus = [];
  for (const e of z.einwohner) {
    if (e.fort) continue;
    const g = e.rolle === 'arbeiter' && e.arbeit != null ? findeG(e.arbeit) : null;
    aus.push({
      id: e.id, name: e.name || '', staerke: e.staerke || null, rolle: e.rolle,
      arbeit: g ? g.id : null, arbeitName: g ? GEBAEUDE[g.typ].name : null,
      passt: !!g && passt(e.staerke, g.typ),
      fest: e.fest != null && istVolk(e),
      festIn: istVolk(e) ? e.fest ?? null : null,
      aussehen: e.aussehen | 0, einheit: e.einheit || null
    });
  }
  return aus;
}

/** Darf der Einwohner in diesen Betrieb? Siehe Vertrag oben. */
export function kannZuweisen(z, einwohnerId, gebaeudeId) {
  const e = einwohnerNachId(z, einwohnerId);
  if (!e) return nein('unbekannt');
  if (e.fort) return nein('zieht-weg');
  if (e.rolle === 'soldat' || e.rolle === 'rekrut') return nein('soldat');
  if (e.rolle !== 'frei' && e.rolle !== 'arbeiter') return nein('unbekannt');
  const g = gebaeudeNachId(z, gebaeudeId);
  if (!g) return nein('unbekannt');
  const def = GEBAEUDE[g.typ];
  if (!def || !def.arbeitsplaetze) return nein('kein-betrieb');
  if (g.status !== 'aktiv') return nein('im-bau');
  if (g.an === false) return nein('pausiert');
  const p = passt(e.staerke, g.typ);
  if (arbeitetIn(e, g)) return e.fest === g.id ? nein('schon-dort') : { ok: true, tausch: null, passt: p, bleibt: true };
  const zahl = Array.isArray(g.arbeiter) ? g.arbeiter.filter(id => id !== e.id).length : 0;
  if (zahl < def.arbeitsplaetze) return { ok: true, tausch: null, passt: p, bleibt: false };
  const [findeE] = findeIn(z);
  const weg = wenTauschen(z, g, e, findeE);
  if (!weg) return nein('voll');
  return { ok: true, tausch: weg.id, passt: p, bleibt: false };
}

/** Teilt den Einwohner fest in den Betrieb ein (bei vollem Betrieb mit Tausch). */
export function weiseZu(z, einwohnerId, gebaeudeId) {
  const p = kannZuweisen(z, einwohnerId, gebaeudeId);
  if (!p.ok) return p;
  const e = einwohnerNachId(z, einwohnerId), g = gebaeudeNachId(z, gebaeudeId);
  if (!p.bleibt) {
    const [findeE, findeG] = findeIn(z);
    if (setzeEin(z, e, g, findeE, findeG) === false) return nein('voll');
  }
  e.fest = g.id;
  bus.melde('einwohner-zugewiesen', { einwohner: e, gebaeude: g, tausch: p.tausch });
  return { ok: true, tausch: p.tausch, passt: p.passt };
}

/** Feste Einteilung lösen: Die Automatik darf ihn wieder umsetzen. */
export function loeseZuweisung(z, einwohnerId) {
  const e = einwohnerNachId(z, einwohnerId);
  if (!e) return nein('unbekannt');
  e.fest = null;
  return { ok: true };
}

/** Die beste Besetzung für einen Betrieb: zuerst passende Leute, die schon dort sind, dann passende Freie, dann
    passende Arbeiter aus Betrieben, die nicht zu ihnen passen. Passende aus passenden Betrieben und fest
    Eingeteilte bleiben, wo sie sind. Reicht es nicht, füllen die bisherigen Arbeiter auf. */
export function besteFuer(z, gebaeudeId) {
  const g = gebaeudeNachId(z, gebaeudeId);
  if (!g || !plaetzeJetzt(g)) return [];
  const plaetze = plaetzeJetzt(g);
  const [, findeG] = findeIn(z);
  const kandidaten = [];
  for (const e of z.einwohner) {
    if (!istVolk(e) || !passt(e.staerke, g.typ)) continue;
    let rang;
    if (arbeitetIn(e, g)) rang = 0;
    else if (e.fest != null && e.fest !== g.id) continue;
    else if (e.rolle === 'frei') rang = 1;
    else {
      const alt = findeG(e.arbeit);
      if (alt && passt(e.staerke, alt.typ)) continue;
      rang = 2;
    }
    kandidaten.push([rang, e.id]);
  }
  kandidaten.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const aus = kandidaten.slice(0, plaetze).map(k => k[1]);
  for (const id of g.arbeiter || []) {
    if (aus.length >= plaetze) break;
    if (!aus.includes(id)) aus.push(id);
  }
  return aus;
}

/** Holt die beste Besetzung (besteFuer) und teilt sie fest ein. */
export function holeBeste(z, gebaeudeId) {
  const g = gebaeudeNachId(z, gebaeudeId);
  if (!g) return nein('unbekannt');
  const geholt = [];
  for (const id of besteFuer(z, gebaeudeId)) {
    const e = einwohnerNachId(z, id);
    if (arbeitetIn(e, g) && !passt(e.staerke, g.typ)) continue;      // Lückenfüller nicht festnageln
    const r = weiseZu(z, id, gebaeudeId);
    if (r.ok) geholt.push(id);
  }
  return { ok: true, geholt };
}

/** Wohin kann der Einwohner? Alle laufenden Betriebe mit freiem oder tauschbarem Platz, passende zuerst,
    dann die mit freien Plätzen. */
export function betriebeFuer(z, einwohnerId) {
  const e = einwohnerNachId(z, einwohnerId);
  if (!e) return [];
  const aus = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.arbeitsplaetze) continue;
    const p = kannZuweisen(z, einwohnerId, g.id);
    if (!p.ok || p.bleibt) continue;
    const frei = def.arbeitsplaetze - (g.arbeiter || []).filter(id => id !== e.id).length;
    aus.push({ id: g.id, typ: g.typ, name: def.name, passt: p.passt, frei: Math.max(0, frei), tausch: p.tausch });
  }
  aus.sort((a, b) => (b.passt - a.passt) || (b.frei > 0) - (a.frei > 0) || a.name.localeCompare(b.name, 'de') || a.id - b.id);
  return aus;
}

/* ------------------------------------------------------------------ jeden Takt (aus dorf/einwohner.js) */

/** Hält die festen Einteilungen stimmig. nachId = Gebäude nach ID, ew = Einwohner nach ID (Merker aus einwohner.js).
    Endet: Gebäude weg, pausiert, kein Betrieb, Einwohner Rekrut/Soldat oder zieht weg.
    Läuft der Betrieb wieder (nach Umzug/Ausbau), kommt der Eingeteilte zurück – notfalls per Tausch. */
export function pflegeFeste(z, nachId, ew) {
  for (const e of z.einwohner) {
    if (e.fest == null) continue;
    const g = nachId.get(e.fest);
    if (!g || g.an === false || !istVolk(e) || !(GEBAEUDE[g.typ] && GEBAEUDE[g.typ].arbeitsplaetze)) { e.fest = null; continue; }
    if (arbeitetIn(e, g) || !plaetzeJetzt(g)) continue;
    if (setzeEin(z, e, g, id => ew.get(id) || null, id => nachId.get(id) || null) === false) e.fest = null;   // alle Plätze fest vergeben
  }
}

/** Welche Stärke passt zum Gebäude (Anzeige)? → Stärke-ID oder null */
export { staerkeFuer };
