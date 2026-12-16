/* Einwohner: Tagesablauf, Bewegung, Arbeitsverteilung, Wohnungen, Zuzug und Wegzug. Vertrag: ARCHITEKTUR.md 5.4.

   So ist die Datei aufgebaut:
     1  Merker       – was sich aus dem Zustand neu ausrechnen lässt (Türen, Treffpunkte, Wachposten …),
                       wird je Zustand gemerkt und erneuert, sobald sich am Dorf etwas ändert.
     2  Abgleich     – jeden Takt: g.arbeiter, e.arbeit, e.rolle und e.heim stimmig halten, freie Stellen besetzen;
                       einmal am Tag tauschen Arbeiter die Wohnung, wenn sie dann näher am Betrieb wohnen.
     3  Zuzug/Wegzug
     4  Gehen        – ein Stück je Takt entlang des gemerkten Wegs.
     5  Entschlüsse  – was eine Figur als Nächstes tut (je nach Rolle und Tageszeit).
     6  Ankunft      – was am Ziel passiert.

   Jeder Einwohner trägt dafür ein paar eigene Felder im Zustand (alles einfache Werte, wird gespeichert):
     pfad   Kacheln des Wegs als flache Liste [x0, y0, x1, y1 …] oder null (steht / ist in einem Gebäude)
     pi     Stelle in pfad, zu der er gerade läuft
     ziel   { art, g, x, y, r } – wohin er will: art sagt, was am Ziel passiert, g = Gebäude-ID, x/y = Punkt in Weltpixeln
     bis    Takt, bis zu dem er bleibt, wo er ist (danach folgt der nächste Entschluss)
     drin   ID des Gebäudes, in dem er gerade ist (dann sichtbar = false), sonst null
     wach   Takt, an dem er morgens aufsteht · versatz  sein Zufallsanteil für Feierabend und Heimweg (0 … 1)
     mit    Ware, die er auf dem Rückweg vom Lager trägt · fort  true = zieht gerade weg
     rev, stand   woran er merkt, dass umgebaut wurde bzw. dass sich Rolle oder Arbeitsplatz geändert haben

   Die Wirtschaft hängt nicht von Laufwegen ab: Ein Arbeiter zählt ab der Zuteilung (g.arbeiter).
   Träger sind nur fürs Auge, das Lager ändert sich durch sie nicht.
   Zufall nur über zufall(z), Zeit nur über z.zeit.takt – so läuft ein geladener Spielstand genau gleich weiter. */

import { KACHEL, KARTE, UNTEN, LINKS, RECHTS, OBEN } from '../kern/konstanten.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { REGELN } from '../daten/regeln.js';
import { VOLK } from '../daten/volk.js';
import { bus } from '../kern/bus.js';
import { zufall, zufallGanz } from '../kern/zufall.js';
import { erzeugeEinwohner } from '../kern/zustand.js';
import { tuer, kachelVon, gebaeudeMitte, gebaeudeAuf } from '../kern/raster.js';
import { findeWegFlach, erreichbar, istBegehbar, istStrasse } from './wege.js';
import { betriebZustand, feldZustand } from './produktion.js';
import { menge } from './lager.js';
import { pflegeFeste } from './zuweisung.js';
import { passt } from '../daten/staerken.js';
import { istAbwesend } from '../kern/abwesenheit.js';   // Während du weg warst (KONZEPT 14.7)

const K = KACHEL, H = KACHEL / 2, TPT = TAKTE_PRO_TAG;

/* ================================================================== 1  Merker */

const merker = new WeakMap();

/* Kennzahl des Dorfes: ändert sich, sobald ein Gebäude dazukommt, wegfällt, umzieht, fertig wird oder pausiert. */
function kennzahl(z) {
  let h = (z.rev | 0) ^ (z.gebaeude.length << 12) ^ (z.forum.stufe << 24);
  for (const g of z.gebaeude) {
    h = (Math.imul(h, 31) + g.id * 7 + g.x * 131 + g.y * 1031 + (g.status || 'aktiv').charCodeAt(1) * 5 + (g.an === false ? 3 : 0) + (g.stufe || 1) * 11) | 0;
  }
  return h;
}

const inBetrieb = g => g.status === 'aktiv' || g.status === 'ausbau';

/* Alles, was sich aus den Gebäuden ableiten lässt. */
function dorf(z) {
  const zahl = kennzahl(z);
  let d = merker.get(z);
  if (d && d.zahl === zahl) return d;
  d = {
    zahl,
    nachId: new Map(),       // Gebäude-ID → Gebäude
    haus: new Map(),         // Haus-ID → Wohnplätze
    plaetze: 0,              // Wohnplätze gesamt
    wohnFrei: 0,             // freie Wohnplätze (pflegt verteileWohnungen)
    wohnNeu: true,           // Wohnungen müssen neu verteilt werden
    lager: [], tavernen: [], kaserne: null, forum: null,
    baustellen: [],          // Gebäude im Bau (dort helfen Freie mit – nur fürs Auge)
    zugang: new Map(),       // Gebäude-ID → Punkt vor der Tür oder null
    feldrand: new Map(),     // Feld-ID → Stellen am Rand
    treff: null, posten: null, rand: undefined,
    ew: new Map()            // Einwohner-ID → Einwohner (je Takt neu gefüllt)
  };
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    d.nachId.set(g.id, g);
    if (g.typ === 'forum') d.forum = g;
    if (g.status === 'bau') { d.baustellen.push(g); continue; }
    if (def.wohnplaetze) {
      const n = def.wohnplaetze[Math.min(g.stufe || 1, def.wohnplaetze.length) - 1] || 0;
      d.haus.set(g.id, n);
      d.plaetze += n;
    }
    if (!inBetrieb(g)) continue;
    if (def.lager) d.lager.push(g);
    if (g.typ === 'taverne') d.tavernen.push(g);
    if (g.typ === 'kaserne') d.kaserne = g;
  }
  /* Träger gehen zu einem Lagerhaus; nur wenn es keins gibt, ins Forum (das auch Lagerplatz hat). */
  const lagerhaeuser = d.lager.filter(g => g.typ === 'lager');
  if (lagerhaeuser.length) d.lager = lagerhaeuser;
  merker.set(z, d);
  return d;
}

/* Punkt vor der Tür eines Gebäudes (Weltpixel) – oder, wenn die Tür verbaut ist, vor der nächsten freien Seite.
   null = rundum zugebaut. */
function zugang(z, d, g) {
  let p = d.zugang.get(g.id);
  if (p !== undefined) return p;
  const def = GEBAEUDE[g.typ], t = tuer(g);
  p = null;
  if (istBegehbar(z, t.kx, t.ky)) p = { x: t.x, y: t.y };
  else {
    let naechste = Infinity;
    for (const s of ringsum(z, g, def)) {
      const a = Math.abs(s.x - t.x) + Math.abs(s.y - t.y);
      if (a < naechste) { naechste = a; p = { x: s.x, y: s.y }; }
    }
  }
  d.zugang.set(g.id, p);
  return p;
}

/* Begehbare Stellen direkt an den vier Seiten einer Grundfläche (ohne Ecken): Punkt nah am Gebäude, Blick zum Gebäude. */
function ringsum(z, g, def) {
  const aus = [];
  for (let dx = 0; dx < def.b; dx++) {
    if (istBegehbar(z, g.x + dx, g.y + def.t)) aus.push({ x: (g.x + dx) * K + H, y: (g.y + def.t) * K + 7, r: OBEN });
    if (istBegehbar(z, g.x + dx, g.y - 1)) aus.push({ x: (g.x + dx) * K + H, y: g.y * K - 9, r: UNTEN });
  }
  for (let dy = 0; dy < def.t; dy++) {
    if (istBegehbar(z, g.x - 1, g.y + dy)) aus.push({ x: g.x * K - 8, y: (g.y + dy) * K + H + 4, r: RECHTS });
    if (istBegehbar(z, g.x + def.b, g.y + dy)) aus.push({ x: (g.x + def.b) * K + 8, y: (g.y + dy) * K + H + 4, r: LINKS });
  }
  return aus;
}

function feldrand(z, d, g) {
  let liste = d.feldrand.get(g.id);
  if (!liste) { liste = ringsum(z, g, GEBAEUDE[g.typ]); d.feldrand.set(g.id, liste); }
  return liste;
}

/* Liegt der Punkt auf einer begehbaren Kachel? */
const frei = (z, x, y) => istBegehbar(z, kachelVon(x), kachelVon(y));

/* Das Feld mit dieser ID, wenn der Punkt (Weltpixel) auf seiner Grundfläche liegt – sonst null.
   Felder sind flach: Ihr Arbeiter darf hinein (für alle anderen bleiben sie gesperrt). */
function feldBei(d, id, x, y) {
  const g = id != null ? d.nachId.get(id) : null, def = g && GEBAEUDE[g.typ];
  if (!def || !def.feld || g.status === 'bau') return null;
  return x >= g.x * K && x < (g.x + def.b) * K && y >= g.y * K && y < (g.y + def.t) * K ? g : null;
}

