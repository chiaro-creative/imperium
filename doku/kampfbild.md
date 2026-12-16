# Kampfbild (KONZEPT 13.5)

Der Kampf als eigener Bildschirm: die fremde Siedlung in der Mitte, die eigenen Gruppen an ihren Seiten. Die Rechnung
macht `welt/kampf.js` (Gefecht `G`), das Bild folgt ihr nur. Dateien:

| Datei | Inhalt |
|---|---|
| `src/grafik/kampfszene.js` | Siedlung bauen, Aufstellung, Figuren-Ablauf, Kamera, Zeichnen |
| `src/grafik/kampffiguren.js` | eigene Figuren des Kampfs: Reiter, Streitwagen, Elefant, Phalanx, Rammbock, Katapult, Feinde in Volksfarben |
| `src/grafik/kampfvoelker.js` | Tabelle der 20 Völker-Looks, typische Bauten je Kulturkreis, Umfärben, Banner |
| `src/grafik/kampfzeichen.js` | Fallgrube (gespannt / zugeschnappt) und Verband der Verwundeten; Prüfblatt `pruef/kampfzeichen.html` |
| `src/ui/kampfschirm.js` | Bildschirm: Kopf, Marken, Karten, Befehle, Ziehen, Sprung-Knöpfe, Prüf-Zugang |
| `src/ui/kampfbild.css`, `src/texte/kampfbild.js` | Stil und Texte (`kampfbild.*`) |

## 1. Siedlung

- Mauerring von Kachel 19 bis 33 (Mitte 26), Stein (`steinmauer`, Wachtürme an jedem Tor) wenn das Volk das Merkmal
  `mauern` hat, sonst `palisade`. Ein Tor auf jeder Seite, Straßen kreuzen sich in der Mitte, zwei Häuser, eine Halle
  und ein Blickfang je Kulturkreis.
- Links und rechts stehen die Tortürme weiter auseinander (Reihe 22 und 30), weil die hohen Türme sonst Tor und Weg
  verdecken.
- Das Dorf-Bild zeigt Tore offen. Im Kampf liegen geschlossene Flügel davor (`zeichneTorZu`), ein Stoß des Rammbocks
  lässt sie kurz nachgeben. Bricht das Tor, fliegen Splitter vor das Tor, der Torbau bleibt stehen.
- Boden und Schatten werden einmal in einen Puffer gemalt (neu nur bei `z.rev`), Gebäude und Figuren je Bild.

## 2. Völker-Looks

`VOLK_LOOK[volk] = { kreis, dach[3], banner[2], kleid[3], haut, pferd?, bauten? }`, nur Zeichen aus `palette.js`
(keine neuen Farben). Dächer von Haus/Forum/Taverne und das Banner der Wachtürme und Tore werden per Pixeltausch
umgefärbt (`dachBild`, `turmBild`, einmal gerechnet, dann gemerkt). Kulturkreise und ihre Bauten:

| Kreis | Bauten | Völker |
|---|---|---|
| italisch | Forum, Zypressen + Brunnen | Etrusker, Römer |
| griechisch | Tempel, Standbild | Griechen, Makedonen |
| ägyptisch-nubisch | Pylon, Obelisken (Nubier: Pyramide) | Ägypter, Nubier |
| punisch | Stufentempel, Palmen (Numider: Jurte) | Karthager, Phönizier, Numider |
| orientalisch | Säulenhalle, Feueraltar (Nabatäer: Felsfassade, Palmen) | Perser, Armenier, Nabatäer |
| keltisch-germanisch | Langhaus, Rundhäuser | Gallier, Germanen, Britannier, Iberer, Illyrer, Thraker, Daker |
| Steppe | Jurte, Pfähle | Skythen |

## 3. Gruppen, Seiten, Verluste

- Jede Seite hat ein eigenes Front-Raster (`welt(seite, x, y)`): x läuft aufs Tor zu, y quer. Die alte Kampf-Logik
  (Nahkampf, Schützen, Fliehen) läuft je Front darin.
- Gruppen aus `G.lage.gruppen` (neue Form) oder `G.lage.vorhut` + `G.lage.reserve` (alte Form → Hauptheer und Reserve an
  `G.lage.zugewandt`). Figuren im Verhältnis der Einheiten, zu Fuß zusammen höchstens 30, Rammbock und Katapult höchstens
  2 je Gruppe (`figurenJeGruppe`).
- Gleiche Seite: wer später kommt, stellt sich dahinter; das Hauptheer wartet, solange die Vorhut vorne noch kämpft.
  Die Reserve wartet am Rand ihrer Seite und stürmt auf `szeneReserve`.
- Verteidiger nur an den Seiten von Vorhut und Hauptheer, Zahl nach `lage.gegner`, geteilt nach dem Gewicht der Gruppen
  (`verteidigerPlan`): Nahkämpfer vor dem Tor, Schützen dahinter. Merkmale: `reiter` (gut ein Drittel), `streitwagen`
  (1–3), `elefanten` (1–2), `phalanx` (lange Speere), `bogen` (halb Schützen statt 30 %).
