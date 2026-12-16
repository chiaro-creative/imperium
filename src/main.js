/* Start des Spiels: lädt den Spielstand, startet die Schleife (10 Takte je Sekunde Spielzeit) und das Zeichnen.

   Adress-Zusätze zum Prüfen (alle freiwillig):
     ?pruef            kein Laden, kein Speichern, Fehler sichtbar, kein Service Worker
     &szene=voll       Prüfszene aus pruef/szenen.js
     &takte=2400       so viele Takte sofort vorspulen
     &x=26&y=26        Kamera auf diese Kachel · &zoom=3
     &menue=bau        Menü öffnen · &auswahl=haus  erstes Gebäude dieses Typs wählen
     &modus=bauen&bauTyp=haus   Baumodus
     &steh             Spielzeit anhalten (für Standbilder)
     &weg=45           so tun, als käme man nach 45 Minuten zurück (Während du weg warst, ui/abwesenheit.js)
     &intro            Vorgeschichte zeigen (&introSzene=3&introZeit=2.5: Szene eingefroren)
   ?dev                Entwicklerwerkzeug an (bleibt gemerkt, ?dev=0 aus) – siehe src/ui/entwickler.js */

import { TAKTE_PRO_SEKUNDE, KACHEL } from './kern/konstanten.js';
import { bus } from './kern/bus.js';
import { neuerZustand } from './kern/zustand.js';
import { spiel, setzeZustand } from './kern/aktuell.js';
import { spielTakt, spuleVor } from './kern/spiel.js';
import { lade, speichere } from './kern/speicher.js';
import { kamera, passeAn, begrenze, zeige } from './ui/kamera.js';
import { ui, setzeUi } from './ui/uizustand.js';
import { zeichneDorf } from './grafik/render-dorf.js';
import { aktualisiereLeben } from './grafik/leben.js';
import './grafik/sprites/alle.js';
import { starteEingabe } from './ui/eingabe.js';
import { starteTipper } from './ui/tipper.js';
import { starteBaumodus } from './ui/baumodus.js';
import { starteRodung } from './ui/rodung.js';
import { umbauBild, umbauOffen } from './ui/umbau.js';                    // Dorf neu aufstellen (KONZEPT 15.2)
import { starteUebernahme } from './ui/uebernahme.js';                    // altes Dorf neu aufbauen (KONZEPT 15.4)
import { starteHud } from './ui/hud.js';
import { kampfschirmOffen } from './ui/kampfschirm.js';
import { sicht } from './ui/kamera.js';
import { starteEntwickler } from './ui/entwickler.js';
import { starteTon } from './ton/ton.js';
import { schliesseAlleAn } from './dorf/bauen.js';
import { starteChronik } from './dorf/chronik.js';
import { merkeAbreise } from './kern/abwesenheit.js';                       // Während du weg warst (KONZEPT 14.7)
import { starteAbwesenheit, abwesenheitHaeltAn } from './ui/abwesenheit.js';

const param = new URLSearchParams(location.search);
const PRUEF = param.has('pruef');
const leinwandEl = document.getElementById('welt');
const uiEl = document.getElementById('ui');
const c = leinwandEl.getContext('2d', { alpha: false });

