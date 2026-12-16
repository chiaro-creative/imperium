/* Baumodi: Bauen (mit Weiterbauen), Linien (Mauern, Gräben, Straßen), Straße entfernen, Abreißen, Versetzen.
   Vertrag: ARCHITEKTUR.md 5.11. Gehört Bedienung A.

   So hängt es zusammen:
   - Bedienung B schaltet einen Modus ein: setzeUi({ modus: 'bauen', bauTyp: 'haus' }) usw.
   - Dieses Modul hört auf 'ui-geaendert', zeigt unten die Bauleiste und schreibt in ui.vorschau, was die Welt
     als Geist zeigen soll (render-dorf.js zeichnet Raster und Geist).
   - Finger und Maus kommen über eingabe.js an: Sie fragt bauGeste (unten), ob eine Geste dem Baumodus gehört.
   - Gebaut wird NUR über den Haken (oder die Eingabetaste am PC), nie beim Ziehen oder Tippen.
   - Haken und Kreuz schweben am Geist (wie bei den Aufbauspielen von Supercell); unten in der Mitte steht ein
     schmaler Streifen mit Name, Kosten und einem Satz zur Lage.
   - Ein vorhandenes Gebäude versetzt man ohne Menü: wählen und ziehen (bauGeste.greife, von eingabe.js gerufen).
     Loslassen auf einem freien Platz versetzt sofort; auf einem besetzten bleibt es rot stehen, bis man es
     weiterzieht oder mit dem Kreuz zurückstellt.

   Arten eines Modus (siehe art()):
     'geist'     bauen mit einem einzelnen Gebäude: Geist ziehen oder auf eine Kachel tippen
     'linie'     bauen mit ziehbarem Typ (Palisade, Steinmauer, Graben) und Modus 'weg': eine gerade Linie ziehen
     'abriss'    sammeln (KONZEPT 15.2): eine gerade Linie ziehen nimmt alles darauf in die Auswahl (Mauern, Gräben,
                 Gebäude, Straßen), Antippen nimmt eines dazu oder wieder heraus. Ein Haken für alles zusammen; bei mehr
                 als einem Stück fragt er mit Summe und Rückgabe nach. Das Forum bleibt immer stehen.
     'versetzen' wie 'geist', mit dem Bild des vorhandenen Gebäudes

   Texte: alle über text() aus texte.js (Bedienung B). Fehlt ein Schlüssel, gelten die Rückfall-Worte hier unten. */

import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { REGELN } from '../daten/regeln.js';
import { KACHEL } from '../kern/konstanten.js';
import { bus } from '../kern/bus.js';
import { spiel } from '../kern/aktuell.js';
import { gebaeudeNachId } from '../kern/zustand.js';
import { baufeld, gebaeudeAuf, hatWeg } from '../kern/raster.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import {
  kannBauen, baue, kannVersetzen, versetze, kannAbreissen, kannAlleAbreissen, reisseAlleAb,
  kannWegLegen, legeWeg, kannWegEntfernen, entferneWeg
} from '../dorf/bauen.js';
import { menge, fehlt } from '../dorf/lager.js';
import { text } from '../texte.js';
import { symbolUrl, gebaeudeBild } from '../grafik/symbole.js';
import { holeSpriteFuer, spriteArt } from '../grafik/sprites/register.js';
import { ui, setzeUi, beendeModus } from './uizustand.js';
import { tutorialErlaubt, tutorialMelde } from './tutorial-haken.js';
import { kamera, kachelBei, schirmZuWelt, weltZuSchirm, zeige } from './kamera.js';
import { festerPlatz } from '../dorf/hafen.js';
import { melde } from './meldungen.js';
import { rueckfrage } from './fenster.js';

const LINIE_MAX = 40;                         // längste Linie in Stücken (größtes Feld ist 28)
const ABRISS_MAX = 60;                        // … beim Abreißen über das ganze gerodete Feld

/* ================================================================== Worte */

/* Rückfall-Worte, falls texte.js (Bedienung B) einen Schlüssel nicht kennt. */
const ERSATZ_GRUND = {
  'unbekannt': 'Das gibt es nicht mehr.',
  'forum-stufe': 'Erst ab Forum-Stufe {abForum}.',
  'einmalig': 'Davon gibt es nur eines – es steht schon.',
  'ausserhalb': 'Das liegt außerhalb deines Feldes.',
  'belegt': 'Dort steht schon etwas.',
  'zu-teuer': 'Es fehlen {fehlt}.',
  'im-bau': 'Wird gerade gebaut, ausgebaut oder umgezogen.',
  'nicht-moeglich': 'Das geht hier nicht.',
  'forum': 'Das Forum kann man nicht abreißen.',
  'spaeter': 'Kommt mit dem nächsten Meilenstein.',
  'hoechste-stufe': 'Höchste Stufe erreicht.',
  'kein-weg': 'Hier liegt keine Straße.',
  'schon-weg': 'Hier liegt schon eine Straße.',
  'lager-voll': 'Das Lager ist voll.'
};

const ERSATZ = {
  'bauleiste.bauen': 'Bauen',
  'bauleiste.abreissen': 'Abreißen',
  'bauleiste.versetzen': 'Versetzen',
  'bauleiste.entfernen': 'Entfernen',
  'bauleiste.abbrechen': 'Abbrechen',
  'bauleiste.fertig': 'Fertig',
  'bauleiste.weg': 'Straße',
  'bauleiste.legen': 'Legen',                     // Umschalter im Straßenmodus und Knopf zum Bestätigen
  'bauleiste.umschalter': 'Straße legen oder entfernen',
  'bauleiste.abriss-titel': 'Abreißen',
  'bauleiste.passt': 'Passt hierhin.',
  'bauleiste.passt-strasse': 'Passt. Braucht dann noch eine Straße bis zum Lager.',
  'bauleiste.strasse-weg': 'Passt – aber die Straße darunter verschwindet.',
  'bauleiste.strasse-neu': 'Passt. Die Straße darunter weicht, wer sie braucht, wird neu angeschlossen.',
  'bauleiste.ziehe-geist': 'Ziehe den Bau an seinen Platz oder tippe auf eine Stelle.',
  'bauleiste.ziehe-linie': 'Ziehe mit dem Finger eine gerade Linie. Verschieben mit zwei Fingern.',
  'bauleiste.ziehe-linie-maus': 'Ziehe mit der Maus eine gerade Linie. Verschieben mit der rechten Maustaste.',
  'bauleiste.ziehe-entfernen': 'Ziehe über die Straße, die weg soll.',
  'bauleiste.tippe-abriss': 'Ziehe über alles, was weg soll, oder tippe es einzeln an.',
  'bauleiste.stueck': '{zahl} Stück',
  'bauleiste.felder': '{zahl} Felder',
  'bauleiste.gehen-nicht': '{zahl} davon gehen nicht: {grund}',
  'bauleiste.schon-da': '{zahl} schon vorhanden',
  'bauleiste.zurueck': 'Du bekommst zurück:',
  'bauleiste.nichts-zurueck': 'Es kommt nichts zurück.',
  'bauleiste.abriss-baustelle': 'Die Baustelle wird abgebrochen, alles kommt zurück.',
  'bauleiste.weg-abriss': 'Die Straße verschwindet. Es kommt nichts zurück.',
  'bauleiste.ziehe-versetzen': 'Ziehe das Gebäude an seinen neuen Platz.',
  'bauleiste.ausfall': 'Fällt {dauer} aus.',
  'bauleiste.ausfall-keiner': 'Steht sofort am neuen Platz.',
  'bauleiste.dauer-sofort': 'sofort',
  'bauleiste.dauer-halber-tag': '½ Tag',
  'bauleiste.dauer-tag': '1 Tag',
  'bauleiste.dauer-tage': '{zahl} Tage',
  'bauleiste.dauer-minuten': '(etwa {zahl} Minuten)',
  'bauleiste.gebaut': 'Baustelle angelegt.',
  'bauleiste.gebaut-linie': '{zahl} Stück angelegt.',
  'bauleiste.weg-gelegt': '{zahl} Felder Straße gelegt.',
  'bauleiste.weg-weg': '{zahl} Felder Straße entfernt.',
  'bauleiste.abgerissen': 'Abgerissen.',
  'bauleiste.kostenlos': 'kostenlos'
};

/** Text aus texte.js; kennt texte.js den Schlüssel nicht, gilt das Rückfall-Wort. */
export function wort(schluessel, werte = {}) {
  const s = text(schluessel, werte);
  if (s !== schluessel) return s;
  return ersetze(ERSATZ[schluessel] ?? schluessel, werte);
}

function ersetze(s, werte) {
  for (const k in werte) s = s.split('{' + k + '}').join(String(werte[k]));
  return s;
}

