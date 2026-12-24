// She goes into a hold and out of it without a hop (issue 2150): her weight, once between her feet, needs no lean, so passing the middle of her
// feet moves nothing; both feet of a wide stance are on the floor before 三角式 tilts, and no foot moves when the tilt begins or ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const BONES = ['Hips', 'Head', 'LeftFoot', 'RightFoot'], coach = async (path) => { const model = await loadCharacter(path), pose = prepareStandingCoach(model); return (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return BONES.map((b) => position(model, b)); }; };
const luna = await coach('public/models/luna-v2.glb'), orange = await coach('public/coaches/orange.glb');
test('issue 2150: her hips, head and feet do not hop into or out of a squat, a fold or 三角式', () => {
  const bad = [];
  for (const at of [luna, orange]) for (const [id, ...times] of [['y1-squat', 8.92, 17.15], ['y1-fold', 8.5, 36.8], ['wide-fold', 5.72, 32.53], ['y1-triangle', 3.02, 35.5, 67.36]]) for (const mid of times) {
    let was = null, step = null; for (let i = -12; i <= 12; i++) { const now = at(id, mid + i / 60), next = was && now.map((p, n) => p.clone().sub(was[n]));
      if (step) next.forEach((s, n) => { const cm = s.distanceTo(step[n]) * 100; if (cm > 1) bad.push(`${at === luna ? 'Luna' : '阿橘'} ${id} ${(mid + i / 60).toFixed(2)} s ${BONES[n]} ${cm.toFixed(1)} cm`); }); step = next; was = now; }
  }
  assert.deepEqual(bad, []);
});
test('issue 2150: in a wide stance both feet are as high over the floor', () => {
  const [, , left, right] = luna('y1-triangle', 2.9); assert.ok(Math.abs(left.y - right.y) < .003, `${((left.y - right.y) * 100).toFixed(1)} cm`);
});
test('issue 2150: her sway while she stands fades as a pose begins and comes back as it ends: no foot jumps', async () => {
  const model = await loadCharacter('public/models/luna-v2.glb'); let clock = 0; const pose = prepareStandingCoach(model, { life: () => clock }), bad = [];
  for (const [id, mid] of [['star', .08], ['star', 20], ['wide-fold', 0.1], ['y1-fold', 5], ['y1-warrior-1', .1], ['y1-triangle', .1]]) for (const phase of [1, 5]) {
    let was = null; for (let i = -30; i <= 30; i++) { const t = Math.max(0, mid + i / 60); clock = phase + i / 60; pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true);
      const now = ['LeftFoot', 'RightFoot'].map((b) => position(model, b)); now.forEach((p, n) => { const cm = was ? p.distanceTo(was[n]) * 100 : 0; if (cm > .8) bad.push(`${id} ${t.toFixed(2)} s ${n} ${cm.toFixed(1)} cm`); }); was = now; }
  }
  assert.deepEqual(bad, []);
});
