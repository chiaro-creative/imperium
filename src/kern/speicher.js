/* Spielstand speichern und laden. Liegt nur auf dem Gerät (IndexedDB, Ersatz: localStorage).
   Dazu „Spielstand sichern“ als Text zum Kopieren/als Datei und „Spielstand laden“ aus Text.

   Alte Stände (Version 1, KONZEPT 15.4) gehen beim Laden durch die Übernahme (dorf/uebernahme.js), immer in dieser Reihenfolge:
     1. prüfen, ob der alte Stand läuft
     2. eine Kopie übernehmen und zur Probe laufen lassen
     3. den alten Stand unverändert unter eigenem Schlüssel sichern und zurücklesen – ohne Sicherung gilt die Übernahme nicht
     4. den neuen Stand speichern
   Geht bis 3 etwas schief, kommt der alte Stand unverändert zurück: Man spielt weiter, beim nächsten Laden wird es wieder versucht.

   Schlüssel (IndexedDB „imperium“, Ablage „stand“; im localStorage mit „imperium-“ davor):
     spielstand                  der laufende Stand
     sicherung-v1-<Zeit>         ein alter Stand vor der Übernahme. Wird nie überschrieben und nie gelöscht, auch nicht bei „Neues Spiel“
     sicherung-fremd-<Zeit>      ein Stand, der beim Start nicht zu lesen war und sonst überschrieben würde */

import { migriere } from './zustand.js';
import { spielTakt } from './spiel.js';
import { bus } from './bus.js';
import { brauchtUebernahme, uebernimm } from '../dorf/uebernahme.js';

/* Läuft dieser Stand? Rechnet eine Kopie so viele Takte weiter (ohne Ereignisse). Steht sie gerade wegen einer Übernahme
   still, wird so gerechnet, als wäre alles aufgestellt. */
function laeuft(z, takte) {
  const probe = JSON.parse(JSON.stringify(z));
  if (probe.uebernahme) probe.uebernahme.phase = 'fertig';
  const stumm = bus.stumm;
  bus.stumm = true;
  try {
    for (let i = 0; i < takte; i++) spielTakt(probe);
    return Number.isFinite(probe.zeit.takt) && Number.isFinite(probe.naechsteId);
  } catch (fehler) {
    console.error('Spielstand läuft nicht:', fehler);
    return false;
  } finally { bus.stumm = stumm; }
}

/** Liest einen Spielstand aus JSON-Text, bringt ihn auf den heutigen Aufbau und lässt eine Kopie
    probehalber 30 Takte laufen (ohne Ereignisse). Wirft dabei etwas, gilt der Stand als kaputt → null.
    Ein alter Stand bleibt dabei ein alter (Version 1). */
export function pruefeStand(json) {
  let z;
  try { z = migriere(JSON.parse(json)); } catch { return null; }
  return z && laeuft(z, 30) ? z : null;
}

/** Ein alter Stand als JSON-Text → der übernommene Stand (dorf/uebernahme.js) oder null, wenn er nicht sicher läuft.
    Verändert und speichert nichts. */
export function uebernommen(json) {
  const stumm = bus.stumm;
  bus.stumm = true;
  try {
    const z = migriere(JSON.parse(json));
    if (!z || !uebernimm(z)) return null;
    const neu = migriere(JSON.parse(JSON.stringify(z)));       // so, wie er aus dem Speicher zurückkommt
    return neu && laeuft(neu, 300) ? neu : null;
  } catch (fehler) {
    console.error('Übernahme fehlgeschlagen:', fehler);
    return null;
  } finally { bus.stumm = stumm; }
}

/* ------------------------------------------------------------------ Ablage */

const DB = 'imperium', LADEN = 'stand', SCHLUESSEL = 'spielstand', SICHERUNG = 'sicherung-';

