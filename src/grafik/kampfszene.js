/* Die Kampfszene: Man sieht, wie die eigene Armee eine fremde Siedlung angreift (KONZEPT 6.4 und 13.5).

   Die Szene rechnet NICHTS vom Kampf selbst – wer gewinnt und wie viele fallen, kommt aus welt/kampf.js (Gefecht).
   Sie zeigt nur, was die Oberfläche (ui/kampfschirm.js) meldet:
     neueSzene(vorlage, lage, saat, optionen)  baut die Siedlung und stellt alle Gruppen und Verteidiger auf
     szeneStart(S)                    der Angriff beginnt (Vorhut und Hauptheer marschieren auf ihr Tor zu)
     szeneSoll(S, soll, gegner)       so viele Figuren sollen noch stehen: soll = { vorhut, haupt, reserve }, gegner = Zahl
                                      (die Szene lässt genau die übrigen fallen, nie mehr, nie weniger)
     szeneReserve(S)                  die Reserve am Rand ihrer Seite stürmt los
     szeneEreignis(S, code)           Ereignis der Runde (Pfeilhagel, Tor bricht, Rammbock, Katapult …) → Seite oder null
     szeneEnde(S, 'sieg' | 'niederlage' | 'rueckzug')
     szeneSchritt(S, dt)              bewegt alles um dt Sekunden
     zeichneSzene(c, S, B, H, t)      malt ein Bild (B, H = Leinwand in Gerätepixeln)
     szeneZiehe(S, dx, dy)            verschiebt das Bild (Weltpixel); szeneSpringe(S, gruppe) fährt zu einer Front
     szeneFrontSichtbar(S, seite, B, H)  ob die Front dieser Seite gerade im Bild ist

   Die Siedlung liegt in der Mitte: Mauerring (Stein mit Türmen am Tor bei Merkmal „mauern“, sonst Palisade) mit einem
   Tor an jeder Seite, innen Häuser, Halle und Blickfang im Look des Volks (grafik/kampfvoelker.js), zwei Straßen
   kreuzen sich in der Mitte. Sie ist ein eigener kleiner Spielzustand aus den Gebäuden des Spiels – so zeichnen
   Boden, Schatten und Licht wie im Dorf. Boden und Schatten liegen fertig in einem Puffer (einmal gemalt).

   Jede Gruppe kämpft an ihrer Seite (n, o, s, w). Damit die Kampf-Regeln nur einmal geschrieben sind, rechnet jede
   Figur in einem „Front-Raster“ wie die alte Szene: x läuft von außen auf das Tor zu (Mauer bei x = 9 Kacheln, innen
   ab 10), y quer dazu (Tor bei y = 5 Kacheln + 21). welt(seite, x, y) dreht das an die richtige Seite des Rings.
   Maße: Mauerring Kachel 19 bis 33, Tore bei 26; sichtbar sind wie bisher mindestens 12 × 6 Kacheln.

   Überfall auf das eigene Dorf (KONZEPT 13.6, lage.ueberfall aus welt.beginneUeberfall): Die Szene zeigt das echte Dorf
   des Spielers (eine Kopie seiner Gebäude und Straßen, an ihren Plätzen). findeEingang sucht die Stelle, auf die die
   Angreifer zulaufen: ein Tor auf ihrer Seite (sonst ein anderes Tor), bei offenem Ring die Lücke. Das Front-Raster
   wird für diese Szene an diese Stelle gelegt (S.geo: Mauerlinie und Mitte des Eingangs), sonst läuft alles wie beim
   Angriff. Die Rollen sind getauscht: „e“ sind jetzt die Angreifer (eine Gruppe 'haupt', gezeichnet im Look ihres
   Volks), „g“ die eigenen Soldaten und die Miliz (Dorf-Figuren mit Werkzeug). Türme und Ballisten in der Nähe schießen,
   Fallen schnappen zu, wenn ein Angreifer darüber läuft. szeneMiliz = „Alle an die Mauer“, szeneEnde(S, 'gehalten' |
   'gepluendert' | 'haeuser', { brennt: [Gebäude-IDs] }) = Flucht oder Plünderung (Säcke vom Lager, Feuer). */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { neuerZustand, erzeugeGebaeude, geaendert } from '../kern/zustand.js';
import { festerZufall } from '../kern/zufall.js';
import { PAL } from './palette.js';
import { holeSpriteFuer, spriteArt } from './sprites/register.js';
import { zeichneBoden, naturObjekte } from './boden.js';
import { zeichneSchatten, zeichneLicht } from './licht.js';
import { zeichneFigur, zeichneFigurBau } from './figuren.js';
import { zeichneFeind, zeichneEigenenReiter, zeichneRammbock, zeichneKatapult, halbeBreite } from './kampffiguren.js';
import { lookVon, dachBild, turmBild, kreisBau, zeichneBanner } from './kampfvoelker.js';

const K = KACHEL;
const MITTE = 26, R0 = 19, R1 = 33;                    // Mauerring in Kacheln
const WX0 = 9 * K, WX1 = 10 * K, TY = 5 * K + 21;      // Front-Raster: Mauer außen / innen, Fußlinie im Tor
const lx = sx => sx * K, ly = sy => sy * K;
export const SZENE = { kernB: 12 * K, kernH: 6 * K, ring: [R0, R1], mitte: MITTE };

const SEITEN = ['n', 'o', 's', 'w'];
/* aussen = Richtung nach draußen, wand = Außenkante der Mauer (Weltpixel), vor/nach = zusätzlicher Abstand vor und
   hinter der Mauer (im Norden verdeckt die hohe Mauer sonst die Figuren dicht davor). */
const SEITE = {
  w: { aussen: [-1, 0], wand: R0 * K, vor: 0, nach: 0, richtung: [0, 1, 2, 3] },
  o: { aussen: [1, 0], wand: (R1 + 1) * K, vor: 4, nach: 0, richtung: [0, 2, 1, 3] },
  n: { aussen: [0, -1], wand: R0 * K, vor: 40, nach: 6, richtung: [2, 3, 0, 1] },
  s: { aussen: [0, 1], wand: (R1 + 1) * K, vor: 8, nach: 30, richtung: [2, 0, 3, 1] }
};
/* Wo das Front-Raster in der Welt liegt: Außenkante der Mauer je Seite und Mitte des Tors (quer). Beim Angriff fest
   (Ring 19 … 33, Tore bei 26); beim Überfall auf das eigene Dorf legt S.geo es an den Eingang des Dorfs. Jede
   Funktion, die eine Szene bekommt, stellt GEO mit geo(S) ein (es läuft immer nur eine Szene). */
const GEO_FEST = { wand: { w: SEITE.w.wand, o: SEITE.o.wand, n: SEITE.n.wand, s: SEITE.s.wand }, querWO: MITTE * K + 21, querNS: MITTE * K + 16 };
let GEO = GEO_FEST;
function geo(S) { GEO = (S && S.geo) || GEO_FEST; }

const FIGUREN_HOECHSTENS = 30, GEGNER_HOECHSTENS = 30;
const GEHEN = 44, LAUFEN = 74;                         // Weltpixel je Sekunde

/** Größter ganzer Zoom (Gerätepixel je Weltpixel), bei dem mindestens 12 × 6 Kacheln zu sehen sind. */
export function szeneZoom(B, H) { return Math.max(1, Math.floor(Math.min(B / SZENE.kernB, H / SZENE.kernH))); }

/* ------------------------------------------------------------------ Front-Raster → Welt */

function tiefe(G, dpx) {
  if (dpx >= 0) return dpx + G.vor;
  if (dpx <= -K) return dpx - G.nach;
  const a = -dpx / K;
  return G.vor * (1 - a) + (-K - G.nach) * a;
}
function lokalAusTiefe(seite, d) {
  const G = SEITE[seite];
  let dpx;
  if (d >= G.vor) dpx = d - G.vor;
  else if (d <= -K - G.nach) dpx = d + G.nach;
  else dpx = -K * (G.vor - d) / (G.vor + K + G.nach);
  return WX0 - dpx;
}
/** Punkt im Front-Raster einer Seite → Weltpixel [x, y]. */
export function welt(seite, x, y) {
  const G = SEITE[seite], d = tiefe(G, WX0 - x), q = y - TY;
  if (G.aussen[0]) return [GEO.wand[seite] + G.aussen[0] * d, GEO.querWO + q];
  return [GEO.querNS + q, GEO.wand[seite] + G.aussen[1] * d];
}
/** Weltpixel → Punkt im Front-Raster einer Seite (Umkehrung von welt). */
function lokal(seite, wx, wy) {
  const G = SEITE[seite];
  if (G.aussen[0]) return [lokalAusTiefe(seite, (wx - GEO.wand[seite]) * G.aussen[0]), wy - GEO.querWO + TY];
  return [lokalAusTiefe(seite, (wy - GEO.wand[seite]) * G.aussen[1]), wx - GEO.querNS + TY];
}
/** Richtung im Front-Raster (2 = aufs Tor zu) → Blickrichtung im Bild. */
const weltRichtung = (seite, r) => SEITE[seite].richtung[r];
/** Verschiebung (dx aufs Tor zu, dy quer) → Weltpixel. */
function weltSchub(seite, dx, dy) {
  const a = SEITE[seite].aussen;
  return a[0] ? [-a[0] * dx, dy] : [dy, -a[1] * dx];
}

/* ------------------------------------------------------------------ Siedlung */

const TURM_PLAETZE = {
  n: [[24, R0], [27, R0]], s: [[24, R1 - 1], [27, R1 - 1]],
  /* links und rechts ragen die hohen Türme nach oben: der untere steht weiter weg, sonst verdeckt er Tor und Weg */
  w: [[R0, 22], [R0, 30]], o: [[R1 - 1, 22], [R1 - 1, 30]]
};
const TOR_PLATZ = { n: [MITTE, R0], s: [MITTE, R1], w: [R0, MITTE], o: [R1, MITTE] };
const HALLE = [28, 21], BLICKFANG = [28, 28];

/** Baut die fremde Siedlung als kleinen Spielzustand. → { z, tore { seite: Gebäude }, tuerme { seite: [Gebäude] },
    haeuser [Gebäude], bauten [{ art, x, y }] (eigene Zeichnungen), stein } */
export function baueSiedlung(vorlage, lage, saat, look) {
  const z = neuerZustand(saat);
  z.gebaeude = []; z.einwohner = []; z.wege = {};
  z.forum.stufe = 7;                                   // großes, freies Feld: Platz für alle vier Fronten
  if (vorlage?.zeit) z.zeit.takt = vorlage.zeit.takt;
  const stein = (lage.merkmale || []).includes('mauern');
  const b = (typ, x, y) => erzeugeGebaeude(z, typ, x, y, 'aktiv');
  const belegt = new Set();
  const tuerme = { n: [], o: [], s: [], w: [] }, tore = {};
  if (stein) for (const s of SEITEN) for (const [x, y] of TURM_PLAETZE[s]) {
    tuerme[s].push(b('wachturm', x, y));
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) belegt.add((x + dx) + ',' + (y + dy));
  }
  for (const s of SEITEN) belegt.add(TOR_PLATZ[s].join(','));
  const mauer = stein ? 'steinmauer' : 'palisade';
  for (let i = R0; i <= R1; i++) for (const [x, y] of [[i, R0], [i, R1], [R0, i], [R1, i]]) {
    const k = x + ',' + y;
    if (belegt.has(k)) continue;
    belegt.add(k);
    b(mauer, x, y);
  }
  for (const s of SEITEN) tore[s] = b('tor', ...TOR_PLATZ[s]);
  const haeuser = [b('haus', 21, 21), b('haus', 21, 29)];
  const bauten = [];
  const [halle, blick] = look.bauten;
  if (halle === 'forum') haeuser.push(b('forum', ...HALLE));
  else bauten.push({ art: halle, x: HALLE[0] * K, y: HALLE[1] * K });
  if (blick === 'zypressen') {
    haeuser.push(b('brunnen', 29, 29));
    for (const [x, y] of [[28, 28], [31, 28], [28, 31], [31, 31]]) b('zypresse', x, y);
  } else bauten.push({ art: blick, x: BLICKFANG[0] * K, y: BLICKFANG[1] * K });
  for (const [x, y] of [[24, 21], [21, 24], [24, 31], [31, 24]]) if (!belegt.has(x + ',' + y)) b('busch', x, y);
  for (let i = 4; i <= 48; i++) { z.wege[i + ',' + MITTE] = 1; z.wege[MITTE + ',' + i] = 1; }
  geaendert(z);
  return { z, tore, tuerme, haeuser, bauten, stein };
}

