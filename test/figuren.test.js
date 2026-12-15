/* Tests des Figuren-Teams: Figuren (grafik/figuren.js) und Leben (grafik/leben.js).
   Geprüft wird alles, was ohne Bildschirm geht: Maße und Farben der Figuren, welches Bild wann gewählt wird,
   und das Verhalten der Tiere (bleiben im Dorf, meiden Gebäude, schlafen nachts, Mengen). */

import test from 'node:test';
import assert from 'node:assert/strict';
import { PAL } from '../src/grafik/palette.js';
import { figurRaster, figurBau, trageArt, FIGUR_BREITE, FIGUR_HOEHE, AUSSEHEN_ZAHL, AUSSEHEN_NAMEN } from '../src/grafik/figuren.js';
import { aktualisiereLeben, lebenObjekte, lebenZahlen, lebenStand, zeichneLuft } from '../src/grafik/leben.js';
import { WAREN_IDS } from '../src/daten/waren.js';
import { EINHEITEN_IDS } from '../src/daten/einheiten.js';
import { neuerZustand, erzeugeGebaeude } from '../src/kern/zustand.js';
import { begehbar, imBaufeld, kachelVon } from '../src/kern/raster.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';

/* ------------------------------------------------------------------ Figuren */

/** Grenzen der gesetzten Pixel eines Rasters, in Figur-Koordinaten (0,0 = links oben der 12×17-Figur). */
function grenzen(bau) {
  const { zeilen, ursprungX, ursprungY } = figurRaster(bau);
  let x0 = 99, x1 = -99, y0 = 99, y1 = -99;
  zeilen.forEach((zeile, j) => { for (let i = 0; i < zeile.length; i++) if (zeile[i] !== '.') { x0 = Math.min(x0, i - ursprungX); x1 = Math.max(x1, i - ursprungX); y0 = Math.min(y0, j - ursprungY); y1 = Math.max(y1, j - ursprungY); } });
  return { x0, x1, y0, y1 };
}

function alleBauten(fn) {
  for (let aussehen = 0; aussehen < AUSSEHEN_ZAHL; aussehen++) for (let richtung = 0; richtung < 4; richtung++) fn(aussehen, richtung);
}

test('es gibt 8 Aussehen mit Namen', () => {
  assert.equal(AUSSEHEN_ZAHL, 8);
  assert.equal(AUSSEHEN_NAMEN.length, 8);
});

test('Einwohner sind höchstens 12 breit und 17 hoch – stehend, gehend, plaudernd, bedrückt', () => {
  assert.equal(FIGUR_BREITE, 12);
  assert.equal(FIGUR_HOEHE, 17);
  alleBauten((aussehen, richtung) => {
    const bauten = [{ pose: 'steht', bild: 0 }, { pose: 'steht', bild: 1 }, { pose: 'steht', bild: 0, augenZu: true }, { pose: 'steht', bild: 0, gesenkt: true },
      { pose: 'geht', bild: 0 }, { pose: 'geht', bild: 1 }, { pose: 'geht', bild: 2 }, { pose: 'geht', bild: 3 }, { pose: 'geht', bild: 1, gesenkt: true }, { pose: 'plaudert', bild: 1 }];
    for (const b of bauten) {
      const g = grenzen({ aussehen, richtung, ...b });
      const wo = 'Aussehen ' + aussehen + ', Richtung ' + richtung + ', ' + JSON.stringify(b);
      assert.ok(g.x0 >= 0 && g.x1 <= 11, 'zu breit: ' + wo + ' ' + JSON.stringify(g));
      assert.ok(g.y0 >= 0 && g.y1 <= 16, 'zu hoch: ' + wo + ' ' + JSON.stringify(g));
      assert.ok(g.y1 - g.y0 + 1 >= 15, 'zu klein: ' + wo);
    }
  });
});

