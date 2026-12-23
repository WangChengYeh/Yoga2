import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STOPS, SIGN, createTaxiStops, ROUND, nextStop } from '../src/coach/roam/taxi-stops.js';
const otherSide = id => (id === 'east' ? 'west' : 'east');
import { createTaxiRide, RIDE } from '../src/coach/roam/taxi-ride.js';
import { createCar, CAR_LOOP, carAt, CAR } from '../src/coach/roam/play-car.js';
import { createPlayCoach } from '../src/coach/roam/play-motion.js';
import { footprint, TOWN, SHORE_Z, gateSpots, GATES_PER_MAP, routeTo } from '../src/coach/roam/level-layout.js';
import { ROAD, WALK, offRoad } from '../src/coach/roam/road.js';
import { GROWS, createMountains } from '../src/coach/roam/mountains.js';
import { HILL, HILL_SPOT, ROAD_UP, ROAD_DOWN, onHill, groundAt, levelled, bare } from '../src/coach/roam/hill.js';
import { LAMPS, ROUND_TREES, FLOWERS } from '../src/coach/roam/play-decor.js';
import { TREES, STONES } from '../src/coach/roam/play-world.js';
import { parseMovement, parseToolLines } from '../src/coach/talk/coach-tools.js';

// Issue 864: 「馬路上有兩個計程車站站牌，一左一右，人可以坐入車子，到另一端再下來」.
const FLAT = Object.values(STOPS).filter(s => !s.hill);
const inHouse = (x, z) => gateSpots(GATES_PER_MAP).some(s => { const f = footprint(s); return x > f.x0 - .2 && x < f.x1 + .2 && z > f.z0 - .2 && z < f.z1 + .2; });
const world = (start = 0) => { const coach = createPlayCoach(), car = createCar({ start }), seen = []; const ride = createTaxiRide({ coach, car, onStep: (phase, e) => seen.push([phase, e.reason].filter(Boolean).join(':')) });
  const step = dt => { car.update(dt, ride.inside || ride.boarding ? null : coach.state); ride.update(dt); coach.update(dt); }; return { coach, car, ride, seen, step }; };

