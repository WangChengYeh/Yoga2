// Tests make no sound (ChengYeh, 2026-12-24: 「測試都太吵了」; docs/RULES.md 「工作方式」 9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { SILENT_PAGE, mayBeHeard } from '../scripts/silent-page.mjs';
import { GUARD } from '../scripts/android-phone-parts.mjs';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');

test('a page made silent still plays everything, at volume 0: media, Web Audio, her voice', () => {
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

test('every Chrome a script or a test starts is muted', () => {
  // The coach's photo tools (ChatGPT's, CLAUDE.md) draw a model on an empty page: nothing there plays.
  const all = dir => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(e => e.isDirectory() ? all(`${dir}${e.name}/`) : [`${dir}${e.name}`]);
  const starts = [...all('scripts/'), ...all('tests/')].filter(f => /\.(mjs|js)$/.test(f) && !f.startsWith('scripts/coach/') && f !== 'tests/silent-tests.test.js').filter(f => /'--headless(=new)?'/.test(read(f)));
  assert.ok(starts.length > 10, 'they are found');
  assert.deepEqual(starts.filter(f => !read(f).includes("'--mute-audio'")), []);
});

test('every test on a phone sets its volume to 0, and that of the page', () => {
  for (const f of ['scripts/android-web-test.sh', 'scripts/android-release-test.sh']) assert.match(read(f), /\. scripts\/android-volume\.sh; quiet_volume 0/, f);
  assert.match(read('scripts/android-web-test.sh'), /trap 'put_volume_back; /, 'its own end puts the volume back');
  assert.match(read('scripts/release-test.mjs'), /if \(attach\) await send\('Page\.addScriptToEvaluateOnNewDocument', \{ source: SILENT_PAGE \}\)/);
  assert.ok(GUARD.startsWith(SILENT_PAGE), 'the random taps'); assert.match(read('scripts/android-lesson-video.mjs'), /\$\{SILENT_PAGE\}/);
  assert.match(read('scripts/android-self-test.mjs'), /if \(!HEARD\) await js\(`\$\{SILENT_PAGE\}/);
});

test('a test that must be heard runs only with YOGA2_LOUD=1, and says when it did not run', () => {
  assert.equal(mayBeHeard({}), false); assert.equal(mayBeHeard({ YOGA2_LOUD: '0' }), false); assert.equal(mayBeHeard({ YOGA2_LOUD: '1' }), true);
  const env = { ...process.env, ANDROID_HOME: '/nowhere' }; delete env.YOGA2_LOUD;
  for (const [cmd, f] of [['sh', 'scripts/android-sound-check.sh'], ['node', 'scripts/sound-check.mjs']]) {
    const r = spawnSync(cmd, [new URL(f, root).pathname], { env, encoding: 'utf8' }); assert.equal(r.status, 3, f); assert.match(r.stderr, /Not run: .*Ask ChengYeh/);
  }
  const percent = extra => spawnSync('sh', ['-c', `set -eu; . "${new URL('scripts/android-volume.sh', root).pathname}"; echo $TEST_PERCENT`], { env: { ...env, ...extra }, encoding: 'utf8' }).stdout.trim();
  assert.equal(percent({}), '0'); assert.equal(percent({ SOUND_VOLUME: '40' }), '0', 'a volume alone is not a yes');
  assert.equal(percent({ YOGA2_LOUD: '1' }), '15'); assert.equal(percent({ YOGA2_LOUD: '1', SOUND_VOLUME: '40' }), '40');
});
