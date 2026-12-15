/* Sprites der Gruppe D: Verteidigung (Palisade, Steinmauer, Tor, Wachturm, Graben),
   Deko (Zypresse, Busch, Blumenbeet, Bank, Brunnen) und die Baustelle.

   Aufbau dieser Datei:
     1  Schrägansicht aus einer Höhenkarte (gemeinsames Werkzeug für Mauern, Tor, Turm)
     2  Steinmauer        3  Palisade        4  Tor        5  Wachturm        6  Graben
     7  Deko              8  Baustelle

   Blick wie in der Stilprobe: von schräg vorn oben. Ein Ding, das h Weltpixel hoch ist, ragt im Bild
   h Pixel nach oben; seine Oberseite sieht man darüber von oben. Licht von oben rechts. */

import { registriereGebaeude } from './register.js';
import { GEBAEUDE } from '../../daten/gebaeude.js';
import { nachbarMaske, gebaeudeAuf } from '../../kern/raster.js';
import { helligkeit, zeitInfo } from '../../kern/zeit.js';
import { px, spr, leinwand } from '../pixel.js';

/* ====================================================================================================
   1  Schrägansicht aus einer Höhenkarte
   ----------------------------------------------------------------------------------------------------
   Statt jede der 16 Mauer-Formen von Hand zu zeichnen, beschreibt man die Mauer von oben:
   zelle(x, y) sagt für jeden Punkt der Grundfläche, wie hoch dort gebaut ist. Daraus entsteht das Bild
   von schräg vorn – Ecken, T-Stücke und Enden passen dadurch immer zusammen.

   zelle(x, y) → null (leer) oder {
     h       Höhe in Weltpixeln
     teil    Name des Bauteils (zwischen verschiedenen Teilen entsteht eine Kante)
     rang    das Teil mit dem höheren Rang bekommt die Kante (bei gleichem Rang das vordere / rechte)
     kante   Farbe dieser Kante (Standard 'k')
     sockel  { h, teil, rang, kante } – so heißt die Vorderseite unterhalb dieser Höhe (z. B. Wand unter der Zinne)
   }
   farbeVon(p) → Palettenzeichen. p = { x, y, hz (Höhe des Pixels über dem Boden), oben (Oberseite?), teil, z (die Zelle) }
   Gezeichnet werden die Zellen x0 ≤ x < x1, y0 ≤ y < y1. Eine Zelle weiter außen wird nur gefragt,
   damit an Nahtstellen zum Nachbarstück kein Umriss entsteht. */
const VIER = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function schraeg(c, x0, x1, y0, y1, zelle, farbeVon) {
  const b = x1 - x0 + 2, versatz = 300;
  const nr = (x, s) => (s + versatz) * b + (x - x0 + 1);
  const bild = new Map();
  for (let y = y0 - 1; y < y1; y++) {
    for (let x = x0 - 1; x <= x1; x++) {
      const z = zelle(x, y);
      if (!z) continue;
      const aussen = x < x0 || x >= x1 || y < y0;
      for (let s = y - z.h; s <= y; s++) {
        const hz = y - s, oben = hz === z.h;
        const von = !oben && z.sockel && hz < z.sockel.h ? z.sockel : z;
        bild.set(nr(x, s), { x, y, s, hz, oben, z, aussen, teil: von.teil, rang: von.rang || 0, kante: von.kante || 'k' });
      }
    }
  }
  for (const p of bild.values()) {
    if (p.aussen) continue;
    let f = null;
    for (const [dx, ds] of VIER) {
      const q = bild.get(nr(p.x + dx, p.s + ds));
      if (!q) { f = 'k'; break; }
      if (q.teil !== p.teil && (p.rang > q.rang || (p.rang === q.rang && (p.y > q.y || (p.y === q.y && p.x > q.x))))) f = p.kante;
    }
    px(c, p.x, p.s, 1, 1, f || farbeVon(p));
  }
}

/* Rest beim Teilen, auch für negative Zahlen richtig. */
function mod(a, n) { return ((a % n) + n) % n; }

/* Fester „Würfel“ aus zwei Zahlen: 0 … n-1. Gleiche Eingabe = gleiches Ergebnis. */
function wuerfel(a, b, n) {
  let h = Math.imul(a * 7349 + 13, 0x9E3779B1) ^ Math.imul(b * 5179 + 71, 0x85EBCA6B);
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 13;
  return (h >>> 0) % n;
}

/* Nachbarn, an die sich Mauerstücke anschließen: jedes Gebäude mit def.mauer (auch Tor, Turm, Baustellen davon). */
function istMauer(g) { return !!g && !!GEBAEUDE[g.typ]?.mauer; }
function mauerMaske(z, geb) { return nachbarMaske(z, geb.x, geb.y, istMauer); }

/* Steht das Tor in einer senkrechten Mauer? (Nachbarn nur oben/unten.) Sonst zeigt es nach vorn. */
function torSenkrecht(z, tor) {
  const m = mauerMaske(z, tor);
  return (m & 5) !== 0 && (m & 10) === 0;
}

const imBau = g => g.status === 'bau' || g.status === 'umzug';
const NACHBARN = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];      // dx, dy, Bit der Maske

/* Variante eines Mauerstücks: die Nachbar-Maske 0 … 15, bei Bedarf mit Zusätzen:
     'b' + Maske   diese Nachbarn sind noch im Bau: Der Arm dorthin endet sauber an der Kachelgrenze.
     't' + Maske   dort steht ein Wachturm (nur links/rechts): Der Arm reicht 2 Pixel weiter bis an den Turm.
   Sonderfall: Liegt direkt darüber ein Tor in einer senkrechten Mauer, beginnt das Stück etwas später
   ('k0' / 'k1' = kurz, ohne / mit Nachbar unten) mit einem Torpfeiler, damit man den Durchgang sieht.
   Beispiele: '10' · '10b2' · '2t8' · 'k1' */
function mauerVariante(geb, z) {
  let m = 0, bau = 0, turm = 0;
  for (const [dx, dy, bit] of NACHBARN) {
    const n = gebaeudeAuf(z, geb.x + dx, geb.y + dy);
    if (!istMauer(n)) continue;
    m |= bit;
    if (imBau(n)) bau |= bit;
    else if ((n.typ === 'wachturm' || n.typ === 'balliste') && (bit & 10)) turm |= bit;   // Balliste: Wand wie beim Turm 2 Pixel eingerückt
  }
  const oben = gebaeudeAuf(z, geb.x, geb.y - 1);
  let v;
  if ((m & 1) && !(bau & 1) && GEBAEUDE[oben.typ].tor && torSenkrecht(z, oben)) {
    if (!(m & 10)) v = 'k' + (m & 4 ? 1 : 0);
    else { m &= ~1; v = String(m); }
  } else v = String(m);
  bau &= m; turm &= m;
  return v + (bau ? 'b' + bau : '') + (turm ? 't' + turm : '');
}

/* Variante → { m: Maske, kurz, bau: Maske, turm: Maske, nied: Maske }
   'n' + Maske (nur Steinmauer Stufe 2): dort schließt ein niedrigeres Mauerstück an (Stufe 1, Palisade). */
function leseVariante(variante) {
  const t = /^(k?)(\d*)(?:b(\d+))?(?:t(\d+))?(?:n(\d+))?$/.exec(variante || '') || [];
  const kurz = t[1] === 'k';
  return { m: kurz ? (t[2] === '1' ? 4 : 0) : Number(t[2]) || 0, kurz, bau: Number(t[3]) || 0, turm: Number(t[4]) || 0, nied: Number(t[5]) || 0 };
}

/* Wie weit ein waagerechter Arm nach links und rechts reicht (x von … bis) und was davon gezeichnet wird.
   Normal 2 Pixel über die Kachel hinaus (ohne Umriss, das Nachbarstück schließt an), bei einem Nachbarn im Bau
   nur bis zur Kachelgrenze (mit Umriss), bei einem Turm 2 Pixel weiter bis an dessen Wand. */
function armEnden(v) {
  const L = v.m & 8, R = v.m & 2;
  return {
    x0: !L ? null : (v.bau & 8) ? 0 : (v.turm & 8) ? -4 : -2,
    x1: !R ? null : (v.bau & 2) ? 32 : (v.turm & 2) ? 36 : 34,
    zx0: (v.turm & 8) ? -2 : 0, zx1: (v.turm & 2) ? 34 : 32,       // gezeichneter Bereich
    oben: (v.bau & 1) ? 0 : -2                                       // Beginn eines Arms nach oben
  };
}

/* Ein paar Grashalme am Fuß (wie in der Stilprobe), damit Mauern nicht auf dem Boden „kleben“. */
function grasFuss(c, x0, x1, y, zufall, menge) {
  for (let n = 0; n < menge; n++) {
    const x = x0 + Math.floor(zufall() * (x1 - x0 - 2));
    px(c, x, y - 3, 1, 3, 'G'); px(c, x + 1, y - 2, 1, 2, 'h');
    if (zufall() < 0.5) px(c, x - 1, y - 1, 1, 1, 'j');
  }
}

/* ====================================================================================================
   2  Steinmauer
   ----------------------------------------------------------------------------------------------------
   32 hoch, 14 dick. Waagerechte Züge stehen an der Unterkante der Kachel (man sieht die Vorderseite und
   darüber den Wehrgang), senkrechte Züge laufen durch die Kachelmitte (man sieht den Wehrgang von oben,
   mit Zinnen an beiden Seiten). */
const M_HOCH = 32;
const WAND1 = { h: M_HOCH, teil: 'wand', rang: 2 };
/* Torpfeiler am Beginn eines kurzen Stücks; grenzen = Grundriss, daraus entsteht die Deckplatte als flache Pyramide */
const PFEILER1 = { h: M_HOCH + 9, teil: 'pfeiler', rang: 3, sockel: WAND1, grenzen: [8, 20, 24, 30] };

function steinZelle(v, H = M_HOCH) {
  const { m, kurz } = v, arm = armEnden(v);
  const WAND = H === M_HOCH ? WAND1 : { h: H, teil: 'wand', rang: 2 };   // H = Wandhöhe (Stufe 2: höher)
  const PFEILER = H === M_HOCH ? PFEILER1 : { ...PFEILER1, h: H + 9, sockel: WAND };
  const hoch2 = H > M_HOCH;
  const O = kurz ? 0 : m & 1, R = m & 2, U = m & 4, L = m & 8;
  const hatH = !!(L || R), hatV = !!(O || U || kurz), frei = !hatH && !hatV;
  const hx0 = L ? arm.x0 : hatV ? 8 : 1, hx1 = R ? arm.x1 : hatV ? 24 : 31;
  const vy0 = kurz ? 20 : O ? arm.oben : hatH ? 18 : 1;
  const fuss = (x, y) =>
    ((hatH || frei) && x >= hx0 && x < hx1 && y >= 18 && y < 32) ||
    (hatV && x >= 8 && x < 24 && y >= vy0 && y < 32);
  const zinne = h => ({ h, teil: 'zinne', rang: 3, sockel: WAND });
  const bruest = { h: H + 2, teil: 'bruest', rang: 1, kante: 'S', sockel: WAND };
  const krone = { h: H, teil: 'krone', rang: 1, sockel: WAND };
  return (x, y) => {
    if (!fuss(x, y)) return null;
    if (kurz && y < 30) return PFEILER;                     // Torpfeiler: hier beginnt die Mauer unter einem Tor
    const imArm = hatV && x >= 8 && x < 24;                 // Spalten des senkrechten Zugs
    const links = x < 13, rechts = x >= 19;
    /* Zinnen an der Vorderkante (nicht dort, wo der Wehrgang nach unten weiterläuft) */
    if (y >= 28 && !(U && imArm)) {
      const xm = mod(x, 16);
      if ((xm >= 3 && xm < 13) || (!L && x < 13) || (!R && x >= 19)) return zinne(H + (hoch2 ? 8 : 7));
    }
    /* Zinnen an den Seiten des senkrechten Zugs, wo er frei steht */
    if (imArm && ((links && !fuss(7, y)) || (rechts && !fuss(24, y)))) {
      return mod(y, 16) < 7 ? zinne(H + 6) : bruest;
    }
    /* niedrige Brüstung: Rückkante des waagerechten Zugs, Enden */
    if (!fuss(x, y - 2) || !fuss(x - 2, y) || !fuss(x + 2, y)) return bruest;
    return krone;
  };
}

/* Töne der Quader: Platz im Verband → Farbe (überwiegend grau, einzelne heller oder dunkler). */
const QUADER_TON = ['5', 'S', '5', '5', 'S', '5', '5', 's', 'S', '5'];
const QUADER_HELL = { '5': 's', s: '4', S: '5' };

