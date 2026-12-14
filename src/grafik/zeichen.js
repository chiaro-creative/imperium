/* Hinweiszeichen: kleine Sprechblasen über Gebäuden, wenn der Spieler dort etwas tun kann oder sollte.

   Je Gebäude höchstens EIN Zeichen. Rangfolge (oben gewinnt):
     Baustelle, Umzug, Deko, Mauer, Tor, Turm, Graben   → nie ein Zeichen
     im Ausbau                                         → 'ausbau'   (Hammer)
     Feld:    reif und erntbar                         → 'ernten'   (goldene Blase mit der Frucht: Garbe, Traube, Oliven)
              kann gesät werden                        → 'saeen'    (Keimling)
              pausiert / keine Arbeiter / Lager voll   → wie bei Betrieben
     Betrieb: pausiert                                 → 'pausiert' (zwei Balken)
              keine Straße zum Lager                   → 'weg'      (Pflaster mit rotem !)
              keine Arbeiter                           → 'arbeiter' (graue Figur mit rotem !)
              Lager voll                               → 'lager'    (volle Kiste mit rotem !)
              Ware fehlt                               → 'ware'     (leere Kiste mit rotem !)
     Auftragstafel mit erfüllbarem Auftrag             → 'auftrag'  (Schriftrolle)
   Läuft ein Betrieb oder ruht er nur über Nacht, bleibt er ohne Zeichen.

   Nur die Zeichen, bei denen man gleich etwas tun kann (ernten, säen, Auftrag abgeben), wippen langsam.
   Die übrigen stehen still, damit das Dorf ruhig bleibt, auch wenn mehrere Betriebe gleichzeitig stocken.
   Damit nichts flackert, erscheinen die drei Problem-Zeichen erst, wenn der Zustand 4 Sekunden Spielzeit anhält.
   In den Baumodi sind die Zeichen ausgeblendet (sie würden den Bauplatz verdecken).
   Die Blasen sind auf dem Bildschirm etwa gleich groß (rund 20–28 Punkte breit): Ist herausgezoomt,
   werden sie doppelt oder dreifach gezeichnet, sonst wären sie auf dem Handy nicht zu lesen.
   In der Übersicht (weit herausgezoomt, weniger als 0,9 Punkte je Weltpixel) würden die Blasen sonst Dächer und Felder
   zudecken: Dort zeigen sich nur Zeichen, bei denen man etwas tun kann (ernten, säen, Auftrag, Ausbau, pausiert),
   die Problem-Zeichen (arbeiter, ware, lager) erst beim Hineinzoomen, und die Blasen werden höchstens verdoppelt. */

import { KACHEL } from '../kern/konstanten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { bus } from '../kern/bus.js';
import { feldZustand, betriebZustand } from '../dorf/produktion.js';
import { auftraege } from '../dorf/auftraege.js';
import { kamera } from '../ui/kamera.js';
import { ui } from '../ui/uizustand.js';
import { PAL } from './palette.js';
import { leinwand } from './pixel.js';
import { holeSpriteFuer } from './sprites/register.js';

/* Woher die Zustände kommen. Prüfseiten dürfen die Funktionen austauschen, um künstliche Zustände zu zeigen. */
export const zeichenQuelle = { feldZustand, betriebZustand, auftraege };

const PRUEF_ABSTAND = 5;    // Takte zwischen zwei Prüfungen eines Gebäudes (½ Sekunde)
const VERZUG = 40;          // Takte, die ein Problem anhalten muss, bevor sein Zeichen erscheint
const PROBLEME = new Set(['arbeiter', 'ware', 'lager']);
const WIPPT = new Set(['ernten', 'saeen', 'auftrag']);   // nur wo der Spieler gleich etwas tun kann; der Rest steht still

/* ---------- Welches Zeichen? (reine Regel, ohne Browser prüfbar) ---------- */

/** Wählt das Zeichen für ein Gebäude oder null. feld = feldZustand(…), betrieb = betriebZustand(…) (dürfen null sein),
    auftragBereit = es gibt einen erfüllbaren Auftrag. */
