// A person's own course pack in use: it is read from the browser's store when course.js starts, so the store is filled first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pack = { format: 'yoga2-course-pack/1', id: 'mine', name: '拜日式', poses: {
  low: { lunge: { front: 'right', stride: 32, back: 60 } },
  dog: { from: 'stand', floor: { trunk: -40, head: -60, thigh: -105, shin: -105, foot: -20, arm: -40, forearm: -40, hand: 0 } } },
lessons: [
  { id: 'sun', name: '[晨間] 拜日*', steps: [
    { state: 'MOVEMENT', seconds: 5, pose: 'low', show: '右腳往前跨', say: '右腳往前跨。' }, { state: 'HOLD', seconds: 10, pose: 'low', show: '右腳在前，停住', say: '右腳在前。' },
    { state: 'MOVEMENT', seconds: 6, pose: 'dog', show: '下犬式', say: '下犬式。' }, { state: 'HOLD', seconds: 10, pose: 'dog', show: '下犬式', say: '停住。' }] },
  { id: 'odd', name: '…', steps: [{ state: 'HOLD', seconds: 5, pose: 'stand', show: '站好', say: '站好' }] }],
courses: [{ id: 'c', name: '*新手課（一）', lessons: ['sun'] }, { id: 'd', name: '…', lessons: ['odd'] }] };
const saved = new Map([['yoga2.coursePacks', JSON.stringify([JSON.stringify(pack)])]]);
globalThis.localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) };
// The very module voice-controls.js reads (a module is one per address, its version too): the course in use is its state.
const C = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
const { classifyControl } = await import('../src/coach/talk/voice-controls.js');

test('issue 1838: a pack\'s lesson that stands and then goes to the floor: she keeps the side the words say, and turns on without turning back', () => {
  assert.deepEqual(C.PACK_ERRORS, []); const lesson = C.ALL_LESSONS['mine-sun']; assert.ok(lesson.side, 'filmed from the side');
  for (let t = 0; t <= lesson.duration; t += .25) {
    const mine = C.motionAt('mine-sun', t), hers = C.coachMotionAt('mine-sun', t);
    assert.equal(hers.lunge?.front, mine.lunge?.front, `at ${t} s her front foot is the person's: a side lesson is compared as it is, all of it`);
  }
  let last = C.coachTurn(C.coachMotionAt('mine-sun', 14.9));
  assert.ok(last > C.SIDE_TURN * .95, 'in the lunge she is turned to her side');
  for (let t = 14.95; t <= 21; t += .05) { const turn = C.coachTurn(C.coachMotionAt('mine-sun', t)); assert.ok(turn > last - .12, `at ${t.toFixed(2)} s she snapped back: ${last} → ${turn}`); last = turn; }
  assert.ok(Math.abs(last - C.FLOOR_TURN) < .01, 'and ends lying across the picture');
});

test('issue 1839: names with brackets, stars or nothing to say: every spoken command still works, and the course is chosen by its words', () => {
  assert.equal(classifyControl('這句不是指令'), null); // threw 「Nothing to repeat」
  assert.equal(classifyControl('手要舉多高'), null);
  assert.deepEqual(classifyControl('換到新手課一'), { op: 'course', id: 'mine-c' });
  assert.equal(classifyControl('開始'), null, 'a name without a word is not chosen by 「開始」 alone');
  C.useCourse(C.COURSES.find(c => c.id === 'mine-c'));
  assert.deepEqual(classifyControl('跳到晨間拜日'), { op: 'lesson', index: 0 });
  C.useCourse(null);
  assert.equal(classifyControl('0.5倍')?.speed, .5); assert.equal(classifyControl('1.5倍')?.speed, 1.5);
});
