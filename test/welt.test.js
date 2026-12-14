/* Tests des Welt-Teams: Natur am Rand, Wegeplan und Pflaster, Grund der Karte, Zahlen für Licht und Schatten.
   Alles hier läuft ohne Browser (die Bilder werden als Zahlenfelder gemalt). */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KACHEL, KARTE } from '../src/kern/konstanten.js';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../src/kern/zustand.js';
import { tuer } from '../src/kern/raster.js';
import { naturPlan, feldPixel, istBaum, abstandZumFeld, WELT } from '../src/grafik/welt/natur.js';
import { naturPixel } from '../src/grafik/welt/natur-sprites.js';
import { wegPlan, maleKachel, W_DA, W_OBEN, W_RECHTS, W_UNTEN, W_LINKS, P_DA, P_TUER } from '../src/grafik/welt/pflaster.js';
import { erzeugeGrund, toene, RASEN, WILD } from '../src/grafik/welt/wiese.js';
import { neuesBild, FZ, EIGENE, hash, rausch } from '../src/grafik/welt/pixelbild.js';
import { PAL } from '../src/grafik/palette.js';
import {
  schattenWerte, toenung, lampenStaerke, wolkenStaerke, wolke, WOLKEN_ZAHL, umrissZeilen, koerperMasse
} from '../src/grafik/welt/lichtwerte.js';

const N = KARTE;
const rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/* ---------- Natur am Rand ---------- */

test('Natur: nichts steht im Baufeld, keine Baumkrone ragt hinein', () => {
  for (const stufe of [1, 2, 3]) {
    const plan = naturPlan(stufe), f = feldPixel(stufe);
    assert.ok(plan.nah.length > 300, 'zu wenig Natur nah am Feld (Stufe ' + stufe + ')');
    assert.ok(plan.fern.length > 1000, 'zu wenig Wald weit draußen (Stufe ' + stufe + ')');
    for (const d of plan.nah.concat(plan.fern)) {
      assert.ok(abstandZumFeld(f, d.x, d.y) > 0, d.typ + ' im Feld bei ' + d.x + ',' + d.y);
      if (istBaum(d.typ)) {
        const imFeldX = d.x + 28 > f.x0 && d.x - 28 < f.x1;
        const imFeldY = d.y > f.y0 && d.y - 66 < f.y1;
        assert.ok(!(imFeldX && imFeldY), 'Baumkrone ragt ins Feld bei ' + d.x + ',' + d.y);
      }
    }
  }
});

test('Natur: gleicher Plan bei gleicher Stufe, nach y geordnet, Grenzsteine an allen Seiten', () => {
  const a = naturPlan(2), b = naturPlan(2);
  assert.deepEqual(a.nah, b.nah);
  for (let i = 1; i < a.nah.length; i++) assert.ok(a.nah[i - 1].y <= a.nah[i].y);
  const f = feldPixel(2);
  const steine = a.nah.filter(d => d.typ === 'grenzstein' || d.typ === 'eckstein');
  assert.ok(steine.some(s => s.y < f.y0) && steine.some(s => s.y > f.y1) && steine.some(s => s.x < f.x0) && steine.some(s => s.x > f.x1));
  assert.equal(a.nah.filter(d => d.typ === 'eckstein').length, 4);
});

test('Natur weicht, wenn das Feld wächst: jeder Baum bei Stufe 3 stand schon bei Stufe 1 dort', () => {
  const schluessel = d => d.x + ',' + d.y + ',' + d.typ + ',' + d.v;
  const p1 = naturPlan(1), alle1 = new Set(p1.nah.concat(p1.fern).map(schluessel));
  const p3 = naturPlan(3);
  const baeume3 = p3.nah.concat(p3.fern).filter(d => istBaum(d.typ));
  assert.ok(baeume3.length > 500);
  for (const d of baeume3) assert.ok(alle1.has(schluessel(d)), 'Baum springt um: ' + schluessel(d));
  /* und es werden weniger, nicht mehr */
  assert.ok(p3.nah.concat(p3.fern).filter(d => istBaum(d.typ)).length < p1.nah.concat(p1.fern).filter(d => istBaum(d.typ)).length);
});

