# Land roden (KONZEPT 14.3)

Ab Forum 4 kann man Wald am Rand des Baufelds roden: je Auftrag ein Streifen von zwei Kacheln an einer Seite
(Norden, Osten, Süden, Westen). Zwei Holzfäller arbeiten einen Tag lang sichtbar, die Bäume fallen nacheinander, das Holz
kommt nach und nach ins Lager. Danach gehört der Streifen zum Baufeld – auch nach jedem späteren Forum-Ausbau.

## Regeln und Zahlen (`src/daten/rodung.js`: `RODUNG`)

| Wert | Zahl |
|---|---|
| ab Forum-Stufe | 4 |
| Streifenbreite | 2 Kacheln (der letzte vor der Grenze kann 1 Kachel breit sein) |
| Münzen | 150 × Nummer der Rodung (über alle Seiten gezählt): 150, 300, 450 … |
| Werkzeug | 2 + 2 × Nummer, höchstens 12: 4, 6, 8, 10, 12, 12 … |
| Dauer | 1 Tag (2400 Takte, 4:00 Minuten bei normaler Geschwindigkeit) |
| Holz | eine halbe Einheit je Kachel, gerundet (Forum 4: 2 × 32 Kacheln → 32 Holz); volles Lager: der Rest verfällt |
| gleichzeitig | nur eine Rodung |
| Grenze | `FELD_GRENZE` in `src/kern/raster.js`: x 1…50, y 1…49 – eine Kachel Wald bleibt am Kartenrand, im Süden bleiben Uferwiese (Reihe 50) und Ufer (51) frei |

Forum 4 (Feld 10…41): nach Norden, Osten und Westen je 4 Streifen zu 2 und einer zu 1 Kachel, nach Süden 4 zu 2.

Das Baufeld ist das Forum-Quadrat plus 2 × (Zahl der Streifen) je Seite, auf `FELD_GRENZE` beschnitten. Gespeichert wird nur
die Zahl der Streifen je Seite, nicht die Lage – darum wächst das Gerodete mit jedem Forum-Ausbau mit, und das Feld ist nie
kleiner als vorher.

## Spielstand (`z.rodung`, angelegt erst beim ersten Roden)

```
z.rodung = { norden, osten, sueden, westen,   // Zahl der fertigen Streifen je Seite
             zahl,                             // Zahl aller fertigen Rodungen (für die Kosten)
             laeuft: null | { seite, nummer, start, dauer, holz, geliefert, x0, y0, x1, y1 } }
```

Ohne `z.rodung` (Spielstände bis imperium-11) ist alles wie vorher. `stand(z)` legt das Feld an und repariert kaputte Werte;
`baufeld(z)` liest es nur (legt nichts an).

## Schnittstellen

`src/kern/raster.js`
- `baufeld(z)` → `{ x0, y0, x1, y1, breite, hoehe, groesse }` – **neu: `breite` und `hoehe`**; `groesse` bleibt die Seite des
  Forum-Quadrats. Wer die Fläche braucht, nimmt `breite`/`hoehe` (das Feld ist jetzt ein Rechteck).
- `FELD_GRENZE = { x0: 1, y0: 1, x1: 50, y1: 49 }`

`src/dorf/rodung.js`
- `SEITEN`, `stand(z)`, `rodungsKosten(nummer)` → `{ muenzen, werkzeug }`, `holzAus(kacheln)`
- `streifen(z, seite)` → `{ seite, x0, y0, x1, y1, breite, laenge, kacheln } | null` (null: kein Platz mehr)
- `kannRoden(z, seite)` → `{ ok: true, seite, nummer, kosten, streifen, holz, dauer }` oder `{ ok: false, grund, … }`:
  `'unbekannt'`, `'forum-stufe'` (`abForum`), `'laeuft'` (`seite`, `rest` in Takten), `'kein-platz'` (`seite`),
  `'zu-teuer'` (`fehlt`, dazu `nummer`, `kosten`, `streifen`, `holz`)
- `rode(z, seite)` – nimmt die Kosten, startet die Arbeit, meldet `'rodung-begonnen' { seite, nummer }`
- `taktRodung(z)` – je Takt (aus `kern/spiel.js`): Holz nach und nach, am Ende Streifen ans Feld, `geaendert(z)`,
  Ereignis **`'gerodet' { seite, nummer }`**
