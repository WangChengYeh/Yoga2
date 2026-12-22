// issue 1785 (Agent 3's part): app.js's wiring, now in five flow/ modules, runs once as the web page and once as each of the four
// apps (window.__yoga2App, as devices/platform/index.js reads it). They must do the same everywhere: none of them may ask which
// app it is in; what differs between the apps belongs to devices/platform.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPause } from '../src/flow/pause.js';
import { registerPauseParts } from '../src/flow/pause-parts.js';
import { createCameraRetry } from '../src/flow/camera-retry.js';
import { createCourseDispatch } from '../src/flow/course-dispatch.js';
import { createRecordActivity, aiOnLedger } from '../src/flow/app-records.js';
import { personMayMove, sceneName } from '../src/flow/stage-rules.js';
import { inApp } from '../src/devices/platform/index.js';

const MODULES = ['pause-parts', 'camera-retry', 'course-dispatch', 'app-records', 'stage-rules'];
const WHERE = [undefined, 'ios', 'android', 'mac', 'windows'];

async function runAll() {
  const out = {};
  const said = [], pause = createPause({}), state = { playing: true };
  registerPauseParts(pause, { state, dispatch: (a) => said.push(a.type), levels: () => ({ pause: () => said.push('levels.pause'), resume: () => said.push('levels.resume') }),
    voice: () => ({ hush: () => said.push('hush'), unhush: () => said.push('unhush') }), soundOut: { pause: () => said.push('sound.pause'), resume: () => said.push('sound.resume') } });
  pause.hold('menu'); pause.release('menu'); out.pause = said;
  const phases = []; let busy = 1, restarts = 0;
  await createCameraRetry({ codeFiles: { serverAnswers: async () => true, mayRestart: true, restart: () => restarts++ }, record: (t, d) => phases.push(d.phase), busy: () => busy-- > 0, wait: async () => {} })();
  out.retry = { phases, restarts };
  out.scene = [sceneName({ town: true, level: 'gym-1', course: 'y1' }), sceneName({ town: false, level: null, course: 'y1' })];
  out.move = [personMayMove({ ready: true, gliding: false, fingersForGame: false }), personMayMove({ ready: true, gliding: true, fingersForGame: false })];
  out.exports = [typeof createCourseDispatch, typeof createRecordActivity, typeof aiOnLedger];
  return out;
}

test('issue 1785: the wiring modules do the same as the web page and as each of the four apps', async (t) => {
  const was = globalThis.window, results = [];
  t.after(() => { if (was === undefined) delete globalThis.window; else globalThis.window = was; });
  for (const app of WHERE) {
    globalThis.window = app ? { __yoga2App: app } : {};
    assert.equal(Boolean(inApp()), Boolean(app), `${app || 'web'}: the page knows where it is`);
    results.push(await runAll());
  }
  for (const [i, r] of results.entries()) assert.deepEqual(r, results[0], `${WHERE[i] || 'web'} does what the web page does`);
  assert.deepEqual(results[0].pause, ['pause', 'levels.pause', 'hush', 'sound.pause', 'sound.resume', 'unhush', 'levels.resume', 'play']);
});

test('issue 1785: none of the wiring modules asks which app it is in', () => {
  for (const m of MODULES) {
    const src = readFileSync(new URL(`../src/flow/${m}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /__yoga2App|inApp\(|devices\/platform|navigator\.userAgent/, `flow/${m}.js: what differs between the apps belongs to devices/platform`);
  }
});
