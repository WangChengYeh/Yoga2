// The AI in the cloud is chosen: the phone's own (2.6 GB on an iPhone) is not loaded, not even tried. ChengYeh, 2026-12-29: 「可是我在跟你對話！使用雲端模型！」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page, settle } from './helpers/remote-page.js';
import { cloudChosen } from '../src/devices/platform/remote-switch.js';

const KEY = 'yoga2.ai.cloud';
test('issue 2940: the cloud\'s AI on: the phone\'s own lets go once, and the next opening knows it before the switch has answered; off again: it comes back', async () => {
  const kept = new Map(), native = { wifi: false, cloud: true }; let p = page({ kept, native }); await settle();
  assert.deepEqual(p.said, ['AI off']); assert.equal(kept.get(KEY), 'on'); assert.equal(cloudChosen(p.window), true);
  p.looks.forEach(f => f()); assert.deepEqual(p.said, ['AI off'], 'said once');
  const no = await p.remote.commands.call('set_local_ai', { on: true }); assert.equal(no.ok, false); assert.match(JSON.stringify(no), /雲端 AI/); assert.deepEqual(p.said, ['AI off'], 'an AI outside cannot bring it back either');
  native.cloud = false; p = page({ kept, native }); await settle(); assert.deepEqual(p.said, ['AI on']); assert.equal(kept.has(KEY), false);
});

test('issue 2940: no cloud chosen: nothing of the phone\'s own AI is touched; an AI over the Wi-Fi leaves it as ever', async () => {
  for (const wifi of [false, true]) { const kept = new Map(), p = page({ kept, native: { wifi, cloud: false } }); await settle(); assert.deepEqual(p.said, []); assert.equal(kept.has(KEY), false); }
});

test('issue 2940: every load asks: the app has the choice from its first line on', () => {
  const app = readFileSync('src/app.js', 'utf8'); assert.match(app, /cloudAI=cloudChosen\(window\)/); assert.match(app, /aiWanted:\(\)=>yogaAI\.wanted&&!outsideAI&&!cloudAI/); assert.match(app, /usesCloud: on => \{ cloudAI = on; \}/);
  assert.equal(cloudChosen({ get localStorage() { throw new Error('off'); } }), false);
});
