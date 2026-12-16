/* Zufriedenheit: ein Balken 0–100 aus drei Bedürfnissen zu je einem Drittel. Vertrag: ARCHITEKTUR.md 5.5, KONZEPT.md 4.3.

   Essen       Jeder Einwohner isst (daten/volk.js: proTag Mahlzeiten je Spieltag, im Winter mehr). Brot zählt voll,
               ohne Brot wird Weizen gegessen (halb erfüllt), ohne beides gibt es nichts. Wein und Öl sind Zugaben.
   Sicherheit  Punkte aller fertigen Verteidigungsbauten (def.sicherheit) und der Soldaten, gemessen an der Zahl der
               Einwohner. Ein kleines Dorf ist von selbst sicher (Grundpunkte) – erst mit der Größe braucht es Mauern.
   Vergnügen   Jedes Haus zählt die verschiedenen Vergnügungsbauten zusammen, in deren Umkreis es liegt
               (def.vergnuegen: wert und radius, jede Art nur einmal, höchstens 100). Dazu kommt Deko.

   Noch nicht frei (KONZEPT 15.1)  Was es auf dieser Forum-Stufe noch nicht geben kann, vermisst niemand: Vor der Kaserne
               fühlt sich jeder sicher, vor der Taverne zählt jedes Haus VOLK.vergnuegen.vorTaverne dazu, ebenso Wein und Öl.

   Hunger      Fällt das Bedürfnis Essen unter VOLK.essen.hungerAb, ist der Gesamtwert auf hungerDeckel begrenzt
               (sonst trügen Sicherheit und Vergnügen ein hungerndes Dorf immer über die Wegzug-Grenze).
   Grund „taverne-ohne-wirt“: Ein fertiger Vergnügungsbau mit Arbeitsplatz hat niemanden und zählt deshalb nicht.

   Dorf-Ausbau (KONZEPT 13.2, 15.12.2026):
   Fisch       ohne Brot wird zuerst Fisch gegessen (zählt wie Getreide, halb erfüllt; Grund „nur-fisch“).
   Luxus       Käse, Garum, Duftöl: Jede Ware, von der VOLK.luxus.genug im Lager liegt, hebt den Gesamtwert um
               VOLK.luxus.punkte (zusammen höchstens VOLK.luxus.hoechstens) und wird dabei gegessen. Gründe „luxus“
               (je Ware, mit werte { name, punkte }) und ab Forum 4 „luxus-fehlt“. zufriedenheitInfo(z).luxus.
   Verbrauch   Vergnügungsbauten mit def.verbraucht (Badehaus Holz, Theater Stoff) nehmen ihre Ware je Tag aus dem
               Lager; liegt keine da, wirken sie nicht (Grund „ohne-ware“ mit werte { name, ware }).

   Gerechnet wird einmal je Sekunde. Die drei Werte und der Gesamtwert nähern sich ihrem Sollwert langsam (kein Springen).
   Eigene Felder in z.zufriedenheit: hunger, durstWein, durstOel (angesammelter Bedarf), kost (letzte Mahlzeit:
   1 Brot, 0.5 Getreide oder Fisch, 0 nichts), kostFisch (die letzte halbe Mahlzeit war Fisch), luxusBedarf { ware: n },
   verbrauchBedarf { gebaeudeId: n } (angesammelter Bedarf an Luxus und an der Ware der Vergnügungsbauten), lage (−1 unzufrieden, 0, 1 zufrieden – nur für die Meldungen),
   gemeldet (Takt, ab dem dieselbe Meldung zum Essen wieder kommen darf), meldStufe (wie ernst die letzte war).

   Meldungen (Texte in texte.js unter meldung.<code>): brot-knapp, brot-aus, essen-aus, volk-zufrieden, volk-unzufrieden. */

import { WINTER } from '../kern/konstanten.js';
import { TAKTE_PRO_TAG, zeitInfo } from '../kern/zeit.js';
import { GEBAEUDE, stufenWert } from '../daten/gebaeude.js';
import { EINHEITEN } from '../daten/einheiten.js';
import { VOLK } from '../daten/volk.js';
import { WAREN } from '../daten/waren.js';
import { gebaeudeMitte } from '../kern/raster.js';
import { bus } from '../kern/bus.js';
import { menge, nimm } from './lager.js';
import { staerkeVon } from './zuweisung.js';
import { istAbwesend, abreiseZufriedenheit } from '../kern/abwesenheit.js';   // Während du weg warst (KONZEPT 14.7)
import { festBonus } from './erntefest.js';              // Erntefest (KONZEPT 14.8): +15 für drei Tage

