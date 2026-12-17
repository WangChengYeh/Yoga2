import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCurtain } from '../src/flow/curtain.js';

test('the dark is lifted after the first picture is there, not before', () => {
  const on = new Set(), done = [], element = { classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)), contains: c => on.has(c), remove: c => on.delete(c) } };
  const curtain = createCurtain({ element, firstPicture: () => done.push(on.has('dark')), onLift: () => done.push('lifted') });
  curtain.fadeTo(true); curtain.lift(); assert.deepEqual(done, [true, 'lifted']); assert.equal(on.has('dark'), false); curtain.lift(); curtain.fadeTo(true); curtain.open(); assert.equal(on.size, 0);
  const flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), entered = flow.indexOf("dispatch({ type: 'entered' })");
  assert.doesNotMatch(flow.slice(flow.indexOf("mark('compiled')"), entered), /fadeTo\(false\)/, 'a level is entered in the dark');
});
