# Dorf-Ausbau (Forum 4–8) – Schnittstellen

Stand 15.12.2026, Zweig `bau-dorf`. KONZEPT 13.1 und 13.2.

## Was im Spiel neu ist

- Forum bis Stufe 8, Feld 32/36/40/44/44. Kosten in `src/daten/forum.js` (Forum 4: 150 Quader, 120 Ziegel, 20 Waffen statt Wein).
- Neue Gebäude (`src/daten/gebaeude.js`): Weide, Gerberei, Weberei, Käserei, Badehaus, Fallen (Forum 4); Balliste, Münzprägerei, Garum-Siederei (5); Salbenküche, Theater (6, einmalig); Triumphbogen (8, einmalig, begehbar).
- Haus Stufe 3 ab Forum 7 (8 Wohnplätze, kostet Togen). Steinmauer Stufe 2 „verstärkt“ ab Forum 7.
- Wahl: Weide (0 Rinder, 1 Schafe, 2 Pferde, 3 Milch – Reihenfolge verbindlich), Mine (0 Eisenerz, 1 Golderz ab Forum 5), Schmied (0 Waffen, 1 Werkzeug). Schmelze macht ab Forum 5 auch Gold.
- Werkzeug: Jeder Betrieb mit Rezept nimmt sich eins aus dem Lager, arbeitet damit 25 % schneller, bis es nach `REGELN.werkzeugTakte` (4800 = 2 Arbeitstage) verbraucht ist.
- Essen: Brot allein 80, Wein und Öl je +10 (vorher brachten sie neben Brot nichts). Was es auf der Forum-Stufe noch nicht gibt (Wein vor 2, Öl vor 3), zählt wie vorhanden – der Anfang bleibt also bei 100. Fisch wird ohne Brot vor dem Weizen gegessen und zählt halb.
- Luxus: Käse, Garum, Duftöl je +4 auf den Gesamtwert, zusammen höchstens +12, werden verbraucht (`VOLK.luxus`).
- Badehaus heizt mit Holz (6 je Tag), Theater braucht Stoff (4 je Tag). Ohne die Ware wirken sie nicht.

## Zustand

| Feld | Bedeutung |
|---|---|
| `g.rezept` | gewähltes Rezept (nur `def.wahl`), fehlt = 0 (alte Spielstände) |
| `g.werkzeug` | restliche Arbeitstakte des Werkzeugs, fehlt/0 = keins |
| `z.statistik.produktion.werkzeug` | so viele Werkzeuge wurden verbraucht |
| `z.statistik.bau.triumphbogen` | Takt, an dem der Triumphbogen fertig wurde |
| `z.zufriedenheit.luxusBedarf`, `.verbrauchBedarf`, `.kostFisch` | angesammelter Verbrauch (intern) |

## Daten-Felder (gebaeude.js)

`wahl: true`, Rezept-`abForum`, Rezept-`behalte { ware: n }` (Weberei lässt dem Theater Stoff), `verbraucht { ware, proTag }`, `turm` (Balliste 2), `hauptZutat` (Warenkette), Stufen-Feld `verstaerkt`.

## Funktionen

`src/dorf/ausbau.js`
- `wahlListe(z, g)` → `[{ nr, ware, raus, rein, takte, gewaehlt, frei, abForum }]`
- `kannRezept(z, id, nr)` / `setzeRezept(z, id, nr)` → `{ ok, grund: 'unbekannt' | 'nicht-moeglich' | 'forum-stufe', abForum }`; beim Wechsel kommen die Zutaten des laufenden Durchgangs zurück
- `werkzeugLage(z)` → `{ betriebe, mit, ohne, imLager, proTag, reichtTage }`
- `kannMauerVerstaerken(z)` / `verstaerkeMauer(z)` → alle bezahlbaren Steinmauer-Stücke auf Stufe 2

`src/dorf/produktion.js`
- `gewaehltesRezept(z, g)` → Nummer
- `betriebZustand(z, g)` liefert zusätzlich `werkzeug { hat, rest, bonus }` und `wahl`; `tempo` enthält den Werkzeug-Bonus

`src/dorf/zufriedenheit.js`
- `zufriedenheitInfo(z).luxus` → `{ punkte, waren: [{ ware, da, punkte }] }`
- neue Gründe: `nur-fisch`, `ohne-ware { name, ware }`, `luxus { ware, punkte }`, `luxus-fehlt { punkte }`

`src/welt/welt.js`
- `verteidigungInfo(z)` liefert zusätzlich `ballisten`, `fallen`, `verstaerkt`; `tuerme` zählt Ballisten mit (als ein Bauwerk, im Wert wie zwei Türme). Zahlen in `WELT.verteidigung` (`falle`, `fallenHoechstens`, `verstaerktRingGrund`, `verstaerktRingFaktor`).

`src/daten/ketten.js`
- `verwendung(ware).heizt` → Vergnügungsbauten, die die Ware verbrauchen; `volk` kann jetzt auch `'luxus'` sein.

`src/ui/wahl.js`
- hängt die Wahl-Knöpfe und „Ganze Mauer“ über `aktionenHaken` an; `wahlZeile(id)`, `werkzeugText(z, wz)`, `verbrauchText(z, def)` für die Gebäudekarte. `aktionenHaken`-Einträge dürfen jetzt `klasse` haben.

## Ereignisse (bus)

- `rezept-gewaehlt { gebaeude, rezept }`
- `triumphbogen-fertig { gebaeude }` – einmal je Spielstand, sonst passiert nichts

## Für andere Zweige

- Hafen: Sobald `GEBAEUDE.hafen` Fisch macht, fallen die Fisch-Ausnahmen in `test/balance.test.js` und `test/strassenpflicht.test.js` von selbst weg. Ein Senatsauftrag „Garum-Siederei“ fehlt mit Absicht (Kommentar in `daten/auftraege.js`).
- Grafik: Platzhalter für alle zwölf neuen Gebäude. Die Weide sollte `g.rezept` lesen (0 Rinder, 1 Schafe, 2 Pferde, 3 Milch). Die Steinmauer zeichnet Stufe 2 jetzt selbst (zwei dunkle Bänder, `eigeneStufen: true`).
- Stärken: Weide gehört zum Bauern, die neuen Werkstätten zum Handwerker, Badehaus und Theater zum Wirt.

## Prüfen

- `node --test test/dorf-ausbau.test.js test/ausbau-balance.test.js`
- Balance-Probe ausdrucken: `test/dorf-ausbau-balance.js` (`spieleBis8()`), mit `REGELN.wegPflicht = false`
- Im Browser: `?pruef`, dann z. B. `window.spiel.z.forum.stufe = 8` und das Baumenü öffnen; Weide/Schmied aufstellen und antippen.
