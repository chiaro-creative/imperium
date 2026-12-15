# Diplomatie und Rivale (KONZEPT 14.1, 14.2)

Zahlen stehen in `src/daten/diplomatie.js` (`DIPLOMATIE`, `RIVALE`, `ANFUEHRER`), Regeln in `src/welt/diplomatie.js`
und `src/welt/rivale.js`, Bedienung in `src/ui/diplomatie.js` (+ `diplomatie.css`), Texte in `src/texte/diplomatie.js`,
Anführer-Bilder in `src/grafik/anfuehrer.js`. Tests: `test/diplomatie.test.js`.

## Regeln: Diplomatie

- **Gunst** je Volk 0–100, Start 0, sinkt jeden Morgen um 2 (`verfallJeTag`). Ab Forum 2.
- **Geschenk**: Münzen oder Waren. Ein Punkt Gunst kostet `Stärke × 0,5` Münz-Wert (mindestens 2). Waren zählen
  mit ihrem Handelswert (`WARENWERT`), was das Volk sucht (`handel.sucht`) doppelt. Ein Geschenk je Volk und Tag,
  höchstens +30 Gunst je Geschenk; genommen wird nur, was für die Punkte nötig ist (der Rest bleibt im Lager).
  Nur an erreichbare, freie Völker (nicht tributpflichtig, nicht Untertan, nicht der Rivale). Jede Absage hat
  einen Grund (`gunst.grund.*`).
- **Frieden**: Ein feindliches Volk wird ab Gunst 30 neutral (Ereignis `frieden`). Solange seine Gunst ≥ 30 ist,
  macht die KI es nicht wieder feindlich (`welt.js werdenFeindlich`).
- **Bündnis** (Knopf „Bündnis anbieten“): gelingt sicher, nie per Zufall, wenn
  1. mindestens 2 Nachbarn des Volks dir Tribut zahlen (dein Dorf zählt als Nachbar mit), und
  2. die Gunst die **Schwelle** erreicht: `40 + Stärke × 0,2 − 8 je weiterem tributpflichtigen Nachbarn`,
     zwischen 25 und 90.
  Geht es nicht, steht darunter ein Satz, warum – bei fehlenden Nachbarn mit Namen („In Frage kommen: …“).
  Feinde müssen erst Frieden schließen.
- **Verbündete** sind `haltung: 'tribut'` mit Loyalität 60 – sie zählen überall wie Tributpflichtige (Gebiet,
  Tribut je Jahreszeit, Handel zum Tributpreis, die 20 für „Welt geeint“, Loyalität, Abfall). Das letzte Volk per
  Bündnis eint die Welt sofort. Der Vermerk „verbündet“ gilt nur, solange sie ohne Unterbrechung Tribut zahlen
  (Abfall oder neue Eroberung → nur noch tributpflichtig).

## Regeln: Rivale

- Nach der Saat fest gewählt aus Karthager, Makedonen, Ägypter, Armenier, Skythen, Perser – **nie ein direkter
  Nachbar des Dorfs** (`waehleRivale`, rührt den Zufall der Welt nicht an).
- Anführer mit Name, Beiname und kleinem Pixel-Bildnis (14 × 16, aus Code, nur Palettenfarben).
- Ab Tag 24 (zweites Jahr) unterwirft er alle 7 Tage den schwächsten freien Nachbarn seines Reichs (sein Reich
  muss 1,3-mal so stark sein, die Nachbarn des Dorfs sind wie bei der KI bis Tag 96 sicher). Jede Unterwerfung
  macht seine Hauptstadt um 5 % ihrer Startstärke stärker. Höchstens 6 Untertanen.
- Ab Tag 48 greift er höchstens alle 10 Tage nach einem deiner Tributpflichtigen an seiner Grenze (die mit der
  niedrigsten Loyalität zuerst) – über die bestehende Drohung aus `welt.js` (`v.droht`, drei Tage Warnung, dann
  entscheidet die Loyalität). Nur solange sein Reich nicht voll ist.
- Meldungen nur an Meilensteinen (1., 3., 5. Untertan, Drohung, Verlust, Sturz), höchstens eine in 2 Tagen.
- Kopfzeile der Weltkarte: „Rivale: ‹Name› · n Völker“ mit Bildnis; Tippen wählt sein Volk. Auf der Karte: Krone
  über seiner Hauptstadt, kleine Kronen über seinen Untertanen. Tafel seines Volks: Kasten „Dein Rivale“.
- **Fällt seine Hauptstadt** (Sieg in `beendeGefecht` oder auf anderem Weg tributpflichtig): alle seine Untertanen
  werden frei, neutral, Gunst +30. Danach tut er nichts mehr.
- Die zufälligen KI-Reiche aus `welt.js` bleiben neben ihm klein (höchstens 2 Untertanen), er ist nie ihr Angreifer
  und nie ihr Opfer.

## Schnittstellen

