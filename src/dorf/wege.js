/* Wegsuche für alle Figuren. Vertrag: ARCHITEKTUR.md 5.4.

   - Gesucht wird auf Kacheln, nur geradeaus (oben, rechts, unten, links) – so schneidet niemand eine Hausecke.
   - Gesperrt ist jede Kachel mit einem Gebäude, das nicht begehbar ist (Mauern, Türme, Häuser, Felder, Gräben).
     Tor, Marktplatz und Blumenbeet sind begehbar.
   - Straßen kosten am wenigsten, deshalb nehmen Figuren lieber die Straße als die Wiese (Zahlen: daten/volk.js).
   - Alles wird gemerkt, bis sich z.rev ändert (siehe geaendert() in kern/zustand.js): die Kostenkarte,
     die zusammenhängenden Gebiete (wer von wo überhaupt wohin kommt) und jeder schon gefundene Weg.
     Ein zweites Mal denselben Weg zu fragen kostet fast nichts – wichtig fürs Schlafen. */

import { KARTE } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { gebaeudeAuf, baufeld } from '../kern/raster.js';
import { VOLK } from '../daten/volk.js';
import { istFluss } from './hafen.js';

const N = KARTE * KARTE;
const merker = new WeakMap();

/* Arbeitsfelder der Suche – für alle Zustände gemeinsam, weil immer nur eine Suche zugleich läuft. */
const kostenBis = new Float32Array(N);     // bisher günstigste Kosten bis zur Kachel
const vorgaenger = new Int16Array(N);      // von welcher Kachel man kam
const marke = new Uint32Array(N);          // in welcher Suche die Kachel zuletzt angefasst wurde
const fertig = new Uint32Array(N);         // in welcher Suche die Kachel abgeschlossen wurde
const haufenWert = new Float32Array(N * 4 + 8);
const haufenOrt = new Int16Array(N * 4 + 8);
let suche = 0, haufenLaenge = 0;

function haufenRein(wert, ort) {
  let i = haufenLaenge++;
  while (i > 0) {
    const eltern = (i - 1) >> 1;
    if (haufenWert[eltern] <= wert) break;
    haufenWert[i] = haufenWert[eltern]; haufenOrt[i] = haufenOrt[eltern];
    i = eltern;
  }
  haufenWert[i] = wert; haufenOrt[i] = ort;
}

function haufenRaus() {
  const ort = haufenOrt[0];
  const wert = haufenWert[--haufenLaenge], letzter = haufenOrt[haufenLaenge];
  let i = 0;
  for (;;) {
    let kind = i * 2 + 1;
    if (kind >= haufenLaenge) break;
    if (kind + 1 < haufenLaenge && haufenWert[kind + 1] < haufenWert[kind]) kind++;
    if (haufenWert[kind] >= wert) break;
    haufenWert[i] = haufenWert[kind]; haufenOrt[i] = haufenOrt[kind];
    i = kind;
  }
  haufenWert[i] = wert; haufenOrt[i] = letzter;
  return ort;
}

