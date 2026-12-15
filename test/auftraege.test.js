import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../src/kern/zustand.js';
import { spuleVor } from '../src/kern/spiel.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { EINHEITEN } from '../src/daten/einheiten.js';
import { FORUM, FORUM_MAX } from '../src/daten/forum.js';
import { AUFTRAG_REGELN, WARENWERT, ERSTE_SCHRITTE, AUFTRAEGE, ZIEL_TEXTE, AUFTRAGGEBER } from '../src/daten/auftraege.js';
import { taktAuftraege, auftraege, erfuelle, lehneAb, kannErfuellen, kannAblehnen, auftragsLage } from '../src/dorf/auftraege.js';
import { kapazitaet } from '../src/dorf/lager.js';
import { stelle, strasse, einwohnerAuf, stelleUhr, kopie, lausche } from './dorf-b-hilfe.js';

const R = AUFTRAG_REGELN;

/* Nur die Aufträge rechnen: n Takte weiter. */
function takte(z, n = 1) { for (let i = 0; i < n; i++) { z.zeit.takt++; taktAuftraege(z); } }
const erster = z => auftraege(z)[0];
const schritt = z => auftraege(z).find(a => !a.ablehnbar);
const gemischte = z => auftraege(z).filter(a => a.ablehnbar);

/* Stellt im Zustand her, was der laufende Schritt der „Ersten Schritte“ verlangt. */
function erledige(z, schluessel) {
  switch (schluessel) {
    case 'es-holzfaeller': stelle(z, 'holzfaeller', 17, 17); break;
    case 'es-weizenfeld': stelle(z, 'weizenfeld', 20, 17); break;
    case 'es-saeen': z.gebaeude.find(g => g.typ === 'weizenfeld').feld = { gesaet: true, wuchs: 0, rest: 0 }; break;
    case 'es-muehle': stelle(z, 'muehle', 25, 17); break;
    case 'es-baeckerei': stelle(z, 'baeckerei', 28, 17); break;
    case 'es-saegewerk': stelle(z, 'saegewerk', 31, 17); break;
    case 'es-strasse': {
      strasse(z, 25, 19, 33, 19);
      strasse(z, 33, 19, 33, 27);   // bis an die Hauptstraße: nur wer bis zum Lager angeschlossen ist, zählt
      const bau = ((z.statistik ||= {}).bau ||= { gebaut: {}, abgerissen: 0, versetzt: 0, ausgebaut: 0, wege: 0 });
      bau.wege += 8;           // wie legeWeg: der Spieler hat selbst Straße gelegt
      break;
    }
    case 'es-haus': stelle(z, 'haus', 17, 20); break;
    case 'es-taverne': stelle(z, 'taverne', 22, 21); break;
    case 'es-bretter': stelle(z, 'saegewerk', 31, 22); break;
    case 'es-forum': z.forum.stufe = 2; geaendert(z); break;
    default: throw new Error('unbekannter Schritt ' + schluessel);
  }
}

/* Spielt die „Ersten Schritte“ bis zum Ende durch. */
function nachDenErstenSchritten(z = neuerZustand()) {
  takte(z, 1);
  for (let i = 0; i < ERSTE_SCHRITTE.length; i++) {
    const a = schritt(z);
    erledige(z, a.schluessel);
    assert.equal(erfuelle(z, a.id).ok, true, a.schluessel);
  }
  assert.equal(schritt(z), undefined);
  return z;
}

/* ------------------------------------------------------------------ Daten */

