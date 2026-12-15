/* Chronik (KONZEPT 14.6): Das Spiel schreibt mit, was dem Dorf geschieht. Dieses Modul hört auf den Bus und legt
   Einträge an; die Sätze entstehen erst beim Anzeigen (ui/fenster-chronik.js, Texte src/texte/chronik.js).
   Docs: doku/veteranen-chronik.md

   Im Zustand (angelegt beim ersten Zugriff mit stand(z), alte Spielstände haben es nicht):
     z.chronik = {
       eintraege: [ { tag, jahr, jahreszeit, art, werte } ]   älteste zuerst, höchstens CHRONIK.hoechstens
                    tag = Spieltag seit Beginn (0 …), jahr ab 1, jahreszeit 0 Frühling … 3 Winter
       winter:    true, sobald der erste Winter überstanden ist (oder der Stand schon älter war)
     }
   Ist die Chronik voll, fällt der älteste Eintrag mit dem kleinsten Gewicht (GEWICHT) heraus – Kleinigkeiten zuerst.

   Arten und ihre werte (Volk = Schlüssel aus daten/voelker.js; Namen kurz als Liste [ [name, beiname?, w?] ] – das
   spart Platz im Spielstand; namenAus(liste) macht daraus { name, beiname?, w? }):
     gruendung      { leute }                       neues Spiel
     start          { leute }                       alter Spielstand: „Hier beginnt die Chronik“, dazu sofort:
     forum          { stufe, stand? }               Forum-Stufe (stand: 1 = beim Beginn der Chronik schon so)
     tribut-stand   { voelker: [Volk] }             wer beim Beginn der Chronik schon Tribut zahlt
     winter         {}                              erster überstandener Winter
     feldzug        { volk, sieg, rueckzug?, namen?, uebrige? }   namen = gefallene Erfahrene und Veteranen, uebrige = Zahl der anderen Toten
     ueberfall      { volk, sieg, namen?, uebrige?, einwohner? }  einwohner = gefallene Leute an der Mauer (Zahl)
     tribut-gewonnen { volk }  (nicht, wenn der Feldzug-Eintrag davor es schon sagt)
     tribut-verloren { volk, herr? }
     triumphbogen   {}            geeint {}
     veteran        { namen }     neue Veteranen (alle aus einem Kampf in einem Eintrag)
     buendnis { volk }, frieden { volk }, rivale-tat { art, volk }, rivale-besiegt { volk }, gerodet { seite, nummer },
     erntefest { jahr }, dorf-ereignis { schluessel, wahl } (nur auffällige, siehe istAuffaellig) */

import { bus } from '../kern/bus.js';
import { spiel } from '../kern/aktuell.js';
import { zeitInfo } from '../kern/zeit.js';

export const CHRONIK = { hoechstens: 300, namenHoechstens: 5 };

/** Gewicht je Art: 1 = Kleinigkeit (fällt zuerst heraus), 3 = bleibt am längsten. */
export const GEWICHT = {
  gruendung: 3, start: 3, forum: 3, 'tribut-stand': 3, triumphbogen: 3, geeint: 3, 'rivale-besiegt': 3,
  winter: 2, feldzug: 2, ueberfall: 2, 'tribut-verloren': 2, veteran: 2, buendnis: 2, frieden: 2, 'rivale-tat': 2,
  'tribut-gewonnen': 1, gerodet: 1, erntefest: 1, 'dorf-ereignis': 1
};

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/* Dorf-Ereignisse (KONZEPT 14.4), die in die Chronik kommen: alle mit daten.auffaellig, dazu diese Schlüssel. Wer
   Dorf-Ereignisse baut, kann hier oder mit auffaellig: true nachtragen; der Satz steht unter chronik.dorf.<schluessel>. */
export const AUFFAELLIGE_DORF_EREIGNISSE = ['fest', 'fund', 'schatz', 'wanderarbeiter', 'haendler', 'tier'];

export function istAuffaellig(d) {
  return !!d && (d.auffaellig === true || AUFFAELLIGE_DORF_EREIGNISSE.includes(d.schluessel));
}

/** Die Chronik im Spielstand; legt sie beim ersten Zugriff an. Ein neues Spiel (erster Tag, Forum 1, noch kein Kampf)
    beginnt mit der Gründung; ein älterer Stand mit „Hier beginnt die Chronik“ und dem, was sich aus ihm ablesen lässt. */
