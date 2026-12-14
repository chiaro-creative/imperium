/* Die Instrumente: aus Noten wird Klang, alles im Gerät erzeugt (Web Audio) – keine Tondateien, nichts zu laden.
   Jede Funktion bekommt den Audio-Kontext c, den Ausgang (ein AudioNode) und eine Zeit in Sekunden des Kontexts.
   Läuft auch in einem OfflineAudioContext (so wird der Klang beim Prüfen ohne Lautsprecher gemessen).

     leier     gezupfte Saite (Karplus-Strong, je Tonhöhe einmal vorgerechnet)
     floete    Sinus mit etwas Oberton, Atemrauschen und spätem Vibrato
     bordun    tiefer, stehender Ton
     flaeche   tiefe, weiche Streicherfläche (für „episch“)
     trommel   Rahmentrommel, tief (0) oder am Rand (1)
     horn      Signalhorn (für Warnung, Sieg, Niederlage)
     hall      Raumklang aus erzeugtem Nachhall */

const merker = new WeakMap();      // je Kontext: vorgerechnete Puffer
function lager(c) {
  let l = merker.get(c);
  if (!l) { l = { saiten: new Map(), rauschen: null }; merker.set(c, l); }
  return l;
}

export function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

/* fester Zufall für Rauschen: gleiche Saite klingt immer gleich */
function rauschFolge(saat) {
  let a = (saat * 2654435761) >>> 0 || 1;
  return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 2147483648 - 1; };
}

function rauschPuffer(c) {
  const l = lager(c);
  if (!l.rauschen) {
    const n = Math.floor(c.sampleRate * 1.5), p = c.createBuffer(1, n, c.sampleRate), d = p.getChannelData(0), r = rauschFolge(77);
    for (let i = 0; i < n; i++) d[i] = r();
    l.rauschen = p;
  }
  return l.rauschen;
}

/* Gezupfte Saite: ein kurzer Rauschstoß läuft in einer Schleife von der Länge einer Schwingung und wird bei jedem
   Umlauf etwas weicher und leiser. Die Schleifenlänge wird auf Bruchteile genau getroffen, sonst klängen hohe Töne falsch. */
function saite(c, midi) {
  const l = lager(c);
  let p = l.saiten.get(midi);
  if (p) return p;
  const sr = c.sampleRate, f = hz(midi);
  const dauer = Math.max(1.2, Math.min(3.2, 3.4 - (midi - 45) * 0.05));
  const n = Math.floor(sr * dauer);
  p = c.createBuffer(1, n, sr);
  const d = p.getChannelData(0);
  const D = sr / f - 0.5, N = Math.floor(D), fr = D - N;
  const r = rauschFolge(midi + 3);
  /* Anschlag: Rauschen, etwas geglättet (weicher Finger statt Plektrum) */
  let glatt = 0;
  for (let i = 0; i <= N + 1 && i < n; i++) { glatt += (r() - glatt) * 0.55; d[i] = glatt; }
  const halt = Math.pow(0.001, 1 / (f * dauer * 0.9));        // klingt über die Dauer fast aus
  for (let i = N + 2; i < n; i++) {
    const a = 0.5 * (d[i - N] + d[i - N - 1]), b = 0.5 * (d[i - N - 1] + d[i - N - 2]);
    d[i] = halt * ((1 - fr) * a + fr * b);
  }
  /* auf gleiche Lautheit bringen und sauber ausblenden */
  let max = 0;
  for (let i = 0; i < n; i++) if (Math.abs(d[i]) > max) max = Math.abs(d[i]);
  const aus = Math.floor(sr * 0.08);
  for (let i = 0; i < n; i++) d[i] = d[i] / (max || 1) * (i > n - aus ? (n - i) / aus : 1);
  l.saiten.set(midi, p);
  return p;
}

export function leier(c, ziel, t, midi, laut = 0.5, dauer = 2) {
  const q = c.createBufferSource();
  q.buffer = saite(c, midi);
  const g = c.createGain();
  const ende = Math.min(q.buffer.duration, Math.max(0.4, dauer));
  g.gain.setValueAtTime(laut * 0.4, t);
  g.gain.setValueAtTime(laut * 0.4, t + ende * 0.6);
  g.gain.linearRampToValueAtTime(0, t + ende);
  /* tiefe Saiten etwas dumpfer, wie bei einer Leier aus Holz */
  const f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 2600 + (midi - 50) * 60; f.Q.value = 0.4;
  q.connect(f); f.connect(g); g.connect(ziel);
  q.start(t); q.stop(t + ende + 0.02);
}

