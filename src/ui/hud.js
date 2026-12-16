/* Die Bedienung am Rand der Welt (Bedienung B). Vertrag: ARCHITEKTUR.md 5.12.

   starteHud(uiEl) baut alles einmal in #ui:
     leisten.js     oben Zeit, Zufriedenheit, Einwohner, Waren · unten Senats-Ziel, Schlafen, Pause, Tempo, Leiste
     meldungen.js   kurze Hinweise oben
     karte.js       Gebäudekarte (ui.auswahl)
     fenster.js     Rahmen der Fenster (ui.menue) und Rückfrage
     baumenue.js, fenster-*.js   die Inhalte der Fenster
   Danach werden alle 250 ms nur Zahlen und Texte erneuert und bei Ereignissen Meldungen gezeigt.

   Welches Fenster offen ist, steht in ui.menue: 'bau' | 'lager' | 'auftraege' | 'kaserne' | 'menue' | 'hilfe' |
   'volk' | 'begruessung' | 'forum'. Öffnen und Schließen nur über setzeUi({ menue }).

   Zusätzliche Adress-Zusätze zum Prüfen (nur mit ?pruef):
     &begruessung      Begrüßung zeigen wie beim ersten Start
     &meldungen        einige Beispiel-Meldungen
     &frage            Rückfrage „Abreißen“ für das gewählte Gebäude (mit &auswahl=…)
     &ausbilden=2      so viele Wachen in die Kaserne schicken
     &saeen=3000       alle Felder säen und so viele Takte vorspulen (&saeen=0: nur säen) */

import { bus } from '../kern/bus.js';
import { spiel } from '../kern/aktuell.js';
import { spuleVor } from '../kern/spiel.js';
import { zeitInfo } from '../kern/zeit.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { saee } from '../dorf/produktion.js';
import { bildeAus } from '../dorf/militaer.js';
import { kannAbreissen, schliesseAlleAn, brauchtWeg, hatWegAnschluss } from '../dorf/bauen.js';
import { ui, setzeUi } from './uizustand.js';
import { text } from '../texte.js';
import { el, mehrUnten, PRUEF } from './dom.js';
import { warenName, warenText } from './format.js';
import { starteMeldungen, melde, entferneMeldung } from './meldungen.js';
import { baueRahmen, starteRueckfrage, rueckfrage } from './fenster.js';
import { baueLeisten } from './leisten.js';
import { baueKarte } from './karte.js';
import { baueAktionen } from './aktionen.js';
import { starteTutorial, beginneTutorial, tutorialLaeuft } from './tutorial.js';
import { starteWeltschirm, BERICHT_FENSTER, weltschirmOffen } from './weltschirm.js';
import { starteKampfschirm } from './kampfschirm.js';
import { tonHaken } from '../ton/ton.js';
import { WIRTSCHAFT_FENSTER } from './fenster-wirtschaft.js';
import { LEUTE_FENSTER } from './fenster-leute.js';
import { AUFSTELLUNG_FENSTER } from './fenster-aufstellung.js';
import { BAUMENUE } from './baumenue.js';
import { AUFTRAEGE_FENSTER } from './fenster-auftraege.js';
import { LAGER_FENSTER } from './fenster-lager.js';
import { VOLK_FENSTER } from './fenster-volk.js';
import { KASERNE_FENSTER, EINHEIT_SYMBOL } from './fenster-kaserne.js';
import { MENUE_FENSTER, HILFE_FENSTER, BEGRUESSUNG_FENSTER, FORUM_FENSTER, bedienStand } from './fenster-menue.js';
import { CHRONIK_FENSTER } from './fenster-chronik.js';
import { EREIGNIS_FENSTER, starteEreignisAnzeige } from './ereignis.js';
import { spieleVorgeschichte, introLaeuft } from '../intro/intro.js';

