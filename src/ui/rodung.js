/* Land roden: Bedienung (KONZEPT 14.3). Logik: dorf/rodung.js, Bild: grafik/rodung.js, Stile: ui/rodung.css.

   So geht es:
   1. Im Baumenü, Reiter „Zentrum“, steht die Karte „Land roden“ (rodungsKarte, von baumenue.js eingehängt) mit dem
      Preis der nächsten Rodung. Antippen → starteRodungsAuswahl(): Geht es gerade gar nicht (zu früh, es wird schon
      gerodet, rundum kein Platz), kommt eine Meldung mit dem Grund. Sonst Modus ui.modus = 'roden'.
   2. Im Modus 'roden' zeigt die Karte an jeder Seite den nächsten Streifen (grafik/rodung.js) und darüber ein Schild
      mit Seite, Fläche und Preis (fehlt etwas, ist die Zahl rot). Seiten ohne Platz bekommen ein graues Schild
      „Kein Platz mehr“. Antippen eines Schilds oder des Streifens auf der Karte wählt die Seite (ui.rodenSeite).
   3. Unten steht eine Leiste mit dem gewählten Streifen, Abbrechen und „Roden“. „Roden“ beginnt die Arbeit
      (dorf/rodung.js: rode) oder sagt, was fehlt.
   eingabe.js fragt bei jedem Tippen auf die Welt zuerst rodungTippe(sx, sy). */

import { spiel } from '../kern/aktuell.js';
import { bus } from '../kern/bus.js';
import { KACHEL } from '../kern/konstanten.js';
import { RODUNG } from '../daten/rodung.js';
import { SEITEN, kannRoden, rode, streifen, rodungsKosten, laufendeRodung, rodungInfo } from '../dorf/rodung.js';
import { baufeld } from '../kern/raster.js';
import { zeitInfo, TAKTE_PRO_TAG } from '../kern/zeit.js';
import { naturSprite } from '../grafik/welt/natur-sprites.js';
import { text } from '../texte.js';
import { el, setzeText, setzeKlasse, kostenZeile, symbolBild, setzeSymbol } from './dom.js';
import { warenText, dauerText, uhrText } from './format.js';
import { ui, setzeUi, beendeModus } from './uizustand.js';
import { kamera, kachelBei, weltZuSchirm, zeige, setzeZoom, zoomMin, begrenze, setzeRandExtra } from './kamera.js';
import { melde } from './meldungen.js';
import { bauGeste } from './baumodus.js';

let wurzel = null, leiste = null, schilder = {}, teile = null, laeuftSchleife = false;

const im = seite => text('rodung.im.' + seite);
const gross = s => s.charAt(0).toUpperCase() + s.slice(1);

/** Absage in Worten (für Meldungen). */
export function rodungGrundText(z, p, seite) {
  if (!p || p.ok) return '';
  if (p.grund === 'forum-stufe') return text('grund.forum-stufe', { abForum: p.abForum });
  if (p.grund === 'laeuft') return text('grund.rodung-laeuft', { dauer: dauerText(p.rest) });
  if (p.grund === 'kein-platz') return (p.seite || seite) === 'sueden' ? text('grund.rodung-ufer') : text('grund.rodung-kein-platz', { Im: gross(im(p.seite || seite)) });
  if (p.grund === 'zu-teuer') return text('grund.rodung-zu-teuer', { fehlt: warenText(p.fehlt) });
  return text('grund.nicht-moeglich');
}

/* Ließe sich überhaupt irgendwo roden (ohne auf Kosten zu schauen)? → null oder die Absage */
function vorabAbsage(z) {
  if (z.forum.stufe < RODUNG.abForum) return { ok: false, grund: 'forum-stufe', abForum: RODUNG.abForum };
  const l = laufendeRodung(z);
  if (l) return { ok: false, grund: 'laeuft', rest: l.restTakte };
  if (!rodungInfo(z).moeglich.length) return { ok: false, grund: 'nirgends' };
  return null;
}

