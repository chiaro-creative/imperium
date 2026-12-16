/* Texte: Jahreszeiten (KONZEPT 14.8) – Winter-Marsch, zugefrorener Fluss, Erntefest, Zeitanzeige, Hinweise, Hilfe.
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Keine Schlüssel doppelt. */

const EIS = 'Der Fluss ist zugefroren. Im Frühling geht es wieder.';

export const TEXTE_JAHRESZEITEN = {
  /* ---------- Winter: Absagen (jede sagt den Grund) ---------- */
  'grund.zugefroren': EIS,
  'gunst.grund.zugefroren': EIS,
  'buendnis.grund.zugefroren': EIS,
  'handel.grund.zugefroren': EIS,
  'betrieb.zugefroren': 'Fluss zugefroren – kein Fisch bis zum Frühling',
  'rat.zugefroren': 'Der Fluss ist zugefroren. Im Frühling fängt der Hafen wieder Fisch.',

  /* ---------- Winter: Weltkarte ---------- */
  'winter.see-zu': 'Über See erreichbar – aber im Winter ist der Fluss zugefroren.',
  'winter.weg-zusatz': ' (Winter)',
  'winter.marsch-zeile': 'Im Winter marschiert die Armee langsamer – die Tage oben zählen das schon mit.',

  /* ---------- Erntefest ---------- */
  'fest.knopf': 'Erntefest',
  'fest.zeile': 'Erntefest: +{bonus} Zufriedenheit für {tage} Tage',
  'fest.laeuft': 'Das Erntefest läuft. Es endet in {dauer}.',

  'fest.vorbei': 'Im nächsten Herbst kannst du wieder feiern.',
  'fest.nur-herbst': 'Einmal im Jahr, im Herbst.',
  'grund.kein-herbst': 'Das Erntefest gibt es nur im Herbst.',
  'grund.schon-gefeiert': 'Dieses Jahr hast du schon gefeiert. Im nächsten Herbst wieder.',
  'meldung.erntefest': 'Erntefest: Am Forum wird {tage} Tage lang gefeiert.',
  'zgrund.erntefest': 'Erntefest (+{punkte})',

  /* ---------- Zeitanzeige oben: ein Wort, beim Antippen ein Satz ---------- */
  'jz.wort-0': 'Saat',
  'jz.wort-1': 'Saat',
  'jz.wort-2': 'Ernte',
  'jz.wort-3': 'Frost',
  'jz.satz-0': 'Frühling: Auf leeren Feldern wird gesät. Weizen ist nach etwa vier Tagen reif.',
  'jz.satz-1': 'Sommer: Gesät wird noch. Ernte alles vor dem Winter.',
  'jz.satz-2': 'Herbst: letzte Ernte, gesät wird nicht mehr. Am Forum kannst du das Erntefest feiern.',
  'jz.satz-2-ohne-fest': 'Herbst: letzte Ernte, gesät wird nicht mehr. Was im Winter noch auf dem Feld steht, verdirbt.',
  'jz.satz-3': 'Winter: Die Felder ruhen, dein Volk isst mehr. Armeen marschieren langsamer, der Fluss ist zugefroren.',

  /* ---------- Hinweise am Ort (ui/hinweise.js) ---------- */
  'hinweis.winter-hafen': 'Winter: Der Fluss ist zugefroren. Dein Hafen fängt keinen Fisch, und über See bricht niemand auf.',
  'hinweis.winter-armee': 'Über Land marschieren Armeen und Späher im Winter langsamer. Wer schon unterwegs ist, kommt an.',
  'hinweis.winter-ruhe': 'Dafür beginnt im Winter kein Überfall. Im Frühling geht alles wieder.',
  'hinweis.fest-1': 'Herbst ist Erntezeit. Tippe auf das Forum: Dort feierst du einmal im Jahr das Erntefest.',

  'hinweis.fest-2': 'Es kostet Brot und Wein. Dafür ist dein Volk {tage} Tage lang zufriedener (+{punkte}).',

  /* ---------- Hilfe (ui/fenster-menue.js) ---------- */
  'hilfe.jahreszeiten-titel': 'Jahreszeiten',
  'hilfe.jahreszeiten': 'Frühling und Sommer: Die Felder werden eingesät. Herbst: letzte Ernte; ab Forum {stufe} einmal im Jahr das Erntefest am Forum – es kostet Brot und Wein und gibt {tage} Tage lang +{punkte} Zufriedenheit. Winter: Die Felder ruhen, dein Volk isst mehr. Armeen und Späher marschieren über Land nur mit zwei Dritteln des Tempos. Der Fluss friert zu: kein Fisch, kein Aufbruch über See (wer schon fährt, kommt an). Dafür beginnt im Winter kein Überfall. Oben neben der Uhr steht, was die Jahreszeit gerade bedeutet – antippen für einen Satz.'
};
