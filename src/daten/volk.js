/* Zahlen zu den Einwohnern: Tagesablauf, Gehen, Arbeit, Zuzug, Wegzug und die drei Bedürfnisse.
   Startwerte – die Balance darf alle Zahlen ändern. Dauern in Takten (10 Takte = 1 Sekunde, 2400 = 1 Spieltag),
   Tageszeiten als Anteil des Tages (0 = Sonnenaufgang, 0,75 = Beginn der Nacht). */

export const VOLK = {

  /* ---------- Gehen ---------- */
  gehen: {
    tempo: 2,                  // Weltpixel je Takt auf Wiese (= 20 Weltpixel je Sekunde); auf Straßen × REGELN.wegTempo
    streuung: 0.12,            // jeder geht bis zu so viel schneller oder langsamer (nicht alle im Gleichschritt)
    unzufriedenTempo: 0.7      // Unzufriedene (unter REGELN.unzufriedenAb) schlurfen mit diesem Anteil
  },

  /* ---------- Wegsuche: Kosten je Kachel (kleiner = lieber). 0 gibt es nicht, gesperrt ist gesperrt. ---------- */
  wegsuche: {
    kostenWeg: 1,              // Straße, Tor, Marktplatz
    kostenWiese: 2.2,          // Wiese im Baufeld: Umweg über die Straße lohnt sich bis gut zur doppelten Länge
    kostenWildnis: 3,          // außerhalb des Baufelds
    kostenBeet: 9,             // Blumenbeet: lieber außen herum (ein Umweg um ein Beet kostet zwei Kacheln Wiese mehr)
    merkPfade: 3000            // so viele gefundene Wege werden höchstens gemerkt
  },

  /* ---------- Tagesablauf (jeder Einwohner würfelt täglich einen eigenen Versatz innerhalb der Spannen) ---------- */
  tag: {
    aufstehSpanne: 0.05,       // morgens verlassen alle innerhalb dieser Spanne das Haus
    feierabend: 0.56,          // ab hier verlassen Arbeiter die Betriebe (nur fürs Auge: die Produktion zählt die Arbeiter den ganzen Tag) …
    feierabendSpanne: 0.06,    // … verteilt über diese Spanne
    heimAb: 0.73,              // ab hier gehen alle nach Hause …
    heimSpanne: 0.07,          // … verteilt über diese Spanne; wer weit weg ist, bricht um seinen Heimweg früher auf
    heimwegUmweg: 1.1,         // Schätzung des Heimwegs: Abstand in Weltpixeln (waagerecht + senkrecht) × diesen Umweg ÷ Gehtempo
    startSpanne: 40,           // Takte: so weit verteilt beginnen neue Figuren mit ihrem ersten Entschluss
    wohnungstauschUm: 0.4,     // um diese Tageszeit tauschen Arbeiter einmal täglich die Wohnung, wenn …
    wohnungstauschAb: 6        // … beide zusammen dadurch mehr als so viele Kacheln kürzer zur Arbeit haben
  },

  /* ---------- Arbeit ---------- */
  arbeit: {
    /* Reihenfolge, in der freie Einwohner offene Arbeitsplätze besetzen: 1 Essen (und der Wirt), 2 Baustoffe, 3 alles andere */
    rang: {
      weizenfeld: 1, muehle: 1, baeckerei: 1, weinberg: 1, kelterei: 1, olivenhain: 1, oelpresse: 1,
      taverne: 1,
      holzfaeller: 2, saegewerk: 2, steinbruch: 2, steinmetz: 2, lehmgrube: 2, ziegelei: 2
    },
    rangSonst: 3,
    /* Diese Betriebe bekommen ihren Arbeiter auch dann, wenn niemand frei ist: Er wechselt aus dem unwichtigsten
       Betrieb (schlechterer Rang). Eine Taverne ohne Wirt bringt kein Vergnügen – ohne Vergnügen zieht niemand zu,
       und ohne Zuzug würde nie jemand frei (das Dorf bliebe stehen). */
    vorziehen: ['taverne'],
    gangAbstand: [220, 520],   // Takte im Betrieb zwischen zwei Gängen zum Lager
    ersterGang: [10, 520],     // wer morgens (oder nach einer Pause) ankommt, geht nach so vielen Takten zum ersten Mal
                               // hinaus – weit gestreut, damit nicht alle im Gleichtakt tragen und dazwischen keiner zu sehen ist
    imLager: [12, 30],         // so lange bleibt ein Träger im Lager
    vorDerTuer: [90, 200],     // steht der Betrieb still, wartet der Arbeiter so lange sichtbar vor der Tür
    amFeld: [110, 260],        // Feldarbeiter bleiben so lange an einer Stelle im Feld …
    feldReihe: 0.7,            // … und gehen danach mit diesem Anteil ein Stück dieselbe Reihe entlang (sonst woandershin im Feld)
    /* Betriebe ohne Rezept: was der Arbeiter aus dem Lager holt (nur fürs Auge), erste vorhandene Ware */
    holt: { taverne: ['wein', 'brot'] },
    abendschicht: ['taverne'], // diese Betriebe haben abends geöffnet: der Arbeiter geht erst zur Nacht heim
    /* Handwerk, das man auch vor dem Haus sieht: statt eines Gangs zum Lager wird manchmal draußen gearbeitet */
    draussen: ['holzfaeller', 'steinbruch', 'lehmgrube', 'saegewerk', 'steinmetz', 'schmied', 'bogner'],
    draussenAnteil: 0.3
  },

  /* ---------- Freizeit ---------- */
  freizeit: {
    stehen: [120, 320],        // so lange bleibt man an einem Treffpunkt
    schlendern: [15, 50],      // kurze Pause nach einem Stück Spaziergang auf der Straße
    inTaverne: [160, 360],     // Besuch in der Taverne (drinnen, unsichtbar)
    spaetInTaverne: [40, 90],  // wer erst zur Schlafenszeit dort ankommt, bleibt nur so kurz
    kurzDaheim: [40, 110],     // tagsüber kurz ins Haus
    bauHelfen: 0.5,            // Anteil der Entschlüsse am Tag „auf einer Baustelle mit anpacken“ (nur Freie, nur fürs Auge) …
    bauHelfer: 2,              // … höchstens so viele je Baustelle …
    amBau: [150, 320],         // … so lange hämmert einer an einer Stelle
    dazustellen: 0.45,         // Anteil der Entschlüsse „zu jemandem stellen, der schon steht“
    taverneAbends: 0.4,        // Anteil der Abend-Entschlüsse „in die Taverne“ (hinein, also unsichtbar)
    heimAbends: 0.12,          // Anteil der Abend-Entschlüsse „gleich nach Hause“
    heimTags: 0.07,            // Anteil der Entschlüsse am Tag „kurz ins Haus“
    plauderAbstand: 34,        // Weltpixel: wer so nah beieinander steht, plaudert
    auswahlTags: 2,            // so viele Stellen einer Art werden gewürfelt, die nächste gewinnt (mehr = kürzere Wege) …
    auswahlAbends: 4,          // … abends zählt der Umweg über den Treffpunkt nach Hause, damit der Heimweg kurz bleibt
    gesellig: 5,               // Kacheln Weg, die man je Person (höchstens 3) mehr in Kauf nimmt, wo schon Leute stehen
    /* Wie gern welche Art von Treffpunkt gewählt wird (zählt nur, wenn es die Art im Dorf gibt).
       strasse = ein Stück spazieren gehen */
    gewicht: { marktplatz: 5, forum: 3, taverne: 2, brunnen: 2, bank: 1.5, tafel: 0.7, strasse: 3 },
    gewichtTaverneAbends: 6    // abends zieht es mehr Leute vor die Taverne
  },

  /* ---------- Soldaten ---------- */
  wache: {
    schichtTakte: 800,         // so lange steht ein Soldat an einem Posten, dann rücken alle einen Posten weiter (Wachwechsel)
    nachtAnteil: 2             // nachts hält jeder n-te Soldat Wache, die anderen schlafen (täglich wechselnd)
  },

  /* ---------- Zuzug und Wegzug ---------- */
  zuzug: {
    ab: 70,                    // Zufriedenheit darüber und ein Wohnplatz frei → Zuzug
    abstand: 600,              // Takte zwischen zwei Zuzügen (¼ Spieltag, Tempo „zügig“ 15.12.2026); die Uhr läuft nur, solange die Bedingung gilt
    streuung: 100,             // ± so viele Takte Zufall
    ersterNach: 300            // der allererste Zuzug kommt schon nach so vielen Takten (früher Erfolg)
  },
  wegzug: {
    unter: 30,                 // Zufriedenheit darunter → Wegzug
    abstand: 4800,             // Takte zwischen zwei Wegzügen (2 Spieltage); der erste nach der halben Zeit
    streuung: 400,
    mindestens: 4              // so viele Einwohner bleiben immer (sonst käme das Dorf nie wieder auf die Beine)
  },

  /* ---------- Bedürfnis Essen ---------- */
  essen: {
    proTag: 1,                 // Mahlzeiten je Einwohner und Spieltag (1 Mahlzeit = 1 Brot)
    winterFaktor: 1.25,        // im Winter so viel mehr (bis 15.12.2026: 1,5 – der Vorrat passte nicht ins Lager)
    weizenJeMahlzeit: 2,       // ohne Brot: so viel Weizen ersetzt eine Mahlzeit …
    /* Seit dem Dorf-Ausbau (15.12.2026) reicht Brot allein nicht mehr für 100: Vorher brachten Wein und Öl nichts,
       sobald Brot da war, wurden aber trotzdem verbraucht. Jetzt: Brot 80, mit Wein 90, mit Wein und Öl 100. */
    brotWert: 80,              // Bedürfnis Essen, wenn es Brot gibt
    getreideWert: 50,          // … und wenn es nur Getreide oder Fisch gibt (halb erfüllt)
    fischJeMahlzeit: 1,        // ohne Brot: so viel Fisch ersetzt eine Mahlzeit (wird vor dem Weizen gegessen, zählt wie Getreide)
    weinBonus: 10,             // Zugabe, solange Wein ausgeschenkt wird (Höchstwert bleibt 100)
    oelBonus: 10,
    weinProTag: 0.2,           // Verbrauch je Einwohner und Spieltag, solange vorhanden
    oelProTag: 0.15,
    knappTage: 1,              // reicht das Brot für weniger Tage, gilt es als knapp (nur Hinweis)
    /* Hunger: Fällt das Bedürfnis Essen unter hungerAb, kann der Gesamtwert höchstens hungerDeckel erreichen –
       sonst hielten Sicherheit und Vergnügen ein hungerndes Dorf immer über der Wegzug-Grenze (0 + 100 + 20) / 3 = 40.
       So führt anhaltender Hunger (rund zwei Tage ohne jedes Essen) zu langsamerer Arbeit und Wegzug. 100 = aus. */
    hungerAb: 20,
    hungerDeckel: 25
  },

  /* ---------- Luxus (KONZEPT 13.2) ----------
     Jede Luxusware, von der mindestens „genug“ im Lager liegt, hebt die Zufriedenheit (den Gesamtwert, nicht ein
     einzelnes Bedürfnis) um „punkte“, zusammen höchstens „hoechstens“. Solange sie wirkt, wird sie gegessen:
     proTag je Einwohner und Spieltag (60 Einwohner: 3 je Tag – eine halbe Käserei). */
  luxus: {
    waren: ['kaese', 'garum', 'duftoel'],
    punkte: 4,
    hoechstens: 12,
    genug: 1,
    proTag: 0.05
  },

  /* ---------- Bedürfnis Sicherheit ---------- */
  sicherheit: {
    proEinwohner: 1,           // so viele Sicherheitspunkte braucht das Dorf je Einwohner
    grund: 10,                 // so viele Punkte hat jedes Dorf von selbst: ein kleines Dorf ist ohne Mauer sicher.
                               // Solange es weder Kaserne noch Mauern gibt (Forum 1), vermisst niemand Schutz: dann zählt 100
    gutAb: 70, schlechtUnter: 50
  },

  /* ---------- Bedürfnis Vergnügen ---------- */
  vergnuegen: {
    dekoMax: 20,               // höchstens so viele Punkte bringt Deko insgesamt
    gutAb: 70,                 // ab diesem Wert gilt das Vergnügen als gut (Grund „vergnuegen-gut“)
    hausGut: 40,               // ein Haus mit weniger Vergnügen im Umkreis zählt als „ohne Vergnügen“ (das Forum allein reicht nicht)
    vorTaverne: 60,            // solange es noch keine Taverne geben kann (Forum 1), vermisst sie niemand: so viel zählt jedes Haus dazu
    ohneHaeuser: 50            // Wert, solange es gar kein Haus gibt
  },

  /* ---------- Miete (KONZEPT 15.1, dorf/miete.js) ----------
     Jeden Morgen zahlt jedes bewohnte Haus: jeStufe[Stufe − 1] Münzen, anteilig nach belegten Plätzen, mal Laune.
     Laune: unter wegzug.unter nichts, dann gerade ansteigend bis 1 bei „voll“ und weiter bis „hoechstens“ bei 100. */
  miete: {
    jeStufe: [2, 3, 4, 5, 6, 7],
    launeUnten: 0.5,           // gerade über der Wegzug-Grenze
    voll: 70,                  // ab dieser Zufriedenheit die volle Miete (wie der Zuzug) …
    hoechstens: 1.25           // … und bei 100 so viel mehr
  },

  /* ---------- Anzeige ---------- */
  zufriedenheit: {
    rechneAlle: 10,            // Takte zwischen zwei Rechnungen (1 Sekunde)
    steigt: 0.3,               // um so viele Punkte je Rechnung steigt ein Bedürfnis höchstens …
    faellt: 0.2,               // … und fällt es höchstens (langsamer, damit ein Engpass nicht sofort durchschlägt)
    wertTempo: 0.4,            // der Gesamtwert folgt dem Mittel der drei Bedürfnisse höchstens so schnell
    trendAb: 2,                // ab diesem Abstand zum Sollwert zeigt der Trend nach oben oder unten
    meldeAbstand: 2400         // Meldungen zum Essen (Brot knapp, Brot aus, nichts mehr da) kommen höchstens so oft
  }
};
