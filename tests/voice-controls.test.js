import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyControl, runControl, reportWaits, reportsFault, dropReport, HELP_TEXT } from '../src/coach/talk/voice-controls.js';
import { alarming, classifyUtterance } from '../src/coach/talk/voice-intents.js';
import { createPlayback, reducePlayback, lessonStart, LESSONS } from '../src/coach/lesson/course.js';
import { readFileSync } from 'node:fs';

function fakePage() {
  const clicks = [], changes = [];
  const make = (id, extra = {}) => ({ id, disabled: false, hidden: false, checked: false, attrs: { 'aria-pressed': 'false' },
    getAttribute(name) { return this.attrs[name]; }, click() { clicks.push(id); if ('aria-pressed' in this.attrs) this.attrs['aria-pressed'] = String(this.attrs['aria-pressed'] !== 'true'); },
    dispatchEvent(event) { changes.push([id, event.type, this.checked]); }, ...extra });
  const elements = Object.fromEntries(['camera-toggle', 'fullscreen-toggle', 'quality', 'coach-skeleton-toggle', 'body-marks-toggle', 'guidance-toggle', 'voice-output', 'auto-frame', 'camera-debug', 'screen-shot', 'reset-view', 'audio-retry', 'local-ai-retry', 'app-version', 'voice-stop', 'report-problem', 'report-note'].map(id => [id, make(id)]));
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
  const covered = ['camera-toggle', 'fullscreen-toggle', 'quality', 'coach-skeleton-toggle', 'body-marks-toggle', 'guidance-toggle', 'voice-output', 'auto-frame', 'camera-debug', 'reset-view', 'audio-retry', 'local-ai-retry', 'app-version', 'voice-stop', 'voice-toggle', 'play', 'stage-play', 'restart', 'seek'];
  for (const id of covered) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const text of ['打開相機', '關閉相機', '全螢幕', '離開全螢幕', '開省電模式', '關閉教練骨架', '關閉受力點', '打開受力點和肌肉', '關閉帶練語音', '打開語音回覆', '開自動取景', '開除錯畫面', '重設視角', '重試聲音', '重試AI教練', '檢查更新', '停止語音', '關閉聆聽', '從頭開始', '看側面', '慢兩倍', '慢四倍', '一倍速', '快一點', '跳到下一個', '上一個動作', '第二個動作', '基本課程二', '你會什麼'])
    assert.ok(classifyControl(text), text);
  // Speed buttons, play/pause/continue, repeat and slow down stay with the course intents.
  for (const text of ['開始', '暫停', '繼續', '再一次', '慢一點']) assert.notEqual(classifyUtterance(text), 'unknown', text);
});

test('sentences that only mention a control are not commands', () => {
  for (const text of ['相機看得到我嗎', '我的相機壞了', '教練骨架是什麼', '為什麼要校正', '下一個動作是什麼', '現在做什麼', '我想休息', '打開窗戶']) assert.equal(classifyControl(text), null, text);
});

test('toggles go to the asked state and say so; a second ask is a no-op', () => {
  const h = harness();
  assert.equal(h.run('請打開相機'), '好，開啟相機。'); assert.deepEqual(h.page.clicks, ['camera-toggle']);
  assert.equal(h.run('打開相機'), '相機已經是開啟的。'); assert.deepEqual(h.page.clicks, ['camera-toggle']);
  assert.equal(h.run('關掉相機'), '好，關閉相機。');
  assert.equal(h.run('打開教練骨架'), '好，開啟教練骨架。'); assert.equal(h.page.elements['coach-skeleton-toggle'].checked, true);
  assert.deepEqual(h.page.changes.at(-1), ['coach-skeleton-toggle', 'change', true]);
  h.page.elements['auto-frame'].disabled = true; assert.equal(h.run('開自動取景'), '現在不能切換自動取景。');
  h.page.elements['local-ai-retry'].hidden = true; assert.match(h.run('重試AI教練'), /沒有出現/);
});

