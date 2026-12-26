// Round 93: 「下一個」, 「再一次」 or a movement tapped in the middle of another put her raised hands at her sides in one frame, and stood her up from the mat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHop } from '../src/coach/lesson/hop.js';
import { BODY_MS } from '../src/coach/show/arrive.js';

function lesson() {
  const log = []; let her = {}; const hop = createHop({ model: () => her, dissolve: { hold: () => (log.push('hold'), true), fade: () => log.push('fade') }, arrival: () => { log.push('begin'); return { off: () => log.push('off'), lay: e => log.push(+e.toFixed(2)) }; } });
  let now = 1000; const frame = (time, more = {}, ms = 16) => { now += ms; log.length = 0; hop.before({ time, now, ...more }); hop.after(now); return [...log]; };
  return { frame, other: () => { her = {}; } };
}
test('issue 2150: a jump in the lesson\'s time carries her body over from where it was, for as long as out of a show; time that runs on does not', () => {
  const { frame } = lesson(); assert.deepEqual(frame(10), []); assert.deepEqual(frame(10.016), []); assert.deepEqual(frame(10.5, {}, 400), [], 'a slow frame');
  assert.deepEqual(frame(16), ['begin', 0]); const mid = frame(16.4, {}, BODY_MS / 2); assert.equal(mid[0], 'off', 'the lesson poses her own bones'); assert.equal(mid[1], .5);
  assert.deepEqual(frame(16.8, {}, BODY_MS / 2), ['off']); assert.deepEqual(frame(16.82), [], 'over'); assert.deepEqual(frame(3, {}, 400), ['begin', 0], '「再一次」');
});
test('issue 2150: to or from the mat the last picture fades over the new one', () => {
  const { frame } = lesson(); frame(41, { floor: true }); assert.deepEqual(frame(75, { floor: true }), ['hold', 'fade']); assert.deepEqual(frame(75.02, { floor: true }), []); assert.deepEqual(frame(2, {}, 400), ['hold', 'fade'], 'from the mat to her feet');
});
test('issue 2150: no way over where there is none to see: the slider held and drawn, the open menu, another coach, back out of the town', () => {
  const { frame, other } = lesson(); frame(10); assert.deepEqual(frame(20), ['begin', 0]); for (let i = 1; i < 60; i++) assert.ok(!frame(20 + i * 2, {}, 30).includes('begin'), 'the slider');
  const b = lesson(); b.frame(10); assert.deepEqual(b.frame(30, { drawn: false }), []); b.frame(30.02, {}, 400); b.other(); assert.deepEqual(b.frame(5), []); assert.deepEqual(b.frame(50, {}, 5000), []); other();
  assert.match(readFileSync('src/app.js', 'utf8'), /hop\.before\(\{ time: state\.time, now, floor: Boolean\(frame\.lesson\.side\), drawn: !pause\.reasons\.includes\('menu'\) \}\);/);
});
