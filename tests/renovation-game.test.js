// 破屋翻修 (flow/renovation-game.js): twelve melodrama rounds, positive/negative/mixed
// choices, temperature/stamina survival, traps with delayed consequences, real yoga
// (the lesson) restoring temperature, food restoring stamina, 13 endings, achievements.
// Drawn in the bottom bar by flow/level-panel.js (no floating card), big text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initialRenovation, chooseRenovation, applyRenovationYoga, renovationChoices,
  renovationView, renovationEnding, createRenovationGame, RENOVATION_STEPS,
  RENOVATION_ENDINGS, ACHIEVEMENTS, RENOVATION_ACTS, renovationActFor,
  renovationDeltas, renovationSubtitles, renovationWrapLine } from '../src/flow/renovation-game.js';
import { initialLevelState, reduceLevel } from '../src/flow/play-levels-state.js';

const play = ids => ids.reduce((s, id) => {
  const next = chooseRenovation(s, id);
  return next.pendingYoga ? applyRenovationYoga(next) : next;
}, initialRenovation());
const KINDS = ['positive', 'negative', 'mixed'];

test('at least ten rounds; every round offers positive, negative and mixed choices', () => {
  assert.ok(RENOVATION_STEPS >= 10);
  // Every round under its conditional variants (cat/grandma/warmth/yoga history).
  const variants = [{}, { flags: { windowFixed: true, cat: true, grandma: true }, warmth: 9, counts: { yoga: 2 } },
    { flags: { wallHole: true, sick: true }, warmth: -2, temp: 30, stamina: 20 }];
  for (let step = 0; step < RENOVATION_STEPS; step++) for (const v of variants) {
    const state = { ...initialRenovation(), step, ...v,
      flags: Object.freeze(v.flags || {}), counts: Object.freeze(v.counts || {}) };
    const choices = renovationChoices(state);
    for (const kind of KINDS)
      assert.ok(choices.some(c => c.kind === kind), `round ${step + 1} lacks ${kind}`);
    assert.ok(choices.some(c => !c.disabled), `round ${step + 1} soft-locks`);
  }
  // Sampled playthroughs (seeded) never soft-lock and always end.
  let seed = 42; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const endings = new Set();
  for (let run = 0; run < 300; run++) {
    let s = initialRenovation();
    while (!s.done) {
      const open = renovationChoices(s).filter(c => !c.disabled);
      assert.ok(open.length, `soft-lock round ${s.step + 1}`);
      s = chooseRenovation(s, open[Math.floor(rand() * open.length)].id);
      if (s.pendingYoga) s = applyRenovationYoga(s);
    }
    endings.add(renovationEnding(s).id);
  }
  assert.ok(endings.size >= 4, `sampled endings: ${[...endings]}`);
});

test('chopping the wall: lots of wood, colder house, wall hole flag', () => {
  const s = play(['chop-wall']);
  assert.ok(s.wood >= 9); assert.ok(s.flags.wallHole); assert.ok(s.warmth < 0);
  assert.ok(s.temp < initialRenovation().temp - 10);
  assert.equal(renovationView(s).mood.id, 'anger');
});

test('temperature and stamina at zero are death endings with replay', () => {
  const frozen = play(['chop-wall', 'burn-books', 'sell-blanket', 'eat-snow', 'tear-beams', 'chop-wall-2']);
  assert.ok(frozen.dead === 'cold' || frozen.temp <= 25, `freezing path is lethal (${frozen.temp})`);
  let s = frozen;
  while (!s.done && !s.dead) {
    const bad = renovationChoices(s).find(c => !c.disabled && c.kind === 'negative')
      || renovationChoices(s).find(c => !c.disabled);
    s = chooseRenovation(s, bad.id);
    if (s.pendingYoga) s = applyRenovationYoga(s);
  }
  assert.ok(s.done);
  const tired = { ...initialRenovation(), step: 12, done: true, stamina: 0, temp: 50 };
  assert.equal(renovationEnding(tired).id, 'death-tired');
  const cold = { ...initialRenovation(), step: 12, done: true, temp: 0, stamina: 50 };
  assert.equal(renovationEnding(cold).id, 'death-cold');
});