export function waehleZeichen(geb, def, feld, betrieb, auftragBereit = false) {
  if (!def || !geb) return null;
  if (geb.status === 'bau' || geb.status === 'umzug') return null;
  if (stumm(def)) return null;
  if (geb.status === 'ausbau') return 'ausbau';

  if (def.feld) {
    if (feld?.kannErnten) return 'ernten';
    if (feld?.kannSaeen) return 'saeen';
    if (geb.an === false) return 'pausiert';
    return zeichenZuGrund(feld?.grund, false);
  }
  if (def.rezepte || def.arbeitsplaetze) {
    if (geb.an === false) return 'pausiert';
    return zeichenZuGrund(betrieb?.grund, true);
  }
  if (geb.typ === 'auftragstafel' && auftragBereit) return 'auftrag';
  return null;
}

/* Deko und alles zur Verteidigung (Mauer, Tor, Turm, Graben) bekommt nie ein Zeichen. */
function stumm(def) {
  return !!(def.deko || def.mauer || def.tor) || def.gruppe === 'deko' || def.gruppe === 'verteidigung';
}

function zeichenZuGrund(grund, mitWare) {
  switch (grund) {
    case 'pausiert': return 'pausiert';
    case 'ohne-strasse': return 'weg';
    case 'keine-arbeiter': return 'arbeiter';
    case 'lager-voll': return 'lager';
    case 'fehlt-ware': return mitWare ? 'ware' : null;
    default: return null;   // läuft, Nacht, falsche Jahreszeit, noch nicht reif …
  }
}

/* ---------- Bilder ---------- */

/* Die Blase: 14 breit, 16 hoch, die Spitze zeigt unten in der Mitte auf das Gebäude. '#' = Fläche, '+' = Schattenseite. */
const BLASE = [
  '..kkkkkkkkkk..',
  '.k##########k.',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k+###########k',
  'k++##########k',
  '.k++++++++++k.',
  '..kkkk+#kkkk..',
  '.....k+#k.....',
  '......kk......'
];
const BLASE_B = 14, BLASE_H = 16;

/* Farben der Blase je Zeichen: [Fläche, Schattenseite]. Ernten ist golden, alles andere pergamenthell. */
const BLASEN_FARBE = { ernten: ['w', 'y'], 'ernten-weizen': ['w', 'y'], 'ernten-trauben': ['w', 'y'], 'ernten-oliven': ['w', 'y'] };
const BLASEN_FARBE_NORMAL = ['W', 'p'];

