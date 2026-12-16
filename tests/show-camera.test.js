import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonAdjust, SHOW_ADJUST } from '../src/devices/stage-camera/adjust.js';
import { setupShowGestures } from '../src/devices/touch/show-gestures.js';

const adjustShot = (pos, target, change = {}) => { const p = createPersonAdjust(); p.add(change); return p.apply(pos, target).pos; };
const close = (a, b, e = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < e);
function fakeElement() {
  const on = {};
  return { addEventListener: (t, f) => { on[t] = f; }, removeEventListener: (t) => { delete on[t]; }, fire: (t, e) => on[t]?.({ pointerType: 'touch', button: 0, ...e }) };
}

test('issue 332: no adjustment leaves the show shot as it is', () => {
  assert.ok(close(adjustShot([0, 1.5, 5], [0, 1, 0]), [0, 1.5, 5]));
});
test('issue 332: a turn keeps the distance and height, zoom multiplies the distance', () => {
  const p = adjustShot([0, 1, 5], [0, 1, 0], { turnDeg: 90 });
  assert.ok(close(p, [5, 1, 0], 1e-9));
  const z = adjustShot([0, 1, 5], [0, 1, 0], { zoom: 2 });
  assert.ok(close(z, [0, 1, 10], 1e-9));
  const up = adjustShot([0, 1, 5], [0, 1, 0], { upDeg: 30 });
  assert.ok(Math.abs(Math.hypot(up[0], up[1] - 1, up[2]) - 5) < 1e-9 && up[1] > 1);
});
test('issue 332: a drag turns, a pinch zooms (in to twice as close at most; never closer was issue 341, until 2026-12-14), a double tap clears it', () => {
  let t = 0; const el = fakeElement(), seen = [];
  const g = setupShowGestures(el, { now: () => t, onChange: a => seen.push(a) });
  el.fire('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
  el.fire('pointermove', { pointerId: 1, clientX: 150, clientY: 100 });
  el.fire('pointerup', { pointerId: 1 });
  assert.equal(g.adjust.turnDeg, -50 * SHOW_ADJUST.degPerPx);
  t = 1000;
  el.fire('pointerdown', { pointerId: 2, clientX: 100, clientY: 100 }); el.fire('pointerdown', { pointerId: 3, clientX: 300, clientY: 100 });
  el.fire('pointermove', { pointerId: 3, clientX: 500, clientY: 100 }); // fingers apart = closer: twice as far apart, twice as close
  assert.equal(g.adjust.zoom, 0.5);
  el.fire('pointermove', { pointerId: 3, clientX: 900, clientY: 100 }); // and no closer than that
  assert.equal(g.adjust.zoom, 0.5);
  el.fire('pointermove', { pointerId: 3, clientX: 150, clientY: 100 }); // together = farther
  assert.ok(g.adjust.zoom > 1);
  el.fire('pointerup', { pointerId: 2 }); el.fire('pointerup', { pointerId: 3 });
  t = 5000; el.fire('pointerdown', { pointerId: 4, clientX: 1, clientY: 1 }); el.fire('pointerup', { pointerId: 4 });
  t = 5100; el.fire('pointerdown', { pointerId: 5, clientX: 1, clientY: 1 }); el.fire('pointerup', { pointerId: 5 }); // the second tap ends: cleared (issue 663)
  assert.deepEqual(g.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 });
  assert.ok(seen.length >= 3);
});
test('issue 332: nothing changes while no show plays', () => {
  const el = fakeElement(), g = setupShowGestures(el, { enabled: () => false });
  el.fire('pointerdown', { pointerId: 1, clientX: 0, clientY: 0 }); el.fire('pointermove', { pointerId: 1, clientX: 90, clientY: 0 });
  assert.deepEqual(g.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 });
});

test('issue 710: at the highest or lowest view a swipe back answers at once', () => {
  const p = createPersonAdjust(), up = () => Math.round(Math.asin((p.apply([0, 1, 5], [0, 1, 0]).pos[1] - 1) / 5) * 180 / Math.PI);
  for (let i = 0; i < 20; i++) { p.add({ upDeg: 10 }); up(); }
  assert.equal(up(), SHOW_ADJUST.upMaxDeg); p.add({ upDeg: -10 }); assert.equal(up(), SHOW_ADJUST.upMaxDeg - 10);
});
test('issue 710: a little more adds to what is there, and a view without it is found back', () => {
  const p = createPersonAdjust(); p.add({ turnDeg: 10, zoom: .8 }); p.add({ turnDeg: 15, upDeg: 5, zoom: .5 });
  const v = p.value; assert.ok(Math.abs(v.turnDeg - 25) < 1e-9 && v.upDeg === 5 && Math.abs(v.zoom - .4) < 1e-9);
  const shot = [1, 2.5, 4], at = [0, 1, 0]; assert.ok(close(p.apply(p.without(shot, at), at).pos, shot, 1e-9));
  p.reset(); assert.ok(p.none && close(p.apply(shot, at).pos, shot));
});
