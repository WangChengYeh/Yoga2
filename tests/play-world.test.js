import test from 'node:test';
import assert from 'node:assert/strict';
test('nothing stands right behind the coach as the camera first sees her', async () => {
  const { TREES, STONES, behindClear } = await import('../src/play-world.js');
  for (const [x, z] of [...TREES, ...STONES]) assert.ok(behindClear(x, z), `${x},${z} is behind the coach`);
  assert.equal(behindClear(0, -20), false);
});
