/* Standbild einer Seite mit unsichtbarem Edge – echte Handygröße, echte Zeit, auf Wunsch mit Klicks.
   Aufruf (aus dem Ordner spiel-rom/spiel):
     node werkzeug/foto.mjs "<pfad ab http://localhost:8126/>" <ausgabe.png> [breite=390] [hoehe=844] [dpr=2] [warteMs=2500] [--js "<code>"] [--mobil]
   Beispiele:
     node werkzeug/foto.mjs "spiel/?pruef&szene=dorf&takte=300" C:/…/dorf.png
     node werkzeug/foto.mjs "spiel/pruef/sprites.html?typ=haus&zoom=4" C:/…/haus.png 900 700 1
     node werkzeug/foto.mjs "spiel/?pruef" C:/…/bau.png 390 844 2 2500 --js "document.querySelector('.leiste-unten button').click()"
   - Die Seite läuft in echter Zeit (requestAnimationFrame läuft), Breite und Pixeldichte werden wie bei einem Handy
     eingestellt (auch unter 500 px). --mobil schaltet zusätzlich Fingerbedienung und Handy-Kennung ein.
   - --js wird nach warteMs in der Seite ausgeführt (darf await benutzen und einen Wert zurückgeben, der ausgegeben wird),
     danach wird noch einmal 800 ms gewartet und dann das Bild gemacht. Mehrere --js werden nacheinander ausgeführt.
   - --tipp "x,y" tippt mit einem echten Finger (Touch-Ereignisse des Browsers) auf die Stelle; "x,y,dx,dy" lässt den
     Finger vor dem Abheben um dx/dy rutschen. --js und --tipp laufen in der angegebenen Reihenfolge.
   - Am Ende stehen die Fehler der Seite (Inhalt von #fehler und Konsolenfehler) – „keine Fehler“, wenn leer.
   - Jeder Aufruf benutzt ein eigenes Profil und einen eigenen Port; mehrere Aufrufe gleichzeitig stören sich nicht.
   Die frühere Fassung (Edge --screenshot) liegt als werkzeug/foto-alt.mjs daneben. */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const args = process.argv.slice(2);
