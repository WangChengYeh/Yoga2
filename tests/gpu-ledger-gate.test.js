import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLedger, ledgerLimit, groupTextureBytes, textureBytes } from '../src/devices/gpu/index.js';

// docs/MODULES.md 顯示卡: the ledger has the device's limit, the venue and the AI are written in it, and going over
// changes what is loaded next.
test('gpu ledger: the limit of the device', () => {
  assert.equal(ledgerLimit({ ios: true }), 1.5e9);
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
  assert.match(app, /createLedger\(\{limit:ledgerLimit\(/); assert.match(app, /aiOnLedgerOf\(gpuLedger,voicePanel\?\.memoryStatus\)/); // flow/app-records.js reserves it (tests/app-wiring.test.js runs it)
});

test('gpu ledger: the browser\'s AI model is asked for before it is loaded, and refused when there is no room', async () => {
  const { WEB_MODEL_BYTES } = await import('../src/devices/ai/index.js');
  const models = JSON.parse(readFileSync(new URL('../src/devices/ai/llm-models.json', import.meta.url), 'utf8'));
  assert.ok(JSON.stringify(models).includes(`"bytes":${WEB_MODEL_BYTES}`) || JSON.stringify(models).includes(`"bytes": ${WEB_MODEL_BYTES}`), 'WEB_MODEL_BYTES is the web model\'s size');
  const { LocalAIRunner } = await import('../src/devices/ai/runner.js');
  const states = []; let workers = 0;
  const ai = new LocalAIRunner({ native: null, gpu: {}, mayLoad: () => false, createWorker: () => { workers++; return {}; }, onState: s => states.push(s.phase) });
  await ai.enable();
  assert.equal(workers, 0, 'the model was started with no room for it'); assert.equal(ai.diagnostics.failure?.code, 'GPU_NO_ROOM'); assert.equal(states.at(-1), 'error');
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /aiMayLoad:\(\)=>gpuLedger\.free>=WEB_MODEL_BYTES/);
});

test('issue 1189: an iPhone app has the same limit as its web page, and the app\'s own AI is written in by its model file', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), native = readFileSync(new URL('../src/devices/ai/native.js', import.meta.url), 'utf8'), runner = readFileSync(new URL('../src/devices/ai/runner.js', import.meta.url), 'utf8');
  assert.match(app, /ledgerLimit\(\{ios:IOS,/); assert.match(app, /iosWeb:IOS \//);
  assert.match(native, /bytes:running&&running\.backend!=='system'\?Number\(info\?\.bytes\)\|\|Number\(running\.bytes\)\|\|0:0/);
  assert.match(runner, /modelBytes:d\.model\?\.bytes\|\|0/);
  // The web's AI by what it fetched, the app's by its model file: flow/app-records.js aiOnLedger, run in tests/app-wiring.test.js.
  assert.match(readFileSync(new URL('../src/flow/app-records.js', import.meta.url), 'utf8'), /Number\(status\?\.downloadedShardBytes\) \|\| Number\(status\?\.modelBytes\) \|\| 0/);
  const ledger = createLedger({ limit: ledgerLimit({ ios: true }) }); assert.equal(ledger.reserve('ai', 2588147712), false, 'Gemma alone is past what an iPhone gives');
});
