/* Einheiten, die die Kaserne ausbildet. In Meilenstein 1 zählen sie nur für die Sicherheit
   und stehen sichtbar Wache. Kampfwerte kommen mit Meilenstein 2/3 dazu.

   Felder: name, abForum (Forum-Stufe), kosten { ware: menge } je Soldat (dazu immer 1 Einwohner),
           ausbildung (Takte in der Kaserne), sicherheit (Punkte für das Bedürfnis Sicherheit). */

export const EINHEITEN = {
  wache:          { name: 'Wache',         abForum: 2, kosten: { bretter: 5 }, ausbildung: 300, sicherheit: 3 },
  bogenschuetze:  { name: 'Bogenschütze',  abForum: 3, kosten: { bogen: 1 },   ausbildung: 400, sicherheit: 4 },
  speertraeger:   { name: 'Speerträger',   abForum: 3, kosten: { waffen: 1 },  ausbildung: 400, sicherheit: 5 }
};

export const EINHEITEN_IDS = Object.keys(EINHEITEN);

/* Regeln der Kaserne. */
export const MILITAER = {
  hoechstAnteil: 0.5         // höchstens dieser Anteil aller Einwohner darf Soldat sein (Rekruten in Ausbildung zählen mit), abgerundet
};
