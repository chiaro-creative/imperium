/* Die 20 Völker der Welt und das Dorf des Spielers. KONZEPT.md 5.1–5.3.

   Felder eines Volks:
     id, name, region     Anzeige
     ort { lon, lat }     Ort der Siedlung in Grad (daraus berechnet die Karte die Position – nicht ändern)
     staerke              Startstärke der Siedlung, in denselben Punkten wie der Angriffswert eigener Soldaten
                          (eine Wache hat Angriff 2, ein Speerträger 4 – daten/einheiten.js). Die Siedlung wächst
                          mit der Zeit (daten/welt.js, ki.wachstum). Merkmale wie 'mauern' rechnen sich noch dazu.
     eigenheit            ein kurzer Satz für die Karte
     tribut { ware: n }   Abgaben je Jahreszeit, wenn das Volk tributpflichtig ist (Waren aus daten/waren.js)
     nachbarn [ids]       Landnachbarn wie bei Risiko (symmetrisch, zusammenhängend; 'rom' = Dorf des Spielers).
                          Britannier nur über die Gallier (Seewege kommen später).
     merkmale [codes]     1–2 Eigenschaften, gegen die Formationen und Einheiten gut oder schlecht sind
                          (Wirkungen in daten/welt.js: MERKMALE, FORMATIONEN; einheiten.js: gegen)
     haltung              Haltung zum Spieler beim Spielstart: 'feindlich' | 'neutral'

   Balance-Staffel: Etrusker (12, dazu Mauern) sind mit 6–10 Wachen nach dem ersten Jahr schlagbar. Danach
   steigt es deutlich: Römer und Illyrer brauchen etwa 15–20 Soldaten, die großen Reiche (Ägypter, Armenier,
   Skythen) 30–40 gut ausgerüstete, die Perser eine große Armee mit passender Formation. */

/** Das Dorf des Spielers (kein Volk, aber Knoten im Graphen). */
export const SPIELER = { id: 'rom', name: 'Dein Dorf', region: 'Latium', ort: { lon: 12.5, lat: 41.9 } };

