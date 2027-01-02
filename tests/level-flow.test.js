// The levels' flow, run (tests/helpers/level-flow.js): what she leaves behind when she leaves in the middle of something.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { levelFlow, settle } from './helpers/level-flow.js';
import { doorFront } from '../src/coach/roam/level-layout.js';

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
      assert.match(readFileSync('src/app.js', 'utf8'), /use: c => \{.*yogaAI\.lesson\(Boolean\(levels\?\.inLevel\(\)\)\);/);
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
      t.play.setMode(false); t.play.setMode(true); t.play.place(0, 0, 0); // the page anew: she is out of the hall's door, standing, the view its own
      t.play.aim('street', { now: true, facing: 0 }); assert.notEqual(way(), was);
      t.flow.standOnMap(kept); assert.equal(way(), was); assert.equal(t.play.state.heading, 3);
      t.flow.standOnMap({ x: 7.6, z: 6.2, heading: 0 }); assert.equal(t.play.active(), true, 'one kept by an older version has only her place');
    });
  } finally { t.end(); }
});

test('issue 3124: sent to a level while she is still loading, she goes: she is not put back where she stood before the reload', async () => {
  const t = levelFlow(); try {
    const kept = { x: 7.6, z: 6.2, heading: 0 }; assert.equal(t.flow.standOnMap(kept), true, 'nobody sent her: where she stood');
    assert.match(t.flow.command({ name: 'go_level', arguments: { number: 1 } }), /走去第 1 關/); assert.equal(t.play.state.busy, true);
    assert.equal(t.flow.standOnMap(kept), false); assert.equal(t.play.state.busy, true, 'still on her way');
  } finally { t.end(); }
});

test('issue 420: a level\'s lesson is over: what she says of the level waits for the lesson\'s last words, and is let go when its page is left', async () => {
  const cut = [], turn = []; let over = 0;
  const t = levelFlow({ say: text => cut.push(text), sayInTurn: (text, how) => turn.push([text, how?.keep]), voice: { pause() {}, resume() {}, over: () => over++ } }); try {
    await intoLesson(t); cut.length = turn.length = 0; const was = over;
    t.flow.dispatch({ type: 'lesson-done' }); assert.ok(await t.until(() => t.flow.state.phase === 'result'));
    assert.equal(turn.filter(([text, keep]) => /^第 \d+ 關/.test(text) && keep >= 10000).length, 1); assert.deepEqual(cut, []); assert.equal(over, was);
    // The Tour, between the two sentences: she is silent for a moment, and the second is still to come.
    assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /speaking: \(\) => Boolean\(speaking\(\)\) \|\| pausedAt != null \|\| document\.hidden \|\| doneLine\?\.state === 'waiting',/);
    t.flow.dispatch({ type: 'map', by: 'test' }); assert.equal(over, was + 1);
  } finally { t.end(); }
});

test('issue 2055: sent from one level to another, she is on her way: the page is not started anew under her for a new building, not in the dark on the way out either', async () => {
  const t = levelFlow(); try {
    t.play.setMode(true); assert.equal(Boolean(t.flow.leaving()), false); t.flow.dispatch({ type: 'go', id: 'house-1' }); assert.ok(await t.until(() => t.flow.inLevel()));
    let seen = false; t.flow.dispatch({ type: 'go', id: 'pets' }); assert.ok(await t.until(() => { if (!t.flow.inLevel() && t.flow.leaving()) seen = true; return seen; }), 'out of the level, still leaving');
    assert.match(readFileSync('src/app.js', 'utf8'), /free: \(\) => freeNow\(\) && !onHerWay\(\) && !atSomething\(\)/); assert.match(readFileSync('src/app.js', 'utf8'), /const onHerWay = [^\n]*levels\?\.leaving\?\.\(\)[^\n]*s\.busy \|\| s\.ride/);
  } finally { t.end(); }
});

test('issue 2066: a building made again starts the page anew only between things: not in a lesson that waits, with the menu open, at a question, between two of Yoga\'s courses, before a result', () => {
  const [, body] = readFileSync('src/app.js', 'utf8').match(/const atSomething = \(\) => ([^\n;]*);/), at = ({ reasons = [], tour = false, town = false, room = false, time = 0 }) => new Function('pause', 'levels', 'playMode', 'state', `return ${body}`)({ reasons }, { tourRunning: tour, changing: () => room }, { active: () => town }, { time });
  assert.equal(at({}), false, 'the hall, nothing begun'); assert.equal(at({ town: true, time: 46 }), false, 'the town'); assert.equal(at({ room: true, time: 46 }), false, 'a room');
  for (const [why, now] of Object.entries({ 'a lesson that waits': { time: 46 }, 'the menu': { reasons: ['menu'] }, 'a question in the town': { reasons: ['hearing'], town: true }, 'the Tour': { tour: true, town: true } })) assert.equal(at(now), true, why);
});

test('issue 2646: 「下一關」 on the map goes where the result said: after the level just done; with none done, the first', async () => {
  const kept = done => { const all = new Map([['yoga2.levels.v1', JSON.stringify({ version: 1, done: Object.fromEntries(done.map(id => [id, { at: '2026-12-26' }])), last: done.at(-1) ?? null })]]); return { getItem: k => all.get(k) ?? null, setItem: (k, v) => all.set(k, v) }; };
  for (const [done, says] of [[['street-1'], /第 7 關/], [['house-1', 'street-1'], /第 7 關/], [[], /第 1 關|第 2 關/]]) {
    const t = levelFlow({ storage: kept(done) }); try { t.play.setMode(true); assert.match(t.flow.command({ name: 'next_level', arguments: {} }), says, done.join()); } finally { t.end(); }
  }
});