test('Natur-Bilder: alle Arten in allen Jahreszeiten, mit dunklem Umriss, Fuß unten im Bild', () => {
  const arten = [['eiche', 3], ['pinie', 2], ['oelbaum', 2], ['baeumchen', 2], ['strauch', 3], ['fels', 4], ['stumpf', 1], ['stamm', 1], ['grenzstein', 1], ['eckstein', 1]];
  const erlaubt = new Set(Object.values(FZ));
  for (const [typ, n] of arten) for (let v = 0; v < n; v++) for (let jz = 0; jz < 4; jz++) {
    const s = naturPixel(typ, v, jz);
    assert.ok(s.bild.b > 3 && s.bild.h > 3, typ);
    assert.ok(s.oy > 0 && s.oy <= s.bild.h, typ + ' Fuß außerhalb');
    let gefuellt = 0, umriss = 0;
    for (const f of s.bild.d) { if (!f) continue; gefuellt++; if (f === FZ.k) umriss++; assert.ok(erlaubt.has(f), typ + ': Farbe nicht aus Palette/Boden-Farben'); }
    assert.ok(gefuellt > 10, typ + ' leer');
    assert.ok(umriss > 4, typ + ' ohne Umriss');
  }
  /* Laubbäume sind im Winter kahl: viel weniger gefüllte Pixel als im Sommer */
  const voll = (jz) => naturPixel('eiche', 1, jz).bild.d.reduce((n, f) => n + (f ? 1 : 0), 0);
  assert.ok(voll(3) < voll(1) * 0.6);
});

/* ---------- Wege und Pflaster ---------- */

function leer() {
  const z = neuerZustand();
  z.gebaeude = []; z.wege = {}; z.forum.stufe = 3;
  geaendert(z);
  return z;
}

test('Wegeplan: Verbindungen je nach Nachbarn', () => {
  const z = leer();
  for (const k of ['20,20', '21,20', '22,20', '21,21', '21,22']) z.wege[k] = 1;
  const { weg } = wegPlan(z);
  const m = (x, y) => weg[y * N + x];
  assert.equal(m(20, 20), W_DA | W_RECHTS);
  assert.equal(m(21, 20), W_DA | W_LINKS | W_RECHTS | W_UNTEN);
  assert.equal(m(21, 22), W_DA | W_OBEN);
  assert.equal(m(25, 25), 0);
});

test('Wegeplan: Pflaster verbindet sich mit Marktplatz und Tor, unter dem Tor liegt Pflaster', () => {
  const z = leer();
  const markt = erzeugeGebaeude(z, 'marktplatz', 20, 20, 'aktiv');
  const mb = 3;   // Marktplatz ist mindestens so breit; die Kachel links davon schließt an
  z.wege['19,21'] = 1;
  erzeugeGebaeude(z, 'tor', 30, 30, 'aktiv');
  z.wege['30,31'] = 1;
  geaendert(z);
  const { weg } = wegPlan(z);
  assert.ok(weg[21 * N + 19] & W_RECHTS, 'Weg am Marktplatz ist nicht verbunden');
  assert.ok(weg[30 * N + 30] & W_DA, 'unter dem Tor fehlt das Pflaster');
  assert.ok(weg[31 * N + 30] & W_OBEN, 'Weg am Tor ist nicht verbunden');
  assert.ok(markt && mb);
});

test('Wegeplan: kein Pflaster unter Gebäuden, Trampelpfad von der Haustür zur Straße', () => {
  const z = leer();
  const haus = erzeugeGebaeude(z, 'haus', 20, 20, 'aktiv');
  for (let x = 16; x <= 26; x++) z.wege[x + ',25'] = 1;
  z.wege['20,20'] = 1;                                   // liegt unter dem Haus
  geaendert(z);
  const { weg, pfad } = wegPlan(z);
  assert.equal(weg[20 * N + 20], 0);
  const t = tuer(haus);
  assert.ok(pfad[t.ky * N + t.kx] & P_TUER, 'vor der Tür fehlt die Trampelspur');
  /* die Spur läuft bis an die Straße */
  let y = t.ky;
  while (y < 25 && pfad[y * N + t.kx] & P_DA) y++;
  assert.equal(y, 25, 'Trampelspur erreicht die Straße nicht');
});

