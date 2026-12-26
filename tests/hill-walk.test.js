// Issue 1366 (「要可以走路上山」): she walks up the hill along the road the taxi takes and down it again; her height on it is the
// road's. Before, the hill was reached by taxi only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { routeTo, footprint, gateSpots, GATES_PER_MAP, TOWN } from '../src/coach/roam/level-layout.js';
import { HILL_SPOT, ROAD_UP, onHill, groundAt } from '../src/coach/roam/hill.js';
import { setupPlayMode } from '../src/coach/roam/play-mode.js';
import { parseMovement } from '../src/coach/talk/coach-tools.js';
import { createPlayCoach } from '../src/coach/roam/play-motion.js';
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

test('issue 1366: halfway up the hill she is sent elsewhere: down the road to that door, or on up to the tower', () => {
  const door = gateSpots(GATES_PER_MAP).find(s => s.out && s.x > 20 && s.z > 0), turned = [];
  for (const goal of [door, HILL_SPOT]) for (const part of [.05, .2, .4, .6, .8, .95]) {
    const coach = createPlayCoach(); coach.go(routeTo({ x: 0, z: 0 }, HILL_SPOT));
    const from = ROAD_UP.samples[Math.round(part * ROAD_UP.samples.findIndex(([x, z]) => onHill({ x, z })))];
    for (let i = 0; i < 4000 && Math.hypot(coach.state.x - from[0], coach.state.z - from[1]) > .6; i++) coach.update(.05);
    const at = coach.state; coach.go(routeTo(at, goal)); let off = 0;
    for (let i = 0; i < 4000 && coach.state.busy; i++) { coach.update(.05); const s = coach.state, p = [s.x, s.z]; if (groundAt(...p) > .3 && !onHill({ x: p[0], z: p[1] })) off = Math.max(off, nearRoad(p) ? 0 : 1); assert.ok(!inHouse(p) || Math.hypot(p[0] - goal.x, p[1] - goal.z) < 1, `through a house at ${p}`); }
    const miss = Math.hypot(coach.state.x - goal.x, coach.state.z - goal.z); turned.push(at.z.toFixed(0));
    assert.ok(miss < .5, `from ${at.x.toFixed(1)}, ${at.z.toFixed(1)} she ends ${miss.toFixed(1)} m from the door`); assert.equal(off, 0, 'the slope only on the road');
  }
  assert.ok(new Set(turned).size > 4, 'from several places on the road');
});

test('issue 2137: 「回來」 in the town: back to the mat along the streets, through no house and down the road of the hill, and she faces the camera', () => {
  const home = { x: 0, z: 0 }, starts = [HILL_SPOT, { x: ROAD_UP.samples[Math.floor(ROAD_UP.samples.length / 2)][0], z: ROAD_UP.samples[Math.floor(ROAD_UP.samples.length / 2)][1] }, ...[...gateSpots(GATES_PER_MAP), ...gateSpots(GATES_PER_MAP, [], TOWN.left)].map(({ x, z }) => ({ x, z }))];
  for (const from of starts) {
    const coach = createPlayCoach({ wayHome: (at) => routeTo(at, home) }); coach.place(from.x, from.z); let high = groundAt(from.x, from.z), steps = 0; const seen = [];
    coach.run(parseMovement('回來'));
    do { coach.update(1 / 30); const s = coach.state, y = groundAt(s.x, s.z); assert.ok(Math.abs(y - high) < .2, `from ${from.x}, ${from.z}: ${high.toFixed(1)} to ${y.toFixed(1)} m high in one frame`); high = y; seen.push([s.x, s.z]); } while (coach.state.busy && ++steps < 9000);
    const out = seen.findIndex((p) => !inHouse(p)); assert.ok(seen.slice(out).every((p) => !inHouse(p)), `from ${from.x}, ${from.z}: through a house`);
    assert.ok(Math.hypot(coach.state.x, coach.state.z) < .06, `from ${from.x}, ${from.z}: she stands at ${coach.state.x}, ${coach.state.z}`); assert.ok(Math.abs(coach.state.heading) < .01);
  }
});

test('issue 2202: the car\'s road by the hill is flat: no slope of the hill on it, and the road up climbs only once its asphalt is off the lane', async () => {
  const { groundOut } = await import('../src/coach/roam/mountains.js'), { ROAD } = await import('../src/coach/roam/road.js'), { HILL, ROAD_UP, ROAD_DOWN } = await import('../src/coach/roam/hill.js'), side = ROAD.x + ROAD.lane / 2 + .95; // as far as a taxi in the lane by the hill is wide
  for (const x of [ROAD.x - ROAD.lane / 2, ROAD.x + ROAD.lane / 2, side]) for (let z = -14; z <= 14; z += .5) assert.ok(groundOut(x, z) < .3, `the rock at ${x}, ${z}: ${groundOut(x, z).toFixed(1)} m`);
  for (const { samples, heights } of [ROAD_UP, ROAD_DOWN]) samples.forEach(([x, z, heading], i) => { for (const w of [-HILL.wide / 2, 0, HILL.wide / 2]) { const at = x - w * Math.cos(heading); if (at < side) assert.ok(heights[i] < .06, `the asphalt at ${at.toFixed(1)}, ${z.toFixed(1)}: ${heights[i].toFixed(2)} m over the lane`); } });
});

test('issue 2150: up and down the hill road the ground is a slope, not stairs: no step of more than 5 cm in 10 cm of road', async () => {
  const { ROAD_UP, ROAD_DOWN, groundAt } = await import('../src/coach/roam/hill.js'); let most = 0, n = 0;
  for (const road of [ROAD_UP, ROAD_DOWN]) for (let s = 0, was = null; s < road.long; s += .1) { const p = road.at(s), y = groundAt(p.x ?? p[0], p.z ?? p[1]); if (was !== null && y > 0 && was > 0) { most = Math.max(most, Math.abs(y - was)); n++; } was = y; }
  assert.ok(n > 300, `${n}`); assert.ok(most < .05, `${most}`);
});
