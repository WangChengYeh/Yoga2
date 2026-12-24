// Tests make no sound (ChengYeh, 2026-12-24: 「測試都太吵了」; docs/RULES.md 「工作方式」 9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createContext, runInContext, runInNewContext } from 'node:vm';
import { NIGHT, SILENT_PAGE, mayBeHeard } from '../scripts/silent-page.mjs';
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
  assert.ok(GUARD.startsWith(SILENT_PAGE), 'the random taps'); assert.match(read('scripts/android-lesson-video.mjs'), /\$\{SILENT_PAGE\}/);
  assert.match(read('scripts/android-self-test.mjs'), /if \(!HEARD\) await js\(`\$\{SILENT_PAGE\}/);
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
