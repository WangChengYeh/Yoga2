// The Android app's WebView opens the phone's file picker for the page's file inputs (coach GLB, course pack, picture,
// AI model file); before, onShowFileChooser was missing and tapping them did nothing. Local files only (store rule).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/';

test('Android: the page file inputs open the phone file picker and always answer the page', t => {
  const main = readFileSync(dir + 'MainActivity.java', 'utf8');
  assert.match(main, /public boolean onShowFileChooser\(WebView view, ValueCallback<Uri\[\]> callback, FileChooserParams params\)/);
  assert.match(main, /Intent\.ACTION_OPEN_DOCUMENT\)\.addCategory\(Intent\.CATEGORY_OPENABLE\)\.setType\(types\.length == 1/);
  assert.match(main, /if \(choosing != null\) choosing\.onReceiveValue\(null\)/, 'an earlier pick still waiting is answered');
  assert.match(main, /catch \(Exception e\) \{ choosing = null; callback\.onReceiveValue\(null\); \}/, 'no picker: the page hears so');
  assert.match(main, /if \(then != null\) then\.onReceiveValue\(result == RESULT_OK && data != null \? chosen\(data\) : null\)/, 'cancel answers null');
  assert.doesNotMatch(main, /ACTION_GET_CONTENT|https?:\/\/[^"]*\.(glb|json)/, 'only the phone own files');
  for (const id of ['coach-glb', 'pack-file']) assert.match(readFileSync('src/index.html', 'utf8'), new RegExp(`id="${id}" type="file"`));
  const home = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home';
  if (!existsSync(join(home, 'bin/javac'))) { t.skip('no JDK'); return; }
  const out = mkdtempSync(join(tmpdir(), 'file-choice-'));
  execFileSync(join(home, 'bin/javac'), ['-d', out, dir + 'FileChoice.java', 'tests/java/FileChoiceTest.java']);
  assert.equal(execFileSync(join(home, 'bin/java'), ['-cp', out, 'io.github.wangchengyeh.yoga2.FileChoiceTest']).toString().trim(), 'ok');
});
