/* Balance nach KONZEPT 15.1. Teil 1 prüft die Daten: Was eine Forum-Stufe verlangt, muss es dort auch geben. Teil 2
   lässt den gemütlichen Spieler (gemuetlicher-bot.js) spielen: Winter, Münzen, Platz, Leute, erster Feldzug. Teil 3
   prüft Miete, alte Spielstände und erlaubteGebaeude. Zahlen dazu: doku/balance-15.md. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { WAREN } from '../src/daten/waren.js';
import { FORUM, FORUM_MAX, feldGroesse } from '../src/daten/forum.js';
import { EINHEITEN, ORTE } from '../src/daten/einheiten.js';
import { AUFTRAEGE, ERSTE_SCHRITTE } from '../src/daten/auftraege.js';
import { EREIGNISSE } from '../src/daten/ereignisse.js';
import { JAHRESZEITEN_REGELN } from '../src/daten/jahreszeiten.js';
import { RODUNG } from '../src/daten/rodung.js';
import { VOLK } from '../src/daten/volk.js';
import { DORF_JE_STUFE, HAUS_STUFE_JE_FORUM, dorfAuf, erlaubteGebaeude, hoechsteStufe, koepfeJeFeld } from '../src/daten/stufen.js';
import { neuerZustand } from '../src/kern/zustand.js';
import { exportiereText, importiereText } from '../src/kern/speicher.js';
import { spuleVor } from '../src/kern/spiel.js';
import { holeNach } from '../src/kern/abwesenheit.js';
import { TAKTE_PRO_TAG as TPT } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { menge, kapazitaet } from '../src/dorf/lager.js';
import { einwohnerZahl } from '../src/dorf/einwohner.js';
import { auftraege } from '../src/dorf/auftraege.js';
import { zufriedenheitInfo } from '../src/dorf/zufriedenheit.js';
import { mietLaune, mietSatz, mieteVon, mieteJeTag, taktMiete, muenzenJeTag } from '../src/dorf/miete.js';
import { spieleGemuetlich } from './gemuetlicher-bot.js';

/* ------------------------------------------------------------------ 1  Daten */

const STUFEN = Array.from({ length: FORUM_MAX }, (_, i) => i + 1);

/* Was auf einer Forum-Stufe herstellbar ist: rechnet die Rezepte so lange durch, bis nichts Neues mehr dazukommt.
   Münzen gibt es von Anfang an (Aufträge, Miete). Nur Bauten zählen, deren Baukosten man selbst herstellen kann. */
function herstellbar(stufe) {
  const da = new Set(['muenzen']), steht = new Set(['forum']);
  for (let neu = true; neu;) {
    neu = false;
    for (const typ in GEBAEUDE) {
      const def = GEBAEUDE[typ];
      if (def.abForum > stufe || !alleIn(def.kosten, da)) continue;
      steht.add(typ);
      const raus = def.feld ? [def.feld.ware] : [];
      for (const r of def.rezepte || []) if ((r.abForum || 1) <= stufe && alleInZwischen(def, r, da)) raus.push(...Object.keys(r.raus));
      for (const w of raus) if (!da.has(w)) { da.add(w); neu = true; }
    }
  }
  return { waren: da, bauten: steht };
}
const alleIn = (k, da) => Object.keys(k || {}).every(w => da.has(w));
const alleInZwischen = (def, r, da) => alleIn(r.rein, da);
const AUF = [null, ...STUFEN.map(herstellbar)];
const fehlt = (k, stufe) => Object.keys(k || {}).filter(w => !AUF[stufe].waren.has(w));

