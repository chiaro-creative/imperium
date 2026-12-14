/* Die Kampfszene: Man sieht, wie die eigene Armee eine fremde Siedlung angreift (KONZEPT 6.4).

   Die Szene rechnet NICHTS vom Kampf selbst – wer gewinnt und wie viele fallen, kommt aus welt/kampf.js (Gefecht).
   Sie zeigt nur, was die Logik meldet:
     neueSzene(vorlage, lage, saat)   baut die Siedlung und stellt beide Seiten auf (die eigenen marschieren von links ein)
     szeneStart(S)                    der Angriff beginnt
     szeneSoll(S, eigene, gegner)     so viele Figuren sollen noch stehen (die Szene lässt die übrigen fallen)
     szeneReserve(S)                  die Reserve am linken Rand stürmt los
     szeneEreignis(S, code)           Ereignis der Runde: Pfeilhagel, Tor bricht …
     szeneEnde(S, 'sieg' | 'niederlage' | 'rueckzug')
     szeneSchritt(S, dt)              bewegt alles um dt Sekunden
     zeichneSzene(c, S, B, H, t)      malt ein Bild (B, H = Leinwand in Gerätepixeln)

   Die Siedlung ist ein eigener kleiner Spielzustand aus den Gebäuden des Spiels – so zeichnen Boden, Schatten, Licht
   und Gebäude wie im Dorf. Die Mauer steht senkrecht im Bild, das Tor in der Mitte; links davon wird gekämpft.
   Völker mit dem Merkmal „mauern“ haben Steinmauer und Türme, alle anderen eine Palisade.
   Maße in „Szenen-Kacheln“ (sx, sy): Die Mauer steht bei sx = 9, das Tor bei sy = 5, der Bildmittelpunkt bei (8,6 · 5,5).
   Sichtbar sind mindestens 12 × 6 Kacheln um die Mitte (sx 2,6 … 14,6 · sy 2,5 … 8,5) – so nah, dass man am Handy jede
   Figur erkennt (dort 4 Gerätepixel je Bildpunkt bei doppelter, 6 bei dreifacher Auflösung). */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../kern/zustand.js';
import { festerZufall } from '../kern/zufall.js';
import { PAL } from './palette.js';
import { holeSpriteFuer, spriteArt } from './sprites/register.js';
import { zeichneBoden, naturObjekte } from './boden.js';
import { zeichneSchatten, zeichneLicht } from './licht.js';
import { zeichneFigur } from './figuren.js';

const K = KACHEL;
const X0 = 16, Y0 = 21;                              // Kachel der Karte, bei der die Szene beginnt
const px = sx => (X0 + sx) * K, py = sy => (Y0 + sy) * K;
const WX0 = px(9), WX1 = px(10);                     // linke und rechte Kante der Mauer
const TY = py(5) + 21;                               // Fußlinie im Tor
export const SZENE = { mitteX: px(8.6), mitteY: py(5.5), kernB: 12 * K, kernH: 6 * K };

const FIGUREN_HOECHSTENS = 22, RESERVE_HOECHSTENS = 10;
const GEHEN = 44, LAUFEN = 74;                       // Weltpixel je Sekunde

/** Größter ganzer Zoom (Gerätepixel je Weltpixel), bei dem der Kern der Szene ganz zu sehen ist. */
export function szeneZoom(B, H) { return Math.max(1, Math.floor(Math.min(B / SZENE.kernB, H / SZENE.kernH))); }

/* ------------------------------------------------------------------ Siedlung */

