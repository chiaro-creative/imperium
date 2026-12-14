/* Das laufende Spiel. Überall, wo kein Zustand übergeben wird (Bedienung), steht er hier: spiel.z
   Beim Laden oder „Neues Spiel“ wird spiel.z durch ein neues Objekt ersetzt – z also nie dauerhaft merken. */

import { bus } from './bus.js';

export const spiel = { z: null };

/** Setzt einen neuen Zustand ein (neues Spiel, geladener Spielstand) und meldet 'spiel-geladen'. */
export function setzeZustand(z) {
  spiel.z = z;
  bus.melde('spiel-geladen', { z });
}