test('Verteilung: Stufe 1 hat genau den Grundstock, danach drei bis sechs neue Gebäude je Stufe, Schmuck zählt extra', () => {
  /* Der Triumphbogen steht unter Schmuck, ist aber ein Ziel des Spiels und zählt mit */
  const neu = s => Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].abForum === s && (GEBAEUDE[t].gruppe !== 'deko' || t === 'triumphbogen'));
  assert.deepEqual(neu(1).sort(), ['auftragstafel', 'baeckerei', 'forum', 'haus', 'holzfaeller', 'lager', 'muehle', 'saegewerk', 'steinbruch', 'weizenfeld']);
  for (const s of STUFEN.slice(1)) assert.ok(neu(s).length >= 3 && neu(s).length <= 6, 'Forum ' + s + ': ' + neu(s).length + ' neue (' + neu(s) + ')');
  const schmuck = new Set(Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].gruppe === 'deko').map(t => GEBAEUDE[t].abForum));
  assert.ok(schmuck.size >= 4, 'der Schmuck ist über mindestens vier Stufen verteilt');
});

test('Keine Stufe verlangt etwas, das es dort nicht gibt: Bauen, Ausbauen, Forum, Rezepte, Verbrauch', () => {
  for (const typ in GEBAEUDE) {
    const def = GEBAEUDE[typ], ab = def.abForum;
    assert.ok(AUF[ab].bauten.has(typ), typ + ' ist auf Forum ' + ab + ' nicht baubar, es fehlt: ' + fehlt(def.kosten, ab));
    for (const [i, s] of (def.stufen || []).entries()) {
      assert.deepEqual(fehlt(s.kosten, Math.max(ab, s.abForum)), [], typ + ' Stufe ' + (i + 2) + ' (Forum ' + s.abForum + ')');
    }
    for (const r of def.rezepte || []) assert.deepEqual(fehlt(r.rein, Math.max(ab, r.abForum || 1)), [], typ + ': Zutat für ' + Object.keys(r.raus));
    if (def.verbraucht) assert.deepEqual(fehlt({ [def.verbraucht.ware]: 1 }, ab), [], typ + ' verbraucht');
  }
  for (let s = 2; s <= FORUM_MAX; s++) assert.deepEqual(fehlt(FORUM[s - 1].kosten, s - 1), [], 'Ausbau auf Forum ' + s);
});

test('Ketten bleiben zusammen: was auf einer Stufe neu hergestellt wird, braucht auch jemand, spätestens zwei Stufen später', () => {
  const gebraucht = (w, s) => ['brot', 'wein', 'oel', 'fisch', 'kaese', 'garum', 'duftoel', 'werkzeug', 'muenzen'].includes(w)
    || Object.keys(GEBAEUDE).some(t => GEBAEUDE[t].abForum <= s && (w in (GEBAEUDE[t].kosten || {}) || (GEBAEUDE[t].rezepte || []).some(r => w in r.rein)))
    || Object.values(EINHEITEN).some(e => e.abForum <= s && w in e.kosten)
    || FORUM.slice(1, s + 1).some(f => w in f.kosten);
  for (const w in WAREN) assert.ok(gebraucht(w, Math.min(FORUM_MAX, WAREN[w].ab + 2)), w + ' (ab Forum ' + WAREN[w].ab + ') braucht zu lange niemand');
});

test('Waren: „ab“ stimmt mit der ersten Stufe überein, auf der man sie herstellen kann', () => {
  for (const w in WAREN) assert.equal(WAREN[w].ab, STUFEN.find(s => AUF[s].waren.has(w)), w);
});

test('Einheiten: Kosten, Kaserne, Stall und Werkstatt gibt es auf ihrer Stufe', () => {
  for (const id in EINHEITEN) {
    const e = EINHEITEN[id];
    assert.deepEqual(fehlt(e.kosten, e.abForum), [], id);
    for (const ort of ['kaserne', ORTE[e.ort]]) assert.ok(AUF[e.abForum].bauten.has(ort), id + ' braucht ' + ort);
  }
  assert.equal(EINHEITEN.wache.abForum, GEBAEUDE.kaserne.abForum, 'mit der Kaserne gibt es auch gleich die ersten Soldaten');
});