test('Pflaster sieht anders aus als die graue Quadermauer (warme Sandtöne, klar heller)', () => {
  const sand = ['pflasterLicht', 'pflasterHell', 'pflaster', 'pflasterWarm', 'pflasterDunkel'].map(k => rgb(EIGENE[k]));
  const mauer = ['s', 'S', 'q', 'z'].map(k => rgb(PAL[k]));
  const waerme = ([r, , b]) => r - b;
  const minSand = Math.min(...sand.map(waerme)), maxMauer = Math.max(...mauer.map(waerme));
  assert.ok(minSand > maxMauer + 25, 'Pflaster ist nicht deutlich wärmer als Mauerstein');
});

test('Pflaster: Kachelweise gemalt passt nahtlos zum Ganzen, Straßenkachel zeigt Platten und Fugen', () => {
  const z = leer();
  for (let x = 18; x <= 24; x++) z.wege[x + ',22'] = 1;
  for (let y = 20; y <= 26; y++) z.wege['21,' + y] = 1;
  erzeugeGebaeude(z, 'haus', 25, 18, 'aktiv');
  geaendert(z);
  const plan = naturPlan(3), { bild, zone } = erzeugeGrund(plan, 0), ton = toene(0), wp = wegPlan(z);
  /* Ausschnitt 6×6 Kacheln am Stück und einzeln malen: gleich */
  const gross = neuesBild(6 * KACHEL, 6 * KACHEL);
  for (let ky = 0; ky < 6; ky++) for (let kx = 0; kx < 6; kx++) maleKachel(gross, kx * KACHEL, ky * KACHEL, bild, zone, wp, ton, 0, 18 + kx, 19 + ky);
  const einzel = neuesBild(KACHEL, KACHEL);
  maleKachel(einzel, 0, 0, bild, zone, wp, ton, 0, 21, 22);
  for (let y = 0; y < KACHEL; y++) for (let x = 0; x < KACHEL; x++) {
    assert.equal(einzel.d[y * KACHEL + x], gross.d[(3 * KACHEL + y) * gross.b + 3 * KACHEL + x]);
  }
  /* Kreuzung: Sandtöne und Fugen, kein Gras in der Mitte */
  const farben = new Set(einzel.d);
  const sand = ['pflasterLicht', 'pflasterHell', 'pflaster', 'pflasterWarm', 'pflasterDunkel'].map(k => FZ[k]);
  assert.ok(sand.filter(f => farben.has(f)).length >= 3, 'zu wenig Steintöne');
  assert.ok(farben.has(FZ.fuge), 'keine Fugen');
  assert.ok(sand.includes(einzel.d[16 * KACHEL + 16]) || einzel.d[16 * KACHEL + 16] === FZ.fuge || einzel.d[16 * KACHEL + 16] === FZ.fugeDunkel);
});

/* ---------- Grund der Karte ---------- */

test('Grund: ganz deckend, Rasen im Feld, Wildwiese draußen, jede Jahreszeit sieht anders aus', () => {
  const plan = naturPlan(1), f = feldPixel(1);
  const bilder = [];
  for (let jz = 0; jz < 4; jz++) {
    const { bild, zone } = erzeugeGrund(plan, jz);
    assert.equal(bild.b, WELT);
    let durchsichtig = 0;
    for (let i = 0; i < bild.d.length; i += 97) if ((bild.d[i] >>> 24) !== 255) durchsichtig++;
    assert.equal(durchsichtig, 0, 'Lücken im Grund (Jahreszeit ' + jz + ')');
    const mitte = ((f.y0 + f.y1) >> 1) * WELT + ((f.x0 + f.x1) >> 1);
    assert.equal(zone[mitte], RASEN);
    assert.equal(zone[(f.y0 + 120) * WELT + f.x0 - 60], WILD);
    bilder.push(bild);
  }
  const zaehle = (bild, farbe) => { let n = 0; for (let i = 0; i < bild.d.length; i += 7) if (bild.d[i] === farbe) n++; return n; };
  /* Frühling hat Blumen, Winter Raureif, Herbst Laub */
  assert.ok(zaehle(bilder[0], FZ['1']) > 50, 'keine Blumen im Frühling');
  assert.ok(zaehle(bilder[3], FZ['0']) > zaehle(bilder[1], FZ['0']) * 5 + 500, 'kein Raureif im Winter');
  assert.ok(zaehle(bilder[2], FZ.o) > zaehle(bilder[1], FZ.o) + 500, 'kein Laub im Herbst');
  /* Raureif deckt den Rasen höchstens zum Teil (kein Tiefschnee) */
  const { zone } = erzeugeGrund(plan, 3);
  let rasen = 0, reif = 0;
  for (let i = 0; i < zone.length; i += 13) if (zone[i] === RASEN) { rasen++; if (bilder[3].d[i] === FZ['0']) reif++; }
  assert.ok(reif / rasen < 0.25, 'zu viel Raureif: ' + Math.round(reif / rasen * 100) + ' %');
});

