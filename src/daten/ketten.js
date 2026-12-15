/* Warenketten – abgeleitet aus den Rezepten in gebaeude.js, damit die Bedienung zeigen kann, was wovon abhängt:
   im Baumenü (was ein Betrieb braucht und macht), auf der Gebäudekarte (woher die Zutat kommt, wohin das
   Erzeugnis geht) und in der Hilfe (alle Ketten von der Rohware bis zum fertigen Gut).
   Hier steht nichts Eigenes: Ändert sich ein Rezept, ändern sich die Ketten mit. */

import { GEBAEUDE } from './gebaeude.js';
import { EINHEITEN } from './einheiten.js';
import { FORUM } from './forum.js';

/* Was das Volk selbst verbraucht (dorf/zufriedenheit.js) */
const VOLK_WARE = { brot: 'essen', wein: 'genuss', oel: 'genuss', fisch: 'essen', kaese: 'luxus', garum: 'luxus', duftoel: 'luxus' };

const merker = new Map();

/** Was ein Gebäude braucht und macht: { rein: [ware…], raus: [ware…] }. Zwischenstufen im selben Haus (Most in der
    Kelterei) zählen nicht. Felder machen ihre Frucht aus nichts. Ohne Rezept und Feld: beide leer. */
export function kette(typ) {
  if (merker.has(typ)) return merker.get(typ);
  const def = GEBAEUDE[typ], rein = [], raus = [];
  if (def && def.feld) raus.push(def.feld.ware);
  for (const r of (def && def.rezepte) || []) {
    for (const w in r.rein) if (!rein.includes(w)) rein.push(w);
    for (const w in r.raus) if (!raus.includes(w)) raus.push(w);
  }
  const aus = { rein: rein.filter(w => !raus.includes(w)), raus: raus.filter(w => !rein.includes(w)) };
  merker.set(typ, aus);
  return aus;
}

/** Gebäude, die diese Ware herstellen. */
export function hersteller(ware) { return Object.keys(GEBAEUDE).filter(t => kette(t).raus.includes(ware)); }

/** Betriebe, die diese Ware verarbeiten. */
export function abnehmer(ware) { return Object.keys(GEBAEUDE).filter(t => kette(t).rein.includes(ware)); }

/** Wofür eine Ware gut ist: { betriebe: [typ…], einheiten: [id…], bau: true|false, volk: 'essen'|'genuss'|'luxus'|null,
    heizt: [typ…] } – heizt: Vergnügungsbauten, die die Ware verbrauchen (Badehaus Holz, Theater Stoff; Dorf-Ausbau). */
export function verwendung(ware) {
  const inKosten = k => !!k && k[ware] > 0;
  return {
    betriebe: abnehmer(ware),
    heizt: Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].verbraucht && GEBAEUDE[t].verbraucht.ware === ware),
    einheiten: Object.keys(EINHEITEN).filter(id => inKosten(EINHEITEN[id].kosten)),
    bau: Object.values(GEBAEUDE).some(d => inKosten(d.kosten)) || FORUM.some(f => inKosten(f && f.kosten)),
    volk: VOLK_WARE[ware] || null
  };
}

/** Alle Ketten von der Rohware bis zum fertigen Gut:
    [{ glieder: [{ typ, dazu: [ware…] }…], ware }] – glieder vom Rohstoff-Betrieb bis zum letzten Betrieb,
    dazu = was dieser Betrieb außer dem Erzeugnis des Vorgängers noch braucht, ware = das fertige Gut. */
export function hauptketten() {
  const aus = [];
  for (const typ in GEBAEUDE) {
    const k = kette(typ);
    if (!k.rein.length || !k.raus.length) continue;
    /* kein letzter Betrieb – außer sein Gut ist auch Baustoff (Bretter: Baustoff und Zutat der Gerberei) */
    if (k.raus.some(w => abnehmer(w).length) && !k.raus.some(w => verwendung(w).bau)) continue;
    const glieder = [];
    let t = typ;
    for (let i = 0; t && i < 8; i++) {
      const kt = kette(t), wahl = GEBAEUDE[t].hauptZutat, haupt = kt.rein.includes(wahl) ? wahl : kt.rein[0];
      glieder.unshift({ typ: t, dazu: kt.rein.filter(w => w !== haupt) });
      t = haupt ? hersteller(haupt)[0] : null;
    }
    aus.push({ glieder, ware: k.raus[0] });
  }
  return aus;
}
