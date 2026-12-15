/* Leben im Dorf: Hühner, Katze, Hund, Vögel, Schmetterlinge, fallende Blätter. Vertrag: ARCHITEKTUR.md 5.8.

   Nichts davon gehört zum Spielstand: Die Tiere entstehen beim ersten Bild neu, darum ist hier Math.random() erlaubt.
   Aufbau der Datei:
     1 Mengen und Tempo (alle Stellschrauben stehen hier oben)
     2 Bilder: Zeichen-Karten, einmal in eine Sammel-Leinwand gemalt, je Bild nur drawImage
     3 Orte: wo Tiere stehen, schlafen, landen dürfen (gemerkt, bis sich z.rev ändert)
     4 Verhalten der Tiere am Boden (Huhn, Katze, Hund)
     5 Vögel   6 Schmetterlinge und Blätter   7 die drei Funktionen aus dem Vertrag

   Regeln: Tiere am Boden laufen nur über begehbare Kacheln im Baufeld. Nachts schlafen alle.
   Alles ist langsam und wenig – das Dorf soll leben, aber nicht wuseln. */

import { KACHEL, KARTE } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { begehbar, baufeld, imBaufeld, gebaeudeAuf, kachelVon, hatWeg } from '../kern/raster.js';
import { zeitInfo } from '../kern/zeit.js';
import { findeWeg } from '../dorf/wege.js';
import { leinwand, spr } from './pixel.js';
import { holeSpriteFuer } from './sprites/register.js';

/* ------------------------------------------------------------------ 1 Mengen und Tempo */

const MENGE = {
  huehnerMin: 2, huehnerMax: 8,   // ein Huhn je Haus dazu, bis zur Obergrenze
  zweiteKatzeAb: 8,               // so viele fertige Häuser: eine zweite Katze
  zweiterHundAb: 12,              // so viele fertige Häuser: ein zweiter Hund
  voegel: 6,
  /* zusammen höchstens 8 + 2 + 2 + 6 + 5 (Blätter im Herbst) = 23, unter der Grenze von etwa 25 */
  falter: 3,                      // Schmetterlinge, nur Frühling und Sommer
  blaetter: 5                     // fallende Blätter gleichzeitig, nur Herbst
};
const TEMPO = { huhn: 8, huhnFlieht: 20, katze: 12, hund: 21, vogel: 38, falter: 7, blattFall: 9 };   // Weltpixel je Sekunde
const WACH_AB = 0.02, WACH_BIS = 0.74;   // Tageszeit (0 … 1), in der die Tiere wach sind
const FLUGHOEHE = 44;                    // Weltpixel über dem Boden
const SCHATTEN_X = -0.45, SCHATTEN_Y = 0.22;   // Schatten fällt nach unten links (Licht von oben rechts)

/* ------------------------------------------------------------------ 2 Bilder */

/* Alle Tiere schauen in den Karten nach rechts; für links wird gespiegelt.
   Zeichen sind Palettenfarben (grafik/palette.js), '.' ist leer. */
const KARTEN = {
  /* Huhn: W Gefieder, 4 Schatten, m Kamm, Q Schnabel, A Beine, x Auge */
  huhnSteht: ['.....mm..', '....kWWk.', '.kk.kWxQ.', 'kWWkkWWk.', 'kW4WWWWk.', '.k44WWk..', '..kkkkk..', '...A.A...'],
  huhnGeht1: ['.....mm..', '....kWWk.', '.kk.kWxQ.', 'kWWkkWWk.', 'kW4WWWWk.', '.k44WWk..', '..kkkkk..', '..A...A..'],
  huhnGeht2: ['......mm.', '.....kWWk', '.kk..kWxQ', 'kWWkkWWk.', 'kW4WWWWk.', '.k44WWk..', '..kkkkk..', '...AA....'],
  huhnPickt: ['.........', '.........', '.kk......', 'kWWkkkkk.', 'kW4WWWWmk', '.k44WWkWk', '..kkkkkxQ', '...A.A...'],
  huhnSchlaeft: ['.........', '.........', '.........', '..kkkmk..', '.kWWWWWk.', 'kW4WWWWk.', 'k444WWWk.', '.kkkkkk..'],

  /* Katze: H Fell, 8 Streifen, p helle Schnauze und Pfoten */
  katzeSitzt: ['....k..k.', '...kHkkHk', '...kHHHHk', '...kHxHxk', '.k.kHHpHk', 'kHkk8HHk.', 'kHk8HHHk.', '.kHHHpHpk', '..kkkkkkk'],
  katzeBlinzelt: ['....k..k.', '...kHkkHk', '...kHHHHk', '...kH8H8k', '.k.kHHpHk', 'kHkk8HHk.', 'kHk8HHHk.', '.kHHHpHpk', '..kkkkkkk'],
  katzeSchweif: ['....k..k.', '...kHkkHk', '...kHHHHk', '...kHxHxk', '...kHHpHk', '.kkk8HHk.', 'kHk8HHHk.', 'kHHHHpHpk', '.kkkkkkkk'],
  katzeGeht1: ['.k.......k.k.', 'kHk.....kHkHk', 'kHkkkkkkkHHHk', '.kHH8H8HHHxHk', '.kHHHHHHHHHpk', '.kHkkkkkkHkk.', '.kk.....kk...'],
  katzeGeht2: ['.k.......k.k.', 'kHk.....kHkHk', 'kHkkkkkkkHHHk', '.kHH8H8HHHxHk', '.kHHHHHHHHHpk', '..kkHkkHkkk..', '...kk.kk.....'],
  katzeLiegt1: ['......k.k.', '..kkkkHkHk', '.kH8H8HHHk', 'kHHHHHH8Hk', 'kH88HHHHpk', '.kkkkkkkk.'],
  katzeLiegt2: ['......k.k.', '.kkkkkHkHk', 'kH8H8HHHHk', 'kHHHHHH8Hk', 'kH88HHHHpk', '.kkkkkkkk.'],

  /* Hund: e Fell, B Ohr, P helle Schnauze und Bauch, x Auge und Nase */
  hundSteht1: ['.k...........', 'kek....kkkk..', 'kek...kBeeek.', '.kekkkkBexePk', '.keeeeeBeePPx', '.keeeeeekkkk.', '.kePePek.....', '.kekkkek.....', '.kkk.kkk.....'],
  hundSteht2: ['k............', 'ek.....kkkk..', 'kek...kBeeek.', '.kekkkkBexePk', '.keeeeeBeePPx', '.keeeeeekkkk.', '.kePePek.....', '.kekkkek.....', '.kkk.kkk.....'],
  hundGeht1: ['.k...........', 'kek....kkkk..', 'kek...kBeeek.', '.kekkkkBexePk', '.keeeeeBeePPx', '.keeeeeekkkk.', '.kePePek.....', 'kekkkkkek....', 'kk.....kk....'],
  hundGeht2: ['.............', '.kk....kkkk..', 'keek..kBeeek.', '.kekkkkBexePk', '.keeeeeBeePPx', '.keeeeeekkkk.', '.kePePek.....', '..kekek......', '..kkkkk......'],
  hundSitzt1: ['.....kkkk...', '....kBeeek..', '....kBexePk.', '....kBeePPx.', '....keeekkk.', '...keePek...', '..keeePek...', '.kkeeekek...', 'kekeeekek...', 'kkkkkkkkk...'],
  hundSitzt2: ['.....kkkk...', '....kBeeek..', '....kBexePk.', '....kBeePPx.', '....keeekkk.', '...keePek...', '..keeePek...', '..keeekek...', 'kkkeeekek...', 'kekkkkkkk...'],
  hundLiegt1: ['.............', '.......kkkk..', '..kkkkkBeeek.', '.keeeeeBeBePk', 'keeeeeeeeePPx', 'kekkeeekkkkkk', '.kkkkkkk.....'],
  hundLiegt2: ['.............', '..kkkk.kkkk..', '.keeeekBeeek.', '.keeeeeBeBePk', 'keeeeeeeeePPx', 'kekkeeekkkkkk', '.kkkkkkk.....'],

  /* Vogel: W Körper, 4 Bauch, I Flügel und Schwanz, Q Schnabel */
  vogelSitzt: ['...kk..', '..kWxQ.', '.kWI4k.', 'kIII4k.', '.kkkk..'],
  vogelPickt: ['.......', '..kkk..', '.kWIWk.', 'kII4WxQ', '.kkkkk.'],
  vogelSchlaeft: ['.......', '..kkk..', '.kIIWk.', 'kIII4k.', '.kkkk..'],
  vogelFlug1: ['..kIk..', '..kIIk.', 'kkWWWxQ', '.kk44k.', '...kk..'],
  vogelFlug2: ['.......', '..kkkk.', 'kkIIIxQ', '.kk44k.', '...kk..'],
  vogelFlug3: ['.......', '..kkkk.', 'kkWWWxQ', '.kkIIk.', '..kIk..'],

  /* Schmetterling: c Flügel, C Flügelrand */
  falterOffen: ['c.c', 'CkC'],
  falterHalb: ['.c.', 'CkC'],
  falterZu: ['.c.', '.k.'],

  /* Blatt: a hell, A dunkel */
  blatt1: ['aa.', '.aA'],
  blatt2: ['.a.', 'aA.', '.A.'],
  blattLiegt: ['aaA']
};

