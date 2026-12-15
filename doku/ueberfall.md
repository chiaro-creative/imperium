# Sichtbarer Überfall auf das eigene Dorf (KONZEPT 13.6)

Kommt ein Überfall an und jemand sieht zu, wird er ein Gefecht in Runden im eigenen Dorf – mit demselben Bildschirm wie
der Angriff auf fremde Siedlungen, nur mit getauschten Rollen („Dorf“ gegen das Volk). Sieht niemand zu (Seite im
Hintergrund, Tests, Ladeprobe), kämpft das Dorf allein: Ergebnis, Zufall und Bericht sind genau wie vor dem Umbau
(Prüfsummen in `test/ueberfall-gefecht.test.js`).

| Datei | Inhalt |
|---|---|
| `src/welt/welt.js` | `kommeUeberfall` (Ereignis, Übernahme), `beginneUeberfall`, `beendeUeberfall`, `arbeitRuht` |
| `src/welt/kampf.js` | `kannMiliz`, `rufeMiliz`, `inDieHaeuser`; Miliz kommt in `gefechtRunde` dazu |
| `src/daten/welt.js` | Zahlen unter `WELT.ueberfall.mauer` und `WELT.ueberfall.haeuser` |
| `src/grafik/kampfszene.js` | Szene im eigenen Dorf: `neueSzene` erkennt `lage.ueberfall`, `findeEingang`, `szeneMiliz` |
| `src/ui/kampfschirm.js` | Ablauf, Karten, Knöpfe, Prüf-Zugang `&ueberfall=` |
| `src/texte/kampfbild.js`, `src/ui/kampfbild.css` | Texte `ueberfall.*` (dazu vier Schlüssel ohne Vorsatz, s. u.), Stil |
| `src/dorf/produktion.js` | Arbeitsruhe: Betriebe stehen, Grund `arbeit-ruht` |

## 1. Ablauf

1. `taktWelt` → `kommeUeberfall` sendet `ueberfall-angekommen { volk, richtung, uebernimm() }`.
2. Ruft jemand `uebernimm()` (der Kampfschirm, wenn er frei ist und `document.hidden` falsch), bleibt der Überfall mit
   `phase: 'gefecht'`, `kampfSaat` (Zufall der Welt in diesem Moment) und `angekommen` (Takt) stehen. Sonst wird er
   sofort gerechnet wie bisher.
3. Der Schirm schließt Weltkarte, Bau-Modus, Gebäudekarte und Fenster und holt `beginneUeberfall(z)` → Gefecht `G`
   mit `G.lage` (Volk, Seite, Truppen, Türme, Ballisten, Fallen, Ring, Miliz). Ein fester Zufall aus `kampfSaat` macht
   dasselbe Gefecht wie ohne Zuschauer – ohne Befehle geht es genauso aus.
4. Startkarte („Die Gallier greifen an“, Richtung, Eingang, besondere Truppen, eigene Verteidigung, Hilfe) →
   „Verteidigen“ → Runden wie beim Angriff (10 s je Runde, `&kampftempo=` beschleunigt).
5. Ende: `beendeUeberfall(z, G)` → Bericht; die Szene zeigt Flucht (gehalten) oder Plünderung; dann die Ergebniskarte,
   „Zurück ins Dorf“ schließt alles (auch das Bericht-Fenster, das die Weltkarte zum Überfall öffnet).
6. Sicherheitsnetz: steht ein Überfall nach 2 Tagen noch in `phase: 'gefecht'` (z. B. Seite geschlossen), rechnet
   `taktWelt` ihn selbst zu Ende. Beim Laden wird eine kaputte Phase verworfen.

## 2. Die zwei Befehle (je einmal, nur mit Zuschauer)

**Alle an die Mauer** (rechts, wo beim Angriff „Reserve“ sitzt)
- Alle erwachsenen Einwohner, die keine Soldaten sind, kämpfen ab der nächsten Runde mit:
  `WELT.ueberfall.mauer.jeEinwohner` = 0,5 je Einwohner (eine Wache zählt 3). 20 Leute ≈ gut 3 Wachen – spürbar,
  nicht übermächtig. Geht nicht mehr, wenn der Kampf schon entschieden ist.
- Kosten: danach ruht im ganzen Dorf einen halben Tag die Arbeit (`ruheTakte` 1200). Betriebe stehen
  (`taktBetrieb` macht nichts), die Gebäudekarte nennt den Grund („Alle waren an der Mauer …“). Felder wachsen weiter.
- Geht der Kampf trotzdem verloren, fallen Einwohner: Miliz × (Verlust des Dorfs) × 0,3, höchstens 3, und es
  bleiben immer mindestens 4 Einwohner. Ihre Namen stehen im Bericht.

**In die Häuser** (links, wo beim Angriff „Rückzug“ sitzt, zweimal tippen)
- Der Kampf endet sofort als verloren. Von den Kampfverlusten der Soldaten bis dahin sterben 0,3 statt 0,5; Einwohner
  sterben keine.
