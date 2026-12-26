// The iPhone app's self-test (ios/Yoga2/SelfTest.swift), run on the person's phone by ios/device-test.sh: it must never wait for ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('2026-12-20 (the person\'s phone went dark, the run stood still at a snapshot for 10 minutes): the screen stays on, every step has a time', async () => {
  const swift = await readFile('ios/Yoga2/SelfTest.swift', 'utf8');
  assert.match(swift, /UIApplication\.shared\.isIdleTimerDisabled = true/, 'the screen stays on while it runs');
  assert.match(swift, /defer \{ UIApplication\.shared\.isIdleTimerDisabled = idle \}/, 'and as it was after');
  assert.match(swift, /within\(15, \{ try\? await self\.webView\.takeSnapshot/, 'a snapshot: 15 s at most');
  assert.match(swift, /func js\(_ code: String, seconds: Double = \d+\) async -> Any\? \{\s*await within\(seconds/, 'a call into the page: limited too');
  assert.equal((swift.match(/webView\.(takeSnapshot|callAsyncJavaScript)\(/g) || []).length, 2, 'no other way into the page');
});

test('issue 1797: the apps\' self-tests make no sound unless asked, and never from midnight to 9 (the person, 2026-12-25: 「为什么 iPhone 的测试不能自己关声音呢？」)', async () => {
  const { execFileSync } = await import('node:child_process'), quiet = (hour, sound) => execFileSync('sh', ['scripts/quiet.sh', sound], { env: { ...process.env, YOGA2_HOUR: hour }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  for (const hour of ['00', '03', '08', '09', '15', '23']) assert.equal(quiet(hour, ''), '--mute', `${hour}: not asked for`);
  for (const hour of ['00', '08']) assert.equal(quiet(hour, '1'), '--mute', `${hour}: asked for, at night`); for (const hour of ['09', '23']) assert.equal(quiet(hour, '1'), '', `${hour}: asked for, by day`);
  for (const [file, start] of [['ios/test.sh', /--self-test self-test\.json \$MUTE/], ['ios/device-test.sh', /--rounds "\$ROUNDS" \$PEOPLE \$MUTE/], ['mac/test.sh', /--args "\$@" \$MUTE/]]) { const sh = await readFile(file, 'utf8'); assert.match(sh, /MUTE=\$\(sh scripts\/quiet\.sh "\$SOUND"\)/, file); assert.match(sh, start, file); }
  assert.match(await readFile('ios/Yoga2/SpeechBridge.swift', 'utf8'), /player\.volume = selfTestName != nil && LocalServer\.muted \? 0 : volume/, 'the iPhone\'s own voice');
  for (const file of ['ios/Yoga2/PracticeView.swift', 'mac/Yoga2/main.swift']) { const swift = await readFile(file, 'utf8'); assert.ok(swift.indexOf('LocalServer.muteScript') > 0 && swift.indexOf('LocalServer.muteScript') < swift.indexOf('source: SpeechBridge.pageScript'), `${file}: before the page's own scripts`); }
});
test('issue 1797: the muted page: all that goes to the loudspeaker passes a gain of 0, media are muted, WebKit\'s voice speaks at 0, and all of it still runs', async () => {
  const source = (await readFile('mac/Yoga2/LocalServer.swift', 'utf8')).match(/static let muteScript = """\n([\s\S]*?)\n    """/)[1], wired = [];
  class AudioNode { constructor(context) { this.context = context; } connect(to) { wired.push([this, to]); return to; } } class AudioDestinationNode extends AudioNode {}
  class HTMLMediaElement { play() { this.played = true; return 'playing'; } } class SpeechSynthesis { speak(u) { this.said = u; } }
  const context = { createGain: () => Object.assign(new AudioNode(context), { gain: { value: 1 } }) }, out = new AudioDestinationNode(context), window = { SpeechSynthesis };
  new Function('window', 'AudioNode', 'AudioDestinationNode', 'HTMLMediaElement', 'SpeechSynthesis', source)(window, AudioNode, AudioDestinationNode, HTMLMediaElement, SpeechSynthesis);
  const a = new AudioNode(context), b = new AudioNode(context), between = new AudioNode(context); a.connect(between); assert.equal(b.connect(out), out, 'chained as before'); a.connect(out);
  const last = wired.filter(([, to]) => to === out); assert.equal(last.length, 1, 'one way to the loudspeaker'); assert.equal(last[0][0].gain.value, 0); assert.equal(wired.filter(([, to]) => to === last[0][0]).length, 2); assert.ok(wired.some(([from, to]) => from === a && to === between), 'the rest as it was');
  const m = new HTMLMediaElement(); assert.equal(m.play(), 'playing'); assert.ok(m.muted && m.played); const s = new SpeechSynthesis(), u = { volume: 1 }; s.speak(u); assert.equal(s.said, u); assert.equal(u.volume, 0); assert.equal(window.__yoga2TestMuted, true);
});
