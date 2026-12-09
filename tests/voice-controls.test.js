import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyControl, runControl, HELP_TEXT } from '../src/voice-controls.js';
import { classifyUtterance } from '../src/voice-intents.js';
import { createPlayback, reducePlayback, lessonStart } from '../src/course.js';
import { readFileSync } from 'node:fs';

function fakePage() {
  const clicks = [], changes = [];
  const make = (id, extra = {}) => ({ id, disabled: false, hidden: false, checked: false, attrs: { 'aria-pressed': 'false' },
    getAttribute(name) { return this.attrs[name]; }, click() { clicks.push(id); if ('aria-pressed' in this.attrs) this.attrs['aria-pressed'] = String(this.attrs['aria-pressed'] !== 'true'); },
    dispatchEvent(event) { changes.push([id, event.type, this.checked]); }, ...extra });
  const elements = Object.fromEntries(['camera-toggle', 'fullscreen-toggle', 'quality', 'ai-skeleton-toggle', 'coach-skeleton-toggle', 'guidance-toggle', 'voice-output', 'student-only', 'auto-frame', 'camera-debug', 'human-calibrate', 'human-align', 'reset-view', 'audio-retry', 'local-ai-retry', 'app-version', 'voice-stop'].map(id => [id, make(id)]));
  const viewButtons = Object.fromEntries(['front', 'side', 'back'].map(v => [v, make(`view-${v}`)]));
  return { clicks, changes, elements, document: { getElementById: id => elements[id] || null, querySelector: selector => viewButtons[selector.match(/data-view="(\w+)"/)?.[1]] || null } };
}
function harness(start = {}) {
  const page = fakePage(); let state = { ...createPlayback(), ready: true, ...start }; const actions = [], urls = []; let listening = true;
  const run = text => { const command = classifyControl(text); assert.ok(command, `not a command: ${text}`);
    return runControl(command, { document: page.document, getState: () => state, dispatch: a => { actions.push(a); state = { ...reducePlayback(state, a), ready: true }; }, navigate: u => urls.push(u), listenOff: () => { listening = false; } }); };
  return { page, run, actions, urls, get state() { return state; }, get listening() { return listening; } };
}

test('every practice control on the page has a voice command', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const covered = ['camera-toggle', 'fullscreen-toggle', 'quality', 'ai-skeleton-toggle', 'coach-skeleton-toggle', 'guidance-toggle', 'voice-output', 'student-only', 'auto-frame', 'camera-debug', 'human-calibrate', 'human-align', 'reset-view', 'audio-retry', 'local-ai-retry', 'app-version', 'voice-stop', 'voice-toggle', 'play', 'stage-play', 'restart', 'seek'];
  for (const id of covered) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const text of ['打開相機', '關閉相機', '全螢幕', '離開全螢幕', '開省電模式', '打開AI骨架', '關閉教練骨架', '關閉帶練語音', '打開語音回覆', '只看學員', '顯示教練', '開自動取景', '開除錯畫面', '校正站姿', '重設學員姿勢', '重設視角', '重試聲音', '重試AI教練', '檢查更新', '停止語音', '關閉聆聽', '從頭開始', '看側面', '慢兩倍', '慢四倍', '一倍速', '快一點', '跳到下一個', '上一個動作', '第二個動作', '基本課程二', '你會什麼'])
    assert.ok(classifyControl(text), text);
  // Speed buttons, play/pause/continue, repeat and slow down stay with the course intents.
  for (const text of ['開始', '暫停', '繼續', '再一次', '慢一點']) assert.notEqual(classifyUtterance(text), 'unknown', text);
});

test('sentences that only mention a control are not commands', () => {
  for (const text of ['相機看得到我嗎', '我的相機壞了', '教練骨架是什麼', '為什麼要校正', '下一個動作', '現在做什麼', '我想休息', '打開窗戶']) assert.equal(classifyControl(text), null, text);
});

test('toggles go to the asked state and say so; a second ask is a no-op', () => {
  const h = harness();
  assert.equal(h.run('請打開相機'), '好，開啟相機。'); assert.deepEqual(h.page.clicks, ['camera-toggle']);
  assert.equal(h.run('打開相機'), '相機已經是開啟的。'); assert.deepEqual(h.page.clicks, ['camera-toggle']);
  assert.equal(h.run('關掉相機'), '好，關閉相機。');
  assert.equal(h.run('打開教練骨架'), '好，開啟教練骨架。'); assert.equal(h.page.elements['coach-skeleton-toggle'].checked, true);
  assert.deepEqual(h.page.changes.at(-1), ['coach-skeleton-toggle', 'change', true]);
  h.page.elements['student-only'].checked = true; assert.equal(h.run('顯示教練'), '好，關閉僅顯示學員。');
  h.page.elements['auto-frame'].disabled = true; assert.equal(h.run('開自動取景'), '現在不能切換自動取景。');
  h.page.elements['audio-retry'].hidden = true; assert.match(h.run('重試聲音'), /沒有出現/);
});