/* Kostenkarte und Gebiete eines Zustands (gemerkt bis z.rev sich ändert). */
function hole(z) {
  let m = merker.get(z);
  if (m && m.rev === z.rev) return m;
  const W = VOLK.wegsuche;
  const kosten = new Float32Array(N);       // 0 = gesperrt
  const f = baufeld(z);
  for (let y = 0; y < KARTE; y++) for (let x = 0; x < KARTE; x++) {
    const g = gebaeudeAuf(z, x, y);
    let k;
    if (g) {
      const def = GEBAEUDE[g.typ];
      k = !def.begehbar ? 0 : (def.deko ? W.kostenBeet : W.kostenWeg);
    } else k = (x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) ? W.kostenWiese : W.kostenWildnis;
    if (istFluss(x, y)) k = 0;                // niemand läuft durchs Wasser (dorf/hafen.js)
    kosten[y * KARTE + x] = k;
  }
  const strasse = new Uint8Array(N);        // 1 = hier geht man schnell (Straße, Tor, Marktplatz)
  for (const schluessel in z.wege) {
    const komma = schluessel.indexOf(',');
    const x = +schluessel.slice(0, komma), y = +schluessel.slice(komma + 1);
    if (x >= 0 && y >= 0 && x < KARTE && y < KARTE && kosten[y * KARTE + x] > 0) kosten[y * KARTE + x] = W.kostenWeg;
  }
  let billig = Infinity;
  for (let i = 0; i < N; i++) {
    if (kosten[i] > 0 && kosten[i] <= W.kostenWeg) strasse[i] = 1;
    if (kosten[i] > 0 && kosten[i] < billig) billig = kosten[i];
  }

  /* Gebiete: alle Kacheln, die miteinander verbunden sind, bekommen dieselbe Nummer (0 = gesperrt). */
  const gebiet = new Int16Array(N);
  const stapel = new Int16Array(N);
  let nummer = 0;
  for (let start = 0; start < N; start++) {
    if (kosten[start] === 0 || gebiet[start] !== 0) continue;
    nummer++;
    let hoehe = 0;
    stapel[hoehe++] = start; gebiet[start] = nummer;
    while (hoehe > 0) {
      const i = stapel[--hoehe], x = i % KARTE;
      if (i >= KARTE && kosten[i - KARTE] > 0 && gebiet[i - KARTE] === 0) { gebiet[i - KARTE] = nummer; stapel[hoehe++] = i - KARTE; }
      if (x < KARTE - 1 && kosten[i + 1] > 0 && gebiet[i + 1] === 0) { gebiet[i + 1] = nummer; stapel[hoehe++] = i + 1; }
      if (i < N - KARTE && kosten[i + KARTE] > 0 && gebiet[i + KARTE] === 0) { gebiet[i + KARTE] = nummer; stapel[hoehe++] = i + KARTE; }
      if (x > 0 && kosten[i - 1] > 0 && gebiet[i - 1] === 0) { gebiet[i - 1] = nummer; stapel[hoehe++] = i - 1; }
    }
  }

  m = { rev: z.rev, kosten, strasse, gebiet, billig: billig === Infinity ? 1 : billig, pfade: new Map() };
  merker.set(z, m);
  return m;
}

const drin = (x, y) => x >= 0 && y >= 0 && x < KARTE && y < KARTE;

/* Kern der Suche (A*). Gibt die Kacheln als flache Liste [x0, y0, x1, y1, …] zurück oder null. */
function rechne(m, von, nach) {
  const { kosten, billig } = m;
  const zx = nach % KARTE, zy = (nach / KARTE) | 0;
  suche++;
  haufenLaenge = 0;
  kostenBis[von] = 0; marke[von] = suche; vorgaenger[von] = -1;
  haufenRein(0, von);
  let gefunden = false;
  while (haufenLaenge > 0) {
    const i = haufenRaus();
    if (fertig[i] === suche) continue;
    fertig[i] = suche;
    if (i === nach) { gefunden = true; break; }
    const x = i % KARTE, y = (i / KARTE) | 0, bisher = kostenBis[i];
    for (let r = 0; r < 4; r++) {
      const nx = r === 1 ? x + 1 : r === 3 ? x - 1 : x;
      const ny = r === 0 ? y - 1 : r === 2 ? y + 1 : y;
      if (nx < 0 || ny < 0 || nx >= KARTE || ny >= KARTE) continue;
      const j = ny * KARTE + nx, k = kosten[j];
      if (k === 0 || fertig[j] === suche) continue;
      const neu = bisher + k;
      if (marke[j] === suche && kostenBis[j] <= neu) continue;
      marke[j] = suche; kostenBis[j] = neu; vorgaenger[j] = i;
      /* Schätzung der Reststrecke; der winzige Zuschlag lässt die Suche bei Gleichstand geradeaus aufs Ziel zulaufen */
      const rest = (Math.abs(nx - zx) + Math.abs(ny - zy)) * billig;
      haufenRein(neu + rest * 1.0005, j);
    }
  }
  if (!gefunden) return null;
  let laenge = 0;
  for (let i = nach; i !== -1; i = vorgaenger[i]) laenge++;
  const pfad = new Int16Array(laenge * 2);
  let p = laenge * 2;
  for (let i = nach; i !== -1; i = vorgaenger[i]) { pfad[--p] = (i / KARTE) | 0; pfad[--p] = i % KARTE; }
  return pfad;
}

