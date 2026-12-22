// Issue 1745: a listening round says start and audiostart to the page once (RoundEvents.java, plain Java, run here).

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1745: start and audiostart once a round', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'round-events-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/RoundEvents.java', 'tests/java/RoundEventsTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.RoundEventsTest']).toString().trim(), 'ok');
});