test('yoga is pending until the real lesson finishes, then temperature up, stamina down', () => {
  const before = play(['glass', 'fireplace']);
  const pending = chooseRenovation(before, 'yoga-1');
  assert.ok(pending.pendingYoga);
  assert.equal(pending.temp, before.temp, 'button alone changes no vitals');
  const after = applyRenovationYoga(pending);
  assert.ok(after.temp > before.temp + 15, `temp ${before.temp}→${after.temp}`);
  assert.ok(after.stamina < before.stamina, 'stamina spent');
  assert.equal(after.counts.yoga, 1);
  assert.equal(applyRenovationYoga(after), after, 'no double-counting');
  // The level flow: show → (game-yoga) → to-mat → lesson → back to show, not result.
  const order = [{ id: 'cabin-1', show: 'renovation' }];
  let st = { phase: 'show', level: 'cabin-1', returnToShow: false };
  st = reduceLevel(st, { type: 'game-yoga' }, { order });
  assert.equal(st.phase, 'to-mat'); assert.ok(st.returnToShow);
  st = reduceLevel(st, { type: 'at-mat' }, { order });
  st = reduceLevel(st, { type: 'lesson-done' }, { order });
  assert.equal(st.phase, 'show', 'back to the cabin game after the lesson');
  st = reduceLevel(st, { type: 'skip' }, { order });
  st = reduceLevel(st, { type: 'at-mat' }, { order });
  st = reduceLevel(st, { type: 'lesson-done' }, { order });
  assert.equal(st.phase, 'result', 'final lesson still ends at result');
  assert.equal(initialLevelState().phase, 'map');
});

test('food restores stamina; the mystery can is a delayed trap', () => {
  const hungry = play(['glass', 'fireplace', 'grandma']);
  const soup = chooseRenovation(hungry, 'soup');
  assert.ok(soup.stamina > hungry.stamina + 10);
  const can = chooseRenovation(hungry, 'mystery-can');
  assert.ok(can.stamina > hungry.stamina, 'looks great at first');
  const later = chooseRenovation(can, 'patch-roof');
  assert.ok(later.flags.sick, 'trap lands a round later');
  assert.match(later.message, /神秘罐頭/);
});

test('delayed betrayal and grandma payoff depend on earlier choices', () => {
  const trusting = play(['gather', 'burn-chair', 'slam-door', 'bread', 'bucket', 'burn-table', 'trust-brother']);
  assert.ok(trusting.flags.brotherTrusted);
  const betrayed = play(['gather', 'burn-chair', 'slam-door', 'bread', 'bucket', 'burn-table', 'trust-brother', 'neighbor-bread', 'sealed-box']);
  assert.ok(betrayed.flags.betrayed, 'fake brother strikes two rounds later');
  const warned = play(['glass', 'cat', 'grandma', 'soup', 'patch-roof', 'yoga-2']);
  const exposed = chooseRenovation(warned, 'expose-brother');
  assert.ok(exposed.flags.brotherExposed);
  assert.ok(exposed.achievements.includes('betrayal-seen'));
  assert.ok(exposed.achievements.includes('cat-ally'));
});

test('at least ten endings, ranked best to worst, all reachable by the judge', () => {
  assert.ok(RENOVATION_ENDINGS.length >= 10);
  const ranks = RENOVATION_ENDINGS.map(e => e.rank);
  assert.equal(new Set(ranks).size, ranks.length);
  const base = { ...initialRenovation(), step: 12, done: true, temp: 70, stamina: 60 };
  const cases = {
    'death-cold': { temp: 0 }, 'death-tired': { stamina: 0 },
    'house-burned': { flags: { houseBurned: true } },
    ruin: { counts: { chop: 3 }, warmth: 0 },
    sick: { flags: { sick: true }, stamina: 20 },
    sold: { flags: { soldDeed: true } },
    shabby: { warmth: 0, comfort: 0, coins: 0, wood: 0, temp: 40, stamina: 40 },
    ordinary: { warmth: 8, comfort: 8, coins: 6 },
    'cat-home': { flags: { cat: true }, comfort: 9, warmth: 4 },
    party: { flags: { party: true }, comfort: 12, warmth: 6 },
    studio: { flags: { studio: true }, counts: { yoga: 3 }, comfort: 10 },
    'hidden-heir': { flags: { treasure: true, grandmaTruth: true }, warmth: 10, comfort: 12, coins: 10 },
    dream: { flags: { cat: true, neighbors: true }, warmth: 12, comfort: 16, coins: 14, wood: 8, temp: 100, stamina: 90 },
  };
  for (const [id, patch] of Object.entries(cases)) {
    const s = { ...base, ...patch, flags: Object.freeze(patch.flags || {}), counts: Object.freeze(patch.counts || {}) };
    assert.equal(renovationEnding(s).id, id, id);
  }
});

test('achievements and easter eggs unlock and persist across games', () => {
  assert.ok(ACHIEVEMENTS.length >= 8);
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const game = createRenovationGame({ storage });
  for (const id of ['gather', 'burn-chair', 'slam-door', 'bread', 'bucket', 'burn-table']) game.choose(id);
  assert.ok(game.view.achievements.find(a => a.id === 'furniture-burner').unlocked);
  game.reset();
  assert.equal(game.view.step, 0);
  assert.ok(game.view.achievements.find(a => a.id === 'furniture-burner').unlocked, 'kept after reset');
  const again = createRenovationGame({ storage });
  assert.ok(again.view.achievements.find(a => a.id === 'furniture-burner').unlocked, 'kept in storage');
  const yoga = play(['glass', 'fireplace', 'yoga-1', 'soup', 'bucket', 'yoga-2', 'neighbors-help', 'neighbor-bread', 'yoga-3']);
  assert.ok(yoga.achievements.includes('yoga-3'));
});

