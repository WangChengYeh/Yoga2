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