test('die Füße stehen immer auf der untersten Zeile (die Figur schwebt nicht)', () => {
  alleBauten((aussehen, richtung) => {
    for (const b of [{ pose: 'steht', bild: 0 }, { pose: 'geht', bild: 0 }, { pose: 'geht', bild: 1 }, { pose: 'geht', bild: 2 }, { pose: 'arbeitet', bild: 1, werkzeug: 'hacke' }]) {
      const { zeilen, ursprungY } = figurRaster({ aussehen, richtung, ...b });
      assert.match(zeilen[ursprungY + 16], /[^.]/, 'keine Sohle: Aussehen ' + aussehen + ' Richtung ' + richtung + ' ' + JSON.stringify(b));
    }
  });
});

test('alle Figuren benutzen nur Farben der Palette', () => {
  const pruefe = bau => { for (const zeile of figurRaster(bau).zeilen) for (const zch of zeile) assert.ok(zch === '.' || PAL[zch], 'unbekannte Farbe „' + zch + '“ bei ' + JSON.stringify(bau)); };
  alleBauten((aussehen, richtung) => {
    for (const pose of ['steht', 'geht', 'arbeitet', 'plaudert']) for (let bild = 0; bild < 4; bild++) pruefe({ aussehen, richtung, pose, bild, werkzeug: 'axt' });
    for (const typ of ['wache', 'bogenschuetze', 'speertraeger']) for (let bild = 0; bild < 4; bild++) pruefe({ typ, aussehen, richtung, pose: 'geht', bild });
    pruefe({ aussehen, richtung, pose: 'geht', bild: 0, buendel: true });
  });
  for (const ware of [...WAREN_IDS, 'gibt-es-nicht']) for (let richtung = 0; richtung < 4; richtung++) pruefe({ aussehen: 2, richtung, pose: 'geht', bild: 0, last: ware });
});

test('von vorn zwei Augen, von der Seite eines, von hinten keines', () => {
  const unterschied = (a, b) => { let n = 0; a.zeilen.forEach((zeile, j) => { for (let i = 0; i < zeile.length; i++) if (zeile[i] !== b.zeilen[j][i]) n++; }); return n; };
  for (let aussehen = 0; aussehen < AUSSEHEN_ZAHL; aussehen++) {
    const augen = richtung => unterschied(figurRaster({ aussehen, richtung }), figurRaster({ aussehen, richtung, augenZu: true })) / 2;   // ein Auge ist zwei Pixel hoch
    assert.equal(augen(0), 2, 'vorn, Aussehen ' + aussehen);
    assert.equal(augen(1), 1, 'links, Aussehen ' + aussehen);
    assert.equal(augen(2), 1, 'rechts, Aussehen ' + aussehen);
    assert.equal(augen(3), 0, 'hinten, Aussehen ' + aussehen);
  }
});

test('links ist das Spiegelbild von rechts', () => {
  for (let aussehen = 0; aussehen < AUSSEHEN_ZAHL; aussehen++) for (const mehr of [{}, { pose: 'geht', bild: 0 }, { pose: 'geht', bild: 2, last: 'holz' }, { pose: 'geht', bild: 0, buendel: true }]) {
    const rechts = figurRaster({ aussehen, richtung: 2, ...mehr }).zeilen, links = figurRaster({ aussehen, richtung: 1, ...mehr }).zeilen;
    assert.deepEqual(links, rechts.map(zeile => [...zeile].reverse().join('')));
  }
});

test('die 8 Aussehen und die 4 Richtungen sehen wirklich verschieden aus', () => {
  const bilder = new Set();
  alleBauten((aussehen, richtung) => bilder.add(figurRaster({ aussehen, richtung }).zeilen.join('\n')));
  assert.equal(bilder.size, 32);
  const soldaten = new Set();
  for (const typ of ['wache', 'bogenschuetze', 'speertraeger']) for (let richtung = 0; richtung < 4; richtung++) soldaten.add(figurRaster({ typ, richtung }).zeilen.join('\n'));
  assert.equal(soldaten.size, 12);
});

