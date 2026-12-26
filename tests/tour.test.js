// The ⋯ menu's Tour (the person, 2026-12-15: 「把demo 改成tour, tour 從第一關開始」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupMenu } from '../src/flow/menu.js';

const page = () => {
  const els = {}, make = id => (els[id] ||= { id, textContent: '', attrs: {}, on: {}, open: false, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.on[t] = f; } });
  make('practice-settings'); make('tour-start');
  return { els, document: { addEventListener() {}, getElementById: make } };
};

test('Tour: the menu button starts it, says it is running, and stops it', async () => {
  const p = page(), calls = []; let finish;
  const flow = { tourRunning: false, tour() { calls.push('tour'); this.tourRunning = true; return new Promise(r => { finish = () => { this.tourRunning = false; r({ walked: 7, of: 7, stopped: null }); }; }); }, stopTour() { calls.push('stop'); this.tourRunning = false; finish(); return true; } };
  setupMenu({ document: p.document, pause: { hold() {}, release() {} }, levels: () => flow });
  const button = p.els['tour-start'];
  const running = button.on.click(); assert.equal(button.textContent, '停止 Tour'); assert.equal(button.attrs['aria-pressed'], 'true');
  await button.on.click(); await running;
  assert.deepEqual(calls, ['tour', 'stop']); assert.match(button.textContent, /^Tour：從第 1 關/);
});

test('Tour starts at 第 1 關 (the yoga hall) and the page says Tour, not Demo', async () => {
  const { createTour } = await import('../src/flow/tour.js'), went = [], at = { phase: 'map', level: null }; let outside = true;
  const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }, { id: 'a', number: 2 }], at: () => at, inTown: () => outside, toTown: () => { went.push('out'); outside = true; }, speaking: () => false, say() {}, onRuntime() {},
    go: n => { went.push(n); if (n === 1) outside = false; else Object.assign(at, { phase: 'result', level: 'a' }); }, dispatch: e => { went.push(e.type); at.phase = 'map'; } });
  assert.deepEqual(await tour.walk({ sleep: async () => {} }), { walked: 2, of: 2, stopped: null }); assert.deepEqual(went, [1, 'out', 2, 'map'], 'the hall is walked, first'); assert.equal(tour.on, false);
  assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /createTour\(\{ levels: \(\) => order\.filter\(\(l, i\) => l\.kind === 'hall' \|\| \(isLesson\(l\) && open\(i\)\)\)/);
  for (const file of ['src/index.html', 'src/flow/menu.js', 'src/flow/play-levels.js', 'src/flow/tour.js']) assert.doesNotMatch(readFileSync(file, 'utf8'), /\bDemo\b|demo-start|stopDemo|demoRunning/, file);
});

// Issue 1382 「Tour 的第一關瑜伽課只有第一段沒完整」: in the hall the Tour waits for its whole course, not a few seconds.
test('issue 1382: in the yoga hall the Tour stays for the whole course, then goes on; left meanwhile, it stops', async () => {
  const { createTour } = await import('../src/flow/tour.js');
  const make = ({ leave = false } = {}) => { const went = [], at = { phase: 'map', level: null }; let outside = true, ticks = 0;
    const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }, { id: 'a', number: 2 }], at: () => at, inTown: () => outside, toTown: () => { went.push('out'); outside = true; }, speaking: () => false, say() {}, onRuntime() {},
      taught: () => ++ticks > 40, go: n => { went.push(n); if (n === 1) outside = false; else Object.assign(at, { phase: 'result', level: 'a' }); }, dispatch: e => { went.push(e.type); at.phase = 'map'; } });
    return { tour, went, get ticks() { return ticks; }, sleep: async () => { if (leave && ticks === 5) outside = true; } }; };
  const whole = make(); assert.deepEqual(await whole.tour.walk({ sleep: whole.sleep }), { walked: 2, of: 2, stopped: null }); assert.ok(whole.ticks > 40, 'it waited for the course'); assert.deepEqual(whole.went, [1, 'out', 2, 'map']);
  const left = make({ leave: true }); assert.equal((await left.tour.walk({ sleep: left.sleep })).stopped, 'left'); assert.deepEqual(left.went, [1]);
  assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /taught: \(\) => course\.complete\(\)/);
});

