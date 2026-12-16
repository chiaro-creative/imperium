/* Wie die 20 Völker ihre Städte bauen (KONZEPT 15.3). Aus Bauweise, Saat des Spielstands und den vier Seiten baut
   welt/stadt.js die feste Stadt eines Volks. Zahlen nur hier ändern, danach node --test test/stadtkampf.test.js.

   ring       'eckig' (Quadrat) | 'ecken' (Quadrat mit abgeschrägten Ecken) | 'rund' | 'lager' (Wagen und Zelte, vier offene Wege)
   kern       true = der Sitz des Anführers hat noch eine eigene Mauer
   sitz       [dx, dy] Verschiebung des Sitzes aus der Mitte (Kacheln)
   haende     so viel von der Stärke des Volks steckt in seinen Kriegern, der Rest in Mauern und Türmen. Abgestimmt: Ein
              Angreifer mit genau derselben Stärke gewinnt an einer normalen Seite etwa jeden zweiten Kampf. */

export const BAUWEISEN = {
  italisch:     { ring: 'eckig', kern: false, sitz: [0, 0] },
  griechisch:   { ring: 'ecken', kern: true,  sitz: [0, -1] },
  aegyptisch:   { ring: 'eckig', kern: true,  sitz: [0, 0] },
  punisch:      { ring: 'ecken', kern: false, sitz: [1, 0] },
  orientalisch: { ring: 'eckig', kern: true,  sitz: [0, 1] },
  keltisch:     { ring: 'rund',  kern: false, sitz: [0, 0] },
  steppe:       { ring: 'lager', kern: false, sitz: [0, 0] }
};

/** Volk → Bauweise (dieselben Kulturkreise wie die Farben in grafik/kampfvoelker.js). */
export const BAUWEISE_VON = {
  etrusker: 'italisch', roemer: 'italisch', illyrer: 'keltisch', gallier: 'keltisch', iberer: 'keltisch', britannier: 'keltisch',
  numider: 'punisch', thraker: 'keltisch', phoenizier: 'punisch', germanen: 'keltisch', daker: 'keltisch', griechen: 'griechisch',
  nabataeer: 'orientalisch', karthager: 'punisch', makedonen: 'griechisch', nubier: 'aegyptisch', armenier: 'orientalisch',
  skythen: 'steppe', aegypter: 'aegyptisch', perser: 'orientalisch'
};

/** Anteil der Krieger an der Stärke je Volk (siehe oben „haende“); gemessen, nicht geschätzt. */
export const HAENDE = {
  etrusker: 1.24, roemer: 1.25, illyrer: 1.29, gallier: 1.25, iberer: 1.29,
  britannier: 1.32, numider: 1.31, thraker: 1.31, phoenizier: 1.24, germanen: 1.32,
  daker: 1.27, griechen: 1.29, nabataeer: 1.32, karthager: 1.31, makedonen: 1.29,
  nubier: 1.22, armenier: 1.32, skythen: 1.39, aegypter: 1.22, perser: 1.22
};