/** Aus dem Baumenü: Auswahl der Seite beginnen (oder sagen, warum es nicht geht). → true, wenn der Modus läuft */
export function starteRodungsAuswahl() {
  const z = spiel.z;
  const nein = vorabAbsage(z);
  if (nein) {
    melde(nein.grund === 'nirgends' ? text('grund.rodung-nirgends') : rodungGrundText(z, nein), 'info', nein.grund === 'forum-stufe' ? { symbol: 'schloss' } : {});
    return false;
  }
  setzeUi({ menue: null, auswahl: null, info: false, modus: 'roden', rodenSeite: null });
  /* ganzes Feld ins Bild: kleinste Stufe, Mitte des Felds */
  const f = baufeld(z);
  setzeZoom(zoomMin());
  zeige((f.x0 + f.x1 + 1) * KACHEL / 2, (f.y0 + f.y1 + 1) * KACHEL / 2);
  begrenze(z);
  return true;
}

/** Tippen auf die Welt (von eingabe.js). → true, wenn es dem Modus 'roden' gehört. */
export function rodungTippe(sx, sy) {
  if (ui.modus !== 'roden' || !spiel.z) return false;
  const k = kachelBei(sx, sy);
  for (const seite of SEITEN) {
    const st = streifen(spiel.z, seite);
    if (st && k.x >= st.x0 && k.x <= st.x1 && k.y >= st.y0 && k.y <= st.y1) { waehleSeite(seite); return true; }
  }
  return true;                          // daneben getippt: nichts passiert, die Auswahl bleibt
}

function waehleSeite(seite) {
  const z = spiel.z, p = kannRoden(z, seite);
  if (!p.ok && p.grund === 'kein-platz') { melde(rodungGrundText(z, p, seite), 'info'); return; }
  setzeUi({ rodenSeite: seite });
  /* den gewählten Streifen in die Bildmitte holen – sonst liegt er im Norden und Süden unter den Leisten */
  const st = streifen(z, seite);
  if (st) { zeige((st.x0 + st.x1 + 1) * KACHEL / 2, (st.y0 + st.y1 + 1) * KACHEL / 2); begrenze(z); }
}

function bestaetige() {
  const z = spiel.z, seite = ui.rodenSeite;
  if (!seite) { melde(text('rodung.tippe'), 'info'); return; }
  const p = rode(z, seite);
  if (!p.ok) { melde(rodungGrundText(z, p, seite), 'info'); return; }
  beendeModus({ rodenSeite: null });
  melde(text('rodung.begonnen', { im: im(seite) }), 'gut', { symbol: 'holz' });
  const st = p.streifen;
  zeige((st.x0 + st.x1 + 1) * KACHEL / 2, (st.y0 + st.y1 + 1) * KACHEL / 2);
  begrenze(z);
}

function abbrechen() { beendeModus({ rodenSeite: null }); }

/* ------------------------------------------------------------------ Karte im Baumenü */

/* Bild der Karte: Stumpf, liegender Stamm und ein Baum, der noch steht (aus den Bildern der Natur am Feldrand) */
function kartenBild() {
  const c = document.createElement('canvas');
  c.width = 112; c.height = 56;
  c.className = 'geb-bild rodung-bild';
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const jz = spiel.z ? zeitInfo(spiel.z).jahreszeit : 0;
  const male = (typ, v, x, y) => { const sp = naturSprite(typ, v, jz); g.drawImage(sp.leinwand, x - sp.ox, y - sp.oy); };
  male('eiche', 1, 82, 54);
  male('stumpf', 0, 22, 50);
  male('stamm', 0, 46, 53);
  return c;
}

