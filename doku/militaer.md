# Militär und Kampflogik (KONZEPT 13.3 / 13.4)

Seit KONZEPT 15.3 entscheidet das Raster (`kampf-15.md`) über den Ausgang. Einheiten, Grenze, Gruppen und Vorschau unten
gelten weiter; die Quoten in Abschnitt 4 stammen aus der alten Rechnung.

Stand 15.12.2026, Zweig `bau-militaer`. Was hier steht, ist gebaut und getestet. Die Bedienung des Angriffsplaners
(Gruppen, Seiten, Späher auf der Karte) ist **nicht** gebaut – die Logik dafür steht bereit (Schnittstellen unten).

## 1. Einheiten

Alle Werte in `src/daten/einheiten.js`. `leute` = so viele Einwohner bindet eine Einheit (Ausbildung, Soldatengrenze,
Sicherheit, Proviant, Verluste). `ort` = wo sie ausgebildet wird; die Kaserne braucht es immer.

| Einheit | Forum | Ort | Leute | Kosten | Ausbildung | Angriff / Verteidigung | stark gegen | schwach gegen |
|---|---|---|---|---|---|---|---|---|
| Wache | 2 | Kaserne | 1 | 5 Bretter | 30 s | 2 / 3 | – (billig, schnell, Sicherheit 3) | – |
| Bogenschütze | 3 | Kaserne | 1 | 1 Bogen, 5 Bretter | 40 s | 4 / 3 | Phalanx, Elefanten | Reiter |
| Speerträger | 3 | Kaserne | 1 | 1 Waffen, 5 Bretter | 40 s | 3 / 5 | Reiter, Streitwagen, Elefanten | Bogen |
| Legionär | 4 | Kaserne | 1 | 1 Waffen, 1 Schilde | 50 s | 6 / 7 | viele Krieger, Bogen | Reiter |
| Reiter | 4 | Stall | 1 | 1 Pferde, 1 Waffen | 50 s | 7 / 2 | Bogen, Streitwagen, Wüste | Phalanx, Mauern, Berge, Wald, Elefanten |
| Rammbock | 5 | Werkstatt | 4 | 20 Bretter | 60 s | 2 / 0 | öffnet das Tor (siehe unten) | – |
| Katapult | 5 | Werkstatt | 3 | 30 Bretter, 10 Quader | 70 s | 7 / 2 | Mauern, Berge | Reiter, Wald |

Behoben: Die Wache war schlechter als der billigere Bogenschütze. Jetzt kostet nur die Wache keine Kriegsware, kommt
eine Stufe früher und ist schneller; Bogenschütze = Angreifer, Speerträger = Verteidiger. Ein Test prüft, dass keine
Einheit nur eine schlechtere, teurere andere ist.

**Rammbock:** Jeder Rammbock hebt den Mauer-Vorteil des Gegners für 20 Mann seiner **Gruppe** auf
(`mauerAufgehoben`: min(1, Rammböcke × 20 ÷ Einwohner der Gruppe ohne Rammbock-Mannschaft)). Gegen Völker ohne Mauern
zählt nur sein Angriff 2. In der Verteidigung taugt er nichts (0).

**Gebäude** (`src/daten/gebaeude.js`): Stall 3×2, ab Forum 4, 50 Bretter / 30 Ziegel / 30 Münzen, einmalig.
Belagerungswerkstatt (`werkstatt`) 3×3, ab Forum 5, 80 Bretter / 40 Quader / 50 Münzen, einmalig. Antippen öffnet das
Kasernen-Fenster. Sprites fehlen noch (Grafik-Auftrag).

## 2. Soldatengrenze

`soldatenGrenze(z)` = Anteil der Kaserne (Stufe 1: 50 %, Stufe 3: 70 %) von **allen** Einwohnern, auch denen, die
gerade im Feldzug oder als Späher fort sind. `unterWaffen(z)` zählt Soldaten (in Einwohnern) + Rekruten + die Armee
im Feld. Ausbilden geht nur, wenn `unterWaffen + leute ≤ Grenze`. Damit lässt sich die Grenze nicht mehr umgehen,
indem man die Armee losschickt und nachbildet. Text: „Höchstens {grenze} deiner Leute dürfen unter Waffen stehen.“

## 3. Angriff in drei Gruppen, vier Seiten, Späher

