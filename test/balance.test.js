/* Balance von Dorf A: Stimmen die Zahlen in src/daten/ (gebaeude, forum, einheiten, start) zusammen?
   Aufruf: node --test test/balance.test.js   – druckt dabei die Rechnung aus.

   Die Vorgaben der Leitung:
   - Mit dem Startlager baut man ohne Sackgasse Holzfäller, Steinbruch, Weizenfeld, Mühle, Bäckerei, Sägewerk und ein Haus.
   - Forum 2 steht nach etwa 8–12 Minuten Spielzeit, Forum 3 nach etwa 20–30 Minuten (600 Takte = 1 Minute;
     Tempo „zügig“ seit 15.12.2026, doku/tempo.md – die engen Fenster prüft test/tempo.test.js mit dem Senats-Spieler).
   Gerechnet wird mit drei Probespielern (test/dorf-a-balance.js). Wer Zahlen ändert und diese Tests rot sieht,
   liest in der Ausgabe ab, wohin sich die Zeiten verschoben haben. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { FORUM, FORUM_MAX, feldGroesse } from '../src/daten/forum.js';
import { EINHEITEN, MILITAER } from '../src/daten/einheiten.js';
import { REGELN } from '../src/daten/regeln.js';
import { WAREN } from '../src/daten/waren.js';
import { VOLK } from '../src/daten/volk.js';
import { START } from '../src/daten/start.js';
import { ZEIT } from '../src/daten/zeit.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { neuerZustand } from '../src/kern/zustand.js';
import { kannBauen, baue } from '../src/dorf/bauen.js';
import { kapazitaet } from '../src/dorf/lager.js';
import { spieleDurch, SPIELWEISEN, arbeitJeTag, ausstossJeTag, verbrauchJeTag, kostenSumme, lagerText } from './dorf-a-balance.js';

const ARBEIT = arbeitJeTag(ZEIT.nachtAb, ZEIT.nachtTempoProduktion);      // Takte Arbeit je Spieltag (2100)
const ERSTE_SIEBEN = ['holzfaeller', 'steinbruch', 'weizenfeld', 'muehle', 'baeckerei', 'saegewerk', 'haus'];
const minuten = takte => takte === undefined ? null : Math.round(takte / 60) / 10;
const zeile = text => console.log('    ' + text);

/* ------------------------------------------------------------------ Daten in sich stimmig */

test('Daten: jede Ware in Kosten und Rezepten gibt es, Maße und Zeiten sind brauchbare Zahlen', () => {
  const pruefeWaren = (waren, wo) => {
    for (const ware in waren) {
      assert.ok(WAREN[ware], wo + ': unbekannte Ware ' + ware);
      assert.ok(Number.isInteger(waren[ware]) && waren[ware] > 0, wo + ': Menge von ' + ware);
    }
  };
  for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ];
    assert.ok(def.name && def.gruppe, typ);
    assert.ok(Number.isInteger(def.b) && Number.isInteger(def.t) && def.b >= 1 && def.t >= 1, typ + ': Größe');
    assert.ok(Number.isInteger(def.abForum) && def.abForum >= 1 && def.abForum <= FORUM_MAX, typ + ': abForum');
    assert.ok(Number.isInteger(def.bauzeit) && def.bauzeit >= 0, typ + ': Bauzeit');
    pruefeWaren(def.kosten, typ + ' Kosten');
    for (const r of def.rezepte || []) {
      pruefeWaren(r.rein, typ + ' Rezept'); pruefeWaren(r.raus, typ + ' Rezept');
      assert.ok(Number.isInteger(r.takte) && r.takte > 0, typ + ': Rezeptdauer');
      assert.ok(def.arbeitsplaetze >= 1, typ + ': Betrieb ohne Arbeitsplatz');
    }
    if (def.feld) {
      assert.ok(WAREN[def.feld.ware] && def.feld.ertrag > 0 && def.feld.reifNach > 0 && def.arbeitsplaetze >= 1, typ + ': Feld');
      assert.ok(def.feld.saeenIn.length > 0 && def.feld.saeenIn.every(j => j >= 0 && j <= 2), typ + ': Saatzeit (nie im Winter)');
    }
    for (const s of def.stufen || []) pruefeWaren(s.kosten, typ + ' Ausbau');
    if (def.stufen && def.wohnplaetze) assert.equal(def.wohnplaetze.length, def.stufen.length + 1, typ + ': Wohnplätze je Stufe');
  }
  for (const f of FORUM) if (f.kosten) pruefeWaren(f.kosten, 'Forum ' + f.stufe);
  for (const id in EINHEITEN) {
    pruefeWaren(EINHEITEN[id].kosten, id);
    assert.ok(EINHEITEN[id].ausbildung > 0 && EINHEITEN[id].sicherheit > 0 && EINHEITEN[id].abForum <= FORUM_MAX, id);
  }
  assert.ok(MILITAER.hoechstAnteil > 0 && MILITAER.hoechstAnteil < 1);
  pruefeWaren(REGELN.wegKosten, 'Weg');
  pruefeWaren(START.lager, 'Startlager');
});