/* Steht er gerade in seinem eigenen Feld (sichtbar, nicht in einem Haus)? → das Feld oder null */
const imEigenenFeld = (d, e) => (e.drin == null && e.rolle === 'arbeiter' ? feldBei(d, e.arbeit, e.x, e.y) : null);

/* Das Feld auf einer (sonst gesperrten) Kachel – oder null. */
function feldAuf(z, d, kx, ky) {
  if (istBegehbar(z, kx, ky)) return null;
  const g = gebaeudeAuf(z, kx, ky);
  return g && GEBAEUDE[g.typ].feld && g.status !== 'bau' ? g : null;
}

/* Kacheln rund um ein Feld, über die man hinein- und hinausgeht, die nächsten zuerst. */
function feldEingaenge(z, d, g, x, y) {
  return feldrand(z, d, g)
    .map(s => [kachelVon(s.x), kachelVon(s.y), ((kachelVon(s.x) * K + H - x) ** 2) + ((kachelVon(s.y) * K + H - y) ** 2)])
    .sort((a, b) => a[2] - b[2]);
}

/* Weg als flache Kachelliste von (x, y) zum Ziel. Wie findeWegFlach, nur dass Felder betreten werden dürfen:
   Wer in einem Feld steht, geht geradewegs zur nächsten Kachel am Rand hinaus; liegt das Ziel in einem Feld
   (Feldarbeit), geht es bis an den Rand und dann geradewegs hinein; innerhalb desselben Felds geradeaus. */
function planeWeg(z, d, x, y, ziel) {
  const kx = kachelVon(x), ky = kachelVon(y), zx = kachelVon(ziel.x), zy = kachelVon(ziel.y);
  const hier = feldAuf(z, d, kx, ky);
  const dort = ziel.art === 'feld' ? feldBei(d, ziel.g, ziel.x, ziel.y) : null;
  if (!hier && !dort) return findeWegFlach(z, kx, ky, zx, zy);
  if (hier && hier === dort) return [kx, ky, zx, zy];
  const von = hier ? feldEingaenge(z, d, hier, x, y).slice(0, 4) : [[kx, ky]];
  const nach = dort ? feldEingaenge(z, d, dort, ziel.x, ziel.y).slice(0, 4) : [[zx, zy]];
  for (const a of von) for (const b of nach) {
    const pfad = findeWegFlach(z, a[0], a[1], b[0], b[1]);
    if (!pfad) continue;
    if (hier) pfad.unshift(kx, ky);
    if (dort) pfad.push(zx, zy);
    return pfad;
  }
  return null;
}

/* Steht an dieser Stelle schon jemand – oder ist jemand dorthin unterwegs? */
function besetztVon(z, e, x, y) {
  for (const a of z.einwohner) {
    if (a === e || !a.sichtbar) continue;
    const ax = a.pfad && a.ziel ? a.ziel.x : a.x, ay = a.pfad && a.ziel ? a.ziel.y : a.y;
    if (Math.abs(ax - x) < 11 && Math.abs(ay - y) < 7) return true;
  }
  return false;
}

/* Stellen rund um einen Punkt, an denen man sich aufstellen kann (Weltpixel; die erste ist der Punkt selbst). */
const RUNDUM = [[0, 0], [13, 0], [-13, 0], [7, 9], [-7, 9], [7, -9], [-7, -9], [0, 13], [20, 9], [-20, 9], [0, -13], [26, 0], [-26, 0]];

/* Sucht bei (x, y) eine begehbare Stelle, an der noch niemand steht – damit Figuren nicht ineinander stehen.
   Ist alles voll, bleibt es bei (x, y). */
function freierPlatz(z, e, x, y) {
  const s = seite(e);
  for (const [dx, dy] of RUNDUM) {
    const px = x + dx * s, py = y + dy;
    if (frei(z, px, py) && !besetztVon(z, e, px, py)) return { x: px, y: py };
  }
  return { x, y };
}

/* Treffpunkte für die Freizeit, nach Art sortiert: { marktplatz: [{x, y}], forum: […], … } */
function treffpunkte(z, d) {
  if (d.treff) return d.treff;
  const t = { marktplatz: [], forum: [], taverne: [], brunnen: [], bank: [], tafel: [], strasse: [] };
  const rein = (art, kx, ky) => { if (istBegehbar(z, kx, ky)) t[art].push({ x: kx * K + H, y: ky * K + H }); };
  for (const g of z.gebaeude) {
    if (!inBetrieb(g)) continue;
    const def = GEBAEUDE[g.typ];
    if (g.typ === 'marktplatz') {
      for (let dy = 0; dy < def.t; dy++) for (let dx = 0; dx < def.b; dx++) rein('marktplatz', g.x + dx, g.y + dy);
    } else if (g.typ === 'forum') {
      for (let dx = -1; dx <= def.b; dx++) rein('forum', g.x + dx, g.y + def.t);
    } else if (g.typ === 'taverne') {
      for (let dx = -1; dx <= def.b; dx++) rein('taverne', g.x + dx, g.y + def.t);
    } else if (g.typ === 'brunnen' || g.typ === 'bank') {
      for (const s of ringsum(z, g, def)) if (s.r !== UNTEN) t[g.typ].push({ x: s.x, y: s.r === OBEN ? s.y + 6 : s.y });
    } else if (g.typ === 'auftragstafel') rein('tafel', g.x, g.y + def.t);
  }
  for (const schluessel in z.wege) {
    const komma = schluessel.indexOf(',');
    rein('strasse', +schluessel.slice(0, komma), +schluessel.slice(komma + 1));
  }
  d.treff = t;
  return t;
}

/* Wachposten der Soldaten: an Toren (innen, links und rechts vom Durchgang), vor Türmen, vor der Kaserne, vor dem Forum
   und dort, wo eine Straße endet (am Ortseingang, Blick nach draußen). */
function wachposten(z, d) {
  if (d.posten) return d.posten;
  const tore = [], tuerme = [], kaserne = [], forum = [], enden = [];
  const mitte = d.forum ? gebaeudeMitte(d.forum) : { x: KARTE * H, y: KARTE * H };
  for (const g of z.gebaeude) {
    if (g.status !== 'aktiv') continue;
    const def = GEBAEUDE[g.typ];
    if (def.tor) {
      const oben = istBegehbar(z, g.x, g.y - 1), unten = istBegehbar(z, g.x, g.y + 1);
      const links = istBegehbar(z, g.x - 1, g.y), rechts = istBegehbar(z, g.x + 1, g.y);
      if (oben || unten) {
        /* Tor in einer waagerechten Mauer: innen ist die Seite zum Forum */
        const innenOben = oben && (!unten || mitte.y < g.y * K);
        const y = (innenOben ? g.y - 1 : g.y + 1) * K + H, r = innenOben ? UNTEN : OBEN;
        tore.push({ x: g.x * K + H - 10, y, r }, { x: g.x * K + H + 10, y, r });
      } else if (links || rechts) {
        const innenLinks = links && (!rechts || mitte.x < g.x * K);
        const x = (innenLinks ? g.x - 1 : g.x + 1) * K + H, r = innenLinks ? RECHTS : LINKS;
        tore.push({ x, y: g.y * K + H - 8, r }, { x, y: g.y * K + H + 9, r });
      }
    } else if (g.typ === 'wachturm') {
      const p = zugang(z, d, g);
      if (p) tuerme.push({ x: p.x, y: p.y + 2, r: UNTEN });
    } else if (g.typ === 'kaserne' || g.typ === 'forum') {
      const t = tuer(g), weit = g.typ === 'forum' ? 30 : 22, liste = g.typ === 'forum' ? forum : kaserne;
      for (const seite of [-1, 1]) if (frei(z, t.x + seite * weit, t.y + 2)) liste.push({ x: t.x + seite * weit, y: t.y + 2, r: UNTEN });
    }
  }
  for (const schluessel in z.wege) {
    const komma = schluessel.indexOf(','), x = +schluessel.slice(0, komma), y = +schluessel.slice(komma + 1);
    if (!istBegehbar(z, x, y)) continue;
    const oben = istStrasse(z, x, y - 1), rechts = istStrasse(z, x + 1, y), unten = istStrasse(z, x, y + 1), links = istStrasse(z, x - 1, y);
    if (oben + rechts + unten + links !== 1) continue;         // nur das Ende einer Straße
    enden.push({ x: x * K + H, y: y * K + H, r: oben ? UNTEN : unten ? OBEN : links ? RECHTS : LINKS });
  }
  /* nur Posten, zu denen man vom Forum aus kommt (kein Posten in einem zugebauten Winkel) */
  const start = d.forum && zugang(z, d, d.forum);
  d.posten = [...tore, ...tuerme, ...kaserne, ...forum, ...enden]
    .filter(p => !start || erreichbar(z, kachelVon(start.x), kachelVon(start.y), kachelVon(p.x), kachelVon(p.y)));
  return d.posten;
}