/* Farbe eines Pixels der Quaderwand. r = Zeile von oben (0 = direkt unter der Krone), 6 Pixel je Lage. */
function quaderFarbe(x, r, lagen = 5) {
  if (r <= 0) return 'z';                                   // Schatten unter Krone und Zinnen: zwei Zeilen
  if (r === 1) return mod(x, 16) === 0 ? 'z' : 'S';
  r -= 1;
  const lage = Math.floor((r - 1) / 6), zeile = (r - 1) % 6;
  if (zeile === 5 && lage < lagen) return 'z';                 // Lagerfuge
  const xv = x + (lage % 2 ? 8 : 0), im = mod(xv, 16);
  if (im === 0) return 'z';                                 // Stoßfuge
  const ton = QUADER_TON[(mod(Math.floor(xv / 16), 2) + lage * 3) % QUADER_TON.length];
  if (zeile === 0) return QUADER_HELL[ton];                    // Lichtkante oben am Quader
  if (im === 1) return ton === 'S' ? 'z' : 'S';             // linke Seite im Schatten
  if (wuerfel(xv, r, 13) === 0) return ton === 'S' ? '5' : 'S';   // Flecken
  return ton;
}

function steinFarbe(p) {
  if (p.teil === 'wand') return quaderFarbe(p.x, M_HOCH - 1 - p.hz);
  return steinFarbeOben(p);
}
function steinFarbeOben(p) {
  if (p.teil === 'zinne') {
    if (p.oben) return 'q';
    return wuerfel(p.x, p.hz + p.y, 7) === 0 ? '5' : 's';
  }
  if (p.teil === 'pfeiler') {
    if (!p.oben) return p.hz >= p.z.h - 2 ? '4' : p.hz === p.z.h - 3 ? 'z' : wuerfel(p.x, p.hz, 7) === 0 ? '5' : 's';
    /* Deckplatte: vier schräge Flächen, die rechte im Licht */
    const [x0, y0, x1, y1] = p.z.grenzen;
    const l = p.x - x0, r = x1 - 1 - p.x, hinten = p.y - y0, vorn = y1 - 1 - p.y, nah = Math.min(l, r, hinten, vorn);
    return nah === r ? 'q' : nah === hinten ? '4' : nah === l ? '5' : 's';
  }
  if (p.teil === 'bruest') return p.oben ? '4' : 'S';
  /* Wehrgang: Platten, etwas dunkler als die Zinnen */
  if (mod(p.x + (mod(p.y, 16) < 8 ? 0 : 4), 8) === 0 || mod(p.y, 8) === 0) return 'S';
  return wuerfel(p.x, p.y, 9) === 0 ? 's' : '5';
}

/* Stufe 2 „verstärkt“ (ab Forum 7): 6 höher (38, so hoch wie der Torbau), höhere Zinnen, unten ein Sockel aus
   dunklen Bossenquadern, Stützpfeiler vor der Wand (waagerecht: einer je Kachel, 2 Pixel vor der Kachel;
   senkrecht: an beiden Seiten). Zu einem niedrigeren Nachbarn (Variante 'n') sieht das Bild dort dessen Form,
   damit an der Stufe ein sauberer Umriss entsteht; das Nachbarstück selbst bleibt, wie es ist. */
const M_HOCH2 = 38;
const STUETZE = { teil: 'stuetze', rang: 3 };
const SOCKEL2 = { h: 7, teil: 'sockel', rang: 3 };

function steinZelleStark(v) {
  const hoch = steinZelle(v, M_HOCH2), niedrig = steinZelle(v);
  const { m, kurz, nied } = v;
  const O = kurz ? 0 : m & 1, U = m & 4, hatH = !!(m & 10), hatV = !!(O || U || kurz);
  return (x, y) => {
    if ((x < 0 && (nied & 8)) || (x >= 32 && (nied & 2)) || (y < 0 && (nied & 1))) return niedrig(x, y);
    const z = hoch(x, y);
    if (z) return z;
    /* Stützpfeiler vor einer waagerechten Wand (nicht dort, wo der Zug nach unten weiterläuft) */
    if ((hatH || (!hatV && !kurz)) && !U && y >= 32 && y < 34 && x >= 12 && x < 20) return { ...STUETZE, h: y === 32 ? 25 : 19 };
    /* Sockel: ein Absatz aus Bossenquadern vor der ganzen Vorderseite */
    if (y === 32 && !(U && x >= 8 && x < 24)) { const w = hoch(x, 31); if (w && w.teil !== 'pfeiler') return SOCKEL2; }
    /* Stützpfeiler an den Seiten eines senkrechten Zugs, wo er frei steht */
    if (hatV && !kurz && y >= 6 && y < 16) {
      const links = x >= 5 && x < 8 && hoch(8, y) && !hoch(7, y), rechts = x >= 24 && x < 27 && hoch(23, y) && !hoch(24, y);
      if (links || rechts) return { ...STUETZE, h: (x === 5 || x === 26) ? 18 : 24 };
    }
    return null;
  };
}

function steinFarbeStark(p) {
  if (p.teil === 'wand') {
    const wh = p.z.sockel ? p.z.sockel.h : p.z.h;
    if (p.hz < 7) {                                         // Sockel aus Bossenquadern
      if (p.hz === 6) return 'q';
      if (p.hz === 0) return 'z';
      const xv = p.x + (p.hz < 3 ? 6 : 0);
      return mod(xv, 12) === 0 ? 'z' : mod(xv, 12) === 1 || p.hz === 5 ? 's' : 'S';
    }
    return quaderFarbe(p.x, wh - 1 - p.hz, 6);
  }
  if (p.teil === 'sockel') {
    if (p.oben) return 'q';
    const xv = p.x + (p.hz < 3 ? 6 : 0);
    if (p.hz === 3 || mod(xv, 12) === 0) return 'k';                // Fugen
    return p.hz === 6 || p.hz === 2 ? 'S' : mod(xv, 12) === 1 ? 'S' : 'z';   // dunkle Bossenquader, Lichtkante oben und links
  }
  if (p.teil === 'stuetze') {
    if (p.oben) return 'q';
    if (mod(p.hz, 6) === 0) return 'S';
    return p.x === 12 ? '5' : p.x >= 18 ? 'q' : 's';
  }
  return steinFarbeOben(p);
}

/* Die Variante der Steinmauer: wie bei allen Mauern, bei Stufe 2 dazu die niedrigeren Nachbarn ('n' + Maske). */
function steinmauerVariante(geb, z) {
  let v = mauerVariante(geb, z);
  if ((geb.stufe || 1) < 2) return v;
  let nied = 0;
  for (const [dx, dy, bit] of NACHBARN) {
    if (bit === 4) continue;                                // unten deckt das vordere Stück die Stufe selbst ab
    const n = gebaeudeAuf(z, geb.x + dx, geb.y + dy);
    if (!istMauer(n) || imBau(n)) continue;
    if (n.typ === 'palisade' || (n.typ === 'steinmauer' && (n.stufe || 1) < 2)) nied |= bit;
  }
  return v + (nied ? 'n' + nied : '');
}

registriereGebaeude('steinmauer', {
  hoehe: 44, rand: 2,
  variante: steinmauerVariante,
  eigeneStufen: true,                                       // Stufe 2 „verstärkt“ zeichnet sich selbst (höher, Pfeiler), statt Wimpel
  zeichne(c, info) {
    const v = leseVariante(info.variante), { m, kurz } = v, arm = armEnden(v);
    if ((info.stufe || 1) >= 2) schraeg(c, arm.zx0, arm.zx1, 0, 34, steinZelleStark(v), steinFarbeStark);
    else schraeg(c, arm.zx0, arm.zx1, 0, 32, steinZelle(v), steinFarbe);
    const senkrecht = !(m & 10) && ((m & 5) || kurz);
    if (senkrecht) grasFuss(c, 9, 23, 32, info.zufall, 2);
    else grasFuss(c, (m & 8) ? 0 : 3, (m & 2) ? 32 : 29, 32, info.zufall, 3);
  }
});

/* ====================================================================================================
   3  Palisade
   ----------------------------------------------------------------------------------------------------
   Angespitzte Stämme, etwa 36 hoch, verschieden lang. Waagerecht: eine Reihe Stämme an der Unterkante.
   Senkrecht: eine Reihe Stämme durch die Kachelmitte, man sieht die Spitzen hintereinander. */
const STAMM = [0, 6, 13, 19, 26, 32];                       // Grenzen der fünf Stämme je Kachel
const STAMM_PLUS = [0, 2, 1, 3, 0, 2, 3, 1];                // Stämme sind verschieden lang

function stammBei(v) {                                      // → [Nummer, Anfang, Ende] (auch außerhalb der Kachel)
  const kachel = Math.floor(v / 32), vm = v - kachel * 32;
  let i = 0;
  while (vm >= STAMM[i + 1]) i++;
  return [kachel * 5 + i, kachel * 32 + STAMM[i], kachel * 32 + STAMM[i + 1]];
}

function palisadeZelle(v) {
  const { m, kurz } = v, arm = armEnden(v);
  const O = kurz ? 0 : m & 1, R = m & 2, U = m & 4, L = m & 8;
  const hatH = !!(L || R), hatV = !!(O || U || kurz), frei = !hatH && !hatV;
  const hx0 = L ? arm.x0 : hatV ? 12 : 0, hx1 = R ? arm.x1 : hatV ? 20 : 32;
  const vy0 = kurz ? 19 : O ? arm.oben : hatH ? 26 : 0;
  return (x, y) => {
    const inV = hatV && x >= 12 && x < 20 && y >= vy0 && y < 32;
    const inH = (hatH || frei) && x >= hx0 && x < hx1 && y >= 26 && y < 32;
    if (!inV && !inH) return null;
    let [nx, ax, bx] = stammBei(inV ? 16 : x);
    if (inV) { ax = 12; bx = 20; } else if (hatV && bx === 13) bx = 12; else if (hatV && ax === 19) ax = 20;
    const [ny, ay, by] = stammBei(inV ? y : 29);
    const dx = x - (ax + bx - 1) / 2, dy = y - (ay + by - 1) / 2;       // Abstand von der Stamm-Mitte
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    const hoch = 34 + STAMM_PLUS[mod(nx * 3 + ny * 5, 8)];
    const ab = Math.max(0, Math.round((d - 0.5) * 2));                   // die Spitze
    return { h: hoch - ab, hoch, teil: 's' + nx + '_' + ny, rang: 1, kante: 'N', dx, breit: bx - ax, vorn: by >= 32 || !inV };
  };
}

function palisadeFarbe(p) {
  const { dx, breit, hoch } = p.z;
  if (p.hz >= hoch - 5) return dx < 0 ? 'e' : p.hz >= hoch - 1 ? 'w' : 'H';   // frisch angespitztes Holz
  if (p.hz === hoch - 6) return 'B';                                          // Schattenrand unter dem Anschnitt
  const i = dx + (breit - 1) / 2;                                              // Spalte im Stamm, 0 = links
  if (i <= 1) return 'B';
  if (wuerfel(p.x * 3 + p.y, p.hz >> 1, 9) === 0) return 'B';                  // Rinde
  if (i >= breit - 3 && i < breit - 1) return wuerfel(p.x, p.hz, 5) === 0 ? 'b' : 'e';
  return 'b';
}

/* Querriegel mit Seil-Bindungen über eine Reihe Stämme (x0 … x1, Höhe hz über dem Boden). */
function riegel(c, x0, x1, hz, endeLinks, endeRechts) {
  const y = 32 - hz;
  px(c, x0, y - 1, x1 - x0, 1, 'k');
  px(c, x0, y, x1 - x0, 1, 'H');
  px(c, x0, y + 1, x1 - x0, 1, 'e');
  px(c, x0, y + 2, x1 - x0, 1, 'k');
  if (endeLinks) px(c, x0, y - 1, 1, 4, 'k');
  if (endeRechts) px(c, x1 - 1, y - 1, 1, 4, 'k');
  for (let i = 0; i < 5; i++) {
    const mitte = Math.floor((STAMM[i] + STAMM[i + 1]) / 2);
    if (mitte < x0 + 2 || mitte > x1 - 3 || i % 2 === 1) continue;
    px(c, mitte - 1, y - 1, 2, 4, 't'); px(c, mitte, y, 1, 2, 'T');
  }
}

