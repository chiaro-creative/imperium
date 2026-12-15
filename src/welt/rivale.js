/* Der Rivale (KONZEPT 14.2). Reine Spiellogik ohne Browser. Zahlen und Anführer in daten/diplomatie.js (RIVALE,
   ANFUEHRER), Texte in texte/diplomatie.js, Bild des Anführers in grafik/anfuehrer.js.

   Regeln:
     - Eines der großen, fernen Völker (RIVALE.kandidaten, keines grenzt an dein Dorf) ist von Anfang an der Rivale,
       fest gewählt aus der Saat der Welt. Er hat einen Anführer mit Namen.
     - Ab dem zweiten Jahr (Tag 24) unterwirft er alle 7 Tage einen Nachbarn seines Reichs: den schwächsten, der frei
       ist (kein Untertan, kein eigenes Reich, zahlt dir keinen Tribut) und den sein Reich um das 1,3-Fache übertrifft.
       Kein Würfeln – alles nach Plan. Findet er keinen, versucht er es am nächsten Tag wieder. Höchstens 6 Untertanen.
       Mit jedem Untertan wird seine Hauptstadt um 5 % ihrer Startstärke stärker.
     - Ab dem dritten Jahr greift er alle 10 Tage nach einem deiner Tributpflichtigen an der Grenze seines Reichs (den mit
       der geringsten Loyalität): die vorhandene Drohung aus welt.js (v.droht, drei Tage Warnung, dann hält das Volk mit
       der Chance Loyalität/100).
     - Die zufälligen KI-Reiche bleiben daneben klein (welt.js unterwerfung: höchstens RIVALE.andereReicheHoechstens
       Untertanen; der Rivale ist dort weder Angreifer noch Opfer).
     - Besiegst du seine Hauptstadt, kommen seine Untertanen frei (neutral, Gunst +30) und er ist kein Rivale mehr.
     - Er meldet sich bei Meilensteinen (1, 3, 5 Untertanen, Drohung, Raub eines Tributpflichtigen), höchstens einmal in
       zwei Tagen; sein Fall wird immer gemeldet.
     - Während z.welt.rivale.ruhtBis (Takt) steht er still (für „Während du weg warst“, KONZEPT 14.7): Seine Pläne
       verschieben sich um die Ruhezeit.

   Zustand z.welt.rivale (nur JSON, fehlt in alten Spielständen – stand(z) legt es beim ersten Zugriff an):
     { volk, naechsteTat (Tag), naechsteDrohung (Tag), letzteMeldung (Tag, −99 = nie), reich: [Untertanen beim
       letzten Blick], gesagt: { schluessel: 1 } (Meilensteine, die schon gemeldet sind), besiegt: null | { tag },
       ruhtBis (Takt), ruheTag (zuletzt verschobener Tag) }

   Ereignisse: 'rivale-tat' { art: 'unterwirft' | 'droht' | 'nimmt', volk, anzahl (Untertanen danach), spricht },
   'rivale-besiegt' { volk, befreit: [ids] }; dazu 'tribut-bedroht' wie bei den KI-Reichen.
   spricht = true: ein Meilenstein, und seit der letzten Meldung sind zwei Tage vergangen – die Oberfläche zeigt nur dann
   eine Meldung (die Chronik hört auf alle). */

import { RIVALE as R, ANFUEHRER } from '../daten/diplomatie.js';
import { WELT } from '../daten/welt.js';
import { VOLK_IDS, SPIELER, volkDef, nachbarnVon } from '../daten/voelker.js';
import { TAKTE_PRO_TAG } from '../kern/zeit.js';
import { festerZufall } from '../kern/zufall.js';
import { bus } from '../kern/bus.js';
import { richteWeltEin } from './welt.js';
import { befreie } from './diplomatie.js';
import { istAbwesend } from '../kern/abwesenheit.js';

const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const zwei = w => Math.round(w * 100) / 100;

function welt(z) { return obj(z.welt) && z.welt.voelker ? z.welt : richteWeltEin(z); }

