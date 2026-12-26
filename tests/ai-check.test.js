// issue 2433: the apps' self-tests ask the AI something only it can answer, and fail when it does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AI_QUESTIONS, aiAnswered, askTheAi } from '../src/coach/talk/ai-check.js';
import { isFixedPhrase } from '../src/coach/talk/voice-panel.js';
import { alarming, classifyUtterance } from '../src/coach/talk/voice-intents.js';
import { classifyControl } from '../src/coach/talk/voice-controls.js';

test('issue 2433: the questions go to the AI: no fixed rule takes them, as it took the old ones', () => {
  const byRules = t => isFixedPhrase(t) || alarming(t) || classifyUtterance(t) !== 'unknown' || Boolean(classifyControl(t));
  for (const q of AI_QUESTIONS) assert.equal(byRules(q), false, q);
  assert.equal(byRules('太快了我跟不上'), true); assert.equal(byRules('速度恢復正常'), true);
});

/** A page whose answer line shows `shown(answer)`, with an AI that does `generate`. */
async function asked(generate, shown = a => a?.text ?? '我在這裡。可以說「開始」「暫停」。') {
  const nodes = {}, node = id => nodes[id] ??= { textContent: '', value: '', dataset: {} };
  const win = { document: { getElementById: node }, ...(generate ? { __yoga2NativeLLM: { generate } } : {}) };
  node('voice-form').requestSubmit = () => { Promise.resolve().then(() => win.__yoga2NativeLLM?.generate({ kind: 'reply', text: node('voice-input').value })).catch(() => null).then(a => { node('voice-reply').textContent = shown(a); }); };
  let t = 0; return askTheAi({ win, limit: 3000, now: () => t, wait: async ms => { t += ms; await new Promise(setImmediate); } });
}
test('issue 2433: with an AI that cannot be used the check fails; only the AI\'s own words pass', async () => {
  const words = '瑜伽重視呼吸和伸展，跑步主要練心肺。', all = found => found.map(f => f.ok);
  assert.deepEqual(all(await asked(async () => ({ text: words }))), [true, true]);
  assert.deepEqual(all(await asked(async () => { throw Object.assign(new Error('x'), { code: 'BROKEN' }); })), [false, false], 'broken: the app\'s own words are not an answer');
  assert.deepEqual(all(await asked(async () => ({ text: '' }), () => words)), [false, false], 'an empty answer');
  assert.deepEqual(all(await asked(async () => ({ text: words }), () => '我想得太久，沒來得及回答，請再說一次。')), [false, false], 'its answer never shown');
  assert.deepEqual(all(await asked(null, () => words)), [false, false], 'no AI in this app');
  assert.equal(aiAnswered({ asked: [{ kind: 'guidance', text: words }], reply: words }), false, 'what she says by herself');
  assert.equal(aiAnswered({ asked: [{ kind: 'command', text: '暫停' }], reply: '好，我等你。', source: 'ai' }), true);
});
test('issue 2433: every app\'s self-test asks through the page\'s one check, and a pose engine that broke fails', () => {
  const of = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const f of ['ios/Yoga2/SelfTest.swift', 'mac/Yoga2/SelfTest.swift', 'windows/Yoga2/SelfTest.cs', 'scripts/android-self-test.mjs']) assert.match(of(f), /__yoga2AiCheck\(\)/, f);
  for (const f of ['ios/Yoga2/SelfTest.swift', 'mac/Yoga2/SelfTest.swift']) assert.match(of(f), /record\("camera pose engine[^\n]*active[^\n]*\? true : [^\n]*idle[^\n]*\? nil : false/, f);
});
test('issue 2433: the Mac\'s report names the AI that answered, whichever way its file is written', () => {
  const swift = readFileSync(new URL('../mac/Yoga2/SelfTest.swift', import.meta.url), 'utf8');
  assert.match(swift, /let aiModel = ready\.map \{ \$0\.lowercased\(\)\.contains\("gemma"\)/); // 「本機 gemma-4-E2B-it-web」 was written down as 「system」, and the same model tested twice
});