/* ------------------------------------------------------------------ Aufstellung */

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

/** Die Gruppen aus G.lage: { name: { trupps, formation, seite } }. Alte Lage ohne Gruppen: Hauptheer + Reserve. */
export function gruppenAusLage(lage) {
  const aus = {};
  const seite = SEITEN.includes(lage.zugewandt) ? lage.zugewandt : 'w';
  if (lage.gruppen) {
    for (const name of ['vorhut', 'haupt', 'reserve']) {
      const g = lage.gruppen[name];
      if (!g || !g.trupps || !Object.values(g.trupps).some(n => n > 0)) continue;
      aus[name] = { trupps: { ...g.trupps }, formation: g.formation || 'linie', seite: SEITEN.includes(g.seite) ? g.seite : seite };
    }
  } else {
    if (lage.vorhut && Object.values(lage.vorhut).some(n => n > 0)) aus.haupt = { trupps: { ...lage.vorhut }, formation: lage.formation || 'linie', seite };
    if (lage.reserve && Object.values(lage.reserve).some(n => n > 0)) aus.reserve = { trupps: { ...lage.reserve }, formation: lage.formation || 'linie', seite };
  }
  return aus;
}

/** Wie viele Figuren je Gruppe und Einheit: Fußvolk und Reiter im Verhältnis (zusammen höchstens 30),
    Rammböcke und Katapulte je eine Figur (höchstens zwei je Gruppe). → { gruppe: { einheit: zahl } } */
export function figurenJeGruppe(gruppen, hoechstens = FIGUREN_HOECHSTENS) {
  let fuss = 0;
  for (const n in gruppen) for (const id in gruppen[n].trupps) if (id !== 'rammbock' && id !== 'katapult') fuss += Math.max(0, gruppen[n].trupps[id] || 0);
  const faktor = fuss ? Math.min(1, hoechstens / fuss) : 1;
  const aus = {};
  for (const n in gruppen) {
    aus[n] = {};
    for (const id in gruppen[n].trupps) {
      const t = Math.max(0, Math.floor(gruppen[n].trupps[id] || 0));
      if (!t) continue;
      aus[n][id] = id === 'rammbock' || id === 'katapult' ? Math.min(2, t) : Math.max(1, Math.round(t * faktor));
    }
  }
  return aus;
}

/** Verteidiger je Front: { seite: { nah, schuetzen, besondere: [art] } } aus Stärke und Merkmalen. */
export function verteidigerPlan(lage, fronten, gewichte) {
  const merkmale = lage.merkmale || [];
  const zahl = Math.max(6, Math.min(GEGNER_HOECHSTENS, Math.round((lage.gegner || 10) / 2.2)));
  const summe = fronten.reduce((s, f) => s + (gewichte[f] || 1), 0) || 1;
  const aus = {};
  let rest = zahl;
  fronten.forEach((f, i) => {
    const n = i === fronten.length - 1 ? rest : Math.max(3, Math.round(zahl * (gewichte[f] || 1) / summe));
    rest -= n;
    const schuetzen = Math.round(n * (merkmale.includes('bogen') ? 0.5 : 0.3));
    let nah = n - schuetzen;
    const besondere = [];
    if (merkmale.includes('elefanten')) for (let k = 0; k < (nah > 8 ? 2 : 1) && nah > 2; k++) { besondere.push('elefant'); nah--; }
    if (merkmale.includes('streitwagen')) for (let k = 0, m = Math.max(1, Math.min(3, Math.round(nah * 0.25))); k < m && nah > 2; k++) { besondere.push('streitwagen'); nah--; }
    if (merkmale.includes('reiter')) for (let k = 0, m = Math.max(1, Math.round(nah * 0.35)); k < m && nah > 1; k++) { besondere.push('reiter'); nah--; }
    aus[f] = { nah, schuetzen, besondere, fuss: merkmale.includes('phalanx') ? 'phalanx' : 'krieger' };
  });
  return aus;
}

/** Baut die Szene. vorlage = Spielzustand des Spielers (Jahreszeit, Tageszeit), lage = G.lage aus welt.beginneGefecht:
    { volk, merkmale, gegner (Stärke), gruppen { name: { trupps, formation, seite } }, zugewandt, … }.
    optionen.siedlung = fertige Siedlung (Form wie baueSiedlung) statt der gebauten – für den Überfall aufs eigene Dorf. */
export function neueSzene(vorlage, lage, saat = 1, optionen = {}) {
  if (lage && lage.ueberfall) return neueUeberfallSzene(vorlage, lage, saat);
  geo(null);
  const zufall = festerZufall(saat);
  const look = lookVon(lage.volk);
  const ort = optionen.siedlung || baueSiedlung(vorlage, lage, saat, look);
  const gruppen = gruppenAusLage(lage);
  const S = {
    ...ort, look, zufall, gruppen: {}, phase: 'aufmarsch', ausgang: null, zeit: 0,
    offen: { n: false, o: false, s: false, w: false }, schaden: new Set(),
    einheiten: [], pfeile: [], steine: [], funken: [], staub: [], marken: [], rauch: [], qualm: [], fahne: null, salve: null,
    soll: {}, sollG: 0, fallPause: 0, nr: 1, rammBruch: {}, torStoss: {}, katapultTurm: {}, kamera: { x: 0, y: 0, zx: null, zy: null }, puffer: null
  };
  const neu = (seite, front, einheit, sx, sy, mehr) => {
    const u = {
      id: S.nr++, seite, front, einheit, gruppe: null, rolle: 'soldat', aussehen: Math.floor(zufall() * 8),
      fern: einheit === 'bogenschuetze' || einheit === 'schuetze', belagerung: einheit === 'rammbock' || einheit === 'katapult',
      x: lx(sx), y: ly(sy), slotX: lx(sx), slotY: ly(sy), richtung: seite === 'e' ? 2 : 1, aktion: 'steht', stand: 'bereit', reserve: false,
      kontakt: false, hieb: zufall() * 0.6, hiebZeit: 0, schuss: 0.4 + zufall() * 1.6, fall: 0, takt: zufall() * 6, seitlich: 2, ...mehr
    };
    u.breite = halbeBreite(u.art || einheit);
    S.einheiten.push(u);
    return u;
  };

  /* --- eigene Gruppen --- */
  const zahlen = figurenJeGruppe(gruppen);
  const tiefsteJeSeite = {};
  for (const name of ['vorhut', 'haupt', 'reserve']) {
    const g = gruppen[name];
    if (!g) continue;
    const liste = [];
    for (const id in zahlen[name]) for (let i = 0; i < zahlen[name][id]; i++) liste.push(id);
    const nah = liste.filter(id => id !== 'bogenschuetze' && id !== 'rammbock' && id !== 'katapult');
    const fern = liste.filter(id => id === 'bogenschuetze');
    const ramm = liste.filter(id => id === 'rammbock'), kata = liste.filter(id => id === 'katapult');
    nah.sort((a, b) => (a === 'speertraeger' || a === 'legionaer' ? 0 : a === 'reiter' ? 2 : 1) - (b === 'speertraeger' || b === 'legionaer' ? 0 : b === 'reiter' ? 2 : 1));
    S.gruppen[name] = { name, seite: g.seite, formation: g.formation, figuren: liste.length, trupps: g.trupps };
    const p = plaetze(g.formation, nah.length, fern.length, zufall);
    const alle = [...p.nah, ...p.fern];
    const tiefe0 = alle.length ? Math.min(...alle.map(q => 9 - q[0])) : 2;
    const tiefe1 = alle.length ? Math.max(...alle.map(q => 9 - q[0])) : 2;
    /* gleiche Seite: wer später kommt, stellt sich hinter die anderen */
    const vorne = tiefsteJeSeite[g.seite];
    const schub = name !== 'reserve' && vorne != null ? Math.max(0, vorne + 0.8 - tiefe0) : 0;
    const mehr = { gruppe: name, stand: 'marsch' };
    const setze = (id, q, extra = {}) => {
      const u = neu('e', g.seite, id, q[0] - schub, q[1], { ...mehr, ...extra });
      u.kampfX = u.slotX; u.kampfY = u.slotY;
      return u;
    };
    const gesetzt = [];
    nah.forEach((id, i) => gesetzt.push(setze(id, p.nah[i], { art: id === 'reiter' ? 'reiter' : 'fuss' })));
    fern.forEach((id, i) => gesetzt.push(setze(id, p.fern[i], { art: 'fuss' })));
    const ganzTief = tiefe1 + schub;
    ramm.forEach((id, i) => gesetzt.push(setze(id, [9 - (tiefe0 + schub + 0.3), 5.62 + (i % 2 ? -1 : 1) * (1.7 + 0.4 * Math.floor(i / 2))], { art: 'rammbock' })));
    kata.forEach((id, i) => gesetzt.push(setze(id, [9 - Math.max(4.9, ganzTief + 1.3), 5.62 + (i % 2 ? 1.3 : -1.3)], { art: 'katapult', arm: 0, geladen: true, wurf: 2 + i * 1.7 + zufall() })));
    if (name === 'reserve') {
      /* die Reserve wartet am Rand ihrer Seite (hinter allen, die dort kämpfen) */
      const warte = Math.max(5.6, (tiefsteJeSeite[g.seite + '!'] || 0) + 1.2);
      gesetzt.forEach((u, i) => {
        const spalte = Math.floor(i / 4), k = Math.min(4, gesetzt.length - spalte * 4);
        u.slotX = WX0 - (warte + spalte * 0.55) * K; u.slotY = ly(5.62) + ((i % 4) - (k - 1) / 2) * 0.55 * K;
        u.reserve = true;
        if (vorne != null) u.kampfX -= Math.max(0, vorne + 0.8 - tiefe0) * K;
      });
    }
    for (const u of gesetzt) { u.x = u.slotX - (u.reserve ? 7 : u.belagerung ? 4.2 : 8.2) * K - zufall() * 30; u.y = u.slotY; }
    if (name !== 'reserve') {
      tiefsteJeSeite[g.seite] = Math.max(tiefsteJeSeite[g.seite] ?? 0, tiefe1 + schub);
      tiefsteJeSeite[g.seite + '!'] = Math.max(tiefsteJeSeite[g.seite + '!'] ?? 0, Math.max(...gesetzt.map(u => (WX0 - u.slotX) / K), 0));
    }
  }

  /* --- Verteidiger: an den Seiten von Vorhut und Hauptheer, nach deren Stärke --- */
  const fronten = [], gewichte = {};
  for (const name of ['vorhut', 'haupt']) {
    const g = gruppen[name];
    if (!g) continue;
    if (!fronten.includes(g.seite)) fronten.push(g.seite);
    gewichte[g.seite] = (gewichte[g.seite] || 0) + (lage.gruppen?.[name]?.wert || Object.values(g.trupps).reduce((s, n) => s + n, 0));
  }
  if (!fronten.length) fronten.push(SEITEN.includes(lage.zugewandt) ? lage.zugewandt : 'w');
  S.fronten = fronten;
  const plan = verteidigerPlan(lage, fronten, gewichte);
  const haut = look.haut;
  for (const f of fronten) {
    const v = plan[f];
    const ramm = S.einheiten.some(u => u.front === f && u.einheit === 'rammbock' && !u.reserve);
    const reihe = ramm ? [-3, -2, -1, 1, 2, 3, 4] : [-3, -2, -1, 0, 1, 2, 3];
    for (let i = 0; i < v.nah; i++) {
      const spalte = Math.floor(i / 7), k = Math.min(7, v.nah - spalte * 7);
      const j = ramm ? reihe[i % 7] : (i % 7) - (k - 1) / 2;
      neu('g', f, v.fuss, 8.35 - spalte * 0.55, 5.62 + j * 0.6, { art: v.fuss, aussehen: haut[Math.floor(zufall() * haut.length)] });
    }
    v.besondere.forEach((art, i) => {
      const gross = art === 'elefant' || art === 'streitwagen';
      const j = (i % 2 ? 1 : -1) * (ramm ? 1.2 : 0.4 + Math.floor(i / 2) * (gross ? 1.3 : 0.8)) * (gross ? 1.6 : 1);
      neu('g', f, art, 7.1 - (gross ? 0.3 : 0), 5.62 + Math.max(-2.2, Math.min(2.6, j)), { art, aussehen: haut[Math.floor(zufall() * haut.length)] });
    });
    for (let i = 0; i < v.schuetzen; i++) {
      const spalte = Math.floor(i / 4), k = Math.min(4, v.schuetzen - spalte * 4);
      neu('g', f, 'schuetze', 11.3 + spalte * 0.42, 5.55 + ((i % 4) - (k - 1) / 2) * 0.5, { art: 'schuetze', aussehen: haut[Math.floor(zufall() * haut.length)] });
    }
  }
  S.zahlG = S.einheiten.filter(u => u.seite === 'g').length;
  S.sollG = S.zahlG;
  for (const n in S.gruppen) S.soll[n] = S.gruppen[n].figuren;
  /* Türme schießen auf die Front ihrer Seite */
  S.turmSchuss = [];
  for (const f of fronten) for (const [i, t] of (S.tuerme[f] || []).entries()) S.turmSchuss.push({ front: f, turm: t, x: (t.x + 1) * K, y: t.y * K - 6, rest: 1 + i * 0.7 });
  /* am Anfang zeigt das Bild das Hauptheer */
  const p = szeneFrontPunkt(S, S.gruppen.haupt ? 'haupt' : 'vorhut');
  S.kamera.x = p[0]; S.kamera.y = p[1];
  return S;
}

