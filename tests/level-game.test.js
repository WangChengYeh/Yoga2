// A show that asks (show-kit/play.js, flow/level-game.js): the rules, the round on the screen, the lesson in the middle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, choose, choicesOf, fits } from '../src/show-kit/play-rules.js';
import { play, at } from '../src/show-kit/play.js';
import { createLevelGame } from '../src/flow/level-game.js';
import { reduceLevel } from '../src/flow/play-levels-state.js';
import { createBars } from '../src/devices/bars/index.js';

const act = { keys: [at(0, 'stand'), at(2, 'stand')], camera: { at: [0, 1.5, 4], look: [0, 1, 0] } };
const show = play({ id: 'x', venue: 'x', name: '試', meters: { warm: { name: '溫暖', start: 3, max: 10, empty: '累了，歇一下。' }, coins: { name: '金幣', start: 4, max: 9 } },
  rounds: [
    { ask: '窗戶？', choices: [{ text: '換新', act: 'a', cost: { coins: 3 }, gives: { warm: 3 }, sets: 'window' }, { text: '不管', act: 'a', cost: { warm: 3 } }, { text: '瑜伽', act: 'a', lesson: true, gives: { warm: 2 } }] },
    { ask: '窗外有貓', when: 'window', choices: [{ text: '開窗', act: 'a', sets: 'cat' }, { text: '買魚', act: 'a', cost: { coins: 2 } }] },
    { ask: '晚上了', choices: [{ text: '睡', act: 'a' }, { text: '瑜伽', act: 'a', lesson: true }] } ],
  acts: { a: act }, endings: [{ title: '有貓', text: '好', act: 'a', when: 'cat' }, { title: '暖', text: '好', act: 'a', when: { warm: 4 } }, { title: '平安', text: '好', act: 'a' }] });

test('the rules: costs, what was set, a round passed over, the first ending that fits', () => {
  const s0 = begin(show.play); assert.deepEqual(s0.meters, { warm: 3, coins: 4 });
  const window = choose(show.play, s0, 0).state; assert.deepEqual([window.round, window.meters.warm, window.meters.coins, window.has], [1, 6, 1, ['window']]);
  const fish = choicesOf(show.play, window)[1]; assert.equal(fish.lacks, 'coins'); assert.equal(choose(show.play, window, 1).choice, null, 'not enough coins: nothing happens');
  const cat = choose(show.play, choose(show.play, window, 0).state, 0).state; assert.equal(show.play.endings[cat.ending].title, '有貓');
  const tired = choose(show.play, s0, 1); assert.equal(tired.tired, 'warm'); assert.equal(tired.state.meters.warm, 3, 'used up: she rests and goes on'); assert.equal(tired.state.round, 2, 'no window, no cat at it');
  const yoga = choose(show.play, s0, 2).state; assert.equal(yoga.lesson, true); assert.deepEqual(choicesOf(show.play, yoga).map(c => c.choice.text), ['睡'], 'one lesson in a play');
  assert.ok(fits({ when: ['window', { warm: 6 }] }, window) && !fits({ unless: 'window' }, window));
});

test('the steps of a level whose show has its lesson in the middle', () => {
  const order = [{ id: 'x', show: 'x' }], go = (s, ...t) => t.reduce((a, type) => reduceLevel(a, { type }, { order }), s), start = { phase: 'show', level: 'x' };
  assert.deepEqual(go(start, 'game-lesson', 'at-mat', 'lesson-done'), { phase: 'show', level: 'x', taught: true });
  assert.equal(go(start, 'game-lesson', 'at-mat', 'lesson-done', 'game-lesson').phase, 'to-mat', 'another one, if the play offers it');
  assert.equal(go(start, 'game-lesson', 'at-mat', 'lesson-done', 'show-done').phase, 'result');
  assert.equal(go(start, 'show-done').phase, 'to-mat'); assert.equal(go(start, 'show-done', 'at-mat', 'lesson-done').phase, 'result');
  assert.deepEqual(go(start, 'show-done', 'at-mat', 'lesson-done', 'replay'), { phase: 'show', level: 'x' });
});