const runde = w => Math.round(w * 100) / 100;
const inBetrieb = g => g.status === 'aktiv' || g.status === 'ausbau';

function einwohnerZahl(z) {
  let n = 0;
  for (const e of z.einwohner) if (!e.fort) n++;
  return n;
}

/* Welche Kost gäbe es jetzt? (für den allerersten Takt und für Spielstände ohne das Feld) */
function kostJetzt(z) {
  return menge(z, 'brot') >= 1 ? 1 : menge(z, 'fisch') >= (VOLK.essen.fischJeMahlzeit || 1) || menge(z, 'weizen') >= VOLK.essen.weizenJeMahlzeit ? 0.5 : 0;
}

/* Luxus (KONZEPT 13.2): Welche Luxuswaren wirken gerade? → { punkte, waren: [{ ware, da, punkte }] } */
function luxusLage(z) {
  const L = VOLK.luxus;
  if (!L) return { punkte: 0, waren: [] };
  let punkte = 0;
  const waren = L.waren.map(ware => {
    const da = menge(z, ware) >= L.genug;
    const p = da ? Math.max(0, Math.min(L.punkte, L.hoechstens - punkte)) : 0;
    punkte += p;
    return { ware, da, punkte: p };
  });
  return { punkte, waren };
}

/* Vergnügungsbau mit Verbrauch (def.verbraucht): wirkt nur, solange seine Ware im Lager liegt. */
function hatVerbrauchsware(z, def) { return !def.verbraucht || menge(z, def.verbraucht.ware) >= 1; }

/* Legt die eigenen Felder an, falls sie fehlen (neues Spiel, alter Spielstand). Die drei Bedürfnisse beginnen
   dabei gleich dort, wo sie nach der Lage des Dorfes hingehören – sonst sackte der Balken in der ersten Minute
   erst einmal ab. Der Gesamtwert bleibt, wie er ist, und nähert sich von dort langsam an. */
function stand(z) {
  const s = z.zufriedenheit;
  if (s.hunger === undefined) {
    s.hunger = 0; s.durstWein = 0; s.durstOel = 0;
    s.kost = kostJetzt(z);
    s.lage = 0;
    const { soll } = lage(z);
    s.essen = runde(soll.essen); s.sicherheit = runde(soll.sicherheit); s.vergnuegen = runde(soll.vergnuegen);
  }
  if (!(s.gemeldet >= 0)) { s.gemeldet = 0; s.meldStufe = 0; }
  return s;
}

/* ------------------------------------------------------------------ Essen */

function essensBedarfJeTag(z, n) {
  const E = VOLK.essen;
  return n * E.proTag * (zeitInfo(z).jahreszeit === WINTER ? E.winterFaktor : 1);
}

