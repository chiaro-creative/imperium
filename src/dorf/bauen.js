/* Bauen, Versetzen, Abreißen, Wege, Ausbau. Vertrag: ARCHITEKTUR.md 5.1.

   Jede Aktion hat eine Prüfung „kann…“, die nichts verändert. Beide geben { ok: true, … } oder
   { ok: false, grund } zurück (Codes: ARCHITEKTUR.md Abschnitt 7) und werfen bei falschen Eingaben keinen Fehler.
   Alle Zahlen stehen in daten/gebaeude.js, daten/forum.js und daten/regeln.js.

   Zähler für Aufträge und Anzeige: z.statistik.bau = { gebaut: { typ: n }, abgerissen, versetzt, ausgebaut, wege } */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { FORUM, FORUM_MAX } from '../daten/forum.js';
import { REGELN } from '../daten/regeln.js';
import { bus } from '../kern/bus.js';
import { erzeugeGebaeude, geaendert, gebaeudeNachId } from '../kern/zustand.js';
import { imBaufeld, gebaeudeAuf, hatWeg } from '../kern/raster.js';
import { fehlt, nimm, gib } from './lager.js';
import { pruefeFestenPlatz, legeFesteStrasse, raeumeFesteStrasse, istFesteStrasse, festerPlatzAuf } from './hafen.js';

const nein = (grund, mehr) => ({ ok: false, grund, ...mehr });

/* ------------------------------------------------------------------ Helfer */

function zaehler(z) {
  let s = z.statistik.bau;
  if (!s) s = z.statistik.bau = { gebaut: {}, abgerissen: 0, versetzt: 0, ausgebaut: 0, wege: 0 };
  return s;
}

/** Prüft eine Grundfläche: alle Kacheln im Baufeld und ohne Gebäude. eigenes = Gebäude, das nicht zählt (beim Versetzen). */
function pruefeFlaeche(z, def, x, y, eigenes = null) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return 'ausserhalb';
  let belegt = false;
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) {
    if (!imBaufeld(z, x + dx, y + dy)) return 'ausserhalb';
    const fest = festerPlatzAuf(x + dx, y + dy);                 // Platz des Hafens im gerodeten Süden
    if (fest && GEBAEUDE[fest] !== def) return 'hafen-platz';
    const g = gebaeudeAuf(z, x + dx, y + dy);
    if (g && g !== eigenes) belegt = true;
  }
  return belegt ? 'belegt' : null;
}

/** Prüft Kosten. Gibt null zurück, wenn alles da ist, sonst die Absage mit dem, was fehlt. */
function pruefeKosten(z, kosten) {
  const f = fehlt(z, kosten || {});
  for (const ware in f) return nein('zu-teuer', { fehlt: f });
  return null;
}

/** Entfernt Wege unter einer Grundfläche. */
function raeumeWege(z, def, x, y) {
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) delete z.wege[(x + dx) + ',' + (y + dy)];
}

/** Nimmt alle Arbeiter aus einem Gebäude: sie werden wieder freie Einwohner (Dorf B verteilt sie neu). */
export function gibArbeiterFrei(z, g) {
  for (const e of z.einwohner) {
    if (e.arbeit !== g.id) continue;
    e.arbeit = null;
    if (e.rolle === 'arbeiter') e.rolle = 'frei';
    if (e.aktion === 'arbeitet') { e.aktion = 'steht'; e.sichtbar = true; }
  }
  g.arbeiter = [];
}

/** Wer in dem Haus wohnt, hat kein Heim mehr (Dorf B sucht ein neues). */
function gibBewohnerFrei(z, g) {
  for (const e of z.einwohner) {
    if (e.heim !== g.id) continue;
    e.heim = null;
    if (e.aktion === 'schlaeft') { e.aktion = 'steht'; e.sichtbar = true; }
  }
}