test('Auftragsdaten: Schlüssel eindeutig, Waren, Gebäude und Einheiten bekannt, Texte vollständig', () => {
  const alle = [...ERSTE_SCHRITTE, ...AUFTRAEGE];
  assert.equal(new Set(alle.map(a => a.schluessel)).size, alle.length, 'jeder Schlüssel nur einmal');
  assert.ok(ERSTE_SCHRITTE.length >= 8 && ERSTE_SCHRITTE.length <= 11, 'acht bis elf erste Schritte');
  const zielArten = ['ware', 'gebaeude', 'gebaeudeNeu', 'dekoNeu', 'gesaet', 'anschluss', 'wegeNeu', 'einwohner', 'zufriedenheit', 'forum', 'soldatenNeu'];
  for (const a of alle) {
    assert.ok(a.titel && a.titel.length <= 32, a.schluessel + ': kurzer Titel');
    assert.ok(a.text && a.text.length >= 20, a.schluessel + ': Text sagt, was zu tun ist');
    assert.ok(['liefern', 'bauen', 'haben', 'erreichen'].includes(a.art), a.schluessel + ': Art');
    assert.ok(a.ziele.length >= 1 && a.ziele.length <= 3);
    for (const ziel of a.ziele) {
      assert.ok(zielArten.includes(ziel.art), a.schluessel + ': Ziel ' + ziel.art);
      if (ziel.ware) assert.ok(WAREN[ziel.ware], a.schluessel + ': Ware ' + ziel.ware);
      if (ziel.typ) assert.ok(GEBAEUDE[ziel.typ], a.schluessel + ': Gebäude ' + ziel.typ);
      if (ziel.einheit) assert.ok(EINHEITEN[ziel.einheit], a.schluessel + ': Einheit ' + ziel.einheit);
      if (ziel.art === 'ware') assert.ok(WARENWERT[ziel.ware] > 0, a.schluessel + ': Wert für ' + ziel.ware);
    }
    for (const ware in { ...a.belohnung, ...a.zahlt }) assert.ok(WAREN[ware] && WARENWERT[ware] > 0, a.schluessel + ': Belohnung ' + ware);
    assert.ok(a.belohnung || a.zahlt, a.schluessel + ': es gibt etwas dafür');
    for (const typ of [a.nurOhne, a.nurMit, a.hoechstens?.typ, a.nurInSaatzeit]) if (typ) assert.ok(GEBAEUDE[typ], a.schluessel + ': ' + typ);
  }
  for (const a of ERSTE_SCHRITTE) {
    assert.ok(a.belohnung, a.schluessel + ': feste Belohnung');
    for (const ziel of a.ziele) if (ziel.typ) assert.equal(GEBAEUDE[ziel.typ].abForum, 1, a.schluessel + ': geht schon mit Forum 1');
  }
  for (const a of AUFTRAEGE) {
    assert.ok(AUFTRAGGEBER[a.von], a.schluessel + ': Auftraggeber');
    assert.ok(a.abForum >= 1 && a.abForum <= FORUM_MAX);
    if (a.art === 'liefern') {
      assert.ok(a.zahlt, a.schluessel + ': Händler zahlen nach Wert');
      assert.ok(Math.abs(Object.values(a.zahlt).reduce((s, n) => s + n, 0) - 1) < 1e-9, a.schluessel + ': Anteile ergeben 1');
      for (const ziel of a.ziele) assert.ok(WAREN[ziel.ware].ab <= a.abForum, a.schluessel + ': ' + ziel.ware + ' gibt es bei Forum ' + a.abForum + ' schon');
    }
    for (const ziel of a.ziele) {
      if (ziel.typ) assert.ok(GEBAEUDE[ziel.typ].abForum <= a.abForum, a.schluessel + ': ' + ziel.typ + ' ist bei Forum ' + a.abForum + ' baubar');
      if (ziel.einheit) assert.ok(EINHEITEN[ziel.einheit].abForum <= a.abForum);
    }
    for (const ware in { ...a.belohnung, ...a.zahlt }) assert.ok(WAREN[ware].ab <= a.abForum, a.schluessel + ': Belohnung ' + ware + ' passt zur Forum-Stufe');
  }
  for (let stufe = 1; stufe <= FORUM_MAX; stufe++) {
    const passend = AUFTRAEGE.filter(a => a.abForum <= stufe && (a.bisForum || 99) >= stufe);
    assert.ok(passend.filter(a => a.von === 'haendler').length >= 3 && passend.filter(a => a.von === 'senat').length >= 5, 'genug Auswahl bei Forum ' + stufe);
  }
  for (const art of zielArten) assert.ok(ZIEL_TEXTE[art], 'Zieltext für ' + art);
});

/* ------------------------------------------------------------------ Erste Schritte */

