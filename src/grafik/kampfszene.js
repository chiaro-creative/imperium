/* Die Kampfszene: Man sieht den Kampf in der Stadt (KONZEPT 15.3) – beim Feldzug die fremde Stadt, beim Überfall das
   eigene Dorf.

   Die Szene rechnet NICHTS vom Kampf selbst. Sie zeichnet das Feld des Gefechts (G.feld, welt/stadtkampf.js): Jeder
   Trupp steht dort, wo er in der Rechnung steht, jedes Haus, Tor und Mauerstück liegt an seinem Platz und fällt, wenn
   es in der Rechnung fällt. Die Oberfläche (ui/kampfschirm.js) rechnet alle 0,2 Sekunden einen Schritt
   (stadtgefecht.js stadtSchritt) und meldet ihn mit szeneTakt; dazwischen gleiten die Figuren.
     neueSzene(vorlage, G, optionen)  baut die Szene; vorlage = Spielzustand des Spielers (Jahreszeit, Tageszeit, Dorf)
     szeneStart(S)                    der Kampf beginnt: das Bild folgt von jetzt an den vordersten Angreifern
     szeneTakt(S)                     nach jedem Schritt der Rechnung → [neue Ereignisse { code, x, y, bau, seite }]
     szeneSchritt(S, dt, p)           bewegt alles um dt Sekunden; p = wie weit der nächste Schritt schon ist (0 … 1)
     szeneEnde(S, ausgang)            'sieg' | 'niederlage' | 'rueckzug' oder 'gehalten' | 'gepluendert' | 'haeuser'
     zeichneSzene(c, S, B, H, t)      malt ein Bild (B, H = Leinwand in Gerätepixeln)
     szeneZiehe(S, dx, dy)            verschiebt das Bild (Weltpixel), danach folgt es niemandem mehr
     szeneSpringe(S, gruppe | null)   fährt zu einer Gruppe und bleibt bei ihr; null = wieder zu den Vordersten
     szeneFahre(S, x, y)              fährt zu einem Ort (Kacheln), für „Stadt ansehen“ (ui/stadtansicht.js)
     szeneWeite(S)                    wechselt zwischen nah und der ganzen Stadt → 'nah' | 'ganz'

   Figuren: Ein Trupp sind ein bis drei Figuren (so viele Leute gehen in der Rechnung zusammen), ein Rammbock oder
   Katapult ist eine mit Mannschaft. Verliert der Trupp Kraft, fallen seine Figuren eine nach der anderen. Unter den
   Füßen liegt ein flacher Strich: Rot sind deine Leute, Blau die anderen.

   Die fremde Stadt ist ein eigener kleiner Spielzustand aus den Gebäuden des Spiels, das Dorf eine Kopie. So zeichnen
   Boden, Schatten und Licht wie im Dorf. Boden und Schatten liegen fertig in einem Puffer. */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../kern/zustand.js';
import { festerZufall } from '../kern/zufall.js';
import { mitteVon, naeheZumSitz } from '../welt/stadtkampf.js';
import { PAL } from './palette.js';
import { holeSpriteFuer, spriteArt } from './sprites/register.js';
import { zeichneBoden, naturObjekte } from './boden.js';
import { zeichneSchatten, zeichneLicht } from './licht.js';
import { zeichneFigur, zeichneFigurBau } from './figuren.js';
import { zeichneFeind, zeichneEigenenReiter, zeichneRammbock, zeichneKatapult, halbeBreite } from './kampffiguren.js';
import { lookVon, dachBild, turmBild, kreisBau, zeichneBanner } from './kampfvoelker.js';

const K = KACHEL, N = 52, MITTE = 26;
const NAH_KACHELN = 12, GANZ_KACHELN = 22;             // so viele Kacheln ist das Bild mindestens hoch
const FLUCHT = 92, HUMPELN = 26;                       // Weltpixel je Sekunde
const FIGUREN_JE_TRUPP = 3;
const PLATZ = [[0, 0], [-10, 5], [9, 6]];              // Figuren eines Trupps um seinen Ort (Weltpixel)
const EIGEN = PAL.m, FREMD = '#3e5a80';                // dieselben Farben wie die Balken im Kopf
const DACH_TYPEN = { haus: 1, taverne: 1, forum: 1, lager: 1, schmied: 1, baeckerei: 1, muehle: 1 };
const WERKZEUGE = ['hacke', 'axt', 'spitzhacke', 'hammer'];
const GROSS = { rammbock: 1, katapult: 1, streitwagen: 1, elefant: 1 };

/* ------------------------------------------------------------------ Szene bauen */

/* Die fremde Stadt aus dem Feld der Rechnung. → { z, geb: Map(nr → Gebäude), bauten [{ nr, art, x, y }] } */
function baueStadt(vorlage, F, look) {
  const z = neuerZustand(1);
  z.gebaeude = []; z.einwohner = []; z.wege = {};
  z.forum.stufe = 7;                                   // großes, freies Feld rund um die Stadt
  if (vorlage?.zeit) z.zeit.takt = vorlage.zeit.takt;
  const geb = new Map(), bauten = [], [halle, blick] = look.bauten;
  for (const b of F.bauten) {
    if (b.bild === 'sitz' && halle !== 'forum') { bauten.push({ nr: b.nr, art: halle, x: b.x * K, y: b.y * K }); continue; }
    if (b.bild === 'blickfang') {
      if (blick === 'zypressen') {
        geb.set(b.nr, erzeugeGebaeude(z, 'brunnen', b.x + 1, b.y + 1, 'aktiv'));
        for (const [dx, dy] of [[0, 0], [3, 0], [0, 3], [3, 3]]) erzeugeGebaeude(z, 'zypresse', b.x + dx, b.y + dy, 'aktiv');
      } else bauten.push({ nr: b.nr, art: blick, x: b.x * K, y: b.y * K });
      continue;
    }
    if (GEBAEUDE[b.typ]) geb.set(b.nr, erzeugeGebaeude(z, b.typ, b.x, b.y, 'aktiv'));
  }
  for (let i = 4; i <= 48; i++) { z.wege[i + ',' + MITTE] = 1; z.wege[MITTE + ',' + i] = 1; }
  geaendert(z);
  return { z, geb, bauten };
}

/* Das Dorf des Spielers als Kopie: Gebäude an ihren Plätzen, Straßen, Forum-Stufe, Uhrzeit. Die Szene verändert nichts
   am echten Dorf. Die Fallen zeichnet sie selbst (offen oder zugeschnappt). */
function kopiereDorf(vorlage, F) {
  const z = neuerZustand(1);
  z.gebaeude = (vorlage.gebaeude || []).filter(g => GEBAEUDE[g.typ] && g.typ !== 'fallen').map(g => ({ ...g }));
  z.wege = { ...(vorlage.wege || {}) };
  z.forum = { ...(vorlage.forum || { stufe: 1 }) };
  if (vorlage.rodung) z.rodung = JSON.parse(JSON.stringify(vorlage.rodung));   // gerodetes Land gehört zum Feld
  if (vorlage.zeit) z.zeit = { ...vorlage.zeit };
  if (vorlage.lager) z.lager = { ...vorlage.lager };
  if (vorlage.zufriedenheit) z.zufriedenheit = { ...vorlage.zufriedenheit };
  z.einwohner = [];
  z.naechsteId = Math.max(z.naechsteId, vorlage.naechsteId || 0);
  const nachId = new Map(z.gebaeude.map(g => [g.id, g])), geb = new Map();
  for (const b of F.bauten) if (nachId.has(b.id)) geb.set(b.nr, nachId.get(b.id));
  geaendert(z);
  return { z, geb, bauten: [] };
}

/** Baut die Szene zu einem Gefecht auf dem Raster. optionen.volk = wessen Look (sonst G.lage.volk). */
export function neueSzene(vorlage, G, optionen = {}) {
  const F = G.feld, look = lookVon(optionen.volk || G.lage?.volk), dorf = !!G.ueberfall;
  const S = {
    ...(dorf ? kopiereDorf(vorlage, F) : baueStadt(vorlage, F, look)), G, F, look, eigenesDorf: dorf, zufall: festerZufall((F.trupps.length * 131 + F.bauten.length) | 1),
    phase: 'aufmarsch', ausgang: null, zeit: 0, gelesen: 0, figuren: [], jeTrupp: new Map(), spur: new Map(), truemmer: [], gefallen: new Set(), kaputt: new Set(),
    pfeile: [], steine: [], funken: [], staub: [], qualm: [], feuer: [], marken: [], turmZeit: new Map(), torStoss: new Map(), balken: new Map(), fahne: null,
    kamera: { x: MITTE * K, y: MITTE * K, folgt: null, weite: 'nah' }, puffer: null, frei: null
  };
  S.nrVon = new Map([...S.geb].map(([nr, g]) => [g, nr]));
  if (dorf) {
    S.frei = new Set();                                // am Weg der Angreifer stehen keine Bäume im Bild
    for (const k of [...(F.weg || []), ...(F.start ? [{ x: Math.floor(F.start.x), y: Math.floor(F.start.y) }] : [])])
      for (let dy = -2; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) S.frei.add((k.x + dx) + ',' + (k.y + dy));
  }
  for (const b of F.bauten) if ((b.art === 'mauer' || b.art === 'tor') && b.halt <= 0) reisseEin(S, b, false);
  stelleFiguren(S);
  const p = blickPunkt(S, S.G.gruppen?.haupt?.seite && !dorf ? 'haupt' : null);
  S.kamera.x = p[0]; S.kamera.y = p[1];
  return S;
}