registriereGebaeude('palisade', {
  hoehe: 44, rand: 2,
  variante: mauerVariante,
  zeichne(c, info) {
    const v = leseVariante(info.variante), { m, kurz } = v, arm = armEnden(v);
    schraeg(c, arm.zx0, arm.zx1, 0, 32, palisadeZelle(v), palisadeFarbe);
    const waagerecht = (m & 10) || (!(m & 5) && !kurz);
    if (waagerecht) {
      const hatV = (m & 5) || kurz;
      const x0 = (m & 8) ? arm.zx0 : hatV ? 12 : 0, x1 = (m & 2) ? arm.zx1 : hatV ? 20 : 32;
      if (x1 - x0 > 6) {
        const zuL = !(m & 8) || !!(v.bau & 8), zuR = !(m & 2) || !!(v.bau & 2);     // Ende mit Umriss schließen?
        riegel(c, x0, x1, 24, zuL, zuR);
        riegel(c, x0, x1, 9, zuL, zuR);
      }
      grasFuss(c, x0 + 1, x1 - 1, 32, info.zufall, 3);
    } else grasFuss(c, 12, 20, 32, info.zufall, 1);
  }
});

/* ====================================================================================================
   4  Tor
   ----------------------------------------------------------------------------------------------------
   Das Tor passt sich seinen Nachbarn an. Die Variante setzt sich zusammen aus:
     Richtung:  'h' in waagerechter Mauer (oder frei): Torbau von vorn, Durchgang offen, Flügel aufgeklappt.
                'v' in senkrechter Mauer: Lücke in der Mauer zwischen zwei Pfeilern; am oberen hängt der Torflügel,
                    nach links aufgeschwungen. (Von vorn oben sieht man in eine senkrechte Mauer nicht hinein –
                    darum eine Lücke statt eines Torbogens.)
     Baustoff:  's' Stein, sobald eine Steinmauer oder ein Turm anschließt, sonst 'h' Holz.
   Dazu bei 'v' eine Ziffer: 1 = unten geht die Mauer weiter (dann zeichnet das Nachbarstück den unteren Pfosten).
   Der Durchgang ist im Bild durchsichtig – Figuren, die hindurchgehen, sieht man. */
const T_HOCH = 38;                                          // Torbau aus Stein, etwas höher als die Mauer

function torVariante(geb, z) {
  const m = mauerMaske(z, geb);
  let stein = false;
  for (const [dx, dy] of VIER) {
    const n = gebaeudeAuf(z, geb.x + dx, geb.y + dy);
    if (n && (n.typ === 'steinmauer' || n.typ === 'wachturm')) stein = true;
  }
  const senkrecht = (m & 5) !== 0 && (m & 10) === 0;
  return (senkrecht ? 'v' : 'h') + (stein ? 's' : 'h') + (senkrecht ? (m & 4 ? 1 : 0) : (m & 8 ? 'L' : '') + (m & 2 ? 'R' : ''));
}

/* Ein aufgeklappter Torflügel aus Brettern mit Eisenbändern. */
function torfluegel(c, x, y, b, h, hell) {
  px(c, x, y, b, h, 'k');
  px(c, x + 1, y + 1, b - 2, h - 2, hell ? 'e' : 'b');
  for (let i = x + 1; i < x + b - 1; i += 3) px(c, i, y + 1, 1, h - 2, hell ? 'b' : 'B');
  px(c, x + b - 2, y + 1, 1, h - 2, hell ? 'H' : 'e');
  for (const by of [y + 3, y + h - 6]) {
    px(c, x + 1, by, b - 2, 2, 'E'); px(c, x + 1, by, b - 2, 1, 'I');
    px(c, x + 2, by, 1, 1, 'i'); px(c, x + b - 3, by, 1, 1, 'i');
  }
}

/* Kleines rotes Schild mit goldenem Kranz – das Zeichen Roms über dem Tor. */
const SCHILD = [
  '.kkkkkk.',
  'kmmaammk',
  'kmaMMamk',
  'kmaMMamk',
  'kMmaamMk',
  '.kMMMMk.',
  '..kkkk..'
];

function torSteinVorn(c, info, links, rechts) {
  const x0 = links ? -2 : 0, x1 = rechts ? 34 : 32;
  const wand = { h: T_HOCH, teil: 'wand', rang: 2 };
  schraeg(c, 0, 32, 0, 32, (x, y) => {
    if (x < x0 || x >= x1 || y < 18 || y >= 32) return null;
    if (y >= 28 && ((x >= 0 && x < 8) || (x >= 12 && x < 20) || (x >= 24 && x < 32))) return { h: T_HOCH + 7, teil: 'zinne', rang: 3, sockel: wand };
    if (y < 20) return { h: T_HOCH + 2, teil: 'bruest', rang: 1, kante: 'S', sockel: wand };
    return { h: T_HOCH, teil: 'krone', rang: 1, sockel: wand };
  }, p => p.teil === 'wand' ? quaderFarbe(p.x + 4, T_HOCH - 1 - p.hz + 5) : steinFarbe(p));
  /* Durchgang mit Rundbogen */
  c.clearRect(9, 12, 14, 20); c.clearRect(10, 10, 12, 2); c.clearRect(12, 9, 8, 1);
  /* Bogensteine */
  const bogen = [[8, 12, 1, 3], [9, 10, 1, 2], [10, 9, 2, 1], [12, 8, 8, 1], [20, 9, 2, 1], [22, 10, 1, 2], [23, 12, 1, 3]];
  for (const [x, y, b, h] of bogen) px(c, x, y, b, h, 'k');
  px(c, 8, 15, 1, 17, 'k'); px(c, 23, 15, 1, 17, 'k');
  px(c, 7, 9, 1, 6, 'q'); px(c, 8, 8, 2, 2, 'q'); px(c, 8, 10, 1, 2, 'q'); px(c, 10, 7, 12, 1, 'q'); px(c, 10, 8, 2, 1, 'q');
  px(c, 20, 8, 2, 1, 'q'); px(c, 22, 8, 2, 2, 'q'); px(c, 23, 10, 1, 2, 'q'); px(c, 24, 9, 1, 6, 'q');
  px(c, 15, 6, 2, 2, 'q'); px(c, 14, 7, 1, 1, 'S'); px(c, 17, 7, 1, 1, 'S');
  for (const x of [11, 13, 18, 20]) px(c, x, 7, 1, 1, 'S');
  px(c, 7, 11, 1, 1, 'S'); px(c, 24, 11, 1, 1, 'S'); px(c, 7, 14, 1, 1, 'S'); px(c, 24, 14, 1, 1, 'S');
  /* Schatten unter dem Bogen (Raster, damit man Figuren dahinter noch ahnt) */
  for (let y = 9; y < 14; y++) for (let x = 9; x < 23; x++) {
    if (y === 9 && (x < 12 || x >= 20)) continue;
    if (y < 12 && (x < 10 || x >= 22)) continue;
    if (y < 11 || (x + y) % 2 === 0) px(c, x, y, 1, 1, 'x');
  }
  torfluegel(c, 1, 11, 7, 21, false);
  torfluegel(c, 24, 11, 7, 21, true);
  spr(c, SCHILD, 12, -3);
}

function torHolzVorn(c, info, links, rechts) {
  /* zwei dicke Pfosten mit Spitze */
  for (const [x, hell] of [[0, false], [24, true]]) {
    px(c, x, -8, 8, 40, 'k');
    px(c, x + 1, -7, 6, 38, 'b'); px(c, x + 1, -7, 2, 38, 'B'); px(c, x + 5, -7, 1, 38, 'e');
    px(c, x + 1, -12, 6, 5, 'k'); px(c, x + 2, -11, 4, 4, 'H'); px(c, x + 2, -11, 2, 4, 'e');
    px(c, x + 2, -14, 4, 2, 'k'); px(c, x + 3, -13, 2, 2, 'w');
    px(c, x + 1, -7, 6, 1, 'B');
  }
  /* Sturzbalken und Wehrgang-Brett darüber */
  px(c, 0, 1, 32, 7, 'k');
  px(c, 0, 2, 32, 5, 'b'); px(c, 0, 2, 32, 1, 'H'); px(c, 0, 3, 32, 1, 'e'); px(c, 0, 6, 32, 1, 'B');
  if (!links) px(c, 0, 1, 1, 7, 'k');
  if (!rechts) px(c, 31, 1, 1, 7, 'k');
  for (const x of [3, 27]) { px(c, x, 1, 2, 7, 't'); px(c, x, 2, 1, 5, 'T'); px(c, x - 1, 3, 4, 1, 'T'); }
  px(c, 8, -4, 16, 4, 'k'); px(c, 8, -3, 16, 2, 'e'); px(c, 8, -3, 16, 1, 'H');
  for (let x = 11; x < 24; x += 5) px(c, x, -3, 1, 2, 'B');
  /* rotes Tuch am Sturz */
  px(c, 12, 8, 8, 6, 'k'); px(c, 13, 8, 6, 5, 'm'); px(c, 13, 8, 2, 5, 'M'); px(c, 15, 10, 2, 2, 'a');
  px(c, 15, 13, 2, 1, 'k'); c.clearRect(15, 13, 2, 1); px(c, 15, 12, 2, 1, 'k');
  torfluegel(c, 1, 9, 7, 23, false);
  torfluegel(c, 24, 9, 7, 23, true);
}

/* Tor in senkrechter Mauer: Die Mauer hat eine Lücke. Oben steht ein Torpfeiler (am Ende des Mauerzugs darüber),
   der Torflügel ist nach links aufgeschwungen. Den unteren Pfeiler zeichnet das Mauerstück darunter ('k…'). */
function torSeite(c, info, stein, untenWeiter) {
  if (stein) {
    const wand = { h: 41, teil: 'wand', rang: 2 };
    const pfeiler = { h: 41, teil: 'pfeiler', rang: 3, sockel: wand, grenzen: [6, -10, 26, -1] };
    schraeg(c, 6, 26, -10, -1, (x, y) => (x < 6 || x >= 26 || y < -10 || y >= -1) ? null : pfeiler,
      p => p.teil === 'wand' ? quaderFarbe(p.x + 5, 40 - p.hz, 99) : steinFarbe(p));
    spr(c, SCHILD, 12, -38);
  } else {
    /* Pfosten aus drei Stämmen */
    for (const [x, b, plus] of [[6, 7, 0], [12, 8, 4], [19, 7, 1]]) {
      const oben = -40 - plus;
      px(c, x, oben, b, -1 - oben, 'k');
      px(c, x + 1, oben + 1, b - 2, -3 - oben, 'b'); px(c, x + 1, oben + 1, 2, -3 - oben, 'B'); px(c, x + b - 3, oben + 1, 1, -3 - oben, 'e');
      px(c, x + 1, oben - 2, b - 2, 2, 'k'); px(c, x + 2, oben - 1, b - 4, 2, 'H');
      px(c, x + 2, oben - 4, b - 4, 2, 'k'); px(c, x + 3, oben - 3, b - 6, 2, 'w');
      px(c, x + 1, oben + 1, b - 2, 4, 'H'); px(c, x + 1, oben + 1, 2, 4, 'e');
    }
    for (const y of [-30, -12]) { px(c, 5, y - 1, 22, 4, 'k'); px(c, 6, y, 20, 1, 'H'); px(c, 6, y + 1, 20, 1, 'e'); px(c, 9, y - 1, 2, 4, 't'); px(c, 21, y - 1, 2, 4, 't'); }
  }
  torfluegel(c, -11, -28, 18, 27, !stein);                    // offener Flügel, hängt am Pfeiler
  px(c, 5, -25, 2, 2, 'E'); px(c, 5, -9, 2, 2, 'E');          // Angeln
  if (!untenWeiter) {
    /* kein Mauerstück darunter: niedriger Prellstein als unterer Abschluss */
    px(c, 10, 17, 12, 15, 'k');
    px(c, 11, 18, 10, 5, stein ? 'q' : 'H'); px(c, 11, 23, 10, 8, stein ? '5' : 'b');
    px(c, 11, 23, 2, 8, stein ? 'S' : 'B'); px(c, 11, 23, 10, 1, stein ? 'z' : 'B');
  }
}

registriereGebaeude('tor', {
  hoehe: 54, rand: 12,
  variante: torVariante,
  zeichne(c, info) {
    const v = info.variante || 'hh';
    const stein = v[1] === 's';
    if (v[0] === 'v') torSeite(c, info, stein, v[2] === '1');
    else if (stein) torSteinVorn(c, info, v.includes('L'), v.includes('R'));
    else torHolzVorn(c, info, v.includes('L'), v.includes('R'));
  }
});

/* ====================================================================================================
   5  Wachturm
   ----------------------------------------------------------------------------------------------------
   2×2 Kacheln, Schaft 92 hoch, oben eine Plattform mit Holzboden und Zinnenkranz. Das Banner weht langsam
   (animation), die Fackeln neben der Tür brennen ab der Dämmerung. */
const W_HOCH = 92;
const W_ZINNEN = [[2, 10], [15, 23], [28, 36], [41, 49], [54, 62]];     // Zinnen vorn und hinten (x von … bis)
const W_SEITE = [[26, 30], [37, 43], [50, 56], [60, 64]];               // Zinnen an den Seiten (y von … bis)
const inSpanne = (liste, v) => liste.some(([a, b]) => v >= a && v < b);

