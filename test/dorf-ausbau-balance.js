/* Balance-Rechnung für Forum 4 bis 8 (Dorf-Ausbau, KONZEPT 13). Enthält selbst keine Tests – die stehen in
   test/ausbau-balance.test.js.

   Der Probespieler von test/dorf-a-balance.js spielt nur bis Forum 3. Ab dort wäre ein Bot, der jede Stufe selbst
   aufbaut, mehr Rätselraten als Rechnung. Darum hier ein „Probedorf“ je Stufe: So sieht das Dorf eines vernünftigen
   Spielers auf dieser Stufe aus (PLAN – Betriebe, Ausbaustufen, Wahl an Weide, Mine und Schmied). Es läuft mit der
   echten Produktion (dorf/produktion.js: Rezepte, Werkzeug, Wahl) und dem echten Volk (dorf/zufriedenheit.js: Essen,
   Wein, Öl, Luxus, Badehaus und Theater verbrauchen), Felder werden gesät und geerntet, sobald es geht.
   Gemessen wird, wie lange es dauert, bis das Lager trägt, was die Stufe kostet: das Forum der nächsten Stufe und
   alles, was der Spieler auf dieser Stufe neu baut oder ausbaut (die Gebäude stehen der Einfachheit halber vom
   ersten Takt an – bezahlt werden sie trotzdem). Dazu kommt die Bauzeit des Forums.

   Münzen kommen außer aus der Münzprägerei aus Aufträgen und Tribut. Beides hängt am Spieler und an der Welt und
   wird hier als fester Betrag je Spieltag gerechnet (MUENZEN_JE_TAG, hergeleitet in daten/auftraege.js). Die Miete
   (KONZEPT 15.1) kommt dazu: Häuser stehen im Probedorf nicht, darum wird sie für die Häuser aus daten/stufen.js
   gerechnet, voll bewohnt und mit der Laune des Probedorfs. */

