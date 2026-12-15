import test from 'node:test';
import assert from 'node:assert/strict';
import { onStageTap, TAP } from '../src/devices/touch/index.js';

// Issue 625 (「按不到關卡、會移動」, iOS 27): the bundle had every touch on the town and not one tap. A tap is told
// from the finger itself, not from the browser's click.
const stage = () => {
  const on = {}; let t = 0;
  const el = { addEventListener: (type, fn) => { (on[type] ||= []).push(fn); }, removeEventListener: (type, fn) => { on[type] = (on[type] || []).filter(f => f !== fn); }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 400 }) };
  const fire = (type, e) => (on[type] || []).forEach(f => f({ pointerId: 1, isPrimary: true, ...e }));
  return { el, fire, clock: { now: () => t, set: v => { t = v; } } };
};

test('issue 625: a finger down and up in place is a tap, with no click from the browser', () => {
  const s = stage(), got = []; onStageTap(s.el, (x, y) => got.push([x, y]), { now: s.clock.now });
  s.fire('pointerdown', { clientX: 150, clientY: 100 }); s.clock.set(120); s.fire('pointerup', { clientX: 153, clientY: 102 });
  assert.equal(got.length, 1); assert.deepEqual(got[0].map(v => +v.toFixed(3)), [.53, .49]);
});

test('issue 625: the click that may follow is the same tap, not a second one; a click alone still counts', () => {
  const s = stage(), got = []; onStageTap(s.el, () => got.push(1), { now: s.clock.now });
  s.fire('pointerdown', { clientX: 50, clientY: 50 }); s.clock.set(100); s.fire('pointerup', { clientX: 50, clientY: 50 }); s.clock.set(150); s.fire('click', { clientX: 50, clientY: 50 });
  assert.equal(got.length, 1);
  s.clock.set(5000); s.fire('click', { clientX: 50, clientY: 50 }); assert.equal(got.length, 2, 'a click with no pointer events before (an old browser)');
});

test('issue 625: a drag, a long press or two fingers are not taps', () => {
  const s = stage(), got = []; onStageTap(s.el, () => got.push(1), { now: s.clock.now });
  s.fire('pointerdown', { clientX: 0, clientY: 0 }); s.clock.set(100); s.fire('pointerup', { clientX: TAP.px + 5, clientY: 0 });
  s.clock.set(1000); s.fire('pointerdown', { clientX: 0, clientY: 0 }); s.clock.set(1000 + TAP.ms + 50); s.fire('pointerup', { clientX: 0, clientY: 0 });
  s.clock.set(3000); s.fire('pointerdown', { clientX: 0, clientY: 0 }); s.fire('pointerdown', { pointerId: 2, isPrimary: false, clientX: 50, clientY: 0 }); s.fire('pointerup', { clientX: 0, clientY: 0 });
  assert.equal(got.length, 0);
});

test('issue 625: a tap on the town does not count as the person turning the camera', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/coach/roam/play-mode.js', import.meta.url), 'utf8'), /Math\.abs\(wrap\(next\.h - was\.h\)\) < \.009 && Math\.abs\(next\.v - was\.v\) < \.009 && Math\.abs\(next\.zoom \/ \(was\.zoom \|\| 1\) - 1\) < \.01\) \{ manual = false; return; \}/);
});

// The person, 2026-12-15: 「回報問題的資訊不夠」「觸控移動的資訊？」「觸控不要那麼靈敏！慢慢移！」.
test('every gesture on the stage goes to the run log: kind, how far, how long, how many fingers', async () => {
  const { recordGestures } = await import('../src/devices/touch/index.js');
  const s = stage(), got = []; recordGestures(s.el, (type, data) => got.push([type, data.phase, data.code]), { now: s.clock.now });
  s.clock.set(0); s.fire('pointerdown', { clientX: 10, clientY: 10 }); s.clock.set(90); s.fire('pointerup', { clientX: 12, clientY: 11 });
  s.clock.set(1000); s.fire('pointerdown', { clientX: 10, clientY: 10 }); s.fire('pointermove', { clientX: 90, clientY: 40 }); s.clock.set(1400); s.fire('pointerup', { clientX: 90, clientY: 40 });
  s.clock.set(2000); s.fire('pointerdown', { clientX: 10, clientY: 10 }); s.fire('pointerdown', { pointerId: 2, clientX: 60, clientY: 10 }); s.fire('pointerup', { pointerId: 2, clientX: 80, clientY: 10 }); s.clock.set(2300); s.fire('pointerup', { clientX: 5, clientY: 10 });
  s.clock.set(3000); s.fire('pointerdown', { clientX: 10, clientY: 10 }); s.clock.set(3900); s.fire('pointerup', { clientX: 10, clientY: 10 });
  assert.deepEqual(got, [['touch', 'tap', '2:1:90:1'], ['touch', 'drag', '80:30:400:1'], ['touch', 'pinch', '-5:0:300:2'], ['touch', 'long', '0:0:900:1']]);
});

test('the camera moves slower under the finger', async () => {
  const { TOUCH_FEEL } = await import('../src/devices/touch/index.js'), { SHOW_ADJUST } = await import('../src/devices/stage-camera/adjust.js');
  assert.ok(TOUCH_FEEL.rotateSpeed < 1 && TOUCH_FEEL.zoomSpeed < 1); assert.equal(SHOW_ADJUST.degPerPx, TOUCH_FEEL.showDegPerPx);
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/devices/display/scene.js', import.meta.url), 'utf8'), /controls\.rotateSpeed = TOUCH_FEEL\.rotateSpeed; controls\.zoomSpeed = TOUCH_FEEL\.zoomSpeed;/);
  assert.match(readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), /onRuntime\('tap', \{ phase: hit\?\.level \? 'level'/);
});
