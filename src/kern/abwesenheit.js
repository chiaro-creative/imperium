/* Während du weg warst (KONZEPT 14.7). Reine Spiellogik ohne Browser – läuft auch in Node.

   Kommt der Spieler nach mindestens ABWESENHEIT.abSekunden zurück, wird ein Viertel der Zeit nachgeholt (höchstens
   ABWESENHEIT.hoechstSekunden zählen, also bis zu 18.000 Takte = 30 Minuten Spielzeit). Nachgeholt wird mit ganz
   normalen Takten (kern/spiel.js spielTakt) – das Dorf arbeitet genau wie im Spiel. Während dieser Takte gibt
   istAbwesend(z) true zurück, und jede Stelle, an der etwas Schlimmes geschähe, fragt das mit einer Zeile ab
   (Liste und Regeln: doku/abwesenheit.md):
     - eine Frist (absoluter Takt) verschiebt sich je nachgeholtem Takt um 1, eine Frist in Tagen je Tag um 1
     - etwas Schlimmes, das neu entstehen würde (Überfall planen, unterwerfen, wegziehen …), entsteht nicht
     - ein Wert, der nur sinken kann (Loyalität), bleibt stehen

   Zustand im Spielstand (angelegt beim ersten Zugriff, alte Stände laden ohne ihn):
     z.abwesenheit = { weg }   weg = Zeitpunkt (ms seit 1970, Date.now()) beim Verstecken/Schließen der Seite oder null
   Ob gerade nachgeholt wird, steht NICHT im Spielstand (WeakMap unten) – ein gespeicherter Stand ist nie „abwesend“.

   Ereignis: 'abwesenheit' { takte, zeilen } nach dem Nachholen (nur wenn takte > 0). zeilen = fertige Sätze für das
   Fenster, die erste ist immer die Dauer, höchstens ABWESENHEIT.zeilen. */

import { TAKTE_PRO_SEKUNDE } from './konstanten.js';
import { TAKTE_PRO_TAG } from './zeit.js';
import { bus } from './bus.js';
import { spielTakt } from './spiel.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { WAREN } from '../daten/waren.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { volkDef } from '../daten/voelker.js';
import { text } from '../texte.js';
import { menge } from '../dorf/lager.js';
import { uebernahmeLaeuft } from '../dorf/uebernahme.js';

/** Die Zahlen (KONZEPT 14.7). */
export const ABWESENHEIT = {
  abSekunden: 5 * 60,          // kürzer weg: nichts nachholen
  hoechstSekunden: 2 * 3600,   // mehr zählt nicht
  anteil: 0.25,                // davon wird so viel Spielzeit nachgeholt
  zeilen: 6,                   // höchstens so viele Zeilen im Fenster (mit der Dauer)
  waren: 3,                    // „Hergestellt“: die größten Posten
  hergestelltAb: 5,            // weniger hergestellt zählt nicht als nennenswert
  fehlerHoechstens: 20         // so viele Fehler in Takten, dann bricht das Nachholen ab (wie die Spielschleife)
};

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);

/* Laufendes Nachholen je Spielstand: { boden (Zufriedenheit bei der Abreise), … }. Nicht im Spielstand. */
const laufend = new WeakMap();
let laufendeZahl = 0;

/** Wird für diesen Spielstand gerade nachgeholt? Nur dann true – ein gespeicherter Stand ist es nie. */
export function istAbwesend(z) { return !!z && typeof z === 'object' && laufend.has(z); }

/** Wird irgendwo gerade nachgeholt? (für die Bedienung: keine Meldungen und Töne in dieser Zeit) */
export function wirdNachgeholt() { return laufendeZahl > 0; }

/** Zufriedenheit beim Beginn des Nachholens – darunter fällt sie in dieser Zeit nicht (dorf/zufriedenheit.js).
    Außerhalb des Nachholens -Infinity. */
export function abreiseZufriedenheit(z) {
  const l = laufend.get(z);
  return l ? l.boden : -Infinity;
}

/** Eigener Teil des Spielstands, beim ersten Zugriff angelegt. */
export function stand(z) {
  if (!obj(z.abwesenheit)) z.abwesenheit = { weg: null };
  if (!zahl(z.abwesenheit.weg)) z.abwesenheit.weg = null;
  return z.abwesenheit;
}

