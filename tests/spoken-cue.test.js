// What she says to put a pose right (coach/watch/spoken-cue.js; the person, 2026-12-23: 「改短」): short, and the right way. The person
// is the coach's own body with one limb or the trunk turned; the picture's right is the person's left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonCamera, ASPECT } from './helpers/lesson-camera.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { coachPointsOf, evaluate, faceLike, JOINTS, mirrorCoach, pointsOf } from '../src/coach/watch/pose-compare.js';
import { spokenCue } from '../src/coach/watch/spoken-cue.js';
import { speechMs } from '../src/devices/sound-out/speaker.js';

const see = await lessonCamera(), square = p => Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => [k, [x * ASPECT, y]]));
const ARM = [11, [13, 15, 19]], FOREARM = [13, [15, 19]], LEG = [23, [25, 27, 31]], TRUNK = [null, Array.from({ length: 23 }, (_, i) => i)];
/** She sees `part` turned by `degrees`: from the front toward the person's left (an arm that hangs goes up), from the side toward the head's end. */
function said(id, [at, moved], degrees) {
  const side = Boolean(ALL_LESSONS[id].side), r = degrees * Math.PI / 180, k = side ? 2 : 0;
  const { data, coach } = see(id, { move: p => { const o = at == null ? [0, 1, 2].map(i => (p[23][i] + p[24][i]) / 2) : [...p[at]];
    for (const j of moved) if (p[j]) { const q = [...p[j]], a = q[k] - o[k], y = q[1] - o[1]; q[k] = o[k] + a * Math.cos(r) - y * Math.sin(r); q[1] = o[1] + y * Math.cos(r) + a * Math.sin(r); p[j] = q; } } });
  const person = square(pointsOf(data.landmarks[0])), hers = side ? faceLike(coachPointsOf(coach, true), person) : mirrorCoach(coachPointsOf(coach));
  return evaluate(person, hers, null, null, side).worst.say;
}

test('issue 1445: which way to move, standing, in 三角式 and on the floor', () => {
  for (const [id, part, degrees, words] of [
    ['open', ARM, -25, '左手抬高一點'], ['open', ARM, 25, '左手放低一點'], ['reach', ARM, -25, '左手抬高一點'], ['reach', FOREARM, 25, '左手肘伸直一點'],
    ['y1-mountain', LEG, 25, '左腳往右一點'], ['y1-warrior-2', LEG, -25, '左腳往左一點'],
    ['open', TRUNK, 15, '上半身往左一點'], ['y1-warrior-2', TRUNK, -15, '上半身往右一點'], ['y1-triangle', TRUNK, 15, '上半身抬高一點'], ['y1-triangle', ARM, 25, '左手往左一點'],
    ['y1-cobra', TRUNK, 15, '上半身再低一點'], ['y1-cobra', TRUNK, -15, '上半身抬高一點']]) assert.equal(said(id, part, degrees), words, `${id} ${degrees}`);
});

test('issue 1445: every one is short enough for a short hold, says how, and is never the words on the screen', () => {
  for (const j of JOINTS) for (const [cur, tgt] of [[150, 90], [90, 150]]) for (const folding of [true, false]) { const words = spokenCue({ j, cur, tgt }, {}, {}, { folding });
    assert.ok(speechMs(`${words}。`) < 2300, words); assert.notEqual(words, j.cue); if (!/踩穩|放鬆/.test(words)) assert.notEqual(words, spokenCue({ j, cur: tgt, tgt: cur }, {}, {}, { folding })); }
});
