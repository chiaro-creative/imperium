/* Tests zur Führung (Hinweise am Ort, Fenster nach dem Forum-Ausbau, Hilfe, Senat ab Forum 4):
   jeder Hinweis genau einmal, alte Spielstände bekommen sie nicht alle auf einmal, kein Textschlüssel fehlt,
   die Hinweise zeigen auf Elemente, die es gibt, mehrere Forum-Stufen auf einmal, Reihenfolge der Senats-Aufträge.
   Aufruf: node --test test/fuehrung.test.js */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { neuerZustand, erzeugeGebaeude } from '../src/kern/zustand.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { EINHEITEN } from '../src/daten/einheiten.js';
import { FORUM_MAX } from '../src/daten/forum.js';
import { AUFTRAEGE } from '../src/daten/auftraege.js';
import { richteWeltEin } from '../src/welt/welt.js';
import { stand as rivaleStand } from '../src/welt/rivale.js';
import { starte as starteEreignis } from '../src/dorf/ereignisse.js';
import { text, hatText } from '../src/texte.js';
import {
  HINWEISE, HINWEIS_PAUSE, naechsterHinweis, merkeHinweis, hinweisStand, hinweisGesehen, aufstiegInhalt, AUFSTIEG,
  AUFSTIEG_ZEILEN, forumSpanne
} from '../src/ui/hinweise.js';

const quelle = n => readFileSync(new URL('../src/' + n, import.meta.url), 'utf8');
const DORF = { ort: 'dorf', auswahl: null };
const LANGE = { seitStart: Infinity, seitLetztem: Infinity };

/* Ein Dorf, in dem alle Zustands-Hinweise dran wären */
/* Jahreszeiten (KONZEPT 14.8): dasselbe Dorf im ersten Winter (Hafen, Soldat) oder im Herbst mit Brot und Wein */
function jahreszeitDorf(z, id) {                              // dazu Miete (nach dem ersten Morgen) und Wintervorrat (Sommer), KONZEPT 15.1
  const k = JSON.parse(JSON.stringify(z));
  k.zeit.takt = (id === 'winter' ? 18 : id === 'vorrat' ? 6 : 12) * 2400 + 600;
  Object.assign(k.lager, { brot: 500, wein: 200 });
  return k;
}

/* Dasselbe Dorf mit fünf Betrieben: erst dann lohnt die Übersicht (KONZEPT 15.2) */
function mitBetrieben(z) {
  const zz = structuredClone(z);
  for (let i = 0; i < 5; i++) erzeugeGebaeude(zz, 'holzfaeller', 20 + 3 * i, 20, 'aktiv');
  return zz;
}

function vollesDorf() {

  const z = neuerZustand(7);
  richteWeltEin(z);
  z.forum.stufe = 8;
  z.lager.werkzeug = 2;
  z.lager.kaese = 3;
  erzeugeGebaeude(z, 'hafen', 24, 48, 'aktiv');
  erzeugeGebaeude(z, 'marktplatz', 30, 30, 'aktiv');
  Object.assign(z.einwohner[0], { rolle: 'soldat', einheit: 'wache', kaempfe: 5, beiname: 'Standhafte' });   // ein Veteran (KONZEPT 14.5)
  starteEreignis(z, 'gaukler', { erzwinge: true });   // ein Besucher im Dorf (KONZEPT 14.4)
  z.miete = { rest: 0, gestern: 12 };                 // die erste Miete ist da (KONZEPT 15.1)
  return z;
}

/* Text mit allen Werten einsetzen; offene Platzhalter oder fehlende Schlüssel fallen auf */
function pruefeZeilen(id, zeilen) {
  assert.ok(zeilen.length >= 1 && zeilen.length <= 3, id + ': ein bis drei Blasen');
  for (const l of zeilen) {
    assert.ok(hatText(l.schluessel), id + ': Text fehlt ' + l.schluessel);
    const t = text(l.schluessel, l.werte || {});
    assert.ok(!t.includes('{'), id + ': Platzhalter offen in ' + l.schluessel + ' → ' + t);
    assert.ok(!t.includes('!'), id + ': kein Ausrufezeichen');
    assert.ok(t.split(/[.?!]\s/).length <= 2, id + ': höchstens zwei Sätze je Blase – ' + t);
  }
}

/* ------------------------------------------------------------------ Hinweise */

