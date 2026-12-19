import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCar, carAt, CAR, CAR_LOOP, touches } from '../src/coach/roam/play-car.js';
import { footprint, TOWN, SHORE_Z, gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';
import { ROAD, WALK, offRoad, roadAt, roadLength } from '../src/coach/roam/road.js';
import { FOOT, GROWS, createMountains, heightAt, sideOver } from '../src/coach/roam/mountains.js';
import { HILL } from '../src/coach/roam/hill.js';

// The person, 2026-12-15: 「做一台車子，把街道擴張到可以來回」.
const corners = p => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => {
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading), f = b * CAR.l / 2, s = a * CAR.w / 2;
  return [p.x + f * fx + s * fz, p.z + f * fz - s * fx];
});

test('town: the streets are walkways, the doors on the sidewalk', () => {
  for (const spot of gateSpots(GATES_PER_MAP)) {
    const off = Math.hypot(spot.x - spot.out[0], spot.z - spot.out[1]); // from the walkway's middle before it (issue 1285: east or west)
    assert.ok(off > TOWN.street / 2 + .2, `door ${spot.x},${spot.z} is on the street`);
    assert.ok(off < Math.hypot(spot.cx - spot.out[0], spot.cz - spot.out[1]) - TOWN.building.d / 2, `door ${spot.x},${spot.z} is in the building`);
  }
});

// 「車子不要開在紅磚路上」; issue 846: 「這條馬路有ㄇ型在city 外圍，車子就是沿著ㄇ開」.
test('the road goes round the city on three sides, open to the sea, without a jump or a kink', () => {
  for (const out of [-1.5, 0, 1.5]) { let was = roadAt(0, out); for (let d = .1; d <= roadLength(out); d += .1) { const p = roadAt(d, out); assert.ok(Math.abs(Math.hypot(p.x - was.x, p.z - was.z) - .1) < .003, `${out} ${d}`); assert.ok(p.heading >= was.heading - 1e-9 && p.heading - was.heading < .04); assert.ok(Math.abs(offRoad(p.x, p.z) - Math.abs(out)) < 1e-6); was = p; } }
  const west = roadAt(0), bottom = roadAt(roadLength() / 2), east = roadAt(roadLength());
  // Round both blocks (issue 1070): its west side beyond the block west of the town.
  assert.ok(west.x < -TOWN.halfStreet - 2 && east.x > TOWN.halfStreet + 2 && west.x === -ROAD.west && east.x === ROAD.x && bottom.z > 1.6);
  for (const end of [west, east]) assert.ok(end.z - ROAD.width / 2 < SHORE_Z && end.z - ROAD.width / 2 > SHORE_Z - 7, 'it ends on the sand'); // issue 1285: past the north street and its taxi stops
});
test('the car stays on the road all the way round, on the right both ways, and turns only by the sea', () => {
  let outer = 0, inner = 0, was = carAt(0);
  for (let s = 0; s < CAR_LOOP; s += .2) {
    const p = carAt(s);
    for (const [x, z] of corners(p)) assert.ok(offRoad(x, z) <= ROAD.width / 2 + .01, `off the road at s=${s.toFixed(1)}: ${x.toFixed(2)},${z.toFixed(2)}`);
    assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < .21 && Math.cos(p.heading - was.heading) > .98, `a jump at ${s.toFixed(1)}`);
    if (s) { const go = Math.atan2(p.x - was.x, p.z - was.z); assert.ok(Math.cos(go - p.heading) > .98, `sideways at ${s.toFixed(1)}`); }
    // Round the city by the west, south and east in the outer lane, back in the inner one.
    if (p.z > ROAD.end) { const a = Math.abs(p.x) - (p.x < 0 ? ROAD.west : ROAD.x) + ROAD.corner, b = p.z - ROAD.z + ROAD.corner, out = (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) > ROAD.corner; if (out) outer++; else inner++; }
    was = p;
  }
  assert.ok(outer > inner && inner > 400, `${outer} ${inner}`); assert.ok(Math.hypot(carAt(CAR_LOOP - .05).x - carAt(0).x, carAt(CAR_LOOP - .05).z - carAt(0).z) < .06, 'round again');
});

