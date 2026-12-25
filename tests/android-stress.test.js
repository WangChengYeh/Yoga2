// #1651: 瘋狂測試 and a lesson recorded on a real Android phone. The scripts need the phone; their deciding parts
// (scripts/android-phone-parts.mjs) run here with made-up phone answers (#1751), and the rest is checked for what it promises.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as parts from '../scripts/android-phone-parts.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('issue 1651: the stress run is 30 minutes and the dev build unless asked; the screen turned only with --rotate', () => {
  assert.deepEqual(parts.stressSettings(['node', 'x']), { minutes: 30, pkg: 'io.github.wangchengyeh.yoga2.dev', out: 'test-results/android-stress', rotate: false });
  assert.deepEqual(parts.stressSettings(['node', 'x', '--minutes', '5', '--rotate', '--package', 'p']), { minutes: 5, pkg: 'p', out: 'test-results/android-stress', rotate: true });
  assert.equal(parts.runVolume(parts.mediaVolume('volume is 9 in range [0..160]'), 15), 24);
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
  const page = { window, location: { href: 'https://appassets.androidplatform.net/index.html', origin: 'https://appassets.androidplatform.net' }, XMLHttpRequest, URL, TypeError, Promise, HTMLMediaElement: class {}, AudioNode: class {} };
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
  assert.match(s, /await keepGuard\(held\.send\)/); assert.equal((s.match(/open\(\); await sleep/g) || []).length, 0, 'opened again: guarded as soon as it answers'); assert.match(s, /stressResult\(\{/); assert.match(s, /KEYCODE_HOME/); assert.match(s, /nextMemory \+= 30000/);
  assert.match(s, /settings put system user_rotation \$\{rotation\.user\}/, 'rotation put back'); assert.match(s, /volume\.putBack\(\);\n/, 'volume put back at the end');
  assert.match(s, /const volume = holdVolume\(sh, 0\); onEveryEnd\(process, volume\.putBack\);/, 'also however the run ends (#1781)');
  assert.match(s, /volume-before\.json/, 'the volume before written down at the start'); assert.match(s, /NOTE: the screen never turned/);
});

test('issue 1651: the lesson recorded on the phone becomes a frame every 2 s, in one tall picture', () => {
  assert.equal(parts.lessonSeconds(['node', 'x']), 170); assert.equal(parts.lessonSeconds(['node', 'x', '--seconds', '600']), 180, 'screenrecord\'s limit');
  const f = parts.frameFilter(170); assert.match(f, /^fps=0\.5,/); assert.match(f, /tile=5x17$/, '5 across, every frame in');
  const s = read('scripts/android-lesson-video.mjs');
  assert.match(s, /screenrecord --time-limit/); assert.match(s, /frameFilter\(SECONDS\)/); assert.match(s, /L\.yoga\(\)/);
  assert.match(s, /holdVolume\(\(cmd\) => adb\('shell', cmd\)\.stdout \|\| '', 0\); onEveryEnd\(process, volume\.putBack\)/, 'silent while recording, put back however it ends');
  const pkg = JSON.parse(read('package.json')).scripts;
  assert.equal(pkg['test:android-stress'], 'node scripts/android-stress.mjs'); assert.equal(pkg['android-lesson-video'], 'node scripts/android-lesson-video.mjs');
});

// #1781: a fake phone: its media volume and its files, answering the shell commands the scripts send.
function fakePhone(volume, most, files = {}) {
  const said = [];
  const sh = (cmd) => {
    said.push(cmd);
    if (cmd === 'cmd media_session volume --stream 3 --get') return volume == null ? 'unknown command' : `[V] volume is ${volume} in range [0..${most}]`;
    for (const part of cmd.split(/ && |; /)) {
      let m;
      if (/^cmd media_session volume --stream 3 --set \d+/.test(part) || part === 'true') continue;   // ColorOS: says it set it, does not
      if ((m = part.match(/^cmd audio set-volume 3 (\d+) >\/dev\/null 2>&1$/))) volume = Number(m[1]);
      else if ((m = part.match(/^cat (\S+) 2>\/dev\/null$/))) return files[m[1]] ?? '';
      else if ((m = part.match(/^echo (\d+) > (\S+)$/))) files[m[2]] = `${m[1]}\n`;
      else if ((m = part.match(/^rm -f (\S+)$/))) delete files[m[1]];
    }
    return '';
  };
  return { sh, said, files, volume: () => volume };
}

test('issue 1781: the volume is set both ways: ColorOS ignores media_session\'s --set (and says it set it)', () => {
  const c = parts.setVolumeCommand(24);
  assert.match(c, /cmd media_session volume --stream 3 --set 24/); assert.match(c, /cmd audio set-volume 3 24/);
  assert.match(c, /; true$/, 'a phone without one of them still goes on');
  assert.match(read('scripts/android-volume.sh'), /cmd audio set-volume 3 \$1/, 'the shell scripts too');
  assert.match(read('scripts/android-self-test.mjs'), /setVolumeCommand\(Number\(level\)\)/, 'and the self-test\'s loud moment');
});