/* Verbraucht Essen für die Zeit seit der letzten Rechnung. */
function iss(z, s, n) {
  const E = VOLK.essen, anteil = VOLK.zufriedenheit.rechneAlle / TAKTE_PRO_TAG;
  s.hunger += essensBedarfJeTag(z, n) * anteil;
  while (s.hunger >= 1) {
    s.hunger -= 1;
    s.kostFisch = false;
    if (nimm(z, { brot: 1 })) s.kost = 1;
    else if (nimm(z, { fisch: E.fischJeMahlzeit || 1 })) { s.kost = 0.5; s.kostFisch = true; }
    else if (nimm(z, { weizen: E.weizenJeMahlzeit })) s.kost = 0.5;
    else s.kost = 0;
  }
  /* Luxus: wird nur gegessen, solange er wirkt (genug im Lager) */
  const L = VOLK.luxus;
  if (L) {
    const bedarf = s.luxusBedarf || (s.luxusBedarf = {});
    for (const w of luxusLage(z).waren) {
      if (!w.da || !w.punkte) continue;
      bedarf[w.ware] = (bedarf[w.ware] || 0) + n * L.proTag * anteil;
      while (bedarf[w.ware] >= 1 && nimm(z, { [w.ware]: 1 })) bedarf[w.ware] -= 1;
    }
  }
  /* Badehaus und Theater verbrauchen ihre Ware, solange sie offen sind */
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (!def || !def.verbraucht || !inBetrieb(g) || g.an === false) continue;
    if (def.arbeitsplaetze && !(g.arbeiter && g.arbeiter.length > 0)) continue;
    const vb = s.verbrauchBedarf || (s.verbrauchBedarf = {});
    vb[g.id] = (vb[g.id] || 0) + def.verbraucht.proTag * anteil;
    while (vb[g.id] >= 1 && nimm(z, { [def.verbraucht.ware]: 1 })) vb[g.id] -= 1;
    if (vb[g.id] > 2) vb[g.id] = 2;              // ohne Ware sammelt sich keine Schuld an
  }
  if (menge(z, 'wein') > 0) {
    s.durstWein += n * E.weinProTag * anteil;
    while (s.durstWein >= 1 && nimm(z, { wein: 1 })) s.durstWein -= 1;
  }
  if (menge(z, 'oel') > 0) {
    s.durstOel += n * E.oelProTag * anteil;
    while (s.durstOel >= 1 && nimm(z, { oel: 1 })) s.durstOel -= 1;
  }
  /* Meldungen, je ernster desto höher die Stufe: 1 das Brot reicht nicht mehr lange, 2 Brot ist aus (es gibt Getreide),
     3 gar nichts mehr da. Dieselbe Stufe kommt höchstens einmal je meldeAbstand (sonst käme sie jedes Mal, wenn die
     Bäckerei drei Brote nachliefert und sie gleich gegessen sind); wird es ernster, kommt die Meldung sofort. */
  if (n <= 0) return;
  const takt = z.zeit.takt;
  if (takt >= s.gemeldet) s.meldStufe = 0;
  const stufe = s.kost === 0 ? 3 : s.kost < 1 ? 2 : menge(z, 'brot') < essensBedarfJeTag(z, n) * E.knappTage ? 1 : 0;
  if (stufe > s.meldStufe) {
    s.meldStufe = stufe;
    s.gemeldet = takt + VOLK.zufriedenheit.meldeAbstand;
    bus.melde('meldung', { code: ['', 'brot-knapp', 'brot-aus', 'essen-aus'][stufe], werte: { brot: menge(z, 'brot') }, art: 'schlecht' });
  }
}

/* ------------------------------------------------------------------ Sollwerte und Gründe */

/* Gesamtwert aus den drei Bedürfnissen (je ein Drittel). Hunger: Ist das Bedürfnis Essen (der angezeigte, langsam
   folgende Wert essenJetzt) unter VOLK.essen.hungerAb gefallen, ist der Gesamtwert auf hungerDeckel begrenzt. */
function gesamt(essen, sicherheit, vergnuegen, essenJetzt, n, luxus = 0) {
  const E = VOLK.essen, wert = Math.min(100, (essen + sicherheit + vergnuegen) / 3 + luxus);
  return n > 0 && essenJetzt < E.hungerAb ? Math.min(wert, E.hungerDeckel) : wert;
}

