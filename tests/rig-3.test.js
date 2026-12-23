import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
// issue 1606: the rig's gravity check and its bent knees; the rest is in tests/rig.test.js and tests/rig-2.test.js (each under the 5 s limit).

// 地心引力檢查 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」「有些都漂浮半空中！」, #1496): every lesson, every half
// second, moving or holding: something rests on the floor, nothing goes into it, and her weight is over what touches it.
test('issue 1496 gravity: every lesson, every half second, rests on the floor with her weight over it', async () => {
  const { gravity, EDGE } = await import('./helpers/gravity.js');
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const floor = Math.min(position(model, 'LeftToeBase').y, position(model, 'RightToeBase').y) - .02, bad = [];
  for (const l of Object.values(ALL_LESSONS)) for (let t = 0; t <= l.duration; t += .5) {
    pose(t, l.id, l.motion(t)); const g = gravity(model, floor);
    if (g.lowest > .03) bad.push(`${l.id} ${t}s floats ${g.lowest.toFixed(2)} m`);
    else if (g.lowest < -.01) bad.push(`${l.id} ${t}s goes ${(-g.lowest).toFixed(2)} m into the floor`);
    else if (g.off > EDGE) bad.push(`${l.id} ${t}s weight ${g.off.toFixed(2)} m outside ${g.touching.join(',')}`);
  }
  assert.deepEqual(bad, []);
});

// Issue 1822 (the person: 下犬式 on hands and knees, the back of the knee caved in, the calf as if sunk into the thigh): 7 cm
// from a bent knee the calf and the thigh keep their backs (it had been 0.64–0.79 of the reach at rest: a V toward the bone).
test('issue 1822: a bent knee keeps the backs of the calf and the thigh, no V behind it', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const { kneeBack, kneeBackRest } = await import('./helpers/knee-back.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0));
  const rest = { Left: kneeBackRest(model, 'Left'), Right: kneeBackRest(model, 'Right') };
  for (const [id, t] of [['y1-down-dog', 1], ['y1-down-dog', 4], ['y1-child', 10], ['y1-squat', 10]]) {
    pose(t, id, ALL_LESSONS[id].motion(t));
    for (const side of ['Left', 'Right']) { const k = kneeBack(model, side, rest[side]); assert.ok(k > .8, `${id} ${t} s ${side}: the back of the knee keeps ${k.toFixed(2)}`); }
  }
});

// Issue 1494 (「膝蓋邊的弧度GLB有問題」): a bent knee stays round. The skin in front of the knee, out along the bend's
// corner, keeps the knee's depth at rest (it had sunk to 0.7 at a right angle and 0.5 in a squat: a flat corner).
test('issue 1494: a bent knee keeps its round front', async () => {
  const { ALL_LESSONS } = await import('../src/courses/index.js');
  const model = await loadCharacter(); const pose = prepareStandingCoach(model);
  const skin = () => { const out = [], v = new THREE.Vector3(); model.updateMatrixWorld(true); model.traverse((m) => { if (m.isSkinnedMesh) for (let i = 0; i < m.geometry.attributes.position.count; i++) out.push(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone()); }); return out; };
  pose(0, 'y1-mountain', ALL_LESSONS['y1-mountain'].motion(0));
  const K0 = position(model, 'RightLeg'); let rest = 0;
  for (const p of skin()) if (Math.abs(p.y - K0.y) < .015 && Math.abs(p.x - K0.x) < .02) rest = Math.max(rest, p.z - K0.z);
  for (const [id, t] of [['y1-warrior-2', 15], ['y1-squat', 10], ['y1-warrior-1', 10]]) {
    pose(t, id, ALL_LESSONS[id].motion(t));
    const K = position(model, 'RightLeg'), u = position(model, 'RightUpLeg').sub(K).normalize(), d = position(model, 'RightFoot').sub(K).normalize();
    const out = u.clone().add(d).normalize().negate(); let far = 0;
    for (const p of skin()) { const r = p.sub(K); if (r.length() > .12) continue; const a = r.dot(out); if (r.addScaledVector(out, -a).length() < .02) far = Math.max(far, a); }
    assert.ok(far / rest > .9, `${id}: the knee's front keeps ${(far / rest).toFixed(2)} of its depth`);
  }
});
