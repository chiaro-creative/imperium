/* Tests der Grafik-Gruppe A (Forum, Haus, Lager, Auftragstafel, Taverne, Marktplatz, Kaserne).
   Gezeichnet wird hier auf eine Attrappe statt auf eine echte Leinwand: Sie merkt sich jedes Rechteck.
   So lässt sich ohne Browser prüfen, dass nichts über den Rand des Bildes hinaus gezeichnet wird,
   dass nur Farben der Palette und nur ganze Pixel vorkommen und dass Bewegung und Nachtlichter stimmen. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { PAL } from '../src/grafik/palette.js';
import { festerZufall } from '../src/kern/zufall.js';

/* Attrappe für document.createElement('canvas') – die Bewegung legt sich damit kleine Bildfolgen an. */
function attrappe() {
  const c = {
    fillStyle: '', rechtecke: [], kopien: [],
    fillRect(x, y, b, h) { this.rechtecke.push({ x, y, b, h, farbe: this.fillStyle }); },
    drawImage(bild, x, y) { this.kopien.push({ bild, x, y }); },
    save() {}, restore() {}, translate() {}, setTransform() {}, clearRect() {}
  };
  return c;
}
const leinwaende = [];   // alle kleinen Leinwände, die sich die Bewegung angelegt hat
globalThis.document = {
  createElement() {
    const c = attrappe();
    const l = { width: 0, height: 0, getContext: () => c, kontext: c };
    leinwaende.push(l);
    return l;
  }
};

await import('../src/grafik/sprites/gruppe-a.js');
const { spriteArt } = await import('../src/grafik/sprites/register.js');

const TYPEN = ['forum', 'haus', 'lager', 'auftragstafel', 'taverne', 'marktplatz', 'kaserne'];
const STUFEN = { forum: [1, 2, 3, 4, 5, 6, 7, 8], haus: [1, 2, 3, 4, 5, 6], lager: [1, 2, 3], taverne: [1, 2, 3], kaserne: [1, 2, 3] };
const FARBEN = new Set(Object.values(PAL));

/* Zeichnet einen Typ in eine Attrappe und gibt sie mit den Maßen zurück. */
function zeichne(typ, stufe, variante = '') {
  const def = GEBAEUDE[typ], art = spriteArt(typ);
  const c = attrappe();
  const info = { typ, stufe, variante, b: def.b, t: def.t, breite: def.b * 32, tiefe: def.t * 32, def, zufall: festerZufall(7) };
  art.zeichne(c, info);
  return { c, art, def, breite: info.breite, tiefe: info.tiefe };
}

/* Ruft fn für jedes Bild der Gruppe auf – beim Haus für alle drei Arten. */
function jedesBild(fn) {
  for (const typ of TYPEN) for (const stufe of STUFEN[typ] || [1]) {
    for (const variante of typ === 'haus' ? ['', 'a0', 'a1', 'a2'] : ['']) {
      fn(typ, stufe, typ + ' Stufe ' + stufe + (variante ? ' Art ' + variante : ''), variante);
    }
  }
}

test('alle sieben Gebäude der Gruppe A sind angemeldet', () => {
  for (const typ of TYPEN) {
    assert.ok(GEBAEUDE[typ], 'unbekannter Typ in den Daten: ' + typ);
    const art = spriteArt(typ);
    assert.ok(art && typeof art.zeichne === 'function', 'nicht angemeldet: ' + typ);
  }
});

test('nichts wird über den Rand des Bildes hinaus gezeichnet', () => {
  jedesBild((typ, stufe, name, variante) => {
    const { c, art, breite, tiefe } = zeichne(typ, stufe, variante);
    assert.ok(c.rechtecke.length > 40, name + ': zu wenig gezeichnet');
    for (const r of c.rechtecke) {
      const ort = name + ': Rechteck ' + [r.x, r.y, r.b, r.h].join(',');
      assert.ok(r.x >= -art.rand && r.x + r.b <= breite + art.rand, ort + ' ragt seitlich über den Rand (' + art.rand + ')');
      assert.ok(r.y >= -art.hoehe, ort + ' ragt höher als hoehe (' + art.hoehe + ')');
      assert.ok(r.y + r.h <= tiefe + art.rand, ort + ' ragt unten über den Rand');
    }
  });
});

test('nur ganze Pixel und nur Farben der Palette', () => {
  jedesBild((typ, stufe, name, variante) => {
    const { c } = zeichne(typ, stufe, variante);
    for (const r of c.rechtecke) {
      assert.ok(FARBEN.has(r.farbe), name + ': Farbe nicht in der Palette: ' + r.farbe);
      for (const wert of [r.x, r.y, r.b, r.h]) assert.ok(Number.isInteger(wert), name + ': kein ganzes Pixel: ' + wert);
      assert.ok(r.b > 0 && r.h > 0, name + ': leeres Rechteck');
    }
  });
});

