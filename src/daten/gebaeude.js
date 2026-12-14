/* Alle Gebäude für Meilenstein 1 (Forum-Stufe 1–3). Die Zahlen sind durchgerechnet (siehe unten „Balance“)
   und von test/balance.test.js abgesichert – wer sie ändert, lässt danach die Tests laufen.

   Felder eines Eintrags:
     name, gruppe        Anzeige und Reiter im Baumenü: zentrum | wohnen | rohstoffe | handwerk | vergnuegen | militaer | verteidigung | deko
     b, t                Grundfläche in Kacheln (Breite, Tiefe)
     abForum             ab welcher Forum-Stufe baubar
     kosten              { ware: menge } – {} = kostet nichts (Holzfäller)
     bauzeit             Takte bis fertig (10 Takte = 1 Sekunde, 2400 = 1 Spieltag)
     einmalig            darf nur einmal stehen
     nichtBaubar         erscheint nicht im Baumenü (Forum)
     nichtAbreissbar     darf nicht abgerissen werden
     arbeitsplaetze      Zahl der Arbeiter für volle Leistung
     rezepte             [{ rein: {ware: n}, raus: {ware: n}, takte }] – takte = Dauer eines Durchgangs bei voller Besetzung am Tag.
                         Mehrere Rezepte: Der Betrieb nimmt das erste, das gerade möglich ist. Darum steht das fertigere
                         Erzeugnis zuerst und der Anfang der Kette zuletzt (Kelterei: erst Most → Wein, dann Trauben → Most).
                         Solche Ketten immer 1 zu 1 halten, dann bleibt nie ein Rest liegen.
     vorrang             Reihenfolge, in der Betriebe knappe Zutaten bekommen (kleiner = zuerst, ohne Angabe 5).
                         Betriebe, die Holz nur nebenbei brauchen, kommen vor denen, die Holz selbst verarbeiten.
     feld                { ware, ertrag, saeenIn: [Jahreszeiten], reifNach: Takte } – Spieler sät und erntet selbst.
                         Wächst nur mit Arbeiter. 9600 Takte = 4 Tage, 12000 = 5, 14400 = 6.
     wohnplaetze         [Stufe 1, Stufe 2, …]
     lager               zusätzlicher Lagerplatz je Ware
     vergnuegen          { wert, radius } – Wert 0–100 für Häuser im Umkreis (Kacheln, von Gebäudemitte zu Hausmitte).
                         Radius 10: Eine Taverne beim Forum erreicht fast das ganze Startfeld, später braucht es mehr.
     sicherheit          Punkte für das Bedürfnis Sicherheit
     mauer, tor          Verteidigungsstücke (Mauer sperrt Wege, Tor lässt durch)
     begehbar            Figuren dürfen über die Fläche laufen
     flach               liegt am Boden (wird unter Figuren gezeichnet)
     deko                { zufriedenheit } kleiner Bonus
     stufen              Ausbaustufen ab Stufe 2: [{ kosten, bauzeit, abForum }]
     ziehbar             wird im Baumodus als Linie gezogen (Mauern, Gräben)

   Balance (ein Arbeiter, ohne Straße; ein Spieltag zählt wegen der halben Nachtleistung wie 2100 Takte Arbeit):
     Holzfäller 42 Holz · Steinbruch 31 Stein · Sägewerk 14 Bretter · Steinmetz 11 Quader · Lehmgrube 28 Ton ·
     Ziegelei 19 Ziegel · Mühle 28 Mehl · Bäckerei 31 Brot je Tag. Mit Straße alles × 1,25.
     Ein Holzfäller trägt zwei Sägewerke samt Bäckerei, ein Steinbruch einen Steinmetz, eine Lehmgrube eine Ziegelei.
     Ein Weizenfeld: 48 Weizen je Ernte, 3 Ernten im Jahr → 216 Brot → ernährt etwa 8 Einwohner übers Jahr.
     Die ersten sieben Bauten (Holzfäller, Steinbruch, Weizenfeld, Mühle, Bäckerei, Sägewerk, Haus) kosten zusammen
     105 Holz und 45 Stein – das Startlager (daten/start.js) reicht dafür in jeder Reihenfolge.
     Forum 2 (120 Bretter, 80 Stein) steht nach etwa 15–23 Minuten, Forum 3 nach etwa 45–68 Minuten – je nachdem,
     wie zügig man spielt. Die ganze Rechnung druckt „node --test test/balance.test.js“ aus.

   Keine Sackgasse: Holz ist der Anfang von allem (jeder Bau, Bretter, Brot, Ziegel). Darum kostet der Holzfäller
     nichts – auch wer sein ganzes Holz verbaut oder zersägt hat, kommt wieder auf die Beine. Alles andere lässt
     sich aus Holz erreichen (Steinbruch und Sägewerk kosten nur Holz).
*/

