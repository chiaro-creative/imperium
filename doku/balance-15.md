# Balance nach KONZEPT 15.1

Stand 16.12.2026. Anlass: Ein Testspieler kam in Fassung 13 nicht hinterher. Zu viele Gebäude auf einmal, zu wenig Platz,
zu wenige Leute für Soldaten, im Winter kein Brot, ständig keine Münzen.

Daten: `src/daten/gebaeude.js`, `forum.js`, `volk.js`, `stufen.js`. Miete: `src/dorf/miete.js`. Prüfung:
`test/balance-15.test.js`. Sie rechnet für jede Stufe aus, was dort herstellbar ist, und schlägt an, sobald ein Gebäude,
ein Ausbau, das Forum, ein Auftrag, ein Ereignis, eine Einheit oder ein Bedürfnis etwas verlangt, das es noch nicht gibt.

## Was wann dazukommt

| Forum | neue Gebäude | Schmuck | neue Ausbaustufen | neue Einheiten |
|---|---|---|---|---|
| 1 | Forum, Haus, Lager, Auftragstafel, Weizenfeld, Mühle, Bäckerei, Holzfäller, Steinbruch, Sägewerk | Busch | – | – |
| 2 | Taverne, Kaserne, Marktplatz, Lehmgrube, Ziegelei | Blumenbeet | Haus 2, Lager 2 | Wache |
| 3 | Steinmetz, Weinberg, Kelterei, Palisade, Tor, Wachturm | – | Haus 3, Betriebe 2, Taverne 2, Kaserne 2 | – |
| 4 | Mine, Schmelze, Schmied, Bogner, Steinmauer, Graben | – | Haus 4, Lager 3, Wachturm 2 | Bogenschütze, Speerträger |
| 5 | Weide, Gerberei, Weberei, Hafen | Brunnen, Zypresse | Betriebe 3, Taverne 3, Kaserne 3 | Legionär |
| 6 | Olivenhain, Ölpresse, Münzprägerei, Stall, Belagerungswerkstatt | Bank | Haus 5, Golderz, Pferde | Reiter, Rammbock, Katapult |
| 7 | Käserei, Garum-Siederei, Salbenküche, Badehaus, Fallen | – | Haus 6, Steinmauer 2, Hafen 2, Milch | – |
| 8 | Theater, Balliste, Triumphbogen | – | – | – |

## Das vernünftige Dorf je Stufe (gerechnet)

Aus `DORF_JE_STUFE` in `src/daten/stufen.js`. Brot je Tag ist ein Jahresmittel: Ein Weizenfeld ernährt 10 Leute übers
Jahr, der Winter ist eingerechnet. Straßen sind mit 15 % der bebauten Fläche angesetzt, der Ring ist die ganze Feldkante.

| Forum | Häuser | Hausplätze | Arbeitsplätze | frei | Weizenfelder | Brot/Tag gegessen | Brot/Tag geerntet | Miete/Tag bei Zufriedenheit 70 | Fläche belegt | mit Mauerring |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 4 × Stufe 1 (höchstens 1) | 16 | 8 | 8 | 2 | 16 | 20 | 8 | 33 % | 33 % |
| 2 | 7 × Stufe 2 (höchstens 2) | 42 | 18 | 24 | 5 | 42 | 50 | 21 | 46 % | 46 % |
| 3 | 8 × Stufe 2 (höchstens 3) | 48 | 24 | 24 | 7 | 48 | 70 | 24 | 44 % | 58 % |
| 4 | 8 × Stufe 3 (höchstens 4) | 64 | 35 | 29 | 9 | 64 | 90 | 32 | 40 % | 52 % |
| 5 | 9 × Stufe 4 (höchstens 4) | 90 | 46 | 44 | 12 | 90 | 120 | 45 | 41 % | 52 % |
| 6 | 9 × Stufe 4 (höchstens 5) | 90 | 57 | 33 | 15 | 90 | 150 | 45 | 40 % | 49 % |
| 7 | 10 × Stufe 5 (höchstens 6) | 120 | 69 | 51 | 17 | 120 | 170 | 60 | 39 % | 48 % |
| 8 | 10 × Stufe 6 (höchstens 6) | 140 | 73 | 67 | 19 | 140 | 190 | 70 | 42 % | 51 % |

## Was der gemütliche Spieler daraus macht (gemessen)

`test/gemuetlicher-bot.js`, acht Läufe (Saaten 1 bis 4, je einmal mit Säen von selbst und von Hand), 72 Spieltage,
Mittelwerte am Ende jeder Stufe. Soldaten auf dem Feldzug zählen mit. Aufruf: `n-balance/tabelle.mjs` in den Baunotizen.

| Forum | erreicht nach (min) | Hausplätze | Einwohner | Arbeitsplätze | frei oder Soldat | Brot/Tag gegessen | Weizenfelder | Münzen/Tag: Miete + Aufträge + Tribut | Münzen im Lager | Fläche belegt | mit Mauerring |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0 | 18 | 14 | 9 | 5 (37 %) | 14 | 2,0 | 6 + 5 + 0 | 45 | 39 % | 39 % |
| 2 | 8–10 | 37 | 36 | 18 | 18 (50 %) | 36 | 4,9 | 14 + 13 + 0 | 114 | 45 % | 45 % |
| 3 | 24,8–36,8 | 54 | 55 | 28 | 28 (50 %) | 55 | 7,4 | 21 + 10 + 2 | 370 | 46 % | 60 % |
| 4 | 57,2–77 | 76 | 79 | 38 | 42 (53 %) | 79 | 9,4 | 35 + 7 + 6 | 477 | 43 % | 55 % |
| 5 | 81,3–108,3 | 85 | 105 | 49 | 56 (53 %) | 105 | 13,0 | 36 + 10 + 5 | 473 | 42 % | 53 % |
| 6 | 109,5–188,5 | 90 | 127 | 58 | 70 (55 %) | 127 | 15,3 | 42 + 18 + 10 | 529 | 40 % | 49 % |
| 7 | 138,7–196,7 | 101 | 150 | 66 | 85 (57 %) | 150 | 17,5 | 44 + 8 + 7 | 406 | 36 % | 45 % |
| 8 | 168–228,3 | 126 | 208 | 81 | 127 (61 %) | 208 | 24,9 | 59 + 18 + 19 | 1982 | 44 % | 53 % |

