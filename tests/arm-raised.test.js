// Issue 1544 「手臂粗細怪怪的」 (晨光山式 on the iPhone): arms raised, the upper arm is even from shoulder to elbow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { raisedArm } from './helpers/arm-raised.js';
import { armWidth } from './helpers/arm-width.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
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

// The person's photos (#1544): arms straight up, the shoulders rise beside the jaw and the arms stand by the head.
test('Luna: arms straight up, the shoulder joints end 2.5 to 5 cm under the head joint', async () => {
  const THREE = await import('three');
  const model = await loadCharacter(), pose = prepareStandingCoach(model);
  pose(9.4, 'reach'); model.updateMatrixWorld(true);
  const y = (n) => { let b; model.traverse((o) => { if (o.isBone && o.name.endsWith(n) && (!b || o.name.length < b.name.length)) b = o; }); return b.getWorldPosition(new THREE.Vector3()).y; };
  for (const side of ['Left', 'Right']) { const under = y('Head') - y(side + 'Arm'); assert.ok(under > .025 && under < .05, `${side}: ${(under * 100).toFixed(1)} cm under the head joint`); }
});

test('issue 2076: 阿中 and 阿橘, arms straight up: only the bulk each has by the shoulder goes, so the upper arm does not thin out there', async () => {
  for (const [name, path, keeps] of [['阿中', 'public/coaches/man.glb', .66], ['阿橘', 'public/coaches/orange.glb', .72]]) {
    const model = await loadCharacter(path), pose = prepareStandingCoach(model), show = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); }; show('cactus', 0); const width = armWidth(model);
    for (const [id, t] of [['reach', 6.3], ['side', 8.3], ['y1-tree', 34.3], ['y1-warrior-1', 6.7]]) { show(id, t); for (const [side, w] of Object.entries(width())) assert.ok(w > keeps, `${name} ${id} ${t} s: the ${side} upper arm is ${w.toFixed(2)} of its hanging width`); }
  }
});