- **Gruppen:** Vorhut, Hauptheer, Reserve – jede mit eigenen Truppen, Formation und Seite (n/o/s/w).
- **Seiten:** Jede Siedlung hat eine schwache (0,8), eine starke (1,2) und zwei normale Seiten (1). Die dem Dorf
  zugewandte Seite ist immer normal – wer ohne Plan angreift, kämpft genau wie vorher. Fest je Spielstand aus der
  Welt-Saat (`neueSeiten`, rührt den Zufallsstrom der Welt nicht an); nach einem Sieg über das Volk neu verteilt
  (`seitenNr + 1`, Erkundung verfällt). Alte Spielstände bekommen sie beim Laden. Wert einer Gruppe ÷ Seitenfaktor.
- **Zwei Fronten:** Vorhut und Hauptheer an verschiedenen Seiten, beide mindestens 5 Mann (Einwohner) → beide +15 %.
  Hat eine weniger als 5 Mann, wird sie aufgerieben (−25 %), und es gibt keinen Zuschlag.
- **Gleiche Seite:** Die Verluste treffen zuerst die Vorhut; bei zwei Fronten trägt jede Front nach ihrer Stärke.
  Fällt die Vorhut unter 30 % ihres Starts: Ereignis `vorhut-aufgerieben`.
- **Reserve:** eigene Formation und Seite; greift von selbst nach Runde 2 ein (`WELT.feldzug.reserveSelbstNach`)
  oder wenn die Front bricht.
- **Späher:** kostet 5 Brot und einen Einwohner (frei, sonst ein nicht fest eingeteilter Arbeiter; nie Soldaten),
  der für Hin- und Rückweg fort ist (doppelt so schnell wie eine Armee, je Weg mindestens ½ Tag). Danach ist das Volk
  6 Tage erkundet: Stärke genau, alle vier Seiten sichtbar. Ziel nur, was `istAngreifbar` erlaubt.
- **Niederlage:** Das Volk wird feindlich; Bericht und Meldung sagen es.

## 4. Gemessene Quoten

Reserve (4000 Läufe, gleiche Stärke, Reserve ein Drittel; Skript außerhalb des Projekts):

| Reserve | Siegquote |
|---|---|
| keine | 49,6 % |
| gerufen nach Runde 1 | 63,0 % |
| gerufen nach Runde 2 | 62,5 % |
| nie gerufen (kommt nach Runde 2 selbst) | 62,5 % |

Geplant gegen planlos (`test/gruppen.test.js`, 2000 Läufe je Seite, Gallier Stärke 62 – Mauern, viele Krieger;
10 Wachen, 8 Bogenschützen, 6 Speerträger):

| Angriff | Siegquote |
|---|---|
| planlos: alte Form, Linie, Reserve nach Vorschlag, Seite zum Dorf | 45 % |
| geplant: Späher; Vorhut (Wachen) im Keil an normaler Seite, Hauptheer im Keil an der schwachen – zwei Fronten | 100 % |

Gegen stärkere Gallier (gleiche Truppen): Stärke 75 → 6 % gegen 97 %, Stärke 85 → 0 % gegen 80 %, Stärke 95 → 0 %
gegen 49 %. Ein guter Plan ist also etwa 40 % Stärke wert (Seite × 1,25, zwei Fronten × 1,15, passende Formation).

## 5. Schnittstellen

### Daten
- `EINHEITEN[id]` = { name, mehrzahl, abForum, ort, leute, kosten, ausbildung, sicherheit (je Einwohner), angriff,
  verteidigung, gegen { merkmal: Zuschlag }, mauerBrecher? }; `EINHEITEN_IDS`; `leuteJe(id)` (unbekannt → 1); `ORTE`.
- `WELT.gruppen` { zweiFronten, frontMindestLeute, aufgerieben, seiteSchwach, seiteStark },
  `WELT.spaeher` { brot, tempo, mindestTage, sichtTage }, `WELT.feldzug.reserveSelbstNach`.

### dorf/militaer.js
- `kannAusbilden(z, id)` → { ok, kosten, dauer, leute? } oder grund: `unbekannt`, `keine-kaserne`, `im-bau`,
  `forum-stufe` {abForum}, `kein-stall`, `stall-im-bau`, `keine-werkstatt`, `werkstatt-im-bau`,
  `zu-viele-soldaten` {grenze}, `keine-einwohner` {leute?}, `zu-teuer` {fehlt}.
- `bildeAus` → { ok, einwohner, helfer? [ids] }; Eintrag der Warteschlange trägt `helfer`.
- `entlasse(z, id)` → { ok, einwohner, leute [ids] }. `soldaten(z)` zählt Einheiten (Einwohner ÷ leute).
- neu: `unterWaffen(z)`, `soldatenAnteilJetzt(z)`.

