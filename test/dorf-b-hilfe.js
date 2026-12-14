/* Helfer für die Tests von Dorf B (wege, einwohner, zufriedenheit, auftraege). Enthält selbst keine Tests. */

import { neuerZustand, erzeugeGebaeude, erzeugeEinwohner, geaendert } from '../src/kern/zustand.js';
import { gebaeudeAuf, begehbar, inKarte, kachelVon } from '../src/kern/raster.js';
import { KACHEL } from '../src/kern/konstanten.js';
import { TAKTE_PRO_TAG } from '../src/kern/zeit.js';
import { bus } from '../src/kern/bus.js';
import { GEBAEUDE } from '../src/daten/gebaeude.js';

/** Karte ganz ohne Gebäude, Wege und Einwohner (für die Wegsuche). */
export function leereKarte() {
  const z = neuerZustand();
  z.gebaeude = []; z.wege = {}; z.einwohner = [];
  geaendert(z);
  return z;
}

/** Fertiges Gebäude ohne Kosten hinstellen. */
export function stelle(z, typ, x, y) { return erzeugeGebaeude(z, typ, x, y, 'aktiv'); }

/** Straße von Kachel zu Kachel (waagerecht oder senkrecht). */
export function strasse(z, x0, y0, x1, y1) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) z.wege[x + ',' + y] = 1;
  geaendert(z);
}

/** Neuer Einwohner mitten auf einer Kachel. */
export function einwohnerAuf(z, kx, ky) { return erzeugeEinwohner(z, kx * KACHEL + KACHEL / 2, ky * KACHEL + KACHEL / 2); }

/** Stellt die Uhr: Tag seit Spielbeginn und Tageszeit 0 … 1 (ab 0,75 Nacht). */
export function stelleUhr(z, tag, tageszeit = 0.25) { z.zeit.takt = Math.round((tag + tageszeit) * TAKTE_PRO_TAG); }

/** Tiefe Kopie über JSON – genau das, was Speichern und Laden mit dem Zustand macht. */
export function kopie(z) { return JSON.parse(JSON.stringify(z)); }

/** Sammelt Ereignisse des Busses, solange fn läuft. → [ { name, daten } ] */
export function lausche(namen, fn) {
  const liste = [], ab = [];
  for (const name of namen) ab.push(bus.an(name, daten => liste.push({ name, daten })));
  try { fn(); } finally { for (const a of ab) a(); }
  return liste;
}

/** Prüft, dass g.arbeiter, e.arbeit und e.rolle zusammenpassen. Gibt die Fehler als Texte zurück (leer = alles stimmt). */
export function unstimmig(z) {
  const fehler = [];
  const nachId = new Map(z.einwohner.map(e => [e.id, e]));
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ], liste = g.arbeiter || [];
    if (new Set(liste).size !== liste.length) fehler.push(g.typ + ' ' + g.id + ': Arbeiter doppelt');
    if (liste.length > (def.arbeitsplaetze || 0)) fehler.push(g.typ + ' ' + g.id + ': zu viele Arbeiter');
    if (liste.length && (g.status !== 'aktiv' || g.an === false)) fehler.push(g.typ + ' ' + g.id + ': Arbeiter trotz ' + (g.an === false ? 'Pause' : g.status));
    for (const id of liste) {
      const e = nachId.get(id);
      if (!e) fehler.push(g.typ + ' ' + g.id + ': Arbeiter ' + id + ' gibt es nicht');
      else if (e.rolle !== 'arbeiter' || e.arbeit !== g.id) fehler.push(g.typ + ' ' + g.id + ': Einwohner ' + id + ' ist ' + e.rolle + ' mit Arbeit ' + e.arbeit);
    }
  }
  for (const e of z.einwohner) {
    if (e.rolle === 'arbeiter') {
      const g = z.gebaeude.find(g => g.id === e.arbeit);
      if (!g) fehler.push('Einwohner ' + e.id + ': Arbeitsplatz ' + e.arbeit + ' gibt es nicht');
      else if (!g.arbeiter.includes(e.id)) fehler.push('Einwohner ' + e.id + ': steht nicht in der Liste von ' + g.typ);
    } else if (e.arbeit != null) fehler.push('Einwohner ' + e.id + ' (' + e.rolle + ') hat noch Arbeit ' + e.arbeit);
  }
  return fehler;
}

/** Prüft die Orte aller Einwohner: auf der Karte, und wer sichtbar ist, steht auf einer begehbaren Kachel.
    Gibt die Fehler als Texte zurück. */
/* Felder sind flach: Ihr eigener Arbeiter darf hinein (Feldarbeit im Feld, nicht am Zaun). Wer gerade aus einem Feld
   hinausgeht (Feierabend, Feld pausiert), darf ebenfalls noch darin stehen. */
function imEigenenFeld(z, e, kx, ky) {
  const g = gebaeudeAuf(z, kx, ky);
  if (!g || !GEBAEUDE[g.typ].feld) return false;
  return e.arbeit === g.id || (e.ziel && e.ziel.art === 'feld' && e.ziel.g === g.id) || !!e.pfad;
}

