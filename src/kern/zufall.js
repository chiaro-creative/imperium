/* Zufall.
   - zufall(z): Zufall der Spiellogik. Der Stand liegt im Spielzustand (z.saat), damit ein geladener
     Spielstand gleich weiterläuft. In der Spiellogik NIE Math.random() benutzen.
   - festerZufall(saat): eigener Generator für die Grafik (gleiche Saat = gleiches Bild). */

function schritt(a) {
  a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** Zufallszahl 0 ≤ x < 1 aus dem Spielzustand. */
export function zufall(z) {
  const [a, wert] = schritt(z.saat | 0);
  z.saat = a;
  return wert;
}

/** Ganze Zufallszahl 0 … n-1. */
export function zufallGanz(z, n) { return Math.floor(zufall(z) * n); }

/** Zufälliges Element einer Liste. */
export function waehle(z, liste) { return liste[zufallGanz(z, liste.length)]; }

/** Unabhängiger Generator für die Grafik: const r = festerZufall(7); r() → 0 … 1 */
export function festerZufall(saat) {
  let a = saat | 0;
  return () => { const [b, wert] = schritt(a); a = b; return wert; };
}