/* Rechnet aus dem Zustand, wo die drei Bedürfnisse hinwollen, und sammelt die Gründe. Verändert nichts. */
function lage(z) {
  const s = z.zufriedenheit, n = einwohnerZahl(z);
  const E = VOLK.essen, S = VOLK.sicherheit, V = VOLK.vergnuegen;
  const gruende = [];
  const grund = (code, gut, werte) => gruende.push(werte ? { code, gut, werte } : { code, gut });

  /* Essen */
  const kost = s.kost === undefined ? kostJetzt(z) : s.kost;
  const winter = zeitInfo(z).jahreszeit === WINTER;
  const forumStufe = z.forum ? z.forum.stufe : 1;
  const bedarf = essensBedarfJeTag(z, n);
  const brotTage = bedarf > 0 ? menge(z, 'brot') / bedarf : Infinity;
  let essen = kost >= 1 ? E.brotWert : kost > 0 ? E.getreideWert : 0;
  if (kost >= 1) {
    if (brotTage < E.knappTage) grund('essen-knapp', false); else grund('essen-gut', true);
  } else if (kost > 0) grund(s.kostFisch ? 'nur-fisch' : 'nur-getreide', false);
  else grund('essen-fehlt', false);
  /* Was es auf dieser Forum-Stufe noch gar nicht geben kann (Wein vor Forum 3, Öl vor Forum 6), vermisst niemand:
     dann zählt die Zugabe zum Brot, ohne dass etwas verbraucht wird – so bleibt der Anfang wie vor dem Dorf-Ausbau. */
  const nochNicht = w => kost >= 1 && (WAREN[w]?.ab || 1) > forumStufe;
  if (menge(z, 'wein') > 0) { essen += E.weinBonus; grund('wein', true); } else if (nochNicht('wein')) essen += E.weinBonus;
  if (menge(z, 'oel') > 0) { essen += E.oelBonus; grund('oel', true); } else if (nochNicht('oel')) essen += E.oelBonus;
  if (winter) grund('winter', false);
  essen = Math.min(100, essen);

  /* Sicherheit und Vergnügen: einmal durch alle Gebäude */
  let punkte = 0, mauern = 0, deko = 0, ohneWirt = 0;
  const ohneWare = [];
  const haeuser = [], orte = [];
  for (const g of z.gebaeude) {
    const def = GEBAEUDE[g.typ];
    if (def.wohnplaetze && g.status !== 'bau') haeuser.push(g);
    if (!inBetrieb(g)) continue;
    if (def.sicherheit) punkte += stufenWert(def, g.stufe, 'sicherheit');     // Wachturm Stufe 2: mehr Punkte
    if (def.mauer) mauern++;
    if (def.deko) deko += def.deko.zufriedenheit || 0;
    /* Ein Vergnügungsbau zählt nur, wenn er geöffnet ist: nicht pausiert und – falls er Arbeitsplätze hat – besetzt. */
    if (def.vergnuegen && g.an !== false && (!def.arbeitsplaetze || (g.arbeiter && g.arbeiter.length > 0))) {
      if (hatVerbrauchsware(z, def)) orte.push(g);
      else if (!ohneWare.includes(g.typ)) ohneWare.push(g.typ);         // Badehaus ohne Holz, Theater ohne Stoff
    }
    else if (def.vergnuegen && g.an !== false && g.status === 'aktiv') ohneWirt++;      // steht, aber niemand schenkt aus
  }
  let soldaten = 0;
  for (const e of z.einwohner) {
    if (e.rolle === 'soldat' && !e.fort) { soldaten++; punkte += EINHEITEN[e.einheit]?.sicherheit || 0; }
  }
  const sicherBedarf = n * S.proEinwohner;
  const sicherheit = sicherBedarf <= 0 || forumStufe < GEBAEUDE.kaserne.abForum ? 100 : Math.min(100, 100 * (punkte + S.grund) / sicherBedarf);
  grund(sicherheit >= S.gutAb ? 'sicher' : 'unsicher', sicherheit >= S.gutAb);
  if (sicherheit < 100 && mauern === 0 && forumStufe >= GEBAEUDE.palisade.abForum) grund('keine-mauer', false);

  let summe = 0, gewicht = 0, ohne = 0;
  /* Ein Wirt mit passender Stärke (daten/staerken.js) lockt die Leute von weiter her: Reichweite × (1 + Bonus) */
  const reichweite = orte.map(o => stufenWert(GEBAEUDE[o.typ], o.stufe, 'vergnuegen').radius * (1 + staerkeVon(z, o).bonus));
  for (const h of haeuser) {
    const hm = gebaeudeMitte(h), def = GEBAEUDE[h.typ];
    const plaetze = def.wohnplaetze[Math.min(h.stufe || 1, def.wohnplaetze.length) - 1] || 1;
    let wert = forumStufe < GEBAEUDE.taverne.abForum ? V.vorTaverne : 0, gezaehlt = null;
    for (let oi = 0; oi < orte.length; oi++) {
      const o = orte[oi];
      const v = stufenWert(GEBAEUDE[o.typ], o.stufe, 'vergnuegen'), om = gebaeudeMitte(o);   // Taverne: Ausbaustufe
      if ((om.x - hm.x) ** 2 + (om.y - hm.y) ** 2 > (reichweite[oi] * 32) ** 2) continue;
      /* jede Art nur einmal – und zwar die stärkste in Reichweite (eine ausgebaute Taverne zählt vor einer einfachen) */
      const k = gezaehlt ? gezaehlt.findIndex(t => t.typ === o.typ) : -1;
      if (k >= 0) {
        if (v.wert > gezaehlt[k].wert) { wert += v.wert - gezaehlt[k].wert; gezaehlt[k].wert = v.wert; }
        continue;
      }
      (gezaehlt ||= []).push({ typ: o.typ, wert: v.wert });
      wert += v.wert;
    }
    wert = Math.min(100, wert);
    if (wert < V.hausGut) ohne++;
    summe += wert * plaetze; gewicht += plaetze;
  }
  deko = Math.min(V.dekoMax, deko);
  const vergnuegen = Math.min(100, (gewicht > 0 ? summe / gewicht : V.ohneHaeuser) + deko);
  if (haeuser.length && ohne === haeuser.length) grund('vergnuegen-fehlt', false);
  else if (ohne > 0) grund('haeuser-ohne-vergnuegen', false, { zahl: ohne, von: haeuser.length });
  else if (vergnuegen >= V.gutAb) grund('vergnuegen-gut', true);
  if (ohneWirt) grund('taverne-ohne-wirt', false, { zahl: ohneWirt });
  if (deko > 0) grund('deko', true);
  for (const typ of ohneWare) grund('ohne-ware', false, { name: GEBAEUDE[typ].name, ware: GEBAEUDE[typ].verbraucht.ware });

  /* Luxus: hebt den Gesamtwert */
  const luxus = luxusLage(z);
  for (const w of luxus.waren) if (w.punkte > 0) grund('luxus', true, { ware: w.ware, punkte: w.punkte });
  if (!luxus.punkte && forumStufe >= WAREN[VOLK.luxus.waren[0]].ab && VOLK.luxus) grund('luxus-fehlt', false, { punkte: VOLK.luxus.hoechstens });
  const aufZeit = zufriedenheitAufZeit(z);                                  // Dorf-Ereignisse (KONZEPT 14.4)
  if (aufZeit > 0) grund('auf-zeit', true, { punkte: aufZeit });
  /* Erntefest: hebt den Gesamtwert wie Luxus, solange es läuft */
  const fest = festBonus(z);
  if (fest > 0) grund('erntefest', true, { punkte: fest });

  const wert = gesamt(essen, sicherheit, vergnuegen, s.essen === undefined ? essen : s.essen, n, luxus.punkte + aufZeit + fest);

  return {
    soll: { essen, sicherheit, vergnuegen, wert },
    luxus, fest,
    gruende,
    zahlen: {
      einwohner: n, brotTage: brotTage === Infinity ? null : runde(brotTage),
      sicherheitsPunkte: runde(punkte + S.grund), sicherheitsBedarf: runde(sicherBedarf), soldaten,
      haeuser: haeuser.length, haeuserOhneVergnuegen: ohne, deko: runde(deko)
    }
  };
}

