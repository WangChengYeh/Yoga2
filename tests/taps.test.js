// Issue 663: a double tap is two finished taps; a drag's, a pinch's or a cancelled press is never half of one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTaps, TAP } from '../src/devices/touch/taps.js';

const P = (id, x = 10, y = 10) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });

test('issue 663: two finished taps are a double tap', () => {
  let t = 0; const taps = createTaps({ now: () => t });
  taps.down(P(1)); t = 80; assert.equal(taps.up(P(1)), 'tap');
  t = 200; taps.down(P(2)); t = 260; assert.equal(taps.up(P(2)), 'double');
  t = 400; taps.down(P(3)); t = 450; assert.equal(taps.up(P(3)), 'tap', 'a third tap starts again');
  t = 450 + TAP.gap + 10; taps.down(P(4)); assert.equal(taps.up(P(4)), 'tap', 'too slow: two single taps');
});
test('issue 663: drag → tap, pinch → tap and a cancelled press are not double taps', () => {
  let t = 0; const taps = createTaps({ now: () => t });
  taps.down(P(1)); taps.move(P(1, 80, 10)); t = 100; assert.equal(taps.up(P(1, 80, 10)), null, 'a drag is no tap');
  t = 150; taps.down(P(2)); t = 180; assert.equal(taps.up(P(2)), 'tap', 'the tap after the drag is a first tap');
  t = 1000; taps.down(P(3)); taps.down(P(4, 200)); t = 1050; assert.equal(taps.up(P(4, 200)), null); assert.equal(taps.up(P(3)), null, 'a pinch is no tap');
  t = 1100; taps.down(P(5)); t = 1150; assert.equal(taps.up(P(5)), 'tap', 'the tap after the pinch is a first tap');
  t = 2000; taps.down(P(6)); taps.cancel(P(6)); t = 2050; taps.down(P(7)); t = 2080; assert.equal(taps.up(P(7)), 'tap', 'a cancelled press is no tap');
  t = 3000; taps.down(P(8)); t = 3000 + TAP.ms + 1; assert.equal(taps.up(P(8)), null, 'a long press is no tap');
});
test('issue 663: a lift that never came does not block the next taps', () => {
  let t = 0; const taps = createTaps({ now: () => t });
  taps.down(P(1)); t = 5000; taps.down(P(2)); t = 5050; assert.equal(taps.up(P(2)), 'tap');
  t = 5100; taps.down(P(3)); t = 5150; assert.equal(taps.up(P(3)), 'double');
});
