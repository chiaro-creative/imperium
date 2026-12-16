/* Die Städte auf dem Raster (KONZEPT 15.3):
     stadtVon({ saat, volk, merkmale, seiten })  die feste Stadt eines fremden Volks
     bautenVomDorf(z, …)                         das eigene Dorf als Liste von Bauten für die Rechnung

   Eine fremde Stadt hängt nur von der Saat des Spielstands, dem Volk und seinen vier Seiten ab: Wer den Späher schickt,
   sieht genau die Stadt, vor der die Armee später steht. Die Seiten sind Bauten, keine Zuschläge:
     schwach   kein Turm, ein ausgebessertes Stück Mauer, wenig Wachen
     normal    ein Turm am Tor
     stark     zwei Türme, dickere Mauer, ein Graben davor, mehr Wachen
   Nach einer Niederlage baut das Volk seine Mauern um (welt.js seitenNr): Die Häuser bleiben, die Seiten wechseln.

   Form der Stadt: { volk, bauweise, lage (wo die Wachen stehen), stein, innen (Uint8Array, 1 = innerhalb), rand { n, o, s, w } (Außenkante der Mauer in
     Kacheln), tore { seite: [x, y] }, bauten [{ id, typ, art, x, y, b, t, halt, turm?, seite?, schwach?, bild? }],
     wachen [{ seite | null, anteil, x, y, arten }], haende, sitz (Bau) }
   bild = Name der Zeichnung in grafik/kampfvoelker.js, wenn der Bau kein Gebäude aus dem Dorf ist. */

import { KARTE } from '../kern/konstanten.js';
import { festerZufall } from '../kern/zufall.js';
import { WELT } from '../daten/welt.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { BAUWEISEN, BAUWEISE_VON, HAENDE, LAGE_FEST } from '../daten/staedte.js';
import { neuesFeld, neuerTrupp, wegZumSitz, mitteVon } from './stadtkampf.js';

const N = KARTE, MITTE = 26, R0 = 16, R1 = 35;
const SEITEN = ['n', 'o', 's', 'w'];
/** Mauerring einer fremden Stadt in Kacheln und die Mitte ihrer Tore. */
export const STADT_RING = { x0: R0, y0: R0, x1: R1, y1: R1, mitte: MITTE };

function saatAus(text, saat) {
  let h = (saat | 0) ^ 0x51ed27;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h | 0;
}

/* Die Kacheln des Rings je Bauweise: 'ecken' schrägt die Ecken um 3 ab, 'rund' um 5 (als Treppe, damit er dicht ist). */
function ringKacheln(form) {
  const aus = [], k = form === 'ecken' ? 3 : form === 'rund' ? 5 : 0, drin = new Uint8Array(N * N);
  const innerhalb = (x, y) => {
    if (x < R0 || x > R1 || y < R0 || y > R1) return false;
    const ex = Math.min(x - R0, R1 - x), ey = Math.min(y - R0, R1 - y);
    return ex + ey >= k;
  };
  for (let y = R0; y <= R1; y++) for (let x = R0; x <= R1; x++) {
    if (!innerhalb(x, y)) continue;
    let rand = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (!innerhalb(x + dx, y + dy)) rand = true;
    if (rand) aus.push([x, y]); else drin[y * N + x] = 1;
  }
  return { ring: aus, innen: drin };
}

const TOR = { n: [MITTE, R0], s: [MITTE, R1], w: [R0, MITTE], o: [R1, MITTE] };
/* Türme innen neben dem Tor (2 × 2), der erste steht auch an einer normalen Seite */
const TURM = {
  n: [[MITTE + 2, R0 + 1], [MITTE - 3, R0 + 1]], s: [[MITTE - 3, R1 - 2], [MITTE + 2, R1 - 2]],
  w: [[R0 + 1, MITTE - 3], [R0 + 1, MITTE + 2]], o: [[R1 - 2, MITTE + 2], [R1 - 2, MITTE - 3]]
};
const seiteVonKachel = (x, y) => { const dx = x - MITTE, dy = y - MITTE; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'o' : 'w') : (dy > 0 ? 's' : 'n'); };

/** Wer kämpft in der Stadt? Arten je Merkmal, in fester Reihenfolge. */
function arten(merkmale) {
  const a = ['krieger', 'krieger', 'schuetze', 'krieger'];
  if (merkmale.includes('bogen')) a[1] = 'schuetze';
  if (merkmale.includes('phalanx')) { a[0] = 'phalanx'; a[3] = 'phalanx'; }
  if (merkmale.includes('reiter')) a[3] = 'reiter';
  if (merkmale.includes('streitwagen')) a[0] = 'streitwagen';
  return a;
}