export function falschStehende(z) {
  const fehler = [];
  for (const e of z.einwohner) {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) { fehler.push('Einwohner ' + e.id + ': kein Ort'); continue; }
    const kx = kachelVon(e.x), ky = kachelVon(e.y);
    if (!inKarte(kx, ky)) fehler.push('Einwohner ' + e.id + ' außerhalb der Karte bei ' + kx + ',' + ky);
    else if (e.sichtbar && !begehbar(z, kx, ky) && !imEigenenFeld(z, e, kx, ky)) {
      fehler.push('Einwohner ' + e.id + ' (' + e.rolle + ', ' + e.aktion + ') steht in ' + gebaeudeAuf(z, kx, ky).typ + ' bei ' + kx + ',' + ky + ' Takt ' + z.zeit.takt);
    }
  }
  return fehler;
}

/** Kleines Dorf wie nach den ersten Spielminuten: Startaufstellung plus die ersten Betriebe und eine Taverne. */
export function kleinesDorf() {
  const z = neuerZustand();
  stelle(z, 'holzfaeller', 17, 30);
  stelle(z, 'muehle', 28, 31);
  stelle(z, 'baeckerei', 31, 31);
  stelle(z, 'saegewerk', 17, 21);
  stelle(z, 'taverne', 23, 30);
  const feld = stelle(z, 'weizenfeld', 21, 19);
  feld.feld = { gesaet: true, wuchs: 0, rest: 0 };
  z.lager.weizen = 80; z.lager.mehl = 20;
  return z;
}

/** Großes Dorf für die Leistungsmessung: Forum 3, etwa 120 Gebäude, 80 Einwohner (davon 8 Soldaten). */
export function grossesDorf(gebaeudeZahl = 120, einwohnerZahl = 80) {
  const z = neuerZustand();
  z.forum.stufe = 3;
  z.einwohner = [];
  for (const ware of ['holz', 'stein', 'weizen', 'mehl', 'brot', 'ton', 'trauben', 'most', 'oliven', 'eisenerz', 'eisen', 'bretter']) z.lager[ware] = 150;
  z.lager.brot = 400;
  geaendert(z);
  for (let x = 13; x <= 38; x++) z.wege[x + ',' + 28] = 1;
  for (let y = 13; y <= 38; y++) z.wege['26,' + y] = 1;
  const reihe = [];
  const nimm = (typ, n) => { for (let i = 0; i < n; i++) reihe.push(typ); };
  nimm('haus', 12); nimm('lager', 1); nimm('taverne', 2); nimm('marktplatz', 1); nimm('kaserne', 1); nimm('wachturm', 2);
  for (const typ of ['weizenfeld', 'weizenfeld', 'weizenfeld', 'weinberg', 'olivenhain', 'muehle', 'baeckerei', 'baeckerei', 'saegewerk', 'saegewerk',
    'holzfaeller', 'holzfaeller', 'steinmetz', 'ziegelei', 'kelterei', 'lehmgrube', 'mine', 'oelpresse', 'schmelze', 'schmied', 'bogner',
    'muehle', 'holzfaeller', 'steinbruch', 'steinbruch', 'saegewerk', 'brunnen', 'brunnen']) reihe.push(typ);
  /* Jedes Gebäude an die erste Stelle, an der es passt. Unter jedem Gebäude bleibt eine Kachel als Gasse frei
     (dort ist die Tür), links und rechts dürfen Gebäude aneinanderstoßen. */
  const gasse = new Set();
  for (const typ of reihe) {
    const def = GEBAEUDE[typ];
    let ort = null;
    for (let y = 14; y + def.t <= 38 && !ort; y++) for (let x = 13; x + def.b <= 39 && !ort; x++) {
      let frei = true;
      for (let dy = 0; dy <= def.t && frei; dy++) for (let dx = 0; dx < def.b; dx++) {
        const k = (x + dx) + ',' + (y + dy);
        if (gebaeudeAuf(z, x + dx, y + dy) || (dy < def.t && (z.wege[k] || gasse.has(k)))) { frei = false; break; }
      }
      if (frei) ort = [x, y];
    }
    if (!ort) continue;
    const g = stelle(z, typ, ort[0], ort[1]);
    for (let dx = 0; dx < def.b; dx++) gasse.add((g.x + dx) + ',' + (g.y + def.t));
    if (typ === 'haus') g.stufe = 2;
    if (def.feld) g.feld = { gesaet: true, wuchs: 0, rest: 0 };
  }
  /* Palisade am oberen Rand mit Tor, dann kleine Deko auf freien Kacheln, bis die Zahl stimmt */
  for (let px = 12; px <= 39 && z.gebaeude.length < gebaeudeZahl; px++) stelle(z, px === 26 ? 'tor' : 'palisade', px, 12);
  const deko = ['zypresse', 'busch', 'blumenbeet', 'bank'];
  for (let i = 0; i < 400 && z.gebaeude.length < gebaeudeZahl; i++) {
    const px = 13 + (i * 7) % 26, py = 38 - Math.floor(i / 26) % 25;
    if (!gebaeudeAuf(z, px, py) && !z.wege[px + ',' + py] && !gasse.has(px + ',' + py)) stelle(z, deko[i % 4], px, py);
  }
  for (let i = 0; i < einwohnerZahl; i++) {
    const e = einwohnerAuf(z, 14 + (i % 24), 28);
    if (i >= einwohnerZahl - 8) { e.rolle = 'soldat'; e.einheit = i % 2 ? 'wache' : 'bogenschuetze'; }
  }
  geaendert(z);
  return z;
}
