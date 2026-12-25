import test from 'node:test';
import assert from 'node:assert/strict';
import { lesson, T } from './helpers/lesson-heard.js';
import { COURSES } from '../src/coach/lesson/course.js';

for (const answerMs of [null, 2000]) test(`issue 2381: hurt, or calling for a stop, in a lesson: it still waits 20 seconds later; 「不要停」 goes on (${answerMs ? 'with' : 'no'} AI)`, async t => {
  const h = await lesson(t, { course: COURSES[0].name, answerMs }); h.voice.enableListening(); h.jaw = () => (Math.floor(T / 300) % 2 ? .3 : .05); await h.pass(3000);
  const after = async text => { h.dispatch({ type: 'play' }); await h.pass(300); h.hear(text); await h.pass(20000); return h.state.playing; };
  for (const text of ['閃到腰了', '抽筋抽筋抽筋', '趕快停', '膝蓋這裡好像傷到了', '我倒在地上']) assert.equal(await after(text), false, text);
  assert.equal(await after('不要停'), true, '不要停'); h.end();
});