/* Farbvarianten: jede Liste färbt die Zeichen einer Tiergruppe um (null = wie gezeichnet). */
const FARBEN = {
  huhn: [null, { W: 'H', 4: '8' }, { W: '4', 4: '5' }],                    // weiß, braun, grau
  vogel: [null, { W: 'b', 4: 'P', I: 'n' }, { W: 'z', 4: 'q', I: 'x' }],   // Taube, Spatz, Schwalbe
  falter: [{ c: 'W', C: '4' }, { c: 'Z', C: 'Q' }, { c: '6', C: 'u' }, { c: '1', C: 'm' }],
  blatt: [{ a: 'Q', A: 'r' }, { a: 'y', A: 'Y' }, { a: 'r', A: 'R' }, { a: 'e', A: 'd' }]
};
const SCHATTENFARBE = 'rgba(40,24,48,0.3)';
const BODENTIER = /^(huhn|katze|hund|vogelSitzt|vogelPickt)/;   // bekommen einen Schatten unter die Füße

/* B.huhnSteht usw.: { name, zeilen, breite, hoehe, gruppe, aus: [Ausschnitte in der Sammel-Leinwand] } */
const B = {};
for (const name in KARTEN) {
  const breite = Math.max(...KARTEN[name].map(zeile => zeile.length));
  B[name] = {
    name, breite, hoehe: KARTEN[name].length, zeilen: KARTEN[name].map(zeile => zeile.padEnd(breite, '.')),
    gruppe: /^[a-z]+/.exec(name)[0], schatten: BODENTIER.test(name), aus: null
  };
}

let sammel = null;

/* Malt alle Bilder in allen Farben, nach rechts und nach links schauend, in eine Leinwand. */
function baueSammel() {
  const BREITE = 256;
  const neu = leinwand(BREITE, 256);
  const c = neu.c;
  let x = 0, y = 0, zeilenHoehe = 0;
  for (const name in B) {
    const b = B[name], farben = FARBEN[b.gruppe] || [null];
    b.aus = [];
    for (const ersetze of farben) for (const spiegeln of [false, true]) {
      const h = b.hoehe + (b.schatten ? 1 : 0);
      if (x + b.breite > BREITE) { x = 0; y += zeilenHoehe + 1; zeilenHoehe = 0; }
      if (b.schatten) {
        /* flacher Schatten: so breit wie das Tier in den untersten drei Zeilen, einen Pixel nach links versetzt */
        let von = b.breite, bis = -1;
        for (let j = Math.max(0, b.hoehe - 3); j < b.hoehe; j++) for (let i = 0; i < b.breite; i++) {
          if (b.zeilen[j][spiegeln ? b.breite - 1 - i : i] !== '.') { von = Math.min(von, i); bis = Math.max(bis, i); }
        }
        c.fillStyle = SCHATTENFARBE;
        c.fillRect(x + Math.max(0, von - 1), y + b.hoehe - 1, bis - von + 1, 1);
        c.fillRect(x + von, y + b.hoehe, Math.max(1, bis - von), 1);
      }
      spr(c, b.zeilen, x, y, { spiegeln, ersetze });
      b.aus.push({ x, y, b: b.breite, h, ax: b.breite >> 1, ay: b.hoehe });
      x += b.breite + 1;
      zeilenHoehe = Math.max(zeilenHoehe, h);
    }
  }
  sammel = neu.leinwand;
}

/** Zeichnet ein Bild. x, y = Fußpunkt (Mitte unten) in Weltpixeln, farbe = Nummer der Farbvariante. */
function male(c, b, farbe, rechts, x, y) {
  if (!sammel) baueSammel();
  const a = b.aus[farbe * 2 + (rechts ? 0 : 1)] || b.aus[0];
  c.drawImage(sammel, a.x, a.y, a.b, a.h, Math.round(x) - a.ax, Math.round(y) - a.ay, a.b, a.h);
}

/* ------------------------------------------------------------------ 3 Orte */

const BLUMEN_TYPEN = { blumenbeet: 1, busch: 1, weizenfeld: 1, weinberg: 1, olivenhain: 1, brunnen: 1 };

function istHoch(g) { const def = g && GEBAEUDE[g.typ]; return !!def && !def.flach && !def.begehbar; }

/** Darf ein Tier über diesen Weltpunkt laufen? */
function frei(z, x, y) {
  const kx = kachelVon(x), ky = kachelVon(y);
  return begehbar(z, kx, ky) && imBaufeld(z, kx, ky);
}

