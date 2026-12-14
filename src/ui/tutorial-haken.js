/* Haken für das Tutorial (src/ui/tutorial.js): Solange es läuft, darf es einzelne Handlungen der Bedienung
   verbieten („erst das Sägewerk“) und erfährt, was der Spieler getan hat. Ohne Tutorial ist alles erlaubt.
   Eigene kleine Datei, damit Bedienung und Tutorial sich nicht gegenseitig einbinden müssen. */

export const tutorialHaken = {
  erlaubt: null,   // (aktion, wert) → false verbietet; alles andere erlaubt
  melde: null,     // (ereignis, daten) → das Tutorial erfährt von Handlungen der Bedienung
  welt: null       // () → { offen, gewaehlt, modus, rechteck(id), zeige(id), schliesse() } – füllt die Weltkarte (weltschirm.js)
};

/** Darf der Spieler das gerade? aktion: 'bau-typ' (wert = Gebäudetyp), 'bau-ort' (wert = { typ, x, y }),
    'menue' (wert = Name des Fensters), 'auswahl' (wert = Gebäude), 'welt' (Weltkarte öffnen),
    'welt-volk' (wert = Volk-ID oder null: auf der Karte antippen) */
export function tutorialErlaubt(aktion, wert) {
  if (!tutorialHaken.erlaubt) return true;
  try { return tutorialHaken.erlaubt(aktion, wert) !== false; } catch (f) { console.error(f); return true; }
}

/** Sagt dem Tutorial, was geschehen ist (z. B. 'geist-bewegt'). */
export function tutorialMelde(ereignis, daten) {
  if (!tutorialHaken.melde) return;
  try { tutorialHaken.melde(ereignis, daten); } catch (f) { console.error(f); }
}