- Geplündert und beschädigt wird trotzdem, aber weniger: Die Angreifer müssen nicht kämpfen und zünden nur an, was
  draußen liegt. Es zählt nie als klare Niederlage – nichts im Ring, nicht das Forum, kein Zuschlag beim Plündern.
  Begründung: Wer aufgibt, verliert Waren, aber keine Menschen; wer kämpft und klar verliert, verliert mehr Gebäude.

## 3. Das Bild

- Das echte Dorf als Kopie (`dorfKopie`): alle Gebäude an ihren Plätzen, Straßen, Forum-Stufe, Uhrzeit. Zwei
  Abweichungen: vor dem Eingang lässt die Szene die Bäume weg (13 Kacheln hinaus, 5 zu jeder Seite), und Fallen
  zeichnet sie selbst (offen / zugeschnappt).
- `findeEingang(z, seite, geschlossen)`: Strahlen vom Forum nach außen finden die Mauer der Seite. Ring zu: Tor auf der
  Seite der Angreifer (nah an der Achse), sonst ein Tor auf einer anderen Seite, sonst die Mauer. Ring offen: die Lücke
  auf ihrer Seite (oder eine Seite ohne Mauer), sonst eine andere. → `{ seite, art: tor|mauer|luecke|offen, x, y }`.
- Das Front-Raster der Angriffs-Szene wird an den Eingang verschoben (`GEO`), dadurch funktionieren Laufen, Tor,
  Pfeile und Kamera wie beim Angriff. Der Angriff auf fremde Siedlungen ist unverändert (gleiche Bewegungen Bild für
  Bild, nachgeprüft gegen den alten Stand).
- Angreifer: eine Gruppe, Krieger ihres Volks mit Schützen und besonderen Truppen (Reiter, Streitwagen, Elefanten, je
  nach Merkmal), kommen von außen. Verteidiger: eigene Soldaten in ihren Figuren vor dem Tor (bei Lücke dahinter),
  Bogenschützen hinter der Mauer, dazu 1–4 Leute aus dem Dorf mit Werkzeug. Türme und Ballisten in 10 Kacheln schießen
  (Ballisten mit Bolzen), Fallen in 12 Kacheln schnappen zu, wenn jemand darüber läuft („Eine Falle schnappt zu.“).
- „Alle an die Mauer“: drei von vier Einwohnern (höchstens 12 Figuren) rennen aus den Häusern nahe am Tor hinaus, das
  Tor geht kurz auf, das Bild schwenkt ans Tor.
- Verloren / „In die Häuser“: das Tor bricht, die Verteidiger laufen in die nächsten Häuser, Plünderer holen Säcke aus
  einem Lager nahe am Tor (sonst aus den nächsten Betrieben) und tragen sie hinaus, die beschädigten Gebäude brennen in
  der Szene. Die Flammen im Dorf danach sind nicht Teil dieser Arbeit (nur `g.schaden`).

## 4. Schnittstellen

- Ereignis `ueberfall-angekommen { volk, richtung, uebernimm() }` (welt.js).
- `beginneUeberfall(z)` → G oder null; `beendeUeberfall(z, G)` → Bericht; `arbeitRuht(z)`.
- `kannMiliz(G)`, `rufeMiliz(G, wert, leute)`, `inDieHaeuser(G, anteil)` (kampf.js); `G.miliz { wert, leute, stand
  'unterwegs'|'da', runde }`, `G.haeuser`, neues Runden-Ereignis `miliz-kommt`.
- Zustand: `z.welt.ueberfall.phase = 'gefecht'`, `.kampfSaat`, `.angekommen`; `z.welt.arbeitRuhtBis` (Takt).
- Bericht zusätzlich (nur gesehen): `gesehen`, `befehle { mauer, haeuser }`, `miliz { leute, wert, runde } | null`,
  `toteEinwohner` (Namen), `arbeitRuhtBis`.
- Szene: `neueSzene(vorlage, lage, saat)` mit `lage.ueberfall`, `findeEingang`, `szeneMiliz(S, leute)`,
  `szeneEnde(S, 'gehalten'|'gepluendert'|'haeuser', { brennt: [ids] })`, `szeneStand(S).ueberfall`.
- `betriebZustand` liefert `grund: 'arbeit-ruht'`. Texte dafür: `betrieb.arbeit-ruht`, `rat.arbeit-ruht`,
  `grund.arbeit-ruht`, dazu `ereignis.miliz-kommt` (alle in `src/texte/kampfbild.js`).

## 5. Prüfen

- `?pruef&szene=voll&ueberfall=gallier` – Ring 12 … 39 mit Toren in der Mitte, Türme, Balliste und Fallen an der Seite
  der Angreifer, Überfall kommt nach 3 Takten. Weitere Schalter: `&richtung=norden|osten|sueden|westen`,
  `&ring=zu|stein|offen|kein`, `&soldaten=6`, `&bogen=2`, `&speer=`, `&legio=`, `&reiter=`, `&tuerme=2`,
  `&ballisten=1`, `&fallen=3`, `&gegner=24`, `&ankunft=3` (Takte), `&kampftempo=4`.
- `window.kampf`: `verteidigen()`, `mauer()`, `haeuser()`, `art()` ('feldzug' | 'ueberfall' | null), `bericht()`,
  dazu wie bisher `stand()`, `szene()`, `ziehe()`.