/** Kachel, auf der ein Tier gut zu sehen ist: begehbar, im Baufeld, nicht von einem Haus davor verdeckt. */
function guterPlatz(z, kx, ky) {
  return imBaufeld(z, kx, ky) && begehbar(z, kx, ky) && !gebaeudeAuf(z, kx, ky) &&
    !istHoch(gebaeudeAuf(z, kx, ky + 1)) && !istHoch(gebaeudeAuf(z, kx, ky + 2));
}

/* Sammelt die Orte des Dorfs: { frei: [kx, ky, …], amHaus: [{x, y}], blumen: [{x, y}], daecher: [Gebäude] } */
function holeOrte(z, L) {
  if (L.orte) return L.orte;
  const f = baufeld(z);
  const o = { frei: [], wiese: [], amHaus: [], blumen: [], daecher: [] };
  for (let ky = f.y0; ky <= f.y1; ky++) for (let kx = f.x0; kx <= f.x1; kx++) {
    if (!guterPlatz(z, kx, ky)) continue;
    o.frei.push(kx, ky);
    if (!hatWeg(z, kx, ky)) o.wiese.push(kx, ky);
  }
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def) continue;
    const fertig = g.status === 'aktiv' || g.status === 'ausbau';
    if (g.typ === 'haus' && fertig) {
      /* Hühner halten sich neben und vor dem Haus auf */
      for (let dx = -1; dx <= def.b; dx++) for (const dy of [def.t, def.t - 1]) {
        const kx = g.x + dx, ky = g.y + dy;
        if (dy < def.t && dx >= 0 && dx < def.b) continue;
        if (guterPlatz(z, kx, ky) && !hatWeg(z, kx, ky)) o.amHaus.push({ x: kx * KACHEL + 16, y: ky * KACHEL + 18 });
      }
    }
    if (BLUMEN_TYPEN[g.typ] && fertig) {
      for (let dx = 0; dx < def.b; dx += 2) o.blumen.push({ x: (g.x + dx + 0.5 + Math.random() * 0.8) * KACHEL, y: (g.y + def.t * (0.4 + Math.random() * 0.5)) * KACHEL });
    }
    if (fertig && !def.flach) o.daecher.push(g);
  }
  L.orte = o;
  return o;
}

/** Zufälliger guter Platz in der Nähe (höchstens „weit“ Kacheln entfernt) als Weltpunkt, oder null. */
function platzNahe(z, L, x, y, weit, nurWiese) {
  const liste = nurWiese ? holeOrte(z, L).wiese : holeOrte(z, L).frei;
  if (!liste.length) return null;
  const kx = kachelVon(x), ky = kachelVon(y);
  for (let versuch = 0; versuch < 12; versuch++) {
    const i = Math.floor(Math.random() * (liste.length / 2)) * 2;
    if (Math.abs(liste[i] - kx) <= weit && Math.abs(liste[i + 1] - ky) <= weit) {
      return { x: liste[i] * KACHEL + 8 + Math.random() * 16, y: liste[i + 1] * KACHEL + 10 + Math.random() * 16 };
    }
  }
  return null;
}

function irgendeinPlatz(z, L, nurWiese) {
  const o = holeOrte(z, L), liste = nurWiese && o.wiese.length ? o.wiese : o.frei;
  if (!liste.length) return null;
  const i = Math.floor(Math.random() * (liste.length / 2)) * 2;
  return { x: liste[i] * KACHEL + 8 + Math.random() * 16, y: liste[i + 1] * KACHEL + 10 + Math.random() * 16 };
}

/** Nächster guter Platz zu einem Punkt (wenn auf dem Tier gebaut wurde). */
function naechsterPlatz(z, L, x, y) {
  const liste = holeOrte(z, L).frei;
  let best = null, bestWeit = Infinity;
  for (let i = 0; i < liste.length; i += 2) {
    const px = liste[i] * KACHEL + 16, py = liste[i + 1] * KACHEL + 18;
    const weit = (px - x) * (px - x) + (py - y) * (py - y);
    if (weit < bestWeit) { bestWeit = weit; best = { x: px, y: py }; }
  }
  return best;
}

/* ------------------------------------------------------------------ 4 Tiere am Boden */

const zufallZeit = (von, bis) => von + Math.random() * (bis - von);

function neuesTier(art, ort, farbe) {
  const a = {
    art, farbe, x: ort.x, y: ort.y, rechts: Math.random() < 0.5,
    zustand: 'steht', bis: zufallZeit(0, 3),     // bis = Uhrzeit des Lebens, zu der der Zustand endet
    zx: ort.x, zy: ort.y,                         // Ziel
    heimX: ort.x, heimY: ort.y,                   // Schlafplatz
    pfad: null, pi: 0, folgt: null, takt: Math.random() * 10, schau: 0, bild: null, obj: null
  };
  a.obj = { y: a.y, zeichne(c) { male(c, a.bild, a.farbe, a.rechts, a.x, a.y); } };
  return a;
}

/** Ein Schritt auf das Ziel (zx, zy) zu. Gibt true zurück, wenn das Tier angekommen ist oder nicht weiterkann. */
function laufe(z, a, tempo, dt) {
  const dx = a.zx - a.x, dy = a.zy - a.y, weit = Math.hypot(dx, dy);
  if (weit < 0.6) return true;
  const s = Math.min(weit, tempo * dt);
  const nx = a.x + dx / weit * s, ny = a.y + dy / weit * s;
  if (!frei(z, nx, ny)) return true;
  a.x = nx; a.y = ny;
  if (Math.abs(dx) > 0.5) a.rechts = dx > 0;
  return weit - s < 0.6;
}

/** Sucht einen Weg zur Zielkachel (Wegsuche der Einwohner). false, wenn es keinen gibt. */
function planeWeg(z, a, zielX, zielY) {
  let weg = null;
  try { weg = findeWeg(z, kachelVon(a.x), kachelVon(a.y), kachelVon(zielX), kachelVon(zielY)); } catch { weg = null; }
  if (!weg || weg.length < 1 || weg.length > 30) return false;
  a.pfad = [];
  for (const [kx, ky] of weg) {
    if (!imBaufeld(z, kx, ky)) break;
    a.pfad.push([kx * KACHEL + 10 + Math.random() * 12, ky * KACHEL + 12 + Math.random() * 12]);   // nicht stur durch die Kachelmitte
  }
  if (a.pfad.length) a.pfad[a.pfad.length - 1] = [zielX, zielY];
  a.pi = 0;
  return a.pfad.length > 0;
}

/** Läuft den geplanten Weg ab. true, wenn er zu Ende ist. */
function folgePfad(z, a, tempo, dt) {
  if (!a.pfad) return true;
  const p = a.pfad[a.pi];
  a.zx = p[0]; a.zy = p[1];
  if (laufe(z, a, tempo, dt) && ++a.pi >= a.pfad.length) { a.pfad = null; return true; }
  return false;
}

