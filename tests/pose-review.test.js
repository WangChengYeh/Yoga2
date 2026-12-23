// The yoga pose review (2026-12-21): safety cautions, breathing and the back foot of warrior 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { POSE_INFO } from '../src/coach/watch/pose-compare.js';

const lesson = (id) => ALL_LESSONS[id] || Object.values(ALL_LESSONS).find((l) => l.id === id);
test('downward dog warns about high blood pressure and glaucoma; cobra about pregnancy', () => {
  for (const c of [lesson('y1-down-dog')?.caution, POSE_INFO.下犬式.caution]) { assert.match(c, /高血壓/); assert.match(c, /青光眼/); }
  for (const c of [lesson('y1-cobra')?.caution, POSE_INFO.眼鏡蛇式.caution]) assert.match(c, /孕期/);
});
test('squats and the forward lunge: inhale going down, exhale coming up', () => {
  for (const id of ['y1-squat', 'y1-squat-strength', 'y1-power-squat', 'lunge']) { const b = lesson(id)?.breath; assert.ok(b, id); assert.match(b, /^吸氣往下/, `${id}: ${b}`); assert.match(b, /吐氣(站|起)/, id); }
});
test('warrior 2: the back foot turns slightly in, as the 3D does', () => {
  const text = JSON.stringify(lesson('y1-warrior-2')); assert.doesNotMatch(text, /後腳外開/); assert.match(text, /後腳(略|微微)內轉/);
});

test('the standing twist, warrior 1 and warrior 2 are done on both sides', async () => {
  const { motionAt } = await import('../src/coach/lesson/course.js');
  for (const id of ['y1-twist', 'y1-warrior-1', 'y1-warrior-2']) {
    const l = lesson(id), seen = new Set();
    for (let t = 0; t < l.duration; t += .5) { const m = motionAt(id, t); if (m.lunge?.stride > .2) seen.add(m.lunge.front); if (Math.abs(m.twist || 0) > .3) seen.add(m.twist > 0 ? 'left' : 'right'); }
    assert.deepEqual([...seen].sort(), ['left', 'right'], id);
  }
});

// Detection (the review: 「偵測太寬鬆」).
const front = (over = {}) => { const p = []; const set = (i, x, y) => { p[i] = { x, y, z: 0, visibility: .99 }; };
  set(0, .5, .1); set(11, .42, .25); set(12, .58, .25); set(23, .45, .5); set(24, .55, .5); set(25, .43, .68); set(26, .57, .68); set(27, .4, .86); set(28, .6, .86);
  for (const [i, [x, y]] of Object.entries(over)) set(+i, x, y); return p; };