/* ------------------------------------------------------------------ Kamera */

/* so weit vor der Mauer (Kacheln) liegt die Bildmitte einer Front: oben und unten ist das Bild nur 6 Kacheln hoch */
/* Wohin das Bild für eine Front schaut: [geringste, größte Tiefe vor der Mauer, so viel näher zur Mauer als die Mitte
   der eigenen Leute] in Kacheln. Im Norden ragt die Mauer nach oben (sie braucht Platz unten im Bild), im Süden ist
   das Tor oben und sonst vom Kopf verdeckt. */
const BLICK = { w: [1.6, 4, 2], o: [1.6, 4, 2], n: [2.2, 4.6, -0.6], s: [1, 2, 1.9] };
/* steht ein Rammbock an dieser Front, bleibt das Tor im Bild: höchstens so tief */
const BLICK_RAMM = { w: 2.5, o: 2.5, n: 2, s: 1.2 };

/** Weltpunkt, auf den das Bild für die Front einer Gruppe (oder Seite) schaut. */
export function szeneFrontPunkt(S, gruppeOderSeite) {
  geo(S);
  const seite = SEITE[gruppeOderSeite] ? gruppeOderSeite : S.gruppen[gruppeOderSeite]?.seite || S.fronten?.[0] || 'w';
  const [min, max, naeher] = BLICK[seite];
  let summe = 0, n = 0, ramm = false;
  for (const u of S.einheiten || []) {
    if (u.seite !== 'e' || u.front !== seite || u.reserve || !lebt(u)) continue;
    summe += (WX0 - (u.kampfX ?? u.slotX)) / K; n++;
    if (u.einheit === 'rammbock' && !S.offen?.[seite]) ramm = true;
  }
  let tiefe = n ? Math.max(min, Math.min(max, summe / n - naeher)) : min;
  if (ramm) tiefe = Math.min(tiefe, BLICK_RAMM[seite]);
  if (S.eigenesDorf) tiefe = S.offen[seite] ? min - 1.6 : min;      // Überfall: Mauer und Eingang bleiben im Bild
  return welt(seite, WX0 - tiefe * K, TY);
}

export function szeneZiehe(S, dx, dy) { S.kamera.x += dx; S.kamera.y += dy; S.kamera.zx = S.kamera.zy = null; }
export function szeneSpringe(S, gruppe) { const p = szeneFrontPunkt(S, gruppe); S.kamera.zx = p[0]; S.kamera.zy = p[1]; }

function sicht(S, B, H) {
  const s = szeneZoom(B, H), hb = B / s / 2, hh = H / s / 2;
  const k = S.kamera;
  const klemme = (v, a, b) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));
  k.x = klemme(k.x, 3 * K + hb, 49 * K - hb); k.y = klemme(k.y, 3 * K + hh, 49 * K - hh);
  return { s, x0: k.x - hb, y0: k.y - hh, x1: k.x + hb, y1: k.y + hh };
}

/** Ist die Front dieser Seite gerade (ungefähr) im Bild? */
export function szeneFrontSichtbar(S, seite, B, H) {
  geo(S);
  const v = sicht(S, B, H), p = welt(seite, WX0 - 1.2 * K, TY);
  return p[0] > v.x0 && p[0] < v.x1 && p[1] > v.y0 && p[1] < v.y1;
}

/* ------------------------------------------------------------------ Befehle der Oberfläche */

const lebt = u => u.stand !== 'weg' && u.stand !== 'faellt' && u.stand !== 'verwundet';
const kaempft = u => u.stand === 'kampf';

export function szeneStart(S) {
  geo(S);
  if (S.phase !== 'aufmarsch') return;
  S.phase = 'kampf';
  for (const u of S.einheiten) if (lebt(u) && !u.reserve) u.stand = 'kampf';
}

/** So viele Figuren sollen noch stehen. soll = { vorhut, haupt, reserve } (Zahl = alles für das Hauptheer, alte Form),
    gegner = Zahl. Figurenzahlen der Szene: S.gruppen[name].figuren, S.zahlG. */
export function szeneSoll(S, soll, gegner) {
  if (typeof soll === 'number') S.soll = { ...S.soll, haupt: soll };
  else Object.assign(S.soll, soll);
  S.sollG = gegner;
}

export function szeneReserve(S) {
  geo(S);
  let n = 0;
  for (const u of S.einheiten) if (u.reserve && lebt(u)) {
    u.reserve = false; u.stand = S.phase === 'kampf' ? 'kampf' : u.stand; u.eilt = 6;
    u.slotX = u.kampfX; u.slotY = u.kampfY; n++;
  }
  return n;
}

function seiteMit(S, pruefe) {
  for (const name of ['haupt', 'vorhut']) {
    const g = S.gruppen[name];
    if (g && S.einheiten.some(u => u.gruppe === name && lebt(u) && pruefe(u))) return g.seite;
  }
  return null;
}

/** Ereignis der Runde. → die Seite, an der es zu sehen ist (oder null, wenn es keine bestimmte Seite hat). */
export function szeneEreignis(S, code) {
  geo(S);
  const haupt = S.gruppen.haupt?.seite || S.gruppen.vorhut?.seite || S.fronten[0];
  if (code === 'pfeilhagel' || code === 'schildkroete-haelt') { S.salve = { rest: 16, warte: 0, front: haupt }; return haupt; }
  if (code === 'tor-durchbrochen') { brichTor(S, haupt); return haupt; }
  if (code === 'rammbock-tor') {
    const seite = seiteMit(S, u => u.einheit === 'rammbock') || haupt;
    if (S.einheiten.some(u => u.front === seite && u.einheit === 'rammbock' && lebt(u) && !u.reserve)) S.rammBruch[seite] = true;
    else brichTor(S, seite);
    return seite;
  }
  if (code === 'katapult-turm') {
    const seite = seiteMit(S, u => u.einheit === 'katapult');
    if (!seite) return null;
    S.katapultTurm[seite] = true;
    for (const u of S.einheiten) if (u.front === seite && u.einheit === 'katapult' && lebt(u) && !u.reserve) { u.wurf = Math.min(u.wurf, 0.2); break; }
    return seite;
  }
  if (code === 'vorhut-aufgerieben') return S.gruppen.vorhut?.seite || null;
  if (code === 'reserve-greift-an') return S.gruppen.reserve?.seite || null;
  if (code === 'reiterangriff' || code === 'elefanten' || code === 'streitwagen') {
    const art = { reiterangriff: 'reiter', elefanten: 'elefant', streitwagen: 'streitwagen' }[code];
    let seite = null;
    for (const u of S.einheiten) if (u.seite === 'g' && u.art === art && lebt(u)) { u.eilt = 4; seite = seite || u.front; }
    return seite;
  }
  return null;
}

function brichTor(S, seite) {
  if (!seite || S.offen[seite]) return;
  S.offen[seite] = true;
  /* Die Flügel fliegen als Splitter vor das Tor; der Torbau bleibt stehen, der Durchgang ist offen. */
  for (let k = 0; k < 7; k++) {
    const [x, y] = welt(seite, WX0 - 4 - S.zufall() * 30, TY + (S.zufall() - 0.5) * 30);
    S.marken.push({ x, y, art: 'splitter', b: 3 + Math.floor(S.zufall() * 5), h: 2 + Math.floor(S.zufall() * 2), t: 0 });
  }
  for (let k = 0; k < 10; k++) {
    const [x, y] = welt(seite, WX0 + 4 + S.zufall() * 24, TY - 6 + S.zufall() * 12);
    S.staub.push({ x, y: y - 2 - S.zufall() * 14, t: -k * 0.04, dauer: 0.7 });
  }
}

export function szeneEnde(S, ausgang, mehr = {}) {
  geo(S);
  if (S.phase === 'ende') return;
  if (S.eigenesDorf) { endeUeberfall(S, ausgang, mehr); return; }
  S.phase = 'ende'; S.ausgang = ausgang; S.salve = null;
  const z = S.zufall;
  const eigene = S.einheiten.filter(u => u.seite === 'e' && lebt(u)), gegner = S.einheiten.filter(u => u.seite === 'g' && lebt(u));
  if (ausgang === 'sieg') {
    for (const f of S.fronten) brichTor(S, f);
    for (const u of gegner) { u.stand = 'flieht'; u.zx = WX1 + (5 + z() * 2) * K; u.zy = TY + (z() - 0.5) * 30; }
    eigene.forEach((u, i) => {
      if (u.reserve) { u.stand = 'jubelt'; return; }
      if (u.belagerung) { u.stand = 'bereit'; return; }
      u.stand = 'stuermt';
      const draussen = i % 3 === 0 || !S.offen[u.front];
      u.zx = draussen ? WX0 - 14 - z() * 50 : WX1 + 12 + z() * 4.5 * K;
      u.zy = draussen ? TY - 30 + z() * 60 : TY - 10 + z() * 20;
    });
    for (const h of S.haeuser.slice(0, 2)) S.rauch.push({ x: (h.x + 1.5) * K, y: h.y * K + 6, rest: 0.5 + z() });
    const fs = S.gruppen.haupt?.seite || S.fronten[0];
    const [fx, fy] = welt(fs, WX0 - 9, TY - 6);
    S.fahne = { x: fx, y: fy, t: 0 };
  } else {
    for (const u of eigene) { u.stand = 'flieht'; u.zx = WX0 - (12 + z() * 2) * K; u.zy = u.y + (z() - 0.5) * 16; u.reserve = false; }
    for (const u of gegner) if (!u.fern) u.stand = 'jubelt';
  }
}

/* ------------------------------------------------------------------ Bewegung (im Front-Raster) */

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

/* Sucht einen Gegner aus der Liste: nah, und möglichst einen, an dem noch wenige hängen. Wer einen hat, bleibt bei ihm. */
function naechster(u, liste, last) {
  let gegenueber = null, gd = 1e9;
  for (const v of liste) {
    if (v.zielId !== u.id) continue;
    const d = Math.abs(v.x - u.x) + Math.abs(v.y - u.y);
    if (d < gd) { gd = d; gegenueber = v; }
  }
  if (gegenueber) { if (u.zielId !== gegenueber.id) { u.zielId = gegenueber.id; u.platz = 0; } return gegenueber; }
  let best = null, bw = 1e9;
  for (const v of liste) {
    if (v.id === u.zielId) return v;
    const w = Math.abs(v.x - u.x) + Math.abs(v.y - u.y) * 1.6 + (last.get(v.id) || 0) * 38;
    if (w < bw) { bw = w; best = v; }
  }
  if (best) { u.zielId = best.id; u.platz = last.get(best.id) || 0; last.set(best.id, u.platz + 1); }
  return best;
}

