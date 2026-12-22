// #1651: 瘋狂測試 and a lesson recorded on a real Android phone. The scripts need the phone; their deciding parts
// (scripts/android-phone-parts.mjs) run here with made-up phone answers (#1751), and the rest is checked for what it promises.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as parts from '../scripts/android-phone-parts.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('issue 1651: the stress run is 30 minutes, the dev build and quiet unless asked; the screen turned only with --rotate', () => {
  assert.deepEqual(parts.stressSettings(['node', 'x']), { minutes: 30, pkg: 'io.github.wangchengyeh.yoga2.dev', out: 'test-results/android-stress', rotate: false, volume: 0 });
  assert.deepEqual(parts.stressSettings(['node', 'x', '--minutes', '5', '--rotate', '--volume', '20', '--package', 'p']), { minutes: 5, pkg: 'p', out: 'test-results/android-stress', rotate: true, volume: 20 });
  assert.equal(parts.runVolume(parts.mediaVolume('volume is 9 in range [0..15]'), 0), 0, 'quiet by default (「測試太吵了」)');
  assert.equal(parts.runVolume({ now: 9, most: 15 }, 20), 3);
  assert.deepEqual(parts.mediaVolume('[V] volume is 9 in range [0..15]'), { now: 9, most: 15 }, 'the volume to put back');
  assert.equal(parts.mediaVolume('unknown command'), null, 'a phone that does not say: left alone');
});

test('issue 1651: random taps stay inside the app, and what monkey saw go wrong is kept', () => {
  const cmd = parts.monkeyCommand('pkg', 7);
  assert.match(cmd, /^monkey -p pkg /); for (const kind of ['syskeys', 'appswitch', 'anyevent']) assert.match(cmd, new RegExp(`--pct-${kind} 0`));
  assert.match(cmd, /-s 7 /, 'each round its own seed');
  assert.equal(parts.monkeyProblem('Events injected: 250\n// Monkey finished'), null);
  assert.equal(parts.monkeyProblem('// CRASH: io.github.wangchengyeh.yoga2.dev (pid 1)\n// Short Msg: x'), 'monkey saw // CRASH: io.github.wangchengyeh.yoga2.dev (pid 1)');
  assert.equal(parts.monkeyProblem('// NOT RESPONDING: pkg (pid 2)'), 'monkey saw // NOT RESPONDING: pkg (pid 2)');
});

test('issue 1651: the screen\'s rotation and the app\'s memory are read from the phone\'s answers', () => {
  assert.equal(parts.displayRotation('  mCurrentRotation=ROTATION_0 '), 0); assert.equal(parts.displayRotation('mCurrentRotation=ROTATION_90'), 1);
  assert.equal(parts.displayRotation('mCurrentRotation=ROTATION_270'), 1); assert.equal(parts.displayRotation('cur=2400x1080 app=…'), 1);
  assert.equal(parts.displayRotation('cur=1080x2400'), 0); assert.equal(parts.displayRotation('nothing'), null, 'not said: not counted as turned');
  assert.equal(parts.memoryMB('  TOTAL PSS:   563200   TOTAL RSS: 1'), 550); assert.equal(parts.memoryMB('        TOTAL   1048576    9'), 1024);
  assert.equal(parts.memoryMB('No process found'), null);
});

test('issue 1651: nothing leaves the app while it runs (the guard, run on a made-up page)', async () => {
  const calls = [];
  class XMLHttpRequest { open(m, u) { calls.push(['xhr', u]); } }
  const window = { fetch: async (u) => { calls.push(['fetch', u]); return 'ok'; }, open: () => 'a window' };
  const page = { window, location: { href: 'https://appassets.androidplatform.net/index.html', origin: 'https://appassets.androidplatform.net' }, XMLHttpRequest, URL, TypeError, Promise };
  const run = () => vm.runInNewContext(`(() => { ${parts.GUARD} })()`, page);
  assert.equal(run(), true);
  assert.equal(await page.window.fetch('/models/x.json'), 'ok', 'the app\'s own files');
  await assert.rejects(page.window.fetch('https://api.github.com/repos/x/issues'), /nothing leaves the app/, 'no 回報問題 reaching the host');
  await assert.rejects(page.window.fetch({ url: 'https://huggingface.co/model.gguf' }), /nothing leaves the app/, 'no model download');
  assert.throws(() => new page.XMLHttpRequest().open('GET', 'https://example.com/'), /nothing leaves the app/);
  new page.XMLHttpRequest().open('GET', 'course.json');
  assert.equal(page.window.open('https://example.com'), null, 'no window opened');
  const fetchNow = page.window.fetch; assert.equal(run(), true); assert.equal(page.window.fetch, fetchNow, 'put back every 30 s: not wrapped twice');
  assert.deepEqual(calls, [['fetch', '/models/x.json'], ['xhr', 'course.json']]);
});

