/* Einheiten, die Kaserne, Stall und Belagerungswerkstatt ausbilden. Sie zählen für die Sicherheit, stehen sichtbar
   Wache und kämpfen bei Überfällen und Feldzügen (src/welt/). KONZEPT 6.1 und 13.3.

   Felder: name, mehrzahl, abForum (Forum-Stufe), kosten { ware: menge } je Einheit (dazu immer `leute` Einwohner),
           ort ('kaserne' | 'stall' | 'werkstatt') – dieses Gebäude muss fertig stehen (ausgebildet wird immer in der
               Warteschlange der Kaserne, die es also auch braucht),
           leute (Einwohner je Einheit, Vorgabe 1) – so viele Einwohner bindet eine Einheit: Sie zählen für die
               Soldatengrenze, fehlen als Arbeiter, fallen zusammen und werden zusammen entlassen,
           ausbildung (Takte in der Kaserne), sicherheit (Punkte für das Bedürfnis Sicherheit, **je Einwohner** der Einheit),
           angriff (Kampfwert der Einheit auf einem Feldzug), verteidigung (Kampfwert der Einheit, wenn das Dorf überfallen wird),
           gegen { merkmal: bonus } – Zu- oder Abschlag auf den Angriff dieser Einheit gegen Völker mit dem
               Merkmal (daten/voelker.js), z. B. 0.4 = +40 %. Die Stärke der Völker ist in denselben Punkten angegeben.
           mauerBrecher (nur Rammbock): eine solche Einheit hebt für so viele Mann ihrer Gruppe den Mauer-Vorteil des
               Gegners auf (welt/kampf.js armeeWert).

   Jede Einheit hat ihren Platz (test/militaer-neu.test.js prüft das):
     Wache          billig (nur Bretter) und früh, gut für Sicherheit – im Feld schwach.
     Bogenschütze   bester Angriff je Ware auf Forum 4; stark gegen Phalanx und Elefanten, schwach gegen Reiter.
     Speerträger    bester Verteidiger auf Forum 4; stark gegen Reiter und Streitwagen, schwach gegen Bogenschützen.
     Legionär       beste Fußtruppe, stark in der Verteidigung; gut gegen Massen und Pfeile.
     Reiter         stärkster Angriff, stark gegen Bogenschützen, Streitwagen und in der Wüste – schwach gegen Phalanx,
                    Mauern, Berge, Wald und Elefanten, und hinter der eigenen Mauer kaum zu gebrauchen (Verteidigung 2).
     Rammbock       kämpft selbst kaum, hebt aber den Mauer-Vorteil des Gegners für 20 Mann seiner Gruppe auf.
     Katapult       stark gegen Mauern und Bergfestungen, schwach gegen Reiter; daheim nur ein wenig von Nutzen. */

export const EINHEITEN = {
  wache:          { name: 'Wache',         mehrzahl: 'Wachen',        abForum: 2, ort: 'kaserne', leute: 1,
                    kosten: { bretter: 5 }, ausbildung: 300, sicherheit: 3,
                    angriff: 2, verteidigung: 3, gegen: {} },
  bogenschuetze:  { name: 'Bogenschütze',  mehrzahl: 'Bogenschützen', abForum: 4, ort: 'kaserne', leute: 1,
                    kosten: { bogen: 1, bretter: 5 }, ausbildung: 400, sicherheit: 4,
                    angriff: 4, verteidigung: 3, gegen: { phalanx: 0.3, elefanten: 0.2, reiter: -0.3 } },
  speertraeger:   { name: 'Speerträger',   mehrzahl: 'Speerträger',   abForum: 4, ort: 'kaserne', leute: 1,
                    kosten: { waffen: 1, bretter: 5 }, ausbildung: 400, sicherheit: 5,
                    angriff: 3, verteidigung: 5, gegen: { reiter: 0.5, streitwagen: 0.3, elefanten: 0.15, bogen: -0.2 } },
  legionaer:      { name: 'Legionär',      mehrzahl: 'Legionäre',     abForum: 5, ort: 'kaserne', leute: 1,
                    kosten: { waffen: 1, schilde: 1 }, ausbildung: 500, sicherheit: 6,
                    angriff: 6, verteidigung: 7, gegen: { viele: 0.2, bogen: 0.15, reiter: -0.15 } },
  reiter:         { name: 'Reiter',        mehrzahl: 'Reiter',        abForum: 6, ort: 'stall', leute: 1,
                    kosten: { pferde: 1, waffen: 1 }, ausbildung: 500, sicherheit: 4,
                    angriff: 7, verteidigung: 2,
                    gegen: { bogen: 0.4, streitwagen: 0.25, wueste: 0.25, phalanx: -0.4, mauern: -0.35, berge: -0.3, wald: -0.2, elefanten: -0.25 } },
  rammbock:       { name: 'Rammbock',      mehrzahl: 'Rammböcke',     abForum: 6, ort: 'werkstatt', leute: 4,
                    kosten: { bretter: 20 }, ausbildung: 600, sicherheit: 0.5,
                    angriff: 2, verteidigung: 0, gegen: {}, mauerBrecher: 20 },
  katapult:       { name: 'Katapult',      mehrzahl: 'Katapulte',     abForum: 6, ort: 'werkstatt', leute: 3,
                    kosten: { bretter: 30, quader: 10 }, ausbildung: 700, sicherheit: 1,
                    angriff: 7, verteidigung: 2, gegen: { mauern: 0.5, berge: 0.5, reiter: -0.4, wald: -0.2 } }
};

export const EINHEITEN_IDS = Object.keys(EINHEITEN);

/** Einwohner je Einheit (Vorgabe 1). */
export function leuteJe(einheit) {
  const n = EINHEITEN[einheit]?.leute;
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Wo eine Einheit ausgebildet wird: Gebäudetyp, der fertig stehen muss. */
export const ORTE = { kaserne: 'kaserne', stall: 'stall', werkstatt: 'werkstatt' };

/* Regeln der Kaserne. */
export const MILITAER = {
  hoechstAnteil: 0.5         // höchstens dieser Anteil aller Einwohner darf Soldat sein (Rekruten in Ausbildung zählen mit), abgerundet
};