test('Hinweise: jeder hat ein bis drei Blasen, alle Texte da, keine Platzhalter offen', () => {
  const z = vollesDorf();
  z.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: z.zeit.takt + 2400, staerke: 20 };
  z.welt.geeint = { takt: 1, tag: 1 };
  const schmied = erzeugeGebaeude(z, 'schmied', 10, 10, 'aktiv');
  const mine = erzeugeGebaeude(z, 'mine', 14, 10, 'aktiv');
  const weide = erzeugeGebaeude(z, 'weide', 18, 10, 'aktiv');
  const lagen = {
    stadtkampf: { ort: 'kampf', kampfVor: true, kampfArt: 'feldzug' },
    dorfkampf: { ort: 'kampf', kampfVor: true, kampfArt: 'ueberfall' },
    'kampf-gruppen': { ort: 'kampf', kampfVor: true, kampfSprung: true },
    planer: { ort: 'welt', weltModus: 'volk', planerKnopf: true, spaeherKnopf: true, feldzugFertig: true },
    gunst: { ort: 'welt', weltModus: 'volk', gunstTeil: true },                 // Diplomatie (KONZEPT 14.1)
    rivale: { ort: 'welt', weltModus: 'volk' }                                  // Rivale (KONZEPT 14.2)
  };
  const rv = rivaleStand(z);                                                    // der Rivale hat sein erstes Volk
  const opfer = (z.welt.voelker[rv.volk] && Object.keys(z.welt.voelker).find(id => id !== rv.volk && z.welt.voelker[id].haltung !== 'tribut'));
  z.welt.voelker[opfer].herr = rv.volk;
  for (const h of HINWEISE) {
    if (h.id === 'wahl') {
      for (const g of [schmied, mine, weide]) {
        const l = { ort: 'dorf', auswahl: g.id };
        assert.ok(h.wann(z, l), 'Wahl bei ' + g.typ);
        pruefeZeilen('wahl ' + g.typ, h.zeilen(z, l));
      }
      z.forum.stufe = 3;
      pruefeZeilen('wahl mine (Forum 3)', h.zeilen(z, { ort: 'dorf', auswahl: mine.id }));
      z.forum.stufe = 8;
      continue;
    }
    const l = lagen[h.id] || DORF;
    const zz = h.id === 'hafen-baubar' ? Object.assign(neuerZustand(8), { forum: { stufe: GEBAEUDE.hafen.abForum } })
      : ['winter', 'erntefest', 'vorrat'].includes(h.id) ? jahreszeitDorf(z, h.id)          // Jahreszeiten (KONZEPT 14.8)
      : h.id === 'dorf-bedienen' ? mitBetrieben(z) : z;                                     // Dorf bedienen (KONZEPT 15.2)
    assert.ok(h.wann(zz, l), h.id + ' ist in diesem Dorf dran');
    pruefeZeilen(h.id, h.zeilen(zz, l));
  }
  /* Hafen-Hinweise auch vor Forum 5 (Garum kommt später) */
  z.forum.stufe = 4;
  pruefeZeilen('hafen-fertig (Forum 4)', HINWEISE.find(h => h.id === 'hafen-fertig').zeilen(z, DORF));
});

test('Hinweise: jeder kommt genau einmal und ist im Spielstand vermerkt', () => {
  const z = vollesDorf();
  const gesehen = [];
  for (let i = 0; i < 20; i++) {
    const h = naechsterHinweis(z, DORF, LANGE);
    if (!h) break;
    assert.ok(!gesehen.includes(h.id), h.id + ' kommt nicht zweimal');
    gesehen.push(h.id);
    merkeHinweis(z, h.id);
    assert.equal(hinweisGesehen(z, h.id), true);
  }
  for (const id of ['hafen-fertig', 'werkzeug', 'luxus', 'handel', 'triumphbogen']) assert.ok(gesehen.includes(id), id + ' kam');
  assert.equal(naechsterHinweis(z, DORF, LANGE), null, 'danach ist Ruhe');
  /* Vermerk übersteht Sichern und Laden */
  const z2 = JSON.parse(JSON.stringify(z));
  assert.equal(naechsterHinweis(z2, DORF, LANGE), null);
  assert.deepEqual(Object.keys(z2.statistik.bedienung.hinweise).sort(), [...gesehen].sort());
});