/** Welches Volk ist bei dieser Saat der Rivale? Fest, rührt den Zufall der Welt nicht an. Nie ein Nachbar des Dorfs. */
export function waehleRivale(saat) {
  const r = festerZufall(((saat | 0) ^ 0x2B1A7E) | 0);
  r(); r();
  const frei = R.kandidaten.filter(id => volkDef(id) && !nachbarnVon(SPIELER.id).includes(id));
  return frei[Math.floor(r() * frei.length)] || frei[0];
}

/** Der Zustand des Rivalen (legt ihn an und bringt ihn in Ordnung). */
export function stand(z) {
  const w = welt(z);
  let r = w.rivale;
  if (!obj(r) || !R.kandidaten.includes(r.volk) || nachbarnVon(SPIELER.id).includes(r.volk)) {
    r = w.rivale = { volk: waehleRivale(w.saat), naechsteTat: R.abTag, naechsteDrohung: R.drohAbTag, letzteMeldung: -99,
      reich: [], gesagt: {}, besiegt: null, ruhtBis: 0 };
    const h = w.voelker[r.volk];
    if (h && h.haltung === 'tribut') r.besiegt = { tag: zahl(w.tag) ? w.tag : 0, still: true };   // alter Stand: er zahlt dir schon Tribut – es gab ihn nie, keine Meldung
    else if (h && h.herr != null) h.herr = null;                     // alter Stand: er war Untertan eines anderen Reichs – ein Rivale ist frei
    r.reich = untertanen(w, r.volk);
  }
  if (!zahl(r.naechsteTat)) r.naechsteTat = R.abTag;
  if (!zahl(r.naechsteDrohung)) r.naechsteDrohung = R.drohAbTag;
  if (!zahl(r.letzteMeldung)) r.letzteMeldung = -99;
  if (!Array.isArray(r.reich)) r.reich = [];
  r.reich = r.reich.filter(id => volkDef(id) && id !== r.volk);
  if (!obj(r.gesagt)) r.gesagt = {};
  if (!obj(r.schonBis)) r.schonBis = {};
  if (r.besiegt != null && !(obj(r.besiegt) && zahl(r.besiegt.tag))) r.besiegt = { tag: 0 };
  if (r.besiegt === undefined) r.besiegt = null;
  if (!zahl(r.ruhtBis)) r.ruhtBis = 0;
  return r;
}

function untertanen(w, herr) { return VOLK_IDS.filter(id => w.voelker[id] && w.voelker[id].herr === herr); }

/* Stärke des ganzen Reichs wie bei den KI-Reichen (welt.js reichStaerke) */
function kraft(w, id) {
  let s = w.voelker[id].staerke;
  for (const u of untertanen(w, id)) s += w.voelker[u].staerke * WELT.ki.reichAnteil;
  return s;
}

/** Ist dieses Volk gerade der (noch nicht besiegte) Rivale? */
export function istRivale(z, id) {
  const r = stand(z);
  return !r.besiegt && r.volk === id;
}

/** Steht der Rivale still bis zu diesem Takt? (KONZEPT 14.7 – „Während du weg warst“) */
export function rivaleRuht(z, bisTakt) {
  const r = stand(z);
  if (zahl(bisTakt)) r.ruhtBis = Math.max(r.ruhtBis, bisTakt);
}

/** Alles über den Rivalen für Kopfzeile und Tafel. → { volk, name (Volk), anfuehrer { name, beiname }, untertanen [ids],
    voelker (Zahl der Völker in seinem Reich, er selbst eingeschlossen), besiegt, naechsteTatTage (null, wenn er nichts
    plant: besiegt, voll oder vor dem zweiten Jahr: Tage bis zum ersten Mal) } */
export function rivaleInfo(z) {
  const w = welt(z), r = stand(z), def = volkDef(r.volk), a = ANFUEHRER[r.volk] || { name: def.name, beiname: '' };
  const u = untertanen(w, r.volk), tag = Math.floor(z.zeit.takt / TAKTE_PRO_TAG);
  const plant = !r.besiegt && u.length < R.untertanenHoechstens;
  return {
    volk: r.volk, name: def.name, anfuehrer: { name: a.name, beiname: a.beiname }, untertanen: r.besiegt ? [] : u,
    voelker: r.besiegt ? 0 : 1 + u.length, besiegt: !!r.besiegt, naechsteTatTage: plant ? Math.max(0, r.naechsteTat - tag) : null
  };
}

