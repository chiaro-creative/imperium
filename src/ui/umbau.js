/* Umbau: ein leeres Feld, unten eine Liste mit allen Gebäuden, die noch aufgestellt werden (KONZEPT 15.2).
   Logik und Speichern der Entwürfe: dorf/aufstellung.js. Stile: ui/umbau.css. Texte: texte/dorf-bedienen.js („umbau.…“).

   Aufruf:
     oeffneUmbau({ nr: 2 })                                  Entwurf auf Platz 2 (oder 3, 4)
     oeffneUmbau({ nr: null, titel, hinweis, abbrechbar: false, trotzUeberfall: true, beiFertig })
                                                             ohne Platz, z. B. um ein altes Dorf neu aufzustellen (KONZEPT 15.4)
       titel           Überschrift links unten              hinweis         Satz, solange nichts steht
       abbrechbar      false: kein „Schließen“              trotzUeberfall  Übernehmen geht auch, wenn einer angekündigt ist
       beiFertig(r)    nach dem Übernehmen gerufen; r = { ok, versetzt, strassen }
     umbauOffen()      läuft gerade einer?

   So hängt es zusammen:
   - ui.modus ist 'umbau'. main.js hält dann die Spielzeit an und zeichnet statt des Dorfs umbauBild(z): denselben Zustand,
     aber mit den Gebäuden an ihren Plätzen im Entwurf und ohne Leute. Am echten Dorf ändert sich bis „Übernehmen“ nichts.
   - Jede Änderung steht sofort im Spielstand (merkeEntwurf). Schließen verliert also nichts.
   - Ändert sich das Dorf währenddessen (Rückkehr aus der Pause), wird der Entwurf neu gelesen: Neue Gebäude liegen in der Liste,
     abgerissene sind fort.
   - Finger kommen über eingabe.js an (umbauGeste hat dieselben Namen wie bauGeste in baumodus.js). Karte antippen, dann aufs
     Feld tippen; Mauern und Straßen als Linie ziehen; ein stehendes Gebäude am Finger verschieben oder antippen. */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { KACHEL } from '../kern/konstanten.js';
import { baufeld, gebaeudeAuf } from '../kern/raster.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { entwurf, merkeEntwurf, uebernehmeEntwurf, planPasst, planSetze, planWeg, planRest, planPruefe, dorfGemerkt } from '../dorf/aufstellung.js';
import { text } from '../texte.js';
import { ui, setzeUi, beendeModus } from './uizustand.js';
import { kamera, kachelBei, begrenze, setzeRandExtra } from './kamera.js';
import { gebaeudeBei, grundText, linieKacheln } from './baumodus.js';
import { rueckfrage } from './fenster.js';
import { melde } from './meldungen.js';
import { el, knopf, setzeText, setzeKlasse, symbolBild, gebaeudeBildEl } from './dom.js';

const SCHRITTE = 40;                          // so viele Schritte lassen sich zurücknehmen
const GRUPPEN = ['zentrum', 'wohnen', 'rohstoffe', 'handwerk', 'vergnuegen', 'militaer', 'verteidigung', 'deko'];

let leiste = null, t = null;                  // Leiste und ihre Teile
let u = null;                                 // laufender Umbau, siehe oeffneUmbau
const bild = { gebaeude: [], rev: 1 };        // Zustand, den die Welt zeichnet (ein Objekt, damit Boden und Schatten gemerkt bleiben)

export function umbauOffen() { return !!u && ui.modus === 'umbau'; }

/** Was gezeichnet wird: im Umbau der Entwurf, sonst das Dorf (main.js). */
export function umbauBild(z) {
  if (!umbauOffen() || u.z !== z) return z;
  if (u.rev !== z.rev) liesNeu();
  return bild;
}

