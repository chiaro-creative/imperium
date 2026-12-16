/* Ausbaustufen über das Haus hinaus (Wunsch aus dem ersten Spieltest, 14.12.2026): Lager, Taverne, Kaserne,
   Werkstätten und Rohstoffbetriebe, Wachturm. Geprüft wird für jedes Gebäude mit Stufen: ausbaubar erst ab der
   Forum-Stufe, Kosten werden abgezogen, nach der Bauzeit wirkt der Effekt, Abriss gibt anteilig zurück,
   Speichern und Laden (JSON) erhält die Stufe. Aufruf: node --test test/ausbaustufen.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeEinwohner, geaendert, migriere } from '../src/kern/zustand.js';
import { GEBAEUDE, stufenWert } from '../src/daten/gebaeude.js';
import { MILITAER, EINHEITEN } from '../src/daten/einheiten.js';
import { REGELN } from '../src/daten/regeln.js';
import { kapazitaet, menge } from '../src/dorf/lager.js';
import { kannAusbauen, baueAus, kannAbreissen, reisseAb } from '../src/dorf/bauen.js';
import { betriebZustand } from '../src/dorf/produktion.js';
import { soldatenGrenze, kannAusbilden, bildeAus, ausbildungsListe, soldaten } from '../src/dorf/militaer.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { verteidigungInfo } from '../src/welt/welt.js';
import { dorf, stelle, besetze, arbeite, kopie } from './dorf-a-hilfe.js';
import { REGELN as REGELN_WEG } from '../src/daten/regeln.js';

/* In dieser Datei geht es nicht um Straßen: Die Betriebe stehen frei auf der Wiese. Die Straßenpflicht selbst
   (Betrieb arbeitet nur mit Straße zum Lager) prüft test/strassenpflicht.test.js. */
REGELN_WEG.wegPflicht = false;

const WERKSTAETTEN = ['holzfaeller', 'steinbruch', 'lehmgrube', 'mine', 'muehle', 'baeckerei', 'saegewerk', 'steinmetz',
  'ziegelei', 'kelterei', 'oelpresse', 'schmelze', 'schmied', 'bogner',
  /* Dorf-Ausbau (KONZEPT 13.1): die neuen Betriebe bekommen dieselben zwei Stufen */
  'weide', 'gerberei', 'weberei', 'kaeserei', 'muenzpraegerei', 'garumsiederei', 'salbenkueche', 'hafen'];
/* Höchste Stufe ab …: Steinmauer „verstärkt“ und Haus Stufe 6 ab Forum 7, Hafen ab 7, Lager und Wachturm ab 4, alle
   anderen ab 5 (KONZEPT 15.1: verteilt statt alles auf Forum 3) */
const SPAETE_STUFEN = { haus: 7, steinmauer: 7 };
const HOECHSTE_AB = { haus: 7, steinmauer: 7, hafen: 7, lager: 4, wachturm: 4 };
const MIT_STUFEN = ['haus', 'lager', 'taverne', 'kaserne', 'wachturm', 'steinmauer', ...WERKSTAETTEN];

/** Volles Lager für jeden Ausbau (direkt gesetzt, die Grenze des Lagers zählt beim Bezahlen nicht). */
function vollesLager(z) {
  for (const ware of ['holz', 'stein', 'bretter', 'ziegel', 'quader', 'muenzen', 'toga']) z.lager[ware] = 500;
}

/** Baut ein Gebäude bis zur Stufe aus (Forum wird passend gestellt, Bauzeit läuft ab). */
function bisStufe(z, g, stufe) {
  while ((g.stufe || 1) < stufe) {
    const s = GEBAEUDE[g.typ].stufen[g.stufe - 1];
    z.forum.stufe = Math.max(z.forum.stufe, s.abForum);
    vollesLager(z);
    assert.equal(baueAus(z, g.id).ok, true, g.typ + ' auf Stufe ' + (g.stufe + 1));
    arbeite(z, s.bauzeit);
  }
  return g;
}

