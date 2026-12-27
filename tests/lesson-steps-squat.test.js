// 深蹲: her feet stay where they stand (issue 2627). Beside lesson-steps.test.js: each loads the three coaches, and one file has 8 s.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const COACHES = { Luna: 'public/models/luna-v2.glb', 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' };
const at = (model, bone) => position(model, bone);

// Her ankles went from 57 cm apart to 44, 49 and 21 with the soles on the mat, and the second squat began with the feet together:
// whoever follows her pulls the feet in under load.
test('issue 2627: 深蹲: from the stance to the last time she is up her feet stay where they are, on all three coaches; only then she steps in', async () => {
  for (const [who, file] of Object.entries(COACHES)) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model), apart = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return at(model, 'LeftFoot').distanceTo(at(model, 'RightFoot')); };
    for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) {
      const { guidance, duration } = ALL_LESSONS[id], [last, says] = guidance.at(-1), together = apart(id, 0), stance = apart(id, 3); assert.match(says, /雙腳收回/, id);
      let least = stance, most = stance; for (let t = 3; t <= last; t += .25) { const d = apart(id, t); least = Math.min(least, d); most = Math.max(most, d); }
      assert.ok(most - least < .02, `${who} ${id}: the ankles are ${(least * 100).toFixed(1)} to ${(most * 100).toFixed(1)} cm apart`);
      assert.ok(stance > together + .15 && Math.abs(apart(id, duration) - together) < .01, `${who} ${id}: apart for the squat, together at the end`);
    }
  }
});
test('issue 2627: 深蹲: her toes point out 「微微朝外」 before she goes down, and no foot turns on the mat from then until she steps in, on all three coaches', async () => {
  for (const [who, file] of Object.entries(COACHES)) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model), foot = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return ['Left', 'Right'].map((s) => { const a = at(model, `${s}Foot`), b = at(model, `${s}ToeBase`), out = (s === 'Left' ? 1 : -1) * (b.x - a.x); return { ball: b, toes: Math.atan2(out, b.z - a.z) * 180 / Math.PI }; }); };
    for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) {
      const [last] = ALL_LESSONS[id].guidance.at(-1), stance = foot(id, 3); stance.forEach((s) => assert.ok(s.toes > 10 && s.toes < 25, `${who} ${id}: toes ${s.toes.toFixed(0)}° out`));
      for (let t = 3; t <= last; t += .25) foot(id, t).forEach((s, i) => assert.ok(Math.abs(s.toes - stance[i].toes) < 3 && s.ball.distanceTo(stance[i].ball) < .02, `${who} ${id} ${t} s: toes ${s.toes.toFixed(0)}°, the ball ${(s.ball.distanceTo(stance[i].ball) * 100).toFixed(1)} cm from where it stood`));
    }
  }
});
