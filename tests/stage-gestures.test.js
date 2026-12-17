import test from 'node:test';
import assert from 'node:assert/strict';
import { createStageGestures, MOVE } from '../src/devices/touch/index.js';

// The person, 2026-12-15: 「往上下移，移動多少以上才是移，往左移也是，如果移動太少，就是點擊」.
class FakePointer { constructor(type, o) { Object.assign(this, o, { type }); } }
const stage = () => {
  const on = {}, behind = [], host = { addEventListener: (t, f) => { (on[t] ||= []).push(f); }, removeEventListener() {} };
  const element = { parentElement: host, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 400 }), dispatchEvent: e => behind.push([e.type, e.clientX, e.clientY]) };
  let t = 0;
  const fire = (type, o) => { let stopped = false; const e = { type, target: element, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, ...o, stopImmediatePropagation() { stopped = true; }, stopPropagation() { stopped = true; } }; (on[type] || []).forEach(f => f(e)); if (!stopped) behind.push([type, e.clientX, e.clientY, 'real']); };
  return { element, behind, fire, clock: { now: () => t, set: v => { t = v; } } };
};

test('a finger that moves less than MOVE across and up/down is a tap; nothing behind sees a move', () => {
  const s = stage(), taps = [], log = [];
  createStageGestures({ element: s.element, onTap: (x, y) => taps.push([x, y]), onRuntime: (t, d) => log.push([d.phase, d.code]), now: s.clock.now, Pointer: FakePointer });
  s.fire('pointerdown', { clientX: 100, clientY: 200 }); s.fire('pointermove', { clientX: 100 + MOVE.x - 1, clientY: 200 + MOVE.y - 1 }); s.clock.set(300); s.fire('pointerup', { clientX: 119, clientY: 219 });
  assert.deepEqual(taps, [[0, 0]], 'the tap is where the finger went down');
  assert.deepEqual(s.behind, [['pointerdown', 100, 200], ['pointerup', 100, 200]], 'behind: a press and a lift in place, no move');
  assert.deepEqual(log, [['tap', '19:19:300:1']]);
});

test('past MOVE up/down (or across) it is a move: behind gets a press where the finger is then, and the moves after', () => {
  const s = stage(), taps = [], log = [];
  createStageGestures({ element: s.element, onTap: () => taps.push(1), onRuntime: (t, d) => log.push([d.phase, d.code]), now: s.clock.now, Pointer: FakePointer });
  s.fire('pointerdown', { clientX: 100, clientY: 200 }); s.fire('pointermove', { clientX: 100, clientY: 210 }); s.fire('pointermove', { clientX: 100, clientY: 200 + MOVE.y + 5 });
  s.fire('pointermove', { clientX: 100, clientY: 260 }); s.clock.set(300); s.fire('pointerup', { clientX: 100, clientY: 260 });
  assert.equal(taps.length, 0);
  assert.deepEqual(s.behind, [['pointerdown', 100, 225], ['pointermove', 100, 225, 'real'], ['pointermove', 100, 260, 'real'], ['pointerup', 100, 260, 'real']]);
  assert.deepEqual(log, [['drag', '0:60:300:1']]);
});

test('two fingers are a pinch at once', () => {
  const s = stage(), taps = [], log = [];
  createStageGestures({ element: s.element, onTap: () => taps.push(1), onRuntime: (t, d) => log.push(d.phase), now: s.clock.now, Pointer: FakePointer });
  s.fire('pointerdown', { clientX: 100, clientY: 200 }); s.fire('pointerdown', { pointerId: 2, isPrimary: false, clientX: 150, clientY: 200 });
  assert.deepEqual(s.behind.map(b => b[0]), ['pointerdown', 'pointerdown']);
  s.fire('pointerup', { pointerId: 2, clientX: 160, clientY: 200 }); s.fire('pointerup', { clientX: 95, clientY: 200 });
  assert.equal(taps.length, 0); assert.deepEqual(log, ['pinch']);
});

