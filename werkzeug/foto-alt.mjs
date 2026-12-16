/* Standbild einer Seite mit unsichtbarem Edge (kein Download nötig).
   Aufruf (aus dem Ordner spiel-rom/spiel):
     node werkzeug/foto.mjs "<pfad ab http://localhost:8126/>" <ausgabe.png> [breite=390] [hoehe=844] [dpr=2] [warteMs=3000]
   Beispiele:
     node werkzeug/foto.mjs "spiel/?pruef&szene=voll&zoom=4" C:/…/bild.png
     node werkzeug/foto.mjs "spiel/pruef/sprites.html?typ=haus&zoom=4" C:/…/haus.png 900 700 1
   Gibt am Ende die gesammelten Fehler der Seite aus (Inhalt von #fehler) – „keine Fehler“, wenn leer.
   Jeder Aufruf benutzt ein eigenes Profil, mehrere Aufrufe gleichzeitig stören sich nicht. */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const [pfad, aus, breite = '390', hoehe = '844', dpr = '2', warte = '3000'] = process.argv.slice(2);
if (!pfad || !aus) { console.error('Aufruf: node werkzeug/foto.mjs "<pfad>" <ausgabe.png> [breite] [hoehe] [dpr] [warteMs]'); process.exit(2); }
const url = /^https?:/.test(pfad) ? pfad : 'http://localhost:8126/' + pfad.replace(/^\//, '');
const profil = mkdtempSync(join(tmpdir(), 'imperium-edge-'));
const gemeinsam = ['--headless=new', '--mute-audio', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--hide-scrollbars', '--user-data-dir=' + profil, '--window-size=' + breite + ',' + hoehe,
  '--force-device-scale-factor=' + dpr, '--virtual-time-budget=' + warte, '--run-all-compositor-stages-before-draw'];
try {
  const ziel = resolve(aus);
  spawnSync(EDGE, [...gemeinsam, '--screenshot=' + ziel, url], { timeout: 60000 });
  console.log(existsSync(ziel) ? 'Bild: ' + ziel : 'KEIN BILD ENTSTANDEN');
  const dom = spawnSync(EDGE, [...gemeinsam, '--dump-dom', url], { timeout: 60000, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const m = /<pre id="fehler">([\s\S]*?)<\/pre>/.exec(dom.stdout || '');
  const fehler = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim() : '(Seite hat kein #fehler-Feld)';
  console.log(fehler ? 'Fehler der Seite:\n' + fehler : 'keine Fehler');
} finally {
  try { rmSync(profil, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Profil bleibt im Temp-Ordner liegen */ }
}