// The app around the game: a stage whose acts end when told, a storage, what was said.
function table({ tour = false } = {}) {
  const t = { acts: [], lines: [], said: [], lessons: 0, ended: 0, acting: false, store: {}, talking: false, now: 0 };
  const stage = { act(n, o) { t.acts.push([n, o.caption]); t.lines.push(o.lines); t.acting = true; return o.say || ''; }, finish() { t.acting = false; }, know(s) { t.known = s; }, get acting() { return t.acting; } };
  t.game = createLevelGame({ stage: () => stage, say: x => { t.said.push(x); t.talking = true; }, now: () => t.now, speaking: () => t.talking, hush: () => { t.talking = false; }, lesson: () => t.lessons++, ended: () => t.ended++, storage: { getItem: k => t.store[k] ?? null, setItem: (k, v) => { t.store[k] = v; } } });
  t.done = () => { t.acting = t.talking = false; t.now += 3000; t.game.step(); }; t.game.start(show, 'x-1', { tour: () => tour && !t.stopped }); t.game.step(); return t;
}

test('a round: asked, chosen, acted, asked again; a rest when worn out; the ending is remembered', () => {
  const t = table(); assert.equal(t.game.view.ask, '窗戶？'); assert.equal(t.game.view.options.length, 3);
  assert.ok(t.game.choose(1)); assert.equal(t.game.view.acting, true); assert.equal(t.game.choose(1), false, 'nothing is chosen while she acts');
  t.done(); assert.deepEqual(t.acts.at(-1), ['rest', '累了，歇一下。']); assert.deepEqual(t.said.slice(2), ['累了，歇一下。']); t.done();
  assert.equal(t.game.view.ask, '晚上了'); t.game.choose(0); t.game.hurry(); t.game.step(); assert.deepEqual(t.acts.at(-1), ['a', '平安']); t.done();
  const end = t.game.view; assert.deepEqual([end.ended, end.title, end.seen, end.of, end.options.length], [true, '平安', 1, 3, 0]);
  t.game.again(); assert.equal(t.game.view.ask, '窗戶？'); assert.deepEqual(t.known.has, []);
});

// The person, 2026-12-23: 「唸出來」.
test('issue 1949: the question and what can be chosen are read out, once each; chosen meanwhile she stops; after the lesson the next one; in the Tour and at the ending nothing is', () => {
  const t = table(); assert.deepEqual(t.said, ['窗戶？', '可以選：換新。或是：不管。或是：瑜伽。']); t.game.step(); t.talking = false; t.game.step(); assert.equal(t.said.length, 2, 'once');
  t.talking = true; t.said.length = 0; t.game.choose(0); assert.equal(t.talking, false, 'she stops reading'); t.done(); t.game.step(); assert.deepEqual(t.said, ['窗外有貓', '可以選：開窗。'], 'not the fish that cannot be paid for');
  t.game.choose(0); t.done(); t.said.length = 0; t.game.step(); assert.deepEqual(t.said, ['晚上了', '可以選：睡。或是：瑜伽。']); t.game.choose(1); t.game.start(show, 'x-1'); t.said.length = 0; t.done(); t.done(); t.done(); assert.ok(t.game.view.ended); assert.equal(t.said.some(x => x.includes('可以選')), false);
  t.game.again(); t.said.length = 0; t.game.step(); assert.equal(t.said[0], '窗戶？', 'played again: read again');
  const long = play({ id: 'q', venue: 'q', name: '問', rounds: [1, 2, 3].map(() => ({ ask: '還嗎？', choices: [{ text: '🛏️還給他，欠的要還（舒適↑）', act: 'a' }, { text: '不還！', act: 'a' }] })), acts: { a: act }, endings: [{ title: '完', text: '好', act: 'a' }] });
  t.said.length = 0; t.game.start(long, 'q-1'); t.game.step(); assert.deepEqual(t.said, ['還嗎？', '可以選：還給他，欠的要還。或是：不還。'], 'a choice with a comma in it stays one choice');
  const tour = table({ tour: true }); assert.equal(tour.said.some(x => x.includes('可以選')), false);
});

