import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { failedHolds } from '../scripts/loop-judge.mjs';
import { script } from '../scripts/prepare-loop-qa.mjs';
import { page } from '../scripts/score-check.mjs';
import { COURSES } from '../src/coach/lesson/course.js';

const row = (status, code = status, phase = 'hold') => ({ lesson: 'l', phase, status, code, hints: status === 'correction' ? [code] : [] });
test('issue 2664: a coach told to put right what she shows, or not judged at all, fails the closed loop', () => {
  assert.deepEqual(failedHolds([row('stabilizing'), row('matched'), row('matched')]), []);
  assert.deepEqual(failedHolds([row('matched'), row('correction', 'joint-rel'), row('correction', 'joint-rel'), row('matched')]), [], 'two readings are not told');
  assert.deepEqual(failedHolds([row('matched'), row('correction', 'joint-rel'), row('correction', 'joint-rel'), row('correction', 'joint-rel')]), ['l hold: joint-rel']);
  assert.deepEqual(failedHolds([row('correction', 'joint-lsh')]), ['l hold: joint-lsh'], 'the score check has one reading of a hold');
  assert.deepEqual(failedHolds([row('unknown', 'no-coach'), row('unknown', 'no-coach')]), ['l hold: no-coach'], 'all 55 holds said this and it passed');
  assert.deepEqual(failedHolds([row('correction', 'x', 'l-transition')]), ['nothing was judged']);
});
test('issue 2664: both pages ask the comparison the app uses, and every course is measured', () => {
  for (const s of [script, page]) assert.match(s, /createPoseCompare\(.*[\s\S]*compared[:=]judge\.read\(/);
  const { cases } = JSON.parse(readFileSync('tests/loop-qa/cases.json', 'utf8')), done = new Set(cases.map(c => c.course || 'basic'));
  assert.deepEqual(COURSES.map(c => c.id).filter(id => !done.has(id)), []);
});