/* Die Bildchen in der Blase: 10×10, ohne eigenen Umriss. Mehrere Karten = Bilder einer kleinen Bewegung. */
export const ZEICHEN_KARTEN = {
  ernten: [[ // Sichel (wenn es für die Frucht kein eigenes Bild gibt)
    '..kkkkk...',
    '.kiiiiikk.',
    'kiIkkkIiik',
    'kkk...kIik',
    '.......kIk',
    '......kIik',
    '.....kIik.',
    '...kkbkk..',
    '..kbbk....',
    '..kkk.....'
  ]],
  'ernten-weizen': [[ // Garbe
    '.k.k..k.k.',
    'kYkykkykYk',
    'kYyYyyYyYk',
    '.kYyYyYYk.',
    '..kYyyYk..',
    '..kmmmMk..',
    '..kYyyYk..',
    '.kYyYyYYk.',
    'kYyYyyYyYk',
    'kkkkkkkkkk'
  ]],
  'ernten-trauben': [[ // Traube
    '....kBkgk.',
    '..kkkBgGgk',
    '.kv3kkvkk.',
    'kv3vv3vvk.',
    'kvVvvVvVk.',
    '.kv3vv3k..',
    '.kVvvVvk..',
    '..kv3vk...',
    '..kVvVk...',
    '...kkk....'
  ]],
  'ernten-oliven': [[ // zwei Oliven am Zweig
    '.....kkLLk',
    '.kkkkBLLOk',
    'kBBkBBkkk.',
    '.kBkkBk...',
    '.kOk.kBk..',
    'kLLLkkvkk.',
    'kLwLkv3vvk',
    'kOLLkvvvvk',
    '.kOOkVVvk.',
    '..kk..kk..'
  ]],
  saeen: [[ // Keimling
    '..........',
    '.GG....gg.',
    'GggG..gggg',
    'GgggGgggg.',
    '.GgggGgg..',
    '..GGgGG...',
    '....gG....',
    '....gG....',
    '.DddgGddd.',
    '..DDddddD.'
  ]],
  arbeiter: [[ // graue Figur, rotes Ausrufezeichen
    '..zzz.....',
    '.zzzzz.mm.',
    '.zzzzz.mm.',
    '.zzzzz.mm.',
    '..zzz..mm.',
    '.......mm.',
    '.zzzzz....',
    'zzzzzzz.mm',
    'zzzzzzz.mm',
    'zzzzzzz...'
  ]],
  weg: [[ // eine gepflasterte Straße, die nach hinten schmaler wird, rotes Ausrufezeichen: Es fehlt die Straße zum Lager (erscheint sofort und auch in der Übersicht)
    '..zTz...mm',
    '..zPz...mm',
    '.zTTPz..mm',
    '.zPTTz..mm',
    '.zTPTz..mm',
    'zTTPTTz...',
    'zPTTTPz.mm',
    'zTTPTTz.mm',
    'zTPTTPz...',
    'zPTTPTz...'
  ]],
  ware: [[ // blasse, leere Kiste, rotes Ausrufezeichen
    '..........',
    'SSSSSSS.mm',
    'SqqqqqS.mm',
    'SSSSSSS.mm',
    'SsqsqsS.mm',
    'SqsqsqS.mm',
    'SsqsqsS...',
    'SSSSSSS.mm',
    '........mm',
    '..........'
  ]],
  lager: [[ // Kiste, auf der sich die Ware stapelt, rotes Ausrufezeichen
    '.kkk.kk...',
    'ktTtkook..',
    'ktttkrrk..',
    'kkkkkkk.mm',
    'keeeeek.mm',
    'kkkkkkk.mm',
    'kbBbBbk.mm',
    'kbbBbbk.mm',
    'kbBbBbk...',
    'kkkkkkk.mm'
  ]],
  pausiert: [[ // zwei Balken
    '..........',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '.zzz..zzz.',
    '..........'
  ]],
  ausbau: [[ // Hammer, klopft
    '..kkkkkk..',
    '.kIIiiiik.',
    '.kIIiiiik.',
    '..kkbbkk..',
    '....bb....',
    '....bb....',
    '....bb....',
    '....bb....',
    '....bb....',
    '..........'
  ], [
    '..........',
    '..kkkkkk..',
    '.kIIiiiik.',
    '.kIIiiiik.',
    '..kkbbkk..',
    '....bb....',
    '....bb....',
    '....bb....',
    '....bb....',
    '....bb....'
  ]],
  auftrag: [[ // Schriftrolle mit Siegel
    '.kkkkkkk..',
    'kpppppppk.',
    '.kpzzzpk..',
    '.kpppppk..',
    '.kpzzzpk..',
    '.kpppppk..',
    '.kpzzpmm..',
    '.kppppmmm.',
    'kppppppmk.',
    '.kkkkkkk..'
  ]]
};

export const ZEICHEN_NAMEN = Object.keys(ZEICHEN_KARTEN);

const blasen = new Map();   // name → [Leinwand, …]

function blasenBilder(name) {
  let liste = blasen.get(name);
  if (liste) return liste;
  const [flaeche, schatten] = BLASEN_FARBE[name] || BLASEN_FARBE_NORMAL;
  liste = (ZEICHEN_KARTEN[name] || [[]]).map(karte => {
    const { leinwand: l, c } = leinwand(BLASE_B, BLASE_H);
    for (let y = 0; y < BLASE.length; y++) {
      for (let x = 0; x < BLASE_B; x++) {
        const zch = BLASE[y][x];
        if (zch === '.') continue;
        c.fillStyle = PAL[zch === '#' ? flaeche : zch === '+' ? schatten : zch];
        c.fillRect(x, y, 1, 1);
      }
    }
    for (let y = 0; y < karte.length; y++) {
      for (let x = 0; x < karte[y].length; x++) {
        const zch = karte[y][x];
        if (zch === '.') continue;
        c.fillStyle = PAL[zch] || '#f0f';
        c.fillRect(2 + x, 2 + y, 1, 1);
      }
    }
    return l;
  });
  blasen.set(name, liste);
  return liste;
}

const ZIEL_BREITE = 20;   // so viele Bildschirm-Punkte soll eine Blase mindestens breit sein
const UEBERSICHT = 0.9;   // weniger Bildschirm-Punkte je Weltpixel: Übersicht

