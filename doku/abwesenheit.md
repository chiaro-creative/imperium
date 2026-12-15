# Während du weg warst (KONZEPT 14.7)

Stand 15.12.2026. Code: `src/kern/abwesenheit.js` (Regeln, ohne Browser), `src/ui/abwesenheit.js` (Rückkehr erkennen,
Stücke, Fenster), `src/ui/abwesenheit.css`, Texte `src/texte/abwesenheit.js`, Tests `test/abwesenheit.test.js`.

## Was der Spieler erlebt

- Schließt oder versteckt er das Spiel und kommt nach **mindestens 5 Minuten** zurück, hat das Dorf weitergearbeitet:
  **ein Viertel** der Zeit wird als Spielzeit nachgeholt, höchstens **2 Stunden** zählen (= bis zu 30 Minuten
  Spielzeit = 18.000 Takte, gut 7 Spieltage).
- Dauert das Nachholen länger als ein Stück (12 ms), steht „Einen Moment …“ da; die Seite bleibt bedienbar.
- Danach das Fenster „Während du weg warst“: Dauer, dann höchstens fünf weitere Zeilen, ein Knopf „Weiter“.
  Ist außer der Dauer nichts zu sagen, kommt kein Fenster. Solange das Fenster offen ist, steht die Spielzeit.
- Meldungen aus der nachgeholten Zeit werden gesammelt wie beim Schlafen (das Wichtigste, höchstens drei, nach dem
  Fenster). Töne schweigen beim Nachholen.
- Nicht während der Einführung (Kapitel 1 offen oder noch nicht begrüßt, auch nicht während Kapitel „Truppe“/„Feldzug“
  oder eines Hinweises) und nicht mitten in einem sichtbaren Kampf. Die Zeit verfällt dann.
- Hilfe: Thema „Während du weg warst“ in der Gruppe „Am Anfang“ (nach „Schlafen“).

## Zahlen (`ABWESENHEIT` in kern/abwesenheit.js)

| Feld | Wert | Bedeutung |
|---|---|---|
| abSekunden | 300 | kürzer weg: nichts |
| hoechstSekunden | 7200 | mehr zählt nicht |
| anteil | 0.25 | so viel davon wird nachgeholt |
| zeilen | 6 | Zeilen im Fenster (mit der Dauer) |
| waren | 3 | „Hergestellt“: die größten Posten |
| hergestelltAb | 5 | weniger Hergestelltes ist nicht nennenswert |
| fehlerHoechstens | 20 | so viele Fehler in Takten, dann endet das Nachholen |

`takteFuer(sekunden)` = `floor(min(s, 7200) × 0,25 × 10)`, unter 300 s, negativ, NaN, Infinity, kein Zahlwert → 0.

## Schnittstelle (kern/abwesenheit.js)

- `istAbwesend(z)` → true **nur während des Nachholens** dieses Spielstands. Steht nicht im Spielstand (WeakMap);
  ein gespeicherter oder kopierter Stand ist nie abwesend.
- `holeNach(z, sekundenWeg)` → `{ takte, zeilen, symbole, nennenswert, teile }` auf einmal.
  `takte` 0 = nichts nachgeholt (zu kurz, unsinnig, Tutorial, Kampf). `zeilen` fertige Sätze, die erste die Dauer;
  `symbole` je Zeile ein Symbolname; `teile` die Rohzahlen (gebaut, ausgebaut, forum, hergestellt, ausgebildet,
  zugezogen, tribut, heim, spaeher, gerodet, wartet).
- `beginneNachholen(z, sekundenWeg)` → Auftrag `{ takte, rest, schritt(n) → fertig?, ende() → wie holeNach }` oder null.
  In Stücken ergibt sich genau derselbe Stand wie auf einmal (Test).
- `merkeAbreise(z, jetztMs = Date.now())` – beim Verstecken/Schließen vor dem Speichern (main.js). Läuft gerade ein
  Nachholen in Stücken, wird es vorher zu Ende gerechnet.
