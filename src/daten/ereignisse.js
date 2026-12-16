/* Kleine Ereignisse im Dorf (KONZEPT 14.4) – die Daten. Der Ablauf steht in dorf/ereignisse.js, Texte in texte/ereignisse.js,
   die Beschreibung in doku/ereignisse.md.

   Ein Ereignis: { schluessel, ab (Forum-Stufe), ort, figur, zeichen, auffaellig?, wenn(z, h), wahlen: [ Wahl, … ] }
     ort       wo die Figur steht: 'forum' | 'markt' | 'taverne' | 'wald' | 'feld' | 'haus' | 'baustelle' | 'hafen' | 'ufer'
               | 'baeckerei' | 'steinbruch' (fehlt der Ort, steht sie am Forum)
     figur     Bauplan für grafik/figuren.js zeichneFigurBau: { aussehen 0…7, last?, buendel?, werkzeug?, tier? } (tier: 'esel' statt eines Menschen)
     zeichen   Bild in der Blase über dem Kopf: 'handel' | 'bitte' | 'fund' | 'arbeit' | 'fest' | 'tier'
     auffaellig  kommt in die Chronik (doku/veteranen-chronik.md); der Satz steht dort unter chronik.dorf.<schluessel>
     wenn      Bedingung für das ganze Ereignis (zusätzlich ab und mindestens zwei Wahlen, deren wenn gilt)
   Eine Wahl: { kosten?: { ware: n }, waren?: { ware: n }, bau?: Takte, zuzug?: 1, freude?: { punkte, tage }, wenn?(z, h) }
     kosten und waren sind Mengen auf Forum-Stufe 1 und wachsen mit MASS; bau, zuzug und freude wachsen nicht.
     Gezeigt werden die ersten zwei Wahlen, deren wenn gilt (ihre Nummer bleibt die aus dieser Liste).
   h (Hilfe für die Bedingungen, dorf/ereignisse.js): { stufe, hat(typ), menge(ware), bauLaeuft, wohnFrei }

   Regeln: Jede Wahl hat einen ehrlichen Preis (oder kostet nichts) und einen echten Nutzen. Keine Strafe, kein Pech.
   Wirkungen bleiben klein: Der Warengewinn (Wert nach WARENWERT aus daten/auftraege.js, Nutzen minus Preis) liegt
   höchstens bei BUDGET[stufe] – gemessen sind etwa 60 (Forum 1), 150 (Forum 2) und 195 (Forum 3) Warenwert je Minute
   Dorfarbeit im Lauf des Probespielers (n-ereignisse/ertrag.mjs), das Budget ist also weniger als eine Minute davon. */

export const EREIGNIS_REGELN = {
  abstand: [1800, 3600],   // Takte Spielzeit zwischen zwei Ereignissen (3 bis 6 Minuten), aus der Saat des Spielstands
  ersteNach: 6000,         // in einem neuen Spiel frühestens nach 10 Minuten Spielzeit
  ersteStreuung: 600,      // … plus bis zu einer Minute
  dauer: 2400,             // so lange bleibt die Figur (ein Spieltag), dann geht sie ohne Folgen
  nochmalNach: 600,        // passt gerade kein Ereignis, wird nach einer Minute wieder geschaut
  nichtWieder: 5,          // die letzten so vielen Ereignisse kommen nicht gleich noch einmal
  baumax: 900,             // höchstens so viele Takte Bauzeit spart eine Wahl
  freudeMax: 8             // höchstens so viele Punkte Zufriedenheit auf Zeit
};

/** Mengen wachsen mit der Forum-Stufe (kosten und waren einer Wahl). */
export const MASS = { 1: 1, 2: 2, 3: 2.5, 4: 3, 5: 3.5, 6: 4, 7: 4.5, 8: 5 };

/** Höchster Warengewinn einer Wahl je Forum-Stufe (Warenwert, Nutzen minus Preis). Prüft test/ereignisse.test.js. */
export const BUDGET = { 1: 60, 2: 120, 3: 160, 4: 200, 5: 240, 6: 280, 7: 320, 8: 360 };

