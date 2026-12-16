/* Das Gefecht auf dem Raster: verbindet die Rechnung in stadtkampf.js mit dem Gefecht G, das Oberfläche, Berichte,
   Veteranen und Tests kennen (Felder siehe kampf.js: e, g, e0, g0, runde, verlauf, gruppen, reserveStand …).

     neuerUeberfall({ … })   Überfall auf das eigene Dorf: „e“ ist das Dorf, „g“ sind die Angreifer
     neuerSturm({ … })       Feldzug gegen eine fremde Stadt: „e“ ist die eigene Armee, „g“ die Stadt
     stadtSchritt(G)         0,2 Sekunden weiter (das Bild ruft das für jeden Moment auf) → false, wenn nichts mehr kommt
     stadtRunde(G)           bis zum Ende der Runde (ohne Bild, kampf.js gefechtRunde) → Schritt des Verlaufs oder null

   Das Feld liegt in G.feld (Trupps, Bauten, Ereignisse). Ob jemand zusieht, ändert nichts: Beide Wege rechnen dieselben
   Schritte. Ein Befehl gilt ab dem nächsten Schritt. */

import { WELT } from '../daten/welt.js';
import { EINHEITEN, leuteJe } from '../daten/einheiten.js';
import { neuesFeld, neuerTrupp, feldSchritt, kraftVon, setzeSammel, wegZumSitz, mitteVon, naeheZumSitz, sektorVon, RUNDE_SCHRITTE, SCHRITT_S } from './stadtkampf.js';

const eins = w => Math.round(w * 10) / 10;
const GRUPPEN = ['vorhut', 'haupt', 'reserve'];
const AUSSEN = { n: [0, -1], s: [0, 1], w: [-1, 0], o: [1, 0] };
const M = 26;

/* ------------------------------------------------------------------ Gemeinsames */

function grundG(rnd) {
  const K = WELT.kampf, streu = s => 1 + (rnd() * 2 - 1) * s;
  return {
    stadt: true, streu, runde: 0, rundenMax: WELT.stadt.runden, reserve: 0, reserveStand: 'keine', reservePlus: 0, reserveRunde: null, reserveSelbst: false,
    endeFaellig: false, fertig: false, rueckzug: false, sieg: null, nachspiel: 0, naehe: 99, gemeldet: 0, formE: streu(K.glueck), gruppen: {}
  };
}

/* Teilt n Figuren auf: höchstens `hoechstens` Trupps, je Trupp gleich viele Leute. → [leute, …] */
function teile(n, jeTrupp) {
  const aus = [];
  while (n > 0) { const k = Math.min(jeTrupp, n); aus.push(k); n -= k; }
  return aus;
}

function summen(G) {
  const F = G.feld;
  if (G.ueberfall) {
    G.e = kraftVon(F, 'v'); G.g = kraftVon(F, 'a');
    if (G.gruppen.haupt) G.gruppen.haupt.e = G.e;
    return;
  }
  G.g = kraftVon(F, 'v');
  let e = 0;
  for (const n of GRUPPEN) {
    const g = G.gruppen[n];
    if (!g || (n === 'reserve' && g.stand !== 'da')) continue;
    g.e = kraftVon(F, 'a', u => u.gruppe === n);
    e += g.e;
  }
  G.e = e;
}

function gruppenStand(G) {
  const aus = {};
  for (const n in G.gruppen) { const g = G.gruppen[n]; aus[n] = eins(n === 'reserve' && g.stand !== 'da' ? g.wartet : g.e); }
  return aus;
}

/* Was war in dieser Runde das Wichtigste? (eines je Runde, der Reihe nach) */
const RANG = ['sitz-faellt', 'reserve-greift-an', 'miliz-kommt', 'ausfall', 'vorhut-aufgerieben', 'tor-bricht', 'mauer-bricht', 'turm-faellt', 'falle', 'haus-brennt'];
const CODE = { 'sitz-faellt': 'sitz-faellt', 'tor-bricht': 'tor-durchbrochen', 'mauer-bricht': 'mauer-bricht', 'turm-faellt': 'turm-faellt', falle: 'falle', 'haus-brennt': 'haus-brennt' };
function rundenEreignis(G) {
  const F = G.feld, neu = F.ereignisse.slice(G.gemeldet);
  G.gemeldet = F.ereignisse.length;
  let best = RANG.length, code = null;
  for (const e of neu) { const r = RANG.indexOf(e.code); if (r >= 0 && r < best) { best = r; code = CODE[e.code] || e.code; } }
  if (code) return code;
  const rest = G.codes[G.codeNr];
  if (rest) { G.codeNr++; return rest; }
  return F.trupps.some(u => u.stand === 'kaempft') ? 'nahkampf' : G.ueberfall ? 'sie-kommen' : 'anmarsch';
}

