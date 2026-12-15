# Kleine Ereignisse im Dorf (KONZEPT 14.4)

## Was es gibt

Ab und zu steht eine Figur mit einem Zeichen über dem Kopf im Dorf: ein Händler am Markt, ein Wanderarbeiter an der
Baustelle, ein Fund am Waldrand, eine Gauklertruppe am Forum. Tippt man auf die Figur oder links auf den Eintrag
„Im Dorf“ unter dem Senats-Ziel, öffnet sich eine Karte mit zwei Wahlen. Auf jedem Knopf stehen Preis und Nutzen
(„10 Münzen → 20 Bretter“). „Nein danke“ kostet nichts. Wer nichts tut, verliert ebenfalls nichts: Nach einem Spieltag
geht die Figur wieder.

Regeln (Zahlen in `src/daten/ereignisse.js`, `EREIGNIS_REGELN`):

| Regel | Wert |
|---|---|
| Abstand zwischen zwei Ereignissen | 1800–3600 Takte (3–6 min Spielzeit), gezählt ab dem Ende des letzten |
| erstes Ereignis eines neuen Spiels | frühestens nach 6000 Takten (10 min), Streuung bis +600 |
| Dauer | 2400 Takte (ein Spieltag), danach ohne Folgen weg |
| gleichzeitig | höchstens eines |
| Wiederholung | nicht eines der letzten 5 |
| passt gerade keines | neuer Versuch nach 600 Takten |
| wartet (die Uhr steht) | Tutorial-Kapitel läuft, Überfall unterwegs, Feldzug im Gefecht, Weltkarte oder Kampfbild offen, `setzeEreignisRuhe(true)` |
| Zufall | eigener Zufall aus der Saat des Spielstands (`z.ereignisse.saat`), `z.saat` bleibt unberührt; gleiche Saat = gleiche Folge |

Größe der Wirkung: Mengen in den Daten gelten für Forum 1 und wachsen mit der Forum-Stufe
(`MASS`: 1 · 2 · 2,5 · 3 · 3,5 · 4 · 4,5 · 5). Der Warengewinn einer Wahl (Warenwert der Aufträge, Nutzen minus Preis)
bleibt unter `BUDGET` (60 auf Forum 1, 120 auf Forum 2, 160 auf Forum 3 …). Gemessen bringt ein Dorf mit dem
Senats-Probespieler etwa 60 (Forum 1), 160 (Forum 2) und 200 (Forum 3) Warenwert je Minute, das Budget liegt also
bei höchstens zwei Minuten Ertrag. Bau schneller: höchstens 900 Takte (1:30). Zufriedenheit auf Zeit: höchstens +8 für
höchstens einen Tag. Zuzug: genau ein Einwohner, nur bei freiem Wohnplatz.

Wirkungen gehen nur über vorhandene Wege: Lager (Waren nehmen und geben), Zufriedenheit auf Zeit (neu in
`dorf/zufriedenheit.js`, auch für das Erntefest nutzbar), ein Einwohner zieht ein (`erzeugeEinwohner`), ein laufender
Bau wird kürzer (`rest` des Gebäudes mit dem längsten Rest).

## Die 19 Ereignisse

| Schlüssel | ab Forum | Ort | Bedingung | Wahlen (Mengen für Forum 1) | Chronik |
|---|---|---|---|---|---|
| haendler | 2 | Markt | Münzen da | 10 Münzen → 10 Bretter · → 5 Quader · → 5 Ziegel | ja |
| wanderarbeiter | 1 | Baustelle | Bau läuft | 6 Brot → Bau 1:00 früher · 6 Brot → Einwohner (Wohnplatz frei) · 12 Weizen → Bau 0:45 | ja |
| fund | 1 | Waldrand | Holzfäller | → 15 Holz · 4 Brot → 12 Münzen | ja |
| schatz | 3 | Waldrand | Steinbruch oder Mine | 8 Brot → 22 Münzen · → 25 Stein | ja |
| fest | 1 | Taverne | – | 8 Brot → +5 Zufr. 1 Tag · 3 Wein → +8 (ab Forum 2) · 10 Weizen → +3 | ja |
| tier | 1 | Feld | Weizenfeld | 8 Weizen → Bau 0:45 · → 8 Münzen · 8 Weizen → 15 Holz | ja |
| baecker | 1 | Bäckerei | Bäckerei | 10 Holz → 8 Brot · 10 Weizen → 6 Brot | |
| nachbarin | 1 | Haus | Haus und Sägewerk | 5 Bretter → +4 Zufr. · 8 Stein → +4 | |
| familie | 1 | Forum | Wohnplatz frei | 5 Brot → Einwohner · → 10 Holz | |
| baumeister | 2 | Baustelle | Bau läuft | 6 Münzen → Bau 1:30 · 5 Bretter → Bau 1:00 | |
| fischer | 4 | Hafen | Hafen | 6 Brot → 12 Fisch · 6 Münzen → 10 Fisch | |
| winzer | 2 | Taverne | Taverne | 10 Brot → 5 Wein · 10 Münzen → 5 Wein | |
| toepfer | 2 | Lehmgrube | Lehmgrube oder Ton | 12 Ton → 5 Ziegel · 15 Holz → 5 Ziegel | |
| schmied | 3 | Schmied | Eisen oder Schmelze | 3 Eisen → 3 Werkzeug · 3 Eisen → 2 Waffen | |
| steinmetz | 2 | Steinbruch | Steinbruch | 15 Stein → 6 Quader · 6 Brot → Bau 0:45 · 10 Holz → 5 Bretter | |
| gaukler | 1 | Forum | – | 5 Brot → +4 Zufr. 1 Tag · → +2 für einen halben Tag | |
| hirte | 4 | Weide | Weide, Weberei oder Gerberei | 8 Brot → 9 Wolle · 8 Münzen → 5 Leder | |
| bote | 3 | Forum | Quader oder Ziegel im Lager | 6 Quader → 16 Münzen · 6 Ziegel → 16 Münzen | |
| floesser | 1 | Ufer | – | 6 Brot → 18 Holz · 6 Münzen → 15 Holz | |

