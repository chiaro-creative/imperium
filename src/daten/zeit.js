/* Zeit-Zahlen (Balance). Siehe KONZEPT.md Abschnitt 3. */

export const ZEIT = {
  tagSekunden: 240,        // ein Spieltag in echten Sekunden Spielzeit
  nachtAb: 0.75,           // Anteil des Tages, ab dem Abend/Nacht ist (0 = Sonnenaufgang)
  tageProJahreszeit: 6,
  nachtTempoProduktion: 0.5, // Produktion läuft nachts mit halber Kraft
  startUhr: 0.02           // Tageszeit beim Spielstart (kurz nach Sonnenaufgang)
};
