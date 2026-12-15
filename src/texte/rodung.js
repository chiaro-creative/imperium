/* Texte: Land roden (KONZEPT 14.3).
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_RODUNG = {
  /* Baumenü (Karte im Reiter „Zentrum“) */
  'rodung.name': 'Land roden',
  'rodung.karte-titel': 'Wald am Feldrand roden: mehr Platz zum Bauen, dazu Holz.',
  'rodung.schild-laeuft': 'wird gerodet',
  'rodung.schild-voll': 'kein Platz mehr',
  'rodung.dauer': '1 Tag',

  /* Seiten */
  'rodung.seite.norden': 'Norden',
  'rodung.seite.osten': 'Osten',
  'rodung.seite.sueden': 'Süden',
  'rodung.seite.westen': 'Westen',
  'rodung.im.norden': 'im Norden',
  'rodung.im.osten': 'im Osten',
  'rodung.im.sueden': 'im Süden',
  'rodung.im.westen': 'im Westen',

  /* Auswahl der Seite (ui/rodung.js) */
  'rodung.flaeche': '{breite} × {laenge} Felder',
  'rodung.tippe': 'Tippe eine Seite an.',
  'rodung.gewaehlt': '1 Tag, bringt {holz} Holz',
  'rodung.voll': 'Kein Platz mehr',
  'rodung.los': 'Roden',
  'rodung.abbrechen': 'Abbrechen',
  'rodung.begonnen': 'Die Holzfäller fangen {im} an. Morgen ist das Land frei.',
  'rodung.fertig': 'Land {im} gerodet – du hast mehr Platz zum Bauen.',

  /* Absagen */
  'grund.rodung-laeuft': 'Es wird schon gerodet – noch {dauer}.',
  'grund.rodung-kein-platz': '{Im} ist kein Platz mehr: Dahinter beginnt der Kartenrand.',
  'grund.rodung-ufer': 'Im Süden reicht dein Land schon bis ans Ufer.',
  'grund.rodung-nirgends': 'Rundum ist kein Platz mehr zum Roden.',
  'grund.rodung-zu-teuer': 'Zum Roden fehlen {fehlt}.',
  'grund.hafen-platz': 'Hier ist der Platz für den Hafen.',
  'aufstellung.grund-land-fehlt': 'Ein Gebäude stand dort auf gerodetem Land, das dir hier fehlt.',

  /* Hinweis am Ort (ui/hinweise.js) und Hilfe */
  'hinweis.rodung-1': 'Dein Dorf wird eng? Ab jetzt kannst du Wald am Feldrand roden: unter Bauen, Zentrum.',
  'hinweis.rodung-2': 'Du wählst eine Seite, und die Holzfäller brauchen einen Tag. Jede Rodung kostet etwas mehr.',
  'hilfe.rodung-titel': 'Land roden',
  'hilfe.rodung': 'Ab Forum {stufe} machst du Wald zu Bauland: Bauen, Zentrum, „Land roden“, dann eine Seite antippen. Jeder Streifen ist zwei Felder breit, kostet Münzen und Werkzeug (die erste Rodung {muenzen} Münzen und {werkzeug} Werkzeug, jede weitere mehr) und dauert einen Tag. Das Holz der Bäume kommt ins Lager. Am Kartenrand bleibt ein Streifen Wald, im Süden endet das Land am Ufer. Gerodetes bleibt dir, auch wenn das Forum wächst.'
};