/** Waren als Text: { holz: 5, stein: 3 } → „5 Holz, 3 Stein“. */
export function warenText(waren) {
  return Object.keys(waren || {}).filter(w => waren[w] > 0)
    .map(w => waren[w] + ' ' + (WAREN[w]?.name || w)).join(', ');
}

/** Absage der Spiellogik ({ ok: false, grund, … }) in Worten. */
export function grundText(absage) {
  if (!absage || absage.ok) return '';
  const code = absage.grund || 'nicht-moeglich';
  const werte = { fehlt: warenText(absage.fehlt), abForum: absage.abForum ?? '', grenze: absage.grenze ?? '' };
  let schluessel = 'grund.' + code;
  /* ohne Zahl lieber den kurzen Satz von Bedienung B, falls es ihn gibt */
  if (code === 'forum-stufe' && !absage.abForum) schluessel = 'grund.forum-stufe-kurz';
  if (code === 'zu-teuer' && !werte.fehlt) schluessel = 'grund.zu-teuer-kurz';
  const s = text(schluessel, werte);
  if (s !== schluessel) return s;
  if (code === 'forum-stufe' && !absage.abForum) return 'Dafür muss das Forum höher sein.';
  if (code === 'zu-teuer' && !werte.fehlt) return 'Dafür reichen die Waren nicht.';
  return ersetze(ERSATZ_GRUND[code] || 'Das geht gerade nicht.', werte);
}

/** Wie lange ein Gebäude beim Versetzen ausfällt, in Worten. */
export function dauerText(takte) {
  if (!(takte > 0)) return wort('bauleiste.dauer-sofort');
  const tage = takte / TAKTE_PRO_TAG;
  const minuten = Math.max(1, Math.round(takte / 10 / 60));
  let s;
  if (Math.abs(tage - 0.5) < 0.01) s = wort('bauleiste.dauer-halber-tag');
  else if (Math.abs(tage - 1) < 0.01) s = wort('bauleiste.dauer-tag');
  else s = wort('bauleiste.dauer-tage', { zahl: String(Math.round(tage * 10) / 10).replace('.', ',') });
  return s + ' ' + wort('bauleiste.dauer-minuten', { zahl: minuten });
}

/* ================================================================== reine Hilfen (ohne Browser, getestet) */

/** Kacheln einer geraden Linie von a nach b: waagerecht oder senkrecht, je nachdem, wohin mehr gezogen wurde. */
export function linieKacheln(ax, ay, bx, by, max = LINIE_MAX) {
  const waagerecht = Math.abs(bx - ax) >= Math.abs(by - ay);
  const liste = [];
  if (waagerecht) {
    const s = bx >= ax ? 1 : -1;
    for (let x = ax; liste.length < max; x += s) { liste.push([x, ay]); if (x === bx) break; }
  } else {
    const s = by >= ay ? 1 : -1;
    for (let y = ay; liste.length < max; y += s) { liste.push([ax, y]); if (y === by) break; }
  }
  return liste;
}

/** Plant eine Linie aus Stücken. typ = ziehbarer Gebäudetyp oder 'weg'; entfernen nur bei 'weg'.
    Die Kosten zählen der Reihe nach zusammen: Was nicht mehr bezahlbar ist, wird rot ('zu-teuer').
    Stücke, die schon genau so dastehen, bleiben grün, kosten aber nichts und zählen nicht mit.
    → { teile, stuecke: [[x, y]] (die wirklich gebaut/entfernt werden), anzahl, kosten, schonDa,
        fehler: { grund: n }, ersterFehler (Absage), fehlt (was für alle Stücke fehlt) } */
export function planeLinie(z, typ, kacheln, entfernen = false) {
  const weg = typ === 'weg';
  const def = weg ? null : GEBAEUDE[typ];
  const stueckKosten = weg ? (entfernen ? {} : REGELN.wegKosten) : (def?.kosten || {});
  const imPlan = new Set(kacheln.map(([x, y]) => x + ',' + y));
  const teile = [], stuecke = [], kosten = {}, fehler = {};
  let schonDa = 0, ersterFehler = null, zuTeuer = 0;

  for (const [x, y] of kacheln) {
    if (weg && entfernen) {
      /* Entfernen: nur Kacheln mit Straße zählen; sie werden rot markiert (sie verschwinden) */
      if (kannWegEntfernen(z, x, y).ok) { teile.push({ typ: null, x, y, b: 1, t: 1, ok: false }); stuecke.push([x, y]); }
      continue;
    }
    const p = weg ? kannWegLegen(z, x, y) : kannBauen(z, typ, x, y);
    const da = gebaeudeAuf(z, x, y);
    const teil = weg ? { typ: null, x, y, b: 1, t: 1, ok: true } : { typ, x, y, ok: true, variante: linienVariante(z, typ, x, y, imPlan) };
    if (!p.ok && (weg ? p.grund === 'schon-weg' : (p.grund === 'belegt' && da && da.typ === typ))) {
      schonDa++; teile.push(teil); continue;
    }
    if (!p.ok && p.grund !== 'zu-teuer') {
      fehler[p.grund] = (fehler[p.grund] || 0) + 1;
      ersterFehler ||= p;
      teil.ok = false; teile.push(teil); continue;
    }
    /* Kosten der Reihe nach zusammenzählen */
    let reicht = true;
    for (const w in stueckKosten) if ((kosten[w] || 0) + stueckKosten[w] > menge(z, w)) reicht = false;
    if (!reicht) {
      zuTeuer++;
      fehler['zu-teuer'] = (fehler['zu-teuer'] || 0) + 1;
      teil.ok = false; teile.push(teil); continue;
    }
    for (const w in stueckKosten) kosten[w] = (kosten[w] || 0) + stueckKosten[w];
    stuecke.push([x, y]);
    teile.push(teil);
  }

  /* Was fehlt, damit alle möglichen Stücke gehen? */
  let fehltAlle = {};
  if (zuTeuer > 0) {
    const bedarf = {};
    for (const w in stueckKosten) bedarf[w] = stueckKosten[w] * (stuecke.length + zuTeuer);
    fehltAlle = fehlt(z, bedarf);
    const absage = { ok: false, grund: 'zu-teuer', fehlt: fehltAlle };
    if (!ersterFehler) ersterFehler = absage;
  }
  return { teile, stuecke, anzahl: stuecke.length, kosten, schonDa, fehler, ersterFehler, fehlt: fehltAlle };
}

/** Was liegt auf diesen Kacheln, das man abreißen könnte? Gebäude je einmal, dazu Straßen. → { ids: [id], wege: ['x,y'] } */
export function abrissAuf(z, kacheln) {
  const ids = new Set(), wege = new Set();
  for (const [x, y] of kacheln) {
    const g = gebaeudeAuf(z, x, y);
    if (g) ids.add(g.id);
    else if (kannWegEntfernen(z, x, y).ok) wege.add(x + ',' + y);
  }
  return { ids: [...ids], wege: [...wege] };
}

/** Aufzählung einer Abriss-Auswahl: „3 × Palisade, 1 × Mühle, 4 × Straße“ (ohne das, was stehen bleibt). */
export function abrissListe(z, ids, wege) {
  const je = new Map();
  for (const id of ids) {
    const g = gebaeudeNachId(z, id);
    if (g && kannAbreissen(z, id).ok) je.set(g.typ, (je.get(g.typ) || 0) + 1);
  }
  const teile = [...je].sort((a, b) => b[1] - a[1]).map(([typ, n]) => n + '\u00a0×\u00a0' + GEBAEUDE[typ].name);
  if (wege.length) teile.push(wege.length + '\u00a0×\u00a0' + wort('bauleiste.weg'));
  return teile.join(', ');
}

/* Mauern und Gräben in der Vorschau gleich verbunden zeigen (Maske 1 oben, 2 rechts, 4 unten, 8 links,
   wie die Varianten der Sprites D). Nachbarn sind andere Stücke der Linie und vorhandene Mauern bzw. Gräben. */
function linienVariante(z, typ, x, y, imPlan) {
  const def = GEBAEUDE[typ];
  if (!def || !def.ziehbar) return '';
  const passt = (nx, ny) => {
    if (imPlan.has(nx + ',' + ny)) return true;
    const g = gebaeudeAuf(z, nx, ny);
    if (!g) return false;
    return typ === 'graben' ? g.typ === 'graben' : !!GEBAEUDE[g.typ]?.mauer;
  };
  let m = 0;
  if (passt(x, y - 1)) m |= 1;
  if (passt(x + 1, y)) m |= 2;
  if (passt(x, y + 1)) m |= 4;
  if (passt(x - 1, y)) m |= 8;
  return String(m);
}

/** Schiebt eine Grundfläche b×t so, dass sie ganz im Baufeld liegt. */
export function insFeld(z, x, y, b, t) {
  const f = baufeld(z);
  return {
    x: Math.max(f.x0, Math.min(f.x1 - b + 1, x)),
    y: Math.max(f.y0, Math.min(f.y1 - t + 1, y))
  };
}