/* ------------------------------------------------------------------ Daten */

test('Stufen gibt es genau dort, wo es Sinn ergibt: Wohnen, Lager, Taverne, Kaserne, Wachturm, alle Betriebe mit Rezept', () => {
  const mit = Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].stufen?.length).sort();
  assert.deepEqual(mit, [...MIT_STUFEN].sort());
  for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ];
    if (def.rezepte) assert.ok(def.stufen, typ + ': jeder Betrieb mit Rezept lässt sich ausbauen');
    if ((def.feld || def.deko || def.mauer && typ !== 'wachturm' || def.ziehbar) && !SPAETE_STUFEN[typ]) assert.ok(!def.stufen, typ + ': keine Stufen (man baut einfach mehr davon)');
  }
  for (const typ of MIT_STUFEN) {
    const st = GEBAEUDE[typ].stufen;
    assert.ok(st[0].abForum >= 2, typ + ': Stufe 2 frühestens ab Forum 2');
    assert.equal(st[st.length - 1].abForum, HOECHSTE_AB[typ] || 5, typ + ': höchste Stufe ab Forum ' + (HOECHSTE_AB[typ] || 5));
    for (let i = 1; i < st.length; i++) assert.ok(st[i].abForum > st[i - 1].abForum, typ + ': je Forum-Stufe höchstens eine neue Ausbaustufe');
    if (st[1]) assert.ok(st[1].kosten.quader || st[1].kosten.muenzen, typ + ': Stufe 3 kostet Quader oder Münzen');
    for (const s of st) assert.ok(s.bauzeit > 0 && Object.keys(s.kosten).length > 0, typ + ': Ausbau kostet etwas und dauert');
  }
});

test('stufenWert: höchste erreichte Stufe, die das Feld nennt, sonst der Grundwert', () => {
  assert.equal(stufenWert(GEBAEUDE.lager, 1, 'lager'), 200);
  assert.equal(stufenWert(GEBAEUDE.lager, 2, 'lager'), 350);
  assert.equal(stufenWert(GEBAEUDE.lager, 3, 'lager'), 500);
  assert.equal(stufenWert(GEBAEUDE.lager, 9, 'lager'), 500, 'zu hohe Stufe zählt wie die höchste');
  assert.equal(stufenWert(GEBAEUDE.lager, undefined, 'lager'), 200);
  assert.equal(stufenWert(GEBAEUDE.muehle, 1, 'tempo', 1), 1);
  assert.equal(stufenWert(GEBAEUDE.muehle, 3, 'tempo', 1), 1.5);
  assert.equal(stufenWert(GEBAEUDE.weizenfeld, 3, 'tempo', 1), 1, 'ohne Stufen gilt der Ersatzwert');
  assert.equal(stufenWert(GEBAEUDE.forum, 3, 'lager'), 120, 'das Forum hat eigene Stufen (daten/forum.js), sein Lager bleibt');
});

test('Ausbau lohnt sich, kostet aber je Wirkung mehr als ein zweites Gebäude (dafür spart er Platz und Arbeiter)', () => {
  const summe = k => Object.values(k).reduce((a, b) => a + b, 0);
  /* Lager: Platz je Ware je Kosten – ein neues Lager ist billiger je Platz */
  const lagerNeu = GEBAEUDE.lager.lager / summe(GEBAEUDE.lager.kosten);
  for (const [i, s] of GEBAEUDE.lager.stufen.entries()) {
    const mehr = s.lager - stufenWert(GEBAEUDE.lager, i + 1, 'lager');
    assert.ok(mehr >= 100, 'jede Lagerstufe bringt spürbar Platz');
    assert.ok(mehr / summe(s.kosten) < lagerNeu, 'Lager Stufe ' + (i + 2) + ' ist je Platz teurer als ein neues Lager');
  }
  /* Betriebe: +25 % je Stufe für mindestens so viel wie ein Viertel eines neuen Betriebs */
  for (const typ of WERKSTAETTEN) {
    const def = GEBAEUDE[typ];
    for (const s of def.stufen) assert.ok(summe(s.kosten) >= summe(def.kosten) * 0.25, typ + ': Ausbau zu billig');
  }
});

