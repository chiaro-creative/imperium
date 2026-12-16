/* Der Kampf auf dem Raster (KONZEPT 15.3): reine Rechnung, ohne Browser und ohne Spielzustand.

   Derselbe Kern für beide Richtungen: der Überfall auf das eigene Dorf und der Feldzug gegen eine fremde Stadt.
   Es gibt ein Feld aus 52 × 52 Kacheln, darauf Bauten mit Haltepunkten an ihrem Platz und Trupps mit einem Ort.
   Alle 0,2 Sekunden (ein Schritt) tut jeder Trupp genau eine Sache: gehen, kämpfen, schießen, etwas einreißen.
   Das Bild (grafik/kampfszene.js) zeigt diese Trupps und Bauten so, wie sie hier stehen – es rechnet nichts selbst.

   Seiten: 'a' = Angreifer (will zum Sitz: Forum oder Sitz des Anführers), 'v' = Verteidiger.

   Regeln (Zahlen in daten/welt.js WELT.stadt, in Klartext in doku/kampf-15.md):
   - Kraft: Ein Trupp hat so viel Kraft, wie er in den alten Kampfpunkten wert ist. Mit seiner Kraft schlägt er zu, und
     Treffer nehmen ihm Kraft. Bei 0 ist er gefallen.
   - Weg: Angreifer nehmen den schnellsten Weg zum Sitz. „Schnell“ zählt Gehen und Einreißen zusammen: Eine Lücke ist
     besser als das Tor, das Tor besser als die Mauer, ein Graben kostet Zeit, ein Haus im Weg muss erst fallen.
   - Was am Weg liegt, wird angegriffen: Plünderer zünden Gebäude neben ihrem Weg an (höchstens zwei Kacheln daneben),
     Soldaten reißen Türme neben ihrem Weg ein. Plündern kostet Zeit – auch das schützt die Mitte.
   - Mauern trennen: Wer draußen steht, kann den dahinter nicht schlagen; die Verteidiger werfen über die Mauer.
   - Türme und Schützen treffen in ihrem Umkreis. Im Graben geht man langsam und kämpft schlecht. Eine Falle trifft den
     ersten, der darauf tritt.
   - Verteidiger stehen dort, wo der Feind durchbrechen will; hinter einer Bresche laufen sie ihm entgegen.

   Gleiche Eingabe und gleicher Zufall ergeben denselben Kampf, Schritt für Schritt. */

import { KARTE } from '../kern/konstanten.js';
import { WELT } from '../daten/welt.js';

const N = KARTE, Z = N * N, WEIT = 1e9;
const NACHBARN = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
/** Sekunden je Schritt, Schritte je Runde (eine Runde = 10 Sekunden im Bild). */
export const SCHRITT_S = 0.2;
export const RUNDE_SCHRITTE = 50;

const kachel = (x, y) => Math.floor(y) * N + Math.floor(x);
const drin = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const abstand = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/* ------------------------------------------------------------------ Feld */

/** Baut das Feld. bauten = [{ id, typ, x, y, b, t, art, halt, turm?, reich?, … }]
      art: 'mauer' | 'tor' | 'turm' | 'haus' | 'sitz' | 'graben' | 'falle'; halt = Haltepunkte (0 = liegt schon in Trümmern)
      turm = Stärke als Schütze (Türme), begehbar = true: steht nicht im Weg (Marktplatz), kann aber geplündert werden
    optionen: { rnd, pluendern (bool), seite: 'n'|… , ring (Uint8Array: 1 = innerhalb) | null, sektoren (bool) } */
