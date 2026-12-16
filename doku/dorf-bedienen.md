# Dorf bedienen (KONZEPT 15.2)

## Säen von selbst
`dorf/produktion.js`: Ein besetztes Feld sät sich in Frühling und Sommer selbst ein, sobald es leer ist. Geerntet wird weiter von Hand.
Ein leeres Feld außerhalb der Saatzeit gilt nicht als Engpass.

## Versetzen hält nichts an
`dorf/bauen.js`: Beim Versetzen laufen Bau, Ausbau, Herstellung, Saat und Ausbildung weiter. Fehlt am neuen Platz der Straßenanschluss,
werden Straßen nachgelegt, sonst sagt eine Meldung, was fehlt (`ui/hud.js`, Ereignis `gebaeude-versetzt`).

## Aufstellungen
`dorf/aufstellung.js` (Logik), `ui/fenster-aufstellung.js` (Fenster), `ui/umbau.js` (Umbau auf leerem Feld).
Platz 1 ist immer das Dorf. Platz 2 und 3 sind Entwürfe: leeres Feld oder Kopie des Dorfs.

| Funktion | Zweck |
|---|---|
| `entwurf(z, nr)` | gemerkter Entwurf, `nr` null = der Entwurf ohne Platznummer (Forum-Aufstieg) |
| `merkeEntwurf(z, nr, plan)` | merkt den Plan, auch unvollständig |
| `uebernehmeEntwurf(z, nr, { trotzUeberfall })` | stellt das Dorf um; `{ ok, grund }` |
| `verwirfEntwurf(z, nr)` | löscht ihn |

`oeffneUmbau({ nr, titel, hinweis, abbrechbar, trotzUeberfall, beiFertig })` öffnet den Umbau. Solange er offen ist, steht die Zeit.
Jede Änderung wird sofort im Spielstand gemerkt. Nach einem Neuladen muss der Aufrufer ihn wieder öffnen, der Entwurf ist noch da.

## Sammelabriss
`ui/baumodus.js`, art `abriss`: Ziehen sammelt, mehrere Züge addieren sich, Antippen nimmt heraus. Einmal bestätigen, dann `reisseAlleAb`.
Forum und Hafen bleiben stehen. Was nicht mehr ins Lager passt, steht vorher da.

## Übersicht
`ui/fenster-wirtschaft.js`, Zahlen aus `dorf/bilanz.js`. Öffnen: `setzeUi({ menue: 'wirtschaft', uebersicht: 'gebaeude' | 'waren' | 'engpass' })`.
`warenBilanz(z)` gibt je Ware ein Urteil (`zu-wenig`, `passt`, `zu-viel`) und einen Grund, `gebaeudeBilanz(z)` je Typ Anzahl, Stufen, Zustand.

## Münzen am Tag
`muenzenJeTag(z)` aus `dorf/miete.js`: `{ miete, tribut, praegerei, ausgaben, summe }`. Steht unter der Münzzahl oben und aufgeteilt in der Übersicht.

## Ausbilden mit Auswahl
`dorf/militaer.js`: `rekrutKandidaten(z)` nennt alle, die Soldat werden können, die Besten zuerst, Leute ohne Arbeit vor Arbeitern.
`kannAusbilden(z, einheit, wer)` und `bildeAus(z, einheit, wer)` nehmen eine Liste von Einwohner-IDs; ohne `wer` wählt das Spiel selbst.
Die Auswahl steht in `ui/fenster-kaserne.js`.