test('das Bild füllt die Breite der Grundfläche und steht unten auf ihrer Kante', () => {
  jedesBild((typ, stufe, name, variante) => {
    const { c, breite, tiefe } = zeichne(typ, stufe, variante);
    let links = Infinity, rechts = -Infinity, unten = -Infinity;
    for (const r of c.rechtecke) { links = Math.min(links, r.x); rechts = Math.max(rechts, r.x + r.b); unten = Math.max(unten, r.y + r.h); }
    assert.ok(links <= 4, name + ': links bleibt zu viel Luft (' + links + ')');
    assert.ok(rechts >= breite - 4, name + ': rechts bleibt zu viel Luft (' + rechts + ')');
    assert.ok(unten >= tiefe - 2, name + ': steht nicht auf der Unterkante (' + unten + ')');
  });
});

test('das Forum zeigt seine Stufe aus dem Spielstand, auch wenn das Gebäude selbst Stufe 1 trägt', () => {
  const art = spriteArt('forum');
  const geb = { id: 1, typ: 'forum', x: 0, y: 0, stufe: 1, status: 'aktiv' };
  assert.equal(art.variante(geb, { forum: { stufe: 1 } }), 's1');
  assert.equal(art.variante(geb, { forum: { stufe: 2 } }), 's2');
  assert.equal(art.variante(geb, { forum: { stufe: 3 } }), 's3');
  assert.equal(art.variante(geb, { forum: { stufe: 8 } }), 's8', 'Stufe 4 bis 8 haben eigene Bilder (Gruppe F)');
  assert.equal(art.variante(geb, { forum: { stufe: 12 } }), 's8', 'über 8 hinaus das Bild der Stufe 8');
  assert.equal(art.variante(geb, undefined), 's1', 'ohne Spielstand (Menü, Bau-Geist) Stufe 1');
  /* acht verschiedene Bilder */
  const anzahl = [1, 2, 3, 4, 5, 6, 7, 8].map(s => zeichne('forum', s).c.rechtecke.length);
  assert.equal(new Set(anzahl).size, 8, 'die acht Stufen müssen verschieden aussehen');
});

test('Lager, Taverne und Kaserne: jede Ausbaustufe ist ein eigenes Bild und zeichnet die Stufe selbst', () => {
  for (const typ of ['lager', 'taverne', 'kaserne']) {
    const bilder = [1, 2, 3].map(s => JSON.stringify(zeichne(typ, s).c.rechtecke));
    assert.equal(new Set(bilder).size, 3, typ + ': die drei Stufen müssen verschieden aussehen');
    assert.equal(spriteArt(typ).eigeneStufen, true, typ + ': sonst käme zusätzlich der Wimpel aus dem Register');
    assert.equal(GEBAEUDE[typ].stufen.length, 2, typ + ': Bilder und Daten passen zusammen');
  }
  assert.equal(spriteArt('haus').eigeneStufen, true);
  /* Taverne: Rauch und Laterne wandern mit, das Obergeschoss hat nachts Licht */
  const t = spriteArt('taverne');
  assert.ok(t.licht({ id: 1, typ: 'taverne', stufe: 3 }).length > t.licht({ id: 1, typ: 'taverne', stufe: 1 }).length);
});

test('Haus Stufe 2 ist ein anderes Bild als Stufe 1', () => {
  assert.notEqual(zeichne('haus', 1).c.rechtecke.length, zeichne('haus', 2).c.rechtecke.length);
});

test('Häuser gibt es in drei Arten, fest nach der Nummer des Gebäudes', () => {
  const art = spriteArt('haus');
  const arten = new Set();
  for (let id = 1; id <= 12; id++) {
    const v = art.variante({ id, typ: 'haus', stufe: 1 }, {});
    assert.match(v, /^a[012]$/, 'unerwartete Variante: ' + v);
    assert.equal(v, art.variante({ id, typ: 'haus', stufe: 2 }, {}), 'die Art bleibt beim Ausbau gleich');
    arten.add(v);
  }
  assert.equal(arten.size, 3);
  for (const stufe of [1, 2]) {
    const bilder = ['a0', 'a1', 'a2'].map(v => JSON.stringify(zeichne('haus', stufe, v).c.rechtecke));
    assert.equal(new Set(bilder).size, 3, 'Stufe ' + stufe + ': die drei Arten müssen verschieden aussehen');
    assert.equal(JSON.stringify(zeichne('haus', stufe, '').c.rechtecke), bilder[0], 'ohne Angabe gilt Art 0');
  }
  /* Art 1 der Stufe 1 hat das Fenster rechts – das Nachtlicht muss mitwandern */
  assert.ok(art.licht({ id: 1, typ: 'haus', stufe: 1 })[0].x > 48);
  assert.ok(art.licht({ id: 3, typ: 'haus', stufe: 1 })[0].x < 48);
  assert.equal(art.licht({ id: 1, typ: 'haus', stufe: 2 }).length, 2);
});

