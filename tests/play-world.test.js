import test from 'node:test';
import assert from 'node:assert/strict';
test('nothing stands right behind the coach as the camera first sees her', async () => {
  const { TREES, STONES, behindClear } = await import('../src/coach/roam/play-world.js');
  for (const [x, z] of [...TREES, ...STONES]) assert.ok(behindClear(x, z), `${x},${z} is behind the coach`);
  assert.equal(behindClear(0, -20), false);
});

test('the town\'s small things keep off the roads, the doors, the lots and the coach\'s back', async () => {
  const { LAMPS, ROUND_TREES, FLOWERS, PALMS, UMBRELLAS } = await import('../src/coach/roam/play-decor.js');
  const { STONES, TREES, behindClear } = await import('../src/coach/roam/play-world.js');
  const { TOWN, SHORE_Z, gateSpots, GATES_PER_MAP, BLOCKS } = await import('../src/coach/roam/level-layout.js');
  // Both blocks (issue 1070): their lots, their avenues, and the streets that run on through them.
  const spots = BLOCKS.flatMap(b => gateSpots(GATES_PER_MAP, [], b)), { w, d } = TOWN.building;
  const onRoad = (x, z) => BLOCKS.some(b => Math.abs(x - b) < TOWN.road / 2 && z < 1 && z > TOWN.streets.at(-1) - TOWN.street / 2) || TOWN.streets.some(s => Math.abs(z - s) < TOWN.street / 2 && x <= TOWN.halfStreet && x >= TOWN.left - TOWN.halfStreet);
  const onLot = (x, z, r) => spots.some(s => Math.abs(s.cx - x) < w / 2 + r && Math.abs(s.cz - z) < d / 2 + r);
  for (const [x, z] of LAMPS) {
    assert.ok(!onRoad(x, z), `lamp on the road at ${x},${z}`);
    assert.ok(!onLot(x, z, .1), `lamp in a building at ${x},${z}`);
    assert.ok(spots.every(s => Math.hypot(s.x - x, s.z - z) > 1.2), `lamp on a door at ${x},${z}`);
  }
  for (const [x, z] of [...ROUND_TREES, ...FLOWERS]) {
    assert.ok(!onRoad(x, z) && !onLot(x, z, 1), `${x},${z} on a road or a lot`);
    assert.ok(behindClear(x, z), `${x},${z} is behind the coach`);
    assert.ok(z > SHORE_Z, `${x},${z} in the sand`);
    for (const [a, b] of [...TREES, ...STONES]) assert.ok(Math.hypot(a - x, b - z) > 1.2, `${x},${z} on a tree or stone`);
  }
  for (const [x, z] of [...PALMS, ...UMBRELLAS]) assert.ok(z < SHORE_Z && z > SHORE_Z - 7, `${x},${z} not on the sand`);
});