function baueSiedlung(vorlage, lage, saat) {
  const z = neuerZustand(saat);
  z.gebaeude = []; z.einwohner = []; z.wege = {};
  z.forum.stufe = Math.max(1, vorlage?.forum?.stufe || 2);
  if (vorlage?.zeit) z.zeit.takt = vorlage.zeit.takt;
  const stein = lage.merkmale.includes('mauern');
  const b = (typ, sx, sy) => erzeugeGebaeude(z, typ, X0 + sx, Y0 + sy, 'aktiv');
  const turm = stein ? [2, 3, 7, 8] : [];
  for (let sy = -4; sy <= 14; sy++) if (sy !== 5 && !turm.includes(sy)) b(stein ? 'steinmauer' : 'palisade', 9, sy);
  const tuerme = stein ? [b('wachturm', 9, 2), b('wachturm', 9, 7)] : [];
  const tor = b('tor', 9, 5);
  const halle = b('forum', 14, 1);
  const haeuser = [b('haus', 11, 1), b('haus', 18, 2), b('haus', 11, 6), b('taverne', 14, 6), b('haus', 17, 6)];
  for (let sx = -6; sx <= 22; sx++) z.wege[(X0 + sx) + ',' + (Y0 + 5)] = 1;
  geaendert(z);
  return { z, tor, tuerme, halle, haeuser, stein };
}

/* ------------------------------------------------------------------ Aufstellung */

/* Plätze der eigenen Nahkämpfer (m) und Schützen (f) je Formation, in Szenen-Kacheln. Die Spitze zeigt nach rechts zum Tor. */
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

function figurenZahl(trupps, hoechstens) {
  const ids = Object.keys(trupps).filter(id => trupps[id] > 0);
  const gesamt = ids.reduce((s, id) => s + trupps[id], 0);
  if (!gesamt) return [];
  const faktor = Math.min(1, hoechstens / gesamt);
  const aus = [];
  for (const id of ids) { const n = Math.max(1, Math.round(trupps[id] * faktor)); for (let i = 0; i < n; i++) aus.push(id); }
  return aus;
}

/** Baut die Szene. vorlage = Spielzustand des Spielers (für Jahreszeit, Tageszeit, Forum-Stufe),
    lage = G.lage aus welt.beginneGefecht: { merkmale, formation, vorhut, reserve, gegner (Stärke) … } */
export function neueSzene(vorlage, lage, saat = 1) {
  const zufall = festerZufall(saat);
  const ort = baueSiedlung(vorlage, lage, saat);
  const S = {
    ...ort, zufall, formation: lage.formation, phase: 'aufmarsch', ausgang: null, zeit: 0, torOffen: false,
    einheiten: [], pfeile: [], funken: [], staub: [], marken: [], rauch: [], qualm: [], fahne: null, salve: null,
    sollE: 0, sollG: 0, fallPause: 0, nr: 1
  };
  const neu = (seite, einheit, sx, sy, mehr) => {
    const u = {
      id: S.nr++, seite, einheit, rolle: 'soldat', aussehen: Math.floor(zufall() * 8), fern: einheit === 'bogenschuetze' || einheit === 'schuetze',
      x: px(sx), y: py(sy), slotX: px(sx), slotY: py(sy), richtung: seite === 'e' ? 2 : 1, aktion: 'steht', stand: 'bereit', reserve: false,
      kontakt: false, hieb: zufall() * 0.6, hiebZeit: 0, schuss: 0.4 + zufall() * 1.6, fall: 0, takt: zufall() * 6, ...mehr
    };
    S.einheiten.push(u);
    return u;
  };

  /* eigene Vorhut: marschiert von links ein */
  const vorn = figurenZahl(lage.vorhut || {}, FIGUREN_HOECHSTENS);
  const nahE = vorn.filter(id => id !== 'bogenschuetze'), fernE = vorn.filter(id => id === 'bogenschuetze');
  const p = plaetze(lage.formation, nahE.length, fernE.length, zufall);
  nahE.sort((a, b) => (a === 'speertraeger' ? 0 : 1) - (b === 'speertraeger' ? 0 : 1));     // Speerträger nach vorn
  nahE.forEach((id, i) => { const u = neu('e', id, p.nah[i][0], p.nah[i][1], { stand: 'marsch' }); u.x = u.slotX - 8.2 * K - zufall() * 30; });
  fernE.forEach((id, i) => { const u = neu('e', id, p.fern[i][0], p.fern[i][1], { stand: 'marsch' }); u.x = u.slotX - 8.2 * K - zufall() * 30; });

  /* Reserve: wartet am linken Rand */
  const hinten = figurenZahl(lage.reserve || {}, RESERVE_HOECHSTENS);
  hinten.forEach((id, i) => {
    const spalte = Math.floor(i / 4), reihe = i % 4, k = Math.min(4, hinten.length - spalte * 4);
    const u = neu('e', id, 3.5 - spalte * 0.5, 5.62 + (reihe - (k - 1) / 2) * 0.5, { stand: 'marsch', reserve: true });
    u.x = u.slotX - 7 * K - zufall() * 20;
  });

  /* Gegner: Krieger vor der Mauer, Schützen dahinter */
  const zahl = Math.max(5, Math.min(22, Math.round((lage.gegner || 10) / 2.2)));
  const schuetzen = Math.round(zahl * (lage.merkmale.includes('bogen') ? 0.55 : 0.3));
  const krieger = zahl - schuetzen;
  for (let i = 0; i < krieger; i++) {
    const spalte = Math.floor(i / 7), k = Math.min(7, krieger - spalte * 7);
    neu('g', 'krieger', 8.35 - spalte * 0.55, 5.62 + ((i % 7) - (k - 1) / 2) * 0.6, {});
  }
  for (let i = 0; i < schuetzen; i++) {
    const spalte = Math.floor(i / 5), k = Math.min(5, schuetzen - spalte * 5);
    neu('g', 'schuetze', 10.45 + spalte * 0.42, 5.55 + ((i % 5) - (k - 1) / 2) * 0.56, {});
  }
  S.zahlVorhut = S.einheiten.filter(u => u.seite === 'e' && !u.reserve).length;
  S.zahlReserve = S.einheiten.filter(u => u.reserve).length;
  S.zahlG = zahl;
  S.sollE = S.zahlVorhut; S.sollG = S.zahlG;
  S.turmSchuss = S.tuerme.map((t, i) => ({ x: (t.x + 1) * K, y: t.y * K - 6, rest: 1 + i * 0.7 }));
  return S;
}