const FENSTER = {
  bau: BAUMENUE, lager: LAGER_FENSTER, auftraege: AUFTRAEGE_FENSTER, kaserne: KASERNE_FENSTER, volk: VOLK_FENSTER,
  menue: MENUE_FENSTER, hilfe: HILFE_FENSTER, begruessung: BEGRUESSUNG_FENSTER, forum: FORUM_FENSTER,
  bericht: BERICHT_FENSTER, wirtschaft: WIRTSCHAFT_FENSTER, leute: LEUTE_FENSTER,
  aufstellung: AUFSTELLUNG_FENSTER
};
FENSTER.chronik = CHRONIK_FENSTER;          // Chronik (KONZEPT 14.6)
FENSTER.ereignis = EREIGNIS_FENSTER;        // Dorf-Ereignisse (KONZEPT 14.4)

/* Symbole zu den Meldungs-Codes der Spiellogik */
const MELDUNG_SYMBOL = {
  'einwohner-zugezogen': 'einwohner', 'einwohner-zieht-weg': 'unzufrieden', 'brot-knapp': 'brot', 'brot-aus': 'brot',
  'essen-aus': 'essen', 'volk-zufrieden': 'zufrieden', 'volk-unzufrieden': 'unzufrieden', 'auftrag-erfuellbar': 'auftraege'
};
const JZ_SYMBOL = ['fruehling', 'sommer', 'herbst', 'winter'];

/* Schlüssel zum Zusammenfassen einer Meldung der Spiellogik. „Auftrag erfüllbar“ je Auftrag,
   damit sie beim Abholen genau dieses Auftrags wieder verschwindet. */
export function meldungSchluessel(code, werte = {}) {
  return code === 'auftrag-erfuellbar' ? 'm-' + code + '|' + (werte.titel ?? '') : 'm-' + code;
}

/* Meldung beim Abholen: „Belohnung: +20 Holz“; passte nicht alles ins Lager (uebrig), wird das gesagt. */
export function belohnungsText(belohnung, uebrig) {
  const b = warenText(belohnung).split(', ').filter(Boolean).map(t => '+' + t).join(', ');
  const rest = warenText(uebrig);
  if (!rest) return text('meldung.auftrag-erfuellt', { belohnung: b });
  return b ? text('meldung.auftrag-erfuellt-rest', { belohnung: b, uebrig: rest }) : text('meldung.auftrag-erfuellt-voll', { uebrig: rest });
}

