# Führung: Hinweise am Ort, Aufstieg-Fenster, Hilfe

Leitsatz: zeigen, wenn es dran ist – kurz, einmal, am Ort. Höchstens drei Blasen, je höchstens zwei Sätze, du-Form.

## Hinweise am Ort (`src/ui/hinweise.js`, reine Logik ohne DOM)

- `HINWEISE` – Liste in Rangfolge. Jeder Eintrag: `{ id, amOrt?, hoch?, auchWelt?, eilig?, wann(z, lage), zeilen(z, lage) }`.
  `zeilen` liefert 1–3 Blasen `{ schluessel, werte?, zeigeAuf?, feld? }` (wie die Tutorial-Phasen).
  - am Ort (kommen, sobald man dort ist): `kampf-gruppen`, `planer`, `gunst`, `rivale`, `wahl` (`gunst`/`rivale`: doku/diplomatie.md)
  - nach Zustand (nur im Dorf ohne offenes Fenster oder Auswahl): `ueberfall` (auch auf der Karte, wartet nicht), `hafen-baubar`,
    `hafen-fertig`, `rodung` (ab Forum 4, solange noch nie gerodet wurde und eine Seite Platz hat; zwei Blasen:
    Bauen-Knopf, dann der Streifen im Norden – doku/rodung.md), `werkzeug`, `luxus`, `handel`, `triumphbogen`, `geeint`
- `naechsterHinweis(z, lage, { seitStart, seitLetztem }, nur?)` → `{ id, hoch, zeilen } | null`.
  `lage` = `{ ort: 'dorf'|'welt'|'kampf'|'anderes', auswahl, weltModus, planerKnopf, spaeherKnopf, gunstTeil, feldzugFertig, kampfVor, kampfSprung }`.
- Pausen: `HINWEIS_PAUSE = { nachStart, zustand, amOrt }` (ms). Nach dem Laden kommt nichts sofort, zwischen zwei
  Zustands-Hinweisen liegt eine lange Pause – alte Spielstände bekommen sie so einzeln.
- Vermerk im Spielstand: `z.statistik.bedienung.hinweise = { <id>: 1 }` (`hinweisStand`, `hinweisGesehen`, `merkeHinweis`).
  Ein Hinweis gilt als gesehen, sobald er beginnt. Fehlt das Feld (alter Spielstand), wird es angelegt.
- Zahlen in den Texten kommen aus den Daten (`WELT.spaeher.sichtTage`, `WELT.gruppen`, `REGELN.werkzeugBonus`, `VOLK.luxus` …).

## Ablauf (`src/ui/tutorial.js`)

- `pruefeHinweise()` läuft jede Sekunde, aber nicht während Intro, Tutorial-Kapitel oder `?pruef` ohne `&hinweise`.
- Hinweise laufen als Decimus-Kapitel `'hinweis'` (Phase `lesen` mit `amOrt: true`): schließt keine Fenster, beendet keinen Baumodus.
- Über dem Kampfbild: Klasse `hinweis-hoch` am `.hud` hebt Fänger, Rahmen und Blase über z-index 70.
  Solange ein Hinweis läuft, trägt `.hud` die Klasse `hinweis-an` (Meldungen ruhen).
- Zum Prüfen: `(await import('/src/ui/tutorial.js')).zeigeHinweis(id)` – zeigt den Hinweis sofort, wenn er gerade passt (→ true).

## Fenster nach dem Forum-Ausbau

- `AUFSTIEG` (in `hinweise.js`): je Stufe die wichtigsten Neuerungen in Reihenfolge, Einträge `typ`, `einheit:<id>`,
  `ausbau:<typ>`, `rezept:<typ>`. `aufstiegInhalt(stufe, EINHEITEN)` → `{ zeilen (≤ AUFSTIEG_ZEILEN), ausserdem: [typ] }`;
  alles andere, was ab der Stufe baubar ist, steht unter „Außerdem“.
- `forumSpanne(z)` → `{ von, bis }`: alle Stufen seit `z.statistik.bedienung.forumGezeigt`. Mehrere Stufen auf einmal stehen
  in einem Fenster untereinander; ein offenes Fenster wächst mit (`aktualisiere`).
- `hud.js` öffnet das Fenster bei `forum-ausgebaut`, wenn nichts anderes läuft; sonst holt `pruefeHinweise` es im Dorf nach.
- Texte: `aufstieg.<eintrag>` (ein Satz, warum), sonst `gebaeude.<typ>`.

## Hilfe (`src/ui/fenster-menue.js`)

- Zwei Gruppen: „Für den Anfang“ und „Später“ (ab Forum 4). Jedes Thema ist ein `<details class="hilfe-thema" data-thema>`
  mit `.hilfe-kopf` (mind. 48 px hoch, Schrift 16 px); es ist immer nur eines offen.
- `oeffneHilfeThema(id)` öffnet ein Thema und scrollt hin (z. B. aus einem Hinweis oder zum Prüfen).
- Texte: `hilfe.<id>` und `hilfe.<id>-titel`, Werte aus den Daten.

## Texte und Stil

- `src/texte/fuehrung.js`: `hinweis.*`, `aufstieg.*`, `hilfe.*` (neue Themen).
- `src/ui/fuehrung.css`: `.hilfe-*`, `.aufstieg-*`, `.hinweis-hoch`, `.hinweis-an`.

## Senat ab Forum 4 (`src/daten/auftraege.js`)

Reihenfolge über `nurMit`: erst Weberei, dann Weide/Käserei/Forum 5/Theater/Stadthäuser; Hafen (`s-hafen`) vor Garum
(`s-garum`); Prägerei vor Forum 6; Ölpresse vor Duftöl. Belohnungen und Mengen unverändert, die zwei neuen Aufträge
in der Größe ihrer Nachbarn.
