/* Texte: Dorf-Ausbau: Forum 4–8, neue Gebäude und Waren, Rezeptwahl, Werkzeug, Luxus.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_AUSBAU = {
  /* Ein Satz je neuem Gebäude (Gebäudekarte, Baumenü) */
  'gebaeude.weide': 'Hält Tiere. Du wählst, welche.',
  'gebaeude.gerberei': 'Gerbt Rinderhäute zu Leder und macht daraus mit Brettern Schilde.',
  'gebaeude.weberei': 'Macht aus Schafwolle Stoff und aus Stoff Togen.',
  'gebaeude.kaeserei': 'Macht aus Milch Käse. Käse macht dein Volk froher.',
  'gebaeude.badehaus': 'Warmes Bad für viele Häuser. Heizt mit Holz – ohne Holz bleibt es kalt.',
  'gebaeude.fallen': 'Gruben vor der Mauer. Angreifer laufen hinein.',
  'gebaeude.balliste': 'Schießt weit über die Mauer. Zählt so viel wie zwei Wachtürme.',
  'gebaeude.muenzpraegerei': 'Prägt aus Gold Münzen.',
  'gebaeude.garumsiederei': 'Siedet aus Fisch Garum, die beste Würze Roms.',
  'gebaeude.salbenkueche': 'Macht aus Olivenöl feines Duftöl.',
  'gebaeude.theater': 'Großes Vergnügen für die ganze Stadt. Braucht Stoff für Kostüme.',
  'gebaeude.triumphbogen': 'Das Denkmal deines Dorfes. Man kann hindurchgehen.',

  /* Lager-Fenster */
  'fenster.lager-gruppe-handwerk': 'Tiere und Handwerk',
  'fenster.lager-gruppe-luxus': 'Luxus',

  /* Fenster „Dein Volk“ */
  'fenster.volk-luxus': 'Luxus',
  'zgrund.nur-fisch': 'Fisch statt Brot',
  'zgrund.ohne-ware': '{name} steht ohne {ware}',
  'zgrund.luxus': '{ware} im Lager (+{punkte})',
  'zgrund.luxus-fehlt': 'Kein Luxus – Käse, Garum oder Duftöl bringen bis +{punkte}',

  /* Wahl, Werkzeug, Verbrauch (Gebäudekarte, Knöpfe am Gebäude) */
  'ausbau.wahl': 'Macht',
  'ausbau.wahl-gesetzt': '{name} macht jetzt {ware}.',
  'ausbau.werkzeug-hat': 'Mit Werkzeug: +{bonus} % Tempo · noch {rest} %',
  'ausbau.werkzeug-nimmt': 'Nimmt beim nächsten Mal Werkzeug: +{bonus} % Tempo',
  'ausbau.werkzeug-ohne': 'Ohne Werkzeug. Mit Werkzeug vom Schmied +{bonus} % Tempo.',
  'ausbau.werkzeug-lage': 'Werkzeug: {mit} von {von} Betrieben (+{bonus} %). Im Lager {lager}, alle zusammen brauchen {proTag} je Tag.',
  'ausbau.verbraucht': 'Braucht {menge} {ware} je Tag.',
  'ausbau.verbraucht-fehlt': 'Ohne {ware} kein Vergnügen. Braucht {menge} je Tag.',
  'ausbau.mauer-ganz': 'Ganze Mauer',
  'ausbau.mauer-frage': 'Ganze Mauer verstärken?',
  'ausbau.mauer-preis': 'Alle {zahl} Mauerstücke zusammen kosten {preis}.',
  'ausbau.mauer-preis-1': 'Das Mauerstück kostet {preis}.',
  'ausbau.mauer-preis-teil': 'Dein Lager reicht für {zahl} von {von} Mauerstücken. Sie kosten {preis}.',
  'ausbau.mauer-ja': 'Verstärken',
  'ausbau.mauer-begonnen': '{zahl} Mauerstücke werden verstärkt.',

  /* Warenketten (Hilfe, Gebäudekarte) */
  'kette.luxus': 'Luxus für dein Volk',
  'kette.werkzeug': 'alle Betriebe'
};
