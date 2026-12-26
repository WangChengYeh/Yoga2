// Issue 420 (the person: 「一句話沒講完整，就切畫面，很趕，要停一下」): when a show's time is up the screen
// waits for the coach's sentence to end, then one breath more, before it changes to the lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import { showEndHold, SHOW_END } from '../src/flow/play-levels.js';

const run = (talkUntil, { until = 10000, step = 100, limit = 30000 } = {}) => {
  let quietSince = null;
  for (let now = until - 500; now < limit; now += step) {
    const hold = showEndHold({ now, until, speaking: now < talkUntil, quietSince }); quietSince = hold.quietSince;
    if (hold.done) return now;
  }
  return null;
};

test('issue 420: the screen does not change while the coach is still saying the show\'s last line', () => {
  const changed = run(12000);                                   // she talks 2 s past the show's end
  assert.ok(changed >= 12000 + SHOW_END.breath, `waited for the sentence and a breath (changed at ${changed})`);
  assert.ok(changed <= 12000 + SHOW_END.breath + 200, 'and not much longer');
});

test('issue 420: a show whose lines were finished changes at once, as before', () => {
  assert.equal(run(9000), 10000);
});

test('issue 420: a voice that never ends does not hold the screen for ever', () => {
  const changed = run(Infinity);
  assert.ok(changed <= 10000 + SHOW_END.wait + SHOW_END.breath, `changed at ${changed}`);
});

test('issue 984: a lesson in the middle of a show that asks: her last words of it are said to the end, and a breath after, before the show goes on', async () => {
  const { saidOut } = await import('../src/coach/show/player.js'), last = saidOut(), at = (ms, speaking) => last.done(speaking, ms);
  assert.equal(at(0, false), false, 'she begins a moment after the lesson is over'); assert.equal(at(250, true), false); assert.equal(at(3000, true), false); assert.equal(at(3100, false), false); assert.equal(at(3100 + SHOW_END.breath, false), true);
  assert.equal(at(9000, false), false, 'the next lesson: anew'); last.reset(); assert.equal(at(20000, false), false); assert.equal(at(20000 + SHOW_END.breath, false), true, 'nothing said: only the breath');
});

test('issue 2645: a photo the tower took lies on the screen: the show does not go on to the lesson before it is gone', () => {
  const at = (now, looking) => showEndHold({ now, until: 10000, speaking: false, quietSince: null, looking }).done;
  assert.equal(at(10001, true), false); assert.equal(at(60000, true), false, 'however long it is looked at'); assert.equal(at(14200, false), true);
});