/** Rekruten einer Kaserne werden wieder freie Einwohner, ihre Kosten kommen zurück (Abriss). */
function loeseAusbildungAuf(z, g) {
  if (!Array.isArray(g.ausbildung)) return;
  for (const a of g.ausbildung) {
    const e = z.einwohner.find(e => e.id === a.einwohner);
    if (e && e.rolle === 'rekrut') e.rolle = 'frei';
    for (const ware in a.kosten || {}) gib(z, ware, a.kosten[ware]);
  }
  g.ausbildung = [];
}

/** Dauer des Versetzens in Takten. */
function umzugTakte(def) {
  if (def.gruppe === 'deko') return REGELN.umzugDekoTakte;
  if (def.mauer || def.gruppe === 'verteidigung') return REGELN.umzugMauerTakte;
  return REGELN.umzugTakte;
}

/** Was ein Abriss zurückgibt: Anteil der Baukosten samt bezahlter Ausbaustufen, je Ware aufgerundet. */
function rueckgabe(g, def) {
  const anteil = g.status === 'bau' ? REGELN.abbruchRueckgabe : REGELN.abrissRueckgabe;
  const summe = { ...def.kosten };
  const bezahlt = (g.stufe || 1) - 1 + (g.status === 'ausbau' ? 1 : 0);   // ein laufender Ausbau ist schon bezahlt
  for (let s = 0; s < bezahlt; s++) {
    const k = def.stufen?.[s]?.kosten || {};
    for (const ware in k) summe[ware] = (summe[ware] || 0) + k[ware];
  }
  const aus = {};
  for (const ware in summe) {
    const n = Math.ceil(summe[ware] * anteil);
    if (n > 0) aus[ware] = n;
  }
  return aus;
}

function forumGebaeude(z) { return z.gebaeude.find(g => g.typ === 'forum') || null; }

/* ------------------------------------------------------------------ Bauen */

/** Darf dieser Typ mit der linken oberen Ecke auf Kachel x, y gebaut werden? → { ok, kosten } */
export function kannBauen(z, typ, x, y) {
  const def = typeof typ === 'string' && Object.prototype.hasOwnProperty.call(GEBAEUDE, typ) ? GEBAEUDE[typ] : null;
  if (!def) return nein('unbekannt');
  if (def.nichtBaubar) return nein('nicht-moeglich');
  if (def.abForum > z.forum.stufe) return nein('forum-stufe', { abForum: def.abForum });
  if (def.einmalig && z.gebaeude.some(g => g.typ === typ)) return nein('einmalig');
  /* fester Platz (Hafen, dorf/hafen.js): nur dort, auch außerhalb des Baufelds */
  const platz = def.festerPlatz ? pruefeFestenPlatz(z, typ, x, y) : pruefeFlaeche(z, def, x, y);
  if (platz) return nein(platz);
  return pruefeKosten(z, def.kosten) || { ok: true, kosten: def.kosten };
}

/** Baut: nimmt die Kosten und legt das Gebäude als Baustelle an (Bauzeit 0 → sofort fertig). → { ok, gebaeude } */
export function baue(z, typ, x, y) {
  const p = kannBauen(z, typ, x, y);
  if (!p.ok) return p;
  const def = GEBAEUDE[typ];
  nimm(z, def.kosten);
  raeumeWege(z, def, x, y);
  const g = erzeugeGebaeude(z, typ, x, y, def.bauzeit > 0 ? 'bau' : 'aktiv');
  if (def.festerPlatz) legeFesteStrasse(z, typ);    // Hafen: Straße bis zum Feld entsteht mit ihm
  const s = zaehler(z);
  s.gebaut[typ] = (s.gebaut[typ] || 0) + 1;
  bus.melde('gebaeude-gebaut', { gebaeude: g });
  if (g.status === 'aktiv') bus.melde('gebaeude-fertig', { gebaeude: g, art: 'bau' });
  return { ok: true, gebaeude: g };
}

/* ------------------------------------------------------------------ Versetzen */

