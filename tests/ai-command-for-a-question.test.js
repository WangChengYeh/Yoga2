// In the apps the AI's pick is run at once: not for a question, where it would end the lesson (issue 2469).
import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, ask } from './helpers/voice-panel.js';
import { aiPickFor } from '../src/coach/talk/voice-controls.js';

const said = async (pairs, app = true, time = 0) => {
  let options, picks; const went = [], asked = []; const was = globalThis.__yoga2AIControl; globalThis.__yoga2AIControl = app;
  const ai = { phase: 'off', get ready() { return this.phase === 'ready'; }, enable() { this.phase = 'ready'; options.onState({ phase: 'ready', message: 'ready' }); }, disable() {}, command: async () => picks, ask: async text => { asked.push(text); return '睡前做嬰兒式，慢慢呼吸。'; } };
  const play = { active: () => false, inLevel: () => false, levels: () => [], setMode: on => { went.push(on); return '我們出去走走。'; } };
  const h = harness(o => { options = o; return ai; }, () => null, () => null, () => {}, { play }), out = [];
  h.state.time = time; try { h.panel.enableAI(); for (const [text, pick] of pairs) { picks = pick; ask(h, text); await new Promise(r => setTimeout(r, 20)); out.push(h.spoken.at(-1)?.text); h.spoken.at(-1)?.onend?.(); } } finally { h.close(); globalThis.__yoga2AIControl = was; }
  return { went, asked, out };
};

test('issue 2469: a question is answered and the lesson stays, whatever command the AI took it for', async () => {
  const { went, asked, out } = await said([['晚上睡不著適合練什麼瑜伽', '離開瑜伽館'], ['晚上睡不著適合練什麼瑜伽', '基本課程二'], ['初學者適合練什麼', '基本課程一']]);
  assert.deepEqual(went, []); assert.equal(asked.length, 3); for (const reply of out) assert.match(reply, /嬰兒式/);
});

test('issue 2469: a wish in the shape of a question is asked first, and a yes does it; told plainly she goes at once', async () => {
  const wish = await said([['在這裡悶不悶呢我想透透氣可以嗎', '離開瑜伽館'], ['對', null]]); assert.match(wish.out[0], /你是要「離開瑜伽館」嗎/); assert.deepEqual(wish.went, [true]);
  assert.deepEqual((await said([['有點悶想透透氣', '離開瑜伽館']])).went, [true]); assert.deepEqual((await said([['帶我離開瑜伽館', '離開瑜伽館']])).went, [true]);
  assert.equal(aiPickFor('怎麼這麼快', '慢一點'), 'run', 'what does not end the lesson is done at once, as before');
});

test('issue 2150: the web page too answers a question the AI took for a command, and still asks first for a wish', async () => {
  const { went, asked, out } = await said([['晚上睡不著適合練什麼瑜伽', '離開瑜伽館'], ['初學者適合練什麼', '基本課程一']], false);
  assert.deepEqual(went, []); assert.equal(asked.length, 2); for (const reply of out) assert.match(reply, /嬰兒式/);
  assert.match((await said([['有點悶想透透氣', '離開瑜伽館']], false)).out[0], /你是要「離開瑜伽館」嗎/);
});

test('issue 2150: in the apps 「不痛了」, 「沒事了」 and 「好」 after a stop go on with the lesson at once; none of them is a question for the AI', async () => {
  const { asked, out } = await said([['開始', null], ['我膝蓋好痛', null], ['不痛了', null], ['停', null], ['沒事了', null], ['我累了', null], ['好', null]], true, 4);
  assert.deepEqual(asked, []); for (const i of [2, 4, 6]) assert.match(out[i], /繼續帶練/, `${i}: ${out[i]}`);
});

test('issue 2150: whom a movement may hurt is answered from the lesson, with an AI too, and who tells what they have is sent to a doctor; and the AI is told the caution for what else is asked', async () => {
  for (const app of [true, false]) { const { asked, out } = await said([['高血壓可以做嗎', null], ['我懷孕了', '離開瑜伽館'], ['誰不能做', null]], app, 5); assert.deepEqual(asked, []); for (const reply of out.slice(0, 2)) assert.equal(reply, '這個無法回答，要請教專業醫生。'); assert.match(out[2], /先問醫師.*「跳過」/); }
  const { localAIMessages } = await import('../src/coach/talk/local-ai.js'); assert.match(localAIMessages('要注意什麼', { time: 5, playing: true, speed: 1 }).at(-1).content, /注意事項：.*高血壓/);
});

test('issue 2779: who is tired and wants to talk is talked with, the lesson stays; who names going out goes', async () => {
  const talk = ['我今天有點累，想聊聊天', '想聊天', '跟我聊聊', '我有點累，陪我聊天', '心情不好']; const { went, asked } = await said(talk.map(text => [text, '離開瑜伽館'])); assert.deepEqual(went, []); assert.deepEqual(asked, talk);
  for (const text of ['出去走走', '好累想去小鎮逛逛', '陪我出去散步']) assert.equal(aiPickFor(text, '離開瑜伽館'), 'run', text); assert.equal(aiPickFor('好累', '暫停'), 'run', 'a pause does not end the lesson');
});
test('issue 2779: 「要注意什麼」 with the AI on is the lesson\'s own words, whom it may hurt first, and no waiting for the model', async () => {
  for (const app of [true, false]) { const { asked, out } = await said([['要注意什麼', null]], app, 5); assert.deepEqual(asked, []); assert.match(out[0], /要小心：.*高血壓/); }
});