export function oeffneUmbau({ nr = null, titel = '', hinweis = '', abbrechbar = true, trotzUeberfall = false, beiFertig = null } = {}) {
  const z = spiel.z, plan = z && entwurf(z, nr);
  if (!plan) return false;
  u = {
    z, nr, titel, hinweis, abbrechbar, trotzUeberfall, beiFertig, plan, rev: z.rev, zahl: z.gebaeude.length,
    hand: null,        // was der nächste Tipp tut: Gebäudetyp | 'weg' | 'nehmen' | null
    gewaehlt: null,    // ID eines Gebäudes, das schon steht
    zug: null,         // { id, dx, dy, x, y, ok } am Finger · oder { ax, ay, bx, by } als Linie
    frueher: [], fragt: false, angefasst: false,
    kamera: { x: kamera.x, y: kamera.y, zoom: kamera.zoom }
  };
  baueLeiste();
  setzeRandExtra(6);
  setzeUi({ modus: 'umbau', menue: null, auswahl: null, info: false, vorschau: null, bauTyp: null, versetzeId: null });
  /* Überblick: das ganze Feld, über der Leiste */
  const f = baufeld(z);
  kamera.zoom = Math.max(1, Math.round(kamera.dpr * 0.7));
  kamera.x = (f.x0 + f.x1 + 1) * KACHEL / 2;
  kamera.y = (f.y0 + f.y1 + 1) * KACHEL / 2 + leiste.getBoundingClientRect().height * kamera.dpr / kamera.zoom / 2;
  begrenze(z);
  zeige();
  return true;
}

function schliesse() {
  if (!u) return;
  const k = u.kamera;
  u = null;
  setzeRandExtra(0);
  leiste?.classList.remove('an');
  kamera.x = k.x; kamera.y = k.y; kamera.zoom = k.zoom;
  if (ui.modus === 'umbau') beendeModus();
}

/* ------------------------------------------------------------------ Entwurf */

const ortVon = id => u.plan.gebaeude[id] || [null, null];
const gebaeudeVon = id => u.z.gebaeude.find(g => g.id === id);
const fest = g => planPasst(u.z, u.plan, g.id, g.x, g.y).grund === 'fester-platz';
const offene = () => u.z.gebaeude.filter(g => ortVon(g.id)[0] === null);
/* nächstes Stück eines Typs aus der Liste: die höchste Stufe zuerst */
const naechstes = typ => offene().filter(g => g.typ === typ).sort((a, b) => (b.stufe || 1) - (a.stufe || 1) || a.id - b.id)[0];

/* Der Stand hat sich von außen geändert: Entwurf neu lesen (er steht ja im Spielstand, sobald etwas gesetzt ist). */
function liesNeu() {
  if (u.angefasst) u.plan = entwurf(u.z, u.nr); else u.plan = entwurf(u.z, u.nr) || u.plan;
  u.rev = u.z.rev;
  u.frueher = []; u.zug = null; u.gewaehlt = null;
  if (u.zahl !== u.z.gebaeude.length) { u.zahl = u.z.gebaeude.length; melde(text('umbau.dazu'), 'info'); }
  if (u.hand && GEBAEUDE[u.hand] && !naechstes(u.hand)) u.hand = null;
  zeige();
}

/* Eine Änderung: merkt sich den Stand davor, führt sie aus, speichert den Entwurf. */
function aendere(tu) {
  const davor = JSON.stringify(u.plan);
  if (tu() === false) return false;
  if (JSON.stringify(u.plan) === davor) return false;
  u.frueher.push(davor);
  if (u.frueher.length > SCHRITTE) u.frueher.shift();
  u.angefasst = true;
  merkeEntwurf(u.z, u.nr, u.plan);
  zeige();
  return true;
}

function setzeGebaeude(id, x, y) {
  planSetze(u.plan, id, x, y);
  const def = GEBAEUDE[gebaeudeVon(id).typ];
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) planWeg(u.plan, x + dx, y + dy, false);
}

/* Platz für ein Gebäude an der getippten Kachel: mittig, sonst so verschoben, dass die Kachel noch darunter liegt. */
function platzUm(g, kx, ky) {
  const def = GEBAEUDE[g.typ], mx = Math.floor((def.b - 1) / 2), my = Math.floor((def.t - 1) / 2), orte = [];
  for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) orte.push([kx - dx, ky - dy, Math.abs(dx - mx) + Math.abs(dy - my)]);
  orte.sort((a, b) => a[2] - b[2]);
  let absage = null;
  for (const [x, y] of orte) {
    const p = planPasst(u.z, u.plan, g.id, x, y);
    if (p.ok) return { x, y };
    absage ||= p;
  }
  return { absage };
}

const wegGeht = (x, y) => { const f = baufeld(u.z); return x >= f.x0 && y >= f.y0 && x <= f.x1 && y <= f.y1 && !gebaeudeAuf(bild, x, y); };

