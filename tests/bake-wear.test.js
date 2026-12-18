import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('experimental baked wear refuses a non-Luna coach or a missing GLB output before doing host work', () => {
  for (const args of [
    ['photo.jpg', 'unused', 'man', '--glb', 'unused.glb', '--bake'],
    ['photo.jpg', 'unused', 'luna', '--bake'],
  ]) {
    const result = spawnSync(process.execPath, ['scripts/outfit-job.mjs', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /JOB_FAIL usage --bake needs --glb and the Luna coach/);
  }
});
