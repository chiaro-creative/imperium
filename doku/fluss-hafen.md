# Fluss und Hafen im Dorf (KONZEPT 13.7)

Stand 15.12.2026, Zweig `bau-fluss`.

## Wo liegt was

| | Kacheln | Weltpixel |
|---|---|---|
| Karte | 0–51 × 0–51 (KARTE = 52) | 0–1663 |
| Uferreihe (begehbar, gehört zur Karte) | y = 51 | 1632–1663 |
| Wasser (nicht begehbar, nicht bebaubar, außerhalb der Karte) | y = 52–54 (`FLUSS.y0`–`FLUSS.y1`) | Nordkante ≈ 1663 (±9, `wasserNord(x)`), Südkante ≈ 1760 (±15, `wasserSued(x)`) |
| Größtes Baufeld (Forum 7/8) | x 4–47, y 4–47 | |
| **Hafen** (4×3, `GEBAEUDE.hafen.festerPlatz`) | **x 24–27, y 48–50**, linke obere Kachel (24, 48) | 768–895 × 1536–1631 |
| Tür des Hafens (`tuer(g)`) | (26, 51), auf dem Kai am Ufer | |
| Feste Straße des Hafens | Spalte x = 26 (`HAFEN_STRASSE_X`), von der Reihe unter dem Baufeld bis y = 47 | |
| Steg und festgemachte Boote | im Bild unter dem Hafen, Weltpixel y ≈ 1640–1702 (im Wasser) | |

Der Fluss läuft von West nach Ost über die ganze Breite und darüber hinaus (das Bild wiederholt sich nach 4096 Pixeln). Die Kamera darf bis 1824 Pixel nach Süden (`kamera.js: begrenze`).

## Schnittstellen

`src/dorf/hafen.js`:

- `hatHafen(z)` → `true`, wenn ein **fertiger** Hafen steht. Eine Baustelle zählt nicht, ein Hafen im Ausbau schon. Gedacht für Seewege, Handel und Garum.
- `hafenVon(z)` → das Gebäude (auch als Baustelle) oder `null`.
- `istFluss(x, y)` → liegt die Kachel im Wasser?
- `FLUSS = { y0: 52, y1: 54, ufer: 51 }`, `HAFEN_STRASSE_X = 26`.
- `festerPlatz(typ)` → `{ x, y }` oder `null`. Das ist allgemein gehalten: Jedes Gebäude mit `festerPlatz` in den Daten verhält sich so.
- `festeStrasse(z)`, `istFesteStrasse(z, x, y)`, `legeFesteStrasse(z)`, `raeumeFesteStrasse(z)`, `richteHafenEin(z)` (wird beim Laden aufgerufen).

`src/grafik/welt/fluss.js` (Form, ohne DOM): `wasserNord(x)`, `wasserSued(x)`, `amFluss(x, y)`, `inHafenLichtung(x, y)`, `HAFEN_MITTE_X`.

Neue Grund-Codes für `text('grund.…')`: `fester-platz` (beim Bauen an anderer Stelle und beim Versetzen) und `fester-weg` (Straße des Hafens außerhalb des Felds entfernen).

## Regeln

- Der Hafen wird ab Forum 4 gebaut, nur einmal (`einmalig`) und nur an seinem Platz. Er kostet 60 Bretter, 40 Quader und 30 Münzen; die Bauzeit ist 1500 Takte.
- Er hat 2 Arbeitsplätze. Sein Rezept liefert ohne Zutaten 3 Fisch in 200 Takten.
- Ausbaustufe 2 ab Forum 6: 40 Bretter, 40 Quader, 40 Münzen, 1200 Takte, Tempo × 1,5.
- Im Baumenü steht er unter „Rohstoffe“. Wählt man ihn, fährt die Kamera an seinen Platz und zeigt ihn dort. Ziehen oder Tippen verschiebt ihn nicht. Gebaut wird mit ✓, abgebrochen mit ✗.
- Versetzen wird abgelehnt mit „Der Hafen hat seinen festen Platz am Fluss.“ Abreißen geht.
- Mit dem Bau entsteht kostenlos die Straße in Spalte 26 vom Hafen bis an den Feldrand. Außerhalb des Felds lässt sie sich nicht entfernen. Wächst das Feld über sie, wird sie eine gewöhnliche Straße. Beim Abriss verschwindet der Teil außerhalb des Felds.
- Die Verbindung im Feld bis zum Lager oder Forum legt der Spieler selbst. Das ist die Straßenpflicht nach `hatLagerAnschluss`; ohne sie steht der Betrieb mit dem Grund `ohne-strasse`.
- Ab Forum 7 grenzt der Hafen direkt ans Feld, eine feste Straße braucht es dann nicht.
- Sobald ein Hafen steht, auch als Baustelle, wird am Ufer eine Lichtung in den Wald geschlagen. Der Boden wird dafür neu gemalt.
- Alte Spielstände ohne Hafen bleiben, wie sie sind.

## Grafik

- Das Band des Flusses (`welt/flussbild.js`) wird einmal je Jahreszeit gemalt. Es ist 4097 × 368 Pixel groß, liegt bei y 1520–1888 und wird in Stücken von 1024 Pixeln auf Leinwände gelegt. Gezeichnet wird es über den Boden.
- Je Bild kommen nur die wandernden Lichtstreifen dazu, auf 3 Bahnen und nur bei Helligkeit ≥ 0,5.
- Wasserfarben: eigene, gedämpfte Töne in `FLUSS_FARBEN`. Die Wasserfarben der Palette sind für einen ruhigen Fluss zu grell.
- Der Sprite des Hafens steht in `sprites/gruppe-g.js`. Das Fischerboot fährt nur, solange der Betrieb läuft: alle 52 s etwa 20 s hinaus und zurück. Nachts leuchten das Schuppenfenster und die Laterne am Steg.

## Prüfszenen

`?pruef&szene=hafen4` (Forum 4, fertig), `hafenbau` (Baustelle), `hafen8` (Forum 8). Kamera z. B. `&x=26&y=47&zoom=2`.
