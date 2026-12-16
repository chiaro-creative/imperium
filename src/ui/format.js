/* Kleine Helfer, die Zahlen und Absagen in Worte fassen. Ohne Browser (läuft auch in den Tests). */

import { WAREN } from '../daten/waren.js';
import { GRUPPEN, GEBAEUDE } from '../daten/gebaeude.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { kette, hersteller, verwendung } from '../daten/ketten.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { TAKTE_PRO_SEKUNDE } from '../kern/konstanten.js';
import { text, hatText } from '../texte.js';

/** Name einer Ware („Holz“). */
export function warenName(ware) { return WAREN[ware]?.name || ware; }

/** Ganze Zahl zum Anzeigen (Lagerbestände sind ganz, sicherheitshalber abgerundet). */
export function ganz(n) { return Math.floor(Number(n) || 0); }

/** { holz: 20, stein: 10 } → „20 Holz, 10 Stein“. Leer → ''. */
export function warenText(waren) {
  const teile = [];
  for (const ware in waren || {}) if (waren[ware] > 0) {
    const n = Math.ceil(waren[ware]);
    teile.push(n + ' ' + (n === 1 && WAREN[ware]?.einzahl ? WAREN[ware].einzahl : warenName(ware)));   // „1 Waffe“, nicht „1 Waffen“
  }
  return teile.join(', ');
}

/** Liste von Waren-IDs → „Mehl und Holz“. */
export function warenNamenText(liste) {
  const namen = (liste || []).map(warenName);
  if (namen.length <= 1) return namen.join('');
  return namen.slice(0, -1).join(', ') + ' und ' + namen[namen.length - 1];
}

/** Absage der Spiellogik { ok: false, grund, … } in Worten. Kennt die Zusatzwerte fehlt, abForum, grenze. */
export function grundText(antwort) {
  if (!antwort || antwort.ok) return '';
  const g = antwort.grund;
  if (g === 'zu-teuer') return antwort.fehlt ? text('grund.zu-teuer', { fehlt: warenText(antwort.fehlt) }) : text('grund.zu-teuer-kurz');
  if (g === 'forum-stufe') return antwort.abForum ? text('grund.forum-stufe', { abForum: antwort.abForum }) : text('grund.forum-stufe-kurz');
  if (g === 'zu-viele-soldaten') return text('grund.zu-viele-soldaten', { grenze: antwort.grenze ?? '?' });
  if (hatText('grund.' + g)) return text('grund.' + g);
  return text('grund.nicht-moeglich');
}

/** Dauer in Takten als kurzer Text: „40 s“, „3 Min.“, „2 Tagen“ (für „in …“). */
export function dauerText(takte) {
  const t = Math.max(0, takte || 0);
  if (t >= TAKTE_PRO_TAG * 0.9) {
    const tage = Math.round(t / TAKTE_PRO_TAG * 2) / 2;          // auf halbe Tage
    if (tage <= 1) return text('dauer.tag');
    return text('dauer.tage', { zahl: String(tage).replace('.5', '½').replace(/^0½$/, '½') });
  }
  const sekunden = Math.ceil(t / TAKTE_PRO_SEKUNDE);
  if (sekunden < 90) return text('dauer.sekunden', { zahl: Math.max(1, sekunden) });
  return text('dauer.minuten', { zahl: Math.round(sekunden / 60) });
}

/** Anteil 0 … 1 begrenzen (für Balken). */
/** Takte als Uhr „m:ss“ bei einfachem Tempo (10 Takte = 1 Sekunde) – für Bauzeiten. */
export function uhrText(takte) {
  const s = Math.max(0, Math.ceil((takte || 0) / 10));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function anteil(wert) {
  const w = Number(wert);
  return w > 0 ? Math.min(1, w) : 0;
}

/** Name einer Gebäudegruppe wie auf den Reitern des Baumenüs (aus GRUPPEN, damit Reiter und Karte gleich heißen). */
export function gruppeName(id) { return GRUPPEN.find(g => g.id === id)?.name || ''; }

/** „Ein Auftrag hängt aus.“ · „3 Aufträge hängen aus.“ · „Gerade hängt kein Auftrag aus.“ */
export function tafelText(n) {
  if (!(n > 0)) return text('karte.tafel-offen-0');
  return n === 1 ? text('karte.tafel-offen-1') : text('karte.tafel-offen', { zahl: n });
}

/* ------------------------------------------------------------------ Warenketten (daten/ketten.js) */

/* stufe = Forum-Stufe des Dorfs: Genannt wird nur, was es dort schon gibt (Golderz erst ab Forum 6). */

/** „Woher: Holz ← Holzfäller, Mehl ← Mühle“ – leer, wenn das Gebäude nichts braucht. */
export function woherText(typ, stufe) {
  const teile = kette(typ, stufe).rein.map(w => warenName(w) + ' ← ' + (hersteller(w, stufe).map(t => GEBAEUDE[t].name).join(', ') || '?'));
  return teile.length ? text('kette.woher', { liste: teile.join(', ') }) : '';
}

/** „Wohin: Bretter → Wache, Bauten“ – wofür das Erzeugnis gut ist (höchstens vier Ziele, dann „+2“). */
export function wohinText(typ, stufe) {
  const teile = [];
  for (const w of kette(typ, stufe).raus) {
    const v = verwendung(w, stufe), ziele = [];
    if (v.volk) ziele.push(text('kette.' + v.volk));
    for (const id of v.einheiten) ziele.push(EINHEITEN[id].name);
    if (v.bau) ziele.push(text('kette.bau'));
    for (const t of v.betriebe) ziele.push(GEBAEUDE[t].name);
    for (const t of v.heizt || []) ziele.push(GEBAEUDE[t].name);      // Badehaus heizt mit Holz, Theater braucht Stoff
    if (w === 'werkzeug') ziele.push(text('kette.werkzeug'));         // Werkzeug nimmt jeder Betrieb (dorf/produktion.js)
    if (!ziele.length) ziele.push(text('kette.handel'));
    const mehr = ziele.length > 4 ? ziele.length - 4 : 0;
    teile.push(warenName(w) + ' → ' + ziele.slice(0, 4).join(', ') + (mehr ? ' +' + mehr : ''));
  }
  return teile.length ? text('kette.wohin', { liste: teile.join(' · ') }) : '';
}