export const VOELKER = [
  { id: 'etrusker', name: 'Etrusker', region: 'Mittelitalien', ort: { lon: 11.3, lat: 43.3 }, staerke: 14,
    eigenheit: 'Direkte Nachbarn in befestigten Hügelstädten – sie haben Vicus Albus niedergebrannt.',
    tribut: { weizen: 20, ton: 10, muenzen: 5 }, nachbarn: ['rom', 'roemer', 'gallier', 'illyrer'],
    merkmale: ['mauern'], haltung: 'feindlich' },
  { id: 'roemer', name: 'Römer', region: 'Süditalien', ort: { lon: 16.0, lat: 40.6 }, staerke: 30,
    eigenheit: 'Ein rivalisierender Konsul, ähnlich gerüstet wie du.',
    tribut: { brot: 15, bretter: 10, muenzen: 15 }, nachbarn: ['rom', 'etrusker'],
    merkmale: ['mauern'], haltung: 'neutral' },
  { id: 'illyrer', name: 'Illyrer', region: 'Adriaküste', ort: { lon: 18.5, lat: 43.0 }, staerke: 28,
    eigenheit: 'Piraten der Adria, die gern plündern.',
    tribut: { holz: 25, muenzen: 10 }, nachbarn: ['etrusker', 'germanen', 'daker', 'makedonen'],
    merkmale: ['berge'], haltung: 'feindlich' },
  { id: 'gallier', name: 'Gallier', region: 'Gallien', ort: { lon: 4.5, lat: 47.0 }, staerke: 42,
    eigenheit: 'Viele Krieger in Hügelfestungen.',
    tribut: { weizen: 30, holz: 20, eisenerz: 10 }, nachbarn: ['etrusker', 'britannier', 'iberer', 'germanen'],
    merkmale: ['viele', 'mauern'], haltung: 'neutral' },
  { id: 'iberer', name: 'Iberer', region: 'Hispanien', ort: { lon: -3.5, lat: 39.5 }, staerke: 45,
    eigenheit: 'Silberminen in den Bergen – sie zahlen in Münzen.',
    tribut: { muenzen: 40, eisenerz: 10 }, nachbarn: ['gallier', 'numider'],
    merkmale: ['berge'], haltung: 'neutral' },
  { id: 'britannier', name: 'Britannier', region: 'Britannien', ort: { lon: -1.0, lat: 52.0 }, staerke: 50,
    eigenheit: 'Auf ihrer Insel schwer zu erreichen, mit Streitwagen.',
    tribut: { stein: 30, eisenerz: 15 }, nachbarn: ['gallier'],
    merkmale: ['streitwagen', 'wald'], haltung: 'neutral' },
  { id: 'numider', name: 'Numider', region: 'Nordafrika (West)', ort: { lon: 3.0, lat: 36.0 }, staerke: 40,
    eigenheit: 'Schnelle leichte Reiter.',
    tribut: { pferde: 4, weizen: 20 }, nachbarn: ['iberer', 'karthager'],
    merkmale: ['reiter'], haltung: 'neutral' },
  { id: 'thraker', name: 'Thraker', region: 'Balkan', ort: { lon: 25.5, lat: 42.2 }, staerke: 48,
    eigenheit: 'Wilde Krieger, die in Massen anstürmen.',
    tribut: { wein: 15, holz: 15, pferde: 2 }, nachbarn: ['daker', 'makedonen', 'griechen', 'armenier'],
    merkmale: ['viele'], haltung: 'neutral' },
  { id: 'phoenizier', name: 'Phönizier', region: 'Levante', ort: { lon: 35.2, lat: 33.3 }, staerke: 40,
    eigenheit: 'Reiche Händler mit Purpur, aber schwacher Armee hinter starken Mauern.',
    tribut: { muenzen: 25, stoff: 10, toga: 3 }, nachbarn: ['aegypter', 'nabataeer', 'armenier'],
    merkmale: ['mauern'], haltung: 'neutral' },
  { id: 'germanen', name: 'Germanen', region: 'Germanien', ort: { lon: 10.5, lat: 51.5 }, staerke: 58,
    eigenheit: 'Wälder und Hinterhalte – ein Marsch dorthin ist gefährlich.',
    tribut: { holz: 40, eisenerz: 10, rinder: 5 }, nachbarn: ['gallier', 'illyrer', 'daker'],
    merkmale: ['wald', 'viele'], haltung: 'feindlich' },
  { id: 'daker', name: 'Daker', region: 'Donau', ort: { lon: 23.3, lat: 45.6 }, staerke: 62,
    eigenheit: 'Bergfestungen und gefürchtete Sichelschwerter.',
    tribut: { golderz: 10, eisenerz: 15 }, nachbarn: ['germanen', 'illyrer', 'thraker', 'skythen'],
    merkmale: ['berge', 'mauern'], haltung: 'neutral' },
  { id: 'griechen', name: 'Griechen', region: 'Griechenland', ort: { lon: 23.7, lat: 38.0 }, staerke: 66,
    eigenheit: 'Hopliten in dichter Reihe hinter starken Mauern.',
    tribut: { oel: 15, wein: 15, quader: 15 }, nachbarn: ['makedonen', 'thraker'],
    merkmale: ['phalanx', 'mauern'], haltung: 'neutral' },
  { id: 'nabataeer', name: 'Nabatäer', region: 'Arabien (Petra)', ort: { lon: 35.4, lat: 30.3 }, staerke: 58,
    eigenheit: 'Reich und von der Wüste geschützt – der Weg kostet Proviant.',
    tribut: { muenzen: 30, oel: 10 }, nachbarn: ['aegypter', 'phoenizier', 'perser'],
    merkmale: ['wueste'], haltung: 'neutral' },
  { id: 'karthager', name: 'Karthager', region: 'Nordafrika', ort: { lon: 10.2, lat: 36.8 }, staerke: 75,
    eigenheit: 'Reich, mit Kriegselefanten.',
    tribut: { muenzen: 30, oel: 10, wein: 10 }, nachbarn: ['numider', 'aegypter'],
    merkmale: ['elefanten'], haltung: 'neutral' },
  { id: 'makedonen', name: 'Makedonen', region: 'Nordgriechenland', ort: { lon: 22.5, lat: 40.8 }, staerke: 80,
    eigenheit: 'Die Phalanx mit langen Speeren.',
    tribut: { waffen: 8, quader: 10 }, nachbarn: ['illyrer', 'thraker', 'griechen'],
    merkmale: ['phalanx'], haltung: 'neutral' },
  { id: 'nubier', name: 'Nubier', region: 'südlich Ägypten', ort: { lon: 31.5, lat: 22.5 }, staerke: 72,
    eigenheit: 'Gold und die besten Bogenschützen.',
    tribut: { golderz: 10, muenzen: 20, bogen: 5 }, nachbarn: ['aegypter'],
    merkmale: ['bogen'], haltung: 'neutral' },
  { id: 'armenier', name: 'Armenier', region: 'Kaukasus', ort: { lon: 44.5, lat: 40.2 }, staerke: 85,
    eigenheit: 'Ein Bergvolk mit schweren Reitern.',
    tribut: { eisenerz: 20, pferde: 4 }, nachbarn: ['thraker', 'phoenizier', 'perser', 'skythen'],
    merkmale: ['berge', 'reiter'], haltung: 'neutral' },
  { id: 'skythen', name: 'Skythen', region: 'Steppe', ort: { lon: 34.0, lat: 47.5 }, staerke: 95,
    eigenheit: 'Nomaden der Steppe, Reiterbogenschützen.',
    tribut: { pferde: 8, wolle: 10 }, nachbarn: ['daker', 'armenier'],
    merkmale: ['reiter', 'bogen'], haltung: 'neutral' },
  { id: 'aegypter', name: 'Ägypter', region: 'Nil', ort: { lon: 31.2, lat: 29.9 }, staerke: 100,
    eigenheit: 'Reich an Getreide, mit Streitwagen.',
    tribut: { weizen: 60, brot: 20, muenzen: 10 }, nachbarn: ['karthager', 'nubier', 'nabataeer', 'phoenizier'],
    merkmale: ['streitwagen', 'bogen'], haltung: 'neutral' },
  { id: 'perser', name: 'Perser', region: 'Persien', ort: { lon: 48.0, lat: 32.0 }, staerke: 150,
    eigenheit: 'Das größte Reich, mit Reiterbogenschützen – der Endgegner.',
    tribut: { muenzen: 60, gold: 10, toga: 5 }, nachbarn: ['nabataeer', 'armenier'],
    merkmale: ['reiter', 'bogen'], haltung: 'neutral' }
];