/* Wo Zuziehende die Karte betreten und Wegziehende sie verlassen: am Kartenrand in Verlängerung der Straße,
   die am weitesten hinausführt – sonst gegenüber dem Forum. null, wenn das Dorf rundum zugemauert ist. */
function randPunkt(z, d) {
  if (d.rand !== undefined) return d.rand;
  const ende = KARTE - 1;
  const t = d.forum ? tuer(d.forum) : { kx: KARTE >> 1, ky: KARTE >> 1 };
  const moeglich = [];
  let best = null, bestAbstand = Infinity;
  for (const schluessel in z.wege) {
    const komma = schluessel.indexOf(',');
    const x = +schluessel.slice(0, komma), y = +schluessel.slice(komma + 1);
    const abstand = Math.min(x, y, ende - x, ende - y);
    if (abstand < bestAbstand) { bestAbstand = abstand; best = [x, y]; }
  }
  if (best) {
    const [x, y] = best;
    if (bestAbstand === y) moeglich.push([x, 0]);
    else if (bestAbstand === ende - y) moeglich.push([x, ende]);
    else if (bestAbstand === x) moeglich.push([0, y]);
    else moeglich.push([ende, y]);
  }
  moeglich.push([t.kx, ende], [0, t.ky], [ende, t.ky], [t.kx, 0]);
  d.rand = null;
  for (const [x, y] of moeglich) {
    if (istBegehbar(z, x, y) && erreichbar(z, x, y, t.kx, t.ky)) { d.rand = { x: x * K + H, y: y * K + H }; break; }
  }
  return d.rand;
}

/* ================================================================== 2  Abgleich: Arbeit und Wohnungen */

/* Arbeitsplätze, die ein Gebäude gerade bietet: nur fertige, nicht pausierte Betriebe. */
function stellen(g, def) {
  return def.arbeitsplaetze && g.status === 'aktiv' && g.an !== false ? def.arbeitsplaetze : 0;
}

/* Neue Figuren (Spielstart, Zuzug) bekommen ihre eigenen Felder. */
function richteEin(z, e, takt) {
  e.pfad = null; e.pi = 0; e.ziel = null;
  e.bis = takt + zufallGanz(z, VOLK.tag.startSpanne);
  e.drin = null; e.wach = 0; e.versatz = zufall(z);
  e.mit = null; e.fort = false;
  e.rev = z.rev; e.stand = 0;
}

function macheFrei(e) {
  if (e.rolle === 'arbeiter') e.rolle = 'frei';
  e.arbeit = null;
}

function abgleich(z, d, takt) {
  const ew = d.ew;
  ew.clear();
  for (const e of z.einwohner) ew.set(e.id, e);
  pflegeFeste(z, d.nachId, ew);               // von Hand Eingeteilte (dorf/zuweisung.js) zurück an ihren Platz

  /* Gebäude: Wer in der Liste steht, muss dort wirklich arbeiten – und es dürfen nicht zu viele sein. */
  let offene = null;
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    const soll = stellen(g, def);
    let liste = g.arbeiter;
    if (!Array.isArray(liste)) liste = g.arbeiter = [];
    if (liste.length) {
      let stimmt = liste.length <= soll;
      for (let i = 0; stimmt && i < liste.length; i++) {
        const e = ew.get(liste[i]);
        stimmt = !!e && e.rolle === 'arbeiter' && e.arbeit === g.id && !e.fort && liste.indexOf(liste[i]) === i;
      }
      if (!stimmt) {
        const neu = [];
        for (const id of liste) {
          const e = ew.get(id);
          if (!e || neu.includes(id)) continue;
          if (e.rolle === 'arbeiter' && e.arbeit === g.id && !e.fort && neu.length < soll) neu.push(id);
          else if (e.arbeit === g.id) macheFrei(e);
        }
        liste = g.arbeiter = neu;
      }
    }
    if (liste.length < soll) (offene ||= []).push(g);
  }

  /* Einwohner: Arbeitsplatz und Haus müssen noch stehen. */
  let freie = null, heimlos = false;
  for (const e of z.einwohner) {
    if (e.bis === undefined || !Number.isFinite(e.versatz)) richteEin(z, e, takt);   // ohne versatz: Späher, der vor seinem ersten Takt losging (sonst NaN)
    if (e.rolle === 'arbeiter') {
      const g = d.nachId.get(e.arbeit);
      if (!g || !g.arbeiter.includes(e.id)) macheFrei(e);
    } else if (e.arbeit != null) e.arbeit = null;
    if (e.rolle === 'frei' && !e.fort) (freie ||= []).push(e);
    if (e.heim != null && !d.haus.has(e.heim)) e.heim = null;
    if (e.heim == null && !e.fort) heimlos = true;
  }

  if (freie && offene) verteileArbeit(d, freie, offene);
  if (offene && (!freie || !freie.length) && takt % 10 === 0) zieheVor(z, d, offene);
  if (d.wohnNeu || (heimlos && d.wohnFrei > 0)) verteileWohnungen(z, d);
  if (takt % TPT === Math.round(VOLK.tag.wohnungstauschUm * TPT)) tauscheWohnungen(z, d);
}

/* Wo jemand tagsüber hingehört: der Arbeitsplatz – sonst da, wo er gerade ist. */
function tagesort(d, e) {
  const g = e.rolle === 'arbeiter' ? d.nachId.get(e.arbeit) : null;
  return g ? gebaeudeMitte(g) : e;
}

/* Einmal am Tag (mittags, wenn kaum jemand daheim ist) tauschen zwei die Wohnung, wenn dadurch beide zusammen
   deutlich kürzere Wege zur Arbeit haben. Freie tauschen mit (ihnen ist der Ort gleich). So wohnen die Arbeiter
   nach und nach bei ihrem Betrieb. */
function tauscheWohnungen(z, d) {
  const leute = [], ort = [], heimOrt = [];
  for (const e of z.einwohner) {
    if (e.heim == null || e.fort || (e.rolle !== 'arbeiter' && e.rolle !== 'frei')) continue;
    const h = d.nachId.get(e.heim);
    if (!h) continue;
    leute.push(e); ort.push(e.rolle === 'arbeiter' ? tagesort(d, e) : null); heimOrt.push(gebaeudeMitte(h));
  }
  const ab = (i, j) => ort[i] ? Math.abs(ort[i].x - heimOrt[j].x) + Math.abs(ort[i].y - heimOrt[j].y) : 0;
  const lohnt = VOLK.tag.wohnungstauschAb * K;
  for (let i = 0; i < leute.length; i++) for (let j = i + 1; j < leute.length; j++) {
    if (leute[i].heim === leute[j].heim || (!ort[i] && !ort[j])) continue;
    if (ab(i, i) + ab(j, j) - ab(i, j) - ab(j, i) <= lohnt) continue;
    const h = leute[i].heim; leute[i].heim = leute[j].heim; leute[j].heim = h;
    const o = heimOrt[i]; heimOrt[i] = heimOrt[j]; heimOrt[j] = o;
  }
}

/* Freie Einwohner besetzen offene Stellen: Essen zuerst, dann Baustoffe, dann der Rest; innerhalb eines Rangs
   zuerst die Betriebe, die am leersten sind. Es geht, wessen Stärke passt (daten/staerken.js); passt keiner,
   zuerst einer, dessen Stärke auch sonst keine offene Stelle braucht. Bei Gleichstand, wer am nächsten wohnt bzw. steht. */
function verteileArbeit(d, freie, offene) {
  const R = VOLK.arbeit;
  while (freie.length && offene.length) {
    let gi = 0, dringend = Infinity;
    for (let i = 0; i < offene.length; i++) {
      const g = offene[i];
      const w = (R.rang[g.typ] || R.rangSonst) * 10 + g.arbeiter.length / GEBAEUDE[g.typ].arbeitsplaetze;
      if (w < dringend) { dringend = w; gi = i; }
    }
    const g = offene[gi], m = gebaeudeMitte(g);
    let ei = 0, nah = Infinity, besser = Infinity;
    for (let i = 0; i < freie.length; i++) {
      const e = freie[i];
      const wahl = passt(e.staerke, g.typ) ? 0 : offene.some(o => o !== g && passt(e.staerke, o.typ)) ? 2 : 1;
      const a = (e.x - m.x) ** 2 + (e.y - m.y) ** 2;
      if (wahl < besser || (wahl === besser && a < nah)) { besser = wahl; nah = a; ei = i; }
    }
    const e = freie[ei];
    e.rolle = 'arbeiter'; e.arbeit = g.id;
    g.arbeiter.push(e.id);
    freie.splice(ei, 1);
    if (g.arbeiter.length >= GEBAEUDE[g.typ].arbeitsplaetze) offene.splice(gi, 1);
  }
}

