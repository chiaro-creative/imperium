/* Zahlen zu Diplomatie und Rivale (KONZEPT 14.1, 14.2). Logik: welt/diplomatie.js, welt/rivale.js.
   Alle Dauern in Spieltagen (ein Tag = 4 Minuten, ein Jahr = 24 Tage). Zahlen hier ändern, nicht im Code.
   Gemessen mit dem Probespieler (doku/diplomatie.md): so abgestimmt, dass ein ganzes Spiel bis „Welt geeint“
   etwa 12 bis 14 Stunden dauert und spät nicht mehr Zehntausende Münzen ungenutzt liegen. */

export const DIPLOMATIE = {
  abForum: 2,                 // wie die Weltkarte: vorher gibt es niemanden, dem man schenken könnte
  hoechstens: 100,            // Gunst 0 … 100, Start 0
  verfallJeTag: 2,            // so viel Gunst geht jeden Morgen verloren
  suchtFaktor: 2,             // was das Volk „sucht“ (daten/voelker.js handel.sucht), zählt doppelt
  /* Preis eines Gunstpunkts in Münz-Wert: Stärke des Volks × preisJeStaerke, mindestens preisMindest.
     Etrusker (21) ≈ 10 Münzen je Punkt, Gallier (60) ≈ 30, Perser (225) ≈ 112. Abgestimmt mit dem Probespieler (doku/diplomatie.md). */
  preisJeStaerke: 0.5,
  preisMindest: 2,
  geschenkHoechstens: 30,     // so viel Gunst bringt ein einzelnes Geschenk höchstens (mehr nimmt das Volk nicht an)
  /* Schwelle für ein Bündnis: grund + Stärke × jeStaerke − jeNachbar je tributpflichtigem Nachbarn über den
     nötigen hinaus, gerundet, zwischen min und max. Etrusker früh ≈ 44, Gallier ≈ 52, Perser ≈ 85 (weniger mit mehr Nachbarn). */
  schwelleGrund: 40,
  schwelleJeStaerke: 0.2,
  schwelleJeNachbar: 8,
  schwelleMin: 25,
  schwelleMax: 90,
  nachbarnNoetig: 2,          // so viele Nachbarn müssen dir Tribut zahlen (dein Dorf zählt als einer)
  friedenAb: 30,              // ein feindliches Volk wird ab dieser Gunst neutral („Frieden“) – und bleibt es, solange
                              // die Gunst so hoch ist
  buendnisLoyalitaet: 60,     // Loyalität eines neuen Verbündeten (wie nach einem Sieg)
  befreitGunst: 30            // fällt der Rivale, bekommen seine Untertanen so viel Gunst dazu
};

export const RIVALE = {
  /* Große, ferne Völker; keines grenzt an dein Dorf (Test). Gewählt wird fest aus der Saat der Welt. */
  kandidaten: ['karthager', 'makedonen', 'aegypter', 'armenier', 'skythen', 'perser'],
  abTag: 24,                  // ab dem zweiten Jahr …
  abstandTage: 7,             // … unterwirft er alle so viele Tage einen Nachbarn seines Reichs, den schwächsten zuerst
  untertanenHoechstens: 6,    // mehr nicht – auch nicht über Drohungen; ist sein Reich voll, wartet er, bis du ihm eines nimmst
  ueberlegen: 1.3,            // sein Reich (Stärke wie bei den KI-Reichen) muss so viel stärker sein als das Opfer
  staerkeJeUntertan: 0.05,    // seine Hauptstadt wächst mit jedem Untertan um so viel ihrer Startstärke
  drohAbTag: 48,              // ab dem dritten Jahr greift er nach deinen Tributpflichtigen an seiner Grenze …
  drohAbstandTage: 10,        // … höchstens alle so viele Tage (die Drohung selbst: welt.js, drei Tage Warnung)
  schonTage: 24,              // ein Volk, das du ihm abgenommen hast, lässt er so viele Tage in Ruhe (ein Jahr)
  meldungAbstandTage: 2,      // er meldet sich höchstens einmal in so vielen Tagen
  meilensteine: [1, 3, 5],    // bei so vielen Untertanen meldet er sich (dazu: Drohung, Raub, Fall)
  andereReicheHoechstens: 2   // die zufälligen KI-Reiche daneben bleiben klein (statt WELT.ki.untertanenHoechstens)
};

/* Die Anführer der möglichen Rivalen: eigene Erfindungen, keine historischen Personen. Das Bild zeichnet
   grafik/anfuehrer.js aus kopf, haut, bart und kleid. */
export const ANFUEHRER = {
  karthager: { name: 'Admonbal', beiname: 'der Reeder', kopf: 'muetze', haut: 'mittel', bart: 'N', kleid: 'v' },
  makedonen: { name: 'Doriskos', beiname: 'Langspeer', kopf: 'helm', haut: 'hell', bart: 'n', kleid: 'm' },
  aegypter: { name: 'Nebetmeri', beiname: 'Herrin der beiden Ufer', kopf: 'tuch', haut: 'dunkel', bart: null, kleid: 'W' },
  armenier: { name: 'Tirvan', beiname: 'vom Hohen Pass', kopf: 'pelz', haut: 'hell', bart: 'N', kleid: '7' },
  skythen: { name: 'Saulka', beiname: 'die Steppenreiterin', kopf: 'haube', haut: 'hell', bart: null, kleid: '8' },
  perser: { name: 'Vardosch', beiname: 'der Unerbittliche', kopf: 'tiara', haut: 'mittel', bart: 'x', kleid: 'u' }
};
