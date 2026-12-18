// Issue 932 (「城市不夠漂亮」): what grows round the houses stands in nobody's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, seaStrip, SHALLOWS } from '../src/coach/roam/town-look.js';
import { gateSpots, GATES_PER_MAP, TOWN } from '../src/coach/roam/level-layout.js';
import { offRoad, ROAD } from '../src/coach/roam/road.js';
import { TOWN_KITTENS } from '../src/coach/roam/play-kittens.js';
import { LAMPS, ROUND_TREES } from '../src/coach/roam/play-decor.js';
import { BLOSSOMS, STRINGS, createGarden } from '../src/coach/roam/town-garden.js';
import { STOPS } from '../src/coach/roam/taxi-stops.js';
import { TREES, STONES } from '../src/coach/roam/play-world.js';

test('hedges and flowers are off every way, every door, the car\'s road, the lamps and the kittens', () => {
  const spots = gateSpots(GATES_PER_MAP), all = [...PLANTS.bushes.map(([x, z, r]) => [x, z, r * 1.1]), ...PLANTS.flowers.map(([x, z]) => [x, z, .12])]; assert.ok(all.length > 200);
  for (const [x, z, r] of all) {
    assert.ok(Math.abs(x) - r > TOWN.road / 2, `${x},${z}: on the avenue`); for (const s of TOWN.streets) assert.ok(Math.abs(z - s) - r > TOWN.street / 2, `${x},${z}: on a street`);
    assert.ok(Math.abs(offRoad(x, z)) - r > ROAD.width / 2, `${x},${z}: on the car's road`);
    for (const s of spots) { const front = Math.cos(s.heading), ahead = (z - s.cz) * front; assert.ok(!(Math.abs(x - s.cx) < 1.1 && ahead > TOWN.building.d / 2 - .6 && ahead < 4), `${x},${z}: before a door`); }
    for (const [lx, lz] of LAMPS) assert.ok(Math.hypot(lx - x, lz - z) > r + .07 || r < .2, `${x},${z}: on a lamp`);
    for (const k of TOWN_KITTENS) for (const [kx, kz] of k.path || [[k.at[0], k.at.at(-1)]]) assert.ok(Math.hypot(kx - x, kz - z) > r + .25 || r < .2, `${x},${z}: on a kitten`);
  }
});
test('the sea is light at the sand and deep farther out', () => {
  const g = seaStrip(SHALLOWS), y = g.attributes.position, c = g.attributes.color; let near = null, off = null; for (let i = 0; i < y.count; i++) { if (y.getY(i) < -SHALLOWS / 2 + .01) near = c.getX(i); if (y.getY(i) > SHALLOWS / 2 - .01) off = c.getX(i); } assert.ok(near > off * 2);
  assert.ok(new THREE.Color(near, 0, 0));
});

test('the cherry trees stand off every way, house, lamp, tree and kitten, and the strings hang over her head', () => {
  const spots = gateSpots(GATES_PER_MAP); assert.ok(BLOSSOMS.length >= 8);
  for (const [x, z, s] of BLOSSOMS) {
    assert.ok(Math.abs(x) > TOWN.road / 2 + TOWN.side + .2, `${x},${z}: on the avenue`); for (const st of TOWN.streets) assert.ok(Math.abs(x) > TOWN.halfStreet || Math.abs(z - st) > TOWN.street / 2 + TOWN.side + .2, `${x},${z}: on a street`);
    assert.ok(Math.abs(offRoad(x, z)) > ROAD.width / 2 + .5, `${x},${z}: on the car's road`);
    for (const h of spots) assert.ok(Math.abs(x - h.cx) > TOWN.building.w / 2 + .2 || Math.abs(z - h.cz) > TOWN.building.d / 2 + .2, `${x},${z}: in a house`);
    for (const [a, b] of [...LAMPS, ...TREES, ...STONES, ...ROUND_TREES]) assert.ok(Math.hypot(a - x, b - z) > 1.3, `${x},${z}: on ${a},${b}`);
    for (const k of TOWN_KITTENS) for (const [kx, kz] of k.path || [[k.at[0], k.at.at(-1)]]) assert.ok(Math.hypot(kx - x, kz - z) > .6, `${x},${z}: on a kitten`);
    for (const stop of Object.values(STOPS)) assert.ok(Math.hypot(stop.sign[0] - x, stop.sign[1] - z) > 3.5, `${x},${z}: before the sign of the ${stop.id} stop`);
    assert.ok(s > .5 && s < 1.5);
  }
  assert.equal(STRINGS.length, 2 * (3 + 8)); // in each block (issue 1070): over the avenue between its lamps, over each street at its four pairs
  const world = new THREE.Group(), garden = createGarden(world, { layer: (m, y) => { m.position.y = y; world.add(m); } }); garden.update(12.3); world.updateMatrixWorld(true);
  let low = Infinity; world.traverse(o => { if (o.isInstancedMesh && o.material.side === THREE.DoubleSide && o.name !== 'Yoga2Petals') low = Math.min(low, new THREE.Box3().setFromObject(o).min.y); }); assert.ok(low > 1.95, `a flag hangs at ${low}`);
  assert.ok(world.children.length < 14, 'a draw call for each kind');
});
