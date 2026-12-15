# Veteranen und Chronik (KONZEPT 14.5 und 14.6)

## Veteranen – `src/dorf/veteranen.js`

Jeder Soldat zählt die Kämpfe, die er überlebt hat (`e.kaempfe`, fehlt bei alten Ständen = 0).

| Rang      | ab Kämpfen | Stärke | Zeichen                    |
|-----------|-----------:|-------:|----------------------------|
| –         | 0          | ×1,0   | –                          |
| Erfahren  | 2          | ×1,1   | ein silberner Winkel       |
| Veteran   | 5          | ×1,2   | zwei goldene Winkel        |

Alle Zahlen stehen in `VETERANEN` (erfahrenAb, veteranAb, erfahrenBonus, veteranBonus).

- Gezählt wird nach jedem Feldzug-Kampf (alle, die heimkehren, auch die Reserve) und nach jedem Überfall (alle Soldaten,
  die im Dorf überlebt haben). Rückzug zählt ebenfalls als Kampf.
- Wer Veteran wird, bekommt einen festen Beinamen aus `BEINAMEN` (aus Saat und Kennung, unter den lebenden Veteranen
  nie doppelt): `e.beiname`, für immer – auch nach dem Entlassen. Name: „Marcus der Standhafte“, „Julia die Kühne“.
- Wer fällt, entscheidet weiter allein der Kampf (unverändert). Mit dem Soldaten geht sein Rang.

### Stärke

- `armeeWert(trupps, { …, erfahrung })` und `gruppenWerte({ …, erfahrung })` in `welt/kampf.js`: `erfahrung` ist
  `{ einheit: Faktor }`, der Durchschnitt aller Leute dieser Einheit. Rammbock (4 Leute) und Katapult (3 Leute) nehmen
  den Durchschnitt ihrer Mannschaft. Fehlt `erfahrung`, rechnet alles wie vorher.
- Feldzug: `beginneGefecht` nimmt `erfahrungVon(f.leute)`. Überfall: `verteidigung(z)` multipliziert den Soldatenwert mit
  `erfahrungImDorf(z)`. Vorschau, Planer und Kaserne (`vorschauAngriff`, `armeeStaerke`) nehmen
  `erfahrungFuerTrupps(z, trupps, leuteJe)` – genau die Soldaten, die `holeSoldaten` mitnehmen würde.

### Funktionen

`kaempfeVon(e)`, `rangNach(k)`, `rangVon(e)`, `staerkeFaktor(e)`, `vollerName({ name, beiname, w })`, `anzeigeName(e)`,
`namensTeile(e)`, `zaehleUeberlebt(z, leute)` → Beförderte `[{ id, name, rang, teile }]`, `meldeBefoerderte(liste)`,
`erfahrungVon(leute)`, `erfahrungImDorf(z)`, `erfahrungFuerTrupps(z, trupps, leuteJe)`, `gefalleneAus(tote, 6)`,
`raengeJeEinheit(z)`.

### Ereignis

`veteran { id, name, rang, teile }` – `rang` ist 'erfahren' oder 'veteran', `name` mit Beinamen. Gemeldet nach
'feldzug-kampf' / 'volk-tributpflichtig' bzw. nach 'ueberfall-vorbei'.

### Bericht

Feldzug- und Überfall-Berichte haben zusätzlich
- `gefallene: { namen: [{ name, beiname?, w?, rang }], uebrige }` – Gefallene mit Rang beim Namen (höchstens 6), der
  Rest als Zahl. Fehlt, wenn kein Erfahrener oder Veteran gefallen ist.
- `befoerdert: [{ id, name, rang, teile }]`.
Ergebniskarte (`ui/kampfschirm.js`) und Bericht der Weltkarte (`ui/weltschirm.js`) zeigen daraus
„Gefallen: Marcus der Standhafte, Julia, dazu 3 Soldaten“ und „Neuer Veteran: …“ (`gefallenSatz`, `befoerdertSaetze`
in `ui/fenster-chronik.js`).

### Anzeige

- Leute-Fenster: Zeichen vor dem Namen, Beiname im Namen, Rang statt „Soldat“ rechts.
- Kaserne, „Im Dienst“: „davon n Veteranen · m erfahren“ mit Zeichen je Einheit.
- Hinweis 'veteran' (`ui/hinweise.js`), sobald der erste Veteran im Dorf ist; Hilfe-Thema „Veteranen und Chronik“.

### Messung (n-veteranen/messung.mjs)

Dieselbe Armee (10 Wachen, 8 Bogenschützen, 6 Speerträger) zieht zehnmal gegen ein Volk der Stärke 55, Gefallene
werden nachgebildet; 200 Läufe je Spalte.