- `rueckkehr(z, jetztMs = Date.now())` → Sekunden weg; **verbraucht** den Zeitpunkt (zweimal zurück = einmal),
  Uhr zurückgestellt oder kein/kaputter Zeitpunkt → 0.
- `kannNachholen(z)` → `{ ok, grund: 'tutorial' | 'kampf' | 'laeuft' | 'kein-stand' }`, `imTutorial(z)`.
- `abreiseZufriedenheit(z)` → Zufriedenheit beim Beginn des Nachholens (sonst -Infinity).
- `wirdNachgeholt()` → läuft irgendwo ein Nachholen (für Bedienung und Ton).
- `takteFuer(sekunden)`, `stand(z)`, `ABWESENHEIT`.
- Ereignis **`abwesenheit { takte, zeilen }`** (KONZEPT 14.9) nach jedem Nachholen mit takte > 0 – auch wenn kein
  Fenster kommt. Es wird gemeldet, wenn istAbwesend schon wieder false ist.
- Spielstand: `z.abwesenheit = { weg }` (ms seit 1970 oder null), angelegt beim ersten Zugriff; alte Stände laden ohne.

## Prüf-Adressen

- `?pruef&szene=voll&weg=45` – so tun, als käme man nach 45 Minuten zurück (in `?pruef` sonst **nie** von selbst).
  Prüfszenen gelten dabei als „Einführung vorbei“.
- In der Konsole: `spiel.abwesenheit(minuten)` (auch ohne `?pruef`).

## Wie eine Stelle „nichts Schlimmes“ macht – die eine Zeile

Beim Nachholen laufen ganz normale Takte (`spielTakt`). Jede Stelle, an der für den Spieler etwas Schlimmes
geschähe, fragt **am Anfang der Funktion oder direkt an der Frist** mit **einer Zeile** `if (istAbwesend(z)) …` und
tut genau eins von dreien:

1. **Nicht entstehen lassen** – `if (istAbwesend(z)) return;` am Anfang der Funktion, die etwas Schlimmes beginnt
   (Überfall planen, unterwerfen, feindlich werden, wegziehen, Dorf-Ereignis erzeugen, Rivale handelt, Gunst sinkt).
   Der Zufall wird dann nicht gezogen; das ist in Ordnung (der Welt-Zufall hat einen eigenen Strom). Wer den Zufall des
   **Dorfes** (`z.saat`) zieht, soll ihn auch beim Nachholen gleich ziehen (siehe Wegzug: die Zeile steht in
   `schickeFort`, nach dem Würfeln des nächsten Abstands) – sonst läuft das Dorf anders als beim normalen Spielen.
2. **Frist verschieben** – jede **absolute Frist** einer schlimmen Sache rückt mit: in Takten je Takt um 1
   (`if (istAbwesend(z)) x.ankunft++;` – vor der Prüfung `takt >= x.ankunft`), in Tagen je Tag um 1
   (`if (istAbwesend(z)) x.tag++;` in der Tagesarbeit). So bleibt der Abstand genau, wie er bei der Abreise war:
   Eine Warnung „in 2 Tagen“ gilt nach der Rückkehr immer noch „in 2 Tagen“.
3. **Warten lassen** – etwas, das der Spieler sehen soll (der eigene Feldzug, der vor dem Ziel ankommt), wird nicht
   ausgelöst: `if (!istAbwesend(z)) kommeAn(z, w);`. Beim ersten normalen Takt danach geschieht es.

Gute Dinge laufen einfach weiter (Bauen, Herstellen, Ausbilden, Felder, Aufträge, Rodung, Zuzug, Tribut, Heimkehr
von Armee und Spähern, Reparaturen, Wachstum der KI-Völker). Hörer am Bus bekommen alle Ereignisse; wer nur
anzeigt (Meldungen, Töne), kann `wirdNachgeholt()` fragen.

