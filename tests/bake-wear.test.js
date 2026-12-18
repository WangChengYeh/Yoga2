import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { narrowBakeArgs, narrowBakeResult } from '../scripts/coach/narrow-bake.mjs';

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


test('Luna GLBs automatically use narrow bake selection without an opt-in flag', () => {
  const input = { coach: 'luna', glb: 'result.glb', script: 'bake.py', folder: 'work', base: 'base.glb' };
  assert.deepEqual(narrowBakeArgs(input), ['bake.py', 'work', 'base.glb', 'result.glb', '--auto']);
  assert.equal(narrowBakeArgs({ ...input, coach: 'man' }), null);
  assert.equal(narrowBakeArgs({ ...input, glb: null }), null);
  assert.equal(narrowBakeResult({ status: 3 }, false, false), 'unsupported');
  assert.equal(narrowBakeResult({ status: 3 }, true, false), 'failed');
  assert.equal(narrowBakeResult({ status: 1 }, false, false), 'failed');
  assert.equal(narrowBakeResult({ status: null }, false, false), 'failed');
  assert.equal(narrowBakeResult({ status: 0 }, false, false), 'failed');
  assert.equal(narrowBakeResult({ status: 0 }, false, true), 'baked');
});