/** Nächster Platz um (x, y), an dem die Fläche frei ist. pruef(x, y) → Absage oder { ok }.
    Zählt nur der Platz: Fehlen bloß Waren, ist der Platz trotzdem gut. Nichts gefunden → null. */
export function findePlatz(z, x, y, pruef, radius = 8) {
  let bester = null, besterAbstand = Infinity;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const d = dx * dx + dy * dy + (dx < 0 ? 0.1 : 0) + (dy < 0 ? 0.05 : 0);   // bei Gleichstand rechts und unten zuerst
    if (d >= besterAbstand) continue;
    const p = pruef(x + dx, y + dy);
    if (p.ok || (p.grund !== 'belegt' && p.grund !== 'ausserhalb' && p.grund !== 'nicht-moeglich')) {
      bester = { x: x + dx, y: y + dy }; besterAbstand = d;
    }
  }
  return bester;
}

/** Liegt eine Straße an einer Seite der Fläche? (wie hatWegAnschluss, aber für einen Geist ohne ID) */
export function strasseDaneben(z, x, y, b, t) {
  for (let dx = 0; dx < b; dx++) if (hatWeg(z, x + dx, y - 1) || hatWeg(z, x + dx, y + t)) return true;
  for (let dy = 0; dy < t; dy++) if (hatWeg(z, x - 1, y + dy) || hatWeg(z, x + b, y + dy)) return true;
  return false;
}

/** Liegt unter der Fläche Straße? (Sie verschwindet beim Bauen – baue() räumt sie weg.) */
export function strasseUnter(z, x, y, b, t) {
  for (let dy = 0; dy < t; dy++) for (let dx = 0; dx < b; dx++) if (hatWeg(z, x + dx, y + dy)) return true;
  return false;
}

/* ================================================================== Gebäude unter dem Finger */

const masken = new WeakMap();   // Sprite-Leinwand → Deckkraft je Pixel (einmal je Bild ausgelesen, nie je Bild der Schleife)

function deckkraft(bild, x, y) {
  if (x < 0 || y < 0 || x >= bild.width || y >= bild.height) return 0;
  let m = masken.get(bild);
  if (m === undefined) {
    try { m = bild.getContext('2d').getImageData(0, 0, bild.width, bild.height).data; } catch { m = null; }
    masken.set(bild, m);
  }
  if (!m) return 255;                           // ohne Maske zählt das ganze Rechteck
  return m[(y * bild.width + x) * 4 + 3];
}

/** Das Gebäude unter einem Schirmpunkt (CSS-Pixel). Es zählt das ganze sichtbare Bild, nicht nur die
    Grundfläche; vorn stehende zuerst, flache (Felder, Plätze) zuletzt. Ein paar Punkte daneben zählen auch
    noch (Finger sind ungenau). Nichts → null. */
export function gebaeudeBei(z, sx, sy, toleranz = 7) {
  const w = schirmZuWelt(sx, sy);
  const r = Math.max(1, toleranz * kamera.dpr / kamera.zoom);
  const kandidaten = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def) continue;
    let sp;
    try { sp = holeSpriteFuer(g, z); } catch { continue; }
    const x0 = g.x * KACHEL - sp.ox, y0 = g.y * KACHEL - sp.oy;
    if (w.x < x0 - r || w.y < y0 - r || w.x >= x0 + sp.bild.width + r || w.y >= y0 + sp.bild.height + r) continue;
    kandidaten.push({ g, bild: sp.bild, x0, y0, rang: (def.flach ? 0 : 1e6) + (g.y + def.t) * KACHEL });
  }
  kandidaten.sort((a, b) => b.rang - a.rang);
  /* 1. genau auf einem sichtbaren Pixel */
  for (const k of kandidaten) if (deckkraft(k.bild, Math.floor(w.x - k.x0), Math.floor(w.y - k.y0)) > 40) return k.g;
  /* 2. auf der Grundfläche */
  const g = gebaeudeAuf(z, Math.floor(w.x / KACHEL), Math.floor(w.y / KACHEL));
  if (g) return g;
  /* 3. knapp daneben */
  const proben = [];
  for (let n = 1; n <= 2; n++) for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    proben.push([Math.cos(a) * r * n / 2, Math.sin(a) * r * n / 2]);
  }
  for (const k of kandidaten) {
    for (const [dx, dy] of proben) if (deckkraft(k.bild, Math.floor(w.x + dx - k.x0), Math.floor(w.y + dy - k.y0)) > 40) return k.g;
  }
  return null;
}

/* ================================================================== Zustand des Baumodus */

const zu = {
  schluessel: '',     // modus|bauTyp|versetzeId – ändert er sich, beginnt der Modus neu
  geist: null,        // { x, y } linke obere Kachel des Geists ('geist', 'versetzen')
  linie: null,        // { ax, ay, bx, by } die gezogene Linie ('linie')
  linieVorher: null,  // Linie vor dem aktuellen Ziehen (für Abbruch bei zwei Fingern)
  entfernen: false,   // Modus 'weg': Straße entfernen statt legen
  markiert: null,     // 'abriss': { ids: Set, wege: Set('x,y') } oder null
  strich: null,       // 'abriss': { ax, ay, bx, by } beim Ziehen; nach dem Loslassen gehört alles darauf zu markiert
  fragt: false,       // 'abriss': die Rückfrage ist offen
  griff: null,        // beim Ziehen: { dx, dy } Abstand Finger–Geist in Weltpixeln, oder 'linie'
  plan: null,         // was die Leiste zeigt (aus plane())
  rueck: null,        // kurze Rückmeldung nach einer Aktion { text, art }
  rueckBis: 0,
  gebaut: 0,          // wie oft in diesem Modus schon gebaut wurde (Knopf heißt dann „Fertig“)
  direkt: false,      // 'versetzen': aus dem Normalzustand gegriffen – Loslassen auf freiem Platz versetzt sofort
  maus: false,        // zuletzt mit der Maus bedient (andere Hinweise)
  bewegt: false       // Geist schon einmal bewegt? Vorher zeigt die Leiste, wie es geht
};

let uiEl = null, leiste = null, schwebe = null, el = {};
let letzteVorschau = 'null';

/** Welche Art von Bedienung der laufende Modus braucht (oder null im Normalzustand). */
function art() {
  if (ui.modus === 'bauen') {
    const def = GEBAEUDE[ui.bauTyp];
    if (!def) return null;
    return def.ziehbar ? 'linie' : 'geist';
  }
  if (ui.modus === 'weg') return 'linie';
  if (ui.modus === 'abriss') return 'abriss';
  if (ui.modus === 'versetzen') return 'versetzen';
  return null;
}

/** Typ, Größe und Stufe dessen, was gerade gesetzt wird ('geist', 'versetzen'). */
function geistInfo(z) {
  if (ui.modus === 'versetzen') {
    const g = gebaeudeNachId(z, ui.versetzeId);
    if (!g) return null;
    const def = GEBAEUDE[g.typ];
    return { typ: g.typ, b: def.b, t: def.t, stufe: g.stufe || 1, g };
  }
  const def = GEBAEUDE[ui.bauTyp];
  return def ? { typ: ui.bauTyp, b: def.b, t: def.t, stufe: 1, g: null } : null;
}

function linienTyp() { return ui.modus === 'weg' ? 'weg' : ui.bauTyp; }

/* Hat der Bau im Modus 'geist' einen festen Platz (Hafen)? Dann zeigt der Geist nur diesen Platz: kein Ziehen, kein Tippen. */
function festerPlatzImModus() { return art() === 'geist' && !!festerPlatz(ui.bauTyp); }

/* ================================================================== Gesten (von eingabe.js aufgerufen) */

