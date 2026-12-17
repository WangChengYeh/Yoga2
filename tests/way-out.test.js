import test from 'node:test';
import assert from 'node:assert/strict';
import { createWayOut } from '../src/flow/way-out.js';

// Issue 832: 「去第 3 關」 said while the screen was still dark from 「回地圖」 was answered 好 and then forgotten.
test('issue 832: a place asked for on the way out is kept until she stands on the street, and given once', () => {
  const way = createWayOut(); assert.equal(way.out, false); way.begin(); assert.equal(way.out, true);
  assert.equal(way.ask('beach-1'), true); assert.equal(way.end(), 'beach-1'); assert.equal(way.out, false); assert.equal(way.end(), null);
});
test('a place asked for in the level itself is kept too; the last one counts, and 回地圖 alone means nowhere', () => {
  const way = createWayOut(); way.ask('house-1'); way.begin(); way.ask('beach-1'); assert.equal(way.end(), 'beach-1');
  way.begin(); way.ask('beach-1'); way.ask(null); assert.equal(way.end(), null);
});