/* Ein Mauerstück oder Tor ist gefallen: Es verschwindet aus der Stadt, Trümmer bleiben liegen. */
function reisseEin(S, b, staub = true) {
  const g = S.geb.get(b.nr);
  if (!g || S.gefallen.has(b.nr)) return;
  S.gefallen.add(b.nr);
  S.z.gebaeude = S.z.gebaeude.filter(x => x !== g);
  geaendert(S.z);
  const z = S.zufall;
  S.truemmer.push({ x: b.x * K, y: b.y * K, stein: b.typ !== 'palisade' && !(b.typ === 'tor' && !nebenan(S, b, 'steinmauer')), tor: b.art === 'tor' });
  if (staub) for (let i = 0; i < 12; i++) S.staub.push({ x: (b.x + z()) * K, y: (b.y + 0.2 + z() * 0.8) * K, t: -z() * 0.15, dauer: 0.7 + z() * 0.5 });
}
function nebenan(S, b, typ) {
  return S.F.bauten.some(m => m.typ === typ && Math.abs(m.x - b.x) + Math.abs(m.y - b.y) === 1);
}

/* Für jeden neuen Trupp der Rechnung die Figuren (auch später: Reserve, Leute aus den Häusern). */
function stelleFiguren(S) {
  for (const u of S.F.trupps) {
    if (S.jeTrupp.has(u.id) || u.kommt > 0) continue;
    const gross = !!GROSS[u.einheit], n = gross ? 1 : Math.max(1, Math.min(FIGUREN_JE_TRUPP, u.leute));
    const eigen = S.eigenesDorf ? u.seite === 'v' : u.seite === 'a', liste = [];
    for (let i = 0; i < n; i++) {
      const f = {
        id: S.figuren.length + 1, u, i, n, eigen, gruppe: u.gruppe, einheit: u.einheit, gross, dx: PLATZ[i][0], dy: PLATZ[i][1],
        aussehen: eigen || !S.look.haut ? Math.floor(S.zufall() * 8) : S.look.haut[Math.floor(S.zufall() * S.look.haut.length)],
        x: u.x * K + PLATZ[i][0], y: u.y * K + PLATZ[i][1], sx: 0, sy: 0, richtung: u.richtung, seitlich: 2, stand: 'lebt', geht: false, takt: S.zufall() * 6,
        hieb: S.zufall() * 0.6, hiebZeit: 0, schuss: S.zufall() * 1.2, fall: 0, hoch: 0, stoss: 0, rammT: 0, arm: 0, geladen: true, breite: halbeBreite(u.einheit),
        werkzeug: WERKZEUGE[Math.floor(S.zufall() * 4)]
      };
      liste.push(f); S.figuren.push(f);
    }
    S.jeTrupp.set(u.id, liste);
    S.spur.set(u.id, [[u.x, u.y]]);
  }
}

export function szeneStart(S) { S.phase = 'kampf'; S.kamera.folgt = 'vorn'; }

/* ------------------------------------------------------------------ Kamera */

/** Gerätepixel je Weltpixel: nah (etwa 12 Kacheln hoch) oder so, dass die ganze Stadt ins Bild passt. */
export function szeneZoom(S, B, H) {
  const nah = Math.max(1, Math.round(H / (NAH_KACHELN * K)));
  if (S.kamera.weite === 'nah') return nah;
  return Math.max(0.5, Math.min(nah > 1 ? nah - 0.5 : 1, Math.floor(H / (GANZ_KACHELN * K) * 2) / 2));
}

export function szeneWeite(S, weite = null) {
  S.kamera.weite = weite || (S.kamera.weite === 'nah' ? 'ganz' : 'nah');
  return S.kamera.weite;
}

const da = u => u.kraft > 0 && !u.kommt && u.stand !== 'weg';

/* Wohin schaut das Bild? Auf die vordersten Angreifer, ein Stück zum Forum hin. */
function blickPunkt(S, gruppe = null) {
  const F = S.F, m = mitteVon(F.sitz), alle = F.trupps.filter(u => u.seite === 'a' && da(u)), ganz = S.kamera.weite === 'ganz';
  if (ganz && !S.eigenesDorf) return [m.x * K, (m.y - 1) * K];       // Übersicht: die ganze Stadt, das Ziel in der Mitte
  let liste = gruppe ? alle.filter(u => u.gruppe === gruppe) : alle;
  if (!liste.length) liste = alle;
  if (!liste.length) return [m.x * K, m.y * K];
  let vorn = liste[0], nah = 1e9;
  for (const u of liste) { const d = Math.hypot(u.x - m.x, u.y - m.y); if (d < nah) { nah = d; vorn = u; } }
  let x = 0, y = 0, n = 0;
  for (const u of liste) if (Math.hypot(u.x - vorn.x, u.y - vorn.y) < 6) { x += u.x; y += u.y; n++; }
  x /= n; y /= n;
  const d = Math.hypot(m.x - x, m.y - y) || 1, schub = ganz ? d / 2 : Math.min(d, S.phase === 'kampf' ? 3 : 2);
  return [(x + (m.x - x) / d * schub) * K, (y + (m.y - y) / d * schub) * K];
}

export function szeneZiehe(S, dx, dy) { S.kamera.x += dx; S.kamera.y += dy; S.kamera.folgt = null; }
export function szeneSpringe(S, gruppe) { S.kamera.folgt = gruppe || 'vorn'; }

/** Fährt zu einem Ort (Kacheln) und bleibt dort. */
export function szeneFahre(S, x, y) { S.kamera.folgt = { x: x * K, y: y * K }; }

function sicht(S, B, H) {
  const s = szeneZoom(S, B, H), hb = B / s / 2, hh = H / s / 2, k = S.kamera;
  const klemme = (v, a, b) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));
  k.x = klemme(k.x, 2 * K + hb, 50 * K - hb); k.y = klemme(k.y, 2 * K + hh, 50 * K - hh);
  return { s, x0: k.x - hb, y0: k.y - hh, x1: k.x + hb, y1: k.y + hh };
}

/** Ist dieser Ort (Kacheln) gerade im Bild? */
export function szeneSichtbar(S, x, y, B, H) {
  const v = sicht(S, B, H);
  return x * K > v.x0 && x * K < v.x1 && y * K > v.y0 && y * K < v.y1;
}

/* ------------------------------------------------------------------ Nach jedem Schritt der Rechnung */

export function szeneTakt(S) {
  const F = S.F, z = S.zufall;
  stelleFiguren(S);
  for (const u of F.trupps) {
    if (u.seite !== 'a' || !da(u)) continue;
    const weg = S.spur.get(u.id), l = weg && weg[weg.length - 1];
    if (l && Math.hypot(u.x - l[0], u.y - l[1]) > 0.35) weg.push([u.x, u.y]);
  }
  const neu = F.ereignisse.slice(S.gelesen);
  S.gelesen = F.ereignisse.length;
  for (const e of neu) {
    const b = e.bau != null ? F.bauten[e.bau] : null;
    if (!b) continue;
    if (b.art === 'mauer' || b.art === 'tor') reisseEin(S, b);
    else if (b.art !== 'falle') {
      S.kaputt.add(b.nr);
      entzuende(S, b);
      for (let i = 0; i < 8; i++) S.staub.push({ x: (b.x + z() * b.b) * K, y: (b.y + b.t * (0.4 + z() * 0.6)) * K, t: -z() * 0.2, dauer: 0.7 });
      if (S.eigenesDorf) for (const u of F.trupps) if (u.seite === 'a' && u.bau === b) for (const f of S.jeTrupp.get(u.id) || []) f.sack = true;
    }
  }
  /* angeschlagene Bauten: ein Balken zeigt, was sie noch aushalten */
  for (const b of F.bauten) if (b.halt > 0 && b.halt < b.halt0 - 0.01 && b.angegriffen >= 0) {
    const alt = S.balken.get(b.nr);
    if (!alt || alt.halt !== b.halt) S.balken.set(b.nr, { halt: b.halt, bis: S.zeit + 2.5 });
  }
  return neu;
}