async function start() {
  let z = PRUEF ? null : await lade();
  if (!z) z = neuerZustand();
  if (param.get('szene')) {
    const { SZENEN } = await import('../pruef/szenen.js');
    SZENEN[param.get('szene')]?.(z);
    /* Die Prüf-Dörfer stammen aus der Zeit vor der Straßenpflicht: Betriebe gleich anschließen, damit sie arbeiten.
       (&altstand lässt sie, wie sie sind – so sieht ein alter Spielstand beim ersten Laden aus.) */
    if (!param.has('altstand')) schliesseAlleAn(z);
  }
  setzeZustand(z);
  if (param.get('takte')) spuleVor(spiel.z, Number(param.get('takte')));

  passeAn(leinwandEl);
  if (param.get('zoom')) kamera.zoom = Number(param.get('zoom'));
  if (param.get('x')) zeige((Number(param.get('x')) + 0.5) * KACHEL, (Number(param.get('y') || 26) + 0.5) * KACHEL);

  starteEingabe(leinwandEl);
  starteTipper();
  starteBaumodus(uiEl);
  starteRodung(uiEl);
  starteUebernahme();                  // vor starteHud: geht der Begrüßung vor
  starteHud(uiEl);
  starteEntwickler(uiEl);
  starteTon();

  const aenderung = {};
  if (param.get('menue')) aenderung.menue = param.get('menue');
  if (param.get('modus')) { aenderung.modus = param.get('modus'); aenderung.bauTyp = param.get('bauTyp'); }
  if (param.get('auswahl')) aenderung.auswahl = spiel.z.gebaeude.find(g => g.typ === param.get('auswahl'))?.id ?? null;
  if (param.has('steh')) aenderung.pause = true;
  if (Object.keys(aenderung).length) setzeUi(aenderung);
  starteAbwesenheit(uiEl, { pruef: PRUEF, wegMinuten: param.get('weg') });

  /* Speichern: alle 30 Sekunden und beim Verlassen */
  if (!PRUEF) {
    setInterval(() => speichere(spiel.z), 30000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { merkeAbreise(spiel.z); speichere(spiel.z); } });
    addEventListener('pagehide', () => { merkeAbreise(spiel.z); speichere(spiel.z); });
    bus.an('speichern', () => speichere(spiel.z));
  }
  addEventListener('resize', () => passeAn(leinwandEl));

  /* Service Worker nur außerhalb der Entwicklung */
  if (!PRUEF && 'serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  requestAnimationFrame(bild);
}

let letzte = 0, rest = 0, zeit = 0, taktFehler = 0;
const vorher = new Map();

function bild(jetzt) {
  const dt = letzte ? Math.min(0.25, (jetzt - letzte) / 1000) : 0;
  letzte = jetzt;
  zeit += dt;
  const z = spiel.z;

  if (!ui.pause && !umbauOffen() && !abwesenheitHaeltAn()) {          // im Umbau steht die Zeit
    rest += dt * TAKTE_PRO_SEKUNDE * ui.tempo;
    let n = 0;
    while (rest >= 1 && n < 30) {
      if (rest < 2) { vorher.clear(); for (const e of z.einwohner) vorher.set(e.id, { x: e.x, y: e.y }); }
      try { spielTakt(z); taktFehler = 0; }
      catch (fehler) {
        console.error(fehler);
        if (++taktFehler >= 20) { ui.pause = true; rest = 0; bus.melde('meldung', { code: 'spiel-fehler', art: 'schlecht' }); break; }
      }
      rest--; n++;
    }
    if (rest >= 1) rest = 0;
  }

  passeAn(leinwandEl);
  begrenze(z);
  const szene = umbauBild(z);                                           // der Entwurf, solange umgebaut wird
  if (szene === z) { try { aktualisiereLeben(z, ui.pause ? 0 : dt, sicht()); } catch (fehler) { console.error(fehler); } }
  /* Läuft der Kampf als eigener Bildschirm, wird das Dorf dahinter nicht gezeichnet (Boden und Schatten gehören dann der Szene) */
  if (!kampfschirmOffen()) { try { zeichneDorf(c, szene, zeit, ui.pause ? 1 : rest, vorher); } catch (fehler) { console.error(fehler); } }
  requestAnimationFrame(bild);
}

/* Zum Nachschauen in der Konsole und für Prüfläufe */
window.spiel = { get z() { return spiel.z; }, ui, setzeUi, kamera, bus, spuleVor: n => spuleVor(spiel.z, n), speichere: () => speichere(spiel.z) };

starteChronik();                 // schreibt mit, was dem Dorf geschieht (KONZEPT 14.6) – vor dem Laden, damit sie 'spiel-geladen' hört
start().catch(fehler => console.error('Start fehlgeschlagen:', fehler));