// The person, 2026-12-16 (issue 751): 「快一點要好幾次是正常的嗎？」
test('快一點 is one tap: to the next question at once, though she is still talking and was worn out; before the end, to the ending', () => {
  const t = table(); t.game.choose(1); t.talking = true; assert.ok(t.game.hurry());
  assert.equal(t.game.view.ask, '晚上了'); assert.equal(t.talking, false, 'she stops talking'); assert.equal(t.acts.length, 1, 'no rest after it');
  assert.equal(t.game.hurry(), false, 'nothing to hurry while she waits');
  t.game.choose(0); t.game.hurry(); assert.deepEqual(t.acts.at(-1), ['a', '平安']); t.game.hurry(); assert.ok(t.game.view.ended);
});

test('yoga in the middle: to the mat, and then on from there with what it gives', () => {
  const t = table(); t.game.choose(2); assert.equal(t.lessons, 1); assert.equal(t.acts.length, 0);
  t.game.start(show, 'x-1'); t.game.step(); assert.deepEqual(t.acts.map(a => a[0]), ['a']); t.done();
  assert.equal(t.game.view.ask, '晚上了'); assert.equal(t.game.view.meters[0].value, 5); assert.ok(t.game.taught);
});

test('the Tour plays it to an ending by itself', () => {
  const t = table({ tour: true }); for (let i = 0; i < 24 && !t.ended; i++) t.done(); assert.equal(t.ended, 1); assert.equal(t.lessons, 0); assert.ok(t.game.view.ended);
});

test('the bottom bar: the question, the meters and the choices as buttons; what cannot be paid for is grey and says why', () => {
  const make = tag => ({ tag, textContent: '', dataset: {}, style: {}, children: [], on: {}, hidden: true, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, addEventListener(e, f) { this.on[e] = f; } });
  const box = make('div'), document = { getElementById: id => (id === 'show-choices' ? box : null), createElement: make, querySelector: () => null }, picked = [];
  const { choices } = createBars(document), asked = { ask: '窗戶？', note: '1 / 3', meters: [{ id: 'warm', name: '溫暖', value: 3, max: 10 }], options: [{ index: 0, text: '換新', side: '金幣 3', lacks: '金幣不夠' }, { index: 2, text: '瑜伽', side: '', lacks: '', lesson: true }] };
  choices.set(asked, i => picked.push(i)); const [, row, a, b] = box.children; assert.equal(box.hidden, false); assert.equal(a.disabled, true); assert.equal(a.children[0].textContent, '金幣不夠');
  b.on.click(); assert.deepEqual(picked, [2]); choices.set({ ...asked, ask: '再來？' }); assert.equal(box.children[1], row, 'the meters stay, so they are seen to move'); choices.set(null); assert.equal(box.hidden, true);
});