/** Pfeil von einem Weltpunkt auf eine Figur. */
function schiesse(S, wx, wy, ziel, bolzen = false) {
  const [zx, zy] = welt(ziel.front, ziel.x, ziel.y);
  const dist = Math.hypot(zx - wx, zy - wy);
  const prallt = ziel.seite === 'e' && !ziel.reserve && S.gruppen[ziel.gruppe]?.formation === 'schildkroete' && S.zufall() < 0.85;
  S.pfeile.push({ x0: wx, y0: wy, x1: zx + (S.zufall() - 0.5) * 6, y1: zy - 7 - S.zufall() * 5, t: 0, dauer: 0.32 + dist / 300, hoch: Math.min(30, 6 + dist * 0.16), prallt });
  if (bolzen) { const a = S.pfeile[S.pfeile.length - 1]; a.bolzen = true; a.hoch *= 0.4; a.dauer *= 0.7; }      // Balliste: flach und schnell
}

/* Wo der Rammbock zustößt: so weit vor der Außenkante der Mauer (Weltpixel) steht sein Fußpunkt. */
const RAMM_TIEFE = { w: 19, o: 19, n: -2, s: 22 };

function rammbockSchritt(S, u, dt) {
  const zx = lokalAusTiefe(u.front, RAMM_TIEFE[u.front]), zy = TY;
  if (S.offen[u.front]) { u.stoss = 0; u.aktion = 'steht'; return; }
  if (Math.abs(u.x - zx) > 1 || Math.abs(u.y - zy) > 1) { geheZu(u, zx, zy, dt, GEHEN * 0.7); u.stoss = 0; return; }
  u.aktion = 'steht'; u.richtung = 2;
  const vorher = u.rammT || 0;
  u.rammT = (vorher + dt) % 1.3;
  const p = u.rammT;
  u.stoss = p < 0.25 ? 5 * p / 0.25 : p < 0.33 ? 5 : Math.max(0, 5 * (1 - (p - 0.33) / 0.6));
  if (vorher < 0.25 && p >= 0.25) {
    const [x, y] = welt(u.front, WX0 + 2, TY - 8);
    S.funken.push({ x, y, t: 0 });
    S.staub.push({ x, y: y + 4, t: 0, dauer: 0.4 });
    S.torStoss[u.front] = S.zeit;
    if (S.rammBruch[u.front]) { S.rammBruch[u.front] = false; brichTor(S, u.front); }
  }
}

function katapultSchritt(S, u, dt) {
  if (Math.abs(u.x - u.slotX) > 2 || Math.abs(u.y - u.slotY) > 2) { geheZu(u, u.slotX, u.slotY, dt, GEHEN * 0.6); return; }
  u.aktion = 'steht'; u.richtung = 2;
  if (u.schnellt != null) {
    u.schnellt += dt;
    u.arm = Math.min(1, u.schnellt / 0.18);
    if (u.arm >= 1 && u.geladen) wirf(S, u);
    if (u.schnellt > 0.5) { u.schnellt = null; }
    return;
  }
  if (!u.geladen) { u.arm = Math.max(0, u.arm - dt / 1.6); if (u.arm <= 0) u.geladen = true; return; }
  u.wurf -= dt;
  if (u.wurf <= 0 && S.phase === 'kampf') { u.schnellt = 0; u.wurf = 4.2 + S.zufall() * 1.6; }
}

function wirf(S, u) {
  u.geladen = false;
  const [ax, ay] = welt(u.front, u.x + 6, u.y - 20);
  /* links und rechts der untere Turm: dessen Krone liegt neben dem Weg und ist im Bild (der obere ragt unter den Kopf) */
  const tuerme = S.tuerme[u.front] || [];
  const turm = !S.katapultTurm[u.front] || !tuerme.length ? null
    : SEITE[u.front].aussen[0] ? tuerme.reduce((a, b) => (b.y > a.y ? b : a)) : tuerme[Math.floor(S.zufall() * tuerme.length)];
  let zx, zy, aufTurm = null;
  if (turm) { zx = (turm.x + 1) * K; zy = turm.y * K - 20; aufTurm = turm; S.katapultTurm[u.front] = false; }
  else [zx, zy] = welt(u.front, WX0 + 10, TY + (S.zufall() - 0.5) * 4 * K - 10);
  const dist = Math.hypot(zx - ax, zy - ay);
  S.steine.push({ x0: ax, y0: ay, x1: zx, y1: zy, t: 0, dauer: 0.7 + dist / 380, hoch: 40 + dist * 0.18, turm: aufTurm });
}

export function szeneSchritt(S, dt) {
  geo(S);
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  S.zeit += dt;
  const z = S.zufall;
  const lebende = S.einheiten.filter(lebt);
  /* je Front: wer kämpft dort */
  const F = {};
  for (const f of SEITEN) F[f] = { nahE: [], nahG: [], zielE: [], zielG: [], fernG: [], vorhut: 0 };
  for (const u of lebende) {
    const f = F[u.front];
    if (!kaempft(u)) continue;
    if (u.seite === 'e') { f.zielE.push(u); if (!u.fern && !u.belagerung) { f.nahE.push(u); if (u.gruppe === 'vorhut') f.vorhut++; } }
    else { f.zielG.push(u); if (u.fern) f.fernG.push(u); else f.nahG.push(u); }
  }
  const last = new Map();
  for (const u of S.einheiten) if (kaempft(u) && !u.fern && u.zielId) last.set(u.zielId, (last.get(u.zielId) || 0) + 1);
  const lebtId = new Set(lebende.filter(kaempft).map(u => u.id));
  for (const u of S.einheiten) if (u.zielId && !lebtId.has(u.zielId)) { last.delete(u.zielId); u.zielId = 0; }

  for (const u of S.einheiten) {
    if (u.stand === 'weg') continue;
    if (u.hiebZeit > 0) u.hiebZeit -= dt;
    if (u.eilt > 0) u.eilt -= dt;
    const eigen = u.seite === 'e', fr = F[u.front];
    if (u.stand === 'faellt') {
      u.fall -= dt;
      if (u.fall <= 0) {
        u.stand = 'weg'; const [x, y] = welt(u.front, u.x, u.y);
        /* eigene Gefallene bleiben bis zum Ende liegen (sonst verblassen sie nach 9 s): danach stehen die Verwundeten auf,
           und was liegt, sind genau die Toten der Ergebnis-Karte (szeneVerwundete) */
        const eigen = S.eigenesDorf ? u.seite === 'g' : u.seite === 'e';
        u.marke = { x, y, seite: u.seite, art: u.art, t: 0, eigen }; u.gefallen = S.zeit;
        S.marken.push(u.marke);
      }
      continue;
    }
    if (u.stand === 'verwundet') {                                                   // humpelt langsam aus dem Bild
      const schritt = Math.sin(S.zeit * 7 + u.takt) > -0.2;
      if (!schritt) { u.aktion = 'steht'; continue; }
      if (geheZu(u, u.zx, u.zy, dt, GEHEN * 0.45)) u.stand = 'weg'; else u.aktion = 'geht';
      continue;
    }
    if (u.stolpert > 0) { u.stolpert -= dt; u.aktion = 'steht'; continue; }          // Überfall: in eine Falle getreten
    if (u.stand === 'marsch') {
      if (geheZu(u, u.slotX, u.slotY, dt, u.rennt ? LAUFEN : GEHEN)) { u.stand = u.reserve ? 'wartet' : S.phase === 'kampf' ? 'kampf' : 'bereit'; u.richtung = eigen ? 2 : 1; }
      continue;
    }
    if (u.stand === 'flieht') { if (geheZu(u, u.zx, u.zy, dt, u.belagerung ? GEHEN * 0.6 : u.sack ? GEHEN : LAUFEN)) u.stand = 'weg'; continue; }
    if (u.stand === 'pluendert') {                                                    // Überfall: zum Lager, Sack holen, weg
      if (geheZu(u, u.zx, u.zy, dt, LAUFEN)) { u.sack = true; u.stand = 'flieht'; u.zx = WX0 - (12 + z() * 2) * K; u.zy = TY + (z() - 0.5) * 60; }
      continue;
    }
    if (u.stand === 'stuermt') { if (geheZu(u, u.zx, u.zy, dt, LAUFEN)) { u.stand = 'jubelt'; u.richtung = 0; } continue; }
    if (u.stand !== 'kampf') { u.aktion = 'steht'; if (u.einheit === 'katapult') u.arm = Math.max(0, (u.arm || 0) - dt); continue; }

    /* --- im Kampf --- */
    u.kontakt = false;
    if (u.einheit === 'rammbock') { rammbockSchritt(S, u, dt); continue; }
    if (u.einheit === 'katapult') { katapultSchritt(S, u, dt); continue; }
    const tempo = (u.eilt > 0 || u.art === 'reiter' || u.art === 'streitwagen') ? LAUFEN : GEHEN;
    if (u.fern) {
      if (eigen && (Math.abs(u.x - u.slotX) > 2 || Math.abs(u.y - u.slotY) > 2)) { geheZu(u, u.slotX, u.slotY, dt, tempo); continue; }
      u.aktion = 'steht'; u.richtung = eigen ? 2 : 1;
      u.schuss -= dt;
      const ziele = eigen ? fr.zielG : fr.zielE.filter(v => v.stand === 'kampf');
      if (u.schuss <= 0 && ziele.length) {
        const [wx, wy] = welt(u.front, u.x + (eigen ? 5 : -5), u.y);
        schiesse(S, wx, wy - 12, ziele[Math.floor(z() * ziele.length)]);
        u.schuss = 1.4 + z() * 1.4;
      }
      continue;
    }
    /* gleiche Seite: das Hauptheer wartet hinter der Vorhut, solange die noch steht */
    if (eigen && u.gruppe === 'haupt' && fr.vorhut >= 2 && S.gruppen.vorhut?.seite === u.front) {
      if (Math.abs(u.x - u.slotX) > 2 || Math.abs(u.y - u.slotY) > 2) geheZu(u, u.slotX, u.slotY, dt, GEHEN); else { u.aktion = 'steht'; u.richtung = 2; }
      continue;
    }
    let ziel = naechster(u, eigen ? fr.nahG : fr.nahE, last);
    if (!ziel && !eigen) ziel = naechster(u, fr.zielE.filter(v => v.fern && kaempft(v)), last);
    if (!ziel && eigen && S.offen[u.front]) ziel = naechster(u, fr.fernG, last);
    if (ziel) {
      if (!eigen && Math.abs(ziel.x - u.x) > 4.2 * K && !(u.eilt > 0)) { u.aktion = 'steht'; u.richtung = 1; continue; }
      const abstand = 13 + u.breite + ziel.breite;
      const tx = ziel.x + (eigen ? -abstand : abstand), ty = ziel.y + (ziel.zielId === u.id ? 0 : [0, 8, -8, 14, -14][(u.platz || 0) % 5]);
      if (Math.abs(u.x - tx) < 4 && Math.abs(u.y - ty) < 5) { u.kontakt = true; u.aktion = 'steht'; u.richtung = eigen ? 2 : 1; }
      else geheZu(u, tx, ty, dt, tempo);
    } else if (eigen) {
      const tx = WX0 - 7 - (u.id % 3) * 10 - u.breite, ty = TY + ((u.id % 5) - 2) * 6;
      if (geheZu(u, tx, ty, dt, tempo)) { u.kontakt = true; u.richtung = 2; }
    } else { u.aktion = 'steht'; u.richtung = 1; }
    if (u.kontakt) {
      u.hieb -= dt;
      if (u.hieb <= 0) {
        u.hieb = 0.5 + z() * 0.55; u.hiebZeit = 0.15;
        const [wx, wy] = welt(u.front, u.x + (eigen ? 8 + u.breite : -8 - u.breite), u.y);
        S.funken.push({ x: wx, y: wy - 8 - z() * 4, t: 0 });
      }
    }
  }

  /* gleiche Seite: nicht aufeinander stehen; vor der Mauer bleibt der Kampf beim Tor */
  for (const f of SEITEN) for (const liste of [F[f].nahE, F[f].nahG]) {
    for (let i = 0; i < liste.length; i++) for (let j = i + 1; j < liste.length; j++) {
      const a = liste[i], b = liste[j];
      const bx = 10 + Math.min(a.breite, b.breite);
      if (Math.abs(a.x - b.x) < bx && Math.abs(a.y - b.y) < 9) { const r = a.y <= b.y ? -1 : 1; a.y += r * 26 * dt; b.y -= r * 26 * dt; }
    }
    for (const u of liste) if (u.x < WX0) u.y = Math.max(ly(3.55), Math.min(ly(8.3), u.y));
  }

  /* Türme und Pfeilhagel */
  if (S.phase === 'kampf') {
    for (const t of S.turmSchuss) {
      const ziele = F[t.front].zielE;
      if (!ziele.length || S.schaden.has(t.turm.id) && z() < 0.5) continue;
      t.rest -= dt;
      if (t.rest <= 0) { t.rest = (t.bolzen ? 2.6 : 1.5) + z() * 1.2; schiesse(S, t.x, t.y, ziele[Math.floor(z() * ziele.length)], t.bolzen); }
    }
    if (S.salve) {
      const ziele = F[S.salve.front].zielE;
      S.salve.warte -= dt;
      while (S.salve && S.salve.warte <= 0 && ziele.length) {
        const [wx, wy] = welt(S.salve.front, WX1 + 12 + z() * 24, TY + (z() - 0.5) * 4 * K);
        schiesse(S, wx, wy - 14, ziele[Math.floor(z() * ziele.length)]);
        S.salve.warte += 0.07;
        if (--S.salve.rest <= 0) S.salve = null;
      }
      if (S.salve && !ziele.length) S.salve = null;
    }
  }

  /* Überfall: Fallen schnappen zu, sobald ein Angreifer darüber läuft (er stolpert kurz; wer fällt, sagt die Logik) */
  if (S.fallen && S.fallen.length) for (const f of S.fallen) {
    if (f.zu) continue;
    for (const u of lebende) {
      if (u.seite !== 'e' || u.belagerung || u.stand === 'flieht') continue;
      const [wx, wy] = welt(u.front, u.x, u.y);
      if (Math.abs(wx - f.x) > 18 || Math.abs(wy - f.y) > 14) continue;
      f.zu = true; u.stolpert = 0.9;
      for (let k = 0; k < 3; k++) S.funken.push({ x: f.x + (z() - 0.5) * 14, y: f.y - 4 - z() * 6, t: 0 });
      for (let k = 0; k < 5; k++) S.staub.push({ x: f.x + (z() - 0.5) * 20, y: f.y - z() * 6, t: -k * 0.04, dauer: 0.6 });
      S.meldungen.push('falle');
      break;
    }
  }
  if (S.feuer) for (const f of S.feuer) f.t += dt;

  /* Wer fällt: die Logik gibt je Gruppe vor, wie viele noch stehen */
  S.fallPause -= dt;
  if (S.fallPause <= 0 && S.phase !== 'aufmarsch') {
    let fiel = false;
    for (const name in S.gruppen) {
      const liste = S.einheiten.filter(u => u.gruppe === name && lebt(u));
      if (liste.length <= (S.soll[name] ?? liste.length)) continue;
      faellt(liste, z);
      fiel = true;
    }
    const gegner = S.einheiten.filter(u => u.seite === 'g' && lebt(u));
    if (gegner.length > S.sollG) {
      /* an welcher Front: wo die meisten Angreifer kämpfen */
      const w = S.fronten.map(f => F[f].zielE.length + 0.5);
      let r = z() * w.reduce((a, b) => a + b, 0), front = S.fronten[0];
      for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) { front = S.fronten[i]; break; } }
      const dort = gegner.filter(u => u.front === front);
      faellt(dort.length ? dort : gegner, z);
      fiel = true;
    }
    if (fiel) S.fallPause = S.phase === 'ende' ? 0.05 : 0.22;
  }
  /* Verwundete stehen auf, wenn nach dem Ende niemand mehr fällt (kurz liegen sie alle) */
  const vp = S.verwundetPlan;
  if (vp && !vp.fertig && S.phase === 'ende') {
    const offen = S.einheiten.some(u => u.stand === 'faellt')
      || Object.keys(S.gruppen).some(n => S.einheiten.filter(u => u.gruppe === n && lebt(u)).length > (S.soll[n] ?? Infinity))
      || S.einheiten.filter(u => u.seite === 'g' && lebt(u)).length > S.sollG;
    vp.warte = offen ? 0 : vp.warte + dt;
    if (vp.warte >= 0.7) stehenVerwundeteAuf(S);
  }

  /* Pfeile, Steine, Funken, Staub, Rauch, Kamera */
  for (let i = S.pfeile.length - 1; i >= 0; i--) {
    const a = S.pfeile[i];
    a.t += dt;
    if (a.t < a.dauer) continue;
    if (a.prallt) S.funken.push({ x: a.x1, y: a.y1, t: 0, ab: true });
    S.pfeile.splice(i, 1);
  }
  for (let i = S.steine.length - 1; i >= 0; i--) {
    const st = S.steine[i];
    st.t += dt;
    if (st.t < st.dauer) continue;
    const viel = st.turm ? 14 : 6;
    for (let k = 0; k < viel; k++) S.staub.push({ x: st.x1 + (z() - 0.5) * (st.turm ? 26 : 12), y: st.y1 + (z() - 0.5) * 10, t: -k * 0.03, dauer: st.turm ? 1.1 : 0.6 });
    if (st.turm) S.schaden.add(st.turm.id);
    S.steine.splice(i, 1);
  }
  for (const liste of [S.funken, S.staub, S.marken, S.qualm]) for (const o of liste) o.t += dt;
  S.funken = S.funken.filter(o => o.t < (o.ab ? 0.3 : 0.14));
  S.staub = S.staub.filter(o => o.t < o.dauer);
  S.marken = S.marken.filter(o => o.t < 9 || o.eigen || o.art === 'rammbock' || o.art === 'katapult' || o.art === 'splitter');
  S.qualm = S.qualm.filter(o => o.t < o.dauer);
  for (const r of S.rauch) {
    r.rest -= dt;
    if (r.rest <= 0) { r.rest = 0.16 + z() * 0.1; S.qualm.push({ x: r.x + (z() - 0.5) * 8, y: r.y, t: 0, dauer: 2.2 + z(), zug: 5 + z() * 7 }); }
  }
  if (S.fahne) S.fahne.t += dt;
  const k = S.kamera;
  if (k.zx != null) {
    const a = 1 - Math.exp(-dt * 7);
    k.x += (k.zx - k.x) * a; k.y += (k.zy - k.y) * a;
    if (Math.abs(k.zx - k.x) < 0.5 && Math.abs(k.zy - k.y) < 0.5) { k.x = k.zx; k.y = k.zy; k.zx = k.zy = null; }
  }
}

