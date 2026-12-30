import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, collect, compare } from './gate.mjs';
const plain = Array.from({ length: 86 }, (_, i) => [
  -100 + i * 0.5,
  100 - i * 0.5,
  -100 + i * 0.5,
  100 - i * 0.5,
]);
test('smooth taper and local rebound are distinct', () => {
  const a = measure('thigh', plain);
  assert.equal(a.rise, 0);
  const dent = plain.map((r, i) => [r[0], r[1] + (i >= 47 && i <= 52 ? 35 : 0), r[2], r[3]]);
  const b = measure('thigh', dent);
  assert.ok(b.rise > 5 && b.bow > 5);
});
test('missing slice and missing limb cannot pass', () => {
  const q = plain.slice();
  q[40] = null;
  assert.throws(() => measure('calf', q), /Incomplete/);
  assert.throws(() => collect().inspect('tree', 12, []), /Missing leg/);
});
test('dropped lesson or changed angle needs review', () => {
  assert.equal(compare({ tree: {} }, {}).length, 1);
  assert.equal(compare({ tree: { bend: 159 } }, { tree: { bend: 110 } }).length, 1);
});