function schliesse(G, sieg) {
  if (G.fertig) return;
  G.fertig = true;
  G.sieg = !G.rueckzug && !!sieg;
  summen(G);
  const schritt = { eigene: eins(G.e), gegner: eins(G.g),
    ereignis: G.ueberfall ? (G.sieg ? 'angreifer-fliehen' : 'pluenderung') : (G.sieg ? 'gegner-flieht' : 'rueckzug') };
  if (G.mitGruppen) schritt.gruppen = gruppenStand(G);
  G.verlauf.push(schritt);
}

/* ------------------------------------------------------------------ Überfall auf das Dorf */

/** eingabe: { rnd, bauten (Liste für neuesFeld), innen (Uint8Array | null), seite ('n' …), gegner (Stärke), merkmale,
      soldaten { einheit: n }, erfahrung { einheit: Faktor }, miliz (Kraft der Bürger, die immer kämpfen), ring (bool), mauern (Zahl) } */
export function neuerUeberfall(ein) {
  const S = WELT.stadt, G = grundG(ein.rnd);
  G.ueberfall = true; G.mitGruppen = false;
  const formG = G.streu(WELT.kampf.glueck);
  const F = G.feld = neuesFeld(ein.bauten, { rnd: ein.rnd, pluendern: true, innen: ein.innen, hoechstens: WELT.ueberfall.getroffenHoechstens });
  /* Angreifer: Krieger und Schützen, dazu Reiter, wenn das Volk welche hat; sie kommen gesammelt von ihrer Seite */
  const start = ankunft(F, ein.seite), d = AUSSEN[ein.seite];
  F.start = start;
  const wert = Math.max(0.5, ein.gegner * formG), n = Math.max(3, Math.min(S.truppsHoechstens, Math.round(wert / S.kraftJeTrupp)));
  const merk = ein.merkmale || [], breit = Math.min(5, 1 + n / 4);
  for (let i = 0; i < n; i++) {
    const reihe = Math.floor(i / 7), q = (i % 7) - (Math.min(7, n - reihe * 7) - 1) / 2;
    const einheit = i % 4 === 3 ? 'schuetze' : merk.includes('reiter') && i % 4 === 1 ? 'reiter' : 'krieger';
    const x = klemme(start.x + (d[0] ? d[0] * reihe * 0.9 : q * breit / 3.5)), y = klemme(start.y + (d[1] ? d[1] * reihe * 0.9 : q * breit / 3.5));
    neuerTrupp(F, { seite: 'a', einheit, kraft: wert / n, leute: 1, x, y });
  }
  /* Verteidiger: Soldaten an der Stelle, an der der Weg der Angreifer ins Dorf führt; Bürger am Forum */
  const weg = wegZumSitz(F, start.x, start.y);
  F.weg = weg;
  const p = empfang(F, weg, start);
  F.empfang = p;
  G.eingang = eingangVon(F, weg, ein.seite, p);
  const wachen = [];
  let zahl = 0;
  for (const id in ein.soldaten || {}) zahl += ein.soldaten[id];
  const je = Math.max(1, Math.ceil(zahl / 24));
  for (const id in ein.soldaten || {}) {
    const def = EINHEITEN[id];
    if (!def) continue;
    const k = (def.verteidigung || 0) * (ein.erfahrung?.[id] || 1) * G.formE;
    for (const l of teile(ein.soldaten[id], je)) wachen.push({ einheit: id, leute: l, kraft: Math.max(0.3, k * l) });
  }
  const sitz = mitteVon(F.sitz);
  wachen.forEach((w, i) => {
    const u = neuerTrupp(F, { seite: 'v', gruppe: 'soldaten', ...w, x: p.x, y: p.y, posten: p });
    frei(F, u, p.x + ((i % 5) - 2) * 0.8, p.y + (Math.floor(i / 5) - 0.5) * 0.8);
  });
  const miliz = Math.max(0, ein.miliz || 0) * G.formE, nm = Math.max(miliz > 0 ? 2 : 0, Math.min(8, Math.round(miliz / 1)));
  for (let i = 0; i < nm; i++) {
    const a = RUND[i % RUND.length], q = { x: sitz.x + a[0] * 3, y: sitz.y + a[1] * 3, breit: 1 };
    const u = neuerTrupp(F, { seite: 'v', gruppe: 'miliz', rolle: 'miliz', einheit: 'buerger', kraft: miliz / nm, x: q.x, y: q.y, posten: q, leine: S.milizLeine });
    frei(F, u, q.x, q.y);
  }
  setzeSammel(F, p, 3.5);
  G.codes = [];
  if (F.tuerme.length) G.codes.push('turm-schiesst');
  G.codes.push(ein.ring ? 'mauer-haelt' : 'sie-kommen');
  G.codeNr = 0;
  G.gruppen.haupt = { e: 0, e0: 0, stand: 'kaempft' };
  summen(G);
  G.e0 = Math.max(0.1, G.e); G.g0 = G.g; G.gruppen.haupt.e0 = G.e0;
  G.verlauf = [{ eigene: eins(G.e), gegner: eins(G.g), ereignis: 'angreifer-kommen' }];
  return G;
}

