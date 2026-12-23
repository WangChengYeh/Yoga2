// The levels' flow, run (tests/helpers/level-flow.js): what she leaves behind when she leaves in the middle of something.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { levelFlow, settle } from './helpers/level-flow.js';
import { doorFront } from '../src/coach/roam/level-layout.js';
import { LEVELS } from '../src/levels/index.js';

const hallDoor = t => { const h = t.play.state; return [h.x, h.z]; };
const intoLesson = async t => {
  t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' });
  assert.ok(await t.until(() => t.flow.state.phase === 'show'), 'the show is on');
  t.flow.dispatch({ type: 'skip' }); assert.ok(await t.until(() => t.flow.state.phase === 'lesson'));
};

test('issue 1851: leaving a level\'s lesson by turning the town on (「離開」, 「打開娛樂模式」) is the way out of that level: by its door, the town\'s view', async () => {
  const t = levelFlow(); try {
    await intoLesson(t); assert.equal(t.play.active(), false);
    assert.equal(t.play.setMode(true), '好，回到關卡地圖。');
    assert.ok(await t.until(() => t.play.active() && t.flow.state.phase === 'map'));
    const out = t.play.state; assert.deepEqual([out.x, out.z], [24.6, -6.2], 'before 第 9 關, not in the middle of the town'); assert.equal(out.shot, 'town');
    assert.ok(t.asked.includes('leave'), 'its course is let go');
  } finally { t.end(); }
});

test('issue 1851: 回地圖 pressed twice in a level\'s lesson: the yoga hall keeps its own background, not that venue\'s sky', async () => {
  const t = levelFlow({ venue: () => ({ default: { build: async () => ({ group: new THREE.Group(), sky: 0xe6eef1, dispose() {} }) } }) }); try {
    await intoLesson(t); assert.equal(t.scene.background?.getHex?.(), 0xe6eef1);
    t.flow.dispatch({ type: 'map', by: 'top-button' }); await settle(50); t.play.setMode(!t.play.active()); // the button's second press (act.top)
    assert.ok(await t.until(() => t.play.active())); await settle(300);
    t.flow.dispatch({ type: 'go', id: 'hall-1' }); assert.equal(t.play.active(), false); assert.equal(t.scene.background, null);
  } finally { t.end(); }
});

test('issue 1851: left while the door opens: the camera is the town\'s at once, and a venue that comes later is freed', async () => {
  let built = 0, freed = 0; const slow = { default: { build: async () => { await settle(700); built++; return { group: new THREE.Group(), dispose() { freed++; } }; } } };
  const t = levelFlow({ venue: () => slow }); try {
    t.play.setMode(true); t.flow.dispatch({ type: 'go', id: 'robots' }); await t.until(() => false, 200);
    t.flow.dispatch({ type: 'map', by: 'top-button' });
    assert.ok(await t.until(() => t.play.state.shot === 'town', 1500)); t.step(.05); const { camera: at } = t.play.state;
    assert.ok(at.distance > 30, `the whole town's view, not the door's (${at.distance} m)`);
    // In again at once, and out again: both venues are freed, neither run waits for ever at a door that is no longer opening.
    t.flow.dispatch({ type: 'go', id: 'robots' }); await t.until(() => false, 200); t.flow.dispatch({ type: 'map', by: 'top-button' });
    assert.ok(await t.until(() => built === 2 && freed === 2), `built ${built}, freed ${freed}`);
  } finally { t.end(); }
});

test('issue 1851: from the yoga hall straight to a level she starts at the hall\'s door, as by the button; and into the hall again from there', async () => {
  const t = levelFlow(); try {
    t.play.setMode(true); const door = hallDoor(t); t.flow.dispatch({ type: 'go', id: 'hall-1' }); assert.equal(t.play.active(), false);
    t.flow.command({ name: 'go_level', arguments: { number: 9 } }); assert.deepEqual(hallDoor(t), door); assert.notDeepEqual(door, [0, 0]);
    t.flow.dispatch({ type: 'go', id: 'hall-1' });
    // Tour begins in the hall: out of its door and in again, though she stands at it.
    t.flow.command({ name: 'go_level', arguments: { number: 1 } }); assert.equal(t.play.active(), true);
    assert.ok(await t.until(() => !t.play.active()), 'in through the door again');
  } finally { t.end(); }
});

// One flow for the three: they begin where the one before ends, in the town.
test('issues 1847, 1848, 1849: in the town, one flow', async s => {
  const t = levelFlow(); try {
    await s.test('issue 1847: the course begun at the yoga hall\'s door is the hall\'s: out in the town the AI is let go', async () => {
      // What app.js gives the AI's rule: as a level's lesson, the AI stayed on in the town and through every show after it.
      const { createYogaAI } = await import('../src/flow/ai-for-yoga.js'), ai = createYogaAI(), use = () => ai.lesson(Boolean(t.flow.inLevel()));
      assert.match(readFileSync('src/app.js', 'utf8'), /use: c => \{ yogaAI\.lesson\(Boolean\(levels\?\.inLevel\(\)\)\);/);
      t.play.setMode(true); ai.town(true); t.flow.dispatch({ type: 'go', id: 'hall-1' }); ai.town(false); use(); assert.equal(ai.wanted, true);
      t.play.setMode(true); ai.town(true); assert.equal(ai.wanted, false);
    });
    await s.test('issue 1848: the Cosplay 館 has the line her seven taps write on (app.js calls levels.tellChanging)', () => {
      assert.equal(typeof t.flow.tellChanging, 'function'); t.flow.tellChanging('再點 3 下');
      assert.match(readFileSync('src/app.js', 'utf8'), /tell: text => levels\?\.tellChanging\(text\)/);
    });
    await s.test('issue 1849: after a reload in the town the camera looks the way it did, though she had walked round a corner', () => {
      t.play.aim('street', { now: true }); t.play.place(7.6, 6.2, 3); // she has turned round; the street's view does not turn with her
      t.play.aim('street', { now: true }); const kept = t.flow.whereOnMap(), way = () => t.play.state.camera.horizontalDeg, was = way();
      t.play.setMode(false); t.play.setMode(true); // the page anew: she is out of the hall's door, the view its own
      t.play.aim('street', { now: true, facing: 0 }); assert.notEqual(way(), was);
      t.flow.standOnMap(kept); assert.equal(way(), was); assert.equal(t.play.state.heading, 3);
      t.flow.standOnMap({ x: 7.6, z: 6.2, heading: 0 }); assert.equal(t.play.active(), true, 'one kept by an older version has only her place');
    });
  } finally { t.end(); }
});

// Found by a tracer: the last level done first, and she said that all were.
test('issue 1853: the last level\'s end says that every level is done only when every one is; else what can be said next', async () => {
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