// The person, 2026-12-20 「Tour 第一關結束就停下來！」: the course done, the app takes her out to dance by itself (做完一節自動進入娛樂模式並跳舞); the Tour goes on.
test('the hall\'s course done and the app out on the map by itself: the Tour goes on to 第 2 關', async () => {
  const { createTour } = await import('../src/flow/tour.js'), went = [], at = { phase: 'map', level: null }; let outside = true, ticks = 0;
  const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }, { id: 'a', number: 2 }], at: () => at, inTown: () => outside, toTown: () => { went.push('out'); outside = true; }, speaking: () => false, say() {}, onRuntime() {},
    taught: () => { if (++ticks > 10) { outside = true; return true; } return false; }, go: n => { went.push(n); if (n === 1) outside = false; else Object.assign(at, { phase: 'result', level: 'a' }); }, dispatch: e => { went.push(e.type); at.phase = 'map'; } });
  assert.deepEqual(await tour.walk({ sleep: async () => {} }), { walked: 2, of: 2, stopped: null }); assert.deepEqual(went, [1, 'out', 2, 'map']);
});

// Issue 1389 「Tour 是這樣闖關，還有純瑜伽，就是一直都是第一關，有每堂瑜伽課」.
test('issue 1389: 純瑜伽 teaches every course in the yoga hall, whole, one after the other, and stops when she is taken out to the town', async () => {
  const { createTour } = await import('../src/flow/tour.js'), courses = [{ id: 'b1', name: '基本課程一' }, { id: 'b2', name: '基本課程二' }, { id: 'w', name: '戰士課程' }];
  const make = ({ leaveAt = 0 } = {}) => { const taughtList = [], said = []; let ticks = 0, outside = false;
    const tour = createTour({ levels: () => [], at: () => ({}), go() {}, inTown: () => outside, toTown() {}, dispatch() {}, speaking: () => false, say: t => said.push(t), onRuntime() {},
      courses: () => courses, teach: c => { taughtList.push(c.id); ticks = 0; }, taught: () => ++ticks > 8 });
    return { tour, taughtList, said, sleep: async () => { if (leaveAt && taughtList.length === leaveAt && ticks === 3) outside = true; } }; };
  const all = make(); assert.deepEqual(await all.tour.yoga({ sleep: all.sleep }), { taught: 3, of: 3, stopped: null }); assert.deepEqual(all.taughtList, ['b1', 'b2', 'w']); assert.match(all.said.at(-1), /Full Class 結束，3 堂/); assert.equal(all.tour.on, false);
  const left = make({ leaveAt: 2 }); assert.deepEqual(await left.tour.yoga({ sleep: left.sleep }), { taught: 1, of: 3, stopped: 'left' });
  const p = page(); p.document.getElementById('yoga-start'); const calls = []; let finish;
  const flow = { tourRunning: false, tour() {}, yoga() { calls.push('yoga'); this.tourRunning = true; return new Promise(r => { finish = () => { this.tourRunning = false; r({ taught: 8, of: 8, stopped: null }); }; }); }, stopTour() { calls.push('stop'); this.tourRunning = false; finish(); return true; } };
  setupMenu({ document: p.document, pause: { hold() {}, release() {} }, levels: () => flow }); const b = p.els['yoga-start'];
  const running = b.on.click(); assert.equal(b.textContent, '停止 Full Class'); await b.on.click(); await running; assert.deepEqual(calls, ['yoga', 'stop']); assert.match(b.textContent, /^Full Class：/);
  assert.match(readFileSync('src/index.html', 'utf8'), /id="yoga-start"[^>]*>Full Class：/); assert.doesNotMatch(readFileSync('src/app.js', 'utf8'), /phase: 'after-course'/, 'no dance after any course (issues 1391, 1423)');
});

