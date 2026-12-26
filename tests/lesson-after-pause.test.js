// Does the lesson go on after a pause, an answer, a look at a kitten? One answer, in flow/pause-parts.js (issue 578). The real
// pause, its parts, the menu, the microphone's rule 3, the voice panel and the playback, wired as app.js wires them; the page
// and her voice are fakes, and the voice begins and ends each sentence when told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPause } from '../src/flow/pause.js';
import { registerPauseParts } from '../src/flow/pause-parts.js';
import { setupMenu } from '../src/flow/menu.js';
import { createLessonPanel } from '../src/coach/lesson/panel.js';
import { setupVoicePanel } from '../src/coach/talk/voice-panel.js';
import { createHearing } from '../src/devices/mic/index.js';
import { createCourseDispatch } from '../src/flow/course-dispatch.js';

function app(t, { play = null, levels = () => null, flow = () => null, kitten = null, onCamera, createAI, getPose = () => null } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const was = [globalThis.document, globalThis.window], els = new Map(), page = {}, said = [], recs = [];
  const element = id => { if (!els.has(id)) els.set(id, { id, on: {}, checked: ['guidance-toggle', 'voice-output'].includes(id), dataset: {}, value: '', textContent: '', classList: { toggle() {} },
    addEventListener(type, f) { (this.on[type] ||= []).push(f); }, fire(type, e = {}) { for (const f of this.on[type] || []) f({ target: this, preventDefault() {}, ...e }); }, setAttribute(k, v) { this['@' + k] = v; }, getAttribute(k) { return this['@' + k] ?? null; }, removeAttribute() {},
    click() { this.fire('click'); }, closest(s) { return s.split(',').some(x => x.trim() === '#' + id) ? this : null; }, replaceChildren() {}, appendChild() {}, ownerDocument: { createElement: () => element('span') } }); return els.get(id); };
  const menuBox = element('practice-settings'); let open = false; // <details>: its toggle event is a later task
  Object.defineProperty(menuBox, 'open', { get: () => open, set(v) { if (v === open) return; open = v; setTimeout(() => menuBox.fire('toggle'), 0); } });
  globalThis.document = { hidden: false, getElementById: element, querySelectorAll: () => [], querySelector: () => null, createElement: () => element('made' + els.size), addEventListener: (type, f) => (page[type] ||= []).push(f), removeEventListener() {}, defaultView: { location: {} } };
  const synthesis = { getVoices: () => [{ lang: 'zh-TW', localService: true }], resume() {}, speak(u) { said.push(u); u.cut = false; this.now = u; }, cancel() { if (this.now) this.now.cut = true; this.now = null; } };
  class Rec { constructor() { recs.push(this); } start() { this.onstart?.(); } abort() {} }
  globalThis.window = { SpeechRecognition: Rec, addEventListener() {}, speechSynthesis: synthesis, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } } };
  const state = { ready: true, time: 0, playing: false, speed: 1 }; let panel, menu, look = null;
  const pause = createPause({ onError: (name, what, e) => { throw e; } });
  const letGo = () => { menu.close(); look?.(); };
  const parts = registerPauseParts(pause, { state, dispatch: a => dispatch(a), levels, voice: () => panel, soundOut: { pause() {}, resume() {} }, letGo });
  const { dispatch } = createCourseDispatch({ state, record() {}, page: { hidden: () => false, now: () => 0, probe: () => false }, after: a => { panel?.playbackChanged(a); parts.course(a); } });
  createLessonPanel({ document: globalThis.document, state, dispatch });
  panel = setupVoicePanel({ mic: { Recognition: Rec, supported: true }, speech: { synthesis, Utterance: globalThis.window.SpeechSynthesisUtterance, supported: true }, getState: () => state, dispatch, getPose, ...(createAI ? { createAI } : {}), onMove: letGo, onCamera,
    hearing: createHearing({ hold: r => pause.hold(r), release: r => pause.release(r) }), play: play?.(() => h) });
  menu = setupMenu({ document: globalThis.document, pause, levels: () => flow(h), say: x => panel.say(x) });
  const pass = ms => t.mock.timers.tick(ms);
  const h = { state, panel, pause, menu, dispatch, element, said, recs, pass, synthesis,
    ask(text) { element('voice-input').value = text; element('voice-form').fire('submit'); },
    heard(text, final) { const r = recs.at(-1); (r.results ||= [])[r.i ??= 0] = Object.assign([{ transcript: text, confidence: .9 }], { isFinal: final }); r.onresult({ resultIndex: r.i, results: r.results }); if (final) r.i++; },
    openMenu() { menuBox.open = true; pass(1); }, press(id) { const target = element(id); for (const f of page.pointerdown || []) f({ target }); pass(1); target.click(); },
    /** Her voice says what it was last asked for: begun, and ended. */
    begin() { pass(400); synthesis.now?.onstart?.(); }, end() { const u = synthesis.now; synthesis.now = null; u?.onend?.(); },
    speak() { h.begin(); h.end(); }, get saying() { return synthesis.now?.text ?? null; },
    lookAtKitten() { pause.hold('kitten'); look = () => { look = null; pause.release('kitten'); }; }, leaveKitten() { look?.(); } };
  t.after(() => { panel.silence(); [globalThis.document, globalThis.window] = was; });
  return h;
}
const town = h => { let on = false; const setMode = go => { on = go; if (go) h().dispatch({ type: 'pause', by: 'play-mode' }); return go ? '離開瑜伽館，到外面的小鎮玩。' : '回到瑜伽館。'; }; return { setMode, active: () => on, run: () => null, speech() {}, level: () => null, levels: () => [], inLevel: () => false, showing: () => null }; };