test('Erste Schritte: am Anfang hängt genau ein Auftrag des Senats aus – Holzfäller bauen', () => {
  const z = neuerZustand();
  assert.deepEqual(auftraege(z), [], 'vor dem ersten Takt ist die Tafel leer (und die Abfrage wirft nichts)');
  const neu = lausche(['auftrag-neu'], () => takte(z, 1));
  const liste = auftraege(z);
  assert.equal(liste.length, 1);
  const a = liste[0];
  assert.equal(a.schluessel, 'es-holzfaeller');
  assert.equal(a.von, 'senat');
  assert.equal(a.art, 'bauen');
  assert.equal(a.ablehnbar, false);
  assert.equal(a.erfuellbar, false);
  assert.deepEqual(a.schritt, { nr: 1, von: ERSTE_SCHRITTE.length });
  assert.deepEqual(a.ziele.map(k => [k.text, k.ist, k.soll, k.symbol]), [['Holzfäller', 0, 1, 'bauen']]);
  assert.deepEqual(a.belohnung, ERSTE_SCHRITTE[0].belohnung);
  assert.equal(neu.length, 1);
  assert.equal(neu[0].daten.auftrag.id, a.id);
  assert.deepEqual(auftragsLage(z).ersteSchritte, { nr: 1, von: ERSTE_SCHRITTE.length });
  takte(z, 500);
  assert.equal(auftraege(z).length, 1, 'es bleibt bei dem einen, bis er erfüllt ist');
});

test('Erste Schritte: nicht ablehnbar, nicht erfüllbar bevor gebaut ist – eine Baustelle zählt noch nicht', () => {
  const z = neuerZustand();
  takte(z, 1);
  const a = erster(z);
  assert.deepEqual(lehneAb(z, a.id), { ok: false, grund: 'nicht-ablehnbar' });
  assert.deepEqual(kannAblehnen(z, a.id), { ok: false, grund: 'nicht-ablehnbar' });
  assert.deepEqual(erfuelle(z, a.id), { ok: false, grund: 'nicht-erfuellbar' });
  assert.deepEqual(erfuelle(z, 987654), { ok: false, grund: 'unbekannt' });
  assert.deepEqual(lehneAb(z, 987654), { ok: false, grund: 'unbekannt' });
  const g = erzeugeGebaeude(z, 'holzfaeller', 17, 17, 'bau');
  assert.equal(erster(z).erfuellbar, false);
  g.status = 'aktiv'; g.rest = 0;
  assert.equal(erster(z).erfuellbar, true);
  assert.deepEqual(erster(z).ziele[0].ist, 1);
  assert.equal(kannErfuellen(z, a.id).ok, true);
});

test('Erste Schritte: erfüllen bringt die Belohnung ins Lager, der nächste Schritt hängt sofort aus', () => {
  const z = neuerZustand();
  takte(z, 1);
  stelle(z, 'holzfaeller', 17, 17);
  const holz = z.lager.holz, stein = z.lager.stein;
  const a = erster(z);
  const ereignisse = lausche(['auftrag-erfuellt', 'auftrag-neu', 'meldung'], () => {
    takte(z, 10);
    assert.deepEqual(erfuelle(z, a.id), { ok: true, belohnung: { holz: 20, stein: 10 }, uebrig: null });
  });
  assert.equal(z.lager.holz, holz + 20);
  assert.equal(z.lager.stein, stein + 10);
  assert.equal(z.auftraege.erledigt, 1);
  assert.equal(z.statistik.auftraege.erfuellt, 1);
  assert.deepEqual(ereignisse.map(e => e.name === 'meldung' ? 'meldung:' + e.daten.code : e.name), ['meldung:auftrag-erfuellbar', 'auftrag-erfuellt', 'auftrag-neu']);
  assert.equal(ereignisse[0].daten.werte.titel, a.titel);
  assert.equal(ereignisse[1].daten.auftrag.id, a.id);
  const b = erster(z);
  assert.equal(auftraege(z).length, 1);
  assert.equal(b.schluessel, 'es-weizenfeld');
  assert.deepEqual(b.schritt, { nr: 2, von: ERSTE_SCHRITTE.length });
  assert.deepEqual(erfuelle(z, a.id), { ok: false, grund: 'unbekannt' }, 'derselbe Auftrag geht nicht zweimal');
});

