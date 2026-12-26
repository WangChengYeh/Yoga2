// Android voice issues #1627–#1637 (2026-12-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Speaker } from '../src/devices/sound-out/speaker.js';

const java = name => readFileSync(new URL(`../android/app/src/main/java/io/github/wangchengyeh/yoga2/${name}.java`, import.meta.url), 'utf8');

test('issue 1631 no Chinese voice on the phone: the person is told where to add one, and it is not retried', () => {
  const states = []; const sp = new Speaker({ onAudioState: s => states.push(s) });
  const message = sp.audioFailure('language-unavailable');
  assert.match(message, /沒有中文/); assert.match(message, /文字轉語音/); assert.doesNotMatch(message, /會自己再試/);
  assert.equal(states[0].code, 'language-unavailable');
  assert.match(readFileSync(new URL('../src/devices/sound-out/speaker.js', import.meta.url), 'utf8'), /code!=='language-unavailable'&&!this\.audioNeedsGesture/);
  // Which engines are tried and when the page is told run for real in tests/android-decisions.test.js (VoicePick, #1751).
  assert.equal(java('VoicePick').match(/NO_CHINESE = "([^"]+)"/)[1], 'language-unavailable', 'the code speaker.js knows');
});

test('issue 1637 #1657 every WebView gets the page scripts one way: the first script of the page (AppHead, tests/app-head.test.js)', () => {
  const main = java('MainActivity');
  assert.match(main, /AppHead\.isPage\(path\)/); assert.match(main, /AppHead\.withAppScript\(html\)/); assert.match(main, /AppHead\.SCRIPT/);
  // No second way in (late, or only on new WebViews): one script, before the page's code, everywhere.
  assert.doesNotMatch(main, /addDocumentStartJavaScript|lateShims|onPageStarted|onPageCommitVisible/);
});

test('issue 1634 call mode is left only after the sentence being said ends', () => {
  const call = java('CallAudio');   // the decision itself runs in tests/call-mode.test.js (#1751)
  assert.match(call, /Runnable leave = this::leaveAfterSentence/); assert.match(call, /if \(CallMode\.waitToLeave\(TtsBridge\.speaking\)\) \{ main\.postDelayed\(leave, 1000\)/);
});

test('issue 1627 #1628 #1629 the own-microphone guard, its loudest sample, and short words during the coach on Android 12', () => {
  const sb = java('SpeechBridge');
  // The 2.5 s and the loudest sample run for real in tests/android-decisions.test.js (MicSound, #1751).
  assert.match(sb, /ownMicRetry\.refused\(\); mode = "recognizer"; teardown\(\); start\(id, lang\)/);
  assert.match(sb, /microphonePeak\(\)/);
  assert.match(sb, /EchoGuard\.drop\(ownMic \|\| local != null, headphones, TtsBridge\.speaking, text\)/);   // tests/echo-guard.test.js
  const self = readFileSync(new URL("../scripts/android-self-test.mjs", import.meta.url), "utf8");
  // #1628: below the page's mouth rule (its own recognition), a person's voice must be heard (not heard fails), on any computer.
  assert.match(self, /new webkitSpeechRecognition\(\)/); assert.match(self, /host \? other\.heard : null/); assert.match(self, /espeak-ng|YOGA2_VOICE_FILE/);
  // #1636: the sentence is measured from the speaker, also while listening; the Android sound check listens by default.
  assert.match(self, /speakerLoudness\('你好'\)/); assert.match(self, /mediaVolume\(process\.env\.YOGA2_MEASURE_VOLUME\);\s*try \{ return await measureSpeaker\(text\); \} finally \{ mediaVolume\(process\.env\.YOGA2_QUIET_VOLUME\); \}/, 'loud only while measuring');
  assert.match(readFileSync(new URL('../android/test.sh', import.meta.url), 'utf8'), /quiet_volume \$TEST_PERCENT/, 'silent at night'); assert.match(self, /heard from the speaker while listening/);
  assert.match(readFileSync(new URL("../scripts/android-sound-check.sh", import.meta.url), "utf8"), /"\$@" --listening=on/);
});

test('issue 1630 #1660 with headphones on, listening stays out of call mode; a Bluetooth speaker does not count', () => {
  // #1660: only what is surely worn counts; a Bluetooth speaker or car (A2DP, SCO) keeps call mode and echo cancel.
  // Which outputs count runs for real in tests/call-mode.test.js (#1751); CallAudio asks CallMode.
  assert.match(java('CallAudio'), /return CallMode\.headphones\(types\)/);
  assert.match(java('SpeechBridge'), /headphones = call\.headphones\(\);[\s\S]*SDK_INT >= 33 && ownMicRetry\.tryOwn\(\) && openMicrophone\(\)[\s\S]*if \(ownMic && !headphones && !TestSound\.on\(\)\) call\.enter\(\)/);
  // #1745: the app's own recognizer too.
  assert.match(java('SpeechBridge'), /headphones = call\.headphones\(\);\s*if \(!headphones && !TestSound\.on\(\)\) call\.enter\(\); \/\/ before the microphone opens/);
});

test('issue 2034 listening never asks the phone to download a language pack: a Pixel opens a window over the app for it', () => {
  const speech = java('SpeechBridge');
  assert.doesNotMatch(speech, /triggerModelDownload/);
  assert.match(speech, /EXTRA_PREFER_OFFLINE, !onDeviceUnsupported/, 'without the pack the online recognizer listens');
});
