/* Texte: Handel, Seewege, Spielende.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben. */

export const TEXTE_HANDEL = {
  /* Seewege auf der Tafel eines Volks */
  'see.weg-see': 'über See, {tage}',
  'see.weg-land': '{tage} Marsch',
  'see.tag': '1 Tag',
  'see.tage': '{zahl} Tage',
  'see.kein-weg': 'Noch kein Weg dorthin. Unterwirf erst ein Volk, das an sie grenzt.',
  'see.braucht-hafen': 'Nur über See erreichbar – dafür brauchst du einen Hafen.',

  /* Handel */
  'handel.knopf': 'Handeln',
  'handel.titel': 'Handel mit den {volk}',            // volk im Dativ (ui/handel.js dativ)
  'handel.kaufen': 'Kaufen',
  'handel.verkaufen': 'Verkaufen',
  'handel.liste-kaufen': 'Das bieten sie an',
  'handel.liste-verkaufen': 'Das suchen sie',
  'handel.je': 'je {preis}',
  'handel.rest': 'heute {zahl}',
  'handel.bestand': 'du: {zahl}',
  'handel.muenzen': 'Deine Münzen: {zahl}',
  'handel.tribut': 'Sie zahlen dir Tribut: 20 % bessere Preise.',
  'handel.tag': 'Jeden Morgen haben sie wieder neue Waren.',
  'handel.gekauft': '{menge} {ware} gekauft für {muenzen}.',
  'handel.verkauft': '{menge} {ware} verkauft für {muenzen}.',
  'handel.grund.kein-markt': 'Zum Handeln brauchst du einen fertigen Marktplatz.',
  'handel.grund.feindlich': 'Sie sind dir feindlich gesinnt und handeln nicht mit dir.',
  'handel.grund.braucht-hafen': 'Sie sind nur über See erreichbar – dafür brauchst du einen Hafen.',
  'handel.grund.nicht-erreichbar': 'Sie sind zu weit weg. Erst wenn dein Gebiet an sie grenzt, kannst du handeln.',
  'handel.grund.tagesmenge-kaufen': 'Heute haben sie nur noch {rest} davon.',
  'handel.grund.tagesmenge-verkaufen': 'Heute nehmen sie nur noch {rest} davon.',
  'handel.grund.zu-teuer': 'Dir fehlen {zahl} Münzen.',
  'handel.grund.lager-voll': 'Dein Lager hat dafür keinen Platz mehr.',
  'handel.grund.fehlt-ware': 'Davon hast du nur {bestand}.',
  'handel.grund.zu-wenig': 'Dafür bekommst du noch keine ganze Münze.',
  'handel.grund.menge': 'Wähle zuerst eine Menge.',
  'handel.grund.nicht-im-angebot': 'Diese Ware handeln sie nicht.',
  'handel.grund.unbekannt': 'Das geht so nicht.',

  /* KI-Reiche greifen nach deinen Tributpflichtigen */
  'meldung.tribut-bedroht': 'Die {von} wollen die {volk} erobern – in {tage} Tagen. Nur ihre Treue zu dir hält sie.',
  'meldung.tribut-gehalten': 'Die {volk} bleiben dir treu und wehren die {von} ab.',
  'meldung.tribut-verloren': 'Die {herr} haben die {volk} erobert. Sie zahlen dir keinen Tribut mehr.',

  /* Ziele auf der Weltkarte */
  'ziel.tribut': '{zahl} von {von} Völkern zahlen Tribut',
  'ziel.bogen-steht': 'Triumphbogen steht',
  'ziel.bogen-fehlt': 'Triumphbogen steht noch nicht',

  /* Spielende */
  'sieg.titel': 'Die Welt ist geeint',
  'sieg.satz': 'Alle 20 Völker zahlen dir Tribut. Rom feiert seinen Triumph.',
  'sieg.tage': 'Spieltage',
  'sieg.tag': 'Spieltag',
  'sieg.kaempfe': 'Kämpfe',
  'sieg.kampf': 'Kampf',
  'sieg.einwohner': 'Einwohner',
  'sieg.forum': 'Forum-Stufe',
  'sieg.bogen': 'Triumphbogen',
  'sieg.bogen-ja': 'steht',
  'sieg.bogen-nein': 'fehlt noch',
  'sieg.weiter': 'Weiterspielen',
  'sieg.hinweis': 'Das Spiel geht weiter: Halte deine Völker treu.',

  /* Der Triumphbogen steht (dasselbe Bild, ui/spielende.js) */
  'bogen.titel': 'Dein Triumphbogen steht',
  'bogen.satz': 'Aus dem kleinen Dorf ist eine römische Stadt geworden. Das große Ziel im Dorf ist geschafft.',
  'bogen.hinweis': 'Ein Ziel bleibt: {zahl} von {von} Völkern zahlen dir Tribut. Gewinne auch die übrigen.'
};
