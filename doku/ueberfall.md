# Sichtbarer Überfall auf das eigene Dorf (KONZEPT 13.6)

Seit KONZEPT 15.3 geht der Kampf im Dorf weiter; die Regeln dazu stehen in `kampf-15.md`. Hier: Ablauf, Befehle, Prüfen.

Kommt ein Überfall an und jemand sieht zu, wird er ein Gefecht in Runden im eigenen Dorf – mit demselben Bildschirm wie
der Angriff auf fremde Siedlungen, nur mit getauschten Rollen („Dorf“ gegen das Volk). Sieht niemand zu (Seite im
Hintergrund, Tests, Ladeprobe), kämpft das Dorf allein – mit derselben Rechnung und demselben Ergebnis
(`test/stadtkampf.test.js`, `test/ueberfall-gefecht.test.js`).

| Datei | Inhalt |
|---|---|
| `src/welt/welt.js` | `kommeUeberfall` (Ereignis, Übernahme), `beginneUeberfall`, `beendeUeberfall`, `arbeitRuht` |
| `src/welt/stadtgefecht.js` | `neuerUeberfall`, die Runden, `haeuserZu`; `kannMiliz`, `rufeMiliz`, `inDieHaeuser` bleiben in `kampf.js` |
| `src/daten/welt.js` | Zahlen unter `WELT.ueberfall.mauer` und `WELT.ueberfall.haeuser` |
| `src/grafik/kampfszene.js` | Szene im eigenen Dorf (`G.ueberfall`) |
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
- `G.eingang` (aus `stadtgefecht.js`) sagt, wo der Weg der Angreifer durch deinen Ring führt: `{ seite, art:
  tor|mauer|luecke|offen, x, y, stein }`. Die Startkarte nennt ihn.
- Alle Figuren stehen, wo die Rechnung sie hat. Türme und Ballisten schießen auf den, den sie gerade treffen, Fallen
  schnappen zu, wenn jemand darauf tritt.
- „Alle an die Mauer“: Die Bürger laufen als eigene Trupps dorthin, wo der Feind drückt.
- Verloren / „In die Häuser“: Die Verteidiger laufen in die nächsten Häuser, die Plünderer nehmen mit, was sie erreichen,
  und ziehen auf ihrem Weg ab. Es brennt genau, was danach beschädigt ist.

## 4. Schnittstellen

- Ereignis `ueberfall-angekommen { volk, richtung, uebernimm() }` (welt.js).
- `beginneUeberfall(z)` → G oder null; `beendeUeberfall(z, G)` → Bericht; `arbeitRuht(z)`.
- `kannMiliz(G)`, `rufeMiliz(G, wert, leute)`, `inDieHaeuser(G, anteil)` (kampf.js); `G.miliz { wert, leute, stand
  'unterwegs'|'da', runde }`, `G.haeuser`, neues Runden-Ereignis `miliz-kommt`.
- Zustand: `z.welt.ueberfall.phase = 'gefecht'`, `.kampfSaat`, `.angekommen`; `z.welt.arbeitRuhtBis` (Takt).
- Bericht zusätzlich (nur gesehen): `gesehen`, `befehle { mauer, haeuser }`, `miliz { leute, wert, runde } | null`,
  `toteEinwohner` (Namen), `arbeitRuhtBis`.
- Bericht immer: `erreicht { lager, lagerZahl, forum, breschen, naehe }`. Szene: siehe `kampfbild.md`, Abschnitt 4.
- `betriebZustand` liefert `grund: 'arbeit-ruht'`. Texte dafür: `betrieb.arbeit-ruht`, `rat.arbeit-ruht`,
  `grund.arbeit-ruht`, dazu `ereignis.miliz-kommt` (alle in `src/texte/kampfbild.js`).

## 5. Prüfen

- `?pruef&szene=voll&ueberfall=gallier` – Ring 12 … 39 mit Toren in der Mitte, Türme, Balliste und Fallen an der Seite
  der Angreifer, Überfall kommt nach 3 Takten. Weitere Schalter: `&richtung=norden|osten|sueden|westen`,
  `&ring=zu|stein|offen|kein`, `&soldaten=6`, `&bogen=2`, `&speer=`, `&legio=`, `&reiter=`, `&tuerme=2`,
  `&ballisten=1`, `&fallen=3`, `&gegner=24`, `&ankunft=3` (Takte), `&kampftempo=4`.
- `window.kampf`: `verteidigen()`, `mauer()`, `haeuser()`, `art()` ('feldzug' | 'ueberfall' | null), `bericht()`,
  dazu wie bisher `stand()`, `szene()`, `ziehe()`.