test('mood, vitals and danger warning are in the view', () => {
  const view = renovationView(play(['chop-wall', 'burn-books', 'sell-blanket']));
  assert.match(view.vitals.text, /體溫/); assert.match(view.vitals.text, /體力/);
  assert.ok(view.mood.icon && view.mood.line);
  const danger = renovationView({ ...initialRenovation(), temp: 20 });
  assert.match(danger.danger, /體溫危險/);
  assert.ok(renovationChoices({ ...initialRenovation(), temp: 20 }).some(c => c.yoga),
    'emergency yoga offered when freezing');
});

test('the panel draws big choices, vitals, achievements and 再玩一次 in the bottom bar', async () => {
  const { createLevelPanel } = await import('../src/flow/level-panel.js');
  const els = new Map();
  // children is an HTMLCollection on a real phone: iterable and indexed, but
  // NO forEach/filter/map and read-only. The fake must match, or panel code
  // that works here throws there and the stat queue dies (2026-12-16, twice).
  const coll = items => { const c = { length: items.length, [Symbol.iterator]: () => items[Symbol.iterator]() };
    items.forEach((x, i) => { c[i] = x; }); return c; };
  const make = id => { const el = { id, textContent: '', hidden: false, style: {}, dataset: {}, listeners: {}, className: '',
    setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { this.listeners[t] = f; },
    appendChild(c) { this._kids.push(c); }, replaceChildren(...c) { this._kids = c; },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }), _kids: [] };
    Object.defineProperty(el, 'children', { get() { return coll(this._kids); } }); return el; };
  const document = { documentElement: { dataset: {} },
    getElementById: id => els.get(id) || els.set(id, make(id)).get(id), createElement: () => make('new') };
  const game = createRenovationGame(); const picked = []; let replayed = 0, mapped = 0;
  const ui = createLevelPanel({
    document,
    look: () => ({ phase: 'show', here: { number: 8, name: '破屋翻修' }, inLevel: true, playMode: true,
      canPause: true, showPaused: false, game: game.view }),
    act: { dispatch() {}, showPause() {}, replayGame: () => { replayed++; game.reset(); ui.render(); },
      map: () => { mapped++; }, choice: id => { picked.push(id); game.choose(id); ui.render(); } },
    slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} } },
  });
  ui.render();
  const textOf = el => (el.textContent || '') + [...(el.children || [])].map(textOf).join(' ');
  const buttons = () => [...document.getElementById('level-buttons').children];
  assert.equal(document.getElementById('level-panel').dataset.game, '1');
  assert.match(textOf(document.getElementById('level-panel')), /第 1\/12 輪/);
  assert.deepEqual(buttons().filter(b => b.dataset.levelAction === 'choice').map(b => b.dataset.kind),
    ['positive', 'mixed', 'mixed', 'negative']);
  const meta = [...document.getElementById('level-panel').children].find(c => c.className === 'level-game-meta');
  assert.match(textOf(meta), /體溫/); assert.match(textOf(meta), /Luna/);
  assert.ok(!/成就：/.test(textOf(meta)), 'achievements live on their own page, not the main panel');
  // Vitals are bars: a fill whose width is the value's share.
  const bars = []; const walk = el => { if (el.className === 'level-game-bar') bars.push(el); [...(el.children || [])].forEach(walk); };
  walk(meta);
  assert.deepEqual(bars.map(b => b.dataset.kind), ['temp', 'stamina', 'warmth', 'comfort']);
  const tempFill = bars[0].children[1].children[0];
  assert.equal(tempFill.style.width, `${game.view.vitals.temp}%`);
  // Finish badly, then the ending offers 再玩一次 and 回地圖; replay resets in place.
  while (!game.view.done) {
    const c = game.view.choices.find(x => !x.disabled && x.kind === 'negative')
      || game.view.choices.find(x => !x.disabled);
    game.choose(c.id); if (game.view.pendingYoga) game.yogaDone();
  }
  ui.render();
  const replay = buttons().find(b => b.dataset.levelAction === 'replay-game');
  assert.ok(replay && /再玩一次/.test(replay.textContent), 'replay button on the ending');
  assert.ok(buttons().some(b => b.dataset.levelAction === 'game-map'), 'back-to-map button');
  replay.listeners.click();
  assert.equal(replayed, 1); assert.equal(game.view.step, 0, 'reset for a new game');
  assert.ok(picked.length >= 0 && mapped === 0);
  // Readable text a little smaller than before, panel capped at the lower half of a
  // portrait phone and never clipped by the fixed fullscreen bar.
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /data-game="1"\] span\{[^}]*font-size:16px/);
  assert.match(css, /data-game="1"\] \.level-buttons button\{[^}]*font-size:15px[^}]*min-height:46px/);
  assert.match(css, /data-game="1"\]\{[^}]*max-height:48dvh/);
  assert.match(css, /practice-fullscreen \.level-panel\[data-game="1"\]\{height:auto/);
});

