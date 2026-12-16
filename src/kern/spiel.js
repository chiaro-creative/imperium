/* Ein Takt des ganzen Spiels. Reine Spiellogik ohne Browser – läuft auch in Node (Tests, Balance-Läufe). */

import { taktZeit, kannSchlafen, takteBisMorgen } from './zeit.js';
import { bus } from './bus.js';
import { taktBauen } from '../dorf/bauen.js';
import { taktProduktion } from '../dorf/produktion.js';
import { taktMilitaer } from '../dorf/militaer.js';
import { taktWelt } from '../welt/welt.js';
import { taktEinwohner } from '../dorf/einwohner.js';
import { taktZufriedenheit } from '../dorf/zufriedenheit.js';
import { taktMiete } from '../dorf/miete.js';
import { taktAuftraege } from '../dorf/auftraege.js';
import { taktRodung } from '../dorf/rodung.js';
import { taktEreignisse } from '../dorf/ereignisse.js';
import { uebernahmeLaeuft } from '../dorf/uebernahme.js';

/** Genau ein Takt (1/10 Sekunde Spielzeit). Reihenfolge ist fest. */
export function spielTakt(z) {
  if (uebernahmeLaeuft(z)) return;      // ein altes Dorf wird gerade neu aufgestellt: die Zeit steht (KONZEPT 15.4)
  taktZeit(z);
  taktBauen(z);
  taktRodung(z);
  taktProduktion(z);
  taktMilitaer(z);
  taktWelt(z);
  taktEinwohner(z);
  taktZufriedenheit(z);
  taktMiete(z);              // Miete am Morgen (KONZEPT 15.1)
  taktAuftraege(z);
  taktEreignisse(z);         // kleine Ereignisse im Dorf (KONZEPT 14.4)
}

/** Mehrere Takte am Stück (Tests, Balance, Schlafen). */
export function spuleVor(z, takte) { for (let i = 0; i < takte; i++) spielTakt(z); }

/** „Schlafen gehen“: springt zum nächsten Morgen. Die Nacht wird dabei normal durchgerechnet. */
export function schlafeBisMorgen(z) {
  if (!kannSchlafen(z)) return { ok: false, grund: 'noch-nicht-abend' };
  spuleVor(z, takteBisMorgen(z));
  bus.melde('geschlafen', {});
  return { ok: true };
}
