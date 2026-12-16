/* Münzen je Tag (KONZEPT 15.1/15.2) – PLATZHALTER aus dem Paket „Dorf bedienen“: Die Miete kommt aus dem Paket „Balance“, das die
   Datei gleichen Namens mitbringt; beim Zusammenführen gilt dessen Datei. Bis dahin steht die Miete auf 0. */

import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { VOELKER } from '../daten/voelker.js';
import { ZEIT } from '../daten/zeit.js';
import { betriebZustand } from './produktion.js';

const zehntel = n => Math.round(n * 10) / 10;

/** Münzen je Tag, so wie das Dorf gerade steht: { miete, tribut, praegerei, ausgaben, summe }, auf Zehntel gerundet. */
export function muenzenJeTag(z) {
  let tribut = 0, praegerei = 0;
  for (const v of VOELKER) if (z.welt?.voelker?.[v.id]?.haltung === 'tribut') tribut += (v.tribut?.muenzen || 0) / ZEIT.tageProJahreszeit;
  const arbeit = TAKTE_PRO_TAG * (ZEIT.nachtAb + (1 - ZEIT.nachtAb) * ZEIT.nachtTempoProduktion);
  for (const g of z.gebaeude) {
    const r = GEBAEUDE[g.typ]?.rezepte?.find(r => r.raus.muenzen);
    if (!r) continue;
    const b = betriebZustand(z, g);
    if (b.laeuft) praegerei += r.raus.muenzen * arbeit / r.takte * (b.plaetze ? b.besetzt / b.plaetze : 1) * stufenWert(GEBAEUDE[g.typ], g.stufe, 'tempo', 1);
  }
  const miete = 0, ausgaben = 0;
  return { miete, tribut: zehntel(tribut), praegerei: zehntel(praegerei), ausgaben, summe: zehntel(miete + tribut + praegerei - ausgaben) };
}
