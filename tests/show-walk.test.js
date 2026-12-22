// Issue 1298 (「點位置就是移動」; the person, 2026-12-20: 「The show stops and she walks over (the show continues after she arrives)」):
// a tap on the floor in a show holds the one pause, she walks there with the shows' own steps, stands, walks back to where the
// show left her, and the pause lets go. The menu opened on the way stops her too.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { asideKeys, reach, createWalkAside, WALK } from '../src/coach/show/walk-aside.js';
import { createShowWalk } from '../src/flow/show-walk.js';
import { createPause } from '../src/flow/pause.js';
import { createShowRig, captureRest } from '../src/coach/show/show-rig.js';
import { loadCharacter } from './helpers/character.js';

const floor = (x, y, z) => ({ point: { x, y, z }, normal: { y: 1 } });
const from = { x: 0, z: 0, on: 0, face: 0 };

test('issue 1298: the walk\'s keys go there and come back to where and how she stood', () => {
  const k = asideKeys({ x: 1, z: 2, on: 0, face: 30 }, { x: 4, z: 6, on: .1 });
  assert.deepEqual([k[0].x, k[0].z, k[0].face], [1, 2, 30]);
  const there = k.find(e => e.x === 4 && e.z === 6); assert.ok(there, 'she gets there'); assert.equal(there.on, .1);
  const last = k.at(-1); assert.deepEqual([last.x, last.z, last.on], [1, 2, 0]); assert.ok(Math.abs(((last.face - 30) % 360 + 360) % 360) < 1e-9, 'facing as she stood');
  for (let i = 1; i < k.length; i++) { const way = Math.hypot(k[i].x - k[i - 1].x, k[i].z - k[i - 1].z), T = k[i].t - k[i - 1].t; assert.ok(T > 0 && way / T <= WALK.speed + 1e-9, 'at a walk'); }
});

test('issue 1298: only a floor of hers is walked to, short of what stands between', () => {
  const open = () => Infinity;
  assert.deepEqual(reach(from, [floor(3, 0, 4)], open), { x: 3, z: 4, on: 0 });
  assert.equal(reach(from, [{ point: { x: 3, y: 1, z: 4 }, normal: { y: 0 } }], open), null, 'a wall');
  assert.equal(reach(from, [floor(3, 1.2, 4)], open), null, 'a table top, a stage: not without jumping');
  assert.equal(reach(from, [], open), null, 'the sky');
  const r = reach(from, [floor(0, 0, 5)], () => 2); assert.ok(Math.abs(r.z - (2 - WALK.clear)) < 1e-9 && r.x === 0, 'stops short of the thing between');
  assert.equal(reach(from, [floor(0, 0, 5)], () => .5), null, 'nowhere to go');
  assert.equal(reach(from, [floor(.2, 0, 0)], open), null, 'where she stands already');
});

test('issue 1298: the one pause is held while she walks, the menu stops her on the way, and the show goes on after', async () => {
  const pause = createPause(), seen = [];
  let resolve; const walk = { done: new Promise(r => { resolve = r; }), hold: on => seen.push(on) };
  const show = { paused: false }; pause.register('levels', { pause: () => { show.paused = true; }, resume: () => { show.paused = false; } });
  const walks = createShowWalk({ pause, start: () => walk });
  assert.equal(walks.tap(0, 0), true); assert.deepEqual(pause.reasons, ['walk']); assert.equal(show.paused, true, 'the show stands still');
  assert.equal(walks.tap(0, 0), false, 'one walk at a time');
  pause.hold('menu'); assert.deepEqual(seen, [true], 'the menu stops her'); pause.release('menu'); assert.deepEqual(seen, [true, false], 'and she goes on');
  resolve(); await walk.done; await null;
  assert.deepEqual(pause.reasons, []); assert.equal(show.paused, false, 'the show goes on'); assert.ok(!pause.parts.includes('show-walk')); assert.equal(walks.walking, false);
  assert.equal(createShowWalk({ pause, start: () => null }).tap(0, 0), false, 'no floor: nothing held'); assert.deepEqual(pause.reasons, []);
});

test('issue 1298: on her bones she walks there and back, step by step, and ends where she began', async () => {
  const model = await loadCharacter(), world = new THREE.Group(), stage = new THREE.Group(); stage.add(model); world.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  let t = 0; const w = createWalkAside({ THREE, rig, from, to: { x: 0, z: 3, on: 0 }, now: () => t });
  const hips = () => rig.where('Hips', new THREE.Vector3()), last = w.keys.at(-1).t; let before = null, far = 0;
  for (t = 0; t <= last * 1000 + 100; t += 100) { if (!w.frame(.5)) break; const h = hips(); if (before) assert.ok(h.distanceTo(before) < .25, `no jump at ${t} ms`); before = h; far = Math.max(far, h.z); }
  assert.ok(far > 2.7, `she got there: ${far.toFixed(2)}`); assert.ok(Math.hypot(before.x, before.z) < .15, `back where she began: ${before.x.toFixed(2)},${before.z.toFixed(2)}`);
  assert.equal(w.over, true); await w.done;
  t = 0; const h2 = createWalkAside({ THREE, rig, from, to: { x: 2, z: 0, on: 0 }, now: () => t }); t = 500; h2.frame(); h2.hold(true); t = 5000; h2.frame(); const held = hips(); t = 9000; h2.frame(); assert.ok(hips().distanceTo(held) < 1e-6, 'held: she stands'); h2.hold(false); h2.cancel(); await h2.done;
});

// issue 1298 (0.19.150 web full test): one frame took 5 s on the software-drawn page; her walk, timed by the wall clock, was over
// at its first frame, the pause let go and the show ran on. Her walk moves on at most MOST_STEP a frame.
test('issue 1298: a page that stands still for seconds does not skip her walk', async () => {
  const { MOST_STEP } = await import('../src/coach/show/walk-aside.js');
  const model = await loadCharacter(), world = new THREE.Group(), stage = new THREE.Group(); stage.add(model); world.add(stage);
  const rig = createShowRig({ model, stage, rest: captureRest(model) }); rig.begin();
  let t = 0; const w = createWalkAside({ THREE, rig, from, to: { x: 0, z: 3, on: 0 }, now: () => t });
  w.frame(); t = 10000; assert.ok(w.frame(), 'a 10 s stall: still walking'); assert.equal(w.over, false);
  let frames = 1; while (w.frame()) { t += 1000; frames++; }
  assert.ok(frames >= w.keys.at(-1).t / MOST_STEP, `she took every step: ${frames} frames`);
  await w.done;
});