// Issue 1423 (「瑜珈練完不要再跳舞了」): no course ends in a dance, the hall's own neither; the menu has no switch for one.
test('issue 1423: a finished course starts no dance, and the menu has no switch for one', () => {
  const app = readFileSync('src/app.js', 'utf8'), html = readFileSync('src/index.html', 'utf8');
  assert.doesNotMatch(app, /style: 'homerun', seconds: 10/); assert.doesNotMatch(app, /我們來跳個舞/);
  assert.doesNotMatch(html, /play-after-course|做完一節自動進入娛樂模式並跳舞/);
});

// Found by the random person (seed 647887): Yoga pressed in the Cosplay 館 began the courses there, in the level. From a level
// she goes out to the map and into the yoga hall first, the same way as the Tour, and only then teaches.
test('Yoga pressed inside a level goes to the yoga hall first, then teaches there', async () => {
  const { createTour } = await import('../src/flow/tour.js'), log = [];
  let state = { phase: 'choose', level: 'cosplay' }, outside = false, ticks = 0;
  const tour = createTour({ levels: () => [{ id: 'hall', kind: 'hall', number: 1 }, { id: 'cosplay', number: 8 }], at: () => state,
    dispatch: e => { log.push(`dispatch ${e.type}`); if (e.type === 'map') { state = { phase: 'map' }; outside = true; } },
    go: n => { log.push(`go ${n}`); outside = false; }, inTown: () => outside, toTown() {}, speaking: () => false, say() {}, onRuntime() {},
    courses: () => [{ id: 'b1', name: '基本課程一' }], teach: c => { log.push(`teach ${c.id} ${state.phase} ${outside ? 'town' : 'hall'}`); ticks = 0; }, taught: () => ++ticks > 2 });
  assert.deepEqual(await tour.yoga({ sleep: async () => {} }), { taught: 1, of: 1, stopped: null });
  assert.deepEqual(log, ['dispatch map', 'go 1', 'teach b1 map hall']);
});

// iPhone --rounds on 0.19.126: the app's level-1 check ends with her in the hall; the Tour then read 'she is in' at once, and
// her walk out to the door as the person leaving: 「round 1: every level … walked 0, stopped left」.
test('Tour begun with her still in the hall: out first, then in through the door, the course whole', async () => {
  const { createTour } = await import('../src/flow/tour.js'), went = [], at = { phase: 'map', level: null }; let outside = false, walking = 0, ticks = 0, asked = false;
  const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }], at: () => at, inTown: () => outside,
    toTown: () => { went.push('out'); outside = true; }, speaking: () => false, say() {}, onRuntime() {}, taught: () => ++ticks > 5,
    go: n => { went.push(n); asked = true; },   // the real go answers first; a moment later she is out, walking to the door…
    dispatch: e => { went.push(e.type); at.phase = 'map'; } });
  const sleep = async () => { if (asked) { asked = false; outside = true; walking = 3; } else if (walking && --walking === 0) outside = false; };   // …and goes in a moment later
  assert.deepEqual(await tour.walk({ sleep }), { walked: 1, of: 1, stopped: null }); assert.deepEqual(went.slice(0, 2), ['out', 1]);
});

