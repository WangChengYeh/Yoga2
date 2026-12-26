// Issue 2084: every app on the phone can start the launcher's screen, so the store's version takes no test's wishes from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(f, 'utf8'), J = 'java/io/github/wangchengyeh/yoga2';
test('issue 2084: only the dev version reads what a test asks when it starts the app', () => {
  const store = read(`android/app/src/release/${J}/TestStart.java`), dev = read(`android/app/src/debug/${J}/TestStart.java`), main = read(`android/app/src/main/${J}/MainActivity.java`);
  assert.doesNotMatch(store, /Extra\(|getData|getAction/); assert.equal(store.match(/return (false|"");/g).length, 4, 'nothing, however it is started');
  const asks = s => [...s.matchAll(/static (?:boolean|String) (\w+)\(/g)].map(m => m[1]);
  assert.deepEqual(asks(store), asks(dev), 'the same questions in both');
  for (const q of asks(dev)) assert.ok(main.includes(`TestStart.${q}(getIntent())`), q);
  assert.doesNotMatch(main, /getIntent\(\)\./, 'nothing else is read from the start');
  // .gitignore leaves out folders named release: this one must be in the repository, or the store's version does not build.
  assert.equal(spawnSync('git', ['check-ignore', '--no-index', `android/app/src/release/${J}/TestStart.java`]).status, 1, 'not left out by .gitignore');
});
test('issue 2293: only the dev version, inspected by a test, lets the page turn the screen', () => {
  const store = read(`android/app/src/release/${J}/TestStart.java`), dev = read(`android/app/src/debug/${J}/TestStart.java`);
  assert.match(store, /static void turns\(Activity app, WebView page, Intent i\) \{ \}/); assert.doesNotMatch(store, /JavascriptInterface/); assert.match(dev, /static void turns\([^)]*\) \{ if \(inspect\(i\)\) page\.addJavascriptInterface/);
  assert.doesNotMatch(read('scripts/android-look.mjs'), /settings put/, 'no phone setting is changed');
});
test('issue 2109: no recording can take the place of the microphone in the store\'s version', () => {
  const store = read(`android/app/src/release/${J}/TestSound.java`), dev = read(`android/app/src/debug/${J}/TestSound.java`);
  assert.match(store, /static boolean on\(\) \{ return false; \}/); assert.match(store, /static void attach\(WebView webView, Intent intent\) \{ \}/); assert.doesNotMatch(store, /JavascriptInterface|Extra\(/);
  assert.match(dev, /on = intent\.getBooleanExtra\("selftest", false\) && intent\.getBooleanExtra\("testSound", false\);\s*if \(on\) webView\.addJavascriptInterface/);
});
test('issue 2084: the phone tests use the dev version', () => {
  for (const f of ['android/test.sh', 'scripts/android-release-test.sh', 'scripts/android-sound-check.sh']) assert.match(read(f), /^PKG=io\.github\.wangchengyeh\.yoga2\.dev$/m, f);
  assert.match(read('scripts/all-test.sh'), /package\.sh --dev && android\/test\.sh/); assert.match(read('scripts/release.sh'), /package\.sh --dev --out "\$OUT" && android\/test\.sh "\$OUT\/Yoga2-\$VERSION-android-dev\.apk"/);
});
test('issue 2083: a model is downloaded only from the address on the list inside the app', () => {
  const kt = read(`android/app/src/main/${J}/NativeLLM.kt`), load = kt.slice(kt.indexOf('  private fun load('), kt.indexOf('  private fun pick('));
  assert.ok(load.indexOf('ModelMemory.safeName(name)') < load.indexOf('File(folder, name)'), 'the name is checked before it becomes a file');
  assert.match(load, /download\(id, own, file/); assert.match(kt, /fromPhone\(id, own, File/);
  assert.ok(JSON.parse(read('src/devices/ai/llm-models.json')).native.every(m => m.files.every(f => f.url.startsWith('https://') && f.sha256 && f.bytes)));
});