/* ------------------------------------------------------------------ Takt und Auskunft */

function naehere(ist, soll, auf, ab) {
  if (soll > ist) return runde(Math.min(soll, ist + auf));
  if (soll < ist) return runde(Math.max(soll, ist - ab));
  return ist;
}

/** Einmal je Sekunde: Essen verbrauchen, die drei Bedürfnisse und den Gesamtwert ein Stück zum Sollwert bewegen. */
export function taktZufriedenheit(z) {
  const Z = VOLK.zufriedenheit;
  if (z.zeit.takt % Z.rechneAlle !== 0) return;
  const s = stand(z);
  iss(z, s, einwohnerZahl(z));
  const { soll, luxus, fest } = lage(z);
  s.essen = naehere(s.essen, soll.essen, Z.steigt, Z.faellt);
  s.sicherheit = naehere(s.sicherheit, soll.sicherheit, Z.steigt, Z.faellt);
  s.vergnuegen = naehere(s.vergnuegen, soll.vergnuegen, Z.steigt, Z.faellt);
  if (Array.isArray(s.aufZeit)) s.aufZeit = s.aufZeit.filter(a => a && a.bis > z.zeit.takt);   // Abgelaufenes fällt weg
  s.wert = naehere(s.wert, gesamt(s.essen, s.sicherheit, s.vergnuegen, s.essen, einwohnerZahl(z), luxus.punkte + zufriedenheitAufZeit(z) + fest), Z.wertTempo, Z.wertTempo);
  if (istAbwesend(z)) s.wert = Math.max(s.wert, abreiseZufriedenheit(z));   // abwesend: nicht unter den Wert bei der Abreise

  /* Meldung, wenn das Volk unzufrieden oder zufrieden wird (mit etwas Abstand, damit es an der Grenze nicht flackert) */
  const unter = VOLK.wegzug.unter, ueber = VOLK.zuzug.ab;
  let neu = s.lage;
  if (s.wert < unter) neu = -1;
  else if (s.wert > ueber) neu = 1;
  else if ((s.lage === -1 && s.wert >= unter + 3) || (s.lage === 1 && s.wert <= ueber - 3)) neu = 0;
  if (neu !== s.lage) {
    s.lage = neu;
    if (neu === -1) bus.melde('meldung', { code: 'volk-unzufrieden', werte: {}, art: 'schlecht' });
    if (neu === 1) bus.melde('meldung', { code: 'volk-zufrieden', werte: {}, art: 'gut' });
  }
}