test('issue 1651: the verdict: crashes, ANRs, restarts, the app gone; memory first, last and most', () => {
  const log = '12-22 E AndroidRuntime: FATAL EXCEPTION: main\n12-22 E AndroidRuntime: Process: pkg, PID: 1\n12-22 I other: fine';
  assert.equal(parts.crashLines(log, 'pkg').length, 2); assert.deepEqual(parts.crashLines('', 'pkg'), []);
  assert.deepEqual(parts.anrLines('I am_anr: [0,1,pkg,…]\nI am_anr: [0,2,other,…]\nI am_proc_start: pkg', 'pkg'), ['I am_anr: [0,1,pkg,…]']);
  const base = { pkg: 'pkg', minutes: 30, rounds: 182, pids: new Set(['1']), crashes: [], anrs: [], events: [{ what: 'background and back' }], rotations: null, failures: [],
    memory: [{ mb: 737 }, { mb: null }, { mb: 1378 }, { mb: 559 }] };
  const ok = parts.stressResult(base);
  assert.equal(ok.ok, true); assert.equal(ok.restarts, 0); assert.deepEqual(ok.memoryMB, { first: 737, last: 559, most: 1378 });
  assert.equal(parts.stressResult({ ...base, pids: new Set(['1', '2']) }).ok, false, 'a restart');
  assert.equal(parts.stressResult({ ...base, crashes: ['FATAL'] }).ok, false, 'a crash');
  assert.equal(parts.stressResult({ ...base, anrs: ['am_anr'] }).ok, false, 'an ANR');
  assert.equal(parts.stressResult({ ...base, events: [{ what: 'app gone' }] }).ok, false, 'the app gone');
  assert.equal(parts.stressResult({ ...base, events: [{ what: 'monkey saw // CRASH: pkg' }] }).ok, false, 'monkey saw a crash');
  assert.deepEqual(parts.stressResult({ ...base, memory: [] }).memoryMB, { first: null, last: null, most: null });
});

test('issue 1651: the stress script uses these parts, puts the phone back, and reports a screen that never turned', () => {
  const s = read('scripts/android-stress.mjs');
  assert.match(s, /stressSettings\(process\.argv\)/); assert.match(s, /monkeyProblem\(sh\(monkeyCommand\(PKG, round\)\)\)/);
  assert.match(s, /p\.js\(GUARD\)/); assert.match(s, /stressResult\(\{/); assert.match(s, /KEYCODE_HOME/); assert.match(s, /nextMemory \+= 30000/);
  assert.match(s, /settings put system user_rotation \$\{rotation\.user\}/, 'rotation put back'); assert.match(s, /putVolumeBack\(\);\n/, 'volume put back at the end');
  assert.match(s, /process\.on\('SIGINT', \(\) => \{ putVolumeBack\(\)/, 'also when stopped'); assert.match(s, /NOTE: the screen never turned/);
});

test('issue 1651: the lesson recorded on the phone becomes a frame every 2 s, in one tall picture', () => {
  assert.equal(parts.lessonSeconds(['node', 'x']), 170); assert.equal(parts.lessonSeconds(['node', 'x', '--seconds', '600']), 180, 'screenrecord\'s limit');
  const f = parts.frameFilter(170); assert.match(f, /^fps=0\.5,/); assert.match(f, /tile=5x17$/, '5 across, every frame in');
  const s = read('scripts/android-lesson-video.mjs');
  assert.match(s, /screenrecord --time-limit/); assert.match(s, /frameFilter\(SECONDS\)/); assert.match(s, /L\.yoga\(\)/);
  assert.match(s, /volume --stream 3 --set 0'\); process\.on\('exit', putVolumeBack\)/, 'quiet while recording');
  const pkg = JSON.parse(read('package.json')).scripts;
  assert.equal(pkg['test:android-stress'], 'node scripts/android-stress.mjs'); assert.equal(pkg['android-lesson-video'], 'node scripts/android-lesson-video.mjs');
});