Gezeigt werden die ersten zwei Wahlen, deren Bedingung gilt. Kann man eine Wahl gerade nicht bezahlen, bleibt sie
sichtbar, grau, mit einem Satz darunter („Dir fehlen 5 Münzen.“, „Kein Platz im Lager für Bretter.“).

## Für die Chronik

Auffällig (`auffaellig: true`, landen über `dorf-ereignis` in der Chronik): **fest, fund, schatz, wanderarbeiter,
haendler, tier** – genau die Liste `AUFFAELLIGE_DORF_EREIGNISSE` in `dorf/chronik.js`. „Nein danke“ und Ablauf
melden nur `dorf-ereignis-vorbei` und stehen nicht in der Chronik.

## Schnittstellen

Logik `src/dorf/ereignisse.js`:

- `taktEreignisse(z)` – je Takt aus `spielTakt` (kern/spiel.js)
- `stand(z)` – legt `z.ereignisse` beim ersten Zugriff an: `{ saat, naechstIn, offen, letzte, zahl, gewaehlt }`;
  `offen = { schluessel, rest, stufe, ort: { kx, ky, x, y, gebaeude }, wahlen: [{ nr, kosten, waren, bau?, zuzug?, freude? }] }`
- `starte(z, schluessel, { erzwinge })`, `waehle(z, nr)`, `lehneAb(z)`, `offenesEreignis(z)` (mit `ok`/`grund` je Wahl),
  `moegliche(z)`, `passt(z, def)`, `kannWaehlen(z, wahl)`, `wartegrund(z)`, `laufenderBau(z)`, `findeOrt(z, def)`
- `setzeEreignisRuhe(an)` – für die Abwesenheit (14.7): solange an, steht die Uhr
- `ereignisHaken.warten` – Funktion der Bedienung (Weltkarte, Kampfbild, Tutorial)

Zufriedenheit `src/dorf/zufriedenheit.js`: `gibZufriedenheitAufZeit(z, punkte, takte, grund)`,
`zufriedenheitAufZeit(z)`; neues Feld `z.zufriedenheit.aufZeit = [{ punkte, bis, grund }]`, Grund `auf-zeit` in der
Zufriedenheits-Liste.

Bus:

- `dorf-ereignis-neu { schluessel }` – Figur erscheint
- `dorf-ereignis { schluessel, wahl, auffaellig? }` – eine Wahl wurde genommen (KONZEPT 14.9, Chronik)
- `dorf-ereignis-vorbei { schluessel, grund: 'nein' | 'abgelaufen' }`
- `einwohner-zugezogen` wie bisher beim Zuzug

Bedienung `src/ui/ereignis.js`: Fenster `ereignis` (`setzeUi({ menue: 'ereignis' })`), Eintrag `.ereignis-eintrag`
im linken Seitenfeld, Hinweis `ereignis` (drei Blasen, `ui/hinweise.js`), Hilfe-Thema `ereignisse`.
Grafik `src/grafik/ereignis-figur.js`: Figur im Tiefen-Sortieren, Blase mit Zeichen, Treffer-Fläche ≥ 44 × 44.

Prüfen:

- `?pruef&szene=voll&ereignis=<schluessel>` – Ereignis sofort, Kamera auf der Figur, Karte offen
- `… &ereigniszu` – nur Figur und Eintrag
- `window.spiel.ereignis.starte('haendler')`, `.oeffne()`, `.waehle(0)`, `.nein()`, `.offen()`, `.moegliche()`,
  `.liste()`, `.bald(takte)`, `.stand()`

## Tempo

Senats-Probespieler, Saaten 1–6, 60 Minuten; „mit“ nimmt bei jedem Handgriff sofort die wertvollste bezahlbare Wahl
(obere Grenze: ein Mensch wählt nicht immer).

| | Forum 2 (Median) | Forum 3 (Median) | erster Feldzug (Median) | Einwohner nach 60 min |
|---|---|---|---|---|
| ohne | 7,4 min | 23,4 min | 24,8 min | 28–52 |
| mit (11–12 Wahlen je Stunde) | 7,4 min | 23,2 min | 22,8 min | 27–53 |

Forum 2 ist gleich (das erste Ereignis kommt erst nach 10 min). Forum 3 bleibt im Median gleich, nur in Saat 1 kommt es 4 min früher. Der erste Feldzug kommt im
Mittel 2 min früher (zwischen 1 und 4 min je Saat). Vorher waren Händler, Fund und Flößer großzügiger: Da kam der
Feldzug 3 bis 5 min früher, und in einer Saat brauchte Forum 3 doppelt so lange. Deshalb wurden diese Mengen gesenkt.