/** Die feste Stadt eines Volks. seiten = { n, o, s, w } mit 0,8 / 1 / 1,2 (Spielstand: w.voelker[id].seiten). */
/** Wo stehen die Wachen dieser Stadt? → 'verteilt' | 'bewacht' | 'leibwache' (WELT.stadt.lagen). Hängt an Saat, Volk und
    Seiten: bleibt also gleich, bis das Volk nach einer Niederlage umbaut. */
export function lageVon(saat, volk, seiten) {
  if (LAGE_FEST[volk]) return LAGE_FEST[volk];
  const h = saatAus('wachen-' + volk + SEITEN.map(s => seiten[s] ?? 1).join(), saat), alle = Object.keys(WELT.stadt.lagen);
  return alle[Math.floor(festerZufall(h)() * alle.length)];
}

export function stadtVon({ saat = 1, volk = 'etrusker', merkmale = [], seiten = {}, lage = null } = {}) {
  const S = WELT.stadt, H = S.halt, weise = BAUWEISE_VON[volk] || 'italisch', W = BAUWEISEN[weise];
  const rnd = festerZufall(saatAus(volk, saat));
  const stein = merkmale.includes('mauern'), lager = W.ring === 'lager';
  const { ring, innen } = ringKacheln(lager ? 'rund' : W.ring);
  const bauten = [], belegt = new Set();
  let id = 1;
  const art = f => (seiten[f] < 1 ? 'schwach' : seiten[f] > 1 ? 'stark' : 'normal');
  const setze = (b) => {
    for (let y = b.y; y < b.y + b.t; y++) for (let x = b.x; x < b.x + b.b; x++) belegt.add(x + ',' + y);
    bauten.push({ id: id++, ...b });
    return bauten[bauten.length - 1];
  };
  const passt = (x, y, b, t) => {
    for (let j = y; j < y + t; j++) for (let i = x; i < x + b; i++) if (!innen[j * N + i] || belegt.has(i + ',' + j)) return false;
    return true;
  };
  /* Sitz des Anführers */
  const sx = 24 + W.sitz[0], sy = 24 + W.sitz[1];
  const sitz = setze({ typ: 'forum', art: 'sitz', x: sx, y: sy, b: 4, t: 4, halt: H.forum * S.sitzHalt, bild: 'sitz' });
  /* Mauerring mit Toren */
  const wand = stein ? 'steinmauer' : 'palisade';
  for (const f of SEITEN) {
    const [x, y] = TOR[f], a = art(f);
    if (!lager) setze({ typ: 'tor', art: 'tor', x, y, b: 1, t: 1, seite: f, halt: H.tor * (stein ? 1.5 : 1) * S.seitenHalt[a], schwach: a === 'schwach' });
    else belegt.add(x + ',' + y);
  }
  for (const [x, y] of ring) {
    if (belegt.has(x + ',' + y)) continue;
    const f = seiteVonKachel(x, y), a = art(f), nah = Math.abs(x - MITTE) <= 3 || Math.abs(y - MITTE) <= 3;
    if (lager && (Math.abs(x - MITTE) === 1 || Math.abs(y - MITTE) === 1) && a !== 'stark') continue;   // Lager: offene Wege
    const morsch = a === 'schwach' && nah;
    setze({ typ: morsch ? 'palisade' : wand, art: 'mauer', x, y, b: 1, t: 1, seite: f, schwach: morsch, halt: (morsch ? H.palisade : H[wand]) * S.seitenHalt[a] });
  }
  /* Türme und Gräben */
  for (const f of SEITEN) {
    const a = art(f), zahl = a === 'stark' ? 2 : a === 'normal' ? 1 : 0;
    for (let i = 0; i < zahl; i++) { const [x, y] = TURM[f][i]; setze({ typ: 'wachturm', art: 'turm', x, y, b: 2, t: 2, seite: f, halt: H.wachturm, turm: WELT.verteidigung.turm * S.stadtTurm }); }
    if (a !== 'stark') continue;
    for (let q = -3; q <= 3; q++) {
      const x = f === 'w' ? R0 - 2 : f === 'o' ? R1 + 2 : MITTE + q, y = f === 'n' ? R0 - 2 : f === 's' ? R1 + 2 : MITTE + q;
      setze({ typ: 'graben', art: 'graben', x, y, b: 1, t: 1, seite: f, halt: 1 });
    }
  }
  /* Die Plätze aller möglichen Türme bleiben frei: Baut das Volk seine Mauern um, stehen die Häuser trotzdem, wo sie waren. */
  for (const f of SEITEN) for (const [x, y] of TURM[f]) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) belegt.add((x + i) + ',' + (y + j));
  /* Straßen von den Toren zum Sitz bleiben frei */
  for (let i = R0 + 1; i < R1; i++) { belegt.add(MITTE + ',' + i); belegt.add(i + ',' + MITTE); }
  /* Kernmauer um den Sitz: ein Ring mit vier Durchgängen, einer davon zugemauert */
  if (W.kern) {
    const zu = Math.floor(rnd() * 4);
    for (let i = -2; i <= 5; i++) for (const [x, y, s] of [[sx + i, sy - 2, 0], [sx + 5, sy + i, 1], [sx + i, sy + 5, 2], [sx - 2, sy + i, 3]]) {
      if (bauten.some(b => b.x === x && b.y === y && b.art !== 'graben')) continue;
      const offen = (s === 0 || s === 2 ? x === MITTE : y === MITTE) && s !== zu;
      if (offen) continue;
      setze({ typ: wand, art: 'mauer', x, y, b: 1, t: 1, halt: H[wand] * 0.6, kern: true });
    }
  }
  /* Häuser: in die vier Viertel, die großen zuerst; jedes Volk und jede Saat anders, dann für immer fest */
  const plaetze = [];
  for (let y = R0 + 1; y < R1 - 1; y++) for (let x = R0 + 1; x < R1 - 1; x++) plaetze.push([x, y, rnd()]);
  plaetze.sort((a, b) => a[2] - b[2]);
  const wunsch = [['blickfang', 4, 4, 1], ['haus', 3, 3, 5], ['lager', 3, 3, 1], ['taverne', 2, 2, 1], ['schmied', 2, 2, 1], ['baeckerei', 2, 2, 2], ['muehle', 2, 2, 1]];
  for (const [typ, b, t, n] of wunsch) {
    let k = 0;
    for (const [x, y] of plaetze) {
      if (k >= n) break;
      if (!passt(x - 0, y, b, t)) continue;
      /* ein schmaler Gang bleibt zwischen den Häusern */
      let eng = false;
      for (let j = y - 1; j <= y + t && !eng; j++) for (let i = x - 1; i <= x + b; i++) if (belegt.has(i + ',' + j) && bauten.some(h => h.art === 'haus' && i >= h.x && i < h.x + h.b && j >= h.y && j < h.y + h.t)) { eng = true; break; }
      if (eng) continue;
      setze({ typ: typ === 'blickfang' ? 'haus' : typ, art: 'haus', x, y, b, t, halt: typ === 'lager' ? H.lager : H.haus, ...(typ === 'blickfang' ? { bild: 'blickfang' } : {}) });
      k++;
    }
  }
  /* Wachen: je Seite nach ihrer Stärke, ein Viertel als Leibwache am Sitz */
  const wer = arten(merkmale), wachen = [], lg = S.lagen[lage] ? lage : lageVon(saat, volk, seiten), L = S.lagen[lg];
  let summe = 0;
  for (const f of SEITEN) summe += L.wachen[art(f)];
  for (const f of SEITEN) {
    const [x, y] = TOR[f], d = { n: [0, 1], s: [0, -1], w: [1, 0], o: [-1, 0] }[f];
    wachen.push({ seite: f, anteil: (1 - L.leibwache) * L.wachen[art(f)] / summe, x: x + 0.5 + d[0] * 3, y: y + 0.5 + d[1] * 3, arten: wer });
  }
  const ele = merkmale.includes('elefanten');
  for (const [i, [x, y]] of [[sx + 2, sy - 1], [sx + 5, sy + 2], [sx + 2, sy + 5], [sx - 1, sy + 2]].entries()) {
    wachen.push({ seite: null, anteil: L.leibwache / 4, x, y, arten: ele && i % 2 ? ['elefant', 'krieger'] : wer });
  }
  const rand = { n: R0, w: R0, s: R1 + 1, o: R1 + 1 };
  return { volk, bauweise: weise, stein, innen, rand, tore: TOR, bauten, wachen, lage: lg, haende: HAENDE[volk] ?? 0.8, sitz, merkmale: [...merkmale], seiten: { ...seiten } };
}

