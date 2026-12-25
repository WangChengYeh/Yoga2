// #1504 「Crash」 (iPhone 13, v0.19.88): the app was gone right after the sound was interrupted and listening started
// again. installTap with the empty format the input reports right after an interruption raises an exception Swift
// cannot catch. One place taps the microphone, and it checks the format first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1504: the iPhone taps the microphone only through tapMicrophone, which checks the format', () => {
  const swift = readFileSync(new URL('../ios/Yoga2/SpeechBridge.swift', import.meta.url), 'utf8');
  const code = swift.split('\n').filter((l) => !l.trim().startsWith('///') && !l.trim().startsWith('//')).join('\n');
  const taps = code.match(/Yoga2Tap\(/g) || [];
  assert.equal(taps.length, 1, 'one tap (AudioGuard.m, issue 2251)');
  const body = code.slice(code.indexOf('private func tapMicrophone'), code.indexOf('static func usable'));
  assert.ok(body.includes('Yoga2Tap(input, format'), 'the tap is inside tapMicrophone');
  assert.ok(body.indexOf('Self.usable(format)') < body.indexOf('Yoga2Tap('), 'the format is checked before tapping');
  assert.match(code, /static func usable\(_ format: AVAudioFormat\) -> Bool \{ format\.sampleRate > 0 && format\.channelCount > 0 \}/);
  assert.ok(!/Yoga2Tap\([^)]*input\.outputFormat/.test(code), 'no tap with an unchecked format');
});
