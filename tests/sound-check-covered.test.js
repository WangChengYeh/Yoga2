// What the sound check on the phone may not call a fault (0.20.15 on the OnePlus, 2026-12-23), and what it still must.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coveredByHer, voicedSeconds } from '../scripts/sound-check.mjs';

const show = (...lost) => { const blocks = Array.from({ length: 60 }, (_, i) => ({ at: i / 2, loud: true, found: !lost.includes(i / 2) })); return { blocks, missing: lost }; };
test('issue 1636 the half second of music her line begins over (第 11 關, 22 s) is not a gap; one with no line of hers is', () => {
  const her = [{ start: 22.15, end: 24.4 }];
  assert.deepEqual(coveredByHer(show(22), her), { missing: [], covered: [22] });
  assert.deepEqual(coveredByHer(show(22), []), { missing: [22], covered: [] });
  assert.deepEqual(coveredByHer(show(10), her), { missing: [10], covered: [] });
});
test('issue 1636 music gone for a second or more is a gap, her voice there or not', () => {
  assert.deepEqual(coveredByHer(show(22, 22.5), [{ start: 22, end: 25 }]).missing, [22, 22.5]);
  assert.deepEqual(coveredByHer(show(0, 29.5), [{ start: 0, end: 30 }]).missing, [0, 29.5]); // nothing before or after to tell by
});
test('issue 1636 a pause at a comma is part of her line; a line that breaks off is short', () => {
  const v = n => Array(n).fill(-30), quiet = n => Array(n).fill(-70);
  assert.equal(voicedSeconds([...quiet(3), ...v(7), ...quiet(5), ...v(8), ...quiet(9)], -56), 2);
  assert.equal(voicedSeconds([...quiet(3), ...v(7), ...quiet(22)], -56), .7);
  assert.equal(voicedSeconds([...v(5), ...quiet(12), ...v(5)], -56), 1); // 1.2 s of nothing in it is not a comma
  assert.equal(voicedSeconds(quiet(30), -56), 0);
});