test('game panel folds by hand, folds itself after a choice, achievements are a page', async () => {
  const { createLevelPanel, GAME_ANIM_MS } = await import('../src/flow/level-panel.js');
  assert.ok(GAME_ANIM_MS >= 6000, 'fallback covers slow subtitles');
  const els = new Map();
  // children is an HTMLCollection on a real phone: iterable and indexed, but
  // NO forEach/filter/map and read-only. The fake must match, or panel code
  // that works here throws there and the stat queue dies (2026-12-16, twice).
  const coll = items => { const c = { length: items.length, [Symbol.iterator]: () => items[Symbol.iterator]() };
    items.forEach((x, i) => { c[i] = x; }); return c; };
  const make = id => { const el = { id, textContent: '', hidden: false, style: {}, dataset: {}, listeners: {}, className: '',
    setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { this.listeners[t] = f; },
    appendChild(c) { this._kids.push(c); }, replaceChildren(...c) { this._kids = c; },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }), _kids: [] };
    Object.defineProperty(el, 'children', { get() { return coll(this._kids); } }); return el; };
  const document = { documentElement: { dataset: {} },
    getElementById: id => els.get(id) || els.set(id, make(id)).get(id), createElement: () => make('new') };
  const game = createRenovationGame();
  let phase = 'show', paused = false;
  const pending = new Map(); let nextId = 1;
  const timers = { setTimeout: (f, ms) => { const id = nextId++; pending.set(id, { f, ms }); return id; },
    clearTimeout: id => pending.delete(id) };
  const ui = createLevelPanel({
    document, timers,
    look: () => ({ phase, here: { number: 8, name: '破屋翻修' }, inLevel: true, playMode: true,
      canPause: true, showPaused: paused, gates: [], chapterName: '第一章', game: phase === 'show' ? game.view : null }),
    act: { dispatch() {}, showPause() {}, replayGame() {}, map() {},
      choice: id => { game.choose(id); ui.render(); } },
    slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} } },
  });
  const panel = document.getElementById('level-panel');
  const find = (el, action) => { const all = []; const walk = e => { all.push(e); [...(e.children || [])].forEach(walk); };
    walk(el); return all.find(c => c.dataset?.levelAction === action); };
  ui.render();
  assert.equal(panel.dataset.collapsed, '');
  // Manual fold and unfold.
  find(panel, 'game-fold').listeners.click();
  assert.equal(panel.dataset.collapsed, '1'); assert.ok(ui.gameUi.collapsed);
  find(panel, 'game-fold').listeners.click();
  assert.equal(panel.dataset.collapsed, '');
  // Achievements page, then back.
  find(panel, 'game-achievements').listeners.click();
  assert.equal(ui.gameUi.page, 'achievements');
  assert.match(document.getElementById('level-status').textContent, /成就/);
  assert.ok(![...document.getElementById('level-buttons').children].some(b => b.dataset.levelAction === 'choice'));
  find(document.getElementById('level-buttons'), 'game-back').listeners.click();
  assert.equal(ui.gameUi.page, 'game');
  // Choosing folds the panel for the animation; choices cannot be picked meanwhile.
  const choice = [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.levelAction === 'choice' && !b.disabled);
  const stepBefore = game.view.step;
  choice.listeners.click();
  assert.equal(game.view.step, stepBefore + 1);
  assert.equal(panel.dataset.collapsed, '1'); assert.ok(ui.gameUi.animating);
  assert.ok(pending.size > 1, 'act timer plus subtitle/typewriter timers');
  assert.ok([...pending.values()].some(t => t.ms === game.view.act.durationMs),
    'panel stays folded for the act duration');
  const again = [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.levelAction === 'choice' && !b.disabled);
  again?.listeners.click();
  assert.equal(game.view.step, stepBefore + 1, 'no double-pick during the animation');
  // The act timer reopens on the next round (and cleans the subtitle timers up).
  const mainTimer = [...pending.entries()].find(([, t]) => t.ms === game.view.act.durationMs);
  pending.delete(mainTimer[0]); mainTimer[1].f();
  assert.equal(panel.dataset.collapsed, ''); assert.ok(!ui.gameUi.animating);
  // Stats update only after the act, one at a time; choices wait for the queue.
  assert.ok(ui.gameUi.statAnimating, 'stat queue runs after the act');
  assert.ok([...document.getElementById('level-buttons').children]
    .filter(b => b.dataset.levelAction === 'choice').every(b => b.disabled),
    'choices disabled while stats update');
  for (let guard = 0; pending.size && guard < 500; guard++)
    for (const [id, t] of [...pending]) { pending.delete(id); t.f(); }
  assert.ok(!ui.gameUi.statAnimating && pending.size === 0, 'stat queue drains');
  assert.ok([...document.getElementById('level-buttons').children]
    .some(b => b.dataset.levelAction === 'choice' && !b.disabled), 'choices enable after stats');
  // Leaving to the map cancels a pending fold; pausing cancels it too.
  [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.levelAction === 'choice' && !b.disabled).listeners.click();
  assert.ok(pending.size > 0);
  phase = 'map'; ui.render();
  assert.equal(pending.size, 0, 'map cancels the animation timer');
  phase = 'show'; ui.render();
  [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.levelAction === 'choice' && !b.disabled).listeners.click();
  assert.ok(pending.size > 0);
  paused = true; ui.render();
  assert.equal(pending.size, 0, 'pause cancels the animation timer');
});