/* ------------------------------------------------------------------ Für jedes Gebäude: Forum-Stufe, Kosten, Bauzeit, Abriss, Laden */

for (const typ of MIT_STUFEN) {
  test(typ + ': erst ab der Forum-Stufe, Kosten werden abgezogen, nach der Bauzeit eine Stufe höher', () => {
    const z = dorf();
    const g = stelle(z, typ, 16, 16);
    const st = GEBAEUDE[typ].stufen;
    for (let i = 0; i < st.length; i++) {
      const s = st[i];
      vollesLager(z);
      z.forum.stufe = s.abForum - 1;
      if (z.forum.stufe >= 1 && z.forum.stufe < s.abForum) {
        const p = kannAusbauen(z, g.id);
        assert.equal(p.grund, 'forum-stufe', typ + ' Stufe ' + (i + 2) + ' vor Forum ' + s.abForum);
        assert.equal(p.abForum, s.abForum);
      }
      z.forum.stufe = s.abForum;
      /* zu teuer: eine Ware fehlt */
      const ware = Object.keys(s.kosten)[0];
      z.lager[ware] = s.kosten[ware] - 1;
      assert.equal(kannAusbauen(z, g.id).grund, 'zu-teuer');
      vollesLager(z);
      const vorher = { ...z.lager };
      assert.equal(baueAus(z, g.id).ok, true);
      for (const w in s.kosten) assert.equal(z.lager[w], vorher[w] - s.kosten[w], typ + ': ' + w + ' abgezogen');
      assert.equal(g.status, 'ausbau');
      assert.equal(kannAusbauen(z, g.id).grund, 'im-bau', 'während des Ausbaus kein zweiter');
      arbeite(z, s.bauzeit - 1);
      assert.equal(g.stufe, i + 1, 'kurz vor Schluss noch die alte Stufe');
      arbeite(z, 1);
      assert.equal(g.status, 'aktiv');
      assert.equal(g.stufe, i + 2);
    }
    assert.equal(kannAusbauen(z, g.id).grund, 'hoechste-stufe');
  });

  test(typ + ': Abriss gibt anteilig Bau und alle bezahlten Stufen zurück', () => {
    const z = dorf();
    const g = bisStufe(z, stelle(z, typ, 16, 16), GEBAEUDE[typ].stufen.length + 1);
    const def = GEBAEUDE[typ], soll = { ...def.kosten };
    for (const s of def.stufen) for (const w in s.kosten) soll[w] = (soll[w] || 0) + s.kosten[w];
    const p = kannAbreissen(z, g.id);
    assert.equal(p.ok, true);
    for (const w in soll) assert.equal(p.zurueck[w], Math.ceil(soll[w] * REGELN.abrissRueckgabe), typ + ': ' + w);
    for (const w in p.zurueck) assert.ok(p.zurueck[w] <= soll[w], 'Abriss bringt nie Gewinn');
    /* wirklich abreißen: Platz schaffen, damit alles zurück passt (beim Lager fällt sein Platz mit weg) */
    for (const w in soll) z.lager[w] = 0;
    const r = reisseAb(z, g.id);
    assert.equal(r.ok, true);
    for (const w in r.zurueck) assert.equal(menge(z, w), r.zurueck[w]);
  });

  test(typ + ': Speichern und Laden (JSON) erhält Stufe und laufenden Ausbau', () => {
    const z = dorf();
    const g = bisStufe(z, stelle(z, typ, 16, 16), 2);
    const geladen = migriere(kopie(z));
    const h = geladen.gebaeude.find(x => x.id === g.id);
    assert.equal(h.stufe, 2);
    assert.equal(h.status, 'aktiv');
    if (GEBAEUDE[typ].stufen[1]) {
      vollesLager(geladen); geladen.forum.stufe = Math.max(3, GEBAEUDE[typ].stufen[1].abForum);
      assert.equal(baueAus(geladen, h.id).ok, true);
      arbeite(geladen, 10);
      const wieder = migriere(kopie(geladen));
      const k = wieder.gebaeude.find(x => x.id === g.id);
      assert.equal(k.status, 'ausbau');
      assert.equal(k.rest, GEBAEUDE[typ].stufen[1].bauzeit - 10);
      arbeite(wieder, k.rest);
      assert.equal(k.stufe, 3, 'nach dem Laden läuft der Ausbau zu Ende');
    }
  });
}