test('jede Ware hat eine Trage-Art, Sack, Korb, Brett und Amphore kommen vor', () => {
  const arten = new Set();
  for (const ware of WAREN_IDS) {
    const art = trageArt(ware);
    assert.ok(['sack', 'korb', 'brett', 'stamm', 'amphore', 'block'].includes(art.art), ware);
    arten.add(art.art);
    /* die Last ist zu sehen: das Bild mit Last unterscheidet sich vom Bild ohne */
    for (let richtung = 0; richtung < 4; richtung++) {
      assert.notDeepEqual(figurRaster({ richtung, pose: 'geht', bild: 0, last: ware }).zeilen, figurRaster({ richtung, pose: 'geht', bild: 0 }).zeilen, ware + ' Richtung ' + richtung);
    }
  }
  for (const art of ['sack', 'korb', 'brett', 'amphore']) assert.ok(arten.has(art), art);
  assert.equal(trageArt('weizen').art, 'sack');
  assert.equal(trageArt('brot').art, 'korb');
  assert.equal(trageArt('bretter').art, 'brett');
  assert.equal(trageArt('wein').art, 'amphore');
  assert.equal(trageArt('unbekannt').art, 'block');
});

const einwohner = mehr => ({ id: 7, x: 0, y: 0, richtung: 0, aktion: 'steht', traegt: null, rolle: 'frei', einheit: null, arbeit: null, heim: null, aussehen: 3, sichtbar: true, ...mehr });
const zGut = { zufriedenheit: { wert: 60 }, gebaeude: [], rev: 1 };

test('figurBau: schlafende werden nicht gezeichnet, falsche Werte machen nichts kaputt', () => {
  assert.equal(figurBau(einwohner({ aktion: 'schlaeft' }), 1, zGut), null);
  const b = figurBau(einwohner({ aussehen: 13, richtung: 9, aktion: 'gibt-es-nicht' }), 1, zGut);
  assert.equal(b.aussehen, 5);
  assert.equal(b.richtung, 0);
  assert.equal(b.pose, 'steht');
  assert.ok(figurBau(einwohner({ aussehen: -3 }), 1, null).aussehen >= 0);
  assert.ok(figurBau(einwohner({ aussehen: undefined, id: undefined }), 1, undefined));
});

test('figurBau: Gehen nur bei geht/traegt/zieht-weg, mit 2 bis 4 Schritten je Sekunde', () => {
  for (const aktion of ['steht', 'arbeitet', 'plaudert']) for (let t = 0; t < 3; t += 0.05) assert.notEqual(figurBau(einwohner({ aktion }), t, zGut).pose, 'geht');
  for (const [aktion, z] of [['geht', zGut], ['traegt', zGut], ['zieht-weg', zGut], ['geht', { zufriedenheit: { wert: 10 }, gebaeude: [], rev: 1 }]]) {
    let schritte = 0, vorher = null;
    for (let t = 0; t < 10; t += 0.01) {
      const b = figurBau(einwohner({ aktion }), t, z);
      assert.equal(b.pose, 'geht');
      assert.ok(b.bild >= 0 && b.bild <= 3);
      if (b.bild !== vorher && b.bild % 2 === 0) schritte++;     // Bild 0 und 2 sind die beiden Schritte
      vorher = b.bild;
    }
    assert.ok(schritte / 10 >= 2 && schritte / 10 <= 4, aktion + ': ' + schritte / 10 + ' Schritte je Sekunde');
  }
});

