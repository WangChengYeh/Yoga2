// What is heard in a lesson: corrections, the AI, 「暫停」 (tests/helpers/lesson-heard.js: the real parts, on a clock of their own).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lesson, corrections, T } from './helpers/lesson-heard.js';

const LONG = '訓練重點課程'; // holds of 15 s and more
// Hardly a step, and an elbow bent: now the one, now the other is most off.
const wrong = (m, sway) => { if (m.lunge) m.lunge.stride *= .15; m.left.forearm += .6 * sway(3) ** 5; };

test('issue 1445: a correction she has begun is heard to its end, though the joint most off changes from one reading to the next', async t => {
  const h = await lesson(t, { course: LONG, wrong }); h.to('lunge'); h.dispatch({ type: 'play' }); await h.pass(75000); const end = T; h.end();
  const said = corrections(h).filter(r => r.start < end - 3000); assert.ok(said.length >= 2, `${said.length} corrections`);
  assert.deepEqual(said.filter(r => !r.whole && !/matched/.test(r.hint)), [], 'only a pose come right stops one');
  assert.ok(said.filter(r => r.whole).length >= 2, `${said.filter(r => r.whole).length} heard whole`);
});

test('issue 1445: the AI explains a correction only on a device that answers in about a second; on a slower one the camera goes on judging', async t => {
  for (const [answerMs, seconds, explains] of [[700, 45, true], [12000, 30, false]]) await t.test(`issue 1445: ${answerMs} ms an answer`, async t => {
    const h = await lesson(t, { course: LONG, answerMs, steady: true, wrong }); assert.equal(h.ai.answerMs, answerMs, 'measured on its greeting');
    h.to('lunge'); h.dispatch({ type: 'play' }); const before = h.reads; await h.pass(seconds * 1000); h.end();
    assert.equal(h.asked.includes('guidance'), explains); assert.ok(corrections(h).some(r => r.whole));
    assert.ok(h.reads - before > seconds * 1.9, `${h.reads - before} readings in ${seconds} s`);
  });
});

test('issue 2366: 「暫停」 stops her while the AI thinks, though no mouth is seen moving', async t => {
  const h = await lesson(t, { course: LONG, answerMs: 12000 }); h.voice.enableListening(); h.jaw = () => (Math.floor(T / 300) % 2 ? .3 : .05); await h.pass(3000);
  h.dispatch({ type: 'play' }); await h.pass(500); h.hear('我今天腰有點緊怎麼做比較好'); await h.pass(1000); h.jaw = () => .05; await h.pass(3500);
  h.hear('慢一點'); assert.doesNotMatch(h.node('voice-transcript').textContent, /慢一點/, 'other words need the mouth'); h.hear('暫停'); assert.match(h.node('voice-transcript').textContent, /^暫停/);
  await h.pass(9000); h.end(); assert.equal(h.state.playing, false); assert.ok(!h.heard.some(r => r.text === '慢慢來，舒服就好。' && r.start > T - 9000), 'the answer it stopped is not said');
});
test('issue 1842: 「暫停」 is heard while the AI thinks for long, and the camera goes on seeing the mouth (issue 2366)', async t => {
  const h = await lesson(t, { course: LONG, answerMs: 12000 }); h.voice.enableListening(); h.jaw = () => (Math.floor(T / 300) % 2 ? .3 : .05); await h.pass(3000);
  h.dispatch({ type: 'play' }); await h.pass(500); h.hear('我今天腰有點緊怎麼做比較好'); assert.equal(h.state.playing, false); await h.pass(6000);
  const reads = h.reads; await h.pass(500); assert.ok(h.reads > reads, 'the camera is read'); h.hear('外面的聲音'); assert.match(h.node('voice-status').textContent, /還在想上一句/);
  h.hear('暫停'); assert.match(h.node('voice-transcript').textContent, /暫停/); await h.pass(20000); h.end();
  assert.equal(h.state.playing, false); assert.ok(!h.heard.some(r => r.text === '慢慢來，舒服就好。' && r.start > T - 20000), 'the answer it stopped is not said');
});