Für die gleichzeitig gebauten Teile:
- **Rivale** (14.2): seine Taten (unterwerfen, nach Tributpflichtigen greifen) mit Regel 1; Abstände in Tagen
  (nächste Tat am Tag X) mit Regel 2, sonst holt er nach der Rückkehr alles auf einmal nach. Seine Drohung gegen
  einen Tributpflichtigen läuft über `v.droht` und ist schon abgedeckt.
- **Dorf-Ereignisse** (14.4): Entstehen mit Regel 1. Ein schon sichtbares Ereignis, das nach einem Tag verschwindet,
  mit Regel 2 (sonst ist es weg, bevor der Spieler es sieht).
- **Diplomatie** (14.1): „Gunst sinkt um 2 je Tag“ mit Regel 1 (`if (istAbwesend(z)) return;` vor dem Abziehen).
  Ein Bündnis, das bei zu wenig Gunst zerbräche, ebenso.

## Wo die Zeilen heute stehen

| Datei | Funktion | Regel |
|---|---|---|
| welt/welt.js | `taktWelt` → `verschiebeFristen(w)` | 2: `ueberfall.ankunft` (außer Phase 'gefecht') und `erster.ankunft` (solange 'offen') je Takt +1 |
| welt/welt.js | `taktWelt`, Feldzug Phase 'hin' | 3: `kommeAn` erst, wenn der Spieler da ist |
| welt/welt.js | `planeUeberfall` | 1 |
| welt/welt.js | `loyalitaet` | 1 (Loyalität bleibt stehen, niemand fällt ab) |
| welt/welt.js | `unterwerfung` | 1 |
| welt/welt.js | `bedroheTribut` | 2: `v.droht.tag` je Tag +1, und keine neue Drohung |
| welt/welt.js | `werdenFeindlich` | 1 |
| dorf/einwohner.js | `schickeFort` (Wegzug) | 1 |
| dorf/zufriedenheit.js | `taktZufriedenheit` | Boden: `s.wert = max(s.wert, abreiseZufriedenheit(z))` |
| ton/ton.js | `spiele` | kein Ton (`wirdNachgeholt()`) |

„Verhungern“ gibt es im Spiel nicht als Tod: Hunger senkt die Zufriedenheit, und die führt zum Wegzug – beides ist
oben abgedeckt. Das Essen wird aber normal gegessen: Wer mit wenig Brot geht, kommt zu leeren Vorräten zurück.

## Was geprüft ist (test/abwesenheit.test.js)

- 14 Saaten mit gefährlicher Lage (Jahr 5, starke feindliche Nachbarn, Tributpflichtige mit wenig Loyalität,
  KI-Reiche, je nach Saat angekündigter Überfall, Drohung, Feldzug auf dem Hinweg, Hunger, Unzufriedenheit): nach
  2 Stunden Abwesenheit kein schlimmes Ereignis, nie weniger Einwohner, Zufriedenheit nicht tiefer, kein
  Tributpflichtiger verloren, keine neue Unterwerfung, keine Haltung geändert, Drohungen und Überfall mit gleichem
  Abstand, Feldzug wartet. Gegenprobe: dieselben Lagen normal gespielt haben rund 90 schlimme Ereignisse.
- Der wartende Feldzug kämpft beim ersten Takt danach (gleiche Truppen wie ohne Abwesenheit).
- Grenzen, Deckel, Viertel; Zeitpunkt verbrauchen, Uhr zurück, kaputte Werte; Speichern/Laden des Zeitpunkts;
  alter Stand ohne `z.abwesenheit`; Tutorial und Kampf; nie „abwesend“ im gespeicherten Stand (auch mitten im
  Nachholen gespeichert und geladen).
- In Stücken = auf einmal (ganzer Stand gleich).
- Vergleich mit dem Dorf ohne Welt (gleiche Takte, ohne `taktWelt`): Lager, Gebäude, Einwohnerzahl und
  Produktionszähler gleich.