const RUND = [[0, -1], [1, 0], [0, 1], [-1, 0], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8], [-0.8, -0.8]];
const klemme = v => Math.max(0.6, Math.min(51.4, v));

/* Stellt einen Trupp auf eine freie Kachel möglichst nah an (x, y). */
function frei(F, u, x, y) {
  for (let r = 0; r < 7; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const px = klemme(x + dx), py = klemme(y + dy), n = F.auf[Math.floor(py) * 52 + Math.floor(px)];
    if (n >= 0 && F.bauten[n].halt > 0) continue;
    if (F.innen && u.seite === 'v' && !F.innen[Math.floor(py) * 52 + Math.floor(px)]) continue;      // Verteidiger stehen hinter der Mauer
    const w = F.wand;                                                                                // … auch wenn der Ring anderswo offen ist
    if (w && u.seite === 'v' && (Math.floor(px) - w.x) * w.d[0] + (Math.floor(py) - w.y) * w.d[1] >= 0) continue;
    u.x = u.vx = px; u.y = u.vy = py;
    return;
  }
}

/* Wo tauchen die Angreifer auf? Vor dem äußersten Gebäude auf ihrer Seite, nie näher als 13 Kacheln am Forum. */
function ankunft(F, seite) {
  const d = AUSSEN[seite], s = mitteVon(F.sitz);
  let weit = 13;
  for (const b of F.bauten) {
    const m = mitteVon(b), t = (m.x - s.x) * d[0] + (m.y - s.y) * d[1], q = Math.abs((m.x - s.x) * d[1]) + Math.abs((m.y - s.y) * d[0]);
    if (q < t + 4) weit = Math.max(weit, t + 4);
  }
  return { x: klemme(s.x + d[0] * weit), y: klemme(s.y + d[1] * weit) };
}

/* Wo stellen sich die Soldaten auf? Hinter dem Tor oder Mauerstück, durch das der Weg führt, an der Lücke der Mauer,
   sonst dort, wo der Weg das Dorf erreicht (acht Kacheln vor dem Forum). */
function empfang(F, weg, start) {
  const s = mitteVon(F.sitz);
  const i = weg.findIndex(k => k.bau && (k.bau.art === 'mauer' || k.bau.art === 'tor' || k.bau.art === 'turm'));
  if (i >= 0) {
    const k = weg[Math.min(weg.length - 1, i + 2)];
    /* Ist der Ring anderswo offen, gibt es kein Innen: Dann merkt sich das Feld die Wand, vor der niemand stehen soll. */
    if (!F.innen) F.wand = { x: weg[i].x, y: weg[i].y, bau: weg[i].bau, d: AUSSEN[sektorVon(weg[i].x, weg[i].y)] };
    return { x: k.x + 0.5, y: k.y + 0.5 };
  }
  const mauern = F.bauten.filter(b => b.art === 'mauer' || b.art === 'tor');
  let p = null;
  for (const k of weg) {
    const d = Math.sqrt((k.x + 0.5 - s.x) ** 2 + (k.y + 0.5 - s.y) ** 2);
    if (d < 16 && mauern.length > 6 && mauern.some(b => Math.abs(b.x - k.x) + Math.abs(b.y - k.y) === 1)) p = k;
    if (p || d <= 8) { p = p || k; break; }
  }
  if (!p) return { x: (start.x + s.x * 2) / 3, y: (start.y + s.y * 2) / 3 };
  return { x: p.x + 0.5 + Math.sign(s.x - p.x) * 0.8, y: p.y + 0.5 + Math.sign(s.y - p.y) * 0.8 };
}

