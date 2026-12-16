/* Fenster „Kaserne“ (ui.menue === 'kaserne', auch über „Armee“ unten, über Stall und Belagerungswerkstatt):
   Einheiten ausbilden, die Warteschlange mit Abbrechen und die Soldaten im Dienst mit Entlassen. Jeder Soldat fehlt
   als Arbeiter. Alle sieben Einheiten stehen da; was nicht geht, sagt in einem Satz warum („Braucht einen Stall.“).
   „Ausbilden“ öffnet im selben Fenster die Auswahl, wer Soldat wird (KONZEPT 15.2): Leute ohne Arbeit zuerst, wer schon
   gekämpft hat mit Rang und Zahl der Kämpfe; vorgewählt sind die Besten.
   Je Einheit steht, wogegen sie stark und schwach ist (aus EINHEITEN[…].gegen, in Worten). */

import { spiel } from '../kern/aktuell.js';
import { EINHEITEN, EINHEITEN_IDS, leuteJe } from '../daten/einheiten.js';
import { GEBAEUDE } from '../daten/gebaeude.js';
import {
  kannAusbilden, bildeAus, rekrutKandidaten, ausbildungsListe, brichAusbildungAb, soldaten, entlasse, soldatenGrenze, unterWaffen, soldatenAnteilJetzt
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
import { raengeJeEinheit, anzeigeName } from '../dorf/veteranen.js';            // Veteranen (KONZEPT 14.5)
import { einwohnerNachId, gebaeudeNachId } from '../kern/zustand.js';
import { figurBild, nameMitRang, staerkeName, betriebName } from './fenster-leute.js';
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

const ARBEITER_ZEIGEN = 6;             // so viele mit Arbeit stehen gleich da, der Rest hinter „Alle zeigen“

/** Wen die Auswahl vorschlägt: die Besten ohne Arbeit, reicht das nicht, die Besten mit Arbeit. */
export function vorwahl(kandidaten, leute) { return kandidaten.slice(0, leute).map(k => k.id); }

/** Kann die Vorwahl ganz aus Leuten ohne Arbeit bestehen? */
export function naechsterOhneArbeit(kandidaten, leute) { return kandidaten.slice(0, leute).filter(k => k.frei).length === leute; }

/** Antippen in der Auswahl: nimmt heraus oder dazu; ist schon genug gewählt, geht der zuerst Gewählte wieder heraus. */
export function waehleUm(gewaehlt, id, leute) {
  if (gewaehlt.includes(id)) return gewaehlt.filter(x => x !== id);
  return [...gewaehlt, id].slice(-leute);
}

/* Die Auswahl: wer wird ausgebildet? Steht im selben Fenster anstelle der Einheiten. */
function baueAuswahl(wurzel, zurueck) {
  let einheit = null, leute = 1, gewaehlt = [], alle = false, sig = '';
  const kopf = el('div', 'rekrut-kopf'), titel = el('span', 'rekrut-titel'), liste = el('div', 'rekrut-liste'), zeilen = new Map();
  const los = knopf('knopf-haupt rekrut-los', text('knopf.ausbilden'), null, () => {
    const z = spiel.z, r = bildeAus(z, einheit, gewaehlt);
    if (!r.ok) { melde(grundText(r), 'info'); return; }
    melde(text('rekruten.begonnen', { namen: gewaehlt.map(id => anzeigeName(einwohnerNachId(z, id))).join(', ') }), 'gut', { symbol: EINHEIT_SYMBOL[einheit] });
    /* gleich der Nächste, solange noch einer ohne Arbeit da ist – sonst zurück zu den Einheiten. Wer einen Betrieb
       leeren will, wählt das bewusst: nie mit einem zweiten Tipp auf „Ausbilden“ nebenbei. */
    const kandidaten = rekrutKandidaten(z);
    if (kannAusbilden(z, einheit).ok && naechsterOhneArbeit(kandidaten, leute)) { gewaehlt = vorwahl(kandidaten, leute); sig = ''; aktualisiere(z); } else zurueck();
  });
  kopf.append(knopf('rekrut-zurueck', text('rekruten.zurueck'), null, zurueck), titel, los);
  wurzel.append(kopf, liste);

  function zeile(z, k) {
    const e = einwohnerNachId(z, k.id), b = el('button', 'knopf leute-zeile rekrut-zeile'), mitte = el('span', 'spalte leute-mitte');
    b.type = 'button';
    b.addEventListener('click', ev => { ev.stopPropagation(); gewaehlt = waehleUm(gewaehlt, k.id, leute); zeigeWahl(); });
    mitte.append(nameMitRang({ name: anzeigeName(e), rang: k.rang }),
      el('span', 'zeile-klein', k.kaempfe ? text(k.kaempfe === 1 ? 'rekruten.kaempfe-1' : 'rekruten.kaempfe', { zahl: k.kaempfe }) : text('rekruten.neu')));
    const rechts = el('span', 'spalte leute-rechts'), ort = k.arbeit != null ? betriebName(z, gebaeudeNachId(z, k.arbeit)) : '';
    if (ort) rechts.appendChild(el('span', 'leute-ort', ort));
    if (k.staerke) rechts.appendChild(el('span', 'zeile-klein', staerkeName(k.staerke)));
    b.append(el('span', 'rekrut-haken'), figurBild(e.aussehen, null), mitte, rechts);
    zeilen.set(k.id, b);
    return b;
  }

  function zeigeWahl() {
    for (const [id, b] of zeilen) { const an = gewaehlt.includes(id); setzeKlasse(b, 'gewaehlt', an); b.setAttribute('aria-pressed', String(an)); }
    setzeText(titel, text('rekruten.titel', { einheit: EINHEITEN[einheit].name }) + (leute > 1 ? ' ' + text('rekruten.anzahl', { zahl: gewaehlt.length, soll: leute }) : ''));
    const ok = kannAusbilden(spiel.z, einheit, gewaehlt).ok;
    setzeKlasse(los, 'aus', !ok);
    los.setAttribute('aria-disabled', String(!ok));
  }

  function aktualisiere(z) {
    const k = rekrutKandidaten(z), neu = JSON.stringify([k, alle]);
    gewaehlt = gewaehlt.filter(id => k.some(x => x.id === id));            // inzwischen weggezogen oder schon Rekrut
    if (neu !== sig) {
      sig = neu;
      liste.textContent = '';
      zeilen.clear();
      const frei = k.filter(x => x.frei), arbeit = k.filter(x => !x.frei);
      liste.appendChild(el('h3', 'lager-bereich', text('rekruten.frei')));
      if (!frei.length) liste.appendChild(el('p', 'fenster-hinweis', text('rekruten.frei-keine')));
      for (const x of frei) liste.appendChild(zeile(z, x));
      if (arbeit.length) {
        liste.appendChild(el('h3', 'lager-bereich', text('rekruten.arbeit')));
        for (const x of alle ? arbeit : arbeit.slice(0, ARBEITER_ZEIGEN)) liste.appendChild(zeile(z, x));
        if (!alle && arbeit.length > ARBEITER_ZEIGEN) liste.appendChild(knopf('rekrut-mehr', text('rekruten.mehr', { zahl: arbeit.length }), null, () => { alle = true; aktualisiere(spiel.z); }));
      }
    }
    zeigeWahl();
  }

  return {
    oeffne(id) { einheit = id; leute = leuteJe(id); alle = false; sig = ''; gewaehlt = vorwahl(rekrutKandidaten(spiel.z), leute); aktualisiere(spiel.z); },
    aktualisiere
  };
}

export const KASERNE_FENSTER = {
  titel: () => text('fenster.kaserne'),
  symbol: 'armee',
  gross: true,
  baue(fenster) {
    const inhalt = el('div', 'kaserne-teil'), wahlEl = el('div', 'kaserne-teil');
    fenster.append(inhalt, wahlEl);
    wahlEl.hidden = true;
    let haupt = 0;                                  // Rollstand der Einheiten, damit man nach der Auswahl an derselben Stelle weitermacht
    const wahl = baueAuswahl(wahlEl, () => { wahlEl.hidden = true; inhalt.hidden = false; fenster.scrollTop = haupt; aktualisiere(spiel.z); });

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
        const p = kannAusbilden(spiel.z, id);
        if (!p.ok) { melde(grundText(p), 'info'); return; }
        haupt = fenster.scrollTop;
        inhalt.hidden = true; wahlEl.hidden = false; fenster.scrollTop = 0;
        wahl.oeffne(id);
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
      if (!wahlEl.hidden) { wahl.aktualisiere(z); return; }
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
