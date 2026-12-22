import test from 'node:test';
import assert from 'node:assert/strict';
import { createPause } from '../src/flow/pause.js';
import { registerPauseParts } from '../src/flow/pause-parts.js';
import { createCameraRetry } from '../src/flow/camera-retry.js';

// issue 1785: app.js was only read as text by the tests; its wiring now runs here with fake parts.
test('issue 1785: the pause stops her lesson, show, voice and music, and starts again only what was going', () => {
  const said = [], pause = createPause({});
  const state = { playing: true }, levels = { pause: () => said.push('levels.pause'), resume: () => said.push('levels.resume') };
  const voice = { hush: () => said.push('hush'), unhush: () => said.push('unhush') };
  registerPauseParts(pause, { state, dispatch: (a) => said.push(a.type), levels: () => levels, voice: () => voice, soundOut: { pause: () => said.push('sound.pause'), resume: () => said.push('sound.resume') } });
  pause.hold('menu'); pause.release('menu');
  assert.deepEqual(said, ['pause', 'levels.pause', 'hush', 'sound.pause', 'sound.resume', 'unhush', 'levels.resume', 'play']);
  said.length = 0; state.playing = false; pause.hold('menu'); pause.release('menu');
  assert.ok(!said.includes('play'), 'a lesson that was not playing is not started by the pause ending');
});

test('issue 1785: her voice goes on while the person talks (hearing), everything else stops', () => {
  const said = [], pause = createPause({});
  registerPauseParts(pause, { state: { playing: false }, dispatch: () => {}, levels: () => null, voice: () => ({ hush: () => said.push('hush'), unhush: () => {} }), soundOut: { pause: () => said.push('sound'), resume: () => {} } });
  pause.hold('hearing'); assert.deepEqual(said, ['sound']);
});

test('issue 1785 (627): the camera code failure waits while a lesson is on, then starts the page again once', async () => {
  const log = [], waits = []; let busy = 2, restarts = 0;
  const retry = createCameraRetry({ codeFiles: { serverAnswers: async () => true, mayRestart: true, restart: () => restarts++ }, record: (t, d) => log.push(d.phase), busy: () => busy-- > 0, wait: async (ms) => { waits.push(ms); } });
  const a = retry(), b = retry(); assert.equal(a, b, 'a second failure while one waits is the same wait'); await a;
  assert.deepEqual(log, ['remembered']); assert.deepEqual(waits, [5000, 5000]); assert.equal(restarts, 1);
  const down = [];
  await createCameraRetry({ codeFiles: { serverAnswers: async () => false, restart: () => restarts++ }, record: (t, d) => down.push(d.phase), busy: () => false })();
  assert.deepEqual(down, ['server-down']); assert.equal(restarts, 1, 'no restart when the server does not answer');
});

test('issue 1785: the lesson\'s dispatch keeps who did what (the last 30, not the ticks) and syncs after each action', async () => {
  const { createCourseDispatch } = await import('../src/flow/course-dispatch.js');
  const { createPlayback } = await import('../src/coach/lesson/course.js');
  const state = { ...createPlayback(), ready: true }, logged = [], after = [], button = { dataset: { speed: '1.5' }, pressed: null, setAttribute(_, v) { this.pressed = v; } };
  let clock = 0, hidden = false;
  const course = createCourseDispatch({ state, record: (type, data) => logged.push([type, data]), after: (a) => after.push(a.type), speedButtons: () => [button], page: { hidden: () => hidden, now: () => (clock += 10), probe: () => false } });
  course.dispatch({ type: 'play', by: 'tap' }); course.dispatch({ type: 'tick', delta: .1 });
  assert.equal(state.playing, true);
  assert.deepEqual(course.actions().map((a) => [a.type, a.by, a.playing]), [['play', 'tap', true]], 'a tick is not kept');
  assert.equal(logged.length, 1); assert.equal(logged[0][0], 'course'); assert.equal(logged[0][1].by, 'tap');
  assert.deepEqual(after, ['play', 'tick'], 'every action syncs');
  hidden = true; course.dispatch({ type: 'pause', by: 'pause' }); assert.equal(course.actions().at(-1).hidden, true); assert.equal(logged.at(-1)[1].hidden, true);
  course.dispatch({ type: 'speed', speed: 1.5 }); assert.equal(button.pressed, state.speed === 1.5);
  for (let i = 0; i < 40; i++) course.dispatch({ type: 'pause' });
  assert.equal(course.actions().length, 30);
});

test('issue 1785: every action goes to both logs; a camera error and an AI step also mark the memory log', async () => {
  const { createRecordActivity } = await import('../src/flow/app-records.js');
  const run = [], act = [], marks = [];
  const record = createRecordActivity({ runtimeLog: { record: (t) => run.push(t) }, activityLog: { record: (t) => act.push(t) }, memory: () => ({ mark: (kind, d) => marks.push([kind, d.module, d.code]) }) });
  record('course', { phase: 'play' }); record('camera', { phase: 'error' }); record('camera-fps', { phase: 'negotiated' }); record('ai-context', { phase: 'ready' });
  assert.deepEqual(run, ['course', 'camera', 'camera-fps', 'ai-context']); assert.deepEqual(act, run);
  assert.deepEqual(marks, [['error', 'camera', 'CAMERA_PIPELINE_ERROR'], ['boundary', 'camera', undefined], ['boundary', 'ai', undefined]]);
});

test('issue 1785 (1189): the AI holds the graphics card ledger while loading, ready or busy, by what it fetched or its file', async () => {
  const { aiOnLedger } = await import('../src/flow/app-records.js');
  const ledger = { holders: {}, log: [], reserve(w, b) { this.holders[w] = b; this.log.push(['reserve', b]); }, release(w) { delete this.holders[w]; this.log.push(['release']); } };
  aiOnLedger(ledger, { phase: 'loading', downloadedShardBytes: 100 }); aiOnLedger(ledger, { phase: 'ready', downloadedShardBytes: 100 });
  aiOnLedger(ledger, { phase: 'busy', modelBytes: 300 }); aiOnLedger(ledger, { phase: 'idle', modelBytes: 300 }); aiOnLedger(ledger, null);
  assert.deepEqual(ledger.log, [['reserve', 100], ['reserve', 300], ['release']]);
});

test('issue 1785 (305): the person moves the 3D only when it is theirs; a new scene name is a new town, level part or course', async () => {
  const { personMayMove, sceneName } = await import('../src/flow/stage-rules.js');
  assert.equal(personMayMove({ ready: true }), true);
  assert.equal(personMayMove({ ready: false }), false);
  assert.equal(personMayMove({ ready: true, gliding: true }), false, 'her glide to the mat');
  assert.equal(personMayMove({ ready: true, fingersForGame: true }), false, 'a live game steers with the finger');
  assert.equal(sceneName({ town: true, level: 'house:show', course: 'y1' }), 'town|house:show|y1');
  assert.equal(sceneName({ town: false, level: null, course: 'y1' }), 'hall||y1');
});