test('Aufträge: Ziele, Belohnungen und Bedingungen passen zur Stufe', () => {
  const pruefe = (a, s) => {
    for (const z of a.ziele) {
      if (z.ware) assert.deepEqual(fehlt({ [z.ware]: 1 }, s), [], a.schluessel + ' will ' + z.ware + ' auf Forum ' + s);
      if (z.typ) assert.ok(AUF[s].bauten.has(z.typ), a.schluessel + ' will ' + z.typ + ' auf Forum ' + s);
      if (z.stufe) assert.ok(hoechsteStufe(z.typ, s) >= z.stufe, a.schluessel + ' will ' + z.typ + ' Stufe ' + z.stufe + ' auf Forum ' + s);
      if (z.einheit) assert.ok(EINHEITEN[z.einheit].abForum <= s, a.schluessel + ' will ' + z.einheit);
      if (z.art === 'soldatenNeu') assert.ok(AUF[s].bauten.has('kaserne'), a.schluessel);
      if (z.art === 'forum') assert.equal(z.soll, s + 1, a.schluessel);
    }
    assert.deepEqual(fehlt(a.belohnung, s), [], a.schluessel + ' gibt etwas, das noch niemand kennt');
  };
  for (const a of ERSTE_SCHRITTE) pruefe(a.ziele.some(z => z.art === 'forum') ? { ...a, ziele: a.ziele.filter(z => z.art !== 'forum') } : a, 1);
  for (const a of AUFTRAEGE) {
    pruefe(a, a.abForum || 1);
    for (const t of [a.nurMit, a.nurOhne]) if (t) assert.ok(AUF[a.abForum || 1].bauten.has(t), a.schluessel + ': ' + t);
  }
});

test('Ereignisse: jeder Ort steht schon, jede Wahl kostet und gibt nur Bekanntes', () => {
  const ORT = { markt: 'marktplatz', taverne: 'taverne', hafen: 'hafen', baeckerei: 'baeckerei', steinbruch: 'steinbruch', haus: 'haus', feld: 'weizenfeld' };
  for (const e of EREIGNISSE) for (const s of STUFEN.filter(n => n >= e.ab)) {
    if (ORT[e.ort]) assert.ok(AUF[s].bauten.has(ORT[e.ort]), e.schluessel + ': ' + e.ort + ' auf Forum ' + s);
    const z = neuerZustand(1); z.forum.stufe = s;
    const h = { stufe: s, mass: 1, hat: () => true, menge: () => 1e6, bauLaeuft: true, wohnFrei: true };
    const da = e.wahlen.filter(w => !w.wenn || w.wenn(z, h));
    assert.ok(da.length, e.schluessel + ': keine Wahl auf Forum ' + s);
    for (const w of da) assert.deepEqual([...fehlt(w.kosten, s), ...fehlt(w.waren, s)], [], e.schluessel + ' auf Forum ' + s);
  }
});

test('Bedürfnisse: niemand vermisst, was es noch nicht gibt; Fest und Rodung passen zur Stufe', () => {
  for (const s of STUFEN) {
    const z = neuerZustand(3); z.forum.stufe = s;
    spuleVor(z, 2 * TPT);
    const codes = JSON.stringify(zufriedenheitInfo(z));
    if (s < GEBAEUDE.kaserne.abForum) assert.ok(!/keine-mauer|keine-soldaten|schutz-fehlt/.test(codes), 'Forum ' + s + ': Schutz');
    if (s < GEBAEUDE.palisade.abForum) assert.ok(!codes.includes('keine-mauer'), 'Forum ' + s + ': Mauer');
    if (s < WAREN.wein.ab) assert.ok(!codes.includes('"wein'), 'Forum ' + s + ': Wein');
  }
  assert.ok(zufriedenheitInfo(neuerZustand(1)).wert >= 60);
  assert.deepEqual(fehlt({ brot: 1, wein: 1 }, JAHRESZEITEN_REGELN.fest.abForum), []);
  assert.deepEqual(fehlt({ werkzeug: 1, muenzen: 1 }, RODUNG.abForum), []);
});