- `laufendeRodung(z)` → `{ …laeuft, fortschritt, restTakte } | null`
- `rodungInfo(z)` → `{ zahl, je: { norden, … }, laeuft, moeglich: [seiten mit Platz] }`
- `feldMitRodung(z)` → Baufeld samt laufendem Streifen (für Natur-Bild und Kamera)

`src/dorf/hafen.js`
- `festerPlatzAuf(x, y)` → Typ, dessen fester Platz die Kachel deckt (`'hafen'`), sonst null. Der Platz des Hafens kann
  durch Roden im Süden ins Feld kommen; andere Gebäude dürfen dort nicht hin: Grund **`'hafen-platz'`** (bauen.js
  `pruefeFlaeche`, auch beim Versetzen; aufstellung.js beim Laden und im Plan → „draußen“). Die feste Straße des Hafens
  (`festeStrasse`) liegt nur außerhalb des Felds – reicht das Feld bis an den Hafen, ist sie leer und die Straße eine
  gewöhnliche.

`src/dorf/aufstellung.js`
- gespeicherte Aufstellungen merken sich das Feld: `z.aufstellungen[n].feld = [x0, y0, x1, y1]` (fehlt bei alten).
- `kannLaden` / `ladeAufstellung`: liegt ein Gebäude auf Land, das beim Speichern da war und jetzt fehlt →
  **`{ ok: false, grund: 'land-fehlt', id }`** („Ein Gebäude stand auf gerodetem Land, das es hier nicht mehr gibt.“).
  Ohne `feld` wie bisher (ungültiger Platz: an den nächsten freien).

`src/grafik/welt/natur.js`
- `naturPlan(stufe | feldRechteckInPixeln, lichtung)` – nimmt jetzt auch ein Rechteck; `feldInPixeln(f)`.

`src/grafik/rodung.js`
- `rodungObjekte(z, si, anteil)` – fallende Bäume, Stümpfe, Stämme, Holz-Symbole und die zwei Holzfäller (in die
  Tiefenliste von render-dorf.js)
- `zeichneRodungHilfe(c, z, si, t)` – Streifen in der Auswahl (gewählt: gold, schraffiert)
- `naturPlanMitRodung(z, li)` – für boden.js: während der Arbeit schon der Plan des größeren Felds; was weiter als eine
  Kachel vor dem neuen Rand wegfällt, bleibt bis zum Schluss stehen.

`src/ui/rodung.js` (+ `rodung.css`, Texte `src/texte/rodung.js`)
- Karte „Land roden“ im Baumenü, Reiter Zentrum (`rodungsKarte()`); Tippen → `starteRodungsAuswahl()`
- Auswahl: `ui.modus = 'roden'`, `ui.rodenSeite = 'norden' | … | null`; Schilder je Seite mit Fläche und Preis, Leiste unten
  mit Abbrechen und Roden (Esc / Enter). Geht es nicht, sagt die Leiste in einem Satz warum.
- `rodungTippe(sx, sy)` (aus eingabe.js), `starteRodung(uiEl)` (aus main.js)

Hinweis am Ort `rodung` (`src/ui/hinweise.js`, zwei Blasen) und Hilfe-Thema `rodung` (ab Forum 4, `fenster-menue.js`).

## Prüf-Adressen

- `?pruef&szene=roden` – Forum 4 mit Hafen, 2000 Münzen, 40 Werkzeug (Auswahl öffnen: Bauen → Zentrum → Land roden)
- `?pruef&szene=rodungarbeit&x=27&y=7&zoom=3` – Rodung im Norden, rund zur Hälfte (ohne `&steh` sieht man die Arbeit)
- `?pruef&szene=gerodet` – Norden 1, Westen 2, Süden 4 Streifen (bis ans Ufer); `&x=26&y=46&zoom=2` zeigt den Hafen
- Hinweis: `?pruef&szene=roden&hinweise`, dann `(await import('/src/ui/tutorial.js')).zeigeHinweis('rodung')`

## Grenzen, die bekannt sind

- Wird das Forum ausgebaut, während eine Rodung läuft, bezieht sich das Bild der fallenden Bäume auf den alten Streifen;
  das Ergebnis (Feld) stimmt.
- Die Überfall-Szene (`kampfszene.js`) übernimmt das gerodete Feld, zeigt aber keine laufende Rodung.
- Fallende Bäume werfen keinen Bodenschatten.