### welt/kampf.js
- `GRUPPEN`, `SEITEN`, `leuteIn(trupps)`, `mauerAufgehoben(trupps)`.
- `armeeWert(trupps, { merkmale, formation, proviant, seite, front, zangeSoldaten })` → auch `leute`, `mauerAuf`.
- `gruppenWerte({ gruppen, merkmale, proviant, seiten })` → { gruppen { name: { wert, grund, soldaten, leute,
  formation, seite, seitenFaktor, front ('eine' | 'zwei' | 'aufgerieben'), bonus, mauerAuf, trupps } }, zweiFronten,
  eigene, reserve, gesamt }.
- `neuesGefecht({ gruppen: { name: { wert, seite?, … } }, zweiFronten, rammbock, katapult, … })` (alte Form mit
  `eigene`/`reserve` geht weiter). Im Gefecht: `G.gruppen[name]` = { e, e0, wartet, stand ('kaempft' | 'aufgerieben'
  | 'wartet' | 'unterwegs' | 'da'), runde, …mitgeführt }; jeder Verlaufsschritt trägt `gruppen { name: Stärke }`.
- `gefechtErgebnis(G).gruppen` = { name: { start, rest, anteil, stand } }.
- Neue Ereignis-Codes: `zwei-fronten`, `vorhut-aufgerieben`, `rammbock-tor` (statt tor/mauer), `katapult-turm`.

### welt/welt.js
- `schickeArmee(z, { ziel, gruppen: { vorhut?, haupt?, reserve?: { trupps, formation = 'linie', seite = zugewandt } } })`
  oder alt `{ ziel, trupps, formation, reserve }`. Neue Gründe: `formation-unbekannt`, `seite-unbekannt`,
  `gruppe-unbekannt`, `keine-front`. Proviant je Einwohner.
- `z.welt.feldzug.gruppen`, `.wissen { erkundet, seiten }`; `G.lage` zusätzlich { gruppen, zweiFronten, seiten,
  wissen, zugewandt } (`lage.vorhut` = alle, die sofort kämpfen, wie bisher).
- Bericht: `gruppen { name: { trupps, verluste, formation, seite, stand, anteil } }`, `zweiFronten`, `wissen`,
  `feindlich` (Niederlage), `seitenNeu` (Sieg).
- `vorschauAngriff(z, volk, { gruppen })` (alt: `(z, volk, trupps, formation)`) → zusätzlich leute, erkundet,
  seiten, zweiFronten, gruppen { …, seitenFaktor: null wenn unerkundet }. Rechnet nur mit dem, was der Spieler weiß:
  unerkundete Seiten zählen 1, Gegner als Spanne.
- Späher: `kannSpaehen(z, volk)` → { ok, brot, hinTakte, rueckkehrTakte } oder grund `unbekannt`, `forum-stufe`,
  `nicht-angreifbar`, `spaeher-unterwegs`, `zu-teuer` {fehlt}, `keine-einwohner`; `schickeSpaeher(z, volk)` →
  { ok, rueckkehrTakt }; `spaeherInfo(z)` → [ { volk, phase, ankunftTakt, rueckkehrTakt, restTakte, name } ].
- `seitenInfo(z, volk)` → { n, o, s, w } (null, wenn nicht erkundet); `zugewandteSeite(volk)`.
- `weltInfo` je Volk zusätzlich: erkundet, erkundetBis, seiten, zugewandt, spaeher (bool).
- Zustand: `z.welt.spaeher` [ { volk, start, ankunft, rueckkehr, einwohner } ]; je Volk `seiten`, `seitenNr`,
  `erkundetBis`.
- Ereignisse: `spaeher-los` { volk, rueckkehrTakt, einwohner }, `spaeher-zurueck` { volk, erkundetBis, einwohner }.

### Oberfläche
- Kasernen-Fenster (`src/ui/fenster-kaserne.js`): alle sieben Einheiten mit Werten, stark/schwach in Worten, Leute je
  Einheit, Sperrgrund in einem Satz; Grenze samt Anteil des Volkes. Stall und Werkstatt öffnen es auch.
- Texte: `src/texte/militaer.js`; CSS: `src/ui/militaer.css`.

### Prüf-Adressen
- `?pruef&szene=voll&kampf=keil` – Prüfkampf (alte Form). Neue Einheiten: `&legio=3&reiter=2&ramm=1&katapult=1`,
  dazu wie bisher `&wachen= &bogen= &speer= &reserve= &gegner= &volk= &kampftempo=`.
- `pruef/figuren.html` zeigt alle sieben Soldaten.
