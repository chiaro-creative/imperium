# Tempo „zügig“ (KONZEPT 13.10) – erste Stunde und erster Feldzug

> Seit 16.12.2026 gilt die neue Verteilung aus KONZEPT 15.1: Taverne erst ab Forum 2, andere Forum-Kosten, Miete.
> Die Zahlen hier beschreiben den Stand davor. Aktuelle Messungen: `doku/balance-15.md`.

Stand 15.12.2026. Andis Wahl: erster Feldzug nach etwa 25–30 Minuten, in der ersten Stunde alle ein bis zwei Minuten
eine Entscheidung, Einwohner ziehen schneller zu, keine Stelle, an der man nur wartet.

## Wie gemessen wurde

Ein Probespieler ohne Browser (`test/tempo-bot.js`, Spielweise `senat`) spielt die echte Spiellogik über die
öffentlichen Funktionen: Er folgt den Ersten Schritten des Senats der Reihe nach, legt Straßen, baut Häuser, Felder und
das Forum, bildet Wachen aus und greift den schwächsten Nachbarn an, sobald die Vorschau „gut“ sagt. Nach jedem
Senats-Schritt „liest“ er 15 Sekunden. Er greift alle 3 Sekunden zu, schläft nicht und spielt auf Tempo 1.
Alle Minuten unten sind Spielzeit bei Tempo 1 (600 Takte = 1 Minute; bei Tempo 2 halbiert sich die echte Zeit).
Zwölf Saaten, je 75 Minuten. Angegeben ist der Median, dahinter die Spanne.

## Vorher / nachher

| Messpunkt | vorher | nachher |
|---|---|---|
| Erste Schritte (Holzfäller … Bretter) | 0,6 … 6,5 min | 0,3 … 4,5 min |
| Forum 2 fertig | 18,4 (16,4–19,9) | **9,6** (7,5–10,2) |
| Kaserne fertig | 20,1 | 11,7 |
| erste Wache | 33,0 | 17,5 |
| erster Feldzug bricht auf | 38,5 (33,9–42,6) | **25,8** (24,3–28,6) |
| erster Sieg | 42,5 – 12 von 12 gewonnen | 29,8 – 12 von 12 gewonnen |
| Forum 3 fertig | 73,7 (11 von 12 nie in 75 min) | **26,1** (23,4–28,1) |
| Einwohner nach 5 / 10 / 15 / 20 / 30 / 60 min | 7 / 9 / 10 / 11 / 13 / 19 | 10 / 15 / 20 / 25 / 26* / 50 |
| Zufriedenheit nach 10 / 30 / 60 min | 93 / 77 / 90 | 78 / 85 / 93 |
| längste Lücke ohne jeden Handgriff (1. Stunde) | 276–444 s | 117–231 s |
| längste Lücke ohne Entscheidung (Bau, Ausbau, Ausbildung, Feldzug) | 468–666 s | 174–258 s |
| Entscheidungen je 5 Minuten (Median, Minute 0–60) | 9 4 1 5 4 0 7 5 3 1 1 2 | 13 11 8 5 11 8 10 9 9 9 7 9 |
| Hunger-Meldungen | 0 | 0 |

\* Die Zahl fällt kurz, weil die Armee unterwegs ist (Soldaten auf dem Feldzug zählen nicht als Einwohner im Dorf).

Gegenproben:
- **Mutiger Spieler** (greift schon bei „mittel“ an): Feldzug nach 25,3 min, **10 von 12** gewonnen (vorher 12 von 12 –
  der erste Gegner war geschenkt).
- **Spieler, der schläft**, sobald nachts nichts zu tun ist: Forum 2 7,7 min, Feldzug 19,6, Forum 3 20,9
  (vorher 14,9 / 28,6 / 69,4). Wer konsequent schläft, ist also etwa 6 Minuten schneller als das Ziel.
