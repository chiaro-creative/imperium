/* Regeln der Welt: KI-Völker, Überfälle, Feldzüge, Tribut, Formationen (KONZEPT.md 5 und 6).
   Alle Dauern in Takten (2400 = 1 Spieltag) oder in Tagen, wo es so dasteht. Zahlen hier ändern, nicht im Code.

   Kampfwerte: Alles wird in denselben Punkten gerechnet. Eine Wache greift mit 2 an und verteidigt mit 3
   (daten/einheiten.js), die Stärke eines Volks (daten/voelker.js) steht in diesen Punkten. */

export const WELT = {
  /* ---------- KI-Völker (einmal je Spieltag) ---------- */
  ki: {
    wachstum: 0.005,           // jede Siedlung wird je Tag so viel stärker (0,5 % → etwa 13 % im Jahr) …
    hoechstFaktor: 1.5,        // … bis höchstens zum Anderthalbfachen ihrer Startstärke (nach gut drei Jahren)
    unterwerfungAbTag: 48,     // KI-Völker unterwerfen sich erst ab dem dritten Spieljahr gegenseitig
    unterwerfungChance: 0.06,  // Chance je Tag, dass irgendwo ein Volk ein anderes unterwirft
    nachbarnSicherBisTag: 96,  // die direkten Nachbarn deines Dorfes (Etrusker, Römer) unterwirft vor dem 5. Jahr niemand –
                               // sie sollen deine ersten Gegner bleiben
    unterwerfungUeberlegen: 1.6, // das Reich des Angreifers muss so viel stärker sein als das Opfer
    reicheHoechstens: 3,       // höchstens so viele KI-Reiche (Völker mit Untertanen) entstehen
    untertanenHoechstens: 5,   // so viele Völker kann ein Reich höchstens unterwerfen
    reichAnteil: 0.5,          // Untertanen zählen mit diesem Anteil zur Stärke ihres Herrn (für weitere Eroberungen)
    opferSchwaechung: 0.8,     // ein unterworfenes Volk verliert so viel Stärke (× Faktor)
    tributDrohChance: 0.03,    // Chance je Tag, dass ein KI-Reich (Volk mit Untertanen) nach einem deiner Tributpflichtigen
                               // greift, der an sein Reich grenzt und den es um unterwerfungUeberlegen übertrifft …
    tributDrohTage: 3,         // … mit so vielen Tagen Vorwarnung; dann hält das Volk mit der Chance Loyalität/100 zu dir
    feindlichAbTag: 24,        // ab dem zweiten Spieljahr …
    feindlichChance: 0.015,    // … wird ein neutraler Nachbar deines Gebiets mit dieser Chance je Tag feindlich, …
    feindlichUeberlegen: 1.2   // … wenn sein Angriff (Stärke × ueberfall.anteil) so viel stärker ist als deine Verteidigung
  },

  /* ---------- Überfälle auf das Dorf (KONZEPT 6.6) ---------- */
  ueberfall: {
    erster: {                  // der Überfall der Etrusker im ersten Winter (Vorgeschichte)
      von: 'etrusker',
      tag: 18,                 // Spieltag seit Beginn (0 = 1. Frühlingstag Jahr 1; 18 = 1. Wintertag Jahr 1)
      uhr: 0.3,                // Tageszeit der Ankunft (0 = Sonnenaufgang, 0,75 = Abend)
      staerke: 9               // Angriffsstärke: 3 Wachen und ein Wachturm halten sicher, ein Dorf ohne alles nicht
    },
    vorwarnung: 2400,          // so viele Takte vor der Ankunft wird der Überfall gemeldet (1 Spieltag)
    abTag: 18,                 // vorher nie (die ersten 3 Jahreszeiten)
    ruheTage: 3,               // nach jedem Überfall so viele Tage Ruhe
    chance: 0.12,              // Chance je Tag, dass ein feindlicher Nachbar angreift, wenn er sich das zutraut …
    winterFaktor: 0.35,        // … im Winter seltener
    anteil: 0.6,               // ein Volk schickt diesen Anteil seiner Stärke los
    mutFaktor: 0.8,            // es greift an, wenn sein Angriff größer ist als Verteidigung × mutFaktor …
    reichAb: 200,              // … und das Dorf reich wirkt: so viele Waren liegen insgesamt im Lager
    streuung: 0.1,             // Angriffsstärke ± so viel Zufall
    /* Niederlage */
    pluenderNichts: 0.03,      // so viel jeder Ware geht verloren, wenn sie kein einziges Gebäude erreichen …
    pluenderGrund: 0.06,       // … so viel, wenn sie etwas erreichen …
    pluenderLager: 0.2,        // … dazu dieser Anteil × (erreichte Lager ÷ alle Lager) …
    pluenderKlar: 0.05,        // … und so viel, wenn das Forum fällt …
    pluenderHoechstens: 0.25,  // … aber nie mehr als 25 %
    schutzGrund: 10,           // diese Menge jeder Ware ist immer sicher …
    schutzJeLager: 15,         // … dazu so viel je unbeschädigtem Lagergebäude
    schadenTakte: 2400,        // beschädigte Gebäude stehen so lange still (1 Spieltag), dann sind sie repariert
    schadenSieg: 1200,         // … nach einem abgewehrten Überfall nur so lange
    getroffenHoechstens: 5,    // mehr Gebäude zünden sie nicht an, egal wie stark sie sind
    verlustSieg: 0.3,          // von der verlorenen Kraft der Soldaten fällt dieser Anteil wirklich (Rest: verwundet) …
    verlustNiederlage: 0.42,   // … bei einer Niederlage (im Kampf bis zum letzten Mann)
    sicherheitSieg: 10,        // Bedürfnis Sicherheit springt nach einem Sieg so viel nach oben …
    sicherheitNiederlage: -20, // … nach einer Niederlage so viel nach unten (erholt sich dann langsam)
    angreiferSchwaechung: 0.85, // Stärke des Angreifers nach einem Sieg des Dorfes (× Faktor)
    beuteBretter: 0.6,         // Beute nach einem Sieg: Angriffsstärke × diesen Wert an Brettern …
    beuteMuenzen: 0.5,         // … und an Münzen
    /* Der sichtbare Überfall (ui/kampfschirm.js, KONZEPT 13.6): zwei Befehle, jeder einmal. Wer nicht zusieht, bekommt
       keinen – dann läuft alles wie oben. */
    mauer: {                   // „Alle an die Mauer“
      jeEinwohner: 0.5,        // jeder erwachsene Einwohner (keine Soldaten) kämpft mit so viel mit – eine Wache verteidigt
                               // mit 3, die Miliz oben (milizJeEinwohner) ist schon drin; 20 Leute ≈ gut 3 Wachen
      ruheTakte: 1200,         // danach ruht im ganzen Dorf einen halben Tag die Arbeit (Betriebe stehen)
      toteFaktor: 0.3,         // geht der Kampf trotzdem verloren, fallen Miliz × (Verlust des Dorfs) × diesen Wert …
      toteHoechstens: 3,       // … höchstens so viele Einwohner …
      bleibenMindestens: 4     // … und nie so viele, dass weniger Einwohner als das bleiben (Niederlage ist nie ein Neustart)
    },
    haeuser: {                 // „In die Häuser“: der Kampf ist sofort verloren, niemand stirbt mehr
      verlust: 0.3             // von den Kampfverlusten der Soldaten bis dahin sterben so viele (Niederlage im Kampf: 0,5)
    }
  },

  /* ---------- Verteidigungswert des Dorfes ---------- */
  verteidigung: {
    milizGrund: 2,             // jedes Dorf wehrt sich ein wenig …
    milizJeEinwohner: 0.2,     // … mit Knüppeln und Mistgabeln
    turm: 4,                   // je fertigem Wachturm
    mauerOffen: 0.1,           // je Mauerstück, solange der Ring nicht geschlossen ist …
    mauerOffenHoechstens: 3,
    graben: 0.2,               // je Grabenstück …
    grabenHoechstens: 4,
    ringGrund: 4,              // geschlossener Ring um das Forum: so viele Punkte …
    ringFaktor: 1.4,           // … und Soldaten verteidigen so viel stärker
    steinRingGrund: 8,         // dasselbe, wenn der Ring überwiegend aus Steinmauer besteht
    steinRingFaktor: 1.7,
    verstaerktRingGrund: 12,   // Dorf-Ausbau: Ring überwiegend aus verstärkter Steinmauer (ab Forum 7)
    verstaerktRingFaktor: 2,
    falle: 0.3,                // je Stück Fallen (ab Forum 4) …
    fallenHoechstens: 6,       // … höchstens so viel; eine Balliste zählt wie zwei Türme (daten/gebaeude.js: turm)
    wenigWachenUnter: 3        // Tipp 'wenig-wachen' bei weniger Soldaten
  },

  /* ---------- Eigene Feldzüge (KONZEPT 6.2–6.5) ---------- */
  feldzug: {
    abForum: 2,                // Weltkarte und Angriffe ab Forum 2
    brotJeSoldatUndTag: 1,     // Proviant für den Hinweg …
    winterFaktor: 2,           // … im Winter doppelt
    proviantMindest: 0.6,      // ganz ohne Proviant kämpft die Armee mit diesem Anteil ihrer Kraft
    herrHilfe: 0.2,            // gehört das Ziel zu einem Reich, schickt der Herr diesen Anteil seiner Stärke zur Hilfe
    zangeMindestSoldaten: 10,  // darunter ist die Zange schlecht
    zangeZuWenig: -0.25,
    bonusSpanne: [-0.4, 0.5],  // Summe aller Zu- und Abschläge aus Formation und Merkmalen bleibt in dieser Spanne
    verlustSieg: 0.6,          // Anteil der Kampfverluste, der wirklich stirbt (Rest: verwundet, kommt heim) …
    verlustNiederlage: 0.8,    // … bei einer Niederlage
    gegnerSchwaechungSieg: 0.5, // Stärke des besiegten Volks (× Faktor)
    tributLoyalitaet: 60,      // Loyalität eines frisch unterworfenen Volks
    beuteMuenzen: 0.6,         // Beute: Stärke des Volks × diesen Wert an Münzen …
    beuteTribut: 2,            // … und so viele Jahreszeiten seines Tributs
    spanneVon: 0.8,            // ohne Späher sieht man die Stärke nur als Spanne (× Faktor) …
    spanneBis: 1.25,
    /* Der sichtbare Kampf (welt/kampf.js Gefecht, ui/kampfschirm.js): Reserve und Rückzug, je einmal */
    reserveAnteil: 0.34,       // Vorschlag: so viel der Armee bleibt als Reserve zurück (abgerundet, einstellbar)
    reserveFrischJeRunde: 0.45, // die Reserve trifft auf müde Verteidiger: je gekämpfter Runde so viel stärker …
    reserveFrischHoechstens: 0.9, // … höchstens so viel
    reserveSelbstNach: 2,      // wird sie nie gerufen, greift sie nach so vielen Runden von selbst ein (oder wenn die Front bricht).
                               // Gemessen (4000 Läufe, gleiche Stärke, Reserve ein Drittel): ohne Reserve 50 %, gerufen nach
                               // Runde 1 63 %, nach Runde 2 62 %, nie gerufen 62 % (doku/militaer.md)
    verlustRueckzug: 0.4,      // Anteil der Kampfverluste, der bei einem geordneten Rückzug stirbt (Niederlage: verlustNiederlage)
    chanceGut: 0.95,           // ohne Späher: eigene ≥ obere Grenze der Schätzung × chanceGut → 'gut' (die Grenze liegt meist über der Wahrheit)
    chanceGutErkundet: 1.1,    // mit Späher ist die Stärke genau bekannt: erst ab 1,1-fach 'gut' (gewinnt rund drei von vier Kämpfen)
    chanceSchlecht: 1.0,       // ohne Späher: eigene < untere Grenze × chanceSchlecht → 'schlecht', sonst 'offen'
    chanceSchlechtErkundet: 0.85   // mit Späher: knapp unterlegen gewinnt man noch jeden zweiten Kampf, 'schlecht' erst darunter (dann 15 %)
  },

  /* ---------- Drei Gruppen und vier Seiten (KONZEPT 13.4, welt/kampf.js gruppenWerte) ---------- */
  gruppen: {
    zweiFronten: 0.05,         // Vorhut und Hauptheer an verschiedenen Seiten: beide so viel stärker (ohne Späher, im Schnitt) …
    frontMindestLeute: 5,      // … wenn beide mindestens so viele Mann haben; eine kleinere Gruppe wird aufgerieben:
    aufgerieben: -0.25,        //     so viel schwächer, und die andere bekommt keinen Zuschlag
    seiteSchwach: 0.8,         // je Siedlung eine schwache Seite (Verteidigung × 0,8) …
    seiteStark: 1.2,           // … eine starke (× 1,2), zwei normale (× 1)
    /* Vorhersage, wenn der Späher die Aufstellung der Wachen kennt (stadt.lagen; gemessen, doku/kampf-15.md):
       grund = für jeden Plan, schwach = hebt die schwache Seite auf, front = Zuschlag für zwei Fronten abseits der
       schwachen Seite, ruecken = Zuschlag, wenn die Reserve an einer Seite wartet, an der sonst niemand angreift */
    lagen: {
      verteilt:  { grund: 1, schwach: 1, front: 0, ruecken: 0 },
      bewacht:   { grund: 1, schwach: 0.8, front: 0.2, ruecken: 0 },
      leibwache: { grund: 0.9, schwach: 1, front: 0, ruecken: 0.2 }
    }
  },

  /* ---------- Späher (KONZEPT 13.4) ---------- */
  spaeher: {
    brot: 5,                   // kostet so viel Brot …
    tempo: 2,                  // … und ist so viel schneller als eine Armee (Reisetage ÷ tempo, je Weg mindestens ein halber Tag)
    mindestTage: 0.5,
    sichtTage: 6               // nach der Rückkehr so viele Tage genaue Stärke und alle vier Seiten
  },

  /* ---------- Kampfmodell (welt/kampf.js) ---------- */
  kampf: {
    runden: 4,                 // so viele Kampfrunden höchstens (dazu Anfang und Ende: 4–6 Schritte im Verlauf)
    hieb: 0.22,                // je Runde verliert eine Seite so viel × Stärke des Gegners
    rundenStreuung: 0.15,      // ± Zufall je Runde
    glueck: 0.15,              // ± Tagesform je Seite (einmal je Kampf): so bleibt ein knapper Kampf offen
    abbruchUnter: 0.3          // fällt eine Seite unter diesen Anteil ihrer Anfangsstärke, ist der Kampf vorbei
  },

  /* ---------- Kampf auf dem Raster (KONZEPT 15.3, welt/stadtkampf.js; Regeln in Klartext: doku/kampf-15.md) ----------
     Orte in Kacheln, Zeiten in Sekunden des Kampfs. Kraft = dieselben Punkte wie oben. */
  stadt: {
    runden: 7,                 // ein Kampf dauert höchstens so viele Runden zu 10 Sekunden, dann ziehen die Angreifer ab
    tempo: 1.35,               // ein Trupp geht so viele Kacheln je Sekunde
    hieb: 0.065,               // im Nahkampf nimmt ein Trupp dem Gegner je Sekunde so viel × seine eigene Kraft
    fernHieb: 0.55,            // Schützen treffen aus der Ferne mit diesem Anteil …
    wurf: 1.9,                 // … Verteidiger werfen so weit über die Mauer …
    wurfHieb: 0.5,             // … mit diesem Anteil
    nah: 1.35,                 // so nah muss ein Trupp zum Schlagen heran …
    greif: 0.9,                // … und so nah an ein Gebäude
    sicht: 2.4,                // Angreifer lassen sich auf Feinde ein, die so nah sind …
    amWeg: 1.6,                // … und auf Gebäude, die höchstens so weit neben ihrem Weg stehen
    nurForum: 4,               // näher als so viele Kacheln am Forum plündern sie nichts mehr: sie wollen das Forum
    hoechstensAmHaus: 3,       // so viele Trupps plündern zugleich ein Gebäude, die anderen gehen weiter
    platz: 4,                  // so viele Trupps haben auf einer Kachel Platz …
    brescheplatz: 2,           // … in einer Bresche nur so viele
    wachLeine: 5,              // bevor Alarm ist, laufen Wachen nur so weit von ihrem Posten weg
    wandLeine: 8,              // Dorf mit offenem Ring: Solange das angegriffene Tor steht, laufen Soldaten nur so weit (nicht ums Dorf herum)
    faelltUnter: 0.12,         // ein Trupp fällt, wenn ihm weniger als dieser Teil seiner Kraft bleibt
    /* Bauten */
    bauHieb: 1,                // je Punkt Kraft und Sekunde verliert ein Bau so viele Haltepunkte
    anteilAmBau: 0.35,         // Wegsuche: mit diesem Teil der Truppe rechnen die Angreifer beim Einreißen
    umweg: 6,                  // Wegsuche: durch ein Haus geht niemand gern (so viele Kacheln Umweg lieber)
    mauerUmweg: 3,             // … und ein Tor ist ihnen lieber als die Mauer daneben
    halt: { palisade: 26, tor: 22, steinmauer: 60, verstaerkt: 95, wachturm: 34, balliste: 46, haus: 9, feld: 6, lager: 20, forum: 90 },
    grabenTempo: 0.4,          // im Graben geht man so viel langsamer …
    grabenHieb: 0.8,           // … schlägt schwächer zu …
    grabenWunde: 1.2,          // … und wird stärker getroffen
    brescheHieb: 0.75,         // in einer Bresche (gefallenes Tor, gefallene Mauer) schlägt ein Angreifer so viel schwächer zu …
    brescheWunde: 1.25,        // … und wird so viel stärker getroffen
    grabenKosten: 1,           // Wegsuche: so viele Kacheln Umweg ist ein Graben wert
    falleSchaden: 0.9,         // eine Falle trifft den ersten Trupp, der darauf tritt, mit so viel Kraft (einmal je Kampf)
    turmHieb: 0.045,           // ein Turm trifft je Sekunde mit so viel × seine Punkte (verteidigung.turm) …
    turmWeit: 5.5,             // … so weit (Kacheln von seiner Mitte) …
    ballisteWeit: 8,           // … eine Balliste weiter
    /* Was die Einheiten besonders können (Kraft aus daten/einheiten.js) */
    einheiten: {
      bogenschuetze: { fern: 5, hieb: 1 }, schuetze: { fern: 5, hieb: 0.9 }, speertraeger: {}, legionaer: { pfeil: 0.9, bau: 1.1 },
      reiter: { tempo: 1.6, bau: 0.6 }, streitwagen: { tempo: 1.5, bau: 0.6 }, elefant: { tempo: 0.8, bau: 2 },
      rammbock: { tempo: 0.75, bau: 5, pfeil: 0.6, hieb: 0.4 }, katapult: { tempo: 0.7, bau: 3, bauFern: 7, hieb: 0.4 }
    },
    /* Was die Formationen unterwegs ausmachen (gegen Merkmale: FORMATIONEN unten) */
    formationen: {
      linie: {}, keil: { pfeil: 1.05, bau: 1.4 }, schildkroete: { pfeil: 0.7, tempo: 0.7, hieb: 0.88 }, zange: {}, aufgeloest: { pfeil: 0.8, tempo: 1.1, hieb: 0.88 }
    },
    /* Sturm auf eine fremde Stadt */
    reserveFrisch: 0.35,       // je Runde, die sie wartet, ist die Reserve so viel stärker, sobald sie eingreift …
    reserveFrischHoechstens: 0.7,   // … höchstens so viel
    truppsArmee: 20,           // die ganze Armee läuft in höchstens etwa so vielen Trupps
    mass: 20,                  // die Haltepunkte der Stadt gelten für einen Gegner dieser Stärke; stärkere bauen fester
    sitzHalt: 1,               // der Sitz des Anführers hält so viel wie ein Forum × diesen Wert
    seitenHalt: { schwach: 0.8, normal: 1, stark: 1 },     // Mauer und Tor je Seite …
    /* Wo die Wachen einer Stadt stehen (der Späher verrät es): je Aufstellung passt ein anderer Plan.
       wachen = Gewicht je Seite, leibwache = Anteil am Sitz des Anführers */
    lagen: {
      verteilt:  { wachen: { schwach: 0.8, normal: 1, stark: 1 }, leibwache: 0.3 },     // überall gleich → alles auf die schwache Seite
      bewacht:   { wachen: { schwach: 3, normal: 0.65, stark: 0.7 }, leibwache: 0.2 },   // die schwache Seite ist voller Wachen → zwei Fronten
      leibwache: { wachen: { schwach: 0.8, normal: 1, stark: 1 }, leibwache: 0.5, ausfall: 1 }   // die Besten stehen am Sitz und stürmen zur ersten
                               // Bresche (ausfall = wie kräftig sie dabei zuschlagen) → Reserve von einer anderen Seite, dort ist dann niemand mehr
    },
    rueckenHieb: 0.7,          // Ausfall, und die Reserve kommt von einer anderen Seite: Die Wachen haben den Feind im Rücken (× so viel)
    bindLeine: 4,              // zwei Fronten: Wachen, die die Vorhut beschäftigt, laufen höchstens so weit von ihrem Posten weg
    krieger: 0.86,             // alle Völker zusammen: so stark sind ihre Krieger, gemessen an daten/staedte.js HAENDE. So gewählt,
                               // dass die Vorhersage im Planer stimmt (1,25-fach überlegen: neun von zehn Stürmen gelingen)
    stadtTurm: 0.42,           // Türme einer fremden Stadt schießen so stark wie ein Wachturm × diesen Wert
    besatzung: 24,             // so viele Trupps verteidigen die Stadt
    leibwacheLeine: 9,         // die Leibwache bleibt so nah am Sitz des Anführers
    alarm: 9,                  // Sekunden, bis die Wachen der anderen Seiten herbeilaufen …
    alarmZwei: 26,             // … bei zwei Fronten wissen sie lange nicht, wohin
    zweiFrontenHieb: 0.75,     // … alle in der Stadt (auch die Türme) schlagen so viel schwächer zu …
    zweiFrontenBau: 1.4,       // … und Tore und Mauern fallen so viel schneller, weil weniger Leute dahinter stehen
    /* Überfall auf das Dorf */
    kraftJeTrupp: 1.6,         // ein Trupp der Angreifer hat etwa so viel Kraft (höchstens truppsHoechstens Trupps)
    truppsHoechstens: 26,
    dorfMauer: 2.6,            // deine eigenen Mauern und Tore halten so viel mehr aus als oben steht …
    torAnteil: 0.85,           // … ein Tor hält diesen Teil der Mauer daneben (mindestens „tor“) …
    dorfWurf: 0.7,             // … von der eigenen Mauer wird kräftiger geworfen (statt wurfHieb) …
    dorfWurfWeit: 3.4,         // … und weiter (statt wurf) …
    dorfDeckung: 0.4,          // … und wer dahinter steht, den treffen Pfeile nur noch so stark
    dorfHieb: 1.2,             // wer sein Zuhause verteidigt, schlägt so viel kräftiger zu
    milizLeine: 13,             // die Bürger laufen vom Forum höchstens so weit weg (bei „Alle an die Mauer“ überallhin)
    fliehtUnter: 0.3,          // bleibt den Angreifern weniger als dieser Teil ihrer Kraft, fliehen sie
    pluenderZeit: 10,          // ist niemand mehr da, der sich wehrt, plündern sie noch so viele Sekunden
    haeuserZeit: 12            // „In die Häuser“: so lange nehmen sie draußen mit, was sie erreichen
  },

  /* ---------- Tribut und Loyalität (KONZEPT 5.3) ---------- */
  tribut: {
    loyalitaetJeTag: -1,       // Loyalität sinkt je Tag …
    starkJeTag: 1.5,           // … und steigt so viel, wenn deine Armee stark genug ist:
    starkAb: 0.7,              //     Angriffswert aller deiner Soldaten ≥ Stärke des Volks × starkAb
    warnungUnter: 20,          // darunter: Vorwarnung (Rebellion droht)
    hoechstens: 100
  },

  berichteHoechstens: 20       // so viele Berichte bleiben gespeichert
};

