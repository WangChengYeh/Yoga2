import test from 'node:test';
import assert from 'node:assert/strict';
import { createLines } from '../src/coach/talk/lines.js';

// She with a voice that is begun and ended by hand.
function her() {
  let now = 0, timer = null, saying = null, begun = false, hidden = false; const said = [];
  const lines = createLines({ now: () => now, setTimer: f => (timer = f, 1), clearTimer: () => { timer = null; }, hidden: () => hidden,
    speak: text => { said.push(text); saying = { text }; begun = false; }, busy: () => (begun ? 'speaking' : Boolean(saying)), current: () => saying, stop: () => { saying = null; } });
  return { lines, said, busy: () => Boolean(saying), answer: text => { saying = { text }; }, begin: () => { begun = true; }, end: () => { saying = null; begun = false; }, cut: () => { saying = null; begun = false; }, hide: on => { hidden = on; },
    pass(ms) { for (let t = 0; t < ms; t += 150) { now += 150; const f = timer; timer = null; f?.(); } } };
}

test('lines: one at a time, each with its state', () => {
  const h = her(), a = h.lines.say('一'), b = h.lines.say('二');
  assert.deepEqual([a.state, b.state], ['waiting', 'waiting']); h.begin(); assert.equal(a.state, 'speaking');
  h.pass(300); assert.deepEqual(h.said, ['一']); h.end(); assert.equal(a.state, 'over'); h.pass(150); assert.deepEqual(h.said, ['一', '二']);
});

test('lines: paused in the middle of a sentence, it is said again from its start, then the rest', () => {
  const h = her(), a = h.lines.say('一'); h.lines.say('二'); h.begin();
  h.lines.hold(); h.cut(); h.pass(20000); assert.deepEqual(h.said, ['一']); assert.equal(a.state, 'waiting');
  h.lines.go(); assert.deepEqual(h.said, ['一', '一']); h.begin(); h.end(); h.pass(150); assert.deepEqual(h.said, ['一', '一', '二']);
});

test('lines: too late is dropped, but not for the time the page was hidden', () => {
  const h = her(); h.lines.say('一'); h.lines.say('太晚'); h.pass(6300); h.end(); h.pass(150); assert.deepEqual(h.said, ['一']);
  h.hide(true); h.lines.say('等人回來'); h.pass(30000); assert.deepEqual(h.said, ['一']); h.hide(false); h.pass(150); assert.deepEqual(h.said, ['一', '等人回來']);
});

test('lines: clear and drop leave nothing to be said', () => {
  const h = her(); h.lines.say('一'); const b = h.lines.say('二'); h.lines.say('三'); b.drop(); assert.equal(h.lines.waiting, 1);
  h.lines.clear(); h.end(); h.pass(600); assert.deepEqual(h.said, ['一']); h.lines.hold(); h.lines.go(); assert.deepEqual(h.said, ['一']);
});

test('issue 1843: a show left in the middle of a line: that one is stopped too when it is asked for, an answer is not', () => {
  const h = her(); h.lines.say('一'); h.lines.say('二'); h.begin(); h.lines.clear({ stop: true }); assert.equal(h.busy(), false); h.pass(600); assert.deepEqual(h.said, ['一']);
  h.answer('好'); h.lines.clear({ stop: true }); assert.equal(h.busy(), true);
});