function turmZelle(x, y) {
  if (x < 2 || x >= 62 || y < 26 || y >= 64) return null;
  const wand = { h: W_HOCH, teil: 'wand', rang: 2 };
  const zinne = { h: W_HOCH + 8, teil: 'zinne', rang: 3, sockel: wand };
  const bruest = { h: W_HOCH + 3, teil: 'bruest', rang: 1.5, kante: 'S', sockel: wand };
  if (y >= 60 || y < 30) return inSpanne(W_ZINNEN, x) ? zinne : bruest;
  if (x < 6 || x >= 58) return inSpanne(W_SEITE, y) ? zinne : bruest;
  return { h: W_HOCH, teil: 'boden', rang: 1, sockel: wand };
}

const DUNKLER = { '5': 'S', s: '5', S: 'z', '4': '5', q: 's', z: 'z' };

function turmFarbe(p) {
  if (p.teil === 'wand') {
    const r = W_HOCH - 1 - p.hz;
    let f;
    if (r < 3) f = r === 0 ? 'z' : 'S';                                 // Schatten unter der Plattform
    else if (r < 7) f = r === 3 ? 'q' : r === 6 ? 'z' : (mod(p.x, 8) === 1 ? 'S' : 's');   // Gesims
    else f = quaderFarbe(p.x + 2, r - 7 + 1, 99);
    return p.x < 8 ? DUNKLER[f] || f : f;                               // linke Kante im Schatten
  }
  if (p.teil === 'boden') {                                             // Holzboden der Plattform
    if (mod(p.x, 6) === 3) return 'B';
    if (mod(p.x, 6) === 4) return 'e';
    return mod(p.y * 7 + Math.floor(p.x / 6) * 5, 13) === 0 ? 'B' : 'b';
  }
  return steinFarbe(p);
}

/* Fackel an der Wand: Halter aus Eisen, Kopf aus Pech. Ursprung = Kopf oben links. */
function fackel(c, x, y) {
  px(c, x, y, 4, 4, 'k'); px(c, x + 1, y + 1, 2, 2, 'N');
  px(c, x + 1, y + 4, 2, 6, 'k'); px(c, x + 1, y + 4, 1, 5, 'b');
  px(c, x - 1, y + 6, 6, 2, 'k'); px(c, x, y + 6, 4, 1, 'I');
}

const BANNER_B = 20, BANNER_H = 13, BANNER_BILDER = 16;
const KRANZ = ['.aaaa.', 'a....a', 'a.aa.a', 'a.aa.a', 'a....a', '.aaaa.'];
let bannerBilder = null;

/* Ausschlag der Fahnenspalte i im Bild n (Pixel nach oben/unten) und ob die Spalte im Schatten der Welle liegt. */
function bannerWelle(i, n) {
  const w = Math.sin(n / BANNER_BILDER * Math.PI * 2 - i * 0.42);
  return [Math.round(w * Math.min(2, i / 6)), w > 0.45];
}

/* Zeichnet das Banner (ohne Mast). n = Bildnummer, oder -1 für das ruhige Bild im festen Sprite:
   Das ist an den Rändern so viel schmaler, dass jedes bewegte Bild es vollständig überdeckt. */
function banner(c, x, y, n) {
  for (let i = 0; i < BANNER_B; i++) {
    const spanne = Math.min(2, Math.round(i / 6));
    const [ab, schatten] = n < 0 ? [0, false] : bannerWelle(i, n);
    const oben = n < 0 ? y + spanne : y + ab, unten = n < 0 ? y + BANNER_H - spanne : y + ab + BANNER_H;
    px(c, x + i, oben - 1, 1, unten - oben + 2, 'k');
    px(c, x + i, oben, 1, unten - oben, i === BANNER_B - 1 ? 'k' : schatten ? 'M' : 'm');
    if (i < BANNER_B - 1) { px(c, x + i, oben, 1, 1, 'a'); px(c, x + i, unten - 1, 1, 1, 'A'); }
    const e = i - 6;
    if (e >= 0 && e < 6) for (let r = 0; r < 6; r++) if (KRANZ[r][e] === 'a') px(c, x + i, (n < 0 ? y : y + ab) + 3 + r, 1, 1, 'a');
  }
}

function holeBannerBilder() {
  if (bannerBilder) return bannerBilder;
  bannerBilder = [];
  for (let n = 0; n < BANNER_BILDER; n++) {
    const { leinwand: l, c } = leinwand(BANNER_B, BANNER_H + 6);
    banner(c, 0, 3, n);
    bannerBilder.push(l);
  }
  return bannerBilder;
}

const FLAMME = [
  ['..Z.', '.ZQ.', '.QQm', 'QZQQ'],
  ['.Z..', '.QZ.', 'mQQ.', 'QQZQ'],
  ['..Q.', '.ZZ.', '.QZQ', 'QQQm'],
  ['.Q..', '.ZQ.', 'QZQ.', 'mQZQ']
];

const W_MAST_X = 31, W_BANNER_Y = -102;
const W_FACKELN = [[13, 38], [47, 38]];

/* Stufe 2 (ausgebaut): Die Plattform bekommt ein Ziegeldach auf vier Holzpfosten. Von schräg oben sieht man das
   Dach von oben – hinten der helle Hang, First, vorn Ziegelreihen; Licht von oben rechts. Der Mast geht hindurch. */
const W_DACH = { x: -2, y: -88, b: 68, h: 40, first: 13 };

function turmDach(c) {
  const { x, y, b, h, first } = W_DACH;
  /* Pfosten an den vorderen Ecken (enden über den vorderen Zinnen) */
  for (const p of [4, 57]) { px(c, p - 1, y + h - 2, 5, 12, 'k'); px(c, p, y + h - 2, 3, 11, 'b'); px(c, p + 2, y + h - 2, 1, 11, 'e'); }
  px(c, x, y, b, h, 'k');
  const xi = x + 1, bi = b - 2, yf = y + first;
  /* hinterer Hang im Licht */
  px(c, xi, y + 1, bi, first - 1, 'o');
  for (let yy = y + 4; yy < yf; yy += 4) px(c, xi, yy, bi, 1, 'r');
  for (let yy = y + 1, j = 0; yy < yf; yy += 4, j++) for (let xx = xi + (j % 2) * 3; xx < xi + bi; xx += 7) px(c, xx, yy, 1, Math.min(3, yf - yy), 'r');
  /* First */
  px(c, xi, yf, bi, 1, 'R'); px(c, xi, yf + 1, bi, 2, 'o'); px(c, xi, yf + 3, bi, 1, 'R');
  for (let xx = xi + 4; xx < xi + bi; xx += 9) px(c, xx, yf + 1, 1, 2, 'R');
  /* vorderer Hang: Ziegelreihen */
  const traufe = y + h - 4;
  for (let yy = yf + 4, j = 0; yy + 5 <= traufe; yy += 5, j++) {
    px(c, xi, yy, bi, 5, 'r'); px(c, xi, yy, bi, 1, 'o'); px(c, xi, yy + 4, bi, 1, 'R');
    for (let xx = xi + (j % 2) * 3; xx < xi + bi; xx += 7) { px(c, xx, yy + 1, 1, 3, 'R'); if (xx + 1 < xi + bi) px(c, xx + 1, yy + 1, 1, 1, 'o'); }
    if (j === 1) { px(c, xi + 40, yy + 1, 6, 3, 'R'); px(c, xi + 41, yy + 1, 4, 1, 'r'); }   // ein alter, dunkler Ziegel
  }
  px(c, xi, traufe, bi, 3, 'R');
  for (let xx = xi; xx < xi + bi; xx += 7) px(c, xx, y + h - 2, 1, 1, 'k');
  px(c, xi, yf + 4, 1, traufe - yf - 4, 'R');                                    // linker Rand im Schatten
  px(c, xi + bi - 1, yf + 4, 1, traufe - yf - 4, 'o');                           // rechter Rand im Licht
  /* Moos an der Traufe */
  for (const [mx, mb] of [[6, 4], [20, 3], [48, 5]]) { px(c, mx, traufe - 1, mb, 1, 'O'); px(c, mx + 1, traufe - 2, mb - 2, 1, 'L'); }
}

registriereGebaeude('wachturm', {
  hoehe: 108, rand: 3, eigeneStufen: true,
  zeichne(c, info) {
    schraeg(c, 0, 64, 0, 64, turmZelle, turmFarbe);
    /* Tür mit Steinrahmen */
    const tx = 22, ty = 33;
    px(c, tx - 3, ty - 4, 26, 4, 'k'); px(c, tx - 2, ty - 3, 24, 1, 'q'); px(c, tx - 2, ty - 2, 24, 1, 's');
    px(c, tx - 1, ty, 22, 31, 'k'); px(c, tx, ty, 20, 30, 'S'); px(c, tx, ty, 1, 30, '5'); px(c, tx + 19, ty, 1, 30, 'q');
    px(c, tx + 1, ty, 18, 30, 'k'); px(c, tx + 2, ty + 1, 16, 29, 'B');
    for (let i = tx + 3; i < tx + 17; i += 4) { px(c, i, ty + 2, 3, 28, 'b'); px(c, i + 2, ty + 2, 1, 28, 'e'); }
    for (const by of [ty + 7, ty + 21]) { px(c, tx + 2, by, 16, 2, 'E'); px(c, tx + 2, by, 16, 1, 'I'); px(c, tx + 3, by, 1, 1, 'i'); px(c, tx + 16, by, 1, 1, 'i'); }
    px(c, tx + 14, ty + 14, 2, 3, 'k'); px(c, tx + 14, ty + 14, 1, 2, 'a');
    px(c, tx - 3, 61, 26, 3, 'k'); px(c, tx - 2, 61, 24, 1, 'q'); px(c, tx - 2, 62, 24, 1, 's');
    /* Schießscharten */
    for (const [sx, sy] of [[30, -8], [30, 12], [12, 2], [48, 2]]) {
      px(c, sx - 1, sy - 1, 5, 13, 'S'); px(c, sx, sy, 3, 11, 'x'); px(c, sx, sy, 1, 11, 'k');
      px(c, sx - 1, sy + 11, 5, 1, 'q'); px(c, sx - 1, sy - 2, 5, 1, 'z');
    }
    /* Fackeln, Gras */
    for (const [fx, fy] of W_FACKELN) fackel(c, fx, fy);
    for (const gx of [4, 12, 49, 58]) { px(c, gx, 60, 1, 3, 'G'); px(c, gx + 1, 61, 1, 2, 'h'); }
    if ((info?.stufe || 1) >= 2) turmDach(c);
    /* Mast (steht hinten auf der Plattform, in Stufe 2 durch das Dach) und ruhiges Banner */
    px(c, W_MAST_X - 1, W_BANNER_Y - 2, 3, 50, 'k'); px(c, W_MAST_X, W_BANNER_Y - 1, 1, 48, 'b');
    px(c, W_MAST_X - 1, W_BANNER_Y - 4, 3, 3, 'k'); px(c, W_MAST_X, W_BANNER_Y - 3, 1, 1, 'a');
    px(c, W_MAST_X - 2, -54, 5, 2, 'k'); px(c, W_MAST_X - 1, -54, 3, 1, 'E');
    banner(c, W_MAST_X + 2, W_BANNER_Y, -1);
  },
  animation(c, geb, t, z) {
    const bilder = holeBannerBilder();
    c.drawImage(bilder[Math.floor(t * 4 + geb.id * 5) % BANNER_BILDER], W_MAST_X + 2, W_BANNER_Y - 3);
    if (helligkeit(z) < 0.8) {
      for (let i = 0; i < W_FACKELN.length; i++) {
        spr(c, FLAMME[Math.floor(t * 7 + i * 1.7 + geb.id) % FLAMME.length], W_FACKELN[i][0], W_FACKELN[i][1] - 3);
      }
    }
  },
  licht: W_FACKELN.map(([x, y]) => ({ x: x + 2, y: y - 1, r: 9 }))      // Fackellicht: klein, kein Hof über die ganze Turmfront
});

/* ====================================================================================================
   6  Graben
   ----------------------------------------------------------------------------------------------------
   Flach im Boden: ausgehobene Erde, oben im Schatten, unten ein heller Rand, am Grund angespitzte Pfähle.
   Verbindet sich nur mit anderen Gräben. */
function grabenVariante(geb, z) {
  return String(nachbarMaske(z, geb.x, geb.y, g => !!g && g.typ === 'graben'));
}