test('issue 1842: 「暫停」 asked for in the open menu, or at a kitten, is not undone when it is over', t => {
  const h = app(t); h.dispatch({ type: 'play' });
  h.openMenu(); h.ask('暫停'); h.speak(); h.menu.close(); h.pass(50); assert.equal(h.state.playing, false, 'the menu');
  h.dispatch({ type: 'play' }); h.lookAtKitten(); h.ask('暫停'); h.speak(); h.leaveKitten(); assert.equal(h.state.playing, false, 'the kitten');
  h.dispatch({ type: 'play' }); h.openMenu(); h.menu.close(); assert.equal(h.state.playing, true, 'nothing asked: it goes on');
});

test('issue 1842: a menu opened over her answer keeps the lesson still until it is closed, and then it goes on at once', t => {
  const h = app(t); h.dispatch({ type: 'play' }); h.ask('現在做什麼'); h.begin(); assert.equal(h.state.playing, false);
  h.openMenu(); h.pass(20000); assert.equal(h.state.playing, false, '12 s later, behind the menu'); assert.equal(h.saying, null, 'and nothing said there');
  h.menu.close(); assert.equal(h.state.playing, true);
  h.lookAtKitten(); h.dispatch({ type: 'play', by: 'voice-cancelled' }); assert.equal(h.state.playing, false, 'nor at a kitten'); h.leaveKitten(); assert.equal(h.state.playing, true);
});

test('issue 1842: the yoga hall left in the middle of a lesson: it does not come back in the town', t => {
  for (const how of ['said', 'typed in the menu', 'the button, while she answers', 'Tour in the menu']) {
    const at = {}, h = app(t, { play: g => (at.play = town(g)), flow: () => ({ tour: async () => { at.play.setMode(true); return { walked: 0, of: 1 }; } }) });
    h.dispatch({ type: 'play' });
    if (how === 'said') h.ask('離開瑜伽館');
    if (how === 'typed in the menu') { h.openMenu(); h.ask('離開瑜伽館'); }
    if (how.startsWith('the button')) { h.ask('現在做什麼'); h.begin(); at.play.setMode(true); assert.ok(h.saying, 'her answer goes on'); }
    if (how.startsWith('Tour')) { h.openMenu(); h.element('tour-start').click(); }
    h.speak(); h.pass(20000); assert.equal(at.play.active(), true); assert.equal(h.state.playing, false, how); h.panel.silence(); t.mock.timers.reset();
  }
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /if \(on\) dispatch\(\{ type: 'pause', by: 'play-mode' \}\)/, 'app.js says so at every way out, also with the lesson standing still');
});

test('issue 1842: 「繼續」 on the bar with the menu open: the lesson goes on, and stays on', t => {
  const h = app(t); h.dispatch({ type: 'play' }); h.openMenu(); h.press('stage-play'); assert.equal(h.menu.open, false); assert.equal(h.state.playing, true);
  h.press('stage-play'); assert.equal(h.state.playing, false, 'without the menu it pauses'); h.openMenu(); h.press('stage-play'); assert.equal(h.state.playing, true, 'a paused lesson too goes on');
  h.element('stage-play').click(); assert.equal(h.state.playing, false, 'from the keyboard');
});