Einwohner über den Hausplätzen sind Soldaten: Sie schlafen in der Kaserne.

## Ziele

| Ziel | Ergebnis |
|---|---|
| höchstens sechs neue Gebäude je Stufe nach der ersten | 5, 6, 6, 4, 5, 5, 3 (Schmuck extra) |
| Feld höchstens zu zwei Dritteln belegt | höchstens 63 % in einem Lauf, 60 % im Mittel (Forum 3, mit ganzem Mauerring) |
| ein Fünftel der Leute frei für Soldaten ab der Kaserne | im Mittel 50 bis 61 % frei oder Soldat |
| drei Winter ohne Hunger | erfüllt, in allen acht Läufen |
| nie länger als einen Tag nur an Münzen gescheitert | längste Sperre 0,29 Tage |
| erster Feldzug vor Forum 3 | in 7 von 8 Läufen. Einmal 2 Minuten danach (33,5 statt 31,3 min). Spanne 24 bis 33,5 min |
| Gesamtdauer höchstens etwas länger | bis Forum 8 kürzer: 168 bis 228 min, vorher 274 min oder gar nicht in 288 min |

## Vergleich mit Fassung 13

Derselbe Spieler, Saaten 1 bis 4, Säen von Hand, 72 Tage (288 Minuten):

| | Fassung 13 | jetzt |
|---|---|---|
| Forum 3 nach | 67 bis 213 min | 31 bis 37 min |
| Forum 8 nach | 1 von 4 Läufen, nach 274 min | 4 von 4, nach 168 bis 209 min |
| erster Feldzug nach | 30 bis 243 min | 25 bis 32 min |
| ohne Brot im ersten Winter | 20 bis 45 % der Zeit | 0 |
| längste Sperre nur wegen Münzen je Lauf | 2,3 bis 39,6 Tage | 0 |
| Einwohner am Ende | 118 bis 196 | 188 bis 218 |
| Feld belegt auf Forum 4, ohne Mauerring | 60 bis 74 % | 41 bis 43 % |
| gewonnene Feldzüge | 1 bis 9 | 10 bis 12 |

## Miete

Jeden Morgen zahlt jedes bewohnte Haus: 2, 3, 4, 5, 6 oder 7 Münzen je Ausbaustufe, anteilig nach belegten Plätzen. Dazu kommt
die Laune: ab Zufriedenheit 70 voll, darüber bis zu 25 % mehr, darunter weniger, und unter der Wegzug-Grenze nichts.
`muenzenJeTag(z)` liefert `{ miete, tribut, praegerei, ausgaben, summe }`. Laufende Ausgaben gibt es im Spiel nicht, der
Wert ist 0. Aufträge, Beute und Handel sind einmalig und stehen nicht darin.

## Wintervorrat

Im Winter isst jeder ein Viertel mehr (vorher die Hälfte). Das Lager fasst 200, 350 und 500 statt 150, 250 und 400 je Ware. Wer nicht
vorsorgt (nur ein Feld mehr, wenn das Brot fast aus ist), hat im ersten Winter etwa 95 % der Zeit kein Brot: Die
Zufriedenheit fällt auf 25 und die Miete bleibt aus. Es ziehen aber kaum Leute weg, und im Sommer erholt sich das Dorf.

## Neuaufbau alter Spielstände

`erlaubteGebaeude(stufe)` in `src/daten/stufen.js` liefert `{ typ: { hoechstens, stufe } }`: welche Gebäude es auf der Stufe
gibt, wie viele sinnvoll höchstens stehen und bis zu welcher Ausbaustufe. Was fehlt, gibt es dort noch nicht.
`dorfAuf(stufe)` nennt das vernünftige Dorf ohne Mauerring.

## Offen

- Nach Forum 8 sammeln sich Münzen an (im Mittel rund 2000), weil nichts mehr viel kostet.
- Ob jemand bis „Welt geeint“ länger oder kürzer braucht, ist nicht gemessen. Bis Forum 8 geht es schneller als vorher.
- Es gibt deutlich mehr Soldaten als früher. Das sollte die Balance der Kämpfe berücksichtigen.

## Nachtrag 16.12.2026 (Fassung 14)

Soldaten auf dem Feldzug und Späher unterwegs behalten ihren Wohnplatz (`dorfZahl` in `dorf/einwohner.js`). Vorher zogen Leute auf ihre Plätze, und das Dorf war nach der Heimkehr überfüllt (bis 220 Leute auf 122 Plätzen).
Gemessen mit dem gemütlichen Spieler (4 Läufe, 72 Tage): auf Forum 8 98 bis 126 Leute bei 100 bis 130 Plätzen, 37 bis 63 Soldaten, kein Tag ohne Brot, erster Feldzug nach 24 bis 34 Minuten, vor Forum 3 in allen vier. Ganzes Spiel mit dem zielstrebigen Spieler (4 Läufe): 808, 866, 1000 und 916 Minuten.
