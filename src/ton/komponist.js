/* Der Komponist: erfindet die Musik des Spiels als Noten – ohne Browser, ohne Ton (klang.js macht daraus Klang).
   Ruhig und antik: Leier (gezupft), Flöte, ein tiefer Bordun; „ein bisschen episch“ kommt mit Rahmentrommel und
   einer tiefen Fläche dazu. Alles in alten Tonleitern (dorisch, mixolydisch, äolisch, phrygisch), Akkorde nur als
   leere Quinten – das klingt nach Antike statt nach Schlager.

   Ein STÜCK ist eine Folge von Takten (je 8 Achtel). Es hängt von der STIMMUNG ab:
     fruehling, sommer, herbst, winter   der Tag, je Jahreszeit anders (Tonleiter, Tempo, Dichte)
     nacht                               tiefer, langsamer, karg, lange Pausen
     gefahr                              ein Überfall ist angekündigt: phrygisch, treibende Trommel, keine Pause
     geschichte                          die Vorgeschichte: dunkel und karg
   Takte tragen die Schicht „episch“ (Trommel, Fläche) immer mit; gespielt wird sie in den C-Teilen und überall,
   solange die Weltkarte offen ist (ton.js). So wird die Musik beim Öffnen der Karte größer, ohne neu anzufangen.

   Note: { s: Stimme, z: Beginn in Achteln ab Taktanfang, d: Dauer in Achteln, m: MIDI-Ton, l: Lautstärke 0…1,
           e: true = gehört zur Schicht „episch“ }      Stimmen: leier · floete · bordun · flaeche · trommel */

export const MODI = {
  dorisch: [0, 2, 3, 5, 7, 9, 10],
  mixolydisch: [0, 2, 4, 5, 7, 9, 10],
  aeolisch: [0, 2, 3, 5, 7, 8, 10],
  phrygisch: [0, 1, 3, 5, 7, 8, 10]
};

/* grund = MIDI-Ton der Stufe 0 (50 = d, 45 = A) · dichte = wie viele Leiertöne bleiben · floete / episch =
   Wahrscheinlichkeit, dass ein Stück diesen Teil hat · pause = Takte Stille danach (von, bis) · laut = Gesamtpegel */
export const STIMMUNGEN = {
  fruehling: { modus: 'dorisch', grund: 50, tempo: 76, dichte: 0.8, floete: 0.75, episch: 0.35, pause: [4, 7], laut: 1 },
  sommer: { modus: 'mixolydisch', grund: 50, tempo: 80, dichte: 0.9, floete: 0.8, episch: 0.45, pause: [4, 7], laut: 1 },
  herbst: { modus: 'aeolisch', grund: 50, tempo: 70, dichte: 0.7, floete: 0.7, episch: 0.3, pause: [5, 8], laut: 0.95 },
  winter: { modus: 'dorisch', grund: 50, tempo: 62, dichte: 0.5, floete: 0.45, episch: 0.15, pause: [6, 9], laut: 0.9, hoch: true },
  nacht: { modus: 'aeolisch', grund: 45, tempo: 54, dichte: 0.4, floete: 0.4, episch: 0, pause: [7, 11], laut: 0.7 },
  gefahr: { modus: 'phrygisch', grund: 50, tempo: 92, dichte: 0.9, floete: 0, episch: 1, pause: [0, 0], laut: 1, treibend: true },
  geschichte: { modus: 'phrygisch', grund: 45, tempo: 60, dichte: 0.45, floete: 0.5, episch: 0, pause: [1, 2], laut: 0.9 }
};
export const STIMMUNG_IDS = Object.keys(STIMMUNGEN);

/* Akkordfolgen: Grundtöne als Stufen, je 4 Takte. Genommen werden nur Folgen, deren Quinten in der Tonleiter rein sind. */
const FOLGEN = [[0, 0, 6, 0], [0, 3, 6, 0], [0, 6, 3, 0], [0, 4, 3, 0], [0, 2, 6, 0], [0, 3, 4, 0], [0, 6, 0, 4], [0, 2, 3, 0]];