/* Küste und Handel (KONZEPT 13.7, 13.8) – als Felder an jedes Volk gehängt:
     kueste               true = liegt am Meer; mit einem fertigen Hafen im Dorf über See erreichbar
     handel { bietet, sucht }   bietet = Waren, die man dort kaufen kann (typisch für das Volk, auch solche, die der
                          Spieler erst spät selbst macht); sucht = 2–3 Waren, die das Volk dir abkauft.
                          Jede Ware aus einem Tribut wird von mindestens einem Volk gesucht (Test handel.test.js).
                          Preise und Tagesmengen: daten/handel.js. */
const BINNENVOELKER = ['germanen', 'daker', 'armenier', 'skythen', 'perser', 'nabataeer'];
const HANDELSWAREN = {
  etrusker:   { bietet: ['weizen', 'ton', 'wein'],             sucht: ['bretter', 'eisen', 'oel'] },
  roemer:     { bietet: ['brot', 'bretter', 'ziegel'],         sucht: ['weizen', 'waffen', 'toga'] },
  illyrer:    { bietet: ['holz', 'fisch', 'schafe', 'kaese'],         sucht: ['wein', 'waffen', 'brot'] },
  gallier:    { bietet: ['weizen', 'holz', 'eisenerz', 'schafe'], sucht: ['wein', 'oel', 'ton'] },
  iberer:     { bietet: ['eisenerz', 'eisen', 'oliven', 'schilde'],      sucht: ['stoff', 'wein', 'rinder'] },
  britannier: { bietet: ['stein', 'eisenerz', 'wolle'],        sucht: ['wein', 'oel', 'toga'] },
  numider:    { bietet: ['pferde', 'weizen', 'oliven'],        sucht: ['waffen', 'stoff', 'holz'] },
  thraker:    { bietet: ['wein', 'pferde', 'holz'],            sucht: ['schilde', 'eisen', 'toga'] },
  phoenizier: { bietet: ['stoff', 'toga', 'duftoel'],          sucht: ['holz', 'golderz', 'wolle'] },
  germanen:   { bietet: ['holz', 'rinder', 'eisenerz'],        sucht: ['wein', 'waffen', 'gold'] },
  daker:      { bietet: ['golderz', 'eisenerz', 'holz'],       sucht: ['wein', 'oel', 'stoff'] },
  griechen:   { bietet: ['oel', 'wein', 'quader', 'duftoel'],  sucht: ['weizen', 'holz', 'eisenerz'] },
  nabataeer:  { bietet: ['duftoel', 'gold'],                   sucht: ['pferde', 'stoff', 'quader'] },
  karthager:  { bietet: ['oel', 'wein', 'garum'],              sucht: ['pferde', 'quader', 'bretter'] },
  makedonen:  { bietet: ['waffen', 'quader', 'pferde'],        sucht: ['weizen', 'bogen', 'rinder'] },
  nubier:     { bietet: ['gold', 'golderz', 'bogen'],          sucht: ['weizen', 'stoff', 'brot'] },
  armenier:   { bietet: ['eisenerz', 'pferde', 'kaese'],       sucht: ['oel', 'wein', 'werkzeug'] },
  skythen:    { bietet: ['pferde', 'wolle', 'schafe'],         sucht: ['wein', 'gold', 'waffen'] },
  aegypter:   { bietet: ['weizen', 'brot', 'stoff'],           sucht: ['holz', 'stein', 'bretter'] },
  perser:     { bietet: ['gold', 'stoff', 'pferde', 'duftoel'], sucht: ['waffen', 'wein', 'golderz'] }
};
for (const v of VOELKER) {
  v.kueste = !BINNENVOELKER.includes(v.id);
  v.handel = HANDELSWAREN[v.id];
}

