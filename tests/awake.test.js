// The quality check, 2026-12-21: 「練習中 iPhone 自動鎖定」. devices/display/awake.js holds the screen awake while something plays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAwake } from '../src/devices/display/awake.js';
import { screenAwake } from '../src/flow/stage-rules.js';

test('in the iPhone app the app is told once each way, never the browser', () => {
  const told = [], asked = [];
  const awake = createAwake({ window: { webkit: { messageHandlers: { yoga2Awake: { postMessage: (v) => told.push(v) } } }, navigator: { wakeLock: { request: async () => { asked.push(1); return {}; } } } }, document: { addEventListener() {} } });
  awake.set(true); awake.set(true); awake.set(1); awake.set(false); awake.set(0);
  assert.deepEqual(told, [false, true, false], 'off once at the start (#1663), then once each way'); assert.deepEqual(asked, []);
});

test('in a browser: a screen wake lock while it plays, asked again when the page is back, let go when it stops', async () => {
  const events = {}, doc = { visibilityState: 'visible', hidden: false, addEventListener: (n, f) => { events[n] = f; }, removeEventListener() {} };
  const made = [], lockOf = () => { const l = { released: false, on: {}, addEventListener(n, f) { this.on[n] = f; }, release: async function () { this.released = true; this.on.release?.(); } }; made.push(l); return l; };
  const awake = createAwake({ window: { navigator: { wakeLock: { request: async (kind) => { assert.equal(kind, 'screen'); return lockOf(); } } }, addEventListener() {} }, document: doc });
  awake.set(true); await new Promise((r) => setTimeout(r)); assert.equal(made.length, 1);
  made[0].released = true; made[0].on.release();                    // the page was hidden: the browser took it back
  doc.visibilityState = 'hidden'; doc.hidden = true; events.visibilitychange(); await new Promise((r) => setTimeout(r)); assert.equal(made.length, 1, 'not asked while hidden');
  doc.visibilityState = 'visible'; doc.hidden = false; events.visibilitychange(); await new Promise((r) => setTimeout(r)); assert.equal(made.length, 2, 'asked again when back');
  awake.set(false); await new Promise((r) => setTimeout(r)); assert.equal(made[1].released, true);
  doc.visibilityState = 'visible'; doc.hidden = false; events.visibilitychange(); await new Promise((r) => setTimeout(r)); assert.equal(made.length, 2, 'not asked when nothing plays');
});

test('a browser that refuses, or has no wake lock: the lesson goes on', async () => {
  const seen = [], awake = createAwake({ window: { navigator: { wakeLock: { request: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } } } }, document: { addEventListener() {} }, onRuntime: (t, d) => seen.push(d.phase) });
  awake.set(true); await new Promise((r) => setTimeout(r)); assert.deepEqual(seen, ['on', 'refused']);
  const none = createAwake({ window: { navigator: {} }, document: { addEventListener() {} } }); none.set(true); none.set(false); assert.equal(none.on, false);
});

test('the app asks while a lesson or a show plays; the iPhone app listens', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /awake\.set\(screenAwake\(\{ playing: state\.playing, show: levels\?\.drivesCoach\(\), held: pause\.reasons, ai: remoteActs\(\) \}\)\)/);
  assert.ok(app.indexOf('awake.set(screenAwake(') < app.indexOf("if (pause.reasons.includes('menu')) { lastPlay = 0;"), 'asked before the open menu ends the frame: the phone may lock then');
  const swift = readFileSync(new URL('../ios/Yoga2/PracticeView.swift', import.meta.url), 'utf8');
  assert.match(swift, /controller\.add\(context\.coordinator\.awake, name: AwakeBridge\.handlerName\)/); assert.match(swift, /static let handlerName = "yoga2Awake"/); assert.match(swift, /isIdleTimerDisabled = on/);
});

// The quality check: 「App 多帶約 125 MB」. The apps' AI is native; the web's AI files stay out of them. MediaPipe: one loader.
test('the apps are packed without the web\'s AI; the build carries one MediaPipe loader', () => {
  for (const f of ['ios/package.sh', 'mac/package.sh', 'android/package.sh']) assert.match(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /rm -rf "\$WEB\/vendor\/litert-lm\/wasm"/, f);
  assert.equal(readFileSync(new URL('../ios/package.sh', import.meta.url), 'utf8').match(/rm -rf "\$WEB\/vendor\/litert-lm\/wasm"/g).length, 2, 'the store archive and the plain build');
  const build = readFileSync(new URL('../scripts/vendor-web.mjs', import.meta.url), 'utf8'); assert.match(build, /_module_internal/); // the build's and the Pages root's one list (issue 1597)
  const core = readFileSync(new URL('../src/coach/watch/pose-core.js', import.meta.url), 'utf8');
  assert.doesNotMatch(core, /forVisionTasks\([^)]*,\s*true\)/, 'the module loader is not asked for');
});

test('issue 1663: the screen may lock while the menu is open or a show is paused; not while a lesson or a show plays', () => {
  assert.equal(screenAwake({ playing: true, show: false, held: [] }), true); assert.equal(screenAwake({ playing: false, show: true, held: [] }), true);
  assert.equal(screenAwake({ playing: false, show: true, held: ['hearing'] }), true, 'she is spoken to: the show goes on at once');
  for (const held of [['menu'], ['show-button'], ['hearing', 'menu']]) assert.equal(screenAwake({ playing: false, show: true, held }), false, held.join('+'));
  assert.equal(screenAwake({ playing: false, show: undefined }), false);
});

test('issue 2651: the screen stays on while an outside AI has her do things, the menu open too', () => {
  assert.equal(screenAwake({ playing: false, show: false, ai: true }), true); assert.equal(screenAwake({ playing: false, show: true, held: ['menu'], ai: true }), true);
  assert.equal(screenAwake({ playing: false, show: false, ai: false }), false);
});
