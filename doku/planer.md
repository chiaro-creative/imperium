# Angriffsplaner (KONZEPT 13.4, Bedienung)

Stand 15.12.2026, Zweig `bau-planer`. Die Rechnung (Gruppen, Seiten, zwei Fronten, Späher) liegt in `welt/welt.js` und
`welt/kampf.js` (siehe `doku/militaer.md`, Abschnitt 5) – hier ist nur die Bedienung dazu.

## 1. Was der Spieler sieht

**Tafel des Volks (Weltkarte)** – wenn ein Angriff möglich ist und Soldaten da sind:
- „Angreifen“ (rot, wie bisher, der schnelle Weg in einem Schritt: Truppen, eine Formation, Reserve, Vorhersage,
  „Losmarschieren“ – alte Form von `schickeArmee`; das Tutorial benutzt ihn) und daneben gleich groß „Angriff planen“.
- Späher: Knopf „Späher schicken“ mit „5 Brot · 1 Tag fort“, darunter ein Satz, was er bringt. Unterwegs: „Späher
  unterwegs – zurück in 3:58“. Danach: „Erkundet für noch 6 Tage“ (unter einem Tag: „Erkundet, noch 2:10“). Geht es
  nicht: „Späher schicken: Es fehlen 3 Brot.“ usw. (aus `kannSpaehen`). Nicht erreichbare Völker zeigen keinen Späher
  (die Tafel sagt schon, warum).

**Der Planer** (eigener Schirm über der Karte; schließt mit X und Escape; merkt sich den Plan beim Schließen):
- Kopf: „Angriff auf die Etrusker“ und der Weg („1 Tag Marsch“ / „über See, 1½ Tage“).
- Links das **Lagebild** (Canvas, `grafik/planbild.js`): die Siedlung von oben, vier Seiten, jede ein großes
  Tippfeld (die Fläche ist an den Diagonalen geteilt). Seit KONZEPT 15.3 ist es die echte Stadt: unerkundet nur Umriss,
  Tore und Sitz mit „?“, Schild „Nord ?“; erkundet mit Mauern, Türmen, Gräben und Häusern, dazu der Weg der gewählten
  Gruppe und „Am Weg: Graben, Tor, 2 Türme“. Schild „Ost schwach“ (grün) / „West stark“ (rot). „Stadt ansehen“ zeigt sie
  groß (`src/ui/stadtansicht.js`).
  Die rote Fahne am Weg und der rote Strich am Schild markieren die Seite zum Dorf („Rote Fahne: hier kommst du an.“).
  Die Gruppen stehen als kleine Soldaten in ihrer Farbe vor ihrer Seite (Vorhut gold, Hauptheer rot, Reserve blau –
  die Reserve weiter draußen). Die Seite der gewählten Gruppe hat eine goldene Linie. Darunter ein Satz, was die
  gewählte Gruppe tut, und der Späher.
- Mitte die **Gruppen** als drei Reiter („Hauptheer · 13 · Ost“, „Vorhut · leer · Süd“). Gruppe antippen → Seite im
  Lagebild antippen. Für die gewählte Gruppe: je Einheit Name, „x frei“ bzw. „x im Hauptheer“, − / Zahl / + und
  „alle“/„keine“; langes Drücken auf − / + zählt schnell (nach 0,4 s alle 0,15 s, dann alle 0,06 s). Die Liste rollt in
  sich, „mehr ▾“ zeigt, dass unten noch Einheiten stehen. Darunter die fünf Formationen als Bild (grüner Unterrand =
  passt gegen dieses Volk, roter = passt schlecht) und ein Halbsatz zur gewählten.
- Rechts **was es bringt**: „Gute Aussichten / Offener Ausgang / Schlechte Aussichten“, „Du 129“ gegen „Gegner 11–18“
  (erkundet: eine Zahl), Proviant und Weg, dann höchstens vier Gründe, das Wichtigste zuerst.
- Unten „Vorschlag“, die Absage in einem Satz (aus `vorschauAngriff` → `kannAngreifen`/`planAus`) und
  „Losmarschieren“ (grau, solange es nicht geht).

## 2. Regeln, die der Planer festlegt

**Verteilen.** Was eine Gruppe nimmt, fehlt den anderen; nie mehr, als da ist. Zu Beginn stehen alle Soldaten im
Hauptheer. Vorhut und Reserve **leihen beim Hauptheer**: Ist nichts frei, nimmt „+“ / „alle“ einen Soldaten aus dem
Hauptheer; was sie wieder hergeben („−“ / „keine“), geht ins Hauptheer zurück. Nur was das Hauptheer selbst hergibt,
bleibt im Dorf („x frei“). So marschiert ohne Absicht niemand zu wenig mit.

**Start.** Gemerkter Plan für dieses Volk (sonst: alles im Hauptheer, Linie, Seite zum Dorf; Vorhut und Reserve leer –
das ist der einfache Angriff). Ein gemerkter Plan wird an die Truppen angepasst: Fehlt etwas, geht es zuerst der
Reserve ab, dann der Vorhut, dann dem Hauptheer; neue Soldaten (und solche, die keine Gruppe hatten) kommen ins
Hauptheer.

