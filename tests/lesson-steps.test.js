// What she says, she does, on the way into a pose and out of it (issue 2137).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter, position } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt, motionAt } from '../src/coach/lesson/course.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const COACHES = { Luna: 'public/models/luna-v2.glb', 阿中: 'public/coaches/man.glb', 阿橘: 'public/coaches/orange.glb' };
const at = (model, bone) => position(model, bone);

test('issue 2137: 戰士一式, 戰士二式, both sides: she steps while she says so, and only then bends her front knee', async () => {
  for (const [who, file] of Object.entries(COACHES)) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model), apart = (id, t) => { pose(t, id, coachMotionAt(id, t)); model.updateMatrixWorld(true); return at(model, 'LeftFoot').distanceTo(at(model, 'RightFoot')); };
    for (const id of ['y1-warrior-1', 'y1-warrior-2']) {
      const { guidance, holds } = ALL_LESSONS[id], says = guidance.filter(([, text]) => /一大步|往前/.test(text)); assert.equal(says.length, 2, `${id}: a step to each side`);
      for (const [t] of says) { const hold = holds.find(([from]) => from > t), full = apart(id, (hold[0] + hold[1]) / 2), stood = apart(id, 0), step = apart(id, t + 2.8); assert.ok(step - stood > (full - stood) * .5, `${who} ${id} ${t} s: her feet are ${(step * 100).toFixed(0)} cm apart after the step, ${(full * 100).toFixed(0)} in the pose`); }
    }
  }
});

test('issue 2137: rising from a forward fold her hands stay on her legs until she is nearly upright (「雙手扶大腿」)', async () => {
  const line = new THREE.Line3(), q = new THREE.Vector3();
  for (const [who, file] of Object.entries(COACHES)) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model);
    for (const id of ['y1-fold', 'y1-deep-fold']) { let seen = 0;
      for (let t = .1; t < ALL_LESSONS[id].duration; t += .05) {
        const motion = coachMotionAt(id, t); if (motion.fold < .7 || motion.fold > 1.4 || coachMotionAt(id, t - .1).fold <= motion.fold) continue; seen++; pose(t, id, motion); model.updateMatrixWorld(true);
        const hand = at(model, 'LeftHand'), away = Math.min(...[['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot']].map(([a, b]) => line.set(at(model, a), at(model, b)).closestPointToPoint(hand, true, q).distanceTo(hand)));
        assert.ok(away < .19, `${who} ${id} ${t.toFixed(1)} s: her hand is ${(away * 100).toFixed(0)} cm from the middle of her leg`);
      }
      assert.ok(seen > 3); }
  }
});

test('issue 2137: 戰士二式: when her feet have stepped apart her hands are beside her thighs, not in them', async () => {
  const line = new THREE.Line3(), q = new THREE.Vector3();
  for (const [who, file] of Object.entries(COACHES)) {
    const model = await loadCharacter(file), pose = prepareStandingCoach(model); pose(2.8, 'y1-warrior-2', coachMotionAt('y1-warrior-2', 2.8)); model.updateMatrixWorld(true);
    for (const side of ['Left', 'Right']) { const hand = at(model, `${side}Hand`), away = line.set(at(model, `${side}UpLeg`), at(model, `${side}Leg`)).closestPointToPoint(hand, true, q).distanceTo(hand); assert.ok(away > .2, `${who} ${side}: the wrist is ${(away * 100).toFixed(0)} cm from the middle of the thigh`); }
  }
});

// She says 「吸氣，雙手平舉；吐氣，轉」 and turned 14 degrees with her arms a third of the way up: whoever copies her turns breathing in.
test('issue 2629: 扭轉 and 戰士一式 on both sides: the arms are where they go before the chest turns or the front knee bends', () => {
  const deg = 180 / Math.PI, full = { 'y1-twist': 88, 'y1-twist-both': 88, 'y1-twist-deep': 88, 'y1-warrior-1': 166 };
  for (const [id, up] of Object.entries(full)) {
    const l = ALL_LESSONS[id], step = m => m.lunge?.stride || 0; assert.equal(l.holds.length, 2, id);
    for (const [start] of l.holds) for (let t = start - 6; t <= start; t += .1) {
      const m = motionAt(id, t), ready = step(motionAt(id, start - 5.9)), arm = Math.min(m.left.arm, m.right.arm) * deg;
      if (Math.abs(m.twist || 0) * deg > 2 || step(m) - ready > .02) assert.ok(arm > up - 2, `${id} ${t.toFixed(1)} s: arms at ${arm.toFixed(0)}°`);
    }
    assert.ok(Math.abs(motionAt(id, l.holds[0][0]).twist || 0) * deg > 40 || step(motionAt(id, l.holds[0][0])) > .8, `${id}: she gets there`);
  }
});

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