export function neuesFeld(bauten, { rnd, pluendern = false, innen = null, sektoren = false, hoechstens = 99 } = {}) {
  const F = {
    rnd, pluendern, innen, sektoren, hoechstens, wurfHieb: pluendern ? WELT.stadt.dorfWurf : WELT.stadt.wurfHieb, wurfWeit: pluendern ? WELT.stadt.dorfWurfWeit : WELT.stadt.wurf,
    deckung: pluendern ? WELT.stadt.dorfDeckung : 1, t: 0, rev: 1,
    bauten: bauten.map((b, nr) => ({ ...b, nr, halt0: b.halt, fiel: b.halt > 0 ? null : 0, angegriffen: 0 })),
    auf: new Int16Array(Z).fill(-1), boden: new Uint8Array(Z),
    trupps: [], naechste: 1, sitz: null, druck: null, sammel: null,
    felder: {}, jagd: { a: null, v: null }, offen: {}, ereignisse: [], wurf: [], gebrannt: 0, aussen: 0, breschen: 0, fallenZu: 0
  };
  for (const b of F.bauten) {
    if (b.art === 'sitz') F.sitz = b;
    for (let y = b.y; y < b.y + b.t; y++) for (let x = b.x; x < b.x + b.b; x++) {
      if (!drin(x, y)) continue;
      const i = y * N + x;
      if (b.art === 'graben') F.boden[i] = 1;
      else if (b.art === 'falle') { F.boden[i] = 2; F.auf[i] = -1; b.kachel = i; }
      else if (!b.begehbar) F.auf[i] = b.nr;
    }
  }
  F.fallen = F.bauten.filter(b => b.art === 'falle');
  F.tuerme = F.bauten.filter(b => b.art === 'turm' && b.halt > 0);
  F.ziele = F.bauten.filter(b => b.art === 'haus' || b.art === 'sitz' || b.art === 'turm');
  return F;
}

const steht = b => b && b.halt > 0;
/* Was steht auf der Kachel im Weg? (Trümmer nicht) */
function imWeg(F, i) { const n = F.auf[i]; return n >= 0 && F.bauten[n].halt > 0 ? F.bauten[n] : null; }
const sperrt = b => b.art === 'mauer' || b.art === 'tor' || b.art === 'turm';

/** Mitte eines Baus in Kacheln. */
export function mitteVon(b) { return { x: b.x + b.b / 2, y: b.y + b.t / 2 }; }
/* Abstand eines Punkts zur Grundfläche */
function zuBau(p, b) {
  const dx = Math.max(b.x - p.x, 0, p.x - b.x - b.b), dy = Math.max(b.y - p.y, 0, p.y - b.y - b.t);
  return Math.sqrt(dx * dx + dy * dy);
}

/** Ein neuer Trupp. angaben: { seite, gruppe, einheit, leute, kraft, x, y, fern?, tempo?, bau?, schutz? (Pfeile), nah?, posten?, leine?, rolle?, sektor? } */
export function neuerTrupp(F, a) {
  const S = WELT.stadt, e = S.einheiten[a.einheit] || {};
  const u = {
    id: F.naechste++, seite: a.seite, gruppe: a.gruppe || null, einheit: a.einheit || 'krieger', rolle: a.rolle || null, leute: a.leute || 1,
    kraft: a.kraft, kraft0: a.kraft, x: a.x, y: a.y, vx: a.x, vy: a.y, stand: 'steht', richtung: 2,
    fern: a.fern ?? e.fern ?? 0, tempo: (a.tempo ?? 1) * (e.tempo ?? 1), bauF: (a.bau ?? 1) * (e.bau ?? 1), bauFern: e.bauFern || 0,
    pfeil: (a.pfeil ?? 1) * (e.pfeil ?? 1), hieb: (a.hieb ?? 1) * (e.hieb ?? 1), posten: a.posten || null, leine: a.leine ?? null, sektor: a.sektor || null, wach: a.wach ?? 0,
    ox: ((F.naechste * 37) % 11) / 11 * 0.6 - 0.3, oy: ((F.naechste * 53) % 13) / 13 * 0.6 - 0.3,
    ziel: null, bau: null, denk: F.naechste % 3, wund: 0, fiel: null, kommt: a.kommt || 0
  };
  F.trupps.push(u);
  return u;
}

/* ------------------------------------------------------------------ Wege */

