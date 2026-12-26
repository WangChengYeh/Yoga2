// Issue 1604: devices/mic/echo.js had no test of its own. It decides whether what the microphone heard is the coach's own
// voice coming back (dropped) or the person (answered); a wrong answer paused the 沙灘排球 lesson (2026-12-14).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Echo } from '../src/devices/mic/echo.js';

const clock = () => { const timers = new Map(); let n = 0; return { timer: (fn, ms) => { timers.set(++n, { fn, ms }); return n; }, cancelTimer: (id) => timers.delete(id), run: () => { for (const [id, t] of [...timers]) { timers.delete(id); t.fn(); } }, timers }; };

test('issue 1604: what she just said, heard again, is her echo; a different sentence is the person', () => {
  const c = clock(), e = new Echo(c); e.remember('膝蓋伸長，到舒服就好。');
  assert.equal(e.is('膝蓋伸長到舒服就好'), true, 'the whole line, without its punctuation');
  assert.equal(e.is('到舒服就好'), true, 'a part of it');
  assert.equal(e.is('我想從旁邊看教練'), false, 'the person');
});

test('issue 1604: heard a little wrong (sound-alike characters) it is still her echo — the 2026-12-14 lesson pause', () => {
  const e = new Echo(clock()); e.remember('吐氣，非常慢地前傾');
  assert.equal(e.is('吐氣非常慢的前妻'), true, '6 of 8 characters are hers: 70 % is enough from six characters');
  assert.equal(e.likely('吐氣非常慢的前妻'), true);
});

test('issue 1604: a short command is never taken for her echo, even if she said the same word', () => {
  const e = new Echo(clock()); e.remember('我們先暫停一下，停在這裡');
  for (const cmd of ['暫停', '停', '繼續', '慢一點']) assert.equal(e.is(cmd), false, cmd);
  assert.equal(e.is('暫停一下停在這裡'), true, 'her whole line is');
});

test('issue 1604: the line before is kept with the next one; three seconds after she stops, nothing is hers', () => {
  const c = clock(), e = new Echo(c);
  e.remember('膝蓋伸長，到舒服就好'); e.remember('停在這裡');
  assert.equal(e.is('膝蓋伸長到舒服就好'), true, 'the first line\'s echo arriving after the second began');
  e.expire(); assert.equal([...c.timers.values()][0].ms, 3000);
  c.run(); assert.equal(e.is('膝蓋伸長到舒服就好'), false, 'forgotten'); assert.equal(e.likely('停在這裡'), false);
});

test('issue 1604: remembering a new line cancels the pending forget; clear forgets at once; nothing remembered, nothing is hers', () => {
  const c = clock(), e = new Echo(c); e.remember('吸氣'); e.expire(); assert.equal(c.timers.size, 1);
  e.remember('吐氣'); assert.equal(c.timers.size, 0, 'she spoke again: the forget is off');
  e.clear(); assert.equal(e.is('吐氣'), false);
  assert.equal(new Echo(clock()).is('任何話'), false); assert.equal(e.is(''), false);
});

test('issue 1604: only the last 80 letters are kept', () => {
  const e = new Echo(clock()); e.remember('一'.repeat(100)); assert.equal(e.text.length, 80);
});

test('issue 2400: her own words first heard 0.5 s after she ended are still her echo; 0.7 s after, they are the person\'s', () => {
  let at = 0; const e = new Echo({ ...clock(), now: () => at });
  e.remember('我選先做瑜伽暖身'); at = 2000; e.expire(); // she ends at 2 s
  at = 2500; assert.equal(e.is('先做瑜伽暖身'), true, '0.5 s');
  at = 2700; assert.equal(e.is('先做瑜伽暖身'), false, '0.7 s');
  at = 3500; assert.equal(e.is('先做瑜伽暖身', { since: 2500 }), true, 'it is when the words began that counts, not when they are finished');
});

test('issue 2547: 「停止 Full Class」 while she still says that it begins is the person\'s: the word that turns it off she has not said; a switch of the menu the same', () => {
  const says = (line, more) => { const e = new Echo(clock()); e.remember(line); if (more) e.remember(more); return e; };
  for (const w of ['停止 Full Class', '結束 full class', '停止Full Class。', '關掉 Full Class']) assert.equal(says('好，開始 Full Class。', 'Full Class，第 1 堂：基本課程一。').is(w, { final: true }), false, w);
  assert.equal(says('好，開啟教練語音回覆。').is('關閉教練語音回覆'), false); assert.equal(says('好，關閉教練語音回覆。').is('打開教練語音回覆'), false); assert.equal(says('Full Class').is('停止 Full Class'), false);
  // Her own words are still hers, the ones with such a word in them too.
  for (const w of ['開始 Full Class', 'Full Class第1堂', 'full class 第一堂基本課程']) assert.equal(says('好，開始 Full Class。', 'Full Class，第 1 堂：基本課程一。').is(w), true, w);
  assert.equal(says('先說「回地圖」，停止 Tour，再說「Full Class」').is('停止Tour再說Full Class'), true); assert.equal(says('結束以後再休息一下').is('結束以後在休息一下'), true);
});

test('issue 2547: each line of hers is forgotten 3 s after it ended, though she talks on', () => {
  let at = 0; const e = new Echo({ ...clock(), now: () => at });
  e.remember('好，開始 Full Class。'); at = 2000; e.remember('Full Class，第 1 堂：基本課程。'); at = 4000;
  assert.equal(e.is('開始 full class', { final: true }), true, '2 s after: it can still come back');
  at = 6000; e.remember('好，Full Class 停了。'); at = 7000;
  assert.equal(e.is('開始 full class', { final: true }), false, '5 s after: the person');
  assert.equal(e.is('開始 full class', { since: 4500, final: true }), true, 'first heard in time: hers, though finished late');
  const off = new Echo(clock()); off.remember('好，Full Class 停了。');
  assert.equal(off.is('開始 full class', { final: true }), false, 'on again, right after she said that it stopped');
});
