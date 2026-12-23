// 樹式, judged as one sees it (issue 2060, the person: 「樹式的姿勢很差」): the checks before it took one point of the foot near the thigh for a foot laid on it,
// looked at Luna alone, and at neither her pelvis, her trunk nor her arms. Played as the page plays it. Sources: Yoga Journal, Tree Pose (the sole on the inner thigh, the pelvis level, the weight over the standing foot).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { treePose } from './helpers/tree-pose.js';
import { treeFoot } from './helpers/tree-foot.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

// 阿橘's foot is nearly as long as his thigh: his heel is up in the soft groin.
const coaches = { Luna: [undefined, 1.6], 阿中: ['public/coaches/man.glb', 1.6], 阿橘: ['public/coaches/orange.glb', 5.5] };
for (const [name, [path, soft]] of Object.entries(coaches)) test(`issue 2060: ${name}, 樹式: the whole sole on the thigh, the pelvis level, the trunk upright, both arms alike`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-tree'];
  for (const [from, to] of l.holds) for (const t of [from + 1, (from + to) / 2, to - 1]) { const motion = coachMotionAt(l.id, t); pose(t, l.id, motion);
    const p = treePose(model, motion.tree.left > .5 ? 'left' : 'right'), say = `${t} s: ${JSON.stringify(p)}`;
    for (const gap of p.sole) assert.ok(gap < 1.2 && gap > -soft, `the sole, heel to toes, cm from the thigh; ${say}`);
    assert.ok(p.pelvis < 1.5, `pelvis; ${say}`); assert.ok(p.trunk < 2, `trunk; ${say}`); assert.ok(Math.abs(p.arms[0] - p.arms[1]) < 2, `arms; ${say}`); }
});
test('issue 2060: 樹式, the foot goes up and comes down a step at a time, and she never leans on the way', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-tree']; let was = null;
  const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  for (let t = 0; t <= l.duration; t += .1) { pose(t, l.id, coachMotionAt(l.id, t)); model.updateMatrixWorld(true); const now = ['LeftFoot', 'RightFoot', 'Hips', 'Head'].map((n) => bones[n].matrixWorld.elements.slice(12, 15));
    if (was) now.forEach((p, i) => { const by = Math.hypot(...p.map((x, k) => x - was[i][k])); assert.ok(by < (i < 2 ? .13 : .05), `${t.toFixed(1)} s: ${['left foot', 'right foot', 'hips', 'head'][i]} ${(by * 100).toFixed(1)} cm in a tenth of a second`); });
    const lean = Math.abs(now[3][0] - now[2][0]); assert.ok(lean < .02, `${t.toFixed(1)} s: her head ${(lean * 100).toFixed(1)} cm beside her hips`); was = now; }
});
for (const [name, [path, soft]] of Object.entries(coaches)) test(`issue 2060: ${name}, 樹式: on its way up and down the foot slides beside the standing leg, not through it`, async () => {
  const model = await loadCharacter(path), pose = prepareStandingCoach(model), l = ALL_LESSONS['y1-tree'];
  for (const t of [4.2, 4.7, 5.2, 5.6, 6, 6.5, 28.6, 29.2, 32, 33]) { const motion = coachMotionAt(l.id, t); pose(t, l.id, motion); const { inside } = treeFoot(model, motion.tree.left > motion.tree.right ? 'left' : 'right'); assert.ok(inside * 100 < soft + 1, `${t} s: ${(inside * 100).toFixed(1)} cm in the standing leg`); }
});
