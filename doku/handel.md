# Handel, Seewege, Spielende (KONZEPT 13.7 ohne Dorf, 13.8, 13.9)

## Regeln und Zahlen

**Seewege** (`daten/handel.js` `SEE`, `welt/welt.js` `erreichbar`)
- Küstenvölker: alle außer Germanen, Dakern, Armeniern, Skythen, Persern, Nabatäern (`volkDef(id).kueste`).
- Über See erreichbar ist ein Küstenvolk, sobald im Dorf ein **fertiges Gebäude mit `typ === 'hafen'`** steht
  (`status !== 'bau'`). Über Land wie bisher: eigenes Gebiet oder Nachbar davon.
- Reisetage über See: `Entfernung × 1,3 (Britannier × 2,2, um Hispanien herum) / (600 km × 1,6) + 0,5` Tage
  Einschiffen, auf halbe Tage aufgerundet, 1 bis 6 (`seetage(id)`). Geht beides, gilt der schnellere Weg, bei
  Gleichstand Land. Beispiele: Karthager 1½, Griechen 2, Phönizier 3½, Britannier 4.
- Feldzug, Proviant und Angriffsvorschau rechnen mit dieser Reisezeit; der Feldzug merkt sich `weg`.

**Handel** (`daten/handel.js`, `welt/handel.js`, Waren je Volk in `daten/voelker.js` Feld `handel`)
- Braucht einen fertigen Marktplatz. Volk nicht feindlich, erreichbar (Land oder See).
- Kaufen: was das Volk `bietet`; verkaufen: was es `sucht` (2–3 Waren). Münzen sind nicht handelbar.
- Preis je Stück: Kauf = Münz-Wert × 1,0, Verkauf = Wert × 0,6; Tributpflichtige: Kauf × 0,8, Verkauf × 1,2.
  Gerechnet in Hundertstel; Summe beim Kauf aufgerundet, beim Verkauf abgerundet. Damit liegt jeder Kaufpreis
  über jedem Verkaufspreis derselben Ware – auch zwischen verschiedenen Völkern (Test).
- Münz-Werte (`WARENWERT`): Rohstoffe 0,5–1,5, Bauwaren 1–2, Wein 2,5, Öl 3, Eisen 5, Waffen 8, Schilde 9,
  Pferde/Gold/Toga/Duftöl 10. Jede Verarbeitung ist mindestens so viel wert wie ihre Zutaten (Test über alle Rezepte).
- Tagesmenge je Volk und Ware (kaufen wie verkaufen): Wert ≤ 1 → 30, ≤ 3 → 15, ≤ 6 → 10, darüber 5.
  Füllt sich jeden Spieltag ganz auf.
- Jede Ware aus einem Tribut wird von mindestens einem Volk gesucht (Test) – Tribut und Beute sind damit nie nutzlos.

**Spielende**
- Sind alle 20 Völker gleichzeitig tributpflichtig: einmal das Ereignis `welt-geeint`, vermerkt in
  `z.welt.geeint`. Geprüft nach jedem gewonnenen Kampf und einmal je Spieltag. Fällt danach ein Volk ab und kommt
  wieder, gibt es kein zweites Siegbild.
- Zielanzeige auf der Weltkarte: „x von 20 Völkern zahlen Tribut“ und „Triumphbogen steht / steht noch nicht“
  (fertiges Gebäude mit `typ === 'triumphbogen'`).

**KI-Reich greift nach Tributpflichtigen** (KONZEPT 5.3, `daten/welt.js` `ki.tributDroh…`)
- Ab dem 3. Spieljahr (wie die Unterwerfungen): mit 3 % je Tag wählt ein KI-Reich (Volk mit Untertanen) einen
  deiner Tributpflichtigen, der an sein Reich grenzt und den es um das 1,6-Fache übertrifft. Vorwarnung
  (`tribut-bedroht`), nach 3 Tagen hält das Volk mit der Chance Loyalität/100 (`tribut-gehalten`), sonst gehört
  es zum Reich (`tribut-verloren`, Haltung neutral, `herr` gesetzt, Bericht `unterwerfung` mit `warDein: true`).

## Schnittstellen

`welt/welt.js`
- `erreichbar(z, volkId)` → `{ ok, weg: 'land' | 'see' | null, tage, grund? }`; Gründe `unbekannt`,
  `braucht-hafen` (Küstenvolk ohne Landweg), `nicht-erreichbar`. Bei `ok: false` ist `tage` die Landreisezeit.