test('the road is clear of the town, the mat, trees, stones, lamps and flowers', async () => {
  const { LAMPS, ROUND_TREES, FLOWERS } = await import('../src/coach/roam/play-decor.js');
  const { TREES, STONES } = await import('../src/coach/roam/play-world.js'), edge = ROAD.width / 2;
  for (const s of gateSpots(GATES_PER_MAP)) { const f = footprint(s); for (const x of [f.x0, f.x1]) for (const z of [f.z0, f.z1]) assert.ok(offRoad(x, z) > edge + 1, 'a building on the road'); }
  assert.ok(ROAD.z - edge > 1, 'the road south of the mat');
  for (const [x, z] of [...TREES, ...ROUND_TREES]) assert.ok(offRoad(x, z) > edge + 1.2, `tree at ${x},${z} on the road`);
  for (const [x, z] of [...STONES, ...LAMPS, ...FLOWERS]) assert.ok(offRoad(x, z) > edge + .6, `${x},${z} on the road`);
});

// Issue 844: 「馬路另一邊是山壁，city 一邊有山一邊面海」.
test('mountains stand along the road\'s outer side, off the road, down to the beach; she cannot walk into them', () => {
  // Issue 990 (「馬路後面就是平緩的山坡、漂亮的草地」): a gentle slope behind the road, rising, no wall: never steeper than about 1 in 2.
  for (let d = 4; d < roadLength() - 4; d += 1) { assert.ok(heightAt(d, FOOT + 22) > 5, `no slope at ${d}`); for (let out = FOOT; out < FOOT + 30; out += 1) assert.ok(heightAt(d, out + 1) - heightAt(d, out) < .55, `a wall at ${d}, ${out}`); }
  assert.ok(heightAt(-10, 12) < .01 && heightAt(roadLength() + 10, 12) < .01);
  for (const low of [false, true]) {
    const rocks = createMountains({ lowPower: low }).children.filter(o => o.name === 'Yoga2Rock'); let up = 0, all = 0; assert.equal(rocks.length, 3);
    for (const rock of rocks) { const p = rock.geometry.attributes.position, n = rock.geometry.attributes.normal; all += p.count;
      for (let i = 0; i < p.count; i++) { if (n.getY(i) >= 0) up++; if (p.getY(i) > 0) assert.ok(offRoad(p.getX(i), p.getZ(i)) > ROAD.width / 2 + .3 && !(p.getX(i) < ROAD.x && p.getX(i) > -ROAD.west && p.getZ(i) < ROAD.z), 'rock on the road or in the city'); } }
    assert.ok(up / all > .97, 'its front is the upper side');
    const [west, south] = rocks; const beyond = ROAD.z + 20.4; /* out over the south side's slope (issue 1285: the road round the town with the mat in its middle) */ south.onBeforeRender(null, null, { position: { x: 0, y: 2, z: beyond } }); west.onBeforeRender(null, null, { position: { x: 0, y: 2, z: beyond } }); assert.equal(south.geometry.drawRange.count, 0); assert.equal(west.geometry.drawRange.count, Infinity);
    south.onBeforeRender(null, null, { position: { x: 0, y: 28, z: 8 } }); assert.equal(south.geometry.drawRange.count, Infinity);
  }
  for (const [x, , z, size, , kind] of GROWS) assert.ok(offRoad(x, z) - (kind === 3 ? size : 0) > (kind === 3 ? ROAD.width / 2 : FOOT + 1), 'a stone or a tree on the road');
  for (const [x, z] of [[WALK.x, 0], [-WALK.west, -10], [0, WALK.south]]) assert.ok(offRoad(x, z) < ROAD.width / 2);
const B = ROAD.z + 20.4, H = HILL.mid; // beyond the south side, and the hill's top: they move with the road (issue 1285)
assert.deepEqual([[0, 2, B], [-ROAD.west - 18.5, 2, -10], [H.x, 2, H.z], [0, 28, 8], [0, 2, -7], [ROAD.x, 1.3, 0]].map(([x, y, z]) => sideOver({ x, y, z })), [1, 0, 2, -1, -1, -1]);
  // Issue 992 (「山坡透視了」): a camera over the slope, not in it, sees it: the hill with the tower stays.
  assert.deepEqual([[0, 14, B], [H.x, 17, H.z], [H.x - 4.4, 17, H.z - 1.6]].map(([x, y, z]) => sideOver({ x, y, z })), [-1, -1, -1]);
});