test('Das vernünftige Dorf jeder Stufe geht auf: Platz mit Mauerring, Leute, Arbeit, Brot', () => {
  for (const s of STUFEN) {
    const dorf = dorfAuf(s), feld = feldGroesse(s);
    let flaeche = 0, stellen = 0;
    for (const typ in dorf) {
      const d = GEBAEUDE[typ];
      assert.ok(d.abForum <= s, typ + ' gibt es auf Forum ' + s + ' noch nicht');
      if (!d.festerPlatz) flaeche += d.b * d.t * dorf[typ];
      stellen += (d.arbeitsplaetze || 0) * dorf[typ];
    }
    const ring = s >= GEBAEUDE.palisade.abForum ? 4 * feld - 4 : 0;
    /* Straßen: gut ein Achtel der bebauten Fläche (so viel legt der gemütliche Spieler) */
    const belegt = (flaeche * 1.15 + ring) / (feld * feld);
    assert.ok(belegt <= 2 / 3, 'Forum ' + s + ': ' + Math.round(belegt * 100) + ' % belegt');
    const leute = dorf.haus * GEBAEUDE.haus.wohnplaetze[HAUS_STUFE_JE_FORUM[s - 1] - 1];
    assert.ok(HAUS_STUFE_JE_FORUM[s - 1] <= hoechsteStufe('haus', s));
    const felder = dorf.weizenfeld * koepfeJeFeld();
    assert.ok(felder >= leute, 'Forum ' + s + ': ' + dorf.weizenfeld + ' Felder für ' + leute + ' Leute');
    if (s >= GEBAEUDE.kaserne.abForum) assert.ok(leute - stellen >= leute / 5, 'Forum ' + s + ': von ' + leute + ' Leuten bleiben ' + (leute - stellen) + ' frei');
    else assert.ok(leute >= stellen, 'Forum ' + s);
  }
  assert.ok(Object.keys(DORF_JE_STUFE).length === FORUM_MAX);
});

/* ------------------------------------------------------------------ 2  Probespieler */

test('Gemütlicher Spieler: kein Hunger in drei Wintern, nie an Münzen gescheitert, Platz und Leute reichen', t => {
  for (const [saat, saatAuto] of [[1, true], [2, false]]) {
    const r = spieleGemuetlich(saat, { tage: 72, saatAuto }), n = 'Saat ' + saat + ': ';
    assert.equal(r.winter.length, 3);
    for (const w of r.winter) {
      assert.equal(w.ohneBrot, 0, n + 'Winter ' + w.jahr + ' ohne Brot');
      const bedarf = w.koepfe * VOLK.essen.proTag * VOLK.essen.winterFaktor * 10;      // sechs Wintertage und vier bis zur ersten Ernte
      assert.ok(w.brotVorher + w.getreide / 2 >= bedarf * 0.5, n + 'Vorrat vor Winter ' + w.jahr);
      assert.ok(w.platz >= 300, n + 'Platz im Lager');
    }
    for (const s of r.sperren) assert.ok(s.tage <= 1, n + s.id + ' wartet ' + s.tage + ' Tage nur auf Münzen');
    for (const s in r.stufen) {
      const x = r.stufen[s], feld = feldGroesse(+s), ring = s >= GEBAEUDE.palisade.abForum ? (4 * feld - 4) / (feld * feld) : 0;
      assert.ok(x.belegt + ring <= 0.667, n + 'Forum ' + s + ' belegt ' + x.belegt + ' + Ring ' + ring.toFixed(2));
      if (s >= GEBAEUDE.kaserne.abForum) assert.ok((x.frei + x.soldaten) / x.einwohner >= 0.2, n + 'Forum ' + s + ': frei oder Soldat ' + (x.frei + x.soldaten) + ' von ' + x.einwohner);
    }
    assert.ok(r.feldzug !== null && r.feldzug <= r.forum[3] + 5, n + 'erster Feldzug nach ' + r.feldzug + ' min, Forum 3 nach ' + r.forum[3]);
    assert.ok(r.siege >= 5, n + r.siege + ' Siege in drei Jahren');
    assert.ok(r.forum[8] && r.forum[8] <= 260, n + 'Forum 8 nach ' + r.forum[8]);
    t.diagnostic(n + JSON.stringify({ forum: r.forum, feldzug: r.feldzug, winter: r.winter.map(w => w.brotVorher) }));
  }
});