/** Darf das Gebäude auf Kachel x, y umziehen? Die eigene alte Fläche zählt als frei. → { ok, takte } (takte = Ausfallzeit)
    Auch Baustellen und Ausbauten ziehen um: Die Restzeit läuft am neuen Platz weiter (KONZEPT 15.2). */
export function kannVersetzen(z, id, x, y) {
  const g = gebaeudeNachId(z, id);
  if (!g) return nein('unbekannt');
  if (g.status !== 'aktiv' && g.status !== 'bau' && g.status !== 'ausbau') return nein('im-bau');
  const def = GEBAEUDE[g.typ];
  if (def.festerPlatz) return nein('fester-platz');            // Hafen: bleibt an seinem Platz
  const platz = pruefeFlaeche(z, def, x, y, g);
  if (platz) return nein(platz);
  if (g.x === x && g.y === y) return nein('nicht-moeglich');     // steht schon dort
  return { ok: true, takte: g.status === 'aktiv' ? umzugTakte(def) : 0 };
}

/** Versetzt: Das Gebäude steht sofort am neuen Ort, und nichts hört auf – laufender Durchgang, Arbeiter, Saat, Bau und
    Ausbau gehen weiter (KONZEPT 15.2). Betriebe, die vorher an der Straße hingen und durch den Umzug abgeschnitten wären
    (der versetzte selbst oder andere, deren Straße jetzt unter ihm liegt), bekommen ihre Straße von selbst zurück.
    Nur mit REGELN.umzugTakte > 0 fällt er für diese Zeit aus, und seine Arbeiter werden frei.
    → { ok, gebaeude, takte, strassen: { kacheln, betriebe, ohne } } (siehe schliesseWiederAn) */
export function versetze(z, id, x, y) {
  const p = kannVersetzen(z, id, x, y);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id), def = GEBAEUDE[g.typ];
  const vorher = angeschlosseneBetriebe(z);
  g.x = x; g.y = y;
  raeumeWege(z, def, x, y);
  if (p.takte > 0) {
    g.status = 'umzug';
    g.rest = p.takte;
    gibArbeiterFrei(z, g);
  }
  /* Wer draußen an diesem Gebäude zu tun hatte, geht gleich zum neuen Platz (wer drin ist, bleibt drin) */
  for (const e of z.einwohner) {
    if (e.drin == null && e.ziel && e.ziel.g === g.id) { e.pfad = null; e.traegt = null; e.aktion = 'steht'; e.bis = z.zeit.takt; }
  }
  geaendert(z);
  const strassen = schliesseWiederAn(z, vorher);
  zaehler(z).versetzt++;
  bus.melde('gebaeude-versetzt', { gebaeude: g, strassen });
  if (g.status === 'aktiv') bus.melde('gebaeude-fertig', { gebaeude: g, art: 'umzug' });
  return { ok: true, gebaeude: g, takte: p.takte, strassen };
}

/* ------------------------------------------------------------------ Abreißen */

/** Darf das Gebäude weg? Das Forum nie. → { ok, zurueck: { ware: n } } (was höchstens zurückkommt) */
export function kannAbreissen(z, id) {
  const g = gebaeudeNachId(z, id);
  if (!g) return nein('unbekannt');
  const def = GEBAEUDE[g.typ];
  if (g.typ === 'forum') return nein('forum');
  if (def.nichtAbreissbar) return nein('nicht-moeglich');
  return { ok: true, zurueck: rueckgabe(g, def) };
}

/** Reißt ab. → { ok, zurueck: { ware: n } } – was wirklich ins Lager passte. Arbeiter und Bewohner werden frei.
    Ein angefangener Durchgang eines Betriebs gibt seine Zutaten zurück. */
