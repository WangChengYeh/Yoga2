// Issue 2251 (the person's iPhone, 0.20.53: the app closed 4 s after it was opened): an audio engine that stops between the look and
// the call raises an Objective-C exception, and iOS ends the app. ios/Yoga2/AudioGuard.m catches it. Run here for real, on a Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const clang = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'clang']).status === 0;
test('issue 2251: a player started, connected or given sound where it raises says why; the program goes on', { skip: !clang && 'needs a Mac with clang' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'audio-guard-'));
  try {
    writeFileSync(join(dir, 'main.m'), `#import "AudioGuard.h"
int main(int c, char **v) { @autoreleasepool {
  AVAudioEngine *engine = [AVAudioEngine new]; AVAudioPlayerNode *player = [AVAudioPlayerNode new], *loose = [AVAudioPlayerNode new];
  AVAudioFormat *format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:22050 channels:1];
  if (c > 1) { [loose play]; return 0; }                 // as it was: ends the program
  [engine attachNode:player]; NSString *wire = Yoga2Connect(engine, player, format), *none = Yoga2Play(loose), *stray = Yoga2Connect(engine, loose, format);
  AVAudioPCMBuffer *stereo = [[AVAudioPCMBuffer alloc] initWithPCMFormat:[[AVAudioFormat alloc] initStandardFormatWithSampleRate:44100 channels:2] frameCapacity:64]; stereo.frameLength = 64; NSString *odd = Yoga2Schedule(player, stereo, ^{});
  printf("%s\\n%s\\n%s\\n%s\\nstill here\\n", wire.UTF8String ?: "connected", none.UTF8String ?: "played", stray.UTF8String ?: "connected", odd.UTF8String ?: "scheduled");
} return 0; }`);
    execFileSync('xcrun', ['clang', '-fobjc-arc', '-I', resolve('ios/Yoga2'), join(dir, 'main.m'), resolve('ios/Yoga2/AudioGuard.m'), '-framework', 'AVFoundation', '-framework', 'Foundation', '-o', join(dir, 'guard')], { stdio: 'pipe' });
    const lines = execFileSync(join(dir, 'guard'), { encoding: 'utf8' }).trim().split('\n');
    assert.equal(lines[0], 'connected'); for (const l of lines.slice(1, 4)) assert.match(l, /^\S+: .+/, 'the exception\'s name and reason'); assert.equal(lines.at(-1), 'still here');
    assert.ok(spawnSync(join(dir, 'guard'), ['unguarded'], { stdio: 'pipe' }).signal, 'the bare call ends the program');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('issue 2251: the iPhone app plays, schedules, connects and taps only through the guard; a sentence that failed leaves nothing behind', () => {
  const s = readFileSync('ios/Yoga2/SpeechBridge.swift', 'utf8').replace(/^\s*\/\/.*$/gm, '');
  for (const bare of [/player\.play\(\)/, /\.scheduleBuffer\(/, /engine\.connect\(/, /\.installTap\(/]) assert.doesNotMatch(s, bare);
  for (const f of ['Yoga2Play', 'Yoga2Schedule', 'Yoga2Connect', 'Yoga2Tap']) assert.equal(s.split(`${f}(`).length, 2, `${f}: one place`);
  assert.match(s, /if let why = Yoga2Play\(player\) \{ playerFormat = nil; note\("play failed: /, 'the reason is kept in the voice log, the wire made anew');
  assert.match(s, /func speechFailed\(_ id: String\) \{[^}]*speakGeneration \+= 1; player\.stop\(\)/);
  const project = readFileSync('ios/Yoga2.xcodeproj/project.pbxproj', 'utf8'); assert.equal((project.match(/SWIFT_OBJC_BRIDGING_HEADER = "Yoga2\/Yoga2-Bridging-Header\.h";/g) || []).length, 2); assert.match(project, /AudioGuard\.m in Sources \*\/,/);
});
