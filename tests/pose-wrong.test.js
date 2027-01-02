// The coach is measured against what her references say (tests/pose-references.test.js). Here she does each of them wrong: a check that says yes to that too checks nothing (issue 2665).
import test from 'node:test';
import assert from 'node:assert/strict';
import { coach } from './helpers/floor-contacts.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { checkLesson } from '../src/coach/watch/pose-measure.js';

const { model, pose } = await coach(), D = Math.PI / 180, STILL = ALL_LESSONS['y1-mountain'].motion(0), all = (...list) => m => list.forEach(f => f(m));
const arms = (up, elbow = up) => m => { for (const s of ['left', 'right']) Object.assign(m[s], { arm: up * D, forearm: elbow * D, depth: 0, forearmDepth: 0 }); m.behind = { left: 0, right: 0 }; m.armAngle = up * D; };
const still = m => { Object.assign(m, structuredClone(STILL)); }, stands = more => all(still, m => Object.assign(m, more)), moved = (...steps) => m => { m.adjust = [...(m.adjust || []), ...steps.map(([joint, toward, degrees]) => ({ joint, toward, degrees }))]; };
const sinks = m => m.sideSquat?.left || m.sideSquat?.right, front = m => (sinks(m) ? m.sideSquat.left ? 'left' : 'right' : m.lunge.front), out = m => (front(m) === 'left' ? 'right' : 'left');
const FORWARD = [['left_arm', 'forward', 180], ['right_arm', 'forward', 180]];
/** Each thing done wrong, by what is measured and the side of it that is overstepped. */
const WRONG = {
  'armRaise min': arms(10), 'armRaise max': arms(175), 'armRaiseLow max': arms(120), 'armGap min': arms(20), 'armGap max': arms(90),
  'elbowBend min': m => (m.floor?.on ? moved(...FORWARD, ['left_elbow', 'forward', 180], ['right_elbow', 'forward', 180]) : arms(90))(m), 'elbowBend max': m => (m.floor?.on ? moved(...FORWARD, ['left_elbow', 'back', 160], ['right_elbow', 'back', 160]) : arms(20, 175))(m),
  'trunkForward min': stands({ fold: -20 * D }), 'trunkForward max': stands({ fold: 165 * D }), 'trunkSide min': still, 'trunkSide max': stands({ tilt: 60 * D }),
  'feetWidth min': m => (m.legSpread > .4 ? Object.assign(m, { legSpread: 5 * D }) : moved(['left_hip', 'right', m.knee ? 35 : 10], ['right_hip', 'left', m.knee ? 35 : 10])(m)), 'feetWidth max': m => { m.legSpread = 30 * D; },
  'kneeBend min': still, 'kneeBend max': stands({ knee: 150 * D, shin: 60 * D }), 'straightKnee min': still, 'straightKnee max': stands({ knee: 90 * D, shin: 36 * D }), 'hipBend min': still, 'hipBend max': stands({ fold: 150 * D }),
  'kneePastToe max': m => moved([`${front(m)}_knee`, m.lunge.wide ? out(m) : 'back', 35])(m), // the shin leans: the knee over the toes and past them
  'kneeInside max': m => moved(...(sinks(m) ? [[`${front(m)}_knee`, front(m), 20]] : m.lunge?.stride ? [[`${front(m)}_knee`, 'back', 20]] : [['left_knee', 'left', 20], ['right_knee', 'right', 20]]))(m),
  'twist min': still, 'pelvisTurn max': moved(['trunk', 'turn_left', 40]),
};
test('issue 2665: every check of every lesson says no to its own thing done wrong: 三角式 with the feet 5° open, 戰士二式 with the knee past the toes', () => {
  const passed = []; let n = 0;
  for (const l of Object.values(ALL_LESSONS)) for (const c of l.checks) for (const side of ['min', 'max']) if (c[side] !== undefined) {
    const wrong = WRONG[`${c.measure} ${side}`]; assert.ok(wrong, `${c.measure} ${side}: nothing here does it wrong`); n++;
    for (const { value, ok } of checkLesson({ ...l, checks: [{ measure: c.measure, [side]: c[side], hold: c.hold }] }, (t, id) => { const m = structuredClone(l.motion(t)); wrong(m); pose(t, id, m); }, model)) if (ok) passed.push(`${l.id} ${c.measure} ${side} ${c[side]}: ${value}`);
  }
  assert.deepEqual(passed, []); assert.ok(n > 100, `${n}`);
});
