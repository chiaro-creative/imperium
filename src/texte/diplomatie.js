/* Texte: Diplomatie und Rivale (KONZEPT 14.1, 14.2).
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben.

   Bereiche:
     gunst.      Tafel eines Volks und Geschenk-Fenster (ui/diplomatie.js)
     buendnis.   Knopf und Gründe
     rivale.     Kopfzeile, Tafel, Meldungen des Rivalen
     hinweis.    Decimus am Ort (ui/hinweise.js)
     hilfe.      zwei Themen der Hilfe */

export const TEXTE_DIPLOMATIE = {
  /* ---------- Tafel eines Volks ---------- */
  'gunst.titel': 'Gunst',
  'gunst.balken': 'Gunst {gunst} von {schwelle}',
  'gunst.balken-frieden': 'Gunst {gunst} von {schwelle} · Frieden ab {frieden}',
  'gunst.sinkt': 'Sinkt jeden Morgen um {zahl}.',
  'gunst.knopf': 'Geschenk',
  'gunst.knopf-heute': 'Morgen wieder',
  'haltung.verbuendet': 'verbündet',

  /* ---------- Bündnis ---------- */
  'buendnis.knopf': 'Bündnis anbieten',
  'buendnis.satz': 'Gelingt sicher, sobald ihre Gunst die Schwelle erreicht.',
  'buendnis.verbuendet': 'Ihr seid verbündet. Sie zahlen dir Tribut wie ein besiegtes Volk.',
  'buendnis.grund.feindlich': 'Sie sind dir feindlich. Ab Gunst {frieden} schließen sie Frieden.',
  'buendnis.grund.nachbarn-eins': 'Erst muss noch ein Nachbar dir Tribut zahlen: {namen}.',
  'buendnis.grund.nachbarn': 'Erst müssen {zahl} ihrer Nachbarn dir Tribut zahlen. In Frage kommen: {namen}.',
  'buendnis.grund.gunst': 'Ihre Gunst reicht noch nicht: {gunst} von {schwelle}.',
  'buendnis.grund.untertan': 'Sie gehören zum Reich der {herr}. Besiege erst ihren Herrn.',
  'buendnis.grund.rivale': 'Mit deinem Rivalen gibt es kein Bündnis. Besiege ihn.',
  'buendnis.grund.nicht-erreichbar': 'Du erreichst sie noch nicht.',
  'buendnis.grund.forum-stufe': 'Bündnisse gibt es ab Forum {abForum}.',
  'buendnis.grund.schon-tribut': 'Sie zahlen dir schon Tribut.',
  'buendnis.grund.verbuendet': 'Ihr seid schon verbündet.',
  'buendnis.grund.unbekannt': 'Das geht gerade nicht.',
  'buendnis.geschlossen': 'Bündnis mit den {volkDat}! Sie zahlen dir ab jetzt Tribut.',
  'buendnis.und': ' und ',

  /* ---------- Geschenk-Fenster ---------- */
  'gunst.fenster-titel': 'Geschenk für die {volk}',
  'gunst.ziel-buendnis': 'Für ein Bündnis fehlen noch {zahl} Gunst.',
  'gunst.ziel-frieden': 'Für Frieden fehlen noch {zahl} Gunst.',
  'gunst.ziel-erreicht': 'Die Gunst reicht für ein Bündnis.',
  'gunst.ziel-erreicht-frieden': 'Die Gunst reicht für Frieden.',
  'gunst.einmal': 'Ein Geschenk am Tag, höchstens +{zahl} Gunst. Was sie suchen, zählt doppelt.',
  'gunst.muenzen': 'Münzen',
  'gunst.sucht': 'sie suchen das',
  'gunst.bestand': 'du: {zahl}',
  'gunst.zeile-zu-wenig': 'für 1 Gunst brauchst du {zahl}',
  'gunst.schenken': 'Schenken',
  'gunst.plus': '+{zahl}',
  'gunst.geschenkt': '{menge} {ware} geschenkt: Gunst +{plus}.',
  'gunst.frieden': 'Die {volk} schließen Frieden mit dir.',
  'gunst.grund.schon-heute': 'Heute haben sie schon ein Geschenk bekommen. Morgen wieder.',
  'gunst.grund.gunst-voll': 'Ihre Gunst ist schon voll.',
  'gunst.grund.fehlt-ware': 'So viel hast du nicht.',
  'gunst.grund.zu-wenig': 'Das ist zu wenig. Für einen Punkt brauchst du mindestens {zahl}.',
  'gunst.grund.menge': 'Wähle erst eine Menge.',
  'gunst.grund.nicht-schenkbar': 'Das kannst du nicht verschenken.',
  'gunst.grund.untertan': 'Sie gehören zum Reich der {herr} und nehmen nichts an.',
  'gunst.grund.rivale': 'Dein Rivale nimmt keine Geschenke an.',
  'gunst.grund.nicht-erreichbar': 'Du erreichst sie noch nicht.',
  'gunst.grund.forum-stufe': 'Geschenke gibt es ab Forum {abForum}.',
  'gunst.grund.verbuendet': 'Ihr seid schon verbündet.',
  'gunst.grund.schon-tribut': 'Sie zahlen dir schon Tribut.',
  'gunst.grund.unbekannt': 'Das geht gerade nicht.',

  /* ---------- Rivale ---------- */
  'rivale.kopf': 'Rivale: {name} · {zahl}',
  'rivale.kopf-besiegt': 'Rivale {name} besiegt',
  'rivale.ein-volk': '1 Volk',
  'rivale.kein-volk': 'noch allein',
  'rivale.frist-1': 'Morgen entscheidet es sich – nur ihre Treue zu dir hält sie.',
  'rivale.frist': 'In {tage} Tagen entscheidet es sich – nur ihre Treue zu dir hält sie.',
  'rivale.voelker': '{zahl} Völker',
  'rivale.tafel-titel': 'Dein Rivale',
  'rivale.tafel-name': '{name} {beiname}, an der Spitze der {volk}',
  'rivale.tafel-reich': 'Zum Reich gehören: {namen}.',
  'rivale.tafel-allein': 'Noch gehört nur das eigene Volk zum Reich.',
  'rivale.tafel-plan': 'In {zahl} Tagen will das Reich den nächsten Nachbarn unterwerfen.',
  'rivale.tafel-plan-bald': 'Bald will das Reich den nächsten Nachbarn unterwerfen.',
  'rivale.tafel-voll': 'Das Reich wächst nicht weiter. Es wartet auf dich.',
  'rivale.tafel-sieg': 'Besiegst du die Hauptstadt, kommen alle Untertanen frei.',
  'rivale.tafel-besiegt': 'Du hast die Hauptstadt besiegt. Alle Untertanen sind frei.',
  /* Meldungen: der Anführer spricht (höchstens eine in zwei Tagen) */
  'rivale.sagt.unterwirft-1': '{anfuehrer}: „Die {volk} gehören jetzt mir. Das ist erst der Anfang.“',
  'rivale.sagt.unterwirft-3': '{anfuehrer}: „Schon {zahl} Völker beugen sich mir. Wie viele hast du?“',
  'rivale.sagt.unterwirft-5': '{anfuehrer}: „Die {volk} sind gefallen. Bald gehört mir das ganze Meer.“',
  'rivale.sagt.unterwirft': '{anfuehrer} unterwirft die {volk}.',
  'rivale.sagt.droht': '{anfuehrer}: „Deine {volk} sollten mir Tribut zahlen, nicht dir.“',
  'rivale.sagt.nimmt': '{anfuehrer} hat dir die {volk} genommen.',
  'rivale.sagt.besiegt': '{anfuehrer} ist besiegt! {zahl} Völker sind frei und sehen dich wohlwollend.',
  'rivale.sagt.besiegt-allein': '{anfuehrer} ist besiegt!',

  /* ---------- Hinweise am Ort (ui/hinweise.js) ---------- */
  'hinweis.gunst-1': 'Völker mögen Geschenke. Unter „Geschenk“ gibst du Münzen oder Waren, was sie suchen, zählt doppelt.',
  'hinweis.gunst-2': 'Zahlen dir zwei ihrer Nachbarn Tribut und reicht ihre Gunst, schließen sie ein Bündnis. Dann zahlen sie Tribut ohne Kampf.',
  'hinweis.rivale-1': 'Statthalter, oben steht dein Rivale: {name}. Ein Volk nach dem anderen fällt an dieses Reich.',
  'hinweis.rivale-2': 'Später greift es auch nach deinen Tributpflichtigen. Fällt die Hauptstadt, sind alle Völker darin frei.',

  /* ---------- Hilfe ---------- */
  'hilfe.diplomatie-titel': 'Geschenke und Bündnisse',
  'hilfe.diplomatie': 'Jedes Volk hat eine Gunst von 0 bis 100. Geschenke heben sie: Münzen oder Waren nach ihrem Wert, was das Volk sucht, zählt doppelt. Ein Geschenk am Tag, jeden Morgen sinkt die Gunst um {verfall}. Zahlen dir {nachbarn} seiner Nachbarn Tribut (dein Dorf zählt mit) und erreicht die Gunst die Schwelle, gelingt ein Bündnis sicher. Verbündete zahlen Tribut wie Besiegte und zählen zu den 20. Feindliche Völker schließen ab Gunst {frieden} Frieden.',
  'hilfe.rivale-titel': 'Dein Rivale',
  'hilfe.rivale': 'Ein großes, fernes Volk will dasselbe wie du. Ab dem zweiten Jahr unterwirft es alle {abstand} Tage einen Nachbarn, zuerst die schwächsten, und wird dabei stärker. Später greift es nach deinen Tributpflichtigen an seiner Grenze. Oben auf der Karte siehst du, wie groß sein Reich ist. Besiegst du seine Hauptstadt, sind alle seine Völker frei und mögen dich.'
};