test('Daten: die Startaufstellung ist gültig (im Baufeld, nichts überlappt, Lagerplatz reicht für das Startlager)', () => {
  const z = neuerZustand();
  const belegt = new Set();
  const g0 = (52 - feldGroesse(1)) / 2, g1 = g0 + feldGroesse(1) - 1;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
      const x = g.x + dx, y = g.y + dy, k = x + ',' + y;
      assert.ok(x >= g0 && x <= g1 && y >= g0 && y <= g1, g.typ + ' außerhalb');
      assert.ok(!belegt.has(k), g.typ + ' überlappt');
      assert.ok(!z.wege[k], g.typ + ' steht auf einer Straße');
      belegt.add(k);
    }
  }
  for (const ware in START.lager) if (ware !== 'muenzen') assert.ok(START.lager[ware] <= kapazitaet(z), ware + ' passt nicht ins Startlager');
  let plaetze = 0;
  for (const g of z.gebaeude) plaetze += GEBAEUDE[g.typ].wohnplaetze?.[0] || 0;
  assert.ok(plaetze >= START.einwohner, 'jeder Einwohner hat beim Start einen Wohnplatz');
});

test('Keine Sackgasse in den Ketten: Alles, was ein Bau kostet, lässt sich auf seiner Forum-Stufe schon herstellen', () => {
  /* ab welcher Forum-Stufe gibt es eine Ware? (kleinste Stufe, auf der ein Hersteller samt seinen Zutaten baubar ist) */
  const ab = { muenzen: 1 };   // Münzen gibt es von Anfang an über Senat und Händler (Aufträge), nicht aus Betrieben
  /* Fisch liefert der Hafen (KONZEPT 13.7, Auftrag „Fluss“ – ein anderer Zweig). Solange er hier noch fehlt, zählt
     Fisch ab Forum 4 (ab dann gibt es den Hafen); ist der Hafen da, rechnet der Test ihn selbst. */
  if (!GEBAEUDE.hafen) ab.fisch = 4;
  for (let runde = 0; runde < 10; runde++) {
    for (const typ in GEBAEUDE) {
      const def = GEBAEUDE[typ];
      const quellen = [...(def.rezepte || []), ...(def.feld ? [{ rein: {}, raus: { [def.feld.ware]: 1 } }] : [])];
      for (const r of quellen) {
        let stufe = Math.max(def.abForum, r.abForum || 1);      // Gold in Mine und Schmelze erst ab Forum 5
        for (const ware in { ...def.kosten, ...r.rein }) stufe = Math.max(stufe, ab[ware] ?? Infinity);
        for (const ware in r.raus) if (stufe < (ab[ware] ?? Infinity)) ab[ware] = stufe;
      }
    }
  }
  assert.equal(ab.holz, 1, 'Holz gibt es von Anfang an – und zwar ohne dass man dafür etwas haben muss');
  assert.deepEqual(GEBAEUDE.holzfaeller.kosten, {}, 'der Holzfäller kostet nichts (sonst gäbe es ohne Holz keinen Ausweg)');
  for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ];
    for (const ware in def.kosten) assert.ok(ab[ware] <= def.abForum, typ + ' kostet ' + ware + ', das gibt es erst ab Forum ' + ab[ware]);
    (def.stufen || []).forEach(s => { for (const ware in s.kosten) assert.ok(ab[ware] <= (s.abForum || 1), typ + '-Ausbau kostet ' + ware); });
  }
  for (const f of FORUM.slice(1, FORUM_MAX)) for (const ware in f.kosten) assert.ok(ab[ware] <= f.stufe - 1, 'Forum ' + f.stufe + ' kostet ' + ware);
  for (const id in EINHEITEN) for (const ware in EINHEITEN[id].kosten) assert.ok(ab[ware] <= EINHEITEN[id].abForum, id + ' kostet ' + ware);
  for (const ware in REGELN.wegKosten) assert.equal(ab[ware], 1);
  /* Lagerplatz: Die teuerste Rechnung muss mit Forum und einem Lager zu bezahlen sein – mit einem Lager auf der
     höchsten Stufe, die es auf der Forum-Stufe davor schon gibt (Forum 8 kostet 400 Quader: Lager Stufe 3). */
  const lagerPlatz = stufe => {
    let p = GEBAEUDE.lager.lager;
    for (const st of GEBAEUDE.lager.stufen || []) if ((st.abForum || 1) <= stufe) p = st.lager;
    return GEBAEUDE.forum.lager + p;
  };
  for (const f of FORUM.slice(1, FORUM_MAX)) for (const ware in f.kosten) assert.ok(ware === 'muenzen' || f.kosten[ware] <= lagerPlatz(f.stufe - 1), 'Forum ' + f.stufe + ': ' + ware + ' passt nicht ins Lager');
  for (const typ in GEBAEUDE) for (const ware in GEBAEUDE[typ].kosten) assert.ok(ware === 'muenzen' || GEBAEUDE[typ].kosten[ware] <= lagerPlatz(GEBAEUDE[typ].abForum), typ + ': ' + ware + ' passt nicht ins Lager');
});

