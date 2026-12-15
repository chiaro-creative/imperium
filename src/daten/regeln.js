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
  /* Straßenpflicht (Runde 2 nach Fabrices Spieltest, 15.12.2026): Ein Betrieb arbeitet nur, wenn eine Straße von ihm
     bis zu einem Lager oder zum Forum führt (dorf/bauen.js: hatLagerAnschluss). Felder brauchen keine.
     Dafür kosten Straßen nichts mehr – sonst könnte man sich festfahren (kein Stein, Steinbruch ohne Straße) –
     und der frühere Tempo-Bonus für Straßen entfällt. */
  wegPflicht: true,
  wegKosten: {},             // je Kachel Straße: nichts
  wegBonus: 0,               // früher 0,25: Betriebe an einer Straße arbeiteten schneller
  wegTempo: 1.6,             // Figuren laufen auf Straßen so viel schneller
  unzufriedenAb: 30,         // Zufriedenheit darunter: Betriebe arbeiten langsamer …
  unzufriedenTempo: 0.75,    // … nämlich mit diesem Anteil
  staerkeBonus: 0.25,        // Arbeiter mit passender Stärke (daten/staerken.js): Betrieb so viel schneller, anteilig je Arbeitsplatz
  /* Werkzeug (KONZEPT 13.2): Jeder Betrieb mit Rezept nimmt sich 1 Werkzeug aus dem Lager, sobald er einen Durchgang
     beginnt und keins mehr hat. Es hält werkzeugTakte Arbeitstakte (2 Spieltage, gezählt nur, solange er arbeitet),
     so lange ist er werkzeugBonus schneller. Ein Schmied auf Werkzeug (7 je Tag) versorgt also 14 Betriebe. */
  werkzeugTakte: 4800,
  werkzeugBonus: 0.25,
  tempoStufen: [1, 2]        // wählbare Spielgeschwindigkeiten
};