/* Zupfmuster der Leier: je Achtel ein Akkordton (0 Grundton, 1 Quinte, 2 Oktave, 3 None, 4 Dezime) oder -1 = Pause */
const MUSTER = [
  [0, -1, 1, 2, -1, 1, 2, -1],
  [0, 1, 2, -1, 3, 2, 1, -1],
  [0, -1, 2, -1, 1, -1, 2, 4],
  [0, 1, -1, 2, -1, 1, 2, -1],
  [0, -1, -1, 2, -1, -1, 1, -1],
  [0, 2, 4, 2, 1, 2, 4, 2]
];
const MUSTER_KARG = [[0, -1, -1, -1, 1, -1, -1, -1], [0, -1, -1, 2, -1, -1, -1, -1], [0, -1, 1, -1, -1, -1, 2, -1]];
const AKKORDTON = [0, 4, 7, 8, 9];

/* Rhythmen der Flöte: Tondauern in Achteln, zusammen 8 */
const RHYTHMEN = [[4, 4], [2, 2, 4], [3, 3, 2], [6, 2], [4, 2, 2], [2, 6], [3, 1, 4], [8]];

/** Kleiner Zufall mit Saat (mulberry32): gleiche Saat, gleiches Stück. */
export function zufall(saat) {
  let a = (saat >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** MIDI-Ton einer Stufe der Tonleiter (Stufe 7 = eine Oktave über Stufe 0, negative Stufen liegen darunter). */
export function stufenTon(st, stufe) {
  const leiter = MODI[st.modus];
  const okt = Math.floor(stufe / 7), i = ((stufe % 7) + 7) % 7;
  return st.grund + 12 * okt + leiter[i];
}

function reineQuinte(st, stufe) { return stufenTon(st, stufe + 4) - stufenTon(st, stufe) === 7; }

/** Ein ganzes Stück für eine Stimmung. → { stimmung, tempo, achtel (Sekunden), laut, takte: [{ teil, akkord, noten }] } */
export function komponiere(stimmung, saat = 1) {
  const st = STIMMUNGEN[stimmung] || STIMMUNGEN.fruehling;
  const rnd = zufall(saat * 7919 + stimmung.length * 131);
  const wahl = liste => liste[Math.floor(rnd() * liste.length)];
  const zwischen = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  const folgen = FOLGEN.filter(f => f.every(s => reineQuinte(st, s)));
  const folgeA = wahl(folgen), folgeB = wahl(folgen);
  const musterA = wahl(st.dichte < 0.5 ? MUSTER_KARG : MUSTER), musterB = wahl(st.dichte < 0.5 ? MUSTER_KARG : MUSTER);
  const mitFloete = rnd() < st.floete, mitEpisch = rnd() < st.episch;

  /* Form: Einleitung, A (Leier), B (mit Flöte), C (episch), B, Ausklang, Pause */
  let form;
  if (st.treibend) form = teile(['C', 8]);
  else if (stimmung === 'nacht' || stimmung === 'geschichte') form = teile(['ein', 2], ['A', 4], ['B', 4], ['aus', 2]);
  else form = teile(['ein', 2], ['A', 4], ['B', 8], ...(mitEpisch ? [['C', 8], ['B', 4]] : []), ['aus', 2]);
  form.push(...teile(['pause', zwischen(st.pause[0], st.pause[1])]));

  const takte = [];
  let floeteStufe = 7 + wahl([0, 2, 4]);          // die Flöte wandert von Ton zu Ton weiter
  let nrImTeil = 0, letzterTeil = null;
  for (const teil of form) {
    nrImTeil = teil === letzterTeil ? nrImTeil + 1 : 0;
    letzterTeil = teil;
    const noten = [];
    const folge = teil === 'B' ? folgeB : folgeA;
    const akkord = teil === 'pause' ? 0 : teil === 'ein' || teil === 'aus' ? 0 : folge[nrImTeil % 4];
    const basis = akkord + (st.hoch ? 7 : 0);

    if (teil !== 'pause') {
      /* Bordun: Grundton und Quinte, tief und leise, über den ganzen Takt */
      noten.push({ s: 'bordun', z: 0, d: 8, m: stufenTon(st, -7), l: 0.5 }, { s: 'bordun', z: 0, d: 8, m: stufenTon(st, -3), l: 0.32 });

      /* Leier */
      const muster = teil === 'ein' || teil === 'aus' ? MUSTER_KARG[nrImTeil % MUSTER_KARG.length] : teil === 'B' ? musterB : musterA;
      for (let a = 0; a < 8; a++) {
        const k = st.treibend ? [0, -1, 0, 1, -1, 0, 1, 2][a] : muster[a];
        if (k < 0) continue;
        if (a > 0 && !st.treibend && rnd() > st.dichte) continue;
        const stark = a === 0 ? 0.9 : a === 3 || a === 6 ? 0.68 : 0.5;
        noten.push({ s: 'leier', z: a + (rnd() - 0.5) * 0.05, d: 5, m: stufenTon(st, (st.treibend ? akkord - 7 : basis) + AKKORDTON[k]), l: stark + (rnd() - 0.5) * 0.14 });
      }
      if (teil === 'aus' && nrImTeil === 1) noten.push({ s: 'leier', z: 4, d: 8, m: stufenTon(st, basis + 7), l: 0.55 });

      /* Flöte: Melodie in Bögen von vier Takten, der vierte ruht auf Grundton oder Quinte aus */
      if ((teil === 'B' || teil === 'C') && mitFloete) {
        const imBogen = nrImTeil % 4;
        if (imBogen === 3) {
          floeteStufe = wahl([7, 7, 11]);
          noten.push({ s: 'floete', z: 0, d: 6, m: stufenTon(st, floeteStufe), l: 0.62 });
        } else {
          let z = 0;
          for (const d of wahl(RHYTHMEN)) {
            if (z === 0) {
              /* Taktanfang: auf einen Ton des Akkords setzen */
              const ziele = [akkord, akkord + 2, akkord + 4, akkord + 7, akkord + 9, akkord + 11, akkord + 14].filter(s => s >= 6 && s <= 15);
              floeteStufe = ziele.reduce((best, s) => Math.abs(s - floeteStufe) < Math.abs(best - floeteStufe) ? s : best, ziele[0]);
            } else {
              floeteStufe = Math.max(6, Math.min(15, floeteStufe + wahl([-2, -1, -1, -1, 1, 1, 1, 2])));
            }
            /* kleiner Vorschlag von oben, wie auf einer Hirtenflöte */
            if (d >= 3 && rnd() < 0.18) noten.push({ s: 'floete', z: Math.max(0, z - 0.3), d: 0.3, m: stufenTon(st, floeteStufe + 1), l: 0.4 });
            if (rnd() < 0.9) noten.push({ s: 'floete', z, d: d * 0.94, m: stufenTon(st, floeteStufe), l: 0.5 + rnd() * 0.18 });
            z += d;
          }
        }
      }

      /* Schicht „episch“: Rahmentrommel im Schritt 3 + 3 + 2 und eine tiefe Fläche */
      if (teil !== 'ein' && teil !== 'aus' || st.treibend) {
        const e = !(teil === 'C');       // außerhalb der C-Teile nur, wenn ton.js die Schicht einschaltet
        const schlaege = st.treibend ? [[0, 1, 0], [2, 0.45, 0], [3, 0.8, 0], [4, 0.5, 1], [6, 0.85, 0], [7, 0.5, 1]] : [[0, 0.9, 0], [3, 0.6, 0], [6, 0.7, 1]];
        for (const [a, l, hoch] of schlaege) noten.push({ s: 'trommel', z: a, d: 1, m: hoch ? 1 : 0, l, e });
        if (!st.treibend && rnd() < 0.4) noten.push({ s: 'trommel', z: 5, d: 1, m: 1, l: 0.3, e });
        noten.push({ s: 'flaeche', z: 0, d: 8, m: stufenTon(st, akkord - 7), l: 0.6, e }, { s: 'flaeche', z: 0, d: 8, m: stufenTon(st, akkord - 3), l: 0.45, e });
      }
    }
    takte.push({ teil, akkord, noten });
  }
  return { stimmung, tempo: st.tempo, achtel: 30 / st.tempo, laut: st.laut, takte };
}

function teile(...paare) {
  const aus = [];
  for (const [name, zahl] of paare) for (let i = 0; i < zahl; i++) aus.push(name);
  return aus;
}