/* ------------------------------------------------------------------ Start */

test('Startlager: die ersten sieben Bauten gehen in jeder Reihenfolge, und es bleibt etwas übrig', () => {
  const summe = kostenSumme(ERSTE_SIEBEN);
  zeile('Erste sieben Bauten kosten zusammen ' + JSON.stringify(summe) + ' · Startlager ' + JSON.stringify(START.lager));
  for (const ware in summe) assert.ok(START.lager[ware] >= summe[ware] + 10, ware + ': Startlager zu knapp');
  /* wirklich bauen, vorwärts und rückwärts – auch mit Taverne dazu darf nichts fehlen außer Zeit */
  for (const folge of [ERSTE_SIEBEN, [...ERSTE_SIEBEN].reverse()]) {
    const z = neuerZustand();
    let x = 16;
    for (const typ of folge) {
      const y = GEBAEUDE[typ].t === 3 ? 16 : 20;
      assert.deepEqual(kannBauen(z, typ, x, y).ok, true, typ + ' in Folge ' + folge.join(','));
      baue(z, typ, x, y);
      x += GEBAEUDE[typ].b;
      if (x > 30) x = 16;
    }
  }
});

test('Keine Sackgasse am Start: selbst ohne Holz, Stein und Essen kommt man noch zum Forum 2', () => {
  for (const lager of [{ holz: 0 }, { holz: 0, stein: 0 }, { holz: 0, stein: 0, brot: 0, weizen: 0 }]) {
    const e = spieleDurch(SPIELWEISEN.normal, { lager, bisStufe: 2 });
    zeile('Start mit ' + JSON.stringify(lager) + ' → Forum 2 nach ' + minuten(e.fertig[2]) + ' min');
    assert.ok(e.fertig[2] > 0, 'mit ' + JSON.stringify(lager) + ' nicht mehr zu schaffen');
    for (const typ of ERSTE_SIEBEN) assert.ok(e.z.gebaeude.some(g => g.typ === typ && g.status === 'aktiv'), typ + ' steht');
  }
});

