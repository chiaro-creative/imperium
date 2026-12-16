/* Zustand der Bedienung. Wird NICHT gespeichert. Ändern nur über setzeUi(), dann erfahren es alle
   über das Ereignis 'ui-geaendert'. */

import { bus } from '../kern/bus.js';

export const ui = {
  modus: 'normal',    // 'normal' | 'bauen' | 'weg' | 'abriss' | 'versetzen'
  bauTyp: null,       // Gebäudetyp, der gerade gesetzt wird (modus 'bauen')
  versetzeId: null,   // Gebäude-ID, die gerade versetzt wird (modus 'versetzen')
  vorschau: null,     // { teile: [{ typ, x, y, ok, b, t }] } – was die Welt als Geist zeigt (typ null = nur Kacheln einfärben)
  auswahl: null,      // gewähltes Gebäude (ID): unten erscheinen Name und Knöpfe
  info: false,        // true = zum gewählten Gebäude ist das Blatt „Info“ offen
  zielfeld: null,     // { x, y, b, t } Kacheln, die das Tutorial markiert (render-dorf.js zeichnet den Rahmen)
  menue: null,        // offenes Menü: 'bau' | 'lager' | 'auftraege' | 'kaserne' | 'menue' | 'bericht' | … | null
  bericht: null,      // ID des Berichts, den das Fenster 'bericht' zeigt (weltschirm.js)
  leuteFuer: null,    // Fenster „Leute“ (menue 'leute') für diesen Betrieb öffnen (Gebäude-ID); null = alle Leute
  uebersicht: null,   // Reiter, mit dem die Übersicht (menue 'wirtschaft') aufgeht: 'gebaeude' | 'waren' | 'engpass'; null = der letzte
  tempo: 1,           // Spielgeschwindigkeit
  pause: false
};

/** Ändert Felder der Bedienung und meldet 'ui-geaendert'. Beispiel: setzeUi({ modus: 'bauen', bauTyp: 'haus' }) */
export function setzeUi(aenderung) {
  Object.assign(ui, aenderung);
  bus.melde('ui-geaendert', ui);
}

/** Zurück in den Normalzustand (kein Baumodus, keine Vorschau). Auswahl und Menü bleiben, wenn nicht angegeben. */
export function beendeModus(mehr = {}) {
  setzeUi({ modus: 'normal', bauTyp: null, versetzeId: null, vorschau: null, ...mehr });
}
