/* Miete und Münzen je Tag (KONZEPT 15.1).

   Miete: Jeden Morgen zahlt jedes bewohnte Haus. Satz je Ausbaustufe, anteilig nach belegten Plätzen, mal Laune des
   Volks (VOLK.miete in daten/volk.js). Sie ist die verlässliche Grundeinnahme; Aufträge, Tribut, Beute, Handel und
   Prägerei kommen dazu. Läuft im normalen Takt, also auch nachts beim Schlafen und beim Nachholen der Abwesenheit.

   Im Zustand: z.miete = { rest (Bruchteil, der auf den nächsten Morgen wartet), gestern (zuletzt gezahlt) } – wird beim
   ersten Zugriff angelegt, alte Stände haben es nicht.
   Ereignis: 'miete-gezahlt' { muenzen } – jeden Morgen, an dem etwas hereinkommt. */

import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { bus } from '../kern/bus.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { VOLK } from '../daten/volk.js';
import { ZEIT } from '../daten/zeit.js';
import { VOELKER } from '../daten/voelker.js';
import { gib, menge } from './lager.js';
import { betriebZustand } from './produktion.js';

const zehntel = n => Math.round(n * 10) / 10;

function stand(z) {
  const m = z.miete && typeof z.miete === 'object' ? z.miete : (z.miete = { rest: 0, gestern: 0 });
  if (!(m.rest >= 0)) m.rest = 0;
  if (!(m.gestern >= 0)) m.gestern = 0;
  return m;
}

/** Wie gern zahlt das Volk? 0 (kurz vor dem Wegziehen) … 1 (zufrieden) … VOLK.miete.hoechstens (begeistert). */
export function mietLaune(wert) {
  const M = VOLK.miete, unten = VOLK.wegzug.unter;
  if (!(wert >= unten)) return 0;
  if (wert < M.voll) return M.launeUnten + (1 - M.launeUnten) * (wert - unten) / (M.voll - unten);
  return 1 + (M.hoechstens - 1) * Math.min(1, (wert - M.voll) / (100 - M.voll));
}

/** Miete eines voll bewohnten Hauses je Tag auf einer Ausbaustufe, bei voller Zufriedenheit (ab VOLK.miete.voll). */
export function mietSatz(stufe) {
  const l = VOLK.miete.jeStufe;
  return l[Math.max(1, Math.min(l.length, stufe || 1)) - 1];
}

/** Was ein Haus gerade je Tag zahlt: { muenzen, satz, bewohner, plaetze, laune }. Für die Karte am Haus. */
export function mieteVon(z, g) {
  const w = GEBAEUDE[g.typ]?.wohnplaetze;
  if (!w || g.status === 'bau') return { muenzen: 0, satz: 0, bewohner: 0, plaetze: 0, laune: 0 };
  let bewohner = 0;
  for (const e of z.einwohner) if (e.heim === g.id && !e.fort) bewohner++;
  return rechne(z, g, w, bewohner);
}
function rechne(z, g, w, bewohner) {
  const stufe = Math.min(g.stufe || 1, w.length), plaetze = w[stufe - 1], satz = mietSatz(stufe), laune = mietLaune(z.zufriedenheit.wert);
  return { muenzen: satz * Math.min(1, bewohner / plaetze) * laune, satz, bewohner, plaetze, laune };
}

/** Miete aller Häuser, so wie das Dorf gerade steht (Münzen je Tag, ungerundet). */
export function mieteJeTag(z) {
  const je = new Map();
  for (const e of z.einwohner) if (e.heim != null && !e.fort) je.set(e.heim, (je.get(e.heim) || 0) + 1);
  let summe = 0;
  for (const g of z.gebaeude) {
    const w = GEBAEUDE[g.typ]?.wohnplaetze;
    if (w && g.status !== 'bau' && je.has(g.id)) summe += rechne(z, g, w, je.get(g.id)).muenzen;
  }
  return summe;
}

/** Jeden Takt (kern/spiel.js): am Morgen die Miete einnehmen. */
export function taktMiete(z) {
  if (z.zeit.takt % TAKTE_PRO_TAG !== 0) return;
  const m = stand(z), ganz = mieteJeTag(z) + m.rest, muenzen = Math.floor(ganz + 1e-9);
  m.rest = Math.max(0, ganz - muenzen);
  m.gestern = muenzen;
  if (muenzen <= 0) return;
  gib(z, 'muenzen', muenzen);
  bus.melde('miete-gezahlt', { muenzen });
}

/* Münzen aus Tribut: kommt je Jahreszeit, hier auf den Tag umgelegt */
function tributJeTag(z) {
  let n = 0;
  for (const v of VOELKER) if (z.welt?.voelker?.[v.id]?.haltung === 'tribut') n += v.tribut.muenzen || 0;
  return n / ZEIT.tageProJahreszeit;
}

/* Münzen aus den Prägereien, so wie sie gerade besetzt sind – gedeckelt durch das Gold, das die Schmelzen liefern
   (solange kein Vorrat für mehr als einen Tag im Lager liegt). Die Nacht zählt mit ihrem halben Tempo. */
function praegereiJeTag(z) {
  const arbeit = TAKTE_PRO_TAG * (ZEIT.nachtAb + (1 - ZEIT.nachtAb) * ZEIT.nachtTempoProduktion);
  let gold = 0, muenzen = 0, schluckt = 0;
  for (const g of z.gebaeude) {
    const r = GEBAEUDE[g.typ]?.rezepte;
    if (!r || !r.some(x => x.raus.gold || x.raus.muenzen)) continue;
    const b = betriebZustand(z, g);
    if (!b.rezept || (b.grund && b.grund !== 'nacht' && b.grund !== 'fehlt-ware')) continue;
    const kraft = b.plaetze ? b.besetzt / b.plaetze * (1 + b.staerke.bonus) * (1 + (b.werkzeug?.bonus || 0)) : 1;
    const st = GEBAEUDE[g.typ].stufen?.[(g.stufe || 1) - 2]?.tempo || 1, mal = arbeit / b.rezept.takte * kraft * st;
    if (b.rezept.raus.gold && b.laeuft) gold += b.rezept.raus.gold * mal;
    if (b.rezept.raus.muenzen) { muenzen += b.rezept.raus.muenzen * mal; schluckt += b.rezept.rein.gold * mal; }
  }
  if (!muenzen) return 0;
  const da = gold + menge(z, 'gold');
  return muenzen * Math.min(1, da / schluckt);
}

/** Münzen je Tag für die Anzeige: { miete, tribut, praegerei, ausgaben, summe } (auf Zehntel gerundet).
    ausgaben: laufende Kosten je Tag – im Spiel kostet bisher nichts laufend Münzen, also 0. Aufträge, Beute und Handel
    sind einmalig und stehen nicht darin. */
export function muenzenJeTag(z) {
  const miete = zehntel(mieteJeTag(z)), tribut = zehntel(tributJeTag(z)), praegerei = zehntel(praegereiJeTag(z)), ausgaben = 0;
  return { miete, tribut, praegerei, ausgaben, summe: zehntel(miete + tribut + praegerei - ausgaben) };
}