function zeichneGraben(c, info) {
  const m = Number(info.variante) || 0;
  const O = m & 1, R = m & 2, U = m & 4, L = m & 8;
  const hatH = !!(L || R), hatV = !!(O || U), frei = !hatH && !hatV;
  const hx0 = L ? -9 : hatV ? 6 : 3, hx1 = R ? 41 : hatV ? 26 : 29;
  const vy0 = O ? -9 : hatH ? 6 : 3, vy1 = U ? 41 : hatH ? 26 : 29;
  /* Rand leicht unregelmäßig; an den Nahtstellen zur Nachbarkachel bleibt er gerade */
  const zack = (a, b) => (a <= 1 || a >= 30) ? 0 : wuerfel(Math.floor(a / 3), b, 3) === 0 ? 1 : 0;
  const drin = (x, y) =>
    ((hatH || frei) && x >= hx0 && x < hx1 && y >= 6 + zack(x, 1) && y < 26 - zack(x, 2)) ||
    (hatV && y >= vy0 && y < vy1 && x >= 6 + zack(y, 3) && x < 26 - zack(y, 4));
  const weit = (x, y, dx, dy) => { let n = 0; while (n < 9 && drin(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (!drin(x, y)) continue;
    const o = weit(x, y, 0, -1), u = weit(x, y, 0, 1), l = weit(x, y, -1, 0), r = weit(x, y, 1, 0);
    let f;
    if (o === 0 || r === 0) f = 'k';                                    // Kante oben und rechts: tiefer Schatten
    else if (u === 0 || l === 0) f = 'D';                               // Kante unten und links
    else if (o < 4) f = o === 3 && (x + y) % 2 ? '9' : 'N';             // Böschung oben im Schatten
    else if (r < 3) f = r === 2 && (x + y) % 2 ? '9' : 'N';             // Böschung rechts im Schatten
    else if (u < 3 || l < 3) f = (u === 2 || l === 2) && (x + y) % 2 ? 'd' : 'e';   // Böschung im Licht
    else f = wuerfel(x, y, 11) === 0 ? 'D' : wuerfel(x, y + 40, 17) === 0 ? 'S' : '9';   // Grund
    px(c, x, y, 1, 1, f);
  }
  /* Aushub als heller Erdrand unten und links, mit Grasbüscheln */
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (drin(x, y)) continue;
    if ((drin(x, y - 1) || drin(x + 1, y)) && wuerfel(x, y, 4) !== 0) px(c, x, y, 1, 1, 'e');
    else if ((drin(x, y - 2) || drin(x + 2, y)) && wuerfel(x, y, 3) === 0) px(c, x, y, 1, 1, 'd');
    else if ((drin(x, y + 1) || drin(x - 1, y)) && wuerfel(x, y, 5) === 0) px(c, x, y, 1, 1, 'j');
  }
  /* angespitzte Pfähle am Grund */
  const pfahl = (x, y) => {
    if (!drin(x, y) || !drin(x - 4, y + 2) || !drin(x + 5, y - 6) || !drin(x + 5, y + 2)) return;
    px(c, x - 1, y - 5, 3, 6, 'k'); px(c, x, y - 4, 1, 5, 'b'); px(c, x, y - 6, 1, 2, 'k'); px(c, x, y - 5, 1, 2, 'H');
  };
  for (const [x, y] of [[9, 19], [16, 16], [23, 20], [12, 13 + (hatV ? 15 : 0)], [20, 9 + (hatV ? -4 : 30)]]) pfahl(x, y);
  if (hatV) { pfahl(15, 6); pfahl(17, 27); }
}

registriereGebaeude('graben', { hoehe: 2, rand: 2, variante: grabenVariante, zeichne: zeichneGraben });

/* ====================================================================================================
   7  Deko: Zypresse, Busch, Blumenbeet, Bank, Brunnen
   ==================================================================================================== */

/* ---------- Zypresse: schlank, in Stufen gewachsen, rechts im Licht ---------- */
function zeichneZypresse(c, info) {
  const mx = 16, fuss = 30, hoch = 47, oben = fuss - 4 - hoch;
  px(c, mx - 2, fuss - 6, 4, 6, 'k'); px(c, mx - 1, fuss - 6, 2, 5, 'B'); px(c, mx, fuss - 5, 1, 4, 'b');
  const halb = r => {
    const a = r / (hoch - 1);
    const w = a < 0.72 ? 1 + 5.6 * Math.pow(a / 0.72, 0.6) : 6.6 * Math.sqrt(1 - Math.pow((a - 0.72) / 0.28, 2) * 0.72);
    return Math.max(1, Math.round(w - (r % 6 === 5 ? 1 : 0)));          // alle 6 Zeilen eine Stufe im Laub
  };
  px(c, mx - 1, oben - 1, 2, 1, 'k');
  for (let r = 0; r < hoch; r++) px(c, mx - halb(r) - 1, oben + r, halb(r) * 2 + 2, 1, 'k');
  px(c, mx - halb(hoch - 1), oben + hoch, halb(hoch - 1) * 2, 1, 'k');
  for (let r = 0; r < hoch; r++) {
    const w = halb(r), y = oben + r, stufe = r % 6;
    for (let i = 0; i < w * 2; i++) {
      const a = i / (w * 2 - 1 || 1);                                   // 0 links … 1 rechts
      let f = a < 0.18 ? 'J' : a < 0.5 ? 'j' : a < 0.8 ? 'G' : 'g';
      if (stufe === 5 && a < 0.75) f = 'J';                              // Schatten unter jeder Stufe
      else if (stufe === 0 && a > 0.45) f = a > 0.7 ? 'h' : 'g';         // Licht auf jeder Stufe
      else if (wuerfel(i + r * 3, r, 7) === 0) f = f === 'G' ? 'j' : f === 'g' ? 'G' : f;
      px(c, mx - w + i, y, 1, 1, f);
    }
  }
  /* etwas Erde und Gras am Fuß */
  px(c, mx - 4, fuss - 1, 8, 1, 'k'); px(c, mx - 3, fuss - 1, 6, 1, 'D');
  px(c, mx - 5, fuss - 2, 1, 2, 'G'); px(c, mx + 4, fuss - 3, 1, 3, 'G'); px(c, mx + 5, fuss - 2, 1, 2, 'h');
}
registriereGebaeude('zypresse', {
  hoehe: 26, rand: 2, zeichne: zeichneZypresse,
  /* ein Hauch Wind: alle paar Sekunden läuft ein kleiner Lichtfleck von der Spitze nach unten durchs Laub */
  animation(c, geb, t) {
    const lauf = (t * 0.45 + geb.id * 0.37) % 3.2, stufe = Math.floor(lauf * 5);
    if (stufe < 1 || stufe > 7) return;
    px(c, 17 + (stufe + geb.id) % 3, -21 + stufe * 6 + 1, 2, 1, 'h');
  }
});

/* ---------- runde Laubform aus mehreren Kreisen, mit Umriss und Licht von oben rechts ---------- */
/* farben färbt das Laub um (Herbst), beerenFarbe = Farbe der Beeren */
function laub(c, kreise, zufall, beeren, farben = null, beerenFarbe = 'm') {
  const drin = (x, y) => kreise.some(([mx, my, r]) => (x - mx) * (x - mx) + (y - my) * (y - my) * 1.25 <= r * r);
  let x0 = 99, x1 = -99, y0 = 99, y1 = -99;
  for (const [mx, my, r] of kreise) { x0 = Math.min(x0, mx - r - 1); x1 = Math.max(x1, mx + r + 1); y0 = Math.min(y0, my - r - 1); y1 = Math.max(y1, my + r + 1); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!drin(x, y)) { if (drin(x - 1, y) || drin(x + 1, y) || drin(x, y - 1) || drin(x, y + 1)) px(c, x, y, 1, 1, 'k'); continue; }
    /* Licht: am stärksten oben rechts in jedem Kreis */
    let hell = -9;
    for (const [mx, my, r] of kreise) {
      const dx = (x - mx) / r, dy = (y - my) / r;
      if (dx * dx + dy * dy * 1.25 <= 1) hell = Math.max(hell, dx * 0.6 - dy * 0.9);
    }
    let f = hell > 0.62 ? 'h' : hell > 0.2 ? 'g' : hell > -0.35 ? 'G' : 'j';
    if (!drin(x, y + 2) || !drin(x - 2, y + 1)) f = 'J';                 // dunkler Rand unten links
    else if (wuerfel(x, y, 6) === 0) f = f === 'h' ? 'g' : f === 'g' ? 'G' : f === 'G' ? 'j' : 'G';
    px(c, x, y, 1, 1, farben ? farben[f] : f);
  }
  for (let n = 0; n < beeren; n++) {
    const [mx, my, r] = kreise[n % kreise.length];
    const x = Math.round(mx + (zufall() - 0.5) * r * 1.2), y = Math.round(my + (zufall() - 0.3) * r * 0.9);
    if (drin(x - 1, y) && drin(x + 2, y) && drin(x, y + 2) && drin(x, y - 1)) { px(c, x, y, 2, 2, beerenFarbe); px(c, x + 1, y, 1, 1, beerenFarbe === 'm' ? 'o' : 'r'); }
  }
}

/* Jahreszeit für Deko, die sich mit ihr ändert: '' (Frühling, Sommer), 'herbst', 'winter' */
function dekoJahreszeit(geb, z) {
  const jz = z ? zeitInfo(z).jahreszeit : 0;
  return jz === 2 ? 'herbst' : jz === 3 ? 'winter' : '';
}

/* Herbstlaub des Buschs: gelb und braun statt grün */
const BUSCH_HERBST = { h: 'y', g: 'Y', G: 'A', j: 'n', J: 'N' };

/* Winter: kahle Zweige mit Raureif, so breit wie der belaubte Busch. Jeder Zweig läuft in Pixelstufen vom Fuß
   zu seiner Spitze; dazu kurze Seitentriebe. */
const BUSCH_ZWEIGE = [[4, 18], [8, 13], [13, 10], [19, 10], [24, 13], [28, 18], [10, 21], [23, 20], [16, 12]];
function kahlerBusch(c) {
  const fx = 16, fy = 29;
  const punkte = new Map();
  const setze = (x, y, spitze) => { const k = x + ',' + y; if (!punkte.has(k) || spitze) punkte.set(k, [x, y, spitze]); };
  for (const [ex, ey] of BUSCH_ZWEIGE) {
    const schritte = Math.max(Math.abs(ex - fx), fy - ey);
    for (let i = 0; i <= schritte; i++) {
      const x = Math.round(fx + (ex - fx) * i / schritte), y = Math.round(fy + (ey - fy) * i / schritte);
      setze(x, y, i === schritte);
      /* Seitentrieb etwa in der Mitte, zur Außenseite hin */
      if (i === Math.round(schritte * 0.6) && ex !== fx) { const s = Math.sign(ex - fx); setze(x + s, y - 1, false); setze(x + 2 * s, y - 2, true); }
    }
  }
  const liste = [...punkte.values()];
  /* dünner dunkler Umriss nur dort, wo daneben nichts ist */
  for (const [x, y] of liste) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (!punkte.has((x + dx) + ',' + (y + dy))) px(c, x + dx, y + dy, 1, 1, 'k');
  for (const [x, y] of liste) px(c, x, y, 1, 1, x > fx ? 'b' : 'B');               // rechts im Licht heller
  /* Raureif auf den Spitzen und oben auf einzelnen Zweigen */
  for (const [x, y, spitze] of liste) if (spitze || wuerfel(x, y, 5) === 0) px(c, x, y - 1, 1, 1, spitze ? 'W' : '0');
  /* ein paar vertrocknete Blätter liegen noch am Fuß */
  px(c, 10, 29, 2, 1, 'n'); px(c, 21, 29, 1, 1, 'A'); px(c, 23, 28, 2, 1, 'n');
}

const BUSCH_LICHT = [[20, 12], [12, 16], [25, 18]];
registriereGebaeude('busch', {
  hoehe: 4, rand: 2,
  variante: dekoJahreszeit,
  zeichne(c, info) {
    if (info.variante === 'winter') { kahlerBusch(c); return; }
    const herbst = info.variante === 'herbst';
    laub(c, [[10, 20, 7], [17, 17, 8], [23, 21, 6], [15, 23, 6]], info.zufall, herbst ? 2 : 4, herbst ? BUSCH_HERBST : null, herbst ? 'M' : 'm');
    px(c, 7, 29, 2, 1, herbst ? 'A' : 'G'); px(c, 25, 28, 1, 2, herbst ? 'A' : 'G'); px(c, 26, 29, 1, 1, herbst ? 'Y' : 'h');
  },
  /* Blätter blinken ab und zu im Licht (immer nur ein Fleck, langsam); im Winter ist kein Laub da */
  animation(c, geb, t, z) {
    const jz = dekoJahreszeit(geb, z);
    if (jz === 'winter') return;
    const n = Math.floor(t * 0.7 + geb.id * 1.3) % 7;
    if (n < BUSCH_LICHT.length) px(c, BUSCH_LICHT[n][0], BUSCH_LICHT[n][1], 2, 1, jz === 'herbst' ? 'y' : 'h');
  }
});