function entzuende(S, b) {
  if (S.feuer.some(f => f.nr === b.nr)) return;
  S.feuer.push({ nr: b.nr, x: (b.x + b.b / 2) * K, y: (b.y + b.t * 0.45) * K - (b.art === 'turm' ? 40 : 0), t: 0, breit: b.b >= 3, rauch: 0.3 });
}

/* ------------------------------------------------------------------ Bewegung */

const lebt = f => f.stand === 'lebt';
/* Steht südlich gleich eine Mauer? Dann rückt die Figur im Bild nach oben, sonst verdeckt die Mauer sie ganz. */
function hinterMauer(S, x, y) {
  const i = (Math.floor(y) + 1) * N + Math.floor(x), n = S.F.auf[i];
  if (n == null || n < 0) return false;
  const b = S.F.bauten[n];
  return b.halt > 0 && (b.art === 'mauer' || b.art === 'tor');
}

export function szeneSchritt(S, dt, p = 1) {
  S.zeit += dt;
  const z = S.zufall, k = S.kamera;
  if (k.folgt) {
    const q = typeof k.folgt === 'object' ? [k.folgt.x, k.folgt.y] : blickPunkt(S, k.folgt === 'vorn' ? null : k.folgt), w = Math.min(1, dt * 1.8);
    if (Math.hypot(q[0] - k.x, q[1] - k.y) > 14 || k.faehrt) { k.x += (q[0] - k.x) * w; k.y += (q[1] - k.y) * w; k.faehrt = Math.hypot(q[0] - k.x, q[1] - k.y) > 4; }
    if (typeof k.folgt === 'object' && !k.faehrt) k.folgt = null;
  }
  if (S.phase !== 'ende') gefallene(S);
  for (const f of S.figuren) bewege(S, f, dt, p);
  entzerre(S);
  for (const f of S.figuren) if (lebt(f) && S.phase === 'kampf' && da(f.u)) handle(S, f, dt);
  if (S.phase === 'kampf') tuermeSchiessen(S, dt);
  /* Geschosse und Kleines */
  for (const a of S.pfeile) { a.t += dt; if (a.t >= a.dauer && !a.bolzen && a.funke) S.funken.push({ x: a.x1, y: a.y1, t: 0, ab: true }); }
  S.pfeile = S.pfeile.filter(a => a.t < a.dauer);
  for (const st of S.steine) {
    st.t += dt;
    if (st.t >= st.dauer) for (let i = 0; i < 8; i++) S.staub.push({ x: st.x1 + (z() - 0.5) * 22, y: st.y1 + (z() - 0.5) * 12, t: -z() * 0.1, dauer: 0.5 + z() * 0.3 });
  }
  S.steine = S.steine.filter(st => st.t < st.dauer);
  for (const l of ['funken', 'staub', 'qualm']) for (const o of S[l]) o.t += dt;
  S.funken = S.funken.filter(f => f.t < 0.3);
  S.staub = S.staub.filter(o => o.t < o.dauer);
  S.qualm = S.qualm.filter(o => o.t < o.dauer);
  for (const f of S.feuer) {
    f.t += dt; f.rauch -= dt;
    if (f.rauch <= 0) { f.rauch = 0.22 + z() * 0.2; S.qualm.push({ x: f.x + (z() - 0.5) * (f.breit ? 40 : 18), y: f.y - 14, t: 0, dauer: 1.5 + z(), zug: -4 - z() * 8 }); }
  }
  for (const m of S.marken) m.t += dt;
  if (S.fahne) S.fahne.t += dt;
}

/* Wie viele Figuren eines Trupps stehen noch? Die übrigen fallen, die letzte erst mit dem ganzen Trupp. */
function gefallene(S) {
  for (const [, liste] of S.jeTrupp) {
    const u = liste[0].u, soll = u.kraft <= 0 ? 0 : Math.max(1, Math.ceil(liste.length * Math.min(1, u.kraft / u.kraft0) - 0.001));
    let n = 0;
    for (const f of liste) if (lebt(f)) n++;
    for (let i = liste.length - 1; i >= 0 && n > soll; i--) if (lebt(liste[i])) { liste[i].stand = 'faellt'; liste[i].fall = 0.5; n--; }
  }
}

function bewege(S, f, dt, p) {
  const u = f.u;
  if (f.hiebZeit > 0) f.hiebZeit -= dt;
  if (f.stand === 'faellt') {
    f.fall -= dt;
    if (f.fall <= 0) { f.stand = 'weg'; f.tot = true; f.marke = { x: f.x, y: f.y, t: 0, eigen: f.eigen, art: f.einheit }; S.marken.push(f.marke); }
    return;
  }
  if (f.stand === 'weg') return;
  if (f.stand === 'flieht' || f.stand === 'humpelt') { fliehe(S, f, dt); return; }
  if (f.stand === 'insHaus') {
    const dx = f.zx - f.x, dy = f.zy - f.y, d = Math.hypot(dx, dy), w = FLUCHT * 0.8 * dt;
    f.geht = true; f.richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
    if (d <= w || (f.fall -= dt) <= 0) f.stand = 'weg'; else { f.x += dx / d * w; f.y += dy / d * w; }
    return;
  }
  const x = u.vx + (u.x - u.vx) * p, y = u.vy + (u.y - u.vy) * p;
  f.hoch += ((hinterMauer(S, x, y) ? 20 : 0) - f.hoch) * Math.min(1, dt * 6);
  const zx = x * K + f.dx + f.sx, zy = y * K + f.dy + f.sy + 6, w = Math.min(1, dt * 9), ax = f.x, ay = f.y;
  f.x += (zx - f.x) * w; f.y += (zy - f.y) * w;
  f.geht = S.phase !== 'ende' && (u.stand === 'geht' || Math.hypot(f.x - ax, f.y - ay) > 22 * dt);
  if (S.phase !== 'ende') f.richtung = u.richtung;
}

/* Figuren drücken sich im Bild ein wenig auseinander (höchstens eine halbe Kachel um ihren Ort). */
function entzerre(S) {
  const l = S.figuren.filter(lebt);
  for (const f of l) { f.sx *= 0.92; f.sy *= 0.92; }
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j], dx = b.x - a.x, dy = b.y - a.y, weit = Math.min(26, a.breite + b.breite);
    if (Math.abs(dx) >= weit || Math.abs(dy) >= 9) continue;
    const rx = (dx || (a.id < b.id ? 0.5 : -0.5)), schub = (weit - Math.abs(dx)) * 0.06, hub = (9 - Math.abs(dy)) * 0.06;
    a.sx -= Math.sign(rx) * schub; b.sx += Math.sign(rx) * schub;
    a.sy -= (dy >= 0 ? 1 : -1) * hub; b.sy += (dy >= 0 ? 1 : -1) * hub;
  }
  for (const f of l) { f.sx = Math.max(-15, Math.min(15, f.sx)); f.sy = Math.max(-11, Math.min(11, f.sy)); }
}

const figurVon = (S, id) => { const l = S.jeTrupp.get(id); return l && (l.find(lebt) || l[0]); };
const zuPunkt = b => { const m = mitteVon(b); return { x: m.x * K, y: (b.y + b.t * 0.6) * K }; };

function pfeil(S, x0, y0, x1, y1, mehr = {}) {
  const d = Math.hypot(x1 - x0, y1 - y0), z = S.zufall;
  S.pfeile.push({ x0, y0, x1: x1 + (z() - 0.5) * 6, y1: y1 - 5 - z() * 6, t: 0, dauer: 0.28 + d / 320, hoch: Math.min(30, 5 + d * 0.15), ...mehr });
}

