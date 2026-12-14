/* Das gemeinsame Lager des Dorfes: z.lager = { ware: menge }.
   Alle Änderungen am Lager laufen über diese Funktionen. */

import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';

/** Waren ohne Obergrenze. */
const OHNE_GRENZE = new Set(['muenzen']);

/** Menge einer Ware im Lager. */
export function menge(z, ware) { return z.lager[ware] || 0; }

/** Lagerplatz je Ware (Summe aller fertigen Lagergebäude, je nach Ausbaustufe; während eines Ausbaus gilt die alte Stufe). */
export function kapazitaet(z) {
  let summe = 0;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (def && def.lager && g.status !== 'bau') summe += stufenWert(def, g.stufe, 'lager');
  }
  return summe;
}

/** Freier Platz für eine Ware. */
export function platz(z, ware) {
  if (OHNE_GRENZE.has(ware)) return Infinity;
  return Math.max(0, kapazitaet(z) - menge(z, ware));
}

/** Sind alle Waren aus kosten { ware: menge } da? */
export function hat(z, kosten) {
  for (const ware in kosten) if (menge(z, ware) < kosten[ware]) return false;
  return true;
}

/** Was fehlt? { ware: fehlmenge } – leer, wenn alles da ist. */
export function fehlt(z, kosten) {
  const aus = {};
  for (const ware in kosten) {
    const d = kosten[ware] - menge(z, ware);
    if (d > 0) aus[ware] = d;
  }
  return aus;
}

/** Nimmt alle Waren aus kosten – ganz oder gar nicht. Gibt true zurück, wenn genommen wurde. */
export function nimm(z, kosten) {
  if (!hat(z, kosten)) return false;
  for (const ware in kosten) z.lager[ware] = menge(z, ware) - kosten[ware];
  return true;
}

/** Legt eine Ware ein (höchstens bis das Lager voll ist). Gibt zurück, wie viel wirklich eingelagert wurde. */
export function gib(z, ware, anzahl) {
  const n = Math.max(0, Math.min(anzahl, platz(z, ware)));
  if (n > 0) z.lager[ware] = menge(z, ware) + n;
  return n;
}

/** Legt mehrere Waren ein: { ware: menge }. */
export function gibAlle(z, waren) { for (const ware in waren) gib(z, ware, waren[ware]); }

/** Passt alles aus waren { ware: menge } noch ins Lager? */
export function passt(z, waren) {
  for (const ware in waren) if (platz(z, ware) < waren[ware]) return false;
  return true;
}