/* Was eine Linie an ihren Kacheln tut. → Liste { x, y, ok, id? } */
function linienTeile(hand, zug) {
  const kacheln = linieKacheln(zug.ax, zug.ay, zug.bx, zug.by, 60);
  if (hand === 'weg') return kacheln.map(([x, y]) => ({ x, y, ok: wegGeht(x, y) }));
  if (hand === 'nehmen') {
    const aus = [], schon = new Set();
    for (const [x, y] of kacheln) {
      const g = gebaeudeAuf(bild, x, y);
      if (g && !schon.has(g.id) && g.typ !== 'forum' && !fest(gebaeudeVon(g.id))) { schon.add(g.id); aus.push({ x: g.x, y: g.y, b: GEBAEUDE[g.typ].b, t: GEBAEUDE[g.typ].t, ok: false, id: g.id }); }
      else if (!g && u.plan.wege[x + ',' + y] && wegGeht(x, y)) aus.push({ x, y, ok: false });
    }
    return aus;
  }
  const ids = offene().filter(g => g.typ === hand).sort((a, b) => (b.stufe || 1) - (a.stufe || 1) || a.id - b.id).map(g => g.id);
  return kacheln.map(([x, y]) => {
    const ok = ids.length > 0 && planPasst(u.z, u.plan, ids[0], x, y).ok;
    return ok ? { x, y, ok, id: ids.shift() } : { x, y, ok: false };
  });
}

function fuehreLinieAus(hand, zug) {
  const teile = linienTeile(hand, zug);
  aendere(() => {
    for (const k of teile) {
      if (hand === 'weg') { if (k.ok) planWeg(u.plan, k.x, k.y); }
      else if (hand === 'nehmen') { if (k.id) planSetze(u.plan, k.id, null); else planWeg(u.plan, k.x, k.y, false); }
      else if (k.ok) setzeGebaeude(k.id, k.x, k.y);
    }
  });
}

/* ------------------------------------------------------------------ Finger und Maus (von eingabe.js gerufen) */

const ziehbar = hand => hand === 'weg' || hand === 'nehmen' || !!GEBAEUDE[hand]?.ziehbar;

export const umbauGeste = {
  aktiv() { return umbauOffen(); },
  linienModus() { return umbauOffen() && ziehbar(u.hand); },
  ueberGeist(sx, sy) { return umbauOffen() && !ziehbar(u.hand) && !!gebaeudeBei(bild, sx, sy); },
  ziehtGerade() { return !!u?.zug; },
  greife() { return false; },

  beginne(sx, sy) {
    if (!umbauOffen() || u.fragt) return false;
    const k = kachelBei(sx, sy);
    if (ziehbar(u.hand)) { u.zug = { ax: k.x, ay: k.y, bx: k.x, by: k.y }; zeige(); return true; }
    const g = gebaeudeBei(bild, sx, sy);
    if (!g || fest(gebaeudeVon(g.id))) return false;             // leere Stelle: die Karte verschieben
    u.hand = null;
    u.gewaehlt = g.id;
    u.zug = { id: g.id, dx: k.x - g.x, dy: k.y - g.y, x: g.x, y: g.y, ok: true };
    zeige();
    return true;
  },

  ziehe(sx, sy) {
    if (!u?.zug) return;
    const k = kachelBei(sx, sy), g = u.zug;
    if (g.id === undefined) {
      if (k.x === g.bx && k.y === g.by) return;
      const l = linieKacheln(g.ax, g.ay, k.x, k.y, 60), [bx, by] = l[l.length - 1];
      g.bx = bx; g.by = by;
    } else {
      const def = GEBAEUDE[gebaeudeVon(g.id).typ], f = baufeld(u.z);
      const x = Math.min(f.x1 + 1 - def.b, Math.max(f.x0, k.x - g.dx)), y = Math.min(f.y1 + 1 - def.t, Math.max(f.y0, k.y - g.dy));
      if (x === g.x && y === g.y) return;
      g.x = x; g.y = y; g.ok = planPasst(u.z, u.plan, g.id, x, y).ok;
    }
    zeigeVorschau();
  },

  ende() {
    const g = u?.zug;
    if (!g) return;
    u.zug = null;
    if (g.id === undefined) fuehreLinieAus(u.hand, g);
    else if (!g.ok) melde(grundText(planPasst(u.z, u.plan, g.id, g.x, g.y)), 'schlecht', { schluessel: 'umbau' });
    else aendere(() => setzeGebaeude(g.id, g.x, g.y));
    if (u.hand && GEBAEUDE[u.hand] && !naechstes(u.hand)) u.hand = null;
    zeige();
  },

  abbrechen() { if (u?.zug) { u.zug = null; zeige(); } },

  tippe(sx, sy) {
    if (!umbauOffen() || u.fragt) return;
    const k = kachelBei(sx, sy), da = gebaeudeBei(bild, sx, sy);
    const sage = p => melde(grundText(p), 'schlecht', { schluessel: 'umbau' });
    if (u.hand === 'weg') {
      if (u.plan.wege[k.x + ',' + k.y]) aendere(() => planWeg(u.plan, k.x, k.y, false));
      else if (wegGeht(k.x, k.y)) aendere(() => planWeg(u.plan, k.x, k.y));
      else sage({ grund: gebaeudeAuf(bild, k.x, k.y) ? 'belegt' : 'ausserhalb' });
      return;
    }
    if (u.hand === 'nehmen') {
      if (da) inDieListe(da.id); else fuehreLinieAus('nehmen', { ax: k.x, ay: k.y, bx: k.x, by: k.y });
      return;
    }
    const inHand = u.hand ? naechstes(u.hand) : null;
    if (inHand || (u.gewaehlt !== null && !da)) {
      const g = inHand || gebaeudeVon(u.gewaehlt), p = platzUm(g, k.x, k.y);
      if (p.absage) { sage(p.absage); return; }
      aendere(() => setzeGebaeude(g.id, p.x, p.y));
      if (inHand && !naechstes(u.hand)) u.hand = null;
      zeige();
      return;
    }
    u.gewaehlt = da && da.id !== u.gewaehlt && !fest(gebaeudeVon(da.id)) ? da.id : null;
    zeige();
  },

  leisteOben() { return umbauOffen() && leiste ? leiste.getBoundingClientRect().top : Infinity; },
  hudUnten() { return 0; }
};

