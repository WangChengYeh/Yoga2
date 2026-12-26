import test from 'node:test';
import assert from 'node:assert/strict';
import { readyCoach } from './character.js';
import { coachMotionAt } from '../../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../../src/courses/index.js';
import { gravity, EDGE, floorUnder } from './gravity.js';

// 地心引力檢查 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」「有些都漂浮半空中！」, #1496): every lesson, every half
// second, moving or holding: something rests on the floor, nothing goes into it, and her weight is over what touches it.
/** part 0 or 1: every other lesson, each part a file of its own. */
export const gravityHolds = (part) => test(`issue 1496 gravity: every lesson, every half second, rests on the floor with her weight over it (${part + 1}/2)`, async () => {
  const { model, pose } = await readyCoach();
  const floor = floorUnder(model), bad = [];
  for (const l of Object.values(ALL_LESSONS).filter((_, i) => i % 2 === part)) for (let t = 0; t <= l.duration; t += .5) {
    pose(t, l.id, coachMotionAt(l.id, t)); const g = gravity(model, floor);
    if (g.lowest > .03) bad.push(`${l.id} ${t}s floats ${g.lowest.toFixed(2)} m`);
    else if (g.lowest < -.01) bad.push(`${l.id} ${t}s goes ${(-g.lowest).toFixed(2)} m into the floor`);
    else if (g.off > EDGE) bad.push(`${l.id} ${t}s weight ${g.off.toFixed(2)} m outside ${g.touching.join(',')}`);
  }
  assert.deepEqual(bad, []);
});