/* Was der Trupp in der Rechnung gerade tut, sieht man an seinen Figuren. */
function handle(S, f, dt) {
  const u = f.u, z = S.zufall, st = u.stand;
  if (f.einheit === 'rammbock') {
    if (st !== 'bricht') { f.stoss = 0; f.rammT = 0; return; }
    const vor = f.rammT;
    f.rammT = (vor + dt) % 1.2;
    const q = f.rammT;
    f.stoss = q < 0.25 ? 5 * q / 0.25 : q < 0.33 ? 5 : Math.max(0, 5 * (1 - (q - 0.33) / 0.6));
    if (vor < 0.25 && q >= 0.25) trifftBau(S, f, u);
    return;
  }
  if (f.einheit === 'katapult') {
    if (f.schnellt != null) {
      f.schnellt += dt; f.arm = Math.min(1, f.schnellt / 0.18);
      if (f.arm >= 1 && f.geladen) {
        f.geladen = false;
        const b = u.bau || S.F.sitz, q = zuPunkt(b), d = Math.hypot(q.x - f.x, q.y - f.y);
        S.steine.push({ x0: f.x, y0: f.y - 20, x1: q.x, y1: q.y - (b.art === 'turm' ? 34 : 8), t: 0, dauer: 0.7 + d / 380, hoch: 40 + d * 0.18 });
      }
      if (f.schnellt > 0.5) f.schnellt = null;
    } else if (!f.geladen) { f.arm = Math.max(0, f.arm - dt / 1.2); if (f.arm <= 0) f.geladen = true; }
    else if (st === 'wirft') { f.schuss -= dt; if (f.schuss <= 0) { f.schuss = 1.6; f.schnellt = 0; } }
    return;
  }
  if (st === 'kaempft' || st === 'bricht' || st === 'pluendert') {
    f.hieb -= dt;
    if (f.hieb > 0) return;
    f.hieb = 0.55 + z() * 0.5; f.hiebZeit = 0.13;
    if (st === 'kaempft') {
      const g = u.ziel && figurVon(S, u.ziel.id);
      if (g && z() < 0.6) S.funken.push({ x: (f.x + g.x) / 2, y: (f.y + g.y) / 2 - 9, t: 0 });
    } else trifftBau(S, f, u);
  } else if (st === 'schiesst' || st === 'wirft') {
    f.schuss -= dt;
    if (f.schuss > 0) return;
    f.schuss = (st === 'schiesst' ? 1.1 : 1.5) + z() * 0.7; f.hiebZeit = 0.13;
    const g = u.ziel && figurVon(S, u.ziel.id);
    if (g) pfeil(S, f.x, f.y - f.hoch - 12, g.x, g.y - g.hoch, { funke: z() < 0.3 });
  }
}

/* Ein Schlag gegen Tor, Mauer oder Haus: Funke und Staub an der Stelle, die den Schlagenden am nächsten ist. */
function trifftBau(S, f, u) {
  const b = u.bau || nahBau(S, u);
  if (!b) return;
  const x = Math.max(b.x * K + 4, Math.min((b.x + b.b) * K - 4, f.x)), y = Math.max(b.y * K + 8, Math.min((b.y + b.t) * K - 2, f.y - 6));
  S.funken.push({ x, y: y - 6, t: 0 });
  if (S.zufall() < 0.6) S.staub.push({ x, y, t: 0, dauer: 0.45 });
  if (b.art === 'tor') S.torStoss.set(b.nr, S.zeit);
}
function nahBau(S, u) {
  let best = null, wert = 2.2;
  for (const b of S.F.bauten) {
    if (b.halt <= 0 || b.art === 'graben' || b.art === 'falle' || b.angegriffen === 0) continue;
    const m = mitteVon(b), d = Math.max(Math.abs(m.x - u.x) - b.b / 2, Math.abs(m.y - u.y) - b.t / 2);
    if (d < wert) { wert = d; best = b; }
  }
  return best;
}

function tuermeSchiessen(S, dt) {
  for (const b of S.F.tuerme) {
    if (b.halt <= 0 || b.feuer == null) continue;
    const rest = (S.turmZeit.get(b.nr) ?? S.zufall() * 0.6) - dt, g = figurVon(S, b.feuer);
    if (rest > 0 || !g) { S.turmZeit.set(b.nr, rest); continue; }
    S.turmZeit.set(b.nr, 0.8 + S.zufall() * 0.5);
    const bal = b.typ === 'balliste';
    pfeil(S, (b.x + b.b / 2) * K, b.y * K - (bal ? 4 : 46), g.x, g.y - g.hoch, bal ? { bolzen: true, hoch: 6 } : { funke: S.zufall() < 0.3 });
  }
}

/* ------------------------------------------------------------------ Das Ende */

/** Nach der Entscheidung. Wer flieht, läuft den Weg zurück, den er gekommen ist. */
export function szeneEnde(S, ausgang) {
  S.ausgang = ausgang;
  S.phase = 'ende';
  const aGewinnt = ausgang === 'sieg';
  for (const f of S.figuren) {
    if (!lebt(f)) continue;
    f.geht = false;
    if (f.u.seite === 'a') {
      if (aGewinnt) { f.stand = 'jubelt'; continue; }
      f.stand = 'flieht'; f.spur = (S.spur.get(f.u.id) || []).slice(); f.warte = S.zufall() * 0.5;
    } else if (ausgang === 'gehalten' || ausgang === 'niederlage' || ausgang === 'rueckzug') f.stand = 'jubelt';
    else f.stand = 'ergibt';
  }
  if (aGewinnt) { const s = S.F.sitz; S.fahne = { x: (s.x + s.b / 2) * K, y: (s.y + s.t) * K - 4, t: 0 }; entzuende(S, s); }
}

/** „In die Häuser“: Die Verteidiger laufen ins nächste Haus, die Angreifer plündern weiter. */
export function szeneInDieHaeuser(S) {
  const haeuser = S.F.bauten.filter(b => b.halt > 0 && (b.art === 'haus' || b.art === 'sitz') && !b.begehbar);
  for (const f of S.figuren) {
    if (!lebt(f) || f.u.seite !== 'v') continue;
    let best = S.F.sitz, wert = 1e9;
    for (const b of haeuser) { const d = Math.hypot((b.x + b.b / 2) * K - f.x, (b.y + b.t) * K - f.y); if (d < wert) { wert = d; best = b; } }
    f.stand = 'insHaus'; f.zx = (best.x + best.b / 2) * K; f.zy = (best.y + best.t) * K - 2; f.fall = 3;
  }
}