test('every choice is a stage act with deltas and timed subtitles', () => {
  // Act selection: dedicated acts per choice, death/celebration endings, mood fallback.
  assert.equal(renovationActFor('chop-wall', 'anger'), 'axe-chop');
  assert.equal(renovationActFor('cat', 'joy'), 'hug-cat');
  assert.equal(renovationActFor('grandma-stew', 'surprise'), 'revelation');
  assert.equal(renovationActFor('burn-house', 'anger'), 'villain-laugh');
  assert.equal(renovationActFor('whatever', 'sad'), 'sad');
  assert.equal(renovationActFor('glass', 'joy', { id: 'death-cold', rank: 12 }), 'faint');
  assert.equal(renovationActFor('glass', 'joy', { id: 'dream', rank: 0 }), 'celebration');
  for (const act of Object.values(RENOVATION_ACTS))
    assert.ok(act.durationMs >= 2800 && act.durationMs <= 4000, `${act.id} duration`);
  // A played choice carries its act, numeric deltas and narrator+Luna subtitles.
  const s = play(['glass']);
  assert.equal(s.act.id, 'sunrise'); assert.equal(s.act.seq, 1);
  assert.ok(s.act.deltas.some(d => d.kind === 'coins' && d.delta === -3));
  assert.ok(s.act.deltas.some(d => d.kind === 'warmth' && d.delta > 0));
  const subs = renovationSubtitles(s.act);
  assert.equal(subs.at(-1).who, 'luna');
  assert.ok(subs.slice(0, -1).every(l => l.who === 'narrator'));
  assert.equal(subs[0].at, 0);
  // Slow typewriter + a real hold on every line; the act lasts until they finish.
  for (const l of subs) {
    assert.ok(l.typeMs >= 70 && l.typeMs <= 110, `typeMs ${l.typeMs}`);
    assert.ok(l.holdMs >= 1600, `holdMs ${l.holdMs}`);
    assert.equal(l.dur, l.text.replace(/\n/g, '').length * l.typeMs + l.holdMs);
  }
  assert.equal(subs[1].at, subs[0].dur, 'lines play back to back');
  assert.ok(s.act.durationMs >= subs.reduce((a, l) => a + l.dur, 0), 'panel waits for subtitles');
  // Long lines break semantically after mid-line punctuation, never mid-phrase.
  const wrapped = renovationWrapLine('新玻璃裝好了，屋裡亮了起來，繼母的嘲笑被擋在窗外。');
  assert.match(wrapped, /，\n/); assert.ok(wrapped.split('\n').every(x => x.length >= 5));
  assert.equal(renovationWrapLine('短句。'), '短句。');

  assert.deepEqual(renovationDeltas({ temp: 50, stamina: 50 }, { temp: 74, stamina: 36 })
    .map(d => [d.kind, d.delta]), [['temp', 24], ['stamina', -14]]);
  // Yoga returning from the real lesson is its own act with +temp/−stamina deltas.
  const yoga = play(['glass', 'fireplace', 'yoga-1']);
  assert.equal(yoga.act.id, 'yoga-glow');
  assert.ok(yoga.act.deltas.some(d => d.kind === 'temp' && d.delta > 0));
  assert.ok(yoga.act.deltas.some(d => d.kind === 'stamina' && d.delta < 0));
  // Achievements all explain how to trigger them.
  for (const a of ACHIEVEMENTS) assert.match(a.hint, /觸發：/, a.id);
});

