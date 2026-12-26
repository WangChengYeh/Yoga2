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

// Round 67: the levels are all open, so the last one missing is often not the last one in the list: finishing 第 7 關 last, she only offered the next, done long ago.
test('issue 2150: the level that was the last one missing says that every level is done, whichever it is; done once more, it offers the next as before', async () => {
  const said = [], kept = {}; let t = levelFlow(); const levels = t.flow.state.levels; t.end(); const here = levels.find(l => l.id === 'ring-1'), next = levels.find(l => l.id === 'robots');
  kept['yoga2.levels.v1'] = JSON.stringify({ version: 1, done: Object.fromEntries(levels.filter(l => l !== here).map(l => [l.id, { at: 1 }])) });
  t = levelFlow({ say: text => said.push(text), sayInTurn: text => said.push(text), storage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } } }); try {
    const lesson = async () => { assert.ok(await t.until(() => t.flow.state.phase === 'lesson')); said.length = 0; t.flow.dispatch({ type: 'lesson-done' }); assert.ok(await t.until(() => said.length)); return said.at(-1); };
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: here.id }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' });
    assert.equal(await lesson(), `第 ${here.number} 關完成了！全部的關卡都完成了。`);
    t.flow.dispatch({ type: 'again' }); assert.equal(await lesson(), `第 ${here.number} 關完成了！可以說「下一關」去${next.name}，或說「回地圖」。`);
  } finally { t.end(); }
});

// Round 67: a person whose every movement was 平均 98–99 % read 「過關！ 像教練 7.5」: the ways in and out, where the app says it does not compare, were in it.
test('issue 2150: the level\'s numbers count the holds alone, as each movement\'s own result does; while nobody is seen, only 在鏡頭 falls', async () => {
  let hold = false, now = { inFrame: 9, match: 3 }; const kept = {}; const t = levelFlow({ holding: () => hold, getScores: () => now, storage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } } }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); assert.ok(await t.until(() => t.flow.state.phase === 'show')); t.flow.dispatch({ type: 'skip' }); assert.ok(await t.until(() => t.flow.state.phase === 'lesson'));
    for (let i = 0; i < 20; i++) t.flow.update(); hold = true; now = { inFrame: 9, match: 9 }; for (let i = 0; i < 20; i++) t.flow.update(); now = { inFrame: 0, match: 0 }; for (let i = 0; i < 20; i++) t.flow.update();
    t.flow.dispatch({ type: 'lesson-done' }); await settle(50); const { inFrame, match } = JSON.parse(kept['yoga2.levels.v1']).done.robots; assert.deepEqual({ inFrame, match }, { inFrame: 4.5, match: 9 });
  } finally { t.end(); }
});

test('issue 2150: the Tour\'s first course ends with where she goes next, not with the day being done; the Tour stopped, or the hall by itself, as ever', async () => {
  const used = [], course = { use: c => used.push(c), leave() {}, start() {}, resume() {}, playing: () => false, complete: () => false }, t = levelFlow({ course }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'hall-1' }); assert.equal(used.at(-1).id, 'level:hall-1'); assert.equal(used.at(-1).done(), null); t.play.setMode(true);
    void t.flow.tour(); const n = used.length; assert.ok(await t.until(() => used.length > n)); assert.match(used.at(-1).done(), /^第 1 關完成/); t.flow.stopTour(); assert.equal(used.at(-1).done(), null);
  } finally { t.flow.stopTour(); t.end(); }
});
