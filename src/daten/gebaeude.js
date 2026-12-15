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
     stufen              Ausbaustufen ab Stufe 2: [{ kosten, bauzeit, abForum, …Wirkung }]. Eine Stufe kann Felder des
                         Gebäudes ersetzen; was sie nicht nennt, gilt von der Stufe darunter weiter (stufenWert unten):
                           lager            Lagerplatz je Ware (Lager)
                           vergnuegen       { wert, radius } (Taverne)
                           tempo            Arbeitstempo eines Betriebs, 1 = Stufe 1 (Werkstätten und Rohstoffbetriebe)
                           soldatenAnteil   höchstens dieser Anteil der Einwohner unter Waffen (Kaserne, sonst MILITAER.hoechstAnteil)
                           ausbildungTempo  so viel schneller bildet die Kaserne aus
                           sicherheit       Punkte für das Bedürfnis Sicherheit (Wachturm)
                           turm             zählt bei Überfällen als so viele Türme, Schutzkreis entsprechend größer (Wachturm)
                         Ausbau-Regel: Stufe 2 ab Forum 2 mit Brettern und Ziegeln, Stufe 3 ab Forum 3 mit Quadern und Münzen.
                         Wo nur mehr Leistung herauskommt, kostet der Ausbau je Wirkung mehr als ein zweites Gebäude – er spart
                         dafür Platz und (bei Betrieben) Arbeiter. Felder, Deko, Mauern und Straßen haben keine Stufen.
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

/* Ausbaustufen der Werkstätten und Rohstoffbetriebe: je Stufe 25 % schneller (mit einem Arbeiter so viel wie
   1,25 bzw. 1,5 Arbeiter). Ein zweiter Betrieb kostet etwa gleich viel, braucht aber Platz und einen Arbeiter mehr. */
function werkStufen() {
  return [
    { kosten: { bretter: 20, ziegel: 10 }, bauzeit: 500, abForum: 2, tempo: 1.25 },
    { kosten: { quader: 15, muenzen: 15 }, bauzeit: 700, abForum: 3, tempo: 1.5 }
  ];
}