export const GEBAEUDE = {
  /* ---------- Zentrum ---------- */
  forum: {
    name: 'Forum', gruppe: 'zentrum', b: 4, t: 4, abForum: 1, kosten: {}, bauzeit: 0,
    einmalig: true, nichtBaubar: true, nichtAbreissbar: true, lager: 120, vergnuegen: { wert: 20, radius: 10 }
  },
  lager: {
    name: 'Lager', gruppe: 'zentrum', b: 3, t: 3, abForum: 1, kosten: { holz: 30, stein: 10 }, bauzeit: 400, lager: 150
  },
  auftragstafel: {
    name: 'Auftragstafel', gruppe: 'zentrum', b: 1, t: 1, abForum: 1, kosten: { holz: 5 }, bauzeit: 100, einmalig: true
  },

  /* ---------- Wohnen ---------- */
  haus: {
    name: 'Haus', gruppe: 'wohnen', b: 3, t: 3, abForum: 1, kosten: { holz: 20, stein: 10 }, bauzeit: 500,
    wohnplaetze: [4, 6], stufen: [{ kosten: { bretter: 20, ziegel: 15, muenzen: 10 }, bauzeit: 600, abForum: 2 }]
  },

  /* ---------- Rohstoffe ---------- */
  weizenfeld: {
    name: 'Weizenfeld', gruppe: 'rohstoffe', b: 4, t: 3, abForum: 1, kosten: { holz: 5 }, bauzeit: 150,
    arbeitsplaetze: 1, flach: true,
    feld: { ware: 'weizen', ertrag: 48, saeenIn: [0, 1], reifNach: 9600 }
  },
  holzfaeller: {
    name: 'Holzfäller', gruppe: 'rohstoffe', b: 2, t: 2, abForum: 1, kosten: {}, bauzeit: 300,   // kostet nichts: siehe „Keine Sackgasse“ oben
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { holz: 4 }, takte: 200 }]
  },
  steinbruch: {
    name: 'Steinbruch', gruppe: 'rohstoffe', b: 3, t: 2, abForum: 1, kosten: { holz: 20 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { stein: 3 }, takte: 200 }]
  },
  lehmgrube: {
    name: 'Lehmgrube', gruppe: 'rohstoffe', b: 2, t: 2, abForum: 2, kosten: { bretter: 15 }, bauzeit: 300,
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { ton: 3 }, takte: 220 }]
  },
  weinberg: {
    name: 'Weinberg', gruppe: 'rohstoffe', b: 4, t: 3, abForum: 2, kosten: { bretter: 15 }, bauzeit: 200,
    arbeitsplaetze: 1, flach: true,
    feld: { ware: 'trauben', ertrag: 24, saeenIn: [0, 1], reifNach: 12000 }
  },
  olivenhain: {
    name: 'Olivenhain', gruppe: 'rohstoffe', b: 4, t: 3, abForum: 3, kosten: { bretter: 20 }, bauzeit: 200,
    arbeitsplaetze: 1, flach: true,
    feld: { ware: 'oliven', ertrag: 40, saeenIn: [0, 1], reifNach: 14400 }
  },
  mine: {
    name: 'Mine', gruppe: 'rohstoffe', b: 2, t: 2, abForum: 3, kosten: { bretter: 30, quader: 10 }, bauzeit: 600,
    arbeitsplaetze: 2, rezepte: [{ rein: {}, raus: { eisenerz: 2 }, takte: 300 }]
  },

  /* ---------- Handwerk ---------- */
  muehle: {
    name: 'Mühle', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 20, stein: 15 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: { weizen: 2 }, raus: { mehl: 2 }, takte: 150 }]
  },
  baeckerei: {
    name: 'Bäckerei', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 15, stein: 20 }, bauzeit: 400,
    arbeitsplaetze: 1, vorrang: 1, rezepte: [{ rein: { mehl: 2, holz: 1 }, raus: { brot: 3 }, takte: 200 }]
  },
  saegewerk: {
    name: 'Sägewerk', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 25 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: { holz: 2 }, raus: { bretter: 2 }, takte: 300 }]
  },
  steinmetz: {
    name: 'Steinmetz', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 20, stein: 20 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { stein: 2 }, raus: { quader: 1 }, takte: 180 }]
  },
  ziegelei: {
    name: 'Ziegelei', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 20, stein: 15 }, bauzeit: 500,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { ton: 2, holz: 1 }, raus: { ziegel: 2 }, takte: 220 }]
  },
  kelterei: {
    name: 'Kelterei', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 25, ziegel: 10 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [
      { rein: { most: 1 }, raus: { wein: 1 }, takte: 120 },
      { rein: { trauben: 1 }, raus: { most: 1 }, takte: 80 }
    ]
  },
  oelpresse: {
    name: 'Ölpresse', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { bretter: 25, quader: 15 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { oliven: 2 }, raus: { oel: 1 }, takte: 240 }]
  },
  schmelze: {
    name: 'Schmelze', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { quader: 25, ziegel: 20 }, bauzeit: 600,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { eisenerz: 2, holz: 2 }, raus: { eisen: 1 }, takte: 300 }]
  },
  schmied: {
    name: 'Schmied', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { quader: 20, bretter: 20 }, bauzeit: 600,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { eisen: 1, holz: 1 }, raus: { waffen: 1 }, takte: 300 }]
  },
  bogner: {
    name: 'Bogner', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { bretter: 30 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { holz: 3 }, raus: { bogen: 1 }, takte: 300 }]
  },

  /* ---------- Vergnügen ---------- */
  taverne: {
    name: 'Taverne', gruppe: 'vergnuegen', b: 2, t: 2, abForum: 1, kosten: { holz: 25, stein: 10 }, bauzeit: 500,
    arbeitsplaetze: 1, vergnuegen: { wert: 60, radius: 10 }
  },
  marktplatz: {
    name: 'Marktplatz', gruppe: 'vergnuegen', b: 3, t: 3, abForum: 2, kosten: { bretter: 30, quader: 20, muenzen: 20 }, bauzeit: 600,
    begehbar: true, flach: true, vergnuegen: { wert: 80, radius: 12 }
  },

  /* ---------- Militär ---------- */
  kaserne: {
    name: 'Kaserne', gruppe: 'militaer', b: 3, t: 3, abForum: 2, kosten: { bretter: 40, stein: 30, muenzen: 20 }, bauzeit: 800,
    einmalig: true
  },

  /* ---------- Verteidigung ---------- */
  palisade: {
    name: 'Palisade', gruppe: 'verteidigung', b: 1, t: 1, abForum: 1, kosten: { holz: 3 }, bauzeit: 60,
    mauer: true, sicherheit: 0.5, ziehbar: true
  },
  steinmauer: {
    name: 'Steinmauer', gruppe: 'verteidigung', b: 1, t: 1, abForum: 3, kosten: { quader: 3 }, bauzeit: 100,
    mauer: true, sicherheit: 1, ziehbar: true
  },
  tor: {
    name: 'Tor', gruppe: 'verteidigung', b: 1, t: 1, abForum: 1, kosten: { holz: 10 }, bauzeit: 150,
    mauer: true, tor: true, begehbar: true, sicherheit: 0.5
  },
  wachturm: {
    name: 'Wachturm', gruppe: 'verteidigung', b: 2, t: 2, abForum: 2, kosten: { bretter: 25, stein: 25, muenzen: 10 }, bauzeit: 700,
    mauer: true, sicherheit: 8
  },
  graben: {
    name: 'Graben', gruppe: 'verteidigung', b: 1, t: 1, abForum: 3, kosten: { holz: 2 }, bauzeit: 60,
    flach: true, sicherheit: 0.3, ziehbar: true
  },

  /* ---------- Deko ---------- */
  zypresse:   { name: 'Zypresse',   gruppe: 'deko', b: 1, t: 1, abForum: 1, kosten: { holz: 2 }, bauzeit: 20, deko: { zufriedenheit: 0.3 } },
  busch:      { name: 'Busch',      gruppe: 'deko', b: 1, t: 1, abForum: 1, kosten: { holz: 1 }, bauzeit: 20, deko: { zufriedenheit: 0.2 } },
  blumenbeet: { name: 'Blumenbeet', gruppe: 'deko', b: 1, t: 1, abForum: 1, kosten: { holz: 2 }, bauzeit: 20, flach: true, begehbar: true, deko: { zufriedenheit: 0.3 } },
  bank:       { name: 'Bank',       gruppe: 'deko', b: 1, t: 1, abForum: 1, kosten: { bretter: 2 }, bauzeit: 20, deko: { zufriedenheit: 0.3 } },
  brunnen:    { name: 'Brunnen',    gruppe: 'deko', b: 2, t: 2, abForum: 2, kosten: { quader: 15, muenzen: 15 }, bauzeit: 300, deko: { zufriedenheit: 2 } }
};

export const GEBAEUDE_IDS = Object.keys(GEBAEUDE);

export const GRUPPEN = [
  { id: 'wohnen', name: 'Wohnen' },
  { id: 'rohstoffe', name: 'Rohstoffe' },
  { id: 'handwerk', name: 'Handwerk' },
  { id: 'vergnuegen', name: 'Vergnügen' },
  { id: 'militaer', name: 'Militär' },
  { id: 'verteidigung', name: 'Verteidigung' },
  { id: 'zentrum', name: 'Zentrum' },
  { id: 'deko', name: 'Deko' }
];