/** Welchen Weg nimmt ein Angriff von dieser Seite, und was steht dort? (für den Planer; rechnet wie der Kampf)
    → { weg: [{ x, y }], graben (bool), tor (bool), mauer (Mauerstücke, die fallen müssen), tuerme (die den Weg treffen), haeuser } */
export function wegInDieStadt(stadt, seite) {
  const S = WELT.stadt, F = neuesFeld(stadt.bauten, { rnd: () => 0.5, innen: stadt.innen, sektoren: true });
  const d = { n: [0, -1], s: [0, 1], w: [-1, 0], o: [1, 0] }[seite], r = stadt.rand[seite];
  const x = d[0] ? r + d[0] * 7 : MITTE + 0.5, y = d[1] ? r + d[1] * 7 : MITTE + 0.5;
  neuerTrupp(F, { seite: 'a', sektor: seite, kraft: S.mass, x, y });
  const weg = wegZumSitz(F, x, y, seite), aus = { weg: weg.map(k => ({ x: k.x, y: k.y })), graben: false, tor: false, mauer: 0, tuerme: 0, haeuser: 0 };
  for (const k of weg) {
    if (F.boden[k.y * N + k.x] === 1) aus.graben = true;
    if (!k.bau) continue;
    if (k.bau.art === 'tor') aus.tor = true; else if (k.bau.art === 'mauer') aus.mauer++; else if (k.bau.art === 'haus') aus.haeuser++;
  }
  for (const b of F.tuerme) { const m = mitteVon(b); if (weg.some(k => Math.hypot(k.x + 0.5 - m.x, k.y + 0.5 - m.y) <= S.turmWeit)) aus.tuerme++; }
  return aus;
}

