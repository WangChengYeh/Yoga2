// The iPhone app's self-test and the pictures it is given (issue 1797). What ios/device-test.sh makes of a run: tests/slow/ios-device-run.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('issue 1797: the app itself: its time limits count only the time in front, a step cut by the background is done again, and it writes what happened', () => {
  const s = readFileSync('ios/Yoga2/SelfTest.swift', 'utf8');
  for (const name of ['didEnterBackground', 'willEnterForeground', 'protectedDataWillBecomeUnavailable']) assert.ok(s.includes(`UIApplication.${name}Notification`), name);
  assert.match(s, /AVAudioSession\.interruptionNotification/); assert.match(s, /let end = self\.events\.front \+ seconds/); assert.match(s, /"events": events\.list/);
  assert.equal((s.match(/= await undisturbed \{/g) || []).length, 5, 'the drawn people, level 1, the look editor, every round and the memory check');
  assert.match(s, /textContent\.trim\(\) === '繼續課程'; if \(paused && !b\.disabled\) b\.click\(\)/, 'the lesson paused by being put away goes on'); assert.ok(readFileSync('src/coach/lesson/panel.js', 'utf8').includes("'繼續課程'"), 'the word on the button');
});
test('issue 1797: the drawn people: some of one person, some of two; one is never called two, and both scripts put them where the app looks', () => {
  const names = readdirSync('tests/fixtures/camera'), s = readFileSync('ios/Yoga2/SelfTest.swift', 'utf8'); assert.ok(names.every(n => /^(one|two)-[a-z-]+\.jpg$/.test(n)), names.join());
  assert.ok(names.filter(n => n.startsWith('one-')).length >= 5 && names.some(n => n.startsWith('two-')));
  assert.match(s, /hasPrefix\("two"\) \? read >= 5 && told && together > 0 : read >= 5 && joints > 0 && !told && together == 0/);
  assert.ok(readFileSync('src/coach/watch/pose-rules.js', 'utf8').includes('請只留一位'), 'the words the check looks for');
  for (const f of ['ios/device-test.sh', 'ios/test.sh']) assert.match(readFileSync(f, 'utf8'), /--camera-people\)?[\s\S]*tests\/fixtures\/camera\/\*\.jpg[\s\S]*test-camera/, f);
});