export function floete(c, ziel, t, midi, laut = 0.5, dauer = 1) {
  const f = hz(midi), ende = t + dauer;
  const an = Math.min(0.09, dauer * 0.3), ab = Math.min(0.22, dauer * 0.4);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut * 0.2, t + an);
  g.gain.setValueAtTime(laut * 0.185, Math.max(t + an, ende - ab));
  g.gain.linearRampToValueAtTime(0, ende + 0.05);
  g.connect(ziel);
  const teil = (art, mal, pegel) => {
    const o = c.createOscillator(), og = c.createGain();
    o.type = art; o.frequency.value = f * mal; og.gain.value = pegel;
    o.connect(og); og.connect(g); o.start(t); o.stop(ende + 0.1);
    return o;
  };
  const toene = [teil('sine', 1, 1), teil('sine', 2, 0.22), teil('triangle', 1, 0.2), teil('sine', 3, 0.06)];
  /* Vibrato setzt erst ein, wenn der Ton steht */
  if (dauer > 0.5) {
    const v = c.createOscillator(), vg = c.createGain();
    v.frequency.value = 4.8;
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.6, dauer * 0.6));
    v.connect(vg);
    for (const o of toene) vg.connect(o.frequency);
    v.start(t); v.stop(ende + 0.1);
  }
  /* Atem */
  const r = c.createBufferSource(), rf = c.createBiquadFilter(), rg = c.createGain();
  r.buffer = rauschPuffer(c); r.loop = true;
  rf.type = 'bandpass'; rf.frequency.value = Math.min(6000, f * 2.2); rf.Q.value = 1.2;
  rg.gain.setValueAtTime(0.5, t);
  rg.gain.exponentialRampToValueAtTime(0.14, t + an + 0.05);
  r.connect(rf); rf.connect(rg); rg.connect(g);
  r.start(t, (midi * 0.071) % 1); r.stop(ende + 0.1);
}

export function bordun(c, ziel, t, midi, laut = 0.5, dauer = 3) {
  const f = hz(midi), rampe = Math.min(1.6, dauer * 0.45);
  const g = c.createGain(), tp = c.createBiquadFilter();
  tp.type = 'lowpass'; tp.frequency.value = 520; tp.Q.value = 0.3;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut * 0.1, t + rampe);
  g.gain.setValueAtTime(laut * 0.1, t + dauer);
  g.gain.linearRampToValueAtTime(0, t + dauer + rampe);      // überlappt den nächsten Takt: klingt durch
  tp.connect(g); g.connect(ziel);
  /* der Teilton eine Oktave höher (1200 Cent) ist für den kleinen Handy-Lautsprecher: Der gibt so tiefe Töne kaum wieder */
  for (const [art, verstimmt, pegel] of [['sine', 0, 1], ['triangle', 4, 0.5], ['sawtooth', -5, 0.12], ['triangle', 1203, 0.3]]) {
    const o = c.createOscillator(), og = c.createGain();
    o.type = art; o.frequency.value = f; o.detune.value = verstimmt; og.gain.value = pegel;
    o.connect(og); og.connect(tp); o.start(t); o.stop(t + dauer + rampe + 0.05);
  }
}

export function flaeche(c, ziel, t, midi, laut = 0.5, dauer = 3) {
  const f = hz(midi), an = Math.min(1.1, dauer * 0.4), ab = 1.2;
  const g = c.createGain(), tp = c.createBiquadFilter();
  tp.type = 'lowpass'; tp.Q.value = 0.5;
  tp.frequency.setValueAtTime(260, t);
  tp.frequency.linearRampToValueAtTime(620, t + dauer * 0.6);
  tp.frequency.linearRampToValueAtTime(320, t + dauer + ab);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut * 0.085, t + an);
  g.gain.setValueAtTime(laut * 0.085, t + dauer);
  g.gain.linearRampToValueAtTime(0, t + dauer + ab);
  tp.connect(g); g.connect(ziel);
  for (const verstimmt of [-7, 6, 0]) {
    const o = c.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = verstimmt;
    o.connect(tp); o.start(t); o.stop(t + dauer + ab + 0.05);
  }
}

/** Rahmentrommel. hoch = 0: tiefer Schlag in die Mitte, 1: heller Schlag am Rand. */
export function trommel(c, ziel, t, hoch = 0, laut = 0.6) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(hoch ? 210 : 125, t);
  o.frequency.exponentialRampToValueAtTime(hoch ? 150 : 62, t + (hoch ? 0.09 : 0.16));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut * (hoch ? 0.22 : 0.42), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0008, t + (hoch ? 0.2 : 0.42));
  o.connect(g); g.connect(ziel);
  o.start(t); o.stop(t + 0.5);
  /* das Fell: kurzer Rauschstoß */
  const r = c.createBufferSource(), rf = c.createBiquadFilter(), rg = c.createGain();
  r.buffer = rauschPuffer(c);
  rf.type = 'bandpass'; rf.frequency.value = hoch ? 2400 : 900; rf.Q.value = 0.7;
  rg.gain.setValueAtTime(laut * (hoch ? 0.16 : 0.1), t);
  rg.gain.exponentialRampToValueAtTime(0.0006, t + (hoch ? 0.07 : 0.05));
  r.connect(rf); rf.connect(rg); rg.connect(ziel);
  r.start(t, hoch ? 0.31 : 0.12); r.stop(t + 0.12);
}