/* ------------------------------------------------------------------ Befehle der Oberfläche */

const lebt = u => u.stand !== 'weg' && u.stand !== 'faellt';
const kaempft = u => u.stand === 'kampf';

export function szeneStart(S) {
  if (S.phase !== 'aufmarsch') return;
  S.phase = 'kampf';
  for (const u of S.einheiten) if (lebt(u) && !u.reserve) u.stand = 'kampf';
}

/** So viele Figuren sollen noch stehen: eigene (ohne wartende Reserve) und Gegner. Zahlen der Szene: S.zahlVorhut,
    S.zahlReserve, S.zahlG (Figuren, nicht Soldaten). */
export function szeneSoll(S, eigene, gegner) { S.sollE = eigene; S.sollG = gegner; }

export function szeneReserve(S) {
  let n = 0;
  for (const u of S.einheiten) if (u.reserve && lebt(u)) { u.reserve = false; u.stand = S.phase === 'kampf' ? 'kampf' : u.stand; u.eilt = 6; n++; }
  S.sollE += n;
  return n;
}

export function szeneEreignis(S, code) {
  if (code === 'pfeilhagel' || code === 'schildkroete-haelt') S.salve = { rest: 16, warte: 0 };
  else if (code === 'tor-durchbrochen') brichTor(S);
}

function brichTor(S) {
  if (S.torOffen) return;
  S.torOffen = true;
  const i = S.z.gebaeude.indexOf(S.tor);
  if (i >= 0) { S.z.gebaeude.splice(i, 1); geaendert(S.z); }
  for (let k = 0; k < 9; k++) S.staub.push({ x: WX0 + 4 + S.zufall() * 24, y: TY - 2 - S.zufall() * 16, t: -k * 0.04, dauer: 0.7 });
}