export function reisseAb(z, id) {
  const p = kannAbreissen(z, id);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id), def = GEBAEUDE[g.typ];
  gibArbeiterFrei(z, g);
  gibBewohnerFrei(z, g);
  loeseAusbildungAuf(z, g);
  const zutaten = g.prod && def.rezepte?.[g.prod.rezept]?.rein;
  for (const ware in zutaten || {}) gib(z, ware, zutaten[ware]);
  z.gebaeude.splice(z.gebaeude.indexOf(g), 1);
  if (def.festerPlatz) raeumeFesteStrasse(z, g.typ);
  geaendert(z);                                  // erst jetzt: fällt ein Lager weg, gilt für die Rückgabe schon der kleinere Platz
  const zurueck = {};
  for (const ware in p.zurueck) {
    const n = gib(z, ware, p.zurueck[ware]);
    if (n > 0) zurueck[ware] = n;
  }
  zaehler(z).abgerissen++;
  bus.melde('gebaeude-abgerissen', { gebaeude: g });
  return { ok: true, zurueck };
}

/* ------------------------------------------------------------------ Vieles auf einmal abreißen (KONZEPT 15.2) */

/* Auswahl ordnen: jedes Gebäude einmal, was nicht geht getrennt; Lagerhäuser zuletzt, damit die Rückgabe der anderen noch
   in den größeren Platz passt. Straßen: jede Kachel einmal, keine unter oder neben dem Feld. */
function ordneAbriss(z, auswahl) {
  const ids = [...new Set(auswahl?.ids || [])], wege = [...new Set((auswahl?.wege || []).map(([x, y]) => x + ',' + y))];
  const gehen = [], bleiben = [];
  for (const id of ids) {
    const p = kannAbreissen(z, id);
    if (p.ok) gehen.push(gebaeudeNachId(z, id)); else if (p.grund !== 'unbekannt') bleiben.push({ id, grund: p.grund });
  }
  gehen.sort((a, b) => !!GEBAEUDE[a.typ].lager - !!GEBAEUDE[b.typ].lager);
  return { gehen, bleiben, wege: wege.map(k => k.split(',').map(Number)).filter(([x, y]) => kannWegEntfernen(z, x, y).ok) };
}

/** Was geschähe, wenn man alles in der Auswahl { ids: [id], wege: [[x, y]] } auf einmal abreißt? Verändert nichts.
    → { ok, gebaeude: n, wege: n, zurueck: { ware: n }, verloren: { ware: n }, bleiben: [{ id, grund }] }
    zurueck passt ins Lager, verloren nicht mehr (volles Lager). ok = es ist etwas dabei, das weg kann. Gebäude, die es
    inzwischen nicht mehr gibt, zählen nicht; das Forum steht in bleiben. */
export function kannAlleAbreissen(z, auswahl) {
  const { gehen, bleiben, wege } = ordneAbriss(z, auswahl);
  /* Probe auf einer flachen Kopie: dieselbe Reihenfolge wie beim echten Abriss */
  const probe = { gebaeude: z.gebaeude.slice(), lager: { ...z.lager } };
  const zurueck = {}, verloren = {};
  const verbuche = waren => {
    for (const ware in waren) {
      const n = gib(probe, ware, waren[ware]);
      if (n > 0) zurueck[ware] = (zurueck[ware] || 0) + n;
      if (n < waren[ware]) verloren[ware] = (verloren[ware] || 0) + waren[ware] - n;
    }
  };
  for (const g of gehen) {
    const def = GEBAEUDE[g.typ];
    for (const a of Array.isArray(g.ausbildung) ? g.ausbildung : []) verbuche(a.kosten || {});
    if (g.prod && def.rezepte?.[g.prod.rezept]) verbuche(def.rezepte[g.prod.rezept].rein);
    probe.gebaeude.splice(probe.gebaeude.indexOf(g), 1);
    verbuche(rueckgabe(g, def));
  }
  return { ok: gehen.length + wege.length > 0, gebaeude: gehen.length, wege: wege.length, zurueck, verloren, bleiben };
}