/** Kommt ein Einwohner sehr nah? Gibt ihn zurück. */
function einwohnerNahe(z, x, y, weit) {
  for (const e of z.einwohner) {
    if (e.sichtbar && Math.abs(e.x - x) < weit && Math.abs(e.y - y) < weit) return e;
  }
  return null;
}

/* Gemeinsam für alle: abends zum Schlafplatz, morgens aufwachen. Gibt true zurück, solange das Tier schläft oder heimgeht. */
function nachtruhe(z, L, a, dt, wach, tempo) {
  if (wach) {
    if (a.zustand === 'schlaeft' || a.zustand === 'heim') { a.zustand = 'steht'; a.pfad = null; a.bis = L.uhr + zufallZeit(0.5, 6); }
    return false;
  }
  if (a.zustand !== 'schlaeft' && a.zustand !== 'heim') {
    a.zustand = 'heim'; a.folgt = null;
    if (!planeWeg(z, a, a.heimX, a.heimY)) a.zustand = 'schlaeft';
  }
  if (a.zustand === 'heim' && folgePfad(z, a, tempo, dt)) a.zustand = 'schlaeft';
  return true;
}

function huhn(z, L, a, dt, wach) {
  a.takt += dt;
  if (nachtruhe(z, L, a, dt, wach, TEMPO.huhn * 1.4)) {
    a.bild = a.zustand === 'schlaeft' ? B.huhnSchlaeft : (Math.floor(a.takt * 6) % 2 ? B.huhnGeht1 : B.huhnGeht2);
    return;
  }
  if (a.zustand === 'geht' || a.zustand === 'flieht') {
    const schnell = a.zustand === 'flieht';
    if (laufe(z, a, schnell ? TEMPO.huhnFlieht : TEMPO.huhn, dt)) { a.zustand = Math.random() < 0.65 ? 'pickt' : 'steht'; a.bis = L.uhr + zufallZeit(1.5, 5); }
    a.bild = Math.floor(a.takt * (schnell ? 10 : 5)) % 2 ? B.huhnGeht1 : B.huhnGeht2;
    return;
  }
  /* steht oder pickt: einem Einwohner ausweichen, sonst nach einer Weile weiterziehen */
  a.schau -= dt;
  if (a.schau <= 0) {
    a.schau = 0.3;
    const e = einwohnerNahe(z, a.x, a.y, 9);
    if (e) {
      const wegX = a.x + (a.x >= e.x ? 1 : -1) * zufallZeit(10, 16), wegY = a.y + (a.y >= e.y ? 1 : -1) * zufallZeit(4, 10);
      if (frei(z, wegX, wegY)) { a.zx = wegX; a.zy = wegY; a.zustand = 'flieht'; return; }
    }
  }
  if (L.uhr > a.bis) {
    const w = Math.random();
    if (w < 0.5) {
      /* ein paar Schritte, aber nie weit vom Haus weg */
      const zx = a.heimX + zufallZeit(-34, 34), zy = a.heimY + zufallZeit(-22, 26);
      if (frei(z, zx, zy) && frei(z, zx - 4, zy) && frei(z, zx + 4, zy) && frei(z, zx, zy - 5)) { a.zx = zx; a.zy = zy; a.zustand = 'geht'; return; }
      a.bis = L.uhr + 0.5;
    } else { a.zustand = w < 0.85 ? 'pickt' : 'steht'; a.bis = L.uhr + zufallZeit(2, 6); if (Math.random() < 0.3) a.rechts = !a.rechts; }
  }
  if (a.zustand === 'pickt') {
    const p = (a.takt * 0.9) % 1;                      // pick, pick, schauen
    a.bild = p < 0.14 || (p > 0.28 && p < 0.42) ? B.huhnPickt : B.huhnSteht;
  } else a.bild = B.huhnSteht;
}

function katze(z, L, a, dt, wach) {
  a.takt += dt;
  if (nachtruhe(z, L, a, dt, wach, TEMPO.katze)) {
    a.bild = a.zustand === 'schlaeft' ? (Math.floor(a.takt * 0.45) % 2 ? B.katzeLiegt2 : B.katzeLiegt1) : (Math.floor(a.takt * 5) % 2 ? B.katzeGeht1 : B.katzeGeht2);
    return;
  }
  if (a.zustand === 'geht') {
    if (folgePfad(z, a, TEMPO.katze, dt)) { a.zustand = Math.random() < 0.45 ? 'liegt' : 'sitzt'; a.bis = L.uhr + (a.zustand === 'liegt' ? zufallZeit(14, 34) : zufallZeit(5, 12)); }
    a.bild = Math.floor(a.takt * 5) % 2 ? B.katzeGeht1 : B.katzeGeht2;
    return;
  }
  if (L.uhr > a.bis) {
    const w = Math.random();
    if (w < 0.45) {
      /* streift zu einem Haus oder ein Stück durchs Dorf */
      const o = holeOrte(z, L);
      const ziel = o.amHaus.length && Math.random() < 0.6 ? o.amHaus[Math.floor(Math.random() * o.amHaus.length)] : platzNahe(z, L, a.x, a.y, 7, false);
      if (ziel && planeWeg(z, a, ziel.x + zufallZeit(-6, 6), ziel.y + zufallZeit(-3, 5))) { a.zustand = 'geht'; return; }
      a.bis = L.uhr + 1;
    } else { a.zustand = w < 0.75 ? 'sitzt' : 'liegt'; a.bis = L.uhr + (a.zustand === 'liegt' ? zufallZeit(14, 34) : zufallZeit(5, 12)); }
  }
  if (a.zustand === 'liegt') a.bild = Math.floor(a.takt * 0.45) % 2 ? B.katzeLiegt2 : B.katzeLiegt1;
  else {
    const p = a.takt % 5.3;                            // sitzt, blinzelt, zuckt mit dem Schwanz
    a.bild = p < 0.18 ? B.katzeBlinzelt : p > 3 && p < 3.5 ? B.katzeSchweif : B.katzeSitzt;
  }
}