/** Wie viele Takte werden für so viele Sekunden Abwesenheit nachgeholt? Unsinnige oder negative Werte → 0. */
export function takteFuer(sekundenWeg) {
  const A = ABWESENHEIT;
  if (!zahl(sekundenWeg) || sekundenWeg < A.abSekunden) return 0;
  return Math.floor(Math.min(sekundenWeg, A.hoechstSekunden) * A.anteil * TAKTE_PRO_SEKUNDE);
}

/** Merkt sich den Zeitpunkt, an dem die Seite versteckt oder geschlossen wird (vor dem Speichern aufrufen).
    Läuft gerade ein Nachholen in Stücken, wird es zuerst zu Ende gerechnet (sonst ginge der Rest verloren). */
export function merkeAbreise(z, jetztMs = Date.now()) {
  if (!obj(z)) return;
  const l = laufend.get(z);
  if (l && l.auftrag) l.auftrag.ende();
  if (!zahl(jetztMs)) return;
  stand(z).weg = jetztMs;
}

/** Der Spieler ist zurück: Wie viele Sekunden war er weg? Der gemerkte Zeitpunkt wird dabei verbraucht – wer zweimal
    hintereinander zurückkommt, bekommt die Zeit nur einmal. Uhr zurückgestellt oder kein Zeitpunkt → 0. */
export function rueckkehr(z, jetztMs = Date.now()) {
  if (!obj(z)) return 0;
  const s = stand(z), weg = s.weg;
  s.weg = null;
  if (!zahl(weg) || !zahl(jetztMs) || jetztMs < weg) return 0;
  return (jetztMs - weg) / 1000;
}

/** Läuft die Einführung (Kapitel 1 noch offen oder noch nicht begrüßt)? Dann wird nichts nachgeholt. */
export function imTutorial(z) {
  const st = z && z.statistik && z.statistik.bedienung;
  return !obj(st) || !st.begruesst || typeof st.tutorial === 'number';
}

/* Mitten in einem sichtbaren Kampf (Überfall oder Feldzug in der Phase 'gefecht') wird nichts nachgeholt. */
function imKampf(z) {
  const w = z.welt;
  return obj(w) && ((obj(w.ueberfall) && w.ueberfall.phase === 'gefecht') || (obj(w.feldzug) && w.feldzug.phase === 'gefecht'));
}

/** Kann jetzt nachgeholt werden? → { ok, grund?: 'tutorial' | 'kampf' | 'laeuft' | 'uebernahme' } */
export function kannNachholen(z) {
  if (!obj(z) || !obj(z.zeit)) return { ok: false, grund: 'kein-stand' };
  if (laufend.has(z)) return { ok: false, grund: 'laeuft' };
  if (uebernahmeLaeuft(z)) return { ok: false, grund: 'uebernahme' };
  if (imTutorial(z)) return { ok: false, grund: 'tutorial' };
  if (imKampf(z)) return { ok: false, grund: 'kampf' };
  return { ok: true };
}

/* ------------------------------------------------------------------ Mitschreiben, was geschieht */

const LAUSCHEN = ['gebaeude-fertig', 'einheit-ausgebildet', 'einwohner-zugezogen', 'tribut-erhalten', 'feldzug-heimgekehrt', 'spaeher-zurueck', 'gerodet'];

function produziert(z) {
  const p = z.statistik && z.statistik.produktion, aus = {};
  for (const teil of ['erzeugt', 'geerntet']) {
    const t = p && p[teil];
    if (obj(t)) for (const ware in t) if (zahl(t[ware])) aus[ware] = (aus[ware] || 0) + t[ware];
  }
  return aus;
}

function plus(ziel, schluessel, n = 1) { ziel[schluessel] = (ziel[schluessel] || 0) + n; }

/** Beginnt das Nachholen von sekundenWeg Sekunden Abwesenheit. → Auftrag oder null (nichts nachzuholen).
    Auftrag: { takte (gesamt), rest (noch offen), schritt(n) (rechnet höchstens n Takte, → true wenn fertig),
               ende() (rechnet den Rest, beendet, → { takte, zeilen, symbole, nennenswert, teile }) }
    Solange der Auftrag läuft, ist istAbwesend(z) true. Für das Handy: schritt() in Stücken (ui/abwesenheit.js). */
