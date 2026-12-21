// Issue 1544 「手臂粗細怪怪的」 (晨光山式 on the iPhone): arms raised, the upper arm is even from shoulder to elbow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { raisedArm } from './helpers/arm-raised.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';

test('Luna: arms raised, the upper arm by the shoulder is not fat (under 1.25 of its width at the elbow; it was 1.44)', async () => {
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  for (const [lesson, time] of [['y1-morning-sun', 12], ['reach', 9.4]]) {
    const arm = raisedArm(model, pose, { lesson, time });
    for (const side of ['Left', 'Right']) {
      assert.ok(arm[side].taper < 1.25, `${lesson} ${side}: widest over elbow ${arm[side].taper}`);
      assert.ok(arm[side].step < 15, `${lesson} ${side}: a step of ${arm[side].step} mm along the arm`);
    }
  }
});

test('Luna: arms down, the slimming does nothing (the upper arm keeps its shape)', async () => {
  const a = await loadCharacter(), b = await loadCharacter(), pose = prepareStandingCoach(a);
  pose(0, 'reach'); a.updateMatrixWorld(true);
  let slim = 0; a.traverse((o) => { if (o.isBone && /ArmSlim$/.test(o.name)) { slim++; assert.deepEqual(o.scale.toArray(), [1, 1, 1]); } });
  assert.equal(slim, 2); assert.ok(b);
});