function hund(z, L, a, dt, wach) {
  a.takt += dt;
  if (nachtruhe(z, L, a, dt, wach, TEMPO.hund)) {
    a.bild = a.zustand === 'schlaeft' ? (Math.floor(a.takt * 0.4) % 2 ? B.hundLiegt2 : B.hundLiegt1) : (Math.floor(a.takt * 6) % 2 ? B.hundGeht1 : B.hundGeht2);
    return;
  }
  const geht = () => { a.bild = Math.floor(a.takt * 6) % 2 ? B.hundGeht1 : B.hundGeht2; };
  if (a.zustand === 'geht') {
    if (folgePfad(z, a, TEMPO.hund, dt)) { a.zustand = Math.random() < 0.5 ? 'sitzt' : 'steht'; a.bis = L.uhr + zufallZeit(3, 9); }
    geht();
    return;
  }
  if (a.zustand === 'folgt') {
    /* trottet einem Einwohner hinterher, bleibt stehen wenn er steht */
    const e = a.folgt;
    if (!e || !e.sichtbar || L.uhr > a.bis || !z.einwohner.includes(e)) { a.folgt = null; a.zustand = 'steht'; a.bis = L.uhr + zufallZeit(2, 5); }
    else {
      const weit = Math.hypot(e.x - a.x, e.y - a.y);
      if (weit > 150) a.bis = 0;
      else if (weit > 17) {
        a.zx = e.x; a.zy = e.y + 2;
        const vorherX = a.x, vorherY = a.y;
        laufe(z, a, TEMPO.hund * (weit > 40 ? 1.25 : 1), dt);
        if (a.x === vorherX && a.y === vorherY) { a.schau += dt; if (a.schau > 1.5) a.bis = 0; } else a.schau = 0;
        geht();
        return;
      } else if (Math.abs(e.x - a.x) > 3) a.rechts = e.x > a.x;
      a.bild = Math.floor(a.takt * 5) % 2 ? B.hundSteht1 : B.hundSteht2;
      return;
    }
  }
  if (L.uhr > a.bis) {
    const w = Math.random();
    const e = w < 0.3 ? einwohnerNahe(z, a.x, a.y, 90) : null;
    if (e && (e.aktion === 'geht' || e.aktion === 'traegt')) { a.zustand = 'folgt'; a.folgt = e; a.schau = 0; a.bis = L.uhr + zufallZeit(8, 18); }
    else if (w < 0.6) {
      const ziel = platzNahe(z, L, a.x, a.y, 9, false);
      if (ziel && planeWeg(z, a, ziel.x, ziel.y)) { a.zustand = 'geht'; return; }
      a.bis = L.uhr + 1;
    } else { a.zustand = w < 0.85 ? 'sitzt' : 'steht'; a.bis = L.uhr + zufallZeit(3, 9); }
  }
  /* im Stehen wedelt er, im Sitzen nur ab und zu */
  if (a.zustand === 'sitzt') a.bild = a.takt % 4 < 1.2 && Math.floor(a.takt * 5) % 2 ? B.hundSitzt2 : B.hundSitzt1;
  else a.bild = Math.floor(a.takt * 5) % 2 ? B.hundSteht1 : B.hundSteht2;
}

const VERHALTEN = { huhn, katze, hund };

/* ------------------------------------------------------------------ 5 Vögel */

const dachlinien = new WeakMap();   // Bild eines Gebäudes → oberste deckende Zeile je Spalte (-1 = leer)

/* Die Umrisslinie eines Gebäudebilds von oben: darauf setzen sich die Vögel. Wird je Bild einmal gelesen. */
function dachlinie(bild) {
  let linie = dachlinien.get(bild);
  if (linie) return linie;
  linie = new Int16Array(bild.width).fill(-1);
  try {
    const daten = bild.getContext('2d').getImageData(0, 0, bild.width, bild.height).data;
    for (let x = 0; x < bild.width; x++) for (let y = 0; y < bild.height; y++) {
      if (daten[(y * bild.width + x) * 4 + 3] > 200) { linie[x] = y; break; }
    }
  } catch { /* ohne Leinwand (Test) gibt es keine Dächer */ }
  dachlinien.set(bild, linie);
  return linie;
}

/** Ist die Dachlinie um die Spalte herum eben genug zum Sitzen? */
function eben(linie, spalte) {
  const oben = linie[spalte];
  if (!(oben >= 0)) return false;
  for (let d = -3; d <= 3; d++) { const v = linie[spalte + d]; if (v === undefined || v < 0 || Math.abs(v - oben) > 1) return false; }
  return true;
}

/** Sucht einen Sitzplatz auf einem Dach: { geb, linie, spalte, links, oben, fuss, merk } oder null. */
function dachPlatz(z, L) {
  if (typeof document === 'undefined') return null;
  const daecher = holeOrte(z, L).daecher;
  for (let versuch = 0; versuch < 8 && daecher.length; versuch++) {
    const g = daecher[Math.floor(Math.random() * daecher.length)], def = GEBAEUDE[g.typ];
    let s;
    try { s = holeSpriteFuer(g, z); } catch { continue; }
    const linie = dachlinie(s.bild);
    const spalte = 4 + Math.floor(Math.random() * (s.bild.width - 8));
    if (!eben(linie, spalte)) continue;
    if (L.voegel.some(v => v.dach && v.dach.geb === g && Math.abs(v.dach.spalte - spalte) < 8)) continue;
    return { geb: g, linie, spalte, links: g.x * KACHEL - s.ox, oben: g.y * KACHEL - s.oy, fuss: (g.y + def.t) * KACHEL, merk: g.x + '|' + g.y + '|' + g.stufe + '|' + g.status };
  }
  return null;
}

/** Punkt außerhalb des Dorfs, von dem Vögel kommen und wohin sie verschwinden. */
function fernerPunkt(z, x, y) {
  const f = baufeld(z), rand = 9 * KACHEL;
  const mx = (f.x0 + f.x1 + 1) * KACHEL / 2, my = (f.y0 + f.y1 + 1) * KACHEL / 2, halb = Math.max(f.breite, f.hoehe) * KACHEL / 2 + rand;
  let w = Math.random() * Math.PI * 2;
  if (x !== undefined) w = Math.atan2(y - my, x - mx) + Math.PI + zufallZeit(-1.2, 1.2);   // grob auf die andere Seite: Flug quer über das Dorf
  return { x: mx + Math.cos(w) * halb * 1.3, y: my + Math.sin(w) * halb * 1.3 };
}

function neuerVogel(z, farbe) {
  const start = fernerPunkt(z);
  const v = {
    farbe, x: start.x, y: start.y, h: FLUGHOEHE + 14, rechts: true,
    zustand: 'fliegt', ziel: 'fort', zx: start.x, zy: start.y, zh: 0, dach: null,
    bis: 0, takt: Math.random() * 10, schau: 0, schlaeft: false, bild: B.vogelFlug2, obj: null
  };
  v.obj = { y: 0, zeichne(c) { male(c, v.bild, v.farbe, v.rechts, v.x, v.y); } };
  return v;
}

/** Der Vogel sucht sich das nächste Ziel und fliegt los. */
function vogelStartet(z, L, v, wach) {
  const w = Math.random();
  v.dach = null; v.zustand = 'fliegt'; v.schlaeft = false;
  const dach = (w < 0.5 || !wach) ? dachPlatz(z, L) : null;
  if (dach) {
    v.ziel = 'dach'; v.dach = dach;
    v.zx = dach.links + dach.spalte; v.zy = dach.fuss; v.zh = dach.fuss - (dach.oben + dach.linie[dach.spalte]);
    return;
  }
  const boden = wach && w < 0.78 ? irgendeinPlatz(z, L, false) : null;
  if (boden && !einwohnerNahe(z, boden.x, boden.y, 30)) { v.ziel = 'boden'; v.zx = boden.x; v.zy = boden.y; v.zh = 0; return; }
  const fern = fernerPunkt(z, v.x, v.y);
  v.ziel = 'fort'; v.zx = fern.x; v.zy = fern.y; v.zh = FLUGHOEHE + 14;
}

