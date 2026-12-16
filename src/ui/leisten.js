/* Die feste Bedienung am Rand (Querformat, das Dorf füllt den Bildschirm):
     oben links   Zufriedenheit und Einwohner (Tipp: Fenster „Volk“)
     oben Mitte   Jahreszeit, Tag, Uhr, Pause, Tempo
     oben rechts  die wichtigsten Waren (Tipp: Lager)
     links        der nächste Auftrag (Senat)
     unten links  Karte · Aufträge · Übersicht · Menü      unten rechts  der große Knopf „Bauen“
     unten Mitte  „Schlafen“ (nur nachts)
   Alles Weitere öffnet sich über die Gebäude (aktionen.js).
   Wird einmal gebaut; aktualisiere(z) ändert nur Texte und Klassen.
   Die Fassung fürs Hochformat liegt in spiel-rom/archiv/bedienung-hochformat/. */

import { spiel } from '../kern/aktuell.js';
import { zeitInfo, uhrzeitText, kannSchlafen } from '../kern/zeit.js';
import { schlafeBisMorgen } from '../kern/spiel.js';
import { REGELN } from '../daten/regeln.js';
import { VOLK } from '../daten/volk.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import { kapazitaet, menge } from '../dorf/lager.js';
import { dorfZahl, wohnplaetze, freieArbeiter } from '../dorf/einwohner.js';
import { zufriedenheitInfo } from '../dorf/zufriedenheit.js';
import { auftraege, erfuelle } from '../dorf/auftraege.js';
import { arbeitRuht } from '../welt/welt.js';
import { ui, setzeUi } from './uizustand.js';
import { text, hatText } from '../texte.js';
import { el, knopf, symbolBild, setzeSymbol, setzeText, setzeKlasse, setzeVerborgen, balken } from './dom.js';
import { warenName, ganz, grundText, uhrText } from './format.js';
import { muenzenTagText } from './fenster-wirtschaft.js';        // Münzen am Tag (KONZEPT 15.2)
import { melde, sammleMeldungen, zeigeGesammelte } from './meldungen.js';
import { JAHRESZEITEN_REGELN } from '../daten/jahreszeiten.js';   // Jahreszeiten (KONZEPT 14.8)

const JZ_SYMBOL = ['fruehling', 'sommer', 'herbst', 'winter'];
const BEWEGUNG_AUS = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Die wichtigsten Waren oben: Brot und was der nächste Forum-Ausbau braucht. */
const WAREN_OBEN = { 1: ['brot', 'holz', 'stein', 'bretter'], 2: ['brot', 'bretter', 'muenzen', 'ziegel'], 3: ['brot', 'quader', 'muenzen', 'ziegel'] };   // ab Forum 2 kosten Bauten Münzen (vor der vierten Ware, die am kleinsten iPhone wegfällt)