test('figurBau: Last, Bündel, gesenkter Kopf, Werkzeug', () => {
  assert.equal(figurBau(einwohner({ aktion: 'traegt', traegt: 'mehl' }), 0, zGut).last, 'mehl');
  assert.equal(figurBau(einwohner({ aktion: 'steht', traegt: 'wein' }), 0, zGut).last, 'wein');
  const weg = figurBau(einwohner({ aktion: 'zieht-weg', traegt: 'mehl' }), 0, zGut);
  assert.equal(weg.buendel, true);
  assert.equal(weg.last, null);
  assert.equal(weg.gesenkt, true);
  assert.equal(figurBau(einwohner({ aktion: 'geht' }), 0, zGut).gesenkt, false);
  assert.equal(figurBau(einwohner({ aktion: 'geht' }), 0, { zufriedenheit: { wert: 29 }, gebaeude: [], rev: 1 }).gesenkt, true);
  const z = { zufriedenheit: { wert: 60 }, rev: 1, gebaeude: [{ id: 4, typ: 'weizenfeld' }, { id: 5, typ: 'holzfaeller' }, { id: 6, typ: 'steinbruch' }, { id: 8, typ: 'schmied' }] };
  assert.equal(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 4 }), 0, z).werkzeug, 'hacke');
  assert.equal(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 5 }), 0, z).werkzeug, 'axt');
  assert.equal(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 6 }), 0, z).werkzeug, 'spitzhacke');
  assert.equal(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 8 }), 0, z).werkzeug, 'hammer');
  assert.equal(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 999 }), 0, z).werkzeug, 'hammer');
  /* arbeitet: zwei Bilder (ausholen, zuschlagen) wechseln sich ab */
  const bilder = new Set();
  for (let t = 0; t < 3; t += 0.05) bilder.add(figurBau(einwohner({ aktion: 'arbeitet', arbeit: 4 }), t, z).bild);
  assert.deepEqual([...bilder].sort(), [0, 1]);
});

test('figurBau: Soldaten nach Einheit, unbekannte Einheit wird zur Wache, Soldaten tragen keine Last', () => {
  for (const einheit of EINHEITEN_IDS) assert.equal(figurBau(einwohner({ rolle: 'soldat', einheit }), 0, zGut).typ, einheit, 'Einheit ' + einheit + ' hat kein eigenes Bild');
  assert.equal(figurBau(einwohner({ rolle: 'soldat', einheit: 'ritter' }), 0, zGut).typ, 'wache');   // 'reiter' ist seit 13.3 eine echte Einheit
  assert.equal(figurBau(einwohner({ rolle: 'soldat', einheit: null }), 0, zGut).typ, 'wache');
  const s = figurBau(einwohner({ rolle: 'soldat', einheit: 'wache', traegt: 'holz', aktion: 'traegt' }), 0, { zufriedenheit: { wert: 5 }, gebaeude: [], rev: 1 });
  assert.equal(s.last, null);
  assert.equal(s.gesenkt, false);
  assert.equal(figurBau(einwohner({ rolle: 'frei', einheit: 'wache' }), 0, zGut).typ, 'volk');
});

test('stehende Figuren atmen und blinzeln (kleine, seltene Bewegung)', () => {
  let tief = 0, zu = 0, n = 0;
  for (let t = 0; t < 60; t += 0.02) { const b = figurBau(einwohner({}), t, zGut); n++; if (b.bild) tief++; if (b.augenZu) zu++; }
  assert.ok(tief > 0 && tief / n < 0.5, 'atmet');
  assert.ok(zu > 0 && zu / n < 0.1, 'blinzelt selten');
});

/* ------------------------------------------------------------------ Leben */

/** Frisches Dorf zu einer Tageszeit (0 … 1) in einer Jahreszeit (0 Frühling … 3 Winter). */
function dorf(tageszeit = 0.3, jahreszeit = 0) {
  const z = neuerZustand(11);
  z.zeit.takt = jahreszeit * 6 * TAKTE_PRO_TAG + Math.round(tageszeit * TAKTE_PRO_TAG);
  return z;
}
const SICHT = { x0: 16 * 32, y0: 16 * 32, x1: 36 * 32, y1: 36 * 32 };
function laufe(z, sekunden, jedesMal) {
  for (let i = 0; i < sekunden * 10; i++) { aktualisiereLeben(z, 0.1, SICHT); if (jedesMal) jedesMal(i); }
}
const aufFreierKachel = (z, a) => begehbar(z, kachelVon(a.x), kachelVon(a.y)) && imBaufeld(z, kachelVon(a.x), kachelVon(a.y));