export function starteHud(uiEl) {
  const param = new URLSearchParams(location.search);
  const wurzel = el('div', 'hud');
  uiEl.appendChild(wurzel);

  const leisten = baueLeisten(wurzel);
  starteEreignisAnzeige(wurzel);            // Eintrag links unter dem Senats-Ziel (KONZEPT 14.4)
  starteMeldungen(wurzel);
  const karte = baueKarte(wurzel);
  const aktionen = baueAktionen(wurzel);
  starteTutorial(uiEl);
  starteWeltschirm(uiEl);
  starteKampfschirm(uiEl);
  tonHaken.welt = weltschirmOffen;          // Musik: auf der Karte kommt die Schicht „episch“ dazu
  tonHaken.geschichte = introLaeuft;
  const fensterEbene = el('div', 'fenster-ebene');
  wurzel.appendChild(fensterEbene);
  starteRueckfrage(wurzel);

  /* ---------------- Fenster öffnen und schließen ---------------- */
  let offen = null;          // { name, rahmen, inhalt: { aktualisiere } }
  let karteId = null;

  function pruefeUi() {
    const name = FENSTER[ui.menue] ? ui.menue : null;
    if ((offen && offen.name) !== name) {
      if (offen) { offen.rahmen.hinten.remove(); offen = null; }
      if (name) {
        const modul = FENSTER[name];
        const rahmen = baueRahmen(fensterEbene, {
          titel: modul.titel(), symbol: modul.symbol, gross: modul.gross, hoch: modul.hoch, klasse: modul.klasse,
          schliessen: () => { modul.beimSchliessen?.(); setzeUi({ menue: null }); }
        });
        offen = { name, rahmen, inhalt: null };
        try { offen.inhalt = modul.baue(rahmen.inhalt, spiel.z, rahmen); } catch (f) { console.error(f); }
      }
    }
    /* Das Blatt „Info“ gibt es nur zum gewählten Gebäude und nur, wenn es verlangt wurde */
    const blattId = ui.auswahl != null && ui.info && ui.modus === 'normal' ? ui.auswahl : null;
    if (blattId !== karteId) { karteId = blattId; karte.zeige(karteId); }
    aktionen.zeige(ui.modus === 'normal' && !name ? ui.auswahl : null);
    wurzel.dataset.modus = ui.modus || 'normal';
    wurzel.classList.toggle('karte-offen', karteId != null);
    wurzel.classList.toggle('auswahl-offen', ui.auswahl != null && ui.modus === 'normal');
    wurzel.classList.toggle('fenster-offen', !!offen);
    wurzel.classList.toggle('laden-offen', name === 'bau');
    aktualisiere();
  }

  /* ---------------- alle 250 ms ---------------- */
  let letzterFehler = '';
  function aktualisiere() {
    const z = spiel.z;
    if (!z) return;
    for (const [teil, fn] of [['leisten', () => leisten.aktualisiere(z)], ['karte', () => karte.aktualisiere(z)], ['aktionen', () => aktionen.aktualisiere(z)], ['fenster', () => offen?.inhalt?.aktualisiere(z)]]) {
      try { fn(); } catch (f) {
        const t = teil + ': ' + (f && f.message);
        if (t !== letzterFehler) { letzterFehler = t; console.error('Bedienung', teil, f); }
      }
    }
    if (offen) mehrUnten(offen.rahmen.inhalt);
  }
  setInterval(() => { if (!document.hidden) aktualisiere(); }, 250);

  /* ---------------- Ereignisse → Meldungen ---------------- */
  const ruhigBis = Date.now() + 1500;     // beim Start nicht gleich mit Meldungen überschütten
  const ruhig = () => Date.now() < ruhigBis;
  const name = g => GEBAEUDE[g?.typ]?.name || '';

  bus.an('ui-geaendert', pruefeUi);
  bus.an('spiel-geladen', () => { karteId = null; karte.zeige(null); pruefeUi(); ruesteStrassenNach(); begruesse(); });

  bus.an('meldung', ({ code, werte = {}, art = 'info' }) => {
    if (!code) return;
    melde(text('meldung.' + code, werte), art, { schluessel: meldungSchluessel(code, werte), symbol: MELDUNG_SYMBOL[code] });
  });
  bus.an('gebaeude-fertig', ({ gebaeude: g, art }) => {
    if (!g || ruhig()) return;
    const def = GEBAEUDE[g.typ];
    if (art === 'bau') melde(text('meldung.gebaeude-fertig', { name: name(g) }), 'gut', { schluessel: 'fertig-' + g.typ, symbol: 'hammer' });
    else if (art === 'ausbau' && g.typ !== 'forum') melde(text('meldung.gebaeude-ausgebaut', { name: name(g), stufe: g.stufe }), 'gut', { schluessel: 'ausbau-' + g.typ, symbol: 'ausbau' });
    else if (art === 'umzug' && def && def.gruppe !== 'deko') melde(text(brauchtWeg(g.typ) && !hatWegAnschluss(spiel.z, g) ? 'meldung.gebaeude-umgezogen-ohne-weg' : 'meldung.gebaeude-umgezogen', { name: name(g) }), 'info', { schluessel: 'umzug-' + g.typ, symbol: 'versetzen' });
  });
  /* Versetzen hält nichts an (KONZEPT 15.2): War eine Straße im Weg, hat bauen.js neu angeschlossen, wer sie braucht */
  bus.an('gebaeude-versetzt', ({ strassen }) => {
    const namen = ids => { const l = [...new Set(ids.map(id => name(spiel.z?.gebaeude.find(g => g.id === id))))]; return l.length > 3 ? l.slice(0, 3).join(', ') + ' …' : l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l.at(-1) : l[0] || ''; };
    if (strassen?.ohne.length) melde(text('meldung.strassen-fehlt', { namen: namen(strassen.ohne) }), 'schlecht', { schluessel: 'strassen', symbol: 'weg' });
    else if (strassen?.betriebe.length) melde(text(strassen.betriebe.length > 1 ? 'meldung.strassen-neu' : 'meldung.strassen-neu-1', { namen: namen(strassen.betriebe) }), 'info', { schluessel: 'strassen', symbol: 'weg' });
  });
  bus.an('forum-ausgebaut', ({ stufe }) => {
    /* Mehrere Stufen kurz nacheinander: eine Meldung mit der letzten Stufe; das offene Fenster nimmt sie dazu (fenster-menue.js) */
    melde(text('meldung.forum-ausgebaut', { stufe }), 'gut', { symbol: 'ausbau', schluessel: 'forum-ausgebaut' });
    if (ui.modus === 'normal' && ui.menue !== 'forum') setzeUi({ menue: 'forum', auswahl: null });
  });
  bus.an('feld-reif', ({ gebaeude: g }) => melde(text('meldung.feld-reif', { name: name(g) }), 'gut', { schluessel: 'reif-' + g?.typ, symbol: 'ernten' }));
  bus.an('ernte-verloren', ({ gebaeude: g, anlass }) => {
    const schluessel = anlass === 'winter' ? 'meldung.ernte-verloren-winter' : 'meldung.ernte-verloren';
    melde(text(schluessel, { name: name(g) }), 'schlecht', { schluessel: 'verloren-' + g?.typ, symbol: 'winter' });
  });
  /* Säen die Felder von selbst (KONZEPT 15.2), bleibt es still: Das Feld zeigt es */
  bus.an('gesaet', ({ gebaeude: g, selbst }) => !selbst && melde(text('meldung.gesaet', { name: name(g) }), 'gut', { schluessel: 'gesaet-' + g?.typ, symbol: 'saeen' }));
  bus.an('geerntet', ({ ware, menge }) => {
    if (!(menge > 0)) return;
    melde(text('meldung.geerntet', { menge, ware: warenName(ware) }), 'gut', {
      schluessel: 'geerntet-' + ware, symbol: ware,
      summe: { zahl: menge, text: n => text('meldung.geerntet', { menge: n, ware: warenName(ware) }) }
    });
  });
  bus.an('einheit-ausgebildet', ({ einheit }) => melde(text('meldung.einheit-ausgebildet', { name: EINHEITEN[einheit]?.name || einheit }), 'gut', { schluessel: 'einheit-' + einheit, symbol: EINHEIT_SYMBOL[einheit] || 'armee' }));
  bus.an('auftrag-neu', ({ auftrag }) => {
    if (!auftrag || ruhig()) return;
    melde(text(auftrag.schritt ? 'meldung.senat-neu' : 'meldung.auftrag-neu', { titel: auftrag.titel }), 'info', { symbol: 'auftraege' });
  });
  bus.an('auftrag-erfuellt', ({ auftrag, belohnung, uebrig }) => {
    /* „… ist erfüllt – hol dir die Belohnung“ ist jetzt erledigt */
    entferneMeldung(meldungSchluessel('auftrag-erfuellbar', { titel: auftrag?.titel }));
    melde(belohnungsText(belohnung, uebrig), 'gut', { symbol: 'ok' });
  });
  bus.an('jahreszeit-begonnen', info => melde(text('meldung.jahreszeit-' + info.jahreszeit), info.jahreszeit >= 2 ? 'schlecht' : 'info', { schluessel: 'jahreszeit', symbol: JZ_SYMBOL[info.jahreszeit] }));
  bus.an('nacht-begonnen', () => {
    const s = bedienStand(spiel.z);
    if ((s.naechte || 0) >= 3) return;
    s.naechte = (s.naechte || 0) + 1;
    melde(text('meldung.nacht'), 'info', { symbol: 'schlafen', schluessel: 'nacht' });
  });
  bus.an('geschlafen', () => melde(text('meldung.morgen', { tag: zeitInfo(spiel.z).tag }), 'info', { schluessel: 'morgen', symbol: 'sonne' }));

  /* ---------------- Straßenpflicht: alte Spielstände ---------------- */
  /* Seit Runde 2 arbeitet ein Betrieb nur mit Straße zum Lager (dorf/bauen.js). Ein Dorf, das davor gebaut wurde,
     stünde beim Laden plötzlich still: Einmal je Spielstand werden deshalb alle Betriebe angeschlossen
     (Straßen kosten nichts), dazu eine Meldung. Danach gilt die Regel wie für alle. */
  function ruesteStrassenNach() {
    const z = spiel.z;
    if (!z) return;
    const s = bedienStand(z);
    if (s.strassen) return;
    s.strassen = 1;
    const r = schliesseAlleAn(z);
    if (r.betriebe > 0 && r.kacheln > 0) melde(text('meldung.strassen-nachgeruestet', { zahl: r.betriebe }), 'info', { schluessel: 'strassen-neu', symbol: 'weg' });
    else if (r.ohne > 0) melde(text('meldung.strassen-fehlen', { zahl: r.ohne }), 'schlecht', { schluessel: 'strassen-neu', symbol: 'weg' });
  }

  /* ---------------- Vorgeschichte und Begrüßung beim ersten Start ---------------- */
  let introImPruefen = false;
  function begruesse() {
    const z = spiel.z;
    if (!z) return;
    if (introLaeuft()) return;
    const st = z.statistik?.bedienung || {};
    /* Vorgeschichte: bei jedem neuen Spiel; alte Spielstände, die schon begrüßt wurden, bekommen sie nicht ungefragt */
    const intro = PRUEF ? param.has('intro') && !introImPruefen : !st.intro && !st.begruesst;
    if (intro) {
      introImPruefen = true;
      spieleVorgeschichte(() => { bedienStand(spiel.z).intro = 1; begruesse(); });
      return;
    }
    if (tutorialLaeuft()) return;
    /* Einführung mit Decimus: bei jedem neuen Spiel, und weiter, wenn sie mittendrin verlassen wurde.
       (Das frühere Begrüßungsfenster gibt es noch: ?pruef&begruessung) */
    if (PRUEF && param.has('begruessung')) { setzeUi({ menue: 'begruessung', auswahl: null }); return; }
    if (PRUEF && !param.has('tutorial') && !param.has('intro')) return;
    if (PRUEF && param.has('tutorial')) { beginneTutorial(['truppe', 'feldzug'].includes(param.get('tutorial')) ? param.get('tutorial') : Number(param.get('tutorial')) || 0); return; }
    if (st.begruesst && typeof st.tutorial !== 'number') return;
    if (ui.menue || ui.modus !== 'normal') return;
    beginneTutorial();
  }

  /* Der erste Spielstand ist schon da, bevor die Bedienung startet (main.js): hier nachrüsten, nicht erst bei 'spiel-geladen' */
  ruesteStrassenNach();
  pruefeUi();
  /* main.js setzt Menü und Auswahl aus der Adresse gleich nach starteHud – erst danach begrüßen */
  setTimeout(begruesse, 0);
  if (PRUEF) setTimeout(() => pruefZusaetze(param), 0);
}