test('Erste Schritte: die ganze Folge führt Schritt für Schritt bis zum Forum-Ausbau', () => {
  const z = neuerZustand();
  takte(z, 1);
  const gesehen = [];
  for (let i = 0; i < ERSTE_SCHRITTE.length; i++) {
    const a = schritt(z);
    assert.ok(a, 'Schritt ' + (i + 1) + ' hängt aus');
    gesehen.push(a.schluessel);
    assert.equal(a.schritt.nr, i + 1);
    assert.equal(a.von, 'senat');
    assert.ok(!a.text.includes('{') && !a.titel.includes('{'), a.schluessel + ': alle Platzhalter sind eingesetzt');
    assert.equal(a.erfuellbar, false, a.schluessel + ' ist noch nicht erfüllt');
    assert.equal(gemischte(z).length <= (ERSTE_SCHRITTE[i].daneben || 0), true, 'daneben hängt nur, was erlaubt ist');
    erledige(z, a.schluessel);
    takte(z, 10);
    const jetzt = schritt(z);
    assert.equal(jetzt.erfuellbar, true, a.schluessel + ' ist jetzt erfüllbar');
    assert.ok(jetzt.ziele.every(k => k.erreicht && k.ist >= k.soll));
    assert.equal(erfuelle(z, a.id).ok, true);
  }
  assert.deepEqual(gesehen, ERSTE_SCHRITTE.map(s => s.schluessel));
  assert.equal(schritt(z), undefined, 'danach gibt es keinen Schritt mehr');
  assert.equal(auftragsLage(z).ersteSchritte, null);
  assert.equal(z.auftraege.erledigt, ERSTE_SCHRITTE.length);
});

test('Erste Schritte: die Texte nennen die echten Zahlen (Forum-Kosten, Straßen-Bonus, Zuzug)', () => {
  const z = neuerZustand();
  takte(z, 1);
  const texte = {};
  for (let i = 0; i < ERSTE_SCHRITTE.length; i++) {
    const a = schritt(z);
    texte[a.schluessel] = a.text;
    erledige(z, a.schluessel);
    erfuelle(z, a.id);
  }
  const k = FORUM[1].kosten, kostenText = Object.keys(k).map(w => k[w] + ' ' + WAREN[w].name).join(', ');
  assert.ok(texte['es-forum'].includes(kostenText), texte['es-forum']);     // Kosten aus daten/forum.js (die Balance darf sie ändern)
  assert.ok(texte['es-strasse'].includes('bis zum Lager oder Forum'), texte['es-strasse']);     // Straßenpflicht statt Bonus
  assert.ok(texte['es-haus'].includes('über 70'), texte['es-haus']);
});

test('Erste Schritte: was schon steht, wenn der Schritt erscheint, zählt sofort', () => {
  const z = neuerZustand();
  takte(z, 1);
  stelle(z, 'holzfaeller', 17, 17); stelle(z, 'weizenfeld', 20, 17); stelle(z, 'muehle', 25, 17);
  erfuelle(z, erster(z).id);
  assert.equal(erster(z).schluessel, 'es-weizenfeld');
  assert.equal(erster(z).erfuellbar, true);
  assert.equal(erfuelle(z, erster(z).id).ok, true);
  assert.equal(erster(z).schluessel, 'es-saeen');
  assert.equal(erster(z).erfuellbar, false);
});

test('Erste Schritte: gesät bleibt gesät – auch nach der Ernte', () => {
  const z = neuerZustand();
  takte(z, 1);
  const feld = stelle(z, 'weizenfeld', 20, 17);
  stelle(z, 'holzfaeller', 17, 17);
  erfuelle(z, erster(z).id); erfuelle(z, erster(z).id);
  const a = erster(z);
  assert.equal(a.schluessel, 'es-saeen');
  assert.deepEqual([a.ziele[0].text, a.ziele[0].ist, a.ziele[0].soll, a.ziele[0].symbol], ['Weizenfeld eingesät', 0, 1, 'saeen']);
  feld.feld = { gesaet: true, wuchs: 0, rest: 0 };
  takte(z, 10);
  feld.feld = { gesaet: false, wuchs: 0, rest: 0 };          // geerntet
  takte(z, 50);
  assert.equal(erster(z).erfuellbar, true);
  assert.equal(erfuelle(z, a.id).ok, true);
  assert.equal(erster(z).schluessel, 'es-muehle');
});

test('Erste Schritte: außerhalb der Saatzeit wird „Säen“ übersprungen', () => {
  const herbst = neuerZustand();
  stelleUhr(herbst, 13, 0.3);                              // Herbst
  takte(herbst, 1);
  stelle(herbst, 'holzfaeller', 17, 17); stelle(herbst, 'weizenfeld', 20, 17);
  erfuelle(herbst, erster(herbst).id); erfuelle(herbst, erster(herbst).id);
  assert.equal(erster(herbst).schluessel, 'es-muehle');
  assert.equal(auftraege(herbst).length, 1);

  /* hängt der Schritt schon aus, wenn der Herbst kommt, verschwindet er und der nächste folgt */
  const sommer = neuerZustand();
  stelleUhr(sommer, 11, 0.9);                              // letzter Sommertag, Abend
  takte(sommer, 1);
  stelle(sommer, 'holzfaeller', 17, 17); stelle(sommer, 'weizenfeld', 20, 17);
  erfuelle(sommer, erster(sommer).id); erfuelle(sommer, erster(sommer).id);
  assert.equal(erster(sommer).schluessel, 'es-saeen');
  takte(sommer, Math.round(0.2 * TAKTE_PRO_TAG));
  assert.equal(erster(sommer).schluessel, 'es-muehle');
  assert.equal(auftraege(sommer).length, 1);
});