test('act choreography keyframes blend preparation to freeze', async () => {
  const { renovationActFrame, RENOVATION_ACT_POSES } = await import('../src/shows/renovation.js');
  assert.ok(RENOVATION_ACT_POSES.length >= 24, 'rich act library');
  for (const id of Object.keys(RENOVATION_ACTS))
    assert.ok(RENOVATION_ACT_POSES.includes(id), `show choreographs ${id}`);
  const start = renovationActFrame('axe-chop', 0), mid = renovationActFrame('axe-chop', .28),
    end = renovationActFrame('axe-chop', 1);
  assert.equal(start.a, 'chopHigh'); assert.equal(mid.b, 'chopDown'); assert.equal(end.b, 'anger');
  assert.equal(renovationActFrame('faint', 1).b, 'faintFall');
  assert.ok(renovationActFrame('spider-panic', .3).lift > .05, 'panic jump leaves the floor');
});

test('panel performs slow subtitles, bar animation, two-stage skip, achievement hints', async () => {
  const { createLevelPanel, BAR_ANIM_MS, CHIP_ANIM_MS, STAT_GAP_MS } = await import('../src/flow/level-panel.js');
  assert.ok(BAR_ANIM_MS >= 2200 && BAR_ANIM_MS <= 2800, 'bars grow/shrink slowly');
  assert.ok(CHIP_ANIM_MS >= 1600 && CHIP_ANIM_MS <= 2000, 'chips count slowly');
  assert.ok(STAT_GAP_MS >= 250 && STAT_GAP_MS <= 400, 'gap between stats');
  const els = new Map();
  // children is an HTMLCollection on a real phone: iterable and indexed, but
  // NO forEach/filter/map and read-only. The fake must match, or panel code
  // that works here throws there and the stat queue dies (2026-12-16, twice).
  const coll = items => { const c = { length: items.length, [Symbol.iterator]: () => items[Symbol.iterator]() };
    items.forEach((x, i) => { c[i] = x; }); return c; };
  const make = id => { const el = { id, textContent: '', hidden: false, style: {}, dataset: {}, listeners: {}, className: '',
    setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { this.listeners[t] = f; },
    appendChild(c) { this._kids.push(c); }, replaceChildren(...c) { this._kids = c; },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }), _kids: [] };
    Object.defineProperty(el, 'children', { get() { return coll(this._kids); } }); return el; };
  const document = { documentElement: { dataset: {} },
    getElementById: id => els.get(id) || els.set(id, make(id)).get(id), createElement: () => make('new') };
  const game = createRenovationGame();
  const pending = new Map(); let nextId = 1;
  const timers = { setTimeout: (f, ms) => { const id = nextId++; pending.set(id, { f, ms }); return id; },
    clearTimeout: id => pending.delete(id) };
  const ui = createLevelPanel({
    document, timers,
    look: () => ({ phase: 'show', here: { number: 8, name: '破屋翻修' }, inLevel: true, playMode: true,
      canPause: true, showPaused: false, quality: 'normal', game: game.view }),
    act: { dispatch() {}, showPause() {}, replayGame() {}, map() {},
      choice: id => { game.choose(id); ui.render(); } },
    slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} } },
  });
  const panel = document.getElementById('level-panel');
  const all = []; const walk = e => { all.push(e); [...(e.children || [])].forEach(walk); };
  const findAll = cls => { all.length = 0; walk(panel); return all.filter(c => c.className === cls); };
  const fire = ms => { for (const [id, t] of [...pending]) if (t.ms === ms) { pending.delete(id); t.f(); } };
  ui.render();
  const warmthBefore = game.view.warmth, coinsBefore = game.view.coins;
  [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.choice === 'glass').listeners.click();
  assert.ok(ui.gameUi.animating && panel.dataset.collapsed === '1');
  const stage = findAll('level-game-stage')[0];
  assert.ok(stage && !stage.hidden, 'stage overlay shown during the act');
  assert.equal(findAll('level-game-float').length, 0, 'no floating numeric popups');
  assert.ok(findAll('level-game-particle').length >= 10, 'mood particles');
  // During the act every stat holds its old value (coins included): nothing moves
  // until the performance and subtitles are over.
  const chip = findAll('level-game-chip')[0];
  assert.equal(chip.dataset.anim, '', 'coin chip waits for the act to end');
  assert.equal(Number(findAll('level-game-chip-num')[0].textContent), coinsBefore, 'coins hold old value');
  const warmthHeld = findAll('level-game-bar').find(b => b.dataset.kind === 'warmth');
  assert.equal(warmthHeld.children[1].children[0].style.width,
    `${Math.round(warmthBefore / 12 * 100)}%`, 'warmth bar holds old width during the act');
  // Subtitles type slowly: first character only, next tick is 70–110 ms away.
  const sub = findAll('level-game-subtitle')[0];
  assert.equal(sub.dataset.who, 'narrator');
  assert.equal(sub.textContent.length, 1, 'one character at a time');
  assert.ok([...pending.values()].some(t => t.ms >= 70 && t.ms <= 110), 'slow typewriter tick');
  // First skip press only speeds up: line completes, panel stays folded, label flips.
  all.length = 0; walk(panel);
  const skip = all.find(c => c.dataset?.levelAction === 'game-skip-act');
  assert.ok(skip && /加速/.test(skip.textContent), 'first press is 加速');
  skip.listeners.click();
  assert.ok(ui.gameUi.animating && ui.gameUi.sped, 'sped up, not skipped');
  assert.match(skip.textContent, /跳過/);
  assert.ok(sub.textContent.length > 10, 'current line completed at once');
  // Second press skips the whole performance: stats jump straight to their finals,
  // every timer/node cleaned.
  skip.listeners.click();
  assert.ok(!ui.gameUi.animating && !ui.gameUi.statAnimating);
  assert.equal(panel.dataset.collapsed, '');
  assert.equal(pending.size, 0, 'skip cleans act and stat timers');
  assert.ok(findAll('level-game-stage')[0].hidden, 'stage hidden after skip');
  const warmthBar = findAll('level-game-bar').find(b => b.dataset.kind === 'warmth');
  assert.equal(warmthBar.dataset.anim, '');
  assert.equal(warmthBar.children[1].children[0].style.width,
    `${Math.round(game.view.warmth / 12 * 100)}%`, 'warmth at final width after skip');
  assert.equal(Number(findAll('level-game-chip-num')[0].textContent), game.view.coins,
    'coins at final value after skip');
  // Achievements page shows trigger conditions, locked or not.
  all.length = 0; walk(panel);
  all.find(c => c.dataset?.levelAction === 'game-achievements').listeners.click();
  const hints = findAll('level-game-achievement-hint');
  assert.equal(hints.length, ACHIEVEMENTS.length);
  assert.ok(hints.every(h => /觸發：/.test(h.textContent)));
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /level-game-subtitle\[data-who="luna"\]/);
  assert.ok(!/level-game-float/.test(css), 'floating popups removed from CSS');
  assert.match(css, /level-game-particle-rise/);
  assert.match(css, /level-game-fill\{[^}]*transition:width 2\.4s/);
  assert.match(css, /level-game-bar\[data-active="1"\]/, 'active stat highlighted');
  assert.match(css, /level-game-subtitle\{[^}]*line-break:strict[^}]*text-wrap:balance/);
  assert.match(css, /data-game="1"\] \.level-buttons button\{[^}]*line-break:strict/);
});