const halde = { k: new Float64Array(Z * 8), i: new Int32Array(Z * 8), n: 0 };
function hinein(k, i) {
  let p = halde.n++;
  while (p > 0) { const q = (p - 1) >> 1; if (halde.k[q] <= k) break; halde.k[p] = halde.k[q]; halde.i[p] = halde.i[q]; p = q; }
  halde.k[p] = k; halde.i[p] = i;
}
function heraus() {
  const i = halde.i[0], n = --halde.n;
  if (n > 0) {
    const k = halde.k[n], j = halde.i[n];
    let p = 0;
    for (;;) {
      let c = 2 * p + 1;
      if (c >= n) break;
      if (c + 1 < n && halde.k[c + 1] < halde.k[c]) c++;
      if (halde.k[c] >= k) break;
      halde.k[p] = halde.k[c]; halde.i[p] = halde.i[c]; p = c;
    }
    halde.k[p] = k; halde.i[p] = j;
  }
  return i;
}

/** Zu welcher Seite gehört eine Kachel? (die vier Dreiecke um die Mitte der Karte) */
export function sektorVon(x, y) {
  const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'o' : 'w') : (dy > 0 ? 's' : 'n');
}

/* Feld der Wegzeiten zum Sitz für Angreifer: jede Kachel kostet Gehzeit, was im Weg steht, kostet dazu Zeit zum
   Einreißen (kraft = Kraft derer, die dort zuschlagen). Mit Sektoren bleibt jede Gruppe draußen auf ihrer Seite. */
function wegeZumSitz(F, sektor, kraft) {
  const S = WELT.stadt, aus = new Float64Array(Z).fill(WEIT), nach = new Int16Array(Z).fill(-1), s = F.sitz;
  halde.n = 0;
  for (let y = s.y; y < s.y + s.t; y++) for (let x = s.x; x < s.x + s.b; x++) { const i = y * N + x; aus[i] = 0; hinein(0, i); }
  while (halde.n) {
    const d = halde.k[0], i = heraus();
    if (d > aus[i]) continue;
    const x = i % N, y = (i - x) / N;
    /* Kosten, um von einer Nachbarkachel hierher zu kommen: was hier steht, muss fallen */
    const b = aus[i] === 0 ? null : imWeg(F, i);
    const hier = (b ? b.halt / (S.bauHieb * kraft) * S.tempo + (b.art === 'mauer' ? S.mauerUmweg : sperrt(b) ? 0 : S.umweg) : 0) + (F.boden[i] === 1 ? S.grabenKosten : 0) + 1;
    for (let r = 0; r < 8; r++) {
      const nx = x + NACHBARN[r][0], ny = y + NACHBARN[r][1];
      if (!drin(nx, ny)) continue;
      const j = ny * N + nx;
      if (r > 3 && (imWeg(F, y * N + nx) || imWeg(F, ny * N + x) || b || imWeg(F, j))) continue;      // nicht um Ecken schneiden
      if (sektor && F.innen && !F.innen[j] && !imWeg(F, j) && sektorVon(nx, ny) !== sektor) continue;
      const k = d + (r > 3 ? hier * 1.41 : hier);
      if (k < aus[j]) { aus[j] = k; nach[j] = i; hinein(k, j); }
    }
  }
  return { aus, nach };
}

/* Wie weit ist es zum nächsten Trupp der Gegenseite, ohne etwas einzureißen? (Verteidiger) */
const schlange = new Int32Array(Z);
function wegeZu(F, quellen) {
  const aus = new Float32Array(Z).fill(WEIT);
  let a = 0, e = 0;
  for (const u of quellen) { const i = kachel(u.x, u.y); if (aus[i] > 0) { aus[i] = 0; schlange[e++] = i; } }
  while (a < e) {
    const i = schlange[a++], x = i % N, y = (i - x) / N, d = aus[i] + 1;
    for (let r = 0; r < 4; r++) {
      const nx = x + NACHBARN[r][0], ny = y + NACHBARN[r][1];
      if (!drin(nx, ny)) continue;
      const j = ny * N + nx;
      if (aus[j] <= d || imWeg(F, j)) continue;
      aus[j] = d; schlange[e++] = j;
    }
  }
  return aus;
}

