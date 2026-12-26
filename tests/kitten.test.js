// The kittens (the person, 2026-12-16: 「放幾隻小貓在房內、街道」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { kitten, kittens, along } from '../src/show-kit/kitten.js';
import { TOWN_KITTENS, HALL_KITTENS } from '../src/coach/roam/play-kittens.js';
import { TOWN, BLOCKS, gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';
import { ROAD } from '../src/coach/roam/road.js';
import * as THREE from 'three';

test('each kitten stands on the ground, is light for a phone, and moves without breaking', () => {
  for (const doing of ['sit', 'walk', 'sleep']) {
    const k = kitten({ doing }); let points = 0, calls = 0; for (const s of [0, 1.3, 9]) k.update(s);
    k.group.traverse(o => { if (o.isMesh) { calls++; points += o.geometry.attributes.position.count; for (const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v)); } });
    const box = new THREE.Box3().setFromObject(k.group, true); assert.ok(box.min.y > -.03 && box.min.y < .03, `${doing} ${box.min.y}`); assert.ok(box.max.y < .6);
    assert.ok(calls <= 10, `${doing} ${calls}`); assert.ok(points < 12000, `${doing} ${points}`);
  }
});
test('a walk goes there and back, rests at the ends and never jumps', () => {
  const path = [[0, 0], [2, 0], [2, 2]]; let was = along(path, .5, 0), rested = 0;
  for (let t = .1; t < 60; t += .1) { const p = along(path, .5, t); assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < .06, `${t}`); if (!p.walking) rested++; was = p; }
  assert.ok(rested > 50);
});
test('the town\'s kittens keep off the doors and the car\'s road; the hall\'s keep off the mat', () => {
  const doors = BLOCKS.flatMap(b => gateSpots(GATES_PER_MAP, [], b)).map(s => [s.x, s.z]);
  for (const k of TOWN_KITTENS) for (const [x, , z] of (k.path ? k.path.map(([x, z]) => [x, 0, z]) : [k.at])) { assert.ok(z < ROAD.z - ROAD.width / 2, 'road'); for (const d of doors) assert.ok(Math.hypot(d[0] - x, d[1] - z) > TOWN.reach, `door ${d} ${x},${z}`); }
  for (const k of HALL_KITTENS) for (const at of [k.at, k.down || k.at]) assert.ok(Math.abs(at[0]) > .5 && at[2] < -1.2);
  // On the mat her head is toward +x: nobody sleeps beside it (issue 2150).
  const hall = kittens(HALL_KITTENS), xs = () => hall.spots().map(s => s.x); assert.ok(Math.max(...xs()) > .5); hall.floor(true); assert.ok(Math.max(...xs()) < 0); hall.floor(false); assert.ok(Math.max(...xs()) > .5, 'back when she stands');
  assert.equal(kittens(TOWN_KITTENS).count, TOWN_KITTENS.length);
});

test('somebody looks at one kitten: another that walks waits before it comes between, and goes on afterwards', () => {
  const cats = kittens([{ look: 'cream', doing: 'sit', at: [0, 0, -2] }, { look: 'orange', speed: .7, path: [[-4, -1], [4, -1]] }]), x = () => cats.spots()[1].x; let t = 0;
  const run = s => { for (let i = 0; i < s * 20; i++) cats.update(t += .05); };
  run(1); cats.notice(0, { x: 0, y: 1, z: 0 }); run(12); assert.ok(x() < -.6 && x() > -1.2, `${x()}`); const was = x(); run(2); assert.ok(Math.abs(x() - was) < .05);
  cats.notice(0, null); run(3); assert.ok(x() > 0);
});
test('issue 2150: no cat of the town walks over the spot where she stands as she comes out of the hall, nor along her way down the main street', () => {
  const door = gateSpots(GATES_PER_MAP), cats = TOWN_KITTENS.filter(c => c.path); assert.ok(cats.length > 1);
  for (const c of cats) for (let i = 1; i < c.path.length; i++) for (let k = 0; k <= 1; k += .05) {
    const [a, b] = [c.path[i - 1], c.path[i]], x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k; assert.ok(Math.hypot(x - TOWN.avenues[0], z - TOWN.streets.at(-1)) > .9, `${c.look} over the hall's door`);
    assert.ok(Math.abs(x - TOWN.avenues[0]) > .7, `${c.look} on her way: ${x.toFixed(2)} ${z.toFixed(2)}`); for (const d of door) assert.ok(Math.hypot(x - d.x, z - d.z) > .7, `${c.look} at a door`);
  }
});