// 停止 Tour pressed while she rests after a level (1.5 s and the end of what she says): she walked on to the next one all the same.
test('issue 1850: Tour and Yoga stopped, or the level left, in the rest after one: nothing further is begun', async () => {
  const { createTour } = await import('../src/flow/tour.js');
  const make = during => { const went = [], at = { phase: 'map', level: null }; let outside = true, rest = false;
    const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }, { id: 'a', number: 2 }, { id: 'b', number: 3 }], at: () => at, inTown: () => outside, toTown: () => { went.push('out'); outside = true; }, speaking: () => false, say: t => went.push(t), onRuntime() {},
      courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => { went.push(c.id); outside = false; }, go: n => { went.push(n); if (n === 1) outside = false; else Object.assign(at, { phase: 'result', level: n === 2 ? 'a' : 'b' }); }, dispatch: e => { went.push(e.type); at.phase = 'map'; } });
    // The rest is the one sleep of pauseMs; what the person does in it.
    return { tour, went, sleep: async ms => { if (ms === 7 && !rest) { rest = during({ tour, at, went, out: () => { outside = true; } }) !== false; } } }; };
  const hall = make(({ tour }) => tour.stop()); assert.equal((await hall.tour.walk({ pauseMs: 7, sleep: hall.sleep })).stopped, 'stopped'); assert.deepEqual(hall.went, [1], 'stopped in the hall: not out');
  const level = make(({ tour, went }) => (went.includes(2) ? tour.stop() : false)); assert.equal((await level.tour.walk({ pauseMs: 7, sleep: level.sleep })).stopped, 'stopped'); assert.deepEqual(level.went, [1, 'out', 2]);
  const left = make(({ at, went }) => (went.includes(2) ? (at.phase = 'map') : false)); assert.equal((await left.tour.walk({ pauseMs: 7, sleep: left.sleep })).stopped, 'left'); assert.deepEqual(left.went, [1, 'out', 2]);
  const last = make(({ at, went }) => (went.includes(3) ? (at.phase = 'map') : false)); assert.equal((await last.tour.walk({ pauseMs: 7, sleep: last.sleep })).stopped, null, 'the last one left is the Tour done');
  const yoga = make(({ tour }) => tour.stop()); assert.equal((await yoga.tour.yoga({ pauseMs: 7, sleep: yoga.sleep })).stopped, 'stopped'); assert.equal(yoga.went.includes('c2'), false);
  const out = make(({ out }) => { out(); }); assert.equal((await out.tour.yoga({ pauseMs: 7, sleep: out.sleep })).stopped, 'left'); assert.equal(out.went.includes('c2'), false);
});

// 停止 in the rest after a course, then Yoga again: the button thought the old one was still on, and that press only stopped it once more.
test('issue 1879: stopped, Tour or Yoga is off at once: the next press begins it anew, and the old one, ending later, leaves the new one\'s button alone', async () => {
  const { createTour } = await import('../src/flow/tour.js'), rests = [], taught = []; let done = false;
  const tour = createTour({ levels: () => [], at: () => ({ phase: 'map' }), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, say() {}, onRuntime() {}, courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => taught.push(c.id), taught: () => done });
  const p = page(); p.document.getElementById('yoga-start'); setupMenu({ document: p.document, pause: { hold() {}, release() {} }, levels: () => ({ get tourRunning() { return tour.on; }, stopTour: () => tour.stop(), yoga: () => tour.yoga({ sayMs: 5, sleep: ms => (ms === 5 ? Promise.resolve() : new Promise(r => rests.push(r))) }) }) });
  const b = p.els['yoga-start'], tick = () => new Promise(r => setImmediate(r)); const old = b.on.click(); await tick(); done = true; assert.equal(b.textContent, '停止 Full Class');
  await b.on.click(); assert.equal(tour.on, false); assert.match(b.textContent, /^Full Class：/); done = false; const now = b.on.click(); await tick(); assert.equal(tour.on, true); assert.deepEqual(taught, ['c1', 'c1']);
  rests.shift()(); await old; assert.equal(tour.on, true, 'the old one woke'); assert.equal(b.textContent, '停止 Full Class'); assert.equal(taught.length, 2);
  await b.on.click(); for (const r of rests) r(); await now; assert.match(b.textContent, /^Full Class：/); assert.equal(tour.on, false);
});