`src/welt/diplomatie.js`
- `stand(z)` – legt `z.welt.diplomatie` beim ersten Zugriff an und repariert es.
- `gunst(z, id)`, `istVerbuendet(z, id)`, `verbuendete(z)`, `nachbarLage(z, id)` → `{ nachbarn, zahlen, fehlen, noetig, haben }`,
  `schwelle(z, id)`, `preisJePunkt(z, id)`, `stueckWert(id, ware)`.
- `kannSchenken(z, id, ware, anzahl)` → `{ ok, plus, menge, gunst }` oder `{ ok: false, grund, … }`;
  `mengeFuer(z, id, ware, plus)`; `schenke(z, id, ware, anzahl)` → `{ ok, plus, menge, gunst, frieden }`.
- `kannBuendnis(z, id)`, `bieteBuendnis(z, id)` (Gründe: unbekannt, forum-stufe, verbuendet, schon-tribut, rivale,
  untertan, feindlich, nicht-erreichbar, nachbarn {fehlen, noetig, haben}, gunst {gunst, schwelle}).
- `diplomatieInfo(z, id)` (alles für die Tafel), `geschenkListe(z, id)`, `taeglichDiplomatie(z)`, `befreie(z, ids)`.

`src/welt/rivale.js`
- `waehleRivale(saat)`, `stand(z)`, `istRivale(z, id)`, `rivaleInfo(z)` → `{ volk, name, anfuehrer, untertanen,
  voelker, besiegt, naechsteTatTage }`, `rivaleFaellt(z, volkId, befreit)`, `taeglichRivale(z, tag)`.
- **Für die Abwesenheit (14.7):** `rivaleRuht(z, bisTakt)` – bis zu diesem Takt steht er still; seine Pläne
  rücken mit (`z.welt.rivale.ruhtBis`).

`src/ui/diplomatie.js`: `starteDiplomatie(uiEl)`, `gunstTeil`, `gunstSig`, `haltungText`, `rivaleKopf`, `rivaleTeil`,
`rivaleSig`, `oeffneGeschenk`, `schliesseGeschenk`, `geschenkOffen`.

**Ereignisse** (14.9): `buendnis { volk }`, `frieden { volk }`, `rivale-tat { art: 'unterwirft'|'droht'|'nimmt',
volk, anzahl, spricht, rivale }`, `rivale-besiegt { volk, befreit }`. Dazu `geschenk { volk, ware, menge, gunst, plus }`.
Die Drohung meldet wie bisher `tribut-bedroht` / `tribut-verloren`.

**Spielstand** (neu, alles in eigenen Modulen über `stand(z)` angelegt, nicht in `neuerZustand`):
- `z.welt.diplomatie = { gunst: { id: n }, geschenk: { id: tag }, verbuendet: { id: { tag, nr } } }`
- `z.welt.rivale = { volk, naechsteTat, naechsteDrohung, letzteMeldung, reich, gesagt, besiegt, ruhtBis, ruheTag }`
- `z.statistik.diplomatie = { geschenke, wert, buendnisse }`
Stände der Fassung imperium-11 ohne diese Felder laden (Test).

**Prüf-Adressen**: `?pruef&szene=voll&welt=gallier` (Tafel mit Gunst), `&gunst=50` (alle Völker auf Gunst 50),
`&schenken=gallier` (Geschenk-Fenster offen), `&rivale=4` (Rivale mit 4 Untertanen), Tippen auf „Rivale“ oben.

**Führung**: Hinweise am Ort `gunst` (Tafel eines Volks mit Gunst-Balken) und `rivale` (Karte, sobald er sein
erstes Volk hat); Hilfe-Themen `diplomatie` und `rivale` (Gruppe „später“).

## Abstimmung mit dem Probespieler

Werkzeug: `voll-bot.mjs`/`voll-lauf.mjs` (Kopie in den Notizen, Spielweise „imperium“, neu „diplomat“ = imperium mit
Geschenken und Bündnissen). Der Bot kam vorher oft nie zum Feldzug, weil die Routine (Pause/Weiter im Wechsel)
jeden Handgriff belegte; dafür schaut er jetzt jede Spielminute zuerst auf Karte und Diplomatie. „Vorher“ ist mit
diesem verbesserten Bot auf dem unveränderten Spiel gemessen. Spielminuten bis „Welt geeint“:

| Saat | vorher (ohne 14.1/14.2) | mit Rivale, Bot ohne Diplomatie | mit Rivale und Diplomatie |
|------|------|------|------|
| 1 | 888 | 804 | 801 |
| 2 | 952 | 1008 | 793 |
| 3 | 802 | 856 | 792 |
| Mittel | 881 (14,7 h) | 889 (14,8 h) | 795 (13,3 h) |

Erste Abstimmung (Punktpreis 0,2, +40 je Geschenk, Schwelle ab 30): 557 / 797 / 566 min – zu kurz, daher die
heutigen Werte. Ohne die Grenze „Drohung nur, solange sein Reich nicht voll ist“ nahm der Rivale immer wieder
dieselben Völker; der Lauf blieb dann bei 13 von 20 hängen.
