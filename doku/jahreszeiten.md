# Jahreszeiten (KONZEPT 14.8)

Der Winter hat jetzt Folgen über die Felder hinaus: Armeen kommen langsamer voran, der Fluss friert zu, dafür beginnt kein
Überfall. Im Herbst gibt es einmal im Jahr das Erntefest am Forum. Oben neben der Uhr steht in einem Wort, was die
Jahreszeit bedeutet; Antippen zeigt einen Satz.

## Regeln und Zahlen (`src/daten/jahreszeiten.js`: `JAHRESZEITEN_REGELN`)

| Wert | Zahl |
|---|---|
| Winter-Marsch über Land | 2/3 Tempo (`winter.marschZaehler` 2 / `marschNenner` 3) – Armeen und Späher, Hin- und Rückweg |
| Winter-Marsch über See | kein Abschlag (wer fährt, fährt wie geplant) |
| Fluss zu | den ganzen Winter (Tag 18–23 jedes Jahres, 6 Tage = 14 400 Takte) |
| Erntefest ab | Forum 2 |
| Erntefest wann | im Herbst, einmal je Spieljahr |
| Preis Brot | 10 + 1 je Einwohner im Dorf (aufgerundet) |
| Preis Wein | 0,25 je Einwohner (aufgerundet) |
| Beispiele | 6 Einwohner: 16 Brot, 2 Wein · 25: 35 Brot, 7 Wein · 60: 70 Brot, 15 Wein |
| Wirkung | +15 Zufriedenheit (wie Luxus auf den Gesamtwert) für 3 Tage (7 200 Takte) |
| Bild | höchstens 3 Tische, 6 Feiernde vor dem Forum (nur Bild, keine Einwohner) |

### Winter-Marsch, taktgenau (`src/welt/winter.js`)

Die Jahreszeiten liegen fest auf der Zeitachse, also steht beim Aufbruch fest, wann jemand ankommt. Gerechnet wird in
ganzen Teilen: ein Takt außerhalb des Winters bringt 3 Teile, ein Wintertakt 2. Wer bei vollem Tempo n Takte bräuchte,
braucht 3n Teile. Wer im Herbst aufbricht, wird genau ab dem ersten Wintertakt langsamer; wer im Winter aufbricht, ab
dem ersten Frühlingstakt wieder schnell. Gespeichert wird wie bisher nur der Ankunftstakt (`feldzug.ankunft`,
`feldzug.heimkehr`, `spaeher[].ankunft/rueckkehr`), darum ändert Speichern und Laden mitten im Marsch nichts.

- Feldzug: `ankunft` beim Aufbruch, `heimkehr` beim Ende des Gefechts (neu dazu `feldzug.zurueckAb` = Takt, an dem der
  Rückweg begann – nur fürs Bild; alte Stände ohne das Feld rechnen den Start aus `heimkehr − reisetage`).
- Späher: Hinweg ab Aufbruch, Rückweg ab Ankunft, beides mit dem Winter.
- Proviant: unverändert nach den Grund-Reisetagen. Im Winter verdoppelt sich der Proviant schon (Regel aus 13.x);
  die längere Reise kostet nicht noch einmal extra.
- Anzeige: Tafel (`weltInfo().voelker[].reisetage`) und Planer (`vorschauAngriff().reisetage`) zeigen die echte Zeit ab
  jetzt in halben Tagen, aufgerundet; dazu `winterMarsch: true` und eine Zeile „Im Winter marschiert die Armee
  langsamer …“ auf der Tafel, „(Winter)“ hinter dem Landweg.
- Marsch-Bild auf der Weltkarte: `feldzugInfo().anteil` (0 … 1) nach Teilen, also im Winter sichtbar langsamer.

### Zugefrorener Fluss

- Hafen: fängt im Winter keinen Fisch (`dorf/produktion.js`: `taktBetrieb` ruht, `betriebZustand().grund = 'zugefroren'`,
  Karte „Der Fluss ist zugefroren. Im Frühling fängt der Hafen wieder Fisch.“, Übersicht „Fluss zugefroren“).
  Beide Boote liegen leer und verschneit fest im Eis (Variante `'eis'` des Hafens, `sprites/gruppe-g.js`: `bootImEis`).