test('a stop on the left and one on the right: off the road, at its edge, clear of everything in the town', () => {
  // Beyond the houses on both sides, where the middle street meets the car's road (issues 1070, 1285).
  const edge = gateSpots(GATES_PER_MAP, [], TOWN.left).concat(gateSpots(GATES_PER_MAP)).map(footprint);
  assert.ok(STOPS.west.x < Math.min(...edge.map(f => f.x0)) && STOPS.east.x > Math.max(...edge.map(f => f.x1)) && STOPS.west.x === -(ROAD.west - ROAD.width / 2 - .7) && STOPS.east.x === ROAD.x - ROAD.width / 2 - .7); assert.deepEqual([...ROUND], ['west', 'hill', 'east']); assert.deepEqual(ROUND.map(nextStop), ['hill', 'east', 'west']);
  for (const at of FLAT) for (const [x, z, r] of [[at.x, at.z, .3], [...at.sign, .1]]) {
    const off = offRoad(x, z) - ROAD.width / 2; assert.ok(off > r && off < 1.2, `${at.id} ${off}`); assert.ok(x < WALK.x && x > -WALK.west && z > WALK.north && z > SHORE_Z); assert.ok(!inHouse(x, z));
    for (const [tx, tz] of [...TREES, ...ROUND_TREES, ...STONES, ...LAMPS, ...FLOWERS, ...GROWS.map(g => [g[0], g[2]])]) assert.ok(Math.hypot(tx - x, tz - z) > r + .8, `${at.id}: ${tx},${tz} beside it`);
  }
  for (const at of FLAT) { const p = carAt(at.s), right = [-Math.cos(p.heading), Math.sin(p.heading)]; assert.ok(Math.abs(p.z - at.z) < 1e-6, 'the car stands before her'); assert.ok(right[0] * (at.x - p.x) > 1.5, 'the kerb is on its right side');
    assert.ok(Math.abs(at.door[0] - p.x) > CAR.w / 2 + .3 && Math.abs(at.door[0] - p.x) < CAR.w / 2 + .6); }
});
test('she walks to a stop, and from anywhere on the road back into the town, round the houses', () => {
  const from = [[0, 0], [9, -10], [-27, 13], [18, -14], [-18, 0], ...[-1, 1].flatMap(k => [[k * ROAD.x, -15], [k * ROAD.x, 10], [k * 30, ROAD.z], [k * 37.5, 0], [k * 18, ROAD.z - 3], [k * 36, 16]])] /* on the walkways, between the houses, and on the car's road round the town (issue 1285) */, to = [...FLAT, ...gateSpots(GATES_PER_MAP)];
  for (const a of from) for (const b of to) { let was = a; for (const p of routeTo({ x: a[0], z: a[1] }, b)) { for (let k = 0; k <= 1; k += .02) assert.ok(!inHouse(was[0] + (p[0] - was[0]) * k, was[1] + (p[1] - was[1]) * k), `${a} → ${b.x},${b.z} through a house`); was = p; } assert.deepEqual(was, [b.x, b.z]); }
});
test('the whole ride to a stop said, from either stop, wherever the taxi is: walk, get in, round the city, get out at the other end', () => {
  for (const id of ['west', 'east']) for (const start of [0, 60, 150, 220]) {
    const w = world(start), to = STOPS[otherSide(id)]; assert.equal(w.ride.call(id, to.id), true); let t = 0, inside = 0, far = 0;
    for (; w.ride.on && t < 120; t += 1 / 30) { w.step(1 / 30); if (w.ride.inside) { inside += 1 / 30; far = Math.max(far, w.coach.state.z); } else assert.ok(w.coach.state.z < ROAD.z - 2); }
    assert.deepEqual(w.seen, ['walk', 'wait', 'door', 'in', 'ride', 'out', 'done']); assert.ok(t < 95, `${id} ${start}: ${t.toFixed(0)} s`); // the road runs on to the sand past the long main street (issue 1285) assert.ok(inside > 12 && inside < 35, `${inside}`); assert.ok(far > 2, 'by the road south of the city');
    while (w.coach.state.busy) w.step(1 / 30); assert.ok(Math.hypot(w.coach.state.x - to.x, w.coach.state.z - to.z) < .05); assert.equal(w.car.arrived, false);
    const was = w.car.state; for (let k = 0; k < 60; k++) w.step(.1); assert.ok(Math.hypot(w.car.state.x - was.x, w.car.state.z - was.z) > 3, 'the taxi goes on');
  }
});
test('asked for something else she gets out at once, beside the taxi on the town\'s side, and the taxi goes on', () => {
  for (const until of ['walk', 'wait', 'door', 'in', 'ride', 'halt', 'out']) {
    const w = world(); w.ride.call('west', until === 'halt' ? null : 'east'); for (let k = 0; k < 9000 && w.ride.state.phase !== until; k++) w.step(1 / 30); assert.equal(w.ride.state.phase, until); for (let k = 0; k < (until === 'ride' ? 300 : 3); k++) w.step(1 / 30);
    assert.equal(w.ride.cancel('command'), true); assert.equal(w.ride.on || w.ride.inside, false); assert.equal(w.seen.at(-1), 'done:command'); const s = w.coach.state, c = w.car.state;
    if (until === 'halt') assert.ok(Math.hypot(s.x - STOPS.hill.x, s.z - STOPS.hill.z) < .05, 'stood at the stop on the hill (the first on the way round): out there');
    if (until === 'ride') { assert.ok(Math.abs(Math.hypot(s.x - c.x, s.z - c.z) - 1.5) < .01); assert.ok(offRoad(s.x, s.z) < ROAD.width / 2); w.coach.go(routeTo(s, gateSpots(1)[0])); }
    for (let k = 0; k < 900; k++) w.step(1 / 30); assert.ok(Math.hypot(w.car.state.x - c.x, w.car.state.z - c.z) > 1); assert.equal(w.ride.cancel('again'), false);
  }
});
test('a second tap: the same stop changes nothing, the other one while she still walks sends her there', () => {
  const w = world(); w.ride.call('west'); assert.equal(w.ride.call('west'), false); assert.equal(w.ride.call('east'), true); assert.equal(w.ride.state.from, 'east'); assert.equal(w.ride.state.off, null, 'none said: round and round');
  while (w.ride.state.phase !== 'ride') w.step(1 / 30); assert.equal(w.ride.call('west'), false); assert.equal(w.ride.call('nowhere'), false);
  const s = w.car.state; w.ride.update(0); w.car.update(0); assert.equal(w.car.state.z, s.z, 'paused, it stands still');
});
test('a called taxi does not run over somebody in its way', () => {
  const car = createCar(); car.drive({ to: STOPS.west.s, top: RIDE.called }); for (let k = 0; k < 12; k++) car.update(.1); const p = car.state, her = { x: p.x + 14 * Math.sin(p.heading), z: p.z + 14 * Math.cos(p.heading) };
  for (let k = 0; k < 60; k++) car.update(.1, her); const gap = Math.hypot(car.state.x - her.x, car.state.z - her.z); assert.ok(gap > CAR.l / 2 + .3, `${gap}`); assert.equal(car.state.speed, 0); assert.equal(car.arrived, false);
});
test('a tap on a sign finds its stop, with room for a finger, not through a house', () => {
  const camera = new THREE.PerspectiveCamera(35, 390 / 844, .1, 400), stops = createTaxiStops(); for (const at of Object.values(STOPS)) {
    const foot = at.y || 0; camera.position.set(at.x, foot + 28, at.z + 15); camera.lookAt(at.x, foot + 1.5, at.z); camera.updateMatrixWorld(true); const q = new THREE.Vector3(at.sign[0], foot + SIGN.y, at.sign[1]).project(camera);
    assert.equal(stops.hit(q.x, q.y, camera, 844, [stops.group]), at.id); assert.equal(stops.hit(q.x + 18 / 195, q.y, camera, 844, [stops.group]), at.id); assert.equal(stops.hit(q.x, q.y - .5, camera, 844, []), null);
    const house = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 1)); house.position.set(at.x, foot + 10, at.z + 5); house.updateMatrixWorld(true); assert.equal(stops.hit(q.x, q.y, camera, 844, [house]), null);
  }
});
test('「坐計程車」 in her words, and as the AI writes it', () => {
  for (const said of ['坐計程車', '我要搭計程車', '我想坐車', '叫小黃', '去坐計程車吧', '我們坐車去']) assert.deepEqual(parseMovement(said)?.map(s => s.name), ['take_taxi'], said);
  for (const said of ['坐下', '計程車是什麼', '不要坐計程車']) assert.notEqual(parseMovement(said)?.[0]?.name, 'take_taxi', said); assert.equal(parseToolLines('take_taxi')[0].name, 'take_taxi');
});
test('in the town: 「坐計程車」 hides her while she is in it, the camera rides behind, and every way out shows her again', async () => {
  const { setupPlayMode } = await import('../src/coach/roam/play-mode.js'), { checkTool } = await import('../src/coach/talk/coach-tools.js');
  let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } }, said = [];
    const controls = { target: new THREE.Vector3(), update() {}, addEventListener() {}, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI }, camera = new THREE.PerspectiveCamera(), coachStage = new THREE.Group(); camera.position.set(0, 1.4, 4);
    const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage, camera, controls, say: t => said.push(t) }), run = until => { for (let i = 0; i < 4000 && !until(); i++) { now += 33; play.update(.033); } assert.ok(until()); };
    const taxi = [checkTool('take_taxi')], inCar = () => play.api.ride?.phase === 'ride';
    assert.equal(play.run(taxi), null, 'not in the hall'); play.setMode(true); assert.match(play.run(taxi), /計程車/); run(inCar); for (let i = 0; i < 200; i++) { now += 33; play.update(.033); }
    assert.equal(coachStage.visible, false); assert.equal(play.state.shot, 'ride'); const c = play.api.car, d = camera.position, behind = (d.x - c.x) * Math.sin(c.heading) + (d.z - c.z) * Math.cos(c.heading); assert.ok(behind < -5 && d.y < 8, `${behind} ${d.y}`);
    play.run([checkTool('camera', { action: 'closer' })]); assert.ok(inCar(), 'the camera is no reason to get out');
    run(() => play.api.ride?.phase === 'halt'); assert.equal(coachStage.visible, false, 'at a stop on the way round she stays in'); assert.match(said.at(-1), /到了。要下車/); const at = play.api.ride.to;
    run(() => play.api.ride?.phase === 'ride' && play.api.ride.to !== at); assert.equal(play.api.ride.to, nextStop(at), 'and on to the next stop');
    assert.equal(play.goTo(gateSpots(1)[0]), true); assert.notEqual(play.api.ride?.off, null, 'a place tapped: out at the stop nearest it'); run(() => !play.api.ride); assert.equal(coachStage.visible, true); assert.match(said.at(-2) + said.at(-1), /到了，下車/);
    for (const out of [() => play.go([[0, 0]]), () => play.run([checkTool('jump', { times: 1 })]), () => play.place(0, 0), () => play.setWorld(false), () => play.setMode(false)]) {
      play.setMode(true); play.setWorld(true); play.run(taxi); run(inCar); play.update(.033); assert.equal(coachStage.visible, false); out(); play.update(.033); assert.equal(play.api.ride, null); assert.equal(coachStage.visible, true);
    }
  } finally { globalThis.performance = real; }
});