export function horn(c, ziel, t, midi, laut = 0.5, dauer = 0.6) {
  const f = hz(midi), g = c.createGain(), tp = c.createBiquadFilter();
  tp.type = 'lowpass'; tp.Q.value = 1.1;
  tp.frequency.setValueAtTime(f * 1.5, t);
  tp.frequency.linearRampToValueAtTime(f * 4.2, t + Math.min(0.12, dauer * 0.4));
  tp.frequency.linearRampToValueAtTime(f * 2.6, t + dauer);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut * 0.2, t + 0.05);
  g.gain.setValueAtTime(laut * 0.18, t + Math.max(0.06, dauer - 0.12));
  g.gain.linearRampToValueAtTime(0, t + dauer + 0.06);
  tp.connect(g); g.connect(ziel);
  for (const [art, verstimmt, pegel] of [['sawtooth', -4, 0.6], ['sawtooth', 5, 0.45], ['square', 0, 0.12]]) {
    const o = c.createOscillator(), og = c.createGain();
    o.type = art; o.frequency.value = f; o.detune.value = verstimmt; og.gain.value = pegel;
    o.connect(og); og.connect(tp); o.start(t); o.stop(t + dauer + 0.1);
  }
}

/** Kurzer Ton aus einem Schwinger: für Klicks, Münzen, Vögel. von → nach in Hertz, klingt in „dauer“ Sekunden ab. */
export function ton(c, ziel, t, von, nach, dauer, laut, art = 'sine') {
  const o = c.createOscillator(), g = c.createGain();
  o.type = art;
  o.frequency.setValueAtTime(von, t);
  if (nach !== von) o.frequency.exponentialRampToValueAtTime(Math.max(20, nach), t + dauer);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut, t + Math.min(0.006, dauer * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0005, t + dauer);
  o.connect(g); g.connect(ziel);
  o.start(t); o.stop(t + dauer + 0.02);
}

/** Rauschstoß durch ein Filter: für Hammer, Sense, Saat, Wind. freq darf von → nach wandern. */
export function rausch(c, ziel, t, dauer, laut, freqVon, freqNach = freqVon, art = 'bandpass', guete = 1) {
  const r = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  r.buffer = rauschPuffer(c); r.loop = dauer > 1.4;
  f.type = art; f.Q.value = guete;
  f.frequency.setValueAtTime(freqVon, t);
  if (freqNach !== freqVon) f.frequency.exponentialRampToValueAtTime(freqNach, t + dauer);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(laut, t + Math.min(0.01, dauer * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0005, t + dauer);
  r.connect(f); f.connect(g); g.connect(ziel);
  r.start(t, (freqVon * 0.00037) % 1); r.stop(t + dauer + 0.02);
}

/** Dauerrauschen (Wind): gibt den Lautstärkeregler zurück; läuft, bis stop() gerufen wird. */
export function wind(c, ziel) {
  const r = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), wippe = c.createOscillator(), wg = c.createGain();
  r.buffer = rauschPuffer(c); r.loop = true;
  f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
  wippe.frequency.value = 0.09; wg.gain.value = 180;
  wippe.connect(wg); wg.connect(f.frequency);
  g.gain.value = 0;
  r.connect(f); f.connect(g); g.connect(ziel);
  r.start(); wippe.start();
  return { regler: g.gain, stop() { try { r.stop(); wippe.stop(); } catch { /* schon aus */ } } };
}

/** Raumklang: Nachhall aus abklingendem Rauschen (eine Halle aus Stein, etwa 1,7 Sekunden). */
export function hall(c) {
  const sr = c.sampleRate, n = Math.floor(sr * 1.7), p = c.createBuffer(2, n, sr);
  for (let k = 0; k < 2; k++) {
    const d = p.getChannelData(k), r = rauschFolge(911 + k * 17);
    let glatt = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      glatt += (r() - glatt) * (0.75 - x * 0.5);            // der Nachhall wird nach hinten dumpfer
      d[i] = glatt * Math.pow(1 - x, 2.6) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
    }
  }
  const h = c.createConvolver();
  h.buffer = p;
  return h;
}

/** Spielt eine Note des Komponisten. t = Beginn in Sekunden, achtel = Länge eines Achtels in Sekunden. */
export function spieleNote(c, ziel, n, t, achtel) {
  const dauer = n.d * achtel;
  switch (n.s) {
    case 'leier': leier(c, ziel, t, n.m, n.l, Math.max(1.2, dauer)); break;
    case 'floete': floete(c, ziel, t, n.m, n.l, dauer); break;
    case 'bordun': bordun(c, ziel, t, n.m, n.l, dauer); break;
    case 'flaeche': flaeche(c, ziel, t, n.m, n.l, dauer); break;
    case 'trommel': trommel(c, ziel, t, n.m, n.l); break;
  }
}