test('a longer story: told a sentence at a time, then what she says; what comes later; badges kept and listed at the ending', () => {
  const long = play({ id: 'y', venue: 'y', name: '長', meters: { warm: { name: '溫暖', start: 5, max: 9, low: { at: 2, text: '快凍僵了' } } }, opening: { act: 'a', tells: '很久以前。' },
    rounds: [{ ask: '一', choices: [{ text: '吃罐頭', act: 'a', gives: { warm: -3 }, sets: 'can', tells: '好吃。「真的！」她說。', say: '命運的味道', later: { after: 2, gives: { warm: -9 }, tells: '罐頭發威了！' } }, { text: '瑜伽', act: 'a', lesson: true, again: true }] },
      { ask: '二', choices: [{ text: '睡', act: 'a' }, { text: '瑜伽', act: 'a', lesson: true, again: true }] }, { ask: '三', choices: [{ text: '好', act: 'a' }, { text: '不好', act: 'a' }] }],
    badges: [{ icon: '🥫', name: '勇敢', hint: '吃罐頭', when: 'can' }, { name: '倒下', hint: '凍僵', ending: '凍僵' }], acts: { a: act, b: act }, endings: [{ title: '凍僵', text: '冷', act: 'a', now: true, when: { warm: { most: 0 } } }, { title: '平安', text: '好', act: 'a' }] });
  const t = table(); t.game.start(long, 'y-1'); t.game.step(); assert.equal(t.game.view.acting, true, 'the opening first'); t.done();
  t.game.choose(0); t.done(); assert.equal(t.game.view.warning, '快凍僵了'); assert.equal(t.game.view.options[1].lesson, true);
  t.game.choose(0); t.done(); t.done(); t.done(); const end = t.game.view; assert.deepEqual([end.ended, end.title], [true, '凍僵'], 'in the middle'); assert.deepEqual(end.badges, [{ name: '🥫勇敢', hint: '吃罐頭', won: true }, { name: '倒下', hint: '凍僵', won: true }]);
  t.game.again(); assert.equal(t.game.view.acting, true, 'no question is seen before the opening'); t.game.step(); t.done(); assert.equal(t.game.view.warning, '');
  assert.equal(JSON.parse(t.store['yoga2.badges.v1'])['y-1'].length, 2, 'kept for the next play');
});

// Found by a tracer: 「去第 14 關」 in a Tour, and that show went on answering its own questions.
test('issue 1850: a game begun by the Tour is the person\'s from the moment the Tour is stopped: it waits for their answer', () => {
  const t = table({ tour: true }); t.done(); assert.equal(t.game.view.acting, true, 'the Tour chose'); t.stopped = true;
  for (let i = 0; i < 6; i++) t.done(); assert.equal(t.game.view.acting, false); assert.equal(t.game.view.ended, false); assert.equal(t.ended, 0); assert.ok(t.game.choose(0));
});

// What a lesson's choice with a `back` line tells first (src/buildings/README.md) was cut in the same moment: the lesson begins, and a show's lines are over.
test('issue 1875: what a lesson\'s choice tells before the lesson is told to its end, and only then she goes to the mat; 快一點 goes at once; skipped, the next play begins anew', () => {
  const s = play({ id: 'z', venue: 'z', name: '回', rounds: [{ ask: '一', choices: [{ text: '瑜伽', act: 'a', lesson: true, tells: '膝蓋有點僵。', say: '先暖身。', back: { tells: '身體醒了。', say: '繼續走。' } }, { text: '走', act: 'a' }] }, { ask: '二', choices: [{ text: '好', act: 'a' }, { text: '不好', act: 'a' }] }], acts: { a: act }, endings: [{ title: '完', text: '好', act: 'a' }] });
  const t = table(), lines = () => t.lines.at(-1).map(l => l.text); t.game.start(s, 'z-1'); t.game.step();
  assert.ok(t.game.choose(0)); assert.equal(t.lessons, 0, 'not yet'); assert.deepEqual([t.acts.at(-1)[0], lines()], ['rest', ['膝蓋有點僵。', '先暖身。']]); assert.equal(t.game.view.acting, true); assert.equal(t.game.choose(1), false);
  t.game.step(); assert.equal(t.lessons, 0, 'she is still telling it'); t.done(); assert.equal(t.lessons, 1); t.game.step(); assert.equal(t.lessons, 1, 'once');
  t.game.start(s, 'z-1'); t.game.step(); assert.deepEqual([t.acts.at(-1)[0], lines()], ['a', ['身體醒了。', '繼續走。']]); t.done(); assert.equal(t.game.view.ask, '二');
  t.game.again(); t.game.step(); t.game.choose(0); t.game.hurry(); assert.equal(t.lessons, 2);
  t.game.again(); t.game.step(); t.game.choose(0); t.game.start(s, 'z-1') /* skipped while it was told, and played once more from the level's end */; t.game.step(); assert.equal(t.game.view.ask, '一'); assert.equal(t.lessons, 2);
});

