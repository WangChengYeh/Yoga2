import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { floorUnder } from './helpers/gravity.js';
// issue 1606: the rig's gravity check; the rest is in tests/rig.test.js, tests/rig-2.test.js and tests/rig-legs.test.js (each under the 5 s limit).

// 地心引力檢查 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」「有些都漂浮半空中！」, #1496): every lesson, every half
// second, moving or holding: something rests on the floor, nothing goes into it, and her weight is over what touches it.
test('issue 1496 gravity: every lesson, every half second, rests on the floor with her weight over it', async () => {
  const { gravity, EDGE } = await import('./helpers/gravity.js');
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const floor = floorUnder(model), bad = [];
  for (const l of Object.values(ALL_LESSONS)) for (let t = 0; t <= l.duration; t += .5) {
    pose(t, l.id, coachMotionAt(l.id, t)); const g = gravity(model, floor);
    if (g.lowest > .03) bad.push(`${l.id} ${t}s floats ${g.lowest.toFixed(2)} m`);
    else if (g.lowest < -.01) bad.push(`${l.id} ${t}s goes ${(-g.lowest).toFixed(2)} m into the floor`);
    else if (g.off > EDGE) bad.push(`${l.id} ${t}s weight ${g.off.toFixed(2)} m outside ${g.touching.join(',')}`);
  }
  assert.deepEqual(bad, []);
});