export function beginneNachholen(z, sekundenWeg) {
  const takte = takteFuer(sekundenWeg);
  if (takte <= 0 || !kannNachholen(z).ok) return null;
  const s = z.zufriedenheit;
  const info = { boden: obj(s) && zahl(s.wert) ? s.wert : -Infinity, auftrag: null };
  const teile = { sekunden: sekundenWeg, gebaut: {}, ausgebaut: {}, forum: null, ausgebildet: {}, zugezogen: 0, tribut: {},
    heim: false, spaeher: 0, gerodet: 0 };
  const vorher = produziert(z);
  const ab = LAUSCHEN.map(name => bus.an(name, d => merke(name, d || {})));
  function merke(name, d) {
    if (!laufend.has(z)) return;
    if (name === 'gebaeude-fertig' && d.gebaeude) {
      if (d.art === 'bau') plus(teile.gebaut, d.gebaeude.typ);
      else if (d.art === 'ausbau') {
        if (d.gebaeude.typ === 'forum') teile.forum = z.forum.stufe;
        else plus(teile.ausgebaut, d.gebaeude.typ);
      }
    }
    else if (name === 'einheit-ausgebildet' && d.einheit) plus(teile.ausgebildet, d.einheit);
    else if (name === 'einwohner-zugezogen') teile.zugezogen++;
    else if (name === 'tribut-erhalten' && obj(d.waren)) for (const w in d.waren) plus(teile.tribut, w, d.waren[w]);
    else if (name === 'feldzug-heimgekehrt') teile.heim = true;
    else if (name === 'spaeher-zurueck') teile.spaeher++;
    else if (name === 'gerodet') teile.gerodet++;
  }

  let rest = takte, gemacht = 0, fehler = 0, fertig = null;
  laufend.set(z, info);
  laufendeZahl++;

  const auftrag = {
    takte,
    get rest() { return rest; },
    schritt(n) {
      if (fertig) return true;
      for (let i = 0; i < n && rest > 0; i++) {
        try { spielTakt(z); }
        catch (f) {
          console.error(f);
          if (++fehler >= ABWESENHEIT.fehlerHoechstens) { rest = 0; break; }
        }
        rest--; gemacht++;
      }
      return rest <= 0;
    },
    ende() {
      if (fertig) return fertig;
      auftrag.schritt(rest);
      for (const a of ab) a();
      laufend.delete(z);
      laufendeZahl--;
      const nach = produziert(z), hergestellt = {};
      for (const w in nach) if (nach[w] - (vorher[w] || 0) > 0) hergestellt[w] = Math.round(nach[w] - (vorher[w] || 0));
      teile.hergestellt = hergestellt;
      const f = z.welt && z.welt.feldzug;
      teile.wartet = obj(f) && f.phase === 'hin' && z.zeit.takt >= f.ankunft ? f.ziel : null;
      teile.essenAus = ['brot', 'fisch', 'weizen'].every(w => menge(z, w) < 1);   // nichts mehr zu essen: der Spieler soll es gleich sehen
      fertig = { takte: gemacht, ...zeilenAus(teile, gemacht), teile };
      bus.melde('abwesenheit', { takte: fertig.takte, zeilen: fertig.zeilen.slice() });
      return fertig;
    }
  };
  info.auftrag = auftrag;
  return auftrag;
}

/** Holt sekundenWeg Sekunden Abwesenheit auf einmal nach. → { takte, zeilen, nennenswert, teile }
    takte = nachgeholte Takte (0: nichts nachgeholt – zu kurz, unsinnige Zeit, Tutorial oder mitten im Kampf),
    zeilen = höchstens sechs fertige Sätze (die erste ist die Dauer; leer, wenn takte 0), symbole = je Zeile ein
    Symbolname (grafik/symbole.js),
    nennenswert = false, wenn außer der Dauer nichts zu sagen ist (dann kein Fenster). */
export function holeNach(z, sekundenWeg) {
  const a = beginneNachholen(z, sekundenWeg);
  if (!a) return { takte: 0, zeilen: [], symbole: [], nennenswert: false, teile: null };
  return a.ende();
}

/* ------------------------------------------------------------------ Zeilen für das Fenster */

