// Issue 656: the top button (#play-mode) has one owner, the levels' panel: what it says and what its press does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevelPanel } from '../src/flow/level-panel.js';

function fakeDocument() {
  const els = new Map();
  const make = id => ({ id, textContent: '', hidden: false, style: {}, dataset: {}, attrs: {}, listeners: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, f) { this.listeners[t] = f; }, replaceChildren(...c) { this.children = c; }, append(...c) { this.children.push(...c); },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }) });
  return { els, getElementById: id => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); }, querySelector: () => null, querySelectorAll: () => [], createElement: () => make('new') };
}

test('the top button says where its press goes and does it: 回地圖 in a level, into or out of the town outside', () => {
  const document = fakeDocument(); let at = { phase: 'map', inLevel: false, playMode: true }; const pressed = [];
  createLevelPanel({ document, look: () => at, act: { top: () => pressed.push(at.inLevel ? 'map' : 'mode') }, slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} }, scores: { when() {}, refresh() {} } } });
  const top = document.getElementById('play-mode');
  top.listeners.click(); assert.equal(top.textContent, '進入瑜伽館'); assert.deepEqual(pressed, ['mode']);
  at = { phase: 'show', inLevel: true, playMode: true }; top.listeners.click();
  assert.equal(top.textContent, '回地圖'); assert.equal(top.getAttribute('aria-pressed'), 'true'); assert.deepEqual(pressed, ['mode', 'map']);
  at = { phase: 'map', inLevel: false, playMode: false }; top.listeners.click(); assert.equal(top.textContent, '離開瑜伽館');
});

// Report 699 (the person, 2026-12-16: 「表演可以跳過也要可以暫停」): a show has 暫停 beside 跳過; it holds the one pause
// (flow/pause.js) and says 繼續 while held; the show ending lets go.
test('report 699: a show can be paused and resumed beside 跳過, through the one pause', async () => {
  const { createPause } = await import('../src/flow/pause.js');
  const { SHOW_PAUSE } = await import('../src/flow/show-said.js');
  const document = { ...fakeDocument(), documentElement: { dataset: {} } }, pause = createPause({ now: () => 0 }); let stood = 0;
  pause.register('levels', { pause: () => stood++, resume: () => stood-- });
  let ui;
  const at = () => ({ phase: 'show', here: { number: 7, name: '擂台摔角' }, inLevel: true, playMode: true, canPause: true, showPaused: pause.reasons.includes(SHOW_PAUSE) });
  const act = { showPause: () => { if (pause.reasons.includes(SHOW_PAUSE)) pause.release(SHOW_PAUSE); else pause.hold(SHOW_PAUSE); ui.render(); }, dispatch() {} };
  ui = createLevelPanel({ document, look: at, act, slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} }, scores: { when() {}, refresh() {} } } });
  ui.render();
  const labels = () => document.getElementById('level-buttons').children.map(b => b.textContent);
  assert.deepEqual(labels(), ['暫停', '跳過']);
  document.getElementById('level-buttons').children[0].listeners.click();
  assert.equal(stood, 1, 'the show stands still'); assert.ok(pause.paused); assert.deepEqual(labels(), ['繼續', '跳過']);
  document.getElementById('level-buttons').children[0].listeners.click();
  assert.equal(stood, 0, 'and goes on'); assert.ok(!pause.paused); assert.deepEqual(labels(), ['暫停', '跳過']);
});
test('report 699: the show ending, skipped or left lets go of its pause (play-levels.js)', async () => {
  const { readFileSync } = await import('node:fs'); // run in tests/leaving-a-show.test.js
  assert.match(readFileSync('src/app.js', 'utf8'), /setupLevels\(\{ pause, /);
});

test('at an ending the one on the screen counts as seen, also when a live game says 0 (數字門, lost)', () => {
  let shown = null; const game = { acting: false, ended: true, badges: [], title: '輸了', ask: '再來', points: 5, meters: [], seen: 0, of: 2 }, none = { set() {}, hide() {}, when() {}, refresh() {} };
  const panel = createLevelPanel({ document: { ...fakeDocument(), documentElement: { dataset: {} } }, act: {}, slots: { choices: { set: v => { shown = v; } }, barTitle: none, caption: none, scores: none }, look: () => ({ phase: 'show', inLevel: true, playMode: true, here: { number: 9, name: '數字門' }, game }) });
  panel.render(); assert.equal(shown.note, '5 分 · 看過 1 / 2 種結局'); game.seen = 2; panel.render(); assert.equal(shown.note, '5 分 · 看過 2 / 2 種結局');
});
test('issue 2150: into the hall and out of it, the town\'s list goes and comes with no other drawing (by keyboard it lay over the lesson)', () => {
  const none = { set() {}, hide() {}, when() {}, refresh() {} }, document = fakeDocument(); let at = { phase: 'map', inLevel: false, playMode: true };
  const ui = createLevelPanel({ document, look: () => at, act: {}, slots: { barTitle: none, caption: none, scores: none } }), panel = document.getElementById('level-panel'); ui.update(); assert.equal(Boolean(panel.hidden), false);
  at = { ...at, playMode: false }; ui.update(); assert.equal(panel.hidden, true); at = { ...at, playMode: true }; ui.update(); assert.equal(panel.hidden, false);
});
test('issue 2998: Nightclub ending shows its summary without undefined or NaN in both Chinese and English, and omits the endings counter', async t => {
  const { learn, tr } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'), nightclub = (await import('../src/shows/nightclub.js')).default;
  const g = nightclub.live.create({ seed: 1, tour: false });
  g.step(65, true); g.choose(3); // 結束派對
  const endView = g.view();
  assert.equal(endView.ended, true);
  assert.match(endView.ask, /剛才一起嗨了 01:05，跳了 1 首舞！接著做瑜伽放鬆吧。/);
  let shown = null; const none = { set() {}, hide() {}, when() {}, refresh() {} };
  const panel = createLevelPanel({ document: { ...fakeDocument(), documentElement: { dataset: {} } }, act: {}, slots: { choices: { set: v => { shown = v; } }, barTitle: none, caption: none, scores: none }, look: () => ({ phase: 'show', inLevel: true, playMode: true, here: { number: 15, name: '夜總會' }, game: endView }) });
  panel.render();
  assert.equal(shown.ask, '派對圓滿落幕：剛才一起嗨了 01:05，跳了 1 首舞！接著做瑜伽放鬆吧。');
  assert.equal(shown.note, '');
  assert.doesNotMatch(`${shown.ask} ${shown.note}`, /undefined|NaN|結局/);
  learn(...await books()); t.after(() => learn(null));
  const enAsk = tr(shown.ask);
  assert.match(enAsk, /Party Complete/);
  assert.match(enAsk, /01:05/);
  assert.doesNotMatch(enAsk, /undefined|NaN|[\u3400-\u9fff]/);
});