test('the car goes round on its own and gives way to her: it stops before her and goes on once she is clear', () => {
  const car = createCar();
  let s0 = car.state; car.update(2); assert.ok(Math.hypot(car.state.x - s0.x, car.state.z - s0.z) > 3, 'it drives');
  // She stands on the road's middle line: it goes by her, slowly, without touching her.
  { const her = { x: -2, z: ROAD.z }; let slowest = 9; for (let k = 0; k < 300; k++) { car.update(.1, her); assert.ok(!touches(car.state, her), 'it touched her on the middle line'); if (Math.abs(car.state.x - her.x) < 1) slowest = Math.min(slowest, car.state.speed); }
    assert.ok(slowest > 0 && slowest <= CAR.slow + 1e-9, `passing her at ${slowest} m/s`); }
  // She stands in its lane, 6 m ahead.
  const p = car.state, her = { x: p.x + 6 * Math.sin(p.heading), z: p.z + 6 * Math.cos(p.heading) };
  for (let k = 0; k < 80; k++) { car.update(.1, her); assert.ok(!touches(car.state, her), 'it ran into her'); }
  assert.equal(car.state.waiting, true); assert.equal(car.state.speed, 0);
  s0 = car.state; car.update(3, { x: 0, z: 10 }); assert.ok(Math.hypot(car.state.x - s0.x, car.state.z - s0.z) > 2, 'it goes on');
  // She walks across in front of it at once: it never moves into her.
  for (let k = 0; k < 400; k++) { const q = car.state, at = { x: q.x + 2.2 * Math.sin(q.heading), z: q.z + 2.2 * Math.cos(q.heading) }; car.update(.1, at); assert.ok(!touches(car.state, at)); }
});

test('issue 1301 (「一台計程車太少，改成有三台」): three taxis a third of the road apart; each stops behind the one before it and never drives into it', () => {
  const step = (cars, dt, who = null) => { const at = cars.map(c => c.state); cars.forEach((c, i) => c.update(dt, who, at.filter((_, k) => k !== i))); };
  const three = [0, 1, 2].map(i => createCar({ start: i * CAR_LOOP / 3 }));
  for (let i = 0; i < 1500; i++) { step(three, .1); for (const a of three) for (const b of three) if (a !== b) assert.ok(Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z) > CAR.l, 'apart'); }
  assert.ok(three.every(c => c.state.speed > 0), 'all three drive on');
  // One stands at a stop; the one behind it comes up to it, waits, and goes on when it does.
  const ahead = createCar({ start: 40 }), behind = createCar({ start: 20 }), two = [ahead, behind]; ahead.drive({ to: 42 });
  for (let i = 0; i < 200; i++) step(two, .1); const gap = Math.hypot(ahead.state.x - behind.state.x, ahead.state.z - behind.state.z);
  assert.ok(ahead.arrived && behind.state.waiting && gap > CAR.l && gap < CAR.l + CAR.ahead + 2, `waits behind it: ${gap.toFixed(2)} m`);
  ahead.free(); for (let i = 0; i < 100; i++) { step(two, .1); assert.ok(Math.hypot(ahead.state.x - behind.state.x, ahead.state.z - behind.state.z) > CAR.l, 'following, never into it'); } assert.ok(behind.state.speed > 3, 'and goes on behind it');
});

test('the car is the taxi GLB (Kenney Car Kit, CC0), given to the town by the page', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  for (const f of ['taxi.glb', 'Textures/colormap.png', 'KENNEY-LICENSE.txt']) assert.ok(existsSync(new URL(`../public/models/taxi/${f}`, import.meta.url)), f);
  assert.match(readFileSync(new URL('../public/models/taxi/KENNEY-LICENSE.txt', import.meta.url), 'utf8'), /CC0/);
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /carUrl: carModelUrl/);
  assert.match(app, /new URL\('taxi\/taxi\.glb'/);
});

// Issue 665: the car's look is its own on the graphics card.
const fakeTaxi = () => { const freed = []; const g = new THREE.BoxGeometry(1, 1, 1), m = new THREE.MeshStandardMaterial(); g.dispose = () => freed.push('geometry'); m.dispose = () => freed.push('material');
  const scene = new THREE.Group(), body = new THREE.Mesh(g, m); scene.add(body); const w = new THREE.Object3D(); w.name = 'wheel-front-left'; scene.add(w); return { scene, freed }; };
