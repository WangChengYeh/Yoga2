import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow } from './helpers/level-flow.js';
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

test('issue 627: 「程式要重新整理一下」, and 回地圖 in the second before it: the page is not started again', async () => {
  const asked = [], said = [], code = { mayRestart: true, load: async () => { throw Object.assign(new Error('Importing a module script failed'), { why: 'remembered' }); }, restart: r => asked.push(r) };
  for (const leaves of [false, true]) {
    said.length = asked.length = 0; const t = levelFlow({ code, say: text => said.push(text) }); try {
      t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => said.some(s => /重新整理/.test(s))));
      if (leaves) t.flow.dispatch({ type: 'map', by: 'top-button' }); await t.until(() => false, 1700);
      assert.deepEqual(asked, leaves ? [] : [{ level: 'robots' }]); if (leaves) assert.equal(t.flow.state.phase, 'map');
    } finally { t.end(); }
  }
});
