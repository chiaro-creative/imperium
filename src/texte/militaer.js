/* Texte: neue Einheiten, Stall, Werkstatt, Späher, Gruppen und Seiten (Logik-Absagen, Kaserne).
   Gleicher Aufbau wie src/texte.js (flache Schlüssel, Platzhalter in geschweiften Klammern). Lesen mit text('…')
   aus src/texte.js – die Einträge hier werden dort eingemischt. Keine Schlüssel doppelt vergeben.
   Die Ereignisse der Kampfrunden (ereignis.…) liest die Oberfläche mit textWelt – das fällt auf diese Texte zurück. */

export const TEXTE_MILITAER = {
  /* ---------- Gebäude ---------- */
  'gebaeude.stall': 'Hier lernen deine Soldaten reiten. Ausgebildet wird in der Kaserne.',
  'gebaeude.werkstatt': 'Hier entstehen Rammböcke und Katapulte. Ausgebildet wird in der Kaserne.',
  'aktion.ausbilden': 'Ausbilden',

  /* ---------- Absagen ---------- */
  'grund.kein-stall': 'Braucht einen Stall.',
  'grund.stall-im-bau': 'Der Stall wird noch gebaut.',
  'grund.keine-werkstatt': 'Braucht eine Belagerungswerkstatt.',
  'grund.werkstatt-im-bau': 'Die Belagerungswerkstatt wird noch gebaut.',
  'grund.spaeher-unterwegs': 'Zu diesem Volk ist schon ein Späher unterwegs.',
  'grund.keine-front': 'Vorhut oder Hauptheer braucht Soldaten.',
  'grund.seite-unbekannt': 'Wähle eine Seite: Nord, Ost, Süd oder West.',
  'grund.gruppe-unbekannt': 'Es gibt nur Vorhut, Hauptheer und Reserve.',

  /* ---------- Kaserne ---------- */
  'militaer.ort.kaserne': 'Kaserne',
  'militaer.ort.stall': 'Stall',
  'militaer.ort.werkstatt': 'Belagerungswerkstatt',
  'militaer.stark': 'Stark gegen {liste}',
  'militaer.schwach': 'schwach gegen {liste}',
  'militaer.nichts-besonderes': 'Billig und schnell, gut für die Sicherheit',
  'militaer.werte': 'Angriff {angriff} · Verteidigung {verteidigung} · {dauer}',
  'militaer.leute': '{zahl} Bürger',
  'militaer.rammbock': 'Öffnet das Tor für 20 Mann seiner Gruppe: Für sie zählt die Mauer nicht.',
  'militaer.grenze-satz': 'das sind {anteil} % deines Volkes, auch wer gerade fort ist.',
  'militaer.grenze-ausbau': 'Ein Ausbau der Kaserne erlaubt mehr.',
  'militaer.verteidigung-hinweis': 'Beim Überfall zählt die Verteidigung. Reiter, Rammbock und Katapult helfen hinter der Mauer kaum.',
  'militaer.mann': 'Mann',

  /* ---------- Gruppen und Seiten ---------- */
  'gruppe.vorhut': 'Vorhut',
  'gruppe.haupt': 'Hauptheer',
  'gruppe.reserve': 'Reserve',
  'seite.n': 'Nord',
  'seite.o': 'Ost',
  'seite.s': 'Süd',
  'seite.w': 'West',

  /* ---------- Ereignisse der Kampfrunden ---------- */
  'ereignis.zwei-fronten': 'Angriff von zwei Seiten. Die Verteidiger müssen sich teilen.',
  'ereignis.vorhut-aufgerieben': 'Die Vorhut ist aufgerieben.',
  'ereignis.rammbock-tor': 'Der Rammbock bricht das Tor.',
  'ereignis.katapult-turm': 'Ein Stein vom Katapult trifft den Turm.',

  /* ---------- Bericht ---------- */
  'bericht.feindlich': 'Die {volk} sind dir jetzt feindlich gesinnt.',
  'bericht.gruppe': '{gruppe} ({seite}): gefallen {zahl}',
  'meldung.spaeher-los': 'Ein Späher ist zu den {volk} unterwegs.',
  'meldung.spaeher-zurueck': 'Der Späher ist zurück. Die {volk} sind sechs Tage lang erkundet.'
};
