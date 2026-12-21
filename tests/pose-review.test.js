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
