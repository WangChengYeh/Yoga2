// Issue 1366 (「要可以走路上山」): she walks up the hill along the road the taxi takes and down it again; her height on it is the
// road's. Before, the hill was reached by taxi only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { routeTo, footprint, gateSpots, GATES_PER_MAP, TOWN } from '../src/coach/roam/level-layout.js';
import { HILL_SPOT, ROAD_UP, onHill, groundAt } from '../src/coach/roam/hill.js';
import { setupPlayMode } from '../src/coach/roam/play-mode.js';
import { createAim, createStageCamera } from '../src/devices/stage-camera/index.js';

const lots = [...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)].map(footprint);
const inHouse = ([x, z]) => lots.some(f => x > f.x0 + .1 && x < f.x1 - .1 && z > f.z0 + .1 && z < f.z1 - .1);
const nearRoad = ([x, z]) => ROAD_UP.samples.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 1.2);

test('issue 1366: from the mat up to the tower and down to a door: along the road up, through no house, the road\'s height', () => {
  const up = routeTo({ x: 0, z: 0 }, HILL_SPOT);
  assert.deepEqual(up.at(-1), [HILL_SPOT.x, HILL_SPOT.z]);
  const climb = up.filter(p => groundAt(...p) > .3 && !onHill({ x: p[0], z: p[1] }));
  assert.ok(climb.length > 10 && climb.every(nearRoad), 'up the slope only on the road');
  let at = [0, 0]; for (const p of up) { assert.ok(!inHouse(p), `through a house at ${p}`); for (let k = 1; k < 10; k++) assert.ok(!inHouse([at[0] + (p[0] - at[0]) * k / 10, at[1] + (p[1] - at[1]) * k / 10]), `through a house between ${at} and ${p}`); at = p; }
  const down = routeTo(HILL_SPOT, { x: TOWN.avenues[0], z: 6 });
  assert.deepEqual(down.at(-1), [TOWN.avenues[0], 6]); assert.ok(down.filter(p => groundAt(...p) > .3 && !onHill({ x: p[0], z: p[1] })).every(nearRoad), 'down on the road');
  assert.deepEqual(routeTo({ x: HILL_SPOT.x - 2, z: HILL_SPOT.z }, HILL_SPOT), [[HILL_SPOT.x, HILL_SPOT.z]], 'up there it is open');
});

test('issue 1366: sent to the tower she walks, no taxi, and stands at its door on top', () => {
  let now = 0; globalThis.performance = { now: () => now };
  const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4); const controls = createAim(camera), stage = createStageCamera({ camera, controls });
  const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls, stageCamera: stage }); play.setMode(true);
  for (let i = 0; i < 5; i++) { now += 50; play.update(.05); }
  assert.ok(play.goTo(HILL_SPOT));
  let top = 0; for (let i = 0; i < 4000 && Math.hypot(play.state.x - HILL_SPOT.x, play.state.z - HILL_SPOT.z) > .3; i++) { now += 50; play.update(.05); assert.equal(play.taxi?.riding ?? false, false, 'no taxi'); top = Math.max(top, groundAt(play.state.x, play.state.z)); }
  assert.ok(Math.hypot(play.state.x - HILL_SPOT.x, play.state.z - HILL_SPOT.z) < .3, `at the door: ${play.state.x.toFixed(1)},${play.state.z.toFixed(1)}`);
  assert.ok(top > 10, 'on top of the hill');
});
