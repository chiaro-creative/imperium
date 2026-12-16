/* Texte: Übernahme alter Spielstände (KONZEPT 15.4, dorf/uebernahme.js).
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Keine Schlüssel doppelt. */

export const TEXTE_UEBERNAHME = {
  'uebernahme.bleibt': 'Forum Stufe {stufe}, dein Land, deine Eroberungen und {muenzen} Münzen.',
  'uebernahme.bleibt-soldaten': 'Forum Stufe {stufe}, dein Land, deine Eroberungen, {soldaten} Soldaten und {muenzen} Münzen.',
  'uebernahme.gebaeude': '{zahl} Gebäude, die du gleich neu aufstellst.',
  'uebernahme.entfaellt': '{liste}.',
  'uebernahme.gesenkt': 'Eine Stufe tiefer: {liste}.',
  'uebernahme.waren': 'Aus dem Lager: {liste}.',
  'uebernahme.ausgezogen': '{zahl} Einwohner ziehen fort, die Häuser reichen nicht für alle.',
  'uebernahme.ausgezogen-1': 'Ein Einwohner zieht fort, die Häuser reichen nicht für alle.',
  'uebernahme.ausbildung': 'Ausbildungen, die es erst später gibt. Die Rekruten sind wieder frei.',
  'uebernahme.dazu': '{liste}.',
  'uebernahme.hausstufen': 'Deine Häuser sind aufgestockt, damit alle wohnen können.',
  'uebernahme.waren-dazu': '{liste} als Vorrat.',
  'uebernahme.ueberfall': 'Der angekündigte Überfall fällt aus.',
  'uebernahme.weitere': 'und mehr',

  /* ---------- Fenster und Umbau (ui/uebernahme.js) ---------- */
  'uebernahme.titel': 'Bau dein Dorf neu auf',
  'uebernahme.neu': 'Ab jetzt hat jedes Gebäude je Forum-Stufe eine Höchstzahl, und neue Gebäude kommen gleichmäßiger dazu. Darum stellst du dein Dorf einmal neu auf. Solange steht die Zeit.',
  'uebernahme.teil-bleibt': 'Das bleibt',
  'uebernahme.teil-entfaellt': 'Das entfällt',
  'uebernahme.teil-dazu': 'Das kommt dazu',
  'uebernahme.gesichert': 'Dein alter Stand ist gesichert. Du findest ihn im Menü.',
  'uebernahme.los': 'Dorf neu aufbauen',
  'uebernahme.leiste': 'Dein Dorf',
  'uebernahme.hinweis': 'Das Forum steht schon, du kannst es verschieben. Tippe unten ein Gebäude an, dann aufs Feld.',
  'uebernahme.sicherung': 'Alter Stand',
  'uebernahme.sicherung-text': 'Dein Dorf vor dem Neuaufbau am {datum}, Forum Stufe {stufe}. Hol es dir als Text. Lädst du ihn, baust du wieder neu auf.',
  'uebernahme.dateiname': 'imperium-alter-stand-{datum}.txt'
};