test('issue 1844: 「跳到下一個」: the next movement waits for her answer, and its first words are said', t => {
  const h = app(t); h.dispatch({ type: 'play' }); h.speak(); h.ask('跳到下一個'); const at = h.state.time; assert.ok(at > 0);
  h.dispatch({ type: 'tick', delta: 3 }); assert.equal(h.state.time, at, 'she is still answering'); h.speak(); assert.equal(h.state.playing, true); h.begin(); assert.match(h.saying, /側/); assert.equal(h.synthesis.now.cut, false);
});

test('issue 1844: what the menu\'s Yoga and Tour say first is heard: the pause ends as the menu is closed for them', async t => {
  let h; const flow = () => ({ yoga: async () => { h.panel.say('Full Class，第 1 堂：基本課程一。'); return { taught: 0, of: 1 }; } });
  h = app(t, { flow }); h.openMenu(); h.element('yoga-start').click(); assert.match(h.saying, /^Full Class，第 1 堂/); h.pass(50); assert.equal(h.pause.paused, false);
});

test('issue 1843: a story waits while the person talks, the line they cut is said again after her answer', t => {
  const h = app(t); h.panel.enableListening(); const a = h.panel.sayInTurn('故事第一句。', { keep: 60000 }), b = h.panel.sayInTurn('故事第二句。', { keep: 60000 }); h.begin();
  h.heard('現在', false); h.pass(3000); assert.deepEqual([a.state, b.state], ['waiting', 'waiting']); assert.equal(h.saying, null, 'nothing is said over them');
  h.heard('現在做什麼', true); h.speak(); h.begin(); assert.equal(h.saying, '故事第一句。'); assert.equal(a.state, 'speaking'); h.end(); h.pass(600); assert.equal(h.saying, '故事第二句。');
  assert.equal(h.said.filter(u => u.text === '故事第一句。').length, 2);
});

test('issue 1843: a sound that was nothing: the story\'s line is said again once, not twice', t => {
  const h = app(t); h.panel.enableListening(); h.panel.sayInTurn('故事第一句。', { keep: 60000 }); h.begin(); h.heard('我', false); h.heard('嗯嗯嗯', true);
  h.speak(); h.pass(5000); assert.deepEqual(h.said.map(u => u.text), ['故事第一句。', '故事第一句。']);
});

test('issue 1843: a show stopped in the middle of a line, 「繼續」 said: her answer, then the line from its start', t => {
  const level = g => s => s.name === 'show_resume' ? (g().pause.release('show-button'), '好，繼續。') : null;
  const h = app(t, { play: g => ({ setMode() {}, active: () => true, run: () => null, speech() {}, level: level(g), levels: () => [], inLevel: () => true, showing: () => 'show' }) }); h.panel.enableListening();
  const a = h.panel.sayInTurn('故事第一句。', { keep: 60000 }); h.begin(); h.pause.hold('show-button'); assert.equal(h.saying, null);
  h.heard('繼續', true); h.begin(); assert.equal(h.saying, '好，繼續。'); assert.equal(a.state, 'waiting'); h.end(); h.begin(); assert.equal(h.saying, '故事第一句。');
});

test('issue 1843: a sentence waiting to be tried again is not said into the pause; it is the same sentence when it is', t => {
  const h = app(t); h.dispatch({ type: 'play' }); h.pass(400); h.end(); /* ended unsaid */ h.dispatch({ type: 'pause', by: 'button' }); h.pass(3000); assert.equal(h.said.length, 1, 'paused within 0.3 s');
  const a = h.panel.sayInTurn('故事第一句。', { keep: 60000 }); h.pass(10); h.end(); assert.equal(a.state, 'waiting', 'not over: it is asked for again'); h.begin(); assert.equal(a.state, 'speaking'); h.end(); assert.equal(a.state, 'over');
  const b = h.panel.sayInTurn('故事第二句。', { keep: 60000 }); h.pass(10); h.synthesis.now.onerror({ error: 'synthesis-failed' }); h.synthesis.now = null; const n = h.said.length;
  h.pause.hold('show-button'); h.pass(5000); assert.equal(h.said.length, n, 'nothing in the pause'); assert.equal(b.state, 'waiting'); h.pause.release('show-button'); h.begin(); assert.equal(h.saying, '故事第二句。'); assert.equal(b.state, 'speaking');
});

