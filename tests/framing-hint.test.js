// Report 695 (the person, 2026-12-16): say which part the camera misses and where the body steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { framingHint, partNames, leftward } from '../src/coach/watch/framing-hint.js';
import { observePose, REQUIRED_POINTS, visible } from '../src/coach/watch/pose-rules.js';
import { courseFrame } from '../src/coach/lesson/course.js';

// A person facing the phone; the picture not mirrored: their left shoulder (11) at larger x.
function body(dx = 0, dy = 0, mirror = false) {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .99, presence: .99 }));
  const coords = { 0:[.5,.14],11:[.6,.32],12:[.4,.32],13:[.65,.45],14:[.35,.45],15:[.64,.54],16:[.36,.54],23:[.55,.58],24:[.45,.58],25:[.56,.75],26:[.44,.75],27:[.56,.89],28:[.44,.89],31:[.58,.92],32:[.42,.92] };
  for (const [i, [x, y]] of Object.entries(coords)) Object.assign(points[i], { x: (mirror ? 1 - x : x) + dx, y: y + dy });
  return points;
}
const hide = (points, ids) => { for (const i of ids) points[i].visibility = .1; return points; };
const check = points => observePose([points], courseFrame(8), { playing: true, aspect: .75 });

test('report 695: feet past the bottom edge: says 雙腳 and to step back', () => {
  const p = hide(body(0, .12), [27, 28, 31, 32]);
  const r = check(p); assert.equal(r.code, 'uncertain'); assert.equal(r.step, 'back');
  assert.match(r.message, /^看不到雙腳：往後退一步/); assert.deepEqual(r.parts, ['雙腳']);
});
test('report 695: the head past the top: step back', () => {
  const p = hide(body(0, -.16), [0]); assert.equal(check(p).step, 'back'); assert.match(check(p).message, /看不到頭/);
});
test('report 695: off to one side: step toward the middle, by the person\'s own hand, mirrored picture or not', () => {
  // Body moved toward larger x: the left arm (their left, larger x) goes past the right edge.
  const p = hide(body(.37), [13, 15]);
  const r = check(p); assert.equal(r.step, 'right', 'their left is toward larger x, so the middle is to their right');
  assert.match(r.message, /^看不到左手：往你的右手邊走一步/);
  // The same person in a mirrored picture: everything flipped, the advice the same.
  const m = hide(body(-.37, 0, true), [13, 15]); assert.equal(check(m).step, 'right');
  // And the other way.
  const q = hide(body(-.37), [14, 16]); assert.equal(check(q).step, 'left'); assert.match(check(q).message, /往你的左手邊/);
});
test('report 695: joints inside the picture but unclear: light, not a step', () => {
  const p = hide(body(), [25, 26]); const r = check(p);
  assert.equal(r.step, 'light'); assert.match(r.message, /^膝蓋看不清楚：開燈或面向光/);
});
test('report 695: all seen but touching an edge, and too small: the body moves', () => {
  const edge = body(0, .085); const r = check(edge); assert.equal(r.code, 'cropped'); assert.equal(r.step, 'back'); assert.match(r.message, /往後退一步/);
  const small = body(); for (const i of REQUIRED_POINTS) small[i].y = .4 + (small[i].y - .5) * .3;
  assert.equal(check(small).code, 'small'); assert.equal(check(small).step, 'forward'); assert.match(check(small).message, /往前走一步/);
  assert.doesNotMatch(JSON.stringify([check(edge), check(small)]), /手機放遠|部分關節/, 'the body moves, not the phone');
});
test('report 695: helpers', () => {
  assert.deepEqual(partNames([0, 15, 31]), ['頭', '左手', '雙腳']);
  assert.equal(leftward(body()), 1); assert.equal(leftward(body(0, 0, true)), -1);
  assert.equal(framingHint(body(), REQUIRED_POINTS, visible).step, null);
});