test('Grund: gleiche Eingabe gibt das gleiche Bild', () => {
  const plan = naturPlan(2);
  const a = erzeugeGrund(plan, 1).bild.d, b = erzeugeGrund(plan, 1).bild.d;
  assert.ok(a.every((f, i) => f === b[i]));
});

test('Zufall der Grafik: hash und rausch bleiben zwischen 0 und 1', () => {
  for (let i = 0; i < 2000; i++) {
    const h = hash(i * 7, i * 13, i), r = rausch(i * 3.7, i * 1.3, 17, 5);
    assert.ok(h >= 0 && h < 1 && r >= 0 && r <= 1);
  }
});

/* ---------- Licht und Schatten ---------- */

test('Licht: am Tag kein Schleier, nachts blau aber hell genug zum Bedienen', () => {
  assert.equal(toenung(1), null);
  const nacht = toenung(0.15);
  assert.ok(nacht.b > nacht.r && nacht.b > nacht.g, 'Nacht ist nicht blau');
  assert.ok(Math.min(nacht.r, nacht.g, nacht.b) >= 95, 'Nacht ist zu dunkel');
  const abend = toenung(0.62);
  assert.ok(abend.r > abend.b, 'Abendrot ist nicht warm');
  const morgen = toenung(0.62, true);
  assert.ok(morgen.r >= abend.r && morgen.g >= abend.g && morgen.b >= abend.b, 'Morgen soll blasser sein als Abend');
  assert.equal(lampenStaerke(1), 0);
  assert.equal(lampenStaerke(0.15), 1);
  assert.equal(wolkenStaerke(1), 1);
  assert.equal(wolkenStaerke(0.15), 0);
});

test('Schatten: am Tag kräftig und kurz, abends länger und schwächer, nachts keine', () => {
  const tag = schattenWerte(1), abend = schattenWerte(0.7), nacht = schattenWerte(0.15);
  assert.equal(tag.staerke, 1);
  assert.equal(tag.laenge, 1);
  assert.ok(abend.staerke < tag.staerke && abend.laenge > tag.laenge);
  assert.equal(nacht.staerke, 0);
});

test('Wolken ziehen langsam und bleiben in der Nähe der Karte', () => {
  for (let nr = 0; nr < WOLKEN_ZAHL; nr++) {
    for (let t = 0; t < 2000; t += 37) {
      const w = wolke(nr, t), weiter = wolke(nr, t + 1);
      assert.ok(w.x > -1000 && w.x < WELT + 400 && w.y > -400 && w.y < WELT);
      /* je Sekunde nur wenige Pixel; springt sie an den Anfang zurück, dann nur, wo man sie nicht sieht */
      if (weiter.x < w.x) assert.ok(w.x >= WELT && weiter.x + weiter.b <= 0, 'Wolke springt sichtbar');
      else assert.ok(weiter.x - w.x < 10, 'Wolke zu schnell');
    }
  }
});

test('Umriss vermessen: Zeilen von der Standlinie nach oben', () => {
  /* ein T: oben breit, unten schmal */
  const bild = ['#####', '..#..', '..#..'];
  const voll = (x, y) => bild[y]?.[x] === '#';
  const u = umrissZeilen(voll, 5, 3, 3);
  assert.equal(u.hoch, 3);
  assert.deepEqual(u.zeilen[0], [2, 3]);
  assert.deepEqual(u.zeilen[2], [0, 5]);
  assert.equal(umrissZeilen(() => false, 5, 3, 3), null);
  /* Häuser: ein Teil des Bildes ist Dach von oben (Tiefe), nicht Höhe */
  const m = koerperMasse(80, 20, false);
  assert.ok(m.hoehe >= 32 && m.hoehe <= 80 && m.tiefe > 0);
  assert.equal(koerperMasse(50, 0, true).tiefe, 0);
});
