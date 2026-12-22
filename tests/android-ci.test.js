// #1602: CI compiles the Android app when it changes, with the same speech library the release fetches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1602: the Android app compiles in CI on every change to it, before it merges', () => {
  const ci = readFileSync('.github/workflows/android.yml', 'utf8');
  assert.match(ci, /pull_request:\s*\n\s*paths: \['android\/\*\*'/, 'on pull requests that touch the app');
  assert.match(ci, /java-version: '17'/);
  assert.match(ci, /sh android\/fetch-speech\.sh --library/);
  assert.match(ci, /\.\/gradlew --no-daemon -q :app:compileReleaseJavaWithJavac/);
  assert.match(ci, /permissions:\s*\n\s*contents: read/, 'reads only');
  // One place for the library and its hash: the release (package.sh) fetches the same one.
  assert.match(readFileSync('android/package.sh', 'utf8'), /sh android\/fetch-speech\.sh/);
  const fetch = readFileSync('android/fetch-speech.sh', 'utf8');
  assert.match(fetch, /sherpa-onnx-static-link-onnxruntime-2\.0\.4\.aar \.cache\/sherpa-onnx-2\.0\.4\.aar [0-9a-f]{64}/, 'checked by its hash');
  assert.ok(fetch.indexOf('--library ] && exit 0') < fetch.indexOf('asr-models'), 'the library alone, without the 20 MB model');
});
