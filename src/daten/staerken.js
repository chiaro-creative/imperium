/* Stärken der Einwohner (Vorbild Fallout Shelter): Jeder Einwohner hat genau EINE (e.staerke, vergeben in
   kern/zustand.js). Arbeitet er in einem Betrieb, dessen Typ in „typen“ steht, läuft der Betrieb schneller
   (REGELN.staerkeBonus, anteilig je Arbeitsplatz – siehe dorf/produktion.js). In der Taverne vergrößert ein
   passender Wirt die Reichweite (dorf/zufriedenheit.js).

   Felder: id, name, satz (ein Satz für die Anzeige), symbol (Name aus grafik/symbol-karten.js),
           typen (Gebäudetypen, die passen), gewicht (wie oft die Stärke beim Vergeben vorkommt).
   Zusammen decken die Stärken alle Betriebe mit Arbeitsplätzen ab (test/leute.test.js prüft das).
   Neue Gebäude ohne Eintrag fallen über staerkeFuer() nach ihrer Gruppe zu. */

import { GEBAEUDE } from './gebaeude.js';

export const STAERKEN = {
  bauer: {
    id: 'bauer', name: 'Bauer', symbol: 'weizen', gewicht: 3,
    satz: 'Kennt Saat und Boden: Felder wachsen schneller.',
    typen: ['weizenfeld', 'weinberg', 'olivenhain', 'weide']
  },
  holzarbeiter: {
    id: 'holzarbeiter', name: 'Holzarbeiter', symbol: 'holz', gewicht: 3,
    satz: 'Fällt, sägt und schnitzt schneller als die anderen.',
    typen: ['holzfaeller', 'saegewerk', 'bogner']
  },
  steinarbeiter: {
    id: 'steinarbeiter', name: 'Steinarbeiter', symbol: 'stein', gewicht: 3,
    satz: 'Bricht Stein, gräbt Lehm und brennt Ziegel.',
    typen: ['steinbruch', 'lehmgrube', 'mine', 'steinmetz', 'ziegelei']
  },
  handwerker: {
    id: 'handwerker', name: 'Handwerker', symbol: 'hammer', gewicht: 3,
    satz: 'Geschickte Hände für Mühle, Ofen, Presse und Esse.',
    typen: ['muehle', 'baeckerei', 'kelterei', 'oelpresse', 'schmelze', 'schmied',
      'gerberei', 'weberei', 'kaeserei', 'muenzpraegerei', 'garumsiederei', 'salbenkueche']
  },
  wirt: {
    id: 'wirt', name: 'Wirt', symbol: 'wein', gewicht: 1,
    satz: 'Mit ihm hinter dem Tresen kommen die Leute von weiter her.',
    typen: ['taverne', 'marktplatz', 'badehaus', 'theater']
  },
  kaempfer: {
    id: 'kaempfer', name: 'Kämpfer', symbol: 'waffen', gewicht: 2,
    satz: 'Geht als Erster in die Kaserne, wenn du ausbildest.',
    typen: []
  }
};

export const STAERKEN_IDS = Object.keys(STAERKEN);

/* Rückfall für Gebäude, die (noch) in keiner Liste stehen: nach Feld oder Gruppe. */
const NACH_GRUPPE = { handwerk: 'handwerker', vergnuegen: 'wirt', rohstoffe: 'steinarbeiter' };

const typZuStaerke = new Map();
for (const id of STAERKEN_IDS) for (const typ of STAERKEN[id].typen) typZuStaerke.set(typ, id);

/** Welche Stärke passt zu diesem Gebäudetyp? → Stärke-ID oder null (Gebäude ohne Arbeitsplätze). */
export function staerkeFuer(typ) {
  if (typZuStaerke.has(typ)) return typZuStaerke.get(typ);
  const def = GEBAEUDE[typ];
  if (!def || !def.arbeitsplaetze) return null;
  if (def.feld) return 'bauer';
  return NACH_GRUPPE[def.gruppe] || 'handwerker';
}

/** Passt die Stärke zum Gebäudetyp? */
export function passt(staerke, typ) {
  return staerke != null && staerke === staerkeFuer(typ);
}

/** Ist das eine bekannte Stärke? */
export function istStaerke(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(STAERKEN, id);
}