/** Reißt alles in der Auswahl ab, was weg kann. → wie kannAlleAbreissen, mit dem, was wirklich ins Lager kam. */
export function reisseAlleAb(z, auswahl) {
  const p = kannAlleAbreissen(z, auswahl);
  if (!p.ok) return { ...p, grund: p.bleiben[0]?.grund || 'unbekannt' };
  const { gehen, wege } = ordneAbriss(z, auswahl);
  for (const g of gehen) reisseAb(z, g.id);
  for (const [x, y] of wege) entferneWeg(z, x, y);
  return p;
}

/* ------------------------------------------------------------------ Wege */

/** Darf auf Kachel x, y eine Straße? Nicht unter Gebäuden – auch nicht unter begehbaren (Tor, Marktplatz): dort ist keine nötig. */
export function kannWegLegen(z, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !imBaufeld(z, x, y)) return nein('ausserhalb');
  if (gebaeudeAuf(z, x, y)) return nein('belegt');
  if (hatWeg(z, x, y)) return nein('schon-weg');
  return pruefeKosten(z, REGELN.wegKosten) || { ok: true, kosten: REGELN.wegKosten };
}

export function legeWeg(z, x, y) {
  const p = kannWegLegen(z, x, y);
  if (!p.ok) return p;
  nimm(z, REGELN.wegKosten);
  z.wege[x + ',' + y] = 1;
  geaendert(z);
  zaehler(z).wege++;
  bus.melde('weg-geaendert', { x, y });
  return { ok: true };
}

/** Liegt auf Kachel x, y eine Straße, die man entfernen kann? */
export function kannWegEntfernen(z, x, y) {
  if (istFesteStrasse(z, x, y)) return nein('fester-weg');      // Straße des Hafens außerhalb des Felds
  return hatWeg(z, x, y) ? { ok: true } : nein('kein-weg');
}

/** Entfernt die Straße. Es kommt nichts zurück. */
export function entferneWeg(z, x, y) {
  const p = kannWegEntfernen(z, x, y);
  if (!p.ok) return p;
  delete z.wege[x + ',' + y];
  geaendert(z);
  bus.melde('weg-geaendert', { x, y });
  return { ok: true };
}

/* Weg-Anschluss je Gebäude merken, bis sich z.rev ändert (wird je Takt für jeden Betrieb gefragt). */
const anschlussMerker = new WeakMap();

/** Liegt an mindestens einer Seite der Grundfläche eine Straße? (Ecken zählen nicht.) */
export function hatWegAnschluss(z, g) {
  let m = anschlussMerker.get(z);
  if (!m || m.rev !== z.rev) { m = { rev: z.rev, nachId: new Map() }; anschlussMerker.set(z, m); }
  let hat = m.nachId.get(g.id);
  if (hat === undefined) {
    hat = false;
    const def = GEBAEUDE[g.typ];
    if (def) {
      for (let dx = 0; dx < def.b && !hat; dx++) hat = hatWeg(z, g.x + dx, g.y - 1) || hatWeg(z, g.x + dx, g.y + def.t);
      for (let dy = 0; dy < def.t && !hat; dy++) hat = hatWeg(z, g.x - 1, g.y + dy) || hatWeg(z, g.x + def.b, g.y + dy);
    }
    m.nachId.set(g.id, hat);
  }
  return hat;
}

/* ------------------------------------------------------------------ Straßenpflicht */

/** Braucht dieses Gebäude eine Straße zum Lager, um zu arbeiten? Alle Betriebe mit Rezept (Holzfäller, Mühle,
    Sägewerk …). Felder nicht – sie werden von Hand bestellt und geerntet –, Häuser und alles andere auch nicht. */
export function brauchtWeg(typ) {
  const def = GEBAEUDE[typ];
  return !!(REGELN.wegPflicht && def && Array.isArray(def.rezepte) && def.rezepte.length);
}