/* ------------------------------------------------------------------ Rechnung auf dem Papier */

test('Ketten passen zusammen: Ausstoß und Verbrauch je Spieltag', () => {
  const je = typ => ausstossJeTag(typ, ARBEIT), braucht = typ => verbrauchJeTag(typ, ARBEIT);
  zeile('Ein Spieltag = ' + TAKTE_PRO_TAG + ' Takte, davon zählen ' + ARBEIT + ' als Arbeit (nachts ' + ZEIT.nachtTempoProduktion * 100 + ' %). Mit Straße alles × ' + (1 + REGELN.wegBonus) + '.');
  for (const typ in GEBAEUDE) {
    if (!GEBAEUDE[typ].rezepte) continue;
    const rein = Object.entries(braucht(typ)).map(([w, n]) => n.toFixed(1) + ' ' + WAREN[w].name).join(' + ');
    const raus = Object.entries(je(typ)).map(([w, n]) => n.toFixed(1) + ' ' + WAREN[w].name).join(' + ');
    zeile(GEBAEUDE[typ].name.padEnd(11) + (rein ? rein + ' → ' : '') + raus + ' je Tag' + (GEBAEUDE[typ].rezepte.length > 1 ? ' (nur dieser Schritt)' : ''));
  }
  /* Brot: Mühle schafft mehr als ein Feld liefert, die Bäckerei mehr als die Mühle mahlt */
  const feld = GEBAEUDE.weizenfeld.feld, tageJeErnte = feld.reifNach / TAKTE_PRO_TAG;
  const weizenJeTag = feld.ertrag / tageJeErnte;
  assert.ok(braucht('muehle').weizen >= 2 * weizenJeTag, 'eine Mühle schafft zwei Felder');
  assert.ok(braucht('baeckerei').mehl >= 0.7 * je('muehle').mehl, 'eine Bäckerei schafft (fast) eine Mühle');
  /* Ein Feld ernährt übers Jahr mindestens 8 Einwohner (3 Ernten, Winter isst mehr) */
  const brotJeWeizen = (GEBAEUDE.muehle.rezepte[0].raus.mehl / GEBAEUDE.muehle.rezepte[0].rein.weizen) *
    (GEBAEUDE.baeckerei.rezepte[0].raus.brot / GEBAEUDE.baeckerei.rezepte[0].rein.mehl);
  const brotJeJahr = 3 * feld.ertrag * brotJeWeizen, mahlzeitenJeJahr = 18 + 6 * VOLK.essen.winterFaktor;
  zeile('Ein Weizenfeld: ' + feld.ertrag + ' Weizen je Ernte nach ' + tageJeErnte + ' Tagen; 3 Ernten = ' + brotJeJahr + ' Brot im Jahr = Essen für ' +
    (brotJeJahr / mahlzeitenJeJahr).toFixed(1) + ' Einwohner.');
  assert.ok(brotJeJahr / mahlzeitenJeJahr >= 8 && brotJeJahr / mahlzeitenJeJahr <= 14);
  assert.ok(tageJeErnte <= 4.01, 'Weizen ist nach etwa 4 Tagen reif (KONZEPT 3)');
  assert.equal(GEBAEUDE.weinberg.feld.reifNach / TAKTE_PRO_TAG, 5);
  assert.equal(GEBAEUDE.olivenhain.feld.reifNach / TAKTE_PRO_TAG, 6);
  /* Holz: ein Holzfäller versorgt zwei Sägewerke und eine Bäckerei */
  assert.ok(je('holzfaeller').holz >= 2 * braucht('saegewerk').holz + braucht('baeckerei').holz, 'ein Holzfäller trägt zwei Sägewerke und die Bäckerei');
  /* Stein: ein Steinbruch versorgt einen Steinmetz und lässt Stein zum Bauen übrig */
  assert.ok(je('steinbruch').stein >= braucht('steinmetz').stein + 5);
  assert.ok(je('lehmgrube').ton >= braucht('ziegelei').ton, 'eine Lehmgrube trägt eine Ziegelei');
  assert.ok(je('mine').eisenerz >= braucht('schmelze').eisenerz && je('schmelze').eisen >= braucht('schmied').eisen, 'Eisenkette ohne Stau');
  /* Kelterei: 1 Traube → 1 Most → 1 Wein, das fertigere Erzeugnis zuerst */
  const [wein, most] = GEBAEUDE.kelterei.rezepte;
  assert.deepEqual([wein.rein, wein.raus, most.rein, most.raus], [{ most: 1 }, { wein: 1 }, { trauben: 1 }, { most: 1 }]);
  zeile('Kelterei, ganze Kette: ' + (ARBEIT / (wein.takte + most.takte)).toFixed(1) + ' Wein je Tag aus ebenso vielen Trauben; ein Weinberg bringt ' + (GEBAEUDE.weinberg.feld.ertrag / 5).toFixed(1) + ' Trauben je Tag.');
  assert.ok(ARBEIT / (wein.takte + most.takte) >= 2 * GEBAEUDE.weinberg.feld.ertrag / 5, 'eine Kelterei schafft zwei Weinberge');
});

