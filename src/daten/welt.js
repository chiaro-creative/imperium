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
    pluenderGrund: 0.08,       // so viel jeder Ware wird geplündert …
    pluenderLager: 0.12,       // … mehr, wenn ein Lager (oder das Forum) beschädigt wurde …
    pluenderKlar: 0.05,        // … mehr bei klarer Niederlage …
    pluenderHoechstens: 0.25,  // … aber nie mehr als 25 %
    schutzGrund: 10,           // diese Menge jeder Ware ist immer sicher …
    schutzJeLager: 15,         // … dazu so viel je unbeschädigtem Lagergebäude
    schadenTakte: 2400,        // beschädigte Gebäude stehen so lange still (1 Spieltag), dann sind sie repariert
    getroffenGrund: 1,         // so viele Gebäude trifft es mindestens …
    getroffenJeUnterlegen: 8,  // … plus so viele × (1 − Verhältnis) …
    getroffenHoechstens: 8,    // … höchstens so viele
    klarUnter: 0.5,            // Verhältnis Verteidigung/Angriff darunter = klare Niederlage: auch Innenliegendes trifft es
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
    turmSchutz: 5,             // Gebäude bis zu so vielen Kacheln um einen Wachturm gelten als geschützt …
    turmSchutzWert: 6,         // … und rücken in der Reihenfolge der Treffer so weit nach innen
    kaserneSchutz: 4,          // dasselbe um die Kaserne
    kaserneSchutzWert: 3,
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
    reserveAllein: 1,          // ohne Zuschauer ruft die Armee die Reserve nach so vielen Runden selbst
    verlustRueckzug: 0.4,      // Anteil der Kampfverluste, der bei einem geordneten Rückzug stirbt (Niederlage: verlustNiederlage)
    chanceGut: 0.95,           // eigene ≥ obere Grenze × chanceGut → 'gut' …
    chanceSchlecht: 1.0        // … eigene < untere Grenze × chanceSchlecht → 'schlecht', sonst 'offen'
  },

  /* ---------- Drei Gruppen und vier Seiten (KONZEPT 13.4, welt/kampf.js gruppenWerte) ---------- */
  gruppen: {
    zweiFronten: 0.15,         // Vorhut und Hauptheer an verschiedenen Seiten: beide so viel stärker …
    frontMindestLeute: 5,      // … wenn beide mindestens so viele Mann haben; eine kleinere Gruppe wird aufgerieben:
    aufgerieben: -0.25,        //     so viel schwächer, und die andere bekommt keinen Zuschlag
    seiteSchwach: 0.8,         // je Siedlung eine schwache Seite (Verteidigung × 0,8) …
    seiteStark: 1.2            // … eine starke (× 1,2), zwei normale (× 1)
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