test('Erste Schritte: der Fortschritt stimmt nach dem Laden (aus dem Zustand gelesen, nicht aus Ereignissen)', () => {
  const z = neuerZustand();
  takte(z, 1);
  stelle(z, 'holzfaeller', 17, 17);
  const geladen = kopie(z);
  assert.deepEqual(auftraege(geladen), auftraege(z));
  assert.equal(erster(geladen).erfuellbar, true);
  assert.equal(erfuelle(geladen, erster(geladen).id).ok, true);
  assert.equal(erster(geladen).schluessel, 'es-weizenfeld');
  stelle(geladen, 'weizenfeld', 20, 17);
  const nochmal = kopie(geladen);
  assert.equal(erster(nochmal).erfuellbar, true);
});

test('Erste Schritte: neben dem letzten, langen Schritt hängen schon gemischte Aufträge', () => {
  const z = neuerZustand();
  takte(z, 1);
  while (schritt(z).schluessel !== 'es-forum') { const a = schritt(z); erledige(z, a.schluessel); erfuelle(z, a.id); }
  takte(z, 400);
  assert.equal(auftraege(z).length, 3);
  assert.equal(auftraege(z)[0].schluessel, 'es-forum', 'der Schritt des Senats steht oben');
  assert.equal(gemischte(z).length, 2);
});

/* ------------------------------------------------------------------ Gemischte Aufträge */

test('Tafel: nach den Ersten Schritten füllen sich drei Plätze nach und nach – nie mehr als drei', () => {
  const z = nachDenErstenSchritten();
  let hoechstens = 0;
  const zahlen = [];
  for (let i = 0; i < 80; i++) { takte(z, 10); hoechstens = Math.max(hoechstens, auftraege(z).length); if (i % 20 === 0) zahlen.push(auftraege(z).length); }
  assert.equal(auftraege(z).length, R.plaetze);
  assert.ok(hoechstens <= R.plaetze);
  assert.ok(zahlen[0] < R.plaetze, 'nicht alle auf einmal (' + zahlen.join(', ') + ')');
  const liste = auftraege(z);
  assert.equal(new Set(liste.map(a => a.schluessel)).size, 3, 'drei verschiedene');
  assert.ok(liste.some(a => a.von === 'haendler') && liste.some(a => a.von === 'senat'), 'gemischt: Senat und Händler');
  for (const a of liste) {
    assert.equal(a.ablehnbar, true);
    assert.equal(a.schritt, null);
    assert.ok(a.titel && a.text && a.ziele.length && Object.keys(a.belohnung).length);
    assert.ok(Object.values(a.belohnung).every(n => Number.isInteger(n) && n > 0));
    for (const k of a.ziele) assert.ok(k.text && Number.isInteger(k.soll) && k.soll > 0 && Number.isFinite(k.ist) && typeof k.symbol === 'string');
  }
});

test('Tafel: Aufträge passen zur Forum-Stufe und zum Dorf', () => {
  for (const stufe of [1, 2, 3]) {
    const z = nachDenErstenSchritten();
    z.forum.stufe = stufe; geaendert(z);
    const gesehen = new Set();
    for (let runde = 0; runde < 150; runde++) {
      takte(z, 10);
      for (const a of gemischte(z)) {
        gesehen.add(a.schluessel);
        const def = AUFTRAEGE.find(d => d.schluessel === a.schluessel);
        assert.ok(def.abForum <= stufe && (def.bisForum || 99) >= stufe, a.schluessel + ' passt zu Forum ' + stufe);
        if (def.nurOhne) assert.ok(!z.gebaeude.some(g => g.typ === def.nurOhne), a.schluessel + ' nur ohne ' + def.nurOhne);
        if (def.nurMit) assert.ok(z.gebaeude.some(g => g.typ === def.nurMit), a.schluessel + ' nur mit ' + def.nurMit);
        if (a.art === 'liefern') for (const k of a.ziele) {
          const herstellbar = z.lager[k.ware] > 0 || z.gebaeude.some(g => (GEBAEUDE[g.typ].rezepte || []).some(r => r.raus[k.ware]) || GEBAEUDE[g.typ].feld?.ware === k.ware);
          assert.ok(herstellbar, a.schluessel + ': ' + k.ware + ' kann das Dorf liefern');
        }
        lehneAb(z, a.id);                                  // Platz frei machen, damit viele verschiedene kommen
      }
      z.zeit.takt += R.neuNachAbgelehnt;
    }
    assert.ok(gesehen.size >= 6, 'Forum ' + stufe + ': abwechslungsreich (' + [...gesehen].join(', ') + ')');
    if (stufe === 1) assert.ok(![...gesehen].some(s => ['h-wein', 'h-quader', 's-kaserne', 's-steinmauer'].includes(s)));
    if (stufe === 2) assert.ok(gesehen.has('s-forum3') && gesehen.has('s-kaserne'), 'bei Forum 2 kommen die neuen Ziele: ' + [...gesehen].join(', '));
  }
});

