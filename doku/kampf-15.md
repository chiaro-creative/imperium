# Kampf in der Stadt (KONZEPT 15.3)

Erst planst du, dann siehst du zu. Der Kampf endet nicht mehr an der Mauer, er geht bis in die Mitte.

## 1. Die Regeln in Klartext

**Gemeinsam für Angriff und Überfall**
- Jeder Trupp steht auf einem Feld der Karte und geht zu Fuß seinen Weg. Er sucht sich immer den leichtesten: lieber
  durch eine Lücke als durch ein Tor, lieber durch ein Tor als durch eine Mauer, um ein Haus lieber herum.
- Mauer, Tor, Turm, Haus und Forum halten verschieden viel aus. Der kleine Balken im Bild zeigt, wie viel noch übrig ist.
- Ein **Graben** macht langsam. Wer darin steckt, schlägt schwächer zu und wird leichter getroffen. Verteidiger steigen
  nicht in ihren eigenen Graben, sie warten am Rand.
- Eine **Falle** trifft einmal je Kampf den Ersten, der darauf tritt.
- **Türme** schießen auf den Nächsten, etwa fünf Felder weit, **Ballisten** acht. Ein Turm schützt also, was bei ihm steht.
- In einer **Bresche** (ein gefallenes Tor oder Mauerstück) ist es eng. Nur wenige kommen zugleich durch, und sie kämpfen
  dort schlechter.
- Ein Kampf dauert höchstens 7 Runden zu 10 Sekunden. Danach ziehen die Angreifer ab.

**Überfall auf dein Dorf**
- Sie kommen aus der angesagten Richtung und wollen zum Forum. Was am Weg liegt, zünden sie an und plündern es, höchstens
  fünf Gebäude, dazu das Forum. Was sie nicht erreichen, bleibt heil.
- Deine Soldaten stellen sich ihnen dort entgegen, wo ihr Weg ins Dorf führt. Die Bürger kämpfen rund ums Forum mit.
  Geht der Weg durch ein Tor, stehen sie dahinter – auch wenn der Ring anderswo eine Lücke hat – und bleiben dort, solange
  das Tor steht (`wandLeine`).
- Verloren ist erst, wenn das Forum fällt oder niemand mehr kämpft.
- **Nichts wird zerstört.** Beschädigte Gebäude stehen nach einer Niederlage einen Tag still, nach einem Sieg einen halben.
  Mauern und Tore sind danach wieder ganz.
- Von jeder Ware geht höchstens ein Viertel verloren. Eine Grundmenge ist immer sicher, je heilem Lager mehr. Erreichen sie
  kein Lager, nehmen sie viel weniger mit.
- Vorwarnung (ein Tag), Ruhezeit danach (drei Tage) und die Belohnung für einen abgewehrten Überfall sind geblieben.
- „Alle an die Mauer“ und „In die Häuser“ gibt es weiter, jeden Befehl einmal.

**Angriff auf eine fremde Stadt**
- Jedes Volk hat seine eigene Stadt. Sie bleibt in deinem Spielstand gleich, auch wenn du nach Tagen wiederkommst. Griechen
  haben eine zweite Mauer um den Sitz, Gallier bauen rund, Skythen haben nur ein Lager aus Wagen und Zelten.
- Ohne Späher kennst du nur Umriss, Tore und Sitz. Mit Späher siehst du alles: im Planer klein mit deinem Weg und dem, was
  daran liegt („Am Weg: Graben, Tor, 2 Türme“), mit **„Stadt ansehen“** groß, so wie sie im Kampf dasteht.
- Die schwache Seite hat eine dünnere Mauer, die starke hat Graben und mehr Türme.
- **Wo die Wachen stehen, entscheidet, welcher Plan passt.** Es gibt drei Arten von Städten, nur der Späher verrät sie:

| Aufstellung (`lage`) | so sieht es aus | der beste Plan |
|---|---|---|
| `verteilt` | überall gleich viele Wachen | alles auf die schwache Seite |
| `bewacht` | die schwache Seite steht voller Wachen, sie heißt dann „bewacht“ | Vorhut und Hauptheer an zwei andere Seiten |
| `leibwache` | viele Leibwachen am Sitz, sie stürmen zur ersten Bresche heraus | halbes Heer als Reserve an eine andere Seite, rufen, wenn die Leibwache draußen ist |

- Die Etrusker stehen immer `verteilt`, damit der erste Gegner einfach bleibt. Sonst liegt die Aufstellung je Spielstand und
  Volk fest. „Vorschlag“ im Planer kennt sie und stellt den passenden Plan auf, sobald die Stadt erkundet ist.
- Gewonnen hast du, wenn der **Sitz des Anführers** fällt. Durch das Tor zu kommen reicht nicht.
- Greifst du an zwei Seiten an, wissen die Wachen lange nicht, wohin. Sie kämpfen schlechter, und die Mauern fallen schneller.
- Die Reserve wartet draußen und wird dabei ausgeruhter. Du kannst sie einmal rufen, sonst kommt sie nach Runde 2 von
  selbst. Einmal kannst du den Rückzug befehlen.
