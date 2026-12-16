/* Aufträge: Regeln, die Folge „Erste Schritte“ des Senats und die gemischten Aufträge samt aller Texte.
   Startwerte – die Balance darf alle Zahlen und Texte ändern. Dauern in Takten (2400 = 1 Spieltag).

   Ziele eines Auftrags (Feld „ziele“), jeweils mit art:
     ware          { ware, soll }            so viel liegt im Lager (bei art 'liefern' wird es beim Erfüllen genommen)
     gebaeude      { typ, soll, stufe? }     so viele fertige Gebäude dieses Typs stehen insgesamt (stufe = mindestens diese Stufe)
     gebaeudeNeu   { typ, soll, stufe? }     so viele kommen neu dazu (gezählt ab Erscheinen des Auftrags)
     dekoNeu       { soll }                  so viele Schmuckstücke (Gruppe Deko) kommen neu dazu
     gesaet        { typ }                   auf einem Feld dieses Typs wurde gesät (bleibt erfüllt, auch nach der Ernte)
     anschluss     { soll }                  so viele Betriebe liegen an einer Straße
     wegeNeu       { soll }                  so viele Straßenfelder legt der Spieler neu (gezählt ab Erscheinen)
     einwohner     { soll } / { mehr }       so viele Einwohner insgesamt / so viele mehr als jetzt
     zufriedenheit { soll }                  Zufriedenheit mindestens so hoch
     forum         { soll }                  Forum-Stufe
     soldatenNeu   { soll, einheit? }        so viele Soldaten (dieser Einheit) kommen neu dazu
   Mengen dürfen eine Spanne sein: soll: [10, 20] würfelt (auf Fünfer gerundet, wenn „rund: 5“ dabeisteht).
   Der Fortschritt wird immer aus dem Spielzustand abgelesen (nicht aus Ereignissen) – so stimmt er auch nach dem Laden.

   Platzhalter in Texten: {forumKosten} (Kosten der nächsten Forum-Stufe), {wegBonus} (z. B. „25 %“), {zuzugAb}. */

export const AUFTRAG_REGELN = {
  plaetze: 3,                  // so viele gemischte Aufträge hängen höchstens an der Tafel
  neuNachErfuellt: 600,        // nach einem erfüllten Auftrag kommt der nächste nach ¼ Tag (1 Minute)
  neuNachAbgelehnt: 1200,      // nach einem abgelehnten nach ½ Tag
  ersteNach: [0, 150, 300],    // nach den „Ersten Schritten“ füllt sich die Tafel in diesen Abständen
  wiederNach: 600,             // passt gerade kein Auftrag zum Dorf, wird nach so vielen Takten wieder gesucht
  pruefeAlle: 10,              // Takte zwischen zwei Prüfungen
  haendlerAufschlag: 1.3,      // Händler zahlen so viel mehr, als die gelieferte Ware wert ist
  mehrJeForumStufe: 0.4,       // Mengen wachsen je Forum-Stufe über „abForum“ um diesen Anteil
  nichtWiederholen: 3          // die letzten so vielen Aufträge kommen nicht gleich wieder
};

/* Wert einer Ware in Punkten. Daraus errechnet sich, was ein Händler für eine Lieferung gibt. */
export const WARENWERT = {
  weizen: 1, mehl: 1.5, brot: 2.5, trauben: 1.5, most: 2.5, wein: 6, oliven: 1.5, oel: 7,
  holz: 1, bretter: 2.5, stein: 1.2, quader: 4, ton: 1.2, ziegel: 4,
  eisenerz: 2.5, eisen: 7, waffen: 12, bogen: 6, muenzen: 2,
  /* Dorf-Ausbau (Forum 4–8): Luxus bringt die besten Preise (KONZEPT 13.2) */
  rinder: 3, leder: 5, schilde: 12, schafe: 3, wolle: 3, stoff: 5, toga: 12, pferde: 15, milch: 1.5,
  golderz: 4, gold: 10, werkzeug: 10, fisch: 2, kaese: 9, garum: 10, duftoel: 14
};

/* So heißen die Ziele in der Anzeige. {name} = Name der Ware, des Gebäudes oder der Einheit, {stufe} = Ausbaustufe. */
export const ZIEL_TEXTE = {
  ware: '{name}',
  gebaeude: '{name}',
  gebaeudeStufe: '{name} Stufe {stufe}',
  gebaeudeNeu: '{name} neu gebaut',
  gebaeudeNeuStufe: '{name} auf Stufe {stufe} ausgebaut',
  dekoNeu: 'Schmuck aufgestellt',
  gesaet: '{name} eingesät',
  anschluss: 'Betrieb an einer Straße',
  wegeNeu: 'Straße gelegt',
  einwohner: 'Einwohner',
  zufriedenheit: 'Zufriedenheit',
  forum: 'Forum-Stufe',
  soldatenNeu: 'Soldaten ausgebildet',
  soldatenNeuEinheit: '{name} ausgebildet'
};

/* ---------------------------------------------------------------- Erste Schritte (Senat, einer nach dem anderen)
   Nicht ablehnbar. Ist ein Schritt schon erledigt, wenn er erscheint, kann man ihn gleich abholen.
   daneben: n = neben diesem Schritt hängen schon n gemischte Aufträge an der Tafel (für den letzten, langen Schritt). */