/* Eine Figur fällt: zuerst wer gerade kämpft, Belagerungsgerät zuletzt. */
function faellt(liste, z) {
  const fuss = liste.filter(u => !u.belagerung);
  const quelle = fuss.length ? fuss : liste;
  const vorn = quelle.filter(u => u.kontakt);
  const pool = vorn.length ? vorn : quelle.filter(kaempft).length ? quelle.filter(kaempft) : quelle;
  const u = pool[Math.floor(z() * pool.length)];
  u.stand = 'faellt'; u.fall = 0.5; u.aktion = 'steht';
}

/** Nach dem Ende (W13): Nicht jede Figur, die im Kampf umgefallen ist, ist tot – die Rechnung lässt nur einen Teil der
    Verluste sterben, der Rest kommt verwundet heim. Von den gefallenen Figuren einer Seite bleiben je Gruppe so viele
    liegen, wie es dem Anteil der Toten entspricht (die zuerst Gefallenen); die übrigen stehen auf und humpeln langsam
    weg (beim Feldzug nach draußen, beim Überfall ins Dorf). So stimmen liegende Figuren und Ergebnis-Karte überein.
    seite: 'e' (Feldzug, eigenes Heer) | 'g' (Überfall, eigene Soldaten); tot: { gruppe: Zahl Figuren } – beim Überfall
    gilt der Schlüssel 'alle'. Das geschieht, sobald nach dem Ende alle Figuren gefallen sind (szeneSchritt). */
export function szeneVerwundete(S, seite, tot) {
  if (S && !S.verwundetPlan) S.verwundetPlan = { seite, tot: tot || {}, warte: 0 };
}

function stehenVerwundeteAuf(S) {
  const { seite, tot } = S.verwundetPlan;
  S.verwundetPlan.fertig = true;
  const z = S.zufall, je = {};
  for (const u of S.einheiten) {
    if (u.seite !== seite || u.gefallen == null || u.stand !== 'weg' || u.belagerung || u.rolle === 'volk') continue;
    (je[u.gruppe || 'alle'] ||= []).push(u);
  }
  let n = 0;
  for (const g in je) {
    const liste = je[g].sort((a, b) => a.gefallen - b.gefallen || a.id - b.id);
    const bleiben = Math.max(0, Math.min(liste.length, Math.round((tot && tot[g]) || 0)));
    for (const u of liste.slice(bleiben)) {
      if (!S.marken.includes(u.marke)) continue;               // längst verblasst: nicht aus dem Nichts aufstehen
      S.marken = S.marken.filter(m => m !== u.marke);
      u.stand = 'verwundet'; u.aktion = 'steht'; u.reserve = false; u.hiebZeit = 0;
      const raus = seite === 'e' ? !S.eigenesDorf : !!S.eigenesDorf;
      u.zx = raus ? WX0 - (12 + z() * 2) * K : WX1 + (4 + z() * 2) * K; u.zy = TY + (z() - 0.5) * 50;
      n++;
    }
  }
  return n;
}