function fliehe(S, f, dt) {
  if (f.warte > 0) { f.warte -= dt; f.geht = false; return; }
  let ziel = f.spur[f.spur.length - 1];
  while (ziel && Math.hypot(ziel[0] * K + f.dx - f.x, ziel[1] * K + f.dy + 6 - f.y) < 12) { f.spur.pop(); ziel = f.spur[f.spur.length - 1]; }
  let dx, dy;
  if (ziel) { dx = ziel[0] * K + f.dx - f.x; dy = ziel[1] * K + f.dy + 6 - f.y; }
  else { dx = f.x - MITTE * K; dy = f.y - MITTE * K; if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
  const d = Math.hypot(dx, dy) || 1, w = (f.stand === 'humpelt' ? HUMPELN : FLUCHT * (f.gross ? 0.7 : 1)) * dt;
  f.x += dx / d * w; f.y += dy / d * w; f.hoch *= 0.9; f.geht = true;
  f.richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
  if (f.x < -K || f.y < -K || f.x > (N + 1) * K || f.y > (N + 1) * K) f.stand = 'weg';
}

/** Nach dem Ende (W13): Nicht jede Figur, die umgefallen ist, ist tot – die Rechnung lässt nur einen Teil sterben, der
    Rest kommt verwundet heim. Je Gruppe bleiben so viele liegen, wie tot sind (tot = { gruppe: Anteil 0 … 1 } der
    Figuren, 'alle' gilt für jede Gruppe); die übrigen stehen wieder auf. seite: 'a' | 'v'. → Zahl der Aufgestandenen */
export function szeneVerwundete(S, seite, tot) {
  const je = {};
  let n = 0;
  for (const f of S.figuren) if (f.u.seite === seite && f.einheit !== 'buerger') {
    const l = je[f.gruppe || 'alle'] ||= { alle: 0, liegen: [] };
    l.alle++;
    if (f.stand === 'faellt') { f.stand = 'weg'; f.tot = true; f.marke = { x: f.x, y: f.y, t: 0, eigen: f.eigen, art: f.einheit }; S.marken.push(f.marke); }
    if (f.tot) l.liegen.push(f);
  }
  for (const g in je) {
    const bleiben = Math.round(je[g].alle * Math.max(0, Math.min(1, tot[g] ?? tot.alle ?? 0)));
    for (const f of je[g].liegen.slice(bleiben)) {
      S.marken = S.marken.filter(m => m !== f.marke);
      f.tot = false; f.richtung = 0; n++;
      if (seite === 'a' && S.ausgang !== 'sieg') { f.stand = 'humpelt'; f.spur = (S.spur.get(f.u.id) || []).slice(); f.warte = 0.6; }
      else f.stand = 'verwundet';
    }
  }
  return n;
}

/** Zahlen für Tests und Prüfläufe. */
export function szeneStand(S) {
  const zahl = f => S.figuren.filter(f).length, steht = f => f.stand !== 'weg' && f.stand !== 'faellt';
  const gruppen = {};
  for (const f of S.figuren) {
    if (!f.gruppe) continue;
    const g = gruppen[f.gruppe] ||= { seite: S.G.gruppen?.[f.gruppe]?.seite, formation: S.G.gruppen?.[f.gruppe]?.formation, figuren: 0, stehen: 0 };
    g.figuren++; if (steht(f)) g.stehen++;
  }
  const naehe = naeheZumSitz(S.F);
  return {
    phase: S.phase, ausgang: S.ausgang, eigene: zahl(f => f.eigen && steht(f)), gegner: zahl(f => !f.eigen && steht(f)), gruppen,
    verwundet: zahl(f => f.stand === 'verwundet' || f.stand === 'humpelt'), liegen: S.marken.length, pfeile: S.pfeile.length, steine: S.steine.length,
    bolzen: S.pfeile.filter(a => a.bolzen).length, feuer: S.feuer.length, truemmer: S.truemmer.length, saecke: zahl(f => f.sack && steht(f)),
    miliz: zahl(f => f.einheit === 'buerger' && steht(f)), imHaus: zahl(f => f.stand === 'weg' && !f.tot && f.u.seite === 'v'),
    tuerme: S.F.tuerme.filter(b => b.halt > 0).length, ballisten: S.F.tuerme.filter(b => b.typ === 'balliste').length,
    fallen: S.F.fallen.length, fallenZu: S.F.fallen.filter(b => b.halt <= 0).length, naehe: naehe == null ? null : Math.round(naehe * 10) / 10,
    kamera: { x: Math.round(S.kamera.x), y: Math.round(S.kamera.y), weite: S.kamera.weite, folgt: S.kamera.folgt }, volk: S.look.id, kreis: S.look.kreis,
    eigenesDorf: S.eigenesDorf, eingang: S.G.eingang || null
  };
}

/* ------------------------------------------------------------------ Zeichnen */

const gemeldet = new Set();
function sicher(fn, name) {
  try { fn(); } catch (fehler) { if (!gemeldet.has(name)) { gemeldet.add(name); console.error('Kampfszene, ' + name + ':', fehler); } }
}

function fest(c, s, ox, oy) {
  c.setTransform(s, 0, 0, s, ox, oy);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.imageSmoothingEnabled = false; c.filter = 'none';
}

const PX0 = 2 * K, PX1 = 50 * K;

/* Geschlossene Torflügel (das Dorf-Bild zeigt das Tor offen). Ein Stoß des Rammbocks lässt sie kurz nachgeben. */
function zeichneTorZu(c, S, quer, nr, x, y) {
  const wackel = S.zeit - (S.torStoss.get(nr) ?? -9) < 0.14 ? 1 : 0, stein = nebenan(S, S.F.bauten[nr], 'steinmauer');
  if (quer) x += wackel; else y += wackel;
  const f = (fx, fy, b, h, farbe) => { c.fillStyle = PAL[farbe]; c.fillRect(x + fx, y + fy, b, h); };
  if (quer) {
    /* senkrechte Mauer: man sieht die Flügel von der Seite, hoch und schmal */
    const oben = stein ? -26 : -30;
    f(9, oben, 14, 32 - oben, 'k');
    f(10, oben + 1, 12, 30 - oben, 'b');
    for (let yy = oben + 4; yy < 31; yy += 5) f(10, yy, 12, 1, 'B');
    f(20, oben + 1, 2, 30 - oben, 'e');
    for (const yy of [oben + 8, 22]) { f(10, yy, 12, 2, 'E'); f(10, yy, 12, 1, 'I'); }
    return;
  }
  const [x0, x1, y0] = stein ? [9, 23, 11] : [8, 24, 8];
  f(x0, y0, x1 - x0, 32 - y0, 'k');
  if (stein) { f(10, 9, 12, 2, 'k'); f(12, 8, 8, 1, 'k'); f(11, 10, 10, 1, 'b'); f(13, 9, 6, 1, 'b'); }
  f(x0 + 1, y0 + 1, x1 - x0 - 2, 31 - y0, 'b');
  for (let xx = x0 + 3; xx < x1 - 1; xx += 3) f(xx, y0 + 1, 1, 31 - y0, 'B');
  f(x1 - 2, y0 + 1, 1, 31 - y0, 'e');
  f(15, y0 + 1, 2, 31 - y0, 'k');
  for (const yy of [y0 + 4, 26]) { f(x0 + 1, yy, x1 - x0 - 2, 2, 'E'); f(x0 + 1, yy, x1 - x0 - 2, 1, 'I'); }
}

function hochVon(S, geb) {
  const def = GEBAEUDE[geb.typ];
  return { geb, def, nr: S.nrVon.get(geb), sprite: holeSpriteFuer(geb, S.z), x: geb.x * K, y: geb.y * K, fuss: geb.y * K + def.t * K };
}

/* Boden, Schatten der Gebäude und der eigenen Bauten in einen Puffer (neu nur, wenn sich die Siedlung ändert). */
function backePuffer(S) {
  const l = S.puffer?.leinwand || document.createElement('canvas');
  l.width = l.height = PX1 - PX0;
  const c = l.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.setTransform(1, 0, 0, 1, -PX0, -PX0);
  const si = { x0: PX0, y0: PX0, x1: PX1, y1: PX1 };
  sicher(() => zeichneBoden(c, S.z, si, 0), 'Boden');
  sicher(() => zeichneSchatten(c, S.z, si, 0, S.z.gebaeude.map(g => hochVon(S, g))), 'Schatten');
  c.setTransform(1, 0, 0, 1, -PX0, -PX0);
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.3;
  for (const b of S.bauten) { const bild = kreisBau(b.art, S.look); if (bild) c.drawImage(bild.schatten, b.x - bild.ox, b.y - bild.oy); }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  S.puffer = { leinwand: l, rev: S.z.rev };
}

const figurProbe = { rolle: 'soldat', einheit: 'wache', aussehen: 0, richtung: 0, aktion: 'steht', id: 0 };
function eigeneFigur(c, zs, einheit, aussehen, richtung, aktion, id, x, y, t) {
  figurProbe.einheit = einheit; figurProbe.aussehen = aussehen; figurProbe.richtung = richtung; figurProbe.aktion = aktion; figurProbe.id = id;
  zeichneFigur(c, figurProbe, x, y, t, zs);
}

/* Mannschaft von Rammbock und Katapult: Plätze um das Gerät (Weltpixel), je Blickrichtung. */
const MANNSCHAFT = {
  rammbock: { seite: [[-9, -5], [4, -5], [-9, 6], [4, 6]], vorn: [[-15, -5], [15, -5], [-15, 4], [15, 4]] },
  katapult: { seite: [[-17, 3], [-9, 7], [11, 5]], vorn: [[-15, 3], [15, 3], [0, 9]] }
};

/* Steht die Figur hinter einem hohen Bau? (so hoch ragen die Bilder über ihren Platz hinaus) */
function verdeckt(F, f) {
  for (const b of F.bauten) {
    const ragt = b.art === 'turm' ? 66 : b.art === 'sitz' ? 34 : b.art === 'haus' && b.typ !== 'weizenfeld' ? 16 : 0;
    if (ragt && f.x > b.x * K && f.x < (b.x + b.b) * K && f.y - 8 > b.y * K - ragt && f.y < (b.y + b.t) * K - 4) return true;
  }
  return false;
}

export function zeichneSzene(c, S, B, H, t) {
  const v = sicht(S, B, H), s = v.s, F = S.F, zs = S.z, look = S.look;
  const ox = Math.round(B / 2 - S.kamera.x * s), oy = Math.round(H / 2 - S.kamera.y * s);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.fillStyle = PAL.J;
  c.fillRect(0, 0, B, H);
  fest(c, s, ox, oy);
  const si = { x0: -ox / s, y0: -oy / s, x1: (B - ox) / s, y1: (H - oy) / s };

  if (!S.puffer || S.puffer.rev !== zs.rev) backePuffer(S);
  fest(c, s, ox, oy);
  {
    const x0 = Math.max(PX0, Math.floor(si.x0)), y0 = Math.max(PX0, Math.floor(si.y0));
    const x1 = Math.min(PX1, Math.ceil(si.x1)), y1 = Math.min(PX1, Math.ceil(si.y1));
    if (x1 > x0 && y1 > y0) c.drawImage(S.puffer.leinwand, x0 - PX0, y0 - PX0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    if (si.x0 < PX0 || si.y0 < PX0 || si.x1 > PX1 || si.y1 > PX1) sicher(() => zeichneRand(c, zs, si, t), 'Rand');
  }

  const hoch = [];
  for (const geb of zs.gebaeude) {
    const def = GEBAEUDE[geb.typ], x = geb.x * K, y = geb.y * K;
    if (x - 48 > si.x1 || x + def.b * K + 48 < si.x0 || y - 170 > si.y1 || y + def.t * K + 48 < si.y0) continue;
    hoch.push(hochVon(S, geb));
  }

  /* am Boden: Trümmer, Fallen, Gefallene (ein Schild bleibt liegen) */
  for (const m of S.truemmer) zeichneTruemmer(c, m);
  if (S.eigenesDorf) for (const b of F.fallen) (b.halt > 0 ? zeichneFalleOffen : zeichneFalleZu)(c, (b.x + 0.5) * K, (b.y + 0.5) * K);
  for (const m of S.marken) {
    if (m.art === 'rammbock') { zeichneRammbock(c, 'seite', true, 0, true, m.x, m.y); continue; }
    if (m.art === 'katapult') { zeichneKatapult(c, m.x, m.y, 'seite', true, 0, false, true); continue; }
    const x = Math.round(m.x) - 3, y = Math.round(m.y) - 2;
    c.fillStyle = PAL.k; c.fillRect(x, y, 6, 3);
    c.fillStyle = m.eigen ? PAL.b : PAL[look.kleid[2]]; c.fillRect(x + 1, y, 4, 2);
    c.fillStyle = m.eigen ? PAL.a : PAL[look.kleid[0]]; c.fillRect(x + 2, y, 2, 1);
  }

  const liste = [];
  for (const o of hoch) liste.push({ y: o.geb.typ === 'graben' ? -1 : o.fuss, o });
  for (const b of S.bauten) {
    if (b.x - 80 > si.x1 || b.x + 200 < si.x0 || b.y - 130 > si.y1 || b.y + 140 < si.y0) continue;
    liste.push({ y: b.y + 4 * K - 2, b });
  }
  for (const f of S.figuren) {
    if (f.stand === 'weg' || f.x < si.x0 - 40 || f.x > si.x1 + 40 || f.y < si.y0 - 10 || f.y > si.y1 + 50) continue;
    zeichneStrich(c, f, s);
    liste.push({ y: f.y + (f.hoch > 4 ? -6 : 0), f });
  }
  if (!S.eigenesDorf) {
    /* Banner des Volks am Sitz des Anführers: So erkennt man das Ziel von weitem */
    const z = F.sitz;
    if (!S.fahne) for (const x of [z.x - 0.35, z.x + z.b + 0.35]) liste.push({ y: (z.y + z.t) * K + 1, fahne: [x * K, (z.y + z.t) * K, 44] });
  }
  sicher(() => {
    for (const n of naturObjekte(zs, si)) if (!S.frei || !S.frei.has(Math.floor(n.x / K) + ',' + Math.floor(n.y / K))) liste.push(n);
  }, 'Natur');
  liste.sort((a, b) => a.y - b.y);
  for (const n of liste) {
    if (n.o) zeichneBau(c, S, n.o, t);
    else if (n.b) {
      const bild = kreisBau(n.b.art, look);
      if (bild) c.drawImage(bild.bild, n.b.x - bild.ox, n.b.y - bild.oy);
      if (n.b.art === 'feueraltar') zeichneFlamme(c, n.b.x + 64, n.b.y + 54, t);
    } else if (n.fahne) sicher(() => zeichneBanner(c, n.fahne[0], n.fahne[1], look, t, n.fahne[2]), 'Banner');
    else if (n.f) sicher(() => zeichneEinheit(c, S, n.f, t, s), 'Figur');
    else if (n.zeichne) sicher(() => n.zeichne(c, t), 'Objekt');
  }
  /* Wer hinter einem Dach steht, scheint durch: Man soll immer sehen, wer wo kämpft */
  for (const n of liste) if (n.f && verdeckt(F, n.f)) {
    fest(c, s, ox, oy); c.globalAlpha = 0.85;
    sicher(() => { zeichneStrich(c, n.f, s); zeichneEinheit(c, S, n.f, t, s); }, 'Verdeckt');
    c.globalAlpha = 1;
  }
  fest(c, s, ox, oy);
  for (const f of S.feuer) {
    const gross = Math.min(1, f.t / 1.2), x = Math.round(f.x), y = Math.round(f.y);
    zeichneFlamme(c, x - 8, y, t * 1.1 + f.nr);
    if (gross > 0.5) zeichneFlamme(c, x + 9, y + 5, t * 0.9 + f.nr * 0.37);
    if (gross >= 1 && f.breit) { zeichneFlamme(c, x + 1, y - 6, t + 0.5 + f.nr); zeichneFlamme(c, x - 26, y + 8, t * 0.8 + f.nr); zeichneFlamme(c, x + 27, y + 3, t * 1.2 + f.nr); }
  }

  /* Siegesfahne auf dem Sitz des Anführers */
  if (S.fahne) {
    const f = S.fahne, hoehe = Math.min(34, Math.round(f.t * 40)), x = Math.round(f.x), y = Math.round(f.y);
    c.fillStyle = PAL.k; c.fillRect(x - 1, y - hoehe - 1, 3, hoehe + 1);
    c.fillStyle = PAL.B; c.fillRect(x, y - hoehe, 1, hoehe);
    if (hoehe >= 34) {
      const weh = Math.floor(t * 4) % 2;
      c.fillStyle = PAL.k; c.fillRect(x + 1, y - 36, 18, 13);
      c.fillStyle = PAL.m; c.fillRect(x + 1, y - 35, 17, 11);
      c.fillStyle = PAL.M; c.fillRect(x + 1, y - 26, 17, 2); c.fillRect(x + 11 + weh, y - 35, 1, 11);
      c.fillStyle = PAL.a; c.fillRect(x + 5, y - 32, 4, 4);
    }
  }

  for (const a of S.pfeile) {
    const p = Math.max(0, Math.min(1, a.t / a.dauer));
    const x = a.x0 + (a.x1 - a.x0) * p, y = a.y0 + (a.y1 - a.y0) * p - Math.sin(Math.PI * p) * a.hoch;
    let dx = a.x1 - a.x0, dy = (a.y1 - a.y0) - Math.cos(Math.PI * p) * Math.PI * a.hoch;
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    if (a.bolzen) {                                    // Bolzen der Balliste: lang und dick
      for (let i = 0; i < 13; i++) {
        c.fillStyle = i < 2 ? PAL.W : i >= 10 ? PAL.q : PAL.k;
        c.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 2, 2);
      }
      continue;
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i === 0 ? PAL.W : i >= 6 ? PAL.q : PAL.N;
      c.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
    }
  }
  /* Steine vom Katapult: fliegen im Bogen, der Schatten wandert am Boden mit */
  for (const st of S.steine) {
    const p = Math.max(0, Math.min(1, st.t / st.dauer));
    const bx = st.x0 + (st.x1 - st.x0) * p, by = st.y0 + (st.y1 - st.y0) * p;
    const y = by - Math.sin(Math.PI * p) * st.hoch;
    c.fillStyle = 'rgba(40,24,48,0.3)'; c.fillRect(Math.round(bx) - 2, Math.round(by) + 2, 5, 2);
    c.fillStyle = PAL.k; c.fillRect(Math.round(bx) - 3, Math.round(y) - 3, 6, 6);
    c.fillStyle = PAL.S; c.fillRect(Math.round(bx) - 2, Math.round(y) - 2, 4, 4);
    c.fillStyle = PAL.s; c.fillRect(Math.round(bx), Math.round(y) - 2, 2, 1);
  }
  /* Funken: Hieb (kleines Kreuz) oder abgeprallter Pfeil (fliegt nach oben weg) */
  for (const f of S.funken) {
    const x = Math.round(f.x), y = Math.round(f.y);
    if (f.ab) {
      const p = f.t / 0.3;
      c.fillStyle = PAL.B; c.fillRect(x - Math.round(p * 7), y - Math.round(p * 10), 1, 3);
      c.fillStyle = PAL.W; if (p < 0.4) c.fillRect(x, y, 2, 1);
    } else {
      c.fillStyle = PAL.W; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3);
    }
  }
  for (const o of S.staub) {
    if (o.t < 0) continue;
    const p = o.t / o.dauer, g = 2 + Math.round(p * 4);
    c.globalAlpha = 0.7 * (1 - p);
    c.fillStyle = PAL.P; c.fillRect(Math.round(o.x - g / 2), Math.round(o.y - p * 8 - g / 2), g, g);
  }
  for (const o of S.qualm) {
    const p = o.t / o.dauer, g = 4 + Math.round(p * 7);
    c.globalAlpha = 0.5 * (1 - p);
    c.fillStyle = p < 0.35 ? PAL.z : PAL.S;
    c.fillRect(Math.round(o.x + Math.sin(o.t * 1.7 + o.zug) * 3 + p * o.zug - g / 2), Math.round(o.y - o.t * 15 - g / 2), g, g);
  }
  c.globalAlpha = 1;

  sicher(() => zeichneLicht(c, zs, si, t, hoch), 'Licht');
  fest(c, s, ox, oy);
  /* Was ein angegriffener Bau noch aushält (über dem Licht, damit man es auch nachts sieht) */
  if (S.phase === 'kampf') for (const [nr, b] of S.balken) {
    const bau = F.bauten[nr], sitz = bau.art === 'sitz';
    if (bau.halt <= 0 || (!sitz && b.bis < S.zeit)) continue;
    zeichneBalken(c, Math.round((bau.x + bau.b / 2) * K), bau.y * K - (bau.art === 'turm' ? 70 : sitz ? 34 : bau.art === 'haus' ? 22 : 16), sitz ? 60 : bau.b > 1 ? 36 : 22, bau.halt / bau.halt0, s);
  }
}

