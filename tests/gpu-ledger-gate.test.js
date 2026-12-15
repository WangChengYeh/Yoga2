import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLedger, ledgerLimit, groupTextureBytes, textureBytes } from '../src/devices/gpu/index.js';

// docs/MODULES.md 顯示卡: the ledger has the device's limit, the venue and the AI are written in it, and going over
// changes what is loaded next.
test('gpu ledger: the limit of the device', () => {
  assert.equal(ledgerLimit({ iosWeb: true }), 1.5e9);
  assert.equal(ledgerLimit({ deviceMemoryGB: 4 }), 2e9);
  assert.equal(ledgerLimit({}), Infinity);
});

test('gpu ledger: a holder that does not fit is told so; letting go makes room', () => {
  const ledger = createLedger({ limit: 100 });
  assert.equal(ledger.reserve('coach', 40), true); assert.equal(ledger.reserve('venue', 70), false);
  ledger.release('venue'); assert.equal(ledger.reserve('venue', 50), true); assert.equal(ledger.free, 10);
});

test('gpu ledger: a venue\'s pictures are counted once each', () => {
  const t = { isTexture: true, image: { width: 1024, height: 512 } }, u = { isTexture: true, image: { width: 256, height: 256 } };
  const meshes = [{ material: { map: t, normalMap: u } }, { material: [{ map: t }, { emissiveMap: u }] }, { material: null }];
  assert.equal(groupTextureBytes({ traverse: f => meshes.forEach(f) }), textureBytes(1024, 512) + textureBytes(256, 256));
  assert.equal(groupTextureBytes(null), 0);
});

test('gpu ledger: the flow writes the venue in, lets go of it on leaving, and over the limit the next venues come small', () => {
  const flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8');
  assert.match(flow, /ledger\?\.release\('venue'\)/);
  assert.match(flow, /!ledger\.reserve\('venue', venueBytes\(venue\.group\)\) && !small\.on\) \{ small\.on = true;/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /createLedger\(\{limit:ledgerLimit\(/); assert.match(app, /gpuLedger\.reserve\('ai',bytes\)/);
});
