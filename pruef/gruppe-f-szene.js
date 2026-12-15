/* Prüfszenen der Grafik-Gruppe F (öffentliche und militärische Bauten, Forum 4–8, Mauer Stufe 2, Schaden).
   Aufruf im laufenden Spiel (?pruef&steh), z. B. mit werkzeug/foto.mjs:
     --js "await (async()=>{ const m = await import('/pruef/gruppe-f-szene.js'); return m.szene(window.spiel, 'dorf'); })()"
   Szenen:
     dorf     Forum 8, alle neuen Bauten um das Forum, Einwohner auf den Straßen
     mauer    Ring aus Steinmauer Stufe 1 und 2 mit Tor, Ecken, T-Stück, Kreuzung, Palisade und Balliste
     bogen    Triumphbogen, Figuren davor, darunter und dahinter (angehalten)
     schaden  drei beschädigte Gebäude je frisch (brennt) und halb repariert
   Zusatz: nacht = true stellt die Uhr auf Nacht, zoom = Zahl. Rückgabe: kurze Beschreibung. */

import { erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { gebaeudeAuf } from '../src/kern/raster.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';
import { KACHEL } from '../src/kern/konstanten.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';

function frei(z, typ, x, y) {
  const def = GEBAEUDE[typ];
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
    if (gebaeudeAuf(z, x + dx, y + dy) || z.wege[(x + dx) + ',' + (y + dy)]) return false;
  }
  return true;
}

/* Räumt die Fläche (Gebäude außer dem Forum, Wege) und setzt ein Gebäude. */
function setze(z, typ, x, y, stufe = 1) {
  const def = GEBAEUDE[typ];
  z.gebaeude = z.gebaeude.filter(g => {
    if (g.typ === 'forum') return true;
    const d = GEBAEUDE[g.typ];
    return g.x + d.b <= x || g.x >= x + def.b || g.y + d.t <= y || g.y >= y + def.t;
  });
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) delete z.wege[(x + dx) + ',' + (y + dy)];
  geaendert(z);
  const g = erzeugeGebaeude(z, typ, x, y, 'aktiv');
  g.stufe = stufe;
  g.arbeiter = [1];
  return g;
}

function nacht(z, ja) {
  const tag = Math.floor(z.zeit.takt / TAKTE_PRO_TAG);
  z.zeit.takt = Math.round((tag + (ja ? 0.86 : 0.3)) * TAKTE_PRO_TAG);
}

function figur(z, x, y, richtung = 0) {
  const e = erzeugeEinwohner(z, x, y);
  e.aktion = 'geht'; e.richtung = richtung; e.sichtbar = true;
  return e;
}