function zeichneRand(c, zs, si, t) { zeichneBoden(c, zs, { x0: si.x0, y0: si.y0, x1: si.x1, y1: si.y1 }, t); }

function zeichneBalken(c, x, y, b, anteil, s) {
  const h = s < 1.5 ? 5 : 4;
  x -= Math.round(b / 2);
  c.fillStyle = PAL.k; c.fillRect(x - 1, y - 1, b + 2, h + 2);
  c.fillStyle = PAL.x; c.fillRect(x, y, b, h);
  c.fillStyle = anteil < 0.35 ? PAL.r : PAL.a; c.fillRect(x, y, Math.max(1, Math.round(b * anteil)), h);
}

function zeichneBau(c, S, o, t) {
  const g = o.geb, look = S.look;
  const bild = S.eigenesDorf ? o.sprite.bild : DACH_TYPEN[g.typ] ? dachBild(o.sprite.bild, look) : g.typ === 'wachturm' || g.typ === 'tor' ? turmBild(o.sprite.bild, look) : o.sprite.bild;
  if (g.typ === 'tor') {
    const quer = torQuer(S, g);
    if (quer) {                                        // senkrechtes Tor: den offen aufgeschwungenen Flügel des Dorf-Bilds weglassen
      c.save(); c.beginPath(); c.rect(o.x + 6, o.y - 200, 300, 400); c.clip();
      c.drawImage(bild, o.x - o.sprite.ox, o.y - o.sprite.oy);
      c.restore();
    } else c.drawImage(bild, o.x - o.sprite.ox, o.y - o.sprite.oy);
    zeichneTorZu(c, S, quer, o.nr, o.x, o.y);
    return;
  }
  c.drawImage(bild, o.x - o.sprite.ox, o.y - o.sprite.oy);
  const art = spriteArt(g.typ);
  if (art?.animation && g.typ !== 'wachturm') { c.save(); c.translate(o.x, o.y); sicher(() => art.animation(c, g, t, S.z), 'Animation ' + g.typ); c.restore(); }
  if (g.typ === 'wachturm' && S.kaputt.has(o.nr)) zeichneTurmSchaden(c, o.x, o.y);
}