test('course commands: speed, restart, lessons, courses, views, listening', () => {
  const h = harness({ time: 20, playing: true });
  h.run('慢四倍'); assert.equal(h.state.speed, .25);
  h.run('調成一倍速'); assert.equal(h.state.speed, 1);
  assert.match(h.run('跳到下一個動作'), /展臂開胸/); assert.equal(h.state.time, lessonStart(2)); assert.equal(h.state.playing, true);
  assert.equal(h.run('跳到下一個'), '這是最後一個動作了。');
  assert.match(h.run('第一個動作'), /站姿上舉伸展/); assert.equal(h.state.time, 0);
  assert.equal(h.run('上一個'), '這已經是第一個動作。');
  assert.match(h.run('左右側伸展'), /左右側伸展/); assert.equal(h.state.time, lessonStart(1));
  h.run('從頭開始'); assert.equal(h.state.time, 0); assert.equal(h.state.playing, true);
  assert.equal(h.run('基本課程一'), '現在就是基本課程一。');
  assert.equal(h.run('換到課程二'), '好，換到基本課程二。'); assert.deepEqual(h.urls, ['?course=basic2']);
  assert.equal(h.run('看背面'), '好，從背面看。'); assert.deepEqual(h.page.clicks, ['view-back']);
  h.run('關閉聆聽'); assert.equal(h.listening, false);
  assert.equal(h.run('你會什麼'), HELP_TEXT);
  const waiting = harness({ ready: false }); assert.match(waiting.run('慢兩倍'), /還沒載入/);
});

import { AI_COMMANDS, aiCommandMessages, aiCommandPhrase } from '../src/voice-controls.js';
test('every AI command code runs through the same spoken rules', () => {
  for (const [code, phrase] of AI_COMMANDS) {
    assert.ok(classifyUtterance(phrase) !== 'unknown' || classifyControl(phrase), `${code} → ${phrase}`);
    assert.equal(aiCommandPhrase(code), phrase);
  }
  const prompt = aiCommandMessages('太快了我跟不上');
  assert.match(prompt[0].content, /慢一點：/); assert.match(prompt[0].content, /「無」/); assert.equal(prompt.at(-1).content, '太快了我跟不上');
});
test('the AI answer is used only when it is one known code', () => {
  assert.equal(aiCommandPhrase(' slower\n'), '慢一點');
  assert.equal(aiCommandPhrase('暫停：暫停（休息）'), '暫停');
  assert.equal(aiCommandPhrase('「全螢幕」'), '全螢幕');
  assert.equal(aiCommandPhrase('無'), null);
  assert.equal(aiCommandPhrase('再次'), null);
  assert.equal(aiCommandPhrase('delete_everything'), null);
  assert.equal(aiCommandPhrase(''), null);
});

import { isYes } from '../src/voice-controls.js';
test('everyday sentences map by rule, without the AI', () => {
  for (const [text, intent] of [['太快了我跟不上', 'slow'], ['我累了想休息一下', 'pause'], ['我膝蓋有點痛', 'pause'], ['剛剛那個沒看清楚', 'repeat']]) assert.equal(classifyUtterance(text), intent, text);
  for (const [text, op] of [['動作可以快一點嗎', 'speed'], ['速度正常就好', 'speed'], ['這個動作我不想做', 'lesson'], ['畫面太小了', 'toggle'], ['教練先不要講話', 'click']]) assert.equal(classifyControl(text)?.op, op, text);
  assert.equal(classifyControl('速度正常就好').speed, 1);
  assert.ok(isYes('對') && isYes('好的') && isYes('對啊') && !isYes('不要') && !isYes('對不起'));
});

import { aiModelSize, aiModelId } from '../src/local-ai-model.js';
import { aiControlMode } from '../src/voice-panel.js';
test('the Mac app can pick the AI model size and AI control', () => {
  assert.equal(aiModelSize({}), '0.5B');
  assert.equal(aiModelSize({ __yoga2AIModel: '1.5B' }), '1.5B');
  assert.equal(aiModelSize({ location: { search: '?aimodel=3B' } }), '3B');
  assert.equal(aiModelSize({ __yoga2AIModel: '70B' }), '0.5B');
  assert.equal(aiModelId('1.5B', true), 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC');
  assert.ok(aiControlMode({ __yoga2AIControl: true }) && aiControlMode({ location: { search: '?voice=ai' } }) && !aiControlMode({}));
});

import { localAIBase, localModelList } from '../src/local-ai-model.js';
test('the Mac app loads the AI library and model from the app, not the internet', () => {
  assert.equal(localAIBase({}), null);
  assert.equal(localAIBase({ __yoga2LocalAI: './ai', location: { href: 'http://127.0.0.1:47123/index.html' } }), 'http://127.0.0.1:47123/ai/');
  const list = [{ model_id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', model: 'https://huggingface.co/mlc-ai/x', model_lib: 'https://raw.githubusercontent.com/a/b/Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm', overrides: { context_window_size: 4096 } }, { model_id: 'other', model: 'https://x' }];
  const local = localModelList(list, 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'http://127.0.0.1:47123/ai/');
  assert.equal(local[0].model, 'http://127.0.0.1:47123/ai/models/Qwen2.5-1.5B-Instruct-q4f16_1-MLC/');
  assert.equal(local[0].model_lib, 'http://127.0.0.1:47123/ai/lib/Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm');
  assert.deepEqual(local[0].overrides, { context_window_size: 4096 }); assert.equal(local[1].model, 'https://x');
  assert.equal(localModelList(list, 'x', null), list);
});