- Seewege: `erreichbar()` gibt im Winter für Völker, die nur über See erreichbar sind, `{ ok: false, grund: 'zugefroren' }`.
  Wer auch über Land erreichbar ist, wird über Land erreicht (langsamer). Damit sind gesperrt: Angriff (`kannAngreifen`),
  Späher (`kannSpaehen`), Seehandel (`handelInfo`/`kaufe`/`verkaufe`), Geschenke (`kannSchenken`), Bündnis über See
  (`kannBuendnis`). Jede Absage hat den Grund `'zugefroren'` und den Satz „Der Fluss ist zugefroren. Im Frühling geht es
  wieder.“ (`grund.`, `handel.grund.`, `gunst.grund.`, `buendnis.grund.zugefroren`).
- Wer schon auf See ist, kommt an: Ankunft und Heimkehr über See sind beim Aufbruch fest und werden nicht verändert.
  Auch der Rückweg über See im Winter ist erlaubt (die Armee muss heim).
- Völker, die nur über See bekannt wurden, bleiben auf der Weltkarte sichtbar (`bekannt`), nur nicht angreifbar.
- Bild im Dorf: der ganze Fluss als ruhige, matte Eisdecke (wenige lange Risse, schmaler Streifen Schnee an beiden Ufern,
  stellenweise dunkler, wo das Eis über der tiefen Rinne dünn ist), keine wandernden
  Lichtstreifen (`grafik/welt/flussbild.js`).
- Weltkarte: im Winter eine eigene, verschneite Fassung des Grundes (`holeKartenGrund(true)`, `lage.schnee`): Schnee nach
  Breitengrad und um die Hochgebirge (`kaelteRaster`), Flüsse im Schnee zugefroren, das übrige Land fahl; Meer und Küsten
  sind dieselben. Ansehen: `pruef/weltkarte.html?winter=1`. Das Hafen-Zeichen liegt in einer geschlossenen Eisdecke, die
  bis an die Küste reicht (`eisfeldBei`); ist ein Volk gewählt, das nur über See erreichbar ist, zeigt eine
  blasse, gepunktete Route mit Eisschollen, dass der Weg zu ist (`grafik/weltkarte.js`, `lage.winter`, `lage.seeZu`).

### Überfälle

Im Winter beginnt kein Überfall (`planeUeberfall` kehrt zurück, bevor gewürfelt wird). Ein schon angekündigter kommt an.
Der erste, geführte Überfall der Etrusker ist davon nicht berührt: Er wird im Herbst angekündigt (einen Tag vorher) und
kommt am ersten Wintertag, wie bisher (Test „Der erste, geführte Überfall bleibt“).

### Erntefest (`src/dorf/erntefest.js`)

Knopf „Erntefest“ in der Aktionsleiste des Forums (nur im Herbst ab Forum 2, mit Preis; ausgegraut, wenn es nicht geht –
Antippen sagt dann den Grund) und eine Zeile auf der Forum-Karte (Info). Absagen in dieser Reihenfolge:
`forum-stufe` (abForum), `kein-herbst`, `schon-gefeiert`, `zu-teuer` (fehlt). Während des Fests: Grund „Erntefest (+15)“
im Volk-Fenster, Tische und Feiernde am Forum (`grafik/erntefest.js`, über `render-dorf.js` nach Tiefe einsortiert).

## Spielstand

| Feld | Inhalt | angelegt |
|---|---|---|
| `z.erntefest` | `{ jahr (Spieljahr des letzten Fests, 0 = nie), bis (Takt), zahl }` | erst beim ersten Fest (`stand(z)`) |
| `z.welt.feldzug.zurueckAb` | Takt, an dem der Rückweg begann | beim Ende des Gefechts; fehlt in alten Ständen |

