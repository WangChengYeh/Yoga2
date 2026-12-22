import test from 'node:test';
import assert from 'node:assert/strict';
import { people, MIN_JOINTS } from '../src/coach/watch/seen.js';
import { createFrameProcessor } from '../src/coach/watch/pose-frame.js';

const pose = (dx = 0, n = 33, s = 1) => Array.from({ length: 33 }, (_, i) => i < n ? { x: .3 + dx + (i % 5) * .05 * s, y: .1 + Math.floor(i / 5) * .12 * s, visibility: .99, presence: .99 } : { x: .5, y: .5, visibility: .1 });

// Issue 1797: one person close to the phone got 「畫面中請只留一位練習者」: the model found them twice, or a ghost of a few joints.
test('issue 1797: the same person found twice is one person; a ghost of a few joints is nobody; two people apart are two', () => {
  assert.deepEqual(people([pose(), pose(.01)]), [0], 'twice, overlapping: one');
  assert.deepEqual(people([pose(), pose(0, MIN_JOINTS - 1)]), [0], 'a ghost: nobody');
  assert.deepEqual(people([pose(-.28, 33, .5), pose(.3, 33, .5)]).length, 2, 'two people side by side: two');
  assert.deepEqual(people([pose(0, 3), pose()]), [1], 'the one with more joints seen comes first');
  assert.deepEqual(people([]), []);
});

test('issue 1797: the pose frame gives the pose rules the people, not the model\'s raw finds', async () => {
  const lm = [pose(), pose(.01)], detector = { detectForVideo: () => ({ landmarks: lm, worldLandmarks: [{ w: 0 }, { w: 1 }], close() {} }), close() {} };
  const out = await createFrameProcessor({ detector }).detect({}, 1, { face: false });
  assert.equal(out.landmarks.length, 1); assert.equal(out.worldLandmarks.length, 1);
});
