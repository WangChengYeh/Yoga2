// The Tour stopped from the menu, and what is said when the last level is done, in the levels' real flow (tests/helpers/level-flow.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFlow, settle } from './helpers/level-flow.js';
import { LEVELS } from '../src/levels/index.js';

// Found by a tracer: 停止 Tour (Yoga the same) in the ⋯ menu while she walks to a door: she walked on, and went in.
test('issue 1850: 停止 Tour or Yoga while she walks to a door for it: she stops there; on her way out of a level, she stays before its door', async () => {
  const t = levelFlow(); try {
    t.play.setMode(true); void t.flow.tour(); assert.ok(await t.until(() => t.play.state.doing === 'walk')); assert.equal(t.flow.stopTour(), true); assert.equal(t.flow.tourRunning, false); assert.equal(t.play.state.busy, false); assert.equal(t.flow.stopTour(), false);
    const at = [t.play.state.x, t.play.state.z]; await t.until(() => false, 900); assert.deepEqual([t.play.state.x, t.play.state.z], at, 'she stands where she was'); assert.equal(t.play.active(), true);
    // Yoga pressed in a level: out by its door and to the hall; stopped while the screen is dark.
    t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' }); assert.ok(await t.until(() => t.flow.state.phase === 'lesson')); void t.flow.yoga(); await settle(120); assert.equal(t.flow.state.phase, 'map'); t.flow.command({ name: 'go_level', arguments: { number: 1 } }, 'tour'); assert.equal(t.flow.stopTour(), true);
    assert.ok(await t.until(() => t.play.active())); await t.until(() => false, 900); assert.deepEqual([t.play.state.x, t.play.state.z, t.play.state.busy], [24.6, -6.2, false]);
  } finally { t.flow.stopTour(); t.end(); }
});

// Found by a tracer: the last level done first, and she said that all were.
test('issue 1850: the last level\'s end says that every level is done only when every one is; else what can be said next', async () => {
  for (const all of [false, true]) {
    const said = [], kept = {}; let t = levelFlow(); const levels = t.flow.state.levels; t.end();
    if (all) kept['yoga2.levels.v1'] = JSON.stringify({ version: 1, done: Object.fromEntries(levels.map(l => [l.id, { at: 1 }])) });
    t = levelFlow({ say: text => said.push(text), sayInTurn: text => said.push(text), storage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } } }); try {
      const last = levels.filter(l => !LEVELS.find(x => x.id === l.id).kind).at(-1); t.play.setMode(true); t.flow.dispatch({ type: 'go', id: last.id });
      assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' }); assert.ok(await t.until(() => t.flow.state.phase === 'lesson')); t.flow.dispatch({ type: 'lesson-done' });
      assert.ok(await t.until(() => said.length)); assert.equal(said.at(-1), `第 ${last.number} 關完成了！${all ? '全部的關卡都完成了。' : '這是最後一關，可以說「回地圖」去選別關。'}`);
    } finally { t.end(); }
  }
});