export const EREIGNISSE = [
  {
    schluessel: 'haendler', ab: 3, ort: 'markt', zeichen: 'handel', auffaellig: true,
    figur: { aussehen: 6, last: 'wein' },
    wenn: (z, h) => h.menge('muenzen') >= 10 * h.mass,
    wahlen: [
      { kosten: { muenzen: 10 }, waren: { bretter: 10 } },
      { kosten: { muenzen: 10 }, waren: { quader: 5 } },
      { kosten: { muenzen: 10 }, waren: { ziegel: 5 } }
    ]
  },
  {
    schluessel: 'wanderarbeiter', ab: 1, ort: 'baustelle', zeichen: 'arbeit', auffaellig: true,
    figur: { aussehen: 0, buendel: true },
    wenn: (z, h) => h.bauLaeuft,
    wahlen: [
      { kosten: { brot: 6 }, bau: 600 },
      { kosten: { brot: 6 }, zuzug: 1, wenn: (z, h) => h.wohnFrei },
      { kosten: { weizen: 12 }, bau: 450 }
    ]
  },
  {
    schluessel: 'fund', ab: 1, ort: 'wald', zeichen: 'fund', auffaellig: true,
    figur: { aussehen: 4, last: 'holz' },
    wenn: (z, h) => h.hat('holzfaeller'),
    wahlen: [
      { waren: { holz: 15 } },
      { kosten: { brot: 4 }, waren: { muenzen: 12 } }
    ]
  },
  {
    schluessel: 'schatz', ab: 3, ort: 'wald', zeichen: 'fund', auffaellig: true,
    figur: { aussehen: 2, werkzeug: 'spitzhacke' },
    wenn: (z, h) => h.hat('steinbruch') || h.hat('mine'),
    wahlen: [
      { kosten: { brot: 8 }, waren: { muenzen: 22 } },
      { waren: { stein: 25 } }
    ]
  },
  {
    schluessel: 'fest', ab: 2, ort: 'taverne', zeichen: 'fest', auffaellig: true,
    figur: { aussehen: 5 },
    wenn: (z, h) => h.hat('taverne'),
    wahlen: [
      { kosten: { brot: 8 }, freude: { punkte: 5, tage: 1 } },
      { kosten: { wein: 3 }, freude: { punkte: 8, tage: 1 }, wenn: (z, h) => h.stufe >= 3 },
      { kosten: { weizen: 10 }, freude: { punkte: 3, tage: 1 } }
    ]
  },
  {
    schluessel: 'tier', ab: 1, ort: 'feld', zeichen: 'tier', auffaellig: true,
    figur: { aussehen: 3, tier: 'esel' },
    wenn: (z, h) => h.hat('weizenfeld'),
    wahlen: [
      { kosten: { weizen: 8 }, bau: 450, wenn: (z, h) => h.bauLaeuft },
      { waren: { muenzen: 8 } },
      { kosten: { weizen: 8 }, waren: { holz: 15 } }
    ]
  },
  {
    schluessel: 'baecker', ab: 1, ort: 'baeckerei', zeichen: 'bitte',
    figur: { aussehen: 1, last: 'mehl' },
    wenn: (z, h) => h.hat('baeckerei'),
    wahlen: [
      { kosten: { holz: 10 }, waren: { brot: 8 } },
      { kosten: { weizen: 10 }, waren: { brot: 6 } }
    ]
  },
  {
    schluessel: 'nachbarin', ab: 1, ort: 'haus', zeichen: 'bitte',
    figur: { aussehen: 7 },
    wenn: (z, h) => h.hat('haus') && h.hat('saegewerk'),
    wahlen: [
      { kosten: { bretter: 5 }, freude: { punkte: 4, tage: 1 } },
      { kosten: { stein: 8 }, freude: { punkte: 4, tage: 1 } }
    ]
  },
  {
    schluessel: 'familie', ab: 1, ort: 'forum', zeichen: 'bitte',
    figur: { aussehen: 1, buendel: true },
    wenn: (z, h) => h.wohnFrei,
    wahlen: [
      { kosten: { brot: 5 }, zuzug: 1 },
      { waren: { holz: 10 } }
    ]
  },
  {
    schluessel: 'baumeister', ab: 2, ort: 'baustelle', zeichen: 'arbeit',
    figur: { aussehen: 2, werkzeug: 'hammer' },
    wenn: (z, h) => h.bauLaeuft,
    wahlen: [
      { kosten: { muenzen: 6 }, bau: 900 },
      { kosten: { bretter: 5 }, bau: 600 }
    ]
  },
  {
    schluessel: 'fischer', ab: 5, ort: 'hafen', zeichen: 'handel',
    figur: { aussehen: 0, last: 'fisch' },
    wenn: (z, h) => h.hat('hafen'),
    wahlen: [
      { kosten: { brot: 6 }, waren: { fisch: 12 } },
      { kosten: { muenzen: 6 }, waren: { fisch: 10 } }
    ]
  },
  {
    schluessel: 'winzer', ab: 3, ort: 'taverne', zeichen: 'handel',
    figur: { aussehen: 2, last: 'wein' },
    wenn: (z, h) => h.hat('taverne'),
    wahlen: [
      { kosten: { brot: 10 }, waren: { wein: 5 } },
      { kosten: { muenzen: 10 }, waren: { wein: 5 } }
    ]
  },
  {
    schluessel: 'toepfer', ab: 2, ort: 'forum', zeichen: 'arbeit',
    figur: { aussehen: 3, last: 'ton' },
    wenn: (z, h) => h.hat('lehmgrube') || h.menge('ton') > 0,
    wahlen: [
      { kosten: { ton: 12 }, waren: { ziegel: 5 } },
      { kosten: { holz: 15 }, waren: { ziegel: 5 } }
    ]
  },
  {
    schluessel: 'schmied', ab: 4, ort: 'forum', zeichen: 'arbeit',
    figur: { aussehen: 6, werkzeug: 'hammer' },
    wenn: (z, h) => h.menge('eisen') > 0 || h.hat('schmelze'),
    wahlen: [
      { kosten: { eisen: 3 }, waren: { werkzeug: 3 } },
      { kosten: { eisen: 3 }, waren: { waffen: 2 } }
    ]
  },
  {
    schluessel: 'steinmetz', ab: 3, ort: 'steinbruch', zeichen: 'arbeit',
    figur: { aussehen: 0, werkzeug: 'hammer' },
    wenn: (z, h) => h.hat('steinbruch'),
    wahlen: [
      { kosten: { stein: 15 }, waren: { quader: 6 } },
      { kosten: { brot: 6 }, bau: 450, wenn: (z, h) => h.bauLaeuft },
      { kosten: { holz: 10 }, waren: { bretter: 5 } }
    ]
  },
  {
    schluessel: 'gaukler', ab: 1, ort: 'forum', zeichen: 'fest',
    figur: { aussehen: 5 },
    wahlen: [
      { kosten: { brot: 5 }, freude: { punkte: 4, tage: 1 } },
      { freude: { punkte: 2, tage: 0.5 } }
    ]
  },
  {
    schluessel: 'hirte', ab: 5, ort: 'forum', zeichen: 'tier',
    figur: { aussehen: 4, buendel: true },
    wenn: (z, h) => h.hat('weide') || h.hat('weberei') || h.hat('gerberei'),
    wahlen: [
      { kosten: { brot: 8 }, waren: { wolle: 9 } },
      { kosten: { muenzen: 8 }, waren: { leder: 5 } }
    ]
  },
  {
    schluessel: 'bote', ab: 3, ort: 'forum', zeichen: 'handel',
    figur: { aussehen: 4 },
    wenn: (z, h) => h.menge('quader') > 0 || h.menge('ziegel') > 0,
    wahlen: [
      { kosten: { quader: 6 }, waren: { muenzen: 16 } },
      { kosten: { ziegel: 6 }, waren: { muenzen: 16 } }
    ]
  },
  {
    schluessel: 'floesser', ab: 1, ort: 'ufer', zeichen: 'handel',
    figur: { aussehen: 2, last: 'holz' },
    wahlen: [
      { kosten: { brot: 6 }, waren: { holz: 18 } },
      { kosten: { muenzen: 6 }, waren: { holz: 15 } }
    ]
  }
];

/** Ereignis nach Schlüssel. */
export function ereignisDef(schluessel) { return EREIGNISSE.find(e => e.schluessel === schluessel) || null; }