function oeffne() {
  return new Promise((ok, fehler) => {
    if (typeof indexedDB === 'undefined') return fehler(new Error('keine IndexedDB'));
    const anfrage = indexedDB.open(DB, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(LADEN);
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => fehler(anfrage.error);
  });
}

function dbVorgang(art, fn) {
  return oeffne().then(db => new Promise((ok, fehler) => {
    const tx = db.transaction(LADEN, art);
    const anfrage = fn(tx.objectStore(LADEN));
    tx.oncomplete = () => { db.close(); ok(anfrage?.result); };
    tx.onerror = tx.onabort = () => { db.close(); fehler(tx.error || new Error('abgebrochen')); };
  }));
}

/* Der Ersatz für Geräte ohne IndexedDB */
const ersatz = {
  lies(k) { try { return localStorage.getItem(DB + '-' + k); } catch { return null; } },
  schreib(k, text) { try { localStorage.setItem(DB + '-' + k, text); return localStorage.getItem(DB + '-' + k) === text; } catch { return false; } },
  loesche(k) { try { localStorage.removeItem(DB + '-' + k); } catch { /* egal */ } },
  schluessel() {
    const aus = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(DB + '-')) aus.push(k.slice(DB.length + 1)); } } catch { /* nichts */ }
    return aus;
  }
};

const warte = ms => new Promise(ok => setTimeout(ok, ms));

/* true, wenn die IndexedDB beim Start nicht zu lesen war: Vielleicht liegt dort ein Stand. Dann wird er vor dem ersten
   Überschreiben gesichert. */
let ungelesen = false;

/** Speichert den Zustand. Gibt true zurück, wenn es geklappt hat. */
export async function speichere(z) {
  const text = JSON.stringify(z);
  try {
    if (ungelesen) {
      const alt = await dbVorgang('readonly', s => s.get(SCHLUESSEL));
      if (alt && alt !== text) { if (!await sichere(alt, 'fremd')) return ersatz.schreib(SCHLUESSEL, text); }
      ungelesen = false;
    }
    await dbVorgang('readwrite', s => s.put(text, SCHLUESSEL));
    ersatz.loesche(SCHLUESSEL);              // sonst läge dort ein älterer Stand
    return true;
  } catch { return ersatz.schreib(SCHLUESSEL, text); }
}

/* Der gespeicherte Text: aus der IndexedDB (drei Versuche, sie antwortet auf Handys beim Start manchmal nicht) oder dem Ersatz.
   Gibt es beide, gilt der weiter gespielte. */
async function liesGespeicherten() {
  let text = null;
  ungelesen = false;
  for (let versuch = 0; versuch < 3; versuch++) {
    try { text = await dbVorgang('readonly', s => s.get(SCHLUESSEL)); ungelesen = false; break; }
    catch { ungelesen = typeof indexedDB !== 'undefined'; if (!ungelesen) break; await warte(200); }
  }
  const zweiter = ersatz.lies(SCHLUESSEL);
  if (!text || !zweiter) return text || zweiter;
  const rang = t => { try { const z = JSON.parse(t); return [Number(z.version) || 0, Number(z.zeit?.takt) || 0]; } catch { return [-1, 0]; } };
  const a = rang(text), b = rang(zweiter);
  return b[0] > a[0] || (b[0] === a[0] && b[1] > a[1]) ? zweiter : text;
}

/** Lädt den gespeicherten Zustand oder null. Ein alter Stand wird dabei gesichert und übernommen (siehe oben). */
export async function lade() {
  const text = await liesGespeicherten();
  if (!text) return null;
  const z = pruefeStand(text);
  /* Lässt sich der gespeicherte Stand nicht lesen, wird er aufgehoben, bevor das neue Spiel ihn überschreibt */
  if (!z) { await sichere(text, 'fremd'); return null; }
  const neu = await uebernimmSicher(text, z);
  if (neu !== z) await speichere(neu);
  return neu;
}

/* Alter Stand: erst sichern, dann übernehmen. Klappt eins davon nicht, kommt z zurück, wie es ist. */
async function uebernimmSicher(json, z) {
  if (!brauchtUebernahme(z)) return z;
  const neu = uebernommen(json);
  return neu && await sichere(json, 'v' + z.version) ? neu : z;
}

/** Löscht den gespeicherten Zustand (Neues Spiel). Sicherungen bleiben. */
export async function loesche() {
  try { await dbVorgang('readwrite', s => s.delete(SCHLUESSEL)); } catch { /* egal */ }
  ersatz.loesche(SCHLUESSEL);
}

