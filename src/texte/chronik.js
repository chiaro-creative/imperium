/* Texte: Veteranen (KONZEPT 14.5) und Chronik (KONZEPT 14.6). Gleicher Aufbau wie src/texte.js (flache Schlüssel,
   Platzhalter in geschweiften Klammern), dort eingemischt. {volk} = Name des Volks (Mehrzahl), {volkDat} = im Dativ. */

export const TEXTE_CHRONIK = {
  /* ---------- Ränge ---------- */
  'rang.erfahren': 'Erfahren',
  'rang.veteran': 'Veteran',
  'rang.erfahren-satz': '{zahl} Kämpfe überlebt, {prozent} % stärker',
  'rang.veteran-satz': '{zahl} Kämpfe überlebt, {prozent} % stärker',

  /* ---------- Kaserne ---------- */
  'veteranen.davon-veteran-1': 'davon 1 Veteran',
  'veteranen.davon-veteran': 'davon {zahl} Veteranen',
  'veteranen.davon-erfahren': '{zahl} erfahren',
  'veteranen.davon-nur-erfahren': 'davon {zahl} erfahren',
  'veteranen.mannschaft-erfahren': '{zahl} der Mannschaft erfahren',   // Planer und Angriffs-Tafel: Rammbock, Katapult

  /* ---------- Berichte und Ergebniskarten ---------- */
  'veteranen.gefallen': 'Gefallen: {namen}',
  'veteranen.dazu': '{namen}, dazu {zahl} Soldaten',
  'veteranen.dazu-1': '{namen}, dazu ein Soldat',
  'veteranen.kampf-gefallen': '{satz}. Die Verwundeten kommen mit heim.',
  'veteranen.ueberfall-gefallen': '{satz}.',
  'veteranen.neu-veteran': 'Neuer Veteran: {namen}.',
  'veteranen.neu-veteranen': 'Neue Veteranen: {namen}.',
  'veteranen.neu-erfahren-1': '{name} ist jetzt erfahren.',
  'veteranen.neu-erfahren': '{zahl} Soldaten sind jetzt erfahren.',

  /* ---------- Chronik: Fenster ---------- */
  'chronik.titel': 'Chronik',
  'chronik.jahr': 'Jahr {jahr}',
  'chronik.zurueck': 'Früheres Jahr',
  'chronik.weiter': 'Späteres Jahr',
  'chronik.leer': 'In diesem Jahr steht nichts in der Chronik.',
  'chronik.tag': 'Tag {tag}',
  'chronik.lesen': 'Chronik lesen',

  /* ---------- Chronik: Einträge ---------- */
  'chronik.gruendung': 'Das Dorf wird gegründet. {leute} Siedler ziehen ein.',
  'chronik.start': 'Hier beginnt die Chronik. Im Dorf leben {leute} Menschen.',
  'chronik.forum': 'Das Forum wächst auf Stufe {stufe}.',
  'chronik.forum-stand': 'Das Forum steht auf Stufe {stufe}.',
  'chronik.tribut-stand': 'Tribut zahlen: {voelker}.',
  'chronik.winter': 'Der erste Winter ist überstanden.',
  'chronik.feldzug-sieg': 'Sieg über die {volk}. Sie zahlen jetzt Tribut.',
  'chronik.feldzug-niederlage': 'Niederlage gegen die {volk}.',
  'chronik.feldzug-rueckzug': 'Rückzug im Kampf gegen die {volk}.',
  'chronik.ueberfall-sieg': 'Die {volk} greifen an. Das Dorf hält stand.',
  'chronik.ueberfall-niederlage': 'Die {volk} plündern das Dorf.',
  'chronik.gefallen-zahl': 'Gefallen: {zahl} Soldaten.',
  'chronik.gefallen-zahl-1': 'Gefallen: ein Soldat.',
  'chronik.mauer': 'An der Mauer fallen {zahl} Leute.',
  'chronik.mauer-1': 'An der Mauer fällt ein Mensch.',
  'chronik.tribut-gewonnen': 'Die {volk} zahlen jetzt Tribut.',
  'chronik.tribut-verloren': 'Die {volk} zahlen keinen Tribut mehr.',
  'chronik.triumphbogen': 'Der Triumphbogen steht.',
  'chronik.geeint': 'Alle Völker zahlen Tribut. Die Welt ist geeint.',
  'chronik.veteran-1': '{namen} wird Veteran.',
  'chronik.veteran': '{namen} werden Veteranen.',
  'chronik.buendnis': 'Bündnis mit den {volkDat}.',
  'chronik.frieden': 'Frieden mit den {volkDat}.',
  'chronik.rivale-tat': '{wer} greift nach den {volkDat}.',
  'chronik.rivale-tat.unterworfen': '{wer} unterwirft die {volk}.',
  'chronik.rivale-tat.unterwirft': '{wer} unterwirft die {volk}.',
  'chronik.rivale-tat.nimmt': '{wer} nimmt dir die {volk}.',
  'chronik.rivale-tat.droht': '{wer} droht den {volkDat}.',
  'chronik.rivale-besiegt': 'Die Hauptstadt der {volk} fällt. {wer} ist besiegt.',
  'chronik.der-rivale': 'Der Rivale',
  'chronik.gerodet': 'Im {seite} wird Wald gerodet.',
  'chronik.gerodet-ohne': 'Am Dorf wird Wald gerodet.',
  'chronik.erntefest': 'Das Dorf feiert das Erntefest.',
  'chronik.dorf': 'Im Dorf geschieht etwas Besonderes.',
  'chronik.dorf.fest': 'Das Dorf feiert ein Fest.',
  'chronik.dorf.fund': 'Im Wald wird etwas gefunden.',
  'chronik.dorf.schatz': 'Im Wald wird ein Schatz gefunden.',
  'chronik.dorf.wanderarbeiter': 'Wanderarbeiter kommen ins Dorf.',
  'chronik.dorf.haendler': 'Ein fremder Händler kommt ins Dorf.',
  'chronik.dorf.tier': 'Ein Tier läuft durchs Dorf.',
  'chronik.seite.n': 'Norden', 'chronik.seite.o': 'Osten', 'chronik.seite.s': 'Süden', 'chronik.seite.w': 'Westen',

  /* ---------- Hinweis beim ersten Veteranen ---------- */
  'hinweis.veteran-1': '{name} hat {zahl} Kämpfe überlebt und ist jetzt Veteran: {voll}. Veteranen kämpfen {prozent} % stärker.',
  'hinweis.veteran-2': 'Schon nach {ab} Kämpfen ist ein Soldat erfahren, +{prozent} %. Fällt er, ist sein Rang verloren.',
  'hinweis.veteran-3': 'Die Chronik im Menü schreibt mit, was dein Dorf erlebt, auch die Namen der Gefallenen.',

  /* ---------- Hilfe ---------- */
  'hilfe.veteranen-titel': 'Veteranen und Chronik',
  'hilfe.veteranen': 'Jeder Soldat zählt die Kämpfe, die er überlebt, im Feldzug und bei einem Überfall. Ab {erfahren} Kämpfen ist er erfahren und kämpft {pErfahren} % stärker, ab {veteran} ist er Veteran: {pVeteran} % stärker und mit einem Beinamen. Bei Rammbock und Katapult zählt der Durchschnitt der Mannschaft. Den Rang siehst du unter Leute und in der Kaserne. Die Chronik im Menü schreibt mit, was dein Dorf erlebt, Jahr für Jahr.'
};