/* ---------- Blumenbeet: flach, Steinkante, Erde, Blumen in Reihen ---------- */
const BLUETEN = ['1', 'm', 'a', '3', 'W', '1', '2', 'm'];
registriereGebaeude('blumenbeet', {
  hoehe: 2, rand: 2,
  variante: dekoJahreszeit,
  zeichne(c, info) {
    const x0 = 3, y0 = 6, b = 26, h = 21;
    px(c, x0, y0, b, h, 'k');
    /* Einfassung aus kleinen Steinen */
    px(c, x0 + 1, y0 + 1, b - 2, h - 2, 's');
    for (let x = x0 + 1; x < x0 + b - 1; x++) {
      const fuge = mod(x - x0, 5) === 0;
      px(c, x, y0 + 1, 1, 2, fuge ? 'S' : mod(x - x0, 5) === 1 ? 'q' : 's');
      px(c, x, y0 + h - 3, 1, 2, fuge ? 'z' : mod(x - x0, 5) === 4 ? '4' : '5');
    }
    for (let y = y0 + 1; y < y0 + h - 1; y++) {
      const fuge = mod(y - y0, 5) === 0;
      px(c, x0 + 1, y, 2, 1, fuge ? 'z' : '5'); px(c, x0 + b - 3, y, 2, 1, fuge ? 'S' : 'q');
    }
    px(c, x0 + 3, y0 + 3, b - 6, h - 6, 'k');
    px(c, x0 + 4, y0 + 4, b - 8, h - 8, 'D');
    for (let n = 0; n < 16; n++) px(c, x0 + 4 + Math.floor(info.zufall() * (b - 8)), y0 + 4 + Math.floor(info.zufall() * (h - 8)), 1, 1, 'd');
    if (info.variante === 'winter') {
      /* Winter: abgeräumt und mit Stroh abgedeckt, darauf etwas Raureif */
      for (let y = y0 + 4; y < y0 + h - 4; y++) for (let x = x0 + 4; x < x0 + b - 4; x++) {
        const w = wuerfel(x, y, 5);
        if (w === 0) px(c, x, y, 1, 1, 'Y'); else if (w === 1 && (x + y) % 2) px(c, x, y, 1, 1, 'A'); else if (w === 2 && y % 3 === 0) px(c, x, y, 2, 1, 'y');
      }
      for (let n = 0; n < 12; n++) px(c, x0 + 4 + Math.floor(info.zufall() * (b - 8)), y0 + 4 + Math.floor(info.zufall() * (h - 8)), 1, 1, '0');
      return;
    }
    const herbst = info.variante === 'herbst';
    /* Blumen: drei Reihen, leicht versetzt. Im Herbst welk: braunes Laub, nur noch wenige späte Blüten */
    let nr = 0;
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      const x = x0 + 5 + i * 4 + (r % 2) * 2 + (info.zufall() < 0.3 ? 1 : 0), y = y0 + 6 + r * 4;
      const f = BLUETEN[(nr++ * 3 + r) % BLUETEN.length];
      if (herbst) {
        px(c, x - 1, y + 1, 4, 2, 'A'); px(c, x, y + 2, 2, 1, 'n'); px(c, x + 2, y, 1, 2, 'Y'); px(c, x - 1, y, 1, 1, 'Y');
        if ((r + i) % 3 === 0) { px(c, x, y - 1, 2, 2, (r + i) % 2 ? 'o' : 'a'); px(c, x + 1, y - 1, 1, 1, 'Y'); }
        continue;
      }
      px(c, x - 1, y + 1, 4, 2, 'G'); px(c, x, y + 2, 2, 1, 'j'); px(c, x + 2, y, 1, 2, 'g'); px(c, x - 1, y, 1, 1, 'g');
      px(c, x, y - 1, 2, 2, f); px(c, x + 1, y - 1, 1, 1, f === 'W' || f === '2' ? 'a' : 'W');
    }
  }
});

/* ---------- Bank aus Holz mit Lehne, daneben ein Blumentopf ---------- */
const TOPF = [
  '..k.k...',
  '.k1kak..',
  'kg1gGak.',
  'kgGGgGk.',
  'kkkkkkkk',
  'kooooRRk',
  '.korrRk.',
  '.korrRk.',
  '..kkkk..'
];
registriereGebaeude('bank', {
  hoehe: 2, rand: 2,
  zeichne(c) {
    /* Lehne */
    px(c, 2, 11, 21, 4, 'k'); px(c, 3, 12, 19, 1, 'H'); px(c, 3, 13, 19, 1, 'b');
    for (const x of [3, 11, 19]) { px(c, x, 15, 3, 5, 'k'); px(c, x + 1, 15, 1, 5, 'b'); }
    px(c, 6, 16, 5, 2, 'k'); px(c, 6, 16, 5, 1, 'B'); px(c, 14, 16, 5, 2, 'k'); px(c, 14, 16, 5, 1, 'B');
    /* Sitz */
    px(c, 1, 19, 23, 6, 'k'); px(c, 2, 20, 21, 1, 'H'); px(c, 2, 21, 21, 2, 'e'); px(c, 2, 22, 21, 1, 'b'); px(c, 2, 23, 21, 1, 'B');
    px(c, 12, 20, 1, 3, 'b');
    /* Beine */
    for (const x of [2, 19]) { px(c, x, 25, 4, 5, 'k'); px(c, x + 1, 25, 2, 4, 'B'); px(c, x + 2, 25, 1, 4, 'b'); }
    spr(c, TOPF, 24, 21);
  }
});

/* ---------- Brunnen: rundes Becken, Säule mit Schale, Pinienzapfen aus Bronze ---------- */
function oval(c, mx, my, rx, ry, farbeVon) {
  for (let y = Math.floor(my - ry); y <= Math.ceil(my + ry); y++) for (let x = Math.floor(mx - rx); x <= Math.ceil(mx + rx); x++) {
    const dx = (x + 0.5 - mx) / rx, dy = (y + 0.5 - my) / ry;
    if (dx * dx + dy * dy <= 1) { const f = farbeVon(x, y, dx, dy); if (f) px(c, x, y, 1, 1, f); }
  }
}
const B_MX = 32, B_MY = 36;                                   // Mitte der Beckenöffnung
const B_STRAHL = [22, 42];                                    // x der beiden Wasserfäden
const B_GLITZER = [[20, 34], [27, 39], [38, 33], [44, 36], [35, 40], [24, 37], [41, 39], [30, 33]];

registriereGebaeude('brunnen', {
  hoehe: 6, rand: 2,
  zeichne(c) {
    /* gepflasterter Sockel am Boden */
    oval(c, B_MX, 44, 31, 17.5, () => 'k');
    oval(c, B_MX, 44, 30, 16.5, (x, y, dx, dy) => (mod(x + (mod(y, 8) < 4 ? 0 : 5), 10) === 0 || mod(y, 4) === 0) ? 'S' : dy > 0.55 ? '5' : wuerfel(x, y, 9) === 0 ? 'q' : 's');
    /* Beckenwand (9 hoch) */
    for (let i = 10; i >= 1; i--) {
      oval(c, B_MX, B_MY + i, 26, 13.5, (x, y, dx) => {
        if (i === 10) return 'k';
        if (i === 5 || mod(x, 9) === (i < 5 ? 2 : 6)) return 'z';
        return dx < -0.55 ? 'S' : dx > 0.5 ? 's' : '5';
      });
    }
    /* Beckenrand von oben */
    oval(c, B_MX, B_MY, 26, 13.5, () => 'k');
    oval(c, B_MX, B_MY, 25, 12.5, (x, y, dx, dy) => (mod(Math.round(Math.atan2(dy, dx) * 28), 9) === 0) ? 's' : dx - dy > 0.5 ? 'W' : 'q');
    oval(c, B_MX, B_MY, 21, 9.5, () => 'k');
    oval(c, B_MX, B_MY, 20, 8.5, () => 'S');                 // Innenwand hinten
    oval(c, B_MX, B_MY + 1.5, 20, 7.5, (x, y, dx, dy) => {   // Wasser
      if (dy < -0.5 || dx * dx + dy * dy > 0.86) return 'C';
      const ring = Math.round(Math.sqrt(dx * dx + dy * dy) * 9);
      return ring === 4 && wuerfel(x, y, 3) !== 0 ? 'l' : ring === 7 && wuerfel(x, y, 2) === 0 ? 'l' : 'c';
    });
    /* Säule */
    px(c, 28, 18, 8, 19, 'k'); px(c, 29, 18, 6, 18, 's'); px(c, 29, 18, 2, 18, 'S'); px(c, 33, 18, 1, 18, 'q');
    px(c, 27, 30, 10, 3, 'k'); px(c, 28, 31, 8, 1, 'q');
    px(c, 26, 36, 12, 2, 'l'); px(c, 28, 37, 8, 1, 'k'); px(c, 28, 36, 8, 1, 'W'); px(c, 29, 36, 6, 1, 'S');
    /* Schale: Unterseite, Rand, Wasser */
    for (let i = 0; i < 6; i++) { const w = 11 - i * 2 + (i > 3 ? 1 : 0); px(c, B_MX - w - 1, 13 + i, w * 2 + 2, 1, 'k'); px(c, B_MX - w, 13 + i, w * 2, 1, i < 2 ? '5' : 'S'); px(c, B_MX + w - 3, 13 + i, 2, 1, 's'); }
    oval(c, B_MX, 12, 12.5, 4.5, () => 'k');
    oval(c, B_MX, 12, 11.5, 3.5, (x, y, dx, dy) => dx - dy > 0.6 ? 'W' : 'q');
    oval(c, B_MX, 12, 9, 2, (x, y, dx, dy) => dy < -0.2 ? 'C' : 'c');
    /* Pinienzapfen */
    px(c, 30, 4, 4, 8, 'k'); px(c, 31, 3, 2, 1, 'k'); px(c, 31, 4, 2, 7, 'A'); px(c, 32, 5, 1, 2, 'a'); px(c, 31, 8, 1, 1, 'a'); px(c, 32, 10, 1, 1, 'a');
    /* Wasserfäden aus der Schale */
    for (const x of B_STRAHL) { px(c, x, 14, 1, 20, 'l'); px(c, x - 2, 34, 5, 1, 'l'); px(c, x - 1, 35, 3, 1, 'W'); }
  },
  /* Wasser lebt: die Fäden rieseln, einzelne Lichtpunkte auf dem Wasser wandern langsam */
  animation(c, geb, t) {
    const schritt = Math.floor(t * 5);
    for (const x of B_STRAHL) for (let y = 14 + (schritt % 4); y < 33; y += 4) px(c, x, y, 1, 2, 'W');
    for (let i = 0; i < B_GLITZER.length; i++) {
      const lauf = (t * 0.35 + i * 0.29 + geb.id * 0.13) % 1;
      if (lauf < 0.22) { const [x, y] = B_GLITZER[i]; px(c, x, y, lauf < 0.11 ? 2 : 3, 1, 'W'); }
    }
  }
});

/* ====================================================================================================
   8  Baustelle
   ----------------------------------------------------------------------------------------------------
   Ein Bild für jede Größe (info.b × info.t Kacheln) und jede Bauphase (info.variante):
     '0'      Fundament: abgesteckt mit Pflöcken und Schnüren, erste Steinlage, Material liegt bereit
     '1'      halbe Wände (roh gemauert, oben noch abgetreppt), Holzgerüst, Leiter
     '2'      fast fertig: Wände verputzt bis auf einen Rest, Dachstuhl halb gedeckt, Gerüst vor dem Haus
     'flach'  für Felder, Plätze, Gräben: abgestecktes Stück Boden, der erste Streifen ist umgegraben
   Kleine Stücke (eine Kachel breit oder tief, z. B. Mauern) bekommen statt eines Hauses einen gemauerten Block
   mit Gerüst. */
const BAU_WAND = [0, 30, 34, 40, 44];                         // Wandhöhe des fertigen Hauses je Tiefe in Kacheln
const WAND_DICK = 5;

function bauMasse(info) {
  const B = info.breite, T = info.tiefe, klein = info.b < 2 || info.t < 2;
  return {
    B, T, klein,
    W: BAU_WAND[Math.min(4, info.t)],
    hinten: info.t < 2 ? T - 14 : Math.round(T * 0.3),        // so weit hinten beginnt der Grundriss (das Dach wirkt verkürzt, wie beim fertigen Haus)
    links: klein ? 1 : 2, rechts: klein ? B - 1 : B - 2,
    tuer0: (B >> 1) - 7, tuer1: (B >> 1) + 7
  };
}