/** Zahlen für Prüfläufe. */
export function szeneStand(S) {
  geo(S);
  const n = f => S.einheiten.filter(f).length;
  const gruppen = {};
  for (const name in S.gruppen) {
    const g = S.gruppen[name];
    gruppen[name] = { seite: g.seite, formation: g.formation, figuren: g.figuren, stehen: n(u => u.gruppe === name && lebt(u)), soll: S.soll[name], wartet: n(u => u.gruppe === name && u.reserve && lebt(u)) };
  }
  return {
    verwundet: n(u => u.stand === 'verwundet'), liegen: n(u => u.gefallen != null && u.stand === 'weg' && S.marken.includes(u.marke)),
    phase: S.phase, eigene: n(u => u.seite === 'e' && lebt(u) && !u.reserve), reserve: n(u => u.reserve && lebt(u)),
    gegner: n(u => u.seite === 'g' && lebt(u)), pfeile: S.pfeile.length, steine: S.steine.length,
    torOffen: Object.values(S.offen).some(Boolean), offen: { ...S.offen }, fronten: [...S.fronten], gruppen,
    kamera: { x: Math.round(S.kamera.x), y: Math.round(S.kamera.y) }, tuermeGetroffen: S.schaden.size, volk: S.look.id, kreis: S.look.kreis,
    ...(S.eigenesDorf ? { ueberfall: ueberfallStand(S) } : {})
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

const DACH_TYPEN = { haus: 1, taverne: 1, forum: 1 };
const PX0 = 2 * K, PX1 = 50 * K;

/* Geschlossene Torflügel (das Dorf-Bild zeigt das Tor offen). Ein Stoß des Rammbocks lässt sie kurz nachgeben. */
function zeichneTorZu(c, S, seite, x, y) {
  const wackel = S.zeit - (S.torStoss[seite] ?? -9) < 0.14 ? 1 : 0;
  const a = SEITE[seite].aussen;
  x -= a[0] * wackel; y -= a[1] * wackel;
  const f = (fx, fy, b, h, farbe) => { c.fillStyle = PAL[farbe]; c.fillRect(x + fx, y + fy, b, h); };
  if (a[0]) {
    /* senkrechte Mauer: man sieht die Flügel von der Seite, hoch und schmal */
    const oben = S.stein ? -26 : -30;
    f(9, oben, 14, 32 - oben, 'k');
    f(10, oben + 1, 12, 30 - oben, 'b');
    for (let yy = oben + 4; yy < 31; yy += 5) f(10, yy, 12, 1, 'B');
    f(20, oben + 1, 2, 30 - oben, 'e');
    for (const yy of [oben + 8, 22]) { f(10, yy, 12, 2, 'E'); f(10, yy, 12, 1, 'I'); }
    return;
  }
  const [x0, x1, y0] = S.stein ? [9, 23, 11] : [8, 24, 8];
  f(x0, y0, x1 - x0, 32 - y0, 'k');
  if (S.stein) { f(10, 9, 12, 2, 'k'); f(12, 8, 8, 1, 'k'); f(11, 10, 10, 1, 'b'); f(13, 9, 6, 1, 'b'); }
  f(x0 + 1, y0 + 1, x1 - x0 - 2, 31 - y0, 'b');
  for (let xx = x0 + 3; xx < x1 - 1; xx += 3) f(xx, y0 + 1, 1, 31 - y0, 'B');
  f(x1 - 2, y0 + 1, 1, 31 - y0, 'e');
  f(15, y0 + 1, 2, 31 - y0, 'k');
  for (const yy of [y0 + 4, 26]) { f(x0 + 1, yy, x1 - x0 - 2, 2, 'E'); f(x0 + 1, yy, x1 - x0 - 2, 1, 'I'); }
}

function hochVon(S, geb) {
  const def = GEBAEUDE[geb.typ];
  const sprite = holeSpriteFuer(geb, S.z);
  return { geb, def, sprite, x: geb.x * K, y: geb.y * K, fuss: geb.y * K + def.t * K };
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

export function zeichneSzene(c, S, B, H, t) {
  geo(S);
  const v = sicht(S, B, H), s = v.s;
  const ox = Math.round(B / 2 - S.kamera.x * s), oy = Math.round(H / 2 - S.kamera.y * s);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.fillStyle = PAL.J;
  c.fillRect(0, 0, B, H);
  fest(c, s, ox, oy);
  const si = { x0: -ox / s, y0: -oy / s, x1: (B - ox) / s, y1: (H - oy) / s };
  const zs = S.z, look = S.look;

  if (!S.puffer || S.puffer.rev !== zs.rev) backePuffer(S);
  fest(c, s, ox, oy);
  {
    const x0 = Math.max(PX0, Math.floor(si.x0)), y0 = Math.max(PX0, Math.floor(si.y0));
    const x1 = Math.min(PX1, Math.ceil(si.x1)), y1 = Math.min(PX1, Math.ceil(si.y1));
    if (x1 > x0 && y1 > y0) c.drawImage(S.puffer.leinwand, x0 - PX0, y0 - PX0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    if (si.x0 < PX0 || si.y0 < PX0 || si.x1 > PX1 || si.y1 > PX1) sicher(() => zeichneBoden(c, zs, { x0: si.x0, y0: si.y0, x1: si.x1, y1: si.y1 }, t), 'Rand');
  }

  const hoch = [];
  for (const geb of zs.gebaeude) {
    const def = GEBAEUDE[geb.typ];
    const x = geb.x * K, y = geb.y * K;
    if (x - 48 > si.x1 || x + def.b * K + 48 < si.x0 || y - 170 > si.y1 || y + def.t * K + 48 < si.y0) continue;
    hoch.push(hochVon(S, geb));
  }

  /* am Boden: Gefallene (ein Schild bleibt liegen) und Trümmer */
  for (const m of S.marken) {
    if (m.art === 'rammbock') { zeichneRammbock(c, 'seite', true, 0, true, m.x, m.y); continue; }
    if (m.art === 'katapult') { zeichneKatapult(c, m.x, m.y, 'seite', true, 0, false, true); continue; }
    if (m.art === 'splitter') {
      const x = Math.round(m.x), y = Math.round(m.y);
      c.fillStyle = PAL.k; c.fillRect(x - 1, y - 1, m.b + 2, m.h + 2);
      c.fillStyle = PAL.b; c.fillRect(x, y, m.b, m.h);
      c.fillStyle = PAL.B; c.fillRect(x, y + m.h - 1, m.b, 1);
      continue;
    }
    c.globalAlpha = m.t > 7 && !m.eigen ? Math.max(0, (9 - m.t) / 2) : 1;
    const x = Math.round(m.x) - 3, y = Math.round(m.y) - 2;
    const feind = S.eigenesDorf ? m.seite === 'e' : m.seite === 'g';       // beim Überfall sind die Rollen getauscht
    c.fillStyle = PAL.k; c.fillRect(x, y, 6, 3);
    c.fillStyle = feind ? PAL[look.kleid[2]] : PAL.b; c.fillRect(x + 1, y, 4, 2);
    c.fillStyle = feind ? PAL[look.kleid[0]] : PAL.a; c.fillRect(x + 2, y, 2, 1);
  }
  c.globalAlpha = 1;
  if (S.fallen) for (const f of S.fallen) (f.zu ? zeichneFalleZu : zeichneFalleOffen)(c, f.x, f.y);

  const liste = [];
  for (const o of hoch) liste.push({ y: o.fuss, o });
  for (const b of S.bauten) {
    if (b.x - 80 > si.x1 || b.x + 200 < si.x0 || b.y - 130 > si.y1 || b.y + 140 < si.y0) continue;
    liste.push({ y: b.y + 4 * K - 2, b });
  }
  for (const u of S.einheiten) {
    if (u.stand === 'weg') continue;
    const [wx, wy] = welt(u.front, u.x, u.y);
    u.wx = wx; u.wy = wy;
    if (wx < si.x0 - 40 || wx > si.x1 + 40 || wy < si.y0 - 10 || wy > si.y1 + 50) continue;
    liste.push({ y: wy, u });
  }
  /* Banner des Volks an jedem Tor (auf den Türmen oder an Masten) */
  for (const f of SEITEN) {
    if (S.stein || S.eigenesDorf) break;               // die Türme tragen ihr eigenes Banner (umgefärbt); im eigenen Dorf keins
    const pl = bannerMasten(f).map(([x, y]) => [x, y, y + 0.5]);
    for (const [x, y, tief] of pl) if (x > si.x0 - 20 && x < si.x1 + 20 && y > si.y0 - 10 && y < si.y1 + 60) liste.push({ y: tief, fahne: [x, y, 30] });
  }
  sicher(() => {
    const frei = S.lichtung;                 // Überfall: vor dem Eingang stehen keine Bäume im Weg
    for (const n of naturObjekte(zs, si)) if (!frei || n.x < frei.x0 || n.x > frei.x1 || n.y < frei.y0 || n.y > frei.y1) liste.push(n);
  }, 'Natur');
  liste.sort((a, b) => a.y - b.y);
  for (const n of liste) {
    if (n.o) {
      const bild = S.eigenesDorf ? n.o.sprite.bild
        : DACH_TYPEN[n.o.geb.typ] ? dachBild(n.o.sprite.bild, look) : n.o.geb.typ === 'wachturm' || n.o.geb.typ === 'tor' ? turmBild(n.o.sprite.bild, look) : n.o.sprite.bild;
      const torSeite = n.o.geb.typ === 'tor' ? SEITEN.find(f => S.tore[f] === n.o.geb) : null;
      if (torSeite === 'w' || torSeite === 'o') {
        /* senkrechtes Tor: den offen aufgeschwungenen Flügel des Dorf-Bilds weglassen */
        c.save(); c.beginPath(); c.rect(n.o.x + 6, n.o.y - 200, 300, 400); c.clip();
        c.drawImage(bild, n.o.x - n.o.sprite.ox, n.o.y - n.o.sprite.oy);
        c.restore();
      } else c.drawImage(bild, n.o.x - n.o.sprite.ox, n.o.y - n.o.sprite.oy);
      if (torSeite && !S.offen[torSeite] && !(S.torAufBis > S.zeit)) zeichneTorZu(c, S, torSeite, n.o.x, n.o.y);
      const art = spriteArt(n.o.geb.typ);
      if (art?.animation && n.o.geb.typ !== 'wachturm') { c.save(); c.translate(n.o.x, n.o.y); sicher(() => art.animation(c, n.o.geb, t, zs), 'Animation ' + n.o.geb.typ); c.restore(); }
      if (S.schaden.has(n.o.geb.id)) zeichneTurmSchaden(c, n.o.x, n.o.y);
    } else if (n.b) {
      const bild = kreisBau(n.b.art, look);
      if (bild) c.drawImage(bild.bild, n.b.x - bild.ox, n.b.y - bild.oy);
      if (n.b.art === 'feueraltar') zeichneFlamme(c, n.b.x + 64, n.b.y + 54, t);
    } else if (n.fahne) {
      sicher(() => zeichneBanner(c, n.fahne[0], n.fahne[1], look, t, n.fahne[2]), 'Banner');
    } else if (n.u) {
      sicher(() => zeichneEinheit(c, S, n.u, t, s), 'Figur');
    } else if (n.zeichne) sicher(() => n.zeichne(c, t), 'Objekt');
  }
  fest(c, s, ox, oy);
  /* Überfall: getroffene Gebäude brennen (zwei, drei Flammen auf dem Dach) */
  if (S.feuer) for (const f of S.feuer) {
    if (f.t < 0) continue;
    const gross = Math.min(1, f.t / 1.2);
    zeichneFlamme(c, Math.round(f.x - 8), Math.round(f.y), t * 1.1 + f.g.id);
    if (gross > 0.5) zeichneFlamme(c, Math.round(f.x + 9), Math.round(f.y + 5), t * 0.9 + f.g.id * 0.37);
    if (gross >= 1 && f.breit) zeichneFlamme(c, Math.round(f.x + 1), Math.round(f.y - 6), t + 0.5 + f.g.id);
  }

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
  /* Steine vom Katapult: fliegen im Bogen, Schatten wandert am Boden mit */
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
  /* Staub (Tor bricht, Stein schlägt ein) und Rauch (nach dem Sieg) */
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

function bannerMasten(f) {
  const [tx, ty] = TOR_PLATZ[f];
  if (f === 'n' || f === 's') return [[(tx - 1) * K + 10, (ty + (f === 'n' ? 1 : 0)) * K + 28], [(tx + 1) * K + 22, (ty + (f === 'n' ? 1 : 0)) * K + 28]];
  return [[(tx + (f === 'w' ? 1 : 0)) * K + 14, (ty - 1) * K + 14], [(tx + (f === 'w' ? 1 : 0)) * K + 14, (ty + 2) * K + 6]];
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

function zeichneFlamme(c, x, y, t) {
  const b = Math.floor(t * 6) % 3;
  c.fillStyle = PAL.k; c.fillRect(x - 6, y - 14 - b, 12, 14 + b);
  c.fillStyle = PAL.r; c.fillRect(x - 5, y - 9, 10, 8);
  c.fillStyle = PAL.Q; c.fillRect(x - 4, y - 12 - b, 8, 10);
  c.fillStyle = PAL.Z; c.fillRect(x - 2, y - 9 - b, 4, 6);
}

function zeichneEinheit(c, S, u, t, s) {
  if (u.stand === 'faellt' && Math.floor(u.fall * 16) % 2) return;
  let x = u.wx, y = u.wy;
  if (u.hiebZeit > 0) { const [dx, dy] = weltSchub(u.front, u.seite === 'e' ? 3 : -3, 0); x += dx; y += dy; }
  if (u.stand === 'jubelt' && Math.sin(t * 9 + u.takt) > 0.35) y -= 2;
  x = Math.round(x * s) / s; y = Math.round(y * s) / s;
  const r = u.stand === 'jubelt' ? 0 : weltRichtung(u.front, u.richtung);
  if (r === 1 || r === 2) u.seitlich = r;
  const geht = u.aktion === 'geht';
  const tt = t + u.takt;
  if (S.eigenesDorf) { zeichneImDorf(c, S, u, r, geht, t, tt, x, y); return; }
  if (u.seite === 'g') { zeichneFeind(c, u.art, S.look, u.aussehen, r, geht, t, u.takt, x, y, u.seitlich); return; }
  if (u.art === 'reiter') { zeichneEigenenReiter(c, u.aussehen, r, geht, t, u.takt, x, y); return; }
  if (u.einheit === 'rammbock' || u.einheit === 'katapult') {
    const zum = weltRichtung(u.front, 2), rr = u.stand === 'flieht' ? weltRichtung(u.front, 1) : geht ? r : zum;
    const ansicht = rr === 1 || rr === 2 ? 'seite' : rr === 0 ? 'vorn' : 'hinten';
    const rechts = rr === 2 || (ansicht !== 'seite' && u.seitlich === 2);
    const plaetze = MANNSCHAFT[u.einheit][ansicht === 'seite' ? 'seite' : 'vorn'];
    const mann = (i) => {
      const [dx, dy] = plaetze[i];
      const px = x + (ansicht === 'seite' && !rechts ? -dx : dx) + (u.einheit === 'rammbock' && u.stoss > 2 && ansicht === 'seite' ? (rechts ? 1 : -1) : 0);
      eigeneFigur(c, S.z, u.einheit, (u.aussehen + i) % 8, rr, geht ? 'geht' : 'steht', u.id * 7 + i, px, y + dy, tt + i);
    };
    const hinten = plaetze.map((p, i) => i).filter(i => plaetze[i][1] < 0), vorn = plaetze.map((p, i) => i).filter(i => plaetze[i][1] >= 0);
    for (const i of hinten) mann(i);
    if (u.einheit === 'rammbock') zeichneRammbock(c, ansicht, rechts, u.stoss || 0, false, x, y);
    else zeichneKatapult(c, x, y, ansicht, rechts, u.arm || 0, !!u.geladen, false);
    for (const i of vorn) mann(i);
    return;
  }
  eigeneFigur(c, S.z, u.einheit, u.aussehen, r, geht ? 'geht' : 'steht', u.id, x, y, tt);
}

/* ================================================================== Überfall auf das eigene Dorf (KONZEPT 13.6) */

const AUSSEN = { n: [0, -1], o: [1, 0], s: [0, 1], w: [-1, 0] };
const imBetrieb = g => g.status === 'aktiv' || g.status === 'ausbau';
const WERKZEUGE = ['hacke', 'axt', 'spitzhacke', 'hammer'];

/* Das Dorf des Spielers als eigener kleiner Spielzustand für die Szene: Kopien der Gebäude (an ihren Plätzen),
   Straßen, Forum-Stufe, Uhrzeit. Die Szene verändert nichts am echten Dorf. Zwei Abweichungen, damit man den Kampf
   sieht: vor dem Eingang lässt die Szene die Bäume weg (S.lichtung), und die Fallen zeichnet sie selbst (offen oder
   zugeschnappt). */
function dorfKopie(vorlage) {
  const z = neuerZustand(1);
  const alle = (vorlage.gebaeude || []).filter(g => GEBAEUDE[g.typ]).map(g => ({ ...g }));
  z.gebaeude = alle.filter(g => g.typ !== 'fallen');
  z.fallen = alle.filter(g => g.typ === 'fallen');
  z.wege = { ...(vorlage.wege || {}) };
  z.forum = { ...(vorlage.forum || { stufe: 1 }) };
  if (vorlage.rodung) z.rodung = JSON.parse(JSON.stringify(vorlage.rodung));   // gerodetes Land gehört zum Feld
  if (vorlage.zeit) z.zeit = { ...vorlage.zeit };
  if (vorlage.lager) z.lager = { ...vorlage.lager };
  if (vorlage.zufriedenheit) z.zufriedenheit = { ...vorlage.zufriedenheit };
  z.einwohner = [];
  z.naechsteId = Math.max(z.naechsteId, vorlage.naechsteId || 0);
  geaendert(z);
  return z;
}

/** Wo laufen die Angreifer auf das Dorf zu? seite = Seite ihres Volks ('n' | 'o' | 's' | 'w'), geschlossen = Mauerring zu.
    Je Seite wird vom Forum aus nach außen geschaut, wo die Mauer liegt (Strahlen nebeneinander, Mitte der Treffer).
    Ring zu: ein Tor auf ihrer Seite (nächst an der Achse), sonst ein Tor auf einer anderen Seite, sonst die Mauer auf
    ihrer Seite. Ring offen: die Lücke auf ihrer Seite (oder eine Seite ganz ohne Mauer), sonst eine Lücke anderswo.
    → { seite, art: 'tor' | 'mauer' | 'luecke' | 'offen', x, y (Kachel), tor (Gebäude oder null), stein } */
export function findeEingang(z, seite, geschlossen) {
  const mauer = new Map();
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.mauer || !imBetrieb(g)) continue;
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) mauer.set((g.x + dx) + ',' + (g.y + dy), g);
  }
  const forum = z.gebaeude.find(g => g.typ === 'forum');
  const fx = forum ? forum.x + Math.floor(GEBAEUDE.forum.b / 2) : MITTE, fy = forum ? forum.y + Math.floor(GEBAEUDE.forum.t / 2) : MITTE;
  const pruefe = s => {
    const [ax, ay] = AUSSEN[s], qx = ay ? 1 : 0, qy = ax ? 1 : 0;
    const kachel = (t, q) => [fx + ax * t + qx * q, fy + ay * t + qy * q];
    const treffer = [];
    for (let q = -12; q <= 12; q++) for (let t = 1; t < 26; t++) {
      const [x, y] = kachel(t, q);
      if (x < 0 || y < 0 || x >= 52 || y >= 52) break;
      const g = mauer.get(x + ',' + y);
      if (g) { treffer.push({ q, t, g }); break; }
    }
    if (treffer.length < 3) {
      /* keine Mauer auf dieser Seite: die Angreifer kommen bis an den Rand der Bebauung */
      let weit = 3;
      for (const g of z.gebaeude) {
        const def = GEBAEUDE[g.typ];
        if (!def || def.deko) continue;
        for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
          const rx = g.x + dx - fx, ry = g.y + dy - fy;
          if (Math.abs(rx * qx + ry * qy) <= 3) weit = Math.max(weit, rx * ax + ry * ay);
        }
      }
      const [x, y] = kachel(Math.min(24, weit + 2), 0);        // 24: auch bei weit gerodetem Land vor den Häusern
      return { art: 'offen', x, y, tor: null };
    }
    const ts = treffer.map(h => h.t).sort((a, b) => a - b), m = ts[Math.floor(ts.length / 2)];
    const qs = treffer.map(h => h.q), qmin = Math.min(...qs), qmax = Math.max(...qs), tVon = new Map(treffer.map(h => [h.q, h.t]));
    let luecke = null;
    for (let d = 0; d <= 12 && !luecke; d++) for (const q of d ? [-d, d] : [0]) {
      if (q < qmin || q > qmax) continue;
      const t = tVon.get(q);
      if (t == null || t > m + 1) { const [x, y] = kachel(m, q); luecke = { art: 'luecke', x, y, tor: null }; break; }
    }
    const tore = treffer.filter(h => h.g.typ === 'tor' && Math.abs(h.t - m) <= 1).sort((a, b) => Math.abs(a.q) - Math.abs(b.q));
    if (tore.length) { const [x, y] = kachel(tore[0].t, tore[0].q); return { art: 'tor', x, y, tor: tore[0].g, luecke }; }
    if (luecke) return { ...luecke, luecke };
    const [x, y] = kachel(m, 0);
    return { art: 'mauer', x, y, tor: null, luecke };
  };
  const reihe = [seite, ...{ n: ['o', 'w', 's'], s: ['w', 'o', 'n'], o: ['s', 'n', 'w'], w: ['n', 's', 'o'] }[seite] || ['n', 'o', 's', 'w']];
  const info = {};
  for (const s of reihe) info[s] = pruefe(s);
  let wahl;
  if (geschlossen) {
    const s = reihe.find(x => info[x].art === 'tor');
    wahl = s ? { seite: s, ...info[s] } : { seite, ...info[seite], art: 'mauer', tor: null };
  } else {
    const s = reihe.find(x => info[x].luecke || info[x].art === 'offen');
    wahl = !s ? { seite, ...info[seite], art: 'luecke', tor: null } : info[s].luecke ? { seite: s, ...info[s].luecke } : { seite: s, ...info[s] };
  }
  delete wahl.luecke;
  wahl.stein = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mauer.get((wahl.x + dx) + ',' + (wahl.y + dy))?.typ === 'steinmauer');
  return wahl;
}

function geoFuer(e) {
  const g = { wand: { ...GEO_FEST.wand }, querWO: GEO_FEST.querWO, querNS: GEO_FEST.querNS };
  if (e.seite === 'w') g.wand.w = e.x * K;
  else if (e.seite === 'o') g.wand.o = (e.x + 1) * K;
  else if (e.seite === 'n') g.wand.n = e.y * K;
  else g.wand.s = (e.y + 1) * K;
  if (e.seite === 'w' || e.seite === 'o') g.querWO = e.y * K + 21; else g.querNS = e.x * K + 16;
  return g;
}

/* Tür eines Gebäudes (Mitte der Unterkante) im Front-Raster der Seite. */
function tuerLokal(seite, g) {
  const def = GEBAEUDE[g.typ];
  return lokal(seite, (g.x + def.b / 2) * K, (g.y + def.t) * K + 3);
}

function neueUeberfallSzene(vorlage, lage, saat) {
  const zufall = festerZufall(saat);
  const look = lookVon(lage.volk);
  const z = dorfKopie(vorlage);
  const ein = findeEingang(z, SEITEN.includes(lage.seite) ? lage.seite : 'n', !!lage.ring);
  const seite = ein.seite;
  const S = {
    z, tore: {}, tuerme: { n: [], o: [], s: [], w: [] }, haeuser: z.gebaeude.filter(g => g.typ === 'haus' && imBetrieb(g)), bauten: [],
    stein: ein.stein, eigenesDorf: true, eingang: ein, geo: geoFuer(ein),
    look, zufall, gruppen: {}, phase: 'aufmarsch', ausgang: null, zeit: 0,
    offen: { n: false, o: false, s: false, w: false }, schaden: new Set(),
    einheiten: [], pfeile: [], steine: [], funken: [], staub: [], marken: [], rauch: [], qualm: [], fahne: null, salve: null,
    soll: {}, sollG: 0, fallPause: 0, nr: 1, rammBruch: {}, torStoss: {}, katapultTurm: {}, kamera: { x: 0, y: 0, zx: null, zy: null }, puffer: null,
    fallen: [], feuer: [], meldungen: [], milizGerufen: false, fronten: [seite]
  };
  geo(S);
  {
    /* Lichtung vor dem Eingang: 13 Kacheln hinaus, 5 zu jeder Seite (lokales Raster → Weltpixel) */
    const [ax, ay] = welt(seite, WX0 - 13 * K, TY - 5 * K), [bx, by] = welt(seite, WX0 - 4, TY + 5 * K);
    S.lichtung = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by) + 20 };
  }
  if (ein.tor) S.tore[seite] = ein.tor;
  else if (ein.art !== 'mauer') S.offen[seite] = true;
  const ex = (ein.x + 0.5) * K, ey = (ein.y + 0.5) * K;
  const nahe = (g, r) => { const def = GEBAEUDE[g.typ]; return Math.hypot((g.x + def.b / 2) * K - ex, (g.y + def.t / 2) * K - ey) <= r * K; };
  S.tuerme[seite] = z.gebaeude.filter(g => (g.typ === 'wachturm' || g.typ === 'balliste') && imBetrieb(g) && nahe(g, 10)).slice(0, 6);
  S.fallen = z.fallen.filter(g => imBetrieb(g) && nahe(g, 12)).map(g => ({ g, x: (g.x + 0.5) * K, y: (g.y + 0.5) * K, zu: false }));

  const neu = (s, einheit, sx, sy, mehr) => {
    const u = {
      id: S.nr++, seite: s, front: seite, einheit, gruppe: null, rolle: 'soldat', aussehen: Math.floor(zufall() * 8),
      fern: einheit === 'bogenschuetze' || einheit === 'schuetze', belagerung: false,
      x: lx(sx), y: ly(sy), slotX: lx(sx), slotY: ly(sy), richtung: s === 'e' ? 2 : 1, aktion: 'steht', stand: 'bereit', reserve: false,
      kontakt: false, hieb: zufall() * 0.6, hiebZeit: 0, schuss: 0.4 + zufall() * 1.6, fall: 0, takt: zufall() * 6, seitlich: 2, ...mehr
    };
    u.breite = halbeBreite(u.art || einheit);
    S.einheiten.push(u);
    return u;
  };

  /* --- die Angreifer: eine Gruppe, Krieger ihres Volks mit ihren besonderen Truppen --- */
  const plan = verteidigerPlan({ gegner: lage.gegner, merkmale: lage.merkmale }, [seite], { [seite]: 1 })[seite];
  const nahArten = [...plan.besondere, ...Array(plan.nah).fill(plan.fuss)];
  const p = plaetze('linie', nahArten.length, plan.schuetzen, zufall);
  const trupps = {};
  const setze = (art, q) => {
    trupps[art] = (trupps[art] || 0) + 1;
    const u = neu('e', art === 'schuetze' ? 'schuetze' : art, q[0], q[1], { gruppe: 'haupt', stand: 'marsch', art });
    u.breite = halbeBreite(art);
    u.kampfX = u.slotX; u.kampfY = u.slotY;
    u.x = u.slotX - 8.2 * K - zufall() * 30;
    return u;
  };
  nahArten.forEach((art, i) => setze(art, p.nah[i]));
  for (let i = 0; i < plan.schuetzen; i++) setze('schuetze', p.fern[i]);
  S.gruppen.haupt = { name: 'haupt', seite, formation: 'linie', figuren: nahArten.length + plan.schuetzen, trupps };

  /* --- die Verteidiger: eigene Soldaten vor dem Tor und auf der Mauer, dazu ein paar Leute aus dem Dorf --- */
  const sold = lage.soldaten || {};
  let fuss = 0;
  for (const id in sold) if (id !== 'rammbock' && id !== 'katapult') fuss += sold[id] || 0;
  const faktor = fuss ? Math.min(1, 22 / fuss) : 1;
  const nahIds = [], fernIds = [];
  for (const id of ['speertraeger', 'legionaer', 'wache', 'reiter', 'bogenschuetze']) {
    const n = sold[id] > 0 ? Math.max(1, Math.round(sold[id] * faktor)) : 0;
    for (let i = 0; i < n; i++) (id === 'bogenschuetze' ? fernIds : nahIds).push(id);
  }
  const dorfLeute = Math.max(1, Math.min(4, Math.round(((lage.miliz && lage.miliz.grund) || 2) / 2)));
  for (let i = 0; i < dorfLeute; i++) nahIds.push('miliz');
  /* Tor zu: die Nahkämpfer stehen vor dem Tor. Offen (Lücke oder keine Mauer): sie warten dahinter, die Angreifer
     kommen durch die Lücke herein. */
  const offen = S.offen[seite], nahX = s => offen ? 10.9 + s * 0.55 : 8.35 - s * 0.55;
  nahIds.forEach((id, i) => {
    const spalte = Math.floor(i / 7), k = Math.min(7, nahIds.length - spalte * 7);
    const sy = 5.62 + ((i % 7) - (k - 1) / 2) * 0.6;
    if (id === 'miliz') neu('g', 'miliz', nahX(spalte), sy, { art: 'volk', werkzeug: WERKZEUGE[i % WERKZEUGE.length] });
    else neu('g', id, nahX(spalte), sy, { art: id === 'reiter' ? 'reiter' : 'fuss' });
  });
  fernIds.forEach((id, i) => {
    const spalte = Math.floor(i / 4), k = Math.min(4, fernIds.length - spalte * 4);
    neu('g', id, (offen ? 12.4 : 11.3) + spalte * 0.42, 5.55 + ((i % 4) - (k - 1) / 2) * 0.5, { art: 'fuss' });
  });
  S.zahlG = S.einheiten.filter(u => u.seite === 'g').length;
  S.sollG = S.zahlG;
  S.soll.haupt = S.gruppen.haupt.figuren;
  S.turmSchuss = S.tuerme[seite].map((t, i) => ({ front: seite, turm: t, x: (t.x + 1) * K, y: t.y * K - 6, rest: 1 + i * 0.7, bolzen: t.typ === 'balliste' }));
  const blick = szeneFrontPunkt(S, 'haupt');
  S.kamera.x = blick[0]; S.kamera.y = blick[1];
  return S;
}