test('issue 1428: 「停止聆聽」 turns the microphone off alone, and says nothing else', t => {
  const h = app(t); h.ask('停止聆聽'); assert.doesNotMatch(h.element('voice-reply').textContent, /關掉|關閉/); assert.match(h.element('voice-reply').textContent, /先不聽/);
});

test('issue 1845: 「打開相機」 with the camera refused asks for it again; it does not turn the wish off', t => {
  const asked = [], h = app(t, { onCamera: on => asked.push(on) }), button = h.element('camera-toggle'); let clicks = 0; button.click = () => clicks++; button.setAttribute('aria-pressed', 'false');
  button.dataset.look = 'blocked'; h.ask('打開相機'); h.ask('關閉相機'); button.dataset.look = 'on'; h.ask('打開相機'); assert.match(h.element('voice-reply').textContent, /已經是開啟/); assert.deepEqual(asked, [true, false]); assert.equal(clicks, 0);
});

test('issue 1879: a level\'s or Yoga\'s next course does not shut the menu the person has open; it begins when they close it', t => {
  const h = app(t); h.openMenu();
  h.dispatch({ type: 'pause', by: 'level-course' }); h.dispatch({ type: 'seek', time: 0, pause: true }); h.dispatch({ type: 'restart', by: 'level-course' });
  assert.equal(h.menu.open, true, 'the menu stays'); assert.equal(h.state.playing, false, 'nothing runs behind it');
  h.menu.close(); assert.equal(h.state.playing, true); assert.equal(h.state.time, 0);
  const wired = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(wired, /start: \(\) => dispatch\(\{ type: 'restart', by: 'level-course' \}\)/); assert.match(wired, /resume: \(\) => dispatch\(\{ type: 'play', by: 'level-course' \}\)/);
});

test('issue 1882: 「下一個」 where there is no lesson (the town, a room) says so and starts none; in a show it names the show\'s words', t => {
  const at = {}, h = app(t, { play: g => (at.play = town(g)) });
  at.play.setMode(true);
  for (const text of ['下一個', '下一個動作', '下一個動作是什麼']) { h.ask(text); assert.match(h.element('voice-reply').textContent, /現在沒有在上課/, text); h.speak(); assert.deepEqual([h.state.time, h.state.playing], [0, false], text); }
  for (const [where, says] of [['choose', /現在沒有在上課/], ['show', /現在是表演時間.*「跳過」/]]) {
    at.play.inLevel = () => true; at.play.showing = () => where; h.ask('下一個'); assert.match(h.element('voice-reply').textContent, says, where); h.speak(); assert.equal(h.state.time, 0, where);
  }
  at.play.offered = () => ['還給他，欠的要還', '不還，太危險了']; h.ask('下一個'); assert.match(h.element('voice-reply').textContent, /輪到你選.*選項.*「跳過」/, 'issue 2074: a show that asks names the choices'); h.speak(); delete at.play.offered;
  at.play.showing = () => null; h.ask('下一個'); assert.ok(h.state.time > 0, 'a level\'s lesson: its next movement'); h.speak();
});

// 「回地圖」 said over the announcer's line: the line was said again in the town, over 「好，回到關卡地圖」, which was cut a moment later when the level's course was put away.
test('issue 1875: 「回地圖」 in a show: her answer is heard to its end, the show\'s line is neither said again nor left on the hint line', t => {
  let where = 'show'; const level = g => s => { if (s.name !== 'back_to_map') return null; g().panel.linesOver(); where = null; return '好，回到關卡地圖。'; };
  const h = app(t, { play: g => ({ setMode() {}, active: () => true, run: () => null, speech() {}, level: level(g), levels: () => [], inLevel: () => where !== null, showing: () => where }) }); h.panel.enableListening();
  h.panel.sayInTurn('女子摔角冠軍賽。'); h.panel.sayInTurn('第一回合。'); h.begin(); h.heard('回地圖', true); h.begin(); assert.equal(h.saying, '好，回到關卡地圖。');
  h.dispatch({ type: 'pause', by: 'level-leave' }); h.dispatch({ type: 'seek', time: 0, pause: true, by: 'level-leave' }); assert.equal(h.saying, '好，回到關卡地圖。', 'the course put away does not cut it'); h.end(); h.pass(8000);
  assert.equal(h.said.filter(u => u.text === '女子摔角冠軍賽。').length, 1); assert.equal(h.said.some(u => u.text === '第一回合。'), false);
  h.panel.sayInTurn('擂台開始。'); h.begin(); assert.equal(h.element('voice-reply').textContent, '擂台開始。'); h.panel.linesOver(); assert.equal(h.saying, null, 'by the button: she stops'); assert.equal(h.element('voice-reply').textContent, '');
  const app_ = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'); assert.match(app_, /type: 'pause', by: 'level-leave' \}\);[^\n]*type: 'seek', time: 0, pause: true, by: 'level-leave' \}\)/);
});

