// Issue 1658: Android asks for one permission at a time and answers each request by its own code (PermissionQueue.java,
// plain Java, run here): on the first lesson the camera is no longer taken as refused because the microphone was asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { javaTest } from './helpers/java.js';

test('issue 1658: camera and microphone asked together: one at a time, each answered by its own code', t => {
  const said = javaTest(t, 'PermissionQueue'); if (said == null) return; // tests/helpers/java.js (#1787)
  assert.equal(said, 'ok');
  // One way to ask in the app: every request goes through the queue.
  const main = readFileSync('android/app/src/main/java/io/github/wangchengyeh/yoga2/MainActivity.java', 'utf8');
  assert.equal(main.match(/requestPermissions\(/g).length, 1, 'only the queue calls requestPermissions');
});