test('Hinweise: alter Spielstand bekommt sie einzeln, mit Pause dazwischen, nicht gleich beim Laden', () => {
  const z = vollesDorf();
  z.statistik.bedienung = { begruesst: 1, naechte: 3, tutorial: 'fertig', truppe: 'fertig', feldzug: 'fertig' };   // kein Feld „hinweise“
  assert.equal(naechsterHinweis(z, DORF, { seitStart: 1000, seitLetztem: Infinity }), null, 'nicht gleich nach dem Laden');
  const erster = naechsterHinweis(z, DORF, { seitStart: HINWEIS_PAUSE.nachStart, seitLetztem: Infinity });
  assert.ok(erster, 'nach der Anlaufzeit kommt einer');
  merkeHinweis(z, erster.id);
  assert.equal(naechsterHinweis(z, DORF, { seitStart: 60000, seitLetztem: 5000 }), null, 'der nächste wartet');
  assert.ok(naechsterHinweis(z, DORF, { seitStart: 90000, seitLetztem: HINWEIS_PAUSE.zustand }), 'nach der Pause der nächste');
  assert.deepEqual(Object.keys(hinweisStand(z)), [erster.id]);
});

test('Hinweise: Zustands-Hinweise nur im Dorf ohne offenes Fenster, am Ort nur dort', () => {
  const z = vollesDorf();
  assert.equal(naechsterHinweis(z, { ort: 'anderes' }, LANGE), null, 'Fenster offen: nichts');
  assert.equal(naechsterHinweis(z, { ort: 'dorf', auswahl: 999 }, LANGE), null, 'Gebäude gewählt (ohne Wahl): nichts');
  assert.equal(naechsterHinweis(z, { ort: 'welt', weltModus: 'volk' }, LANGE), null, 'Karte ohne Angriffsknopf: nichts');
  /* Ein Überfall darf auch auf der Karte erklärt werden und wartet nicht die lange Pause ab */
  z.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: z.zeit.takt + 2400, staerke: 20 };
  const u = naechsterHinweis(z, { ort: 'welt', weltModus: null }, { seitStart: 3000, seitLetztem: 3000 });
  assert.equal(u && u.id, 'ueberfall');
  /* Planer erst nach dem ersten Feldzug (das Tutorial zeigt den schnellen Weg) oder ab Forum 4 */
  const z3 = neuerZustand(3); z3.forum.stufe = 3;
  const planer = { ort: 'welt', weltModus: 'volk', planerKnopf: true, feldzugFertig: false };
  assert.equal(naechsterHinweis(z3, planer, LANGE), null);
  assert.equal(naechsterHinweis(z3, { ...planer, feldzugFertig: true }, LANGE).id, 'planer');
  const k = naechsterHinweis(z3, { ort: 'kampf', kampfVor: true, kampfSprung: true }, LANGE);
  assert.equal(k.id, 'kampf-gruppen');
  assert.equal(k.hoch, true, 'liegt über dem Kampfbild');
  assert.equal(naechsterHinweis(z3, { ort: 'kampf', kampfVor: true, kampfSprung: false }, LANGE), null, 'eine Front: kein Hinweis');
  /* Kampf in der Stadt (KONZEPT 15.3): vor jedem Angriff bzw. Überfall einmal, bei zwei Fronten kürzer */
  const eine = naechsterHinweis(z3, { ort: 'kampf', kampfVor: true, kampfSprung: false, kampfArt: 'feldzug' }, LANGE);
  assert.equal(eine.id, 'stadtkampf');
  assert.equal(eine.zeilen.length, 2);
  assert.equal(naechsterHinweis(z3, { ort: 'kampf', kampfVor: true, kampfSprung: false, kampfArt: 'ueberfall' }, LANGE).id, 'dorfkampf');
});

test('Hinweise: Wahl nur an fertigen Gebäuden mit Wahl', () => {
  const z = neuerZustand(5); z.forum.stufe = 5;
  const bau = erzeugeGebaeude(z, 'weide', 10, 10, 'bau');
  const lager = z.gebaeude.find(g => g.typ === 'lager');
  assert.equal(naechsterHinweis(z, { ort: 'dorf', auswahl: bau.id }, LANGE), null, 'Baustelle: noch nicht');
  assert.equal(naechsterHinweis(z, { ort: 'dorf', auswahl: lager.id }, { seitStart: 0, seitLetztem: Infinity }), null, 'Lager: keine Wahl');
  bau.status = 'aktiv';
  assert.equal(naechsterHinweis(z, { ort: 'dorf', auswahl: bau.id }, { seitStart: 0, seitLetztem: Infinity }).id, 'wahl');
});