// The person, 2026-12-17: 「把鐵塔蓋在山上，可以坐車上去」.
test('up the hill by taxi from either side of the town, and down again', () => {
  for (const [from, to, start] of [['east', 'hill', 0], ['west', 'hill', 90], ['hill', 'east', 0], ['hill', 'east', 200]]) {
    const w = world(start); if (from === 'hill') w.coach.place(HILL_SPOT.x, HILL_SPOT.z); assert.equal(w.ride.call(from, to), true); let t = 0, top = 0, was = null;
    for (; w.ride.on && t < 300; t += 1 / 30) { w.step(1 / 30); const c = w.car.state; top = Math.max(top, c.y); if (was) assert.ok(Math.hypot(c.x - was.x, c.y - was.y, c.z - was.z) < .6, `the car jumps at ${c.x.toFixed(1)},${c.z.toFixed(1)}`); was = c; }
    assert.deepEqual(w.seen, ['walk', 'wait', 'door', 'in', 'ride', 'out', 'done'], `${from} → ${to}`); assert.ok(Math.abs(top - HILL.top) < .01, `${from} → ${to}: up to ${top}`); while (w.coach.state.busy) w.step(1 / 30);
    assert.ok(Math.hypot(w.coach.state.x - STOPS[to].x, w.coach.state.z - STOPS[to].z) < .05); assert.equal(onHill(w.coach.state), to === 'hill'); for (let k = 0; k < 900; k++) w.step(.1); assert.equal(w.car.state.y, 0, 'the taxi is in the town again');
  }
});
test('got out on the way up she stands on top, not on the slope', () => { const w = world(); w.ride.call('east', 'hill'); for (let k = 0; k < 9000 && w.car.state.y < 4; k++) w.step(1 / 30); w.ride.cancel('command'); assert.ok(onHill(w.coach.state)); });
test('the road up: no steeper than a hill road, no jump in it, and the mountain lies under it everywhere', () => {
  for (const way of [ROAD_UP, ROAD_DOWN]) for (let u = 0; u < way.long; u += .5) { const p = way.at(u); assert.ok(Math.abs(p.pitch) < .42, `${(p.pitch * 57.3).toFixed(0)} degrees at ${u}`); assert.ok(offRoad(p.x, p.z) < 3 || levelled(p.x, p.z, 9) < p.y, 'under the mountain'); if (offRoad(p.x, p.z) > 5) assert.ok(Math.abs(groundAt(p.x, p.z) - p.y) < .35, `${u}: ${groundAt(p.x, p.z)} ${p.y}`); }
  const rock = createMountains().children.filter(o => o.name === 'Yoga2Rock'), at = new THREE.Vector3(); for (const m of rock) m.updateMatrixWorld(true); const ray = new THREE.Raycaster(); let seen = 0;
  for (const way of [ROAD_UP, ROAD_DOWN]) for (let u = 0; u < way.long; u += 1) { const p = way.at(u); if (offRoad(p.x, p.z) < 5) continue; for (const side of [-1.5, 0, 1.5]) { const x = p.x - side * Math.cos(p.heading), z = p.z + side * Math.sin(p.heading); ray.set(at.set(x, 60, z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(rock)[0]; if (!hit) continue; seen++; assert.ok(hit.point.y < p.y + .05, `rock ${(hit.point.y - p.y).toFixed(2)} m over the road at ${x.toFixed(1)},${z.toFixed(1)}`); } }
  assert.ok(seen > 150); for (const [x, , z] of GROWS) assert.ok(!bare(x, z) || offRoad(x, z) < 5);
});

test('out of the tower she stands clear of its door, so that a tap on it takes her in again', async () => {
  const { createGates } = await import('../src/flow/level-gates.js'), { levelOrder, chapterMap } = await import('../src/coach/roam/level-layout.js'), { LEVELS } = await import('../src/levels/index.js'), { CHAPTERS } = await import('../src/levels/chapters.js');
  const gates = createGates(), map = chapterMap(levelOrder(LEVELS, CHAPTERS), CHAPTERS[0].id, {}, { all: true }); gates.show(map);
  for (const g of map.gates) { const at = gates.stand(g), mid = g.spot.out ?? [at.x, g.spot.street], off = Math.hypot(at.x - mid[0], at.z - mid[1]); assert.ok(off > TOWN.reach + .3, `${g.id}: ${off.toFixed(2)} m`); if (g.spot.hill) assert.ok(onHill({ x: at.x, z: g.spot.street })); }
});

test('issue 1301: the nearest free taxi along the road comes; one already called is not called again', () => {
  const coach = createPlayCoach(), cars = [0, 1, 2].map(i => createCar({ start: i * CAR_LOOP / 3 })), ride = createTaxiRide({ coach, cars });
  const way = c => c.wayTo(STOPS.east.s), nearest = [...cars].sort((a, b) => way(a) - way(b))[0];
  coach.place(STOPS.east.x - 3, STOPS.east.z, 0); assert.ok(ride.call('east', 'west')); assert.equal(ride.car, nearest); assert.ok(nearest.busy && cars.filter(c => c.busy).length === 1);
  const other = createTaxiRide({ coach: createPlayCoach(), cars }); other.call('west', 'east'); assert.notEqual(other.car, nearest, 'a taxi already called is not called again');
});

// Issue 1376 「北站南站山頂站三站一個完整循環、沒有點哪裡要下車就一直坐車」.
test('issue 1376: with no stop said the taxi goes round all three stops, stands at each, and she stays in; told, she gets out there', () => {
  const w = world(); assert.equal(w.ride.call('west'), true); const stops = []; let t = 0;
  for (; t < 400 && stops.length < 4; t += 1 / 30) { w.step(1 / 30); const s = w.ride.state; if (s?.phase === 'halt' && stops.at(-1) !== s.to) { stops.push(s.to); assert.ok(w.ride.inside, 'in the taxi at the stop'); assert.ok(Math.hypot(w.coach.state.x - w.car.state.x, w.coach.state.z - w.car.state.z) < .01); } }
  assert.deepEqual(stops, ['hill', 'east', 'west', 'hill'], 'round all three, and round again'); assert.equal(w.seen.includes('out'), false, 'nobody said where: she never got out');
  assert.equal(w.ride.getOff('east'), true); assert.equal(w.ride.state.off, 'east'); for (; w.ride.on && t < 900; t += 1 / 30) w.step(1 / 30);
  assert.equal(w.ride.on, false); while (w.coach.state.busy) w.step(1 / 30); assert.ok(Math.hypot(w.coach.state.x - STOPS.east.x, w.coach.state.z - STOPS.east.z) < .05, 'out at the stop she was told');
  const v = world(); v.ride.call('east'); while (v.ride.state?.phase !== 'halt') v.step(1 / 30); const here = v.ride.state.to; assert.equal(v.ride.getOff(here), true); assert.equal(v.ride.state.phase, 'out', 'told at the stop she stands at: out at once');
  assert.equal(world().ride.getOff('east'), false, 'not in a taxi: nothing to get out of');
});

test('issue 1882: a stop said by its name, and 「我要下車」, without the AI: the same steps as the AI writes', async () => {
  const { parseLevelPhrase, levelCalled, TAXI_STOPS, checkTool, describeTool, COACH_TOOLS } = await import('../src/coach/talk/coach-tools.js'), { LEVELS } = await import('../src/levels/index.js'), levels = LEVELS.map((l, i) => ({ number: i + 1, name: l.name }));
  assert.deepEqual(TAXI_STOPS, Object.fromEntries(Object.values(STOPS).map(s => [s.id, s.name])), 'as the signs say'); assert.deepEqual(COACH_TOOLS.find(t => t.name === 'take_taxi').inputSchema.properties.to.enum.toSorted(), Object.keys(STOPS).toSorted());
  const one = said => { assert.equal(parseLevelPhrase(said, levels), null, `${said} is no level`); const s = parseMovement(said); assert.equal(s?.length, 1, said); return s[0]; };
  for (const [said, to] of [['去山頂站', 'hill'], ['坐到南站', 'east'], ['我要去北站', 'west'], ['坐計程車去南站。', 'east'], ['在北站下車', 'west'], ['教練，帶我去山顶站吧', 'hill'], ['南站', 'east']]) assert.deepEqual(one(said), { name: 'take_taxi', arguments: { to } }, said);
  for (const said of ['我要下車', '下車', '下一站下車', '到了，下車吧', '在這裡下車']) assert.equal(one(said).name, 'leave_taxi', said);
  for (const said of ['不要去南站', '不要下車', '南站在哪裡']) assert.equal(parseMovement(said), null, said); assert.ok(levelCalled('山頂', levels), '「去山頂」 is still the tower');
  assert.deepEqual(parseToolLines('take_taxi hill; leave_taxi'), [{ name: 'take_taxi', arguments: { to: 'hill' } }, { name: 'leave_taxi', arguments: {} }]); assert.deepEqual(parseToolLines('take_taxi 三站')[0].arguments, {}); assert.equal(checkTool('take_taxi', { to: 'moon' }), null); assert.equal(describeTool(one('去山頂站')), '坐計程車去山頂站');
});

test('issue 1882: said in the town: a taxi to that stop; in it, out there; 「我要下車」 at the next stop, at once where it stands; not in one, she says so', async () => {
  const { setupPlayMode } = await import('../src/coach/roam/play-mode.js'); let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } }, controls = { target: new THREE.Vector3(), update() {}, addEventListener() {}, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI }, camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4);
    const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls, say() {} }), run = until => { for (let i = 0; i < 9000 && !until(); i++) { now += 33; play.update(.033); } assert.ok(until()); }, say = text => play.run(parseMovement(text), { said: text }), at = () => play.api.ride, near = id => Math.hypot(play.state.x - STOPS[id].x, play.state.z - STOPS[id].z) < 1.5;
    play.setMode(true); play.place(STOPS.east.x - 4, STOPS.east.z);
    assert.match(say('我要下車'), /沒有在坐計程車/); assert.match(say('去山頂站'), /到南站坐計程車，去山頂站/); assert.match(say('我要下車'), /不坐了/); assert.equal(at(), null); run(() => !play.state.busy);
    say('去山頂站'); run(() => at()?.phase === 'ride'); assert.match(say('坐到北站'), /北站下車/); assert.equal(at().off, 'west', 'in it: another stop'); run(() => !at()); run(() => near('west'));
    assert.match(say('去北站'), /走去北站/); assert.equal(at(), null, 'the stop beside her: on foot'); run(() => !play.state.busy);
    say('坐計程車'); run(() => at()?.phase === 'ride'); const next = at().to; assert.match(say('我要下車'), new RegExp(`${STOPS[next].name}下車`)); assert.equal(at().off, next); run(() => !at()); run(() => near(next));
    say('坐計程車'); run(() => at()?.phase === 'halt'); say('我要下車'); assert.equal(at().phase, 'out', 'it stands there: out at once');
  } finally { globalThis.performance = real; }
});

