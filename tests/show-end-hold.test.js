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
