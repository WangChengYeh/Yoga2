// One knee alone, the feet the other way round seen from the floor, and a person a second behind her (issue 2384).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, holdMid, ASPECT } from './helpers/lesson-camera.js';
import { told } from './helpers/lesson-told.js';
import { aside, shaky, otherWay } from './helpers/lesson-move.js';
import { motionAt } from '../src/coach/lesson/course.js';
import { bodyNow } from '../src/coach/watch/pose-evaluation.js';
import { createPoseCompare, isOff } from '../src/coach/watch/pose-compare.js';

const see = await lessonCamera();
test('issue 2384: one knee fallen in alone is told as both are; a good squat with the phone aside, or both knees leaning the same way, is not', () => {
  const knee = (k, by) => (p) => { p[k][0] -= Math.sign(p[k][0]) * by; };
  for (const id of ['y1-squat', 'y1-squat-strength']) for (const k of [25, 26]) for (const other of [0, .05]) { const r = told(id, { move: (p) => { knee(k, other ? .14 : .11)(p); knee(51 - k, -other)(p); } }); assert.match(r.message, /不要內扣/, `${id} ${k}, the other ${other} out`); assert.equal(r.held, 0); }
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat']) for (const angle of [-15, -8, 0, 8, 15]) for (const lean of [-.05, 0, .05]) for (const part of [.65, 1])
    assert.doesNotMatch(told(id, { change: (m) => ({ ...m, knee: m.knee * part, shin: m.shin * part, fold: m.fold * part }), move: (p) => { for (const k of [25, 26]) p[k][0] += lean; aside(angle)(p); shaky(.006)(p); } }).message, /內扣/, `${id}, phone ${angle}°, lean ${lean}`);
});
test('issue 2384: warrior 1 with the other foot in front and the phone on the floor, both feet as low in the picture: change the feet over; the right foot in front is not told so', () => {
  const floor = (p) => { const y = (p[27][1] + p[28][1]) / 2; p[27][1] = p[28][1] = y; };
  for (const n of [0, 1]) for (const angle of [-10, 0, 10]) {
    const t = holdMid('y1-warrior-1', n), wrong = told('y1-warrior-1', { t, move: (p) => { otherWay(p); floor(p); aside(angle)(p); } }), right = told('y1-warrior-1', { t, move: (p) => { floor(p); aside(angle)(p); shaky(.006)(p); } });
    assert.match(wrong.message, /^前後腳換過來/, `${n}, phone ${angle}°`); assert.equal(wrong.held, 0); assert.doesNotMatch(right.message, /換過來/, `${n}, phone ${angle}°`);
  }
});
test('issue 2384: arm circles a second or two behind her are right; arms that hang, or go over the head, are not', () => {
  const id = 'arm-circles', off = [];
  for (const late of [1, 2]) for (let t = 5 + late; t < 40; t += .5) { if (t >= 20 && t < 25 + late) continue;
    const { data, frame, coach } = see(id, { t, change: () => structuredClone(motionAt(id, t - late)) }), r = createPoseCompare({ now: () => 0 }).update(data.landmarks[0], coach, id, 0, ASPECT, null, false, true, bodyNow(data, frame, { aspect: ASPECT }));
    if (isOff(r.worst)) off.push(`${late} s late at ${t}: ${r.worst.say}`); }
  assert.deepEqual(off, []);
  const arms = (a) => (m) => { for (const s of ['left', 'right']) m[s].arm = m[s].forearm = a; return m; };
  for (const a of [.3, 2.4]) assert.equal(told(id, { change: arms(a) }).status, 'correction', `arms at ${a}`);
});
