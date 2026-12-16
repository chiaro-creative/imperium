/* Texte der kleinen Ereignisse im Dorf (KONZEPT 14.4). Wird in src/texte.js eingemischt.
   Je Ereignis: ereignis.<schluessel>.titel, .text (ein, zwei Sätze), .wahl<nr> (was man tut, kurz).
   Preis und Nutzen auf den Knöpfen entstehen aus den Daten (ui/ereignis.js preisNutzen). */

export const TEXTE_EREIGNISSE = {
  'ereignis.haendler.titel': 'Ein fremder Händler',
  'ereignis.haendler.text': 'Ein Händler aus dem Süden zieht durch. Er hat Baustoffe übrig und will Münzen.',
  'ereignis.haendler.wahl0': 'Bretter kaufen',
  'ereignis.haendler.wahl1': 'Quader kaufen',
  'ereignis.haendler.wahl2': 'Ziegel kaufen',

  'ereignis.wanderarbeiter.titel': 'Wanderarbeiter',
  'ereignis.wanderarbeiter.text': 'Zwei Wanderarbeiter suchen Arbeit für Essen. Sie packen am Bau mit an – oder einer bleibt ganz.',
  'ereignis.wanderarbeiter.wahl0': 'Am Bau helfen lassen',
  'ereignis.wanderarbeiter.wahl1': 'Einen aufnehmen',
  'ereignis.wanderarbeiter.wahl2': 'Für Weizen helfen lassen',

  'ereignis.fund.titel': 'Fund am Waldrand',
  'ereignis.fund.text': 'Am Waldrand liegt eine alte Kiste unter einer Wurzel. Daneben liegen gefällte Stämme.',
  'ereignis.fund.wahl0': 'Die Stämme holen',
  'ereignis.fund.wahl1': 'Die Kiste schleppen lassen',

  'ereignis.schatz.titel': 'Alte Münzen im Wald',
  'ereignis.schatz.text': 'Beim Graben ist ein Mann auf alte Münzen gestoßen. Die Träger wollen Brot – oder du nimmst die Steine aus der Grube.',
  'ereignis.schatz.wahl0': 'Münzen ausgraben',
  'ereignis.schatz.wahl1': 'Steine mitnehmen',

  'ereignis.fest.titel': 'Die Leute wollen feiern',
  'ereignis.fest.text': 'An der Taverne wollen sie ein Fest feiern. Gibst du etwas dazu?',
  'ereignis.fest.wahl0': 'Brot spendieren',
  'ereignis.fest.wahl1': 'Wein ausschenken',
  'ereignis.fest.wahl2': 'Weizenbrei ausgeben',

  'ereignis.tier.titel': 'Ein Esel ist zugelaufen',
  'ereignis.tier.text': 'Am Feld steht ein fremder Esel. Er frisst Weizen, kann aber gut tragen.',
  'ereignis.tier.wahl0': 'Steine zum Bau tragen',
  'ereignis.tier.wahl1': 'Dem Besitzer zurückbringen',
  'ereignis.tier.wahl2': 'Stämme ziehen lassen',

  'ereignis.baecker.titel': 'Der Bäcker bittet',
  'ereignis.baecker.text': 'Der Bäcker hat zu wenig für den Ofen. Hilfst du ihm, backt er für alle.',
  'ereignis.baecker.wahl0': 'Holz für den Ofen',
  'ereignis.baecker.wahl1': 'Weizen für den Teig',

  'ereignis.nachbarin.titel': 'Ein undichtes Dach',
  'ereignis.nachbarin.text': 'Eine alte Frau bittet um Hilfe: Ihr Dach ist undicht. Das ganze Viertel würde sich freuen.',
  'ereignis.nachbarin.wahl0': 'Mit Brettern flicken',
  'ereignis.nachbarin.wahl1': 'Mit Stein ausbessern',

  'ereignis.familie.titel': 'Eine Familie sucht ein Dach',
  'ereignis.familie.text': 'Eine Familie zieht durchs Land. Bei dir ist ein Wohnplatz frei.',
  'ereignis.familie.wahl0': 'Aufnehmen',
  'ereignis.familie.wahl1': 'Eine Nacht bleiben lassen',

  'ereignis.baumeister.titel': 'Ein Baumeister',
  'ereignis.baumeister.text': 'Ein Baumeister sieht deine Baustelle. Für etwas Lohn zeigt er deinen Leuten ein paar Kniffe.',
  'ereignis.baumeister.wahl0': 'Mit Münzen bezahlen',
  'ereignis.baumeister.wahl1': 'Mit Brettern bezahlen',

  'ereignis.fischer.titel': 'Ein Fischer am Hafen',
  'ereignis.fischer.text': 'Ein Fischer hat zu viel gefangen und gibt es billig ab.',
  'ereignis.fischer.wahl0': 'Gegen Brot tauschen',
  'ereignis.fischer.wahl1': 'Mit Münzen kaufen',

  'ereignis.winzer.titel': 'Ein Winzer rastet',
  'ereignis.winzer.text': 'Ein Winzer aus dem Süden rastet an der Taverne. Er hat noch ein paar Amphoren.',
  'ereignis.winzer.wahl0': 'Gegen Brot tauschen',
  'ereignis.winzer.wahl1': 'Mit Münzen kaufen',

  'ereignis.toepfer.titel': 'Ein Töpfer',
  'ereignis.toepfer.text': 'Ein Töpfer braucht für eine Nacht einen Ofen. Dafür brennt er dir Ziegel.',
  'ereignis.toepfer.wahl0': 'Deinen Ton brennen',
  'ereignis.toepfer.wahl1': 'Mit deinem Holz heizen',

  'ereignis.schmied.titel': 'Ein wandernder Schmied',
  'ereignis.schmied.text': 'Ein Schmied auf Wanderschaft bietet an, dein Eisen zu verarbeiten.',
  'ereignis.schmied.wahl0': 'Werkzeug schmieden',
  'ereignis.schmied.wahl1': 'Waffen schmieden',

  'ereignis.steinmetz.titel': 'Ein Geselle sucht Arbeit',
  'ereignis.steinmetz.text': 'Ein Steinmetz-Geselle auf Wanderschaft sucht für ein paar Stunden Arbeit.',
  'ereignis.steinmetz.wahl0': 'Quader hauen lassen',
  'ereignis.steinmetz.wahl1': 'Am Bau helfen lassen',
  'ereignis.steinmetz.wahl2': 'Bretter sägen lassen',

  'ereignis.gaukler.titel': 'Gaukler am Forum',
  'ereignis.gaukler.text': 'Gaukler spielen auf dem Forum. Die Leute bleiben stehen und lachen.',
  'ereignis.gaukler.wahl0': 'Brot für die Gaukler',
  'ereignis.gaukler.wahl1': 'Nur zuschauen',

  'ereignis.hirte.titel': 'Ein Hirte zieht vorbei',
  'ereignis.hirte.text': 'Ein Hirte zieht mit seiner Herde vorbei und tauscht gern.',
  'ereignis.hirte.wahl0': 'Wolle tauschen',
  'ereignis.hirte.wahl1': 'Leder kaufen',

  'ereignis.bote.titel': 'Ein Bote des Senats',
  'ereignis.bote.text': 'Rom baut eine Straße und kauft Baustoffe – gegen gute Münzen.',
  'ereignis.bote.wahl0': 'Quader verkaufen',
  'ereignis.bote.wahl1': 'Ziegel verkaufen',

  'ereignis.floesser.titel': 'Ein Flößer am Ufer',
  'ereignis.floesser.text': 'Ein Flößer hat Stämme den Fluss heruntergebracht.',
  'ereignis.floesser.wahl0': 'Gegen Brot tauschen',
  'ereignis.floesser.wahl1': 'Mit Münzen kaufen',

  /* Knöpfe und Karte */
  'ereignis.preis-nichts': 'kostet nichts',
  'ereignis.pfeil': '{preis} → {nutzen}',
  'ereignis.nutzen-bau': '{name} {zeit} früher fertig',
  'ereignis.nutzen-bau-allgemein': 'Bau {zeit} früher fertig',
  'ereignis.nutzen-zuzug': '1 Einwohner zieht ein',
  'ereignis.nutzen-freude': '+{punkte} Zufriedenheit für {dauer}',
  'ereignis.nein': 'Nein danke',
  'ereignis.bleibt': 'Geht in {zeit} – ohne Folgen.',
  'ereignis.vorbei': 'Die Figur ist schon weitergezogen.',
  'ereignis.eintrag-kopf': 'Im Dorf',
  'ereignis.eintrag-zeit': 'geht in {zeit}',
  'ereignis.eintrag-aria': '{titel} – antippen',
  'ereignis.grund.fehlt': 'Dir fehlen {waren}.',
  'ereignis.grund.lager-voll': 'Kein Platz im Lager für {ware}.',
  'ereignis.grund.kein-bau': 'Gerade wird nichts gebaut.',
  'ereignis.grund.kein-wohnplatz': 'Kein Wohnplatz frei.',
  'ereignis.meldung-neu': '{titel} – tippe auf das Zeichen.',
  'ereignis.meldung-erledigt': '{titel}: {nutzen}',
  /* „Nein danke“: wer da geht */
  'ereignis.haendler.nein': 'Der Händler zieht weiter.',
  'ereignis.wanderarbeiter.nein': 'Die Wanderarbeiter ziehen weiter.',
  'ereignis.fund.nein': 'Du lässt die Kiste liegen.',
  'ereignis.schatz.nein': 'Du lässt die Münzen im Wald.',
  'ereignis.fest.nein': 'Dann feiern sie ohne dich.',
  'ereignis.tier.nein': 'Der Esel trottet davon.',
  'ereignis.baecker.nein': 'Der Bäcker hilft sich selbst.',
  'ereignis.nachbarin.nein': 'Die alte Frau geht wieder nach Hause.',
  'ereignis.familie.nein': 'Die Familie zieht weiter.',
  'ereignis.baumeister.nein': 'Der Baumeister reist weiter.',
  'ereignis.fischer.nein': 'Der Fischer rudert weiter.',
  'ereignis.winzer.nein': 'Der Winzer zieht weiter.',
  'ereignis.toepfer.nein': 'Der Töpfer zieht weiter.',
  'ereignis.schmied.nein': 'Der Schmied zieht weiter.',
  'ereignis.steinmetz.nein': 'Der Steinmetz zieht weiter.',
  'ereignis.gaukler.nein': 'Die Gaukler ziehen weiter.',
  'ereignis.hirte.nein': 'Der Hirte zieht weiter.',
  'ereignis.bote.nein': 'Der Bote reist weiter.',
  'ereignis.floesser.nein': 'Der Flößer treibt weiter.',

  /* Zufriedenheit (Fenster „Volk“, Gründe) */
  'zgrund.auf-zeit': 'Fest oder gute Tat (+{punkte}, auf Zeit)',

  /* Hinweis am Ort und Hilfe */
  'hinweis.ereignis-1': 'Da wartet jemand mit einem Zeichen über dem Kopf. Tipp ihn an – oder links auf den Eintrag.',
  'hinweis.ereignis-2': 'Du hast immer zwei Möglichkeiten, Preis und Nutzen stehen auf dem Knopf. „Nein danke“ kostet nichts.',
  'hinweis.ereignis-3': 'Lässt du ihn stehen, geht er nach einem Tag einfach weiter. Es passiert nichts Schlimmes.',
  'hilfe.ereignisse-titel': 'Besuch im Dorf',
  'hilfe.ereignisse': 'Alle {von} bis {bis} Minuten kommt jemand ins Dorf: ein Händler, ein Fund im Wald, Wanderarbeiter, ein Fest, ein zugelaufenes Tier. Über dem Kopf steht ein Zeichen, links ein Eintrag. Tippst du darauf, hast du zwei Möglichkeiten – Preis und Nutzen stehen auf dem Knopf – oder „Nein danke“. Wer nicht gefragt wird, geht nach einem Tag wieder, ohne Folgen. Es ist immer nur einer da, nicht während eines Überfalls oder Kampfs.'
};