export const ERSTE_SCHRITTE = [
  {
    schluessel: 'es-holzfaeller', art: 'bauen',
    titel: 'Holz für das Dorf',
    text: 'Bau einen Holzfäller (Bauen → Rohstoffe). Holz brauchst du für fast jedes Gebäude – ein freier Einwohner fängt dort von selbst an zu arbeiten.',
    ziele: [{ art: 'gebaeude', typ: 'holzfaeller', soll: 1 }],
    belohnung: { holz: 20, stein: 10 }
  },
  {
    schluessel: 'es-weizenfeld', art: 'bauen',
    titel: 'Ein Feld anlegen',
    text: 'Bau ein Weizenfeld. Aus Weizen wird Mehl und daraus Brot – davon lebt dein Volk.',
    ziele: [{ art: 'gebaeude', typ: 'weizenfeld', soll: 1 }],
    belohnung: { holz: 15 }
  },
  {
    schluessel: 'es-saeen', art: 'erreichen',
    titel: 'Die erste Saat',
    text: 'Sobald jemand auf dem Weizenfeld arbeitet, sät er es ein – im Frühling und Sommer. Ist der Weizen reif, tippst du das Feld zum Ernten an. Was im Winter noch steht, geht verloren.',
    ziele: [{ art: 'gesaet', typ: 'weizenfeld' }],
    belohnung: { weizen: 10 },
    nurInSaatzeit: 'weizenfeld'          // außerhalb der Saatzeit wird dieser Schritt übersprungen
  },
  {
    schluessel: 'es-muehle', art: 'bauen',
    titel: 'Korn mahlen',
    text: 'Bau eine Mühle. Sie mahlt den Weizen aus dem Lager zu Mehl, sobald dort jemand arbeitet.',
    ziele: [{ art: 'gebaeude', typ: 'muehle', soll: 1 }],
    belohnung: { stein: 15 }
  },
  {
    schluessel: 'es-baeckerei', art: 'bauen',
    titel: 'Frisches Brot',
    text: 'Bau eine Bäckerei. Sie backt aus Mehl und etwas Holz Brot. Geht das Brot aus, sinkt die Zufriedenheit.',
    ziele: [{ art: 'gebaeude', typ: 'baeckerei', soll: 1 }],
    belohnung: { brot: 15 }
  },
  {
    schluessel: 'es-saegewerk', art: 'bauen',
    titel: 'Bretter sägen',
    text: 'Bau ein Sägewerk. Bretter brauchst du für den Ausbau des Forums und für viele spätere Gebäude.',
    ziele: [{ art: 'gebaeude', typ: 'saegewerk', soll: 1 }],
    belohnung: { bretter: 25 }
  },
  {
    schluessel: 'es-strasse', art: 'bauen',
    titel: 'Straßen anlegen',
    text: 'Leg ein Stück Straße (Bauen → Straße). Jeder Betrieb braucht eine Straße bis zum Lager oder Forum, sonst steht er still. Auf Straßen kommen deine Leute außerdem flotter voran.',
    ziele: [{ art: 'wegeNeu', soll: 1 }, { art: 'anschluss', soll: 1 }],
    belohnung: { stein: 15 }
  },
  {
    schluessel: 'es-haus', art: 'bauen',
    titel: 'Platz für neue Bürger',
    text: 'Bau ein drittes Haus. Liegt die Zufriedenheit über {zuzugAb} und ist ein Wohnplatz frei, zieht etwa jede Minute jemand zu.',
    ziele: [{ art: 'gebaeude', typ: 'haus', soll: 3 }],
    belohnung: { holz: 20, stein: 10 }
  },
  {
    schluessel: 'es-bretter', art: 'bauen',
    titel: 'Mehr Bretter',
    text: 'Für das Forum brauchst du viele Bretter – ein Sägewerk allein braucht dafür sehr lange. Bau ein zweites Sägewerk. Ein Holzfäller reicht für zwei Sägewerke; wird das Holz knapp, bau einen zweiten.',
    ziele: [{ art: 'gebaeude', typ: 'saegewerk', soll: 2 }],
    belohnung: { bretter: 30 }
  },
  {
    schluessel: 'es-forum', art: 'erreichen',
    titel: 'Das Forum ausbauen',
    text: 'Tippe das Forum an und bau es auf Stufe 2 aus ({forumKosten}). Am längsten dauern die Bretter: Lass beide Sägewerke laufen und sorg für genug Holz. Den Stein liefert ein Steinbruch. Das Baufeld wächst, und neue Gebäude werden frei: Taverne, Kaserne, Marktplatz und Ziegelei.',
    ziele: [{ art: 'forum', soll: 2 }],
    belohnung: { bretter: 30, stein: 30, muenzen: 25 },
    daneben: 2
  }
];

/* ---------------------------------------------------------------- Gemischte Aufträge
   Zusätze: abForum / bisForum (Forum-Stufe) · nurOhne: typ (nur solange es so ein Gebäude noch nicht gibt)
            nurMit: typ (nur wenn so ein Gebäude fertig steht) · hoechstens: { typ, zahl } (nur bis zu so vielen)
            zuerst: true (hängt vor allen anderen aus, sobald er passt – führt in eine neue Stufe ein)
   Händler (art 'liefern'): „zahlt“ teilt den Wert der Lieferung auf Waren auf, z. B. { muenzen: 0.5, stein: 0.5 }.
   Senat: feste „belohnung“. */

