// Sample both transitions as well as the holds checked by validate_legs.mjs.
// Same contact estimator and limit as the Luna case in tests/tree-pose.test.js.
import assert from 'node:assert/strict';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { treeFoot } from '../../../tests/helpers/tree-foot.js';
import { coachMotionAt } from '../../../src/coach/lesson/course.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';

// In tenths of a second. At the change of feet, sample both sides.
const ranges = [[30, 70, 'right'], [270, 300, 'right'], [300, 340, 'left'], [540, 570, 'left']];
const paths = process.argv.slice(2);
assert.ok(paths.length, 'Supply at least one Luna GLB');
for (const path of paths) {
  const model = await loadCharacter(path);
  const pose = prepareStandingCoach(model);
  console.log(path);
  for (const [start, end, side] of ranges) {
    let worst = -Infinity, time;
    for (let tick = start; tick <= end; tick++) {
      const t = tick / 10;
      pose(t, 'y1-tree', coachMotionAt('y1-tree', t));
      const mm = treeFoot(model, side).inside * 1000;
      assert.ok(Number.isFinite(mm), `${side} at ${t} s has no contact measurement`);
      if (mm > worst) { worst = mm; time = t; }
    }
    console.log(`${side}, ${start / 10}–${end / 10} s, ${end - start + 1} samples, max ${worst.toFixed(1)} mm at ${time} s`);
    assert.ok(worst < 26, `${time} s exceeds Luna's tree-foot limit`);
  }
}