// Warrior 2 to the right as a body stands in it: the hips low, the left leg straight behind.
const WARRIOR = { 23: [.5, .64], 24: [.6, .64], 25: [.35, .75], 27: [.2, .86], 28: [.75, .86] };
test('a squat with the knees caving in is told so; knees over the feet are not', async () => {
  const { bodyMetrics, bodyChecks } = await import('../src/coach/watch/pose-body.js');
  const target = { fold: null, knee: 110, thigh: 50, shin: 20, frontKnee: null, twist: null, tree: null };
  const caving = bodyChecks(target, bodyMetrics(null, { points: front({ 25: [.47, .68], 26: [.53, .68] }), target }));
  assert.ok(caving.some((c) => c[0] === 'knees-in'), 'knees 30 % closer than the ankles');
  const fine = bodyChecks(target, bodyMetrics(null, { points: front({ 25: [.4, .68], 26: [.6, .68] }), target }));   // knees over the feet
  assert.ok(!fine.some((c) => c[0] === 'knees-in'));
});
// issue 1670: feet together (ankles' gap near 0): a little noise in the knees read as caving in.
test('issue 1670: feet together, knees a hair apart: not caving in', async () => {
  const { bodyMetrics, bodyChecks } = await import('../src/coach/watch/pose-body.js');
  const target = { fold: null, knee: 110, thigh: 50, shin: 20, frontKnee: null, twist: null, tree: null };
  const together = bodyChecks(target, bodyMetrics(null, { points: front({ 27: [.495, .86], 28: [.505, .86], 25: [.497, .68], 26: [.503, .68] }), target }));
  assert.ok(!together.some((c) => c[0] === 'knees-in'));
});
test('a warrior\'s front knee drawn in is told so', async () => {
  const { bodyMetrics, bodyChecks } = await import('../src/coach/watch/pose-body.js');
  const target = { fold: null, knee: null, frontKnee: { side: 'right', angle: 100, wide: true }, twist: null, tree: null };
  const p = front({ ...WARRIOR, 26: [.66, .68] });                // the right ankle out, its knee in toward the middle
  assert.ok(bodyChecks(target, bodyMetrics(null, { points: p, target })).some((c) => c[0] === 'front-knee-in'));
  for (const x of [.77, .75]) assert.ok(!bodyChecks(target, bodyMetrics(null, { points: front({ ...WARRIOR, 26: [x, .68] }), target })).some((c) => c[0] === 'front-knee-in'), 'over its ankle or past it');
});
test('issue 1912: warrior II, the front knee right over its ankle: not drawn in', async () => {
  const { bodyMetrics, bodyChecks } = await import('../src/coach/watch/pose-body.js');
  const target = { fold: null, knee: null, frontKnee: { side: 'right', angle: 100, wide: true }, twist: null, tree: null };
  for (const x of [.75, .76]) assert.ok(!bodyChecks(target, bodyMetrics(null, { points: front({ ...WARRIOR, 26: [x, .68] }), target })).some((c) => c[0] === 'front-knee-in'), `knee at ${x}, ankle at .75`);
});
test('the tree\'s foot on the standing knee is told so; on the thigh it is not', async () => {
  const { bodyMetrics, bodyChecks, bodyTarget } = await import('../src/coach/watch/pose-body.js');
  const target = bodyTarget({ tree: { left: 1 } }); assert.equal(target.tree, 'left');
  const onKnee = front({ 27: [.55, .69] });                              // the lifted left foot at the right knee
  assert.ok(bodyChecks(target, bodyMetrics(null, { points: onKnee, target })).some((c) => c[0] === 'tree-foot-knee'));
  const onThigh = front({ 27: [.55, .56] });
  assert.ok(!bodyChecks(target, bodyMetrics(null, { points: onThigh, target })).some((c) => c[0] === 'tree-foot-knee'));
});
test('one key joint 40° off is not 「很接近」: the score is held down', async () => {
  const { evaluate, JOINTS, KEY_ROOM } = await import('../src/coach/watch/pose-compare.js');
  const coach = {}, user = {}; const put = (o, i, x, y) => { o[i] = [x, y]; };
  for (const o of [coach, user]) { put(o, 11, .42, .25); put(o, 12, .58, .25); put(o, 13, .38, .38); put(o, 14, .62, .38); put(o, 15, .36, .5); put(o, 16, .64, .5); put(o, 19, .36, .53); put(o, 20, .64, .53); put(o, 23, .45, .5); put(o, 24, .55, .5); put(o, 25, .45, .68); put(o, 26, .55, .68); put(o, 27, .45, .86); put(o, 28, .55, .86); put(o, 31, .44, .9); put(o, 32, .56, .9); }
  assert.ok(evaluate(user, coach).score > 99);
  put(user, 13, .27, .31); put(user, 15, .2, .36); put(user, 19, .19, .37);   // the left arm raised about 40° more
  const ev = evaluate(user, coach), left = ev.rows.find((r) => r.j.key === 'lsh');
  assert.ok(left.diff > 30, `off ${left.diff}`); assert.ok(ev.score <= left.score + KEY_ROOM + 1e-9 && ev.score < 85, `score ${ev.score}`); assert.ok(JOINTS.length === 12);
});
// issue 1748: frontKneeIn held only facing the phone. Side-on (a lunge from the side) the front knee sits behind its ankle in
// the picture, which read as drawn in.
test('issue 1748: a side-on lunge is not told its front knee caves in; facing the phone it still is', async () => {
  const { bodyMetrics, bodyChecks, facesPhone } = await import('../src/coach/watch/pose-body.js');
  const target = { fold: null, knee: null, frontKnee: { side: 'right', angle: 100, wide: true }, twist: null, tree: null };
  const side = front({ 11: [.49, .25], 12: [.51, .25], 23: [.49, .5], 24: [.51, .5], 26: [.62, .68], 28: [.68, .86], 25: [.4, .7], 27: [.3, .86] });
  assert.equal(facesPhone(side), false);
  assert.ok(!bodyChecks(target, bodyMetrics(null, { points: side, target })).some((c) => c[0] === 'front-knee-in'));
  assert.equal(facesPhone(front()), true);
  assert.ok(bodyChecks(target, bodyMetrics(null, { points: front({ ...WARRIOR, 26: [.66, .68] }), target })).some((c) => c[0] === 'front-knee-in'));
});