test('issue 1882: 「開始」, 「繼續」, 「再一次」, 「從頭開始」 in the town: no lesson is there to go on with, and she says so', t => {
  const at = {}, h = app(t, { play: g => (at.play = town(g)) }); at.play.setMode(true);
  for (const text of ['開始', '繼續', '好了我們繼續上課', '再一次', '從頭開始']) { h.ask(text); assert.match(h.element('voice-reply').textContent, /現在沒有在上課.*「回瑜伽館」/, text); h.speak(); h.pass(13000); assert.deepEqual([h.state.time, h.state.playing], [0, false], text); }
  at.play.setMode(false); h.ask('開始'); h.speak(); assert.equal(h.state.playing, true, 'in the hall it starts');
});

test('issue 1428: after 「停止聆聽」, 「停止語音」 or 「太吵了」 the lesson goes on as her answer ends', t => {
  for (const text of ['停止聆聽', '停止語音', '太吵了']) {
    const h = app(t); h.dispatch({ type: 'play' }); h.speak(); h.panel.enableListening(); h.ask(text);
    assert.equal(h.state.playing, false, text); h.begin(); assert.ok(h.saying, `${text}: she answers`); assert.equal(h.state.playing, false); h.end(); assert.equal(h.state.playing, true, text);
    assert.equal(h.pause.reasons.length, 0); h.panel.silence(); t.mock.timers.reset();
  }
});

