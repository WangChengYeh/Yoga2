// Issue 1657: the Android app puts window.__yoga2App and its shims in as the first script of each page it serves
// (AppHead.java, plain Java, run here), on every WebView: an old one no longer gets them late and acts as the web version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('issue 1657: the app script is the first script of the page, on every WebView', t => {
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'app-head-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, 'android/app/src/main/java/io/github/wangchengyeh/yoga2/AppHead.java', 'tests/java/AppHeadTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.AppHeadTest', 'index.html']).toString().trim(), 'ok');
});