test('issue 2099: a wish half typed stays in the box when a photo is added; sent, the box is empty', () => {
  const make = tag => ({ tag, className: '', textContent: '', value: '', dataset: {}, style: {}, children: [], on: {}, hidden: true, setAttribute() {}, append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, addEventListener(e, f) { this.on[e] = f; },
    querySelector() { return this.children.find(c => c?.className === 'choice-write')?.children[0] || null; } });
  const box = make('div'), document = { getElementById: id => (id === 'show-choices' ? box : null), createElement: make, querySelector: () => null }, wrote = [];
  const { choices } = createBars(document), asked = { ask: '蓋什麼？', meters: [], options: [{ index: 1, text: '加一張照片' }], write: '例如燈塔' }, form = () => box.children.find(c => c.className === 'choice-write');
  choices.set(asked, () => {}, t => wrote.push(t)); form().children[0].value = '海邊的紅色燈塔'; choices.set({ ...asked, options: [{ index: 1, text: '加一張照片', side: '已加一張' }] }, () => {}, t => wrote.push(t));
  assert.equal(form().children[0].value, '海邊的紅色燈塔'); form().on.submit({ preventDefault() {} }); assert.deepEqual(wrote, ['海邊的紅色燈塔']); assert.equal(form().children[0].value, '');
});

test('issue 2107: a room\'s list scrolled down goes back up when a press brings a new question, line or box, and stays where it is when only a picture comes', () => {
  const make = tag => ({ tag, className: '', textContent: '', dataset: {}, style: {}, children: [], hidden: true, scrollTop: 0, setAttribute() {}, append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, addEventListener() {}, querySelector: () => null });
  const box = make('div'), { choices } = createBars({ getElementById: id => (id === 'show-choices' ? box : null), createElement: make, querySelector: () => null }), list = side => [0, 1, 2, 3, 4].map(index => ({ index, text: `${index}`, side }));
  const at = asked => { box.scrollTop = 105; choices.set({ ask: '我的街區', meters: [], options: list(''), ...asked }); return box.scrollTop; };
  at({}); assert.equal(at({ options: list('蓋好了') }), 105); assert.equal(at({ warning: '綁定碼：482913' }), 0); assert.equal(at({ warning: '綁定碼：482913', write: '例如：482913' }), 0); assert.equal(at({ ask: '公開的房子' }), 0);
});

test('issue 2107: a line that changes by itself (a download\'s megabytes) leaves a list where a hand has moved it; after a press it goes up again', () => {
  const on = {}, make = tag => ({ tag, className: '', textContent: '', dataset: {}, style: {}, children: [], hidden: true, scrollTop: 0, setAttribute() {}, append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, addEventListener() {}, querySelector: () => null });
  const box = make('div'); box.addEventListener = (e, f) => { on[e] = f; }; const { choices } = createBars({ getElementById: id => (id === 'show-choices' ? box : null), createElement: make, querySelector: () => null });
  const set = more => choices.set({ ask: '我的造型', meters: [], options: [0, 1, 2, 3, 4].map(index => ({ index, text: `${index}` })), ...more });
  set({ warning: '排隊中，前面還有 3 位' }); on.touchmove(); box.scrollTop = 125; for (const n of [2, 1]) { set({ warning: `排隊中，前面還有 ${n} 位` }); assert.equal(box.scrollTop, 125); }
  on.click(); set({ warning: '請說或打 ID' }); assert.equal(box.scrollTop, 0); on.touchmove(); box.scrollTop = 80; set({ ask: '想讓誰當教練？' }); assert.equal(box.scrollTop, 0);
});