/* Wo kommen sie ins Dorf? → { seite, art: 'tor' | 'mauer' | 'luecke' | 'offen', x, y (Kachel), stein } (für Karte und Bild) */
function eingangVon(F, weg, seite, p) {
  const wand = b => b && (b.art === 'mauer' || b.art === 'tor' || b.art === 'turm');
  const stein = (x, y) => F.bauten.some(b => b.typ === 'steinmauer' && Math.abs(b.x - x) + Math.abs(b.y - y) <= 1);
  const k = weg.find(q => wand(q.bau));
  if (k) return { seite: sektorVon(k.x, k.y), art: k.bau.art === 'tor' ? 'tor' : 'mauer', x: k.x, y: k.y, stein: stein(k.x, k.y) };
  const mauern = F.bauten.filter(b => (b.art === 'mauer' || b.art === 'tor') && b.halt > 0);
  const nah = weg.map(q => mauern.some(b => Math.abs(b.x - q.x) + Math.abs(b.y - q.y) === 1)), i = nah.indexOf(true);
  const l = i < 0 ? null : weg[nah.lastIndexOf(true, i + 3)];                  // die Kachel zwischen den Mauerstücken, nicht davor
  if (l) return { seite: sektorVon(l.x, l.y), art: 'luecke', x: l.x, y: l.y, stein: stein(l.x, l.y) };
  return { seite, art: 'offen', x: Math.floor(p.x), y: Math.floor(p.y), stein: false };
}

/* „Alle an die Mauer“: Die Bürger kommen aus den Häusern gelaufen. */
function rufeBuerger(G) {
  const F = G.feld, m = G.miliz, n = Math.max(2, Math.min(12, Math.round(m.wert / 1.2)));
  const haeuser = F.bauten.filter(b => b.halt > 0 && (b.typ === 'haus' || b.art === 'sitz'));
  for (const u of F.trupps) if (u.rolle === 'miliz') { u.rolle = null; u.leine = 99; }
  for (let i = 0; i < n; i++) {
    const h = haeuser.length ? haeuser[i % haeuser.length] : F.sitz, q = mitteVon(h);
    const u = neuerTrupp(F, { seite: 'v', gruppe: 'miliz', rolle: null, einheit: 'buerger', kraft: m.wert / n, leute: Math.max(1, Math.round(m.leute / n)), x: q.x, y: h.y + h.t + 0.5, posten: F.empfang, leine: 99, kommt: 1 + i });
    frei(F, u, q.x, h.y + h.t + 0.4);
  }
  m.stand = 'da'; m.runde = G.runde;
  G.e0 += m.wert; G.gruppen.haupt.e0 = G.e0;
  F.ereignisse.push({ t: F.t, code: 'miliz-kommt', x: mitteVon(F.sitz).x, y: mitteVon(F.sitz).y });
}

/** „In die Häuser“: Alle Verteidiger sind weg, die Angreifer nehmen mit, was sie draußen erreichen. */
export function haeuserZu(G) {
  const F = G.feld;
  summen(G);
  G.eEnde = G.e;
  for (const u of F.trupps) if (u.seite === 'v' && u.kraft > 0) { u.stand = 'weg'; }
  F.schonSitz = true;
  G.haeuser = true; G.rueckzug = true;
  schliesse(G, false);
  G.nachspiel = Math.round(WELT.stadt.haeuserZeit / SCHRITT_S);
}

/* ------------------------------------------------------------------ Sturm auf eine Stadt */

