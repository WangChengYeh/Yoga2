// issue 2477 (ChengYeh, 2026-12-26: 「你应该要收到露娜讲什么话或预计讲什么话的资讯吧？」): what she says, what waits and what comes, each with its seconds; and a wait that ends when it happens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteSpeech, cuesAhead, HAPPENS } from '../src/flow/remote-speech.js';
import { createRemoteEvents } from '../src/flow/remote-events.js';
import { guidanceAt } from '../src/coach/lesson/guidance.js';
import { createLines } from '../src/coach/talk/lines.js';

test('issue 2477: a lesson\'s cues to come are those the narrator will say, at their seconds, sooner at a quicker speed; none while it stands still', () => {
  const list = cuesAhead({ time: 0, speed: 1, playing: true }); assert.ok(list.length > 3); for (const c of list) { assert.equal(guidanceAt(c.in_seconds + .01).text, c.text); assert.ok(c.in_seconds > 0 && c.in_seconds <= 60); }
  assert.equal(cuesAhead({ time: 0, speed: 2, playing: true })[0].in_seconds, Math.round(list[0].in_seconds / 2 * 10) / 10); assert.deepEqual(cuesAhead({ time: 0, speed: 1, playing: false }), []);
  assert.match(cuesAhead({ time: 0, speed: 1, playing: true }, 1e6).at(-1).text, /完成了/, 'to the end of the course and no further');
});

function speech(over = {}) { let at = 0; const jobs = [], v = { audible: true, speech: { saying: null, waiting: [], guiding: true } }, talk = [], seen = { lesson: [true, 1], screen: ['小鎮'], moving: true };
  const s = createRemoteSpeech({ voice: () => v, state: { time: 0, speed: 1, playing: false }, inLesson: () => false, talk: () => talk, look: () => seen, clock: () => at, after: f => jobs.push(f), ...over });
  return { s, v, talk, seen, pass(ms) { for (let i = 0; i < ms / 100; i++) { at += 100; jobs.splice(0).forEach(f => f()); } } }; }

test('issue 2477: what she is on, what waits, the show\'s and the taxi\'s lines in their order, and her last ones', () => {
  const h = speech({ show: () => [{ in_seconds: 9, text: '進場' }, { in_seconds: 90, text: '太遠' }], taxi: () => ({ in_seconds: 4, text: '山頂站到了，下車囉！' }) }); h.v.speech = { saying: '好', waiting: ['下一句'], guiding: true }; h.talk.push({ who: 'coach', text: '你好', at: 0 }, { who: 'person', text: '嗨', at: 0 }); h.pass(2000);
  assert.deepEqual(h.s.now(), { aloud: true, saying: '好', waiting: ['下一句'], coming: [{ in_seconds: 4, text: '山頂站到了，下車囉！', from: 'taxi' }, { in_seconds: 9, text: '進場', from: 'show' }], just_said: [{ seconds_ago: 2, text: '你好' }] });
});

test('issue 2477: the wait ends the moment it happens, or says that it did not', async () => {
  const cases = { speech_end: h => { h.v.speech = { saying: null, waiting: [] }; }, speech: h => h.talk.push({ who: 'coach', text: 'x', at: 500 }), arrived: h => { h.seen.moving = false; }, lesson: h => { h.seen.lesson = [true, 2]; }, screen: h => { h.seen.screen = ['第 3 關']; } };
  assert.deepEqual(Object.keys(cases), Object.keys(HAPPENS));
  for (const [what, happens] of Object.entries(cases)) {
    const h = speech(); h.v.speech = { saying: '說', waiting: ['等'] }; let got = null; h.s.wait(what, 10).then(r => { got = r; }); h.pass(3000); await null; assert.equal(got, null, what); happens(h); h.pass(200); await null; await null; assert.equal(got.happened, true, what); assert.ok(got.waited <= 3.2, what);
    const never = speech(); never.v.speech = { saying: '說', waiting: [] }; let none = null; never.s.wait(what, 2).then(r => { none = r; }); never.pass(2100); await null; await null; assert.equal(none.happened, false, what);
  }
});

test('issue 2477: the lines that wait are there as words; the event of a line says what comes after it', () => {
  const lines = createLines({ speak() {}, busy: () => 'speaking', current: () => null, now: () => 0, setTimer: () => 1, clearTimer() {} }); lines.say('一'); lines.say('二'); assert.deepEqual(lines.texts, ['一', '二']);
  let speechNow = { saying: null, coming: [] }; const events = createRemoteEvents({ now: () => ({ screen: {}, lesson: null, speech: speechNow }) }), poll = cursor => events.poll({ name: 'coach.speech', ...(cursor ? { cursor } : {}) }).result;
  const first = poll(); speechNow = { saying: '好，走吧', coming: [{ in_seconds: 5, text: '到了' }] }; const next = poll(first.cursor); assert.equal(next.events.length, 1); assert.equal(next.events[0].data.coming[0].text, '到了'); speechNow = { saying: null, coming: [] }; assert.equal(poll(next.cursor).events.length, 0, 'silence is no line');
});