/* Ist niemand frei, holen sich die Betriebe aus VOLK.arbeit.vorziehen (Taverne) einen Arbeiter aus dem Betrieb mit
   dem schlechtesten Rang (nur wenn der schlechter ist als ihr eigener; bei Gleichstand dort, wo am meisten arbeiten,
   dann der Nächste). Höchstens ein Wechsel je Aufruf. */
function zieheVor(z, d, offene) {
  const R = VOLK.arbeit, rang = g => R.rang[g.typ] || R.rangSonst;
  const g = offene.find(g => R.vorziehen.includes(g.typ) && g.arbeiter.length < GEBAEUDE[g.typ].arbeitsplaetze);
  if (!g) return;
  const m = gebaeudeMitte(g);
  let wahl = null, best = null;
  for (const e of z.einwohner) {
    if (e.rolle !== 'arbeiter' || e.fort || (e.fest != null && e.fest === e.arbeit)) continue;   // fest Eingeteilte bleiben
    const alt = d.nachId.get(e.arbeit);
    if (!alt || alt === g || rang(alt) <= rang(g)) continue;
    const w = [rang(alt), alt.arbeiter.length, -((e.x - m.x) ** 2 + (e.y - m.y) ** 2)];
    if (!best || w[0] > best[0] || (w[0] === best[0] && (w[1] > best[1] || (w[1] === best[1] && w[2] > best[2])))) { best = w; wahl = e; }
  }
  if (!wahl) return;
  const alt = d.nachId.get(wahl.arbeit);
  alt.arbeiter.splice(alt.arbeiter.indexOf(wahl.id), 1);
  wahl.arbeit = g.id;
  g.arbeiter.push(wahl.id);
}

/* Jeder Einwohner bekommt ein Haus, solange Plätze frei sind. Wer zu viel ist (Haus abgerissen), bleibt ohne. */
function verteileWohnungen(z, d) {
  const belegt = new Map();
  let ohne = null;
  for (const e of z.einwohner) {
    if (e.fort) { e.heim = null; continue; }
    const plaetze = e.heim != null ? d.haus.get(e.heim) : undefined;
    const n = belegt.get(e.heim) || 0;
    if (plaetze !== undefined && n < plaetze) belegt.set(e.heim, n + 1);
    else { e.heim = null; (ohne ||= []).push(e); }
  }
  let freiePlaetze = 0;
  for (const [id, plaetze] of d.haus) freiePlaetze += plaetze - (belegt.get(id) || 0);
  for (const e of ohne || []) {
    if (freiePlaetze <= 0) break;
    let wahl = null, nah = Infinity;
    const o = tagesort(d, e);                     // Arbeiter wohnen gern nah am Betrieb
    for (const [id, plaetze] of d.haus) {
      if ((belegt.get(id) || 0) >= plaetze) continue;
      const m = gebaeudeMitte(d.nachId.get(id));
      const a = (o.x - m.x) ** 2 + (o.y - m.y) ** 2;
      if (a < nah) { nah = a; wahl = id; }
    }
    if (wahl == null) break;
    e.heim = wahl;
    belegt.set(wahl, (belegt.get(wahl) || 0) + 1);
    freiePlaetze--;
  }
  d.wohnFrei = freiePlaetze;
  d.wohnNeu = false;
}

/* ================================================================== 3  Zuzug und Wegzug */

function volk(z) {
  if (!z.volk) z.volk = { zuzugIn: VOLK.zuzug.ersterNach, wegzugIn: Math.round(VOLK.wegzug.abstand / 2) };
  return z.volk;
}

function zaehler(z) {
  if (!z.statistik) z.statistik = {};
  if (!z.statistik.volk) z.statistik.volk = { zugezogen: 0, weggezogen: 0 };
  return z.statistik.volk;
}

function streue(z, s) { return s.abstand + zufallGanz(z, s.streuung * 2 + 1) - s.streuung; }

function zuUndWegzug(z, d, takt) {
  const v = volk(z), wert = z.zufriedenheit.wert;
  if (wert > VOLK.zuzug.ab || wert < VOLK.wegzug.unter) {
    const zahl = einwohnerZahl(z);
    /* Wer im Feld steht, behält seinen Platz: sonst ist das Dorf nach der Heimkehr überfüllt */
    if (wert > VOLK.zuzug.ab && dorfZahl(z) < d.plaetze && --v.zuzugIn <= 0) {
      v.zuzugIn = streue(z, VOLK.zuzug);
      zieheZu(z, d, takt);
    }
    if (wert < VOLK.wegzug.unter && zahl > VOLK.wegzug.mindestens && --v.wegzugIn <= 0) {
      v.wegzugIn = streue(z, VOLK.wegzug);
      schickeFort(z, d, takt);
    }
  }
}

/* Ein neuer Einwohner kommt am Kartenrand an und läuft herein. Er zählt sofort mit (Wohnplatz, Arbeit). */
function zieheZu(z, d, takt) {
  const r = randPunkt(z, d);
  const start = r || (d.forum && zugang(z, d, d.forum)) || { x: KARTE * H, y: KARTE * H };
  const e = erzeugeEinwohner(z, start.x, start.y);
  richteEin(z, e, takt);
  e.bis = takt;
  d.wohnNeu = true;
  zaehler(z).zugezogen++;
  bus.melde('einwohner-zugezogen', { einwohner: e });
  bus.melde('meldung', { code: 'einwohner-zugezogen', werte: { zahl: einwohnerZahl(z) }, art: 'gut' });
}

/* Einer zieht weg: zuerst ein Freier, sonst der Arbeiter mit der unwichtigsten Arbeit. Soldaten bleiben. */
function schickeFort(z, d, takt) {
  if (istAbwesend(z)) return;                       // abwesend: niemand zieht weg (KONZEPT 14.7)
  const R = VOLK.arbeit;
  let wer = null, wie = -Infinity;
  for (const e of z.einwohner) {
    if (e.fort || (e.rolle !== 'frei' && e.rolle !== 'arbeiter')) continue;
    const g = e.rolle === 'arbeiter' ? d.nachId.get(e.arbeit) : null;
    const w = (e.rolle === 'frei' ? 100 : (g ? (R.rang[g.typ] || R.rangSonst) : 50)) - (e.fest != null ? 1000 : 0);   // fest Eingeteilte zuletzt
    if (w >= wie) { wie = w; wer = e; }
  }
  if (!wer) return;
  wer.fort = true;
  macheFrei(wer);
  wer.rolle = 'frei';
  wer.heim = null;
  d.wohnNeu = true;
  bus.melde('meldung', { code: 'einwohner-zieht-weg', werte: { zahl: einwohnerZahl(z) }, art: 'schlecht' });
}

/* ================================================================== 4  Gehen */

/* Jeder läuft ein wenig neben der Mitte der Kachel (immer gleich, aus seiner Nummer) – so gehen nicht alle auf einer Linie. */
const spurX = e => ((e.id * 7) % 11) - 5;
const spurY = e => ((e.id * 13) % 9) - 4;
/* Linke oder rechte Seite (−1 / 1), ebenfalls fest je Figur. */
const seite = e => (e.id % 2 ? 1 : -1);

function tempo(z, e) {
  const G = VOLK.gehen;
  let t = G.tempo * (1 + G.streuung * (((e.id * 37) % 21) / 10 - 1));
  if (istStrasse(z, kachelVon(e.x), kachelVon(e.y))) t *= REGELN.wegTempo;
  if (z.zufriedenheit.wert < (REGELN.unzufriedenAb ?? VOLK.wegzug.unter)) t *= G.unzufriedenTempo;
  return t;
}

/* Macht sich auf den Weg zu ziel = { art, g, x, y, r }. Gibt false zurück, wenn es keinen Weg gibt (dann ändert sich nichts).
   Wer in einem Gebäude ist, tritt dabei an dessen Tür heraus. */
function geheLos(z, d, e, ziel) {
  let x = e.x, y = e.y;
  if (e.drin != null) {
    const g = d.nachId.get(e.drin), p = g && zugang(z, d, g);
    if (p) { x = p.x; y = p.y; }
  }
  const pfad = planeWeg(z, d, x, y, ziel);
  if (!pfad) return false;
  e.x = x; e.y = y;
  e.drin = null; e.sichtbar = true;
  e.ziel = ziel; e.pfad = pfad; e.pi = 2;
  e.rev = z.rev;
  e.aktion = e.fort ? 'zieht-weg' : (e.traegt ? 'traegt' : 'geht');
  return true;
}