export const bauGeste = {
  /** Läuft ein Baumodus? */
  aktiv() { return ui.modus !== 'normal' && art() !== null; },

  /** Im Linienmodus zieht ein Finger Linien; die Karte verschiebt man mit zwei Fingern. */
  linienModus() { return art() === 'linie' || art() === 'abriss'; },

  /** Steht der Mauszeiger über dem Geist? (nur für den Mauszeiger am PC) */
  ueberGeist(sx, sy) {
    const a = art();
    return (a === 'geist' || a === 'versetzen') && !!spiel.z && trifftGeist(spiel.z, sx, sy);
  },

  /** Läuft gerade ein Ziehen, das dem Baumodus gehört? */
  ziehtGerade() { return zu.griff !== null; },

  /** Aus dem Normalzustand: das (gewählte) Gebäude unter dem Finger greifen und sofort ziehen.
      Gibt true zurück, wenn das Ziehen jetzt dem Baumodus gehört. */
  greife(id, sx, sy, maus = false) {
    const z = spiel.z, g = gebaeudeNachId(z, id);
    if (!g || ui.modus !== 'normal') return false;
    const p = kannVersetzen(z, id, g.x, g.y);
    if (p.grund === 'fester-platz') { melde(grundText(p), 'info'); return false; }      // Hafen: bleibt an seinem Platz
    if (!p.ok && p.grund !== 'nicht-moeglich' && p.grund !== 'belegt') return false;     // im Bau, Überfall angekündigt …
    if (!tutorialErlaubt('versetzen', g)) return false;
    setzeUi({ modus: 'versetzen', versetzeId: id, menue: null, info: false });
    if (art() !== 'versetzen' || !zu.geist) return false;
    zu.direkt = true;
    zu.maus = maus;
    const w = schirmZuWelt(sx, sy);
    zu.griff = { dx: w.x - zu.geist.x * KACHEL, dy: w.y - zu.geist.y * KACHEL };
    zeichneLeiste();
    return true;
  },

  /** Ein Finger (oder die linke Maustaste) beginnt zu ziehen, Startpunkt sx, sy. Gibt true zurück, wenn der Baumodus
      das Ziehen übernimmt (Geist ziehen, Linie ziehen) – sonst verschiebt eingabe.js die Karte. */
  beginne(sx, sy, maus = false) {
    zu.maus = maus;
    const a = art(), z = spiel.z;
    if (a === 'geist' || a === 'versetzen') {
      if (!zu.geist || !trifftGeist(z, sx, sy) || festerPlatzImModus()) return false;   // fester Platz: Ziehen verschiebt die Karte
      const w = schirmZuWelt(sx, sy);
      zu.griff = { dx: w.x - zu.geist.x * KACHEL, dy: w.y - zu.geist.y * KACHEL };
      return true;
    }
    if (a === 'linie') {
      const k = kachelBei(sx, sy);
      zu.linieVorher = zu.linie;
      const l = zu.linie;
      /* Am Ende der vorhandenen Linie angesetzt: weiterziehen. Sonst beginnt dort eine neue Linie. */
      if (!(l && k.x === l.bx && k.y === l.by)) zu.linie = { ax: k.x, ay: k.y, bx: k.x, by: k.y };
      zu.griff = 'linie';
      plane();
      return true;
    }
    if (a === 'abriss') {
      const k = kachelBei(sx, sy);
      zu.strich = { ax: k.x, ay: k.y, bx: k.x, by: k.y };
      zu.griff = 'strich';
      zu.rueck = null;
      plane();
      return true;
    }
    return false;
  },

  /** Der Finger bewegt sich (auch beim Rand-Verschieben aufgerufen). */
  ziehe(sx, sy) {
    if (!zu.griff) return;
    const z = spiel.z;
    if (zu.griff === 'strich') {
      const k = kachelBei(sx, sy), l = zu.strich;
      const kacheln = linieKacheln(l.ax, l.ay, k.x, k.y, ABRISS_MAX);
      const [bx, by] = kacheln[kacheln.length - 1];
      if (bx === l.bx && by === l.by) return;
      zu.strich = { ...l, bx, by };
      plane();
      return;
    }
    if (zu.griff === 'linie') {
      const k = kachelBei(sx, sy);
      const l = zu.linie;
      /* Das Ende liegt immer auf der geraden Linie (schräg gezogen → aufs Raster gelegt, höchstens LINIE_MAX lang) */
      const kacheln = linieKacheln(l.ax, l.ay, k.x, k.y);
      const [bx, by] = kacheln[kacheln.length - 1];
      if (bx === l.bx && by === l.by) return;
      zu.linie = { ...l, bx, by };
      plane();
      return;
    }
    const info = geistInfo(z);
    if (!info) return;
    const w = schirmZuWelt(sx, sy);
    const p = insFeld(z, Math.round((w.x - zu.griff.dx) / KACHEL), Math.round((w.y - zu.griff.dy) / KACHEL), info.b, info.t);
    if (p.x === zu.geist.x && p.y === zu.geist.y) return;
    zu.geist = p;
    zu.bewegt = true;
    plane();
  },

  /** Finger los: das Ziehen ist vorbei (gebaut wird erst über den Haken – außer beim direkten Versetzen). */
  ende() {
    if (zu.griff === 'strich') {
      /* was stehen bleibt (Forum, Hafen), kommt nicht in die Auswahl – einmal sagen, warum */
      const m = mitStrich(spiel.z), bleiben = kannAlleAbreissen(spiel.z, { ids: [...m.ids], wege: [] }).bleiben;
      for (const b of bleiben) m.ids.delete(b.id);
      if (bleiben.length) melde(grundText(bleiben[0]), 'info', { schluessel: 'abriss' });
      zu.markiert = m;
      zu.strich = null;
    }
    zu.griff = null;
    plane();
    tutorialMelde('geist-losgelassen', zu.geist);
    if (zu.direkt && art() === 'versetzen') {
      zu.direkt = false;
      const g = gebaeudeNachId(spiel.z, ui.versetzeId);
      if (zu.plan && zu.plan.ok) bestaetige();
      else if (!g || (zu.geist && zu.geist.x === g.x && zu.geist.y === g.y)) abbrechen();
      /* sonst: steht rot auf einem besetzten Platz – weiterziehen oder Kreuz */
    }
  },

  /** Zweiter Finger oder Abbruch durch das System: eine angefangene Linie wird verworfen. */
  abbrechen() {
    if (zu.griff === 'linie') zu.linie = zu.linieVorher;
    if (zu.griff === 'strich') zu.strich = null;
    zu.griff = null;
    if (zu.direkt) { zu.direkt = false; abbrechen(); return; }
    plane();
  },

  /** Kurz getippt. */
  tippe(sx, sy, maus = false) {
    zu.maus = maus;
    const a = art(), z = spiel.z;
    zu.rueck = null;
    if (a === 'geist' || a === 'versetzen') {
      const info = geistInfo(z);
      if (!info || festerPlatzImModus()) { plane(); return; }
      const k = kachelBei(sx, sy);
      zu.geist = insFeld(z, k.x - Math.floor((info.b - 1) / 2), k.y - Math.floor((info.t - 1) / 2), info.b, info.t);
      zu.bewegt = true;
    } else if (a === 'linie') {
      const k = kachelBei(sx, sy);
      zu.linie = { ax: k.x, ay: k.y, bx: k.x, by: k.y };
    } else if (a === 'abriss') {
      const g = gebaeudeBei(z, sx, sy);
      const k = kachelBei(sx, sy);
      const m = mitStrich(z), weg = k.x + ',' + k.y;
      if (g) {
        const p = kannAbreissen(z, g.id);
        if (!p.ok) { melde(grundText(p), 'info'); plane(); return; }          // Forum und Hafenstücke: gleich sagen, warum nicht
        if (!m.ids.delete(g.id)) m.ids.add(g.id);
      } else if (hatWeg(z, k.x, k.y)) {
        const p = kannWegEntfernen(z, k.x, k.y);
        if (!p.ok) { melde(grundText(p), 'info'); plane(); return; }
        if (!m.wege.delete(weg)) m.wege.add(weg);
      }
      zu.markiert = m;
    }
    plane();
  },

  /** Oberkante der Bauleiste in CSS-Pixeln (für das Verschieben am Rand beim Ziehen). */
  leisteOben() {
    if (!leiste || !leiste.classList.contains('an')) return Infinity;
    return leiste.getBoundingClientRect().top;
  },

  /** Unterkante der oberen Leiste von Bedienung B (Klasse .oben in #ui, steckt in .hud), sonst 0. Darunter beginnt das freie Bild. */
  hudUnten() {
    const oben = uiEl?.querySelector('.oben');
    if (!oben) return 0;
    const r = oben.getBoundingClientRect();
    return r.height > 0 && r.bottom < 300 ? r.bottom : 0;
  }
};

/* Die Auswahl beim Abreißen samt dem, was der laufende Strich überdeckt (neue Mengen, zu.markiert bleibt unberührt).
   Was es nicht mehr gibt, fällt heraus. */
function mitStrich(z) {
  const m = zu.markiert;
  const aus = {
    ids: new Set([...(m?.ids || [])].filter(id => gebaeudeNachId(z, id))),
    wege: new Set([...(m?.wege || [])].filter(k => z.wege[k]))
  };
  if (zu.strich) {
    const l = zu.strich, dazu = abrissAuf(z, linieKacheln(l.ax, l.ay, l.bx, l.by, ABRISS_MAX));
    for (const id of dazu.ids) aus.ids.add(id);
    for (const k of dazu.wege) aus.wege.add(k);
  }
  return aus;
}