function dauerText(sekunden) {
  const min = Math.max(1, Math.round(sekunden / 60));
  if (min < 60) return text('abw.minuten', { n: min });
  const h = Math.floor(min / 60), m = min % 60;
  return m ? text('abw.stunden-minuten', { h, m }) : text('abw.stunden', { h });
}

function spielzeitText(takte) {
  const min = Math.max(1, Math.round(takte / (60 * TAKTE_PRO_SEKUNDE)));
  const tage = Math.floor(takte / TAKTE_PRO_TAG);
  return tage >= 1 ? text(tage === 1 ? 'abw.spielzeit-tag' : 'abw.spielzeit-tage', { min, tage }) : text('abw.minuten', { n: min });
}

const anzahl = (n, name) => (n > 1 ? n + ' × ' : '') + name;
const liste = teile => teile.join(', ');
const warenListe = waren => liste(Object.keys(waren).sort((a, b) => waren[b] - waren[a] || (a < b ? -1 : 1))
  .map(w => waren[w] + ' ' + (WAREN[w]?.name || w)));

function zeilenAus(t, takte) {
  const A = ABWESENHEIT, kandidaten = [];
  const gebaut = Object.keys(t.gebaut).map(typ => anzahl(t.gebaut[typ], GEBAEUDE[typ]?.name || typ));
  for (const typ in t.ausgebaut) gebaut.push(text('abw.ausgebaut', { name: anzahl(t.ausgebaut[typ], GEBAEUDE[typ]?.name || typ) }));
  if (t.forum) gebaut.push(text('abw.forum', { stufe: t.forum }));
  if (t.wartet) kandidaten.push(['armee', text('abw.wartet', { volk: volkDef(t.wartet)?.name || t.wartet })]);
  if (t.essenAus) kandidaten.push(['brot', text('abw.essen-aus')]);
  if (gebaut.length) kandidaten.push(['hammer', text('abw.gebaut', { liste: liste(gebaut) })]);
  const her = t.hergestellt || {}, summe = Object.values(her).reduce((a, b) => a + b, 0);
  if (summe >= A.hergestelltAb) {
    const gross = Object.keys(her).sort((a, b) => her[b] - her[a] || (a < b ? -1 : 1)).slice(0, A.waren);
    const auswahl = {};
    for (const w of gross) auswahl[w] = her[w];
    kandidaten.push([gross[0], text('abw.hergestellt', { liste: warenListe(auswahl) })]);
  }
  const ausgebildet = Object.keys(t.ausgebildet).map(id => {
    const e = EINHEITEN[id], n = t.ausgebildet[id];
    return n + ' ' + (n > 1 ? e?.mehrzahl || e?.name || id : e?.name || id);
  });
  if (ausgebildet.length) kandidaten.push(['armee', text('abw.ausgebildet', { liste: liste(ausgebildet) })]);
  if (t.zugezogen) kandidaten.push(['einwohner', text(t.zugezogen === 1 ? 'abw.zugezogen-1' : 'abw.zugezogen', { zahl: t.zugezogen }), 'zugezogen']);
  if (Object.keys(t.tribut).length) kandidaten.push(['weltkarte', text('abw.tribut', { liste: warenListe(t.tribut) })]);
  if (t.heim) kandidaten.push(['armee', text('abw.heim'), 'heim']);
  if (t.spaeher) kandidaten.push(['weltkarte', text('abw.spaeher'), 'spaeher']);
  if (t.gerodet) kandidaten.push(['holz', text('abw.gerodet'), 'gerodet']);
  /* Mehr als in das Fenster passt: zuerst fällt Kleines weg (gerodet, Späher, Heimkehr), dann der Zuzug */
  for (const art of ['gerodet', 'spaeher', 'heim', 'zugezogen']) {
    if (kandidaten.length < A.zeilen) break;
    const i = kandidaten.findIndex(k => k[2] === art);
    if (i >= 0) kandidaten.splice(i, 1);
  }
  const alle = [['zeit', text('abw.dauer', { weg: dauerText(t.sekunden), spiel: spielzeitText(takte) })], ...kandidaten].slice(0, A.zeilen);
  return { zeilen: alle.map(k => k[1]), symbole: alle.map(k => k[0]), nennenswert: kandidaten.length > 0 };
}
