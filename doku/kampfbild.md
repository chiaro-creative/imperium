# Kampfbild (KONZEPT 13.5)

Der Kampf als eigener Bildschirm. Die Regeln stehen in `kampf-15.md`; hier geht es um das Bild. Seit KONZEPT 15.3 rechnet
`welt/stadtkampf.js` auf dem Raster, und die Szene zeichnet genau dieses Feld (`G.feld`): Sie stellt jede Figur dorthin, wo
ihr Trupp steht, und entscheidet selbst nichts. Dateien:

| Datei | Inhalt |
|---|---|
| `src/grafik/kampfszene.js` | Figuren, Trümmer, Feuer, Geschosse, Kamera, Zeichnen |
| `src/grafik/kampffiguren.js` | eigene Figuren des Kampfs: Reiter, Streitwagen, Elefant, Phalanx, Rammbock, Katapult, Feinde in Volksfarben |
| `src/grafik/kampfvoelker.js` | Tabelle der 20 Völker-Looks, typische Bauten je Kulturkreis, Umfärben, Banner |
| `src/grafik/kampfzeichen.js` | Fallgrube (gespannt / zugeschnappt) und Verband der Verwundeten; Prüfblatt `pruef/kampfzeichen.html` |
| `src/ui/kampfschirm.js` | Bildschirm: Kopf, Marken, Karten, Befehle, Ziehen, Sprung-Knöpfe, Prüf-Zugang |
| `src/ui/kampfbild.css`, `src/texte/kampfbild.js` | Stil und Texte (`kampfbild.*`, `kampfsatz.*`) |

## 1. Siedlung

- Die Stadt kommt aus `welt/stadt.js` (`stadtVon`), im eigenen Dorf aus den echten Gebäuden (`bautenVomDorf`).
- Gefallene Mauern und Tore liegen als Trümmer da, getroffene Häuser und Türme brennen, ein kleiner Balken zeigt die
  Haltepunkte, solange jemand daran reißt.
- Boden und Schatten werden einmal in einen Puffer gemalt, Gebäude und Figuren je Bild.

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

## 3. Figuren

- Je Trupp ein bis drei Figuren. Der Strich unter den Füßen sagt, zu wem sie gehören: rot = deine, blau = die anderen.
- Verliert ein Trupp Kraft, fallen seine Figuren nach und nach. Wer flieht, läuft den Weg zurück, den er gekommen ist.
- Die Kamera folgt den Vordersten, bis du selbst ziehst. „Vorhut“ und „Hauptheer“ springen dorthin, „Übersicht“ zeigt alles.

## 4. Schnittstellen

```js
neueSzene(vorlage, G, { volk })                      // → S; vorlage = Spielzustand (Jahreszeit), G = Gefecht
szeneStart(S); szeneTakt(S); szeneSchritt(S, dt, p)  // Takt nach jedem Rechenschritt, p = Anteil bis zum nächsten (0…1)
szeneEnde(S, ausgang); szeneInDieHaeuser(S); szeneVerwundete(S, 'a' | 'v', anteile)
zeichneSzene(c, S, B, H, t)
szeneZiehe(S, dx, dy); szeneSpringe(S, gruppe | null); szeneFahre(S, x, y); szeneWeite(S); szeneZoom(S, B, H)
szeneSichtbar(S, x, y, B, H); szeneStand(S)
```

## 5. Bildschirm

- Kopf: „Du“ und Gegner mit Balken wie bisher, Runde in der Mitte. Darunter je Gruppe eine Marke (Name, Seite,
  Prozent / wartet / stürmt / aufgerieben). Während der Startkarte sind die Marken aus (die Karte nennt die Gruppen).
- Startkarte: je Gruppe eine Zeile „Gruppe: Seite, Formation · Einheiten (Leute)“; Leute nur, wenn sie von der Zahl der
  Einheiten abweichen (Rammbock 4, Katapult 3).
- Ergebnis: Gefallene je Einheit mit Leuten, bei mehreren Gruppen eine Zeile je Gruppe.
- Unter dem Kopf steht, wie weit es noch ist: „Noch 8 Felder zum Sitz“, beim Überfall „Noch 13 Felder bis zum Forum“.
- Bild ziehen mit Finger oder Maus (ab 6 Pixeln Weg); die Befehle liegen nicht auf der Leinwand, darum löst Ziehen nie
  einen Befehl aus. „Vorhut“ / „Hauptheer“ unten in der Mitte nur, wenn beide an verschiedenen Seiten kämpfen. Spielt ein
  Ereignis außerhalb des Bildes, steht der Ort davor („Im Norden: …“).

## 6. Prüfen

```
?pruef&szene=voll&kampf=keil&wachen=8&bogen=3&legio=0&reiter=0&ramm=1&katapult=1&reserve=3&gegner=20&volk=etrusker
   &vorhut=4&vseite=n&seite=w&rseite=w&vform=keil&rform=linie&kampftempo=1
```

Ohne `vorhut/vseite/seite/rseite/vform/rform` wird die alte Form geschickt (Heer + Reserve an der zugewandten Seite).
Ferne Völker werden im Prüfen erreichbar gemacht (ein Nachbar wird tributpflichtig). `window.kampf`: `stand()` (mit
`gruppen` je Gruppe), `angriff()`, `reserve()`, `rueckzug()`, `szene()`, `gefecht()`, `springe(gruppe)`, `weite()`,
`ziehe(dx, dy)`, `bis(sekunde)` (spult die Rechnung vor).
