// 手後背接觸 as the page plays it (issue 2042); the arms' turning itself: tests/arm-turns.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const find = (model, name) => { let b; model.traverse((o) => { if (o.isBone && o.name === name) b = o; }); return b; };
const coaches = { Luna: undefined, 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' }; // only Luna has finger bones, which say where a palm faces

// Played as the page plays it: her arms lag behind the lesson's own motion, and on the way down the elbow's crease comes to lie straight behind.
for (const [name, path] of Object.entries(coaches)) test(`issue 2042: ${name}, 手後背接觸, on the way down too: no arm flips about itself between two frames`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), l = ALL_LESSONS['reach-behind'], q = new THREE.Quaternion(), was = {};
  const bones = ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map((n) => find(model, n));
  const still = (t) => l.holds.some(([from, to]) => t > from + 2 && t < to - 2); // in the middle of a hold nothing turns, and each frame takes time
  for (let t = 0; t <= l.duration; t += 1 / 30) { if (still(t)) continue; pose(t, l.id, coachMotionAt(l.id, t)); model.updateMatrixWorld(true);
    for (const b of bones) { b.getWorldQuaternion(q); const by = was[b.name] ? q.angleTo(was[b.name]) * 180 / Math.PI : 0; assert.ok(by < (/Fore/.test(b.name) ? 20 : 15), `${b.name} ${t.toFixed(2)} s: ${by.toFixed(0)}° in one frame`); was[b.name] = q.clone(); } }
});