/* Bericht wie welt.js neuerBericht (dieselbe Liste, dieselbe Nummerierung) */
function bericht(w, b) {
  if (!Array.isArray(w.berichte)) w.berichte = [];
  if (!zahl(w.naechsterBericht)) w.naechsterBericht = w.berichte.length + 1;
  b.id = w.naechsterBericht++;
  w.berichte.unshift(b);
  if (w.berichte.length > WELT.berichteHoechstens) w.berichte.length = WELT.berichteHoechstens;
  return b;
}

/* Meldung: spricht er? schluessel = Meilenstein (einmal im Spiel), true = jedes Mal ein Anlass, null = kein Anlass.
   Höchstens eine Meldung in RIVALE.meldungAbstandTage Tagen. */
function tat(r, tag, art, volk, anzahl, schluessel) {
  let spricht = false;
  const neu = schluessel === true || (typeof schluessel === 'string' && !r.gesagt[schluessel]);
  if (neu && tag - r.letzteMeldung >= R.meldungAbstandTage) {
    spricht = true; r.letzteMeldung = tag;
    if (typeof schluessel === 'string') r.gesagt[schluessel] = 1;
  }
  bus.melde('rivale-tat', { art, volk, anzahl, spricht, rivale: r.volk });
}

/* So viele deiner Tributpflichtigen bedroht er gerade (jede Drohung kann ihm einen Untertan bringen). */
function drohtGerade(w, volk) {
  let n = 0;
  for (const id in w.voelker) if (obj(w.voelker[id].droht) && w.voelker[id].droht.von === volk) n++;
  return n;
}

/* Den schwächsten freien Nachbarn seines Reichs unterwerfen. → ID oder null */
function unterwirf(z, w, r, tag) {
  const reich = [r.volk, ...untertanen(w, r.volk)];
  if (reich.length - 1 + drohtGerade(w, r.volk) >= R.untertanenHoechstens) return null;   // offene Drohungen zählen mit
  const k = kraft(w, r.volk);
  const grenze = new Set();
  for (const id of reich) for (const n of nachbarnVon(id)) grenze.add(n);
  const geschuetzt = tag < WELT.ki.nachbarnSicherBisTag ? nachbarnVon(SPIELER.id) : [];
  const ziele = [...grenze].filter(id => {
    const v = w.voelker[id];
    return v && !reich.includes(id) && v.herr === null && v.haltung !== 'tribut' && untertanen(w, id).length === 0
      && !geschuetzt.includes(id) && k >= v.staerke * R.ueberlegen;
  }).sort((a, b) => w.voelker[a].staerke - w.voelker[b].staerke || (a < b ? -1 : 1));
  if (!ziele.length) return null;
  const ziel = ziele[0], v = w.voelker[ziel], h = w.voelker[r.volk];
  v.herr = r.volk; v.gewarnt = false;
  v.staerke = zwei(v.staerke * WELT.ki.opferSchwaechung);
  h.staerke = zwei(h.staerke + volkDef(r.volk).staerke * R.staerkeJeUntertan);
  bericht(w, { art: 'unterwerfung', takt: z.zeit.takt, volk: ziel, herr: r.volk, rivale: true });
  return ziel;
}