export function baueLeisten(eltern) {
  /* ---------------- oben ---------------- */
  const oben = el('div', 'oben');

  const zeit = el('div', 'chip chip-zeit');
  const jzBild = symbolBild('fruehling', 32);
  const zeitText = el('span', 'spalte');
  const zeitZeile1 = el('span', 'zeile-gross');
  const zeitZeile2 = el('span', 'zeile-klein');
  const tagBild = symbolBild('sonne', 16);
  const uhr = el('span', 'zahl');
  zeitZeile2.append(tagBild, uhr);
  zeitText.append(zeitZeile1, zeitZeile2);
  zeit.append(jzBild, zeitText);
  /* Jahreszeiten (KONZEPT 14.8): ein Wort, was die Jahreszeit bedeutet; Antippen zeigt einen Satz (ui/jahreszeiten.css) */
  const jzWort = el('span', 'jz-wort');
  zeitZeile2.appendChild(jzWort);
  zeit.classList.add('chip-jz');
  zeit.setAttribute('role', 'button');
  zeit.tabIndex = 0;
  zeit.addEventListener('click', e => { e.stopPropagation(); melde(jahreszeitSatz(spiel.z), 'info', { symbol: JZ_SYMBOL[zeitInfo(spiel.z).jahreszeit] }); });

  const volk = knopf('chip chip-volk', '', 'neutral', () => oeffne('volk'));
  volk.setAttribute('aria-label', text('fenster.volk-zufriedenheit'));
  const gesicht = volk.querySelector('img');
  const volkBalken = balken('balken-volk');
  const volkZahl = el('span', 'zahl zahl-gross');
  const trend = el('span', 'trend');
  volk.querySelector('.knopf-text').remove();
  volk.append(volkBalken.el, volkZahl, trend);

  const leute = knopf('chip chip-leute', '', 'einwohner', () => { setzeUi({ leuteFuer: null }); oeffne('leute'); });
  leute.querySelector('.knopf-text').remove();
  const leuteText = el('span', 'spalte');
  const leuteZahl = el('span', 'zahl zeile-gross');
  const leuteFrei = el('span', 'zeile-klein');
  leuteText.append(leuteZahl, leuteFrei);
  leute.appendChild(leuteText);

  const waren = knopf('chip chip-waren', '', null, () => oeffne('lager'));
  waren.setAttribute('aria-label', text('fenster.lager'));
  waren.querySelector('.knopf-text').remove();
  const warenTeile = [];
  for (let i = 0; i < 4; i++) {
    const t = el('span', 'ware-oben');
    const b = symbolBild('brot', 32);
    const n = el('span', 'zahl');
    const stapel = el('span', 'stapel'), jeTag = el('span', 'je-tag');         // Münzen am Tag (KONZEPT 15.2)
    jeTag.hidden = true;
    stapel.append(n, jeTag);
    t.append(b, stapel);
    waren.appendChild(t);
    warenTeile.push({ t, b, n, jeTag, ware: null });
  }

  const obenLinks = el('div', 'oben-links');
  obenLinks.append(volk, leute);
  const obenMitte = el('div', 'oben-mitte');
  const obenRechts = el('div', 'oben-rechts');
  obenRechts.appendChild(waren);
  oben.append(obenLinks, obenMitte, obenRechts);

  /* ---------------- unten ---------------- */
  const unten = el('div', 'unten');

  const schlafReihe = el('div', 'schlaf-reihe');
  const schlafen = knopf('knopf-schlafen', text('knopf.schlafen'), 'schlafen', () => schlafeJetzt());
  schlafReihe.appendChild(schlafen);

  const ziel = el('div', 'ziel');
  ziel.addEventListener('click', e => { e.stopPropagation(); oeffne('auftraege'); });
  const zielBild = symbolBild('auftraege', 32);
  const zielText = el('span', 'spalte');
  const zielKopf = el('span', 'ziel-kopf');
  const zielTitel = el('span', 'ziel-titel');
  const zielStand = el('span', 'ziel-stand');
  zielText.append(zielKopf, zielTitel, zielStand);
  const abholen = knopf('knopf-haupt knopf-klein', text('knopf.abholen'), null, () => holeAb());
  ziel.append(zielBild, zielText, abholen);

  const steuer = el('div', 'steuer');
  const pause = knopf('knopf-rund', '', 'pause', () => setzeUi({ pause: !ui.pause }));
  pause.querySelector('.knopf-text').remove();
  const tempo = knopf('knopf-rund', '', 'tempo1', () => {
    const stufen = REGELN.tempoStufen || [1, 2];
    const i = stufen.indexOf(ui.tempo);
    setzeUi({ tempo: stufen[(i + 1) % stufen.length], pause: false });
  });
  tempo.querySelector('.knopf-text').remove();
  steuer.append(pause, tempo);
  obenMitte.append(zeit, steuer);

  const leiste = el('nav', 'leiste');
  const nav = {};
  const punkt = (id, symbolName, beiTipp, wohin = leiste) => {
    const b = knopf('leiste-knopf', text('leiste.' + id), symbolName, beiTipp);
    b.dataset.id = id;
    wohin.appendChild(b);
    nav[id] = b;
    return b;
  };
  punkt('weltkarte', 'weltkarte', () => oeffneWeltkarte());
  punkt('auftraege', 'auftraege', () => oeffne('auftraege'));
  punkt('uebersicht', 'uebersicht', () => oeffne('wirtschaft'));
  punkt('menue', 'menue', () => oeffne('menue'));
  const zaehler = el('span', 'zaehler');
  nav.auftraege.appendChild(zaehler);
  const weltMarke = el('span', 'zaehler zaehler-welt', '!');
  weltMarke.hidden = true;
  nav.weltkarte.appendChild(weltMarke);

  const bauEcke = el('div', 'bau-ecke');
  punkt('bauen', 'bauen', () => oeffne('bau'), bauEcke);

  unten.append(leiste, schlafReihe, bauEcke);

  const seite = el('div', 'seite-links');
  seite.appendChild(ziel);
  /* Nach „Alle an die Mauer“ steht das ganze Dorf eine Weile still (welt/welt.js): Das muss man sehen, ohne zu suchen */
  const ruhe = el('div', 'ereignis-eintrag ruhe-eintrag'), ruheSpalte = el('span', 'ereignis-eintrag-spalte'), ruheZeit = el('span', 'ereignis-eintrag-zeit');
  ruhe.hidden = true;
  ruhe.setAttribute('role', 'status');
  ruheSpalte.append(el('span', 'ereignis-eintrag-titel', text('leiste.arbeit-ruht')), el('span', 'ereignis-eintrag-zeit', text('leiste.arbeit-ruht-grund')), ruheZeit);
  ruhe.append(symbolBild('pause', 16), ruheSpalte);
  seite.appendChild(ruhe);

  const abblende = el('div', 'abblende');
  eltern.append(oben, seite, unten, abblende);

  /* ---------------- Aktionen ---------------- */

  let zielId = null, zielHinweis = null;
  function holeAb() {
    if (zielId == null) return;
    /* grauer Knopf (z. B. Lager voll): sagen, warum es nicht geht */
    if (zielHinweis) { melde(grundText({ ok: false, grund: zielHinweis }), 'info'); return; }
    const r = erfuelle(spiel.z, zielId);
    if (!r.ok) melde(grundText(r), 'schlecht');
    /* die Meldung mit der Belohnung kommt über das Ereignis 'auftrag-erfuellt' */
  }

  let schlaeft = false;
  function schlafeJetzt() {
    if (schlaeft) return;
    if (!kannSchlafen(spiel.z)) { melde(text('grund.noch-nicht-abend'), 'info'); return; }
    schlaeft = true;
    abblende.classList.add('an');
    setTimeout(() => {
      sammleMeldungen();
      try { schlafeBisMorgen(spiel.z); } catch (f) { console.error(f); }
      zeigeGesammelte();
      abblende.classList.remove('an');
      schlaeft = false;
    }, BEWEGUNG_AUS ? 0 : 180);
  }

  /* ---------------- Aktualisieren ---------------- */

  function aktualisiere(z) {
    const zi = zeitInfo(z);
    setzeSymbol(jzBild, JZ_SYMBOL[zi.jahreszeit]);
    setzeText(zeitZeile1, zi.jahreszeitName + ' · ' + text('leiste.tag', { tag: zi.tag }));
    setzeText(jzWort, '· ' + text('jz.wort-' + zi.jahreszeit));
    zeit.setAttribute('aria-label', zi.jahreszeitName + ': ' + jahreszeitSatz(z));

    setzeSymbol(tagBild, zi.nacht ? 'mond' : 'sonne');
    setzeText(uhr, uhrzeitText(z) + (ui.pause ? ' · ' + text('leiste.pausiert') : ''));
    setzeVerborgen(jzWort, ui.pause);                 // „Pausiert“ braucht den Platz
    setzeKlasse(zeit, 'nacht', zi.nacht);

    const zf = zufriedenheitInfo(z);
    setzeSymbol(gesicht, zf.wert > VOLK.zuzug.ab ? 'zufrieden' : zf.wert < VOLK.wegzug.unter ? 'unzufrieden' : 'neutral');
    volkBalken.setze(zf.wert / 100);
    setzeKlasse(volkBalken.el, 'gut', zf.wert > VOLK.zuzug.ab);
    setzeKlasse(volkBalken.el, 'schlecht', zf.wert < VOLK.wegzug.unter);
    setzeText(volkZahl, zf.wert);
    setzeText(trend, zf.trend > 0 ? '▲' : zf.trend < 0 ? '▼' : '');
    setzeKlasse(trend, 'runter', zf.trend < 0);

    const n = dorfZahl(z);                          // auch wer im Feld steht: er behält seinen Wohnplatz
    setzeText(leuteZahl, n + '/' + wohnplaetze(z));
    setzeText(leuteFrei, text('leiste.frei', { zahl: freieArbeiter(z) }));

    const liste = WAREN_OBEN[Math.min(3, Math.max(1, z.forum.stufe))];
    const kap = kapazitaet(z);
    liste.forEach((ware, i) => {
      const w = warenTeile[i];
      if (ware === 'muenzen') {
        const proTag = muenzenTagText(z);
        setzeText(w.jeTag, text('leiste.muenzen-tag', { zahl: proTag }));
        setzeKlasse(w.jeTag, 'minus', proTag.startsWith('−'));
      }
      setzeVerborgen(w.jeTag, ware !== 'muenzen');
      if (w.ware !== ware) { w.ware = ware; setzeSymbol(w.b, ware); w.t.title = warenName(ware); }
      const m = ganz(menge(z, ware));
      setzeText(w.n, m);
      setzeKlasse(w.t, 'knapp', ware === 'brot' && m < n);
      setzeKlasse(w.t, 'leer', ware !== 'brot' && m === 0);
      setzeKlasse(w.t, 'voll', kap > 0 && m >= kap);
    });

    /* unten */
    const modusNormal = ui.modus === 'normal';
    setzeVerborgen(schlafReihe, !zi.nacht);
    setzeSymbol(pause.querySelector('img'), ui.pause ? 'weiter' : 'pause');
    setzeKlasse(pause, 'gedrueckt', ui.pause);
    pause.setAttribute('aria-label', ui.pause ? text('knopf.weiter') : text('knopf.pause'));
    setzeSymbol(tempo.querySelector('img'), ui.tempo > 1 ? 'tempo2' : 'tempo1');
    setzeKlasse(tempo, 'gedrueckt', ui.tempo > 1);
    tempo.setAttribute('aria-label', text('leiste.tempo') + ' ' + ui.tempo + '×');

    const alle = auftraege(z);
    const bereit = alle.filter(a => a.erfuellbar && !a.hinweis).length;
    setzeText(zaehler, bereit || '');
    setzeVerborgen(zaehler, !bereit);

    /* Ziel: der laufende Schritt des Senats, sonst ein erfüllter Auftrag zum Abholen */
    const a = alle.find(a => a.schritt) || alle.find(a => a.erfuellbar && !a.hinweis) || null;
    setzeVerborgen(ziel, !a);
    zielId = a ? a.id : null;
    zielHinweis = a && a.erfuellbar && a.hinweis ? a.hinweis : null;
    if (a) {
      setzeText(zielKopf, a.schritt ? text('leiste.senat', a.schritt) : text('leiste.auftrag-bereit'));
      setzeText(zielTitel, a.titel);
      setzeText(abholen.querySelector('.knopf-text'), text(!a.schritt && a.art === 'liefern' ? 'knopf.liefern' : 'knopf.abholen'));
      /* Erfüllt, aber Abholen geht nicht: Knopf grau stehen lassen und den Grund rot nennen.
         Erfüllt, aber die Belohnung passt nicht ganz ins Lager (a.passtNicht): Abholen geht, der Rest verfällt – rot sagen. */
      const passtNicht = !zielHinweis && a.erfuellbar && a.passtNicht && Object.keys(a.passtNicht).length > 0;
      setzeText(zielStand, zielHinweis
        ? (hatText('leiste.hinweis-' + zielHinweis) ? text('leiste.hinweis-' + zielHinweis) : grundText({ ok: false, grund: zielHinweis }))
        : passtNicht ? text('leiste.hinweis-passt-nicht')
        : a.ziele.map(zl => zl.text + ' ' + Math.min(zl.ist, zl.soll) + '/' + zl.soll).join(' · '));
      setzeKlasse(zielStand, 'warnung', !!zielHinweis || passtNicht);
      const kannAbholen = a.erfuellbar && !a.hinweis;
      setzeVerborgen(abholen, !a.erfuellbar);
      setzeKlasse(abholen, 'aus', !kannAbholen);
      abholen.setAttribute('aria-disabled', !kannAbholen);
      setzeKlasse(ziel, 'bereit', kannAbholen);
    }

    const ruht = arbeitRuht(z);
    setzeVerborgen(ruhe, !ruht);
    if (ruht) setzeText(ruheZeit, text('leiste.arbeit-ruht-zeit', { zeit: uhrText(z.welt.arbeitRuhtBis - z.zeit.takt) }));

    /* Hinweis am Bauen-Knopf: der Senat wünscht ein Gebäude, das noch fehlt */
    const senatBau = a && a.schritt && a.ziele.some(zl => zl.typ && !zl.erreicht && GEBAEUDE[zl.typ] && !GEBAEUDE[zl.typ].nichtBaubar && !z.gebaeude.some(g => g.typ === zl.typ));
    setzeKlasse(nav.bauen, 'hinweis', !!senatBau);

    for (const id in nav) setzeKlasse(nav[id], 'offen', ui.menue === ({ bauen: 'bau' }[id] || id));
    setzeKlasse(unten, 'aus', !modusNormal);
    setzeKlasse(seite, 'aus', !modusNormal || ui.auswahl != null);
    setzeVerborgen(weltMarke, !weltHinweis(z));
  }

  return { aktualisiere, oben, unten, nav, ziel };
}

/** Öffnet ein Fenster (schließt die Gebäudekarte). */
function oeffne(menue) {
  setzeUi({ menue: ui.menue === menue ? null : menue, auswahl: null });
}

/* Die Weltkarte hängt sich hier ein, sobald es sie gibt (src/ui/weltkarte-fenster.js). */
export const weltHaken = { oeffne: null, hinweis: null };
function oeffneWeltkarte() {
  if (weltHaken.oeffne) weltHaken.oeffne();
  else melde(text('leiste.weltkarte-gesperrt'), 'info', { symbol: 'schloss' });
}
function weltHinweis(z) {
  try { return !!(weltHaken.hinweis && weltHaken.hinweis(z)); } catch { return false; }
}

/* Jahreszeiten (KONZEPT 14.8): der Satz zur Zeitanzeige. Im Herbst erwähnt er das Erntefest erst ab Forum 3. */
function jahreszeitSatz(z) {
  const jz = zeitInfo(z).jahreszeit;
  if (jz === 2 && (z.forum?.stufe || 1) < JAHRESZEITEN_REGELN.fest.abForum) return text('jz.satz-2-ohne-fest');
  return text('jz.satz-' + jz);
}