/* ------------------------------------------------------------------ nur zum Prüfen */

function pruefZusaetze(param) {
  const z = spiel.z;
  if (param.has('saeen')) {
    spuleVor(z, 30);                                    // Arbeiter verteilen sich
    for (const g of z.gebaeude) if (GEBAEUDE[g.typ]?.feld) saee(z, g.id);
    const n = Number(param.get('saeen')) || 0;
    if (n > 0) spuleVor(z, n);
  }
  if (param.has('ausbilden')) for (let i = 0; i < (Number(param.get('ausbilden')) || 1); i++) bildeAus(z, 'wache');
  if (param.has('meldungen')) {
    melde(text('meldung.gebaeude-fertig', { name: 'Holzfäller' }), 'gut', { symbol: 'hammer' });
    melde(text('meldung.brot-knapp', { brot: 4 }), 'schlecht', { symbol: 'brot' });
    melde(text('meldung.auftrag-erfuellbar', { titel: 'Holz für das Dorf' }), 'gut', { symbol: 'auftraege' });
    melde(text('meldung.gebaeude-fertig', { name: 'Holzfäller' }), 'gut', { symbol: 'hammer' });
  }
  if (param.has('frage') && ui.auswahl != null) {
    const p = kannAbreissen(z, ui.auswahl);
    rueckfrage({ frage: GEBAEUDE[z.gebaeude.find(g => g.id === ui.auswahl)?.typ]?.name + ': ' + text('karte.abriss-frage'),
      erklaerung: p.ok ? text('karte.abriss-zurueck', { zurueck: warenText(p.zurueck) }) : '', ja: text('knopf.abreissen'), nein: text('knopf.abbrechen') });
  }
}