function inDieListe(id) {
  const g = gebaeudeVon(id);
  if (!g) return;
  if (g.typ === 'forum') { melde(text('umbau.forum-bleibt'), 'info', { schluessel: 'umbau' }); return; }
  if (fest(g)) { melde(grundText({ grund: 'fester-platz' }), 'info', { schluessel: 'umbau' }); return; }
  u.gewaehlt = null;
  aendere(() => planSetze(u.plan, id, null));
}

/* ------------------------------------------------------------------ Bild und Leiste */

/* Den Entwurf als Zustand zusammenstellen, den render-dorf.js zeichnen kann */
function stelleBild() {
  const gebaeude = [], amFinger = u.zug?.id;
  for (const g of u.z.gebaeude) {
    const [x, y] = ortVon(g.id);
    if (x !== null && g.id !== amFinger) gebaeude.push({ ...g, x, y });
  }
  Object.assign(bild, u.z, { gebaeude, wege: { ...u.plan.wege }, einwohner: [], rev: bild.rev + 1 });
}

function zeigeVorschau() {
  const teile = [], z = u.zug;
  if (z && z.id !== undefined) {
    const g = gebaeudeVon(z.id);
    teile.push({ typ: g.typ, stufe: g.stufe || 1, x: z.x, y: z.y, ok: z.ok });
  } else if (z) for (const k of linienTeile(u.hand, z)) teile.push({ typ: null, x: k.x, y: k.y, b: k.b || 1, t: k.t || 1, ok: k.ok });
  else if (u.gewaehlt !== null) {
    const g = gebaeudeVon(u.gewaehlt), [x, y] = ortVon(u.gewaehlt), def = GEBAEUDE[g.typ];
    if (x !== null) teile.push({ typ: null, x, y, b: def.b, t: def.t, ok: true });
  }
  ui.vorschau = { art: z && z.id === undefined && u.hand === 'nehmen' ? 'entfernen' : 'bauen', teile };
}

