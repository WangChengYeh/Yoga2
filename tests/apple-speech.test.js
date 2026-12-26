// The iPhone's and the Mac's SpeechBridge.swift are two files (docs/ARCHITECTURE.md): what one has against a crash or a stuck
// round the other needs too. Swift is not run by the unit tests; the order of the checks is read in the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const FILES = ['ios/Yoga2/SpeechBridge.swift', 'mac/Yoga2/SpeechBridge.swift'];
const code = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
const part = (text, from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, `${from} … ${to}`); return text.slice(a, b); };

test('issue 1863: both apps look at the microphone\'s format before tapping it (a Mac without a microphone reports an empty one)', () => {
  for (const f of FILES) {
    const swift = code(f);
    const tap = /\.installTap\(|Yoga2Tap\(input/; // the iPhone's goes through AudioGuard.m (issue 2251)
    assert.equal(swift.split(tap).length, 2, `${f}: one tap`);
    assert.doesNotMatch(swift, /(installTap|Yoga2Tap)\([^)]*input\.outputFormat/, `${f}: no tap with an unchecked format`);
    assert.ok(swift.indexOf('Self.usable(format)') > 0 && swift.indexOf('Self.usable(format)') < swift.search(tap), `${f}: checked first`);
    assert.match(swift, /static func usable\(_ format: AVAudioFormat\) -> Bool \{ format\.sampleRate > 0 && format\.channelCount > 0 \}/);
  }
  assert.match(code('mac/Yoga2/SpeechBridge.swift'), /guard Self\.usable\(format\) else \{ return fail\("audio-capture"\) \}/, 'the page is told there is no microphone');
});

test('issue 1658: a round the page ended while the system was asked stays ended, and the page sees a round start while it is asked', () => {
  for (const f of FILES) {
    const start = part(code(f), 'private func start(id: Int', 'private func begun()');
    assert.match(start, /guard let self, self\.sessionID == id, !self\.finished else \{ return \}/, f);
    assert.ok(start.indexOf('if undecided { begun() }') > 0 && start.indexOf('if undecided { begun() }') < start.indexOf('authorize {'), `${f}: said before the question`);
    assert.match(start, /finished = false; startSaid = false/, `${f}: a new page counts its rounds from 1 again: start is said anew in each`);
    assert.match(code(f), /private func begun\(\) \{ if !startSaid \{ startSaid = true; emit\("start"\) \} \}/, f);
    assert.equal((code(f).match(/[^m]emit\("start"\)/g) || []).length, 1, `${f}: said in one place`);
  }
});

test('issue 1865: listening switched off in the system, or no network, is said to the page; not 「no-speech」, which it tries again for ever', () => {
  const codes = FILES.map(f => part(code(f), 'static func pageCode', 'private func authorize'));
  assert.equal(codes[0], codes[1], 'the same in both apps');
  // developer.apple.com/documentation/speech/sfspeechrecognitiontask/error: 201 Siri or Dictation is disabled, 1700 not authorized.
  assert.match(codes[0], /e\.domain == NSURLErrorDomain \{ return "network" \}/);
  assert.match(codes[0], /"kLSRErrorDomain" && e\.code == 201\) \|\| \(e\.domain == "kAFAssistantErrorDomain" && e\.code == 1700\) \{ return "service-not-allowed" \}/);
  for (const f of FILES) assert.match(code(f), /else if let error \{\s*self\.finish\(final: self\.heardSpeech, error: self\.heardSpeech \? nil : Self\.pageCode\(error\)\)/, f);
});
test('issue 2150: a round the system ends by itself sends its words as final, also when they are the last partial\'s own', () => {
  for (const f of FILES) assert.match(code(f), /if result\.isFinal \{ if !text\.isEmpty \{ self\.lastText = text \}; return self\.finish\(final: true\) \}\n\s+if text != self\.lastText \{ self\.lastText = text; self\.result\(text, final: false\) \}/, f);
});