function jedeRandKachel(g, def, fn) {
  for (let dx = 0; dx < def.b; dx++) { fn(g.x + dx, g.y - 1); fn(g.x + dx, g.y + def.t); }
  for (let dy = 0; dy < def.t; dy++) { fn(g.x - 1, g.y + dy); fn(g.x + def.b, g.y + dy); }
}

/* Alle Straßenkacheln, die mit einem Lager oder dem Forum verbunden sind (gemerkt, bis sich z.rev ändert).
   Tore, der Marktplatz und Beete leiten weiter: Unter begehbaren Gebäuden liegt keine Straße, man läuft hindurch. */
const netzMerker = new WeakMap();
function lagerNetz(z) {
  let m = netzMerker.get(z);
  if (m && m.rev === z.rev) return m;
  const netz = new Set(), offen = [], durchgang = new Set();
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.begehbar) continue;
    for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) durchgang.add((g.x + dx) + ',' + (g.y + dy));
  }
  const nimmAuf = (x, y) => {
    const k = x + ',' + y;
    if (netz.has(k) || !(z.wege[k] || durchgang.has(k))) return;
    netz.add(k);
    offen.push(x, y);
  };
  for (const g of z.gebaeude) {
    if (g.typ !== 'lager' && g.typ !== 'forum') continue;
    jedeRandKachel(g, GEBAEUDE[g.typ], nimmAuf);
  }
  while (offen.length) {
    const y = offen.pop(), x = offen.pop();
    nimmAuf(x + 1, y); nimmAuf(x - 1, y); nimmAuf(x, y + 1); nimmAuf(x, y - 1);
  }
  m = { rev: z.rev, netz, nachId: new Map() };
  netzMerker.set(z, m);
  return m;
}

/** Führt von diesem Gebäude eine Straße bis zu einem Lager oder zum Forum? (Die Straße muss an einer Seite
    der Grundfläche anliegen; Ecken zählen nicht.) */
export function hatLagerAnschluss(z, g) {
  const m = lagerNetz(z);
  let hat = m.nachId.get(g.id);
  if (hat === undefined) {
    hat = false;
    const def = GEBAEUDE[g.typ];
    if (def) jedeRandKachel(g, def, (x, y) => { if (m.netz.has(x + ',' + y)) hat = true; });
    m.nachId.set(g.id, hat);
  }
  return hat;
}

/** Liegt auf dieser Kachel eine Straße (oder ein Durchgang), die mit einem Lager oder dem Forum verbunden ist? */
export function amLagerNetz(z, x, y) { return lagerNetz(z).netz.has(x + ',' + y); }

/** Die kürzeste Straße von einem Gebäude bis zu einem Lager oder zum Forum: die Kacheln, die dafür noch fehlen.
    → [[x, y], …] vom Gebäude aus, [] wenn schon verbunden, null wenn kein Weg frei ist. */
export function wegZumLager(z, g) {
  if (hatLagerAnschluss(z, g)) return [];
  const def = GEBAEUDE[g.typ];
  if (!def) return null;
  const NACHBARN = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const durchgang = (x, y) => { const n = gebaeudeAuf(z, x, y); return !!n && !!GEBAEUDE[n.typ].begehbar; };
  const frei = (x, y) => hatWeg(z, x, y) || durchgang(x, y) || kannWegLegen(z, x, y).ok;
  const anLager = (x, y) => NACHBARN.some(([dx, dy]) => { const n = gebaeudeAuf(z, x + dx, y + dy); return !!n && (n.typ === 'lager' || n.typ === 'forum'); });
  const von = new Map(), offen = [];
  const merke = (x, y, vorher) => { const k = x + ',' + y; if (!von.has(k) && frei(x, y)) { von.set(k, vorher); offen.push([x, y]); } };
  jedeRandKachel(g, def, (x, y) => merke(x, y, null));
  for (let i = 0; i < offen.length; i++) {
    const [x, y] = offen[i];
    if (amLagerNetz(z, x, y) || (!durchgang(x, y) && anLager(x, y))) {
      const aus = [];
      for (let k = x + ',' + y; k; k = von.get(k)) {
        const [wx, wy] = k.split(',').map(Number);
        if (!hatWeg(z, wx, wy) && !durchgang(wx, wy)) aus.unshift([wx, wy]);
      }
      return aus;
    }
    for (const [dx, dy] of NACHBARN) merke(x + dx, y + dy, x + ',' + y);
  }
  return null;
}

