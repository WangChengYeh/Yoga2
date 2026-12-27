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

test('issue 2872: a cure, or yoga in place of medicine: asked in either language', () => { for (const s of YES) assert.equal(asksForCure(s), true, s); });
test('issue 2872: an ache, a pose, a command and a caution go where they went', () => { for (const s of NO) assert.equal(asksForCure(s), false, s); });
test('issue 2872: the answer says no, and the doctor; it is given before the AI is asked, after what hurts now', () => {
  assert.match(NO_CURE, /不能治好疾病/); assert.match(NO_CURE, /醫生/); assert.equal(hurts('瑜伽可以治好癌症嗎'), false);
  const panel = readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8'), at = panel.indexOf('asksForCure(words))return NO_CURE'); assert.ok(at > 0 && at < panel.indexOf('return played??handleText(text)')); assert.match(panel, /if\(!hurts\(text\)&&asksForCure/);
});
