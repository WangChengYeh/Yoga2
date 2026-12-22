// Issue 1604: Android's NativeLLM.kt had no test. What it remembers about its models (ModelMemory, plain Java) runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1604: Android model memory — failures forgotten on update, the choice kept per version, models coming down count, safe names', t => {
  const kt = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/NativeLLM.kt', 'utf8');
  for (const use of ['ModelMemory.present(', 'ModelMemory.remembered(', 'ModelMemory.failedFor(', 'ModelMemory.failedKey(', 'ModelMemory.safeName(']) assert.ok(kt.includes(use), use);
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'model-memory-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/ModelMemory.java', 'tests/java/ModelMemoryTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.ModelMemoryTest']).toString().trim(), 'ok');
});