| | ohne Bonus | mit Veteranen |
|---|---:|---:|
| Siege über zehn Feldzüge | 66,8 % | 81,6 % |
| Stärke-Faktor der Armee nach 10 Feldzügen | 1,000 | 1,115 |
| Veteranen nach 10 Feldzügen (von 24) | 8,7 | 11,9 |

Die erste Stunde (`test/tempo-bot.js`) ändert sich nicht: vor dem ersten Feldzug hat niemand zwei Kämpfe.

## Chronik – `src/dorf/chronik.js`

Hört auf den Bus und schreibt Einträge `{ tag, jahr, jahreszeit, art, werte }` nach `z.chronik.eintraege`. Texte
entstehen erst beim Anzeigen (`eintragText(e)` in `ui/fenster-chronik.js`, Texte in `texte/chronik.js`).

- `stand(z)` legt `z.chronik` beim ersten Zugriff an. Neues Spiel: „gruendung“. Alter Stand: „start“ („Hier beginnt
  die Chronik.“) und daraus abgeleitet Forum-Stufe, tributpflichtige Völker, Triumphbogen, Welt geeint.
- Höchstens `CHRONIK.hoechstens` = 300 Einträge. Ist die Chronik voll, fällt der älteste Eintrag mit dem kleinsten
  Gewicht (`GEWICHT`: 1 Kleinigkeiten, 2 Kämpfe und Bündnisse, 3 Gründung, Forum, Triumphbogen, Welt geeint) heraus.
  Namen werden kurz als `[name, beiname?, w?]` gespeichert, höchstens fünf je Eintrag. Volle Chronik: etwa 30–55 KB.
- `starteChronik(holeZ)` meldet die Lauscher an (in `main.js`), gibt eine Abmeldung zurück.

| Art | Ereignis | werte |
|---|---|---|
| gruendung / start | – | leute |
| forum | forum-ausgebaut | stufe (stand: 1 = abgeleitet) |
| tribut-stand | – (alter Stand) | voelker |
| winter | jahreszeit-begonnen (erster Frühling ab Jahr 2) | – |
| feldzug | feldzug-kampf | volk, sieg, rueckzug?, namen?, uebrige? |
| ueberfall | ueberfall-vorbei | volk, sieg, namen?, uebrige?, einwohner? |
| tribut-gewonnen | volk-tributpflichtig (nicht doppelt zum Feldzug) | volk |
| tribut-verloren | tribut-verloren, volk-abgefallen | volk |
| triumphbogen / geeint | triumphbogen-fertig / welt-geeint | – |
| veteran | veteran (nur rang 'veteran', je Tag zusammengefasst) | namen |
| buendnis / frieden | buendnis / frieden | volk |
| rivale-tat / rivale-besiegt | rivale-tat / rivale-besiegt | art, volk / volk |
| gerodet | gerodet | seite, nummer |
| erntefest | erntefest | jahr |
| dorf-ereignis | dorf-ereignis (nur auffällige: `AUFFAELLIGE_DORF_EREIGNISSE` oder `auffaellig: true`) | schluessel, wahl |

Die Ereignisse aus 14.9 (Bündnis, Frieden, Rivale, Roden, Erntefest, Dorf-Ereignis) melden andere Teile; die Lauscher
sind mit selbst gemeldeten Ereignissen getestet. Für Dorf-Ereignisse gibt es `chronik.dorf.<schluessel>`-Texte für
die bekannten Schlüssel, sonst einen allgemeinen Satz.

### Fenster

`CHRONIK_FENSTER` (`ui/fenster-chronik.js`, `ui/chronik.css`), im Menü „Chronik“, `setzeUi({ menue: 'chronik' })`.
Ein Buch, je Seite ein Jahr („‹ Jahr n ›“), zwei Spalten nach Jahreszeiten, je Zeile Tag und ein Satz. Am Ende des
Spiels: „Chronik lesen“ (`chronikVonVorn()` blättert auf das erste Jahr).

### Prüfen

- `?pruef&szene=voll&steh`, dann `setzeUi({ menue: 'chronik' })` – Einträge lassen sich mit
  `(await import('/src/dorf/chronik.js')).schreibe(spiel.z, art, werte)` setzen (siehe n-veteranen/chronik-fuellen.js).
- Ränge: `e.kaempfe = 5` an Soldaten setzen und `zaehleUeberlebt(z, [e])` für den Beinamen.
- Ergebniskarte: `?pruef&szene=voll&kampf=linie&wachen=12&bogen=4&reserve=0&gegner=40&kampftempo=8`.
- Tests: `node --test test/veteranen-chronik.test.js`.
