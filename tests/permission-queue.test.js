// Issue 1658: Android asks for one permission at a time and answers each request by its own code (PermissionQueue.java,
// plain Java, run here): on the first lesson the camera is no longer taken as refused because the microphone was asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1658: camera and microphone asked together: one at a time, each answered by its own code', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'permission-queue-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/PermissionQueue.java', 'tests/java/PermissionQueueTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.PermissionQueueTest']).toString().trim(), 'ok');
  // One way to ask in the app: every request goes through the queue.
  const main = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', 'utf8');
  assert.equal(main.match(/requestPermissions\(/g).length, 1, 'only the queue calls requestPermissions');
});