function wegFeld(F, sektor) {
  const name = F.sektoren ? sektor || '-' : '-';
  let w = F.felder[name];
  if (!w || w.rev !== F.rev) {
    let kraft = 0;
    for (const u of F.trupps) if (u.seite === 'a' && u.kraft > 0 && (!F.sektoren || u.sektor === sektor)) kraft += u.kraft * u.bauF;
    w = F.felder[name] = { rev: F.rev, ...wegeZumSitz(F, F.sektoren ? sektor : null, Math.max(1, kraft * WELT.stadt.anteilAmBau)) };
  }
  return w;
}

/** Der Weg, den Angreifer von (x, y) aus nehmen. → [{ x, y, bau: Bau im Weg | null }] bis zum Sitz */
export function wegZumSitz(F, x, y, sektor = null) {
  const w = wegFeld(F, sektor), aus = [];
  let i = kachel(x, y);
  for (let n = 0; n < 400 && w.aus[i] > 0 && w.aus[i] < WEIT; n++) {
    const j = w.nach[i];
    if (j < 0) break;
    i = j;
    aus.push({ x: i % N, y: Math.floor(i / N), bau: imWeg(F, i) });
  }
  return aus;
}

function naechsteKachel(F, w, i) {
  const x = i % N, y = (i - x) / N;
  let best = -1, wert = w[i];
  for (let r = 0; r < 8; r++) {
    const nx = x + NACHBARN[r][0], ny = y + NACHBARN[r][1];
    if (!drin(nx, ny)) continue;
    const j = ny * N + nx;
    if (w[j] >= wert) continue;
    if (r > 3 && (imWeg(F, y * N + nx) || imWeg(F, ny * N + x) || imWeg(F, j))) continue;
    best = j; wert = w[j];
  }
  return best;
}

/* Steht zwischen zwei Punkten eine Mauer, ein Tor oder ein Turm? */
function mauerDazwischen(F, a, b, ausser = null) {
  const d = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), n = Math.ceil(d * 2.5);
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    const w = imWeg(F, kachel(x, y));
    if (w && w !== ausser && sperrt(w)) return w;
  }
  return null;
}

/* ------------------------------------------------------------------ Was ein Trupp tut */

const lebt = u => u.kraft > 0 && !u.kommt && u.stand !== 'weg';

function naechsterFeind(F, u, reich, frei) {
  let best = null, wert = reich * reich;
  const gegen = u.seite === 'a' ? F.lebendV : F.lebendA;
  for (const v of gegen) {
    const dx = v.x - u.x, dy = v.y - u.y, d = dx * dx + dy * dy;
    if (d >= wert) continue;
    if (frei && d > 0.2 && mauerDazwischen(F, u, v)) continue;
    best = v; wert = d;
  }
  return best;
}

/* Angreifer: Feind in der Nähe, sonst ein Gebäude am Weg, sonst weiter zum Sitz. */
function waehleA(F, u) {
  const S = WELT.stadt;
  const v = naechsterFeind(F, u, Math.max(S.sicht, u.fern), !u.fern);
  if (v) { u.ziel = v; u.bau = null; return; }
  u.ziel = null;
  if (u.bauFern) {                                               // Katapult: das nächste Hindernis in Reichweite; ist eine Bresche da, nur noch Türme
    let best = null, wert = u.bauFern;
    for (const b of F.bauten) {
      if (b.halt <= 0 || !sperrt(b) || (b.art !== 'turm' && F.offen[u.sektor || '-'])) continue;
      const d = zuBau(u, b) - (b.art === 'turm' ? 1.5 : 0) - (b.art === 'tor' ? 1 : 0);
      if (d < wert) { wert = d; best = b; }
    }
    if (best) { u.bau = best; return; }
  }
  if (steht(u.bau) && zuBau(u, u.bau) < S.amWeg + 0.8 && !(F.pluendern && F.gebrannt >= F.hoechstens && u.bau !== F.sitz)) return;
  u.bau = null;
  if (zuBau(u, F.sitz) < 1.3) { if (!F.schonSitz) u.bau = F.sitz; return; }
  /* So nah am Forum wollen sie nur noch das Forum: Was gleich daneben steht, bleibt heil. */
  if (F.pluendern && (F.gebrannt >= F.hoechstens || (!F.schonSitz && F.sitz.halt > 0 && zuBau(u, F.sitz) < S.nurForum))) return;
  let best = null, wert = S.amWeg;
  for (const b of F.ziele) {
    if (b.halt <= 0 || b === F.sitz || (F.pluendern ? false : b.art !== 'turm')) continue;
    if (b.angegriffen >= S.hoechstensAmHaus) continue;
    const d = zuBau(u, b);
    if (d < wert && !mauerDazwischen(F, u, { x: Math.max(b.x + 0.5, Math.min(b.x + b.b - 0.5, u.x)), y: Math.max(b.y + 0.5, Math.min(b.y + b.t - 0.5, u.y)) }, b)) { best = b; wert = d; }
  }
  u.bau = best;
}

