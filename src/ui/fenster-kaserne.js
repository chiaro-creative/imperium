/* Fenster „Kaserne“ (ui.menue === 'kaserne', auch über „Armee“ unten, über Stall und Belagerungswerkstatt):
   Einheiten ausbilden, die Warteschlange mit Abbrechen und die Soldaten im Dienst mit Entlassen. Jeder Soldat fehlt
   als Arbeiter. Alle sieben Einheiten stehen da; was nicht geht, sagt in einem Satz warum („Braucht einen Stall.“).
   Je Einheit steht, wogegen sie stark und schwach ist (aus EINHEITEN[…].gegen, in Worten). */

import { spiel } from '../kern/aktuell.js';
import { EINHEITEN, EINHEITEN_IDS, leuteJe } from '../daten/einheiten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import {
  kannAusbilden, bildeAus, ausbildungsListe, brichAusbildungAb, soldaten, entlasse, soldatenGrenze, unterWaffen, soldatenAnteilJetzt
} from '../dorf/militaer.js';
import { text } from '../texte.js';
import { textWelt } from '../welt/texte-welt.js';
import { el, knopf, symbolBild, setzeText, setzeKlasse, setzeVerborgen, kostenZeile, balken } from './dom.js';
import { grundText, dauerText } from './format.js';
import { melde } from './meldungen.js';
import { rueckfrage } from './fenster.js';
import { setzeUi } from './uizustand.js';
import { aktionenHaken } from './aktionen.js';
import { armeeStaerke, verteidigungInfo } from '../welt/welt.js';
import { raengeJeEinheit } from '../dorf/veteranen.js';            // Veteranen (KONZEPT 14.5)
import { rangZeichen } from './fenster-chronik.js';

/* Stall und Belagerungswerkstatt öffnen beim Antippen dasselbe Fenster. */
aktionenHaken.push((z, g) => (g.typ === 'stall' || g.typ === 'werkstatt') && g.status !== 'bau'
  ? [{ symbol: 'armee', text: text('aktion.ausbilden'), haupt: true, tun: () => setzeUi({ menue: 'kaserne', auswahl: null, info: false }) }]
  : []);

/** Wogegen eine Einheit stark und schwach ist, in Worten: „Stark gegen Phalanx, Kriegselefanten · schwach gegen Reiter“. */
export function gegenText(id) {
  const def = EINHEITEN[id];
  if (!def) return '';
  if (def.mauerBrecher) return text('militaer.rammbock');
  const liste = Object.entries(def.gegen || {});
  const name = ([m]) => textWelt('merkmal.' + m).replace(/^Viele /, 'viele ');      /* mitten im Satz: „Stark gegen viele Krieger“ */
  const stark = liste.filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(name);
  const schwach = liste.filter(([, b]) => b < 0).sort((a, b) => a[1] - b[1]).slice(0, 3).map(name);
  const teile = [];
  if (stark.length) teile.push(text('militaer.stark', { liste: stark.join(', ') }));
  if (schwach.length) teile.push(stark.length ? text('militaer.schwach', { liste: schwach.join(', ') })
    : text('militaer.schwach', { liste: schwach.join(', ') }).replace(/^s/, 'S'));
  return teile.length ? teile.join(' · ') : text('militaer.nichts-besonderes');
}

/* Einwohner-IDs der Rekruten in der Reihenfolge der Warteschlange (aus dem Zustand der Kaserne). */
export function rekruten(z) {
  const k = z.gebaeude.find(g => g.typ === 'kaserne');
  return k && Array.isArray(k.ausbildung) ? k.ausbildung.map(a => a?.einwohner ?? null) : [];
}

/* Stelle des Rekruten wer in der Warteschlange jetzt; ohne bekannte ID die alte Stelle; -1 = nicht mehr drin. */
export function stelleVon(z, wer, alteStelle) {
  if (wer == null) return alteStelle;
  return rekruten(z).indexOf(wer);
}

/* Symbol je Einheit */
export const EINHEIT_SYMBOL = { wache: 'armee', bogenschuetze: 'bogen', speertraeger: 'waffen', legionaer: 'schilde', reiter: 'pferde', rammbock: 'bretter', katapult: 'quader' };

