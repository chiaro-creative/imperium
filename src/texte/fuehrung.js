/* Texte: Tutorial und Hilfe zu allem aus Abschnitt 13.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben.

   Bereiche:
     hinweis.    Decimus am Ort (ui/hinweise.js): höchstens zwei kurze Sätze je Blase
     aufstieg.   ein Satz je Neuheit im Fenster nach dem Forum-Ausbau (ui/fenster-menue.js)
     hilfe.      neue Themen der Hilfe „So geht es“
   Zahlen, die in den Daten stehen, kommen als Platzhalter. */

export const TEXTE_FUEHRUNG = {
  /* ---------- Hinweise am Ort ---------- */
  'hinweis.wahl-1': 'Hier wählst du, was dieser Betrieb macht. Tippe unten auf ein Bild.',
  'hinweis.wahl-weide': 'Eine Weide macht immer nur eins. Brauchst du Schafe und Milch, bau eine zweite Weide.',
  'hinweis.wahl-schmied': 'Waffen brauchen deine Soldaten, Werkzeug macht deine Betriebe schneller. Mit zwei Schmieden hast du beides.',
  'hinweis.wahl-mine-gold': 'Aus Golderz macht die Schmelze Gold und die Münzprägerei Münzen. Eisenerz brauchst du weiter für Waffen.',

  'hinweis.werkzeug-1': 'Du hast Werkzeug. Jeder Betrieb nimmt sich eins und arbeitet damit {prozent} % schneller.',
  'hinweis.werkzeug-2': 'Ein Werkzeug hält etwa {tage} Arbeitstage. Am Forum siehst du, welcher Betrieb noch keins hat.',

  'hinweis.luxus-1': '{ware} ist Luxus. Solange etwas davon im Lager liegt, ist dein Volk zufriedener.',
  'hinweis.luxus-2': '{waren} zählen jedes für sich, zusammen bis zu {max} Punkte. Beim Handeln bringt Luxus die besten Preise.',

  'hinweis.hafen-1': 'Unten am Fluss ist Platz für einen Hafen. Du findest ihn unter Bauen, Rohstoffe.',
  'hinweis.hafen-2': 'Er fängt Fisch und bringt deine Schiffe zu den Völkern an der Küste.',
  'hinweis.hafen-fertig-1': 'Der Hafen steht. Seine Fischer fangen Fisch, den dein Volk auch isst.',
  'hinweis.hafen-garum': 'Aus Fisch macht die Garum-Siederei Garum, einen Luxus.',
  'hinweis.hafen-garum-spaeter': 'Ab Forum {stufe} macht die Garum-Siederei aus Fisch Garum, einen Luxus.',
  'hinweis.hafen-fertig-2': 'Auf der Karte erreichst du jetzt Völker an der Küste: zum Handeln, Spähen und Angreifen. Schiffe sind schneller als ein Marsch.',

  'hinweis.handel-1': 'Dein Marktplatz steht, und die {name} würden mit dir handeln. Öffne die Karte und tippe sie an.',
  'hinweis.handel-2': 'Unter „Handeln“ kaufst und verkaufst du gegen Münzen. Jedes Volk sucht andere Waren, und jeden Tag gibt es nur eine bestimmte Menge.',

  'hinweis.planer-1': 'Vor einem Angriff kannst du einen Späher schicken. Danach siehst du {tage} Tage lang ihre ganze Stadt und die genaue Stärke.',
  'hinweis.planer-2': 'Jede Stadt hat eine schwache und eine starke Seite: andere Mauern, mehr oder weniger Türme. An der schwachen ist der Gegner {prozent} % schwächer.',
  'hinweis.planer-3': 'Unter „Angriff planen“ teilst du dein Heer in Vorhut, Hauptheer und Reserve. Tippe dort auf „Vorschlag“, dann steht schon ein guter Plan.',

  'hinweis.kampf-1': 'Deine Gruppen greifen an zwei Seiten an. Zieh das Bild mit dem Finger, um die andere Front zu sehen.',
  'hinweis.kampf-2': 'Oder tippe unten auf „Vorhut“ oder „Hauptheer“. Das Bild springt dann zu ihrer Front.',

  'hinweis.stadtkampf-1': 'Das Tor ist nur der Anfang: Deine Leute müssen durch die Stadt bis zum Sitz des Anführers. Fällt er, hast du gewonnen.',
  'hinweis.stadtkampf-2': 'Unten zeigt dir „Übersicht“ die ganze Stadt. Oben steht, wie weit es noch ist.',
  'hinweis.dorfkampf-1': 'Sie suchen sich den leichtesten Weg zu unserem Forum. Was daran liegt, plündern und beschädigen sie.',
  'hinweis.dorfkampf-2': 'Sind sie durch die Mauer, kämpfen unsere Leute im Dorf weiter. Verloren ist erst, wenn das Forum fällt oder niemand mehr kämpft.',

  'hinweis.ueberfall-1': 'Statthalter, die {name} ziehen gegen unser Dorf. Bis sie da sind, bleibt Zeit zum Rüsten.',
  'hinweis.ueberfall-2': 'Uns schützen Soldaten, die zu Hause sind, dazu Mauern, Türme, Gräben und Fallen. Was außen liegt, trifft es zuerst: Das Lager gehört in die Mitte.',
  'hinweis.ueberfall-3': 'Im Kampf hast du zwei Befehle: „Alle an die Mauer“ holt das ganze Dorf zur Hilfe, „In die Häuser“ gibt das Lager preis und rettet die Leute.',

  'hinweis.bogen-1': 'Jetzt darfst du den Triumphbogen bauen. Er ist dein zweites Ziel, neben dem Tribut aller Völker.',
  'hinweis.bogen-2': 'Er braucht {waren}. Auf der Karte siehst du oben, wie weit du mit beiden Zielen bist.',
  'hinweis.geeint-bogen': 'Alle Völker zahlen dir Tribut. Das Spiel geht weiter, und dein Triumphbogen fehlt noch.',
  'hinweis.geeint-fertig': 'Alle Völker zahlen dir Tribut, und dein Triumphbogen steht. Beide Ziele sind erreicht, Statthalter.',

  /* ---------- Fenster nach dem Forum-Ausbau ---------- */
  'aufstieg.text': 'Dein Feld ist gewachsen. Das ist jetzt neu:',
  'aufstieg.stufe': 'Stufe {stufe}',
  'aufstieg.ausserdem': 'Außerdem: {namen}',
  'aufstieg.titel-mehr': 'Forum Stufe {von} bis {bis}',
  'aufstieg.taverne': 'Vergnügen für die Häuser rundum. Braucht einen Wirt.',
  'aufstieg.ziegelei': 'Brennt Ziegel aus Ton, für Häuser und das Forum.',
  'aufstieg.steinmetz': 'Schlägt aus Stein Quader, für bessere Häuser und das Forum.',
  'aufstieg.weinberg': 'Trauben für die Kelterei. Ab jetzt möchte dein Volk Wein zum Essen.',
  'aufstieg.palisade': 'Zieh sie als Ring ums Dorf, mit einem Tor darin.',
  'aufstieg.wachturm': 'Schützt das Dorf auch ohne Soldaten.',
  'aufstieg.schmied': 'Macht aus Eisen Waffen für Speerträger. Forum 5 braucht auch welche.',
  'aufstieg.einheit:bogenschuetze': 'Guter Angreifer. Den Bogen baut der Bogner.',
  'aufstieg.olivenhain': 'Oliven für die Ölpresse. Ab jetzt möchte dein Volk auch Öl.',
  'aufstieg.kaeserei': 'Macht Käse, einen Luxus. Stell dafür eine Weide auf Milch.',
  'aufstieg.badehaus': 'Viel Vergnügen weit im Umkreis. Es heizt mit Holz.',
  'aufstieg.balliste': 'Zählt so viel wie zwei Wachtürme.',
  'aufstieg.kaserne': 'Bildet Soldaten aus, am besten noch vor dem Winter.',
  'aufstieg.marktplatz': 'Viel Vergnügen für die Häuser rundum. Später handelst du hier mit anderen Völkern.',
  'aufstieg.steinmauer': 'Hält viel mehr aus als die Palisade.',
  'aufstieg.mine': 'Fördert Eisenerz. Schmelze und Schmied machen daraus Waffen.',
  'aufstieg.weberei': 'Macht aus Wolle Togen. Die brauchst du für das Forum.',
  'aufstieg.weide': 'Hält Schafe oder Rinder: Du wählst am Gebäude.',
  'aufstieg.einheit:legionaer': 'Beste Fußtruppe. Braucht Schilde aus der Gerberei.',
  'aufstieg.hafen': 'Fängt Fisch und öffnet die Seewege zu den Völkern an der Küste.',
  'aufstieg.stall': 'Bildet Reiter aus, stark im Angriff. Stell dafür eine Weide auf Pferde.',
  'aufstieg.muenzpraegerei': 'Prägt aus Gold Münzen, zusätzlich zur Miete. Die Mine fördert jetzt auch Golderz.',
  'aufstieg.rezept:mine': 'Fördert jetzt auch Golderz. Wähle es an der Mine.',
  'aufstieg.werkstatt': 'Baut Rammböcke und Katapulte gegen fremde Mauern.',
  'aufstieg.garumsiederei': 'Macht aus Fisch vom Hafen Garum, einen Luxus.',
  'aufstieg.salbenkueche': 'Macht aus Olivenöl Duftöl, einen Luxus.',
  'aufstieg.theater': 'Das stärkste Vergnügen. Braucht Stoff aus der Weberei.',
  'aufstieg.ausbau:hafen': 'Fängt dann mehr Fisch.',
  'aufstieg.ausbau:haus': 'Mehr Platz im selben Haus und mehr Miete.',
  'aufstieg.ausbau:steinmauer': 'Mauer antippen, „Ganze Mauer“ wählen.',
  'aufstieg.triumphbogen': 'Dein zweites Ziel im Dorf. Er braucht alle drei Luxuswaren.',

  /* ---------- Hilfe „So geht es“: neue Themen ---------- */
  'hilfe.gruppe-anfang': 'Für den Anfang',
  'hilfe.gruppe-spaeter': 'Später im Spiel',
  'hilfe.ab-forum': 'ab Forum {stufe}',
  'hilfe.ketten4-titel': 'Neue Ketten',
  'hilfe.ketten4': 'Ab Forum {stufe} kommen Eisen und Waffen dazu, danach Vieh, Öl, Gold und Luxus. Die wichtigsten Ketten:',
  'hilfe.wahl-titel': 'Wahl am Gebäude',
  'hilfe.wahl': '{namen} machen, was du wählst: Gebäude antippen, unten ein Bild wählen. Jedes macht immer nur eins. Brauchst du zweierlei, bau zwei.',
  'hilfe.werkzeug-titel': 'Werkzeug',
  'hilfe.werkzeug': 'Der Schmied macht Waffen oder Werkzeug. Mit Werkzeug arbeitet jeder Betrieb {prozent} % schneller; eines hält etwa {tage} Arbeitstage. Waffen oder Wirtschaft: Das entscheidest du.',
  'hilfe.luxus-titel': 'Luxus',
  'hilfe.luxus': '{waren} sind Luxus. Liegt davon etwas im Lager, steigt die Zufriedenheit, zusammen bis zu {max} Punkte. Dein Volk verbraucht sie dabei. Im Handel bringen sie die besten Preise.',
  'hilfe.hafen-titel': 'Hafen und Seewege',
  'hilfe.hafen': 'Der Hafen hat seinen festen Platz am Fluss: kaufen, und er steht dort. Er fängt Fisch für Essen und Garum. Steht er, erreichst du die Völker an der Küste, auch für Feldzüge und Späher. Schiffe sind schneller als ein Marsch.',
  'hilfe.handel-titel': 'Handel',
  'hilfe.handel': 'Mit einem Marktplatz handelst du mit jedem Volk, das nicht feindlich ist und das du erreichst. Karte, Volk antippen, „Handeln“. Bezahlt wird in Münzen, jeden Tag gibt es nur eine bestimmte Menge. Wer dir Tribut zahlt, macht bessere Preise.',
  'hilfe.einheiten-titel': 'Einheiten',
  'hilfe.einheiten': 'Jede Einheit hat Stärken und Schwächen. Die Kaserne bildet aus; Reiter brauchen den Stall, Rammbock und Katapult die Belagerungswerkstatt.',
  'hilfe.einheit-zeile': '{name}, {ab}',
  'hilfe.einheit-ramm': 'Hebt die Mauer des Gegners für {zahl} Mann seiner Gruppe auf, kämpft selbst kaum.',
  'hilfe.einheit-leute': 'braucht {zahl} Leute',
  'hilfe.grenze': 'Nur ein Teil deines Volks darf unter Waffen stehen, auch wer gerade fort ist. Ein Ausbau der Kaserne erlaubt mehr.',
  'hilfe.spaeher-titel': 'Späher und Seiten',
  'hilfe.spaeher': 'Auf der Tafel eines Volks schickst du einen Späher. Danach siehst du {tage} Tage lang die genaue Stärke und die ganze Stadt; im Planer zeigt „Stadt ansehen“ sie groß. Jedes Volk behält seine Stadt das ganze Spiel. Eine Seite ist schwach (Gegner {schwach} % schwächer), eine stark (Gegner {stark} % stärker). Die rote Fahne zeigt, wo du ohne Plan ankommst.',
  'hilfe.gruppen-titel': 'Gruppen und Formationen',
  'hilfe.gruppen': '„Angriff planen“ teilt dein Heer in Vorhut, Hauptheer und Reserve; jede Gruppe bekommt eine Seite und eine Formation. Der Späher zeigt, wo die Wachen stehen, und danach richtet sich der beste Plan: Stehen sie überall gleich, nimm alles auf die schwache Seite. Steht dort die Mehrheit, greif mit Vorhut und Hauptheer an zwei anderen Seiten an, jede mit mindestens {mindest} Mann. Steht am Sitz eine große Leibwache, stürmt sie heraus, sobald die Mauer offen ist; dann ist die Reserve von einer anderen Seite Gold wert. An derselben Seite fängt die Vorhut den ersten Stoß ab. Die Reserve kommt, wenn du sie rufst, sonst nach Runde {runde} von selbst. „Vorschlag“ plant für dich, „Angreifen“ geht ohne Plan.',
  'hilfe.formationen': 'Ein grüner Strich unter einer Formation heißt: passt gegen dieses Volk, ein roter: passt schlecht.',
  'hilfe.stadtkampf-titel': 'Kampf in der Stadt',
  'hilfe.stadtkampf': 'Jeder Trupp steht auf einem Feld und geht seinen Weg. Tore, Mauern und Häuser halten ihn auf, Gräben bremsen, Türme schießen. Durch die Mauer zu sein heißt noch nicht gewonnen: Im Feldzug musst du bis zum Sitz des Anführers, beim Überfall wollen sie bis zu deinem Forum.',
  'hilfe.ueberfall-titel': 'Überfälle',
  'hilfe.ueberfall': 'Kündigt sich ein Überfall an, steht oben, wann und von wo. Dich schützen die Soldaten zu Hause, Mauern, Tore, Türme, Fallen und Ballisten, dazu ein wenig die Bürger. Sie plündern und beschädigen nur, was sie erreichen; abgerissen wird nie etwas. Nach {tage} Tag läuft alles wieder. Mehr als {hoechstens} % jeder Ware nehmen sie nie, und ein Grundvorrat ist immer sicher. Darum: Lager und Wichtiges in die Mitte, Felder nach außen.'
};
