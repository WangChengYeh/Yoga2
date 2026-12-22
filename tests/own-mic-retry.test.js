// #1670 (4), #1627: the Android fallback to the recognizer's own microphone is tried again (OwnMicRetry, plain Java, run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1670 (4): one refusal of the app sound lasts a few rounds, then the app tries again', t => {
  const sb = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/SpeechBridge.java', 'utf8');
  assert.doesNotMatch(sb, /ownMicRefused/);
  assert.equal(sb.match(/ownMicRetry\.refused\(\)/g)?.length, 2, 'both refusals (4 s guard, error before ready) count');
  assert.match(sb, /!headphones && ownMicRetry\.tryOwn\(\) && openMicrophone\(\)/);
  assert.match(sb, /void pause\(\) \{[^}]*ownMicRetry\.reset\(\)/);
  assert.match(sb, /if \(ownMic && !lastText\.isEmpty\(\)\) ownMicRetry\.worked\(\)/);
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'own-mic-retry-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/OwnMicRetry.java', 'tests/java/OwnMicRetryTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.OwnMicRetryTest']).toString().trim(), 'ok');
});