/* Steht das Tor in einer senkrechten Mauer (links oder rechts vom Dorf)? */
function torQuer(S, g) {
  const da = (x, y) => { const n = S.F.auf[y * N + x]; return n >= 0 && /mauer|tor|turm/.test(S.F.bauten[n].art); };
  return (da(g.x, g.y - 1) || da(g.x, g.y + 1)) && !(da(g.x - 1, g.y) && da(g.x + 1, g.y));
}

/* Trümmer einer Mauer oder eines Tors: Man sieht die Bresche. */
function zeichneTruemmer(c, m) {
  const f = (x, y, b, h, farbe) => { c.fillStyle = PAL[farbe]; c.fillRect(m.x + x, m.y + y, b, h); };
  if (m.stein) {
    for (const [x, y, b, h] of [[2, 20, 9, 6], [12, 24, 8, 5], [21, 18, 8, 6], [8, 12, 7, 5], [18, 9, 8, 5], [4, 4, 6, 4], [24, 27, 6, 4]]) {
      f(x, y, b, h, 'k'); f(x + 1, y, b - 2, h - 2, 'S'); f(x + 1, y, b - 3, 1, 's');
    }
  } else {
    for (const [x, y, b, h] of [[2, 22, 13, 3], [15, 26, 14, 3], [6, 14, 15, 3], [19, 17, 3, 9], [4, 7, 3, 7], [22, 8, 8, 3]]) {
      f(x, y, b, h, 'k'); if (b > h) { f(x + 1, y, b - 2, h - 1, 'b'); f(x + 1, y + h - 2, b - 2, 1, 'B'); } else f(x + 1, y + 1, b - 2, h - 2, 'b');
    }
  }
}

/* Der flache Strich unter den Füßen: deine Leute rot, die anderen blau. In der Übersicht ist er dicker. */
function zeichneStrich(c, f, s) {
  const weit = s < 1.5, b = f.gross ? 28 : weit ? 16 : 12, h = weit ? 4 : 2, x = Math.round(f.x - b / 2), y = Math.round(f.y - f.hoch);
  c.fillStyle = PAL.k; c.fillRect(x - 1, y - 1, b + 2, h + 2);
  c.fillStyle = f.eigen ? EIGEN : FREMD; c.fillRect(x, y, b, h);
}

const STOSS = [[0, 2], [-3, 0], [3, 0], [0, -2]];
function zeichneEinheit(c, S, f, t, s) {
  if (f.stand === 'faellt' && Math.floor(f.fall * 16) % 2) return;
  const r = f.stand === 'jubelt' ? 0 : f.richtung;
  let x = f.x, y = f.y - f.hoch;
  if (f.hiebZeit > 0) { x += STOSS[r][0]; y += STOSS[r][1]; }
  if (f.stand === 'jubelt' && Math.sin(t * 9 + f.takt) > 0.35) y -= 2;
  x = Math.round(x * s) / s; y = Math.round(y * s) / s;
  if (r === 1 || r === 2) f.seitlich = r;
  const geht = f.geht && f.stand !== 'jubelt', tt = t + f.takt;
  if (!f.eigen) {
    zeichneFeind(c, f.einheit, S.look, f.aussehen, r, geht, t, f.takt, x, y, f.seitlich);
    if (f.sack) zeichneSack(c, x, y - (f.einheit === 'reiter' ? 8 : 0));
    return;
  }
  if (f.einheit === 'reiter') { zeichneEigenenReiter(c, f.aussehen, r, geht, t, f.takt, x, y); return; }
  if (f.einheit === 'buerger') {
    const haut = !geht && f.stand === 'lebt' && (f.u.stand === 'kaempft' || f.u.stand === 'wirft');
    zeichneFigurBau(c, {
      typ: 'volk', aussehen: f.aussehen % 8, richtung: r, pose: geht ? 'geht' : haut ? 'arbeitet' : 'steht',
      bild: geht ? Math.floor(tt * 7) % 4 : haut ? ((tt * 1.4) % 1 < 0.55 ? 0 : 1) : 0, werkzeug: f.werkzeug
    }, x, y);
    return;
  }
  if (f.einheit === 'rammbock' || f.einheit === 'katapult') {
    const ansicht = r === 1 || r === 2 ? 'seite' : r === 0 ? 'vorn' : 'hinten', rechts = r === 2 || (ansicht !== 'seite' && f.seitlich === 2);
    const plaetze = MANNSCHAFT[f.einheit][ansicht === 'seite' ? 'seite' : 'vorn'];
    const mann = i => {
      const [dx, dy] = plaetze[i];
      const px = x + (ansicht === 'seite' && !rechts ? -dx : dx) + (f.einheit === 'rammbock' && f.stoss > 2 && ansicht === 'seite' ? (rechts ? 1 : -1) : 0);
      eigeneFigur(c, S.z, f.einheit, (f.aussehen + i) % 8, r, geht ? 'geht' : 'steht', f.id * 7 + i, px, y + dy, tt + i);
    };
    const alle = plaetze.map((p, i) => i), hinten = alle.filter(i => plaetze[i][1] < 0), vorn = alle.filter(i => plaetze[i][1] >= 0);
    for (const i of hinten) mann(i);
    if (f.einheit === 'rammbock') zeichneRammbock(c, ansicht, rechts, f.stoss || 0, false, x, y);
    else zeichneKatapult(c, x, y, ansicht, rechts, f.arm || 0, !!f.geladen, false);
    for (const i of vorn) mann(i);
    return;
  }
  eigeneFigur(c, S.z, f.einheit, f.aussehen, r, geht ? 'geht' : 'steht', f.id, x, y, tt);
}

