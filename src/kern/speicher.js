/* Spielstand speichern und laden. Liegt nur auf dem Gerät (IndexedDB, Ersatz: localStorage).
   Dazu „Spielstand sichern“ als Text zum Kopieren/als Datei und „Spielstand laden“ aus Text. */

import { migriere } from './zustand.js';
import { spielTakt } from './spiel.js';
import { bus } from './bus.js';

/** Liest einen Spielstand aus JSON-Text, bringt ihn auf den heutigen Aufbau und lässt eine Kopie
    probehalber 30 Takte laufen (ohne Ereignisse). Wirft dabei etwas, gilt der Stand als kaputt → null. */
export function pruefeStand(json) {
  let z;
  try { z = migriere(JSON.parse(json)); } catch { return null; }
  if (!z) return null;
  const probe = JSON.parse(JSON.stringify(z));
  bus.stumm = true;
  try {
    for (let i = 0; i < 30; i++) spielTakt(probe);
    if (!Number.isFinite(probe.zeit.takt) || !Number.isFinite(probe.naechsteId)) return null;
  } catch (fehler) {
    console.error('Spielstand läuft nicht:', fehler);
    return null;
  } finally { bus.stumm = false; }
  return z;
}

const DB = 'imperium', LADEN = 'stand', SCHLUESSEL = 'spielstand';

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
    tx.onerror = () => { db.close(); fehler(tx.error); };
  }));
}

/** Speichert den Zustand. Gibt true zurück, wenn es geklappt hat. */
export async function speichere(z) {
  const text = JSON.stringify(z);
  try { await dbVorgang('readwrite', s => s.put(text, SCHLUESSEL)); return true; }
  catch {
    try { localStorage.setItem(DB + '-' + SCHLUESSEL, text); return true; } catch { return false; }
  }
}

/** Lädt den gespeicherten Zustand oder null. */
export async function lade() {
  let text = null;
  try { text = await dbVorgang('readonly', s => s.get(SCHLUESSEL)); } catch { /* weiter unten */ }
  if (!text) { try { text = localStorage.getItem(DB + '-' + SCHLUESSEL); } catch { /* nichts */ } }
  if (!text) return null;
  const z = pruefeStand(text);
  /* Lässt sich der gespeicherte Stand nicht lesen, wird er aufgehoben, bevor das neue Spiel ihn überschreibt */
  if (!z) { try { localStorage.setItem(DB + '-kaputt-' + new Date().toISOString().slice(0, 16), text); } catch { /* voll */ } }
  return z;
}

/** Löscht den gespeicherten Zustand (Neues Spiel). */
export async function loesche() {
  try { await dbVorgang('readwrite', s => s.delete(SCHLUESSEL)); } catch { /* egal */ }
  try { localStorage.removeItem(DB + '-' + SCHLUESSEL); } catch { /* egal */ }
}

/** Spielstand als Text zum Sichern (Kopieren oder als Datei). */
export function exportiereText(z) {
  const json = JSON.stringify(z);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'IMPERIUM1:' + btoa(bin);
}

/** Liest einen gesicherten Text. Gibt den Zustand zurück oder null, wenn der Text nicht passt. */
export function importiereText(text) {
  try {
    const t = String(text).trim();
    if (!t.startsWith('IMPERIUM1:')) return null;
    const bin = atob(t.slice(10));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return pruefeStand(new TextDecoder().decode(bytes));
  } catch { return null; }
}
