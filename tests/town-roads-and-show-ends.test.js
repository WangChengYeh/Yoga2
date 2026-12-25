// The one-lane road up the hill, walks that are spoken, and the place under her as a show ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCar, CAR, CAR_LOOP, STOP_AT, TOP_STOP } from '../src/coach/roam/play-car.js';
import { createPlayCoach } from '../src/coach/roam/play-motion.js';
import { checkTool } from '../src/coach/talk/coach-tools.js';
import { inHouse, gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';
import { ROAD_UP, HILL } from '../src/coach/roam/hill.js';
import { levelFlow, her, standing, wall, front, showOn } from './helpers/level-flow.js';

const side = (p, a, b) => [p.x + Math.sin(p.heading) * a + Math.cos(p.heading) * b, p.z + Math.cos(p.heading) * a - Math.sin(p.heading) * b];
const inIt = (p, [x, z]) => { const dx = x - p.x, dz = z - p.z, s = Math.sin(p.heading), c = Math.cos(p.heading); return Math.abs(dx * s + dz * c) < CAR.l / 2 && Math.abs(dx * c - dz * s) < CAR.w / 2; };
const touching = (a, b) => [[a, b], [b, a]].some(([p, q]) => [-1, 0, 1].some(i => [-1, 1].some(j => inIt(q, side(p, i * CAR.l / 2, j * CAR.w / 2)))));

test('issue 2432: three taxis sent about for hours never stand nose to nose on the hill road, and never touch', () => {
  let seed = 20261226; const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32, dt = 1 / 15;
  for (let run = 0; run < 6; run++) {
    const cars = [0, 1, 2].map(i => createCar({ start: i * CAR_LOOP / 3 })), stood = [0, 0, 0], rest = [0, 0, 0];
    for (let t = 0; t < 900; t += dt) {
      cars.forEach((car, i) => {
        if (car.arrived) { if ((rest[i] += dt) > 6) { rest[i] = 0; car.free(); } } else if (!car.busy && random() < .006) car.drive({ to: random() < .6 ? TOP_STOP : STOP_AT(random() < .5 ? -1 : 1, -13), top: random() < .5 ? 4.5 : 9 });
        const now = car.update(dt, null, cars.filter(o => o !== car).map(o => o.state)); stood[i] = now.speed < .01 && !car.arrived ? stood[i] + dt : 0;
        assert.ok(stood[i] < 60, `run ${run}, ${t | 0} s: ${JSON.stringify(cars.map(c => [c.state.on, c.state.s]))}`);
      });
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(!touching(cars[a].state, cars[b].state), `run ${run}, ${t | 0} s: ${a} and ${b} touch`);
    }
  }
});

test('issue 2432: a walk that is spoken never goes farther than was said, nor into a house', () => {
  const road = Array.from({ length: 20 }, (_, i) => { const p = ROAD_UP.at(3 + i * 3); return [p.x, p.z, p.heading]; });
  for (const [x, z, heading] of [...road, ...gateSpots(GATES_PER_MAP).map(s => [...(s.out || [s.x, s.z]), 0]), [HILL.mid.x, HILL.mid.z, 0], [0, 0, 0]]) for (const direction of ['left', 'right', 'forward', 'backward', 'north', 'south', 'east', 'west']) for (const cm of [300, 800]) {
    const coach = createPlayCoach(); coach.place(x, z, heading); coach.run([checkTool('walk', { direction, distance_cm: cm })]);
    for (let t = 0; t < 20 && (t < .1 || coach.state.busy); t += .1) { coach.update(.1); assert.ok(!inHouse(coach.state.x, coach.state.z), `${x},${z} ${direction}: in a house`); }
    const far = Math.hypot(coach.state.x - x, coach.state.z - z); assert.ok(far > .05 && far <= cm / 100 + .01, `${x},${z} ${direction} ${cm} cm: ${far} m`);
  }
  const coach = createPlayCoach(); coach.run([checkTool('walk', { direction: 'south', distance_cm: 300 })]); for (let i = 0; i < 100; i++) coach.update(.1); assert.ok(Math.abs(Math.hypot(coach.state.x, coach.state.z) - 3) < .01, 'nothing in the way: all of it');
});

test('issue 2427: the place under her does not jump as a show ends, also when the show puts its place back on the way out', async () => {
  const mat = { x: -2.2, z: 5.96 };
  for (const back of [false, true]) {
    const group = new THREE.Group(), coach = her(), still = standing()('x').default;
    const show = id => ({ default: { ...still, id, build: async at => { group.position.set(0, 0, 0); return { ...await still.build(at), dispose() { if (back) group.position.set(-mat.x, 0, -mat.z); } }; } } }); // as beach.js and fighter.js do
    const t = levelFlow({ show, getCoach: () => coach, practiceView: () => front, venue: () => ({ default: { build: async () => ({ ...wall, group, mat }) } }) });
    try {
      await showOn(t); t.step(.05); const hips = coach.model.getObjectByName('Hips').getWorldPosition(new THREE.Vector3()), under = hips.sub(group.position);
      t.flow.dispatch({ type: 'skip' }); assert.equal(t.flow.state.phase, 'lesson');
      assert.ok(Math.hypot(-group.position.x - under.x, -group.position.z - under.z) < .05, `${back}: ${group.position.toArray()} for ${under.toArray()}`);
    } finally { t.end(); }
  }
});