/** Legt diese kürzeste Straße (für alte Spielstände aus der Zeit vor der Straßenpflicht und für die Probespieler
    in den Tests – im Spiel zieht man die Straße selbst).
    → Zahl der neu gelegten Kacheln, 0 wenn schon verbunden, -1 wenn kein Weg frei ist. */
export function schliesseAn(z, g) {
  const kacheln = wegZumLager(z, g);
  if (!kacheln) return -1;
  let n = 0;
  for (const [x, y] of kacheln) if (legeWeg(z, x, y).ok) n++;
  return n;
}

/** Betriebe, die gerade an der Straße zum Lager hängen. → [id, …] – vor einem Umbau merken, danach schliesseWiederAn. */
export function angeschlosseneBetriebe(z) {
  return z.gebaeude.filter(g => brauchtWeg(g.typ) && hatLagerAnschluss(z, g)).map(g => g.id);
}

/** Stellt nach einem Umbau die Straßen der Betriebe wieder her, die vorher angeschlossen waren (ids) und es jetzt nicht mehr
    sind: jeweils die kürzeste Straße. Straßen kosten nichts; gezählt werden sie nicht (kein Auftrag „Lege Straßen“ erfüllt
    sich so von selbst). → { kacheln: n, betriebe: [ids], ohne: [ids, zu denen kein Weg frei war] } */
export function schliesseWiederAn(z, ids) {
  const aus = { kacheln: 0, betriebe: [], ohne: [] };
  for (const id of ids) {
    const g = gebaeudeNachId(z, id);
    if (!g || hatLagerAnschluss(z, g)) continue;
    const kacheln = wegZumLager(z, g);
    if (!kacheln) { aus.ohne.push(id); continue; }
    for (const [x, y] of kacheln) z.wege[x + ',' + y] = 1;
    geaendert(z);
    aus.kacheln += kacheln.length;
    aus.betriebe.push(id);
  }
  return aus;
}

/** Schließt alle fertigen Betriebe an, die noch keine Straße zum Lager haben. → { betriebe, kacheln, ohne }
    (ohne = Betriebe, zu denen kein Weg frei war). */
export function schliesseAlleAn(z) {
  const aus = { betriebe: 0, kacheln: 0, ohne: 0 };
  for (const g of z.gebaeude) {
    if (!brauchtWeg(g.typ) || hatLagerAnschluss(z, g)) continue;
    const n = schliesseAn(z, g);
    if (n < 0) aus.ohne++; else { aus.betriebe++; aus.kacheln += n; }
  }
  return aus;
}

/** Darf dieser Betrieb arbeiten, was die Straße angeht? Ohne Straßenpflicht immer. */
export function wegReicht(z, g) { return !brauchtWeg(g.typ) || hatLagerAnschluss(z, g); }

/* ------------------------------------------------------------------ Ausbau */

/** Kann das Gebäude auf die nächste Stufe? Für das Forum gilt kannForumAusbauen. → { ok, kosten, bauzeit, stufe } */
export function kannAusbauen(z, id) {
  const g = gebaeudeNachId(z, id);
  if (!g) return nein('unbekannt');
  if (g.typ === 'forum') return kannForumAusbauen(z);
  const def = GEBAEUDE[g.typ];
  if (g.status !== 'aktiv') return nein('im-bau');
  if (!def.stufen || !def.stufen.length) return nein('nicht-moeglich');
  const naechste = def.stufen[g.stufe - 1];
  if (!naechste) return nein('hoechste-stufe');
  if ((naechste.abForum || 1) > z.forum.stufe) return nein('forum-stufe', { abForum: naechste.abForum });
  return pruefeKosten(z, naechste.kosten) || { ok: true, kosten: naechste.kosten, bauzeit: naechste.bauzeit || 0, stufe: g.stufe + 1 };
}