/* ------------------------------------------------------------------ Sicherungen */

/* Alle Sicherungen: [{ schluessel, text }], die neueste zuerst. */
async function alleSicherungen() {
  const aus = [];
  try {
    const schluessel = (await dbVorgang('readonly', s => s.getAllKeys())).filter(k => String(k).startsWith(SICHERUNG));
    for (const k of schluessel) aus.push({ schluessel: k, text: await dbVorgang('readonly', s => s.get(k)) });
  } catch { /* ohne IndexedDB */ }
  for (const k of ersatz.schluessel()) if (k.startsWith(SICHERUNG)) aus.push({ schluessel: k, text: ersatz.lies(k) });
  const zeit = s => s.schluessel.slice(s.schluessel.indexOf('-', SICHERUNG.length) + 1);
  return aus.filter(s => typeof s.text === 'string').sort((a, b) => (zeit(a) < zeit(b) ? 1 : -1));
}

/* Legt den Text unverändert ab und liest ihn zur Probe zurück. Eine vorhandene Sicherung wird nie überschrieben; liegt genau
   dieser Text schon da, reicht das. → Schlüssel oder null */
async function sichere(text, art) {
  const da = (await alleSicherungen()).find(s => s.text === text);
  if (da) return da.schluessel;
  const schluessel = SICHERUNG + art + '-' + new Date().toISOString();
  try {
    await dbVorgang('readwrite', s => s.add(text, schluessel));              // add: schlägt fehl, wenn es den Schlüssel gibt
    if (await dbVorgang('readonly', s => s.get(schluessel)) === text) return schluessel;
  } catch { /* Ersatz */ }
  return ersatz.lies(schluessel) === null && ersatz.schreib(schluessel, text) ? schluessel : null;
}

/** Was an alten Ständen gesichert ist, der neueste zuerst: [{ schluessel, zeit (Date), forum, takt }]. */
export async function sicherungen() {
  return (await alleSicherungen()).map(s => {
    let z = {};
    try { z = JSON.parse(s.text); } catch { /* steht trotzdem in der Liste */ }
    return { schluessel: s.schluessel, zeit: new Date(s.schluessel.slice(s.schluessel.indexOf('-', SICHERUNG.length) + 1)), forum: z.forum?.stufe ?? null, takt: z.zeit?.takt ?? null };
  });
}

/** Eine Sicherung als Text, wie ihn „Spielstand laden“ annimmt (ohne Angabe: der neueste Stand vor einer Übernahme, sonst
    die neueste überhaupt). → Text oder null */
export async function sicherungAlsText(schluessel = null) {
  const alle = await alleSicherungen();
  const s = schluessel === null ? alle.find(s => s.schluessel.startsWith(SICHERUNG + 'v')) || alle[0] : alle.find(s => s.schluessel === schluessel);
  return s ? alsText(s.text) : null;
}

/* ------------------------------------------------------------------ Als Text */

function alsText(json) {
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'IMPERIUM1:' + btoa(bin);
}

function ausText(text) {
  try {
    const t = String(text).trim();
    if (!t.startsWith('IMPERIUM1:')) return null;
    return new TextDecoder().decode(Uint8Array.from(atob(t.slice(10)), c => c.charCodeAt(0)));
  } catch { return null; }
}

/** Spielstand als Text zum Sichern (Kopieren oder als Datei). */
export function exportiereText(z) { return alsText(JSON.stringify(z)); }

/** Liest einen gesicherten Text. Gibt den Zustand zurück oder null, wenn der Text nicht passt. Ein alter Stand kommt unverändert
    (Version 1) zurück – im Spiel deshalb ladeText benutzen. */
export function importiereText(text) {
  const json = ausText(text);
  return json === null ? null : pruefeStand(json);
}

/** „Spielstand laden“ aus Text: wie importiereText, ein alter Stand wird dabei gesichert und übernommen. Speichert den neuen
    Stand nicht. → Zustand oder null */
export async function ladeText(text) {
  const json = ausText(text), z = json === null ? null : pruefeStand(json);
  return z ? uebernimmSicher(json, z) : null;
}
