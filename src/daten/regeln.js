/* Allgemeine Regeln des Dorfbaus (Balance). Alle Dauern in Takten (10 Takte = 1 Sekunde, 2400 = 1 Spieltag). */

export const REGELN = {
  abrissRueckgabe: 0.5,      // Anteil der Baukosten (samt Ausbau), den ein Abriss zurückgibt – je Ware aufgerundet
  abbruchRueckgabe: 1,       // wird eine Baustelle abgebrochen (Gebäude noch im Bau), kommt alles zurück
  /* Versetzen geht seit 14.12.2026 sofort und kostenlos (Wunsch nach dem ersten Spieltest: wie bei Supercell).
     Vorher: 1200 / 2400 / 0 Takte. Der Mechanismus „Umzugszeit“ bleibt im Code (dorf/bauen.js) und in den Tests.
     Vor einem angekündigten Überfall darf man also noch umstellen – das ist gewollt: Vorbereitung gehört zum Spiel. */
  umzugTakte: 0,
  umzugMauerTakte: 0,
  umzugDekoTakte: 0,
  wegKosten: { stein: 1 },   // je Kachel Straße
  wegBonus: 0.25,            // Betriebe mit Straße an einer Seite arbeiten so viel schneller
  wegTempo: 1.6,             // Figuren laufen auf Straßen so viel schneller
  unzufriedenAb: 30,         // Zufriedenheit darunter: Betriebe arbeiten langsamer …
  unzufriedenTempo: 0.75,    // … nämlich mit diesem Anteil
  staerkeBonus: 0.25,        // Arbeiter mit passender Stärke (daten/staerken.js): Betrieb so viel schneller, anteilig je Arbeitsplatz
  tempoStufen: [1, 2]        // wählbare Spielgeschwindigkeiten
};