test('stats update one at a time after the act, coins and wood in the same queue', async () => {
  const { createLevelPanel, BAR_ANIM_MS } = await import('../src/flow/level-panel.js');
  const els = new Map();
  // children is an HTMLCollection on a real phone: iterable and indexed, but
  // NO forEach/filter/map and read-only. The fake must match, or panel code
  // that works here throws there and the stat queue dies (2026-12-16, twice).
  const coll = items => { const c = { length: items.length, [Symbol.iterator]: () => items[Symbol.iterator]() };
    items.forEach((x, i) => { c[i] = x; }); return c; };
  const make = id => { const el = { id, textContent: '', hidden: false, style: {}, dataset: {}, listeners: {}, className: '',
    setAttribute() {}, getAttribute: () => null, addEventListener(t, f) { this.listeners[t] = f; },
    appendChild(c) { this._kids.push(c); }, replaceChildren(...c) { this._kids = c; },
    getClientRects: () => [], getBoundingClientRect: () => ({ top: 0, bottom: 0 }), _kids: [] };
    Object.defineProperty(el, 'children', { get() { return coll(this._kids); } }); return el; };
  const document = { documentElement: { dataset: {} },
    getElementById: id => els.get(id) || els.set(id, make(id)).get(id), createElement: () => make('new') };
  const game = createRenovationGame();
  const pending = new Map(); let nextId = 1;
  const timers = { setTimeout: (f, ms) => { const id = nextId++; pending.set(id, { f, ms }); return id; },
    clearTimeout: id => pending.delete(id) };
  const ui = createLevelPanel({
    document, timers,
    look: () => ({ phase: 'show', here: { number: 8, name: '破屋翻修' }, inLevel: true, playMode: true,
      canPause: true, showPaused: false, quality: 'normal', game: game.view }),
    act: { dispatch() {}, showPause() {}, replayGame() {}, map() {},
      choice: id => { game.choose(id); ui.render(); } },
    slots: { barTitle: { set() {} }, caption: { set() {}, hide() {} } },
  });
  const panel = document.getElementById('level-panel');
  const all = []; const walk = e => { all.push(e); [...(e.children || [])].forEach(walk); };
  const findAll = cls => { all.length = 0; walk(panel); return all.filter(c => c.className === cls); };
  const values = () => ({ temp: game.view.vitals.temp, stamina: game.view.vitals.stamina,
    warmth: game.view.warmth, comfort: game.view.comfort, coins: game.view.coins, wood: game.view.wood });
  ui.render();
  const before = values();
  [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.choice === 'glass').listeners.click();
  const after = values();
  const order = ['temp', 'stamina', 'warmth', 'comfort', 'coins', 'wood']
    .filter(k => before[k] !== after[k]);
  assert.ok(order.includes('coins') && order.length >= 3, `queue covers ${order}`);
  assert.ok(ui.gameUi.animating && !ui.gameUi.statAnimating, 'stats wait during the act');
  // Act timer ends the performance: panel unfolds, queue starts with the first stat.
  panel.scrollTop = 999;   // left scrolled at the choices, as on the phone
  const main = [...pending.entries()].find(([, t]) => t.ms === game.view.act.durationMs);
  pending.delete(main[0]); main[1].f();
  assert.equal(panel.dataset.collapsed, '');
  assert.ok(ui.gameUi.statAnimating);
  // Regression (「等很久沒看到變化」): the first stat is active at once, the panel is
  // scrolled back to the stats, a delta badge and the status line name the change,
  // and the bar width starts moving within 300 ms with the number counting visibly.
  assert.equal(panel.dataset.stat, '1', 'stats pinned above the prompt while updating');
  assert.equal(panel.scrollTop, 0, 'panel scrolled to the stats');
  const firstBadge = findAll('level-game-delta')[0];
  assert.ok(firstBadge && /^[+-]?\d+$/.test(firstBadge.textContent), 'delta badge shown at once');
  assert.match(document.getElementById('level-status').textContent, /更新中/,
    'status names the moving stat');
  const widthTimer = [...pending.entries()].find(([, t]) => t.ms === 16);
  assert.ok(widthTimer, 'bar starts moving within 300 ms');
  const activeBar = findAll('level-game-bar').find(b => b.dataset.active === '1');
  if (activeBar) {
    const fill = activeBar.children[1].children[0];
    pending.delete(widthTimer[0]); widthTimer[1].f();
    assert.match(fill.style.width, /%$/, 'fill width set toward the new value');
    assert.match(activeBar.children[2].textContent, /\d+\.\d/,
      'number counts with a decimal so small changes visibly move');
  }
  assert.equal(ui.gameUi.statActive, order[0], 'first changed stat updates first');
  assert.deepEqual([ui.gameUi.statActive, ...ui.gameUi.statQueue], order, 'queue order');
  const actives = () => [...findAll('level-game-bar'), ...findAll('level-game-chip')]
    .filter(n => n.dataset.active === '1');
  assert.equal(actives().length, 1, 'exactly one stat highlighted at a time');
  assert.equal(actives()[0].dataset.kind, order[0]);
  assert.ok([...document.getElementById('level-buttons').children]
    .filter(b => b.dataset.levelAction === 'choice').every(b => b.disabled),
    'choices disabled until the queue finishes');
  // Drain timer by timer, recording which stat is active: strict sequence.
  const seen = [ui.gameUi.statActive];
  for (let guard = 0; pending.size && guard < 2000; guard++) {
    const [id, t] = [...pending.entries()][0]; pending.delete(id); t.f();
    if (ui.gameUi.statActive && ui.gameUi.statActive !== seen.at(-1)) seen.push(ui.gameUi.statActive);
    assert.ok(actives().length <= 1, 'never two stats at once');
  }
  assert.deepEqual(seen, order, 'stats updated one by one in order');
  assert.ok(!ui.gameUi.statAnimating && pending.size === 0);
  assert.ok([...document.getElementById('level-buttons').children]
    .some(b => b.dataset.levelAction === 'choice' && !b.disabled), 'choices enable at the end');
  assert.equal(Number(findAll('level-game-chip-num')[0].textContent), after.coins, 'coins landed');
  // Speeding the subtitles also speeds the stat queue (fast durations).
  [...document.getElementById('level-buttons').children]
    .find(b => b.dataset.levelAction === 'choice' && !b.disabled).listeners.click();
  assert.ok(ui.gameUi.animating);
  all.length = 0; walk(panel);
  all.find(c => c.dataset?.levelAction === 'game-skip-act').listeners.click();
  assert.ok(ui.gameUi.sped);
  for (let guard = 0; !ui.gameUi.statAnimating && pending.size && guard < 2000; guard++) {
    const [id, t] = [...pending.entries()][0]; pending.delete(id); t.f();
  }
  assert.ok(ui.gameUi.statAnimating, 'sped subtitles trigger the queue early');
  assert.ok([...pending.values()].some(t => t.ms > 100 && t.ms < BAR_ANIM_MS),
    'stat animation accelerated after speeding');
  // 跳過數值 lands everything at once.
  all.length = 0; walk(panel);
  const skipStats = all.find(c => c.dataset?.levelAction === 'game-skip-act');
  assert.match(skipStats.textContent, /跳過數值/);
  skipStats.listeners.click();
  assert.ok(!ui.gameUi.statAnimating && pending.size === 0, 'skip stats cleans timers');
});