test('issue 2107: while a coach comes down only the line\'s words change: a button pressed then is still there when the finger or the mouse lets go', () => {
  const make = tag => ({ tag, className: '', textContent: '', dataset: {}, style: {}, children: [], hidden: true, scrollTop: 0, setAttribute() {}, append(...c) { this.children.push(...c); }, prepend(...c) { this.children.unshift(...c); }, replaceChildren(...c) { this.children = c; }, addEventListener() {}, querySelector(q) { return this.children.find(c => c?.className === q.slice(1)) || null; } });
  const box = make('div'), { choices } = createBars({ getElementById: id => (id === 'show-choices' ? box : null), createElement: make, querySelector: () => null });
  const set = (warning, text = '換衣服') => { choices.set({ ask: '想讓誰當教練？', meters: [], options: [{ index: 0, text }], warning }); return box.children.find(c => c.className === 'choice'); };
  const none = set(''), first = set('下載阿橘… 1.2 / 6.3 MB'); assert.notEqual(first, none); assert.equal(set('下載阿橘… 1.3 / 6.3 MB'), first); assert.equal(box.children.find(c => c.className === 'choice-warning').textContent, '下載阿橘… 1.3 / 6.3 MB');
  assert.notEqual(set('下載阿橘… 1.4 / 6.3 MB', '回上一頁'), first); set(''); assert.ok(!box.children.some(c => c.className === 'choice-warning'));
});

// 哲學課堂 in the Tour: 「蘇格拉底會再問：他拿刀去傷人怎麼辦？」, and nobody had told of a friend or a knife.
test('issue 2150: in the Tour each question is asked and stands, muted too, before the Tour answers it', () => {
  const t = table({ tour: true }); assert.deepEqual(t.said, ['窗戶？']); assert.equal(t.game.view.acting, false); assert.equal(t.game.view.options.length, 3, 'its choices are there to see');
  t.now = 5000; t.game.step(); assert.equal(t.game.view.acting, false, 'she is still asking'); t.now = 1000; t.talking = false; t.game.step(); assert.equal(t.game.view.acting, false, 'muted: time to read'); t.now = 2600; t.game.step(); assert.equal(t.game.view.acting, true);
  const long = play({ id: 'q', venue: 'q', name: '問', rounds: [{ ask: '長'.repeat(40), choices: [{ text: '好', act: 'a' }, { text: '不好', act: 'a' }] }], acts: { a: act }, endings: [{ title: '完', text: '好', act: 'a' }] });
  for (const [heard, until] of [[false, 10000], [true, 2500]]) { t.game.stop?.(); t.now = 0; t.acting = false; t.game.start(long, 'q-1', { tour: () => true }); t.talking = false; t.game.step(); t.talking = heard; t.game.step(); t.talking = false; t.now = until - 100; t.game.step(); assert.equal(t.game.view.acting, false, `${heard}`); t.now = until + 100; t.game.step(); assert.equal(t.game.view.acting, true); }
});

test('issue 2844: a told story is made English first and then cut into sentences: every caption of 哲學課堂 is English, and short enough for the bar of a phone', async t => {
  const { learn } = await import('../src/devices/language/index.js'), { books } = await import('../scripts/english-check.mjs'), { sentencesOf } = await import('../src/flow/level-game.js'), { default: philosophy } = await import('../src/shows/philosophy.js');
  assert.deepEqual(sentencesOf('他不信。「不懂。」他說！'), ['他不信。', '「不懂。」他說！'], 'in Chinese as before');
  learn(Object.assign({}, ...await books())); t.after(() => learn(null)); const { opening, rounds } = philosophy.play, told = [opening, ...rounds.flatMap(r => r.choices)].flatMap(c => [c, c.back, c.later]).filter(Boolean).flatMap(c => [c.tells, c.say]).filter(Boolean);
  assert.ok(told.length > 30); for (const line of told.flatMap(sentencesOf)) { assert.doesNotMatch(line, /[\u3000-\u303f\u3400-\u9fff]/, line); assert.ok(line.length <= 100, `${line.length}: ${line}`); }
});
