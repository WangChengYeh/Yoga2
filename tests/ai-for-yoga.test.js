import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createYogaAI, HOLD_LEFT, LOOK, MOST_WAIT } from '../src/flow/ai-for-yoga.js';
import { ALL_LESSONS } from '../src/coach/lesson/course.js';
import { createNativeWorker } from '../src/devices/ai/native.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// issue 1189 「只有瑜伽的時候才需要Gemma，其它時候都剩記憶體」
test('issue 1189: the AI is wanted in the hall and in a level\'s lesson, nowhere else', () => {
  const seen = [], yoga = createYogaAI({ onChange: on => seen.push(on) });
  assert.equal(yoga.wanted, true);
  yoga.town(true); assert.equal(yoga.wanted, false);         // the town
  yoga.lesson(true); assert.equal(yoga.wanted, true);        // a town level teaching its lesson
  yoga.lesson(false); assert.equal(yoga.wanted, false);      // its show, or back in the town
  yoga.town(false); assert.equal(yoga.wanted, true);         // back in the hall
  yoga.town(false); yoga.lesson(false);                      // no change, no call
  assert.deepEqual(seen, [false, true, false, true]);
});

test('issue 1189: shutting the AI off tells the app to let go of the model, in both apps', () => {
  const calls = [];
  const worker = createNativeWorker({ probe: async () => ({}), load: async () => ({}), generate: async () => ({}), cancel: () => {}, unload: () => calls.push('unload') }, { manifest: async () => ({ native: [] }) });
  worker.terminate(); assert.deepEqual(calls, ['unload']);
  createNativeWorker({ probe: async () => ({}) }, { manifest: async () => ({}) }).terminate(); // an older app without unload
  assert.match(read('android/app/src/main/assets/llm-shim.js'), /unload: \(\) => native\.post\(JSON\.stringify\(\{ cmd: 'unload', id: 0 \}\)\)/);
  assert.match(read('android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt'), /"unload" -> \{[^\n]*worker\.execute \{ closeEngine\(\) \}/);
  const swift = read('mac/Yoga2/NativeLLM.swift');
  assert.match(swift, /"contextWindow": contextWindow, "bytes": bytes\]/);
  assert.match(read('android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt'), /\.put\("bytes", file\.length\(\)\)/);
  assert.match(swift, /case "unload":[^\n]*enqueue \{ self\.unload\(\) \}/);
  assert.match(swift, /private func unload\(\) \{[^}]*active = nil[\s\S]*?engine = nil; running = nil/);
});

test('issue 1189: every load of the AI asks the one rule, and the app gives it the town and the lessons', () => {
  const panel = read('src/coach/talk/voice-panel.js'), app = read('src/app.js');
  assert.equal((panel.match(/ai\.enable\(/g) || []).length, 1, 'only enableAI calls ai.enable');
  assert.match(panel, /function enableAI\(options\)\{if\(!aiWanted\(\)\)\{heldAI=/);
  assert.match(app, /aiWanted:\(\)=>yogaAI\.wanted/);
  assert.match(app, /onChange: on => \{ yogaAI\.town\(on\);/);
  assert.match(app, /use: c => \{ yogaAI\.lesson\(Boolean\(levels\?\.inLevel\(\)\)\);/);
  assert.match(app, /leave: \(\) => \{ yogaAI\.lesson\(false\);/);
  assert.doesNotMatch(app, /aiAroundTown|IOS_WEB/);
});

test('issue 2199: a level\'s lesson begins without the AI\'s load; it comes in her first hold, or at the latest after MOST_WAIT', () => {
  const run = (stillAt, { until = 60000, leaveAt = Infinity, hallAt = Infinity } = {}) => {
    let now = 0, timer = null; const seen = [];
    const yoga = createYogaAI({ onChange: on => seen.push([on, now]), still: () => now >= stillAt, later: (fn, ms) => { timer = { fn, at: now + ms }; return timer; }, clear: t => { if (t === timer) timer = null; } });
    yoga.town(true); seen.length = 0; yoga.lesson(true); assert.equal(yoga.wanted, true);
    while (timer && timer.at <= until) { now = timer.at; const { fn } = timer; timer = null; fn(); if (now >= leaveAt) { leaveAt = Infinity; yoga.lesson(false); } if (now >= hallAt) { hallAt = Infinity; yoga.town(false); } }
    return seen;
  };
  assert.deepEqual(run(7000), [[true, 7000]], 'not at the glide\'s 0 to 2 s'); assert.deepEqual(run(Infinity), [[true, MOST_WAIT]]);
  assert.deepEqual(run(7000, { leaveAt: 3000 }), [[false, 3000]], 'left before: never loaded'); assert.deepEqual(run(Infinity, { hallAt: 3000 }), [[true, 3000]], 'in the hall: at once');
  assert.ok(LOOK <= 500);
  // Every lesson has a hold long enough, early enough.
  for (const [id, l] of Object.entries(ALL_LESSONS)) assert.ok(l.holds.some(([a, b]) => b - a >= HOLD_LEFT && a * 1000 < MOST_WAIT && a >= 3), id);
  const app = read('src/app.js'); assert.match(app, /still:\(\)=>state\.time>0&&\(!state\.playing\|\|holdLeft\(courseFrame\(state\.time\)\)>=HOLD_LEFT\)/);
});
