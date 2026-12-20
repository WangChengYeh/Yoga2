// Issue 1365 (「為什麼馬路有圍欄在前方」) and 1366 (「奇怪的圍欄」): the white posts of the road up stood on the car's road where the
// road up leaves it, and along a shoulder levelled to the road. They stand only where the ground really falls away beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { postSpots, POST_DROP } from '../src/coach/roam/hill-road.js';
import { HILL, groundAt } from '../src/coach/roam/hill.js';
import { ROAD, offRoad } from '../src/coach/roam/road.js';
import { groundOut, inCity } from '../src/coach/roam/mountains.js';

test('issues 1365, 1366: no post on the car\'s road, none where the ground beside the road up does not fall away', () => {
  const ground = (x, z) => (inCity(x, z) ? groundAt(x, z) : Math.max(groundAt(x, z), groundOut(x, z)));
  for (const [x, y, z] of postSpots(HILL.wide / 2)) {
    assert.ok(offRoad(x, z) >= ROAD.width / 2 + .3, `a post on the car's road at ${x.toFixed(1)},${z.toFixed(1)}`);
    assert.ok(y - ground(x, z) >= POST_DROP, `a post where the ground does not fall away at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
});