/** Die Karte „Land roden“ für das Baumenü (Reiter Zentrum). → { karte, aktualisiere(z) } */
export function rodungsKarte() {
  const karte = el('button', 'knopf bau-karte rodung-karte');
  karte.type = 'button';
  karte.dataset.typ = 'rodung';
  karte.title = text('rodung.karte-titel');
  const bildFeld = el('span', 'bau-bild');
  bildFeld.appendChild(kartenBild());
  const name = el('span', 'bau-name', text('rodung.name'));
  const kostenPlatz = el('span', 'rodung-kosten');
  const zeit = el('span', 'bau-zeit');
  zeit.append(symbolBild('zeit', 16), el('span', '', uhrText(Math.round(RODUNG.dauerTage * TAKTE_PRO_TAG))));
  const schild = el('span', 'bau-schild');
  const schloss = symbolBild('schloss', 16);
  schloss.classList.add('bau-schloss');
  karte.append(bildFeld, name, kostenPlatz, zeit, schild, schloss);
  karte.addEventListener('click', () => starteRodungsAuswahl());
  let nummer = 0, k = null;
  function aktualisiere(z) {
    const info = rodungInfo(z), n = info.zahl + 1;
    if (n !== nummer) {
      nummer = n;
      k = kostenZeile(rodungsKosten(n));
      kostenPlatz.textContent = '';
      kostenPlatz.appendChild(k.el);
    }
    k.aktualisiere(z);
    const gesperrt = z.forum.stufe < RODUNG.abForum, voll = !info.moeglich.length;
    setzeKlasse(karte, 'gesperrt', gesperrt);
    setzeKlasse(karte, 'vorhanden', !gesperrt && (!!info.laeuft || voll));
    setzeKlasse(karte, 'fehlt', !gesperrt && !info.laeuft && !voll && !!karte.querySelector('.kosten-teil.fehlt'));
    schloss.hidden = !gesperrt;
    setzeText(schild, gesperrt ? text('bau.ab-forum', { stufe: RODUNG.abForum }) : info.laeuft ? text('rodung.schild-laeuft') : voll ? text('rodung.schild-voll') : '');
  }
  if (spiel.z) aktualisiere(spiel.z);
  return { karte, aktualisiere };
}

/* ------------------------------------------------------------------ Schilder und Leiste im Modus 'roden' */

function baueSchild(seite) {
  const s = el('button', 'rodung-schild');
  s.type = 'button';
  s.dataset.seite = seite;
  const kopf = el('span', 'rodung-schild-kopf', text('rodung.seite.' + seite));
  const flaeche = el('span', 'rodung-schild-flaeche');
  const kosten = el('span', 'rodung-schild-kosten');
  s.append(kopf, flaeche, kosten);
  s.addEventListener('pointerdown', e => e.stopPropagation());
  s.addEventListener('click', () => waehleSeite(seite));
  return { s, flaeche, kosten, nummer: 0, k: null };
}

function baueLeiste() {
  leiste = el('div', 'rodung-leiste');
  leiste.setAttribute('role', 'toolbar');
  const kopf = el('div', 'rodung-leiste-kopf');
  const titel = el('div', 'rodung-leiste-titel');
  const name = el('span', 'rodung-leiste-name', text('rodung.name'));
  const lage = el('span', 'rodung-leiste-lage', text('rodung.tippe'));
  titel.append(name, lage);
  const kosten = el('span', 'rodung-leiste-kosten');
  const nein = el('button', 'bl-knopf bl-nein rodung-nein');
  nein.type = 'button';
  const neinBild = el('img'); setzeSymbol(neinBild, 'abbruch'); neinBild.alt = '';
  nein.append(neinBild, el('span', '', text('rodung.abbrechen')));
  const ja = el('button', 'bl-knopf bl-ja rodung-ja');
  ja.type = 'button';
  const jaBild = el('img'); setzeSymbol(jaBild, 'ok'); jaBild.alt = '';
  ja.append(jaBild, el('span', '', text('rodung.los')));
  nein.addEventListener('click', abbrechen);
  ja.addEventListener('click', bestaetige);
  kopf.append(titel, kosten, nein, ja);
  leiste.appendChild(kopf);
  leiste.addEventListener('pointerdown', e => e.stopPropagation());
  teile = { lage, kosten, ja, seite: undefined, nummer: 0, k: null };
  wurzel.appendChild(leiste);
}

