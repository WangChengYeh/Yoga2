// Issue 677, second review: the Android local speech opens the microphone through MicGate (plain Java, run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 677: one recorder at a time, also when the last round lets go long after the limit', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'mic-gate-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/MicGate.java', 'tests/java/MicGateTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.MicGateTest']).toString().trim(), 'ok');
  const keeper = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/MicKeeper.java', 'utf8');
  assert.match(keeper, /if \(!MIC\.hold\(waitMs\)\) throw/); assert.match(keeper, /record\.release\(\); record = null;[\s\S]*?MIC\.letGo\(\);/, 'let go only after the recorder is released');
});
