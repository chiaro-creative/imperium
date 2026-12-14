/* Die feste Farbpalette des Spiels. Jede Farbe hat EIN Zeichen; Sprite-Karten benutzen diese Zeichen.
   '.' in einer Sprite-Karte = durchsichtig.
   Nur diese Farben benutzen. Fehlt wirklich eine, dann im eigenen Modul lokal ergänzen und im Bericht nennen. */

export const PAL = {
  /* Umriss, Dunkel */
  k: '#3b2424', // Umriss (warmes Dunkelbraun, nie reines Schwarz)
  x: '#2a1a1c', // tiefstes Dunkel (Türöffnung, Fenster innen)
  X: '#1b2238', // Nachtblau

  /* Gras, Laub */
  g: '#5f9440', G: '#44743a', h: '#8cc25a', j: '#335c30', J: '#243f2a',
  O: '#7d8c3f', L: '#a8b85a', // Olivgrün dunkel/hell

  /* Erde, Holz */
  d: '#7a4a2b', D: '#55321f', e: '#9a663e', // Erde
  b: '#8a5a33', B: '#5b3a22', H: '#d9a066', // Holz mittel/dunkel/hell (frisch)
  n: '#6b3a22', N: '#4a2616',               // dunkles Holz, Haare
  '9': '#5a4636',                           // Schlamm, nasser Boden

  /* Getreide, Stroh, Gold */
  y: '#e8c25a', Y: '#c4943a', w: '#f6e7a0',
  a: '#e9bd4c', A: '#a57a28',               // Gold, Messing

  /* Stein, Putz, Marmor */
  s: '#b9ae9b', S: '#8c8070', z: '#655a50', q: '#e2d8c4', // Stein mittel/dunkel/tief/hell
  p: '#ede0c6', P: '#cbb592',                             // Putz hell/Schatten
  '4': '#c9c2b4', '5': '#a39a8c',                         // Marmor hell/Schatten
  W: '#fbf6e6',                                           // Weiß (Glanzlicht, Toga)
  '0': '#e9e2d0',                                         // Raureif, Kalk

  /* Ziegel, Ton */
  r: '#c25a33', R: '#8f3a22', o: '#de8150',

  /* Haut */
  f: '#f2c497', F: '#cf8f62',

  /* Rot (Rom), Stoffe */
  m: '#b8302c', M: '#7a1d1f',
  t: '#cdb487', T: '#9c825a',               // Leinen
  u: '#5c7fa8', U: '#3e5a80',               // blauer Stoff
  '6': '#70a0c8', '7': '#3d6b4f', '8': '#b0763f', // heller blauer Stoff, grüner Stoff, Leder

  /* Metall */
  i: '#d3d8dc', I: '#8a929a', E: '#6e6a66',

  /* Wasser */
  c: '#4f8fb0', C: '#2f6a8c', l: '#8fc7d8',

  /* Früchte, Blumen */
  v: '#7b4a8c', V: '#4f2f63',               // Trauben
  '1': '#e58fa0', '2': '#d8d0e8', '3': '#8b6fb3', // Blüten rosa, hell, violett

  /* Feuer, Licht */
  Q: '#f0b040', Z: '#f7e27a'
};

/** Farbe zu einem Zeichen der Palette. Ein Hex-Wert (#…) oder rgba(…) wird unverändert durchgereicht. */
export function farbe(zeichen) {
  if (zeichen.length > 1) return zeichen;
  const f = PAL[zeichen];
  if (!f) throw new Error('Farbe fehlt in der Palette: ' + zeichen);
  return f;
}