/** Ist so weit herausgezoomt, dass das ganze Dorf zu sehen ist? (Dann weniger und kleinere Blasen.) */
export function istUebersicht(zoom = kamera.zoom, dpr = kamera.dpr) {
  return (zoom || 1) / (dpr || 1) < UEBERSICHT;
}

/** Vergrößerung der Blasen (1, 2 oder 3), damit sie bei jedem Zoom lesbar bleiben; in der Übersicht höchstens 2.
    Ein Weltpixel ist zoom ÷ dpr Bildschirm-Punkte groß; die Blase ist 14 Weltpixel breit. */
export function blasenMassstab(zoom = kamera.zoom, dpr = kamera.dpr) {
  const punkteJeWeltpixel = (zoom || 1) / (dpr || 1);
  const hoechstens = istUebersicht(zoom, dpr) ? 2 : 3;
  return Math.max(1, Math.min(hoechstens, Math.ceil(ZIEL_BREITE / (BLASE_B * punkteJeWeltpixel) - 0.01)));
}

/** Wird dieses Zeichen bei diesem Zoom gezeigt? In der Übersicht nicht die Problem-Zeichen. */
export function zeichenSichtbar(name, zoom = kamera.zoom, dpr = kamera.dpr) {
  if (!name) return false;
  return !(PROBLEME.has(name) && istUebersicht(zoom, dpr));
}

/** Zeichnet eine Blase. x, y = Weltpixel, auf die die Spitze zeigt. t = Sekunden, nr = versetzt das Wippen.
    still = true: die Blase steht ruhig (für Zustände, bei denen der Spieler nicht sofort tippen muss). */
export function zeichneBlase(c, name, x, y, t, nr = 0, k = blasenMassstab(), still = false) {
  const bilder = blasenBilder(name);
  const bild = bilder[bilder.length > 1 ? Math.floor(t * 1.6) % bilder.length : 0];
  /* Langsames Wippen um etwa 1,5 Bildschirm-Punkte, in Schritten ganzer Gerätepixel (bleibt scharf und ruhig) */
  const zoom = kamera.zoom || 1;
  const wippen = still ? 0 : Math.round(Math.sin(t * 1.7 + nr * 2.4) * 1.5 * (kamera.dpr || 1)) / zoom;
  c.drawImage(bild, x - BLASE_B / 2 * k, y - BLASE_H * k - wippen, BLASE_B * k, BLASE_H * k);
}

/* ---------- Zustand je Gebäude (gemerkt, gehört nicht zum Spielstand) ---------- */

const merker = new WeakMap();   // z → { rev, eintraege: Map(id → Eintrag) }
let stand = 0;                  // zählt hoch, wenn etwas passiert ist, das sofort neu geprüft werden soll

for (const name of ['gesaet', 'geerntet', 'ernte-verloren', 'gebaeude-fertig', 'auftrag-neu', 'auftrag-erfuellt', 'jahreszeit-begonnen', 'geschlafen']) {
  bus.an(name, () => { stand++; });
}

function eintrag(z, geb) {
  let m = merker.get(z);
  if (!m) merker.set(z, m = { rev: z.rev, eintraege: new Map() });
  if (m.rev !== z.rev) {
    /* Es wurde gebaut oder abgerissen: Einträge verschwundener Gebäude wegwerfen */
    m.rev = z.rev;
    const da = new Set(z.gebaeude.map(g => g.id));
    for (const id of [...m.eintraege.keys()]) if (!da.has(id)) m.eintraege.delete(id);
  }
  let e = m.eintraege.get(geb.id);
  const takt = z.zeit.takt;
  if (!e) {
    e = { neu: true, kandidat: null, zeichen: null, bild: null, seit: takt, x: 0, y: 0 };
    m.eintraege.set(geb.id, e);
  } else if (e.rev === z.rev && e.stand === stand && e.status === geb.status && e.an === geb.an
    && e.arbeiter === (geb.arbeiter?.length || 0) && e.stufe === geb.stufe
    && takt >= e.geprueft && takt - e.geprueft < PRUEF_ABSTAND) {
    return e;
  }
  pruefe(z, geb, e, takt);
  return e;
}