/** „Alle an die Mauer“: Einwohner rennen aus den Häusern zum Tor und kämpfen mit (Figuren: drei von vier, höchstens 12).
    → Zahl der neuen Figuren. */
export function szeneMiliz(S, leute) {
  geo(S);
  if (!S.eigenesDorf || S.milizGerufen) return 0;
  S.milizGerufen = true;
  const seite = S.fronten[0], z = S.zufall;
  const n = Math.max(1, Math.min(12, Math.ceil((leute || 0) * 0.75)));
  /* sie kommen aus den Häusern nahe am Tor (bis 7 Kacheln), sonst aus den Gassen gleich dahinter */
  const quellen = S.haeuser.map(h => tuerLokal(seite, h)).filter(q => q[0] > WX1 + 8 && Math.hypot(q[0] - WX1, q[1] - TY) < 7 * K)
    .sort((a, b) => Math.hypot(a[0] - WX1, a[1] - TY) - Math.hypot(b[0] - WX1, b[1] - TY)).slice(0, 5);
  for (let i = 0; i < n; i++) {
    const von = quellen.length && i % 2 === 0 ? quellen[(i / 2) % quellen.length] : [WX1 + (2.5 + (i % 3) * 0.8) * K, TY + ((i % 5) - 2) * 14];
    const spalte = Math.floor(i / 4);
    const u = {
      id: S.nr++, seite: 'g', front: seite, einheit: 'miliz', gruppe: null, rolle: 'volk', art: 'volk', aussehen: Math.floor(z() * 8),
      werkzeug: WERKZEUGE[Math.floor(z() * WERKZEUGE.length)], fern: false, belagerung: false,
      x: von[0] + (z() - 0.5) * 10, y: von[1] + (z() - 0.5) * 8, slotY: ly(5.62 + ((i % 4) - 1.5) * 0.7),
      slotX: S.offen[seite] ? WX1 + (0.9 + spalte * 0.55) * K : WX0 - (0.9 + spalte * 0.55) * K,
      richtung: 1, aktion: 'geht', stand: 'marsch', rennt: true, reserve: false, kontakt: false, hieb: z() * 0.6, hiebZeit: 0, schuss: 9,
      fall: 0, takt: z() * 6, seitlich: 1, breite: 0
    };
    S.einheiten.push(u);
  }
  S.zahlG += n;
  S.torAufBis = S.zeit + 4.5;                // das Tor geht kurz auf, damit sie hinauskönnen
  [S.kamera.zx, S.kamera.zy] = welt(seite, WX1 + K, TY);   // das Bild schwenkt ans Tor, man sieht sie kommen
  return n;
}