export const GEBAEUDE = {
  /* ---------- Zentrum ---------- */
  forum: {
    name: 'Forum', gruppe: 'zentrum', b: 4, t: 4, abForum: 1, kosten: {}, bauzeit: 0,
    einmalig: true, nichtBaubar: true, nichtAbreissbar: true, lager: 120, vergnuegen: { wert: 20, radius: 10 }
  },
  lager: {
    name: 'Lager', gruppe: 'zentrum', b: 3, t: 3, abForum: 1, kosten: { holz: 30, stein: 10 }, bauzeit: 400, lager: 150,
    stufen: [                                     // Wunsch Nr. 1 aus dem Spieltest: mehr Platz ohne mehr Fläche
      { kosten: { bretter: 40, ziegel: 20 }, bauzeit: 600, abForum: 2, lager: 250 },
      { kosten: { quader: 40, bretter: 20, muenzen: 30 }, bauzeit: 900, abForum: 3, lager: 400 }
    ]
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
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { holz: 4 }, takte: 200 }],
    stufen: werkStufen()
  },
  steinbruch: {
    name: 'Steinbruch', gruppe: 'rohstoffe', b: 3, t: 2, abForum: 1, kosten: { holz: 20 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { stein: 3 }, takte: 200 }],
    stufen: werkStufen()
  },
  lehmgrube: {
    name: 'Lehmgrube', gruppe: 'rohstoffe', b: 2, t: 2, abForum: 2, kosten: { bretter: 15 }, bauzeit: 300,
    arbeitsplaetze: 1, rezepte: [{ rein: {}, raus: { ton: 3 }, takte: 220 }],
    stufen: werkStufen()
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
    arbeitsplaetze: 2, rezepte: [{ rein: {}, raus: { eisenerz: 2 }, takte: 300 }],
    stufen: werkStufen()
  },
  /* Hafen (KONZEPT 13.7, dorf/hafen.js): einmalig, steht immer am festen Platz am Nordufer des Flusses
     (festerPlatz = linke obere Kachel, außerhalb des Baufelds). Mit ihm entsteht die Straße nach Norden bis zum Feld.
     Zwei Fischer: etwa 30 Fisch je Tag, Stufe 2 (ab Forum 6) die Hälfte mehr. Öffnet die Seewege (hatHafen). */
  hafen: {
    name: 'Hafen', gruppe: 'rohstoffe', b: 4, t: 3, abForum: 4, kosten: { bretter: 60, quader: 40, muenzen: 30 }, bauzeit: 1500,
    einmalig: true, festerPlatz: { x: 24, y: 48 },
    arbeitsplaetze: 2, rezepte: [{ rein: {}, raus: { fisch: 3 }, takte: 200 }],
    stufen: [{ kosten: { bretter: 40, quader: 40, muenzen: 40 }, bauzeit: 1200, abForum: 6, tempo: 1.5 }]
  },

  /* ---------- Handwerk ---------- */
  muehle: {
    name: 'Mühle', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 20, stein: 15 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: { weizen: 2 }, raus: { mehl: 2 }, takte: 150 }],
    stufen: werkStufen()
  },
  baeckerei: {
    name: 'Bäckerei', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 15, stein: 20 }, bauzeit: 400,
    arbeitsplaetze: 1, vorrang: 1, rezepte: [{ rein: { mehl: 2, holz: 1 }, raus: { brot: 3 }, takte: 200 }],
    stufen: werkStufen()
  },
  saegewerk: {
    name: 'Sägewerk', gruppe: 'handwerk', b: 2, t: 2, abForum: 1, kosten: { holz: 25 }, bauzeit: 400,
    arbeitsplaetze: 1, rezepte: [{ rein: { holz: 2 }, raus: { bretter: 2 }, takte: 300 }],
    stufen: werkStufen()
  },
  steinmetz: {
    name: 'Steinmetz', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 20, stein: 20 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { stein: 2 }, raus: { quader: 1 }, takte: 180 }],
    stufen: werkStufen()
  },
  ziegelei: {
    name: 'Ziegelei', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 20, stein: 15 }, bauzeit: 500,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { ton: 2, holz: 1 }, raus: { ziegel: 2 }, takte: 220 }],
    stufen: werkStufen()
  },
  kelterei: {
    name: 'Kelterei', gruppe: 'handwerk', b: 2, t: 2, abForum: 2, kosten: { bretter: 25, ziegel: 10 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [
      { rein: { most: 1 }, raus: { wein: 1 }, takte: 120 },
      { rein: { trauben: 1 }, raus: { most: 1 }, takte: 80 }
    ],
    stufen: werkStufen()
  },
  oelpresse: {
    name: 'Ölpresse', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { bretter: 25, quader: 15 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { oliven: 2 }, raus: { oel: 1 }, takte: 240 }],
    stufen: werkStufen()
  },
  schmelze: {
    name: 'Schmelze', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { quader: 25, ziegel: 20 }, bauzeit: 600,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { eisenerz: 2, holz: 2 }, raus: { eisen: 1 }, takte: 300 }],
    stufen: werkStufen()
  },
  schmied: {
    name: 'Schmied', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { quader: 20, bretter: 20 }, bauzeit: 600,
    arbeitsplaetze: 1, vorrang: 2, rezepte: [{ rein: { eisen: 1, holz: 1 }, raus: { waffen: 1 }, takte: 300 }],
    stufen: werkStufen()
  },
  bogner: {
    name: 'Bogner', gruppe: 'handwerk', b: 2, t: 2, abForum: 3, kosten: { bretter: 30 }, bauzeit: 500,
    arbeitsplaetze: 1, rezepte: [{ rein: { holz: 3 }, raus: { bogen: 1 }, takte: 300 }],
    stufen: werkStufen()
  },

  /* ---------- Vergnügen ---------- */
  taverne: {
    name: 'Taverne', gruppe: 'vergnuegen', b: 2, t: 2, abForum: 1, kosten: { holz: 25, stein: 10 }, bauzeit: 500,
    arbeitsplaetze: 1, vergnuegen: { wert: 60, radius: 10 },
    stufen: [                                     // mehr Gäste: stärker und weiter; mit dem Forum (20) reicht Stufe 3 allein für 100
      { kosten: { bretter: 25, ziegel: 15 }, bauzeit: 500, abForum: 2, vergnuegen: { wert: 70, radius: 12 } },
      { kosten: { quader: 20, muenzen: 20 }, bauzeit: 700, abForum: 3, vergnuegen: { wert: 80, radius: 13 } }
    ]
  },
  marktplatz: {
    name: 'Marktplatz', gruppe: 'vergnuegen', b: 3, t: 3, abForum: 2, kosten: { bretter: 30, quader: 20, muenzen: 20 }, bauzeit: 600,
    begehbar: true, flach: true, vergnuegen: { wert: 80, radius: 12 }
  },

  /* ---------- Militär ---------- */
  kaserne: {
    name: 'Kaserne', gruppe: 'militaer', b: 3, t: 3, abForum: 2, kosten: { bretter: 40, stein: 30, muenzen: 20 }, bauzeit: 800,
    einmalig: true,
    stufen: [                                     // es gibt nur eine Kaserne: der Ausbau ist der einzige Weg zu mehr Soldaten
      { kosten: { bretter: 40, ziegel: 30, muenzen: 20 }, bauzeit: 900, abForum: 2, soldatenAnteil: 0.6, ausbildungTempo: 1.25 },
      { kosten: { quader: 40, ziegel: 20, muenzen: 40 }, bauzeit: 1200, abForum: 3, soldatenAnteil: 0.7, ausbildungTempo: 1.5 }
    ]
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
    mauer: true, sicherheit: 8,
    stufen: [                                     // Plattform mit Dach: mehr Sicherheit, zählt bei Überfällen wie 1,5 Türme
      { kosten: { bretter: 20, ziegel: 20, muenzen: 10 }, bauzeit: 700, abForum: 2, sicherheit: 12, turm: 1.5 }
    ]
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

/** Wert eines Feldes auf einer Stufe: die höchste erreichte Ausbaustufe, die das Feld nennt, sonst def[feld],
    sonst sonst. Beispiel: stufenWert(GEBAEUDE.lager, 3, 'lager') → 400. Zu hohe Stufen zählen wie die höchste. */
export function stufenWert(def, stufe, feld, sonst) {
  const st = def && def.stufen;
  if (st) {
    for (let s = Math.min(Number(stufe) || 1, st.length + 1); s >= 2; s--) {
      const w = st[s - 2] && st[s - 2][feld];
      if (w !== undefined) return w;
    }
  }
  return def && def[feld] !== undefined ? def[feld] : sonst;
}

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
