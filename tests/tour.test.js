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