- Verluste: `kampfschirm.js` rechnet je Gruppe den Anteil aus `G.gruppen[name].e / e0` (während der Runde zwischen
  `G.vor.gruppen` und dem Ergebnis), daraus die Zahl stehender Figuren (`stehen()`), und gibt sie mit
  `szeneSoll(S, { vorhut, haupt, reserve }, gegner)` an die Szene. Die Szene lässt genau so viele fallen, Belagerung
  zuletzt.

## 4. Schnittstellen

```js
neueSzene(vorlage, lage, saat, optionen)   // → S. vorlage = Spielzustand (Jahreszeit), lage = G.lage
szeneStart(S); szeneSoll(S, soll, gegner); szeneReserve(S); szeneEnde(S, 'sieg' | 'niederlage' | 'rueckzug')
szeneEreignis(S, code)        // → Seite, an der es zu sehen ist, oder null
szeneSchritt(S, dt); zeichneSzene(c, S, B, H, t)
szeneZiehe(S, dx, dy); szeneSpringe(S, gruppe); szeneFrontSichtbar(S, seite, B, H); szeneStand(S)
baueSiedlung(vorlage, lage, saat, look)  // → { z, tore, tuerme, haeuser, bauten, stein }
```

`szeneStand(S)` nennt je Gruppe `{ seite, formation, figuren, stehen, soll, wartet }`, dazu `offen` (Tore), `fronten`,
`kamera`, `tuermeGetroffen`, `volk`, `kreis`.

### Überfall aufs eigene Dorf (nicht gebaut, so ginge es)

`optionen.siedlung` nimmt eine fertige Siedlung in der Form von `baueSiedlung` an: `{ z, tore: { n, o, s, w: Gebäude },
tuerme: { seite: [Gebäude] }, haeuser, bauten: [], stein }`. Für das eigene Dorf: `z` = Kopie des Spielzustands (nur
`gebaeude`, `wege`, `forum`, `zeit`), die Tore/Türme des Dorfs je Seite eintragen. Rollen tauschen: `lage.volk` = das
angreifende Volk liefert Look und Kleidung der Angreifer; dafür muss die Szene die Seiten `'e'`/`'g'` vertauscht
zeichnen (eigene Soldaten als Verteidiger an den Toren, fremde als Gruppen). Das braucht noch einen Schalter in
`neueSzene` (z. B. `optionen.verteidigen`), der die Aufstellung der beiden Seiten tauscht – der Rest (Front-Raster,
Soll je Gruppe, Kamera) bleibt gleich. Die Siedlung muss ins Feld 4…48 passen und ihre Tore an Weg-Mitte 26 haben,
sonst stimmen die Front-Raster nicht.

## 5. Bildschirm

- Kopf: „Du“ und Gegner mit Balken wie bisher, Runde in der Mitte. Darunter je Gruppe eine Marke (Name, Seite,
  Prozent / wartet / stürmt / aufgerieben). Während der Startkarte sind die Marken aus (die Karte nennt die Gruppen).
- Startkarte: je Gruppe eine Zeile „Gruppe: Seite, Formation · Einheiten (Leute)“; Leute nur, wenn sie von der Zahl der
  Einheiten abweichen (Rammbock 4, Katapult 3).
- Ergebnis: Gefallene je Einheit mit Leuten, bei mehreren Gruppen eine Zeile je Gruppe.
- Bild ziehen mit Finger oder Maus (ab 6 Pixeln Weg); die Befehle liegen nicht auf der Leinwand, darum löst Ziehen nie
  einen Befehl aus. „Vorhut“ / „Hauptheer“ unten in der Mitte nur, wenn beide an verschiedenen Seiten kämpfen; der
  Knopf der Front im Bild ist dunkel. Die Kamera springt nie von selbst; spielt ein Ereignis an einer Front außerhalb
  des Bildes, steht der Ort davor („Im Norden: …“).

## 6. Prüfen

```
?pruef&szene=voll&kampf=keil&wachen=8&bogen=3&legio=0&reiter=0&ramm=1&katapult=1&reserve=3&gegner=20&volk=etrusker
   &vorhut=4&vseite=n&seite=w&rseite=w&vform=keil&rform=linie&kampftempo=1
```

Ohne `vorhut/vseite/seite/rseite/vform/rform` wird die alte Form geschickt (Heer + Reserve an der zugewandten Seite).
Ferne Völker werden im Prüfen erreichbar gemacht (ein Nachbar wird tributpflichtig). `window.kampf`: `stand()` (mit
`gruppen` je Gruppe), `angriff()`, `reserve()`, `rueckzug()`, `ereignis(code)`, `szene()`, `springe(gruppe)`,
`ziehe(dx, dy)`.