Sonst nichts Neues: Der Winter-Marsch steckt in den schon gespeicherten Ankunftstakten. Alte Stände (imperium-11) laden,
auch mitten im Feldzug: Ihre gespeicherte Ankunft gilt.

## Schnittstellen für andere

- `welt/winter.js`: `istWinter(z)`, `istWinterTakt(takt)`, `flussZu(z)`, `landAnkunft(start, takte)`,
  `ankunftNach(start, takte, weg)`, `marschAnteil(start, ankunft, takt, weg)`, `echteReise(takt, tage, weg)`.
- `dorf/erntefest.js`: `festZeit(z)`, `kannFeiern(z)`, `feiere(z)`, `festPreis(z)`, `festLaeuft(z)`, `festBonus(z)`,
  `festInfo(z)`, `stand(z)`.
- `dorf/hafen.js`: `friertZu(typ)` (heute nur `'hafen'`).
- Ereignis `erntefest { jahr }` (die Chronik schreibt es schon auf).
- Grund-Code `'zugefroren'` in `erreichbar`, `kannAngreifen`, `kannSpaehen`, `handelInfo`, `kannSchenken`, `kannBuendnis`,
  `betriebZustand`.
- Hinweise am Ort (`ui/hinweise.js`): `winter` (erster Winter mit Hafen oder Soldaten, bis zu drei Blasen) und
  `erntefest` (erster Herbst, in dem es geht oder nur Brot/Wein fehlen). Hilfe-Thema `jahreszeiten` (Anfang, nach „Zeit“).
- Texte: `src/texte/jahreszeiten.js`; Stil: `src/ui/jahreszeiten.css`.

## Prüfen im Browser

- Eis und Hafen: `?pruef&szene=hafen4&x=26&y=51&zoom=2`, dann in der Konsole
  `z = spiel.z; z.welt.erster.stand = 'vorbei'; z.zeit.takt = Math.round(18.3 * 2400)`.
- Weltkarte im Winter: `?pruef&szene=hafen4&welt=karthager`, dann dieselbe Zeile.
- Erntefest: `?pruef&szene=voll&takte=300&auswahl=forum`, dann `z.zeit.takt = Math.round(13.3 * 2400)` und Brot/Wein ins
  Lager; „Erntefest“ antippen.

## Messung (Balance)

- Erste Stunde (`test/tempo.test.js`, sechs Saaten): vorher und nachher gleich (der erste Winter beginnt erst in Minute 72):
  Forum 2 nach 6,1–10,1 min, Forum 3 nach 22,2–27,2, erster Feldzug 22,2–26, erster Sieg 28,2–30.
- Langlauf 150 Minuten, Senats-Spieler, Saaten 1–4 (`n-jahreszeiten/werk/lang.mjs`, alter Stand gegen neuen):
  gleiche Forum-Zeiten, gleiche Zahl Feldzüge (7/8/7/7), Einwohner ±2, Zufriedenheit gleich. Ein Feldzug, der im Herbst
  aufbricht und in den Winter kommt, dauert 16,9–17,6 statt 16 Minuten; einer, der kurz vor dem Winter aufbricht
  (Saat 2, Minute 71,5), 32 statt 24 Minuten. Der Probespieler zieht im Winter ohnehin nicht weit los (doppelter Proviant).
- Feldzug ganz im Winter über Land: 1 Tag → 1,5; 2 → 3; 4 → 6; 6 → 8 (der Rest fällt in den Frühling).
- Fisch: ein besetzter Hafen fängt 186 je Jahreszeit, also 558 statt 744 im Jahr (−186, −25 %).
- Urteil: Das Spiel wird nicht spürbar zäher. Der Winter kostet ein Viertel des Fischs und macht Winter-Feldzüge um die
  Hälfte länger; dafür fallen Überfälle in sechs Tagen weg. Falls Winter-Feldzüge zu lahm wirken: `marschZaehler` 3 /
  `marschNenner` 4 (3/4 Tempo) wäre der nächste Schritt.