function vogel(z, L, v, dt, wach) {
  v.takt += dt;
  if (v.zustand === 'fort') {
    /* außer Sicht: kommt nach einer Pause wieder (nachts nicht) */
    if (wach && L.uhr > v.bis) vogelStartet(z, L, v, wach);
    return;
  }
  if (v.zustand === 'fliegt') {
    const dx = v.zx - v.x, dy = v.zy - v.y, weit = Math.hypot(dx, dy);
    const s = Math.min(weit, TEMPO.vogel * dt);
    if (weit > 0.01) { v.x += dx / weit * s; v.y += dy / weit * s; }
    if (Math.abs(dx) > 1) v.rechts = dx > 0;
    /* Höhe: unterwegs Reisehöhe, auf den letzten 70 Pixeln sinkt er zum Ziel */
    const nah = Math.min(1, weit / 70);
    const soll = v.ziel === 'fort' ? FLUGHOEHE + 14 : v.zh + (Math.max(FLUGHOEHE, v.zh + 12) - v.zh) * nah * nah * (3 - 2 * nah);
    v.h += Math.max(-26 * dt, Math.min(34 * dt, soll - v.h));
    if (weit - s < 0.8 && Math.abs(v.h - v.zh) < 3) {
      v.x = v.zx; v.y = v.zy; v.h = v.zh;
      if (v.ziel === 'fort') { v.zustand = 'fort'; v.bis = L.uhr + zufallZeit(8, 30); }
      else { v.zustand = v.ziel; v.schlaeft = !wach; v.bis = L.uhr + (v.ziel === 'dach' ? zufallZeit(10, 40) : zufallZeit(6, 16)); v.schau = zufallZeit(1, 3); }
    }
    /* Flügelschlag: schlagen, schlagen, kurz gleiten – beim Starten und Landen schneller */
    const eilig = weit < 40 || Math.abs(v.h - soll) > 6;
    const p = (v.takt * (eilig ? 1.6 : 1)) % 1.3;
    const schlag = Math.floor(p * 9) % 4;
    v.bild = !eilig && p > 0.9 ? B.vogelFlug2 : schlag === 0 ? B.vogelFlug1 : schlag === 2 ? B.vogelFlug3 : B.vogelFlug2;
    return;
  }
  /* sitzt auf dem Dach oder am Boden */
  if (v.schlaeft) {
    if (wach && L.uhr > v.bis) { v.schlaeft = false; v.bis = L.uhr + zufallZeit(2, 12); }
    v.bild = B.vogelSchlaeft;
    return;
  }
  if (!wach && v.zustand === 'dach') { v.schlaeft = true; v.bild = B.vogelSchlaeft; return; }
  v.schau -= dt;
  if (v.zustand === 'boden') {
    const p = (v.takt * 0.8) % 1;
    v.bild = p < 0.15 || (p > 0.3 && p < 0.45) ? B.vogelPickt : B.vogelSitzt;
    if (v.schau <= 0) {
      v.schau = 0.25;
      if (einwohnerNahe(z, v.x, v.y, 15) || !frei(z, v.x, v.y)) { vogelStartet(z, L, v, wach); return; }    // flattert auf, wenn jemand kommt
      if (Math.random() < 0.12) {                                                                           // hüpft ein Stück
        const nx = v.x + zufallZeit(-5, 5), ny = v.y + zufallZeit(-3, 3);
        if (frei(z, nx, ny)) { v.rechts = nx > v.x; v.x = nx; v.y = ny; }
      }
    }
  } else {
    v.bild = B.vogelSitzt;
    if (v.schau <= 0) {
      v.schau = zufallZeit(1.5, 4);
      const d = v.dach;
      if (Math.random() < 0.5) v.rechts = !v.rechts;                         // schaut sich um
      else if (d) {                                                          // hüpft auf dem First ein Stück weiter
        const neu = d.spalte + (v.rechts ? 3 : -3);
        if (eben(d.linie, neu)) { d.spalte = neu; v.x = d.links + neu; v.h = d.fuss - (d.oben + d.linie[neu]); }
      }
    }
  }
  if (L.uhr > v.bis || (!wach && v.zustand === 'boden')) vogelStartet(z, L, v, wach);
}

/* ------------------------------------------------------------------ 6 Schmetterlinge und Blätter */

function neuerFalter(ort, farbe) {
  return { farbe, x: ort.x, y: ort.y, h: 5, ax: ort.x, ay: ort.y, zx: ort.x, zy: ort.y, zh: 8, sitzt: 0, wechsel: zufallZeit(15, 40), takt: Math.random() * 10, bild: B.falterOffen };
}

function falterOrt(z, L) {
  const o = holeOrte(z, L);
  if (o.blumen.length && Math.random() < 0.8) return o.blumen[Math.floor(Math.random() * o.blumen.length)];
  return irgendeinPlatz(z, L, true);
}

function falter(z, L, f, dt, wach) {
  f.takt += dt;
  if (!wach) { f.h = Math.max(1, f.h - 6 * dt); f.bild = B.falterZu; return; }     // sitzt mit geschlossenen Flügeln im Gras
  if (f.sitzt > 0) {
    f.sitzt -= dt;
    f.bild = Math.floor(f.takt * 1.5) % 2 ? B.falterOffen : B.falterZu;            // öffnet und schließt langsam die Flügel
    return;
  }
  f.wechsel -= dt;
  const dx = f.zx - f.x, dy = f.zy - f.y, weit = Math.hypot(dx, dy);
  if (weit < 1.5) {
    if (f.wechsel <= 0) { const neu = falterOrt(z, L); if (neu) { f.ax = neu.x; f.ay = neu.y; } f.wechsel = zufallZeit(15, 40); }
    if (Math.random() < 0.25 && f.zh <= 4) { f.sitzt = zufallZeit(2, 5); return; }
    /* nächstes kleines Ziel um die Blume herum; ab und zu ganz herunter zum Sitzen */
    f.zx = f.ax + zufallZeit(-16, 16); f.zy = f.ay + zufallZeit(-10, 10);
    f.zh = Math.random() < 0.3 ? 3 : zufallZeit(6, 15);
  } else {
    const s = Math.min(weit, TEMPO.falter * dt);
    f.x += dx / weit * s; f.y += dy / weit * s;
    f.h += Math.max(-5 * dt, Math.min(5 * dt, f.zh - f.h));
  }
  const schlag = Math.floor(f.takt * 7) % 4;
  f.bild = schlag === 0 ? B.falterOffen : schlag === 2 ? B.falterZu : B.falterHalb;
}