/* Ein Takt Bewegung: ein kleines Stück zur nächsten Kachel des Wegs, am Ende zum Zielpunkt. */
function schritt(z, d, e, takt) {
  const pfad = e.pfad;
  let rest = tempo(z, e);
  for (let n = 0; n < 4; n++) {
    /* Die letzte Kachel des Wegs ist die des Zielpunkts: dorthin geht es geradewegs. */
    const amEnde = e.pi >= pfad.length - 2;
    const tx = amEnde ? e.ziel.x : pfad[e.pi] * K + H + spurX(e);
    const ty = amEnde ? e.ziel.y : pfad[e.pi + 1] * K + H + spurY(e);
    const dx = tx - e.x, dy = ty - e.y, weit = Math.sqrt(dx * dx + dy * dy);
    if (weit > 1.5) e.richtung = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? LINKS : RECHTS) : (dy < 0 ? OBEN : UNTEN);
    if (weit > rest) {
      e.x += dx / weit * rest; e.y += dy / weit * rest;
      return;
    }
    e.x = tx; e.y = ty; rest -= weit;
    if (amEnde) { e.pfad = null; angekommen(z, d, e, takt); return; }
    e.pi += 2;
  }
}

/* Nach einem Umbau: Führt der Weg noch über freie Kacheln? Steht jemand plötzlich in einem Gebäude? */
function nachUmbau(z, d, e, takt) {
  e.rev = z.rev;
  if (e.drin != null) return;
  if (e.pfad) {
    /* Felder sind für ihren Arbeiter betretbar: Ziel und Kacheln in einem Feld zählen als frei, solange es dort steht. */
    const feldZiel = e.ziel.art === 'feld' && !!feldBei(d, e.ziel.g, e.ziel.x, e.ziel.y);
    let offen = frei(z, e.ziel.x, e.ziel.y) || e.ziel.art === 'ausweich' || feldZiel;
    for (let i = e.pi; offen && i < e.pfad.length; i += 2) offen = istBegehbar(z, e.pfad[i], e.pfad[i + 1]) || !!feldAuf(z, d, e.pfad[i], e.pfad[i + 1]);
    if (offen) return;
    e.pfad = null; e.bis = takt; e.aktion = 'steht'; e.traegt = null;
  }
  const kx = kachelVon(e.x), ky = kachelVon(e.y);
  if (istBegehbar(z, kx, ky) || feldAuf(z, d, kx, ky)) return;      // im Feld: geht beim nächsten Weg von selbst hinaus
  /* eingebaut: zur nächsten freien Kachel hinaustreten */
  let ziel = null, nah = Infinity;
  for (let r = 1; r <= 8 && !ziel; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !istBegehbar(z, kx + dx, ky + dy)) continue;
      const a = ((kx + dx) * K + H - e.x) ** 2 + ((ky + dy) * K + H - e.y) ** 2;
      if (a < nah) { nah = a; ziel = [kx + dx, ky + dy]; }
    }
  }
  if (!ziel) return;
  e.ziel = { art: 'ausweich', g: null, x: ziel[0] * K + H, y: ziel[1] * K + H, r: UNTEN };
  e.pfad = [kx, ky, ziel[0], ziel[1]]; e.pi = 2;
  e.aktion = 'geht'; e.sichtbar = true;
}

/* ================================================================== 5  Entschlüsse */

const bereich = (z, b) => b[0] + zufallGanz(z, b[1] - b[0] + 1);
const unzufrieden = z => z.zufriedenheit.wert < (REGELN.unzufriedenAb ?? VOLK.wegzug.unter);

/* Tageszeit dieser Figur: 'tag' | 'abend' | 'nacht' (jeder mit eigenem Versatz, damit nicht alle zugleich loslaufen). */
function phase(e, takt) {
  if (takt < e.wach) return 'nacht';
  const T = VOLK.tag, tz = (takt % TPT) / TPT;
  if (tz >= T.heimAb + e.versatz * T.heimSpanne) return 'nacht';
  if (tz >= T.feierabend + e.versatz * T.feierabendSpanne) return 'abend';
  return 'tag';
}

/* Der Takt, an dem für diese Figur heute der Feierabend (feierabend = true) oder der Heimweg beginnt.
   Ist er schon vorbei, kommt der jetzige Takt zurück – wer damit rechnet, entscheidet also sofort neu. */
function grenze(e, takt, feierabend) {
  const T = VOLK.tag;
  const anteil = feierabend ? T.feierabend + e.versatz * T.feierabendSpanne : T.heimAb + e.versatz * T.heimSpanne;
  return Math.max(takt, takt - (takt % TPT) + Math.ceil(anteil * TPT));
}

/* Bleibt höchstens „dauer“ Takte, aber nicht über Feierabend bzw. Heimweg hinaus. */
const bleibeBis = (e, takt, dauer, feierabend) => Math.min(takt + dauer, grenze(e, takt, feierabend));

/* Geschätzte Takte für den Heimweg (Luftlinie über die Kacheln, etwas Umweg eingerechnet). 0 ohne Haus. */
function heimweg(z, d, e) {
  const h = e.heim != null ? d.nachId.get(e.heim) : null, p = h && zugang(z, d, h);
  if (!p) return 0;
  return Math.round((Math.abs(p.x - e.x) + Math.abs(p.y - e.y)) * VOLK.tag.heimwegUmweg / VOLK.gehen.tempo);
}

/* Takt, zu dem die Figur aufbrechen muss, um zur Schlafenszeit daheim zu sein (wer weit weg ist, geht früher). */
const aufbruch = (z, d, e, takt) => Math.max(takt, grenze(e, takt, false) - heimweg(z, d, e));

/* Wie bleibeBis bis zum Heimweg, aber mit dem Weg nach Hause eingerechnet. */
const bleibeBisHeim = (z, d, e, takt, dauer) => Math.min(takt + dauer, aufbruch(z, d, e, takt));

function entscheide(z, d, e, takt) {
  if (e.aktion === 'plaudert') beendePlausch(z, e);
  e.traegt = null;
  if (e.fort) return zieheFort(z, d, e);
  let ph = phase(e, takt);
  /* Wer weit weg wohnt, macht sich früher auf den Heimweg (außer der Wirt, der bis zur Nacht ausschenkt). */
  if (ph !== 'nacht' && e.rolle !== 'soldat' && e.heim != null && takt >= aufbruch(z, d, e, takt)) {
    const g = e.rolle === 'arbeiter' ? d.nachId.get(e.arbeit) : null;
    if (!g || !VOLK.arbeit.abendschicht.includes(g.typ)) ph = 'nacht';
  }
  if (e.rolle === 'soldat') return alsSoldat(z, d, e, takt, ph);
  if (e.rolle === 'rekrut') return alsRekrut(z, d, e, takt);
  if (ph === 'nacht') return nachHause(z, d, e, takt);
  if (e.rolle === 'arbeiter') {
    const g = d.nachId.get(e.arbeit);
    if (g && (ph === 'tag' || VOLK.arbeit.abendschicht.includes(g.typ))) return zurArbeit(z, d, e, g, takt);
  }
  freizeit(z, d, e, takt, ph === 'abend');
}

/* Bleibt stehen, wo er ist (tritt dazu notfalls aus dem Gebäude). */
function bleibStehen(z, d, e, takt, dauer) {
  if (e.drin != null) {
    const g = d.nachId.get(e.drin), p = g && zugang(z, d, g);
    if (p) { e.x = p.x; e.y = p.y; }
    e.drin = null;
  }
  e.sichtbar = true;
  e.aktion = 'steht';
  e.bis = takt + dauer;
}

/* Legt fest, wann die Figur am nächsten Morgen aufsteht, und würfelt ihren Versatz für den neuen Tag. */
function planeMorgen(z, e, takt) {
  if (takt < e.wach) return;                      // steht schon fest
  e.wach = takt - (takt % TPT) + TPT + Math.floor(zufall(z) * VOLK.tag.aufstehSpanne * TPT);
  e.versatz = zufall(z);
}

function schlafe(z, e, takt) {
  e.aktion = 'schlaeft'; e.sichtbar = false;
  planeMorgen(z, e, takt);
  e.bis = e.wach;
}

/* Kein Haus oder kein Weg dorthin: die Nacht draußen verbringen – vor dem Forum, sonst wo man gerade ist. */
function nachtDraussen(z, d, e, takt) {
  const stellen = treffpunkte(z, d).forum;
  if (stellen.length && e.ziel?.art !== 'nacht') {
    const s = stellen[zufallGanz(z, stellen.length)], platz = freierPlatz(z, e, s.x + spurX(e) * 1.6, s.y + spurY(e) * 1.5);
    if (geheLos(z, d, e, { art: 'nacht', g: null, x: platz.x, y: platz.y, r: UNTEN })) return;
  }
  bleibStehen(z, d, e, takt, 0);
  e.ziel = { art: 'nacht', g: null, x: e.x, y: e.y, r: UNTEN };
  planeMorgen(z, e, takt);
  e.bis = e.wach;
}

function nachHause(z, d, e, takt) {
  const h = e.heim != null ? d.nachId.get(e.heim) : null;
  if (h && e.drin === h.id) return schlafe(z, e, takt);
  const p = h && zugang(z, d, h);
  if (p && geheLos(z, d, e, { art: 'heim', g: h.id, x: p.x, y: p.y, r: OBEN })) return;
  nachtDraussen(z, d, e, takt);
}