**Vorschlag** (eine erklärbare Regel, wenige Vorschauen, keine spürbare Wartezeit). Seit Fassung 15 richtet er sich bei einer
erkundeten Stadt nach der Aufstellung der Wachen (siehe doku/kampf-15.md): `verteilt` alles auf die schwache Seite, `bewacht`
zwei Fronten an anderen Seiten ohne Reserve, `leibwache` halbes Heer als Reserve an einer anderen Seite. Der passende Plan wird
nur genommen, wenn die Vorschau damit mehr ergibt. Sonst gilt:
1. Reserve wie beim schnellen Weg: `reserveVorschlag` (34 % der Armee), gleichmäßig aus den Feldtruppen
   (`reserveAus`); Rammbock und Katapult bleiben vorne.
2. Hauptheer an die schwächste bekannte Seite; unerkundet an die Seite zum Dorf (sie ist immer normal).
3. Haben die vorderen Truppen mindestens 2 × 5 Mann: Vorhut aus den billigsten Einheiten (kleinster Angriffswert
   zuerst), etwa 40 % der Mann, mindestens 5, das Hauptheer behält mindestens 5; Vorhut an eine andere, nie starke
   Seite (unerkundet: die nächste nach der Seite zum Dorf). Genommen wird die Teilung nur, wenn `vorschauAngriff`
   damit mehr ergibt als ohne (z. B. nicht, wenn die Vorhut gegen Mauern den Rammbock des Hauptheers verlöre).
4. Jede Gruppe bekommt die Formation, die mit ihren Truppen gegen dieses Volk den höchsten `armeeWert` hat
   (bei Gleichstand Linie). Die Reserve steht an der Seite des Hauptheers.

**Gründe** (Gewicht → Reihenfolge, höchstens vier): Vorhut/Hauptheer zu klein – wird aufgerieben (100) ·
Aufstellung der Wachen (95, nur erkundet) ·
zu wenig Brot (90) · starke Seite: Gegner +20 % (85) · Seiten unbekannt – schick einen Späher bzw. „Der Späher bringt
bald die Seiten“ (80) · Zange braucht 10 Soldaten (72) · Formation passt schlecht (70) · „Die Seite Ost ist schwach:
Gegner −20 %“, wenn erkundet und ungenutzt (66) · Zwei Fronten: +5 % (60) · Schwache Seite: Gegner −20 % (58) ·
Rammbock hebt die Mauer (zum Teil) auf (55) · Formation passt (50) · „Vorhut an eine andere Seite: +5 %“, wenn das
Hauptheer groß genug ist und kein Rammbock dabei verloren ginge (45) · Mauern: Keil oder Rammbock hilft (40) ·
Gleiche Seite: Die Vorhut fängt den ersten Stoß ab (30). Prozentzahlen kommen aus `WELT.gruppen`.

## 3. Schnittstellen

### ui/planer.js
- `startePlaner(uiEl)` – einmal (ruft `ui/weltschirm.js` in `starteWeltschirm`). Hängt Meldungen an die Ereignisse
  `spaeher-los` und `spaeher-zurueck` (Texte `meldung.spaeher-*` aus `texte/militaer.js`).
- `oeffnePlaner(volk, { nachLos })`, `schliessePlaner()`, `planerOffen()`, `aktualisiere()`.
- Für die Tafel: `spaeherTeil(z, v, klasse)` → Knopf oder Satz (oder null), `spaeherSig(z, v)`,
  `spaeherLage(z, volk)` → `{ art: 'unterwegs' | 'erkundet' | 'bereit' | 'nein' | null, text, preis?, grund? }`.
- Logik ohne Browser: `leererPlan(volk)`, `startPlan(z, volk)`, `setzeAnzahl(plan, gruppe, id, zahl, da,
  { ausHauptheer })`, `frei(plan, da, id)`, `nochMoeglich(plan, da, gruppe, id)`, `zugeteilt(plan, id, ohne)`,
  `passePlanAn(plan, da, { neueInsHauptheer })`, `vorschlag(z, volk)`, `planGruende(z, volk, plan, vorschau?)`
  → `[{ art: 'gut' | 'warn' | 'tipp', text }]`, `merkePlan(z, volk, plan)`, `gemerkterPlan(z, volk)`.
- Plan = `{ gruppen: { vorhut, haupt, reserve: { trupps { einheit: n }, formation, seite } } }` – dieselbe Form, die
  `schickeArmee(z, { ziel, gruppen })` und `vorschauAngriff(z, volk, { gruppen })` nehmen (leere Gruppen fallen dort weg).

### grafik/planbild.js
- `zeichnePlanbild(leinwand, { seiten, zugewandt, gruppen: { name: { seite, soldaten } }, aktiv })`,
  `seiteBei(leinwand, x, y)` → `'n' | 'o' | 's' | 'w'`, `GRUPPEN_FARBEN`. Nur Farben aus `PAL`.

### Spielstand
- `z.ui.plaene[volk]` = letzter Plan je Volk (beim Losmarschieren und beim Schließen gemerkt). Fehlt in alten
  Ständen; kaputte Einträge werden beim Lesen verworfen bzw. auf die Vorgabe gesetzt. Keine Änderung an `migriere`.

### Texte, CSS
- `src/texte/planer.js` (Vorsilbe `planer.`), `src/ui/planer.css` (Klassen `planer-…`).

### Prüf-Adressen
- `?pruef&szene=voll&welt=etrusker&weltmodus=planer` – Planer gleich offen (braucht Soldaten; die Szene `voll` hat
  keine – per Skript `erzeugeEinwohner` mit `rolle = 'soldat'`, `einheit = …`).
- Skripte, mit denen geprüft wurde (Soldaten anlegen, drei Gruppen setzen, Späher zurückholen, Losmarschieren bis zum
  Kampfbild): Notizordner `n-planer/*.txt` dieses Auftrags.