/* Verteidiger: schießen oder schlagen, wer in Reichweite ist; sonst dem Nächsten entgegen, den man erreichen kann. */
function waehleV(F, u) {
  const S = WELT.stadt;
  u.ziel = naechsterFeind(F, u, u.fern || F.wurfWeit, false);
}

function geheZu(F, u, x, y, tempo) {
  const dx = x - u.x, dy = y - u.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.02) return false;
  const w = Math.min(d, tempo * SCHRITT_S);
  const nx = u.x + dx / d * w, ny = u.y + dy / d * w;
  const i = kachel(u.x, u.y), j = kachel(nx, ny);
  if (j !== i && imWeg(F, j) && !imWeg(F, i)) return false;
  u.x = nx; u.y = ny;
  u.richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
  return true;
}

function tempoVon(F, u) {
  const S = WELT.stadt;
  return S.tempo * u.tempo * (F.boden[kachel(u.x, u.y)] === 1 ? S.grabenTempo : 1);
}

/* Ein Stück weiter: w = Feld zum Sitz (mit nach: nächste Kachel) oder Entfernungen (Verteidiger). → Bau im Weg oder null */
function folge(F, u, w) {
  const i = kachel(u.x, u.y);
  let j = w.nach ? w.nach[i] : naechsteKachel(F, w, i);
  if (j < 0) return null;
  const b = imWeg(F, j);
  if (b) return b;
  /* Gedränge: In einer Kachel haben nur so viele Trupps Platz – eine Bresche ist eng. */
  if (F.voll[j] >= (F.boden[j] === 3 ? WELT.stadt.brescheplatz : WELT.stadt.platz) && j !== i) {
    u.stau = (u.stau || 0) + 1;
    if (u.stau % 4) return null;
  } else u.stau = 0;
  const x = j % N + 0.5 + u.ox * 0.8, y = Math.floor(j / N) + 0.5 + u.oy * 0.8;
  if (geheZu(F, u, x, y, tempoVon(F, u))) { u.stand = 'geht'; F.voll[i]--; F.voll[kachel(u.x, u.y)]++; }
  else { geheZu(F, u, j % N + 0.5, Math.floor(j / N) + 0.5, tempoVon(F, u)); u.stand = 'geht'; }
  return null;
}

/* Im Graben und in einer Bresche (Trümmer einer Mauer oder eines Tors) steht ein Angreifer schlecht. */
function standHieb(F, u) {
  const b = u.seite === 'a' ? F.boden[kachel(u.x, u.y)] : 0;
  return b === 1 ? WELT.stadt.grabenHieb : b === 3 ? WELT.stadt.brescheHieb : 1;
}
function standWunde(F, u) {
  const b = u.seite === 'a' ? F.boden[kachel(u.x, u.y)] : 0;
  return b === 1 ? WELT.stadt.grabenWunde : b === 3 ? WELT.stadt.brescheWunde : 1;
}

function schlage(F, u, v, faktor) {
  const S = WELT.stadt;
  v.wund += S.hieb * SCHRITT_S * u.kraft * u.hieb * faktor * standHieb(F, u) * standWunde(F, v) * (u.seite === 'v' ? F.hiebV || 1 : 1) * (0.8 + 0.4 * F.rnd());
  v.wer = u.id;
}