/* Ein getroffener Turm: Risse, abgeschlagene Zinne, Schutt am Fuß. (x, y) = linke obere Ecke der Grundfläche. */
function zeichneTurmSchaden(c, x, y) {
  c.fillStyle = PAL.x;
  for (const [dx, dy, b, h] of [[30, -60, 2, 9], [32, -52, 2, 7], [28, -46, 2, 6], [44, -30, 2, 8], [46, -23, 2, 6], [18, -78, 9, 6]]) c.fillRect(x + dx, y + dy, b, h);
  c.fillStyle = PAL.z;
  for (const [dx, dy] of [[6, 62], [12, 64], [50, 63], [56, 60], [20, 66]]) c.fillRect(x + dx, y + dy, 4, 3);
  c.fillStyle = PAL.s;
  for (const [dx, dy] of [[7, 62], [51, 63]]) c.fillRect(x + dx, y + dy, 2, 1);
}

/* Eine Flamme, (x, y) = Mitte unten. Vier Bilder, die Spitze weht. */
const FLAMME = [4, 5, 6, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1];
function zeichneFlamme(c, x, y, t) {
  const b = Math.floor(t * 7) & 3, hoch = FLAMME.length - (b === 1 ? 2 : b === 3 ? 1 : 0);
  for (let i = 0; i < hoch; i++) {
    const w = FLAMME[i], weh = Math.round(Math.sin(b * 1.6 + i * 0.45) * i / 7), yy = y - i * 1.2 | 0;
    c.fillStyle = PAL.r; c.fillRect(x - w + weh, yy, w * 2, 2);
    if (w > 2) { c.fillStyle = PAL.Q; c.fillRect(x - w + 2 + weh, yy, w * 2 - 3, 2); }
    if (w > 4 && i < 8) { c.fillStyle = PAL.Z; c.fillRect(x - w + 4 + weh, yy, w * 2 - 8, 2); }
  }
}

/* Ein voller Sack auf der Schulter eines Plünderers. (x, y) = Fußpunkt. */
function zeichneSack(c, x, y) {
  x = Math.round(x); y = Math.round(y);
  c.fillStyle = PAL.k; c.fillRect(x - 6, y - 19, 8, 8); c.fillRect(x - 4, y - 21, 4, 2);
  c.fillStyle = PAL.t; c.fillRect(x - 5, y - 18, 6, 6);
  c.fillStyle = PAL.T; c.fillRect(x - 5, y - 14, 6, 2); c.fillRect(x - 1, y - 18, 2, 4);
  c.fillStyle = PAL.b; c.fillRect(x - 3, y - 20, 2, 2);
}

/* Eine offene Falle: ein Rahmen aus Holz mit flach liegenden Eisenbügeln, halb im Gras. (x, y) = Mitte der Kachel. */
function zeichneFalleOffen(c, x, y) {
  x = Math.round(x); y = Math.round(y);
  c.fillStyle = PAL.k; c.fillRect(x - 9, y - 4, 18, 8);
  c.fillStyle = PAL.T; c.fillRect(x - 8, y - 3, 16, 6);
  c.fillStyle = PAL.t; c.fillRect(x - 6, y - 2, 12, 4);
  c.fillStyle = PAL.s; c.fillRect(x - 6, y - 3, 12, 1); c.fillRect(x - 6, y + 2, 12, 1);
  c.fillStyle = PAL.k; c.fillRect(x - 1, y - 1, 2, 2);
}

/* Eine zugeschnappte Falle: Zähne ragen aus dem Boden. (x, y) = Mitte der Kachel. */
function zeichneFalleZu(c, x, y) {
  x = Math.round(x); y = Math.round(y);
  c.fillStyle = PAL.k; c.fillRect(x - 9, y - 2, 18, 4);
  for (let i = 0; i < 5; i++) {
    const zx = x - 8 + i * 4;
    c.fillStyle = PAL.k; c.fillRect(zx, y - 8, 3, 7);
    c.fillStyle = PAL.s; c.fillRect(zx + 1, y - 7, 1, 5);
  }
}

/* ------------------------------------------------------------------ Bild einer Formation (für das Angriffsfenster) */

/* Plätze der Nahkämpfer (m) und Schützen (f) je Formation, in Kacheln des Front-Rasters. Die Spitze zeigt zum Tor. */
function plaetze(formation, m, f, zufall) {
  const nah = [], fern = [];
  const spalte = (liste, n, sx, mitte, abstand, hoechstens) => {
    let i = 0, s = 0;
    while (i < n) {
      const k = Math.min(hoechstens, n - i);
      for (let j = 0; j < k; j++) liste.push([sx - s * 0.62, mitte + (j - (k - 1) / 2) * abstand]);
      i += k; s++;
    }
    return s;
  };
  if (formation === 'keil') {
    let i = 0, r = 0;
    while (i < m) {
      const k = Math.min(r + 1, m - i, 6);
      for (let j = 0; j < k; j++) nah.push([7.3 - r * 0.56, 5.62 + (j - (k - 1) / 2) * 0.6]);
      i += k; r++;
    }
    spalte(fern, f, 7.3 - r * 0.56 - 0.5, 5.62, 0.6, 6);
  } else if (formation === 'schildkroete') {
    const alle = m + f, hoch = alle > 12 ? 4 : 3;
    let i = 0;
    for (let s = 0; i < alle; s++) for (let j = 0; j < hoch && i < alle; j++, i++) {
      const k = Math.min(hoch, alle - s * hoch);
      (i < m ? nah : fern).push([6.9 - s * 0.42, 5.62 + (j - (k - 1) / 2) * 0.4]);
    }
  } else if (formation === 'zange') {
    const oben = Math.ceil(m / 2);
    spalte(nah, oben, 6.7, 4.2, 0.56, 3);
    spalte(nah, m - oben, 6.7, 7.3, 0.56, 3);
    spalte(fern, f, 5.2, 5.62, 0.6, 5);
  } else if (formation === 'aufgeloest') {
    const frei = (liste, n, x0, x1) => {
      for (let i = 0; i < n; i++) {
        let p = null;
        for (let v = 0; v < 30; v++) {
          p = [x0 + zufall() * (x1 - x0), 3.7 + zufall() * 4.3];
          if (Math.abs(p[1] - 5.6) < 0.2) continue;
          if (![...nah, ...fern].some(q => Math.abs(q[0] - p[0]) < 0.55 && Math.abs(q[1] - p[1]) < 0.5)) break;
        }
        liste.push(p);
      }
    };
    frei(nah, m, 5.0, 7.4); frei(fern, f, 3.9, 5.4);
  } else {
    const s = spalte(nah, m, 6.7, 5.62, 0.62, 7);
    spalte(fern, f, 6.7 - s * 0.62 - 0.35, 5.62, 0.62, 7);
  }
  return { nah, fern };
}

const formBilder = new Map();

/** Kleines Bild einer Formation: rote Punkte = Nahkämpfer, grüne = Schützen, rechts die Mauer mit dem Tor.
    → Leinwand, 120 × 76 Bildpunkte (gedacht für 60 × 38 CSS-Pixel). */
export function formationsBild(formation) {
  if (formBilder.has(formation)) return formBilder.get(formation);
  const l = document.createElement('canvas');
  l.width = 120; l.height = 76;
  const c = l.getContext('2d');
  const p = plaetze(formation, formation === 'zange' ? 10 : 9, 3, festerZufall(11));
  const X = sx => Math.round((sx - 4.0) / 3.7 * 100) + 2, Y = sy => Math.round((sy - 3.45) / 4.4 * 68) + 4;
  c.fillStyle = PAL.S; c.fillRect(110, 0, 8, 28); c.fillRect(110, 48, 8, 28);
  c.fillStyle = PAL.z; c.fillRect(110, 26, 8, 2); c.fillRect(110, 48, 8, 2);
  const punkt = (q, farbe) => {
    const x = X(q[0]), y = Y(q[1]);
    c.fillStyle = PAL.k; c.fillRect(x - 5, y - 5, 10, 10);
    c.fillStyle = farbe; c.fillRect(x - 3, y - 3, 6, 6);
  };
  for (const q of p.fern) punkt(q, PAL['7']);
  for (const q of p.nah) punkt(q, PAL.m);
  formBilder.set(formation, l);
  return l;
}
