/* Texte: Angriffsplaner auf der Weltkarte.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_PLANER = {
  /* ---------- Tafel des Volks (ui/weltschirm.js) ---------- */
  'planer.knopf': 'Angriff planen',
  'planer.angreifen': 'Angreifen',

  /* ---------- Späher (Tafel und Planer) ---------- */
  'planer.spaeher.knopf': 'Späher schicken',
  'planer.spaeher.preis': '{brot} Brot · {dauer} fort',
  'planer.spaeher.wozu': 'Danach siehst du {tage} lang die ganze Stadt und die genaue Stärke.',
  'planer.spaeher.unterwegs': 'Späher unterwegs – zurück in {zeit}',
  'planer.spaeher.erkundet': 'Erkundet für noch {tage}',
  'planer.spaeher.keine-einwohner': 'Gerade ist niemand frei, der gehen kann.',
  'planer.spaeher.erkundet-kurz': 'Erkundet, noch {zeit}',

  /* ---------- Planer: Kopf und Lagebild ---------- */
  'planer.titel': 'Angriff auf die {volk}',
  'planer.seite.unbekannt': '?',
  'planer.seite.schwach': 'schwach',
  'planer.seite.bewacht': 'bewacht',
  'planer.seite.normal': 'normal',
  'planer.seite.stark': 'stark',
  'planer.weg.satz': 'Am Weg: {liste}',
  'planer.weg.graben': 'Graben',
  'planer.weg.tor': 'Tor',
  'planer.weg.mauer': 'Mauer',
  'planer.weg.turm': '1 Turm',
  'planer.weg.tuerme': '{zahl} Türme',
  'planer.weg.kein-turm': 'kein Turm',
  'planer.stadt.knopf': 'Stadt ansehen',
  'planer.stadt.titel': 'Die Stadt der {volk}',
  'planer.stadt.hilfe': 'Genau diese Stadt greifst du an.',
  'planer.stadt.seite': '{seite}: {wort}',
  'planer.weg.unbekannt': 'Nur der Umriss ist bekannt.',
  'planer.tippe.vorhut': 'Vorhut: kämpft zuerst, fängt den Stoß ab. Tippe eine Seite.',
  'planer.tippe.haupt': 'Hauptheer: dein Hauptangriff. Tippe eine Seite.',
  'planer.tippe.reserve': 'Reserve: wartet, bis du sie rufst, sonst kommt sie später. Tippe eine Seite.',

  /* ---------- Planer: Gruppen und Truppen ---------- */
  'planer.gruppe.zahl': '{zahl} · {seite}',
  'planer.gruppe.leer': 'leer · {seite}',
  'planer.frei': '{zahl} frei',
  'planer.im-hauptheer': '{zahl} im Hauptheer',
  'planer.alle': 'alle',
  'planer.keine': 'keine',
  'planer.mehr': 'mehr ▾',
  'planer.keine-soldaten': 'Du hast keine Soldaten. Bilde in der Kaserne welche aus.',
  'planer.form.linie': 'Linie: ausgewogen, ohne Schwäche.',
  'planer.form.keil': 'Keil: bricht durch Tore und Mauern.',
  'planer.form.schildkroete': 'Schildkröte: schützt vor Pfeilen.',
  'planer.form.zange': 'Zange: packt von zwei Seiten, ab 10 Soldaten.',
  'planer.form.aufgeloest': 'Aufgelöst: weicht Elefanten und Wagen aus.',

  /* ---------- Planer: Vorhersage und Gründe ---------- */
  'planer.du': 'Du',
  'planer.gegner': 'Gegner',
  'planer.proviant': '{zahl} Brot Proviant · {weg}',
  'planer.grund.aufgerieben': '{gruppe} zu klein – wird aufgerieben',
  'planer.grund.proviant': 'Zu wenig Brot – die Armee kämpft schwächer',
  'planer.grund.stark': 'Starke Seite: Gegner +{zahl} %',
  'planer.grund.schwach': 'Schwache Seite: Gegner −{zahl} %',
  'planer.grund.schwach-frei': 'Die Seite {seite} ist schwach: Gegner −{zahl} %',
  'planer.grund.unbekannt': 'Seiten unbekannt – schick einen Späher',
  'planer.grund.unbekannt-bald': 'Der Späher bringt bald die Seiten',
  'planer.grund.zwei-fronten': 'Zwei Fronten: +{zahl} %',
  'planer.lage.verteilt': 'Wachen überall gleich: Alles auf eine Seite',
  'planer.lage.bewacht': 'Die schwache Seite ist voller Wachen: Greif an zwei anderen Seiten an',
  'planer.lage.bewacht-klein': 'Die schwache Seite ist voller Wachen: Nimm eine andere',
  'planer.lage.bewacht-gut': 'Zwei Fronten, die Wachen stehen falsch: +{zahl} %',
  'planer.lage.leibwache': 'Viele Leibwachen: Stell die Reserve an eine andere Seite',
  'planer.lage.leibwache-gut': 'Reserve von einer anderen Seite: +{zahl} %',
  'planer.grund.zwei-fronten-frei': 'Vorhut an eine andere Seite: +{zahl} %',
  'planer.grund.gleiche-seite': 'Gleiche Seite: Die Vorhut fängt den ersten Stoß ab',
  'planer.grund.rammbock': 'Rammbock hebt die Mauer auf',
  'planer.grund.rammbock-teil': 'Rammbock hebt die Mauer zum Teil auf',
  'planer.grund.mauer': 'Mauern: Keil oder Rammbock hilft',
  'planer.grund.form-gut': '{formation} passt gegen die {volk}',
  'planer.grund.form-schlecht': '{formation} passt schlecht gegen die {volk}',
  'planer.grund.zange-klein': 'Zange braucht 10 Soldaten',

  /* ---------- Planer: unten ---------- */
  'planer.vorschlag': 'Vorschlag',
  'planer.vorschlag-gesetzt': 'Vorschlag gesetzt. Ändere ihn, wie du willst.',
  'planer.los': 'Losmarschieren'
};
