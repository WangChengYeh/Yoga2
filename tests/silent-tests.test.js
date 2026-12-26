// Tests make no sound (ChengYeh, 2026-12-24: 「測試都太吵了」; docs/RULES.md 「工作方式」 9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, symlinkSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createContext, runInContext, runInNewContext } from 'node:vm';
import { NIGHT, SILENT_PAGE, STOP_PAGE, endAtNight, mayBeHeard, maySound } from '../scripts/silent-page.mjs';
import { GUARD } from '../scripts/android-phone-parts.mjs';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');

test('issue 1781: a page made silent still plays everything, at volume 0: media, Web Audio, her voice', () => {
  const played = [], said = [], links = [];
  class HTMLMediaElement { muted = true; volume = 1; play() { played.push(this); return 'playing'; } }
  class AudioNode { constructor(context) { this.context = context; } connect(to) { links.push([this, to]); return to; } }
  class AudioDestinationNode extends AudioNode {}
  const window = { speechSynthesis: { speak: u => said.push(u) } };
  const page = { window, HTMLMediaElement, AudioNode, AudioDestinationNode };
  runInNewContext(SILENT_PAGE, page); runInNewContext(SILENT_PAGE, page);   // twice: as the stress run does
  const song = new HTMLMediaElement(); assert.equal(song.play(), 'playing');
  assert.equal(song.volume, 0); assert.equal(song.muted, false, 'a muted one may start where a heard one is refused');
  const context = { createGain: () => Object.assign(new AudioNode(context), { gain: { value: 1 } }) }, out = new AudioDestinationNode(context), node = new AudioNode(context);
  node.connect(out);
  assert.equal(links.length, 2); assert.equal(links[0][0].gain.value, 0); assert.equal(links[0][1], out); assert.equal(links[1][0], node); assert.equal(links[1][1], links[0][0], 'through the gain, not straight out');
  window.speechSynthesis.speak({ volume: 1 }); assert.equal(said.length, 1); assert.equal(said[0].volume, 0);
});

test('issue 1781: her voice in the Android app is silent too: the app adds speechSynthesis after the page was made silent', () => {
  const said = [], native = { voices: () => '[]', cancel() {}, speak: (...a) => said.push(a) };
  class HTMLMediaElement { play() {} } class AudioNode { connect() {} }
  const window = {}; window.window = window;
  const page = createContext({ window, HTMLMediaElement, AudioNode, setTimeout });
  runInContext(SILENT_PAGE, page); window.Yoga2TtsNative = native; runInContext(read('android/app/src/main/assets/tts-shim.js'), page); // the app's order
  const u = new window.SpeechSynthesisUtterance('慢一點'); assert.equal(u.volume, 1); window.speechSynthesis.speak(u);
  assert.equal(said.length, 1); assert.equal(said[0][1], '慢一點'); assert.equal(said[0][5], 0, 'the volume given to the phone');
});