test('Liefern: die Waren werden genommen, der Händler zahlt nach Wert, der Platz füllt sich nach einem Tag', () => {
  const z = nachDenErstenSchritten();
  takte(z, 700);
  let a = gemischte(z).find(k => k.art === 'liefern');
  for (let i = 0; i < 40 && !a; i++) {                     // falls gerade kein Händler da ist: ablehnen und warten
    for (const k of gemischte(z)) lehneAb(z, k.id);
    takte(z, R.neuNachAbgelehnt + 10);
    a = gemischte(z).find(k => k.art === 'liefern');
  }
  assert.ok(a, 'ein Lieferauftrag hängt aus');
  assert.equal(a.von, 'haendler');
  const ziel = a.ziele[0];
  assert.equal(ziel.symbol, ziel.ware);
  assert.equal(ziel.text, WAREN[ziel.ware].name);
  /* Wert der Belohnung ≈ Wert der Lieferung × Aufschlag */
  const wertRein = a.ziele.reduce((s, k) => s + k.soll * WARENWERT[k.ware], 0);
  const wertRaus = Object.entries(a.belohnung).reduce((s, [ware, n]) => s + n * WARENWERT[ware], 0);
  assert.ok(Math.abs(wertRaus - wertRein * R.haendlerAufschlag) <= 4, 'Lieferung ' + wertRein + ' → Belohnung ' + wertRaus);
  for (const k of a.ziele) z.lager[k.ware] = k.soll - 1;
  assert.equal(auftraege(z).find(k => k.id === a.id).erfuellbar, false);
  assert.equal(erfuelle(z, a.id).grund, 'nicht-erfuellbar');
  for (const k of a.ziele) z.lager[k.ware] = k.soll + 7;
  const vorher = { ...z.lager };
  const offenVorher = auftraege(z).length;
  const r = erfuelle(z, a.id);
  assert.equal(r.ok, true);
  assert.deepEqual(r.belohnung, a.belohnung);
  for (const k of a.ziele) assert.equal(z.lager[k.ware], 7 + (a.belohnung[k.ware] || 0), k.ware + ' wurde geliefert');
  for (const ware in a.belohnung) if (!a.ziele.some(k => k.ware === ware)) assert.equal(z.lager[ware], (vorher[ware] || 0) + a.belohnung[ware]);
  assert.equal(auftraege(z).length, offenVorher - 1);
  assert.ok(auftragsLage(z).naechsterIn > 0 && auftragsLage(z).naechsterIn <= R.neuNachErfuellt);
  takte(z, R.neuNachErfuellt - 20);
  assert.equal(auftraege(z).length, offenVorher - 1, 'vor Ablauf eines Tages kommt nichts Neues');
  takte(z, 40);
  assert.equal(auftraege(z).length, offenVorher, 'nach einem Tag hängt ein neuer Auftrag aus');
});

test('Ablehnen: der Auftrag verschwindet, nach einem halben Tag kommt ein anderer', () => {
  const z = nachDenErstenSchritten();
  takte(z, 700);
  const a = gemischte(z)[0];
  assert.deepEqual(kannAblehnen(z, a.id), { ok: true });
  assert.deepEqual(lehneAb(z, a.id), { ok: true });
  assert.equal(auftraege(z).length, 2);
  assert.ok(!auftraege(z).some(k => k.id === a.id));
  assert.equal(z.statistik.auftraege.abgelehnt, 1);
  takte(z, R.neuNachAbgelehnt - 20);
  assert.equal(auftraege(z).length, 2);
  takte(z, 40);
  assert.equal(auftraege(z).length, 3);
  const neu = auftraege(z).find(k => k.id !== a.id && !auftraege(z).slice(0, 0).includes(k) && k.seit > a.seit);
  assert.ok(neu && neu.schluessel !== a.schluessel, 'nicht gleich derselbe wieder');
});

