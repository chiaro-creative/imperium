/* Wie die 20 Völker ihre Städte bauen (KONZEPT 15.3). Aus Bauweise, Saat des Spielstands und den vier Seiten baut
   welt/stadt.js die feste Stadt eines Volks. Zahlen nur hier ändern, danach node --test test/stadtkampf.test.js.

   ring       'eckig' (Quadrat) | 'ecken' (Quadrat mit abgeschrägten Ecken) | 'rund' | 'lager' (Wagen und Zelte, vier offene Wege)
   kern       true = der Sitz des Anführers hat noch eine eigene Mauer
   sitz       [dx, dy] Verschiebung des Sitzes aus der Mitte (Kacheln)
   haende     so viel von der Stärke des Volks steckt in seinen Kriegern, der Rest in Mauern und Türmen. Abgestimmt:
              Alle Völker sind bei gleicher Stärke gleich schwer (WELT.stadt.krieger stellt sie gemeinsam ein). */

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

/** Diese Völker stellen ihre Wachen immer so auf (sonst würfelt die Saat, welt/stadt.js lageVon). Die Etrusker sind der
    erste Gegner: dort soll der einfachste Plan reichen. */
export const LAGE_FEST = { etrusker: 'verteilt' };

/** Anteil der Krieger an der Stärke je Volk (siehe oben „haende“); gemessen, nicht geschätzt. */
export const HAENDE = {
  etrusker: 1.24, roemer: 1.28, illyrer: 1.28, gallier: 1.26, iberer: 1.3,
  britannier: 1.3, numider: 1.26, thraker: 1.3, phoenizier: 1.26, germanen: 1.34,
  daker: 1.26, griechen: 1.32, nabataeer: 1.3, karthager: 1.3, makedonen: 1.34,
  nubier: 1.2, armenier: 1.36, skythen: 1.38, aegypter: 1.2, perser: 1.26
};