// Found by a tracer: a kitten looked at in a lesson of the hall holds that lesson still. Yoga chosen from the ⋯ menu then began a course that stood still.
test('issue 1879: Tour or Yoga pressed in the menu while a kitten is looked at: the look ends, and the course runs', async () => {
  const { createPause } = await import('../src/flow/pause.js'), { registerPauseParts } = await import('../src/flow/pause-parts.js');
  for (const id of ['tour-start', 'yoga-start']) {
    const p = page(); p.document.getElementById('yoga-start'); const pause = createPause(), state = { playing: true }; let parts = null, looking = true;
    const dispatch = a => { state.playing = ['play', 'restart'].includes(a.type); parts?.course(a); }, letGo = () => { if (looking) { looking = false; pause.release('kitten'); } };
    parts = registerPauseParts(pause, { state, dispatch, levels: () => null, voice: () => null, soundOut: { pause() {}, resume() {} }, letGo });
    pause.hold('kitten'); assert.equal(state.playing, false);
    const begin = async () => { dispatch({ type: 'pause', by: 'level-course' }); dispatch({ type: 'restart', by: 'level-course' }); return { walked: 1, of: 1, stopped: null }; };
    setupMenu({ document: p.document, pause, letGo, levels: () => ({ tourRunning: false, tour: begin, yoga: begin }) });
    const menu = p.els['practice-settings']; menu.open = true; menu.on.toggle(); await p.els[id].on.click();
    assert.deepEqual([looking, pause.reasons, state.playing], [false, [], true], id);
  }
  assert.match(readFileSync('src/app.js', 'utf8'), /setupMenu\(\{ document, pause, letGo: \(\) => kittenLook\?\.giveBack\(\),/);
});

// 「再一次」 on the last level's page, in the rest before the Tour ends: she was taken out to the map in the middle of it.
test('issue 1850: the last level begun again before the Tour ends: it is left alone', async () => {
  const { createTour } = await import('../src/flow/tour.js'), went = [], at = { phase: 'map', level: null };
  const tour = createTour({ levels: () => [{ id: 'a', number: 2 }], at: () => at, inTown: () => true, toTown() {}, speaking: () => false, say() {}, onRuntime() {}, go: () => Object.assign(at, { phase: 'result', level: 'a' }), dispatch: e => went.push(e.type) });
  assert.equal((await tour.walk({ pauseMs: 7, sleep: async ms => { if (ms === 7) at.phase = 'to-mat'; } })).walked, 1); assert.deepEqual(went, []); assert.equal(tour.on, false);
});

test('issue 1850: the Tour\'s limits count only time that runs: not a pause, not a page asleep; a course has its own length on top, and a slow one its own time', async () => {
  const { createTour } = await import('../src/flow/tour.js'), real = performance.now; let now = 0; performance.now = () => now;
  // Yoga: one course of 10 min at 慢 4 倍 is 40 min on the clock.
  const run = async ({ pace = () => 1, lasts = 0, ends = Infinity, jump = 0 }) => {
    now = 0; const tour = createTour({ levels: () => [], at: () => ({ phase: 'map' }), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, say() {}, onRuntime() {}, courses: () => [{ id: 'c', name: '一' }], pace, lasts: () => lasts, taught: () => now >= ends });
    const got = await tour.yoga({ sleep: async ms => { now += ms; if (jump && now > 60000) { now += jump; jump = 0; } } }); return [got.stopped, now / 60000];
  };
  try {
    assert.equal((await run({ ends: 40 * 60000, lasts: 10 * 60000, pace: () => .25 }))[0], null, '慢 4 倍, to its end');
    assert.equal((await run({ ends: 200 * 60000, pace: () => (now > 60000 && now < 190 * 60000 ? 0 : 1) }))[0], null, 'paused for three hours');
    assert.equal((await run({ ends: 130 * 60000, jump: 125 * 60000 }))[0], null, 'the phone was away for two');
    const [why, at] = await run({}); assert.equal(why, 'timeout c'); assert.ok(at > 14.9 && at < 15.1, `still 15 min when nothing comes (${at})`);
  } finally { performance.now = real; }
});

// Found by a tracer: 「再練一次」 pressed in the rest after a course of the hall: the Tour took her out seconds later, Yoga began the next course over it.
test('issue 1850: a course of the hall begun again in the rest after it: the Tour and Yoga wait for its end, then go on; left meanwhile, they stop', async () => {
  const { createTour } = await import('../src/flow/tour.js');
  const make = ({ leave = false } = {}) => { const log = [], at = { phase: 'map', level: null }; let outside = true, left = 0, again = false;
    const tour = createTour({ levels: () => [{ id: 'hall', number: 1, kind: 'hall' }], at: () => at, inTown: () => outside, toTown: () => { log.push(left ? 'out in the middle' : 'out'); outside = true; }, speaking: () => false, say() {}, onRuntime() {}, dispatch() {},
      courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => { log.push(left ? `${c.id} over it` : c.id); outside = false; left = 5; }, go: () => { outside = false; left = 5; }, taught: () => left === 0 });
    return { tour, log, sleep: async ms => { if (ms === 7) { if (!again) { again = true; left = 9; } return; } if (left) left -= 1; if (leave && again && left === 4) outside = true; } }; };
  const walk = make(); assert.deepEqual(await walk.tour.walk({ pauseMs: 7, sleep: walk.sleep }), { walked: 1, of: 1, stopped: null }); assert.deepEqual(walk.log, ['out']);
  const yoga = make(); assert.deepEqual(await yoga.tour.yoga({ pauseMs: 7, sleep: yoga.sleep }), { taught: 2, of: 2, stopped: null }); assert.deepEqual(yoga.log, ['c1', 'c2']);
  const left = make({ leave: true }); assert.equal((await left.tour.yoga({ pauseMs: 7, sleep: left.sleep })).stopped, 'left'); assert.deepEqual(left.log, ['c1']);
});

test('issue 1944: Yoga pressed while a lesson runs in the hall: that lesson stands before she says which course is next', async () => {
  const { createTour } = await import('../src/flow/tour.js'), log = []; let taught = 0;
  const tour = createTour({ levels: () => [], at: () => ({ phase: 'map' }), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, say: () => log.push('say'), onRuntime() {}, still: () => log.push('still'),
    courses: () => [{ id: 'c1', name: '一' }], teach: () => { log.push('teach'); taught = 0; }, taught: () => ++taught > 3 });
  await tour.yoga({ sleep: async () => {} }); assert.deepEqual(log.slice(0, 3), ['still', 'say', 'teach']);
  assert.match(readFileSync('src/app.js', 'utf8'), /still: \(\) => dispatch\(\{ type: 'pause'/); assert.match(readFileSync('src/flow/play-levels.js', 'utf8'), /still: \(\) => course\.still\?\.\(\)/);
});

// Found by a tracer: 「暫停」 or a question in her rest between two courses: 「好，我等你」, and seconds later the next course began by itself.
test('issue 1949: 「暫停」 between two courses, in the announcement or on the page of a level done: she waits until 「繼續」; stopped, or out to the town meanwhile, it ends', async () => {
  const { createTour } = await import('../src/flow/tour.js');
  const make = (when, then) => { const log = [], at = { phase: 'map', level: null }; let ticks = 0, over = 0, outside = false, waited = 0, tour = null, asleep = 0;
    tour = createTour({ levels: () => [{ id: 'a', number: 2 }, { id: 'b', number: 3 }], at: () => at, go: n => { log.push(`go ${n}`); at.phase = 'result'; at.level = n === 2 ? 'a' : 'b'; }, inTown: () => outside, toTown() {}, dispatch() {}, speaking: () => false, onRuntime() {},
      say: t => log.push(t), courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => { log.push(c.id); over = 3; }, taught: () => over === 0 });
    const sleep = async ms => { if (over) over -= 1; if (ms === when && !waited) { assert.equal(tour.wait(), true); waited = 1; asleep = log.length; } else if (waited && ++ticks === 200) { assert.equal(log.length, asleep, 'nothing goes on by itself'); then({ tour, town: () => { outside = true; } }); } };
    return { get tour() { return tour; }, log, sleep }; };
  for (const [how, pauseMs, sayMs] of [['yoga', 7, 1], ['yoga', 1, 7], ['walk', 7, 1]]) {
    const on = make(7, ({ tour }) => assert.equal(tour.goOn(), true)); assert.equal((await on.tour[how]({ pauseMs, sayMs, sleep: on.sleep })).stopped, null, how); assert.equal(on.tour.goOn(), false); assert.equal(on.tour.wait(), false, 'over: nothing to wait for');
    const off = make(7, ({ tour }) => tour.stop()); assert.equal((await off.tour[how]({ pauseMs, sayMs, sleep: off.sleep })).stopped, 'stopped', how);
  }
  const out = make(7, ({ town }) => town()); assert.equal((await out.tour.yoga({ pauseMs: 7, sayMs: 1, sleep: out.sleep })).stopped, 'left');
});

test('issue 1394: Yoga says which course, to its end, before the course begins: its first words are heard', async () => {
  const { createTour } = await import('../src/flow/tour.js'), log = []; let left = 0, taught = 0;
  const tour = createTour({ levels: () => [], at: () => ({ phase: 'map' }), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => left > 0, say: t => { log.push(t); left = 6; }, onRuntime() {},
    courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => { log.push(`${c.id}${left ? ' while she speaks' : ''}`); taught = 0; }, taught: () => ++taught > 3 });
  await tour.yoga({ sleep: async () => { left = Math.max(0, left - 1); } }); assert.deepEqual(log.slice(0, 4), ['Full Class，第 1 堂：一。', 'c1', 'Full Class，第 2 堂：二。', 'c2']);
});
test('issue 2030: Yoga: 「開始」 said while the next course is announced is a yes to it, not the old course once more', async () => {
  const { createTour } = await import('../src/flow/tour.js'), log = []; let over = 0, tour = null, asked = null;
  tour = createTour({ levels: () => [], at: () => ({ phase: 'map' }), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, onRuntime() {}, say: t => log.push(t),
    courses: () => [{ id: 'c1', name: '一' }, { id: 'c2', name: '二' }], teach: c => { log.push(c.id); over = 3; }, taught: () => over === 0 });
  await tour.yoga({ pauseMs: 7, sayMs: 1, sleep: async ms => { if (over) { over -= 1; if (ms !== 7) assert.equal(tour.goOn(), false, 'in a course it is the course\'s'); } if (ms === 7) asked = tour.goOn(); } });
  assert.equal(asked, true); assert.deepEqual(log.filter(t => /^c/.test(t)), ['c1', 'c2']); assert.equal(tour.goOn(), false);
});
test('issue 2643: Full Class: a course done says which comes next, not that the day is done, and the bar says which of how many; one course by itself as ever', async () => {
  const { createTour } = await import('../src/flow/tour.js'), courses = [{ id: 'b1', name: '基本課程一' }, { id: 'b2', name: '基本課程二' }], told = [], seen = []; let ticks = 0;
  const tour = createTour({ levels: () => [], at: () => ({}), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, say() {}, onRuntime() {}, changed: () => seen.push(tour.now), courses: () => courses, teach: (c, done) => { told.push(done()); ticks = 0; }, taught: () => ++ticks > 8 });
  await tour.yoga({ sleep: async () => {} }); assert.deepEqual(told, ['第 1 堂完成，下一堂：基本課程二。', '2 堂都上完了，休息一下。']); assert.deepEqual(seen, ['第 1／2 堂', '第 2／2 堂', null]); assert.equal(tour.now, null);
  const { useCourse, courseFrame, COURSE } = await import('../src/coach/lesson/course.js'), end = () => courseFrame(1e6); assert.equal(end().complete, true); assert.match(end().done, /今天的練習完成了/);
  // Stopped in the second course: that one is a course by itself again, nothing comes after it.
  const late = []; let on = true; const cut = createTour({ levels: () => [], at: () => ({}), go() {}, inTown: () => false, toTown() {}, dispatch() {}, speaking: () => false, say() {}, onRuntime() {}, courses: () => [...courses, { id: 'b3', name: '基本課程三' }], teach: (c, done) => { late.push(done); if (late.length === 2) on = false; }, taught: () => on });
  await cut.yoga({ sleep: async () => { if (!on) { assert.match(late[1](), /^第 2 堂完成，下一堂/); cut.stop(); } } }); assert.equal(late.length, 2); assert.equal(late[1](), null);
  try { useCourse({ id: 'yoga:b1', name: 'x', lessons: [...COURSE.lessons], done: () => told[0] }); assert.equal(end().done, told[0]); } finally { useCourse(null); }
});