test('Hinweise: zeigen nur auf Elemente, die die Bedienung wirklich baut', () => {
  const ui = readdirSync(new URL('../src/ui/', import.meta.url)).filter(n => n.endsWith('.js')).map(n => quelle('ui/' + n)).join('\n');
  const z = vollesDorf();
  const ziele = new Set();
  for (const h of HINWEISE) {
    const l = h.id === 'planer' ? { ort: 'welt', weltModus: 'volk', planerKnopf: true, spaeherKnopf: true }
      : h.id === 'wahl' ? { ort: 'dorf', auswahl: erzeugeGebaeude(z, 'schmied', 4, 4, 'aktiv').id } : DORF;
    if (h.id === 'ueberfall') z.welt.ueberfall = { von: 'etrusker', richtung: 'norden', ankunft: z.zeit.takt + 2400, staerke: 20 };
    for (const zeile of h.zeilen(z, l)) if (zeile.zeigeAuf) ziele.add(zeile.zeigeAuf);
  }
  /* dazu alle Ziele aus tutorial.js */
  for (const m of quelle('ui/tutorial.js').matchAll(/(?:zeigeAuf|durch): \[?'([^']+)'/g)) ziele.add(m[1]);
  assert.ok(ziele.size >= 8, 'nur ' + ziele.size + ' Ziele gefunden');
  for (const sel of ziele) {
    for (const klasse of sel.match(/\.[a-z][a-z0-9-]*/g) || []) {
      const k = klasse.slice(1), rest = k.replace(/^fenster-/, '');
      const da = new RegExp("['\" ]" + k + "['\" ]").test(ui) || (rest !== k && new RegExp("klasse: '" + rest + "'").test(ui));
      assert.ok(da, sel + ': Klasse ' + k + ' wird nirgends gesetzt');
    }
    for (const m of sel.matchAll(/\[data-([a-z]+)="([^"]+)"\]/g)) {
      assert.ok(ui.includes("'" + m[2] + "'") || ui.includes('"' + m[2] + '"'), sel + ': ' + m[2] + ' gibt es nicht');
    }
  }
});

test('Hinweise: Texte ohne Entwickler-Wörter und ohne Ausrufezeichen', () => {
  const src = quelle('texte/fuehrung.js');
  for (const m of src.matchAll(/'((?:hinweis|aufstieg|hilfe)\.[^']+)': '((?:[^'\\]|\\.)*)'/g)) {
    assert.ok(!/Kachel|Takt|Meilenstein|!/.test(m[2]), m[1] + ': ' + m[2]);
  }
});

/* ------------------------------------------------------------------ Forum-Aufstieg */

test('Aufstieg: je Stufe höchstens vier Zeilen mit Satz, jedes neue Gebäude wird genannt', () => {
  for (let stufe = 2; stufe <= FORUM_MAX; stufe++) {
    const { zeilen, ausserdem } = aufstiegInhalt(stufe, EINHEITEN);
    assert.ok(zeilen.length >= 1 && zeilen.length <= AUFSTIEG_ZEILEN, 'Stufe ' + stufe);
    for (const z of zeilen) {
      const satz = hatText('aufstieg.' + z.eintrag) ? text('aufstieg.' + z.eintrag) : text('gebaeude.' + z.typ);
      assert.ok(satz && !satz.startsWith('gebaeude.') && !satz.includes('{'), stufe + ': Satz zu ' + z.eintrag);
      if (z.art === 'einheit') assert.equal(EINHEITEN[z.einheit].abForum, stufe);
      else assert.ok(GEBAEUDE[z.typ], z.typ);
    }
    const genannt = new Set([...zeilen.filter(z => z.art === 'gebaeude').map(z => z.typ), ...ausserdem]);
    for (const typ in GEBAEUDE) if (GEBAEUDE[typ].abForum === stufe && !GEBAEUDE[typ].nichtBaubar) assert.ok(genannt.has(typ), stufe + ': ' + typ + ' fehlt');
    for (const e of AUFSTIEG[stufe] || []) assert.ok(zeilen.length === AUFSTIEG_ZEILEN || zeilen.some(z => z.eintrag === e), stufe + ': ' + e + ' gilt nicht mehr (Daten geändert?)');
  }
  /* Das Wichtigste zuerst: Weberei (Togen für Forum 6) und Weide vor allem anderen auf Stufe 5 */
  assert.deepEqual(aufstiegInhalt(5, EINHEITEN).zeilen.slice(0, 2).map(z => z.typ), ['weberei', 'weide']);
});

test('Aufstieg: mehrere Stufen auf einmal – das Fenster zeigt alle seit dem letzten', () => {
  const z = neuerZustand(2);
  z.forum.stufe = 4;
  assert.deepEqual(forumSpanne(z), { von: 4, bis: 4 }, 'alter Stand ohne Vermerk: nur die jetzige');
  z.statistik.bedienung = { forumGezeigt: 4 };
  z.forum.stufe = 6;
  assert.deepEqual(forumSpanne(z), { von: 5, bis: 6 });
  z.statistik.bedienung.forumGezeigt = 6;
  assert.deepEqual(forumSpanne(z), { von: 6, bis: 6 }, 'schon gezeigt: noch einmal nur diese');
  /* Quelle: das offene Fenster wächst mit, die Meldung wird zusammengefasst */
  assert.ok(quelle('ui/fenster-menue.js').includes('if (zz.forum.stufe > bis) fuelle(zz)'));
  assert.ok(quelle('ui/hud.js').includes("schluessel: 'forum-ausgebaut'"));
});

/* ------------------------------------------------------------------ Hilfe */

test('Hilfe: jedes Thema hat Titel und Text, Zahlen kommen aus den Daten', () => {
  const src = quelle('ui/fenster-menue.js');
  const block = src.slice(src.indexOf('const HILFE = ['), src.indexOf('/* „Weide, Mine und Schmied“'));
  const ids = [...block.matchAll(/\{ id: '([a-z0-9]+)'/g)].map(m => m[1]);
  assert.ok(ids.length >= 22, 'nur ' + ids.length + ' Themen');
  for (const t of ['ketten4', 'wahl', 'werkzeug', 'luxus', 'hafen', 'handel', 'einheiten', 'spaeher', 'gruppen', 'ueberfall', 'ziel']) assert.ok(ids.includes(t), 'Thema ' + t);
  for (const id of ids) {
    assert.ok(hatText('hilfe.' + id) && hatText('hilfe.' + id + '-titel'), 'Text zu ' + id);
    const platz = text('hilfe.' + id).match(/\{([a-z]+)\}/g) || [];
    const werte = block.slice(block.indexOf("id: '" + id + "'")).split(/\n\s*\{ id: /)[0];
    for (const p of platz) assert.ok(werte.includes(p.slice(1, -1) + ':'), id + ': Wert für ' + p);
  }
  /* keine festen Zahlen mehr in den alten Texten zu Zeit und Zufriedenheit */
  assert.ok(!/\d/.test(text('hilfe.zeit')) && !/\d/.test(text('hilfe.zufriedenheit')));
});

/* ------------------------------------------------------------------ Senat ab Forum 4 */

test('Senat: Reihenfolge führt durch die neuen Ketten', () => {
  const a = Object.fromEntries(AUFTRAEGE.map(x => [x.schluessel, x]));
  /* erst Weberei (Togen braucht Forum 6), dann Rinder, Käse, Forum 6, Theater, Stadthäuser */
  for (const k of ['s-weide', 's-kaeserei', 's-forum6', 's-theater', 's-hausstufe3']) assert.equal(a[k].nurMit, 'weberei', k);
  assert.equal(a['s-weberei'].nurMit, undefined, 'die Weberei verlangt der Senat zuerst');
  /* Hafen vor Garum */
  assert.equal(a['s-hafen'].abForum, GEBAEUDE.hafen.abForum);
  assert.equal(a['s-garum'].nurMit, 'hafen');
  assert.ok(a['s-garum'].abForum >= GEBAEUDE.garumsiederei.abForum);
  /* Waffen vor Forum 5, Öl vor Duftöl */
  assert.equal(a['s-forum5'].nurMit, 'schmied');
  assert.equal(a['s-salben'].nurMit, 'oelpresse');
  /* Jeder Senats-Auftrag ab Forum 4, der eine Wahl braucht, sagt, wie man wählt */
  for (const k of ['s-weberei', 's-weide', 's-werkzeug', 's-muenzen']) assert.ok(/antippen|Tippe/.test(a[k].text), k + ' sagt, wie');
});