- **Nachlässiger Spieler** (keine Taverne, kümmert sich nicht um Stimmung): bleibt vorher wie nachher bei 9 Einwohnern
  und Zufriedenheit 70 stehen – ohne Taverne zieht niemand zu, Forum 2 kommt nie. Hunger erreicht er nicht, weil er
  gar nicht erst wächst. Die Gefahr bleibt also echt, nur zeigt sie sich als Stillstand, nicht als Hunger.

## Geänderte Zahlen

| Datei | Zahl | alt | neu | Grund |
|---|---|---|---|---|
| `daten/volk.js` | Zuzug Abstand / Streuung / erster nach | 2400 / 400 / 800 Takte | 600 / 100 / 300 | Einwohner sind der eigentliche Engpass jedes Betriebs; jede Minute ein Neuer statt einmal am Tag. |
| `daten/forum.js` | Forum 2 Kosten / Bauzeit | 120 Bretter, 80 Stein / 1200 | 80 Bretter, 60 Stein / 900 | Die Bretter für Forum 2 waren die erste lange Wartezeit (4–5 min ohne Handgriff). |
| `daten/forum.js` | Forum 3 Kosten / Bauzeit | 120 Bretter, 100 Quader, 60 Ziegel, 50 Münzen / 1800 | 80 Bretter, 30 Quader, 30 Ziegel, 30 Münzen / 1200 | Ein Steinmetz schafft knapp 3 Quader je Minute; 100 Quader hießen über eine halbe Stunde nur warten. |
| `daten/gebaeude.js` | Haus Kosten / Bauzeit | 20 Holz, 10 Stein / 500 | 10 Holz, 20 Stein / 250 | Holz war am Anfang knapp, Stein lag herum; Häuser sind beim schnellen Zuzug der häufigste Bau. |
| `daten/gebaeude.js` | Bauzeit Holzfäller, Steinbruch, Mühle, Bäckerei, Sägewerk, Taverne | 300, 400, 400, 400, 400, 500 | 150, 200, 200, 200, 200, 250 | Die ersten Schritte folgen dichter aufeinander; nach etwa 4½ statt 6½ Minuten ist der Start durch. |
| `daten/start.js` | Startlager Stein | 60 | 70 | Gleicht die teureren Häuser (Stein statt Holz) aus, damit der Start ohne Sackgasse bleibt. |
| `daten/auftraege.js` | neuer Auftrag nach einem erfüllten | 2400 | 600 | Die Tafel war nach den ersten Schritten fast leer; jetzt kommt nach einer Minute der nächste. |
| `daten/auftraege.js` | Tafel nach den Ersten Schritten | 0, 300, 600 | 0, 150, 300 | Gleich nach dem Start etwas zu tun. |
| `daten/auftraege.js` | Belohnung „Sägewerk“ / „Bretter“ | 15 / 20 Bretter | 25 / 30 Bretter | Schiebt die Bretter-Wartezeit vor Forum 2 zusammen. |
| `daten/auftraege.js` | Text „Haus“ | „zieht etwa jeden Tag jemand zu“ | „zieht etwa jede Minute jemand zu“ | Die Zahl im Text stimmt sonst nicht mehr. |
| `daten/voelker.js` | Etrusker Stärke | 12 | 14 | Der erste Sieg war geschenkt (12 von 12 auch beim Angriff bei „mittel“); mit 14 gewinnen Vorsichtige weiter immer, Mutige 10 von 12. Die Römer (28) bleiben genau doppelt so stark, wie `test/voelker.test.js` verlangt. |

Bewusst **nicht** geändert: Ausbildungszeit und Kosten der Wache (Wache muss schneller und billiger bleiben als der
Bogenschütze, `test/militaer-neu.test.js`), Kaserne, Holzfäller- und Sägewerk-Takte (machten den Feldzug zu früh),
Steinmetz (Quader sind der Engpass für Forum 4–8, `test/ausbau-balance.test.js` bleibt unverändert grün), Reisezeiten.