/** Plätze einer Gruppe beim Anmarsch: [vor (Kacheln hinter der Spitze), quer] je Trupp. */
export function plaetze(formation, n) {
  const aus = [];
  if (formation === 'keil') { for (let r = 0; aus.length < n; r++) for (let j = 0; j <= Math.min(r, 5) && aus.length < n; j++) aus.push([r * 0.8, (j - Math.min(r, 5) / 2) * 0.9]); }
  else if (formation === 'schildkroete') { const b = n > 12 ? 4 : 3; for (let i = 0; i < n; i++) aus.push([Math.floor(i / b) * 0.6, (i % b - (b - 1) / 2) * 0.6]); }
  else if (formation === 'zange') { const l = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const k = i < l ? i : i - l; aus.push([Math.floor(k / 3) * 0.8, (i < l ? -1 : 1) * (3.2 + (k % 3) * 0.8)]); } }
  else if (formation === 'aufgeloest') { for (let i = 0; i < n; i++) aus.push([(i * 7 % 5) * 0.9, ((i * 11 % 13) / 12 - 0.5) * 8]); }
  else { for (let i = 0; i < n; i++) { const r = Math.floor(i / 7), k = Math.min(7, n - r * 7); aus.push([r * 0.8, (i % 7 - (k - 1) / 2) * 0.9]); } }
  return aus;
}

/** Stellt die Gruppe an ihrer Seite auf (vor = Kacheln vor der Mauer). */
function stelleAuf(G, name, vor) {
  const F = G.feld, g = G.gruppen[name], S = WELT.stadt, d = AUSSEN[g.seite] || AUSSEN.s, FO = S.formationen[g.formation] || {};
  const liste = [];
  let grund = 0;
  for (const id in g.trupps) { const n = g.trupps[id], def = EINHEITEN[id]; if (def && n > 0) grund += n * (def.angriff || 0); }
  const je = G.jeTrupp;
  for (const id in g.trupps) {
    const def = EINHEITEN[id];
    if (!def || !(g.trupps[id] > 0)) continue;
    const gross = leuteJe(id) > 1;
    for (const l of teile(g.trupps[id], gross ? 1 : je)) liste.push({ einheit: id, zahl: l, leute: l * leuteJe(id), kraft: g.kraft * l * (def.angriff || 0) / Math.max(1, grund) });
  }
  /* vorne die Schweren, hinten Schützen und Maschinen */
  const rang = id => id === 'bogenschuetze' ? 2 : id === 'katapult' ? 4 : id === 'rammbock' ? 1 : id === 'reiter' ? 1.5 : 0;
  liste.sort((a, b) => rang(a.einheit) - rang(b.einheit));
  const p = plaetze(g.formation, liste.length), rand = F.rand[g.seite];
  liste.forEach((l, i) => {
    const t = vor + p[i][0] + (l.einheit === 'katapult' ? 1 : 0), q = p[i][1];
    neuerTrupp(F, { seite: 'a', gruppe: name, sektor: g.seite, ...l, x: klemme(d[0] ? rand + d[0] * t : M + 0.5 + q), y: klemme(d[1] ? rand + d[1] * t : M + 0.5 + q),
      tempo: FO.tempo, pfeil: FO.pfeil, bau: FO.bau, hieb: FO.hieb });
  });
}

