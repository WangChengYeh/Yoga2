// Standing, she is upright, her weight a little before her ankles, not on the heels (地心引力, issues 1496 and 2941; the numbers and where they are
// from: docs/POSE_REVIEW.md 「站姿的重心」): the line from the ankles to the shoulders goes about 2 degrees forward, 2.5 ± 1.3 on women. Each coach
// by the coach's own foot.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { skinLow } from '../src/coach/body/mass.js';
import { simulate } from '../src/coach/body/simulator.js';
import { gravity, floorUnder } from './helpers/gravity.js';

const bone = (model, n) => { let o; model.traverse((x) => { if (x.isBone && x.name.endsWith(n)) o = x; }); return o; };
/** How far the left foot's skin reaches behind the ankle and before it, at rest. */
function footOf(model) {
  model.updateMatrixWorld(true); const ankle = position(model, 'LeftFoot').z, mine = new Set(), v = new THREE.Vector3(); let heel = 0, tip = 0; bone(model, 'LeftFoot').traverse((o) => mine.add(o));
  model.traverse((m) => { if (!m.isSkinnedMesh) return; const { position: p, skinIndex, skinWeight } = m.geometry.attributes;
    for (let i = 0; i < p.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c;
      if (!mine.has(m.skeleton.bones[skinIndex.getComponent(i, k)])) continue; const z = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).z - ankle; heel = Math.max(heel, -z); tip = Math.max(tip, z); } });
  return { heel, tip };
}
for (const [name, path] of [['Luna', undefined], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`issue 1496: ${name}, standing, is upright, the weight a little before the ankles`, async () => {
  const model = await loadCharacter(path), { heel, tip } = footOf(model), pose = prepareStandingCoach(model), floor = floorUnder(model), at = (b) => position(model, b).toArray(), off = []; at.skin = (n) => skinLow(bone(model, n));
  let seen = 0;
  for (const l of Object.values(ALL_LESSONS)) for (const t of [0, ...l.holds.map(([a, b]) => (a + b) / 2)]) { const motion = coachMotionAt(l.id, t); if (motion.floor?.on) continue;
    pose(t, l.id, motion); const [a, b] = ['LeftFoot', 'RightFoot'].map((n) => position(model, n)); if (Math.abs(a.z - b.z) > .03 || Math.abs(a.y - b.y) > .02 || motion.feet?.left || motion.feet?.right) continue; // both feet side by side, looking ahead
    seen++; const share = (gravity(model, floor).com.z - (a.z + b.z) / 2 + heel) / (heel + tip); const least = /squat/.test(l.id) && t ? .35 : .25; if (share < least || share > .6) off.push(`${l.id} ${t} s: ${(share * 100).toFixed(0)} %`); }
  assert.ok(seen > 30, `${seen} poses`); assert.deepEqual(off, []);
  for (const id of ['reach', 'y1-mountain', 'open', 'reach-behind']) { const l = ALL_LESSONS[id], t = (l.holds[0][0] + l.holds[0][1]) / 2; for (const time of [0, t]) { pose(time, id, coachMotionAt(id, time)); const mid = (n) => position(model, `Left${n}`).add(position(model, `Right${n}`)).multiplyScalar(.5), foot = mid('Foot'), top = mid('Arm'), lean = Math.atan2(top.z - foot.z, top.y - foot.y) * 180 / Math.PI; assert.ok(lean > 1 && lean < 3, `${id} ${time} s: leans ${lean.toFixed(1)} degrees`); } }
  // So the calves hold her, as in people, not the front of the shins; and she stands upright, from the pelvis up.
  for (const id of ['y1-mountain', 'open']) { const l = ALL_LESSONS[id], t = (l.holds[0][0] + l.holds[0][1]) / 2; pose(t, id, coachMotionAt(id, t));
    if (name === 'Luna') { const { muscles } = simulate(at, { floor, weightKg: 55 }); assert.ok(muscles.some((m) => m.muscle === '小腿後側') && !muscles.some((m) => m.muscle === '脛前肌'), `${id}: ${muscles.map((m) => m.muscle)}`); } }
  pose(20, 'y1-mountain', coachMotionAt('y1-mountain', 20)); const [hips, neck] = ['Hips', 'Neck'].map((n) => position(model, n)); assert.ok(Math.abs(neck.z - hips.z) < .06, `her neck ${((neck.z - hips.z) * 100).toFixed(1)} cm before her hips`);
});