/* Leiste und Schilder an den Stand anpassen (nach jeder Änderung von ui und laufend fürs Lager) */
function aktualisiere() {
  const z = spiel.z, an = ui.modus === 'roden' && !!z;
  setzeKlasse(leiste, 'an', an);
  for (const seite of SEITEN) setzeKlasse(schilder[seite].s, 'an', an);
  if (!an) return;
  const seite = ui.rodenSeite;
  for (const s of SEITEN) {
    const sch = schilder[s], p = kannRoden(z, s), st = p.streifen;
    const voll = !p.ok && p.grund === 'kein-platz';
    setzeKlasse(sch.s, 'voll', voll);
    setzeKlasse(sch.s, 'gewaehlt', s === seite);
    sch.s.setAttribute('aria-pressed', String(s === seite));
    setzeText(sch.flaeche, voll ? text('rodung.voll') : st ? text('rodung.flaeche', { breite: st.breite, laenge: st.laenge }) : '');
    if (!voll && p.nummer && p.nummer !== sch.nummer) {
      sch.nummer = p.nummer; sch.k = kostenZeile(p.kosten);
      sch.kosten.textContent = ''; sch.kosten.appendChild(sch.k.el);
    }
    if (voll) { sch.kosten.textContent = ''; sch.nummer = 0; sch.k = null; }
    sch.k?.aktualisiere(z);
  }
  const p = seite ? kannRoden(z, seite) : null;
  if (seite !== teile.seite || (p && p.nummer !== teile.nummer)) {
    teile.seite = seite; teile.nummer = p?.nummer || 0;
    teile.kosten.textContent = '';
    teile.k = p && p.kosten ? kostenZeile(p.kosten) : null;
    if (teile.k) teile.kosten.appendChild(teile.k.el);
  }
  teile.k?.aktualisiere(z);
  /* gewählt: was es bringt – oder, wenn es nicht geht, warum (in einem Satz) */
  setzeText(teile.lage, !p ? text('rodung.tippe')
    : p.ok ? text('rodung.seite.' + seite) + ': ' + text('rodung.gewaehlt', { holz: p.holz })
    : rodungGrundText(z, p, seite));
  setzeKlasse(teile.ja, 'aus', !p || !p.ok);
  teile.ja.setAttribute('aria-disabled', String(!p || !p.ok));
}

/* Schilder an ihre Streifen hängen, im freien Bild gehalten (zwischen oberer Leiste und unterer Leiste) */
function stelleSchilder() {
  const z = spiel.z;
  if (ui.modus !== 'roden' || !z) { laeuftSchleife = false; return; }
  const breite = kamera.breite / (kamera.dpr || 1), hoehe = kamera.hoehe / (kamera.dpr || 1);
  const oben = Math.max(4, bauGeste.hudUnten() + 4), unten = Math.min(hoehe, leiste.getBoundingClientRect().top) - 4;
  const f = baufeld(z);
  for (const seite of SEITEN) {
    const sch = schilder[seite], st = streifen(z, seite);
    /* Mitte der Seite: am Streifen, ohne Platz an der Feldkante */
    const r = st || { x0: seite === 'osten' ? f.x1 : f.x0, x1: seite === 'westen' ? f.x0 : f.x1, y0: seite === 'sueden' ? f.y1 : f.y0, y1: seite === 'norden' ? f.y0 : f.y1 };
    const p = weltZuSchirm((r.x0 + r.x1 + 1) * KACHEL / 2, (r.y0 + r.y1 + 1) * KACHEL / 2);
    const b = sch.s.offsetWidth, h = sch.s.offsetHeight;
    const x = Math.max(4, Math.min(breite - b - 4, p.x - b / 2));
    const y = Math.max(oben, Math.min(unten - h, p.y - h / 2));
    sch.s.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  requestAnimationFrame(stelleSchilder);
}

function modusGeaendert() {
  setzeRandExtra(ui.modus === 'roden' ? 7 : 0);
  aktualisiere();
  if (ui.modus === 'roden' && !laeuftSchleife) { laeuftSchleife = true; requestAnimationFrame(stelleSchilder); }
}

/** Baut Schilder und Leiste in #ui und hört auf Änderungen (main.js). */
export function starteRodung(uiEl) {
  wurzel = uiEl;
  ladeStile();
  for (const seite of SEITEN) { schilder[seite] = baueSchild(seite); wurzel.appendChild(schilder[seite].s); }
  baueLeiste();
  bus.an('ui-geaendert', modusGeaendert);
  bus.an('gerodet', ({ seite }) => {
    melde(text('rodung.fertig', { im: im(seite) }), 'gut', { symbol: 'bauen' });
    if (ui.modus === 'roden') aktualisiere();
  });
  setInterval(() => { if (ui.modus === 'roden') aktualisiere(); }, 300);
  addEventListener('keydown', e => {
    if (ui.modus !== 'roden' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); abbrechen(); }
    else if (e.key === 'Enter') { e.preventDefault(); bestaetige(); }
  });
  modusGeaendert();
}

/* Die eigenen Stile hängen sich selbst ein, falls index.html sie (noch) nicht lädt. */
function ladeStile() {
  if (typeof document === 'undefined' || document.querySelector('link[href$="ui/rodung.css"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./rodung.css', import.meta.url).href;
  document.head.appendChild(l);
}