const boxesFreed = car => { let n = 0; car.object.traverse(o => { if (o.geometry && !o.geometry._watched) { o.geometry._watched = true; const d = o.geometry.dispose.bind(o.geometry); o.geometry.dispose = () => { n++; d(); }; } }); return () => n; };
test('issue 665: when the taxi comes the boxes are freed; dispose frees the taxi', async () => {
  const taxi = fakeTaxi(), car = createCar({ url: 'taxi.glb', load: async () => ({ scene: taxi.scene }) }), counted = boxesFreed(car);
  await new Promise(r => setTimeout(r, 0));
  assert.ok(counted() >= 9, 'the box car is freed'); assert.ok(car.object.children.includes(taxi.scene));
  car.update(.5, null); car.dispose(); assert.deepEqual(taxi.freed, ['geometry', 'material']); assert.equal(car.object.children.includes(taxi.scene), true);
  car.dispose(); assert.deepEqual(taxi.freed, ['geometry', 'material'], 'once');
});
test('issue 665: a taxi arriving after dispose is freed, not shown; a failed load keeps the boxes until dispose', async () => {
  let arrive; const taxi = fakeTaxi(), seen = [];
  const car = createCar({ url: 'taxi.glb', load: () => new Promise(r => { arrive = r; }), onRuntime: (k, e) => seen.push(e.phase) });
  const world = new THREE.Group(); world.add(car.object); car.dispose(); assert.equal(car.object.parent, null);
  arrive({ scene: taxi.scene }); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(taxi.freed, ['geometry', 'material']); assert.equal(car.object.children.includes(taxi.scene), false); assert.deepEqual(seen, ['dropped']);
  const broken = createCar({ url: 'x.glb', load: async () => { throw new Error('404'); }, onRuntime: (k, e) => seen.push(e.phase) });
  await new Promise(r => setTimeout(r, 0)); assert.equal(seen.at(-1), 'failed'); assert.ok(broken.object.children.length > 0, 'the boxes stay');
  const counted = boxesFreed(broken); broken.dispose(); assert.ok(counted() >= 9);
});

// The stress run, 2026-12-16: the taxi came with the release version, its colour map without one.
test('the taxi\'s own files carry the release version too', async () => {
  const { carFiles } = await import('../src/coach/roam/play-car.js'), { APP_VERSION } = await import('../src/release.js');
  const m = carFiles(); assert.equal(m.resolveURL('./models/taxi/Textures/colormap.png'), `./models/taxi/Textures/colormap.png?v=${APP_VERSION}`);
  assert.equal(m.resolveURL(`./models/taxi/taxi.glb?v=${APP_VERSION}`), `./models/taxi/taxi.glb?v=${APP_VERSION}`); assert.equal(m.resolveURL('blob:x'), 'blob:x');
});

test('issue 1159 「山上道路不對」: the road up the hill and the tower\'s house go with their side; drawn again from where the side is', async () => {
  const THREE = await import('three'), { createPlayWorld } = await import('../src/coach/roam/play-world.js');
  const world = createPlayWorld(), mountains = world.getObjectByName('Yoga2Mountains'), road = world.getObjectByName('Yoga2HillRoad'); world.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(), at = (x, y, z) => { camera.position.set(x, y, z); mountains.userData.follow(camera); };
  at(HILL.mid.x, 2, HILL.mid.z); assert.equal(sideOver(camera.position), 2); assert.equal(road.visible, false, 'its side is not drawn: neither is the road on it');
  at(0, 28, 8); assert.equal(road.visible, true, 'over the town: all of it');
  at(HILL.mid.x, 2, HILL.mid.z); mountains.userData.follow(null); assert.equal(road.visible, true, 'from the tower\'s top (follow(null)): all of it');
  const slope = { put: (o, x, z) => mountains.userData.alongSide(o, 2), drop: o => mountains.userData.forget(o) };
  const thing = new THREE.Group(); slope.put(thing, 40, -17); at(HILL.mid.x, 2, HILL.mid.z); assert.equal(thing.visible, false); slope.drop(thing); at(0, 28, 8); at(HILL.mid.x, 2, HILL.mid.z); assert.equal(thing.visible, false, 'dropped: left as it was');
});
