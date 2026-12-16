// 破屋翻修 (flow/renovation-game.js): the ad-style choices change resources, later options,
// the scene's flags and the ending; a poor choice costs but never blocks; replay can differ.
// The choices are drawn in the bottom bar by flow/level-panel.js (no floating card).
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialRenovation, chooseRenovation, renovationChoices, renovationView, renovationEnding, createRenovationGame, RENOVATION_STEPS } from '../src/flow/renovation-game.js';

const play = ids => ids.reduce((s, id) => chooseRenovation(s, id), initialRenovation());

test('at least three decision points, each with 2–3+ clickable choices', () => {
  assert.ok(RENOVATION_STEPS >= 3);
  let state = initialRenovation();
  while (!state.done) {
    const choices = renovationChoices(state);
    assert.ok(choices.length >= 2 && choices.length <= 4, `step ${state.step}: ${choices.length} choices`);
    assert.ok(choices.some(c => !c.disabled), 'always a way forward');
    state = chooseRenovation(state, choices.find(c => !c.disabled).id);
  }
  assert.equal(state.history.length, RENOVATION_STEPS);
});

test('no path soft-locks: every reachable state can finish', () => {
  const walk = state => {
    if (state.done) { assert.ok(renovationEnding(state)); return 1; }
    const open = renovationChoices(state).filter(c => !c.disabled);
    assert.ok(open.length >= 1, `soft-lock at step ${state.step} (${state.history})`);
    return open.reduce((n, c) => n + walk(chooseRenovation(state, c.id)), 0);
  };
  assert.ok(walk(initialRenovation()) >= 20, 'many different playthroughs');
});

test('choices spend and earn resources and set the scene flags', () => {
  const gathered = play(['gather']);
  assert.equal(gathered.wood, 6); assert.ok(gathered.flags.gathered);
  assert.equal(gathered.warmth, 0, 'ignoring the window leaves her cold');
  const fireplace = chooseRenovation(gathered, 'fireplace');
  assert.equal(fireplace.wood, 3); assert.ok(fireplace.flags.fireplace); assert.equal(fireplace.warmth, 4);
  const glass = play(['glass']);
  assert.equal(glass.coins, 3); assert.ok(glass.flags.windowFixed); assert.equal(glass.warmth, 3);
});

test('earlier choices change later options', () => {
  const withGlass = renovationChoices(play(['glass'])).map(c => c.id);
  const withCurtain = renovationChoices(play(['curtain'])).map(c => c.id);
  assert.ok(withGlass.includes('cat'), 'a repaired window lets the cat in');
  assert.ok(!withCurtain.includes('cat'));
  // A warm house can invite the neighbours; a cold one is offered saving instead.
  const warm = play(['glass', 'cat', 'skylight'].slice(0, 2).concat('bucket'));
  assert.equal(warm.warmth, 3);
  const warmer = play(['gather', 'fireplace', 'skylight']);
  assert.ok(renovationChoices(warmer).map(c => c.id).includes('neighbors'));
  const cold = play(['gather', 'burn-chair', 'bucket']);
  assert.ok(renovationChoices(cold).map(c => c.id).includes('save'));
  assert.ok(!renovationChoices(cold).map(c => c.id).includes('neighbors'));
});

test('unaffordable choices are shown disabled with why, and choosing one changes nothing', () => {
  const broke = play(['glass', 'stove']); // coins 6-3-4 would be -1: stove is not affordable after glass
  assert.equal(broke.step, 1, 'the unaffordable choice was refused');
  const stove = renovationChoices(broke).find(c => c.id === 'stove');
  assert.ok(stove.disabled); assert.equal(stove.why, '金幣不夠');
  assert.equal(chooseRenovation(broke, 'stove'), broke);
  assert.equal(chooseRenovation(broke, 'no-such-choice'), broke);
});

test('a poor choice has consequences but the game still finishes', () => {
  const poor = play(['gather', 'burn-chair', 'bucket', 'save']);
  assert.ok(poor.done); assert.ok(poor.flags.chairBurned); assert.ok(poor.flags.plant);
  const ending = renovationEnding(poor);
  assert.ok(ending.score < 85, `poor ending scores low (${ending.score})`);
});

test('different playthroughs reach different endings and scores (replay)', () => {
  const cosy = play(['curtain', 'stove', 'bucket', 'meal']);
  const dream = play(['gather', 'fireplace', 'skylight', 'neighbors']);
  const withCat = play(['glass', 'cat', 'bucket', 'meal']);
  const frugal = play(['gather', 'fireplace', 'patch-roof', 'neighbors']);
  for (const s of [cosy, dream, frugal, withCat]) assert.ok(s.done, s.history.join(','));
  const endings = [cosy, dream, frugal].map(renovationEnding);
  assert.ok(new Set(endings.map(e => e.title)).size >= 2, endings.map(e => e.title).join(' / '));
  assert.ok(new Set(endings.map(e => e.score)).size >= 2);
  assert.match(renovationEnding(withCat).text, /小貓/);
  assert.match(renovationEnding(dream).text, /壁爐、天窗、鄰居的笑聲/);
});

test('the owner resets for a replay and the view carries prompt, resources and choices', () => {
  const game = createRenovationGame();
  assert.match(game.view.prompt, /破窗/);
  assert.match(game.view.resources, /金幣 6 · 木材 2/);
  const { changed, view } = game.choose('curtain');
  assert.ok(changed); assert.equal(view.step, 1); assert.ok(view.flags.curtain);
  assert.equal(game.choose('curtain').changed, false, 'a spent choice is not offered again');
  game.reset();
  assert.equal(game.view.step, 0); assert.deepEqual(game.view.flags, {});
});

test('the panel draws the choices in the bottom bar, disabled while paused', async () => {
  const { createLevelPanel } = await import('../src/flow/level-panel.js');
  const els = new Map();
  const make = id => ({ id, textContent: '', hidden: false, style: {}, dataset: {}, listeners: {}, children: [],
    setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { this.listeners[t] = f; },
    replaceChildren(...c) { this.children = c; }, getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }) });
  const document = { documentElement: { dataset: {} }, getElementById: id => els.get(id) || els.set(id, make(id)).get(id), createElement: () => make('new') };
  const game = createRenovationGame(); const picked = []; let paused = false;
  const ui = createLevelPanel({
    document,
    look: () => ({ phase: 'show', here: { number: 8, name: '破屋翻修' }, inLevel: true, playMode: true, canPause: true, showPaused: paused, game: game.view }),
    act: { dispatch() {}, showPause() {}, choice: id => { picked.push(id); game.choose(id); ui.render(); } },
    slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} } },
  });
  ui.render();
  const buttons = () => document.getElementById('level-buttons').children;
  assert.equal(document.getElementById('level-panel').dataset.game, '1');
  assert.match(document.getElementById('level-status').textContent, /金幣 6/);
  assert.deepEqual(buttons().filter(b => b.dataset.levelAction === 'choice').map(b => b.dataset.choice), ['glass', 'curtain', 'gather']);
  buttons().find(b => b.dataset.choice === 'curtain').listeners.click();
  assert.deepEqual(picked, ['curtain']);
  assert.ok(buttons().some(b => b.dataset.choice === 'fireplace'), 'the next decision point is drawn');
  paused = true; ui.render();
  assert.ok(buttons().filter(b => b.dataset.levelAction === 'choice').every(b => b.disabled), 'paused: choices held');
});