test('Preise: Abriss bringt nie Gewinn, Ausbau und Soldaten kosten Sinnvolles', () => {
  assert.ok(REGELN.abrissRueckgabe > 0 && REGELN.abrissRueckgabe <= 0.5);
  assert.ok(REGELN.abbruchRueckgabe <= 1);
  /* Wache gegen Wachturm gegen Palisade: Sicherheit je Einsatz bleibt in einer Größenordnung */
  assert.ok(EINHEITEN.wache.sicherheit < GEBAEUDE.wachturm.sicherheit, 'ein Turm schützt mehr als eine Wache');
  assert.ok(GEBAEUDE.steinmauer.sicherheit > GEBAEUDE.palisade.sicherheit && GEBAEUDE.palisade.sicherheit > GEBAEUDE.graben.sicherheit);
  /* Vergnügen: Taverne und Forum reichen zusammen für Zuzug, die Taverne deckt vom Dorfkern aus das Startfeld fast ab */
  assert.ok(GEBAEUDE.taverne.vergnuegen.wert + GEBAEUDE.forum.vergnuegen.wert >= 70);
  assert.ok(GEBAEUDE.taverne.vergnuegen.radius >= 10 && GEBAEUDE.marktplatz.vergnuegen.radius > GEBAEUDE.taverne.vergnuegen.radius);
});

/* ------------------------------------------------------------------ Durchgespielt */

const laeufe = {};
const lauf = name => (laeufe[name] ||= spieleDurch(SPIELWEISEN[name]));

