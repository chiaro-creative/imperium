# Grafik: öffentliche und militärische Bauten, Forum 4–8, Schaden

Stand 15.12.2026, Zweig `bau-sprites2`.

## Neue Gebäudebilder (`src/grafik/sprites/gruppe-f.js`)

Alle über `registriereGebaeude`, je eine Stufe. Die Baustelle kommt wie bei allen anderen aus dem Register.

| Typ | Größe | Variante | Animation | Nachtlicht |
|---|---|---|---|---|
| `stall` | 3×2 | – | Laterne, ein Pferd nickt | Laterne |
| `werkstatt` (Belagerungswerkstatt) | 3×3 | – | – | zwei Lampen in der Halle |
| `badehaus` | 3×3 | – | Wasser glitzert; Dampf aus Kamin und Becken nur, wenn es arbeitet und Holz im Lager ist | Fenster, Tür |
| `theater` | 4×3 | `'v'` = gespielt (Zuschauer als Punkte) | Feuerschalen; Schauspieler auf der Bühne, wenn gespielt wird | Feuerschalen, Bühne |
| `triumphbogen` | 3×2, begehbar | – | Feldzeichen-Tücher, Flammen, Glanz | Feuerschalen |
| `balliste` | 2×2 | – | Wimpel, Fackel | Fackel |
| `fallen` | 1×1, flach | `'a0'`–`'a2'` (aus der Lage, damit Reihen nicht gleich aussehen) | – | – |

„Arbeitet“ heißt (für Dampf und Zuschauer): Status `aktiv` oder `ausbau`, `an !== false`, mindestens ein
Arbeiter, und `z.lager[ware] >= 1` (Badehaus: `holz`, Theater: `stoff`). Die Grafik liest das nur, sie ändert nichts.

Triumphbogen: Der Durchgang ist ausgeschnitten (`clearRect`). Figuren, die hinter der Vorderkante stehen, werden vor
dem Bogen gezeichnet und sind im Durchgang sichtbar; die Pfeiler verdecken sie. Figuren vor der Vorderkante stehen davor.

## Forum (`gruppe-a.js`)

Variante `'s1'`–`'s8'` (aus `z.forum.stufe`, über 8 wie 8). Stufen 1–3 unverändert. Dazu kommt je Stufe:

- 4: zwei Bronzestatuen vor den äußeren Säulen
- 5: goldene Giebelfiguren, Akrotere, Goldkante am Gesims
- 6: zwei Fahnenmasten auf dem Dach (wehen)
- 7: acht Säulen statt sechs, vergoldeter First und Stirnziegel
- 8: roter Teppich auf der Treppe, Lorbeergirlanden, goldene Victoria auf dem Giebel, Adler auf dem First

`hoehe` des Forums ist jetzt 58 statt 44, damit Adler und Masten Platz haben.

## Steinmauer Stufe 2 „verstärkt“ (`gruppe-d.js`)

Höher (38 statt 31 Pixel), Zinnen, Strebepfeiler vor der Front und an senkrechten Zügen, Sockel aus dunklen
Bossenquadern. Die Variante bekommt den Zusatz `n<maske>` (Bits 8 = links, 2 = rechts, 1 = unten), wenn dort eine
niedrigere Mauer steht (Palisade oder Steinmauer Stufe 1). Zu dieser Seite fällt die Mauer auf die Höhe von Stufe 1
ab, mit Umriss, damit Stufe 1 und 2 sauber aneinanderstoßen.

`mauerVariante`: Mauern schließen an eine **Balliste** genauso an wie an einen Wachturm.

## Schaden (`render-dorf.js`)

Für jedes Gebäude mit `status === 'aktiv'` und `g.schaden > 0`, ohne Zutun der Gebäudebilder:

- `export function schadenPhase(schaden)` → `null` oder `{ brennt, russ, rauch }`, bezogen auf `SCHADEN_TAKTE = 2400`
  (gleich `ueberfall.schadenTakte` in `daten/welt.js`; ändert sich dort der Wert, hier mitziehen):
  - Rest > 2/3: brennt, Ruß 3, Rauch 2 (dicke Rauchfahne)
  - Rest > 1/3: Ruß 2, Rauch 1
  - sonst: Ruß 1, wenig Rauch
- Flammen sitzen dort, wo das Bild oben geschlossen ist (1–3 je nach Breite), Ruß als gerasterte Flecken nur
  auf dem Bild. Beides wird einmal je Bild berechnet und gemerkt (WeakMap).
- Nachts glühen die Flammen schwach nach (`zeichneSchadenNacht`, nach dem Nachtlicht).

## Prüfen

- `pruef/sprites-f.html` – alle neuen Bauten neben alten; `?modus=forum` Forum 1–8; `&nacht` mit Nachthälfte; `&zoom=`, `&t=`.
- `pruef/gruppe-f-szene.js` – Szenen im laufenden Spiel (`?pruef&steh`):
  `const m = await import('/pruef/gruppe-f-szene.js'); m.szene(window.spiel, 'dorf' | 'mauer' | 'bogen' | 'schaden' | 'brand5', { zoom, nacht })`;
  `await m.messe(5000)` misst die Abstände der Bildwechsel.
- `test/sprites-f.test.js`.
