// Whom a move may hurt is said aloud, before the body goes into it (issue 2613): from the mat nobody reads the small line under her, and it stands for five seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS, COURSES, stayDown, useCourse, courseFrame } from '../src/coach/lesson/course.js';
import { speechMs } from '../src/devices/sound-out/speaker.js';

// Said in the lesson's own first words, in the step before the pose. The words are what must not be lost: who, and what to do.
const ARMS = /高血壓.*放胸前/, LOW = /高血壓、青光眼別久停/, TURN = /懷孕、骨質疏鬆先問醫師/;
const WHO = { reach: ARMS, side: ARMS, alternate: ARMS, 'reach-behind': ARMS, 'y1-morning-sun': ARMS, 'y1-warrior-1': ARMS,
  'y1-fold': LOW, 'y1-fold-flex': LOW, 'y1-evening': LOW, 'y1-deep-fold': LOW, 'wide-fold': /高血壓、骨鬆先諮詢/,
  'y1-twist': TURN, 'y1-twist-both': TURN, 'y1-twist-deep': TURN,
  'y1-side-squat': /膝蓋不穩先諮詢/, 'y1-cat-cow': /骨鬆、椎間盤傷先諮詢/, 'y1-child': /懷孕、膝蓋有傷先諮詢/, 'y1-cobra': /懷孕不要趴著，先跳過/, 'y1-down-dog': /高血壓、青光眼先不要做/ };
const still = (a, b) => JSON.stringify(a, (k, v) => (typeof v === 'number' ? Math.round(v * 50) : v)) === JSON.stringify(b, (k, v) => (typeof v === 'number' ? Math.round(v * 50) : v));

test('issue 2613: who should not do it is said before the body goes into the pose, one thing, whole', () => {
  for (const [id, words] of Object.entries(WHO)) {
    const l = ALL_LESSONS[id], i = l.guidance.findIndex(([, s]) => words.test(s)), [at, says] = l.guidance[i] || [], next = l.guidance[i + 1]?.[0];
    assert.ok(says, `${id}: not said`); assert.ok(at < l.holds[0][0], id); assert.ok(says.length <= 20, `${id}: ${says}`);
    if (!ARMS.test(says)) assert.ok(speechMs(says) <= (next - at) * 1000, `${id}: 「${says}」 takes ${speechMs(says)} ms, the next line comes after ${next - at} s`);
    if (l.side) assert.ok(still(l.motion(at + 1.5).floor, l.motion(next - .3).floor), `${id}: still on her knees while it is said`);
  }
});
test('issue 2613: the floor course, each pose begun on the knees, says it too', () => {
  useCourse(COURSES.find((c) => c.id === 'y1-floor'));
  try { for (let i = 0; i < 3; i++) { const to = stayDown(i).to, { lesson, localTime } = courseFrame(to + .01), said = lesson.guidance.find(([, s]) => WHO[lesson.id].test(s)); assert.ok(said[0] >= localTime - .1, `${lesson.id}: said at ${said[0]} s, she begins at ${localTime}`); } } finally { useCourse(null); }
});