export function szeneEnde(S, ausgang) {
  if (S.phase === 'ende') return;
  S.phase = 'ende'; S.ausgang = ausgang; S.salve = null;
  const eigene = S.einheiten.filter(u => u.seite === 'e' && lebt(u)), gegner = S.einheiten.filter(u => u.seite === 'g' && lebt(u));
  if (ausgang === 'sieg') {
    brichTor(S);
    for (const u of gegner) { u.stand = 'flieht'; u.zx = px(23) + S.zufall() * 40; u.zy = u.y < TY ? py(4.4) + S.zufall() * 14 : TY + S.zufall() * 10; }
    eigene.forEach((u, i) => {
      if (u.reserve) { u.stand = 'jubelt'; return; }
      u.stand = 'stuermt';
      u.zx = i % 3 === 0 ? WX0 - 14 - S.zufall() * 50 : px(10.6) + S.zufall() * 6.5 * K;
      u.zy = i % 3 === 0 ? TY - 30 + S.zufall() * 60 : TY - 4 + S.zufall() * 12;
    });
    S.rauch.push({ x: (S.haeuser[0].x + 1.5) * K, y: S.haeuser[0].y * K + 6, rest: 0.8 }, { x: (S.haeuser[3].x + 1) * K, y: S.haeuser[3].y * K + 4, rest: 1.6 });
    S.fahne = { x: WX0 - 9, y: TY - 6, t: 0 };
  } else {
    for (const u of eigene) { u.stand = 'flieht'; u.zx = px(-1.5) - S.zufall() * 60; u.zy = u.y + (S.zufall() - 0.5) * 16; }
    for (const u of gegner) if (!u.fern) u.stand = 'jubelt';
  }
}

/* ------------------------------------------------------------------ Bewegung */

/* Ein Schritt auf (x, y) zu. Wer auf die andere Seite der Mauer will, geht durchs Tor. → true, wenn angekommen */
function geheZu(u, x, y, dt, tempo) {
  let zx = x, zy = y;
  const aussen = u.x < WX0 - 3, innen = u.x > WX1 + 3;
  if ((aussen && x > WX0 - 3) || (innen && x < WX1 + 3) || (!aussen && !innen)) {
    const durch = x > WX0 + K / 2;
    if (!aussen && !innen) { zy = TY; zx = durch ? WX1 + 8 : WX0 - 8; if (Math.abs(u.y - TY) > 4) zx = u.x; }
    else if (Math.abs(u.y - TY) > 4 || (aussen ? u.x < WX0 - 12 : u.x > WX1 + 12)) { zx = aussen ? WX0 - 8 : WX1 + 8; zy = TY; }
    else { zx = durch ? WX1 + 8 : WX0 - 8; zy = TY; }
  }
  const dx = zx - u.x, dy = zy - u.y, d = Math.hypot(dx, dy);
  const weit = tempo * dt;
  if (d <= Math.max(weit, 0.8)) { u.x = zx; u.y = zy; if (zx === x && zy === y) { u.aktion = 'steht'; return true; } return false; }
  u.x += dx / d * weit; u.y += dy / d * weit;
  u.aktion = 'geht';
  u.richtung = Math.abs(dx) >= Math.abs(dy) * 0.8 ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
  return false;
}

/* Sucht einen Gegner aus der Liste: nah, und möglichst einen, an dem noch wenige hängen. Wer einen hat, bleibt bei ihm.
   last = Map(Gegner-ID → wie viele ihn schon angreifen); u.platz = der wievielte man an diesem Gegner ist. */
function naechster(u, liste, last) {
  /* Wer mich angreift, den nehme ich: So stehen sich zwei gegenüber, statt dass jeder einem Dritten nachläuft
     (sonst wandert das ganze Handgemenge quer übers Feld). */
  let gegenueber = null, gd = 1e9;
  for (const v of liste) {
    if (v.zielId !== u.id) continue;
    const d = Math.abs(v.x - u.x) + Math.abs(v.y - u.y);
    if (d < gd) { gd = d; gegenueber = v; }
  }
  if (gegenueber) { if (u.zielId !== gegenueber.id) { u.zielId = gegenueber.id; u.platz = 0; } return gegenueber; }
  let best = null, bw = 1e9;
  for (const v of liste) {
    if (v.id === u.zielId) return v;                             // schon mitgezählt
    const w = Math.abs(v.x - u.x) + Math.abs(v.y - u.y) * 1.6 + (last.get(v.id) || 0) * 38;
    if (w < bw) { bw = w; best = v; }
  }
  if (best) { u.zielId = best.id; u.platz = last.get(best.id) || 0; last.set(best.id, u.platz + 1); }
  return best;
}

