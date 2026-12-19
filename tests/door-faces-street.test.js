import test from 'node:test';
import assert from 'node:assert/strict';
import { alongStreet, TOWN_ENDS, gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';

test('out of every door she faces along the street, to its farther end (issue 1282 「門出來應該轉90度延著主街」)', () => {
  assert.ok(TOWN_ENDS.east - TOWN_ENDS.west > 40, 'the town is long east–west');
  for (const spot of gateSpots(GATES_PER_MAP)) {
    const h = alongStreet(spot.x), across = Math.abs(Math.cos(h)), towards = Math.sign(Math.sin(h));
    assert.ok(across < 1e-9, `at x ${spot.x}: along the street (east or west), not across it to the house in front`);
    const ahead = towards > 0 ? TOWN_ENDS.east - spot.x : spot.x - TOWN_ENDS.west, behind = towards > 0 ? spot.x - TOWN_ENDS.west : TOWN_ENDS.east - spot.x;
    assert.ok(ahead >= behind, `at x ${spot.x}: more of the town ahead (${ahead.toFixed(1)} m) than behind (${behind.toFixed(1)} m)`);
  }
});
