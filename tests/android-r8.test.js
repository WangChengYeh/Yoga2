// The Android app is made with R8 (Google Play, from 2027-02-15). What R8 may not touch is written down; whether the app then works is seen on the phones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { LEAST, scores, tooLow } from '../android/r8-scores.mjs';

const read = f => readFileSync(f, 'utf8'), JAVA = 'android/app/src/main/java/io/github/wangchengyeh/yoga2/', ASSETS = 'android/app/src/main/assets/';
const code = read('android/app/build.gradle').replace(/^\s*\/\/.*$/gm, ''), rules = read('android/app/proguard-rules.pro').replace(/^\s*#.*$/gm, '');

test('issue 3019: R8 is on in the store version and in the dev version that the phones test, with the same rules', () => {
  const [, release] = code.match(/\brelease \{ (minify[^\n]*)/), [, dev] = code.match(/\bdebug \{ (minify[^\n]*)/);
  for (const type of [release, dev]) {
    assert.match(type, /^minifyEnabled true;/); assert.match(type, /proguardFiles getDefaultProguardFile\('proguard-android-optimize\.txt'\), 'proguard-rules\.pro';/);
  }
  assert.match(dev, /debuggable false;/, 'a debuggable app gets only a part of R8'); assert.match(dev, /applicationIdSuffix '\.dev'/);
  assert.match(read(`${JAVA}MainActivity.java`), /TestStart\.inspect\(getIntent\(\)\)\) WebView\.setWebContentsDebuggingEnabled\(true\)/, 'so the tests open the page themselves');
});
test('issue 3019: R8 leaves alone what is looked up by name: the page\'s bridges, speech recognition, the local AI, WorkManager\'s database', () => {
  assert.match(rules, /-keepattributes RuntimeVisibleAnnotations/); assert.match(rules, /-keepclassmembers class \* \{ @android\.webkit\.JavascriptInterface <methods>; \}/);
  assert.match(rules, /-keep class com\.k2fsa\.sherpa\.onnx\.\*\* \{ \*; \}/); assert.match(rules, /-keep class com\.google\.ai\.edge\.litertlm\.\*\* \{ \*; \}/);
  assert.match(rules, /-keep class \* extends androidx\.room\.RoomDatabase \{ <init>\(\); \}/);
  assert.match(rules, /-keep class \* implements com\.google\.firebase\.components\.ComponentRegistrar \{ <init>\(\); \}/, 'ML Kit: Gemini Nano');
  assert.doesNotMatch(rules, /-dont(obfuscate|optimize|shrink)|-keep class \*\* |-keep class com\.google\.\*\*/, 'nothing that switches R8 off for everything');
});
test('issue 3019: every bridge method that the app\'s own page scripts call carries the annotation that the rule keeps', () => {
  const kept = readdirSync(JAVA).map(f => read(JAVA + f)).join('\n').match(/@JavascriptInterface\s+(?:public\s+\S+|fun)\s+\w+/g).map(s => s.match(/\w+$/)[0]);
  const called = readdirSync(ASSETS).filter(f => f.endsWith('.js')).flatMap(f => {
    const text = read(ASSETS + f), names = ['Yoga2\\w+Native', ...[...text.matchAll(/\b(\w+) = window\.Yoga2\w+Native\b/g)].map(m => m[1])]; // const native = window.Yoga2TtsNative
    return [...text.matchAll(new RegExp(`\\b(?:${names.join('|')})(?:\\?\\.|\\.)(\\w+)\\(`, 'g'))].map(m => m[1]);
  });
  assert.ok(kept.length >= 15, `${kept.length}`); assert.ok(called.length, 'the scripts call the bridges');
  for (const name of called) assert.ok(kept.includes(name), name);
});
test('issue 3019: package.sh reads R8\'s three numbers out of the AAB and stops when one is low, or when R8 did not run', () => {
  const r8 = (a, b, c) => JSON.stringify({ stats: { noShrinkingPercentage: a, noOptimizationPercentage: b, noObfuscationPercentage: c } });
  assert.deepEqual(scores(r8(10.38, 10.98, 8.6)), { shrunk: 89.6, optimized: 89, renamed: 91.4 });
  assert.deepEqual(tooLow(scores(r8(10, 20, 100 - LEAST + 0.5))), ['renamed']);
  const run = input => spawnSync(process.execPath, ['android/r8-scores.mjs'], { input, encoding: 'utf8' });
  assert.equal(run(r8(10, 20, 30)).status, 0); assert.match(run(r8(10, 20, 30)).stdout, /renamed 70 %/);
  assert.equal(run(r8(10, 20, 96)).status, 1); assert.match(run('').stderr, /without R8/); assert.equal(run('').status, 1); assert.equal(run('{"version":"8.7.18"}').status, 1);
  assert.match(read('android/package.sh'), /unzip -p "\$AAB" BUNDLE-METADATA\/com\.android\.tools\/r8\.json 2>\/dev\/null \| node android\/r8-scores\.mjs\n/);
});
