/* Verschluckte Tipper retten (iPhone).
   Warum: Damit die Seite nicht als Ganzes wegrutscht („Gummiband“), bricht ui/eingabe.js jede Wischbewegung ab
   (touchmove + preventDefault). Safari meldet aber schon ein Fingerrutschen von ein, zwei Punkten als Bewegung –
   und liefert nach einer abgebrochenen Bewegung keinen Klick mehr. Der Knopf sah gedrückt aus, es passierte nichts.
   Was hier geschieht: Hebt ein Finger fast an derselben Stelle wieder ab, an der er aufgesetzt hat, und kommt kurz
   danach kein echter Klick, lösen wir ihn selbst aus. Kommt der echte Klick doch noch (verspätet), wird er geschluckt,
   damit nichts doppelt passiert. Maus, Leinwände (Karte, Kampf, Planer) und Eingabefelder bleiben unberührt. */

export const TIPP = { weg: 14, dauer: 800, warte: 80, doppelt: 500, nah: 30 };

/** Reine Entscheidung (für Tests): War das ein Tipper? start/ende = { x, y, t } in Punkten und Millisekunden. */
export function istTipp(start, ende) {
  if (!start || !ende) return false;
  const dt = ende.t - start.t;
  return dt >= 0 && dt <= TIPP.dauer && Math.hypot(ende.x - start.x, ende.y - start.y) <= TIPP.weg;
}

const knopfVon = ziel => (ziel instanceof Element ? ziel.closest('button, a, label, [role="button"]') || ziel : null);
const unberuehrt = ziel => !(ziel instanceof Element) || !!ziel.closest('canvas, input, textarea, select, [contenteditable]');

/** Einmal beim Start (main.js). */
export function starteTipper() {
  if (typeof window === 'undefined' || typeof PointerEvent === 'undefined') return;
  const unten = new Map();            // pointerId → { x, y, t, ziel }
  const wartend = new Set();          // laufende Uhren
  let selbst = null;                  // { x, y, t } des letzten selbst ausgelösten Klicks
  const jetzt = () => performance.now();

  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    if (unten.size) { unten.clear(); return; }                 // zweiter Finger: Geste, kein Tipper
    if (unberuehrt(e.target)) return;
    unten.set(e.pointerId, { x: e.clientX, y: e.clientY, t: jetzt(), ziel: e.target });
  }, true);

  addEventListener('pointercancel', e => unten.delete(e.pointerId), true);

  addEventListener('pointerup', e => {
    const start = unten.get(e.pointerId);
    unten.delete(e.pointerId);
    if (!start || !istTipp(start, { x: e.clientX, y: e.clientY, t: jetzt() })) return;
    const hier = document.elementFromPoint(e.clientX, e.clientY);
    const a = knopfVon(start.ziel), b = knopfVon(hier);
    if (!a || !b || (a !== b && !a.contains(b) && !b.contains(a))) return;
    const x = e.clientX, y = e.clientY;
    const uhr = setTimeout(() => {
      wartend.delete(uhr);
      if (!start.ziel.isConnected || a.disabled) return;
      selbst = { x, y, t: jetzt() };
      start.ziel.click();
    }, TIPP.warte);
    wartend.add(uhr);
  }, true);

  addEventListener('click', e => {
    if (!e.isTrusted) return;
    if (selbst && jetzt() - selbst.t < TIPP.doppelt && Math.hypot(e.clientX - selbst.x, e.clientY - selbst.y) < TIPP.nah) {
      e.stopImmediatePropagation(); e.preventDefault();        // der echte Klick kam verspätet: nicht doppelt auslösen
      selbst = null;
      return;
    }
    for (const uhr of wartend) clearTimeout(uhr);              // der echte Klick ist da: nichts selbst auslösen
    wartend.clear();
  }, true);
}