export const VOLK_IDS = VOELKER.map(v => v.id);

const NACH_ID = Object.fromEntries(VOELKER.map(v => [v.id, v]));

/** Volk nach ID oder null. */
export function volkDef(id) { return Object.prototype.hasOwnProperty.call(NACH_ID, id) ? NACH_ID[id] : null; }

/** Ort eines Knotens (Volk oder 'rom'). */
export function ortVon(id) { return id === SPIELER.id ? SPIELER.ort : (volkDef(id)?.ort || null); }

/** Nachbarn eines Knotens im Graphen (für 'rom': alle Völker, die 'rom' als Nachbarn nennen). */
export function nachbarnVon(id) {
  if (id === SPIELER.id) return VOELKER.filter(v => v.nachbarn.includes(SPIELER.id)).map(v => v.id);
  return volkDef(id)?.nachbarn || [];
}

/** Entfernung in km (Großkreis) zwischen zwei Knoten. */
export function entfernungKm(von, nach) {
  const a = ortVon(von), b = ortVon(nach);
  if (!a || !b) return 0;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Reisetage einer Armee: je angefangene 600 km ein Tag, mindestens 1, höchstens 6 (KONZEPT 5.1).
    Die Wüste ('wueste') kostet einen Tag mehr. Standard: vom Dorf des Spielers aus. */
export function reisetage(nach, von = SPIELER.id) {
  const km = entfernungKm(von, nach);
  let tage = Math.max(1, Math.min(6, Math.ceil(km / 600)));
  if (volkDef(nach)?.merkmale.includes('wueste')) tage = Math.min(6, tage + 1);
  return tage;
}

/** Aus welcher Himmelsrichtung kommt eine Armee von „von“ zum Dorf? 'norden' | 'osten' | 'sueden' | 'westen' */
export function richtungVon(von) {
  const a = ortVon(von), b = SPIELER.ort;
  if (!a) return 'norden';
  const dx = (a.lon - b.lon) * Math.cos(b.lat * Math.PI / 180), dy = a.lat - b.lat;
  if (Math.abs(dy) >= Math.abs(dx)) return dy >= 0 ? 'norden' : 'sueden';
  return dx >= 0 ? 'osten' : 'westen';
}
