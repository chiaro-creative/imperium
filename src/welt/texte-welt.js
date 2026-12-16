/* Texte zur Welt (Völker, Überfälle, Feldzüge, Tribut) für die Oberfläche. Gleicher Aufbau wie src/texte.js:
   flache Schlüssel, Platzhalter in geschweiften Klammern. Namen, Regionen und Eigenheiten der Völker stehen in
   daten/voelker.js (name, region, eigenheit).

   Benutzen: textWelt('meldung.ueberfall-angekuendigt', { volk: 'Etrusker', richtung: textWelt('aus.norden') })

   Platzhalter: {volk} Name des Volks · {herr} Name des Herrn · {richtung} z. B. „aus Norden“ · {zahl} · {waren} (fertig
   formatierte Warenliste) · {dauer} (fertig formatierte Dauer) · {abForum} */

import { text } from '../texte.js';

export const TEXTE_WELT = {
  /* ---------- Himmelsrichtungen ---------- */
  'richtung.norden': 'Norden', 'richtung.osten': 'Osten', 'richtung.sueden': 'Süden', 'richtung.westen': 'Westen',
  'aus.norden': 'aus Norden', 'aus.osten': 'aus Osten', 'aus.sueden': 'aus Süden', 'aus.westen': 'aus Westen',

  /* ---------- Haltung zum Spieler ---------- */
  'haltung.feindlich': 'feindlich',
  'haltung.neutral': 'neutral',
  'haltung.tribut': 'tributpflichtig',
  'haltung.nebel': 'unbekannt',

  /* ---------- Merkmale der Völker (Name und was dagegen hilft) ---------- */
  'merkmal.mauern': 'Mauern', 'merkmal.mauern.satz': 'Starke Mauern. Der Keil bricht durch, sonst hält die Mauer lange.',
  'merkmal.berge': 'Berge', 'merkmal.berge.satz': 'Festungen im Gebirge. Eine Zange verliert sich in den Tälern.',
  'merkmal.wald': 'Wälder', 'merkmal.wald.satz': 'Hinterhalte im Wald. Aufgelöst geht es besser als in der Zange.',
  'merkmal.viele': 'Viele Krieger', 'merkmal.viele.satz': 'Sie kommen in Massen. Aufgelöst wirst du überrannt, die Zange packt sie.',
  'merkmal.reiter': 'Reiter', 'merkmal.reiter.satz': 'Schnelle Reiter. Speerträger halten sie auf, Schildkröte und Keil leiden.',
  'merkmal.bogen': 'Bogenschützen', 'merkmal.bogen.satz': 'Pfeilhagel. Die Schildkröte schützt dagegen.',
  'merkmal.phalanx': 'Phalanx', 'merkmal.phalanx.satz': 'Ein Wall aus Speeren. Die Zange greift ihn von der Seite an.',
  'merkmal.elefanten': 'Kriegselefanten', 'merkmal.elefanten.satz': 'Elefanten trampeln dichte Reihen nieder. Aufgelöst weichst du aus.',
  'merkmal.streitwagen': 'Streitwagen', 'merkmal.streitwagen.satz': 'Streitwagen fahren in dichte Reihen. Aufgelöst weichst du aus.',
  'merkmal.wueste': 'Wüste', 'merkmal.wueste.satz': 'Die Wüste schützt sie: ein Reisetag mehr, mehr Proviant.',

  /* ---------- Formationen ---------- */
  'formation.stark': 'Stark gegen: {liste}',
  'formation.schwach': 'Schwach gegen: {liste}',
  'formation.passt': 'Passt gut gegen die {volk}.',
  'formation.passt-nicht': 'Passt schlecht gegen die {volk}.',
  'formation.linie': 'Linie', 'formation.linie.satz': 'Ausgewogen. Keine Stärke, keine Schwäche.',
  'formation.keil': 'Keil', 'formation.keil.satz': 'Durchbricht Tore und Mauern, ist aber von der Seite verwundbar.',
  'formation.schildkroete': 'Schildkröte', 'formation.schildkroete.satz': 'Schützt stark gegen Pfeile, ist aber schwach gegen Reiter.',
  'formation.zange': 'Zange', 'formation.zange.satz': 'Greift von zwei Seiten an. Braucht mindestens 10 Soldaten.',
  'formation.aufgeloest': 'Aufgelöst', 'formation.aufgeloest.satz': 'Elefanten und Streitwagen treffen kaum, im Nahkampf schwach.',

  /* ---------- Chance in der Vorschau ---------- */
  'chance.schlecht': 'Schlechte Aussichten',
  'chance.offen': 'Offener Ausgang',
  'chance.gut': 'Gute Aussichten',

  /* ---------- Phasen eines Feldzugs ---------- */
  'phase.hin': 'auf dem Marsch',
  'phase.zurueck': 'auf dem Heimweg',
  'phase.gefecht': 'vor der Siedlung',

  /* ---------- Der sichtbare Kampf (ui/kampfschirm.js) ---------- */
  'kampf.titel': 'Angriff auf die {volk}',
  'kampf.du': 'Du',
  'kampf.vorhut': '{zahl} greifen an',
  'kampf.vorhut-1': 'Ein Soldat greift an',
  'kampf.reserve-wartet': '{zahl} warten als Reserve',
  'kampf.reserve-wartet-1': 'Einer wartet als Reserve',
  'kampf.keine-reserve': 'Keine Reserve',
  'kampf.hilfe-reserve': 'Helfer nachschicken: Deine Reserve stürmt los. Am meisten bringt sie in Runde 1 oder 2. Später ist die Vorhut schon verloren.',
  'kampf.hilfe-rueckzug': 'Rückzug: Der Kampf ist verloren, aber die meisten kommen heim.',
  'kampf.hilfe-einmal': 'Jeden Befehl gibt es nur einmal.',
  'kampf.los': 'Angriff',
  'kampf.knopf-reserve': 'Helfer nachschicken',
  'kampf.knopf-reserve-weg': 'Reserve kämpft',
  'kampf.knopf-keine': 'Keine Reserve',
  'kampf.knopf-rueckzug': 'Rückzug',
  'kampf.knopf-rueckzug-sicher': 'Wirklich zurück?',
  'kampf.runde': 'Runde {zahl} von {von}',
  'kampf.reserve-los': 'Deine Reserve stürmt los.',
  'kampf.reserve-selbst': 'Die Reserve greift von selbst ein.',
  'kampf.sieg': 'Sieg',
  'kampf.niederlage': 'Niederlage',
  'kampf.rueckzug': 'Rückzug',
  'kampf.sieg-satz': 'Die {volk} zahlen dir ab jetzt Tribut.',
  'kampf.niederlage-satz': 'Die {volk} haben gehalten. Deine Armee zieht ab, und die {volk} sind dir jetzt feindlich gesinnt.',
  'kampf.rueckzug-satz': 'Du hast abgebrochen. Deine Armee zieht geordnet ab, und die {volk} sind dir jetzt feindlich gesinnt.',
  'kampf.gefallen': 'Gefallen: {text}. Die Verwundeten kommen mit heim.',
  'kampf.niemand-gefallen': 'Niemand ist gefallen. Die Verwundeten kommen mit heim.',
  'kampf.reserve-unversehrt': 'Die Reserve kam nicht zum Einsatz.',
  'kampf.heim': 'Zurück ins Dorf',
  'karte.reserve': 'Reserve',
  'karte.reserve-satz': 'Wartet am Rand, bis du sie im Kampf rufst. Rufst du nicht, kommt sie später von selbst.',

  /* ---------- Gründe (kannAngreifen, schickeArmee, vorschauAngriff, Produktion) ---------- */
  'grund.unbekannt': 'Das geht so nicht.',
  'grund.forum-stufe': 'Feldzüge gibt es ab Forum-Stufe {abForum}.',
  'grund.schon-tribut': 'Dieses Volk zahlt dir schon Tribut.',
  'grund.feldzug-laeuft': 'Deine Armee ist schon unterwegs.',
  'grund.nicht-angreifbar': 'Dieses Volk erreichst du noch nicht – weder über Land noch über See.',
  'grund.keine-truppen': 'Wähle zuerst Soldaten aus.',
  'grund.zu-wenig-soldaten': 'So viele Soldaten hast du nicht.',
  'grund.formation-unbekannt': 'Wähle eine Formation.',
  'grund.beschaedigt': 'Beim Überfall beschädigt. Wird von selbst repariert.',

  /* ---------- Ereignisse im Kampfverlauf ---------- */
  'ereignis.aufmarsch': 'Die Armeen stellen sich auf.',
  'ereignis.angreifer-kommen': 'Die Angreifer stürmen heran.',
  'ereignis.nahkampf': 'Nahkampf.',
  'ereignis.reserve-greift-an': 'Deine Reserve greift ein.',
  'ereignis.pfeilhagel': 'Ein Pfeilhagel geht auf deine Leute nieder.',
  'ereignis.schildkroete-haelt': 'Die Pfeile prallen an den Schilden ab.',
  'ereignis.tor-durchbrochen': 'Das Tor ist durchbrochen.',
  'ereignis.mauer-bricht': 'Ein Stück Mauer fällt.',
  'ereignis.turm-faellt': 'Ein Turm ist ausgeschaltet.',
  'ereignis.falle': 'Eine Falle schnappt zu.',
  'ereignis.haus-brennt': 'Ein Gebäude brennt.',
  'ereignis.sitz-faellt': 'Der Kampf ist am wichtigsten Platz der Stadt entschieden.',
  'ereignis.sie-kommen': 'Die Angreifer rücken näher.',
  'ereignis.anmarsch': 'Deine Leute rücken vor.',
  'ereignis.mauer-haelt': 'Die Mauer hält stand.',
  'ereignis.bergpfad': 'Der Weg in die Berge ist steil und eng.',
  'ereignis.hinterhalt': 'Ein Hinterhalt aus dem Wald.',
  'ereignis.reiterangriff': 'Reiter greifen die Flanke an.',
  'ereignis.elefanten': 'Elefanten trampeln durch die Reihen.',
  'ereignis.elefanten-ausgewichen': 'Die Elefanten laufen ins Leere.',
  'ereignis.streitwagen': 'Streitwagen brechen in die Reihen.',
  'ereignis.streitwagen-ausgewichen': 'Die Streitwagen fahren ins Leere.',
  'ereignis.speerwall': 'Ein Wall aus Speeren hält deine Leute auf.',
  'ereignis.flanke': 'Deine Zange fasst sie von der Seite.',
  'ereignis.uebermacht': 'Immer mehr Krieger strömen heran.',
  'ereignis.turm-schiesst': 'Vom Wachturm fliegen Pfeile.',
  'ereignis.ohne-mauer': 'Keine Mauer hält sie auf. Sie stehen mitten im Dorf.',
  'ereignis.durchbruch': 'Durch die Lücke im Ring dringen sie ins Dorf.',
  'ereignis.gegner-flieht': 'Der Gegner flieht. Sieg.',
  'ereignis.rueckzug': 'Deine Armee muss sich zurückziehen.',
  'ereignis.angreifer-fliehen': 'Die Angreifer fliehen. Das Dorf ist gehalten.',
  'ereignis.pluenderung': 'Die Angreifer plündern und ziehen ab.',

  /* ---------- Tipps zur Verteidigung (für die Tutorial-Figur) ---------- */
  'tipp.keine-wachen': 'Du hast keine Wachen. Bilde in der Kaserne welche aus.',
  'tipp.wenig-wachen': 'Ein paar Wachen mehr machen dein Dorf deutlich sicherer.',
  'tipp.kein-ring': 'Schließe eine Palisade ganz um das Forum. Ein geschlossener Ring zählt viel.',
  'tipp.kein-turm': 'Ein Wachturm schießt auf Angreifer und schützt alles in seiner Nähe.',
  'tipp.lager-aussen': 'Dein Lager steht außen. Näher am Forum kommen sie schwerer heran.',
  'tipp.armee-unterwegs': 'Deine Armee ist unterwegs. Das Dorf hat nur, wer zu Hause ist.',

  /* ---------- Meldungen (zu den Ereignissen auf dem Bus) ---------- */
  'meldung.ueberfall-angekuendigt': 'Eine Armee der {volk} kommt {richtung}. Sie ist morgen hier.',
  'meldung.ueberfall-sieg': 'Die {volk} sind zurückgeschlagen.',
  'meldung.ueberfall-niederlage': 'Die {volk} haben geplündert. Beschädigtes wird in einem Tag repariert.',
  'meldung.feldzug-gestartet': 'Deine Armee zieht gegen die {volk}.',
  'meldung.feldzug-sieg': 'Sieg über die {volk}. Sie zahlen dir jetzt Tribut.',
  'meldung.feldzug-niederlage': 'Niederlage gegen die {volk}. Die Überlebenden kehren heim, die {volk} sind dir jetzt feindlich.',
  'meldung.feldzug-heimgekehrt': 'Deine Armee ist zurück.',
  'meldung.tribut-erhalten': 'Tribut ist eingetroffen: {waren}.',
  'meldung.tribut-verfallen': 'Kein Platz im Lager: Ein Teil des Tributs ist verfallen.',
  'meldung.tribut-wackelt': 'Die {volk} murren. Zeig Stärke, sonst fallen sie ab.',
  'meldung.volk-abgefallen': 'Die {volk} zahlen keinen Tribut mehr.',
  'meldung.volk-unterworfen': 'Die {herr} haben die {volk} unterworfen.',
  'meldung.volk-feindlich': 'Die {volk} sind dir jetzt feindlich gesinnt.',
  'meldung.gebaeude-repariert': 'Ein beschädigtes Gebäude ist repariert.',

  /* ---------- Berichte ---------- */
  'bericht.ueberfall': 'Überfall der {volk}',
  'bericht.feldzug': 'Feldzug gegen die {volk}',
  'bericht.tribut': 'Tribut',
  'bericht.unterwerfung': '{herr} unterwerfen {volk}',
  'bericht.abfall': 'Die {volk} fallen ab',
  'bericht.buendnis': 'Bündnis mit den {volkDat}',
  'bericht.frieden': 'Frieden mit den {volkDat}',
  'bericht.buendnis-satz': 'Ihr seid verbündet. Sie zahlen dir Tribut wie ein besiegtes Volk.',
  'bericht.frieden-satz': 'Dein Geschenk hat sie versöhnt. Sie sind dir nicht mehr feindlich.',
  'bericht.sieg': 'Sieg',
  'bericht.niederlage': 'Niederlage',
  'bericht.verluste': 'Gefallen: {zahl}',
  'bericht.keine-verluste': 'Niemand ist gefallen.',
  'bericht.beute': 'Beute: {waren}',
  'bericht.gepluendert': 'Geplündert: {waren}',
  'bericht.beschaedigt': 'Beschädigt: {zahl} Gebäude',
  'bericht.lager-erreicht': 'Sie kamen bis an dein Lager ({zahl} von {von}).', 'bericht.lager-sicher': 'Dein Lager haben sie nicht erreicht.',
  'bericht.forum-gefallen': 'Das Forum ist gefallen.', 'bericht.naehe': 'Näher als {zahl} Felder kamen sie nicht ans Forum.',
  'bericht.ernte-verloren': 'Ernte verloren: {zahl} Felder',
  'bericht.ernte-verloren-1': 'Ernte verloren: 1 Feld',
  'bericht.verfallen': 'Verfallen: {waren}',

  /* ---------- Karte ---------- */
  'karte.dein-gebiet': 'Dein Gebiet',
  'karte.reich': 'Reich der {herr}',
  'karte.untertan': 'gehört zum Reich der {herr}',
  'karte.nebel': 'Noch unerkundet. Erst wenn dein Gebiet heranreicht, erfährst du mehr.',
  'karte.staerke': 'Stärke etwa {von}–{bis}',
  'karte.staerke-genau': 'Stärke {zahl}',
  'karte.droht': 'Die {herr} wollen dieses Volk erobern, {wann}. Je höher die Loyalität, desto eher hält es zu dir.',
  'karte.droht-heute': 'noch heute',
  'karte.droht-morgen': 'morgen',
  'karte.droht-tage': 'in {zahl} Tagen',
  'bericht.einwohner-gefallen': 'Von den Leuten an der Mauer gefallen: {namen}',
  'bericht.mauer': 'Alle an die Mauer: {zahl} Einwohner haben mitgekämpft. Danach ruhte einen halben Tag die Arbeit.',
  'bericht.haeuser': 'In die Häuser: Du hast aufgegeben, dafür ist kein Einwohner gestorben.',
  'karte.reisetage': '{zahl} Tage Marsch',
  'karte.reisetag': '1 Tag Marsch',
  'karte.loyalitaet': 'Loyalität {zahl}',
  'karte.tribut': 'Tribut je Jahreszeit: {waren}',
  'karte.angreifen': 'Angreifen',
  'karte.proviant': 'Proviant: {zahl} Brot',
  'karte.proviant-fehlt': 'Zu wenig Brot. Deine Armee kämpft schwächer.',
  'karte.winter': 'Im Winter braucht die Armee doppelt Proviant.',

  /* ---------- Geschichte (für die Tutorial-Figur) ---------- */
  'geschichte.etrusker': 'Die Fremden mit den Fackeln waren Etrusker. Im Winter kommen sie wieder.',
  'geschichte.vorbereiten': 'Bis zum Winter brauchen wir Wachen, eine Palisade und einen Wachturm.',
  'geschichte.ziel': 'Mach alle 20 Völker tributpflichtig. Die Etrusker sind die ersten.'
};

/** Text zu einem Schlüssel mit Platzhaltern. Unbekannte Schlüssel kommen unverändert zurück. */
export function textWelt(schluessel, werte = {}) {
  let s = TEXTE_WELT[schluessel] ?? text(schluessel);             // neue Schlüssel (z. B. Ereignisse aus src/texte/militaer.js)
  for (const k in werte) s = s.replaceAll('{' + k + '}', werte[k]);
  return s;
}