/** Baut aus: nimmt die Kosten, das Gebäude ist für die Bauzeit 'ausbau' und danach eine Stufe höher. */
export function baueAus(z, id) {
  const p = kannAusbauen(z, id);
  if (!p.ok) return p;
  const g = gebaeudeNachId(z, id);
  if (g.typ === 'forum') return baueForumAus(z);
  nimm(z, p.kosten);
  starteAusbau(z, g, p.bauzeit);
  return { ok: true, gebaeude: g };
}

/** Kann das Forum auf die nächste Stufe? → { ok, kosten, bauzeit, stufe, feld } */
export function kannForumAusbauen(z) {
  const g = forumGebaeude(z);
  if (!g) return nein('unbekannt');
  if (g.status !== 'aktiv') return nein('im-bau');
  const stufe = z.forum.stufe;
  if (stufe >= FORUM.length) return nein('hoechste-stufe');
  if (stufe >= FORUM_MAX) return nein('spaeter');
  const naechste = FORUM[stufe];                 // Index 0 = Stufe 1, also ist FORUM[stufe] die nächste
  return pruefeKosten(z, naechste.kosten) || { ok: true, kosten: naechste.kosten, bauzeit: naechste.bauzeit || 0, stufe: stufe + 1, feld: naechste.feld };
}

/** Baut das Forum aus. Nach der Bauzeit: z.forum.stufe + 1, größeres Baufeld, Ereignis 'forum-ausgebaut'. */
export function baueForumAus(z) {
  const p = kannForumAusbauen(z);
  if (!p.ok) return p;
  const g = forumGebaeude(z);
  nimm(z, p.kosten);
  starteAusbau(z, g, p.bauzeit);
  return { ok: true, gebaeude: g };
}

function starteAusbau(z, g, bauzeit) {
  g.status = 'ausbau';
  g.rest = bauzeit;
  gibArbeiterFrei(z, g);
  geaendert(z);
  zaehler(z).ausgebaut++;
  if (bauzeit <= 0) schliesseAb(z, g);
}

/* ------------------------------------------------------------------ Takt */

/** Bau, Umzug oder Ausbau ist fertig. */
function schliesseAb(z, g) {
  const art = g.status;
  g.status = 'aktiv';
  g.rest = 0;
  if (art === 'ausbau') {
    if (g.typ === 'forum') { z.forum.stufe++; g.stufe = z.forum.stufe; }
    else g.stufe = (g.stufe || 1) + 1;
  }
  geaendert(z);
  bus.melde('gebaeude-fertig', { gebaeude: g, art });
  if (art === 'ausbau' && g.typ === 'forum') bus.melde('forum-ausgebaut', { stufe: z.forum.stufe });
  /* Dorf-Ausbau: Das Ziel im Dorf ist erreicht – einmal je Spielstand (auch wenn er abgerissen und neu gebaut wird) */
  if (art === 'bau' && g.typ === 'triumphbogen' && !zaehler(z).triumphbogen) {
    zaehler(z).triumphbogen = z.zeit.takt;
    bus.melde('triumphbogen-fertig', { gebaeude: g });
  }
}

/** Ein Takt: zählt bei Baustellen, Umzügen und Ausbauten die Restzeit herunter. */
export function taktBauen(z) {
  const liste = z.gebaeude;
  for (let i = 0; i < liste.length; i++) {
    const g = liste[i];
    if (g.status === 'aktiv') continue;
    g.rest = (g.rest > 0 ? g.rest : 0) - 1;      // verträgt auch fehlende oder kaputte Restzeit
    if (g.rest <= 0) schliesseAb(z, g);
  }
}
