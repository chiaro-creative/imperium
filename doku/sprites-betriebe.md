# Grafik der Betriebe ab Forum 4 und neue Waren-Symbole

Stand 15.12.2026, Zweig `bau-sprites1`.

## Was es gibt

| Typ | Größe | Datei | Variante | Bewegung im Betrieb | Nachtlicht |
|---|---|---|---|---|---|
| `weide` | 4×4, flach | `src/grafik/sprites/gruppe-e.js` | `'r' + g.rezept` (r0 Rinder, r1 Schafe, r2 Pferde, r3 Milchkühe) | Tiere grasen immer (2–3 Haltungen) | – |
| `gerberei` | 2×2 | gruppe-e.js | `'an'` / `''` | Rührstock kreist in der runden Lohgrube, Blasen | Fenster |
| `weberei` | 2×2 | gruppe-e.js | `'an'` / `''` | Schiffchen läuft, Tücher wehen | Werkstatt |
| `kaeserei` | 2×2 | gruppe-e.js | – | Rauch aus dem Schlot | Fenster |
| `garumsiederei` | 2×2 | gruppe-e.js | – | Blasen in den Bottichen, zwei Fliegen | Tor |
| `salbenkueche` | 2×2 | gruppe-e.js | – | Glut und Dampf am Kupferkessel | Fenster, Herd nur im Betrieb |
| `muenzpraegerei` | 2×2 | gruppe-e.js | `'an'` / `''` | Hammer schlägt, Funke am Prägestock | Tor |
| `haus` Stufe 3 | 3×3 | `src/grafik/sprites/gruppe-a.js` (`haus3`) | `a0` Laden links, `a1` Laden rechts, `a2` Säulenvorbau | – | zwei Fenster oben, Laden/Tür unten |

Alle zeichnen nur mit `fillRect` und Farben aus `palette.js`, Licht von rechts oben, Schatten macht `licht.js`.
Die Werkstätten haben Rezepte, also **kein** `eigeneStufen`; ab Stufe 2 setzt das Register die Wimpel.

## Schnittstellen

- Registrierung wie in den anderen Gruppen: `registriereGebaeude(typ, { hoehe, rand, zeichne, variante, animation, licht })`.
- **Weide:** `variante(geb)` liest `geb.rezept` (begrenzt auf 0–3) bei jedem Bild; ein Wechsel der Wahl zeigt also sofort andere Tiere.
  Das feste Bild im Spiel (`'rN'`) enthält Zaun, Unterstand, Tränke und Zubehör der Art, **keine** Tiere; die Tiere zeichnet
  `animation(c, geb, t)` – auch ohne Hirte, denn eine leere Weide sähe kaputt aus. Zahl der Tiere je Stufe:
  Rinder 3/5/7, Schafe 4/6/8, Pferde 3/4/6, Milchkühe 3/5/7. Ohne `r` (`'0'`–`'3'` oder `''`) stehen die Tiere im festen Bild
  (für Baumenü und Prüfseiten).
- **Werkstätten:** `laeuft(geb, z)` = `betriebZustand(z, geb).laeuft`; ist `z` leer (Prüfseite, Baumenü), gilt der Betrieb als laufend.
- **Bausteine:** gruppe-e.js enthält eine Kopie der Helfer aus gruppe-c.js (Abschnitt „1. Helfer“ bis vor „5. Gebäude“), damit keine
  fremde Datei Exporte bekommen muss. Ändert jemand die Helfer in gruppe-c, laufen die Kopien auseinander – stört nicht, ist aber zu wissen.
- **Symbole:** `src/grafik/symbol-karten.js`, Block „Waren ab Forum 4“: `werkzeug`, `milch`, `kaese`, `fisch`, `garum`, `duftoel`
  (16×16, Umriss setzt `symbole.js`). Der alte Block mit den Leihgaben ist gelöscht.

## Prüfen

- Prüfseite: `pruef/sprites-e.html`, Angaben in der Adresse:
  `typ=a,b,c` · `alt=baeckerei,schmied` (alte Bauten in eigener Reihe) · `stufe=1,2,3` · `variante=r0,r1` · `t=0.2,1.3` (Bewegung) ·
  `nacht=1` · `bau=1` (Baustellen) · `reihe=1` · `zoom=3` · `figur=0` · `grund=…`.
  Beispiel: `pruef/sprites-e.html?typ=weide&stufe=3&variante=0,1,2,3&t=2`.
- Im Spiel: `?pruef&szene=betriebe8&takte=300&x=24&y=34` (Forum 8, alle neuen Betriebe in Stufe 1–3, vier Weiden, Häuser Stufe 3).
- Tests: `test/sprites-e.test.js`.
