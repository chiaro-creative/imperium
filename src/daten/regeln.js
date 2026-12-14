/* Allgemeine Regeln des Dorfbaus (Balance). Alle Dauern in Takten (10 Takte = 1 Sekunde, 2400 = 1 Spieltag). */

export const REGELN = {
  abrissRueckgabe: 0.5,      // Anteil der Baukosten (samt Ausbau), den ein Abriss zurückgibt – je Ware aufgerundet
  abbruchRueckgabe: 1,       // wird eine Baustelle abgebrochen (Gebäude noch im Bau), kommt alles zurück
  umzugTakte: 1200,          // Versetzen dauert einen halben Tag …
  umzugMauerTakte: 2400,     // … Mauern, Tore, Türme, Gräben einen ganzen Tag je Stück (Festung nicht über Nacht umbauen)
  umzugDekoTakte: 0,         // Deko sofort
  wegKosten: { stein: 1 },   // je Kachel Straße
  wegBonus: 0.25,            // Betriebe mit Straße an einer Seite arbeiten so viel schneller
  wegTempo: 1.6,             // Figuren laufen auf Straßen so viel schneller
  unzufriedenAb: 30,         // Zufriedenheit darunter: Betriebe arbeiten langsamer …
  unzufriedenTempo: 0.75,    // … nämlich mit diesem Anteil
  tempoStufen: [1, 2]        // wählbare Spielgeschwindigkeiten
};
