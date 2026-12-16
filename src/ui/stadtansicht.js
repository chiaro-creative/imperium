/* „Stadt ansehen“ (KONZEPT 15.3): Nach dem Späher sieht man die fremde Stadt vor dem Losschicken so groß, wie sie im
   Kampf dasteht – dieselbe Stadt, dieselben Mauern, Türme, Gräben und Wachen. Reines Ansehen, hier wird nichts befohlen.

   Das Bild lässt sich ziehen. Vier Knöpfe fahren zu den Seiten und nennen ihre Stärke, einer zeigt alles auf einmal.
   oeffneStadtansicht(volk) aus dem Planer; braucht die Auskunft des Spähers (welt.js stadtInfo), sonst geschieht nichts. */

import { spiel } from '../kern/aktuell.js';
import { volkDef } from '../daten/voelker.js';
import { festerZufall } from '../kern/zufall.js';
import { stadtInfo } from '../welt/welt.js';
import { neuerSturm } from '../welt/stadtgefecht.js';
import { SEITEN } from '../welt/kampf.js';
import { neueSzene, szeneSchritt, zeichneSzene, szeneZiehe, szeneFahre, szeneWeite, szeneZoom } from '../grafik/kampfszene.js';
import { textWelt } from '../welt/texte-welt.js';
import { el, knopf, setzeKlasse } from './dom.js';

const T = textWelt;
let A = null;                // { S, schirm, leinwand, letzte, zeit, zug, knoepfe }

export function stadtansichtOffen() { return !!A; }

/** Die Szene einer fremden Stadt ohne Kampf: Jede Wache steht auf ihrem Platz. */
export function ruhigeStadt(z, volk) {
  const info = stadtInfo(z, volk), def = volkDef(volk);
  if (!info || !info.erkundet) return null;
  const G = neuerSturm({ rnd: festerZufall(1), stadt: info.stadt, gruppen: {}, gegner: info.gegner, merkmale: def.merkmale });
  const S = neueSzene(z, G, { volk });
  szeneWeite(S, 'ganz');
  return S;
}

export function oeffneStadtansicht(volk, eltern) {
  const z = spiel.z;
  if (A || !z) return;
  const S = ruhigeStadt(z, volk);
  if (!S) return;
  const schirm = el('div', 'stadtansicht'), leinwand = document.createElement('canvas');
  leinwand.className = 'stadtansicht-bild';
  const kopf = el('div', 'stadtansicht-kopf');
  const zu = knopf('knopf-zu stadtansicht-zu', '', 'abbruch', schliesseStadtansicht);
  zu.setAttribute('aria-label', T('knopf.schliessen'));
  kopf.append(el('h2', 'planer-titel', T('planer.stadt.titel', { volk: volkDef(volk).name })), el('span', 'stadtansicht-hilfe', T('planer.stadt.hilfe')), zu);
  const unten = el('div', 'stadtansicht-unten'), knoepfe = {};
  for (const s of SEITEN) {
    const f = S.F.bauten, stadt = stadtInfo(z, volk).stadt, seite = stadt.seiten[s], wort = seite < 1 ? (stadt.lage === 'bewacht' ? 'bewacht' : 'schwach') : seite > 1 ? 'stark' : 'normal';
    const b = knopf('stadtansicht-knopf ' + wort, T('planer.stadt.seite', { seite: T('seite.' + s), wort: T('planer.seite.' + wort) }), null, () => {
      const t = f.find(x => x.seite === s && x.art === 'tor') || f.find(x => x.seite === s && x.art === 'mauer');
      szeneWeite(S, 'nah'); szeneFahre(S, t.x + 0.5 + (s === 'w' ? 3 : s === 'o' ? -3 : 0), t.y + 0.5 + (s === 'n' ? 2 : s === 's' ? -2 : 0)); A.hier = s;
    });
    knoepfe[s] = b; unten.append(b);
  }
  knoepfe.ganz = knopf('stadtansicht-knopf', T('kampfbild.ganz'), null, () => { szeneWeite(S, 'ganz'); szeneFahre(S, S.F.sitz.x + 2, S.F.sitz.y + 1); A.hier = 'ganz'; });
  unten.append(knoepfe.ganz);
  schirm.append(leinwand, kopf, unten);
  for (const art of ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart']) schirm.addEventListener(art, e => e.stopPropagation());
  eltern.appendChild(schirm);
  A = { S, schirm, leinwand, letzte: 0, zeit: 0, zug: null, knoepfe, hier: 'ganz' };
  leinwand.addEventListener('pointerdown', e => { A.zug = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { leinwand.setPointerCapture(e.pointerId); } catch { /* alte Browser */ } });
  leinwand.addEventListener('pointermove', e => {
    if (!A || !A.zug || e.pointerId !== A.zug.id) return;
    const f = Math.min(3, window.devicePixelRatio || 1) / szeneZoom(S, leinwand.width, leinwand.height);
    szeneZiehe(S, -(e.clientX - A.zug.x) * f, -(e.clientY - A.zug.y) * f);
    A.zug.x = e.clientX; A.zug.y = e.clientY;
  });
  for (const art of ['pointerup', 'pointercancel', 'lostpointercapture']) leinwand.addEventListener(art, () => { if (A) A.zug = null; });
  requestAnimationFrame(bild);
}

export function schliesseStadtansicht() {
  if (!A) return;
  A.schirm.remove();
  A = null;
}

function bild(jetzt) {
  if (!A) return;
  const dt = A.letzte ? Math.min(0.1, (jetzt - A.letzte) / 1000) : 0;
  A.letzte = jetzt; A.zeit += dt;
  const dpr = Math.min(3, window.devicePixelRatio || 1), r = A.schirm.getBoundingClientRect();
  const B = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr)), l = A.leinwand;
  if (l.width !== B || l.height !== H) { l.width = B; l.height = H; }
  szeneSchritt(A.S, dt);
  try { zeichneSzene(l.getContext('2d'), A.S, B, H, A.zeit); } catch (fehler) { console.error(fehler); }
  for (const k in A.knoepfe) setzeKlasse(A.knoepfe[k], 'hier', A.hier === k);
  requestAnimationFrame(bild);
}
