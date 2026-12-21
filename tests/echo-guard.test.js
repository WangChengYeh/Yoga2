// Issues 1629 and 1630: Android drops short words heard while the coach speaks only when her voice can reach the
// microphone uncancelled (EchoGuard.java, plain Java, run here); with headphones on, the person's 「暫停」 is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1630, issue 1660: with headphones on, a short command while the coach speaks is the person\'s, and kept', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'echo-guard-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/EchoGuard.java', 'tests/java/EchoGuardTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.EchoGuardTest']).toString().trim(), 'ok');
});
