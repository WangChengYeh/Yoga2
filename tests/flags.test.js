import test from 'node:test';
import assert from 'node:assert/strict';
import { flagsFor } from '../src/venues/arena/stands.js';

test('the people in the stands hold one flag each, never two colours in one place', () => {
  let n = 0; const random = () => [0, .34, .34, .99][n++ % 4], out = flagsFor(3, 8, random); // seat 1 is drawn four times
  assert.equal(out.length, 3); assert.equal(out[0], 0xd62f3f); assert.equal(out[1], 0xffffff); assert.ok(out[2] != null);
  assert.deepEqual(flagsFor(4, 1, () => 0).slice(1), [null, null, null], 'the others hold none');
});