/** Das Dorf des Spielers als Bauten für die Rechnung. Baustellen und Deko zählen nicht; Beschädigtes liegt schon in
    Trümmern (halt 0: es steht nicht im Weg und wird nicht noch einmal geplündert). */
export function bautenVomDorf(z) {
  const H = WELT.stadt.halt, V = WELT.verteidigung, aus = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || def.deko || g.status === 'bau') continue;
    const b = { id: g.id, typ: g.typ, x: g.x, y: g.y, b: def.b, t: def.t, halt: 0 };
    if (g.typ === 'forum') { b.art = 'sitz'; b.halt = H.forum * (1 + 0.15 * ((z.forum.stufe || 1) - 1)); }
    else if (g.typ === 'tor') { b.art = 'tor'; b.halt = H.tor; }
    else if (g.typ === 'wachturm' || g.typ === 'balliste') { b.art = 'turm'; b.halt = H[g.typ]; b.turm = V.turm * stufenWert(def, g.stufe, 'turm', 1); if (g.typ === 'balliste') b.weit = WELT.stadt.ballisteWeit; }
    else if (g.typ === 'graben') { b.art = 'graben'; b.halt = 1; }
    else if (g.typ === 'fallen') { b.art = 'falle'; b.halt = 1; }
    else if (def.mauer) { b.art = 'mauer'; b.halt = g.typ === 'steinmauer' ? (stufenWert(def, g.stufe, 'verstaerkt', false) ? H.verstaerkt : H.steinmauer) : H.palisade; }
    else { b.art = 'haus'; b.halt = g.typ === 'lager' ? H.lager : def.feld ? H.feld : H.haus; if (def.begehbar || def.feld) b.begehbar = true; }
    if (g.schaden > 0 && b.art !== 'sitz') b.halt = 0;
    aus.push(b);
  }
  /* Im eigenen Dorf halten Mauern mehr aus, und ein Tor ist so fest wie die Mauer, in der es steht (etwas weniger). */
  const mauern = aus.filter(b => b.art === 'mauer' && b.halt > 0).map(b => [b, b.halt]);
  for (const b of aus) if (b.art === 'tor' && b.halt > 0) {
    let fest = 0;
    for (const [m, h] of mauern) if (Math.abs(m.x - b.x) <= 1 && Math.abs(m.y - b.y) <= 1) fest = Math.max(fest, h);
    b.halt = Math.max(b.halt, fest * WELT.stadt.torAnteil);
  }
  for (const b of aus) if (b.art === 'mauer' || b.art === 'tor') b.halt *= WELT.stadt.dorfMauer;
  return aus;
}