function reisse(F, u, b, faktor = 1) {
  const S = WELT.stadt;
  const stark = sperrt(b) ? u.bauF * (F.bauA || 1) : 1;
  b.wund = (b.wund || 0) + S.bauHieb * SCHRITT_S * u.kraft * stark * faktor;
  b.angegriffen++;
  b.von = u.seite;
}

function blick(u, p) {
  const dx = p.x - u.x, dy = p.y - u.y;
  u.richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 1) : (dy > 0 ? 0 : 3);
}

function tuA(F, u) {
  const S = WELT.stadt;
  if (!u.denk--) { waehleA(F, u); u.denk = 2; }
  const v = u.ziel;
  if (v && lebt(v)) {
    const d = abstand(u, v);
    if (d <= Math.max(S.nah, u.fern)) {
      const fern = d > S.nah;
      schlage(F, u, v, fern ? S.fernHieb * v.pfeil * (F.deckung < 1 && mauerDazwischen(F, u, v) ? F.deckung : 1) : 1);
      u.stand = fern ? 'schiesst' : 'kaempft'; blick(u, v);
      return;
    }
    /* der Feind ist nah: direkt hin, sonst auf dem Weg bleiben */
    if (geheZu(F, u, v.x, v.y, tempoVon(F, u))) { u.stand = 'geht'; return; }
  }
  if (steht(u.bau)) {
    const d = zuBau(u, u.bau);
    if (u.bauFern ? d <= u.bauFern : d <= S.greif) {
      reisse(F, u, u.bau); u.stand = u.bauFern && d > S.greif ? 'wirft' : sperrt(u.bau) || u.bau === F.sitz ? 'bricht' : 'pluendert';
      blick(u, mitteVon(u.bau));
      if (sperrt(u.bau)) F.druck = u.bau;
      return;
    }
    const m = mitteVon(u.bau);
    if (geheZu(F, u, m.x, m.y, tempoVon(F, u))) { u.stand = 'geht'; return; }
    u.bau = null;
  }
  const w = wegFeld(F, u.sektor);
  const b = folge(F, u, w);
  if (b) {
    if (zuBau(u, b) > S.greif) { const m = mitteVon(b); geheZu(F, u, m.x, m.y, tempoVon(F, u)); }
    if (b === F.sitz && F.schonSitz) { u.stand = 'steht'; return; }
    reisse(F, u, b); u.stand = 'bricht'; blick(u, mitteVon(b));
    if (sperrt(b)) F.druck = b;
  } else if (u.stand !== 'geht') u.stand = 'steht';
}

