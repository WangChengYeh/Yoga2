import test from 'node:test';
import assert from 'node:assert/strict';
import { steadyInsets, INSET_HOLD_MS } from '../src/devices/stage-camera/framing.js';

// Issue 566 「螢幕跟menu 同時在動」: the hint box changed height with every hint and the framing followed.
const inset = bottom => ({ left: 0, right: 0, top: 60, bottom });

test('issue 566: a hint box that flips between one and two lines does not move the framing', () => {
  const since = {}; let current = inset(0), t = 0; const seen = new Set();
  for (let i = 0; i < 40; i++) { t += 400; current = steadyInsets(current, inset(i % 2 ? 180 : 150), since, t); if (i) seen.add(current.bottom); }
  assert.deepEqual([...seen], [180]);
});

test('issue 566: a larger inset is taken at once; a smaller one after it has held', () => {
  const since = {}; let current = steadyInsets(inset(150), inset(220), since, 0);
  assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000); assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000 + INSET_HOLD_MS - 1); assert.equal(current.bottom, 220);
  current = steadyInsets(current, inset(150), since, 1000 + INSET_HOLD_MS); assert.equal(current.bottom, 150);
});

test('issue 566: growing again restarts the wait', () => {
  const since = {}; let current = inset(220);
  current = steadyInsets(current, inset(150), since, 0);
  current = steadyInsets(current, inset(220), since, 3000);
  current = steadyInsets(current, inset(150), since, 3500);
  current = steadyInsets(current, inset(150), since, 3500 + INSET_HOLD_MS - 1); assert.equal(current.bottom, 220);
});
