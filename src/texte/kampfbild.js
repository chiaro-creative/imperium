/* Texte: Kampfbild mit Gruppen und Seiten, Überfall auf das eigene Dorf.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_KAMPFBILD = {
  /* ---------- Startkarte ---------- */
  'kampfbild.gruppe-zeile': '{gruppe}: {seite}, {formation} · {truppen}',
  'kampfbild.leute': '{zahl} Mann',
  'kampfbild.leute-1': '1 Mann',
  'kampfbild.einheiten-leute': '{einheiten} ({leute})',
  'kampfbild.hilfe-kurz': 'Helfer nachschicken: Die Reserve stürmt los, am besten in Runde 1 oder 2. Rückzug: verloren, aber die meisten kommen heim. Jeden Befehl gibt es nur einmal.',
  'kampfbild.hilfe-ziehen': 'Zieh das Bild mit dem Finger, um die andere Front zu sehen.',

  /* ---------- Marken der Gruppen ---------- */
  'kampfbild.marke-wartet': 'wartet',
  'kampfbild.marke-stuermt': 'stürmt',
  'kampfbild.marke-aufgerieben': 'aufgerieben',
  'kampfbild.marke-prozent': '{zahl} %',

  /* ---------- Sprung-Knöpfe ---------- */
  'kampfbild.zur-vorhut': 'Vorhut',
  'kampfbild.zum-haupt': 'Hauptheer',

  /* ---------- Ereignisse an der anderen Front ---------- */
  'kampfbild.ort.n': 'Im Norden',
  'kampfbild.ort.o': 'Im Osten',
  'kampfbild.ort.s': 'Im Süden',
  'kampfbild.ort.w': 'Im Westen',
  'kampfbild.anderswo': '{ort}: {satz}',

  /* ---------- Ergebnis ---------- */
  'kampfbild.je-gruppe': 'Gefallen je Gruppe: {liste}',
  'kampfbild.gruppe-tote': '{gruppe} {zahl}'
};