function tuV(F, u) {
  const S = WELT.stadt;
  if (!u.denk--) { waehleV(F, u); u.denk = 2; }
  const v = u.ziel;
  if (v && lebt(v)) {
    const d = abstand(u, v), reich = u.fern || F.wurfWeit;
    if (d <= S.nah && !mauerDazwischen(F, u, v)) { schlage(F, u, v, 1); u.stand = 'kaempft'; blick(u, v); return; }
    if (d <= reich) {
      if (u.fern) { schlage(F, u, v, S.fernHieb * v.pfeil); u.stand = 'schiesst'; blick(u, v); return; }
      const m = mauerDazwischen(F, u, v) || F.boden[kachel(v.x, v.y)] === 1;      // über die Mauer oder in den Graben werfen
      if (m) { schlage(F, u, v, F.wurfHieb); u.stand = 'wirft'; blick(u, v); return; }
    }
  }
  /* dem Feind entgegen, soweit die Leine reicht */
  const j = F.jagd.v, hier = j ? j[kachel(u.x, u.y)] : WEIT;
  let leine = F.t * SCHRITT_S < u.wach ? Math.min(u.leine ?? 99, S.wachLeine) : u.leine ?? 99;
  /* Ring anderswo offen: Solange das angegriffene Stück steht, läuft niemand außen herum zur Lücke (stadtgefecht.js, empfang). */
  if (F.wand && steht(F.wand.bau)) leine = Math.min(leine, S.wandLeine);
  /* Zwei Fronten: Wen die Vorhut beschäftigt, der bleibt an seiner Seite (stadtgefecht.js). */
  const gebunden = !!F.gebunden && u.gruppe === F.gebunden;
  if (gebunden) leine = Math.min(leine, S.bindLeine);
  if (hier < WEIT && hier <= leine && !(u.fern && hier <= u.fern - 1)) {
    /* In den eigenen Graben steigt niemand: Am Rand warten und zuschlagen, wer darin steckt. */
    const n = naechsteKachel(F, j, kachel(u.x, u.y));
    if (n >= 0 && F.boden[n] === 1 && F.boden[kachel(u.x, u.y)] !== 1) { u.stand = 'steht'; return; }
    folge(F, u, j);
    return;
  }
  /* sonst: dorthin, wo der Feind an die Mauer drückt, oder auf den Posten */
  const p = gebunden || u.rolle === 'miliz' || u.rolle === 'wache' ? u.posten : F.sammel && (F.t * SCHRITT_S >= u.wach) ? F.sammel : u.posten;
  if (p) {
    const zx = p.x + u.ox * (p.breit || 3), zy = p.y + u.oy * (p.breit || 3);
    if (Math.abs(zx - u.x) + Math.abs(zy - u.y) > 0.6) {
      if (p.feld) { const i = kachel(u.x, u.y); if (p.feld[i] > 1.5 && p.feld[i] < WEIT) { folge(F, u, p.feld); return; } }
      if (geheZu(F, u, zx, zy, tempoVon(F, u) * 0.9)) { u.stand = 'geht'; return; }
    }
  }
  u.stand = 'steht';
}

/* Wo sammeln sich die Verteidiger, solange die Mauer hält? Innen, gleich hinter dem Stück, gegen das der Feind drückt. */
function sammelpunkt(F, b) {
  const m = mitteVon(b), s = mitteVon(F.sitz);
  let best = null, wert = WEIT;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = Math.floor(m.x) + dx, y = Math.floor(m.y) + dy;
    if (!drin(x, y)) continue;
    const i = y * N + x;
    if (imWeg(F, i) || (F.innen && !F.innen[i])) continue;
    const p = { x: x + 0.5, y: y + 0.5 };
    const d = Math.abs(abstand(p, m) - 1.6) * 3 + abstand(p, s) * 0.5;
    if (d < wert) { wert = d; best = p; }
  }
  return best;
}

/** Legt fest, wo sich die Verteidiger sammeln. */
export function setzeSammel(F, p, breit = 3) {
  if (!p) { F.sammel = null; return; }
  F.sammel = { x: p.x, y: p.y, breit, feld: wegeZu(F, [p]), rev: F.rev };
}

/* ------------------------------------------------------------------ Ein Schritt */

export function ereignis(F, code, x, y, mehr = {}) { F.ereignisse.push({ t: F.t, code, x, y, ...mehr }); }

function faellt(F, b) {
  if (F.pluendern && F.gebrannt >= F.hoechstens && (b.art === 'haus' || b.art === 'turm')) {      // mehr als so viele trifft es nie
    b.halt = 1; F.rev++;
    for (let y = b.y; y < b.y + b.t; y++) for (let x = b.x; x < b.x + b.b; x++) if (F.auf[y * N + x] === b.nr) F.auf[y * N + x] = -1;
    return;
  }
  b.halt = 0; b.fiel = F.t; F.rev++;
  const m = mitteVon(b);
  if (b.art === 'haus') { F.gebrannt++; ereignis(F, 'haus-brennt', m.x, m.y, { bau: b.nr }); }
  else if (b.art === 'sitz') ereignis(F, 'sitz-faellt', m.x, m.y, { bau: b.nr });
  else if (b.art === 'turm') { if (F.pluendern) F.gebrannt++; ereignis(F, 'turm-faellt', m.x, m.y, { bau: b.nr }); }
  else { F.boden[b.y * N + b.x] = 3; F.breschen++; if (!b.kern) F.offen[sektorVon(b.x, b.y)] = true; ereignis(F, b.art === 'tor' ? 'tor-bricht' : 'mauer-bricht', m.x, m.y, { bau: b.nr }); F.sammel = null; F.druck = null; }
}