test('Wer nicht vorsorgt, merkt den Winter, geht aber nicht unter', () => {
  const r = spieleGemuetlich(1, { tage: 30, vorsorge: false, saatAuto: true });
  assert.ok(r.winter[0].ohneBrot >= 0.3, 'der Winter ist spürbar: ' + r.winter[0].ohneBrot);
  const vorher = r.verlauf.find(v => v.tag === 18).einwohner, danach = Math.min(...r.verlauf.filter(v => v.tag > 18).map(v => v.einwohner));
  assert.ok(Math.min(...r.verlauf.filter(v => v.tag > 18).map(v => v.zufrieden)) < 50, 'das Volk murrt');
  assert.ok(danach >= vorher * 0.7, 'es bleiben mindestens 70 %: ' + vorher + ' → ' + danach);
});

/* ------------------------------------------------------------------ 3  Miete, alte Stände, Neuaufbau */

test('Miete: jeder Morgen, nach Stufe, Belegung und Laune; der Bruchteil geht nicht verloren', () => {
  const z = neuerZustand(5);
  z.zufriedenheit.wert = VOLK.miete.voll;
  z.lager.muenzen = 0;
  const h = z.gebaeude.find(g => g.typ === 'haus'), v = mieteVon(z, h);
  assert.equal(v.satz, mietSatz(1));
  assert.ok(Math.abs(v.muenzen - v.satz * v.bewohner / v.plaetze) < 1e-9);
  const jeTag = mieteJeTag(z);
  let summe = 0, gemeldet = 0;
  const ab = bus.an('miete-gezahlt', d => { gemeldet += d.muenzen; });
  z.zeit.takt = TPT + 5; taktMiete(z);
  assert.equal(menge(z, 'muenzen'), 0, 'mitten am Tag kommt nichts');
  for (let i = 2; i < 12; i++) { z.zeit.takt = i * TPT; taktMiete(z); summe += z.miete.gestern; }
  if (typeof ab === 'function') ab();
  assert.equal(gemeldet, summe);
  assert.ok(Math.abs(summe + z.miete.rest - 10 * jeTag) < 1e-6, summe + ' + Rest ' + z.miete.rest + ' = ' + 10 * jeTag);
  for (let s = 2; s <= GEBAEUDE.haus.wohnplaetze.length; s++) assert.ok(mietSatz(s) > mietSatz(s - 1), 'höhere Stufe zahlt mehr');
  assert.equal(mietLaune(0), 0);
  assert.equal(mietLaune(VOLK.wegzug.unter - 1), 0, 'wer gehen will, zahlt nichts');
  assert.equal(mietLaune(VOLK.miete.voll), 1);
  assert.equal(mietLaune(100), VOLK.miete.hoechstens);
});

test('muenzenJeTag: Miete, Tribut, Prägerei, Ausgaben und ihre Summe – verändert den Stand nicht', () => {
  const z = neuerZustand(5); spuleVor(z, 10);
  const vorher = JSON.stringify(z), m = muenzenJeTag(z);
  assert.deepEqual(Object.keys(m), ['miete', 'tribut', 'praegerei', 'ausgaben', 'summe']);
  assert.ok(m.miete > 0);
  assert.equal(m.summe, Math.round((m.miete + m.tribut + m.praegerei - m.ausgaben) * 10) / 10);
  assert.equal(JSON.stringify(z), vorher);
});