test('Leben: ohne Aufruf von aktualisiereLeben ist nichts da und nichts geht kaputt', () => {
  const z = dorf();
  assert.deepEqual(lebenObjekte(z, SICHT), []);
  assert.equal(lebenZahlen(z).gesamt, 0);
  assert.doesNotThrow(() => zeichneLuft(null, z, SICHT, 0));
  assert.doesNotThrow(() => aktualisiereLeben(null, 0.1, SICHT));
  assert.deepEqual(lebenObjekte(null, SICHT), []);
});

test('Leben: am Tag Hühner, eine Katze, ein Hund, Vögel, Schmetterlinge – zusammen höchstens 25', () => {
  const z = dorf(0.3, 0);
  let hoechstens = 0;
  laufe(z, 240, () => { hoechstens = Math.max(hoechstens, lebenZahlen(z).gesamt); });
  const n = lebenZahlen(z);
  assert.ok(n.huehner >= 2 && n.huehner <= 4, 'Hühner: ' + n.huehner);
  assert.equal(n.katze, 1);
  assert.equal(n.hund, 1);
  assert.ok(n.voegel >= 1 && n.voegel <= 6, 'Vögel: ' + n.voegel);
  assert.ok(n.falter >= 1 && n.falter <= 4, 'Schmetterlinge: ' + n.falter);
  assert.equal(n.blaetter, 0);
  assert.ok(hoechstens <= 25, 'zu viel Leben: ' + hoechstens);
});

test('Leben: Tiere am Boden bleiben im Baufeld und laufen nie durch Gebäude', () => {
  const z = dorf(0.2, 1);
  erzeugeGebaeude(z, 'haus', 17, 30, 'aktiv');
  erzeugeGebaeude(z, 'weizenfeld', 29, 31, 'aktiv');
  erzeugeGebaeude(z, 'palisade', 23, 22, 'aktiv');
  let bewegt = 0;
  const start = new Map();
  laufe(z, 400, i => {
    const L = lebenStand(z);
    for (const a of L.tiere) {
      assert.ok(aufFreierKachel(z, a), a.art + ' steht auf gesperrter Kachel ' + kachelVon(a.x) + ',' + kachelVon(a.y) + ' (' + a.zustand + ')');
      if (!start.has(a)) start.set(a, [a.x, a.y]);
    }
    for (const v of L.voegel) if (v.zustand === 'boden') assert.ok(aufFreierKachel(z, v), 'Vogel sitzt auf gesperrter Kachel');
  });
  for (const [a, [x, y]] of start) if (Math.hypot(a.x - x, a.y - y) > 4) bewegt++;
  assert.ok(bewegt >= 2, 'die Tiere bewegen sich gar nicht');
});

test('Leben: wird auf ein Tier gebaut, weicht es auf eine freie Kachel aus', () => {
  const z = dorf(0.3, 0);
  laufe(z, 30);
  const L = lebenStand(z);
  assert.ok(L.tiere.length >= 4, 'beim ersten Bild sind die Tiere schon da');
  for (const a of [...L.tiere]) {
    const kx = kachelVon(a.x), ky = kachelVon(a.y);
    if (!begehbar(z, kx, ky)) continue;                         // dort steht schon der Busch eines anderen Tiers
    erzeugeGebaeude(z, 'busch', kx, ky, 'aktiv');
  }
  aktualisiereLeben(z, 0.1, SICHT);
  for (const a of L.tiere) assert.ok(aufFreierKachel(z, a), a.art + ' steckt im Gebäude');
  laufe(z, 60, () => { for (const a of L.tiere) assert.ok(aufFreierKachel(z, a), a.art + ' steckt im Gebäude'); });
});

