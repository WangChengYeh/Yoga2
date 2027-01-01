import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, gap } from '../tools/coach-glb/body-lab/elbow/sample.mjs';

test('issue 2031: Luna, Street Crown: no sharp ridge above the right elbow during the closing hold', async () => {
  const frame = await sample();
  // Distance in micrometres from the middle ring to its neighbours' chord.
  // J4 before the correction: 4.29–4.45 mm. This limit is for this view only.
  const first = frame(80.2);
  for (let tick = 802; tick <= 811; tick++) {
    const distance = gap(frame(tick / 10));
    assert.ok(distance <= 2000, `at ${tick / 10} s: gap ${distance} µm`);
  }
  frame(0);
  assert.deepEqual(frame(80.2), first, 'replaying the hold does not accumulate the correction');
});