test('Forum 2 nach etwa 8–12 Minuten, Forum 3 nach etwa 20–30 Minuten (drei Probespieler, mit Spielraum)', () => {
  zeile('Spielweise   Forum 2 begonnen / fertig (ohne Nächte)   Forum 3 begonnen / fertig (ohne Nächte)   Einwohner   übrig bei Forum 3');
  for (const name in SPIELWEISEN) {
    const e = lauf(name);
    zeile(SPIELWEISEN[name].name.padEnd(12) + ' ' +
      (minuten(e.start[2]) + ' / ' + minuten(e.fertig[2]) + ' min (' + minuten(e.wach[2]) + ')').padEnd(42) +
      (minuten(e.start[3]) + ' / ' + minuten(e.fertig[3]) + ' min (' + minuten(e.wach[3]) + ')').padEnd(42) +
      (e.einwohner[2] + ' → ' + e.einwohner[3]).padEnd(12) + lagerText(e.z));
  }
  const zeit = (name, stufe) => minuten(lauf(name).fertig[stufe]);
  /* Die Probespieler bauen anders als der Senats-Spieler aus test/tempo.test.js, daher etwas weitere Fenster.
     Der aufmerksame Spieler liegt im Fenster … */
  assert.ok(zeit('normal', 2) >= 7 && zeit('normal', 2) <= 13, 'normal, Forum 2: ' + zeit('normal', 2) + ' min');
  assert.ok(zeit('normal', 3) >= 20 && zeit('normal', 3) <= 40, 'normal, Forum 3: ' + zeit('normal', 3) + ' min');
  /* … wer das Spiel kennt, ist kaum schneller als die untere Grenze … */
  assert.ok(zeit('zuegig', 2) >= 5 && zeit('zuegig', 2) <= 12, 'zügig, Forum 2: ' + zeit('zuegig', 2) + ' min');
  assert.ok(zeit('zuegig', 3) >= 17 && zeit('zuegig', 3) <= 35, 'zügig, Forum 3: ' + zeit('zuegig', 3) + ' min');
  /* … und wer alles ausprobiert, bleibt unter der oberen. */
  assert.ok(zeit('gemuetlich', 2) >= 8 && zeit('gemuetlich', 2) <= 16, 'gemütlich, Forum 2: ' + zeit('gemuetlich', 2) + ' min');
  assert.ok(zeit('gemuetlich', 3) >= 22 && zeit('gemuetlich', 3) <= 45, 'gemütlich, Forum 3: ' + zeit('gemuetlich', 3) + ' min');
});

test('Der erste Spieltag macht Spaß: viel zu tun, nichts hakt, niemand hungert', () => {
  for (const name in SPIELWEISEN) {
    const e = lauf(name);
    const ersterTag = e.protokoll.filter(t => parseFloat(t) <= 4);
    const bauten = ersterTag.filter(t => t.includes('Bau: ')).length, auftraege = ersterTag.filter(t => t.includes('Auftrag')).length;
    zeile(SPIELWEISEN[name].name.padEnd(12) + ' erster Spieltag: ' + bauten + ' Bauten, ' + auftraege + ' Aufträge erfüllt · Hunger im ganzen Lauf: ' +
      e.hungerMahlzeiten + ' Mahlzeiten · tiefste Stimmung ' + e.tiefsteStimmung.toFixed(0));
    assert.ok(bauten >= 7, name + ': am ersten Tag stehen die ersten sieben Bauten (' + bauten + ')');
    assert.ok(auftraege >= 6, name + ': am ersten Tag sind mindestens sechs Aufträge erfüllt (' + auftraege + ')');
    assert.equal(e.hungerMahlzeiten, 0, name + ': niemand hungert bis Forum 3');
    assert.ok(e.tiefsteStimmung >= 55, name + ': die Stimmung fällt nie ins Unzufriedene');
    assert.ok(!e.protokoll.some(t => t.includes('KEIN PLATZ')), name + ': der Platz im Baufeld reicht');
    /* Wachstum: bei Forum 2 mindestens 9, bei Forum 3 mindestens 15 Einwohner */
    assert.ok(e.einwohner[2] >= 9 && e.einwohner[3] >= 15, name + ': Einwohner ' + e.einwohner[2] + ' → ' + e.einwohner[3]);
  }
});

test('Gegenprobe mit dem ganzen Spiel (alle Teams) – nur zur Auskunft, schlägt nie fehl', async () => {
  try {
    const { spielTakt } = await import('../src/kern/spiel.js');
    for (const name in SPIELWEISEN) {
      const e = spieleDurch(SPIELWEISEN[name], { takt: spielTakt });
      zeile('ganzes Spiel, ' + SPIELWEISEN[name].name.padEnd(10) + ' Forum 2 fertig nach ' + (minuten(e.fertig[2]) ?? '–') + ' min, Forum 3 nach ' +
        (minuten(e.fertig[3]) ?? '– (nicht in 30 Spieltagen)') + ' min · Einwohner ' + e.z.einwohner.length + ' · Zufriedenheit ' + Math.round(e.z.zufriedenheit.wert));
    }
  } catch (fehler) {
    zeile('Gegenprobe nicht möglich (Teile anderer Teams fehlen oder werfen): ' + fehler.message);
  }
});