test('issue 1882: on the page after a level\'s lesson 「從頭開始」 is the level once more; the lesson\'s other words move nothing and are told what can be said', t => {
  const asked = [], level = () => s => (s.name === 'again_level' ? (asked.push(s.name), '好，這一關再做一次。') : null);
  for (const active of [false, true]) {
    const h = app(t, { play: g => ({ setMode() {}, active: () => active, run: () => null, speech() {}, level: level(g), levels: () => [], inLevel: () => true, showing: () => 'result' }) });
    h.state.time = 999;
    for (const text of ['從頭開始', '再一次']) { asked.length = 0; h.ask(text); assert.deepEqual(asked, ['again_level'], text); assert.match(h.element('voice-reply').textContent, /再做一次/); h.speak(); }
    asked.length = 0;
    for (const text of ['繼續', '開始', '上一個動作', '下一個', '第二個動作']) { h.ask(text); assert.match(h.element('voice-reply').textContent, /「再一次」「下一關」或「回地圖」/, text); h.speak(); h.pass(13000); assert.deepEqual([h.state.time, h.state.playing, asked.length], [999, false, 0], text); }
    h.panel.silence(); t.mock.timers.reset();
  }
  assert.match(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'), /showing:\(\)=>\['show','choose','result'\]/, 'app.js says the page after it');
});

const settle = async () => { for (let i = 0; i < 30; i++) await null; };
/** An AI that answers a command when told. */
const slowAI = made => o => Object.assign(made, { phase: 'ready', ready: true, diagnostics: {}, asked: [], command(text) { made.asked.push(text); return new Promise(r => (made.answer = r)); }, ask: () => Promise.resolve('我在聽。'), cancelReply() {}, cancelGuidance() {}, enable() {}, disable() {}, options: o });
test('issue 1842: a command the AI finds late does not undo what the person did meanwhile', async t => {
  t.after(() => { delete globalThis.__yoga2AIControl; });
  const acts = { 'nothing': () => {}, 'the bar': h => h.dispatch({ type: 'toggle', by: 'stage-button' }), 'the menu': h => { h.openMenu(); h.menu.close(); }, '「暫停」': h => h.ask('暫停'), 'slower, by hand': h => h.dispatch({ type: 'speed', speed: .5 }), 'the voice stopped': h => h.panel.silence(), 'out of the hall': (h, at) => at.play.setMode(true) };
  for (const control of [true, false]) for (const [name, act] of Object.entries(acts)) {
    globalThis.__yoga2AIControl = control; const ai = {}, at = {}, h = app(t, { createAI: slowAI(ai), play: g => (at.play = town(g)) }); h.dispatch({ type: 'play' }); h.speak(); h.state.time = 20;
    h.ask('我覺得這樣不太對我們換個方式吧'); await settle(); assert.equal(ai.asked.length, 1, name); act(h, at); await settle(); const before = [h.state.time, h.state.speed, h.state.playing];
    ai.answer('從頭開始'); await settle(); const reply = h.element('voice-reply').textContent;
    if (name === 'nothing') { if (control) assert.equal(h.state.time, 0, 'done'); else assert.match(reply, /你是要「從頭開始」嗎/); }
    else {
      assert.equal(h.state.time, before[0], `${name}: the place in the lesson`); assert.equal(h.state.speed, before[1], name); assert.doesNotMatch(reply, /從頭開始|無法回覆/, name);
      if (name.startsWith('slower')) assert.deepEqual([h.state.playing, h.pause.reasons.length], [true, 0], 'and the lesson goes on');
      h.ask('對'); assert.equal(h.state.time, before[0], `${name}: nor does a yes to nothing run it`);
    }
    h.panel.silence(); t.mock.timers.reset();
  }
});

test('issue 376: 「要」 and 「可以」 are a yes to 「你是要「慢一點」嗎？」', async t => {
  for (const yes of ['要', '可以']) {
    const ai = {}, h = app(t, { createAI: slowAI(ai) }); h.dispatch({ type: 'play' }); h.speak(); h.ask('我覺得這樣不太對我們換個方式吧'); await settle(); ai.answer('慢一點'); await settle();
    assert.match(h.element('voice-reply').textContent, /你是要「慢一點」嗎/); h.speak(); h.ask(yes); assert.equal(h.state.speed, .5, yes); h.panel.silence(); t.mock.timers.reset();
  }
});

test('issue 1835: 「我做得對嗎」 is answered with how the person looked when they began to ask, however long the words take', t => {
  let clock = 10000; const real = performance.now; performance.now = () => clock; t.after(() => { performance.now = real; });
  const seen = { active: true, valid: true, message: '很接近教練示範，保持呼吸與穩定。', updatedAt: clock - 300 };
  const h = app(t, { getPose: () => seen }); h.panel.enableListening(); h.dispatch({ type: 'play' }); h.speak();
  h.heard('我做得', false); clock += 4000; h.heard('我做得對嗎', true); assert.match(h.element('voice-reply').textContent, /很接近教練示範/);
  h.speak(); h.speak(); clock += 5000; h.heard('我做得', false); h.heard('我做得對嗎', true); assert.match(h.element('voice-reply').textContent, /還沒有穩定的姿勢觀察/, 'an old one is not told');
});

test('issue 376: 「好了我們繼續吧」 right after 「我累了想休息一下」, while her answer to it is still said: it runs at once', async t => {
  for (const when of ['not yet begun', 'begun', 'over']) await t.test(when, st => {
    const h = app(st); h.dispatch({ type: 'play' }); h.speak(); h.ask('我累了想休息一下'); assert.match(h.element('voice-transcript').textContent, /→ 暫停/);
    if (when !== 'not yet begun') h.begin(); if (when === 'over') h.end();
    h.element('voice-transcript').textContent = ''; h.element('voice-reply').textContent = ''; h.ask('好了我們繼續吧'); h.pass(50);
    assert.match(h.element('voice-transcript').textContent, /好了我們繼續吧 → 繼續/, when); assert.ok(h.element('voice-reply').textContent, when);
  });
});

test('issue 2150: the slider moved while she answers: the lesson goes on from there; after 「暫停」, or in the open menu, it stays still', t => {
  const h = app(t); h.dispatch({ type: 'play' });
  h.ask('再一次'); h.begin(); assert.equal(h.state.playing, false, 'she says 「好，再做一次」');
  h.dispatch({ type: 'seek', time: 20 }); assert.equal(h.state.playing, true); assert.equal(h.state.time, 20); h.dispatch({ type: 'seek', time: 22 }); assert.equal(h.state.playing, true); h.end(); h.pass(20000); assert.equal(h.state.playing, true);
  h.ask('暫停'); h.begin(); h.dispatch({ type: 'seek', time: 5 }); h.end(); h.pass(20000); assert.equal(h.state.playing, false, 'told to wait, she waits');
  h.dispatch({ type: 'play' }); h.ask('現在做什麼'); h.begin(); h.openMenu(); h.dispatch({ type: 'seek', time: 8 }); assert.equal(h.state.playing, false, 'behind the menu nothing goes on'); h.menu.close(); assert.equal(h.state.playing, true);
});
test('issue 2469: told to leave the yoga hall in one\'s own words she goes, also with no AI; told not to, she stays', t => {
  for (const [words, goes] of [['帶我離開瑜伽館', true], ['我想離開瑜伽館', true], ['我們離開瑜伽館吧', true], ['不要離開瑜伽館', false]]) {
    const at = {}, h = app(t, { play: g => (at.play = town(g)) }); h.dispatch({ type: 'play' }); h.ask(words); h.speak(); assert.equal(at.play.active(), goes, words); h.panel.silence(); t.mock.timers.reset();
  }
});

test('issue 2150: 「好」 and 「沒事了」 in the town, a show or a room do not set the hall\'s half-done lesson going there', t => {
  const at = {}, h = app(t, { play: g => (at.play = town(g)) }); h.dispatch({ type: 'play' }); h.speak(); h.state.time = 4; at.play.setMode(true); h.speak();
  for (const text of ['好', 'OK', '沒事了', '不痛了']) { h.ask(text); assert.match(h.element('voice-reply').textContent, /^我在這裡/, text); h.speak(); h.pass(13000); assert.deepEqual([h.state.time, h.state.playing], [4, false], text); }
  at.play.inLevel = () => true; for (const where of ['choose', 'show']) { at.play.showing = () => where; h.ask('沒事了'); h.speak(); h.pass(13000); assert.equal(h.state.playing, false, where); }
});
test('issue 2150: 「我要離開一下」 in a lesson is a wait, not the way out; 「我要離開」 is', t => {
  const at = {}, h = app(t, { play: g => (at.play = town(g)) }); h.dispatch({ type: 'play' }); h.speak(); h.state.time = 4;
  for (const text of ['我要離開一下', '離開一下', '我離開一下']) { h.ask(text); h.speak(); h.pass(20000); assert.deepEqual([at.play.active(), h.state.playing], [false, false], text); h.ask('我回來了'); h.speak(); assert.equal(h.state.playing, true, text); }
  h.ask('我要離開'); assert.equal(at.play.active(), true);
});
test('issue 2150: a Full Class or a Tour held between two parts goes on with 「好」 and 「沒事了」 as with 「繼續」', t => {
  for (const showing of [null, 'result']) for (const text of ['好', '沒事了', '我回來了', '繼續']) {
    let held = true; const h = app(t, { play: () => ({ setMode() {}, active: () => false, run: () => null, speech() {}, level: () => null, levels: () => [], inLevel: () => Boolean(showing), showing: () => showing, tourWait: on => { if (on || !held) return false; held = false; return true; } }) }); h.state.time = 999;
    h.ask(text); assert.equal(h.element('voice-reply').textContent, '好，我們繼續。', `${showing} ${text}`); assert.equal(held, false); h.speak(); h.panel.silence(); t.mock.timers.reset();
  }
});
test('issue 2150: 「好了」, 「我回來了」 and 「好」 to a show that stands still ask for it to go on', t => {
  const asked = [], h = app(t, { play: () => ({ setMode() {}, active: () => true, run: () => null, speech() {}, level: s => (asked.push(s.name), s.name === 'show_back' ? '好，繼續。' : null), levels: () => [], inLevel: () => true, showing: () => 'show' }) });
  for (const text of ['好了', '我回來了', '老師，我回來了', '好']) { asked.length = 0; h.ask(text); assert.equal(asked.at(-1), 'show_back', text); assert.equal(h.element('voice-reply').textContent, '好，繼續。'); h.speak(); }
});