export function stand(z) {
  if (obj(z.chronik) && Array.isArray(z.chronik.eintraege)) return z.chronik;
  const c = z.chronik = { eintraege: [], winter: false };
  const zi = zeitInfo(z);
  const leute = Array.isArray(z.einwohner) ? z.einwohner.filter(e => e && !e.fort).length : 0;
  const neu = zi.tagNr === 0 && (z.forum?.stufe || 1) === 1 && !(z.welt?.kaempfe > 0);
  if (neu) { schreibe(z, 'gruendung', { leute }); return c; }
  c.winter = zi.jahr > 1;                                         // der erste Winter liegt schon hinter ihm
  schreibe(z, 'start', { leute });
  if ((z.forum?.stufe || 1) > 1) schreibe(z, 'forum', { stufe: z.forum.stufe, stand: 1 });
  const tribut = Object.keys(z.welt?.voelker || {}).filter(id => z.welt.voelker[id]?.haltung === 'tribut');
  if (tribut.length) schreibe(z, 'tribut-stand', { voelker: tribut });
  if (z.statistik?.bau?.triumphbogen) schreibe(z, 'triumphbogen', { stand: 1 });
  if (z.welt?.geeint) schreibe(z, 'geeint', { stand: 1 });
  return c;
}

/** Alle Einträge (älteste zuerst). */
export function eintraege(z) { return stand(z).eintraege; }

/** Schreibt einen Eintrag (mit Tag, Jahr und Jahreszeit von jetzt). → der Eintrag */
export function schreibe(z, art, werte = {}) {
  const c = obj(z.chronik) && Array.isArray(z.chronik.eintraege) ? z.chronik : stand(z);
  const zi = zeitInfo(z);
  const e = { tag: zi.tagNr, jahr: zi.jahr, jahreszeit: zi.jahreszeit, art, werte };
  c.eintraege.push(e);
  kuerze(c);
  return e;
}

/* Hält die Obergrenze: Solange zu viele da sind, fällt der älteste Eintrag mit dem kleinsten Gewicht heraus. */
function kuerze(c) {
  while (c.eintraege.length > CHRONIK.hoechstens) {
    let min = Infinity, wo = 0;
    c.eintraege.forEach((e, i) => { const g = GEWICHT[e.art] ?? 1; if (g < min) { min = g; wo = i; } });
    c.eintraege.splice(wo, 1);
  }
}

/** Jahre, in denen etwas steht (aufsteigend). */
export function jahre(z) {
  return [...new Set(eintraege(z).map(e => e.jahr))].sort((a, b) => a - b);
}

/* Ein Name kurz: [name], [name, beiname] oder [name, beiname | 0, 1] (Frau). */
function kurz(n) {
  const t = [String(n && n.name || '')];
  if (n && n.beiname) t.push(n.beiname);
  if (n && n.w) { if (t.length < 2) t.push(0); t.push(1); }
  return t;
}

/** Namen aus der Chronik zurück in die Form { name, beiname?, w? } (für veteranen.js vollerName). */
export function namenAus(liste) {
  return (Array.isArray(liste) ? liste : []).map(t => {
    if (!Array.isArray(t)) return t && typeof t === 'object' ? t : { name: String(t ?? '') };
    const n = { name: String(t[0] ?? '') };
    if (t[1]) n.beiname = t[1];
    if (t[2]) n.w = 1;
    return n;
  });
}

/* Namen kurz halten: höchstens CHRONIK.namenHoechstens, der Rest zählt zu den übrigen. */
function kurzeNamen(g) {
  if (!g || !Array.isArray(g.namen)) return {};
  const namen = g.namen.slice(0, CHRONIK.namenHoechstens).map(kurz);
  const uebrige = (g.uebrige | 0) + Math.max(0, g.namen.length - namen.length);
  const aus = {};
  if (namen.length) aus.namen = namen;
  if (uebrige > 0) aus.uebrige = uebrige;
  return aus;
}

const letzter = z => { const l = eintraege(z); return l[l.length - 1] || null; };

/* ------------------------------------------------------------------ Lauscher */