function schiesse(S, vx, vy, ziel) {
  const dist = Math.hypot(ziel.x - vx, ziel.y - vy);
  const prallt = ziel.seite === 'e' && !ziel.reserve && S.formation === 'schildkroete' && S.zufall() < 0.85;
  S.pfeile.push({ x0: vx, y0: vy, x1: ziel.x + (S.zufall() - 0.5) * 6, y1: ziel.y - 7 - S.zufall() * 5, t: 0, dauer: 0.32 + dist / 300, hoch: Math.min(30, 6 + dist * 0.16), prallt });
}

export function szeneSchritt(S, dt) {
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  S.zeit += dt;
  const z = S.zufall;
  const E = S.einheiten.filter(u => u.seite === 'e' && lebt(u)), G = S.einheiten.filter(u => u.seite === 'g' && lebt(u));
  const nahE = E.filter(u => !u.fern && kaempft(u)), nahG = G.filter(u => !u.fern && kaempft(u));
  const zielE = E.filter(u => kaempft(u)), zielG = G.filter(u => kaempft(u));
  const last = new Map();
  for (const u of S.einheiten) if (kaempft(u) && !u.fern && u.zielId) last.set(u.zielId, (last.get(u.zielId) || 0) + 1);
  for (const u of S.einheiten) if (u.zielId && !S.einheiten.some(v => v.id === u.zielId && kaempft(v))) { last.delete(u.zielId); u.zielId = 0; }

  for (const u of S.einheiten) {
    if (u.stand === 'weg') continue;
    if (u.hiebZeit > 0) u.hiebZeit -= dt;
    if (u.eilt > 0) u.eilt -= dt;
    const eigen = u.seite === 'e';
    if (u.stand === 'faellt') { u.fall -= dt; if (u.fall <= 0) { u.stand = 'weg'; S.marken.push({ x: u.x, y: u.y, seite: u.seite, t: 0 }); } continue; }
    if (u.stand === 'marsch') {
      if (geheZu(u, u.slotX, u.slotY, dt, GEHEN)) { u.stand = u.reserve ? 'wartet' : S.phase === 'kampf' ? 'kampf' : 'bereit'; u.richtung = 2; }
      continue;
    }
    if (u.stand === 'flieht') { if (geheZu(u, u.zx, u.zy, dt, LAUFEN)) u.stand = 'weg'; continue; }
    if (u.stand === 'stuermt') { if (geheZu(u, u.zx, u.zy, dt, LAUFEN)) { u.stand = 'jubelt'; u.richtung = 0; } continue; }
    if (u.stand !== 'kampf') { u.aktion = 'steht'; continue; }

    /* --- im Kampf --- */
    u.kontakt = false;
    const tempo = u.eilt > 0 ? LAUFEN : GEHEN;
    if (u.fern) {
      if (eigen && (Math.abs(u.x - u.slotX) > 2 || Math.abs(u.y - u.slotY) > 2)) { geheZu(u, u.slotX, u.slotY, dt, tempo); continue; }
      u.aktion = 'steht'; u.richtung = eigen ? 2 : 1;
      u.schuss -= dt;
      const ziele = eigen ? zielG : zielE;
      if (u.schuss <= 0 && ziele.length) {
        schiesse(S, u.x + (eigen ? 5 : -5), u.y - 12, ziele[Math.floor(z() * ziele.length)]);
        u.schuss = 1.4 + z() * 1.4;
      }
      continue;
    }
    let ziel = naechster(u, eigen ? nahG : nahE, last);
    if (!ziel && !eigen) ziel = naechster(u, E.filter(v => v.fern && kaempft(v)), last);
    if (!ziel && eigen && S.torOffen) ziel = naechster(u, G.filter(v => v.fern && kaempft(v)), last);
    if (ziel) {
      /* Gegner halten ihre Linie, bis die Angreifer heran sind */
      if (!eigen && Math.abs(ziel.x - u.x) > 4.2 * K) { u.aktion = 'steht'; u.richtung = 1; continue; }
      /* Wer sich gegenseitig zum Ziel hat, steht sich gerade gegenüber; nur ein Dritter weicht nach oben oder unten aus
         (sonst jagen sich zwei mit ihrem Versatz quer übers Feld) */
      const tx = ziel.x + (eigen ? -13 : 13), ty = ziel.y + (ziel.zielId === u.id ? 0 : [0, 8, -8, 14, -14][(u.platz || 0) % 5]);
      if (Math.abs(u.x - tx) < 4 && Math.abs(u.y - ty) < 5) { u.kontakt = true; u.aktion = 'steht'; u.richtung = eigen ? 2 : 1; }
      else geheZu(u, tx, ty, dt, tempo);
    } else if (eigen) {
      /* kein Krieger mehr vor der Mauer: ans Tor */
      const tx = WX0 - 7 - (u.id % 3) * 10, ty = TY + ((u.id % 5) - 2) * 6;
      if (geheZu(u, tx, ty, dt, tempo)) { u.kontakt = true; u.richtung = 2; }
    } else { u.aktion = 'steht'; u.richtung = 1; }
    if (u.kontakt) {
      u.hieb -= dt;
      if (u.hieb <= 0) {
        u.hieb = 0.5 + z() * 0.55; u.hiebZeit = 0.15;
        S.funken.push({ x: u.x + (eigen ? 8 : -8), y: u.y - 8 - z() * 4, t: 0 });
      }
    }
  }

  /* gleiche Seite: nicht aufeinander stehen */
  for (const liste of [nahE, nahG]) {
    for (let i = 0; i < liste.length; i++) for (let j = i + 1; j < liste.length; j++) {
      const a = liste[i], b = liste[j];
      if (Math.abs(a.x - b.x) < 10 && Math.abs(a.y - b.y) < 9) { const r = a.y <= b.y ? -1 : 1; a.y += r * 26 * dt; b.y -= r * 26 * dt; }
    }
    /* vor der Mauer bleibt der Kampf im Bild */
    for (const u of liste) if (u.x < WX0) u.y = Math.max(py(3.55), Math.min(py(8.3), u.y));
  }

  /* Türme und Pfeilhagel */
  if (S.phase === 'kampf' && zielE.length) {
    for (const t of S.turmSchuss) { t.rest -= dt; if (t.rest <= 0) { t.rest = 1.5 + z() * 1.2; schiesse(S, t.x, t.y, zielE[Math.floor(z() * zielE.length)]); } }
    if (S.salve) {
      S.salve.warte -= dt;
      while (S.salve && S.salve.warte <= 0) {
        schiesse(S, px(10.4) + z() * 24, py(3.6) + z() * 4 * K, zielE[Math.floor(z() * zielE.length)]);
        S.salve.warte += 0.07;
        if (--S.salve.rest <= 0) S.salve = null;
      }
    }
  }

  /* Wer fällt: die Logik gibt vor, wie viele noch stehen */
  S.fallPause -= dt;
  if (S.fallPause <= 0 && S.phase !== 'aufmarsch') {
    for (const [liste, soll] of [[E.filter(u => !u.reserve), S.sollE], [G, S.sollG]]) {
      if (liste.length <= soll) continue;
      const vorn = liste.filter(u => u.kontakt);
      const pool = vorn.length ? vorn : liste.filter(kaempft).length ? liste.filter(kaempft) : liste;
      const u = pool[Math.floor(z() * pool.length)];
      u.stand = 'faellt'; u.fall = 0.5; u.aktion = 'steht';
      S.fallPause = S.phase === 'ende' ? 0.05 : 0.22;
    }
  }

  /* Pfeile, Funken, Staub, Rauch */
  for (let i = S.pfeile.length - 1; i >= 0; i--) {
    const a = S.pfeile[i];
    a.t += dt;
    if (a.t < a.dauer) continue;
    if (a.prallt) S.funken.push({ x: a.x1, y: a.y1, t: 0, ab: true });
    S.pfeile.splice(i, 1);
  }
  for (const liste of [S.funken, S.staub, S.marken, S.qualm]) for (const o of liste) o.t += dt;
  S.funken = S.funken.filter(o => o.t < (o.ab ? 0.3 : 0.14));
  S.staub = S.staub.filter(o => o.t < o.dauer);
  S.marken = S.marken.filter(o => o.t < 9);
  S.qualm = S.qualm.filter(o => o.t < o.dauer);
  for (const r of S.rauch) {
    r.rest -= dt;
    if (r.rest <= 0) { r.rest = 0.16 + z() * 0.1; S.qualm.push({ x: r.x + (z() - 0.5) * 8, y: r.y, t: 0, dauer: 2.2 + z(), zug: 5 + z() * 7 }); }
  }
  if (S.fahne) S.fahne.t += dt;
}