/* Zufriedenheit auf Zeit (Dorf-Ereignisse, KONZEPT 14.4): z.zufriedenheit.aufZeit = [ { punkte, bis (Takt), grund } ].
   Hebt den Gesamtwert wie der Luxus, solange bis nicht erreicht ist; fehlt in alten Spielständen (= nichts). */

/** Gibt dem Dorf für takte Takte punkte Zufriedenheit dazu (wird zum Gesamtwert gezählt, danach fällt es weg). */
export function gibZufriedenheitAufZeit(z, punkte, takte, grund = 'ereignis') {
  const s = z.zufriedenheit;
  if (!s || !(punkte > 0) || !(takte > 0)) return;
  if (!Array.isArray(s.aufZeit)) s.aufZeit = [];
  s.aufZeit.push({ punkte, bis: z.zeit.takt + Math.round(takte), grund });
}

/** Summe der Zufriedenheit auf Zeit, die gerade wirkt (Punkte). */
export function zufriedenheitAufZeit(z) {
  const l = z.zufriedenheit && z.zufriedenheit.aufZeit;
  if (!Array.isArray(l)) return 0;
  let p = 0;
  for (const a of l) if (a && a.bis > z.zeit.takt && a.punkte > 0) p += a.punkte;
  return p;
}

/** Auskunft für die Anzeige. Verändert nichts.
    → { wert, essen, sicherheit, vergnuegen (gerundet), trend: -1 | 0 | 1, gruende: [{ code, gut, werte? }],
        soll: { wert, essen, sicherheit, vergnuegen }, zahlen: { … } }  – soll und zahlen sind Zugaben für die Anzeige. */
export function zufriedenheitInfo(z) {
  const s = z.zufriedenheit;
  const l = lage(z);
  const abstand = l.soll.wert - s.wert, ab = VOLK.zufriedenheit.trendAb;
  return {
    wert: Math.round(s.wert), essen: Math.round(s.essen), sicherheit: Math.round(s.sicherheit), vergnuegen: Math.round(s.vergnuegen),
    trend: abstand > ab ? 1 : abstand < -ab ? -1 : 0,
    gruende: l.gruende,
    soll: {
      wert: Math.round(l.soll.wert), essen: Math.round(l.soll.essen),
      sicherheit: Math.round(l.soll.sicherheit), vergnuegen: Math.round(l.soll.vergnuegen)
    },
    zahlen: l.zahlen,
    /* Dorf-Ausbau: Luxus hebt den Gesamtwert – punkte (0 … VOLK.luxus.hoechstens), je Ware { ware, da, punkte } */
    luxus: l.luxus
  };
}