/** Trifft der Schirmpunkt den Geist? Grundfläche samt Bild nach oben, dazu etwas Rand für den Daumen. */
function trifftGeist(z, sx, sy) {
  const info = geistInfo(z);
  if (!info || !zu.geist) return false;
  const w = schirmZuWelt(sx, sy);
  const rand = 16 * kamera.dpr / kamera.zoom;                         // 16 Punkte Spielraum
  const hoch = Math.min(48, spriteArt(info.typ)?.hoehe ?? 24);
  const x0 = zu.geist.x * KACHEL, y0 = zu.geist.y * KACHEL;
  return w.x >= x0 - rand && w.x <= x0 + info.b * KACHEL + rand && w.y >= y0 - hoch - rand && w.y <= y0 + info.t * KACHEL + rand;
}

/* ================================================================== Planen: was ginge gerade? */

/** Rechnet aus, was der Modus gerade zeigt, schreibt ui.vorschau (nur wenn sich etwas ändert) und füllt die Leiste. */
function plane() {
  const z = spiel.z;
  const a = art();
  if (!z || !a) { zu.plan = null; setzeVorschau(null); zeichneLeiste(); return; }
  let plan;
  if (a === 'geist') plan = planeGeist(z);
  else if (a === 'versetzen') plan = planeVersetzen(z);
  else if (a === 'linie') plan = planeLinienModus(z);
  else plan = planeAbriss(z);
  zu.plan = plan;
  setzeVorschau(plan.teile && plan.teile.length ? { teile: plan.teile } : null);
  zeichneLeiste();
}

function setzeVorschau(v) {
  const s = JSON.stringify(v);
  if (s === letzteVorschau) return;
  letzteVorschau = s;
  setzeUi({ vorschau: v });
}

function planeGeist(z) {
  const info = geistInfo(z);
  const def = GEBAEUDE[info.typ];
  const fest = festerPlatz(info.typ);
  if (fest && (!zu.geist || zu.geist.x !== fest.x || zu.geist.y !== fest.y)) {
    /* fester Platz (Hafen): die Kamera fährt hin, der Platz wird gezeigt, bestätigt wird mit dem Haken */
    zu.geist = { x: fest.x, y: fest.y };
    holePlatzInsBild({ x: fest.x, y: fest.y, imBild: false }, info.b, info.t);
  } else if (!zu.geist) {
    const p = startPlatz(z, info);
    zu.geist = { x: p.x, y: p.y };
    holePlatzInsBild(p, info.b, info.t);
  }
  const { x, y } = zu.geist;
  const p = kannBauen(z, info.typ, x, y);
  const plan = {
    titel: def.name, bild: [info.typ, 1], kosten: def.kosten || {}, zusatz: '',
    teile: [{ typ: info.typ, x, y, ok: p.ok }],
    ok: p.ok, knopf: wort('bauleiste.bauen'), knopfSymbol: 'ok'
  };
  if (p.ok) {
    const betrieb = def.rezepte;      // Felder brauchen keine Straße
    plan.lage = { art: 'gut', text: betrieb && !strasseDaneben(z, x, y, def.b, def.t) ? wort('bauleiste.passt-strasse') : wort('bauleiste.passt') };
    if (!zu.bewegt && !zu.gebaut) plan.lage = { art: 'gut', text: wort('bauleiste.passt') + ' ' + wort('bauleiste.ziehe-geist') };
    /* Straße unter dem Geist verschwindet beim Bauen: das muss man vorher lesen (geht vor jedem anderen Hinweis) */
    if (strasseUnter(z, x, y, def.b, def.t)) plan.lage = { art: 'warnung', text: wort('bauleiste.strasse-weg') };
    if (fest) plan.lage = { art: 'gut', text: wort('bauleiste.fester-platz') };
  } else plan.lage = { art: 'schlecht', text: grundText(p) };
  return plan;
}

function planeVersetzen(z) {
  const info = geistInfo(z);
  if (!info) return { titel: '', teile: [], ok: false, lage: { art: 'schlecht', text: grundText({ ok: false, grund: 'unbekannt' }) }, knopf: wort('bauleiste.versetzen'), knopfSymbol: 'versetzen' };
  const def = GEBAEUDE[info.typ], g = info.g;
  if (!zu.geist) zu.geist = { x: g.x, y: g.y };
  const { x, y } = zu.geist;
  const p = kannVersetzen(z, g.id, x, y);
  const amAlten = x === g.x && y === g.y;
  const plan = {
    titel: def.name, bild: [info.typ, info.stufe], kosten: null,
    teile: [{ typ: info.typ, x, y, ok: p.ok || amAlten, stufe: info.stufe }],
    ok: p.ok, knopf: wort('bauleiste.versetzen'), knopfSymbol: 'ok'
  };
  /* Ausfallzeit steht auch ohne gültigen Platz schon in der Leiste */
  const takte = p.ok ? p.takte : umzugDauer(def);
  plan.zusatz = takte > 0 ? wort('bauleiste.ausfall', { dauer: dauerText(takte) }) : '';
  if (p.ok) {
    const strasse = strasseUnter(z, x, y, def.b, def.t);
    /* Nichts steht still (KONZEPT 15.2); liegt eine Straße im Weg, wird neu angeschlossen, wer sie braucht */
    plan.lage = { art: 'gut', text: wort(strasse ? 'bauleiste.strasse-neu' : 'bauleiste.passt') };
  } else if (amAlten && p.grund === 'nicht-moeglich') plan.lage = { art: 'hinweis', text: wort('bauleiste.ziehe-versetzen') };
  else plan.lage = { art: 'schlecht', text: grundText(p) };
  return plan;
}

/* Dieselbe Regel wie dorf/bauen.js (nur für die Anzeige, bevor ein gültiger Platz gefunden ist). */
function umzugDauer(def) {
  if (def.gruppe === 'deko') return REGELN.umzugDekoTakte;
  if (def.mauer || def.gruppe === 'verteidigung') return REGELN.umzugMauerTakte;
  return REGELN.umzugTakte;
}

function planeLinienModus(z) {
  const typ = linienTyp();
  const weg = typ === 'weg';
  const entfernen = weg && zu.entfernen;
  const def = weg ? null : GEBAEUDE[typ];
  const plan = {
    titel: weg ? wort('bauleiste.weg') : def.name,
    bild: weg ? null : [typ, 1], symbol: weg ? 'weg' : null,
    kosten: entfernen ? null : (weg ? REGELN.wegKosten : def.kosten),
    teile: [], ok: false, zusatz: '',
    knopf: entfernen ? wort('bauleiste.entfernen') : weg ? wort('bauleiste.legen') : wort('bauleiste.bauen'),
    knopfSymbol: entfernen ? 'abriss' : 'ok',
    umschalter: weg,
    gefahr: entfernen
  };
  /* Vor der ersten Linie: Hinweis, wie es geht. Ist das Bauen grundsätzlich verwehrt (Forum-Stufe), gleich sagen. */
  if (!weg) {
    const grundsaetzlich = kannBauen(z, typ, -99, -99);
    if (!grundsaetzlich.ok && grundsaetzlich.grund !== 'ausserhalb') {
      plan.lage = { art: 'schlecht', text: grundText(grundsaetzlich) };
      return plan;
    }
  }
  if (!zu.linie) {
    plan.lage = { art: 'hinweis', text: entfernen ? wort('bauleiste.ziehe-entfernen') : (zu.maus ? wort('bauleiste.ziehe-linie-maus') : wort('bauleiste.ziehe-linie')) };
    return plan;
  }
  const l = zu.linie;
  const r = planeLinie(z, typ, linieKacheln(l.ax, l.ay, l.bx, l.by), entfernen);
  plan.teile = r.teile;
  plan.stuecke = r.stuecke;
  plan.ok = r.anzahl > 0;
  if (!entfernen) plan.kosten = r.anzahl > 0 ? r.kosten : (weg ? REGELN.wegKosten : def.kosten);
  plan.kostenGesamt = !entfernen && r.anzahl > 0;
  plan.zusatz = r.anzahl > 0 ? wort(weg ? 'bauleiste.felder' : 'bauleiste.stueck', { zahl: r.anzahl }) : '';
  const fehlerZahl = Object.values(r.fehler).reduce((s, n) => s + n, 0);
  if (entfernen) {
    plan.lage = r.anzahl > 0 ? { art: 'hinweis', text: wort('bauleiste.ziehe-entfernen') } : { art: 'schlecht', text: grundText({ ok: false, grund: 'kein-weg' }) };
  } else if (r.anzahl === 0) {
    plan.lage = { art: 'schlecht', text: r.ersterFehler ? grundText(r.ersterFehler) : wort('bauleiste.schon-da', { zahl: r.schonDa }) };
  } else if (fehlerZahl > 0) {
    plan.lage = { art: 'warnung', text: wort('bauleiste.gehen-nicht', { zahl: fehlerZahl, grund: grundText(r.ersterFehler) }) };
  } else {
    plan.lage = { art: 'gut', text: r.schonDa ? wort('bauleiste.passt') + ' ' + wort('bauleiste.schon-da', { zahl: r.schonDa }) + '.' : wort('bauleiste.passt') };
  }
  return plan;
}

