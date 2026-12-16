// At the door with a slow network: she waits and goes in by herself (the person, 2026-12-16: 「網路來不及下載的關卡會進不去」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVenueLoader } from '../src/flow/level-venue.js';

globalThis.requestAnimationFrame ??= f => setTimeout(f, 0);
const here = { id: 'cabin', venue: 'none', show: null };
const loader = (answers, waits = []) => createVenueLoader({
  pause: async ms => { waits.push(ms); },
  prefetch: { start: async () => answers.length > 1 ? answers.shift() : answers[0] },
  code: { load: async () => ({ default: { build: async () => ({ group: {}, dispose() {} }) } }) },
});
const no = { failed: new Error('Load failed') }, yes = { failed: null };

test('files that do not come: asked for again until they are here, then in', async () => {
  const waits = [], said = [];
  const got = await loader([no, no, no, yes], waits).arrive(here, { slow: n => said.push(n) });
  assert.ok(got.venue); assert.deepEqual(said, [1, 2, 3]); assert.deepEqual(waits, [2000, 4000, 6000]);
});
test('the person goes back to the map: no more asking', async () => {
  let there = true, asked = 0;
  await assert.rejects(loader([no]).arrive(here, { still: () => there, slow: () => { if (++asked === 2) there = false; } }), { why: 'download' });
  assert.equal(asked, 2);
});
test('a venue that cannot be built is not a slow network: said at once', async () => {
  const broken = createVenueLoader({ pause: async () => assert.fail('waited'), prefetch: { start: async () => yes }, code: { load: async () => ({ default: { build: async () => { throw new Error('bad'); } } }) } });
  await assert.rejects(broken.arrive(here), /bad/);
});