test('issue 1781: every Chrome a script or a test starts is muted', () => {
  // The coach's photo tools (ChatGPT's, CLAUDE.md) draw a model on an empty page: nothing there plays.
  const all = dir => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(e => e.isDirectory() ? all(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
  const starts = [...all('scripts/'), ...all('tests/')].filter(f => /\.(mjs|js)$/.test(f) && !f.startsWith('scripts/coach/') && f !== 'tests/silent-tests.test.js').filter(f => /'--headless(=new)?'/.test(read(f)));
  assert.ok(starts.length > 10, 'they are found');
  assert.deepEqual(starts.filter(f => !read(f).includes("'--mute-audio'")), []);
});

test('issue 1781: every test on a phone sets its volume to 0, and that of the page', () => {
  for (const f of ['scripts/android-web-test.sh', 'scripts/android-release-test.sh']) assert.match(read(f), /\. scripts\/android-volume\.sh; quiet_volume 0/, f);
  assert.match(read('scripts/android-web-test.sh'), /trap 'put_volume_back; /, 'its own end puts the volume back');
  assert.match(read('scripts/release-test.mjs'), /\n  await send\('Page\.addScriptToEvaluateOnNewDocument', \{ source: SILENT_PAGE \}\);/, 'on a phone and on the Mac');
  assert.ok(GUARD.startsWith(SILENT_PAGE), 'the random taps'); assert.match(read('scripts/android-lesson-video.mjs'), /keepGuard\(send, SILENT_PAGE\)/);
  assert.match(read('scripts/android-self-test.mjs'), /if \(!HEARD\) \{ mediaVolume\(0\); await keepGuard\(send, SILENT_PAGE\) \|\| /);
});

test('issue 1781: a test that must be heard runs 9:00 to 24:00 in Taipei only; at night it does not start, and says why', () => {
  const at = time => mayBeHeard(new Date(`2026-12-24T${time}+08:00`));
  assert.deepEqual(['08:59:59', '09:00:00', '21:00:00', '23:59:59', '00:00:00', '05:53:00'].map(at), [false, true, true, true, false, false]);
  // The scripts ask that one rule: a made-up node on the PATH answers as by day (0) or at night (3).
  const dir = mkdtempSync(join(tmpdir(), 'yoga2-night-')), cwd = root.pathname;
  const run = (day, script, extra = {}) => { writeFileSync(join(dir, 'node'), `#!/bin/sh\nexit ${day ? 0 : 3}\n`); chmodSync(join(dir, 'node'), 0o755); return spawnSync('sh', script, { cwd, encoding: 'utf8', env: { ...process.env, ANDROID_HOME: '/nowhere', PATH: `${dir}:${process.env.PATH}`, SOUND_VOLUME: '', ...extra } }); };
  assert.equal(run(false, ['scripts/android-sound-check.sh']).status, 3);
  const percent = (day, extra) => run(day, ['-c', 'set -eu; . scripts/android-volume.sh; echo $TEST_PERCENT'], extra).stdout.trim();
  assert.equal(percent(false), '0'); assert.equal(percent(false, { SOUND_VOLUME: '40' }), '0', 'a volume asked for does not make it day'); assert.equal(percent(true), '15'); assert.equal(percent(true, { SOUND_VOLUME: '40' }), '40');
  assert.match(NIGHT, /9:00 to 24:00 in Taipei/); assert.match(read('scripts/sound-check.mjs'), /byDay\(\);\n/); assert.match(read('scripts/sound-check.mjs'), /for \(const level of levels\) \{\n    byDay\(\);/, 'and stops when midnight comes');
  assert.match(read('scripts/android-self-test.mjs'), /if \(!HEARD\) \{ record\('the microphone hears a person', null, NIGHT\)/, 'skipped, not passed');
});

test('issue 1781: a script that opens the app in Chrome makes the page itself silent before it loads: --mute-audio may let the voice through, which the system speaks', () => {
  for (const f of ['release-test', 'random-person', 'scenario', 'screen-pictures', 'tour-video', 'run-voice-ai-qa', 'run-e2e-video', 'building-pictures', 'check-file-versions']) {
    const s = read(`scripts/${f}.mjs`), silent = s.indexOf('{ source: SILENT_PAGE }'), opens = s.indexOf("send('Page.navigate'"); assert.ok(silent > 0 && opens > silent, f);
  }
});

test('issue 1781: the question 「is it night」 is really asked in a folder with a space in its name, and behind a link', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yoga2 night 夜-')), real = join(dir, 'my scripts'), link = join(dir, 'link'); mkdirSync(real); symlinkSync(real, link);
  copyFileSync(new URL('scripts/silent-page.mjs', root), join(real, 'silent-page.mjs'));
  const at = (time, folder) => { const clock = `const D=Date,t=D.parse('2026-12-24T${time}+08:00');globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(t)}static now(){return t}}`;
    return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(clock)}`, join(folder, 'silent-page.mjs')], { encoding: 'utf8' }); };
  for (const folder of [real, link]) { const night = at('02:00:00', folder); assert.equal(night.status, 3, folder); assert.match(night.stderr, /9:00 to 24:00/); }
  assert.equal(at('12:00:00', real).status, 0); assert.equal(at('23:59:45', real).status, 3, 'too late to begin');
});

test('issue 1781: a sound test begun by day stops by itself just before midnight, whatever it is doing', async () => {
  const at = time => new Date(`2026-12-24T${time}+08:00`);
  assert.deepEqual(['08:59:59', '09:00:00', '23:59:20', '23:59:31', '00:00:00'].map(t => maySound(at(t))), [false, true, true, false, false]);
  let clock = at('23:59:00'), stopped = 0; const off = endAtNight(() => stopped++, { now: () => clock, every: 5 }), tick = () => new Promise(r => setTimeout(r, 40));
  await tick(); assert.equal(stopped, 0); clock = at('23:59:40'); await tick(); await tick(); assert.equal(stopped, 1, 'once'); off();
  let quiet = 0; const page = { window: { speechSynthesis: { cancel: () => quiet++ } }, location: { href: 'the app' }, setTimeout: f => f() }; runInNewContext(STOP_PAGE, page);
  assert.equal(quiet, 1); assert.equal(page.location.href, 'about:blank', 'and all else it plays');
  for (const f of ['scripts/android-self-test.mjs', 'scripts/sound-check.mjs']) assert.match(read(f), /endAtNight\(\(\) => \{/, f);
  assert.match(read('android/test.sh'), /\nrun\(\) \{[^\n]*\n[^\n]*\n  node scripts\/silent-page\.mjs 2>\/dev\/null \|\| "\$ADB" shell "\$\(yoga2_set_volume 0\)"/, 'and its second pass asks again');
  assert.match(read('scripts/android-sound-check.sh'), /\[ \$CODE -ne 3 \]; \} \|\| "\$ADB" shell am force-stop/, 'closed before the volume goes back');
});