/* ------------------------------------------------------------------ Wirkung je Gebäude */

test('Lager: 200 / 350 / 500 Platz je Ware; während des Ausbaus gilt der alte Platz, nichts geht verloren', () => {
  const z = dorf();
  const vorher = kapazitaet(z);
  const g = stelle(z, 'lager', 16, 16);
  geaendert(z);
  assert.equal(kapazitaet(z), vorher + 200);
  z.lager.holz = vorher + 200;                         // randvoll
  z.forum.stufe = 2; Object.assign(z.lager, { bretter: 40, ziegel: 20 });
  assert.equal(baueAus(z, g.id).ok, true);
  assert.equal(kapazitaet(z), vorher + 200, 'im Ausbau zählt die alte Stufe weiter');
  assert.equal(menge(z, 'holz'), vorher + 200);
  arbeite(z, GEBAEUDE.lager.stufen[0].bauzeit);
  assert.equal(kapazitaet(z), vorher + 350);
  bisStufe(z, g, 3);
  assert.equal(kapazitaet(z), vorher + 500);
});

test('Werkstätten: Stufe 2 arbeitet 25 % schneller, Stufe 3 50 % – mit demselben einen Arbeiter', () => {
  const ertrag = stufe => {
    const z = dorf();
    z.wege = {}; geaendert(z);                          // ohne Straße, damit nur die Stufe zählt
    const g = besetze(z, stelle(z, 'holzfaeller', 16, 16));
    if (stufe > 1) { bisStufe(z, g, stufe); besetze(z, g); }   // der Ausbau gibt den Arbeiter frei
    z.lager.holz = 0;
    arbeite(z, 2000);
    return { holz: menge(z, 'holz'), tempo: betriebZustand(z, g).tempo };
  };
  const [a, b, c] = [ertrag(1), ertrag(2), ertrag(3)];
  const r = GEBAEUDE.holzfaeller.rezepte[0];
  assert.equal(a.holz, Math.floor(2000 / r.takte) * r.raus.holz);
  assert.equal(b.holz, Math.floor(2000 * 1.25 / r.takte) * r.raus.holz);
  assert.equal(c.holz, Math.floor(2000 * 1.5 / r.takte) * r.raus.holz);
  assert.equal(b.tempo / a.tempo, 1.25, 'die Anzeige kennt das Tempo');
  assert.equal(c.tempo / a.tempo, 1.5);
});

test('Werkstätten: Ausbau gibt die Arbeiter frei, ein angefangener Durchgang läuft danach weiter', () => {
  const z = dorf();
  const g = besetze(z, stelle(z, 'saegewerk', 16, 16));
  z.lager.holz = 50;
  arbeite(z, 100);
  const fort = g.prod.fort;
  assert.ok(fort > 0);
  z.forum.stufe = 3; vollesLager(z);
  baueAus(z, g.id);
  assert.deepEqual(g.arbeiter, []);
  assert.equal(betriebZustand(z, g).grund, 'im-bau');
  arbeite(z, GEBAEUDE.saegewerk.stufen[0].bauzeit);
  assert.equal(g.prod.fort, fort, 'während des Ausbaus ruht der Betrieb');
});

