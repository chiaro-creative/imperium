# Übernahme alter Spielstände (KONZEPT 15.4)

Ein Stand aus Fassung 13 oder früher (`version: 1`) wird beim ersten Laden einmal auf die heutigen Regeln gebracht. Danach stellt der Spieler sein Dorf neu auf.

## Dateien
| Datei | Aufgabe |
|---|---|
| `src/dorf/uebernahme.js` | die Regeln, der Zustand, die Sätze für das Fenster |
| `src/kern/speicher.js` | sichern, übernehmen, probeweise laufen lassen, speichern |
| `src/ui/uebernahme.js`, `.css` | Fenster, Umbau öffnen, Sicherung als Text |
| `src/texte/uebernahme.js` | Texte |
| `test/uebernahme.test.js`, `test/altstaende/` | Prüfung, dazu echte Stände aus Fassung 13 |

## Ablauf beim Laden
1. Läuft der alte Stand? (`pruefeStand`)
2. Eine Kopie übernehmen und 300 Takte zur Probe rechnen (`uebernommen`).
3. Den alten Text unverändert unter `sicherung-v1-<Zeit>` ablegen und zurücklesen.
4. Den neuen Stand speichern.

Scheitert 2 oder 3, kommt der alte Stand unverändert zurück und lässt sich weiterspielen. Beim nächsten Laden wird es wieder versucht.
„Spielstand laden“ aus Text geht über `ladeText` denselben Weg. `importiereText` übernimmt nicht (für Tests).

Sicherungen werden nie überschrieben und auch bei „Neues Spiel“ nicht gelöscht. `sicherungen()` listet sie, `sicherungAlsText()` gibt die neueste als Text heraus.
Ein Stand, der beim Start nicht lesbar war, wird als `sicherung-fremd-<Zeit>` abgelegt, bevor ihn etwas überschreibt.

## Zustand
`z.version` ist seit KONZEPT 15 die 2. `migriere` hebt sie nicht an, das tut nur `uebernimm`. `z.uebernahme.phase` ist `'setzen'`, bis alles steht, dann `'fertig'`.
In `'setzen'` steht die Zeit (`spielTakt` kehrt sofort zurück) und nichts wird nachgeholt (`kannNachholen`: Grund `uebernahme`).
Die Gebäude behalten in `z.gebaeude` ihre alten, gültigen Plätze. Ungesetzt sind sie nur im Entwurf ohne Platznummer (`z.aufstellungen.ohne`, siehe `dorf-bedienen.md`). Der Stand ist dadurch jederzeit spielbar.

## Regeln
| Was | Wie |
|---|---|
| Gebäude | je Art die höchsten Stufen bis zur Höchstzahl aus `erlaubteGebaeude(stufe)`, Stufen gedeckelt, Überzähliges ohne Rückgabe weg |
| Baustellen, Ausbauten | sofort fertig. Forum und Triumphbogen bauen danach weiter |
| Beschädigt, angehalten | repariert und wieder an |
| Einwohner | erst Häuser aufstocken, dann Häuser dazu, erst dann ziehen Leute fort. Soldaten nie |
| Nötige Gebäude | Brotkette nach Kopfzahl, Holzfäller, Sägewerk, Steinbruch, Taverne, Lager, Tafel. Nur was es schon auf einer früheren Stufe gab; auf Forum 1 erst ab zwölf Leuten, vorher baut man sie mit der Einführung |
| Arbeit | was satt macht, ist besetzt, notfalls aus dem unwichtigsten Betrieb |
| Waren | was es auf der Stufe nicht gibt, entfällt, der Rest bis Lagerplatz. Münzen bleiben alle |
| Essen | Brot für sechs Tage, dazu Vorrat bis zur nächsten Ernte, soweit Platz ist |
| Überfall | abgesagt, sechs Tage Ruhe. Der erste Überfall der Geschichte kommt später |
| Feldzug, Späher | bleiben unterwegs. Wer gerade kämpft, kommt 600 Takte später an |
| Ausbildung | zu frühe Einheiten abgebrochen, Rekruten frei, Kosten zurück |
| Aufträge | Erste Schritte bleiben, andere nur, wenn sie auf der Stufe zu schaffen sind. Geschafftes zählt weiter |
| Aufstellungen | nennen nur noch vorhandene Gebäude |
| Stimmung | mindestens 60 |

Die Zahlen stehen in `UEBERNAHME` (`src/dorf/uebernahme.js`).