function planeAbriss(z) {
  const plan = {
    titel: wort('bauleiste.abriss-titel'), symbol: 'abriss', bild: null, kosten: null, teile: [], ok: false, zusatz: '',
    knopf: wort('bauleiste.abreissen'), knopfSymbol: 'abriss', gefahr: true
  };
  const m = mitStrich(z), ids = [...m.ids], wege = [...m.wege].map(k => k.split(',').map(Number));
  if (!zu.strich) zu.markiert = ids.length + wege.length ? m : null;
  const p = kannAlleAbreissen(z, { ids, wege });
  const bleiben = new Set(p.bleiben.map(b => b.id));
  plan.auswahl = { ids, wege };
  plan.summe = p;
  plan.ok = p.ok;
  for (const id of ids) {
    const g = gebaeudeNachId(z, id), def = GEBAEUDE[g.typ];
    if (!bleiben.has(id)) plan.teile.push({ typ: null, x: g.x, y: g.y, b: def.b, t: def.t, ok: false });
  }
  for (const [x, y] of wege) plan.teile.push({ typ: null, x, y, b: 1, t: 1, ok: false });
  const fest = bleiben.size ? grundText(p.bleiben[0]) : '';
  if (!p.ok) {
    /* leere Stelle überstrichen: zeigen, wo der Strich liegt, sonst wie es geht */
    plan.lage = fest ? { art: 'warnung', text: fest } : { art: 'hinweis', text: wort('bauleiste.tippe-abriss') };
    return plan;
  }
  const einzeln = p.gebaeude === 1 && !p.wege ? gebaeudeNachId(z, ids.find(id => !bleiben.has(id))) : null;
  if (einzeln) { plan.titel = GEBAEUDE[einzeln.typ].name; plan.symbol = null; plan.bild = [einzeln.typ, einzeln.stufe || 1]; }
  else if (!p.gebaeude && p.wege === 1) { plan.titel = wort('bauleiste.weg'); plan.symbol = 'weg'; }
  else plan.titel = wort('bauleiste.abriss-zahl', { zahl: p.gebaeude + p.wege });
  if (Object.keys(p.zurueck).length) { plan.kosten = p.zurueck; plan.kostenArt = 'zurueck'; plan.zusatz = wort('bauleiste.zurueck'); }
  const verloren = warenText(p.verloren);
  plan.lage = fest ? { art: 'warnung', text: fest }
    : verloren ? { art: 'warnung', text: wort('bauleiste.abriss-voll', { waren: verloren }) }
    : einzeln && einzeln.status === 'bau' ? { art: 'hinweis', text: wort('bauleiste.abriss-baustelle') }
    : !plan.kosten ? { art: 'hinweis', text: wort(p.gebaeude ? 'bauleiste.nichts-zurueck' : 'bauleiste.weg-abriss') }
    : { art: 'hinweis', text: wort('bauleiste.abriss-weiter') };
  return plan;
}

/** Wo der Geist beim Einschalten erscheint: Mitte des freien Bildes über der Leiste, auf dem nächsten freien Platz. */
function startPlatz(z, info) {
  const breite = kamera.breite / (kamera.dpr || 1), hoehe = kamera.hoehe / (kamera.dpr || 1);
  const unten = Math.min(hoehe, bauGeste.leisteOben()), oben = Math.min(unten - 100, bauGeste.hudUnten());
  const k = kachelBei(breite / 2, (oben + unten) / 2 + 16);
  const p = insFeld(z, k.x - Math.floor((info.b - 1) / 2), k.y - Math.floor((info.t - 1) / 2), info.b, info.t);
  return platzImBild(z, info.typ, info.b, info.t, p.x, p.y) || p;
}

/** Liegt der gefundene Platz außerhalb des freien Bildes, fährt die Kamera hin (Mitte zwischen den Leisten). */
function holePlatzInsBild(p, b, t) {
  if (!p || p.imBild !== false) return;
  const hoehe = kamera.hoehe / (kamera.dpr || 1);
  const unten = Math.min(hoehe, bauGeste.leisteOben()), oben = bauGeste.hudUnten();
  const wx = (p.x + b / 2) * KACHEL, wy = (p.y + t / 2) * KACHEL;
  zeige(wx, wy);
  const massstab = (weltZuSchirm(0, KACHEL).y - weltZuSchirm(0, 0).y) / KACHEL;
  if (massstab > 0) kamera.y += (weltZuSchirm(wx, wy).y - (oben + unten) / 2) / massstab;
}

/** Freier Platz nahe x, y. Reihenfolge: ohne Straße darunter und mit freier Reihe vor und hinter dem Bau
    (im Bild, dann außerhalb – die Kamera fährt dann hin) → ohne Straße, eng (im Bild, dann außerhalb) →
    im Bild auf Straße → irgendeiner. Straße zählt für die Spiellogik als frei (sie verschwindet beim Bauen),
    der Geist soll sie aber nicht von selbst zerschneiden und keinen Bau vor eine fremde Tür kleben. */
function platzImBild(z, typ, b, t, x, y) {
  const breite = kamera.breite / (kamera.dpr || 1), hoehe = kamera.hoehe / (kamera.dpr || 1);
  const oben = bauGeste.hudUnten(), unten = Math.min(hoehe, bauGeste.leisteOben());
  const ueberstand = spriteArt(typ)?.hoehe ?? 24;          // Teil des Bildes über der Grundfläche (Dach, Turm)
  const imBild = (px, py) => {
    const a = weltZuSchirm(px * KACHEL, py * KACHEL - ueberstand), e = weltZuSchirm((px + b) * KACHEL, (py + t) * KACHEL);
    return a.x >= 0 && e.x <= breite && a.y >= oben && e.y <= unten;
  };
  const p = suchePlatz(z, typ, b, t, x, y, imBild);
  if (p) p.imBild = imBild(p.x, p.y);
  return p;
}

/** Die Suche hinter platzImBild, ohne Kamera (getestet). imBild(px, py) sagt, ob die Fläche ganz zu sehen wäre. */
export function suchePlatz(z, typ, b, t, x, y, imBild = () => true, radius = 10) {
  const pruef = (nurImBild, ohneStrasse, luftig = false) => (px, py) => {
    const q = insFeld(z, px, py, b, t);
    if (q.x !== px || q.y !== py) return { ok: false, grund: 'ausserhalb' };
    if (nurImBild && !imBild(px, py)) return { ok: false, grund: 'ausserhalb' };
    if (ohneStrasse && strasseUnter(z, px, py, b, t)) return { ok: false, grund: 'belegt' };
    if (luftig && !reihenFrei(z, px, py, b, t)) return { ok: false, grund: 'belegt' };
    return kannBauen(z, typ, px, py);
  };
  return findePlatz(z, x, y, pruef(true, true, true), radius) || findePlatz(z, x, y, pruef(false, true, true), radius + 4)
    || findePlatz(z, x, y, pruef(true, true), radius) || findePlatz(z, x, y, pruef(false, true), radius + 4)
    || findePlatz(z, x, y, pruef(true, false), radius) || findePlatz(z, x, y, pruef(false, false), radius);
}

/** Reihe vor (unter) und hinter (über) der Fläche ohne Gebäude: kein Bau vor einer fremden Front, eigene Tür frei. */
export function reihenFrei(z, x, y, b, t) {
  for (let dx = 0; dx < b; dx++) if (gebaeudeAuf(z, x + dx, y - 1) || gebaeudeAuf(z, x + dx, y + t)) return false;
  return true;
}

/* ================================================================== Bestätigen, Abbrechen */