## Was noch wartet

Die Vorgabe „keine Lücke über etwa 90 Sekunden“ ist **nicht ganz erreicht**: Die längste Lücke ohne jeden Handgriff in
der ersten Stunde liegt bei 2–4 Minuten (vorher 4½–7½). Die Gründe, in der Reihenfolge, wie oft sie vorkommen:

1. **Bretter für Forum 3** um Minute 14–18. Dann stehen Kaserne, Steinmetz, Lehmgrube und Ziegelei, und die Sägewerke
   kommen nicht nach. Ein Mensch würde hier eher Wege verschönern oder Wachen ausbilden – der Probespieler spart.
2. **Quader und Bretter** für Marktplatz, Mine und Schmelze um Minute 25–45.
3. **Armee unterwegs** (gut 4 Minuten hin und zurück): Das ist gewollte Spannung, aber ohne Kampfbild unterwegs ist es
   Warten.

Weiter drücken ließe sich das mit Zahlen nur, wenn das Spiel insgesamt noch schneller würde (dann landet Forum 3 vor
Minute 20 und der Feldzug vor 25). Mit Mechanik oder Oberfläche ginge es besser – siehe unten.

## Was ich gern geändert hätte, aber nicht durfte

- **Etwas zu tun beim Warten auf Waren**: Ein Hinweis „Dir fehlen noch 23 Bretter – ein zweites Sägewerk hilft“ oder ein
  Auftrag, der genau dann kommt, wenn man auf Bretter wartet (Oberfläche/Aufträge-Logik).
- **Leerlauf-Arbeiter sichtbar machen**: Der größte Zeitfresser war oft ein Betrieb mit vollem Lager, dessen Arbeiter
  nicht woanders hilft. Ein Zeichen „Lager voll – Arbeiter frei?“ würde viel Zeit sparen.
- **Feldzug unterwegs**: ein kleines Ereignis auf dem Weg oder ein Blick auf den Marsch.

## Ehrlich: wo der Probespieler anders ist als ein Mensch

- Er greift alle 3 Sekunden zu und kennt die beste Reihenfolge. Ein Mensch, der das Spiel nicht kennt, braucht länger
  zum Lesen, Suchen und Platzieren – dafür schläft er eher nachts. Beides hebt sich grob auf; die Schlaf-Gegenprobe
  zeigt den schnellen Rand (Feldzug knapp 20 Minuten).
- Er hält Betriebe mit vollem Lager an, damit ihr Arbeiter woanders hilft, und baut einen Engpass-Betrieb höchstens
  dreifach. Das ist schon „gutes“ Spielen.
- Er verschönert nicht und probiert nichts aus. Lücken, in denen er nichts tut, füllt ein Mensch zum Teil mit Deko,
  Wegen und Umbauen.
- Die Entscheidungen je 5 Minuten zählen nur Bauen, Ausbauen, Ausbilden und Feldzug, nicht Ernten, Aufträge oder
  Anhalten. Ein Mensch hat also eher mehr zu tun als hier angegeben.

## Absicherung

`test/tempo.test.js` lässt den Probespieler mit sechs Saaten bis zum ersten Kampf laufen (etwa 1 Sekunde) und prüft:
Forum 2 zwischen 7 und 12 Minuten, Forum 3 zwischen 18 und 32, Feldzug zwischen 22 und 32, erster Kampf gewonnen,
längste Lücke in der ersten halben Stunde höchstens 4 Minuten, kein Hunger, nach 20 Minuten mindestens 18 Einwohner –
und im Median Forum 2 bei 8–12, Forum 3 bei 20–28 und den Feldzug bei 25–30.
Angepasst: `test/balance.test.js` (Zeitfenster der drei alten Probespieler auf das neue Tempo, etwas weiter als beim
Senats-Spieler, weil sie anders bauen) und `test/einwohner.test.js` (Zuzug: ein Tag statt vier Tage, gleiche Anzahl Neue).