export function szene(spiel, name, opt = {}) {
  const z = spiel.z;
  const forum = z.gebaeude.find(g => g.typ === 'forum');
  const fx = forum.x, fy = forum.y;
  z.forum.stufe = opt.forum || 8;
  Object.assign(z.lager, { holz: 200, stoff: 50, bretter: 100, quader: 100, brot: 200 });
  nacht(z, !!opt.nacht);
  spiel.ui.pause = true;
  let mitte = [fx * KACHEL + 64, fy * KACHEL + 64];

  if (name === 'dorf') {
    z.einwohner = z.einwohner.slice(0, 0);
    setze(z, 'triumphbogen', fx + 1 - 1, fy + 6);
    setze(z, 'theater', fx + 6, fy - 1);
    setze(z, 'badehaus', fx - 5, fy);
    setze(z, 'stall', fx - 5, fy + 5);
    setze(z, 'werkstatt', fx + 6, fy + 4);
    setze(z, 'balliste', fx + 11, fy + 9);
    setze(z, 'haus', fx - 9, fy + 1, 2);
    setze(z, 'taverne', fx + 4, fy + 9);
    for (let x = fx - 6; x <= fx - 2; x++) setze(z, 'fallen', x, fy + 10);
    for (let x = fx + 6; x <= fx + 10; x++) setze(z, 'steinmauer', x, fy + 10, 2);
    setze(z, 'tor', fx + 5, fy + 10);
    /* Straße: vor dem Forum quer, durch den Bogen nach Süden */
    for (let x = fx - 6; x <= fx + 10; x++) if (frei(z, 'busch', x, fy + 4)) z.wege[x + ',' + (fy + 4)] = 1;
    for (let y = fy + 5; y <= fy + 12; y++) if (frei(z, 'busch', fx + 1, y)) z.wege[(fx + 1) + ',' + y] = 1;
    geaendert(z);
    const theater = z.gebaeude.find(g => g.typ === 'theater'), bad = z.gebaeude.find(g => g.typ === 'badehaus');
    theater.arbeiter = [1]; bad.arbeiter = [1];
    for (let i = 0; i < 12; i++) figur(z, (fx - 4 + i * 1.3) * KACHEL, (fy + 4.6) * KACHEL, i % 2 ? 1 : 2);
    for (let i = 0; i < 4; i++) figur(z, (fx + 1.5) * KACHEL + (i % 2) * 4, (fy + 6.3 + i * 0.5) * KACHEL, 0);
    mitte = [(fx + 2) * KACHEL, (fy + 5) * KACHEL];
  } else if (name === 'mauer') {
    /* Ring: oben Stufe 1, rechts Stufe 2, unten gemischt mit Tor, links Stufe 2; dazu ein T-Stück und eine Kreuzung */
    const x0 = fx - 6, y0 = fy + 6, x1 = fx + 7, y1 = fy + 13;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const rand = x === x0 || x === x1 || y === y0 || y === y1;
      if (!rand) continue;
      const stufe = (x === x1 || x === x0 || (y === y1 && x > fx)) ? 2 : 1;
      if (y === y1 && x === fx) setze(z, 'tor', x, y);
      else setze(z, 'steinmauer', x, y, stufe);
    }
    for (let y = y0 + 1; y < y1; y++) setze(z, 'steinmauer', fx + 3, y, 2);         // senkrechter Zug: T oben und unten
    for (let x = x0 + 1; x < fx + 3; x++) setze(z, 'steinmauer', x, y0 + 4, x < fx - 2 ? 1 : 2);   // waagerecht: Kreuzung mit dem senkrechten Zug
    for (let x = fx + 4; x < x1; x++) setze(z, 'steinmauer', x, y0 + 4, 2);
    setze(z, 'tor', x1, y0 + 2);                                                    // Tor in senkrechter Mauer (Stufe 2)
    setze(z, 'balliste', x1 + 1, y0 + 5);
    for (let x = x1 + 3; x <= x1 + 5; x++) setze(z, 'steinmauer', x, y0 + 5, 2);
    mitte = [(fx + 1) * KACHEL, (y0 + 4.5) * KACHEL];
  } else if (name === 'bogen') {
    z.einwohner = [];
    const bx = fx, by = fy + 7;
    setze(z, 'triumphbogen', bx, by);
    for (let y = by - 3; y <= by + 4; y++) if (y < by || y > by + 1) z.wege[(bx + 1) + ',' + y] = 1;
    geaendert(z);
    const mx = (bx + 1.5) * KACHEL;
    figur(z, mx, by * KACHEL + 14, 3);          // hinter dem Bogen (auf der Grundfläche, hinter der Vorderseite)
    figur(z, mx - 6, by * KACHEL + 50, 0);      // mitten im Durchgang
    figur(z, mx + 6, by * KACHEL + 60, 0);      // gerade am vorderen Rand im Durchgang
    figur(z, mx, (by + 2) * KACHEL + 12, 0);    // vor dem Bogen
    figur(z, mx, (by - 1) * KACHEL + 10, 3);    // weiter dahinter
    figur(z, (bx + 0.4) * KACHEL, by * KACHEL + 40, 2);   // hinter dem linken Pfeiler
    mitte = [mx, (by + 0.5) * KACHEL];
  } else if (name === 'schaden') {
    const S = 2400;
    const reihe = [['haus', 2], ['badehaus', 1], ['kaserne', 1]];
    reihe.forEach(([typ, stufe], i) => {
      const a = setze(z, typ, fx - 7 + i * 5, fy + 6, stufe); a.schaden = Math.round(S * 0.9);
      const b = setze(z, typ, fx - 7 + i * 5, fy + 11, stufe); b.schaden = Math.round(S * 0.45);
    });
    mitte = [(fx + 0.5) * KACHEL, (fy + 10) * KACHEL];
  } else if (name === 'brand5') {
    /* für die Bildzeit: alle neuen Bauten wie in 'dorf', dazu fünf brennende Gebäude */
    szene(spiel, 'dorf', opt);
    const brennbar = z.gebaeude.filter(g => !GEBAEUDE[g.typ].mauer && g.typ !== 'forum' && g.typ !== 'fallen').slice(0, 5);
    for (const g of brennbar) g.schaden = 2300;
    spiel.ui.pause = false;
    return 'brennen: ' + brennbar.map(g => g.typ).join(', ');
  }
  geaendert(z);
  spiel.kamera.zoom = opt.zoom || spiel.kamera.zoom;
  spiel.kamera.x = mitte[0]; spiel.kamera.y = mitte[1];
  return name + ' Forum ' + fx + ',' + fy;
}

/** Bildzeit messen: Abstände zwischen requestAnimationFrame-Aufrufen über ms Millisekunden. */
export function messe(ms = 5000) {
  return new Promise(fertig => {
    const abst = []; let vor = 0; const start = performance.now();
    function schritt(t) {
      if (vor) abst.push(t - vor);
      vor = t;
      if (t - start < ms) requestAnimationFrame(schritt);
      else {
        abst.sort((a, b) => a - b);
        const mittel = abst.reduce((s, a) => s + a, 0) / abst.length;
        fertig({ bilder: abst.length, mittelMs: +mittel.toFixed(2), medianMs: +abst[abst.length >> 1].toFixed(2), p95Ms: +abst[Math.floor(abst.length * 0.95)].toFixed(2), maxMs: +abst[abst.length - 1].toFixed(2) });
      }
    }
    requestAnimationFrame(schritt);
  });
}
