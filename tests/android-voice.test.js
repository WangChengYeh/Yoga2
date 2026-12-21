// Android voice issues #1627–#1637 (2026-12-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Speaker } from '../src/devices/sound-out/speaker.js';

const java = name => readFileSync(new URL(`../android/app/src/main/java/io/github/wangchengyeh/yoga2/${name}.java`, import.meta.url), 'utf8');

test('#1631 no Chinese voice on the phone: the person is told where to add one, and it is not retried', () => {
  const states = []; const sp = new Speaker({ onAudioState: s => states.push(s) });
  const message = sp.audioFailure('language-unavailable');
  assert.match(message, /沒有中文/); assert.match(message, /文字轉語音/); assert.doesNotMatch(message, /會自己再試/);
  assert.equal(states[0].code, 'language-unavailable');
  assert.match(readFileSync(new URL('../src/devices/sound-out/speaker.js', import.meta.url), 'utf8'), /code!=='language-unavailable'&&!this\.audioNeedsGesture/);
  const tts = java('TtsBridge');
  assert.match(tts, /NO_CHINESE = "language-unavailable"/); assert.match(tts, /getEngines\(\)/); assert.match(tts, /send\(id, "error", NO_CHINESE\)/);
});

test('#1637 an old WebView still gets the page scripts, once', () => {
  const main = java('MainActivity');
  assert.match(main, /lateShims = "if\(!window\.__yoga2Shims\)/); assert.match(main, /onPageStarted[^\n]*evaluateJavascript\(lateShims/);
});

test('#1634 call mode is left only after the sentence being said ends', () => {
  const call = java('CallAudio');
  assert.match(call, /Runnable leave = this::leaveAfterSentence/); assert.match(call, /if \(TtsBridge\.speaking\) \{ main\.postDelayed\(leave, 1000\)/);
});

test('#1627 #1628 #1629 the own-microphone guard, its loudest sample, and short words during the coach on Android 12', () => {
  const sb = java('SpeechBridge');
  assert.match(sb, /taken >= RATE \* 2L \* 5 \/ 2/); assert.match(sb, /ownMicRefused = true; mode = "recognizer"; teardown\(\); start\(id, lang\)/);
  assert.match(sb, /microphonePeak\(\)/);
  assert.match(sb, /EchoGuard\.drop\(ownMic \|\| local != null, headphones, TtsBridge\.speaking, text\)/);   // tests/echo-guard.test.js
  assert.match(readFileSync(new URL("../scripts/android-self-test.mjs", import.meta.url), "utf8"), /the microphone hears a person \(the Mac says/);
});

test('#1630 #1660 with headphones on, listening stays out of call mode; a Bluetooth speaker does not count', () => {
  // #1660: only what is surely worn counts; a Bluetooth speaker or car (A2DP, SCO) keeps call mode and echo cancel.
  const phones = java('CallAudio').match(/boolean headphones\(\)[\s\S]*?return false;/)[0];
  assert.match(phones, /TYPE_WIRED_HEADPHONES/); assert.match(phones, /TYPE_BLE_HEADSET/); assert.doesNotMatch(phones, /TYPE_BLUETOOTH_A2DP|TYPE_BLUETOOTH_SCO|TYPE_BLE_SPEAKER/);
  assert.match(java('SpeechBridge'), /headphones = call\.headphones\(\);[\s\S]*!ownMicRefused && !headphones && openMicrophone\(\)/);
});
