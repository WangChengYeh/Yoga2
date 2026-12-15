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
  s.fire('pointerdown', { clientX: 100, clientY: 200 }); s.fire('pointermove', { clientX: 100 + MOVE.x - 1, clientY: 200 + MOVE.y - 1 }); s.clock.set(800); s.fire('pointerup', { clientX: 119, clientY: 219 });
  assert.deepEqual(taps, [[0, 0]], 'the tap is where the finger went down');
  assert.deepEqual(s.behind, [['pointerdown', 100, 200], ['pointerup', 100, 200]], 'behind: a press and a lift in place, no move');
  assert.deepEqual(log, [['tap', '19:19:800:1']]);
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