import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner } from '../src/kern/zustand.js';
import { taktZeit, zeitInfo, TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { taktBauen } from '../src/dorf/bauen.js';
import { taktProduktion, kannSaeen, saee, kannErnten, ernte } from '../src/dorf/produktion.js';
import { taktZufriedenheit } from '../src/dorf/zufriedenheit.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM } from '../src/daten/forum.js';
import { MUENZEN_JE_TAG } from '../src/daten/auftraege.js';
import { menge } from '../src/dorf/lager.js';
import { mietLaune, mietSatz } from '../src/dorf/miete.js';
import { dorfAuf, HAUS_STUFE_JE_FORUM } from '../src/daten/stufen.js';

/* Das Dorf je Stufe: [typ, Zahl, Stufe, Wahl]. Wahl = Nummer des Rezepts (Weide 0 Rinder, 1 Schafe, 2 Pferde, 3 Milch;
   Mine 0 Eisen, 1 Gold; Schmied 0 Waffen, 1 Werkzeug). Felder, Lager, Häuser und Deko stehen nicht in der Liste –
   Felder schon (sie liefern), Häuser nicht (Einwohner werden direkt angelegt). einwohner = Mittel der Stufe. */
export const PLAN = {
  3: {
    einwohner: 48, soldaten: 14,
    betriebe: [
      ['weizenfeld', 7], ['muehle', 2], ['baeckerei', 2, 2], ['holzfaeller', 2, 2], ['saegewerk', 2, 2], ['steinbruch', 2, 2],
      ['lehmgrube', 1], ['ziegelei', 1, 2], ['taverne', 1, 2], ['marktplatz', 1],
      ['steinmetz', 1, 2], ['weinberg', 1], ['kelterei', 1]
    ],
    neu: ['steinmetz', ['steinmetz', 2], ['steinbruch', 2, 2], ['ziegelei', 2], ['saegewerk', 2, 2], 'weinberg', 'kelterei', 'wachturm', 'wachturm', ['taverne', 2], ['kaserne', 2], 'haus', ['haus', 3, 3], 'weizenfeld', 'weizenfeld']
  },
  4: {
    einwohner: 62, soldaten: 18,
    betriebe: [
      ['weizenfeld', 9], ['muehle', 3], ['baeckerei', 3, 2], ['holzfaeller', 3, 2], ['saegewerk', 2, 2], ['steinbruch', 2, 2],
      ['lehmgrube', 1, 2], ['ziegelei', 2, 2], ['taverne', 1, 2], ['marktplatz', 1], ['steinmetz', 2, 2], ['weinberg', 1], ['kelterei', 1],
      ['mine', 1, 1, 0], ['schmelze', 1], ['schmied', 1, 1, 0], ['bogner', 1]
    ],
    neu: ['mine', 'schmelze', 'schmied', 'bogner', 'steinmetz', 'ziegelei', 'weizenfeld', 'weizenfeld', 'muehle', 'holzfaeller', ['lager', 3], ['haus', 3, 4], ['haus', 4, 2]]
  },
  5: {
    einwohner: 78, soldaten: 22,
    betriebe: [
      ['weizenfeld', 12], ['muehle', 3, 2], ['baeckerei', 4, 2], ['holzfaeller', 3, 2], ['saegewerk', 2, 2], ['steinbruch', 2, 3],
      ['lehmgrube', 1, 2], ['ziegelei', 2, 2], ['taverne', 2, 2], ['marktplatz', 1], ['steinmetz', 2, 3], ['weinberg', 1], ['kelterei', 1],
      ['mine', 1, 1, 0], ['schmelze', 1], ['schmied', 1, 1, 0], ['bogner', 1],
      ['weide', 1, 1, 1], ['weide', 1, 1, 0], ['weberei', 1], ['gerberei', 1], ['hafen', 1]
    ],
    neu: ['weide', 'weide', 'weberei', 'gerberei', 'hafen', 'taverne', 'weizenfeld', 'weizenfeld', 'weizenfeld', 'baeckerei', ['steinmetz', 3, 2], ['steinbruch', 3, 2], ['kaserne', 3], ['muehle', 2, 3], ['haus', 4, 4], 'haus']
  },
  6: {
    einwohner: 92, soldaten: 26,
    betriebe: [
      ['weizenfeld', 15], ['muehle', 4, 2], ['baeckerei', 5, 2], ['holzfaeller', 3, 3], ['saegewerk', 2, 2], ['steinbruch', 2, 3],
      ['lehmgrube', 1, 2], ['ziegelei', 2, 2], ['taverne', 2, 3], ['marktplatz', 1], ['steinmetz', 2, 3], ['weinberg', 1], ['kelterei', 1],
      ['mine', 1, 1, 0], ['schmelze', 1], ['schmied', 1, 1, 1], ['bogner', 1],
      ['weide', 1, 1, 1], ['weide', 1, 1, 2], ['weberei', 1], ['gerberei', 1], ['hafen', 1],
      ['mine', 1, 1, 1], ['schmelze', 1], ['muenzpraegerei', 1], ['olivenhain', 1], ['oelpresse', 1]
    ],
    neu: ['mine', 'schmelze', 'muenzpraegerei', 'olivenhain', 'oelpresse', 'stall', 'werkstatt', 'weizenfeld', 'weizenfeld', 'weizenfeld', 'muehle', 'baeckerei', ['haus', 5, 3]]
  },
  7: {
    einwohner: 106, soldaten: 30,
    betriebe: [
      ['weizenfeld', 17], ['muehle', 5, 2], ['baeckerei', 6, 2], ['holzfaeller', 4, 3], ['saegewerk', 2, 3], ['steinbruch', 3, 3],
      ['lehmgrube', 1, 2], ['ziegelei', 2, 3], ['taverne', 2, 3], ['marktplatz', 1], ['steinmetz', 3, 3], ['weinberg', 1], ['kelterei', 1],
      ['mine', 1, 1, 0], ['schmelze', 1], ['schmied', 1, 1, 1], ['bogner', 1],
      ['weide', 1, 1, 1], ['weide', 1, 1, 2], ['weide', 1, 1, 3], ['weberei', 1], ['gerberei', 1], ['hafen', 1, 2],
      ['mine', 1, 2, 1], ['schmelze', 1, 2], ['muenzpraegerei', 1], ['olivenhain', 1], ['oelpresse', 1],
      ['kaeserei', 1], ['garumsiederei', 1], ['salbenkueche', 1], ['badehaus', 1]
    ],
    neu: ['holzfaeller', 'kaeserei', 'garumsiederei', 'salbenkueche', 'badehaus', 'weide', 'steinmetz', 'steinbruch', 'weizenfeld', 'weizenfeld', 'baeckerei', ['hafen', 2], ['mine', 2], ['schmelze', 2], ['haus', 5, 4], ['haus', 6, 2]]
  }
};

/* Ein Feld steht so, wie ein aufmerksamer Spieler es hinterlassen hätte: am letzten Saattag eingesät. */
function saeVorher(z, g, def) {
  const reifTage = def.feld.reifNach / TAKTE_PRO_TAG, jetzt = z.zeit.takt / TAKTE_PRO_TAG;
  for (let k = 0; k < reifTage; k++) {
    const tag = Math.floor(jetzt - k);
    if (tag < 0) break;
    if (def.feld.saeenIn.includes(Math.floor((tag % 24) / 6))) {
      g.feld = { gesaet: true, wuchs: Math.round((jetzt - tag) * TAKTE_PRO_TAG), rest: 0 };
      return;
    }
  }
}

/* Was vom Lager in die nächste Stufe mitgeht: Essen ganz, alles andere höchstens so viel – Überschüsse steckt ein
   Spieler in Häuser, Mauern, Soldaten und Schmuck (das rechnet diese Probe nicht mit). */
const MIT_GANZ = new Set(['brot', 'weizen', 'mehl', 'wein', 'oel', 'fisch', 'kaese', 'garum', 'duftoel', 'trauben', 'oliven', 'milch']);
const MIT_HOECHSTENS = 40;

/* Was ein Eintrag in „neu“ kostet: 'typ' = ein Neubau, ['typ', stufe, n] = n Gebäude (Vorgabe 1) von der Stufe
   darunter auf diese Stufe ausbauen. */
export function kostenVon(eintrag) {
  const aus = {};
  const dazu = k => { for (const w in k) aus[w] = (aus[w] || 0) + k[w]; };
  if (typeof eintrag === 'string') dazu(GEBAEUDE[eintrag].kosten);
  else for (let i = 0; i < (eintrag[2] || 1); i++) dazu(GEBAEUDE[eintrag[0]].stufen[eintrag[1] - 2].kosten);
  return aus;
}

/** Was die Stufe insgesamt kostet: Forum der nächsten Stufe und alles Neue. → { ware: n } */
export function stufenKosten(stufe) {
  const summe = { ...FORUM[stufe].kosten };
  for (const e of PLAN[stufe].neu) {
    const k = kostenVon(e);
    for (const w in k) summe[w] = (summe[w] || 0) + k[w];
  }
  return summe;
}

/* Was der gemütliche Spieler bei Forum 3 übrig hat (test/gemuetlicher-bot.js, gerundet). */
export const START_FORUM3 = { tag: 13, lager: { brot: 170, weizen: 60, mehl: 40, holz: 60, stein: 80, bretter: 40, ziegel: 40, muenzen: 90 } };

/** Baut das Probedorf einer Stufe. start = { tag, lager } (Spieltag seit Beginn, Lagerbestand beim Erreichen der Stufe). */
export function probedorf(stufe, start = { tag: PLAN[stufe].tag, lager: { brot: 60, weizen: 40 } }) {
  const plan = PLAN[stufe];
  const z = neuerZustand();
  z.gebaeude = z.gebaeude.filter(g => g.typ === 'forum');
  z.einwohner = [];
  z.forum.stufe = stufe;
  z.gebaeude[0].stufe = stufe;
  z.zeit.takt = Math.round(start.tag * TAKTE_PRO_TAG);
  z.lager = { ...start.lager };
  /* zwei große Lager: Platz für jede Rechnung (der Platz selbst ist nicht, was hier geprüft wird) */
  for (let i = 0; i < 2; i++) { const l = erzeugeGebaeude(z, 'lager', 2 + i * 4, 2, 'aktiv'); l.stufe = 3; }
  let x = 2, y = 8;
  const neuerArbeiter = g => {
    const e = erzeugeEinwohner(z, 800, 800);
    e.rolle = 'arbeiter'; e.arbeit = g.id; e.staerke = null;   // ohne Stärke: die Rechnung soll nicht vom Zufall abhängen
    g.arbeiter.push(e.id);
  };
  for (const [typ, zahl, st = 1, wahl] of plan.betriebe) {
    for (let i = 0; i < zahl; i++) {
      const def = GEBAEUDE[typ];
      if (x + def.b > 50) { x = 2; y += 5; }
      const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
      x += def.b + 1;
      g.stufe = st;
      if (wahl !== undefined) g.rezept = wahl;
      g.arbeiter = [];
      for (let k = 0; k < (def.arbeitsplaetze || 0); k++) neuerArbeiter(g);
      if (def.feld) saeVorher(z, g, def);
    }
  }
  const arbeiter = z.einwohner.length;
  for (let i = 0; i < plan.soldaten; i++) { const e = erzeugeEinwohner(z, 800, 800); e.rolle = 'soldat'; e.einheit = 'wache'; }
  while (z.einwohner.length < plan.einwohner) erzeugeEinwohner(z, 800, 800);
  return { z, arbeiter };
}

/** Lässt das Probedorf laufen, bis die Kosten der Stufe im Lager liegen (oder maxTage um sind).
    → { tage, minuten (samt Bauzeit des Forums), arbeiter, einwohner, je: { ware: je Tag netto }, fehlt, rest (Lager
        nach dem Bezahlen), tagEnde (Spieltag, an dem die nächste Stufe steht), z } */
export function spieleStufe(stufe, start, maxTage = 25) {
  const { z, arbeiter } = probedorf(stufe, start);
  const kosten = stufenKosten(stufe);
  const anfang = { ...z.lager };
  const mieteVoll = dorfAuf(stufe).haus * mietSatz(HAUS_STUFE_JE_FORUM[stufe - 1]);
  let muenzRest = 0, fertig = null, tiefsteStimmung = 100, hunger = 0;
  const felder = z.gebaeude.filter(g => GEBAEUDE[g.typ].feld);
  for (let t = 0; t < maxTage * TAKTE_PRO_TAG; t++) {
    taktZeit(z); taktBauen(z); taktProduktion(z); taktZufriedenheit(z);
    muenzRest += (MUENZEN_JE_TAG[stufe] + mieteVoll * mietLaune(z.zufriedenheit.wert)) / TAKTE_PRO_TAG;
    if (muenzRest >= 1) { const n = Math.floor(muenzRest); z.lager.muenzen = (z.lager.muenzen || 0) + n; muenzRest -= n; }
    if (t % 30 === 0) {
      for (const g of felder) {
        if (kannErnten(z, g.id).ok) ernte(z, g.id);
        else if (kannSaeen(z, g.id).ok) saee(z, g.id);
      }
      if (t > TAKTE_PRO_TAG / 2) tiefsteStimmung = Math.min(tiefsteStimmung, z.zufriedenheit.wert);
      if (z.zufriedenheit.kost < 1) hunger++;
      if (fertig === null && Object.keys(kosten).every(w => menge(z, w) >= kosten[w])) { fertig = t; break; }
    }
  }
  const ende = fertig ?? maxTage * TAKTE_PRO_TAG;
  const tage = ende / TAKTE_PRO_TAG;
  const je = {};
  for (const w in z.lager) { const d = (menge(z, w) - (anfang[w] || 0)) / tage; if (Math.abs(d) >= 0.05) je[w] = Math.round(d * 10) / 10; }
  const fehlt = {}, rest = {};
  for (const w in kosten) if (menge(z, w) < kosten[w]) fehlt[w] = Math.ceil(kosten[w] - menge(z, w));
  for (const w in z.lager) { const n = Math.floor(menge(z, w) - (kosten[w] || 0)); if (n > 0) rest[w] = n; }
  const bauzeit = FORUM[stufe].bauzeit || 0;
  return {
    stufe, tage: Math.round(tage * 10) / 10, fertig: fertig !== null,
    minuten: Math.round((ende + bauzeit) / 60) / 10,
    arbeiter, einwohner: z.einwohner.length, kosten, je, fehlt, rest, z,
    zufriedenheit: Math.round(z.zufriedenheit.wert), tiefsteStimmung: Math.round(tiefsteStimmung), hungerSekunden: hunger * 3,
    tagStart: z.zeit.takt / TAKTE_PRO_TAG - tage, tagEnde: (z.zeit.takt + bauzeit) / TAKTE_PRO_TAG, jahreszeit: zeitInfo(z).jahreszeitName
  };
}

/** Spielt Forum 3 bis 8 hintereinander: Jede Stufe beginnt an dem Tag und mit dem Lager, mit dem die vorige endete.
    → [ergebnis je Stufe 3 … 7] */
export function spieleBis8(start = START_FORUM3) {
  const aus = [];
  let lage = start;
  for (let stufe = 3; stufe <= 7; stufe++) {
    const e = spieleStufe(stufe, lage);
    aus.push(e);
    const lager = {};
    for (const w in e.rest) lager[w] = MIT_GANZ.has(w) ? e.rest[w] : Math.min(MIT_HOECHSTENS, e.rest[w]);
    lage = { tag: e.tagEnde, lager };
  }
  return aus;
}