/** eingabe: { rnd, stadt (welt/stadt.js), gruppen { name: { wert, trupps, formation, seite, … } }, gegner (Stärke), merkmale, zweiFronten, formation } */
export function neuerSturm(ein) {
  const S = WELT.stadt, G = grundG(ein.rnd), K = WELT.kampf;
  G.ueberfall = false; G.mitGruppen = true;
  const formG = G.streu(K.glueck), gegner = Math.max(0.5, ein.gegner * formG), stadt = ein.stadt;
  const mass = gegner / S.mass;                                  // Bauten einer Stadt wachsen mit ihrer Stärke
  const F = G.feld = neuesFeld(stadt.bauten.map(b => ({ ...b, halt: b.halt * mass, turm: b.turm ? b.turm * mass : 0 })), { rnd: ein.rnd, innen: stadt.innen, sektoren: true });
  F.rand = stadt.rand;
  let vorn = 0, zahl = 0;
  for (const n in ein.gruppen) for (const id in ein.gruppen[n].trupps) if (EINHEITEN[id]) zahl += ein.gruppen[n].trupps[id];
  G.jeTrupp = Math.max(1, Math.ceil(zahl / S.truppsArmee));      // so viele Soldaten gehen zusammen
  for (const n of GRUPPEN) {
    const g = ein.gruppen[n];
    if (!g || !(g.wert > 0)) continue;
    const wert = g.wert * G.formE;
    G.gruppen[n] = { ...g, kraft: wert, e: n === 'reserve' ? 0 : wert, e0: n === 'reserve' ? 0 : wert, stand: n === 'reserve' ? 'wartet' : 'kaempft' };
    if (n === 'reserve') { G.gruppen[n].wartet = wert; G.reserve = wert; G.reserveStand = 'wartet'; } else vorn += wert;
  }
  if (!G.gruppen.vorhut && !G.gruppen.haupt) G.gruppen.haupt = { e: 0, e0: 0, kraft: 0, trupps: {}, formation: 'linie', seite: 's', stand: 'kaempft' };
  const V = G.gruppen.vorhut, H = G.gruppen.haupt, gleich = V && H && V.seite === H.seite;
  if (V) stelleAuf(G, 'vorhut', 6);
  if (H) stelleAuf(G, 'haupt', gleich ? 10 : 6);
  /* Besatzung der Stadt: Wachen an jeder Seite, die Leibwache am Sitz */
  const haende = gegner * (stadt.haende ?? 1) * S.krieger;
  const fronten = [V, H].filter(Boolean).map(g => g.seite), alarm = ein.zweiFronten ? S.alarmZwei : S.alarm;
  G.zweiFronten = !!ein.zweiFronten;
  for (const w of stadt.wachen) {
    const n = Math.max(1, Math.round(w.anteil * S.besatzung));
    for (let i = 0; i < n; i++) {
      const einheit = w.arten[i % w.arten.length];
      const u = neuerTrupp(F, { seite: 'v', gruppe: w.seite || 'mitte', rolle: w.seite ? null : 'wache', einheit, kraft: haende * w.anteil / n, leute: 1, x: w.x, y: w.y,
        posten: { x: w.x, y: w.y, breit: 3 }, leine: w.seite ? 99 : S.leibwacheLeine, wach: w.seite && !fronten.includes(w.seite) ? alarm : 0 });
      frei(F, u, w.x + ((i % 4) - 1.5) * 0.8, w.y + (Math.floor(i / 4) - 0.5) * 0.8);
    }
  }
  G.ausfall = S.lagen[stadt.lage]?.ausfall || 0;
  G.codes = ein.codes || []; G.codeNr = 0;
  summen(G);
  G.e0 = Math.max(0.1, vorn); G.e = vorn; G.g0 = Math.max(0.1, G.g);
  G.verlauf = [{ eigene: eins(G.e), gegner: eins(G.g), ereignis: 'aufmarsch', gruppen: gruppenStand(G) }];
  return G;
}

/* Leibwachen-Stadt: Sobald die Mauer offen ist, stürmt die Leibwache dem Feind entgegen. Am Sitz bleibt niemand. */
function ausfall(G) {
  const s = mitteVon(G.feld.sitz);
  G.ausfallLaeuft = true;
  G.feld.ereignisse.push({ t: G.feld.t, code: 'ausfall', x: s.x, y: s.y });
  for (const u of G.feld.trupps) if (u.rolle === 'wache' && u.kraft > 0) { u.rolle = null; u.leine = 99; u.hieb *= G.ausfall; }
}

/* Die Leibwache ist draußen, und die Reserve greift an einer Seite an, an der sonst niemand von dir steht. */
function imRuecken(G) {
  const r = G.gruppen.reserve;
  return !!G.ausfallLaeuft && r?.stand === 'da' && r.e > 0 && r.seite !== G.gruppen.haupt?.seite && r.seite !== G.gruppen.vorhut?.seite;
}

function reserveKommt(G) {
  const S = WELT.stadt, r = G.gruppen.reserve;
  const frisch = 1 + Math.min(S.reserveFrischHoechstens, G.runde * S.reserveFrisch);
  G.reservePlus = r.wartet * frisch;
  r.kraft = G.reservePlus; r.e = r.e0 = G.reservePlus; r.stand = 'da'; r.runde = G.runde;
  stelleAuf(G, 'reserve', 7);
  G.reserveStand = 'da'; G.reserveRunde = G.runde;
  G.e0 += G.reservePlus;
  const u = G.feld.trupps[G.feld.trupps.length - 1];
  G.feld.ereignisse.push({ t: G.feld.t, code: 'reserve-greift-an', x: u.x, y: u.y, seite: r.seite });
}

/* ------------------------------------------------------------------ Ablauf */