function bestaetige() {
  const z = spiel.z;
  const a = art();
  if (!z || !a || !zu.plan || !zu.plan.ok) return;
  if (a === 'geist') {
    const typ = ui.bauTyp, def = GEBAEUDE[typ];
    if (!tutorialErlaubt('bau-ort', { typ, x: zu.geist.x, y: zu.geist.y })) return;
    const r = baue(z, typ, zu.geist.x, zu.geist.y);
    if (!r.ok) { plane(); return; }
    /* Das Bauen kann den Modus schon beendet haben (das Tutorial geht dann gleich zum nächsten Schritt) */
    if (art() !== 'geist' || ui.bauTyp !== typ || !zu.geist) return;
    zu.gebaut++;
    /* Weiterbauen nur bei Feldern und Schmuck, solange es noch einmal bezahlbar ist; der Geist rückt daneben.
       Alles andere stellt man einzeln hin – danach ist der Bildschirm wieder frei. */
    if (!(def.feld || def.gruppe === 'deko') || def.einmalig || Object.keys(fehlt(z, def.kosten || {})).length) { beendeModus(); return; }
    const neu = platzImBild(z, typ, def.b, def.t, zu.geist.x + def.b, zu.geist.y);
    if (neu) { zu.geist = { x: neu.x, y: neu.y }; holePlatzInsBild(neu, def.b, def.t); }
    rueckmeldung(wort('bauleiste.gebaut'));
    plane();
    return;
  }
  if (a === 'linie') {
    const typ = linienTyp();
    const weg = typ === 'weg', entfernen = weg && zu.entfernen;
    let n = 0;
    for (const [x, y] of zu.plan.stuecke || []) {
      const r = weg ? (entfernen ? entferneWeg(z, x, y) : legeWeg(z, x, y)) : baue(z, typ, x, y);
      if (r.ok) n++;
    }
    zu.linie = null;
    if (n > 0) zu.gebaut++;
    rueckmeldung(wort(entfernen ? 'bauleiste.weg-weg' : weg ? 'bauleiste.weg-gelegt' : 'bauleiste.gebaut-linie', { zahl: n }));
    /* Weiter, solange ein Stück bezahlbar ist (Entfernen kostet nichts) */
    if (!entfernen) {
      const kosten = weg ? REGELN.wegKosten : GEBAEUDE[typ].kosten;
      if (Object.keys(fehlt(z, kosten)).length) { beendeModus(); return; }
    }
    plane();
    return;
  }
  if (a === 'abriss') {
    reisseAuswahlAb(z);
    return;
  }
  if (a === 'versetzen') {
    const id = ui.versetzeId;
    const r = versetze(z, id, zu.geist.x, zu.geist.y);
    if (!r.ok) { plane(); return; }
    beendeModus({ auswahl: id });
  }
}

/* Abreißen, was gewählt ist. Mehr als ein Stück: einmal nachfragen, mit Aufzählung, Rückgabe und dem, was nicht mehr passt. */
async function reisseAuswahlAb(z) {
  if (zu.fragt) return;
  const { auswahl, summe } = zu.plan;
  if (summe.gebaeude + summe.wege > 1) {
    const zurueck = warenText(summe.zurueck), verloren = warenText(summe.verloren);
    zu.fragt = true;
    const ja = await rueckfrage({
      frage: wort('bauleiste.abriss-frage', { zahl: summe.gebaeude + summe.wege }),
      erklaerung: [abrissListe(z, auswahl.ids, auswahl.wege) + '.', zurueck ? wort('bauleiste.abriss-zurueck', { waren: zurueck }) : wort('bauleiste.nichts-zurueck'),
        verloren ? wort('bauleiste.abriss-voll', { waren: verloren }) : ''].filter(Boolean).join(' '),
      ja: wort('bauleiste.abreissen'), nein: wort('bauleiste.abbrechen')
    });
    zu.fragt = false;
    if (!ja || art() !== 'abriss' || spiel.z !== z) { plane(); return; }
  }
  const r = reisseAlleAb(z, auswahl);
  if (r.ok) {
    const t = warenText(r.zurueck);
    rueckmeldung(wort('bauleiste.abgerissen') + (t ? ' +' + t.split(', ').join(', +') : ''));
    zu.gebaut++;
  }
  zu.markiert = null;
  plane();
}

function abbrechen() {
  if (ui.modus === 'versetzen' && gebaeudeNachId(spiel.z, ui.versetzeId)) beendeModus({ auswahl: ui.versetzeId });
  else beendeModus();
}

function rueckmeldung(t) {
  zu.rueck = { text: t, art: 'gut' };
  zu.rueckBis = Date.now() + 2500;
}

/* ================================================================== Leiste */

/** Baut die Bauleiste in #ui und hört auf Änderungen. */
export function starteBaumodus(uiElement) {
  uiEl = uiElement;
  leiste = document.createElement('div');
  leiste.className = 'bauleiste';
  leiste.setAttribute('role', 'toolbar');
  leiste.innerHTML =
    '<div class="bl-kopf">' +
      '<span class="bl-bildrahmen"><img class="bl-bild" alt=""></span>' +
      '<div class="bl-titel"><span class="bl-name"></span><span class="bl-zusatz"></span></div>' +
      '<div class="bl-kosten"></div>' +
      '<div class="bl-umschalter" role="group">' +
        '<button type="button" data-entfernen="0"></button><button type="button" data-entfernen="1"></button>' +
      '</div>' +
    '</div>' +
    '<p class="bl-lage" aria-live="polite"><img class="bl-lage-symbol" alt=""><span class="bl-lage-text"></span></p>';
  uiEl.appendChild(leiste);
  /* Haken und Kreuz schweben am Geist (positioniere() unten) */
  schwebe = document.createElement('div');
  schwebe.className = 'bl-schwebe';
  schwebe.innerHTML =
    '<button type="button" class="bl-knopf bl-nein"><img alt=""><span></span></button>' +
    '<button type="button" class="bl-knopf bl-ja"><img alt=""><span></span></button>';
  schwebe.addEventListener('pointerdown', e => e.stopPropagation());
  uiEl.appendChild(schwebe);
  el = {
    bild: leiste.querySelector('.bl-bild'), bildrahmen: leiste.querySelector('.bl-bildrahmen'),
    name: leiste.querySelector('.bl-name'), zusatz: leiste.querySelector('.bl-zusatz'),
    kosten: leiste.querySelector('.bl-kosten'), lage: leiste.querySelector('.bl-lage'),
    lageSymbol: leiste.querySelector('.bl-lage-symbol'), lageText: leiste.querySelector('.bl-lage-text'),
    nein: schwebe.querySelector('.bl-nein'), ja: schwebe.querySelector('.bl-ja'),
    umschalter: leiste.querySelector('.bl-umschalter'), legen: leiste.querySelector('[data-entfernen="0"]'),
    entfernen: leiste.querySelector('[data-entfernen="1"]')
  };
  el.nein.addEventListener('click', abbrechen);
  el.ja.addEventListener('click', bestaetige);
  /* Straßenmodus: Legen oder Entfernen */
  for (const knopf of [el.legen, el.entfernen]) {
    knopf.addEventListener('click', () => {
      const entfernen = knopf.dataset.entfernen === '1';
      if (entfernen === zu.entfernen) return;
      zu.entfernen = entfernen; zu.linie = null; zu.rueck = null; plane();
    });
  }
  /* Eine Geste auf der Leiste darf nie die Welt dahinter bewegen */
  leiste.addEventListener('pointerdown', e => e.stopPropagation());

  bus.an('ui-geaendert', pruefeModus);
  for (const name of ['gebaeude-gebaut', 'gebaeude-fertig', 'gebaeude-abgerissen', 'gebaeude-versetzt', 'weg-geaendert', 'forum-ausgebaut']) {
    bus.an(name, () => { if (art()) plane(); });
  }
  bus.an('spiel-geladen', () => { if (ui.modus !== 'normal') beendeModus(); });
  /* Lager ändert sich laufend (Produktion): Farben und Absagen nachziehen */
  setInterval(() => { if (art() && !zu.griff) plane(); else if (zu.rueck && Date.now() > zu.rueckBis) zeichneLeiste(); }, 250);

  addEventListener('keydown', e => {
    if (!art() || zu.fragt || e.ctrlKey || e.metaKey || e.altKey || istEingabefeld(e.target)) return;
    if (e.key === 'Enter') { e.preventDefault(); bestaetige(); }
    else if (e.key === 'Escape') { e.preventDefault(); abbrechen(); }
  });
  pruefeModus();
}

function istEingabefeld(ziel) {
  return !!ziel && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName || ''));
}

/** Nach jeder Änderung von ui: Hat ein neuer Modus begonnen? */
function pruefeModus() {
  /* Prüf-Zusatz ?modus=versetzen&versetze=haus: das erste Gebäude dieses Typs versetzen */
  if (ui.modus === 'versetzen' && ui.versetzeId == null && typeof location !== 'undefined') {
    const typ = new URLSearchParams(location.search).get('versetze');
    const g = typ && spiel.z?.gebaeude.find(g => g.typ === typ);
    if (g) { setzeUi({ versetzeId: g.id }); return; }
  }
  const schluessel = ui.modus + '|' + ui.bauTyp + '|' + ui.versetzeId;
  if (schluessel !== zu.schluessel) {
    zu.schluessel = schluessel;
    zu.geist = null; zu.linie = null; zu.linieVorher = null; zu.markiert = null; zu.strich = null; zu.griff = null;
    zu.entfernen = false; zu.rueck = null; zu.gebaut = 0; zu.bewegt = false; zu.direkt = false;
    zu.maus = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
    for (const k of [...uiEl.classList]) if (k.startsWith('modus-')) uiEl.classList.remove(k);
    uiEl.classList.add('modus-' + ui.modus);
    uiEl.classList.toggle('baumodus', ui.modus !== 'normal');
    if (ui.modus !== 'normal' && ui.modus !== 'roden' && ui.modus !== 'umbau' && !art()) { beendeModus(); return; }    // unbekannter Typ oder fehlende ID ('roden': ui/rodung.js, 'umbau': ui/umbau.js)
    if (ui.modus === 'versetzen' && !gebaeudeNachId(spiel.z, ui.versetzeId)) { beendeModus(); return; }
    leiste.classList.toggle('an', !!art());
    if (art()) { plane(); starteSchweben(); } else { zu.plan = null; letzteVorschau = JSON.stringify(ui.vorschau ?? null); zeichneLeiste(); }
  }
}