/* Ende eines Überfalls: gehalten (die Angreifer fliehen) oder geplündert/in die Häuser (die Verteidiger laufen in die
   Häuser, das Tor bricht, Plünderer tragen Säcke vom Lager weg, getroffene Gebäude brennen). */
function endeUeberfall(S, ausgang, mehr) {
  S.phase = 'ende'; S.ausgang = ausgang; S.salve = null;
  const z = S.zufall, seite = S.fronten[0];
  const angreifer = S.einheiten.filter(u => u.seite === 'e' && lebt(u)), verteidiger = S.einheiten.filter(u => u.seite === 'g' && lebt(u));
  if (ausgang === 'gehalten') {
    for (const u of angreifer) { u.stand = 'flieht'; u.zx = WX0 - (12 + z() * 2) * K; u.zy = u.y + (z() - 0.5) * 16; u.stolpert = 0; }
    for (const u of verteidiger) u.stand = 'jubelt';
    return;
  }
  if (!S.offen[seite]) brichTor(S, seite);
  [S.kamera.zx, S.kamera.zy] = welt(seite, WX1 + 2.5 * K, TY);   // das Bild geht mit ins Dorf
  const tor = [WX1 + 8, TY];
  const nah = (a, b) => Math.hypot(a[0] - tor[0], a[1] - tor[1]) - Math.hypot(b[0] - tor[0], b[1] - tor[1]);
  const haeuser = S.haeuser.map(h => tuerLokal(seite, h)).sort(nah).slice(0, 4);
  verteidiger.forEach((u, i) => {
    const h = haeuser.length ? haeuser[i % haeuser.length] : [WX1 + 6 * K, TY];
    u.stand = 'flieht'; u.zx = h[0] + (z() - 0.5) * 8; u.zy = h[1]; u.insHaus = true;
  });
  /* Ziel der Plünderer: ein Lager (oder das Forum) nahe am Tor; liegt keins in 8 Kacheln, nehmen sie, was in den
     nächsten Betrieben liegt – sonst laufen sie zu weit aus dem Bild, bevor das Ergebnis kommt */
  const naheTuer = g => tuerLokal(seite, g), weit = p => Math.hypot(p[0] - tor[0], p[1] - tor[1]);
  let ziel = S.z.gebaeude.filter(g => (g.typ === 'lager' || g.typ === 'forum') && imBetrieb(g)).map(naheTuer).filter(p => p[0] > WX1 && weit(p) < 8 * K).sort(nah).slice(0, 2);
  if (!ziel.length) ziel = S.z.gebaeude.filter(g => { const d = GEBAEUDE[g.typ]; return imBetrieb(g) && !d.mauer && !d.deko && d.gruppe !== 'verteidigung'; })
    .map(naheTuer).filter(p => p[0] > WX1 + 8).sort(nah).slice(0, 2);
  if (!ziel.length) ziel = [[WX1 + 5 * K, TY]];
  angreifer.forEach((u, i) => {
    u.stolpert = 0;
    if (u.art === 'elefant' || u.art === 'streitwagen' || u.fern || i % 3 === 2) { u.stand = 'jubelt'; return; }
    const p = ziel[i % ziel.length];
    u.stand = 'pluendert'; u.zx = p[0] + (z() - 0.5) * 24; u.zy = p[1] + (z() - 0.5) * 14;
  });
  for (const id of mehr.brennt || []) {
    const g = S.z.gebaeude.find(b => b.id === id);
    if (!g) continue;
    const def = GEBAEUDE[g.typ];
    const x = (g.x + def.b / 2) * K, y = (g.y + def.t * 0.45) * K;
    S.feuer.push({ g, x, y, t: -0.8 - z() * 2.5, breit: def.b >= 3 });
    S.rauch.push({ x, y: y - 14, rest: 1.2 + z() * 2 });
  }
}

/* Figuren im eigenen Dorf: Angreifer im Look ihres Volks, Verteidiger als eigene Soldaten oder Dorf-Leute mit Werkzeug. */
function zeichneImDorf(c, S, u, r, geht, t, tt, x, y) {
  if (u.seite === 'e') {
    zeichneFeind(c, u.art, S.look, u.aussehen, r, geht, t, u.takt, x, y, u.seitlich);
    if (u.sack) zeichneSack(c, x, y - (u.art === 'reiter' ? 8 : 0));
    return;
  }
  if (u.art === 'reiter') { zeichneEigenenReiter(c, u.aussehen, r, geht, t, u.takt, x, y); return; }
  if (u.art === 'volk') {
    const haut = u.stand === 'kampf' && !geht;
    zeichneFigurBau(c, {
      typ: 'volk', aussehen: u.aussehen % 8, richtung: r, pose: geht ? 'geht' : haut ? 'arbeitet' : 'steht',
      bild: geht ? Math.floor(tt * 7) % 4 : haut ? ((tt * 1.4) % 1 < 0.55 ? 0 : 1) : 0, werkzeug: u.werkzeug || 'hacke'
    }, x, y);
    return;
  }
  eigeneFigur(c, S.z, u.einheit, u.aussehen, r, geht ? 'geht' : 'steht', u.id, x, y, tt);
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

function ueberfallStand(S) {
  const n = f => S.einheiten.filter(f).length;
  return {
    eigenesDorf: true, eingang: { seite: S.eingang.seite, art: S.eingang.art, x: S.eingang.x, y: S.eingang.y, tor: !!S.eingang.tor },
    angreifer: n(u => u.seite === 'e' && lebt(u)), verteidiger: n(u => u.seite === 'g' && lebt(u)),
    miliz: n(u => u.seite === 'g' && u.art === 'volk' && lebt(u)), tuerme: S.tuerme[S.fronten[0]].length,
    ballisten: S.tuerme[S.fronten[0]].filter(t => t.typ === 'balliste').length, bolzen: S.pfeile.filter(a => a.bolzen).length,
    fallen: S.fallen.length, fallenZu: S.fallen.filter(f => f.zu).length, feuer: S.feuer.length,
    pluendern: n(u => u.stand === 'pluendert'), saecke: n(u => u.sack && lebt(u)), imHaus: n(u => u.insHaus && u.stand === 'weg'),
    ausgang: S.ausgang
  };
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

/** Für Tests: Plätze einer Formation (Kacheln im Front-Raster). */
export const plaetzeFuer = plaetze;