test('Bauen: „neu dazu“ zählt nur, was seit dem Aushängen fertig wurde', () => {
  const z = nachDenErstenSchritten();
  z.auftraege.frei = []; z.auftraege.offen = []; z.auftraege.letzte = AUFTRAEGE.filter(a => a.schluessel !== 's-haus').map(a => a.schluessel);
  z.auftraege.frei.push(z.zeit.takt);
  takte(z, 10);
  const a = auftraege(z).find(k => k.schluessel === 's-haus');
  assert.ok(a, 'der Auftrag „Mehr Wohnraum“ hängt aus');
  assert.equal(a.ziele[0].text, 'Haus neu gebaut');
  assert.deepEqual([a.ziele[0].ist, a.ziele[0].soll], [0, 1], 'die drei Häuser, die schon stehen, zählen nicht');
  const haus = erzeugeGebaeude(z, 'haus', 26, 20, 'bau');
  assert.equal(auftraege(z).find(k => k.id === a.id).erfuellbar, false);
  haus.status = 'aktiv';
  assert.equal(auftraege(z).find(k => k.id === a.id).erfuellbar, true);
  assert.equal(auftraege(kopie(z)).find(k => k.id === a.id).erfuellbar, true, 'auch nach dem Laden');
  assert.equal(erfuelle(z, a.id).ok, true);
});

test('Erreichen und Haben: Einwohner, Zufriedenheit und Vorrat werden aus dem Zustand gelesen; der Vorrat bleibt', () => {
  const z = nachDenErstenSchritten();
  const nur = schluessel => {
    z.auftraege.offen = []; z.auftraege.frei = [z.zeit.takt];
    z.auftraege.letzte = AUFTRAEGE.filter(a => a.schluessel !== schluessel).map(a => a.schluessel);
    takte(z, 10);
    const a = auftraege(z).find(k => k.schluessel === schluessel);
    assert.ok(a, schluessel + ' hängt aus');
    return a;
  };
  const wachsen = nur('s-einwohner');
  const mehr = wachsen.ziele[0].soll - z.einwohner.length;
  assert.ok(mehr >= 3 && mehr <= 5, 'drei bis fünf Einwohner mehr (' + mehr + ')');
  assert.equal(wachsen.ziele[0].ist, z.einwohner.length);
  for (let i = 0; i < mehr; i++) einwohnerAuf(z, 20 + i, 28);
  assert.equal(auftraege(z)[0].erfuellbar, true);

  z.zufriedenheit.wert = 60;
  const froh = nur('s-zufrieden');
  assert.deepEqual([froh.ziele[0].ist, froh.ziele[0].soll, froh.ziele[0].symbol], [60, 80, 'zufrieden']);
  z.zufriedenheit.wert = 79.6;
  assert.equal(auftraege(z)[0].erfuellbar, true, 'gerundet wie in der Anzeige: 79,6 zählt als 80');

  z.lager.brot = 5;
  const vorrat = nur('s-vorrat');
  assert.equal(vorrat.art, 'haben');
  z.lager.brot = vorrat.ziele[0].soll;
  const holz = z.lager.holz;
  assert.equal(erfuelle(z, vorrat.id).ok, true);
  assert.equal(z.lager.brot, vorrat.ziele[0].soll, 'der Vorrat bleibt im Lager');
  assert.equal(z.lager.holz, holz + vorrat.belohnung.holz);
});

test('Auswahl: was schon erfüllt wäre, wird gar nicht erst ausgehängt', () => {
  const z = nachDenErstenSchritten();
  z.zufriedenheit.wert = 95;
  z.lager.brot = 200;
  const gesehen = new Set();
  for (let runde = 0; runde < 120; runde++) {
    takte(z, 10);
    for (const a of gemischte(z)) { gesehen.add(a.schluessel); lehneAb(z, a.id); }
    z.zeit.takt += R.neuNachAbgelehnt;
  }
  assert.ok(!gesehen.has('s-zufrieden'), 'Zufriedenheit liegt schon über 80');
  assert.ok(!gesehen.has('s-vorrat'), 'der Vorrat ist schon da');
  assert.ok(gesehen.has('h-brot'), 'liefern geht natürlich auch mit vollem Lager');
});