- `istAngreifbar(z, id)` = nicht tributpflichtig und `erreichbar(...).ok` (für Späher, Feldzug).
- `hatHafen(z)`, `alleTributpflichtig(z)`.
- `weltInfo(z).voelker[]` zusätzlich: `weg`, `erreichbarGrund`, `kueste`; `reisetage` = beste Reisezeit
  (kann halbe Tage haben). `bekannt` und `angreifbar` schließen Völker über See ein.
- `vorschauAngriff(...)` und `feldzugInfo(z)` zusätzlich `weg`. Feldzug im Zustand: `z.welt.feldzug.weg`
  (alte Stände: `'land'`).

`daten/handel.js`: `HANDEL`, `WARENWERT`, `SEE`, `seetage(id)`, `tagesmenge(ware)`, `handelbar(ware)`.

`welt/handel.js`
- `handelInfo(z, volkId)` → `{ ok, grund?, volk, name, tribut, weg, tage, muenzen, kaufen: [{ ware, preis, rest,
  bestand, platz }], verkaufen: [{ ware, preis, rest, bestand }] }`. Gründe: `unbekannt`, `kein-markt`,
  `feindlich`, `braucht-hafen`, `nicht-erreichbar`.
- `kannHandeln(z, volkId, 'kaufen' | 'verkaufen', ware, menge)`, `kaufe(z, volkId, ware, menge)`,
  `verkaufe(z, volkId, ware, menge)` → `{ ok, menge, muenzen }` oder Absage; zusätzliche Gründe `menge`,
  `nicht-im-angebot`, `tagesmenge` (`rest`), `zu-teuer` (`fehlt.muenzen`), `lager-voll` (`platz`),
  `fehlt-ware` (`bestand`), `zu-wenig` (Verkauf brächte keine ganze Münze).
- `preisHundertstel(ware, art, tribut)`, `summe(ware, art, menge, tribut)`, `hatMarkt(z)`,
  `triumphbogenSteht(z)`, `spielStand(z)` → `{ tage, kaempfe, einwohner, forum, bogen, geeint }`.

**Ereignisse**: `handel { volk, art, ware, menge, muenzen }`, `welt-geeint { geeint }`,
`tribut-bedroht { volk, von, tage }`, `tribut-gehalten { volk, von }`, `tribut-verloren { volk, herr, bericht }`.

**Zustand**: `z.welt.handel = { tag, rest: { volkId: { kaufen: { ware: n }, verkaufen: { ware: n } } } }`
(wird beim ersten Handel angelegt), `z.welt.geeint = { takt, tag }` (fehlt bis zum Sieg), `z.welt.kaempfe`
(Zähler der Feldzug-Kämpfe), `z.welt.voelker[id].droht = { von, tag }` (nur während einer Drohung),
`z.statistik.handel = { gekauft, verkauft, ausgegeben, eingenommen }`.

**Bedienung**
- `ui/handel.js`: `starteHandel(uiEl)`, `oeffneHandel(volkId)`, `schliesseHandel()`, `handelOffen()`,
  `wegText(v)`, `tageText(tage)`, `handelTeil(z, v)` (Knopf oder Satz für die Tafel), `zielInhalt(el, z, zahl, von)`.
  Eigene Ebene `.handel-ebene` (z-index 45, über der Weltkarte).
- `ui/spielende.js`: `starteSpielende(uiEl)`, `zeigeSiegbild()`, `siegbildOffen()`. Hört auf `welt-geeint`,
  wartet, solange der Kampfschirm offen ist, spielt einmal `sieg`.
- `grafik/weltkarte.js`: `seeRoute(a, b)` (Kartenpixel, ohne Browser), `lage.marsch.weg = 'see'` zeichnet ein
  Schiff auf der Route, `lage.hafen = true` ein Hafen-Zeichen westlich von Rom.

**Prüf-Adressen**
- `?pruef&szene=voll&sieg` – Siegbild.
- `?pruef&szene=voll&welt=roemer&handel=roemer` – Handelsfenster.
- `?pruef&szene=voll&welt=karthager` – Küstenvolk ohne Hafen. Mit Hafen: Den Gebäudetyp gibt es in diesem Zweig
  nicht; im Browser vorher `GEBAEUDE.hafen` behelfsweise anlegen (sonst stolpert das Dorf über den unbekannten Typ),
  dann ein Gebäude `{ typ: 'hafen', status: 'aktiv', … }` in `z.gebaeude` legen.