/* Arbeiter am Tag: zum Betrieb, hinein, zwischendurch sichtbar zum Lager und zurück. */
function zurArbeit(z, d, e, g, takt) {
  const def = GEBAEUDE[g.typ], A = VOLK.arbeit;
  if (def.feld) return zumFeld(z, d, e, g, takt);
  const p = zugang(z, d, g);
  if (!p) return freizeit(z, d, e, takt, false);

  if (e.drin === g.id) {
    const b = def.rezepte ? betriebZustand(z, g) : null;
    const laeuft = !b || b.laeuft || b.grund == null || b.grund === 'nacht';
    if (!laeuft) {
      /* Betrieb steht (Ware fehlt, Lager voll): Der Arbeiter wartet sichtbar vor der Tür. */
      const s = freierPlatz(z, e, p.x + seite(e) * 11, p.y + 3);
      if (geheLos(z, d, e, { art: 'warten', g: g.id, x: s.x, y: s.y, r: UNTEN })) return;
    } else if (b && A.draussen.includes(g.typ) && zufall(z) < A.draussenAnteil) {
      /* Handwerk, das man sieht: eine Weile vor dem Haus arbeiten */
      const s = freierPlatz(z, e, p.x + seite(e) * 13, p.y + 4);
      if (geheLos(z, d, e, { art: 'draussen', g: g.id, x: s.x, y: s.y, r: UNTEN })) return;
    } else {
      /* Gang zum Lager: Erzeugnis hintragen, Zutat mitbringen */
      const lager = naechstesLager(d, g), lp = lager && zugang(z, d, lager);
      const rezept = b ? (b.rezept || def.rezepte[0]) : null;
      e.traegt = rezept ? erste(rezept.raus) : null;
      if (lp && geheLos(z, d, e, { art: 'lager', g: lager.id, x: lp.x, y: lp.y, r: OBEN })) {
        e.mit = rezept ? erste(rezept.rein) : ((A.holt[g.typ] || []).find(w => menge(z, w) > 0) || null);
        return;
      }
      e.traegt = null;
    }
    e.bis = bleibeBis(e, takt, bereich(z, A.gangAbstand), !A.abendschicht.includes(g.typ));
    return;
  }

  /* draußen (oder im Lager): zum Betrieb */
  const imLager = e.drin != null && d.lager.some(l => l.id === e.drin);
  const vomBetrieb = imLager || (e.ziel && e.ziel.g === g.id && (e.ziel.art === 'draussen' || e.ziel.art === 'warten'));
  e.traegt = imLager ? e.mit : null;
  e.mit = null;
  /* frisch = kommt nicht vom eigenen Gang (morgens, nach der Pause): Der erste Gang zum Lager kommt dann zu einem
     zufälligen Zeitpunkt, damit nicht alle Arbeiter im selben Takt tragen und dazwischen niemand zu sehen ist. */
  if (geheLos(z, d, e, { art: 'arbeit', g: g.id, x: p.x, y: p.y, r: OBEN, frisch: !vomBetrieb })) return;
  e.traegt = null;
  freizeit(z, d, e, takt, false);
}

const erste = waren => { for (const w in waren || {}) return w; return null; };

function naechstesLager(d, g) {
  const m = gebaeudeMitte(g);
  let wahl = null, nah = Infinity;
  for (const l of d.lager) {
    if (l === g) continue;
    const lm = gebaeudeMitte(l), a = (lm.x - m.x) ** 2 + (lm.y - m.y) ** 2;
    if (a < nah) { nah = a; wahl = l; }
  }
  return wahl;
}

/* Feldarbeiter: Für andere Figuren sind Felder gesperrt, ihr Arbeiter aber geht hinein. Er arbeitet an einer Stelle
   im Feld und geht danach meist ein Stück die Reihe entlang, sonst zu einer anderen Stelle. */
function zumFeld(z, d, e, g, takt) {
  const def = GEBAEUDE[g.typ], A = VOLK.arbeit;
  const x0 = g.x * K + 7, x1 = (g.x + def.b) * K - 7, y0 = g.y * K + 12, y1 = (g.y + def.t) * K - 4;
  const imFeld = imEigenenFeld(d, e) === g;
  for (let versuch = 0; versuch < 3; versuch++) {
    const x = Math.round(x0 + zufall(z) * (x1 - x0));
    const y = imFeld && zufall(z) < A.feldReihe ? e.y : Math.round(y0 + zufall(z) * (y1 - y0));
    if (geheLos(z, d, e, { art: 'feld', g: g.id, x, y, r: UNTEN })) return;
  }
  freizeit(z, d, e, takt, false);
}

/* Freizeit: schlendern, an Treffpunkten stehen, sich zu anderen stellen und plaudern, abends in die Taverne. */
function freizeit(z, d, e, takt, abends) {
  const F = VOLK.freizeit;
  const w = zufall(z);
  const h = e.heim != null ? d.nachId.get(e.heim) : null, hp = h && zugang(z, d, h);
  /* Wie weit ein Ausflug ist: tagsüber der Weg hin, abends der Weg hin und von dort nach Hause. So bleiben die Leute
     abends in der Nähe ihres Hauses und laufen in einem großen Dorf nicht bis tief in die Nacht heim. */
  const umweg = (x, y) => Math.abs(x - e.x) + Math.abs(y - e.y) + (abends && hp ? Math.abs(x - hp.x) + Math.abs(y - hp.y) : 0);
  /* Reicht die Zeit bis zum Heimweg nicht mehr für den Ausflug, geht er gleich nach Hause. */
  const zuSpaet = weit => abends && hp && takt + weit * VOLK.tag.heimwegUmweg / VOLK.gehen.tempo > grenze(e, takt, false);
  const heim = () => hp && geheLos(z, d, e, { art: 'heim', g: h.id, x: hp.x, y: hp.y, r: OBEN });
  /* Ist es für einen Ausflug zu spät, stellt er sich vor sein Haus (dort plaudert man mit den Nachbarn). */
  const vorDemHaus = () => {
    if (!hp) return false;
    const s = freierPlatz(z, e, hp.x + seite(e) * 16, hp.y + 10);
    return geheLos(z, d, e, { art: 'treff', g: null, x: s.x, y: s.y, r: UNTEN });
  };

  if (hp && w < (abends ? F.heimAbends : F.heimTags)) {
    if (heim()) return;
  } else if (abends && w < F.heimAbends + F.taverneAbends && d.tavernen.length) {
    let g = null, p = null, nah = Infinity;          // die Taverne, die am wenigsten Umweg macht
    for (const t of d.tavernen) {
      const tp = zugang(z, d, t);
      if (tp && umweg(tp.x, tp.y) < nah) { nah = umweg(tp.x, tp.y); g = t; p = tp; }
    }
    if (p && zuSpaet(nah) && (vorDemHaus() || heim())) return;
    if (p && geheLos(z, d, e, { art: 'taverne', g: g.id, x: p.x, y: p.y, r: OBEN })) return;
  }
  /* Tagsüber packen Freie auf einer Baustelle mit an (nur fürs Auge – gebaut wird nach der Bauzeit). */
  if (!abends && e.rolle === 'frei' && d.baustellen.length && zufall(z) < F.bauHelfen) {
    const s = bauPlatz(z, d, e);
    if (s && geheLos(z, d, e, { art: 'bau', g: s.g, x: s.x, y: s.y, r: s.r })) return;
  }
  if (zufall(z) < F.dazustellen) {
    const stelle = nebenJemandem(z, e, umweg);
    if (stelle && !zuSpaet(umweg(stelle.x, stelle.y)) && geheLos(z, d, e, { art: 'treff', g: null, x: stelle.x, y: stelle.y, r: UNTEN })) return;
  }
  const t = treffpunkte(z, d);
  for (let versuch = 0; versuch < 3; versuch++) {
    const wahl = naheStelle(z, t, abends, umweg, abends ? F.auswahlAbends : F.auswahlTags);
    if (!wahl) break;
    if (zuSpaet(wahl.echt)) { if (vorDemHaus() || heim()) return; }
    const { art, s } = wahl;
    const platz = freierPlatz(z, e, s.x + spurX(e) * 1.6, s.y + spurY(e) * 1.5);
    if (geheLos(z, d, e, { art: art === 'strasse' ? 'strasse' : 'treff', g: null, x: platz.x, y: platz.y, r: UNTEN })) return;
  }
  bleibStehen(z, d, e, takt, bereich(z, F.stehen));
}