test('Leben: nachts schlafen alle und nichts fliegt mehr', () => {
  const z = dorf(0.5, 0);
  laufe(z, 120);
  z.zeit.takt = Math.round(0.8 * TAKTE_PRO_TAG);                 // Nacht
  laufe(z, 150);
  const L = lebenStand(z);
  for (const a of L.tiere) assert.equal(a.zustand, 'schlaeft', a.art);
  for (const v of L.voegel) assert.ok(v.zustand === 'fort' || v.schlaeft, 'Vogel ist nachts unterwegs: ' + v.zustand + ' → ' + v.ziel);
  const orte = L.tiere.map(a => [a.x, a.y]), falter = L.falter.map(f => [f.x, f.y]);
  laufe(z, 30);
  assert.deepEqual(L.tiere.map(a => [a.x, a.y]), orte, 'Tiere bewegen sich im Schlaf');
  assert.deepEqual(L.falter.map(f => [f.x, f.y]), falter, 'Schmetterlinge fliegen nachts');
  /* am Morgen wachen sie wieder auf */
  z.zeit.takt = TAKTE_PRO_TAG + Math.round(0.1 * TAKTE_PRO_TAG);
  laufe(z, 60);
  assert.ok(L.tiere.every(a => a.zustand !== 'schlaeft'), 'nicht alle sind aufgewacht');
});

test('Leben: Schmetterlinge nur im Frühling und Sommer, Blätter nur im Herbst', () => {
  const zahlen = jz => { const z = dorf(0.3, jz); laufe(z, 60); return lebenZahlen(z); };
  const [fruehling, sommer, herbst, winter] = [0, 1, 2, 3].map(zahlen);
  assert.ok(fruehling.falter > 0 && sommer.falter > 0);
  assert.equal(herbst.falter, 0);
  assert.equal(winter.falter, 0);
  assert.equal(fruehling.blaetter + sommer.blaetter + winter.blaetter, 0);
  assert.ok(herbst.blaetter > 0 && herbst.blaetter <= 6, 'Blätter im Herbst: ' + herbst.blaetter);
});

test('Leben: schon beim ersten Bild belebt, auch wenn das Spiel pausiert startet', () => {
  const z = dorf(0.3, 0);
  aktualisiereLeben(z, 0, SICHT);
  const n = lebenZahlen(z);
  assert.ok(n.huehner >= 2 && n.katze === 1 && n.hund === 1 && n.voegel >= 2, JSON.stringify(n));
});

test('Leben: bei Pause (dt = 0) bewegt sich nichts', () => {
  const z = dorf(0.3, 0);
  laufe(z, 40);
  const L = lebenStand(z);
  const bild = () => JSON.stringify([L.tiere.map(a => [a.x, a.y, a.zustand]), L.voegel.map(v => [v.x, v.y, v.h]), L.falter.map(f => [f.x, f.y])]);
  const vorher = bild();
  for (let i = 0; i < 50; i++) aktualisiereLeben(z, 0, SICHT);
  assert.equal(bild(), vorher);
});

test('Leben: lebenObjekte liefert sortierbare Dinge nur aus dem sichtbaren Ausschnitt', () => {
  const z = dorf(0.3, 0);
  laufe(z, 60);
  const alle = lebenObjekte(z, SICHT).length;
  assert.ok(alle >= 4);
  for (const o of lebenObjekte(z, SICHT)) { assert.equal(typeof o.y, 'number'); assert.ok(Number.isFinite(o.y)); assert.equal(typeof o.zeichne, 'function'); }
  assert.equal(lebenObjekte(z, { x0: 0, y0: 0, x1: 64, y1: 64 }).length, 0);
});

test('Leben: neuer Spielstand bekommt sein eigenes Leben, der Zustand z bleibt unberührt', () => {
  const z = dorf(0.3, 0);
  const vorher = JSON.stringify(z);
  laufe(z, 60);
  assert.equal(JSON.stringify(z), vorher, 'aktualisiereLeben hat den Spielstand verändert');
  const z2 = dorf(0.3, 0);
  assert.equal(lebenZahlen(z2).gesamt, 0);
});

test('Leben: ist billig (4 Spielminuten in weit unter einer Sekunde)', () => {
  const z = dorf(0.3, 0);
  const los = performance.now();
  laufe(z, 240);
  const ms = performance.now() - los;
  assert.ok(ms < 1500, 'zu langsam: ' + Math.round(ms) + ' ms für 2400 Schritte');
});
