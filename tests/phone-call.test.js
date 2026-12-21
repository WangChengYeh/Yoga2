// Issue 1635: Android follows the phone's calls (PhoneCall.java, plain Java, run here): while one uses the audio the app
// does not listen or hold call mode, and listening comes back when it ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1635: a call takes the audio and gives it back; our own call mode is not a call', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'phone-call-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/PhoneCall.java', 'tests/java/PhoneCallTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.PhoneCallTest']).toString().trim(), 'ok');
});