/* ---------- Kleinteile ---------- */

/* Festgetretene Erde über die ganze Grundfläche, am Rand ausgefranst. */
function bauBoden(c, B, T) {
  for (let y = 2; y < T; y++) for (let x = 0; x < B; x++) {
    const rand = Math.min(x, B - 1 - x, y - 2, T - 1 - y);
    if (rand === 0 && wuerfel(x >> 1, y >> 1, 3) !== 0) continue;
    if (rand === 1 && wuerfel(x >> 1, y >> 1, 4) === 0) continue;
    let f = 'e';
    if (rand <= 1) f = 'd';
    else if (wuerfel(x >> 2, y >> 2, 6) === 0 && (x + y) % 2 === 0) f = 'd';      // dunklere Flecken als Raster
    else if (wuerfel(x, y, 29) === 0) f = 'd';
    else if (wuerfel(x, y + 77, 41) === 0) f = 'H';
    px(c, x, y, 1, 1, f);
  }
}

/* Pflock, Fußpunkt unten Mitte. */
function pflock(c, x, y) {
  px(c, x - 1, y - 8, 4, 9, 'k');
  px(c, x, y - 7, 1, 7, 'b'); px(c, x + 1, y - 7, 1, 7, 'H'); px(c, x, y - 7, 2, 1, 'w');
}

/* Pflöcke an den Ecken (und bei langen Seiten dazwischen), dazwischen gespannte Schnur mit roten Bändern. */
function abstecken(c, x0, y0, x1, y1) {
  const hoch = 5;                                             // Schnur so hoch über dem Boden
  px(c, x0 + 1, y0 - hoch, x1 - x0, 1, 'q');                  // hinten
  px(c, x0, y0 - hoch + 1, 1, y1 - y0 - 3, 'q');              // links
  px(c, x1 + 1, y0 - hoch + 1, 1, y1 - y0 - 3, 'q');          // rechts
  const pfloecke = [[x0, y0], [x1, y0]];
  for (let x = x0 + 32; x < x1 - 12; x += 32) pfloecke.push([x, y0]);
  for (let y = y0 + 32; y < y1 - 12; y += 32) pfloecke.push([x0, y], [x1, y]);
  pfloecke.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of pfloecke) pflock(c, x, y);
  return () => {                                              // vordere Reihe: kommt als Letztes über alles andere
    px(c, x0 + 1, y1 - hoch, x1 - x0, 1, 'q');
    for (let x = x0 + 13; x < x1 - 6; x += 22) { px(c, x - 1, y1 - hoch, 3, 4, 'k'); px(c, x, y1 - hoch, 1, 3, 'm'); }
    pflock(c, x0, y1); pflock(c, x1, y1);
    for (let x = x0 + 32; x < x1 - 12; x += 32) pflock(c, x, y1);
  };
}

/* Ein Bruchstein mit runden Ecken. */
function stein(c, x, y, b, h, ton = 's') {
  px(c, x + 1, y, b - 2, h, 'k'); px(c, x, y + 1, b, h - 2, 'k');
  px(c, x + 1, y + 1, b - 2, h - 2, ton);
  px(c, x + 2, y + 1, b - 3, 1, 'q'); px(c, x + b - 2, y + 1, 1, h - 3, 'q');
  px(c, x + 1, y + h - 2, b - 3, 1, 'S'); px(c, x + 1, y + 2, 1, h - 3, 'S');
}

/* Haufen aus Bruchsteinen. x = links, y = Unterkante. */
function steinhaufen(c, x, y, gross) {
  if (gross) { stein(c, x + 5, y - 13, 8, 6, '5'); stein(c, x + 12, y - 11, 6, 5); }
  stein(c, x + 2, y - 9, 7, 6); stein(c, x + 9, y - 8, 8, 6, '5');
  stein(c, x, y - 5, 7, 5, '5'); stein(c, x + 6, y - 6, 8, 6); stein(c, x + 13, y - 5, 6, 5);
}

/* Stapel Bretter, von vorn oben gesehen. x = links, y = Unterkante, b = Länge. */
function brettstapel(c, x, y, b, lagen) {
  const oben = y - 2 - lagen * 3 - 5;
  px(c, x, oben, b, y - oben, 'k');
  px(c, x + 1, oben + 1, b - 2, 5, 'H');                      // oberste Lage von oben
  px(c, x + 1, oben + 3, b - 2, 1, 'e'); px(c, x + b - 7, oben + 1, 1, 2, 'e'); px(c, x + 6, oben + 4, 1, 2, 'e');
  for (let i = 0; i < lagen; i++) {
    const yy = oben + 7 + i * 3, v = i % 2;
    px(c, x + 1 + v, yy, b - 2 - v * 2, 2, 'b'); px(c, x + 1 + v, yy, b - 2 - v * 2, 1, 'e');
    for (let xx = x + 4 + v * 5; xx < x + b - 2; xx += 9) px(c, xx, yy, 1, 2, 'B');
  }
  px(c, x + 3, y - 2, 3, 2, 'B'); px(c, x + b - 6, y - 2, 3, 2, 'B');   // Unterleghölzer
}

/* Sandhaufen. x = links, y = Unterkante. */
function sandhaufen(c, x, y) {
  const breit = [14, 14, 12, 10, 6];
  for (let i = 0; i < breit.length; i++) {
    const b = breit[i], xx = x + ((14 - b) >> 1), yy = y - 1 - i;
    px(c, xx - 1, yy - 1, b + 2, 2, 'k');
  }
  for (let i = 0; i < breit.length; i++) {
    const b = breit[i], xx = x + ((14 - b) >> 1), yy = y - 1 - i;
    px(c, xx, yy, b, 1, i === 0 ? 'T' : 't'); px(c, xx, yy, 2, 1, 'T');
    if (i > 0) px(c, xx + b - 3, yy, 2, 1, 'w');
  }
}

/* Kleiner Stapel Dachziegel. x = links, y = Unterkante. */
function ziegelstapel(c, x, y) {
  px(c, x, y - 8, 11, 8, 'k');
  for (let i = 0; i < 3; i++) { px(c, x + 1, y - 7 + i * 2, 9, 1, 'o'); px(c, x + 1, y - 6 + i * 2, 9, 1, i === 2 ? 'R' : 'r'); }
  px(c, x + 4, y - 7, 1, 6, 'R'); px(c, x + 8, y - 7, 1, 6, 'R');
}

const SPATEN = [
  '.kkkkk.',
  '.kHHHk.',
  '.kkbkk.',
  '..kbk..',
  '..kbk..',
  '..kbk..',
  '..kbk..',
  '..kbk..',
  '..kbk..',
  '.kkbkk.',
  '.kiIIk.',
  '.kiIIk.'
];

/* Spaten, der in einem kleinen Erdhaufen steckt. x = Mitte, y = Unterkante. */
function spaten(c, x, y) {
  spr(c, SPATEN, x - 3, y - 14);
  px(c, x - 6, y - 3, 12, 3, 'k'); px(c, x - 4, y - 4, 8, 1, 'k');
  px(c, x - 5, y - 2, 10, 2, 'D'); px(c, x - 3, y - 3, 6, 1, 'D'); px(c, x - 1, y - 3, 3, 1, 'd'); px(c, x + 1, y - 2, 3, 1, 'd');
}

/* Leiter, lehnt an der Wand. x = links, y = Unterkante. */
function leiter(c, x, y, hoch) {
  px(c, x, y - hoch, 3, hoch, 'k'); px(c, x + 6, y - hoch, 3, hoch, 'k');
  px(c, x + 1, y - hoch + 1, 1, hoch - 1, 'b'); px(c, x + 7, y - hoch + 1, 1, hoch - 1, 'e');
  for (let h = 4; h < hoch - 2; h += 4) { px(c, x + 3, y - h, 3, 1, 'H'); px(c, x + 3, y - h + 1, 3, 1, 'B'); }
}

/* Holzgerüst: Stangen bei den x-Werten in stangen, Fuß bei y. lagen = [[Höhe über dem Boden, vonStange, bisStange], …] */
function geruest(c, stangen, y, hoch, lagen, strebe) {
  if (strebe) {                                               // schräge Strebe im ersten Feld, abgetreppt
    const xa = stangen[0] + 3, xb = stangen[1], steig = lagen[0][0] - 3;
    for (let i = 0; i < xb - xa; i++) px(c, xa + i, y - 3 - Math.round(i * steig / (xb - xa)), 1, 2, 'B');
  }
  for (const [h, von, bis] of lagen) {
    const x0 = stangen[von] - 2, x1 = stangen[bis] + 5;
    px(c, x0, y - h - 1, x1 - x0, 4, 'k');
    px(c, x0 + 1, y - h, x1 - x0 - 2, 1, 'H'); px(c, x0 + 1, y - h + 1, x1 - x0 - 2, 1, 'e');
    for (let x = x0 + 11; x < x1 - 5; x += 14) px(c, x, y - h, 1, 2, 'b');
  }
  for (const x of stangen) {
    px(c, x - 1, y - hoch, 4, hoch, 'k');
    px(c, x, y - hoch + 1, 1, hoch - 1, 'b'); px(c, x + 1, y - hoch + 1, 1, hoch - 1, 'e');
    px(c, x, y - hoch + 1, 2, 1, 'H');
    for (const [h, von, bis] of lagen) {                      // Seilbindung, wo ein Brett aufliegt
      if (x < stangen[von] || x > stangen[bis]) continue;
      px(c, x - 1, y - h - 1, 4, 1, 't'); px(c, x - 1, y - h + 2, 4, 1, 'T'); px(c, x, y - h, 2, 2, 't');
    }
  }
}

/* ---------- roh gemauerte Wand: helle Steine in Lagen von 4, versetzt ---------- */
function rohFarbe(x, hz) {
  const lage = hz >> 2, zeile = hz & 3;
  if (zeile === 3) return 'T';                                // Lagerfuge
  const xv = x + (lage & 1 ? 4 : 0);
  if (mod(xv, 8) === 0) return 'T';                           // Stoßfuge
  const ton = wuerfel(Math.floor(xv / 8), lage, 7);
  if (zeile === 2) return ton === 0 ? 't' : 'p';              // Licht auf der Oberkante jedes Steins
  if (ton === 0) return 'T';
  return ton < 3 ? 'P' : 't';
}

function rohbauFarbe(p) {
  if (!p.oben) return rohFarbe(p.x, p.hz);
  /* Mauerkrone von oben: hell, mit Fugen */
  if (mod(p.x + (mod(p.y, 4) < 2 ? 0 : 4), 8) === 0) return 'T';
  return wuerfel(p.x >> 1, p.y >> 1, 5) === 0 ? 'P' : 'q';
}

/* Grundriss als Höhenkarte: Ring aus Wänden mit Türöffnung (oder ein voller Block bei kleinen Stücken).
   stufig: Die Krone ist noch nicht fertig und fällt in Stufen von einer Steinlage ab. */
function rohbauZelle(m, hoch, stufig) {
  return (x, y) => {
    if (x < m.links || x >= m.rechts || y < m.hinten || y >= m.T) return null;
    const vorn = y >= m.T - WAND_DICK, hintenWand = y < m.hinten + WAND_DICK;
    if (!m.klein) {
      if (!vorn && !hintenWand && x >= m.links + WAND_DICK && x < m.rechts - WAND_DICK) return null;   // Innenraum
      if (vorn && x >= m.tuer0 && x < m.tuer1) return null;                                             // Türöffnung
    }
    let h = hoch;
    if (stufig) {
      /* hinten links am höchsten, nach vorn rechts fällt die Krone in Stufen ab; hier und da fehlt noch ein Stein */
      const u = (x - m.links) / (m.rechts - m.links), w = (y - m.hinten) / (m.T - m.hinten);
      h -= 4 * Math.min(2, Math.floor(m.klein ? u * 2.6 : u * 1.5 + w * 1.2));
      if (wuerfel(vorn || hintenWand || m.klein ? x >> 3 : 100 + (y >> 3), m.B + m.T, 6) === 0) h -= 4;
    }
    return { h: Math.max(2, h), teil: 'wand', rang: 1 };
  };
}

