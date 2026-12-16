/* Texte: Kampfbild mit Gruppen und Seiten, Überfall auf das eigene Dorf.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_KAMPFBILD = {
  /* ---------- Startkarte ---------- */
  'kampfbild.gruppe-zeile': '{gruppe}: {seite}, {formation} · {truppen}',
  'kampfbild.leute': '{zahl} Mann',
  'kampfbild.leute-1': '1 Mann',
  'kampfbild.einheiten-leute': '{einheiten} ({leute})',
  'kampfbild.hilfe-kurz': 'Fällt der Sitz des Anführers, hast du gewonnen. Helfer nachschicken: Die Reserve stürmt sofort los. Wartet sie, ist sie ausgeruhter und kommt nach Runde 2 von selbst. Rückzug: verloren, aber die meisten kommen heim. Jeden Befehl gibt es nur einmal.',
  'kampfbild.hilfe-ziehen': 'Zieh das Bild mit dem Finger, um die andere Front zu sehen.',

  /* ---------- Marken der Gruppen ---------- */
  'kampfbild.marke-wartet': 'wartet',
  'kampfbild.marke-stuermt': 'stürmt',
  'kampfbild.marke-aufgerieben': 'aufgerieben',
  'kampfbild.marke-prozent': '{zahl} %',
  'kampfbild.vorbei': 'Kampf vorbei',               // Kopf nach dem Ende (statt „Runde x von y“)

  /* ---------- Sprung-Knöpfe ---------- */
  'kampfbild.zur-vorhut': 'Vorhut',
  'kampfbild.zum-haupt': 'Hauptheer',
  'kampfbild.ganz': 'Übersicht',                   // die ganze Stadt im Bild; noch einmal: wieder nah

  /* ---------- Ereignisse an der anderen Front ---------- */
  'kampfbild.ort.n': 'Im Norden',
  'kampfbild.ort.o': 'Im Osten',
  'kampfbild.ort.s': 'Im Süden',
  'kampfbild.ort.w': 'Im Westen',
  'kampfbild.anderswo': '{ort}: {satz}',

  /* ---------- Was auf dem Feld geschieht (KONZEPT 15.3): stadt = du greifst an, dorf = du wirst überfallen ---------- */
  'kampfsatz.stadt.tor-bricht': 'Das Tor ist offen.',
  'kampfsatz.stadt.mauer-bricht': 'Ein Stück Mauer fällt.',
  'kampfsatz.stadt.turm-faellt': 'Ein Turm schießt nicht mehr.',
  'kampfsatz.stadt.haus-brennt': '{haus} steht im Weg und brennt.',
  'kampfsatz.stadt.vorhut-aufgerieben': 'Die Vorhut ist aufgerieben.',
  'kampfsatz.stadt.ausfall': 'Die Leibwache stürmt heraus.',
  'kampfsatz.stadt.ausfall-reserve': 'Die Leibwache stürmt heraus. Jetzt ist der Sitz fast leer.',
  'kampfsatz.stadt.sitz-faellt': 'Der Sitz des Anführers fällt. Die Stadt gibt auf.',
  'kampfsatz.dorf.tor-bricht': 'Das Tor gibt nach.',
  'kampfsatz.dorf.mauer-bricht': 'Sie brechen durch die Mauer.',
  'kampfsatz.dorf.turm-faellt': 'Ein Turm ist getroffen und schießt nicht mehr.',
  'kampfsatz.dorf.falle': 'Eine Falle schnappt zu.',
  'kampfsatz.dorf.haus-brennt': '{haus} brennt.',
  'kampfsatz.gebaeude': 'Ein Gebäude',
  'kampfsatz.naehe.ziel': 'Noch {zahl} Felder zum Sitz', 'kampfsatz.naehe.ziel-1': 'Noch 1 Feld zum Sitz', 'kampfsatz.naehe.ziel-da': 'Am Sitz des Anführers',
  'kampfsatz.naehe.forum': 'Noch {zahl} Felder bis zum Forum', 'kampfsatz.naehe.forum-1': 'Noch 1 Feld bis zum Forum', 'kampfsatz.naehe.forum-da': 'Sie sind am Forum',

  /* ---------- Ergebnis ---------- */
  'kampfbild.je-gruppe': 'Gefallen je Gruppe: {liste}',
  'kampfbild.gruppe-tote': '{gruppe} {zahl}',

  /* ---------- Überfall auf das eigene Dorf (KONZEPT 13.6) ---------- */
  'ueberfall.dorf': 'Dorf',
  'ueberfall.titel': 'Die {volk} greifen an',
  'ueberfall.von.n': 'von Norden', 'ueberfall.von.o': 'von Osten', 'ueberfall.von.s': 'von Süden', 'ueberfall.von.w': 'von Westen',
  'ueberfall.eingang.tor': 'Sie kommen {von} und stürmen auf das Tor zu.',
  'ueberfall.eingang.mauer': 'Sie kommen {von}. Ihr leichtester Weg führt gegen die Mauer.',
  'ueberfall.eingang.luecke': 'Sie kommen {von}. Dein Ring hat dort eine Lücke – da wollen sie hinein.',
  'ueberfall.eingang.offen': 'Sie kommen {von}. Dort steht keine Mauer.',
  'ueberfall.mit': 'Mit ihnen: {liste}.',
  'ueberfall.besondere.reiter': 'Reiter', 'ueberfall.besondere.streitwagen': 'Streitwagen', 'ueberfall.besondere.elefant': 'Elefanten',
  'ueberfall.dein-dorf': 'Dein Dorf: {soldaten}{tuerme}.',
  'ueberfall.keine-soldaten': 'keine Soldaten, nur die Leute aus dem Dorf',
  'ueberfall.tuerme': ' · {zahl} Türme',
  'ueberfall.tuerme-1': ' · 1 Turm',
  'ueberfall.ballisten-1': ' · 1 Balliste',
  'ueberfall.ballisten': ' · {zahl} Ballisten',
  'ueberfall.hilfe': 'Verloren ist erst, wenn das Forum fällt oder niemand mehr kämpft. Alle an die Mauer: Jeder im Dorf kämpft mit. Danach ruht einen halben Tag die Arbeit, und verlierst du trotzdem, können Leute fallen. In die Häuser: Du gibst auf. Niemand stirbt mehr, aber sie plündern. Jeden Befehl gibt es nur einmal.',
  'ueberfall.los': 'Verteidigen',
  'ueberfall.knopf-mauer': 'Alle an die Mauer',
  'ueberfall.knopf-mauer-weg': 'Alle kämpfen',
  'ueberfall.mauer-leute': '{zahl} Einwohner',
  'ueberfall.mauer-leute-1': '1 Einwohner',
  'ueberfall.mauer-keine': 'Niemand da',
  'ueberfall.mauer-los': 'Alle an die Mauer! {zahl} Leute rennen zum Tor.',
  'ueberfall.mauer-zu-spaet': 'Zu spät: Der Kampf ist schon entschieden.',
  'ueberfall.knopf-haeuser': 'In die Häuser',
  'ueberfall.knopf-haeuser-sicher': 'Wirklich aufgeben?',
  'ueberfall.ende.gehalten': 'Die Angreifer fliehen. Das Dorf ist gehalten.',
  'ueberfall.ende.gepluendert': 'Niemand wehrt sich mehr. Sie plündern.',
  'ueberfall.ende.forum': 'Das Forum ist gefallen. Sie plündern.',
  'ueberfall.ende.haeuser': 'Alle laufen in die Häuser. Sie plündern.',
  'ueberfall.gehalten': 'Gehalten',
  'ueberfall.gepluendert': 'Geplündert',
  'ueberfall.gehalten-satz': 'Die {volk} ziehen geschlagen ab.',
  'ueberfall.gepluendert-satz': 'Die {volk} haben gesiegt, geplündert und Feuer gelegt.',
  'ueberfall.haeuser-satz': 'Du hast aufgegeben. Die {volk} plündern und legen Feuer.',
  'ueberfall.gefallen': 'Gefallen: {text}.',
  'ueberfall.niemand-gefallen': 'Von deinen Soldaten ist niemand gefallen.',
  'ueberfall.einwohner-gefallen': 'Von den Leuten an der Mauer sind gefallen: {namen}.',
  'ueberfall.beschaedigt': 'Beschädigt: {liste}. Sie stehen einen Tag still.',
  'ueberfall.beschaedigt-1': 'Beschädigt: {liste}. Es steht einen Tag still.',
  'ueberfall.kosten-mauer': 'Alle an die Mauer: {zahl} Einwohner haben mitgekämpft. Dafür ruht jetzt einen halben Tag die Arbeit.',
  'ueberfall.kosten-haeuser': 'In die Häuser: Niemand ist mehr gestorben, aber du hast verloren.',
  'ueberfall.heim': 'Zurück ins Dorf',
  'ueberfall.weitere': ' und {zahl} weitere Waren',
  'ueberfall.weitere-1': ' und 1 weitere Ware',

  /* Gründe und Ereignisse, die von vorhandenen Stellen über ihren Vorsatz gelesen werden */
  'ereignis.ausfall': 'Die Leibwache stürmt heraus.',
  'ereignis.miliz-kommt': 'Die Leute aus dem Dorf kommen an die Mauer.',
  'betrieb.arbeit-ruht': 'Arbeit ruht nach dem Überfall',
  'rat.arbeit-ruht': 'Alle waren an der Mauer. Die Arbeit ruht noch eine Weile.',
  'grund.arbeit-ruht': 'Die Arbeit ruht nach dem Überfall.'
};
