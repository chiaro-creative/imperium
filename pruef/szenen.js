/* Prüfszenen: verändern einen frischen Spielstand, damit man bestimmte Dinge sofort sieht.
   Aufruf: ?pruef&szene=voll */

import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { KACHEL } from '../src/kern/konstanten.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { gebaeudeAuf } from '../src/kern/raster.js';
import { legeFesteStrasse } from '../src/dorf/hafen.js';
import { rode } from '../src/dorf/rodung.js';

export const SZENEN = {
  /* Ein gewachsenes Dorf, wie es ein Spieler nach gut einer Stunde haben könnte: Forum 3, rund 40 Einwohner,
     Straßen, Wohnviertel, Handwerk, Felder in allen Wachstumsstufen, Palisade mit Tor und Türmen, Soldaten.
     Am besten mit &takte=300 aufrufen, dann sind alle an ihren Plätzen. */
  dorf(z) {
    z.forum.stufe = 3;
    z.einwohner = [];
    z.zeit.takt = Math.round(2.25 * TAKTE_PRO_TAG);           // Tag 3, Vormittag
    Object.assign(z.lager, { holz: 140, stein: 90, bretter: 80, quader: 40, ziegel: 35, weizen: 60, mehl: 20, brot: 160,
      trauben: 20, most: 10, wein: 18, ton: 30, oliven: 15, oel: 6, eisenerz: 10, eisen: 4, waffen: 2, bogen: 3, muenzen: 85 });
    for (let x = 12; x <= 39; x++) { z.wege[x + ',28'] = 1; z.wege[x + ',21'] = 1; z.wege[x + ',33'] = 1; }
    for (let y = 13; y <= 39; y++) if (y < 24 || y > 27) z.wege['26,' + y] = 1;
    geaendert(z);
    const plan = [
      /* Wohnen am Hauptweg (y 28) und am Nordweg (y 21) */
      ['haus', 13, 25], ['haus', 16, 25], ['haus', 30, 25, 2], ['haus', 33, 25, 2],
      ['haus', 13, 18], ['haus', 16, 18, 2], ['haus', 19, 18], ['haus', 22, 18, 2], ['haus', 27, 18], ['haus', 30, 18, 2],
      ['haus', 13, 29], ['haus', 16, 29], ['haus', 34, 29, 2], ['haus', 37, 29],
      /* Mitte: Taverne, Marktplatz, Brunnen, Kaserne */
      ['taverne', 29, 29], ['marktplatz', 31, 29], ['brunnen', 22, 22], ['taverne', 28, 22], ['kaserne', 36, 25],
      ['zypresse', 23, 27], ['zypresse', 28, 27], ['blumenbeet', 25, 23], ['blumenbeet', 27, 23], ['bank', 24, 23], ['busch', 20, 23],
      ['zypresse', 33, 18], ['busch', 34, 19], ['bank', 21, 27], ['blumenbeet', 22, 27], ['zypresse', 36, 18], ['busch', 37, 22],
      /* Süden: Felder und Handwerk */
      ['weizenfeld', 13, 34], ['weizenfeld', 17, 34], ['weinberg', 21, 34], ['olivenhain', 27, 34],
      ['muehle', 31, 34], ['baeckerei', 33, 34], ['kelterei', 35, 34], ['oelpresse', 37, 34],
      ['holzfaeller', 13, 37], ['steinbruch', 16, 37], ['saegewerk', 20, 37], ['steinmetz', 22, 37],
      ['ziegelei', 28, 37], ['lehmgrube', 30, 37], ['schmied', 33, 37], ['schmelze', 35, 37], ['bogner', 37, 37],
      /* Norden: Felder, Mine, Palisade mit Tor und zwei Türmen */
      ['weizenfeld', 13, 14], ['weizenfeld', 20, 14], ['saegewerk', 28, 15], ['mine', 36, 15], ['holzfaeller', 31, 15]
    ];
    for (const [typ, x, y, stufe] of plan) {
      const def = GEBAEUDE[typ];
      let frei = true;
      for (let dy = 0; dy < def.t && frei; dy++) for (let dx = 0; dx < def.b; dx++) {
        if (gebaeudeAuf(z, x + dx, y + dy) || z.wege[(x + dx) + ',' + (y + dy)]) { frei = false; break; }
      }
      if (!frei) continue;
      const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
      if (stufe) g.stufe = stufe;
    }
    for (let x = 12; x <= 39; x++) if (!gebaeudeAuf(z, x, 12)) erzeugeGebaeude(z, x === 26 ? 'tor' : 'palisade', x, 12, 'aktiv');
    for (const [x, y] of [[17, 13], [33, 13]]) if (!gebaeudeAuf(z, x, y) && !gebaeudeAuf(z, x + 1, y + 1)) erzeugeGebaeude(z, 'wachturm', x, y, 'aktiv');
    /* Felder in verschiedenen Stufen */
    const felder = z.gebaeude.filter(g => GEBAEUDE[g.typ].feld);
    felder.forEach((g, i) => {
      const reif = GEBAEUDE[g.typ].feld.reifNach;
      g.feld = { gesaet: true, wuchs: Math.round(reif * [1, 0.2, 0.6, 1, 0.45, 0.85][i % 6]), rest: 0 };
    });
    /* Einwohner auf den Straßen verteilen, einige Soldaten */
    for (let i = 0; i < 40; i++) {
      const e = erzeugeEinwohner(z, (13 + (i * 5) % 26) * KACHEL + KACHEL / 2, (i % 2 ? 28 : 33) * KACHEL + KACHEL / 2);
      if (i >= 34) { e.rolle = 'soldat'; e.einheit = ['wache', 'bogenschuetze', 'wache'][i % 3]; }
    }
    z.zufriedenheit = { ...z.zufriedenheit, wert: 78, essen: 90, sicherheit: 70, vergnuegen: 72 };
    geaendert(z);
  },

  /* Forum Stufe 1 und 2 nebeneinander nicht möglich (einmalig) – darum je eine Szene. */
  forum1(z) { z.forum.stufe = 1; geaendert(z); },
  forum2(z) { z.forum.stufe = 2; geaendert(z); },

  /* Alle Gebäudetypen einmal aufgestellt (Forum 3, großes Feld), Lager gefüllt. */
  voll(z) {
    z.forum.stufe = 3;
    for (const ware of ['holz', 'stein', 'bretter', 'quader', 'ziegel', 'weizen', 'mehl', 'brot', 'wein', 'ton', 'eisen', 'waffen', 'bogen', 'trauben', 'oliven']) z.lager[ware] = 100;
    geaendert(z);
    let x = 13, y = 13, zeilenHoehe = 0;
    for (const typ in GEBAEUDE) {
      const def = GEBAEUDE[typ];
      if (z.gebaeude.some(g => g.typ === typ) && def.einmalig) continue;
      /* fester Platz (Hafen): an seinen Platz am Fluss, nicht ins Feld */
      if (def.festerPlatz) { erzeugeGebaeude(z, typ, def.festerPlatz.x, def.festerPlatz.y, 'aktiv'); legeFesteStrasse(z, typ); continue; }
      for (let versuch = 0; versuch < 400; versuch++) {
        if (x + def.b > 39) { x = 13; y += zeilenHoehe + 1; zeilenHoehe = 0; }
        let frei = true;
        for (let dy = -1; dy <= def.t && frei; dy++) for (let dx = -1; dx <= def.b; dx++) {
          if (gebaeudeAuf(z, x + dx, y + dy) || z.wege[(x + dx) + ',' + (y + dy)]) { frei = false; break; }
        }
        if (frei) break;
        x++;
      }
      if (y + def.t > 39) break;
      erzeugeGebaeude(z, typ, x, y, 'aktiv');
      zeilenHoehe = Math.max(zeilenHoehe, def.t);
      x += def.b + 1;
    }
  },

  /* Ein Stück Mauer mit Tor und Türmen, um Nachbarschaften zu prüfen. */
  mauer(z) {
    z.forum.stufe = 3;
    geaendert(z);
    for (let x = 14; x <= 22; x++) if (x !== 18) erzeugeGebaeude(z, 'steinmauer', x, 34, 'aktiv');
    erzeugeGebaeude(z, 'tor', 18, 34, 'aktiv');
    for (let y = 30; y <= 33; y++) erzeugeGebaeude(z, 'steinmauer', 14, y, 'aktiv');
    for (let x = 28; x <= 36; x++) erzeugeGebaeude(z, 'palisade', x, 34, 'aktiv');
    for (let y = 30; y <= 33; y++) erzeugeGebaeude(z, 'palisade', 36, y, 'aktiv');
    erzeugeGebaeude(z, 'wachturm', 23, 33, 'aktiv');
    for (let x = 14; x <= 20; x++) erzeugeGebaeude(z, 'graben', x, 36, 'aktiv');
  },

  /* Fluss und Hafen (dorf/hafen.js): hafen4 = Forum 4, Hafen fertig, Straße bis zum Feld; hafenbau = Forum 4, Hafen
     halb gebaut; hafen8 = Forum 8, großes Feld, der Hafen grenzt daran. Kamera z. B. &x=26&y=47&zoom=2. */
  hafen4(z) { hafenSzene(z, 4, 'aktiv'); },
  hafenbau(z) { hafenSzene(z, 4, 'bau'); },
  hafen8(z) { hafenSzene(z, 8, 'aktiv'); },
  /* Land roden (dorf/rodung.js): roden = Forum 4 mit Hafen, genug Münzen und Werkzeug, noch nichts gerodet;
     rodungarbeit = dazu läuft im Norden die erste Rodung, knapp zur Hälfte; gerodet = Norden 1, Westen 2, Süden 4 Streifen
     (bis ans Ufer, der Platz des Hafens liegt im Feld). Kamera z. B. &x=26&y=10&zoom=2 oder &x=26&y=46&zoom=2. */
  roden(z) { hafenSzene(z, 4, 'aktiv'); Object.assign(z.lager, { muenzen: 2000, werkzeug: 40 }); },
  rodungarbeit(z) {
    hafenSzene(z, 4, 'aktiv'); Object.assign(z.lager, { muenzen: 2000, werkzeug: 40 });
    rode(z, 'norden'); z.rodung.laeuft.start -= Math.round(z.rodung.laeuft.dauer * 0.45);
  },
  gerodet(z) {
    hafenSzene(z, 4, 'aktiv'); Object.assign(z.lager, { muenzen: 2000, werkzeug: 40 });
    z.rodung = { norden: 1, osten: 0, sueden: 4, westen: 2, zahl: 7, laeuft: null };
    geaendert(z);
  },

  /* Betriebe ab Forum 4 (Grafik Gruppe E): Forum 8, die sechs neuen Werkstätten in Stufe 1–3 neben Bäckerei und
     Schmied, vier Weiden (Rinder, Schafe, Pferde, Milch), Häuser in Stufe 3, volles Lager, 40 Einwohner.
     Am besten mit &takte=300, Kamera z. B. &x=24&y=33. */
  betriebe8(z) {
    z.forum.stufe = 8;
    z.einwohner = [];
    z.zeit.takt = Math.round(2.3 * TAKTE_PRO_TAG);
    for (const w of ['holz', 'stein', 'bretter', 'quader', 'ziegel', 'brot', 'weizen', 'mehl', 'rinder', 'schafe', 'wolle', 'stoff', 'leder', 'milch', 'fisch', 'oel', 'gold', 'eisen', 'werkzeug']) z.lager[w] = 40;
    for (let x = 10; x <= 41; x++) { z.wege[x + ',33'] = 1; z.wege[x + ',21'] = 1; }
    for (let y = 13; y <= 42; y++) if (y < 24 || y > 27) z.wege['26,' + y] = 1;
    geaendert(z);
    const plan = [
      ['gerberei', 12, 34, 1], ['weberei', 15, 34, 2], ['kaeserei', 18, 34, 3], ['garumsiederei', 21, 34, 1],
      ['salbenkueche', 27, 34, 2], ['muenzpraegerei', 30, 34, 3], ['baeckerei', 33, 34, 1], ['schmied', 36, 34, 2],
      ['weide', 11, 37, 1, 0], ['weide', 16, 37, 2, 1], ['weide', 27, 37, 3, 2], ['weide', 32, 37, 2, 3],
      ['haus', 13, 18, 3], ['haus', 16, 18, 3], ['haus', 20, 18, 3], ['haus', 27, 18, 2], ['haus', 30, 18, 3],
      ['gerberei', 12, 30, 3], ['weberei', 15, 30, 1], ['kaeserei', 33, 30, 1], ['garumsiederei', 36, 30, 3],
      ['salbenkueche', 12, 22, 1], ['muenzpraegerei', 36, 22, 1], ['zypresse', 23, 22], ['brunnen', 33, 25]
    ];
    for (const [typ, x, y, stufe, rezept] of plan) {
      const def = GEBAEUDE[typ];
      let frei = true;
      for (let dy = 0; dy < def.t && frei; dy++) for (let dx = 0; dx < def.b; dx++) {
        if (gebaeudeAuf(z, x + dx, y + dy) || z.wege[(x + dx) + ',' + (y + dy)]) { frei = false; break; }
      }
      if (!frei) continue;
      const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
      if (stufe) g.stufe = stufe;
      if (rezept !== undefined) g.rezept = rezept;
    }
    for (const g of z.gebaeude) if (g.typ === 'haus') g.stufe = 3;
    for (let i = 0; i < 40; i++) erzeugeEinwohner(z, (13 + (i * 5) % 26) * KACHEL + KACHEL / 2, (i % 2 ? 21 : 33) * KACHEL + KACHEL / 2);
    geaendert(z);
  },

  /* Baustellen in allen Größen. */
  baustellen(z) {
    const g1 = erzeugeGebaeude(z, 'haus', 16, 17, 'bau');
    const g2 = erzeugeGebaeude(z, 'muehle', 20, 17, 'bau'); g2.rest = Math.round(GEBAEUDE.muehle.bauzeit * 0.5);
    const g3 = erzeugeGebaeude(z, 'taverne', 23, 17, 'bau'); g3.rest = 10;
    erzeugeGebaeude(z, 'weizenfeld', 26, 17, 'bau');
    erzeugeGebaeude(z, 'palisade', 31, 17, 'bau');
  }
};

function hafenSzene(z, stufe, status) {
  z.forum.stufe = stufe;
  Object.assign(z.lager, { holz: 120, stein: 80, bretter: 100, quader: 80, brot: 120, muenzen: 80 });
  geaendert(z);
  const def = GEBAEUDE.hafen;
  const g = erzeugeGebaeude(z, 'hafen', def.festerPlatz.x, def.festerPlatz.y, status);
  if (status === 'bau') g.rest = Math.round(def.bauzeit * 0.45);
  legeFesteStrasse(z, 'hafen');
  geaendert(z);
}