/* Boden im Rohbau: dunkle, festgestampfte Erde; rechts liegt er im Schatten der Wand. */
function rohbauInnen(c, m) {
  const x0 = m.links + WAND_DICK, x1 = m.rechts - WAND_DICK, y0 = m.hinten + WAND_DICK, y1 = m.T - 1;
  px(c, x0, y0, x1 - x0, y1 - y0 - 2, 'd');
  for (let y = y0; y < y1 - 2; y++) for (let x = x0; x < x1; x++) {
    if (x >= x1 - 4 || (x >= x1 - 7 && (x + y) % 2 === 0)) px(c, x, y, 1, 1, 'D');     // Schatten der rechten Wand
    else if (wuerfel(x, y, 13) === 0) px(c, x, y, 1, 1, 'D');
    else if (wuerfel(x, y + 50, 23) === 0) px(c, x, y, 1, 1, 'e');
  }
  px(c, m.tuer0, m.T - WAND_DICK - 1, m.tuer1 - m.tuer0, WAND_DICK, 'd');      // Schwelle
  px(c, m.tuer0, m.T - 2, m.tuer1 - m.tuer0, 1, 'S'); px(c, m.tuer0, m.T - 1, m.tuer1 - m.tuer0, 1, 'k');
}

/* Stangen des Gerüsts vor der Vorderwand: an den Enden, neben der Tür, bei breiten Häusern dazwischen. */
function geruestStangen(m) {
  const liste = [m.links + 2];
  const tl = m.tuer0 - 6, tr = m.tuer1 + 3, ende = m.rechts - 6;
  if (tl - liste[0] > 34) liste.push((liste[0] + tl) >> 1);
  liste.push(tl, tr);
  if (ende - tr > 34) liste.push((tr + ende) >> 1);
  liste.push(ende);
  return liste;
}

/* ---------- Phase '0': Fundament ---------- */
function bauFundament(c, m) {
  const { B, T } = m;
  bauBoden(c, B, T);
  if (!m.klein) {
    const x0 = m.links + WAND_DICK, y0 = m.hinten + WAND_DICK;
    for (let y = y0; y < T - WAND_DICK; y++) for (let x = x0; x < m.rechts - WAND_DICK; x++) {
      px(c, x, y, 1, 1, wuerfel(x, y, 9) === 0 ? 'e' : (x + y) % 2 && wuerfel(x >> 2, y >> 2, 3) === 0 ? 'D' : 'd');
    }
  }
  const vorn = abstecken(c, m.links - 1, m.hinten - 1, m.rechts - 1, T + 2);
  /* erste Steinlage */
  schraeg(c, 0, B, 0, T, rohbauZelle(m, m.klein ? 3 : 4, false), p => {
    if (!p.oben) return p.hz === 0 ? 'T' : 'P';
    if (mod(p.x + (mod(p.y, 4) < 2 ? 0 : 4), 8) === 0) return 'T';
    return wuerfel(p.x >> 1, p.y >> 1, 4) === 0 ? 'P' : 't';
  });
  if (m.klein) {
    steinhaufen(c, B - 22, Math.max(16, m.hinten - 2), false);
    spaten(c, 8, Math.max(16, m.hinten - 1));
  } else {
    const yi = m.hinten + WAND_DICK, hi = T - WAND_DICK - yi;                 // Innenraum
    steinhaufen(c, m.links + 8, yi + Math.min(hi - 2, 18), hi > 30);
    brettstapel(c, m.rechts - 32, T - WAND_DICK - 4, 22, hi > 40 ? 3 : 2);
    spaten(c, B >> 1, yi + Math.min(hi - 8, 20));
    if (B >= 96) sandhaufen(c, (B >> 1) + 12, yi + 14);
    if (B >= 96 && hi > 40) steinhaufen(c, m.rechts - 34, yi + 16, false);
  }
  vorn();
}

/* ---------- Phase '1': halbe Wände mit Gerüst ---------- */
function bauHalb(c, m) {
  const { B, T } = m;
  const hoch = m.klein ? 12 : Math.round(m.W / 2);
  bauBoden(c, B, T);
  if (!m.klein) rohbauInnen(c, m);
  schraeg(c, 0, B, 0, T, rohbauZelle(m, hoch, true), rohbauFarbe);
  if (m.klein) {
    geruest(c, [3, B - 6], T + 2, hoch + 14, [[hoch - 3, 0, 1]], false);
    steinhaufen(c, B - 18, T + 4, false);
    return;
  }
  const st = geruestStangen(m), n = st.length;
  /* Gerüst rechts der Tür, links lehnt die Leiter; Material liegt vor der Wand */
  geruest(c, st.slice(n >> 1), T + 2, hoch + 12, [[hoch - 5, 0, n - (n >> 1) - 1]], true);
  leiter(c, m.links + 12, T + 1, hoch + 5);
  steinhaufen(c, m.links + 22 > m.tuer0 - 20 ? m.links - 2 : m.links + 22, T + 4, B >= 96);
  if (B >= 96) sandhaufen(c, m.tuer0 - 20, T + 4);
  if (T >= 96) brettstapel(c, m.links + 9, m.hinten + WAND_DICK + 16, 24, 2);
}

/* ---------- Phase '2': fast fertig ---------- */
function bauFast(c, m) {
  const { B, T, W } = m;
  bauBoden(c, B, T);
  if (m.klein) {
    schraeg(c, 0, B, 0, T, rohbauZelle(m, 24, false), rohbauFarbe);
    geruest(c, [3, B - 6], T + 2, 34, [[10, 0, 1], [22, 0, 1]], false);
    leiter(c, (B >> 1) - 4, T + 3, 13);
    return;
  }
  const wy = T - W, x0 = m.links, x1 = m.rechts;
  /* Vorderwand: links schon verputzt, rechts noch rohes Mauerwerk */
  px(c, x0, wy, x1 - x0, W, 'k');
  const grenze = y => x0 + Math.round((x1 - x0) * 0.68) + [0, 2, 5, 3, 6, 4, 1, 3][wuerfel(y >> 2, B, 8)];
  for (let y = wy + 1; y < T - 1; y++) for (let x = x0 + 1; x < x1 - 1; x++) {
    const g = grenze(y);
    let f;
    if (x > g) f = rohFarbe(x, T - 1 - y);
    else if (x === g) f = 'T';                                                   // Kante des Putzes
    else f = y < wy + 5 ? 'P' : x < x0 + 3 ? 'P' : wuerfel(x, y, 17) === 0 ? 'P' : 'p';
    if (x > g && y < wy + 4) f = 'T';                                           // Schatten unter der Traufe
    px(c, x, y, 1, 1, f);
  }
  /* Fenster- und Türöffnungen, noch ohne Läden und Tür */
  const fenster = [];
  if (m.tuer0 - x0 >= 20) fenster.push(x0 + ((m.tuer0 - x0 - 12) >> 1), m.tuer1 + ((x1 - m.tuer1 - 12) >> 1));
  for (const fx of fenster) {
    const fy = wy + 10, fb = W < 40 ? 9 : 12, fh = W < 40 ? 8 : 11, x = fx + ((12 - fb) >> 1);
    px(c, x - 1, fy - 1, fb + 2, fh + 2, 'k'); px(c, x, fy, fb, fh, 'x'); px(c, x, fy + fh - 4, fb, 4, 'N');
    px(c, x - 2, fy - 3, fb + 4, 3, 'k'); px(c, x - 1, fy - 2, fb + 2, 1, 'b');         // Sturz aus Holz
    px(c, x - 2, fy + fh, fb + 4, 3, 'k'); px(c, x - 1, fy + fh, fb + 2, 1, 'q'); px(c, x - 1, fy + fh + 1, fb + 2, 1, 's');
  }
  const th = Math.min(28, W - 8);
  px(c, m.tuer0 - 1, T - th - 1, m.tuer1 - m.tuer0 + 2, th + 1, 'k');
  px(c, m.tuer0, T - th, m.tuer1 - m.tuer0, th - 1, 'x'); px(c, m.tuer0, T - 9, m.tuer1 - m.tuer0, 8, 'N');
  px(c, m.tuer0 - 3, T - th - 4, m.tuer1 - m.tuer0 + 6, 4, 'k'); px(c, m.tuer0 - 2, T - th - 3, m.tuer1 - m.tuer0 + 4, 2, 'b');
  px(c, m.tuer0 - 2, T - th - 3, m.tuer1 - m.tuer0 + 4, 1, 'e');
  px(c, m.tuer0, T - 2, m.tuer1 - m.tuer0, 1, 'S');
  /* Dach von oben: Sparren und Latten, von der Traufe her schon mit Ziegeln gedeckt */
  const dy0 = m.hinten - W - 2, dy1 = wy + 3, reihen = Math.floor((dy1 - dy0 - 6) / 5);
  px(c, 0, dy0, B, dy1 - dy0, 'k');
  px(c, 1, dy0 + 1, B - 2, dy1 - dy0 - 2, 'x');
  for (let x = 5; x < B - 3; x += 9) { px(c, x, dy0 + 1, 3, dy1 - dy0 - 2, 'b'); px(c, x, dy0 + 1, 1, dy1 - dy0 - 2, 'B'); px(c, x + 2, dy0 + 1, 1, dy1 - dy0 - 2, 'e'); }
  for (let y = dy1 - 4; y > dy0 + 4; y -= 5) { px(c, 1, y, B - 2, 1, 'H'); px(c, 1, y + 1, B - 2, 1, 'B'); }
  px(c, 1, dy0 + 1, B - 2, 3, 'e'); px(c, 1, dy0 + 1, B - 2, 1, 'H'); px(c, 1, dy0 + 4, B - 2, 1, 'k');     // Firstbalken
  for (let j = 0; j < reihen; j++) {
    /* Reihe j von unten: die unteren ganz gedeckt, darüber von links her immer kürzer */
    const voll = Math.ceil(reihen * 0.3);
    const anteil = j < voll ? 1 : 1 - (j - voll + 1) / (reihen - voll + 0.5);
    const ende = j < voll ? B - 1 : 1 + Math.max(0, Math.round((B - 2) * anteil / 7)) * 7;
    if (ende <= 1) continue;
    const yy = dy1 - 1 - (j + 1) * 5;
    px(c, 1, yy - 1, ende, 1, 'k');
    px(c, 1, yy, ende - 1, 5, 'r'); px(c, 1, yy, ende - 1, 1, 'o'); px(c, 1, yy + 4, ende - 1, 1, 'R');
    for (let x = 1 + (j % 2) * 3; x < ende - 1; x += 7) { px(c, x, yy + 1, 1, 3, 'R'); if (x + 1 < ende) px(c, x + 1, yy + 1, 1, 1, 'o'); }
    if (ende < B - 1) px(c, ende, yy - 1, 1, 6, 'k');
  }
  px(c, 1, dy1 - 2, B - 2, 1, 'R');
  for (let x = 1; x < B - 1; x += 7) px(c, x, dy1 - 1, 1, 1, 'R');
  if (reihen >= 5) ziegelstapel(c, B - 26, dy0 + 17);                                                   // Ziegel liegen bereit
  /* Gerüst über die ganze Breite, die Tür bleibt frei */
  const st = geruestStangen(m), n = st.length, tl = st.indexOf(m.tuer0 - 6);
  geruest(c, st, T + 2, W + 8, [[13, 0, tl], [13, tl + 1, n - 1], [W - 5, 0, n - 1]], false);
  leiter(c, st[0] + 7, T + 3, 16);
}

/* ---------- 'flach': abgestecktes Feld ---------- */
function bauFlach(c, m) {
  const { B, T } = m;
  /* umgegrabener Streifen links, Furchen wie auf dem Acker; der Rest ist noch Wiese mit ein paar Stichen */
  const ende = y => Math.round(B * 0.46) + [0, 3, 1, 4, 2, 5, 3, 1][wuerfel(y >> 2, T, 8)];
  for (let y = 8; y < T - 2; y++) for (let x = 3; x < B - 3; x++) {
    const e = ende(y);
    if (x > e) {
      if (wuerfel(x >> 3, y >> 2, 9) === 0 && (x & 7) > 1 && (x & 7) < 6 && (y & 3) > 0) px(c, x, y, 1, 1, (y & 3) === 3 ? 'D' : 'd');   // ausgestochene Soden
      continue;
    }
    const zeile = mod(y, 6);
    let f = zeile < 2 ? 'D' : zeile === 5 ? 'e' : 'd';
    if (x === e || x === 3 || y === 8) f = 'D';
    else if (wuerfel(x, y, 13) === 0) f = zeile < 2 ? 'd' : 'e';
    px(c, x, y, 1, 1, f);
  }
  const vorn = abstecken(c, 2, 7, B - 4, T - 1);
  spaten(c, ende(T >> 1) + 5, (T >> 1) + 6);
  if (B >= 64) steinhaufen(c, B - 26, Math.min(T - 6, 30), false);
  vorn();
}

registriereGebaeude('baustelle', {
  hoehe: 20, rand: 6,
  zeichne(c, info) {
    const m = bauMasse(info);
    if (info.variante === 'flach') bauFlach(c, m);
    else if (info.variante === '2') bauFast(c, m);
    else if (info.variante === '1') bauHalb(c, m);
    else bauFundament(c, m);
  }
});
