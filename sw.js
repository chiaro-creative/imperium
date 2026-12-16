/* Service Worker von Imperium: macht das Spiel ohne Netz spielbar.

   - Beim Einrichten werden ALLE Dateien des Spiels geholt (Liste DATEIEN unten). So läuft das Spiel schon nach
     dem ersten Laden ohne Netz – auch wenn main.js den Service Worker erst anmeldet, nachdem die Module
     geladen sind (diese Ladevorgänge laufen dann noch nicht durch den Service Worker).
   - Die Seite selbst (index.html) kommt mit Netz frisch vom Server, alle anderen Dateien aus dem Zwischenspeicher.
     So passen sie immer zusammen, und das Spiel startet auch bei schlechtem Netz sofort. Eine neue Fassung erkennt
     index.html am Namen des Zwischenspeichers (FASSUNG), holt sie ganz und lädt dann neu.
   - Neue Version: VERSION hier und FASSUNG in index.html erhöhen, sonst bekommt niemand die Änderung – alte Zwischenspeicher werden dann gelöscht.
   - Neue Datei im Spiel (Modul, CSS, Bild): in DATEIEN eintragen. Der Test test/bedienung-b-fixes.test.js
     meldet jede Datei unter src/ und icons/, die hier fehlt.
   - Nur relative Pfade: das Spiel darf in einem Unterordner liegen. pruef/ wird nicht gebraucht. */

const VERSION = 'imperium-14';
const WARTEN_MS = 3000;   // so lange wird aufs Netz gewartet, wenn schon etwas im Speicher liegt

const DATEIEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'src/daten/auftraege.js',
  'src/daten/einheiten.js',
  'src/daten/forum.js',
  'src/daten/gebaeude.js',
  'src/daten/ketten.js',
  'src/daten/regeln.js',
  'src/daten/start.js',
  'src/daten/stufen.js',
  'src/daten/volk.js',
  'src/daten/waren.js',
  'src/daten/zeit.js',
  'src/dorf/auftraege.js',
  'src/dorf/ausbau.js',
  'src/dorf/bauen.js',
  'src/dorf/einwohner.js',
  'src/dorf/lager.js',
  'src/dorf/miete.js',
  'src/dorf/militaer.js',
  'src/dorf/produktion.js',
  'src/dorf/wege.js',
  'src/dorf/zufriedenheit.js',
  'src/grafik/boden.js',
  'src/grafik/figuren.js',
  'src/grafik/leben.js',
  'src/grafik/licht.js',
  'src/grafik/palette.js',
  'src/grafik/pixel.js',
  'src/grafik/render-dorf.js',
  'src/grafik/sprites/alle.js',
  'src/grafik/sprites/gruppe-a.js',
  'src/grafik/sprites/gruppe-b.js',
  'src/grafik/sprites/gruppe-c.js',
  'src/grafik/sprites/gruppe-d.js',
  'src/grafik/sprites/gruppe-e.js',
  'src/grafik/sprites/gruppe-f.js',
  'src/grafik/sprites/gruppe-g.js',
  'src/grafik/sprites/register.js',
  'src/grafik/symbol-karten.js',
  'src/grafik/symbole.js',
  'src/grafik/welt/lichtwerte.js',
  'src/grafik/welt/natur-sprites.js',
  'src/grafik/welt/natur.js',
  'src/grafik/welt/pflaster.js',
  'src/grafik/welt/pixelbild.js',
  'src/grafik/welt/wiese.js',
  'src/grafik/welt/fluss.js',
  'src/grafik/welt/flussbild.js',
  'src/grafik/zeichen.js',
  'src/intro/intro.css',
  'src/intro/intro.js',
  'src/kern/aktuell.js',
  'src/kern/bus.js',
  'src/kern/konstanten.js',
  'src/kern/raster.js',
  'src/kern/speicher.js',
  'src/kern/spiel.js',
  'src/kern/zeit.js',
  'src/kern/zufall.js',
  'src/kern/zustand.js',
  'src/kern/abwesenheit.js',
  'src/main.js',
  'src/texte.js',
  'src/texte/ausbau.js',
  'src/texte/militaer.js',
  'src/texte/planer.js',
  'src/texte/kampfbild.js',
  'src/texte/handel.js',
  'src/texte/hafen.js',
  'src/texte/fuehrung.js',
  'src/texte/chronik.js',
  'src/texte/diplomatie.js',
  'src/texte/ereignisse.js',
  'src/ui/bau.css',
  'src/ui/baumenue.js',
  'src/ui/baumodus.js',
  'src/ui/dom.js',
  'src/ui/eingabe.js',
  'src/ui/tipper.js',
  'src/ui/entwickler.css',
  'src/ui/entwickler.js',
  'src/ui/fenster-auftraege.js',
  'src/ui/fenster-kaserne.js',
  'src/ui/fenster-lager.js',
  'src/ui/fenster-menue.js',
  'src/ui/fenster-volk.js',
  'src/ui/fenster.js',
  'src/ui/format.js',
  'src/ui/hud.js',
  'src/ui/kamera.js',
  'src/ui/karte.js',
  'src/ui/leisten.js',
  'src/ui/meldungen.js',
  'src/ui/stil.css',
  'src/ui/uizustand.js',
  'src/ui/aktionen.js',
  'src/ui/wahl.js',
  'src/ui/tutorial.js',
  'src/ui/tutorial-haken.js',
  'src/ui/hinweise.js',
  'src/ui/weltschirm.js',
  'src/ui/planer.js',
  'src/ui/stadtansicht.js',
  'src/ui/kampfschirm.js',
  'src/grafik/kampfszene.js',
  'src/grafik/planbild.js',
  'src/grafik/kampffiguren.js',
  'src/grafik/kampfvoelker.js',
  'src/grafik/kampfzeichen.js',
  'src/ui/fenster-wirtschaft.js',
  'src/ui/fenster-leute.js',
  'src/ui/leute.css',
  'src/daten/namen.js',
  'src/daten/staerken.js',
  'src/dorf/zuweisung.js',
  'src/dorf/hafen.js',
  'src/dorf/aufstellung.js',
  'src/dorf/rodung.js',
  'src/daten/rodung.js',
  'src/grafik/rodung.js',
  'src/ui/rodung.js',
  'src/ui/rodung.css',
  'src/texte/rodung.js',
  'src/texte/abwesenheit.js',
  'src/ui/abwesenheit.js',
  'src/ui/abwesenheit.css',
  'src/daten/jahreszeiten.js',
  'src/welt/winter.js',
  'src/dorf/erntefest.js',
  'src/grafik/erntefest.js',
  'src/ui/jahreszeiten.css',
  'src/texte/jahreszeiten.js',
  'src/texte/miete.js',
  'src/texte/uebernahme.js',

  'src/ton/ton.js',
  'src/ton/komponist.js',
  'src/ton/klang.js',
  'src/ton/effekte.js',
  'src/ui/fenster-aufstellung.js',
  'src/ui/umbau.js',
  'src/ui/umbau.css',
  'src/ui/uebernahme.js',
  'src/ui/uebernahme.css',
  'src/ui/uebersicht.css',
  'src/ui/rekruten.css',
  'src/texte/dorf-bedienen.js',
  'src/dorf/bilanz.js',
  'src/ui/aufstellung.css',
  'src/ui/ausbau.css',
  'src/ui/militaer.css',
  'src/ui/planer.css',
  'src/ui/kampfbild.css',
  'src/ui/handel.css',
  'src/ui/diplomatie.css',
  'src/ui/fuehrung.css',
  'src/ui/chronik.css',
  'src/ui/fenster-chronik.js',
  'src/ui/ereignis.css',
  'src/ui/ereignis.js',
  'src/dorf/veteranen.js',
  'src/dorf/chronik.js',
  'src/dorf/ereignisse.js',
  'src/dorf/uebernahme.js',
  'src/daten/ereignisse.js',
  'src/grafik/ereignis-figur.js',
  'src/grafik/weltkarte.js',
  'src/daten/voelker.js',
  'src/daten/welt.js',
  'src/welt/welt.js',
  'src/welt/kampf.js',
  'src/welt/stadtkampf.js',
  'src/welt/stadtgefecht.js',
  'src/welt/stadt.js',
  'src/daten/staedte.js',
  'src/welt/texte-welt.js',
  'src/daten/handel.js',
  'src/welt/handel.js',
  'src/ui/handel.js',
  'src/daten/diplomatie.js',
  'src/welt/diplomatie.js',
  'src/welt/rivale.js',
  'src/ui/diplomatie.js',
  'src/grafik/anfuehrer.js',
  'src/ui/spielende.js'
];