/** Ein Schritt von 0,2 Sekunden. */
export function feldSchritt(F) {
  const S = WELT.stadt;
  F.t++;
  F.wurf.length = 0;
  F.lebendA = F.trupps.filter(u => u.seite === 'a' && lebt(u));
  F.lebendV = F.trupps.filter(u => u.seite === 'v' && lebt(u));
  F.voll = F.voll || new Int8Array(Z);
  F.voll.fill(0);
  for (const u of F.trupps) if (lebt(u)) { const i = kachel(u.x, u.y); if (F.voll[i] < 100) F.voll[i]++; u.vx = u.x; u.vy = u.y; }
  if (F.t % 4 === 1) F.jagd.v = F.lebendA.length ? wegeZu(F, F.lebendA) : null;
  for (const b of F.bauten) b.angegriffen = 0;
  for (const u of F.lebendA) if (steht(u.bau)) u.bau.angegriffen++;
  if (F.t % 10 === 5 && F.druck && steht(F.druck)) {
    if (F.sammelBau !== F.druck || !F.sammel) { setzeSammel(F, sammelpunkt(F, F.druck)); F.sammelBau = F.druck; }
  }
  /* Türme und Ballisten: der nächste Angreifer im Umkreis */
  for (const b of F.tuerme) {
    if (b.halt <= 0) continue;
    const m = mitteVon(b), v = naechsterFeind(F, { seite: 'v', x: m.x, y: m.y }, b.weit || S.turmWeit, false);
    b.feuer = v ? v.id : null;
    if (!v) continue;
    v.wund += S.turmHieb * SCHRITT_S * b.turm * (F.hiebV || 1) * v.pfeil * (0.8 + 0.4 * F.rnd()) * standWunde(F, v);
    v.wer = -b.nr - 1;
  }
  for (const u of F.trupps) {
    if (u.kommt > 0) { u.kommt--; continue; }
    if (!lebt(u)) continue;
    if (u.seite === 'a') tuA(F, u); else tuV(F, u);
  }
  /* Fallen */
  for (const b of F.fallen) if (b.halt > 0) for (const u of F.lebendA) if (kachel(u.x, u.y) === b.kachel) {
    u.wund += Math.min(S.falleSchaden, u.kraft * 0.9); b.halt = 0; b.fiel = F.t; F.boden[b.kachel] = 0; F.fallenZu++;
    ereignis(F, 'falle', b.x + 0.5, b.y + 0.5, { bau: b.nr });
    break;
  }
  /* Wunden und Schäden gelten für alle zugleich */
  for (const u of F.trupps) {
    if (!(u.wund > 0)) continue;
    u.kraft -= u.wund; u.wund = 0;
    if (u.kraft <= u.kraft0 * S.faelltUnter) { u.kraft = 0; u.stand = 'gefallen'; u.fiel = F.t; }
  }
  for (const b of F.bauten) if (b.wund > 0) { b.halt -= b.wund; b.wund = 0; if (b.halt <= 0) faellt(F, b); }
  return F;
}

/** Summe der Kraft einer Seite (Trupps, die noch kommen, zählen mit; wartende gibt es hier nicht). */
export function kraftVon(F, seite, pruef = null) {
  let s = 0;
  for (const u of F.trupps) if (u.seite === seite && u.kraft > 0 && (!pruef || pruef(u))) s += u.kraft;
  return s;
}

/** Wie nah ist der vorderste Angreifer am Sitz? → Kacheln (Luftlinie) oder null */
export function naeheZumSitz(F) {
  let best = null;
  for (const u of F.trupps) if (u.seite === 'a' && lebt(u)) { const d = zuBau(u, F.sitz); if (best === null || d < best) best = d; }
  return best;
}