test('a lesson asked for while paused starts at once (issue 210: no 「繼續」 to press)', () => {
  const h = harness({ time: 0, playing: false });
  assert.match(h.run('左右側伸展'), /左右側伸展/); assert.equal(h.state.time, lessonStart(1)); assert.equal(h.state.playing, true);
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

test('issue 1882: 「下一個」 and 「下一個動作」, as README and both stores teach them, go to the next movement; asked what it is, she says its name', async () => {
  const { isFixedPhrase } = await import('../src/coach/talk/voice-panel.js');
  for (const text of ['下一個', '下一個動作', '教練，下一個！', '请下一个动作']) {
    const h = harness({ time: 0, playing: true });
    assert.equal(classifyUtterance(text), 'unknown', `${text}: no question`); assert.ok(isFixedPhrase(text), `${text}: never left to the AI`);
    assert.match(h.run(text), /左右側伸展/, text); assert.equal(h.state.time, lessonStart(1), text); assert.equal(h.state.playing, true, text);
  }
  for (const text of ['下一個是什麼', '下一個動作是什麼', '下一個動作叫什麼？', '下一個要做什麼', '下一個是哪個動作', '接下來做什麼']) {
    assert.equal(classifyControl(text), null, `${text}: no command`); assert.equal(classifyUtterance(text), 'next', text); assert.ok(isFixedPhrase(text), text);
  }
  assert.ok(!isFixedPhrase('下一個動作對腰好嗎'), 'another question is the AI\'s');
  // What the page, the README and the stores teach is a command.
  for (const file of ['README.md', 'docs/STORE_IOS.md', 'docs/STORE_ANDROID.md']) {
    const line = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').split('\n').find(l => l.includes('用說的就能操作'));
    for (const [, said] of line.matchAll(/「([^」]+)」/g)) assert.ok(classifyControl(said) || !['unknown', 'next'].includes(classifyUtterance(said)), `${file}: 「${said}」`);
  }
});

test('issue 1882: 「下一個」 with the lesson over (a level\'s result too) starts nothing and says what goes on from there', () => {
  const h = harness({ time: 90, playing: false });
  const hall = h.run('下一個'); assert.match(hall, /都做完了.*「再一次」.*「下一堂課」/); assert.doesNotMatch(hall, /下一關/, 'the hall has no level: that word leaves it'); assert.deepEqual(h.actions, []);
  assert.equal(classifyControl('下一堂課').op, 'course');
  assert.match(runControl(classifyControl('下一個'), { document: h.page.document, getState: () => h.state, dispatch() {}, inLevel: () => true }), /這一關做完了.*「再一次」「下一關」/);
});

test('issue 1886: 「檢查更新」 in a store app says the store has it, and presses nothing', () => {
  const was = globalThis.window, h = harness(); globalThis.window = { __yoga2App: 'ios' };
  try { h.page.elements['app-version'].disabled = true; assert.match(h.run('檢查更新'), /App 的更新在.*商店/); assert.deepEqual(h.page.clicks, []); } finally { globalThis.window = was; }
  h.page.elements['app-version'].disabled = false; assert.match(h.run('檢查更新'), /最新版本/); assert.deepEqual(h.page.clicks, ['app-version'], 'the web page');
});

import { AI_COMMANDS, aiCommandMessages, aiCommandPhrase } from '../src/coach/talk/voice-controls.js';
test('every AI command code runs through the same spoken rules', () => {
  for (const [code, phrase] of AI_COMMANDS) {
    // 娛樂模式 is entered by the voice panel's play rules (voice-panel.js playText), before these.
    if (code !== 'play_on') assert.ok(classifyUtterance(phrase) !== 'unknown' || classifyControl(phrase), `${code} → ${phrase}`);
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

import { isYes } from '../src/coach/talk/voice-controls.js';
test('everyday sentences map by rule, without the AI', () => {
  for (const [text, intent] of [['太快了我跟不上', 'slow'], ['我累了想休息一下', 'pause'], ['我膝蓋有點痛', 'pause'], ['剛剛那個沒看清楚', 'repeat']]) assert.equal(classifyUtterance(text), intent, text);
  for (const [text, op] of [['動作可以快一點嗎', 'speed'], ['速度正常就好', 'speed'], ['這個動作我不想做', 'lesson'], ['畫面太小了', 'toggle'], ['教練先不要講話', 'click']]) assert.equal(classifyControl(text)?.op, op, text);
  assert.equal(classifyControl('速度正常就好').speed, 1);
  assert.ok(isYes('對') && isYes('好的') && isYes('對啊') && !isYes('不要') && !isYes('對不起'));
  for (const text of ['對對對', '好好好', '是是是', '沒錯沒錯']) assert.ok(isYes(text), `issue 2426: ${text}`);
  for (const text of ['要', '要！', '可以', '教練，好', '我要']) assert.ok(isYes(text), text); // issue 376: 「要」 was taken off as a polite word, and nothing was left
});

import { aiControlMode } from '../src/coach/talk/voice-panel.js';
test('the apps can turn on AI control', () => {
  assert.ok(aiControlMode({ __yoga2AIControl: true }) && aiControlMode({ location: { search: '?voice=ai' } }) && !aiControlMode({}));
});

test('截圖 by voice presses 螢幕照 (the person, 2026-12-12: 「可以語音擷取一張螢幕照」)', () => {
  for (const text of ['截圖', '幫我截圖', '拍一張螢幕照', '擷取螢幕', '螢幕截圖', '教練截個圖']) {
    const h = harness();
    assert.equal(h.run(text), '好，擷取一張螢幕照。', text);
    assert.deepEqual(h.page.clicks, ['screen-shot'], text);
  }
  for (const text of ['截圖要怎麼存', '我昨天截圖了']) assert.equal(classifyControl(text), null, text);
});
test('issue 219: saying 重試聲音 still works with no button on screen', () => {
  const h = harness(); h.page.elements['audio-retry'].hidden = true;
  assert.equal(h.run('重試聲音'), '好，重試聲音。'); assert.deepEqual(h.page.clicks, ['audio-retry']);
  h.page.elements['local-ai-retry'].hidden = true; assert.match(h.run('重試AI教練'), /沒有出現/);
});

test('issue 297: 回報問題 by voice: the line said with it, or asked for and the next sentence; issue 2620: read back, and sent only on 「對」', () => {
  const h = harness(), sent = () => h.page.clicks.filter(c => c === 'report-problem').length;
  assert.match(h.run('回報問題，相機跑掉了'), /相機跑掉了.*公開.*「對」/); assert.equal(sent(), 0, 'not yet');
  assert.match(h.run('對'), /相機跑掉了/); assert.equal(h.page.elements['report-note'].value, '相機跑掉了'); assert.equal(sent(), 1);
  assert.match(h.run('回報問題'), /發生什麼事/);
  assert.match(h.run('教練不見了'), /教練不見了.*每個人都看得到/, 'any next sentence is the line'); assert.equal(sent(), 1);
  h.run('送出'); assert.equal(h.page.elements['report-note'].value, '教練不見了'); assert.equal(sent(), 2);
  h.run('回報'); assert.match(h.run('算了'), /不回報/); h.run('回報問題，畫面黑了'); assert.match(h.run('不要'), /不回報/); assert.equal(sent(), 2);
  assert.equal(classifyControl('對'), null, 'nothing waits any more'); assert.equal(classifyControl('教練不見了'), null, 'without the question it is not a command');
  assert.equal(classifyControl('回報問題'.padEnd(4)).op, 'report-ask');
  assert.equal(classifyControl('教練不見了', Date.now() + 60000), null);
});

test('issue 380: 回報問題 and the line after it are commands, never sentences for the AI', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/coach/talk/voice-panel.js', import.meta.url), 'utf8');
  const ai = src.indexOf('return ai.command('), guard = src.indexOf("if(reportPending()||/^(?:report|report-ask|report-send|report-cancel)$/");
  assert.ok(guard > 0 && guard < ai, 'the report guard runs before the AI command');
  const { classifyControl } = await import('../src/coach/talk/voice-controls.js');
  assert.equal(classifyControl('回報問題').op, 'report-ask');
  assert.equal(classifyControl('回報問題，教練不見了').op, 'report');
});

test('issue 1840: 「換另一堂課」 while a level or Yoga teaches a course goes to the next one, not to the same one again', async () => {
  // The very module voice-controls.js reads (a module is one per address, its version too): the course in use is its state.
  const { COURSES, useCourse } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
  try {
    useCourse({ ...COURSES[1], id: 'level:hall-1', from: COURSES[1].id });
    assert.equal(classifyControl('換另一堂課').id, COURSES[2].id);
    const went = []; const say = runControl({ op: 'course', id: COURSES[1].id }, { document: { getElementById: () => null }, dispatch() {}, getState: () => ({ ready: true }), navigate: u => went.push(u) });
    assert.equal(say, `現在就是${COURSES[1].name}。`); assert.deepEqual(went, []);
  } finally { useCourse(null); }
});
test('issue 1985: 「音樂太吵了」「關掉音樂」 say where the button is; her own voice stays on; 「太吵了」 is about her', () => {
  for (const t of ['音樂太吵了', '聲音太大了', '關掉音樂', '把音樂關掉', '打開音樂']) assert.deepEqual([classifyControl(t)?.op, /「聲音」/.test(classifyControl(t)?.reply)], ['say', true], t);
  assert.equal(classifyControl('太吵了').id, 'voice-stop'); assert.equal(classifyControl('關閉帶練聲音').id, 'guidance-toggle'); assert.equal(classifyControl('重試聲音').id, 'audio-retry');
});
test('issue 2012: 「大聲一點」 and 「聽不到」: which keys do it; 「我可以說什麼」 is the list of what can be said', () => {
  for (const t of ['大聲一點', '可以大聲一點嗎', '太小聲了', '小聲一點', '聲音小一點', '聽不到', '我聽不到你說話']) assert.match(classifyControl(t).reply, /按音量鍵/, t);
  assert.match(classifyControl('聲音太大').reply, /按上面的「聲音」/); assert.equal(classifyControl('太吵了').id, 'voice-stop'); for (const t of ['大一點的房子', '大一點', '小一點']) assert.equal(classifyControl(t), null, t);
  assert.match(classifyControl('太大聲了').reply, /按音量鍵/); assert.equal(classifyControl('大聲一點', Date.now(), { exact: true }).op, 'say', '建築公司 too');
  assert.equal(classifyControl('我可以說什麼').op, 'help');
});
test('issue 2150: plain ways to say what the app names: the movement before and after, a thing turned off; a refusal is none; a report with no words in it is asked for', () => {
  const is = (t, want) => { const got = classifyControl(t); assert.ok(got && Object.entries(want).every(([k, v]) => got[k] === v), `${t} → ${JSON.stringify(got)}`); };
  for (const t of ['下個動作', '做下一個動作']) is(t, { op: 'lesson', step: 1 }); for (const t of ['回上一個動作', '上個動作']) is(t, { op: 'lesson', step: -1 }); is('從第二個動作開始', { op: 'lesson', index: 1 });
  is('把相機關掉', { op: 'toggle', id: 'camera-toggle', value: false }); is('關掉麥克風', { op: 'listen-off' }); is('關掉語音', { op: 'click', id: 'voice-stop' });
  for (const t of ['不要跳過', '別跳過這個動作']) assert.notEqual(classifyControl(t)?.op, 'lesson', t); assert.notEqual(classifyControl('眼睛要看前面嗎')?.op, 'view');
  for (const t of ['回報問題喔', '回報一個問題']) is(t, { op: 'report-ask' }); is('回報問題手跳一下', { op: 'report' });
});

test('issue 2150: 「打開語音」 undoes 「關掉語音」; a course by its name with 練, 做 or 換成 before it', () => {
  for (const t of ['打開語音', '開啟語音']) { const c = classifyControl(t); assert.deepEqual([c?.op, c?.id, c?.value], ['toggle', 'guidance-toggle', true], t); }
  assert.equal(classifyControl('關掉語音')?.id, 'voice-stop'); assert.notEqual(classifyControl('打開聲音')?.id, 'guidance-toggle');
  for (const t of ['我想練地板課程', '做地板課程', '換成地板課程', '上地板課程']) assert.equal(classifyControl(t)?.op, 'course', t);
});

test('issue 2150: 「換到」 and 「換成」 take a movement as they take a course', () => {
  const last = LESSONS[LESSONS.length - 1].name, step = t => classifyControl(t)?.step;
  for (const said of [`換到${last}`, `換成${last}`, `改做${last}`]) assert.deepEqual(classifyControl(said), { op: 'lesson', index: LESSONS.length - 1 }, said);
  assert.deepEqual(classifyControl('換到第二個動作'), { op: 'lesson', index: 1 }); assert.equal(step('換到下一個動作'), 1); assert.equal(step('換到上一個動作'), -1); assert.equal(step('換到上一個'), -1);
  for (const no of ['先不要換下一個', '不要換下一個', '不要快一點', '我不想要換下一個', '我不想換別的課']) assert.equal(classifyControl(no), null, no);
  assert.equal(classifyControl('換到基本課程一')?.op, 'course'); assert.notEqual(classifyControl(`不要換到${last}`)?.op, 'lesson');
});

test('issue 2150: 「取消靜音」 and 「可以說話了」 make her heard again whichever switch silenced her; with 「聲音」 off she writes so', () => {
  const page = fakePage(), run = (text, sound = true) => runControl(classifyControl(text), { document: page.document, getState: () => ({ ready: true }), dispatch() {}, soundOn: () => sound }), { 'guidance-toggle': cues, 'voice-output': answers } = page.elements;
  cues.checked = true; answers.checked = false; assert.doesNotMatch(run('取消靜音'), /已經是/); assert.equal(answers.checked, true); assert.deepEqual(page.changes, [['voice-output', 'change', true]]);
  cues.checked = false; assert.match(run('可以說話了'), /開啟帶練語音/); assert.equal(cues.checked, true);
  assert.match(run('取消靜音', false), /「聲音」關著/);
});
test('issue 2150: 「快一點」 is one step faster than now, as 「慢一點」 is one slower: after 「慢一點」 it is the normal speed again, not one and a half times', () => {
  for (const [from, words, to, says] of [[.5, '快一點', 1, /一倍速/], [.5, '太慢了', 1, /一倍速/], [.25, '動作可以快一點嗎', .5, /慢動作兩倍/], [1, '快一點', 1.5, /一點五倍速/], [1, '太慢了', 1.5, /一點五倍速/], [.5, '一點五倍', 1.5, /一點五倍速/], [1.5, '快一點', 1.5, /已經是最快/]]) {
    const h = harness({ speed: from }); assert.match(h.run(words), says, `${from} ${words}`); assert.equal(h.state.speed, to, `${from} ${words}`);
  }
});

test('issue 2536: 「Full Class」 said begins it, 「停止 Full Class」 stops it: the menu button\'s own press; with the Tour on, it says so and presses nothing', async () => {
  const heard = classifyControl, run = runControl;
  for (const s of ['Full Class', '開始 Full Class', '我要上 full class', 'Full class 模式', '打開Full Class', 'FULL CLASSES']) assert.deepEqual(heard(s), { op: 'full-class', on: true }, s);
  for (const s of ['停止 Full Class', '結束 full class', 'Full Class 停止']) assert.deepEqual(heard(s), { op: 'full-class', on: false }, s);
  for (const s of ['Full Class', '停止 Full Class']) assert.equal(classifyUtterance(s), 'unknown', 'no other command takes it first'); assert.equal(heard('Full Class 是什麼'), null);
  const pressed = { 'yoga-start': 'false', 'tour-start': 'false' }; let clicks = 0; const at = id => (id in pressed ? { disabled: false, getAttribute: () => pressed[id], click: () => { clicks++; pressed[id] = pressed[id] === 'true' ? 'false' : 'true'; } } : null), page = { document: { getElementById: at, querySelector: s => at(s.slice(1)) }, dispatch() {}, getState: () => ({ ready: true }) };
  assert.match(run(heard('Full Class'), page), /開始/); assert.equal(clicks, 1); run(heard('Full Class'), page); assert.equal(clicks, 1, 'on already'); run(heard('停止 Full Class'), page); assert.equal(clicks, 2); run(heard('停止 Full Class'), page); assert.equal(clicks, 2);
  pressed['tour-start'] = 'true'; assert.match(run(heard('Full Class'), page), /Tour/); assert.equal(clicks, 2);
});
test('issue 2620: what a report says goes on GitHub for everybody: after 「回報問題」 any way of no is a no, and a cry for help or 「停」 is that, not the report\'s line', () => {
  const document = { getElementById: () => ({}) }, ask = () => runControl({ op: 'report-ask' }, { document, getState: () => ({}), dispatch() {} });
  for (const no of ['不要', '不要了', '還是不要', '不用了謝謝', '別送出', '取消', '按錯了', '沒事', '算了吧']) { ask(); assert.equal(reportWaits(no), true); assert.equal(classifyControl(no).op, 'report-cancel', no); }
  for (const now of ['停', '暫停', '救命', '我頭好暈', '我快要昏過去了', '我站不起來']) { ask(); assert.equal(reportWaits(now), false, now); assert.equal(classifyUtterance(now), 'pause', now); }
  for (const line of ['相機跑掉了', '不要動就卡住', '她停不下來', '膝蓋的圖錯了']) { ask(); assert.equal(reportWaits(line), true); assert.deepEqual(classifyControl(line), { op: 'report', note: line }); }
  ask(); runControl({ op: 'report', note: '相機跑掉了' }, { document: { getElementById: () => ({ click() { throw new Error('sent'); } }) }, getState: () => ({}), dispatch() {} });
  for (const other of ['今天天氣很好', '停', '救命']) assert.equal(reportWaits(other), false, `${other}: not sent, and heard as ever`); assert.equal(reportWaits('對'), true); assert.equal(classifyControl('對').op, 'report-send');
  dropReport(); assert.equal(classifyControl('相機跑掉了'), null); assert.equal(classifyControl('回報問題，不要').op, 'report-cancel'); assert.equal(classifyControl('回報問題，相機跑掉了').note, '相機跑掉了');
});
test('issue 2619: passing out, and unable to get up or to move, stop the lesson; asked about, or said of the picture, they do not', () => {
  for (const t of ['我快要昏過去了', '我要昏过去了', '他昏迷了', '我站不起來', '站不起來了', '我爬不起來', '我起不來了', '我動不了', '我腳動不了', '扶我一下', '我眼前一片黑', '我沒辦法喘氣', '換不過氣', '氣喘發作', '我摔了一跤', '筋好像斷了', '脫臼了', '膝蓋卡住了', '我撐不下去了', '有點反胃', '我覺得噁心', '腰怪怪的', '打一一九', '叫醫生', '快來人', 'help me', 'it hurts', "I'm dizzy", 'please stop']) assert.equal(classifyUtterance(t), 'pause', t);
  for (const t of ['這個站姿站不起來怎麼辦', '坐著站不起來的人可以練嗎', '畫面動不了', '教練動不了', '手舉不起來', '黃昏過後再練', '早上起不來怎麼辦', '這個動作會不會受傷', '氣喘的人可以練嗎', '我心情很好', 'help']) assert.notEqual(classifyUtterance(t), 'pause', t);
  for (const t of ['我膝蓋那邊好像卡卡', '我的腰有點那個']) assert.equal(alarming(t), true, `${t}: not understood, of their own body: she waits`);
  for (const t of ['我頭髮好亂', '我手舉高了', '我手要舉多高', '我腳踩好了', '我的手機']) assert.equal(alarming(t), false, t);
});

test('issue 2150: while 「發生什麼事？」 waits, what is wrong with her or the picture is the line, however unwell it sounds; the person\'s own pain and 「停」 are not', () => {
  const page = fakePage(), run = t => runControl(classifyControl(t), { document: page.document, getState: () => ({ ready: true }), dispatch() {} });
  for (const line of ['她的手怪怪的', '鏡頭怪怪的', '頭髮怪怪的', '畫面發抖', '我的螢幕發黑', '她的腳卡住了', '她跌倒了', '教練動不了']) { run('回報問題'); assert.equal(reportWaits(line), true, line); assert.equal(classifyControl(line).op, 'report', line); }
  for (const cry of ['我跌倒了', '我的腳卡住了', '教練，我頭暈', '救命', '停', '頭暈', '膝蓋好痛']) { run('回報問題'); assert.equal(reportWaits(cry), false, cry); }
  dropReport(); for (const t of ['鏡頭怪怪的', '頭髮怪怪的', '畫面發抖', '螢幕發黑']) assert.notEqual(classifyUtterance(t), 'pause', t); for (const t of ['我的頭怪怪的', '我看螢幕看到眼前發黑', '手發抖']) assert.equal(classifyUtterance(t), 'pause', t);
});
test('issue 2150: an answer that is neither 「對」 nor a no to 「要送就說「對」」: she says once that it is not sent and what sends it, and still waits', () => {
  const page = fakePage(), run = t => runControl(classifyControl(t), { document: page.document, getState: () => ({ ready: true }), dispatch() {} }), sent = () => page.clicks.filter(c => c === 'report-problem').length;
  for (const t of ['好', '嗯', '不對', '不是', '對嗎', '可以送嗎', '對？']) { run('回報問題，畫面黑了'); assert.equal(reportWaits(t), true, t); assert.match(run(t), /^還沒送。.*「對」/, t); assert.equal(sent(), 0, t); assert.equal(reportWaits('好'), false, 'said once'); assert.equal(reportWaits('對'), true); }
  assert.match(run('對'), /畫面黑了/); assert.equal(sent(), 1); run('回報問題，畫面黑了'); run('請送出'); assert.equal(sent(), 2); run('回報問題，畫面黑了'); assert.match(run('不要'), /不回報/); assert.equal(sent(), 2);
});
test('issue 2635: the lunge is 弓箭步, as Taiwan calls it, on the screen and in what she says; 「弓箭步」 and its old name 「向前馬步」 both go to it', async () => {
  const { COURSES, ALL_LESSONS, useCourse } = await import(`../src/coach/lesson/course.js?v=${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`), { classifyControl } = await import('../src/coach/talk/voice-controls.js');
  const course = COURSES.find(c => c.lessons.includes('lunge')), index = course.lessons.indexOf('lunge'); assert.equal(ALL_LESSONS.lunge.name, '弓箭步'); assert.match(ALL_LESSONS.lunge.guidance[0][1], /^弓箭步/);
  try { useCourse(course); for (const said of ['弓箭步', '換到弓箭步', '我想練弓箭步', '向前馬步', '跳到向前馬步', '去向前马步']) assert.deepEqual(classifyControl(said), { op: 'lesson', index }, said); } finally { useCourse(); }
});

test('issue 2150: 「回報問題，她的手怪怪的」 in one breath is a report; 「回報問題，我膝蓋好痛」 is the person', () => {
  for (const t of ['回報問題，她的手怪怪的', '回報問題，教練跌倒了', '回報問題，太快了', '回報問題，畫面怪怪的', '回報問題，教練的腳卡住了']) { assert.equal(reportsFault(t), true, t); assert.equal(classifyControl(t)?.op, 'report', t); dropReport(); }
  classifyControl('回報問題，畫面黑了'); runControl({ op: 'report-ask' }, { document: { getElementById: () => ({}) }, getState: () => ({}), dispatch() {} }); assert.equal(classifyControl('回報問題，她的手怪怪的').note, '她的手怪怪的', 'told once more while it waits'); dropReport();
  for (const t of ['回報問題，我膝蓋好痛', '回報問題，膝蓋怪怪的', '回報問題', '回報問題，算了', '她的手怪怪的', '停']) assert.equal(reportsFault(t), false, t);
});
test('issue 2150: 「關閉相機」 closes the microphone too, and she says so and how to come back', () => {
  const page = fakePage(), camera = page.elements['camera-toggle'], set = []; camera.dataset = { look: 'on' }; page.elements['mic-toggle'] = { getAttribute: () => 'true' };
  const run = () => runControl(classifyControl('關閉相機'), { document: page.document, getState: () => ({}), dispatch() {}, camera: on => set.push(on) });
  assert.match(run(), /麥克風也一起關了.*按「相機」/); page.elements['mic-toggle'] = { getAttribute: () => 'false' }; assert.equal(run(), '好，關閉相機。'); assert.deepEqual(set, [false, false]);
});

test('issue 2868: where the 3D could not be loaded she says so, whatever is asked of the lesson, and does not ask to wait', async () => {
  const { respondToUtterance } = await import('../src/coach/talk/voice-intents.js'), failed = { ...createPlayback(), ready: false, failed: true }, loading = { ...createPlayback(), ready: false };
  for (const said of ['開始', '暫停', '慢一點', '怎麼呼吸', '下一個動作是什麼']) assert.match(respondToUtterance(said, { state: failed }).reply, /^3D 教練沒有載入成功，請重新整理頁面。$/, said);
  assert.match(respondToUtterance('開始', { state: loading }).reply, /請稍候/); const { document } = fakePage();
  assert.match(runControl(classifyControl('快一點'), { document, getState: () => failed, dispatch() {} }), /沒有載入成功/); assert.match(runControl(classifyControl('快一點'), { document, getState: () => loading, dispatch() {} }), /請稍候/);
});