function baueLeiste() {
  if (!leiste) {
    const kopf = el('div', 'umbau-kopf'), worte = el('div', 'umbau-worte');
    leiste = el('div', 'umbau-leiste');
    leiste.setAttribute('role', 'toolbar');
    t = { titel: el('span', 'umbau-titel'), lage: el('span', 'umbau-lage') };
    worte.append(t.titel, t.lage);
    t.zurueck = knopf('umbau-knopf umbau-zurueck', text('umbau.zurueck'), null, () => {
      if (!u.frueher.length) return;
      u.plan = JSON.parse(u.frueher.pop());
      u.gewaehlt = null;
      merkeEntwurf(u.z, u.nr, u.plan);
      zeige();
    });
    t.rest = knopf('umbau-knopf umbau-rest', text('umbau.rest'), null, () => {
      if (u.gewaehlt !== null) { inDieListe(u.gewaehlt); return; }
      let r = null;
      aendere(() => { r = planRest(u.z, u.plan); });
      u.hand = null;
      if (r?.rest) melde(text('umbau.rest-fehlt', { zahl: r.rest }), 'schlecht');
      zeige();
    });
    t.zu = knopf('umbau-knopf umbau-zu', text('umbau.schliessen'), null, schliesseMitWort);
    t.ja = knopf('umbau-knopf umbau-ja knopf-haupt', text('umbau.uebernehmen'), null, uebernimm);
    kopf.append(worte, t.zurueck, t.rest, t.zu, t.ja);
    const reihe = el('div', 'umbau-reihe'), werkzeug = el('div', 'umbau-werkzeug');
    werkzeug.setAttribute('aria-label', text('umbau.werkzeug'));
    t.weg = werkzeugKarte('weg', 'weg');
    t.nehmen = werkzeugKarte('nehmen', 'abriss');
    werkzeug.append(t.weg, t.nehmen);
    t.liste = el('div', 'umbau-liste');
    t.liste.setAttribute('aria-label', text('umbau.liste'));
    t.karten = new Map();
    reihe.append(werkzeug, t.liste);
    leiste.append(kopf, reihe);
    leiste.addEventListener('pointerdown', e => e.stopPropagation());
    (document.querySelector('#ui .hud') || document.getElementById('ui')).appendChild(leiste);
  }
  t.karten.forEach(k => k.karte.remove());
  t.karten.clear();
  t.liste.scrollLeft = 0;
  leiste.classList.add('an');
  t.zu.hidden = !u.abbrechbar;
}

function werkzeugKarte(hand, symbol) {
  const k = el('button', 'umbau-karte umbau-werkzeug-karte');
  k.type = 'button';
  k.append(symbolBild(symbol, 32), el('span', 'umbau-karte-name', text('umbau.' + hand)));
  k.addEventListener('click', () => nimmInDieHand(hand));
  return k;
}

function nimmInDieHand(hand) { u.hand = u.hand === hand ? null : hand; u.gewaehlt = null; zeige(); }

/* Karten der Liste: je Typ eine, mit Anzahl. Nur ändern, was sich geändert hat (die Liste soll beim Tippen nicht springen). */
function zeigeKarten(liste) {
  const je = new Map();
  for (const g of liste) { if (!je.has(g.typ)) je.set(g.typ, []); je.get(g.typ).push(g); }
  for (const [typ, k] of t.karten) if (!je.has(typ)) { k.karte.remove(); t.karten.delete(typ); }
  const rang = typ => GRUPPEN.indexOf(GEBAEUDE[typ].gruppe);
  const reihe = [...je.keys()].sort((a, b) => rang(a) - rang(b) || GEBAEUDE[a].name.localeCompare(GEBAEUDE[b].name, 'de'));
  reihe.forEach((typ, i) => {
    let k = t.karten.get(typ);
    const stufe = naechstes(typ).stufe || 1;
    if (!k) {
      const karte = el('button', 'umbau-karte'), feld = el('span', 'umbau-karte-bild'), zahl = el('span', 'umbau-karte-zahl');
      karte.type = 'button';
      karte.dataset.typ = typ;
      karte.append(feld, el('span', 'umbau-karte-name', GEBAEUDE[typ].name), zahl);
      karte.addEventListener('click', () => nimmInDieHand(typ));
      t.karten.set(typ, k = { karte, feld, zahl, stufe: 0 });
    }
    if (k.stufe !== stufe) { k.stufe = stufe; k.feld.textContent = ''; k.feld.appendChild(gebaeudeBildEl(typ, stufe, 56, 36)); }
    setzeText(k.zahl, String(je.get(typ).length));
    setzeKlasse(k.karte, 'gewaehlt', u.hand === typ);
    k.karte.setAttribute('aria-pressed', String(u.hand === typ));
    if (t.liste.children[i] !== k.karte) t.liste.insertBefore(k.karte, t.liste.children[i] || null);
  });
}