export const KASERNE_FENSTER = {
  titel: () => text('fenster.kaserne'),
  symbol: 'armee',
  gross: true,
  baue(inhalt) {
    /* Stärke der Armee: Angriff (alle Soldaten auf dem Feld) und Verteidigung des Dorfs */
    const staerke = el('div', 'welt-werte');
    const wertFeld = name => { const w = el('div', 'welt-wert'); const zahl = el('span', 'welt-wert-zahl', '0'); w.append(zahl, el('span', 'welt-wert-name', name)); staerke.appendChild(w); return zahl; };
    const zAngriff = wertFeld(text('fenster.kaserne-angriff')), zVerteidigung = wertFeld(text('fenster.kaserne-verteidigung')), zSoldaten = wertFeld(text('fenster.kaserne-zahl'));
    inhalt.appendChild(staerke);
    /* Woraus sich die Zahlen ergeben (Fabrices Spieltest: „nicht verstanden, wie sich das zusammensetzt“) */
    const erklVerteidigung = el('p', 'fenster-hinweis');
    const erklRing = el('p', 'fenster-hinweis', text('fenster.kaserne-ring'));
    const grenze = el('p', 'fenster-hinweis');
    const erklHinterMauer = el('p', 'fenster-hinweis', text('militaer.verteidigung-hinweis'));
    inhalt.append(erklVerteidigung, erklRing, grenze);

    /* Einheiten */
    const einheiten = EINHEITEN_IDS.map(id => {
      const def = EINHEITEN[id];
      const zeile = el('div', 'einheit');
      const kopf = el('div', 'einheit-kopf');
      const spalte = el('div', 'spalte');
      const titel = el('div', 'einheit-titel');
      titel.append(el('span', 'einheit-name', def.name),
        el('span', 'zeile-klein', text('militaer.werte', { angriff: def.angriff, verteidigung: def.verteidigung, dauer: dauerText(def.ausbildung) })));
      spalte.appendChild(titel);
      spalte.appendChild(el('span', 'einheit-gegen', gegenText(id)));
      const k = kostenZeile(def.kosten);
      const plus = el('span', 'kosten-teil');
      plus.append(symbolBild('einwohner', 16), el('span', 'zahl', String(leuteJe(id))));
      k.el.appendChild(plus);
      spalte.appendChild(k.el);
      const los = knopf('knopf-haupt', text('knopf.ausbilden'), null, () => {
        const r = bildeAus(spiel.z, id);
        if (r.ok) melde(text('meldung.ausbildung-begonnen'), 'gut', { symbol: EINHEIT_SYMBOL[id] });
        else melde(grundText(r), 'info');
      });
      kopf.append(symbolBild(EINHEIT_SYMBOL[id] || 'armee', 32), spalte, los);
      const grund = el('p', 'karte-grund');
      zeile.append(kopf, grund);
      inhalt.appendChild(zeile);
      return { id, zeile, k, los, grund };
    });

    inhalt.appendChild(erklHinterMauer);

    /* Warteschlange */
    const schlangeTitel = el('h3', 'lager-bereich', text('fenster.kaserne-schlange'));
    const schlange = el('div', 'schlange');
    /* Soldaten im Dienst */
    const dienstTitel = el('h3', 'lager-bereich', text('fenster.kaserne-soldaten'));
    const dienst = el('div', 'dienst');
    const keine = el('p', 'fenster-leer', text('fenster.kaserne-keine'));
    inhalt.append(schlangeTitel, schlange, dienstTitel, dienst, keine);

    let schlangeSig = null, schlangeTeile = [];
    let dienstSig = null, dienstTeile = [];

    function aktualisiere(z) {
      const kas = z.gebaeude.find(g => g.typ === 'kaserne');
      const mehrMoeglich = !!kas && (kas.stufe || 1) <= (GEBAEUDE.kaserne.stufen || []).length;
      setzeText(grenze, text('fenster.kaserne-grenze', { ist: unterWaffen(z), grenze: soldatenGrenze(z) }) + ' – ' +
        text('militaer.grenze-satz', { anteil: Math.round(soldatenAnteilJetzt(z) * 100) }) + (mehrMoeglich ? ' ' + text('militaer.grenze-ausbau') : ''));
      const trupp = soldaten(z), vt = verteidigungInfo(z);
      setzeText(zAngriff, String(Math.round(armeeStaerke(z, trupp))));
      setzeText(zVerteidigung, String(Math.round(vt.wert)));
      setzeText(zSoldaten, String(vt.soldaten));
      const vs = Math.round(vt.soldatenWert), vb = Math.round(vt.bauten);
      setzeText(erklVerteidigung, text('fenster.kaserne-verteidigung-erkl', { soldaten: vs, bauten: vb, miliz: Math.max(0, Math.round(vt.wert) - vs - vb) }));
      setzeVerborgen(erklRing, vt.ringGeschlossen || vt.soldaten === 0);

      for (const e of einheiten) {
        const p = kannAusbilden(z, e.id);
        e.k.aktualisiere(z);
        setzeKlasse(e.los, 'aus', !p.ok);
        e.los.setAttribute('aria-disabled', !p.ok);
        setzeText(e.grund, p.ok ? '' : grundText(p));
        setzeKlasse(e.zeile, 'gesperrt', ['forum-stufe', 'kein-stall', 'keine-werkstatt', 'stall-im-bau', 'werkstatt-im-bau'].includes(p.grund));
      }

      const liste = ausbildungsListe(z);
      /* Jeder Eintrag gehört einem Rekruten (g.ausbildung[i].einwohner). Die Signatur nennt ihn mit, und
         „Abbrechen“ sucht beim Tippen die Stelle dieses Rekruten neu – rückt die Schlange zwischen zwei
         Auffrischungen auf, trifft der Knopf trotzdem den Richtigen. */
      const roh = rekruten(z);
      const sig = liste.map((a, i) => a.einheit + ':' + (roh[i] ?? '')).join(',');
      if (sig !== schlangeSig) {
        schlangeSig = sig;
        schlange.textContent = '';
        schlangeTeile = liste.map((a, nr) => {
          const zeile = el('div', 'schlange-zeile');
          const b = balken('balken-arbeit');
          const rest = el('span', 'zeile-klein');
          const wer = roh[nr] ?? null;
          const ab = knopf('knopf-klein', text('knopf.abbrechen'), null, () => {
            const jetzt = stelleVon(spiel.z, wer, nr);
            if (jetzt < 0) return;                       // schon fertig oder weg
            const r = brichAusbildungAb(spiel.z, jetzt);
            if (r.ok) melde(text('meldung.ausbildung-abgebrochen'), 'info');
            else melde(grundText(r), 'info');
          });
          const spalte = el('div', 'spalte');
          spalte.append(el('span', 'einheit-name', EINHEITEN[a.einheit]?.name || a.einheit), b.el, rest);
          zeile.append(symbolBild(EINHEIT_SYMBOL[a.einheit] || 'armee', 32), spalte, ab);
          schlange.appendChild(zeile);
          return { b, rest };
        });
      }
      liste.forEach((a, i) => {
        const t = schlangeTeile[i];
        if (!t) return;
        t.b.setze(i === 0 ? 1 - a.rest / Math.max(1, a.dauer) : 0);
        setzeText(t.rest, i === 0 ? dauerText(a.rest) : text('fenster.kaserne-wartet'));
      });
      setzeVerborgen(schlangeTitel, !liste.length);

      const s = soldaten(z), raenge = raengeJeEinheit(z);
      const dsig = EINHEITEN_IDS.filter(id => s[id] > 0).join(',');
      if (dsig !== dienstSig) {
        dienstSig = dsig;
        dienst.textContent = '';
        dienstTeile = EINHEITEN_IDS.filter(id => s[id] > 0).map(id => {
          const zeile = el('div', 'schlange-zeile');
          const n = el('span', 'zahl zahl-gross');
          const weg = knopf('knopf-klein', text('knopf.entlassen'), null, async () => {
            const ja = await rueckfrage({ frage: EINHEITEN[id].name + ': ' + text('knopf.entlassen') + '?', erklaerung: text('meldung.entlassen'), ja: text('knopf.entlassen'), nein: text('knopf.abbrechen') });
            if (!ja) return;
            const r = entlasse(spiel.z, id);
            if (r.ok) melde(text('meldung.entlassen'), 'info');
            else melde(grundText(r), 'info');
          });
          const name = el('span', 'spalte');
          const raengeEl = el('span', 'kaserne-raenge');
          name.append(el('span', 'einheit-name', EINHEITEN[id].name), raengeEl);
          zeile.append(symbolBild(EINHEIT_SYMBOL[id] || 'armee', 32), name, n, weg);
          dienst.appendChild(zeile);
          return { id, n, raengeEl, rsig: null };
        });
      }
      for (const t of dienstTeile) {
        setzeText(t.n, s[t.id]);
        /* „davon 2 Veteranen, 3 erfahren“ mit Zeichen (gezählt in Einwohnern) */
        const r = raenge[t.id] || { erfahren: 0, veteran: 0 }, rsig = r.veteran + ',' + r.erfahren;
        if (rsig === t.rsig) continue;
        t.rsig = rsig;
        t.raengeEl.textContent = '';
        if (r.veteran) t.raengeEl.append(rangZeichen('veteran') || '', ' ' + (r.veteran === 1 ? text('veteranen.davon-veteran-1') : text('veteranen.davon-veteran', { zahl: r.veteran })));
        if (r.erfahren) t.raengeEl.append(r.veteran ? ' · ' : '', rangZeichen('erfahren') || '', ' ' + text(r.veteran ? 'veteranen.davon-erfahren' : 'veteranen.davon-nur-erfahren', { zahl: r.erfahren }));
      }
      setzeVerborgen(keine, dienstTeile.length > 0);
    }
    return { aktualisiere };
  }
};