test('Lager voll: Abholen geht trotzdem – eingelagert wird, was passt, der Rest wird genannt', () => {
  const z = neuerZustand();
  takte(z, 1);
  stelle(z, 'holzfaeller', 17, 17);
  z.lager.holz = kapazitaet(z) - 5;
  const vorherStein = z.lager.stein || 0;
  const a = erster(z);
  assert.equal(a.erfuellbar, true);
  assert.equal(a.hinweis, null, 'kein Hinweis, der das Abholen sperrt');
  assert.deepEqual(a.passtNicht, { holz: 15 });
  assert.equal(kannErfuellen(z, a.id).ok, true);
  const r = erfuelle(z, a.id);
  assert.equal(r.ok, true);
  assert.deepEqual(r.belohnung, { holz: 5, stein: 10 }, 'der Stein kommt ganz, vom Holz was passt');
  assert.deepEqual(r.uebrig, { holz: 15 });
  assert.equal(z.lager.holz, kapazitaet(z));
  assert.equal(z.lager.stein, vorherStein + 10);
  assert.equal(erster(z).schluessel, 'es-weizenfeld', 'die Anleitung geht weiter');
});

test('Auskunft: auftraege(z) verändert nichts und hat die versprochene Form', () => {
  const z = nachDenErstenSchritten();
  takte(z, 700);
  const vorher = kopie(z);
  const liste = auftraege(z);
  auftragsLage(z);
  for (const a of liste) { kannErfuellen(z, a.id); kannAblehnen(z, a.id); }
  assert.deepEqual(z, vorher);
  for (const a of liste) {
    for (const feld of ['id', 'art', 'titel', 'text', 'von', 'ziele', 'belohnung', 'erfuellbar', 'ablehnbar']) assert.ok(feld in a, 'Feld ' + feld);
    assert.ok(['liefern', 'bauen', 'haben', 'erreichen'].includes(a.art));
    assert.ok(['senat', 'haendler'].includes(a.von));
    for (const k of a.ziele) for (const feld of ['text', 'ist', 'soll', 'symbol']) assert.ok(feld in k);
  }
  liste[0].belohnung.holz = 9999;                          // die Ansicht ist eine Kopie
  assert.notEqual(auftraege(z)[0].belohnung.holz, 9999);
});

test('Robust: unbekannte Aufträge im Spielstand (alte Daten) fallen heraus, fehlende Felder werden ergänzt', () => {
  const z = neuerZustand();
  z.auftraege = { offen: [{ id: 5, schluessel: 'gibt-es-nicht', erste: false, seit: 0, ziele: [], belohnung: {} }], erledigt: 0 };
  assert.doesNotThrow(() => auftraege(z));
  assert.deepEqual(auftraege(z), []);
  takte(z, 1);
  assert.equal(auftraege(z).length, 1);
  assert.equal(erster(z).schluessel, 'es-holzfaeller');
  delete z.auftraege;
  assert.doesNotThrow(() => { auftraege(z); auftragsLage(z); erfuelle(z, 1); lehneAb(z, 1); });
  takte(z, 1);
  assert.equal(erster(z).schluessel, 'es-holzfaeller');
});

test('Laden: nach JSON.parse(JSON.stringify(z)) laufen die Aufträge genauso weiter', () => {
  const z = nachDenErstenSchritten();
  takte(z, 333);
  const geladen = kopie(z);
  assert.deepEqual(geladen, z);
  for (let runde = 0; runde < 30; runde++) {
    takte(z, 400); takte(geladen, 400);
    const a = gemischte(z)[0], b = gemischte(geladen)[0];
    if (a && runde % 3 === 0) { lehneAb(z, a.id); lehneAb(geladen, b.id); }
    assert.deepEqual(auftraege(geladen), auftraege(z));
  }
  assert.deepEqual(geladen.auftraege, z.auftraege);
  assert.deepEqual(geladen.saat, z.saat);
});

test('Ganzes Spiel: mit allen Teilen zusammen hängt nach einem Tag genau der erste Schritt aus', () => {
  const z = neuerZustand();
  spuleVor(z, TAKTE_PRO_TAG);
  assert.equal(auftraege(z).length, 1);
  assert.equal(erster(z).schluessel, 'es-holzfaeller');
  assert.deepEqual(kopie(z), z);
});
