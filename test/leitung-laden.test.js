import { test } from 'node:test';
import assert from 'node:assert/strict';
import { neuerZustand } from '../src/kern/zustand.js';
import { pruefeStand, exportiereText, importiereText } from '../src/kern/speicher.js';
import { spielTakt } from '../src/kern/spiel.js';

const kopie = z => JSON.parse(JSON.stringify(z));

test('ein guter Spielstand kommt durch Sichern und Laden unverändert an', () => {
  const z = neuerZustand(7);
  for (let i = 0; i < 200; i++) spielTakt(z);
  const zurueck = importiereText(exportiereText(z));
  assert.ok(zurueck);
  assert.equal(zurueck.gebaeude.length, z.gebaeude.length);
  assert.equal(zurueck.zeit.takt, z.zeit.takt);
});

test('kaputte Spielstände werden abgelehnt oder repariert, nie halb übernommen', () => {
  const gut = neuerZustand(7);
  const faelle = {
    'Unsinn': '{nix',
    'leeres Objekt': '{}',
    'nur Gebäude': JSON.stringify({ version: 1, gebaeude: [] }),
    'zu neu': JSON.stringify({ ...kopie(gut), version: 99 }),
    'ohne Forum': JSON.stringify({ ...kopie(gut), gebaeude: gut.gebaeude.filter(g => g.typ !== 'forum') })
  };
  for (const [name, text] of Object.entries(faelle)) assert.equal(pruefeStand(text), null, name);

  const repariert = {
    'unbekannter Typ': z => z.gebaeude.push({ id: 999, typ: 'tempel', x: 1, y: 1 }),
    'null-Eintrag': z => z.gebaeude.push(null),
    'zeit fehlt': z => { delete z.zeit; },
    'takt als Text': z => { z.zeit.takt = 'mittag'; },
    'forum fehlt': z => { delete z.forum; },
    'naechsteId fehlt': z => { delete z.naechsteId; },
    'Lager mit Unsinn': z => { z.lager.holz = -5; z.lager.stein = 'viel'; },
    'Einwohner arbeitet in verschwundenem Haus': z => { z.einwohner[0].arbeit = 12345; z.einwohner[0].rolle = 'arbeiter'; }
  };
  for (const [name, aendere] of Object.entries(repariert)) {
    const z = kopie(gut); aendere(z);
    const geladen = pruefeStand(JSON.stringify(z));
    assert.ok(geladen, name + ' sollte repariert werden');
    for (let i = 0; i < 50; i++) spielTakt(geladen);
    assert.ok(Number.isFinite(geladen.zeit.takt), name + ': Zeit läuft');
    assert.ok(geladen.gebaeude.every(g => g && g.typ !== 'tempel'), name);
    assert.ok(Object.values(geladen.lager).every(v => Number.isFinite(v) && v >= 0), name + ': Lager');
    const ids = [...geladen.gebaeude, ...geladen.einwohner].map(x => x.id);
    assert.ok(geladen.naechsteId > Math.max(...ids), name + ': naechsteId');
  }
});