/* Merkmale der Völker: Wirkung auf ihre Verteidigung (× Faktor). Was Formationen und Einheiten dagegen
   ausrichten, steht bei FORMATIONEN und in daten/einheiten.js (gegen). */
export const MERKMALE = {
  mauern:      { verteidigung: 1.2 },   // Stadtmauern, Hügelfestungen – der Keil bricht durch
  berge:       { verteidigung: 1.15 },  // Bergfestungen
  wald:        { verteidigung: 1.1 },   // Hinterhalte im Wald – die Zange verliert sich
  viele:       { verteidigung: 1 },     // viele Krieger – aufgelöst ist schlecht, die Zange gut
  reiter:      { verteidigung: 1 },     // Reiter – Speerträger gut, Schildkröte und Keil schlecht
  bogen:       { verteidigung: 1 },     // Bogenschützen – die Schildkröte hält
  phalanx:     { verteidigung: 1.05 },  // Speerwall – die Zange umgeht ihn
  elefanten:   { verteidigung: 1.05 },  // Kriegselefanten – aufgelöst ausweichen
  streitwagen: { verteidigung: 1 },     // Streitwagen – aufgelöst ausweichen
  wueste:      { verteidigung: 1 }      // Wüste – ein Reisetag mehr (daten/voelker.js reisetage)
};

/* Die fünf Formationen (KONZEPT 6.3). gegen = Zu- oder Abschlag auf den Angriff gegen Völker mit dem Merkmal.
   Mehrere Merkmale zählen zusammen. Die Zange braucht dazu genug Soldaten (feldzug.zangeMindestSoldaten). */
export const FORMATIONEN = {
  linie:        { gegen: {} },
  keil:         { gegen: { mauern: 0.3, berge: 0.1, reiter: -0.2, elefanten: -0.15, viele: -0.1 } },
  schildkroete: { gegen: { bogen: 0.3, mauern: 0.1, reiter: -0.3, streitwagen: -0.2, elefanten: -0.1 } },
  zange:        { gegen: { phalanx: 0.35, viele: 0.15, reiter: -0.1, wald: -0.25, berge: -0.15 } },
  aufgeloest:   { gegen: { elefanten: 0.35, streitwagen: 0.3, bogen: 0.1, wald: 0.15, viele: -0.25, phalanx: -0.2, reiter: -0.1 } }
};

export const FORMATION_IDS = Object.keys(FORMATIONEN);