/* Was auf welches Ereignis geschrieben wird. Jeder Lauscher bekommt (z, daten). */
const LAUSCHER = {
  'forum-ausgebaut': (z, d) => {
    const l = letzter(z);
    if (d && d.stufe > 1 && !(l && l.art === 'forum' && l.werte.stufe === d.stufe)) schreibe(z, 'forum', { stufe: d.stufe });
  },
  'jahreszeit-begonnen': (z, d) => {
    const c = stand(z);
    if (!c.winter && d && d.jahreszeit === 0 && d.jahr > 1) { c.winter = true; schreibe(z, 'winter', {}); }
  },
  'feldzug-kampf': (z, d) => {
    const b = d && d.bericht;
    if (!b) return;
    const w = { volk: b.volk, sieg: b.sieg ? 1 : 0, ...kurzeNamen(b.gefallene) };
    if (b.rueckzug) w.rueckzug = 1;
    schreibe(z, 'feldzug', w);
  },
  'ueberfall-vorbei': (z, d) => {
    const b = d && d.bericht;
    if (!b) return;
    const w = { volk: b.volk, sieg: b.sieg ? 1 : 0, ...kurzeNamen(b.gefallene) };
    if (Array.isArray(b.toteEinwohner) && b.toteEinwohner.length) w.einwohner = b.toteEinwohner.length;
    schreibe(z, 'ueberfall', w);
  },
  'volk-tributpflichtig': (z, d) => {
    const l = letzter(z);
    if (l && l.art === 'feldzug' && l.werte.sieg && l.werte.volk === d.volk && l.tag === zeitInfo(z).tagNr) return;   // steht schon da
    schreibe(z, 'tribut-gewonnen', { volk: d.volk });
  },
  'tribut-verloren': (z, d) => schreibe(z, 'tribut-verloren', d.herr ? { volk: d.volk, herr: d.herr } : { volk: d.volk }),
  'volk-abgefallen': (z, d) => schreibe(z, 'tribut-verloren', { volk: d.volk }),
  'triumphbogen-fertig': z => schreibe(z, 'triumphbogen', {}),
  'welt-geeint': z => schreibe(z, 'geeint', {}),
  veteran: (z, d) => {
    if (!d || d.rang !== 'veteran') return;                     // Erfahrene stehen nicht einzeln in der Chronik
    const n = kurz(obj(d.teile) ? d.teile : { name: String(d.name || '') });
    const l = letzter(z);
    if (l && l.art === 'veteran' && l.tag === zeitInfo(z).tagNr && l.werte.namen.length < CHRONIK.namenHoechstens) l.werte.namen.push(n);
    else schreibe(z, 'veteran', { namen: [n] });
  },
  /* KONZEPT 14.9 – melden andere Teile (Diplomatie, Rivale, Roden, Jahreszeiten, Dorf-Ereignisse) */
  buendnis: (z, d) => schreibe(z, 'buendnis', { volk: d.volk }),
  frieden: (z, d) => schreibe(z, 'frieden', { volk: d.volk }),
  'rivale-tat': (z, d) => schreibe(z, 'rivale-tat', d.rivale ? { art: d.art, volk: d.volk, rivale: d.rivale } : { art: d.art, volk: d.volk }),
  'rivale-besiegt': (z, d) => schreibe(z, 'rivale-besiegt', { volk: d.volk }),
  gerodet: (z, d) => schreibe(z, 'gerodet', { seite: d.seite, nummer: d.nummer }),
  erntefest: (z, d) => schreibe(z, 'erntefest', { jahr: d.jahr }),
  'dorf-ereignis': (z, d) => { if (istAuffaellig(d)) schreibe(z, 'dorf-ereignis', { schluessel: d.schluessel, wahl: d.wahl }); }
};

/** Hängt die Chronik an den Bus. holeZ() liefert den Spielstand, in den geschrieben wird (Vorgabe: das laufende
    Spiel). Beim Laden eines Spielstands wird die Chronik angelegt. → Funktion zum Abhängen */
export function starteChronik(holeZ = () => spiel.z) {
  const ab = [];
  const sicher = fn => daten => {
    const z = holeZ();
    if (!z || !Array.isArray(z.einwohner)) return;
    fn(z, daten || {});
  };
  ab.push(bus.an('spiel-geladen', sicher(z => stand(z))));
  for (const name in LAUSCHER) ab.push(bus.an(name, sicher(LAUSCHER[name])));
  const z = holeZ();
  if (z && Array.isArray(z.einwohner)) stand(z);
  return () => { for (const f of ab) f(); };
}
