// issue 1751: the live game (flow/live-game.js) and its fingers and keys (devices/touch/live-input.js) run here with a fake show; no building of the
// app's own has a live game now, players' ones do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveGame } from '../src/flow/live-game.js';
import { onLiveInput } from '../src/devices/touch/index.js';

function page() {
  const on = new Map();
  return { documentElement: { clientWidth: 400 }, on,
    addEventListener(type, f) { if (!on.has(type)) on.set(type, new Set()); on.get(type).add(f); }, removeEventListener(type, f) { on.get(type)?.delete(f); },
    fire(type, e = {}) { for (const f of on.get(type) || []) f({ isPrimary: true, pointerId: 1, pointerType: 'touch', target: null, ...e }); },
    get listening() { return [...on.values()].reduce((n, s) => n + s.size, 0); } };
}
const inside = tag => ({ closest: s => (s.split(',').includes(tag) ? {} : null) });

test('issue 1751: a finger dragged over the page steers, and only that finger; a button keeps its own press', () => {
  const document = page(), drags = [], off = onLiveInput(document, { drag: (dx, width) => drags.push([dx, width]) });
  document.fire('pointermove', { clientX: 50 }); assert.deepEqual(drags, [], 'nothing is down');
  document.fire('pointerdown', { clientX: 100 }); document.fire('pointermove', { clientX: 130 }); document.fire('pointermove', { clientX: 120 });
  document.fire('pointermove', { clientX: 300, pointerId: 2 }); // a second finger
  document.fire('pointerup', { pointerId: 2 }); document.fire('pointermove', { clientX: 125 });
  assert.deepEqual(drags, [[30, 400], [-10, 400], [5, 400]]);
  document.fire('pointercancel'); document.fire('pointermove', { clientX: 200 }); assert.equal(drags.length, 3, 'let go');
  document.fire('pointerdown', { clientX: 0, target: inside('button') }); document.fire('pointermove', { clientX: 90 });
  document.fire('pointerdown', { clientX: 0, pointerType: 'mouse', button: 2 }); document.fire('pointermove', { clientX: 90 });
  assert.equal(drags.length, 3, 'a button, the other mouse button');
  off(); assert.equal(document.listening, 0, 'nothing listens after');
});

test('issue 1751: the arrow keys and a, d, w steer; letters typed in a box, or with Ctrl or ⌘, do not', () => {
  const document = page(), keys = []; onLiveInput(document, { key: dir => keys.push(dir) });
  for (const key of ['ArrowLeft', 'a', 'ArrowRight', 'd', 'ArrowUp', 'w', 'x', 'Enter']) document.fire('keydown', { key });
  assert.deepEqual(keys, [-1, -1, 1, 1, 0, 0]);
  for (const box of ['input', 'textarea', 'select']) for (const key of ['a', 'ArrowLeft']) document.fire('keydown', { key, target: inside(box) });
  document.fire('keydown', { key: 'a', ctrlKey: true }); document.fire('keydown', { key: 'w', metaKey: true });
  assert.equal(keys.length, 6);
});

/** A live show whose game keeps what it was told. */
function show() {
  const made = [];
  return { made, live: { create(options) {
    const game = { options, did: [], taught: false, ended: false, endedFor: 0, at: 0, view: () => ({ at: game.at }), choose: i => { game.did.push(`choose ${i}`); return i < 2; },
      drag: (dx, w) => game.did.push(`drag ${dx}/${w}`), key: d => game.did.push(`key ${d}`), hurry: () => game.did.push('hurry'), backFromLesson: () => { game.taught = true; game.did.push('back'); } };
    made.push(game); return game; } } };
}
const make = (over = {}) => { const document = page(), calls = { changed: 0, lesson: 0, ended: 0, log: [] };
  const live = createLiveGame({ document, changed: () => calls.changed++, lesson: () => calls.lesson++, ended: () => calls.ended++, onRuntime: (type, data) => calls.log.push(`${data.phase}:${data.code}`), storage: 'store', seed: () => 7, ...over });
  return { document, calls, live }; };

