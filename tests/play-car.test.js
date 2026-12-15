import test from 'node:test';
import assert from 'node:assert/strict';
import { createCar, carAt, CAR, CAR_LOOP, touches } from '../src/coach/roam/play-car.js';
import { TOWN, gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';

// The person, 2026-12-15: 「做一台車子，把街道擴張到可以來回」.
const corners = p => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => {
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading), f = b * CAR.l / 2, s = a * CAR.w / 2;
  return [p.x + f * fx + s * fz, p.z + f * fz - s * fx];
});

test('town: the streets are two lanes wide, the doors on the sidewalk, the rows between the streets apart', () => {
  assert.ok(TOWN.street >= 2 * CAR.w + .5, 'two cars pass');
  for (const spot of gateSpots(GATES_PER_MAP)) {
    const off = Math.abs(spot.z - spot.street);
    assert.ok(off > TOWN.street / 2 + .2, `door ${spot.x},${spot.z} is on the road`);
    assert.ok(off < Math.abs(spot.cz - spot.street) - TOWN.building.d / 2, `door ${spot.x},${spot.z} is in the building`);
  }
});

test('the car stays on the street all the way round, up one lane and back the other', () => {
  const lanes = new Set();
  for (let s = 0; s < CAR_LOOP; s += .2) {
    const p = carAt(s);
    for (const [x, z] of corners(p)) {
      const onStreet = Math.abs(z - CAR.street) <= TOWN.street / 2 && Math.abs(x) <= TOWN.halfStreet, inTurn = Math.hypot(Math.abs(x) - TOWN.halfStreet, z - CAR.street) <= TOWN.turn;
      assert.ok(onStreet || inTurn, `off the road at s=${s.toFixed(1)}: ${x.toFixed(2)},${z.toFixed(2)}`);
    }
    if (Math.abs(p.x) < CAR.ends - 1) lanes.add(`${Math.sign(p.z - CAR.street)}${Math.sign(Math.sin(p.heading))}`);
  }
  // East (sin heading > 0) in the south lane (z > street), west in the north lane: it drives on the right.
  assert.deepEqual([...lanes].sort(), ['-1-1', '11']);
  for (const s of [1, 10, CAR_LOOP / 2 + 1]) { const a = carAt(s), b = carAt(s + .05); assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > .04, 'it moves on'); }
});

test('the turning places keep off the buildings, the lamps and the trees', async () => {
  const { LAMPS, ROUND_TREES } = await import('../src/coach/roam/play-decor.js');
  const { TREES, STONES } = await import('../src/coach/roam/play-world.js');
  const { w, d } = TOWN.building;
  for (const x of [-TOWN.halfStreet, TOWN.halfStreet]) {
    const far = (px, pz) => Math.hypot(px - x, pz - CAR.street);
    for (const s of gateSpots(GATES_PER_MAP)) {
      const nx = Math.max(Math.abs(s.cx - x) - w / 2, 0), nz = Math.max(Math.abs(s.cz - CAR.street) - d / 2, 0);
      assert.ok(Math.hypot(nx, nz) > TOWN.turn + .3, `building at ${s.cx},${s.cz}`);
    }
    for (const [px, pz] of [...LAMPS, ...ROUND_TREES, ...TREES, ...STONES]) assert.ok(far(px, pz) > TOWN.turn + .4, `${px},${pz} in the turning place`);
  }
});

test('the car goes round on its own and gives way to her: it stops before her and goes on once she is clear', () => {
  const car = createCar();
  let s0 = car.state; car.update(2); assert.ok(Math.hypot(car.state.x - s0.x, car.state.z - s0.z) > 3, 'it drives');
  // She stands on the street's middle line (where she walks): it goes by her, slowly, without touching her.
  { const her = { x: -2, z: CAR.street }; let slowest = 9; for (let k = 0; k < 300; k++) { car.update(.1, her); assert.ok(!touches(car.state, her), 'it touched her on the middle line'); if (Math.abs(car.state.x - her.x) < 1) slowest = Math.min(slowest, car.state.speed); }
    assert.ok(slowest > 0 && slowest <= CAR.slow + 1e-9, `passing her at ${slowest} m/s`); }
  // She stands in its lane, 6 m ahead.
  const p = car.state, her = { x: p.x + 6 * Math.sin(p.heading), z: p.z + 6 * Math.cos(p.heading) };
  for (let k = 0; k < 80; k++) { car.update(.1, her); assert.ok(!touches(car.state, her), 'it ran into her'); }
  assert.equal(car.state.waiting, true); assert.equal(car.state.speed, 0);
  s0 = car.state; car.update(3, { x: 0, z: 10 }); assert.ok(Math.hypot(car.state.x - s0.x, car.state.z - s0.z) > 2, 'it goes on');
  // She walks across in front of it at once: it never moves into her.
  for (let k = 0; k < 400; k++) { const q = car.state, at = { x: q.x + 2.2 * Math.sin(q.heading), z: q.z + 2.2 * Math.cos(q.heading) }; car.update(.1, at); assert.ok(!touches(car.state, at)); }
  // Standing at a door, she does not stop it.
  for (const spot of gateSpots(GATES_PER_MAP).filter(s => s.street === CAR.street)) for (let s = 0; s < CAR_LOOP; s += .5) {
    const c = carAt(s); assert.ok(!touches(c, spot), `it touches her at the door ${spot.x},${spot.z}`);
  }
});

test('the town moves the car each frame while it is shown', async () => {
  const { readFileSync } = await import('node:fs');
  const mode = readFileSync(new URL('../src/coach/roam/play-mode.js', import.meta.url), 'utf8');
  assert.match(mode, /if \(worldShown\) car\.update\(/);
  assert.match(mode, /world\.add\(car\.object\)/);
});

test('the car is the taxi GLB (Kenney Car Kit, CC0), given to the town by the page', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  for (const f of ['taxi.glb', 'Textures/colormap.png', 'KENNEY-LICENSE.txt']) assert.ok(existsSync(new URL(`../public/models/taxi/${f}`, import.meta.url)), f);
  assert.match(readFileSync(new URL('../public/models/taxi/KENNEY-LICENSE.txt', import.meta.url), 'utf8'), /CC0/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /carUrl: carModelUrl/);
  assert.match(app, /new URL\('taxi\/taxi\.glb'/);
});