/* Nach einem deiner Tributpflichtigen an seiner Grenze greifen (Drohung aus welt.js). → ID oder null */
function drohe(z, w, r) {
  const reich = [r.volk, ...untertanen(w, r.volk)];
  if (reich.length - 1 + drohtGerade(w, r.volk) >= R.untertanenHoechstens) return null;   // sein Reich ist voll: er greift nicht weiter
  const k = kraft(w, r.volk);
  const ziele = [];
  for (const id of reich) for (const n of nachbarnVon(id)) {
    const v = w.voelker[n];
    if (v && v.haltung === 'tribut' && !v.droht && !ziele.includes(n) && !(r.schonBis[n] > w.tag)
      && k >= v.staerke * WELT.ki.unterwerfungUeberlegen) ziele.push(n);
  }
  if (!ziele.length) return null;
  ziele.sort((a, b) => (w.voelker[a].loyalitaet ?? 0) - (w.voelker[b].loyalitaet ?? 0) || (a < b ? -1 : 1));
  const ziel = ziele[0];
  w.voelker[ziel].droht = { von: r.volk, tag: w.tag + WELT.ki.tributDrohTage };
  bus.melde('tribut-bedroht', { volk: ziel, von: r.volk, tage: WELT.ki.tributDrohTage });
  return ziel;
}

/** Fällt der Rivale? Aus welt.js beendeGefecht nach einem Sieg über volkId; befreit = seine Untertanen vor dem Kampf.
    → true, wenn es der Rivale war. */
export function rivaleFaellt(z, volkId, befreit = []) {
  const w = welt(z), r = stand(z);
  if (r.besiegt || r.volk !== volkId) return false;
  const frei = [...new Set([...befreit, ...r.reich])].filter(id => id !== r.volk && w.voelker[id] && (w.voelker[id].herr === null || w.voelker[id].herr === r.volk));
  befreie(z, frei);
  r.besiegt = { tag: Math.floor(z.zeit.takt / TAKTE_PRO_TAG) };
  r.reich = [];
  bus.melde('rivale-besiegt', { volk: r.volk, befreit: frei });
  return true;
}

/** Einmal je Spieltag (aus welt.js taeglich, nach Unterwerfung und Drohung der KI-Reiche). */
export function taeglichRivale(z, tag) {
  const w = welt(z), r = stand(z);
  if (r.besiegt) return;
  const h = w.voelker[r.volk];
  if (h.haltung === 'tribut') { rivaleFaellt(z, r.volk, untertanen(w, r.volk)); return; }   // auf anderem Weg besiegt
  if (z.zeit.takt < r.ruhtBis || istAbwesend(z)) {                // er steht still (auch „Während du weg warst“, KONZEPT 14.7): seine Pläne rücken mit
    if (r.ruheTag !== tag) { r.ruheTag = tag; r.naechsteTat++; r.naechsteDrohung++; }
    r.reich = untertanen(w, r.volk);
    return;
  }
  /* Wer ist neu in seinem Reich, ohne dass er ihn selbst unterworfen hat? Dann hat ihm die Drohung einen deiner
     Tributpflichtigen gebracht. */
  const jetzt = untertanen(w, r.volk);
  for (const id of jetzt) if (!r.reich.includes(id)) tat(r, tag, 'nimmt', id, jetzt.length, true);
  /* Was du ihm abgenommen hast, lässt er eine Weile in Ruhe – sonst holt er sich immer dasselbe Volk zurück */
  for (const id of r.reich) if (!jetzt.includes(id) && w.voelker[id] && w.voelker[id].haltung === 'tribut') r.schonBis[id] = tag + R.schonTage;
  for (const id in r.schonBis) if (!(r.schonBis[id] > tag)) delete r.schonBis[id];
  r.reich = jetzt;
  if (tag >= R.abTag && tag >= r.naechsteTat) {
    const ziel = unterwirf(z, w, r, tag);
    if (ziel) {
      r.naechsteTat = tag + R.abstandTage;
      r.reich = untertanen(w, r.volk);
      const n = r.reich.length;
      tat(r, tag, 'unterwirft', ziel, n, R.meilensteine.includes(n) ? 'untertanen-' + n : null);
    } else r.naechsteTat = tag + 1;
  }
  if (tag >= R.drohAbTag && tag >= r.naechsteDrohung) {
    const ziel = drohe(z, w, r);
    if (ziel) {
      r.naechsteDrohung = tag + R.drohAbstandTage;
      tat(r, tag, 'droht', ziel, r.reich.length, true);
    } else r.naechsteDrohung = tag + 1;
  }
}