/* Am Ende jedes Schritts: Ist etwas entschieden? */
function pruefe(G) {
  const F = G.feld, S = WELT.stadt, K = WELT.kampf;
  summen(G);
  if (F.t % 5 === 0) { const n = naeheZumSitz(F); if (n !== null && n < G.naehe) G.naehe = Math.round(n * 10) / 10; }
  if (G.ueberfall) {
    if (F.sitz.halt <= 0) { schliesse(G, false); G.nachspiel = Math.round(3 / SCHRITT_S); G.forumGefallen = true; return; }
    if (G.g < G.g0 * S.fliehtUnter) { schliesse(G, true); return; }
    const wehrt = F.trupps.some(u => u.seite === 'v' && u.kraft > 0);
    if (!wehrt) { schliesse(G, false); G.nachspiel = Math.round(S.pluenderZeit / SCHRITT_S); return; }
    if (F.t >= S.runden * RUNDE_SCHRITTE) schliesse(G, true);
    return;
  }
  if (F.sitz.halt <= 0) { schliesse(G, true); return; }
  const v = G.gruppen.vorhut;
  if (v && v.stand === 'kaempft' && G.gruppen.haupt && v.e < v.e0 * K.abbruchUnter) {
    v.stand = 'aufgerieben';
    if (!G.vorhutAufgerieben) { G.vorhutAufgerieben = true; F.ereignisse.push({ t: F.t, code: 'vorhut-aufgerieben', x: M, y: M, seite: v.seite }); }
  }
  if (G.e < G.e0 * K.abbruchUnter) {
    if (G.reserveStand === 'wartet') { G.reserveStand = 'unterwegs'; G.reserveSelbst = true; if (G.gruppen.reserve) G.gruppen.reserve.stand = 'unterwegs'; return; }
    if (G.reserveStand !== 'unterwegs') { schliesse(G, false); return; }
  }
  if (F.t >= S.runden * RUNDE_SCHRITTE) schliesse(G, false);
}

/** 0,2 Sekunden weiter. → true, solange noch etwas geschieht (auch beim Plündern nach der Entscheidung) */
export function stadtSchritt(G) {
  const F = G.feld;
  if (G.fertig) {
    if (G.nachspiel <= 0) return false;
    G.nachspiel--;
    feldSchritt(F);
    if (F.lebendA.every(u => u.stand === 'steht')) G.nachspiel = 0;          // nichts mehr zu holen
    return true;
  }
  const FZ = WELT.feldzug;
  if (!G.ueberfall && G.reserveStand === 'wartet' && F.t === FZ.reserveSelbstNach * RUNDE_SCHRITTE) {
    G.reserveStand = 'unterwegs'; G.reserveSelbst = true; G.gruppen.reserve.stand = 'unterwegs';
  }
  if (G.reserveStand === 'unterwegs') reserveKommt(G);
  if (G.miliz && G.miliz.stand === 'unterwegs') rufeBuerger(G);
  const geteilt = G.zweiFronten && G.gruppen.vorhut.stand === 'kaempft';
  F.hiebV = imRuecken(G) ? WELT.stadt.rueckenHieb : geteilt ? WELT.stadt.zweiFrontenHieb : G.ueberfall ? WELT.stadt.dorfHieb : 1;
  F.bauA = geteilt ? WELT.stadt.zweiFrontenBau : 1;
  F.gebunden = geteilt ? G.gruppen.vorhut.seite : null;
  if (!G.ueberfall && G.ausfall && !G.ausfallLaeuft && F.breschen > 0) ausfall(G);
  feldSchritt(F);
  pruefe(G);
  if (!G.fertig && F.t % RUNDE_SCHRITTE === 0) {
    G.runde++;
    const s = { eigene: eins(G.e), gegner: eins(G.g), ereignis: rundenEreignis(G) };
    if (G.mitGruppen) s.gruppen = gruppenStand(G);
    G.verlauf.push(s);
  }
  return true;
}

/** Eine Runde weiter. → der neue Schritt des Verlaufs oder null, wenn der Kampf vorbei ist. */
export function stadtRunde(G) {
  if (G.fertig) return null;
  const n = G.verlauf.length;
  while (!G.fertig && G.verlauf.length === n) stadtSchritt(G);
  return G.fertig ? null : G.verlauf[G.verlauf.length - 1];
}

/** Rechnet alles zu Ende, auch das Plündern danach. */
export function stadtZuEnde(G) { while (stadtSchritt(G)) { /* bis nichts mehr geschieht */ } return G; }

/** Rückzug: sofort vorbei. */
export function stadtRueckzug(G) { G.rueckzug = true; schliesse(G, false); }

export { naeheZumSitz };