test('Nachtlichter liegen im Bild und sind klein', () => {
  jedesBild((typ, stufe, name) => {
    const { art, breite, tiefe } = zeichne(typ, stufe);
    const geb = { id: 3, typ, x: 0, y: 0, stufe, status: 'aktiv' };
    const z = { forum: { stufe: typ === 'forum' ? stufe : 1 }, zeit: { takt: 0 } };
    const lichter = typeof art.licht === 'function' ? art.licht(geb, z) : art.licht || [];
    assert.ok(Array.isArray(lichter), name + ': licht muss eine Liste sein');
    for (const l of lichter) {
      assert.ok(l.x >= -art.rand && l.x <= breite + art.rand && l.y >= -art.hoehe && l.y <= tiefe + art.rand, name + ': Licht außerhalb: ' + JSON.stringify(l));
      assert.ok(l.r >= 4 && l.r <= 24, name + ': Lichtkreis zu klein oder zu groß: ' + l.r);
    }
  });
  for (const typ of ['forum', 'haus', 'taverne', 'kaserne']) {
    const art = spriteArt(typ);
    const lichter = typeof art.licht === 'function' ? art.licht({ id: 1, typ, stufe: 1 }, { forum: { stufe: 1 } }) : art.licht;
    assert.ok(lichter.length > 0, typ + ' braucht nachts Licht');
  }
});

test('Bewegung läuft ohne Fehler, bleibt klein und zeichnet nur Palettenfarben', () => {
  for (const typ of ['forum', 'taverne', 'kaserne', 'marktplatz', 'auftragstafel']) {
    const art = spriteArt(typ), def = GEBAEUDE[typ];
    assert.equal(typeof art.animation, 'function', typ + ' soll sich bewegen');
    for (const stufe of STUFEN[typ] || [1]) {
      const geb = { id: 5, typ, x: 0, y: 0, stufe: typ === 'forum' ? 1 : stufe, status: 'aktiv' };   // das Forum liest seine Stufe aus z
      const z = { forum: { stufe }, zeit: { takt: 0 } };
      let irgendwas = false;
      for (let t = 0; t < 30; t += 0.37) {
        const c = attrappe();
        art.animation(c, geb, t, z);
        const menge = c.rechtecke.length + c.kopien.length;
        if (menge) irgendwas = true;
        assert.ok(menge <= 120, typ + ' Stufe ' + stufe + ': zu viel Zeichenarbeit je Bild (' + menge + ')');
        for (const r of c.rechtecke) {
          assert.ok(FARBEN.has(r.farbe), typ + ': Farbe nicht in der Palette: ' + r.farbe);
          assert.ok(r.x >= -art.rand - 4 && r.x + r.b <= def.b * 32 + art.rand + 12, typ + ': Bewegung weit neben dem Gebäude');
          assert.ok(r.y >= -art.hoehe - 30, typ + ': Bewegung weit über dem Gebäude');
        }
        for (const k of c.kopien) assert.ok(Number.isInteger(k.x) && Number.isInteger(k.y), typ + ': Bildfolge nicht auf ganzen Pixeln');
      }
      assert.ok(irgendwas, typ + ' Stufe ' + stufe + ': in 30 Sekunden hat sich nichts bewegt');
    }
  }
});

test('Bildfolgen der Tücher und der Fahne: bleiben in ihrer Leinwand und verdecken immer den festen Kern', () => {
  /* Die Tests davor haben alle Bewegungen laufen lassen; dabei sind die Bildfolgen entstanden. */
  assert.ok(leinwaende.length >= 24 * 3 + 20, 'es fehlen Bildfolgen (Forum 2, Forum 3, Kaserne, Fahne): ' + leinwaende.length);
  for (const l of leinwaende) {
    const voll = Array.from({ length: l.height }, () => new Array(l.width).fill(false));
    for (const r of l.kontext.rechtecke) {
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.b <= l.width && r.y + r.h <= l.height,
        'Bildfolge zeichnet über ihre Leinwand hinaus: ' + [r.x, r.y, r.b, r.h].join(',') + ' in ' + l.width + '×' + l.height);
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.b; x++) voll[y][x] = true;
    }
    /* Die Fahne (16 × 12) lässt oben und unten je 2 Zeilen Spiel, die Tücher links und rechts je 2 Spalten.
       Alles dazwischen ist der Kern aus dem festen Bild und muss in jedem Bild der Folge bedeckt sein. */
    const fahne = l.width === 16 && l.height === 12;
    for (let y = fahne ? 2 : 0; y < l.height - (fahne ? 2 : 0); y++) {
      for (let x = fahne ? 0 : 2; x < l.width - (fahne ? 0 : 2); x++) {
        assert.ok(voll[y][x], 'Kern nicht verdeckt bei ' + x + ',' + y + ' in ' + l.width + '×' + l.height);
      }
    }
  }
});