// The stress run on Android (2026-12-15): one double tap in eleven was not seen. A press for a finger that is still
// down (its lift never came) ends the earlier one as a tap first, so two taps never stick together as one gesture.
test('a press for a finger still down ends the earlier one as a tap', () => {
  const s = stage(), taps = [];
  createStageGestures({ element: s.element, onTap: () => taps.push(1), now: s.clock.now, Pointer: FakePointer });
  s.fire('pointerdown', { clientX: 100, clientY: 200 }); s.fire('pointerdown', { clientX: 101, clientY: 200 }); s.fire('pointerup', { clientX: 101, clientY: 200 });
  assert.equal(taps.length, 2, 'two taps');
  assert.deepEqual(s.behind.map(b => b[0]), ['pointerdown', 'pointerup', 'pointerdown', 'pointerup'], 'behind: two presses and lifts, so a double tap is seen');
});

// Issue 663, second review: the real stage owner in front of the real lesson camera gestures. Only a real double tap
// resets; a cancel, a long press, a short move or a finger whose lift never came, each followed by a tap, does not.
import { setupCameraGestures } from '../src/devices/touch/camera-gestures.js';
import { TAP } from '../src/devices/touch/taps.js';
const wired = () => {
  const front = {}, back = {}; let t = 0;
  const host = { addEventListener: (k, f) => { (front[k] ||= []).push(f); }, removeEventListener() {} };
  const element = { parentElement: host, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 400 }),
    addEventListener: (k, f) => { (back[k] ||= []).push(f); }, removeEventListener() {},
    dispatchEvent: e => { for (const f of back[e.type] || []) f(e); } };
  const fire = (type, o = {}) => { let stopped = false; const e = { type, target: element, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: 100, clientY: 200, ...o, stopImmediatePropagation() { stopped = true; }, stopPropagation() { stopped = true; } };
    for (const f of front[type] || []) f(e); if (!stopped) for (const f of back[type] || []) f(e); };
  let resets = 0; const now = () => t;
  createStageGestures({ element, now, Pointer: FakePointer }); setupCameraGestures(element, { onReset: () => resets++, now });
  const tap = (at, id = 1) => { t = at; fire('pointerdown', { pointerId: id }); t = at + 40; fire('pointerup', { pointerId: id }); };
  return { fire, tap, at: v => { t = v; }, get resets() { return resets; } };
};
test('issue 663: stage owner + lesson camera: a real double tap resets, nothing else followed by a tap does', () => {
  const ok = wired(); ok.tap(0); ok.tap(150); assert.equal(ok.resets, 1, 'double tap');
  const cancel = wired(); cancel.at(0); cancel.fire('pointerdown'); cancel.at(40); cancel.fire('pointercancel'); cancel.tap(150); assert.equal(cancel.resets, 0, 'cancel → tap');
  const long = wired(); long.at(0); long.fire('pointerdown'); long.at(TAP.ms + 100); long.fire('pointerup'); long.tap(TAP.ms + 200); assert.equal(long.resets, 0, 'long press → tap');
  const drag = wired(); drag.at(0); drag.fire('pointerdown'); drag.fire('pointermove', { clientX: 100, clientY: 200 + MOVE.y + 1 }); drag.fire('pointermove', { clientX: 100, clientY: 200 + MOVE.y + 3 });
  drag.at(60); drag.fire('pointerup', { clientX: 100, clientY: 200 + MOVE.y + 3 }); drag.tap(150); assert.equal(drag.resets, 0, 'short move past MOVE → tap');
  const lost = wired(); lost.at(0); lost.fire('pointerdown'); lost.tap(5000); assert.equal(lost.resets, 0, 'a lift that never came, a tap long after');
  const pinch = wired(); pinch.at(0); pinch.fire('pointerdown'); pinch.fire('pointerdown', { pointerId: 2, clientX: 150 }); pinch.at(40); pinch.fire('pointerup', { pointerId: 2, clientX: 150 }); pinch.fire('pointerup'); pinch.tap(150);
  assert.equal(pinch.resets, 0, 'pinch → tap');
  const quick = wired(); quick.at(0); quick.fire('pointerdown'); quick.tap(120); assert.equal(quick.resets, 1, 'a quick double tap whose first lift never came still counts (Android stress run)');
});