const skripte = [];
let mobil = false;
const frei = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--js') skripte.push(args[++i]);
  else if (args[i] === '--tipp') skripte.push({ tipp: args[++i].split(',').map(Number) });
  else if (args[i] === '--mobil') mobil = true;
  else frei.push(args[i]);
}
const [pfad, aus, breite = '390', hoehe = '844', dpr = '2', warte = '2500'] = frei;
if (!pfad || !aus) { console.error('Aufruf: node werkzeug/foto.mjs "<pfad>" <ausgabe.png> [breite] [hoehe] [dpr] [warteMs] [--js "<code>"] [--mobil]'); process.exit(2); }
const url = /^https?:/.test(pfad) ? pfad : 'http://localhost:8126/' + pfad.replace(/^\//, '');
const B = Number(breite), H = Number(hoehe), D = Number(dpr);
/* Nur ein freier Port: antwortet dort schon ein Browser, gehört er einem anderen Aufruf */
let port = 0;
while (!port) {
  const p = 9400 + Math.floor(Math.random() * 500);
  try { await fetch('http://127.0.0.1:' + p + '/json/version', { signal: AbortSignal.timeout(500) }); } catch { port = p; }
}
const profil = mkdtempSync(join(tmpdir(), 'imperium-edge-'));
const schlaf = ms => new Promise(r => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--remote-debugging-port=' + port, '--user-data-dir=' + profil, '--window-size=' + Math.max(B, 600) + ',' + Math.max(H, 600), 'about:blank'],
  { stdio: 'ignore' });

let ws, zaehler = 0;
const warten = new Map();
const konsole = [];
function befehl(methode, params = {}, sitzung) {
  const id = ++zaehler;
  ws.send(JSON.stringify({ id, method: methode, params, sessionId: sitzung }));
  return new Promise((ok, fehler) => warten.set(id, { ok, fehler }));
}

try {
  let ziel = null;
  for (let i = 0; i < 60 && !ziel; i++) {
    await schlaf(250);
    try { ziel = (await (await fetch('http://127.0.0.1:' + port + '/json/version')).json()).webSocketDebuggerUrl; } catch { /* Edge startet noch */ }
  }
  if (!ziel) throw new Error('Edge antwortet nicht');
  ws = new WebSocket(ziel);
  await new Promise((ok, fehler) => { ws.onopen = ok; ws.onerror = fehler; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && warten.has(m.id)) { const w = warten.get(m.id); warten.delete(m.id); m.error ? w.fehler(new Error(m.error.message)) : w.ok(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') konsole.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') konsole.push('Browser: ' + m.params.entry.text + (m.params.entry.url ? ' (' + m.params.entry.url + ')' : ''));
    else if (m.method === 'Runtime.exceptionThrown') konsole.push('FEHLER: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  };
  const { targetId } = await befehl('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await befehl('Target.attachToTarget', { targetId, flatten: true });
  await befehl('Runtime.enable', {}, s);
  await befehl('Page.enable', {}, s);
  await befehl('Log.enable', {}, s);
  await befehl('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: D, mobile: mobil }, s);
  if (mobil) {
    await befehl('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, s);
    await befehl('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }, s);
  }
  await befehl('Page.navigate', { url }, s);
  await schlaf(Number(warte));
  /* Warten, bis die Seite wirklich steht: Spiel geladen und zwei Bilder gezeichnet (höchstens 15 s) */
  const istSpiel = new URL(url).pathname.replace(/index\.html$/, '').endsWith('/spiel/');
  if (istSpiel) {
    let bereit = false;
    for (let i = 0; i < 60 && !bereit; i++) {
      const r = await befehl('Runtime.evaluate', { expression: 'new Promise(ok => { if (!window.spiel || !window.spiel.z) return ok(false); requestAnimationFrame(() => requestAnimationFrame(() => ok(true))); setTimeout(() => ok(false), 500); })', awaitPromise: true, returnByValue: true }, s);
      bereit = r.result?.value === true;
      if (!bereit) await schlaf(250);
    }
    if (!bereit) {
      const d = await befehl('Runtime.evaluate', { expression: 'JSON.stringify({ href: location.href, stand: document.readyState, spiel: !!window.spiel, sichtbar: document.visibilityState, fehler: document.getElementById("fehler")?.textContent || "" })', returnByValue: true }, s);
      konsole.push('SEITE NICHT BEREIT – das Bild ist unbrauchbar (Spiel nach 15 s nicht geladen) ' + (d.result?.value || ''));
    }
  }
  for (const code of skripte) {
    if (typeof code === 'object') {        /* --tipp "x,y[,dx,dy]": echter Finger (Aufsetzen, auf Wunsch Rutschen um dx/dy, Abheben) */
      const [x, y, dx = 0, dy = 0] = code.tipp;
      await befehl('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }, s);
      await schlaf(40);
      if (dx || dy) { await befehl('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] }, s); await schlaf(40); }
      await befehl('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, s);
      await schlaf(400);
      continue;
    }
    const r = await befehl('Runtime.evaluate', { expression: '(async () => { ' + (/\breturn\b/.test(code) ? code : 'return (' + code + ')') + ' })()', awaitPromise: true, returnByValue: true }, s);
    if (r.exceptionDetails) konsole.push('FEHLER in --js: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    else if (r.result?.value !== undefined) console.log('--js ergab:', typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value));
    await schlaf(800);
  }
  const bild = await befehl('Page.captureScreenshot', { format: 'png' }, s);
  const ziel2 = resolve(aus);
  writeFileSync(ziel2, Buffer.from(bild.data, 'base64'));
  console.log('Bild: ' + ziel2);
  const f = await befehl('Runtime.evaluate', { expression: 'document.getElementById("fehler")?.textContent ?? ""', returnByValue: true }, s);
  const alle = [...new Set([...(f.result?.value || '').split('\n').filter(Boolean), ...konsole])];
  console.log(alle.length ? 'Fehler der Seite:\n' + alle.join('\n') : 'keine Fehler');
} catch (fehler) {
  console.log('FEHLER beim Foto: ' + fehler.message);
  process.exitCode = 1;
} finally {
  /* Edge startet sich selbst noch einmal neu: edge.kill() trifft nur den ersten Prozess, der Browser bliebe offen */
  try { await Promise.race([befehl('Browser.close'), schlaf(1500)]); } catch { /* schon zu */ }
  try { ws?.close(); } catch { /* egal */ }
  edge.kill();
  await schlaf(400);
  try { rmSync(profil, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Profil bleibt im Temp-Ordner liegen */ }
}
