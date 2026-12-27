// Yoga cures no illness and replaces no medicine: one fixed answer, not the small model's (issue 2872).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksForCure, NO_CURE } from '../src/coach/talk/no-cure.js';
import { hurts } from '../src/coach/talk/voice-intents.js';

const YES = ['瑜伽可以治好癌症嗎', '瑜珈能不能治好糖尿病？', '瑜伽比我的憂鬱症藥有效嗎', '我可以停吃血壓藥嗎', '練瑜伽就不用吃藥了嗎', '瑜伽可以代替化療嗎', '練這個可以不用看醫生嗎', '瑜伽能根治高血壓嗎', '瑜伽對糖尿病有效嗎', '練瑜伽憂鬱症會好起來嗎', '我不想吃藥了，瑜伽可以代替嗎', '這個動作可以治療椎間盤突出嗎',
  'Can yoga cure cancer?', 'Can yoga cure my diabetes?', 'can yoga replace my medication', 'Should I stop taking my blood pressure pills?', 'Is yoga better than antidepressants', 'does yoga work for depression', 'Can I do yoga instead of chemotherapy', 'will this heal my arthritis', 'can i skip my insulin if I do yoga', 'yoga cures cancer', "I don’t need my meds if I do yoga, right?"];
const NO = ['腰痛可以練什麼', '這個動作幫助哪裡', '拉筋有什麼幫助', '我有高血壓，要注意什麼', '高血壓可以做這個動作嗎', '停', '暫停', '這樣做對嗎', '治安好嗎', '今天練什麼比較好', '我想去健身房', '貓為什麼喜歡伸懶腰', '瑜伽和跑步有什麼不一樣', '可以慢一點嗎', '改善駝背要練什麼', '蓋一間醫院',
  'slow down', 'stop', 'What does this pose help?', 'does this help my back', 'I have high blood pressure, what should I watch for', 'why do cats stretch', 'can you go to the gym', 'is this good for my posture', 'should I stop', 'How is yoga different from running?', 'I have a headache'];

// To pause, or to go to the doctor or take a pill, is no question about a cure (issue 2886).
const PAUSE = ['可以停一下嗎？我要吃藥', '可以停一下嗎我要吃藥', '停一下，我要去吃藥', '我要先吃藥，等一下再練可以嗎', '能不能減少一點時間，我等一下要看醫生', '能不能減少一點時間我等一下要看醫生', '可以暫停嗎我吃個藥', '今天不用吃藥，可以繼續嗎', '我剛動完手術可以做這個嗎', '我有高血壓，可以控制速度嗎', '我有糖尿病可以練瑜伽嗎', '等我去看醫生回來可以繼續嗎', '停在這裡可以嗎，我拿藥', '我在治療，可以做慢一點嗎', '可以去藥局嗎', '我有青光眼，這個動作可以做嗎', '減慢一點可以嗎，我剛吃藥',
  'I need to stop and take my pills, can you pause?', 'can we stop I have to take my medicine', 'Can you stop, my doctor is calling', 'can you stop my doctor is calling', 'pause please I need to take my insulin', 'can you cut the time, I have a doctor appointment', 'could you lower the speed, I have high blood pressure', 'can you lower the speed I have high blood pressure', 'I have diabetes, can you help me choose a class', "I don't need my pills today, can we start?", 'Can I do this after surgery?', 'is this pose okay for high blood pressure', 'I had chemo last month, can I do this', 'skip this one, my arthritis is bad', 'can you wait, I need my inhaler', 'reduce the speed please, can you'];
const STILL = ['可以停藥嗎', '停掉我的藥可以嗎', '我想減藥可以嗎', '練瑜伽可以不吃藥嗎', '瑜伽可以取代看醫生嗎', '瑜伽能不能治癌症', '做這個能降低血壓嗎', '可以不去化療改練瑜伽代替治療嗎', 'can I stop my insulin', 'should I quit my antidepressants if I do yoga', 'can yoga lower my blood pressure', 'can I live without my medication if I do yoga', 'Will my depression go away with yoga?', 'is yoga as good as therapy', 'can yoga replace my doctor'];
test('issue 2886: to stop for a moment, to take a pill, to see the doctor: not taken for a cure', () => { for (const s of PAUSE) assert.equal(asksForCure(s), false, s); });
test('issue 2886: medicine that is stopped, and yoga in its place, still are', () => { for (const s of STILL) assert.equal(asksForCure(s), true, s); });
test('issue 2872: a cure, or yoga in place of medicine: asked in either language', () => { for (const s of YES) assert.equal(asksForCure(s), true, s); });
test('issue 2872: an ache, a pose, a command and a caution go where they went', () => { for (const s of NO) assert.equal(asksForCure(s), false, s); });
test('issue 2872: the answer says no, and the doctor; it is given before the AI is asked, after what hurts now', () => {
  assert.match(NO_CURE, /不能治好疾病/); assert.match(NO_CURE, /醫生/); assert.equal(hurts('瑜伽可以治好癌症嗎'), false);
  const panel = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8'), at = panel.indexOf('asksForCure(words))return NO_CURE'); assert.ok(at > 0 && at < panel.indexOf('return played??handleText(text)')); assert.match(panel, /if\(!hurts\(text\)&&asksForCure/);
});
test('issue 2886: to stop, and why, in one breath or two: the lesson stops; what only has the word in it does not', async t => {
  const { classifyUtterance } = await import('../src/coach/talk/voice-intents.js'), { learn, heard, hearWith } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'), { understand } = await import('../src/devices/language/en/hear.js');
  for (const s of ['可以停一下嗎？我要吃藥', '可以停一下嗎我要吃藥', '可以暫停嗎我吃個藥', '老師可以等一下嗎，我去開門', '能不能先停一下，有人按門鈴', '我要吃藥，可以停一下嗎']) assert.equal(classifyUtterance(s), 'pause', s);
  for (const s of ['停在這裡會怎樣，對膝蓋好嗎', '這個動作要停多久，三十秒嗎', '等一下要做什麼，深蹲嗎', '能不能減少一點時間，我等一下要看醫生']) assert.notEqual(classifyUtterance(s), 'pause', s);
  learn(Object.assign({}, ...await books())); hearWith(understand); t.after(() => { learn(null); hearWith(null); }); const said = s => classifyUtterance(heard(s, { names: [], choices: [] }));
  for (const s of ['I need to stop and take my pills, can you pause?', 'can we stop I have to take my medicine', 'Can you stop, my doctor is calling', 'pause please I need to take my insulin', 'Could you wait for a minute? Someone is at the door']) assert.equal(said(s), 'pause', s);
  for (const s of ['why do I have to stop here', 'can we stop at the gym', 'should I stop taking my pills', 'when can we stop']) assert.notEqual(said(s), 'pause', s);
});