test('Alter Spielstand ohne Miete und mit altem Taverne-Schritt: lädt, spielt weiter, zahlt Miete', () => {
  const alt = neuerZustand(11);
  spuleVor(alt, 600);
  delete alt.miete;
  alt.auftraege.offen = [{ nr: 1, schluessel: 'es-taverne', erste: true, ziele: [{ soll: 1 }], belohnung: { muenzen: 10 }, seit: 1 }];
  alt.auftraege.schritt = ERSTE_SCHRITTE.length + 1;                 // Zähler aus der alten, längeren Folge
  const z = importiereText(exportiereText(alt));
  assert.ok(z && Array.isArray(auftraege(z)), 'die Tafel lässt sich gleich nach dem Laden zeigen');
  assert.equal(z.miete, undefined);
  spuleVor(z, 2 * TPT);
  assert.ok(z.miete.gestern > 0, 'Miete kommt auch im alten Stand');
  assert.ok(!z.auftraege.offen.some(a => a.schluessel === 'es-taverne'), 'der alte Schritt ist weg');
  assert.ok(einwohnerZahl(z) >= 4);
});

test('Alte Stände behalten, was sie haben: Gebäude, die es auf ihrer Stufe nicht mehr gäbe, arbeiten weiter', () => {
  const z = neuerZustand(12);
  const vorher = z.gebaeude.length;
  z.gebaeude.push({ ...z.gebaeude.find(g => g.typ === 'haus'), id: 9001, typ: 'taverne', x: 20, y: 20, arbeiter: [] });
  spuleVor(z, TPT);
  assert.equal(z.gebaeude.length, vorher + 1);
});

test('Abwesenheit: die Miete läuft beim Nachholen mit', () => {
  const z = neuerZustand(6);
  spuleVor(z, 100);
  z.auftraege.schritt = ERSTE_SCHRITTE.length;
  z.statistik.bedienung = { ...(z.statistik.bedienung || {}), begruesst: true, tutorial: 'fertig' };
  let summe = 0;
  const ab = bus.an('miete-gezahlt', d => { summe += d.muenzen; });
  const takt = z.zeit.takt, r = holeNach(z, 3600);
  if (typeof ab === 'function') ab();
  assert.ok(r.takte >= TPT && z.zeit.takt === takt + r.takte, 'mindestens ein Tag wurde nachgeholt: ' + r.takte);
  assert.ok(summe > 0 && z.miete.gestern > 0, 'Miete während ' + r.takte + ' Takten: ' + summe);
});

test('erlaubteGebaeude: für jede Stufe genau das Freigeschaltete, mindestens das vernünftige Dorf, richtige Ausbaustufe', () => {
  for (const s of STUFEN) {
    const e = erlaubteGebaeude(s), dorf = dorfAuf(s);
    assert.deepEqual(Object.keys(e).sort(), Object.keys(GEBAEUDE).filter(t => GEBAEUDE[t].abForum <= s).sort());
    for (const t in dorf) assert.ok(e[t].hoechstens >= dorf[t], s + ': ' + t);
    for (const t in e) {
      assert.ok(Number.isInteger(e[t].hoechstens) && e[t].hoechstens >= 1);
      assert.equal(e[t].stufe, hoechsteStufe(t, s));
      if (GEBAEUDE[t].einmalig) assert.equal(e[t].hoechstens, 1, t);
    }
  }
  assert.deepEqual(erlaubteGebaeude(2).haus, { hoechstens: 11, stufe: 2 });
  assert.equal(erlaubteGebaeude(1).kaserne, undefined);
  assert.ok(erlaubteGebaeude(0).haus && erlaubteGebaeude(99).triumphbogen, 'unsinnige Stufen werden begrenzt');
  assert.ok(kapazitaet(neuerZustand(1)) > 0);
});