/* ================================================================== Haken und Kreuz am Geist */

let schwebtSchon = false;

/** Weltpunkt, an dem Haken und Kreuz hängen: über dem Geist, am Ende der Linie, über dem markierten Gebäude. */
function anker() {
  const z = spiel.z, a = art();
  if (!z) return null;
  if ((a === 'geist' || a === 'versetzen') && zu.geist) {
    const info = geistInfo(z);
    if (!info) return null;
    return { x: (zu.geist.x + info.b / 2) * KACHEL, oben: zu.geist.y * KACHEL - Math.min(56, spriteArt(info.typ)?.hoehe ?? 24), unten: (zu.geist.y + info.t) * KACHEL };
  }
  if (a === 'linie' && zu.linie) return { x: (zu.linie.bx + 0.5) * KACHEL, oben: zu.linie.by * KACHEL - 10, unten: (zu.linie.by + 1) * KACHEL };
  return null;
}

function starteSchweben() {
  if (schwebtSchon || typeof requestAnimationFrame !== 'function') return;
  schwebtSchon = true;
  requestAnimationFrame(positioniere);
}

function positioniere() {
  if (!art() || !schwebe) { schwebtSchon = false; return; }
  const B = uiEl.clientWidth || innerWidth, H = uiEl.clientHeight || innerHeight;
  const unterkante = Math.min(H, bauGeste.leisteOben()) - 8, hoehe = 52;
  const an = anker();
  let x = B / 2, y = unterkante - hoehe;
  if (an) {
    const o = weltZuSchirm(an.x, an.oben), u = weltZuSchirm(an.x, an.unten);
    x = o.x;
    y = o.y - hoehe - 6;
    if (y < bauGeste.hudUnten() + 6) y = u.y + 8;                    // oben kein Platz: unter den Geist
    if (y > unterkante - hoehe) y = unterkante - hoehe;
  }
  x = Math.max(70, Math.min(B - 70, x));
  y = Math.max(6, y);
  const t = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, 0)';
  if (schwebe.style.transform !== t) schwebe.style.transform = t;
  requestAnimationFrame(positioniere);
}

/* Setzt Text/Attribut nur, wenn er sich ändert (sonst flackert und tippt es schlecht). */
function setze(knoten, eigenschaft, wert) { if (knoten[eigenschaft] !== wert) knoten[eigenschaft] = wert; }

let letzteKosten = '';

function zeichneLeiste() {
  if (!leiste) return;
  const plan = zu.plan;
  leiste.classList.toggle('an', !!plan);
  schwebe.classList.toggle('an', !!plan);
  /* beim Abreißen sammelt man über das ganze Feld: Haken und Kreuz stehen fest unten rechts neben der Leiste (bau.css) */
  for (const k of [leiste, schwebe]) k.classList.toggle('sammelt', art() === 'abriss');
  /* solange der Finger zieht, stehen Haken und Kreuz nicht im Weg */
  schwebe.classList.toggle('zieht', !!zu.griff);
  if (!plan) return;

  /* Kopf: Bild, Name, Zusatz */
  if (plan.bild) {
    const [typ, stufe] = plan.bild;
    const b = gebaeudeBild(typ, stufe);
    const dpr = (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1;
    /* ganzzahlige Vergrößerung in Gerätepixeln, damit die Pixel scharf bleiben (Rahmen 48 Punkte) */
    const s = Math.max(1, Math.floor(48 * dpr / Math.max(b.breite, b.hoehe)));
    setze(el.bild, 'src', b.url);
    setze(el.bild.style, 'width', (b.breite * s / dpr) + 'px');
    setze(el.bild.style, 'height', (b.hoehe * s / dpr) + 'px');
    el.bildrahmen.hidden = false;
  } else if (plan.symbol) {
    setze(el.bild, 'src', symbolUrl(plan.symbol));
    setze(el.bild.style, 'width', '32px');
    setze(el.bild.style, 'height', '32px');
    el.bildrahmen.hidden = false;
  } else el.bildrahmen.hidden = true;
  setze(el.name, 'textContent', plan.titel || '');
  setze(el.zusatz, 'textContent', plan.zusatz || '');

  /* Kosten (oder was zurückkommt) als Symbole mit Zahl; rot, was fehlt */
  const z = spiel.z;
  const kosten = plan.kosten || null;
  const zurueck = plan.kostenArt === 'zurueck';
  let schluessel = '';
  if (kosten) for (const w in kosten) schluessel += w + ':' + kosten[w] + ':' + (zurueck || menge(z, w) >= kosten[w] ? 1 : 0) + ';';
  schluessel += zurueck ? '+' : '';
  if (kosten && !Object.keys(kosten).length) schluessel = 'kostenlos';
  if (schluessel !== letzteKosten) {
    letzteKosten = schluessel;
    el.kosten.textContent = '';
    if (schluessel === 'kostenlos') {
      const s = document.createElement('span');
      s.className = 'bl-ware';
      s.textContent = wort('bauleiste.kostenlos');
      el.kosten.appendChild(s);
    } else if (kosten) {
      for (const w in kosten) {
        const s = document.createElement('span');
        const fehltHier = !zurueck && menge(z, w) < kosten[w];
        s.className = 'bl-ware' + (fehltHier ? ' fehlt' : '') + (zurueck ? ' zurueck' : '');
        s.title = WAREN[w]?.name || w;
        const i = document.createElement('img');
        i.src = symbolUrl(w); i.alt = WAREN[w]?.name || w;
        const n = document.createElement('span');
        n.textContent = (zurueck ? '+' : '') + kosten[w];
        s.append(i, n);
        el.kosten.appendChild(s);
      }
    }
  }
  el.kosten.hidden = !kosten;

  /* Lage: grün passt, rot Grund in Worten; kurz nach einer Aktion die Rückmeldung */
  /* Die Rückmeldung verdeckt nie einen roten Grund */
  let lage = plan.lage;
  const ernst = lage && (lage.art === 'schlecht' || lage.art === 'warnung');
  if (zu.rueck && Date.now() <= zu.rueckBis && !zu.griff && !ernst) lage = zu.rueck;
  else if (!zu.rueck || Date.now() > zu.rueckBis) zu.rueck = null;
  if (lage && lage.text) {
    el.lage.hidden = false;
    setze(el.lage, 'className', 'bl-lage ' + lage.art);
    const sym = lage.art === 'gut' ? 'ok' : lage.art === 'schlecht' ? 'abbruch' : lage.art === 'warnung' ? 'abbruch' : '';
    el.lageSymbol.hidden = !sym;
    if (sym) setze(el.lageSymbol, 'src', symbolUrl(sym));
    setze(el.lageText, 'textContent', lage.text);
  } else el.lage.hidden = true;

  /* Knöpfe */
  /* Nach dem ersten Bau heißt der Knopf „Fertig“ und trägt den Haken statt des roten Kreuzes */
  el.nein.setAttribute('aria-label', zu.gebaut > 0 ? wort('bauleiste.fertig') : wort('bauleiste.abbrechen'));
  el.ja.setAttribute('aria-label', plan.knopf || wort('bauleiste.bauen'));
  setze(el.nein.querySelector('span'), 'textContent', zu.gebaut > 0 ? wort('bauleiste.fertig') : wort('bauleiste.abbrechen'));
  setze(el.nein.querySelector('img'), 'src', symbolUrl('abbruch'));
  setze(el.ja.querySelector('span'), 'textContent', plan.knopf || wort('bauleiste.bauen'));
  setze(el.ja.querySelector('img'), 'src', symbolUrl(plan.knopfSymbol || 'ok'));
  el.ja.disabled = !plan.ok;
  el.ja.classList.toggle('gefahr', !!plan.gefahr);
  el.umschalter.hidden = !plan.umschalter;
  if (plan.umschalter) {
    el.umschalter.setAttribute('aria-label', wort('bauleiste.umschalter'));
    setze(el.legen, 'textContent', wort('bauleiste.legen'));
    setze(el.entfernen, 'textContent', wort('bauleiste.entfernen'));
    el.legen.setAttribute('aria-pressed', String(!zu.entfernen));
    el.entfernen.setAttribute('aria-pressed', String(zu.entfernen));
  }
}
