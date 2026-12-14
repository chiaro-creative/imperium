/* Ereignisbus: lose Verbindung zwischen den Teilen des Spiels.
   bus.an('tag-begonnen', daten => …)  ·  bus.melde('tag-begonnen', {…})
   Die Liste aller Ereignisse steht in ARCHITEKTUR.md. */

const hoerer = new Map();

export const bus = {
  an(name, fn) {
    if (!hoerer.has(name)) hoerer.set(name, new Set());
    hoerer.get(name).add(fn);
    return () => hoerer.get(name)?.delete(fn);
  },
  ab(name, fn) { hoerer.get(name)?.delete(fn); },
  stumm: false,             // true = Ereignisse gehen ins Leere (Probelauf beim Laden)
  melde(name, daten = {}) {
    if (bus.stumm) return;
    const menge = hoerer.get(name);
    if (!menge) return;
    for (const fn of [...menge]) {
      try { fn(daten); } catch (fehler) { console.error('Fehler im Hörer für', name, fehler); }
    }
  },
  /* nur für Tests */
  leere() { hoerer.clear(); }
};