// While she gets in, the ride's next stop is already the one after: 「我要下車」 took her there.
test('issue 1882: 「我要下車」 while she gets in: out where the taxi stands; still at its door: back to the kerb, not a ride', async () => {
  const { setupPlayMode } = await import('../src/coach/roam/play-mode.js'), { checkTool } = await import('../src/coach/talk/coach-tools.js');
  let now = 0; const real = globalThis.performance; globalThis.performance = { now: () => now };
  try {
    const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } }, camera = new THREE.PerspectiveCamera(), controls = { target: new THREE.Vector3(), update() {}, addEventListener() {} }; camera.position.set(0, 1.4, 4);
    const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls }), at = () => play.api.ride, run = until => { for (let i = 0; i < 9000 && !until(); i++) { now += 33; play.update(.033); } assert.ok(until()); };
    play.setMode(true);
    for (const id of ['east', 'west', 'hill']) for (const phase of ['door', 'in']) {
      const stop = STOPS[id]; play.place(stop.x, stop.z); play.run([checkTool('take_taxi')]); run(() => at()?.phase === phase); assert.equal(at().from, id); assert.notEqual(at().to, id);
      const text = play.run([checkTool('leave_taxi')]); assert.match(text, phase === 'door' ? /不坐了/ : new RegExp(`${stop.name}下車`)); const t0 = now; run(() => !at() && !play.state.busy);
      assert.ok(now - t0 < 8000, `${id}, ${phase}: ${(now - t0) / 1000} s`); assert.ok(Math.hypot(play.state.x - stop.x, play.state.z - stop.z) < .1, `${id}, ${phase}`);
    }
  } finally { globalThis.performance = real; }
});
