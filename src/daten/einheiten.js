/* Einheiten, die die Kaserne ausbildet. Sie zählen für die Sicherheit, stehen sichtbar Wache
   und kämpfen bei Überfällen und Feldzügen (src/welt/).

   Felder: name, abForum (Forum-Stufe), kosten { ware: menge } je Soldat (dazu immer 1 Einwohner),
           ausbildung (Takte in der Kaserne), sicherheit (Punkte für das Bedürfnis Sicherheit),
           angriff (Kampfwert auf einem Feldzug), verteidigung (Kampfwert, wenn das Dorf überfallen wird),
           gegen { merkmal: bonus } – Zu- oder Abschlag auf den Angriff dieser Einheit gegen Völker mit dem
           Merkmal (daten/voelker.js), z. B. 0.4 = +40 %. Die Stärke der Völker ist in denselben Punkten angegeben. */

export const EINHEITEN = {
  wache:          { name: 'Wache',         abForum: 2, kosten: { bretter: 5 }, ausbildung: 300, sicherheit: 3,
                    angriff: 2, verteidigung: 3, gegen: {} },
  bogenschuetze:  { name: 'Bogenschütze',  abForum: 3, kosten: { bogen: 1 },   ausbildung: 400, sicherheit: 4,
                    angriff: 3, verteidigung: 4, gegen: { phalanx: 0.25, elefanten: 0.15, reiter: -0.3 } },
  speertraeger:   { name: 'Speerträger',   abForum: 3, kosten: { waffen: 1 },  ausbildung: 400, sicherheit: 5,
                    angriff: 4, verteidigung: 4, gegen: { reiter: 0.4, streitwagen: 0.2, bogen: -0.2 } }
};

export const EINHEITEN_IDS = Object.keys(EINHEITEN);

/* Regeln der Kaserne. */
export const MILITAER = {
  hoechstAnteil: 0.5         // höchstens dieser Anteil aller Einwohner darf Soldat sein (Rekruten in Ausbildung zählen mit), abgerundet
};
