import test from 'node:test';
import assert from 'node:assert/strict';
import { skinBad, skinCheck } from './helpers/skin-check.js';

// The person, 2026-12-24, on 樹式 in a picture: 「GLB file 形變很嚴重」. The checks had looked at one groin in two poses. Every coach, every hold.
for (const [who, path] of [['Luna', 'public/models/luna-v2.glb'], ['阿橘', 'public/coaches/orange.glb'], ['阿中', 'public/coaches/man.glb']]) test(`issue 2060: ${who}: in every hold the hips keep their round, no knee is wrung, no ankle folds past what an ankle does`, async () => {
  assert.deepEqual(skinBad(await skinCheck(path)), []);
});