test('issue 1781: the volume is 15 % for the run and put back once, and the volume before is kept on the phone until then', () => {
  const phone = fakePhone(90, 160), v = parts.holdVolume(phone.sh, 15);
  assert.equal(v.before, 90); assert.equal(v.leftover, null); assert.equal(phone.volume(), 24, '15 % of 160');
  assert.equal(phone.files[parts.VOLUME_MARK], '90\n', 'kept on the phone while the run goes');
  v.putBack(); assert.equal(phone.volume(), 90); assert.equal(phone.files[parts.VOLUME_MARK], undefined, 'and taken away once put back');
  const n = phone.said.length; v.putBack(); assert.equal(phone.said.length, n, 'once only (the end and the exit both call it)');
});

test('issue 1781: a test killed before it put the volume back: the next one puts back the volume from before, not the test\'s', () => {
  const phone = fakePhone(0, 160, { [parts.VOLUME_MARK]: '90\n' }), v = parts.holdVolume(phone.sh, 15);
  assert.equal(v.before, 90); assert.equal(v.leftover, 90); assert.equal(phone.files[parts.VOLUME_MARK], '90\n', 'the mark kept as it was');
  v.putBack(); assert.equal(phone.volume(), 90, 'the person\'s volume, not the 0 a killed run left');
  const junk = fakePhone(40, 160, { [parts.VOLUME_MARK]: 'cat: x: No such file\n' }), w = parts.holdVolume(junk.sh, 15);
  assert.equal(w.before, 40, 'a mark that is not a number does not count');
  const mute = fakePhone(null, null), m = parts.holdVolume(mute.sh, 15);
  assert.equal(m.before, null); m.putBack(); assert.equal(mute.said.length, 1, 'a phone that does not say its volume: left alone');
});

test('issue 1781: the volume is put back however the script ends: its end, an exception, Ctrl-C, kill, the terminal closed', () => {
  const on = new Map(), exits = [];
  const proc = { on: (e, f) => on.set(e, f), exit: (code) => { exits.push(code); on.get('exit')(code); } };
  let back = 0; parts.onEveryEnd(proc, () => back++);
  assert.ok(on.has('exit'), 'its end, process.exit and an uncaught exception all end in exit');
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) { on.get(signal)(); assert.equal(exits.at(-1), code, signal); }
  assert.equal(back, 3);
});

test('issue 1781: the shell scripts keep the volume the same way, put it back on kill, and are silent at night', async () => {
  const { mkdtempSync, writeFileSync: write, readFileSync: readFile, chmodSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os'); const { join } = await import('node:path'); const { spawn, spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-volume-')), adb = join(dir, 'adb'), state = join(dir, 'volume'), mark = join(dir, 'mark');
  // A fake adb: `shell` commands on a volume kept in a file, the mark in another.
  write(adb, `#!/bin/sh
shift; c="$*"
case "$c" in
  "cmd media_session volume --stream 3 --get") echo "[V] volume is $(cat ${state}) in range [0..160]";;
  "cat /data/local/tmp/yoga2-volume-was") cat ${mark} 2>/dev/null || exit 1;;
  "echo "*" > /data/local/tmp/yoga2-volume-was") echo "$c" | sed 's/^echo \\([0-9]*\\).*/\\1/' > ${mark};;
  *"cmd audio set-volume 3 "*" && rm -f /data/local/tmp/yoga2-volume-was") echo "$c" | sed 's/.*set-volume 3 \\([0-9]*\\).*/\\1/' > ${state}; rm -f ${mark};;
  *"cmd audio set-volume 3 "*) echo "$c" | sed 's/.*set-volume 3 \\([0-9]*\\).*/\\1/' > ${state};;
esac
`); chmodSync(adb, 0o755);
  const lib = new URL('../scripts/android-volume.sh', import.meta.url).pathname;
  const script = (tail) => `set -e; ADB=${adb}; . ${lib}; quiet_volume 15; ${tail}`;
  write(state, '90\n');
  let r = spawnSync('sh', ['-c', script(`echo "during $(cat ${state}) $(cat ${mark})"`)], { encoding: 'utf8' });
  assert.match(r.stdout, /during 24 90/, '15 % while it runs, the volume before on the phone'); assert.equal(readFile(state, 'utf8').trim(), '90', 'put back at the end'); assert.ok(!existsSync(mark));
  write(state, '90\n');
  const child = spawn('sh', ['-c', script('echo started; sleep 20')], { detached: true });   // its own group, as a terminal's job
  await new Promise((ok) => child.stdout.on('data', (d) => String(d).includes('started') && ok()));
  await new Promise((ok) => setTimeout(ok, 300));   // into its sleep: a signal before that waits for the sleep
  process.kill(-child.pid, 'SIGTERM'); await new Promise((ok) => child.on('close', ok));
  assert.equal(readFile(state, 'utf8').trim(), '90', 'put back when killed (TERM to the job, as a terminal or timeout sends it)'); assert.ok(!existsSync(mark));
  write(state, '0\n'); write(mark, '90\n');   // a run killed with -9 left the test volume and its mark
  r = spawnSync('sh', ['-c', script('true')], { encoding: 'utf8' });
  assert.match(r.stdout, /did not put it back; putting back 90, not 0/); assert.equal(readFile(state, 'utf8').trim(), '90'); assert.ok(!existsSync(mark));
  for (const f of ['android/test.sh', 'scripts/android-sound-check.sh']) {
    const s = read(f); assert.match(s, /\. scripts\/android-volume\.sh; quiet_volume \$TEST_PERCENT/, `${f}: silent at night`); assert.match(s, /volume-before\.txt/, `${f}: the volume before written down`);
  }
});
