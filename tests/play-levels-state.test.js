import test from 'node:test';
import assert from 'node:assert/strict';
import { initialLevelState, reduceLevel, PHASES } from '../src/flow/play-levels-state.js';

const order = [{ id: 'a', show: 'x' }, { id: 'b', show: null }, { id: 'c', show: 'y' }];
const step = (state, ...events) => events.reduce((s, e) => reduceLevel(s, e, { order, isOpenAt: i => i < 2 }), state);

test('one level, start to end: map → enter → show → to-mat → lesson → result → next', () => {
  let s = step(initialLevelState(), { type: 'go', id: 'a' });
  assert.deepEqual([s.phase, s.level], ['enter', 'a']);
  const seen = [s.phase];
  for (const type of ['entered', 'show-done', 'at-mat', 'lesson-done']) { s = step(s, { type }); seen.push(s.phase); }
  assert.deepEqual(seen, ['enter', 'show', 'to-mat', 'lesson', 'result']);
  s = step(s, { type: 'next' });
  assert.deepEqual([s.phase, s.level], ['enter', 'b']);
  assert.ok(PHASES.includes(s.phase));
});

test('a level with no show goes straight to the mat; skip ends a show; again repeats the lesson', () => {
  assert.equal(step(initialLevelState(), { type: 'go', id: 'b' }, { type: 'entered' }).phase, 'to-mat');
  assert.equal(step(initialLevelState(), { type: 'go', id: 'a' }, { type: 'entered' }, { type: 'skip' }).phase, 'to-mat');
  const result = step(initialLevelState(), { type: 'go', id: 'a' }, { type: 'entered' }, { type: 'skip' }, { type: 'at-mat' }, { type: 'lesson-done' });
  assert.equal(step(result, { type: 'again' }).phase, 'to-mat');
});

test('a closed level does not open; back to the map from anywhere; out-of-step events change nothing', () => {
  const map = initialLevelState();
  assert.equal(step(map, { type: 'go', id: 'c' }), map, 'c is closed');
  assert.equal(step(map, { type: 'go', id: 'nope' }), map);
  const show = step(map, { type: 'go', id: 'a' }, { type: 'entered' });
  assert.equal(step(show, { type: 'go', id: 'b' }), show, 'no jumping to another level mid-level');
  assert.equal(step(show, { type: 'lesson-done' }), show);
  assert.deepEqual(step(show, { type: 'map' }), { phase: 'map', level: null });
  // The last level's next is the map.
  const last = reduceLevel({ phase: 'result', level: 'c' }, { type: 'next' }, { order, isOpenAt: () => true });
  assert.deepEqual(last, { phase: 'map', level: null });
});