export const AUFTRAEGE = [
  /* ---- Händler ---- */
  { schluessel: 'h-brot', art: 'liefern', von: 'haendler', abForum: 1,
    titel: 'Brot für die Karawane', text: 'Ein Händler zieht nach Norden und braucht Proviant.',
    ziele: [{ art: 'ware', ware: 'brot', soll: [10, 20], rund: 5 }], zahlt: { muenzen: 0.5, stein: 0.5 } },
  { schluessel: 'h-holz', art: 'liefern', von: 'haendler', abForum: 1, bisForum: 3,
    titel: 'Holz für die Werft', text: 'Die Schiffbauer in Ostia suchen gutes Holz.',
    ziele: [{ art: 'ware', ware: 'holz', soll: [25, 40], rund: 5 }], zahlt: { muenzen: 0.4, stein: 0.6 } },
  { schluessel: 'h-bretter', art: 'liefern', von: 'haendler', abForum: 1,
    titel: 'Bretter für den Markt', text: 'Ein Tischler aus Rom zahlt gut für gesägte Bretter.',
    ziele: [{ art: 'ware', ware: 'bretter', soll: [15, 25], rund: 5 }], zahlt: { muenzen: 0.6, stein: 0.4 } },
  { schluessel: 'h-mehl', art: 'liefern', von: 'haendler', abForum: 1, bisForum: 2,
    titel: 'Mehl für die Garküche', text: 'Eine Garküche an der Via Appia hat kein Mehl mehr.',
    ziele: [{ art: 'ware', ware: 'mehl', soll: [10, 20], rund: 5 }], zahlt: { muenzen: 0.5, holz: 0.5 } },
  { schluessel: 'h-stein', art: 'liefern', von: 'haendler', abForum: 1, bisForum: 2,
    titel: 'Steine für die Straße', text: 'Die Straßenbauer des Konsuls brauchen Nachschub.',
    ziele: [{ art: 'ware', ware: 'stein', soll: [20, 30], rund: 5 }], zahlt: { muenzen: 0.4, bretter: 0.6 } },
  { schluessel: 'h-quader', art: 'liefern', von: 'haendler', abForum: 3,
    titel: 'Quader für einen Tempel', text: 'Ein Baumeister sucht sauber behauene Steinquader.',
    ziele: [{ art: 'ware', ware: 'quader', soll: [10, 20], rund: 5 }], zahlt: { muenzen: 0.6, bretter: 0.4 } },
  { schluessel: 'h-ziegel', art: 'liefern', von: 'haendler', abForum: 2,
    titel: 'Ziegel für ein Landgut', text: 'Auf einem Landgut wird ein neues Dach gedeckt.',
    ziele: [{ art: 'ware', ware: 'ziegel', soll: [10, 20], rund: 5 }], zahlt: { muenzen: 0.6, stein: 0.4 } },
  { schluessel: 'h-wein', art: 'liefern', von: 'haendler', abForum: 3,
    titel: 'Wein für ein Gastmahl', text: 'Ein Senator gibt ein Fest und lässt überall Wein einkaufen.',
    ziele: [{ art: 'ware', ware: 'wein', soll: [5, 10] }], zahlt: { muenzen: 0.7, quader: 0.3 } },
  { schluessel: 'h-festmahl', art: 'liefern', von: 'haendler', abForum: 3,
    titel: 'Ein Festmahl', text: 'Für eine Hochzeit im Nachbardorf fehlen Brot und Wein.',
    ziele: [{ art: 'ware', ware: 'brot', soll: [15, 25], rund: 5 }, { art: 'ware', ware: 'wein', soll: [4, 6] }],
    zahlt: { muenzen: 0.5, ziegel: 0.5 } },
  { schluessel: 'h-oel', art: 'liefern', von: 'haendler', abForum: 6,
    titel: 'Öl für die Lampen', text: 'In den Thermen der Stadt geht das Olivenöl zur Neige.',
    ziele: [{ art: 'ware', ware: 'oel', soll: [5, 10] }], zahlt: { muenzen: 0.7, ziegel: 0.3 } },
  { schluessel: 'h-eisen', art: 'liefern', von: 'haendler', abForum: 4,
    titel: 'Eisen für die Legion', text: 'Der Waffenmeister der Legion kauft Eisen auf.',
    ziele: [{ art: 'ware', ware: 'eisen', soll: [5, 10] }], zahlt: { muenzen: 0.7, quader: 0.3 } },
  { schluessel: 'h-waffen', art: 'liefern', von: 'haendler', abForum: 4,
    titel: 'Waffen für die Grenze', text: 'Ein Kastell an der Grenze braucht dringend Waffen.',
    ziele: [{ art: 'ware', ware: 'waffen', soll: [4, 8] }], zahlt: { muenzen: 0.8, ziegel: 0.2 } },
  { schluessel: 'h-bogen', art: 'liefern', von: 'haendler', abForum: 4,
    titel: 'Bogen für die Jagd', text: 'Ein reicher Römer rüstet eine Jagdgesellschaft aus.',
    ziele: [{ art: 'ware', ware: 'bogen', soll: [4, 8] }], zahlt: { muenzen: 0.7, bretter: 0.3 } },

  /* ---- Händler ab Forum 4 (Dorf-Ausbau) ----
     Münzen-Rechnung (KONZEPT 15.1, gemessen mit test/gemuetlicher-bot.js, Zahlen in doku/balance-15.md):
       Miete     die Grundeinnahme, jeden Morgen (dorf/miete.js): rund 10 Münzen je Tag auf Forum 2, 15 auf Forum 4,
                 25 auf Forum 6, 35 auf Forum 8. Sie allein bezahlt jede Forum-Stufe, nur langsamer.
       Aufträge  An der Tafel hängen drei; ein erfüllter kommt nach einem Tag wieder. Ein Händler ab Forum 4 zahlt für
                 eine Lieferung 20–45 Münzen (Wert × 1,3, davon 60–80 % in Münzen, je Stufe 40 % mehr Menge), der Senat 15–50.
       Tribut    Ein unterworfenes Volk gibt je Jahreszeit (6 Tage) 5–15 Münzen.
       Prägerei  ab Forum 6: Gold-Mine (11,7 Golderz) und eine zweite Schmelze (5,8 Gold) → 29 Münzen je Tag; ausgebaut
                 gut 36. Sie verdoppelt die Einnahmen und ist der schnelle Weg zu Forum 7 und 8, aber keine Pflicht.
     Wer mehr hat, als das Dorf braucht: Roden (150, 300, 450 …), Handel, Geschenke an Völker. */
  { schluessel: 'h-schilde', art: 'liefern', von: 'haendler', abForum: 5,
    titel: 'Schilde für die Legion', text: 'Eine Legion zieht an die Grenze und braucht neue Schilde.',
    ziele: [{ art: 'ware', ware: 'schilde', soll: [4, 8] }], zahlt: { muenzen: 0.7, quader: 0.3 } },
  { schluessel: 'h-leder', art: 'liefern', von: 'haendler', abForum: 5,
    titel: 'Leder für den Sattler', text: 'Ein Sattler aus Capua kauft gegerbtes Leder.',
    ziele: [{ art: 'ware', ware: 'leder', soll: [8, 12] }], zahlt: { muenzen: 0.6, bretter: 0.4 } },
  { schluessel: 'h-toga', art: 'liefern', von: 'haendler', abForum: 5,
    titel: 'Togen für den Senat', text: 'Die Senatoren brauchen neue Togen für die Festtage.',
    ziele: [{ art: 'ware', ware: 'toga', soll: [4, 8] }], zahlt: { muenzen: 0.8, ziegel: 0.2 } },
  { schluessel: 'h-kaese', art: 'liefern', von: 'haendler', abForum: 7,
    titel: 'Käse für den Markt', text: 'Auf dem Markt in Rom ist Käse aus dem Land begehrt.',
    ziele: [{ art: 'ware', ware: 'kaese', soll: [5, 10] }], zahlt: { muenzen: 0.8, quader: 0.2 } },
  { schluessel: 'h-werkzeug', art: 'liefern', von: 'haendler', abForum: 4,
    titel: 'Werkzeug für die Werft', text: 'In Ostia werden Schiffe gebaut – es fehlt an Werkzeug.',
    ziele: [{ art: 'ware', ware: 'werkzeug', soll: [4, 8] }], zahlt: { muenzen: 0.7, bretter: 0.3 } },
  { schluessel: 'h-pferde', art: 'liefern', von: 'haendler', abForum: 6,
    titel: 'Pferde für die Post', text: 'Der Kurierdienst des Kaisers sucht ausdauernde Pferde.',
    ziele: [{ art: 'ware', ware: 'pferde', soll: [3, 5] }], zahlt: { muenzen: 0.8, quader: 0.2 } },
  { schluessel: 'h-gold', art: 'liefern', von: 'haendler', abForum: 6,
    titel: 'Gold für den Goldschmied', text: 'Ein Goldschmied fertigt Schmuck für eine Hochzeit.',
    ziele: [{ art: 'ware', ware: 'gold', soll: [3, 6] }], zahlt: { muenzen: 0.7, quader: 0.3 } },
  { schluessel: 'h-garum', art: 'liefern', von: 'haendler', abForum: 7,
    titel: 'Garum für die Küche', text: 'Ein Koch in Rom würzt nur mit dem besten Garum.',
    ziele: [{ art: 'ware', ware: 'garum', soll: [4, 8] }], zahlt: { muenzen: 0.8, ziegel: 0.2 } },
  { schluessel: 'h-duftoel', art: 'liefern', von: 'haendler', abForum: 7,
    titel: 'Duftöl für die Thermen', text: 'Die großen Thermen der Stadt suchen feines Duftöl.',
    ziele: [{ art: 'ware', ware: 'duftoel', soll: [3, 6] }], zahlt: { muenzen: 0.8, quader: 0.2 } },
  { schluessel: 'h-gastmahl', art: 'liefern', von: 'haendler', abForum: 7,
    titel: 'Ein Gastmahl', text: 'Ein Senator lädt zum Gastmahl und will nur das Feinste auftischen.',
    ziele: [{ art: 'ware', ware: 'kaese', soll: [4, 6] }, { art: 'ware', ware: 'wein', soll: [5, 10] }, { art: 'ware', ware: 'duftoel', soll: [2, 4] }],
    zahlt: { muenzen: 0.8, quader: 0.2 } },

  /* ---- Senat: bauen ---- */
  { schluessel: 's-haus', art: 'bauen', von: 'senat', abForum: 1,
    titel: 'Mehr Wohnraum', text: 'Der Senat wünscht, dass dein Dorf wächst. Bau ein weiteres Haus.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'haus', soll: 1 }], belohnung: { stein: 15, muenzen: 10 } },
  { schluessel: 's-feld', art: 'bauen', von: 'senat', abForum: 1, hoechstens: { typ: 'weizenfeld', zahl: 8 },
    titel: 'Mehr Korn', text: 'Ein wachsendes Dorf braucht mehr Brot. Leg ein weiteres Weizenfeld an.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'weizenfeld', soll: 1 }], belohnung: { brot: 15, holz: 10 } },
  { schluessel: 's-lager', art: 'bauen', von: 'senat', abForum: 1, hoechstens: { typ: 'lager', zahl: 1 },
    titel: 'Vorräte brauchen Platz', text: 'Ist das Lager voll, bleibt die Arbeit liegen. Bau ein zweites Lager.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'lager', soll: 1 }], belohnung: { bretter: 15, muenzen: 10 } },
  { schluessel: 's-palisade', art: 'bauen', von: 'senat', abForum: 3,
    titel: 'Ein Zaun ums Dorf', text: 'Je größer das Dorf, desto mehr Schutz braucht es. Bau acht Stücke Palisade – und denk an ein Tor.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'palisade', soll: 8 }], belohnung: { holz: 25, muenzen: 10 } },
  { schluessel: 's-deko', art: 'bauen', von: 'senat', abForum: 1,
    titel: 'Ein schönes Dorf', text: 'Schmuck wie Büsche und Beete hebt das Vergnügen. Stell vier Stücke auf.',
    ziele: [{ art: 'dekoNeu', soll: 4 }], belohnung: { bretter: 10, muenzen: 10 } },
  { schluessel: 's-taverne', art: 'bauen', von: 'senat', abForum: 2, nurOhne: 'taverne', zuerst: true,
    titel: 'Ein Ort zum Feiern', text: 'Dein Dorf ist groß genug für eine Taverne. Bau sie in die Nähe der Häuser; ein freier Einwohner wird von selbst ihr Wirt. Vergnügen ist neben Essen und Sicherheit eines der drei Bedürfnisse deines Volkes.',
    ziele: [{ art: 'gebaeude', typ: 'taverne', soll: 1 }], belohnung: { brot: 20, muenzen: 10 } },
  { schluessel: 's-kaserne', art: 'bauen', von: 'senat', abForum: 2, nurOhne: 'kaserne', zuerst: true,
    titel: 'Eine Kaserne', text: 'Rom erwartet, dass du dich verteidigen kannst. Bau eine Kaserne – dort werden Einwohner zu Wachen.',
    ziele: [{ art: 'gebaeude', typ: 'kaserne', soll: 1 }], belohnung: { bretter: 20, stein: 20 } },
  { schluessel: 's-wachturm', art: 'bauen', von: 'senat', abForum: 3,
    titel: 'Ein Turm für die Wache', text: 'Von einem Wachturm sieht man Feinde früh. Bau einen Wachturm.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'wachturm', soll: 1 }], belohnung: { stein: 20, muenzen: 15 } },
  { schluessel: 's-marktplatz', art: 'bauen', von: 'senat', abForum: 2, nurOhne: 'marktplatz',
    titel: 'Ein Marktplatz', text: 'Auf dem Marktplatz trifft sich das Dorf. Bau ihn so, dass viele Häuser in der Nähe liegen.',
    ziele: [{ art: 'gebaeude', typ: 'marktplatz', soll: 1 }], belohnung: { ziegel: 10, muenzen: 15 } },
  { schluessel: 's-hausstufe', art: 'bauen', von: 'senat', abForum: 2,
    titel: 'Bessere Häuser', text: 'Bau ein Haus auf Stufe 2 aus (antippen → Ausbauen). Dann wohnen dort sechs statt vier.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'haus', stufe: 2, soll: 1 }], belohnung: { ziegel: 10, muenzen: 10 } },
  { schluessel: 's-wein', art: 'bauen', von: 'senat', abForum: 3, nurOhne: 'kelterei',
    titel: 'Eigener Wein', text: 'Bau einen Weinberg und eine Kelterei. Ab jetzt gehört Wein zum Essen: Fehlt er, ist dein Volk weniger zufrieden.',
    ziele: [{ art: 'gebaeude', typ: 'weinberg', soll: 1 }, { art: 'gebaeude', typ: 'kelterei', soll: 1 }], belohnung: { ziegel: 15, muenzen: 15 } },
  { schluessel: 's-ziegel', art: 'bauen', von: 'senat', abForum: 2, nurOhne: 'ziegelei',
    titel: 'Gebrannte Ziegel', text: 'Bau eine Lehmgrube und eine Ziegelei. Ziegel brauchst du für bessere Häuser und das Forum.',
    ziele: [{ art: 'gebaeude', typ: 'lehmgrube', soll: 1 }, { art: 'gebaeude', typ: 'ziegelei', soll: 1 }], belohnung: { bretter: 20, muenzen: 10 } },
  { schluessel: 's-steinmetz', art: 'bauen', von: 'senat', abForum: 3, nurOhne: 'steinmetz',
    titel: 'Behauener Stein', text: 'Bau einen Steinmetz. Er schlägt aus rohem Stein Quader für große Bauten.',
    ziele: [{ art: 'gebaeude', typ: 'steinmetz', soll: 1 }], belohnung: { stein: 25, muenzen: 10 } },
  { schluessel: 's-brunnen', art: 'bauen', von: 'senat', abForum: 5, nurOhne: 'brunnen',
    titel: 'Ein Brunnen', text: 'Frisches Wasser mitten im Dorf: Bau einen Brunnen.',
    ziele: [{ art: 'gebaeude', typ: 'brunnen', soll: 1 }], belohnung: { quader: 10, muenzen: 10 } },
  { schluessel: 's-steinmauer', art: 'bauen', von: 'senat', abForum: 4,
    titel: 'Mauern aus Stein', text: 'Holz brennt, Stein hält. Bau zehn Stücke Steinmauer.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'steinmauer', soll: 10 }], belohnung: { quader: 15, muenzen: 20 } },
  { schluessel: 's-schmied', art: 'bauen', von: 'senat', abForum: 4, nurOhne: 'schmied',
    titel: 'Eisen und Feuer', text: 'Bau Mine, Schmelze und Schmied. Aus Erz wird Eisen, aus Eisen werden Waffen.',
    ziele: [{ art: 'gebaeude', typ: 'mine', soll: 1 }, { art: 'gebaeude', typ: 'schmelze', soll: 1 }, { art: 'gebaeude', typ: 'schmied', soll: 1 }],
    belohnung: { quader: 20, ziegel: 15, muenzen: 20 } },
  { schluessel: 's-oel', art: 'bauen', von: 'senat', abForum: 6, nurOhne: 'oelpresse',
    titel: 'Flüssiges Gold', text: 'Bau einen Olivenhain und eine Ölpresse. Olivenöl gehört ab jetzt zum Essen, wie der Wein.',
    ziele: [{ art: 'gebaeude', typ: 'olivenhain', soll: 1 }, { art: 'gebaeude', typ: 'oelpresse', soll: 1 }], belohnung: { quader: 15, muenzen: 15 } },
  /* ab Forum 4 (Dorf-Ausbau) */
  { schluessel: 's-weide', art: 'bauen', von: 'senat', abForum: 5, nurMit: 'weberei', nurOhne: 'gerberei',
    titel: 'Rinder und Leder', text: 'Für Rinder brauchst du eine eigene Weide (antippen, Rinder wählen). Dazu eine Gerberei: Aus Leder und Brettern macht sie Schilde für Legionäre.',
    ziele: [{ art: 'gebaeude', typ: 'weide', soll: 1 }, { art: 'gebaeude', typ: 'gerberei', soll: 1 }], belohnung: { bretter: 20, muenzen: 25 } },
  { schluessel: 's-weberei', art: 'bauen', von: 'senat', abForum: 5, nurOhne: 'weberei',
    titel: 'Wolle und Toga', text: 'Bau eine Weide, stell sie auf Schafe (antippen, Schafe wählen), und bau eine Weberei. Togen brauchst du für das Forum und für bessere Häuser.',
    ziele: [{ art: 'gebaeude', typ: 'weide', soll: 1 }, { art: 'gebaeude', typ: 'weberei', soll: 1 }], belohnung: { ziegel: 20, muenzen: 25 } },
  { schluessel: 's-kaeserei', art: 'bauen', von: 'senat', abForum: 7, nurMit: 'weberei', nurOhne: 'kaeserei',
    titel: 'Käse aus Milch', text: 'Bau noch eine Weide, stell sie auf Milch, und bau eine Käserei. Käse ist Luxus und macht dein Volk froher.',
    ziele: [{ art: 'gebaeude', typ: 'kaeserei', soll: 1 }], belohnung: { quader: 15, muenzen: 20 } },
  { schluessel: 's-badehaus', art: 'bauen', von: 'senat', abForum: 7, nurOhne: 'badehaus',
    titel: 'Ein Badehaus', text: 'Ein Badehaus erfreut viele Häuser auf einmal. Es heizt mit Holz.',
    ziele: [{ art: 'gebaeude', typ: 'badehaus', soll: 1 }], belohnung: { quader: 15, muenzen: 25 } },
  { schluessel: 's-fallen', art: 'bauen', von: 'senat', abForum: 7,
    titel: 'Fallen vor der Mauer', text: 'Leg zehn Fallen vor deine Mauer. Angreifer laufen hinein.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'fallen', soll: 10 }], belohnung: { holz: 20, muenzen: 15 } },
  { schluessel: 's-werkzeug', art: 'haben', von: 'senat', abForum: 4, nurMit: 'schmied',
    titel: 'Gutes Werkzeug', text: 'Tippe den Schmied an und wähle Werkzeug. Damit arbeiten alle Betriebe schneller; Waffen macht er solange keine. Bis der Auftrag erfüllt ist, wird das Werkzeug dafür gesammelt.',
    ziele: [{ art: 'ware', ware: 'werkzeug', soll: [6, 10] }], belohnung: { eisen: 5, muenzen: 20 } },
  { schluessel: 's-balliste', art: 'bauen', von: 'senat', abForum: 8,
    titel: 'Eine Balliste', text: 'Eine Balliste schießt weit und zählt so viel wie zwei Wachtürme.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'balliste', soll: 1 }], belohnung: { quader: 20, muenzen: 30 } },
  { schluessel: 's-muenzen', art: 'bauen', von: 'senat', abForum: 6, nurOhne: 'muenzpraegerei',
    titel: 'Eigene Münzen', text: 'Stell eine Mine auf Golderz (antippen, Golderz wählen), lass es schmelzen und bau eine Münzprägerei. Ab jetzt brauchst du viele Münzen.',
    ziele: [{ art: 'gebaeude', typ: 'muenzpraegerei', soll: 1 }], belohnung: { quader: 20, muenzen: 40 } },
  /* Fluss und Hafen: erst den Hafen, dann (ab Forum 5, nur mit Hafen) die Garum-Siederei */
  { schluessel: 's-hafen', art: 'bauen', von: 'senat', abForum: 5, nurOhne: 'hafen',
    titel: 'Ein Hafen am Fluss', text: 'Kauf den Hafen (Bauen → Rohstoffe), er steht fest am Fluss. Er fängt Fisch und öffnet die Seewege zu den Völkern an der Küste.',
    ziele: [{ art: 'gebaeude', typ: 'hafen', soll: 1 }], belohnung: { quader: 15, muenzen: 25 } },
  { schluessel: 's-garum', art: 'bauen', von: 'senat', abForum: 7, nurMit: 'hafen', nurOhne: 'garumsiederei',
    titel: 'Garum aus Fisch', text: 'Bau eine Garum-Siederei. Sie macht aus dem Fisch des Hafens Garum, einen Luxus – auch für den Triumphbogen.',
    ziele: [{ art: 'gebaeude', typ: 'garumsiederei', soll: 1 }], belohnung: { ziegel: 15, muenzen: 25 } },
  { schluessel: 's-salben', art: 'bauen', von: 'senat', abForum: 7, nurMit: 'oelpresse', nurOhne: 'salbenkueche',
    titel: 'Duftöl', text: 'Bau eine Salbenküche. Aus Olivenöl wird Duftöl, ein Luxus für dein Volk.',
    ziele: [{ art: 'gebaeude', typ: 'salbenkueche', soll: 1 }], belohnung: { quader: 20, muenzen: 30 } },
  { schluessel: 's-theater', art: 'bauen', von: 'senat', abForum: 8, nurMit: 'weberei', nurOhne: 'theater',
    titel: 'Ein Theater', text: 'Bau ein Theater mitten zwischen die Häuser. Es braucht Stoff aus der Weberei.',
    ziele: [{ art: 'gebaeude', typ: 'theater', soll: 1 }], belohnung: { quader: 30, muenzen: 50 } },
  { schluessel: 's-hausstufe3', art: 'bauen', von: 'senat', abForum: 6, nurMit: 'weberei',
    titel: 'Stadthäuser', text: 'Bau zwei Häuser auf Stufe 5 aus (antippen → Ausbauen). Dort wohnen mehr Leute und zahlen mehr Miete; das kostet Togen aus der Weberei.',
    ziele: [{ art: 'gebaeudeNeu', typ: 'haus', stufe: 5, soll: 2 }], belohnung: { quader: 25, muenzen: 40 } },
  { schluessel: 's-mauer-stark', art: 'bauen', von: 'senat', abForum: 7, nurMit: 'steinmauer',
    titel: 'Starke Mauern', text: 'Verstärke zehn Stücke Steinmauer (Mauer antippen → „Ganze Mauer“).',
    ziele: [{ art: 'gebaeudeNeu', typ: 'steinmauer', stufe: 2, soll: 10 }], belohnung: { quader: 20, muenzen: 35 } },
  { schluessel: 's-triumphbogen', art: 'bauen', von: 'senat', abForum: 8, nurOhne: 'triumphbogen',
    titel: 'Ein Triumphbogen', text: 'Bau den Triumphbogen, dein zweites Ziel. Er braucht viel Käse, Garum und Duftöl: Lass alle drei Luxus-Betriebe laufen.',
    ziele: [{ art: 'gebaeude', typ: 'triumphbogen', soll: 1 }], belohnung: { muenzen: 100 } },

  /* ---- Senat: haben und erreichen ---- */
  { schluessel: 's-vorrat', art: 'haben', von: 'senat', abForum: 1,
    titel: 'Vorrat für den Winter', text: 'Im Winter wächst nichts, und die Leute essen mehr. Leg einen Brotvorrat an – er bleibt dir.',
    ziele: [{ art: 'ware', ware: 'brot', soll: [50, 70], rund: 10 }], belohnung: { holz: 20, stein: 15 } },
  { schluessel: 's-wintervorrat', art: 'haben', von: 'senat', abForum: 2, bisForum: 3,
    titel: 'Gut durch den Winter', text: 'Leg so viel Brot zurück, dass dein Dorf einen Winter lang satt wird: gut sieben Brote je Einwohner. Reicht das Korn nicht, bau ein Feld mehr.',
    ziele: [{ art: 'ware', ware: 'brot', soll: [180, 240], rund: 20 }], belohnung: { bretter: 20, muenzen: 25 } },
  { schluessel: 's-einwohner', art: 'erreichen', von: 'senat', abForum: 1,
    titel: 'Das Dorf soll wachsen', text: 'Sorg für Wohnplätze und gute Stimmung, dann ziehen neue Bürger zu.',
    ziele: [{ art: 'einwohner', mehr: [3, 5] }], belohnung: { brot: 20, muenzen: 15 } },
  { schluessel: 's-zufrieden', art: 'erreichen', von: 'senat', abForum: 1,
    titel: 'Ein zufriedenes Volk', text: 'Essen, Sicherheit, Vergnügen: Bring die Zufriedenheit auf 80.',
    ziele: [{ art: 'zufriedenheit', soll: 80 }], belohnung: { bretter: 15, muenzen: 15 } },
  { schluessel: 's-wachen', art: 'haben', von: 'senat', abForum: 2, nurMit: 'kaserne',
    titel: 'Wachen für das Dorf', text: 'Bilde in der Kaserne zwei weitere Wachen aus. Bedenke: Jeder Soldat fehlt als Arbeiter.',
    ziele: [{ art: 'soldatenNeu', soll: 2 }], belohnung: { bretter: 15, muenzen: 15 } },
  { schluessel: 's-bogenschuetzen', art: 'haben', von: 'senat', abForum: 4, nurMit: 'kaserne',
    titel: 'Schützen auf die Türme', text: 'Bilde zwei Bogenschützen aus. Die Bogen dafür baut der Bogner.',
    ziele: [{ art: 'soldatenNeu', einheit: 'bogenschuetze', soll: 2 }], belohnung: { quader: 15, muenzen: 20 } },
  { schluessel: 's-forum3', art: 'erreichen', von: 'senat', abForum: 2, bisForum: 2,
    titel: 'Ein Forum mit Ziegeldach', text: 'Bau das Forum auf Stufe 3 aus ({forumKosten}). Dann kommen Steinmetz, Wein, Palisade und Wachturm.',
    ziele: [{ art: 'forum', soll: 3 }], belohnung: { bretter: 30, ziegel: 20, muenzen: 40 } },
  { schluessel: 's-forum4', art: 'erreichen', von: 'senat', abForum: 3, bisForum: 3,
    titel: 'Ein größeres Forum', text: 'Bau das Forum auf Stufe 4 aus ({forumKosten}). Dann kommen Eisen, Waffen und Steinmauern.',
    ziele: [{ art: 'forum', soll: 4 }], belohnung: { quader: 25, muenzen: 40 } },
  { schluessel: 's-forum5', art: 'erreichen', von: 'senat', abForum: 4, bisForum: 4, nurMit: 'schmied',
    titel: 'Forum Stufe 5', text: 'Bau das Forum auf Stufe 5 aus ({forumKosten}). Waffen macht der Schmied. Danach kommen Weide, Weberei, Hafen und Legionäre.',
    ziele: [{ art: 'forum', soll: 5 }], belohnung: { quader: 30, muenzen: 50 } },
  { schluessel: 's-forum6', art: 'erreichen', von: 'senat', abForum: 5, bisForum: 5, nurMit: 'weberei',
    titel: 'Forum Stufe 6', text: 'Bau das Forum auf Stufe 6 aus ({forumKosten}). Togen macht die Weberei. Danach kommen Gold, Olivenöl, Reiter und Belagerungswaffen.',
    ziele: [{ art: 'forum', soll: 6 }], belohnung: { quader: 30, muenzen: 60 } },
  { schluessel: 's-forum7', art: 'erreichen', von: 'senat', abForum: 6, bisForum: 6,
    titel: 'Forum Stufe 7', text: 'Bau das Forum auf Stufe 7 aus ({forumKosten}). Dann gibt es Käse, Garum, Duftöl, ein Badehaus und starke Mauern.',
    ziele: [{ art: 'forum', soll: 7 }], belohnung: { quader: 40, muenzen: 80 } },
  { schluessel: 's-forum8', art: 'erreichen', von: 'senat', abForum: 7, bisForum: 7,
    titel: 'Das größte Forum', text: 'Bau das Forum auf Stufe 8 aus ({forumKosten}). Dann darfst du Theater und Triumphbogen bauen. Der Bogen ist dein zweites Ziel.',
    ziele: [{ art: 'forum', soll: 8 }], belohnung: { quader: 40, muenzen: 100 } }
];

/* Namen der Auftraggeber für die Anzeige. */
export const AUFTRAGGEBER = { senat: 'Senat', haendler: 'Händler' };

/* Münzen je Spieltag aus Aufträgen und Tribut (ohne Miete und Münzprägerei) je Forum-Stufe – Grundlage der Probe für
   Forum 3–8 (test/dorf-ausbau-balance.js; die Miete läuft dort echt mit). Herleitung siehe oben. */
export const MUENZEN_JE_TAG = { 3: 8, 4: 12, 5: 15, 6: 18, 7: 20 };
