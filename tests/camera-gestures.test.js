// The one way the fingers move the stage camera, in every place (issues 241, 332, 663, 710, 907).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupCameraGestures, TOUCH_FEEL } from '../src/devices/touch/camera-gestures.js';
import { createPersonAdjust, REACH_TIMES } from '../src/devices/stage-camera/adjust.js';

const P = (id, x = 10, y = 10) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });
function stage(options = {}) {
  const l = {}, el = { addEventListener: (t, f) => { l[t] = f; }, removeEventListener: t => { delete l[t]; } }, clock = { t: 0 }, person = createPersonAdjust(), said = []; let resets = 0;
  const g = setupCameraGestures(el, { person, now: () => clock.t, onChange: v => said.push(v), onReset: () => resets++, ...options });
  return { l, g, clock, person, said, fire: (type, e) => l[type]({ type, preventDefault() {}, ...e }), get resets() { return resets; } };
}
test('one finger turns and tilts, two zoom (four times as far apart: twice as near), within limits; the wheel too', () => {
  const s = stage(); s.fire('pointerdown', P(1, 100, 100)); assert.equal(s.person.touching, true); s.fire('pointermove', P(1, 150, 130));
  assert.deepEqual(s.person.value, { turnDeg: -50 * TOUCH_FEEL.degPerPx, upDeg: 30 * TOUCH_FEEL.degPerPx, zoom: 1 });
  s.fire('pointerdown', P(2, 250, 130)); s.fire('pointermove', P(2, 350, 130)); assert.ok(Math.abs(s.g.zoom - 2 ** -TOUCH_FEEL.pinch) < 1e-9); assert.equal(s.person.value.turnDeg, -10, 'a pinch does not turn');
  for (let i = 0; i < 9; i++) s.fire('wheel', { deltaY: -300 }); assert.equal(s.g.zoom, REACH_TIMES.min); for (let i = 0; i < 9; i++) s.fire('wheel', { deltaY: 300 }); assert.equal(s.g.zoom, REACH_TIMES.max);
  s.fire('pointerup', P(2)); s.fire('pointerup', P(1)); assert.equal(s.person.touching, false); const before = s.person.value; s.fire('pointermove', P(1, 0, 0)); assert.deepEqual(s.person.value, before, 'lifted: nothing more');
  s.g.dispose(); assert.deepEqual(Object.keys(s.l), []);
});
test('nothing changes while the person may not move it', () => {
  const s = stage({ enabled: () => false }); s.fire('pointerdown', P(1)); s.fire('pointermove', P(1, 90)); s.fire('wheel', { deltaY: 100 }); assert.ok(s.person.none); assert.equal(s.said.length, 0);
});
test('issue 663: only a real double tap puts it back, not a tap right after a drag or a pinch', () => {
  const s = stage(); s.fire('pointerdown', P(1)); s.fire('pointermove', P(1, 120)); s.clock.t = 120; s.fire('pointerup', P(1, 120));
  s.clock.t = 200; s.fire('pointerdown', P(2)); s.clock.t = 230; s.fire('pointerup', P(2)); assert.equal(s.resets, 0); assert.notEqual(s.person.value.turnDeg, 0, 'drag then tap keeps the turn');
  s.clock.t = 1000; s.fire('pointerdown', P(3)); s.fire('pointerdown', P(4, 200)); s.fire('pointerup', P(4, 200)); s.fire('pointerup', P(3));
  s.clock.t = 1100; s.fire('pointerdown', P(5)); s.fire('pointerup', P(5)); assert.equal(s.resets, 0, 'pinch then tap');
  s.clock.t = 1200; s.fire('pointerdown', P(6)); s.fire('pointerup', P(6)); assert.equal(s.resets, 1); assert.ok(s.person.none);
});
test('issue 710: a little more adds to what is there; at the highest or lowest view a swipe back answers at once', () => {
  const p = createPersonAdjust(); p.add({ turnDeg: 10, zoom: .8 }); p.add({ turnDeg: 15, upDeg: 5, zoom: .75 });
  assert.ok(Math.abs(p.value.turnDeg - 25) < 1e-9 && p.value.upDeg === 5 && Math.abs(p.value.zoom - .6) < 1e-9);
  for (let i = 0; i < 20; i++) { p.add({ upDeg: 10 }); p.showed(Math.min(40, p.value.upDeg)); } p.add({ upDeg: -10 }); assert.equal(p.value.upDeg, 30);
  p.reset(); assert.ok(p.none);
});
test('each place says how near and far it goes; a pinch goes on from what is to be seen there', () => {
  const p = createPersonAdjust(); p.showed(0, { min: .04, max: 5.5 }); p.add({ zoom: .1 }); assert.ok(Math.abs(p.value.zoom - .1) < 1e-9);
  p.showed(0, { min: .5, max: 4 }); p.add({ zoom: 1.2 }); assert.ok(Math.abs(p.value.zoom - .6) < 1e-9);
});
