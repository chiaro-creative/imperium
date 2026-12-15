/* Land roden (KONZEPT 14.3). Reine Spiellogik ohne Browser.

   Ab Forum 4 lässt sich an einer Seite des Baufelds (Norden, Osten, Süden, Westen) ein Streifen Wald roden:
   RODUNG.streifen Kacheln breit, so lang wie die Seite des Felds. Das kostet Münzen und Werkzeug (jede weitere Rodung
   mehr, daten/rodung.js), dauert einen Tag und bringt Holz, das nach und nach ins Lager kommt. Danach gehört der
   Streifen zum Baufeld (kern/raster.js: baufeld). Es läuft immer nur eine Rodung.

   Grenze: eine Kachel Wald bleibt am Kartenrand, im Süden endet das Feld vor dem Ufer (raster.js: FELD_GRENZE).
   Der letzte Streifen an einer Seite kann darum nur eine Kachel breit sein.

   Gespeichert wird je Seite die ZAHL der Streifen, nicht ihre Lage: Wächst das Forum, liegt das Gerodete weiter
   außen an das größere Quadrat an. Das Feld ist so nie kleiner als vorher (am Rand der Karte hört es einfach auf).

   Zustand (gespeichert, wird beim ersten Zugriff angelegt – Spielstände ohne ihn laden wie bisher):
     z.rodung = { norden: n, osten: n, sueden: n, westen: n,   fertige Streifen je Seite
                  zahl: n,                                     fertige Rodungen insgesamt (Nummer der nächsten − 1)
                  laeuft: null | { seite, nummer, start, dauer, holz, geliefert, x0, y0, x1, y1 } }

   Ereignis: 'gerodet' { seite, nummer } (KONZEPT 14.9), wenn eine Rodung fertig ist.
   Absagen (grund): 'forum-stufe' { abForum }, 'laeuft' { seite, rest }, 'kein-platz' { seite }, 'zu-teuer' { fehlt },
   'unbekannt' (keine Seite dieses Namens). */

import { RODUNG } from '../daten/rodung.js';
import { bus } from '../kern/bus.js';
import { geaendert } from '../kern/zustand.js';
import { baufeld, FELD_GRENZE } from '../kern/raster.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { fehlt, nimm, gib } from './lager.js';

/** Die vier Seiten in fester Reihenfolge. */
export const SEITEN = ['norden', 'osten', 'sueden', 'westen'];

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });
const ganz = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };

/** Der Stand im Spielstand; legt ihn beim ersten Zugriff an und repariert, was nicht passt. */
export function stand(z) {
  let r = z.rodung;
  if (!r || typeof r !== 'object' || Array.isArray(r)) r = z.rodung = {};
  for (const s of SEITEN) r[s] = ganz(r[s]);
  r.zahl = Math.max(ganz(r.zahl), SEITEN.reduce((n, s) => n + r[s], 0));
  const l = r.laeuft;
  if (l && !(SEITEN.includes(l.seite) && Number.isFinite(l.start) && l.dauer > 0 && Number.isFinite(l.x0))) r.laeuft = null;
  else if (!l) r.laeuft = null;
  return r;
}

/** Was die Rodung Nummer n kostet: { muenzen, werkzeug }. */
export function rodungsKosten(nummer) {
  const n = Math.max(1, ganz(nummer));
  return {
    muenzen: RODUNG.muenzenJe * n,
    werkzeug: Math.min(RODUNG.werkzeugHoechstens, RODUNG.werkzeugGrund + RODUNG.werkzeugJe * n)
  };
}

/** Der Streifen, der an dieser Seite als nächstes gerodet würde: { seite, x0, y0, x1, y1, breite, laenge, kacheln }
    (Kacheln, einschließlich) oder null, wenn an dieser Seite kein Platz mehr ist. */
export function streifen(z, seite) {
  const f = baufeld(z), G = FELD_GRENZE, s = RODUNG.streifen;
  let x0 = f.x0, y0 = f.y0, x1 = f.x1, y1 = f.y1;
  if (seite === 'norden') { if (f.y0 <= G.y0) return null; y1 = f.y0 - 1; y0 = Math.max(G.y0, f.y0 - s); }
  else if (seite === 'sueden') { if (f.y1 >= G.y1) return null; y0 = f.y1 + 1; y1 = Math.min(G.y1, f.y1 + s); }
  else if (seite === 'westen') { if (f.x0 <= G.x0) return null; x1 = f.x0 - 1; x0 = Math.max(G.x0, f.x0 - s); }
  else if (seite === 'osten') { if (f.x1 >= G.x1) return null; x0 = f.x1 + 1; x1 = Math.min(G.x1, f.x1 + s); }
  else return null;
  const quer = seite === 'norden' || seite === 'sueden';
  const b = x1 - x0 + 1, h = y1 - y0 + 1;
  return { seite, x0, y0, x1, y1, breite: quer ? h : b, laenge: quer ? b : h, kacheln: b * h };
}

