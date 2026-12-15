/* Feste Überfall-Fälle für test/ueberfall-gefecht.test.js: Jeder Fall baut ein Dorf, lässt einen Überfall ohne
   Oberfläche ankommen und liefert alles, was der Überfall verändert (Bericht, Lager, Leute, Schäden, Zufall der Welt).
   Mit dem Stand vor dem Umbau zum Gefecht in Runden wurden daraus Prüfsummen gezogen; das Gefecht muss ohne
   Zuschauer genau dasselbe ergeben. */

import { createHash } from 'node:crypto';
import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { soldaten } from '../src/dorf/militaer.js';
import { taktWelt, berichte } from '../src/welt/welt.js';

function soldat(z, einheit = 'wache') {
  const e = erzeugeEinwohner(z, 26 * 32, 30 * 32);
  e.rolle = 'soldat'; e.einheit = einheit;
  return e;
}

function ring(z, a, b, typ = 'palisade', luecke = null) {
  for (let i = a; i <= b; i++) for (const [x, y] of [[i, a], [i, b], [a, i], [b, i]]) {
    if (luecke && x === luecke[0] && y === luecke[1]) continue;
    if (!z.gebaeude.some(g => g.x === x && g.y === y)) erzeugeGebaeude(z, typ, x, y);
  }
}

/** Die Fälle: Name → Aufbau(z). Jeder Fall läuft mit mehreren Saaten. */
export const FAELLE = {
  leer(z) { /* nichts: Miliz gegen 9 */ },
  wachen(z) { for (let i = 0; i < 2; i++) soldat(z); },
  turm(z) { for (let i = 0; i < 3; i++) soldat(z); erzeugeGebaeude(z, 'wachturm', 30, 20); },
  ring(z) { soldat(z); soldat(z, 'speertraeger'); ring(z, 17, 34); erzeugeGebaeude(z, 'weizenfeld', 22, 12).feld = { gesaet: true, wuchs: 50, rest: 0 }; },
  offen(z) { for (let i = 0; i < 2; i++) soldat(z); ring(z, 17, 34, 'palisade', [25, 17]); erzeugeGebaeude(z, 'holzfaeller', 28, 13); },
  stark(z) {
    for (let i = 0; i < 6; i++) soldat(z, i % 2 ? 'bogenschuetze' : 'wache');
    ring(z, 17, 34, 'steinmauer'); erzeugeGebaeude(z, 'balliste', 21, 19); erzeugeGebaeude(z, 'fallen', 25, 15);
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'gallier', richtung: 'norden', ankunft: z.zeit.takt + 3, staerke: 44, erster: false };
  },
  knapp(z) {
    soldat(z); soldat(z, 'bogenschuetze'); ring(z, 17, 34, 'palisade', [17, 25]); erzeugeGebaeude(z, 'weizenfeld', 12, 24);
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'etrusker', richtung: 'westen', ankunft: z.zeit.takt + 3, staerke: 19, erster: false };
  },
  spaet(z) {
    soldat(z); erzeugeGebaeude(z, 'saegewerk', 30, 14); erzeugeGebaeude(z, 'lager', 30, 9);
    z.welt.erster.stand = 'vorbei';
    z.welt.ueberfall = { von: 'germanen', richtung: 'norden', ankunft: z.zeit.takt + 3, staerke: 16, erster: false };
  }
};

/** Baut den Fall, lässt den Überfall kommen (ohne Oberfläche) und gibt den Abdruck zurück. */
export function spieleFall(name, saat) {
  const z = neuerZustand();
  z.welt.saat = saat;
  z.forum.stufe = 3;
  Object.assign(z.lager, { holz: 200, stein: 120, brot: 8, bretter: 60, muenzen: 40, weizen: 70 });
  for (let i = 0; i < 4; i++) erzeugeEinwohner(z, 25 * 32, 27 * 32);
  FAELLE[name](z);
  geaendert(z);
  const bis = takt => { z.zeit.takt = takt; taktWelt(z); };
  if (z.welt.ueberfall) bis(z.welt.ueberfall.ankunft);
  else { bis(z.welt.erster.ankunft - 2400); bis(z.welt.erster.ankunft); }
  const b = berichte(z)[0] || null;
  return {
    bericht: b, lager: { ...z.lager }, einwohner: z.einwohner.length, soldaten: soldaten(z), saat: z.welt.saat,
    ruheBis: z.welt.ruheBis, sicherheit: z.zufriedenheit.sicherheit,
    schaden: z.gebaeude.filter(g => g.schaden > 0).map(g => g.id + ':' + g.schaden).join(','),
    staerke: b ? z.welt.voelker[b.volk].staerke : null, ueberfall: z.welt.ueberfall
  };
}

/* Ohne die Felder der Veteranen (KONZEPT 14.5: Namen der Gefallenen, Beförderte) – sie ändern am Ausgang nichts. */
const VETERANEN_FELDER = new Set(['gefallene', 'befoerdert']);
export function abdruck(daten) { return createHash('sha1').update(JSON.stringify(daten, (k, v) => VETERANEN_FELDER.has(k) ? undefined : v)).digest('hex').slice(0, 12); }