/** Zahlen für Prüfläufe. */
export function szeneStand(S) {
  const n = f => S.einheiten.filter(f).length;
  return {
    phase: S.phase, eigene: n(u => u.seite === 'e' && lebt(u) && !u.reserve), reserve: n(u => u.reserve && lebt(u)),
    gegner: n(u => u.seite === 'g' && lebt(u)), pfeile: S.pfeile.length, torOffen: S.torOffen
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

const sichtObjekt = {};

export function zeichneSzene(c, S, B, H, t) {
  const s = szeneZoom(B, H);
  const ox = Math.round(B / 2 - SZENE.mitteX * s), oy = Math.round(H / 2 - SZENE.mitteY * s);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.fillStyle = PAL.J;
  c.fillRect(0, 0, B, H);
  fest(c, s, ox, oy);
  const si = sichtObjekt;
  si.x0 = -ox / s; si.y0 = -oy / s; si.x1 = (B - ox) / s; si.y1 = (H - oy) / s;
  const zs = S.z;

  sicher(() => zeichneBoden(c, zs, si, t), 'Boden');

  const hoch = [];
  for (const geb of zs.gebaeude) {
    const def = GEBAEUDE[geb.typ];
    const x = geb.x * K, y = geb.y * K;
    if (x - 48 > si.x1 || x + def.b * K + 48 < si.x0 || y - 170 > si.y1 || y + def.t * K + 48 < si.y0) continue;
    hoch.push({ geb, def, sprite: holeSpriteFuer(geb, zs), x, y, fuss: y + def.t * K });
  }
  sicher(() => zeichneSchatten(c, zs, si, t, hoch), 'Schatten');
  fest(c, s, ox, oy);

  /* am Boden: Gefallene (nur ein Schild bleibt liegen) */
  for (const m of S.marken) {
    c.globalAlpha = m.t > 7 ? Math.max(0, (9 - m.t) / 2) : 1;
    const x = Math.round(m.x) - 3, y = Math.round(m.y) - 2;
    c.fillStyle = PAL.k; c.fillRect(x, y, 6, 3);
    c.fillStyle = m.seite === 'e' ? PAL.b : PAL.U; c.fillRect(x + 1, y, 4, 2);
    c.fillStyle = m.seite === 'e' ? PAL.a : PAL.q; c.fillRect(x + 2, y, 2, 1);
  }
  c.globalAlpha = 1;

  const liste = [];
  for (const o of hoch) liste.push({ y: o.fuss, o });
  for (const u of S.einheiten) {
    if (u.stand === 'weg') continue;
    if (u.x < si.x0 - 20 || u.x > si.x1 + 20) continue;
    liste.push({ y: u.y, u });
  }
  sicher(() => { for (const n of naturObjekte(zs, si)) liste.push(n); }, 'Natur');
  liste.sort((a, b) => a.y - b.y);
  for (const n of liste) {
    if (n.o) {
      c.drawImage(n.o.sprite.bild, n.o.x - n.o.sprite.ox, n.o.y - n.o.sprite.oy);
      const art = spriteArt(n.o.geb.typ);
      if (art?.animation) { c.save(); c.translate(n.o.x, n.o.y); sicher(() => art.animation(c, n.o.geb, t, zs), 'Animation ' + n.o.geb.typ); c.restore(); }
    } else if (n.u) {
      const u = n.u;
      if (u.stand === 'faellt' && Math.floor(u.fall * 16) % 2) continue;
      let x = u.x, y = u.y;
      if (u.hiebZeit > 0) x += u.seite === 'e' ? 3 : -3;
      if (u.stand === 'jubelt' && Math.sin(t * 9 + u.takt) > 0.35) y -= 2;
      sicher(() => zeichneFigur(c, u, Math.round(x * s) / s, Math.round(y * s) / s, t + u.takt, zs), 'Figur');
    } else if (n.zeichne) sicher(() => n.zeichne(c, t), 'Objekt');
  }
  fest(c, s, ox, oy);

  /* Siegesfahne am Tor */
  if (S.fahne) {
    const f = S.fahne, hoehe = Math.min(22, Math.round(f.t * 40)), x = Math.round(f.x), y = Math.round(f.y);
    c.fillStyle = PAL.k; c.fillRect(x - 1, y - hoehe - 1, 3, hoehe + 1);
    c.fillStyle = PAL.B; c.fillRect(x, y - hoehe, 1, hoehe);
    if (hoehe >= 22) {
      const weh = Math.floor(t * 4) % 2;
      c.fillStyle = PAL.k; c.fillRect(x + 1, y - 23, 10, 8);
      c.fillStyle = PAL.m; c.fillRect(x + 1, y - 22, 9, 6);
      c.fillStyle = PAL.M; c.fillRect(x + 1, y - 17, 9, 1); c.fillRect(x + 6 + weh, y - 22, 1, 6);
      c.fillStyle = PAL.a; c.fillRect(x + 3, y - 20, 2, 2);
    }
  }

  /* Pfeile */
  for (const a of S.pfeile) {
    const p = Math.max(0, Math.min(1, a.t / a.dauer));
    const x = a.x0 + (a.x1 - a.x0) * p, y = a.y0 + (a.y1 - a.y0) * p - Math.sin(Math.PI * p) * a.hoch;
    let dx = a.x1 - a.x0, dy = (a.y1 - a.y0) - Math.cos(Math.PI * p) * Math.PI * a.hoch;
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i === 0 ? PAL.W : i >= 6 ? PAL.q : PAL.N;
      c.fillRect(Math.round(x - dx * i), Math.round(y - dy * i), 1, 1);
    }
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
  /* Staub (Tor bricht) und Rauch (nach dem Sieg) */
  for (const o of S.staub) {
    if (o.t < 0) continue;
    const p = o.t / o.dauer, g = 2 + Math.round(p * 4);
    c.globalAlpha = 0.7 * (1 - p);
    c.fillStyle = PAL.P; c.fillRect(Math.round(o.x - g / 2), Math.round(o.y - p * 8 - g / 2), g, g);
  }
  for (const o of S.qualm) {
    const p = o.t / o.dauer, g = 3 + Math.round(p * 5);
    c.globalAlpha = 0.5 * (1 - p);
    c.fillStyle = p < 0.35 ? PAL.z : PAL.S;
    c.fillRect(Math.round(o.x + Math.sin(o.t * 1.7 + o.zug) * 3 + p * o.zug - g / 2), Math.round(o.y - o.t * 13 - g / 2), g, g);
  }
  c.globalAlpha = 1;

  sicher(() => zeichneLicht(c, zs, si, t, hoch), 'Licht');
  fest(c, s, ox, oy);
}

/* ------------------------------------------------------------------ Bild einer Formation (für das Angriffsfenster) */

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