/* Gemerkter Weg als flaches Zahlenfeld (nicht verändern!) oder null. */
function holePfad(z, vonKx, vonKy, nachKx, nachKy) {
  if (!drin(vonKx, vonKy) || !drin(nachKx, nachKy)) return null;
  const m = hole(z);
  const von = vonKy * KARTE + vonKx, nach = nachKy * KARTE + nachKx;
  if (m.kosten[nach] === 0) return null;                       // Ziel selbst ist gesperrt
  const zielGebiet = m.gebiet[nach];
  if (m.kosten[von] > 0) {
    if (m.gebiet[von] !== zielGebiet) return null;             // kein Weg: getrennte Gebiete, gar nicht erst suchen
  } else {
    /* Start steht auf einer gesperrten Kachel (jemand wurde eingebaut): Er darf heraustreten,
       wenn eine Nachbarkachel zum Gebiet des Ziels gehört. */
    const nachbarn = [vonKy > 0 ? von - KARTE : -1, vonKx < KARTE - 1 ? von + 1 : -1, vonKy < KARTE - 1 ? von + KARTE : -1, vonKx > 0 ? von - 1 : -1];
    if (!nachbarn.some(j => j >= 0 && m.kosten[j] > 0 && m.gebiet[j] === zielGebiet)) return null;
  }
  const schluessel = von * N + nach;
  let pfad = m.pfade.get(schluessel);
  if (pfad === undefined) {
    if (m.pfade.size >= VOLK.wegsuche.merkPfade) m.pfade.clear();
    pfad = von === nach ? Int16Array.of(vonKx, vonKy) : rechne(m, von, nach);
    m.pfade.set(schluessel, pfad);
  }
  return pfad;
}

/** Weg von Kachel zu Kachel: [[x, y], …] einschließlich Start und Ziel – oder null, wenn es keinen gibt.
    Nur begehbare Kacheln, Straßen bevorzugt, Mauern sperren, ein Tor lässt durch. Das Ziel muss begehbar sein;
    der Start darf ausnahmsweise gesperrt sein (wer eingebaut wurde, tritt heraus). */
export function findeWeg(z, vonKx, vonKy, nachKx, nachKy) {
  const pfad = holePfad(z, vonKx, vonKy, nachKx, nachKy);
  if (!pfad) return null;
  const aus = [];
  for (let i = 0; i < pfad.length; i += 2) aus.push([pfad[i], pfad[i + 1]]);
  return aus;
}

/** Derselbe Weg als flache Liste [x0, y0, x1, y1, …] (eigene Kopie, darf in den Spielzustand) – oder null. */
export function findeWegFlach(z, vonKx, vonKy, nachKx, nachKy) {
  const pfad = holePfad(z, vonKx, vonKy, nachKx, nachKy);
  return pfad ? Array.from(pfad) : null;
}

/** Kommt man von der einen Kachel zur anderen? Kostet fast nichts (keine Suche). */
export function erreichbar(z, vonKx, vonKy, nachKx, nachKy) {
  if (!drin(vonKx, vonKy) || !drin(nachKx, nachKy)) return false;
  const m = hole(z);
  const a = m.gebiet[vonKy * KARTE + vonKx];
  return a !== 0 && a === m.gebiet[nachKy * KARTE + nachKx];
}

/** Dürfen Figuren auf die Kachel? (wie begehbar() im Raster, nur aus der gemerkten Karte) */
export function istBegehbar(z, kx, ky) { return drin(kx, ky) && hole(z).kosten[ky * KARTE + kx] > 0; }

/** Geht man hier schnell? (Straße, Tor, Marktplatz) */
export function istStrasse(z, kx, ky) { return drin(kx, ky) && hole(z).strasse[ky * KARTE + kx] === 1; }