function pruefe(z, geb, e, takt) {
  e.rev = z.rev; e.stand = stand; e.status = geb.status; e.an = geb.an;
  e.arbeiter = geb.arbeiter?.length || 0; e.stufe = geb.stufe;
  /* neue Einträge prüfen sich leicht versetzt, damit nicht alle Gebäude im selben Bild rechnen */
  e.geprueft = e.neu ? takt - (geb.id % PRUEF_ABSTAND) : takt;

  const def = GEBAEUDE[geb.typ];
  let kandidat = null;
  if (def && geb.status !== 'bau' && geb.status !== 'umzug' && !stumm(def)) {
    try {
      const feld = def.feld ? zeichenQuelle.feldZustand(z, geb) : null;
      const betrieb = !def.feld && (def.rezepte || def.arbeitsplaetze) ? zeichenQuelle.betriebZustand(z, geb) : null;
      const bereit = geb.typ === 'auftragstafel' && (zeichenQuelle.auftraege(z) || []).some(a => a.erfuellbar);
      kandidat = waehleZeichen(geb, def, feld, betrieb, bereit);
    } catch (fehler) {
      meldeEinmal(fehler);
    }
  }

  if (e.neu) {
    /* Was beim Laden schon so ist, darf sofort erscheinen */
    e.neu = false;
    e.kandidat = kandidat;
    e.seit = takt - VERZUG;
  } else if (kandidat !== e.kandidat) {
    e.kandidat = kandidat;
    e.seit = takt;
  }
  if (takt < e.seit) e.seit = takt;   // Zeit lief rückwärts (anderer Spielstand)
  e.zeichen = PROBLEME.has(kandidat) && takt - e.seit < VERZUG ? null : kandidat;

  if (e.zeichen) {
    /* Erntereife Felder zeigen ihre Frucht (Garbe, Traube, Oliven); gibt es dafür kein Bild, die Sichel */
    const frucht = e.zeichen === 'ernten' ? 'ernten-' + (def.feld?.ware || '') : '';
    e.bild = ZEICHEN_KARTEN[frucht] ? frucht : e.zeichen;
    e.x = geb.x * KACHEL + def.b * KACHEL / 2;
    if (def.flach) {
      e.y = geb.y * KACHEL + Math.round(def.t * KACHEL / 2) - 2;   // Felder: Blase steht mitten im Feld
    } else {
      const sprite = holeSpriteFuer(geb, z);
      e.y = geb.y * KACHEL - sprite.oy + obersteZeile(sprite.bild) + 5;   // sonst: Spitze knapp unter der Dachkante
    }
  }
}

let fehlerGemeldet = false;
function meldeEinmal(fehler) {
  if (fehlerGemeldet) return;
  fehlerGemeldet = true;
  console.error('Hinweiszeichen: Zustand nicht lesbar:', fehler);
}

/* Oberste Zeile eines Sprites, in der etwas gezeichnet ist. Wird einmal je Bild gemessen. */
const oben = new WeakMap();
function obersteZeile(bild) {
  let y = oben.get(bild);
  if (y !== undefined) return y;
  y = 0;
  try {
    const b = bild.width, h = bild.height;
    const daten = bild.getContext('2d').getImageData(0, 0, b, h).data;
    suche: for (y = 0; y < h; y++) for (let x = 0; x < b; x++) if (daten[(y * b + x) * 4 + 3] > 0) break suche;
    if (y >= h) y = 0;
  } catch { y = 0; }
  oben.set(bild, y);
  return y;
}

/** Name des Zeichens, das gerade über einem Gebäude steht, oder null (z. B. für die Gebäudekarte):
    'ausbau' | 'ernten' | 'saeen' | 'pausiert' | 'arbeiter' | 'lager' | 'ware' | 'auftrag' */
export function zeichenFuer(z, geb) { return eintrag(z, geb).zeichen; }

/** Hinweiszeichen über einem Gebäude. Wird nach allen Gebäuden und nach dem Licht gezeichnet (bleibt also nachts hell).
    Der Kontext steht auf Weltpixeln; das Gebäude steht bei geb.x*32, geb.y*32. t = Sekunden. */
export function zeichneZeichen(c, z, geb, t) {
  if (ui.modus !== 'normal') return;
  const e = eintrag(z, geb);
  if (zeichenSichtbar(e.zeichen)) zeichneBlase(c, e.bild, e.x, e.y, t, geb.id, blasenMassstab(), !WIPPT.has(e.zeichen));
}