- Nach einem Sieg über ein Volk baut es um: Starke und schwache Seite und die Aufstellung der Wachen wechseln, Häuser und
  Sitz bleiben.

**Was die Formationen tun**

| Formation | unterwegs | gut für |
|---|---|---|
| Linie | ausgewogen | alles, nirgends das Beste |
| Keil | bricht Mauern und Tore schneller, wird leichter getroffen | Völker mit Mauern |
| Schildkröte | Pfeile treffen kaum, langsam, schlägt schwächer | viele Bogenschützen |
| Zange | braucht genug Leute | Phalanx |
| Aufgelöst | schnell, schlechter im Nahkampf | Elefanten, Streitwagen |

**Zusehen oder nicht ist egal.** Aus derselben Lage wird immer derselbe Kampf. Ohne Befehle geht er genauso aus, als hättest
du nicht hingesehen. Auch wenn du weg bist, wird so gerechnet.

## 2. Was sich lohnt (gemessen)

Dasselbe Dorf, sechs Wachen, Gallier mit Stärke 30 aus Norden, 24 Überfälle (`node --test test/stadtkampf.test.js`):

| dazu gebaut | gehalten |
|---|---|
| nichts | 8 % |
| Graben (12 Stück) | 79 % |
| Fallen (12 Stück) | 83 % |
| Palisade ringsum | 88 % |
| Steinmauer ringsum | 92 % |
| zwei Wachtürme am Weg | 96 % |

Lager außen: im Mittel 78 Waren je Überfall verloren, in der Mitte 36 (Stärke 34, alle vier Richtungen, je 12).

Sturm mit etwas zu kleinem Heer (90 % der Stärke des Gegners), gewonnen je Seite:

| Volk | schwach | normal | stark |
|---|---|---|---|
| Etrusker | 95 % | 70 % | 10 % |
| Germanen | 90 % | 60 % | 3 % |
| Griechen | 85 % | 70 % | 20 % |

Knappe Kämpfe, gewonnen je Plan und Aufstellung (Fassung 15; der passende Plan ist überall etwa gleich schwer, der falsche
braucht rund 10 bis 30 % mehr Stärke):

| Aufstellung | alles auf die schwache Seite | zwei Fronten | Reserve von einer anderen Seite |
|---|---|---|---|
| verteilt | **74 %** | 17 % | 15 % |
| bewacht | 15 % | **68 %** | 4 % |
| leibwache | 28 % | 8 % | **75 %** |

Ganze Spiele (Saat 1/2/3): Fassung 14 808/866/1000 min, Fassung 15 mit den alten Gewohnheiten 808/1076/927 min, mit
passenden Plänen 820/1206/769 min. Höchstens eine Niederlage je Spiel.

Beste Formation bei gleichen Leuten: Etrusker Keil, Nubier Schildkröte, Griechen Keil und Zange, Germanen und Numider
Linie, Karthager Aufgelöst.

Die Vorhersage im Planer rechnet die Aufstellung mit ein (`WELT.gruppen.lagen`). Über alle 20 Völker: 1,25-fach überlegen
gelingen 98 bis 100 %, 1,1-fach 73 bis 100 %, 0,85-fach 5 bis 33 %.

## 3. Wo was steht

| Datei | Inhalt |
|---|---|
| `src/welt/stadtkampf.js` | das Raster: Wege, Trupps, Bauten, ein Schritt = 0,2 s |
| `src/welt/stadtgefecht.js` | Aufstellung für Überfall und Sturm, Runden, Befehle, Ende |
| `src/welt/stadt.js`, `src/daten/staedte.js` | die feste Stadt eines Volks, Bauweisen, `HAENDE` |
| `src/daten/welt.js` | alle Zahlen unter `WELT.stadt` (Aufstellungen: `lagen`), Folgen eines Überfalls unter `WELT.ueberfall` |
| `src/grafik/kampfszene.js` | zeichnet genau diese Rechnung, entscheidet nichts |
| `src/ui/kampfschirm.js`, `src/ui/stadtansicht.js` | Kampfbild; „Stadt ansehen“ |
| `test/stadtkampf.test.js` | die Belege aus Abschnitt 2 |

- `HAENDE` gleicht die Völker untereinander aus, `WELT.stadt.krieger` stellt alle gemeinsam ein. Wer Zahlen unter `WELT.stadt`
  ändert, prüft danach die Tests „An einer normalen Seite …“ und „Die Vorhersage im Planer stimmt“.
- Der Bericht eines Überfalls hat zusätzlich `erreicht { lager, lagerZahl, forum, breschen, naehe }`.
- Alte Spielstände: Ein laufender Feldzug oder Überfall ohne die neuen Felder wird mit den neuen Regeln zu Ende gerechnet.