/** Holz aus einem Streifen. */
export function holzAus(kacheln) { return Math.max(1, Math.round(kacheln * RODUNG.holzJeKachel)); }

/** Läuft gerade eine Rodung? → { seite, nummer, fortschritt 0…1, restTakte, x0, y0, x1, y1, holz, geliefert } | null */
export function laufendeRodung(z) {
  const l = z.rodung && z.rodung.laeuft;
  if (!l) return null;
  const vergangen = Math.max(0, (z.zeit?.takt || 0) - l.start);
  return { ...l, fortschritt: Math.min(1, vergangen / l.dauer), restTakte: Math.max(0, l.dauer - vergangen) };
}

/** Kann an dieser Seite gerodet werden? Verändert nichts.
    → { ok, seite, nummer, kosten, streifen, holz, dauer } | { ok: false, grund, … } – die Absage nennt, wo es geht,
    auch Kosten und Streifen (für die Anzeige der Preise). */
export function kannRoden(z, seite) {
  if (!SEITEN.includes(seite)) return nein('unbekannt');
  if (z.forum.stufe < RODUNG.abForum) return nein('forum-stufe', { abForum: RODUNG.abForum });
  const r = z.rodung ? stand(z) : null;
  const l = r && r.laeuft;
  if (l) return nein('laeuft', { seite: l.seite, rest: Math.max(0, l.dauer - ((z.zeit?.takt || 0) - l.start)) });
  const st = streifen(z, seite);
  if (!st) return nein('kein-platz', { seite });
  const nummer = (r ? r.zahl : 0) + 1, kosten = rodungsKosten(nummer);
  const mehr = { seite, nummer, kosten, streifen: st, holz: holzAus(st.kacheln), dauer: Math.round(RODUNG.dauerTage * TAKTE_PRO_TAG) };
  const f = fehlt(z, kosten);
  if (Object.keys(f).length) return nein('zu-teuer', { fehlt: f, ...mehr });
  return { ok: true, ...mehr };
}

/** Beginnt die Rodung: nimmt die Kosten, die Arbeit läuft einen Tag (taktRodung). → wie kannRoden */
export function rode(z, seite) {
  const p = kannRoden(z, seite);
  if (!p.ok) return p;
  nimm(z, p.kosten);
  const r = stand(z), st = p.streifen;
  r.laeuft = { seite, nummer: p.nummer, start: z.zeit.takt, dauer: p.dauer, holz: p.holz, geliefert: 0,
    x0: st.x0, y0: st.y0, x1: st.x1, y1: st.y1 };
  bus.melde('rodung-begonnen', { seite, nummer: p.nummer });
  return p;
}

/** Ein Takt: Holz kommt nach und nach ins Lager; nach der Dauer gehört der Streifen zum Feld. */
export function taktRodung(z) {
  const l = z.rodung && z.rodung.laeuft;
  if (!l) return;
  const vergangen = (z.zeit?.takt || 0) - l.start;
  const soll = Math.min(l.holz, Math.floor(l.holz * Math.min(1, vergangen / l.dauer)));
  if (soll > l.geliefert) { gib(z, 'holz', soll - l.geliefert); l.geliefert = soll; }   // ist das Lager voll, verfällt der Rest
  if (vergangen < l.dauer) return;
  const r = stand(z);
  r[l.seite]++;
  r.zahl = Math.max(r.zahl + 1, l.nummer);
  r.laeuft = null;
  geaendert(z);
  bus.melde('gerodet', { seite: l.seite, nummer: l.nummer });
}

/** Für die Anzeige: Wie viel ist schon gerodet? → { zahl, je: { norden, … }, moeglich: ['norden', …] } */
export function rodungInfo(z) {
  const r = z.rodung ? stand(z) : null, je = {};
  for (const s of SEITEN) je[s] = r ? r[s] : 0;
  return { zahl: r ? r.zahl : 0, je, laeuft: laufendeRodung(z), moeglich: SEITEN.filter(s => !!streifen(z, s)) };
}

/** Das Feld samt dem Streifen, der gerade gerodet wird (für die Natur am Rand: die Bäume darin fallen). Kacheln. */
export function feldMitRodung(z) {
  const f = baufeld(z), l = z.rodung && z.rodung.laeuft;
  if (!l) return f;
  return { x0: Math.min(f.x0, l.x0), y0: Math.min(f.y0, l.y0), x1: Math.max(f.x1, l.x1), y1: Math.max(f.y1, l.y1) };
}