self.addEventListener('install', ereignis => {
  ereignis.waitUntil((async () => {
    const speicher = await caches.open(VERSION);
    // Einzeln, damit eine fehlende Datei nicht das ganze Einrichten scheitern lässt
    await Promise.all(DATEIEN.map(pfad =>
      fetch(new Request(pfad + '?f=' + VERSION, { cache: 'reload' }))       // der Zusatz geht auch an Zwischenstationen im Netz vorbei
        .then(antwort => antwort.ok ? speicher.put(pfad, antwort) : null)
        .catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', ereignis => {
  ereignis.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('imperium-') && name !== VERSION) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', ereignis => {
  const anfrage = ereignis.request;
  if (anfrage.method !== 'GET') return;
  const url = new URL(anfrage.url);
  if (url.origin !== self.location.origin) return;
  ereignis.respondWith(hole(anfrage, ereignis));
});

async function hole(anfrage, ereignis) {
  const speicher = await caches.open(VERSION);
  const seite = anfrage.mode === 'navigate';
  // Seitenaufrufe (auch mit ?zusatz) teilen sich einen Eintrag
  const schluessel = seite ? new URL('./', self.location).href : anfrage;
  const alt = await speicher.match(schluessel, { ignoreSearch: seite });

  if (alt && !seite) return alt;

  const netz = fetch(anfrage).then(antwort => {
    if (antwort.ok && antwort.type === 'basic') {
      const kopie = antwort.clone();
      ereignis.waitUntil(speicher.put(schluessel, kopie).catch(() => {}));
    }
    return antwort;
  });

  if (!alt) return netz.catch(() => new Response('', { status: 504, statusText: 'Offline' }));

  // Netz zuerst, aber nicht ewig warten: bei Funkloch kommt die gespeicherte Datei
  const zeit = new Promise(fertig => setTimeout(() => fertig(alt), WARTEN_MS));
  return Promise.race([netz.catch(() => alt), zeit]);
}