test('issue 1751: a live show starts its game, hears the page, and is quiet after it', () => {
  const { document, calls, live } = make(), s = show();
  assert.deepEqual([live.on, live.view, live.choose(0), live.hurry(), live.taught], [false, null, false, false, false], 'no game');
  live.step(); live.start(s, 'gates');
  assert.equal(live.on, true); assert.deepEqual([s.made[0].options.seed, s.made[0].options.tour, s.made[0].options.storage], [7, false, 'store']); assert.ok(calls.changed > 0, 'the bars are drawn');
  document.fire('pointerdown', { clientX: 10 }); document.fire('pointermove', { clientX: 14 }); document.fire('keydown', { key: 'ArrowLeft' });
  assert.equal(live.choose(1), true); assert.equal(live.choose(5), false, 'no such choice'); assert.equal(live.hurry(), true);
  assert.deepEqual(s.made[0].did, ['drag 4/400', 'key -1', 'choose 1', 'choose 5', 'hurry']); assert.deepEqual(calls.log, ['live-start:gates', 'live-choice:gates:1']);
  live.stop(); assert.deepEqual([live.on, document.listening], [false, 0]);
  live.start(s, 'gates'); live.start({ build() {} }, 'hall'); assert.deepEqual([live.on, document.listening], [false, 0], 'a show that is no game ends it');
});

test('issue 1751: the yoga lesson in the middle: the game waits with no fingers on it, and goes on, the same one, when she is back', () => {
  const { document, calls, live } = make(), s = show(); live.start(s, 'gates');
  s.made[0].options.lesson(); assert.equal(calls.lesson, 1); assert.equal(document.listening, 0); assert.equal(live.choose(0), false, 'she is on the mat');
  live.start(s, 'gates'); assert.equal(s.made.length, 1, 'not a new game'); assert.deepEqual(s.made[0].did, ['back']); assert.equal(live.taught, true);
  assert.ok(document.listening > 0); assert.equal(live.choose(0), true);
  live.start(s, 'gates'); assert.equal(s.made.length, 2, 'again: a fresh one'); assert.equal(live.taught, false);
});

test('issue 1751: each frame draws the bars when something changed; the Tour goes on once, a moment after the end', t => {
  let now = 1000; t.mock.method(performance, 'now', () => now);
  const { calls, live } = make(), s = show(); live.start(s, 'gates', { tour: () => true }); const g = s.made[0]; assert.equal(g.options.tour, true);
  const drawn = calls.changed; now += 1000; live.step(); assert.equal(calls.changed, drawn, 'nothing changed');
  g.at = 1; live.step(); g.at = 2; now += 50; live.step(); assert.equal(calls.changed, drawn + 1, 'not 60 times a second'); now += 200; live.step(); assert.equal(calls.changed, drawn + 2);
  g.ended = true; g.endedFor = 1; live.step(); assert.equal(calls.ended, 0); g.endedFor = 1.3; live.step(); live.step(); assert.equal(calls.ended, 1);
  live.start(s, 'gates'); s.made[1].ended = true; s.made[1].endedFor = 9; live.step(); assert.equal(calls.ended, 1, 'played by a person: it stays at the ending');
});

test('issue 3040: a non-steering live show (live.steers === false) keeps pointer drags for the camera while still hearing arrow keys', () => {
  const { document, live } = make();
  const steering = show();
  live.start(steering, 'gates');
  assert.equal(live.on, true);
  assert.equal(live.steers, true, 'default live show steers with finger drag');
  assert.equal(document.listening, 5, '4 pointer listeners + keydown');

  const nonSteering = show();
  nonSteering.live.steers = false;
  live.start(nonSteering, 'nightclub', { mv: true });
  assert.equal(live.on, true);
  assert.equal(live.steers, false, 'steers: false leaves finger drag to stage camera gestures');
  assert.equal(document.listening, 1, 'only keydown listens; no pointer listeners steal camera drag');
  document.fire('pointerdown', { clientX: 10 });
  document.fire('pointermove', { clientX: 80 });
  document.fire('keydown', { key: 'ArrowRight' });
  assert.deepEqual(nonSteering.made[0].did, ['key 1'], 'pointer drag ignored, arrow key still works');

  live.stop();
  assert.deepEqual([live.on, live.steers, document.listening], [false, false, 0]);
});