/* Ein Platz am Rand der nächsten Baustelle, an der noch nicht genug Helfer sind → { g, x, y, r } oder null. */
function bauPlatz(z, d, e) {
  const F = VOLK.freizeit;
  let wahl = null, nah = Infinity;
  for (const g of d.baustellen) {
    let helfer = 0;
    for (const a of z.einwohner) if (a !== e && a.ziel && a.ziel.art === 'bau' && a.ziel.g === g.id && a.sichtbar) helfer++;
    if (helfer >= F.bauHelfer) continue;
    const m = gebaeudeMitte(g), a = (m.x - e.x) ** 2 + (m.y - e.y) ** 2;
    if (a < nah) { nah = a; wahl = g; }
  }
  if (!wahl) return null;
  const stellen = ringsum(z, wahl, GEBAEUDE[wahl.typ]);
  for (let versuch = 0; versuch < 3 && stellen.length; versuch++) {
    const s = stellen[zufallGanz(z, stellen.length)];
    if (!besetztVon(z, e, s.x, s.y)) return { g: wahl.id, x: s.x, y: s.y, r: s.r };
  }
  return null;
}

/* Würfelt n Treffpunkte (Art nach den Gewichten, Stelle zufällig) und nimmt den mit dem kleinsten Umweg.
   → { art, s, weit, echt } oder null (echt = Umweg in Weltpixeln, weit = derselbe mit Bonus für Gesellschaft). Die Gewichte bestimmen, was zur Wahl steht; die Nähe, was gewinnt. */
function naheStelle(z, t, abends, umweg, n) {
  let wahl = null;
  for (let i = 0; i < n; i++) {
    const art = waehleArt(z, t, abends);
    if (!art) break;
    const s = t[art][zufallGanz(z, t[art].length)];
    /* Wo schon Leute stehen, geht man lieber hin (dort wird geplaudert) – zählt wie ein paar Kacheln weniger Weg */
    const echt = umweg(s.x, s.y), weit = echt - Math.min(3, stehendeBei(z, s.x, s.y)) * VOLK.freizeit.gesellig * K;
    if (!wahl || weit < wahl.weit) wahl = { art, s, weit, echt };
  }
  return wahl;
}

/* Würfelt eine Art von Treffpunkt nach den Gewichten aus daten/volk.js (nur Arten, die es im Dorf gibt). */
function waehleArt(z, t, abends) {
  const G = VOLK.freizeit.gewicht;
  let summe = 0;
  const gewicht = art => !t[art].length ? 0 : abends && art === 'taverne' ? VOLK.freizeit.gewichtTaverneAbends : G[art];
  for (const art in t) summe += gewicht(art);
  if (summe <= 0) return t.strasse.length ? 'strasse' : null;
  let w = zufall(z) * summe;
  for (const art in t) { w -= gewicht(art); if (w < 0) return art; }
  return null;
}

/* Steht er sichtbar herum, so dass man sich dazustellen kann? (keine Soldaten, keine Wartenden am Betrieb) */
const stehtHerum = a => a.sichtbar && !a.pfad && !a.fort && a.rolle !== 'soldat' && (a.aktion === 'plaudert' || (a.aktion === 'steht' && !!a.ziel && (a.ziel.art === 'treff' || a.ziel.art === 'strasse')));

/* Wie viele stehen schon bei (x, y) herum? */
function stehendeBei(z, x, y) {
  const q = VOLK.freizeit.plauderAbstand;
  let n = 0;
  for (const a of z.einwohner) if (Math.abs(a.x - x) < q && Math.abs(a.y - y) < q && stehtHerum(a)) n++;
  return n;
}

/* Sucht jemanden, der gerade irgendwo steht, und gibt die Stelle neben ihm zurück. */
function nebenJemandem(z, e, umweg) {
  let wahl = null, best = Infinity;
  for (const a of z.einwohner) {
    if (!stehtHerum(a) || a === e) continue;
    const w = (umweg(a.x, a.y) + K) * (0.6 + 0.8 * zufall(z));   // lieber jemand in der Nähe, mit etwas Zufall
    if (w < best) { best = w; wahl = a; }
  }
  if (!wahl) return null;
  const platz = freierPlatz(z, e, wahl.x + seite(e) * 14, wahl.y);
  return frei(z, platz.x, platz.y) && !besetztVon(z, e, platz.x, platz.y) ? platz : null;
}

function schaueZu(e, a) { e.richtung = Math.abs(a.x - e.x) >= Math.abs(a.y - e.y) ? (a.x < e.x ? LINKS : RECHTS) : (a.y < e.y ? OBEN : UNTEN); }

/* Angekommen an einem Treffpunkt: steht dort schon jemand, wird geplaudert. */
function stelleHin(z, d, e, takt) {
  const F = VOLK.freizeit;
  e.aktion = 'steht';
  e.bis = bleibeBisHeim(z, d, e, takt, bereich(z, F.stehen));
  let partner = null, nah = F.plauderAbstand ** 2;
  for (const a of z.einwohner) {
    if (a === e || !a.sichtbar || a.pfad || a.rolle === 'soldat' || a.fort) continue;
    if (a.aktion !== 'steht' && a.aktion !== 'plaudert') continue;
    const q = (a.x - e.x) ** 2 + (a.y - e.y) ** 2;
    if (q < nah) { nah = q; partner = a; }
  }
  if (!partner) { e.richtung = UNTEN; return; }
  schaueZu(e, partner);
  if (unzufrieden(z)) return;                     // Unzufriedene stehen stumm beieinander
  e.aktion = 'plaudert';
  if (partner.aktion === 'steht') { partner.aktion = 'plaudert'; schaueZu(partner, e); }
  if (partner.bis > takt + 50) e.bis = Math.min(e.bis, partner.bis + zufallGanz(z, 30));
}

/* Geht einer aus einem Gespräch, hören die auf zu plaudern, die sonst niemanden mehr neben sich haben. */
function beendePlausch(z, e) {
  const q = VOLK.freizeit.plauderAbstand ** 2;
  const plaudert = a => a.sichtbar && !a.pfad && a.aktion === 'plaudert';
  for (const a of z.einwohner) {
    if (a === e || !plaudert(a) || (a.x - e.x) ** 2 + (a.y - e.y) ** 2 > q) continue;
    let allein = true;
    for (const c of z.einwohner) {
      if (c !== e && c !== a && plaudert(c) && (c.x - a.x) ** 2 + (c.y - a.y) ** 2 <= q) { allein = false; break; }
    }
    if (allein) a.aktion = 'steht';
  }
  e.aktion = 'steht';
}

/* Soldaten: stehen Posten und wechseln nach jeder Schicht zum nächsten (der Weg dazwischen ist die Streife).
   Nachts wacht nur ein Teil, die anderen schlafen. */
function alsSoldat(z, d, e, takt, ph) {
  const W = VOLK.wache;
  let nr = 0;
  for (const a of z.einwohner) if (a.rolle === 'soldat' && a.id < e.id) nr++;
  const nachtNr = Math.floor((takt + TPT / 2) / TPT);          // zählt von Mittag zu Mittag, damit die Nacht nicht geteilt wird
  const hatNachtwache = (nr + nachtNr) % W.nachtAnteil === 0;
  if (ph === 'nacht' && !hatNachtwache && e.heim != null) return nachHause(z, d, e, takt);
  const posten = wachposten(z, d);
  if (!posten.length) return ph === 'nacht' ? nachtDraussen(z, d, e, takt) : freizeit(z, d, e, takt, false);
  /* Wachwechsel: Die Schicht wechselt für alle zugleich, jeder rückt einen Posten weiter – so wird jeder Posten
     frei, bevor der Nächste ankommt. */
  const schicht = Math.floor(takt / W.schichtTakte);
  const p = posten[(nr + schicht) % posten.length];
  let x = p.x, y = p.y;
  /* Mehr Soldaten als Posten: Die übrigen stellen sich in einer zweiten, dritten … Reihe dazu. */
  const reihe = Math.floor(nr / posten.length);
  if (reihe > 0) {
    for (const [dx, dy] of [[0, 10], [0, -10], [12, 0], [-12, 0]]) {
      if (frei(z, p.x + dx * reihe, p.y + dy * reihe)) { x = p.x + dx * reihe; y = p.y + dy * reihe; break; }
    }
  }
  if (e.drin == null && Math.abs(e.x - x) < 1 && Math.abs(e.y - y) < 1) {
    e.aktion = 'steht'; e.richtung = p.r; e.sichtbar = true;
    e.bis = (schicht + 1) * W.schichtTakte;
    if (!hatNachtwache && e.heim != null && ph !== 'nacht') e.bis = Math.min(e.bis, grenze(e, takt, false));
    return;
  }
  if (frei(z, x, y) && geheLos(z, d, e, { art: 'posten', g: null, x, y, r: p.r })) return;
  /* Posten nicht erreichbar: eine Weile bleiben, wo er ist – aber zur Seite treten, falls dort gleich ein anderer steht */
  const s = freierPlatz(z, e, e.x, e.y);
  if ((s.x !== e.x || s.y !== e.y) && e.drin == null && geheLos(z, d, e, { art: 'ausweich', g: null, x: s.x, y: s.y, r: UNTEN })) return;
  bleibStehen(z, d, e, takt, 150 + zufallGanz(z, 100));
}