/** Neues Blatt: landet auf einem freien Fleck im sichtbaren Ausschnitt. */
function neuesBlatt(z, L, sicht) {
  const rand = KARTE * KACHEL;
  const s = sicht || { x0: 0, y0: 0, x1: rand, y1: rand };
  const x = Math.max(8, Math.min(rand - 8, zufallZeit(s.x0, s.x1))), y = Math.max(8, Math.min(rand - 8, zufallZeit(s.y0 + 20, s.y1 + 20)));
  const kx = kachelVon(x), ky = kachelVon(y);
  if (istHoch(gebaeudeAuf(z, kx, ky)) || istHoch(gebaeudeAuf(z, kx, ky + 1)) || istHoch(gebaeudeAuf(z, kx, ky + 2))) return null;
  const b = { farbe: Math.floor(Math.random() * FARBEN.blatt.length), x, y, h: zufallZeit(45, 80), liegt: 0, takt: Math.random() * 10, bild: B.blatt1, obj: null };
  b.obj = { y: y - 2, zeichne(c) { male(c, B.blattLiegt, b.farbe, true, b.x, b.y); } };
  return b;
}

/* ------------------------------------------------------------------ 7 Vertrag */

const merker = new WeakMap();   // Zustand z → Leben dieses Dorfs

function hole(z) {
  let L = merker.get(z);
  if (!L) {
    L = { rev: z.rev, uhr: 0, orte: null, tiere: [], voegel: [], falter: [], blaetter: [], pruefen: 0, naechsterVogel: 2, naechstesBlatt: 1, liste: [] };
    merker.set(z, L);
  }
  if (L.rev !== z.rev) { L.rev = z.rev; L.orte = null; nachUmbau(z, L); }
  return L;
}

/* Es wurde gebaut oder abgerissen: Tiere von bebauten Kacheln wegsetzen, Vögel von verschwundenen Dächern aufscheuchen. */
function nachUmbau(z, L) {
  for (const a of L.tiere) {
    if (!frei(z, a.x, a.y)) {
      const ort = naechsterPlatz(z, L, a.x, a.y);
      if (ort) { a.x = ort.x; a.y = ort.y; }
      a.pfad = null; a.folgt = null;
      if (a.zustand !== 'schlaeft') { a.zustand = 'steht'; a.bis = L.uhr + 1; }
    }
    if (!frei(z, a.heimX, a.heimY)) { const ort = naechsterPlatz(z, L, a.heimX, a.heimY); if (ort) { a.heimX = ort.x; a.heimY = ort.y; } }
    a.pfad = null;
    if (a.zustand === 'geht' || a.zustand === 'heim') { a.zustand = 'steht'; a.bis = L.uhr + 0.5; }
  }
  for (const v of L.voegel) {
    const d = v.dach;
    if (d && (!z.gebaeude.includes(d.geb) || d.merk !== d.geb.x + '|' + d.geb.y + '|' + d.geb.stufe + '|' + d.geb.status)) {
      v.dach = null;
      const fern = fernerPunkt(z, v.x, v.y);
      v.zustand = 'fliegt'; v.ziel = 'fort'; v.zx = fern.x; v.zy = fern.y; v.zh = FLUGHOEHE + 14; v.schlaeft = false;
    }
  }
  for (const f of L.falter) { const ort = falterOrt(z, L); if (ort && Math.random() < 0.5) { f.ax = ort.x; f.ay = ort.y; } }
}

/* Hält die Mengen: etwa einmal je Sekunde nachsehen, ob Tiere fehlen oder zu viele da sind. */
function bestand(z, L, zi, wach) {
  const o = holeOrte(z, L);
  const zaehle = art => L.tiere.reduce((n, a) => n + (a.art === art ? 1 : 0), 0);
  const haeuser = z.gebaeude.reduce((n, g) => n + (g.typ === 'haus' && g.status !== 'bau' ? 1 : 0), 0);
  if (o.frei.length) {
    const sollHuehner = Math.max(MENGE.huehnerMin, Math.min(MENGE.huehnerMax, haeuser + 1));
    if (zaehle('huhn') < sollHuehner) {
      const ort = o.amHaus.length ? o.amHaus[Math.floor(Math.random() * o.amHaus.length)] : irgendeinPlatz(z, L, true);
      if (ort) L.tiere.push(neuesTier('huhn', { x: ort.x + zufallZeit(-8, 8), y: ort.y + zufallZeit(-4, 6) }, Math.floor(Math.random() * FARBEN.huhn.length)));
    }
    if (zaehle('katze') < (haeuser >= MENGE.zweiteKatzeAb ? 2 : 1)) { const ort = o.amHaus.length ? o.amHaus[Math.floor(Math.random() * o.amHaus.length)] : irgendeinPlatz(z, L, true); if (ort) L.tiere.push(neuesTier('katze', ort, 0)); }
    if (zaehle('hund') < (haeuser >= MENGE.zweiterHundAb ? 2 : 1)) { const ort = irgendeinPlatz(z, L, false); if (ort) L.tiere.push(neuesTier('hund', ort, 0)); }
    for (const a of L.tiere) if (!frei(z, a.x, a.y)) { const ort = naechsterPlatz(z, L, a.x, a.y); if (ort) { a.x = ort.x; a.y = ort.y; a.pfad = null; } }
  }
  /* Vögel kommen einzeln und mit Abstand angeflogen */
  if (wach && L.voegel.length < MENGE.voegel && L.uhr > L.naechsterVogel) {
    const v = neuerVogel(z, L.voegel.length % FARBEN.vogel.length);
    vogelStartet(z, L, v, wach);
    L.voegel.push(v);
    L.naechsterVogel = L.uhr + zufallZeit(4, 12);
  }
  /* Schmetterlinge nur im Frühling und Sommer */
  const sollFalter = zi.jahreszeit <= 1 ? MENGE.falter : 0;
  if (L.falter.length > sollFalter) L.falter.length = sollFalter;
  else if (L.falter.length < sollFalter && wach) { const ort = falterOrt(z, L); if (ort) L.falter.push(neuerFalter(ort, L.falter.length % FARBEN.falter.length)); }
}

const VORLAUF = 60;   // Sekunden, die das Leben beim ersten Bild schon hinter sich hat

/** Bewegt alles Lebendige. dt = Sekunden seit dem letzten Bild (0 = Pause), sicht = sichtbarer Ausschnitt in Weltpixeln. */
export function aktualisiereLeben(z, dt, sicht) {
  if (!z || !z.gebaeude || !z.zeit) return;
  if (!merker.has(z)) {
    /* Neues oder geladenes Spiel: Das Dorf soll sofort belebt sein (Hühner verteilt, Vögel auf den Dächern),
       statt dass alles erst nach und nach auftaucht. Darum läuft das Leben einmal unsichtbar vor. */
    for (let i = 0; i < VORLAUF * 10; i++) schritt(z, 0.1, sicht);
  }
  if (dt > 0) schritt(z, Math.min(dt, 0.25), sicht);
}

