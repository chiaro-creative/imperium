/* Römische Namen der Einwohner (e.name, vergeben in kern/zustand.js).
   Männer und Frauen passend zum Aussehen der Figur (grafik/figuren.js, AUSSEHEN: gerade Nummern Männer,
   ungerade Frauen – test/leute.test.js prüft das an den Namen der Aussehen nach).
   Männer: Vorname oder Beiname, wie man im Dorf gerufen wird. Frauen: die weibliche Form des Familiennamens. */

export const NAMEN_MAENNER = [
  'Marcus', 'Gaius', 'Lucius', 'Titus', 'Quintus', 'Publius', 'Gnaeus', 'Aulus', 'Decimus', 'Sextus',
  'Servius', 'Spurius', 'Tiberius', 'Manius', 'Numerius', 'Appius', 'Kaeso', 'Vibius', 'Postumus', 'Flavus',
  'Rufus', 'Brutus', 'Cato', 'Crassus', 'Varro', 'Cotta', 'Naso', 'Balbus', 'Nerva', 'Piso',
  'Corvus', 'Lentulus', 'Scaurus', 'Galba', 'Felix', 'Celer', 'Priscus', 'Severus', 'Silvanus', 'Pollio'
];

export const NAMEN_FRAUEN = [
  'Julia', 'Cornelia', 'Claudia', 'Livia', 'Tullia', 'Octavia', 'Valeria', 'Aurelia', 'Flavia', 'Antonia',
  'Fabia', 'Junia', 'Lucretia', 'Porcia', 'Servilia', 'Sempronia', 'Terentia', 'Vipsania', 'Domitia', 'Aemilia',
  'Calpurnia', 'Caecilia', 'Licinia', 'Marcia', 'Pompeia', 'Sabina', 'Pulcheria', 'Fulvia', 'Horatia', 'Lollia',
  'Minucia', 'Pomponia', 'Quinctia', 'Statilia', 'Sulpicia', 'Valentina', 'Vergilia', 'Atia', 'Hostilia', 'Paulina'
];

/** Zeigt dieses Aussehen (0 … 7) eine Frau? Gleich der Reihenfolge in grafik/figuren.js. */
export function istFrau(aussehen) { return ((aussehen | 0) % 2 + 2) % 2 === 1; }

const ZAHLEN = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];

/** Wählt einen Namen, der noch nicht vergeben ist. rnd() → 0 … 1, vergeben = Set der Namen im Dorf.
    Sind alle Namen der Liste vergeben, bekommt der Name eine Ordnungszahl (Marcus II). */
export function waehleName(aussehen, rnd, vergeben) {
  const liste = istFrau(aussehen) ? NAMEN_FRAUEN : NAMEN_MAENNER;
  const start = Math.floor(rnd() * liste.length);
  for (let runde = 1; runde < ZAHLEN.length; runde++) {
    for (let i = 0; i < liste.length; i++) {
      const name = liste[(start + i) % liste.length] + ZAHLEN[runde];
      if (!vergeben.has(name)) return name;
    }
  }
  return liste[start];
}