/* Rekruten sind während der Ausbildung in der Kaserne. */
function alsRekrut(z, d, e, takt) {
  const k = d.kaserne;
  if (k && e.drin === k.id) { e.bis = takt + 100; return; }
  const p = k && zugang(z, d, k);
  if (p && geheLos(z, d, e, { art: 'kaserne', g: k.id, x: p.x, y: p.y, r: OBEN })) return;
  bleibStehen(z, d, e, takt, 150 + zufallGanz(z, 100));
}

/* Wegziehende gehen zum Kartenrand. Gibt es keinen Weg hinaus, sind sie sofort fort. */
function zieheFort(z, d, e) {
  const r = randPunkt(z, d);
  if (r && geheLos(z, d, e, { art: 'rand', g: null, x: r.x, y: r.y, r: UNTEN })) return;
  fort.push(e);
}

/* ================================================================== 6  Ankunft */

function hinein(e, g) { e.drin = g.id; e.sichtbar = false; }

function angekommen(z, d, e, takt) {
  const ziel = e.ziel, g = ziel.g != null ? d.nachId.get(ziel.g) : null;
  const F = VOLK.freizeit, A = VOLK.arbeit;
  e.aktion = 'steht';
  e.richtung = ziel.r ?? UNTEN;
  e.bis = takt;                                   // Vorgabe: gleich neu entscheiden
  switch (ziel.art) {
    case 'heim':
      if (!g || e.heim !== g.id) break;
      hinein(e, g);
      const ph = phase(e, takt);
      if (ph === 'tag') e.bis = bleibeBis(e, takt, bereich(z, F.kurzDaheim), true);
      else if (ph === 'abend') e.bis = grenze(e, takt, false);          // den Abend daheim, dann schlafen
      else schlafe(z, e, takt);
      break;
    case 'arbeit': {
      e.traegt = null;
      if (!g || e.arbeit !== g.id) break;
      const abendschicht = A.abendschicht.includes(g.typ), ph = phase(e, takt);
      if (ph === 'nacht' || (ph === 'abend' && !abendschicht)) break;      // inzwischen ist Feierabend: gar nicht erst hinein
      hinein(e, g);
      e.aktion = 'arbeitet';
      e.bis = bleibeBis(e, takt, bereich(z, ziel.frisch ? A.ersterGang : A.gangAbstand), !abendschicht);
      break;
    }
    case 'lager':
      e.traegt = null;
      if (!g) break;
      hinein(e, g);
      e.bis = takt + bereich(z, A.imLager);
      break;
    case 'feld': {
      const waechst = !!g && ((g.feld && g.feld.gesaet) || feldZustand(z, g).phase !== 'leer');
      e.aktion = waechst ? 'arbeitet' : 'steht';
      e.bis = bleibeBis(e, takt, bereich(z, A.amFeld), true);
      break;
    }
    case 'draussen':
      e.aktion = 'arbeitet';
      e.bis = bleibeBis(e, takt, bereich(z, A.vorDerTuer), true);
      break;
    case 'bau':                                   // auf der Baustelle mit anpacken, solange dort gebaut wird
      if (!g || g.status !== 'bau') break;
      e.aktion = 'arbeitet';
      e.bis = bleibeBisHeim(z, d, e, takt, bereich(z, F.amBau));
      break;
    case 'warten':
      e.bis = bleibeBis(e, takt, bereich(z, A.vorDerTuer), true);
      break;
    case 'treff':
      stelleHin(z, d, e, takt);
      break;
    case 'nacht':                                 // ohne Haus: hier bis zum Morgen bleiben
      planeMorgen(z, e, takt);
      e.bis = e.wach;
      break;
    case 'strasse':
      e.bis = takt + bereich(z, F.schlendern);
      break;
    case 'taverne':
      if (!g) break;
      hinein(e, g);
      /* Wer erst zur Schlafenszeit ankommt, trinkt nur noch einen Schluck. */
      e.bis = phase(e, takt) === 'nacht' ? takt + bereich(z, F.spaetInTaverne) : bleibeBisHeim(z, d, e, takt, bereich(z, F.inTaverne));
      break;
    case 'kaserne':
      if (!g) break;
      hinein(e, g);
      e.aktion = 'arbeitet';
      e.bis = takt + 100;
      break;
    case 'rand':
      fort.push(e);
      break;
    default:                                      // 'posten', 'ausweich': stehen, gleich neu entscheiden
      break;
  }
}

/* ================================================================== Takt */

const fort = [];                                  // wer in diesem Takt die Karte verlässt
const ROLLEN = { frei: 1, arbeiter: 2, soldat: 3, rekrut: 4 };
const standVon = e => (ROLLEN[e.rolle] || 5) * 1000003 + (e.arbeit || 0) * 2 + (e.fort ? 1 : 0);

/** Ein Takt für alle Einwohner: Arbeit und Wohnungen abgleichen, Zuzug und Wegzug, Tagesablauf und Bewegung. */
export function taktEinwohner(z) {
  const takt = z.zeit.takt;
  const d = dorf(z);
  abgleich(z, d, takt);
  zuUndWegzug(z, d, takt);

  for (const e of z.einwohner) {
    if (e.bis === undefined) richteEin(z, e, takt);

    /* Wurde er von außen aus einem Gebäude geholt (Abriss, Pause), oder steht das Gebäude nicht mehr? */
    if (e.drin != null && (e.sichtbar || !d.nachId.has(e.drin))) {
      e.drin = null; e.sichtbar = true; e.bis = takt;
      if (e.aktion === 'schlaeft' || e.aktion === 'arbeitet') e.aktion = 'steht';
    }
    /* Rolle oder Arbeitsplatz haben sich geändert: neu entscheiden. Wer zu Hause schläft, schläft weiter. */
    const stand = standVon(e);
    if (stand !== e.stand) {
      e.stand = stand;
      if (!(e.aktion === 'schlaeft' && e.drin != null && !e.fort)) {
        if (e.pfad) { e.pfad = null; e.aktion = 'steht'; }
        e.traegt = null;
        e.bis = takt;
      }
    }
    if (e.rev !== z.rev) nachUmbau(z, d, e, takt);
    /* Die Baustelle, an der er mithilft, ist fertig (oder weg): gleich etwas anderes tun. */
    if (!e.pfad && e.aktion === 'arbeitet' && e.ziel && e.ziel.art === 'bau' && e.bis > takt) {
      const b = d.nachId.get(e.ziel.g);
      if (!b || b.status !== 'bau') { e.aktion = 'steht'; e.bis = takt; }
    }

    if (e.pfad) schritt(z, d, e, takt);
    else if (takt >= e.bis) entscheide(z, d, e, takt);
  }

  if (fort.length) {
    for (const e of fort) {
      const i = z.einwohner.indexOf(e);
      if (i >= 0) z.einwohner.splice(i, 1);
      zaehler(z).weggezogen++;
      bus.melde('einwohner-weggezogen', { einwohner: e });
    }
    fort.length = 0;
  }
}

/* ================================================================== Auskünfte */

/** Alle, die zum Dorf gehören: Einwohner samt Soldaten auf dem Feldzug und Spähern unterwegs. Danach richten sich Wohnplätze und Zuzug. */
export function dorfZahl(z) {
  let n = einwohnerZahl(z);
  const w = z.welt;
  if (Array.isArray(w?.feldzug?.leute)) n += w.feldzug.leute.length;
  for (const p of Array.isArray(w?.spaeher) ? w.spaeher : []) if (p?.einwohner) n++;
  return n;
}

/** Zahl der Einwohner (Soldaten und Rekruten zählen mit, Wegziehende nicht mehr). */
export function einwohnerZahl(z) {
  let n = 0;
  for (const e of z.einwohner) if (!e.fort) n++;
  return n;
}

/** Wohnplätze aller fertigen Häuser. */
export function wohnplaetze(z) { return dorf(z).plaetze; }

/** Einwohner ohne Arbeit, die eine Stelle annehmen könnten. */
export function freieArbeiter(z) {
  let n = 0;
  for (const e of z.einwohner) if (e.rolle === 'frei' && !e.fort) n++;
  return n;
}

/** Arbeitsplätze aller fertigen, nicht pausierten Betriebe. */
export function arbeitsplaetzeGesamt(z) {
  let n = 0;
  for (const g of z.gebaeude) n += stellen(g, GEBAEUDE[g.typ]);
  return n;
}

/** Besetzung eines Gebäudes: ist = Arbeiter, die gerade zählen · soll = Arbeitsplätze. */
export function besetzung(z, g) {
  const def = GEBAEUDE[g.typ];
  const soll = (def && def.arbeitsplaetze) || 0;
  const ist = def && stellen(g, def) && Array.isArray(g.arbeiter) ? Math.min(g.arbeiter.length, soll) : 0;
  return { ist, soll };
}
