// #1648: in 嬰兒式 her forehead went 6 cm into the mat and in 眼鏡蛇式 her chest 5 cm (tests/slow/mat.test.js, red from v0.19.76):
// the floor's table put the flesh a fixed way under each joint. The trunk and head now rest on their own skin (body/mass.js SKIN).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { SKIN, SKIN_MARK } from '../src/coach/body/mass.js';
import { ALL_LESSONS } from '../src/courses/index.js';

test('issue 1648: the trunk and head carry their skin points; child and cobra stay out of the mat, by her whole skin', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  for (const name of SKIN) { let n = 0; model.traverse((o) => { if (o.isBone && o.name.endsWith(name)) n = o.children.filter((c) => c.name === SKIN_MARK).length; }); assert.ok(n >= 20, `${name}: ${n} skin points`); }
  for (const [id, t] of [['y1-child', 34], ['y1-child', 22], ['y1-cobra', 17], ['y1-cobra', 29]]) {
    pose(t, id, ALL_LESSONS[id].motion(t));
    const low = new THREE.Box3().setFromObject(model, true).min.y;
    assert.ok(low > -.03 && low < .03, `${id} ${t}s: lowest skin ${low.toFixed(3)} m, on the mat`);
  }
});