function schritt(z, dt, sicht) {
  const L = hole(z);
  L.uhr += dt;
  const zi = zeitInfo(z);
  const wach = zi.tageszeit >= WACH_AB && zi.tageszeit < WACH_BIS;
  if (L.uhr >= L.pruefen) { L.pruefen = L.uhr + 1; bestand(z, L, zi, wach); }

  for (const a of L.tiere) VERHALTEN[a.art](z, L, a, dt, wach);
  for (const v of L.voegel) vogel(z, L, v, dt, wach);
  for (const f of L.falter) falter(z, L, f, dt, wach);

  /* Blätter: fallen schaukelnd, bleiben kurz liegen, verschwinden */
  if (zi.jahreszeit === 2 && wach && L.blaetter.length < MENGE.blaetter && L.uhr > L.naechstesBlatt) {
    const b = neuesBlatt(z, L, sicht);
    if (b) L.blaetter.push(b);
    L.naechstesBlatt = L.uhr + zufallZeit(1.5, 5);
  }
  for (let i = L.blaetter.length - 1; i >= 0; i--) {
    const b = L.blaetter[i];
    b.takt += dt;
    if (b.h > 0) { b.h = Math.max(0, b.h - TEMPO.blattFall * dt); b.bild = Math.floor(b.takt * 2.2) % 2 ? B.blatt1 : B.blatt2; if (b.h === 0) b.liegt = zufallZeit(4, 9); }
    else { b.liegt -= dt; if (b.liegt <= 0) L.blaetter.splice(i, 1); }
  }
}

function inSicht(sicht, x, y, rand) {
  return !sicht || (x > sicht.x0 - rand && x < sicht.x1 + rand && y > sicht.y0 - rand && y < sicht.y1 + rand);
}

/** Tiere am Boden für die Tiefen-Sortierung: Liste { y, zeichne(c, t) }. */
export function lebenObjekte(z, sicht) {
  const L = z && merker.get(z);
  if (!L) return [];
  const liste = L.liste;
  liste.length = 0;
  for (const a of L.tiere) {
    if (!a.bild || !inSicht(sicht, a.x, a.y, 24)) continue;
    a.obj.y = a.y;
    liste.push(a.obj);
  }
  for (const v of L.voegel) {
    if (v.zustand !== 'boden' || !inSicht(sicht, v.x, v.y, 16)) continue;
    v.obj.y = v.y;
    liste.push(v.obj);
  }
  for (const b of L.blaetter) if (b.h === 0 && inSicht(sicht, b.x, b.y, 8)) liste.push(b.obj);
  return liste;
}

/** Alles in der Luft: Vögel (mit Schatten am Boden), Schmetterlinge, fallende Blätter. Wird über den Gebäuden gezeichnet. */
export function zeichneLuft(c, z, sicht, t) {
  const L = z && merker.get(z);
  if (!L) return;
  /* erst die Schatten der fliegenden Vögel */
  c.fillStyle = 'rgba(40,24,48,0.22)';
  for (const v of L.voegel) {
    if (v.zustand !== 'fliegt' || v.h < 6) continue;
    if (v.ziel === 'dach' && Math.hypot(v.zx - v.x, v.zy - v.y) < 34) continue;      // über dem Dach fiele er aufs Dach, nicht auf den Boden
    const sx = Math.round(v.x + v.h * SCHATTEN_X), sy = Math.round(v.y + v.h * SCHATTEN_Y);
    if (!inSicht(sicht, sx, sy, 8)) continue;
    c.fillRect(sx - 2, sy - 1, 5, 1); c.fillRect(sx - 1, sy, 3, 1);
  }
  for (const f of L.falter) {
    if (f.h < 2 || !inSicht(sicht, f.x, f.y, 8)) continue;
    c.fillRect(Math.round(f.x + f.h * SCHATTEN_X), Math.round(f.y + f.h * SCHATTEN_Y), 2, 1);
  }
  for (const v of L.voegel) {
    if (v.zustand === 'boden' || v.zustand === 'fort' || !inSicht(sicht, v.x, v.y - v.h, 12)) continue;
    const wippt = v.zustand === 'fliegt' ? Math.sin(v.takt * 2.1) * 1.5 : 0;
    male(c, v.bild, v.farbe, v.rechts, v.x, v.y - v.h - wippt + (v.zustand === 'dach' ? 1 : 0));
  }
  for (const f of L.falter) {
    if (!inSicht(sicht, f.x, f.y - f.h, 8)) continue;
    male(c, f.bild, f.farbe, true, f.x + Math.sin(f.takt * 3.1) * 1.5, f.y - f.h + Math.sin(f.takt * 5.3));
  }
  for (const b of L.blaetter) {
    if (b.h === 0) continue;
    const x = b.x - b.h * 0.3 + Math.sin(b.takt * 1.7) * 4;                           // der Wind (nach rechts) trägt es von links herein, es schaukelt
    if (inSicht(sicht, x, b.y - b.h, 8)) male(c, b.bild, b.farbe, Math.sin(b.takt * 1.7) > 0, x, b.y - b.h);
  }
}

/* ------------------------------------------------------------------ für Tests und die Prüfseite */

/** Wie viele Tiere gerade leben: { huehner, katze, hund, voegel, falter, blaetter, gesamt }. */
export function lebenZahlen(z) {
  const L = z && merker.get(z);
  if (!L) return { huehner: 0, katze: 0, hund: 0, voegel: 0, falter: 0, blaetter: 0, gesamt: 0 };
  const n = art => L.tiere.filter(a => a.art === art).length;
  const zahlen = { huehner: n('huhn'), katze: n('katze'), hund: n('hund'), voegel: L.voegel.length, falter: L.falter.length, blaetter: L.blaetter.length };
  zahlen.gesamt = zahlen.huehner + zahlen.katze + zahlen.hund + zahlen.voegel + zahlen.falter + zahlen.blaetter;
  return zahlen;
}

/** Der innere Stand (nur lesen): { tiere, voegel, falter, blaetter }. */
export function lebenStand(z) { return (z && merker.get(z)) || null; }

/** Alle Tierbilder einzeln für die Prüfseite: [{ gruppe, name, breite, inSzene, zeichne(c, x, y, t) }]. */
export function pruefBilder() {
  const liste = [];
  for (const name in B) {
    const b = B[name], farben = FARBEN[b.gruppe] || [null];
    farben.forEach((_, farbe) => {
      for (const rechts of [true, false]) {
        if (!rechts && farbe > 0) continue;
        liste.push({
          gruppe: b.gruppe, name: name + (farben.length > 1 ? ' ' + farbe : '') + (rechts ? '' : ' ←'), breite: b.breite,
          inSzene: rechts && farbe === 0 && /Steht1?$|Sitzt1?$|Liegt1$|Pickt|Flug1|Offen|blatt1/.test(name),
          zeichne(c, x, y) { male(c, b, farbe, rechts, x, y); }
        });
      }
    });
  }
  return liste;
}