function zeige() {
  if (!u) return;
  stelleBild();
  zeigeVorschau();
  const liste = offene(), p = planPruefe(u.z, u.plan, { trotzUeberfall: u.trotzUeberfall });
  zeigeKarten(liste);
  setzeText(t.titel, (u.titel ? u.titel + ' · ' : '') + (liste.length ? text('umbau.offen', { zahl: liste.length }) : text('umbau.fertig')));
  const name = GEBAEUDE[u.hand]?.name || (u.gewaehlt !== null ? GEBAEUDE[gebaeudeVon(u.gewaehlt).typ].name : '');
  setzeText(t.lage, u.hand === 'weg' ? text('umbau.tipp-weg') : u.hand === 'nehmen' ? text('umbau.tipp-nehmen')
    : u.hand ? text(ziehbar(u.hand) ? 'umbau.tipp-linie' : 'umbau.tipp-hand', { name })
    : u.gewaehlt !== null ? text('umbau.tipp-gewaehlt', { name })
    : p.grund === 'ueberfall' ? text('umbau.ueberfall')
    : !liste.length ? text('umbau.tipp-fertig') : !u.angefasst && u.hinweis ? u.hinweis : text('umbau.tipp-start'));
  setzeKlasse(t.weg, 'gewaehlt', u.hand === 'weg');
  setzeKlasse(t.nehmen, 'gewaehlt', u.hand === 'nehmen');
  setzeText(t.rest.querySelector('.knopf-text'), text(u.gewaehlt !== null ? 'umbau.in-liste' : 'umbau.rest'));
  setzeKlasse(t.rest, 'aus', u.gewaehlt === null && !liste.length);
  setzeKlasse(t.zurueck, 'aus', !u.frueher.length);
  setzeKlasse(t.ja, 'aus', !p.ok);
}

function schliesseMitWort() {
  if (!u || u.fragt) return;
  if (u.angefasst) melde(text('umbau.gemerkt'), 'gut');
  const zurueck = u.nr !== null;
  schliesse();
  if (zurueck) setzeUi({ menue: 'aufstellung' });
}

async function uebernimm() {
  if (!u || u.fragt) return;
  const p = planPruefe(u.z, u.plan, { trotzUeberfall: u.trotzUeberfall });
  if (!p.ok) {
    melde(p.grund === 'ueberfall' ? text('aufstellung.grund-ueberfall') : p.ablage.length ? text('aufstellung.grund-unvollstaendig', { offen: p.ablage.length }) : text('aufstellung.grund-kein-platz'), 'schlecht', { schluessel: 'umbau' });
    return;
  }
  const dieser = u;
  u.fragt = true;
  const ungemerkt = u.nr !== null && !dorfGemerkt(u.z);
  const ja = await rueckfrage({ frage: text('umbau.frage'), erklaerung: text('aufstellung.laden-text') + (ungemerkt ? ' ' + text('aufstellung.laden-ungemerkt') : ''), ja: text('umbau.uebernehmen'), nein: text('knopf.abbrechen'), gefahr: false });
  if (u !== dieser) return;
  u.fragt = false;
  if (!ja) return;
  merkeEntwurf(u.z, u.nr, u.plan);
  const r = uebernehmeEntwurf(u.z, u.nr, { trotzUeberfall: u.trotzUeberfall });
  if (!r.ok) { liesNeu(); return; }
  schliesse();
  meldeUmgestellt(r);
  dieser.beiFertig?.(r);
}

/** Meldung nach dem Umstellen; nennt Betriebe, die keine Straße mehr bekommen haben. */
export function meldeUmgestellt(r, name = '') {
  melde(name ? text('aufstellung.geladen', { name }) : text('umbau.steht'), 'gut');
  const ohne = [...new Set((r.strassen?.ohne || []).map(id => GEBAEUDE[spiel.z.gebaeude.find(g => g.id === id)?.typ]?.name).filter(Boolean))];
  if (ohne.length) melde(text('meldung.strassen-fehlt', { namen: ohne.slice(0, 3).join(', ') + (ohne.length > 3 ? ' …' : '') }), 'schlecht', { symbol: 'weg' });
}

/* Wird der Modus von außen beendet, schließt sich auch die Leiste (der Entwurf ist gemerkt). */
bus.an('ui-geaendert', () => { if (u && ui.modus !== 'umbau') schliesse(); });
if (typeof addEventListener === 'function') addEventListener('keydown', e => {
  if (!umbauOffen() || u.fragt || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key !== 'Escape') return;
  e.preventDefault();
  if (u.hand || u.gewaehlt !== null) { u.hand = null; u.gewaehlt = null; zeige(); } else if (u.abbrechbar) schliesseMitWort();
});