test('Taverne: ausgebaut stärker und mit größerer Reichweite; von zwei Tavernen zählt die stärkste', () => {
  const z = dorf(); z.forum.stufe = 2;
  z.gebaeude = z.gebaeude.filter(g => g.typ === 'forum');
  const forum = z.gebaeude[0];
  forum.x = 2; forum.y = 2;                            // weit weg: das Forum zählt hier nicht mit
  z.einwohner = [];
  stelle(z, 'haus', 40, 40);                           // Mitte bei Kachel 41,5
  const t = besetze(z, stelle(z, 'taverne', 29, 40));   // Mitte 30 → 11,5 Kacheln entfernt
  geaendert(z);
  const vergnuegen = () => zufriedenheitInfo(z).soll.vergnuegen;
  assert.equal(vergnuegen(), 0, 'Stufe 1 (Radius 10) reicht nicht hin');
  bisStufe(z, t, 2); besetze(z, t);
  assert.equal(vergnuegen(), GEBAEUDE.taverne.stufen[0].vergnuegen.wert, 'Stufe 2 (Radius 12) reicht hin');
  bisStufe(z, t, 3); besetze(z, t);
  assert.equal(vergnuegen(), GEBAEUDE.taverne.stufen[1].vergnuegen.wert);
  /* eine einfache Taverne direkt am Haus zählt nicht zusätzlich, und sie drückt den Wert nicht */
  besetze(z, stelle(z, 'taverne', 44, 40));
  geaendert(z);
  assert.equal(vergnuegen(), GEBAEUDE.taverne.stufen[1].vergnuegen.wert);
});

test('Kaserne: mehr Soldaten erlaubt (50 / 60 / 70 % der Einwohner) und schnellere Ausbildung', () => {
  const z = dorf();
  z.einwohner = [];
  for (let i = 0; i < 10; i++) { const e = erzeugeEinwohner(z, 800, 800); e.rolle = 'frei'; }
  z.forum.stufe = 2;
  const k = stelle(z, 'kaserne', 16, 16);
  geaendert(z);
  assert.equal(soldatenGrenze(z), Math.floor(10 * MILITAER.hoechstAnteil));
  bisStufe(z, k, 2);
  assert.equal(soldatenGrenze(z), 6);
  bisStufe(z, k, 3);
  assert.equal(soldatenGrenze(z), 7);
  /* 30 Einwohner × 0,7 = 21 (nicht 20 durch Rundungsfehler) */
  for (let i = 0; i < 20; i++) erzeugeEinwohner(z, 800, 800).rolle = 'frei';
  assert.equal(soldatenGrenze(z), 21);
  /* Ausbildung: Stufe 3 bildet 1,5 × so schnell aus */
  z.lager.bretter = 50;
  const dauer = Math.ceil(EINHEITEN.wache.ausbildung / 1.5);
  assert.equal(kannAusbilden(z, 'wache').dauer, dauer);
  assert.equal(bildeAus(z, 'wache').ok, true);
  assert.equal(ausbildungsListe(z)[0].dauer, dauer, 'die Anzeige zeigt echte Takte');
  arbeite(z, dauer - 1);
  assert.equal(soldaten(z).wache, 0);
  arbeite(z, 1);
  assert.equal(soldaten(z).wache, 1);
});

test('Wachturm: Stufe 2 bringt mehr Sicherheit und zählt bei Überfällen wie anderthalb Türme', () => {
  const z = dorf();
  z.forum.stufe = 2;
  const w = stelle(z, 'wachturm', 16, 16);
  geaendert(z);
  const punkte1 = zufriedenheitInfo(z).zahlen.sicherheitsPunkte, bauten1 = verteidigungInfo(z).bauten;
  bisStufe(z, w, 2);
  geaendert(z);
  const s = GEBAEUDE.wachturm.stufen[0];
  assert.equal(zufriedenheitInfo(z).zahlen.sicherheitsPunkte, punkte1 + s.sicherheit - GEBAEUDE.wachturm.sicherheit);
  assert.ok(verteidigungInfo(z).bauten > bauten1, 'mehr Verteidigungswert');
  assert.equal(verteidigungInfo(z).tuerme, 1, 'gezählt wird er weiter als ein Turm');
});
