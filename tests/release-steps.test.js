// issues 1780, 1891: a step of scripts/release.sh that failed: said in the release, and no earlier run's result or file in its place
// (helpers/release-repo.js: a repository of its own).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';

test('issue 1891: a voice AI run that failed is a failure, and the last run\'s result is not taken for this one\'s', () => {
  const r = repo(); mkdirSync(join(r.work, 'release/v9.9.9/voice-ai'), { recursive: true });
  writeFileSync(join(r.work, 'release/v9.9.9/voice-ai/SUMMARY.md'), '| web | 17/18 | 0 |\n');
  const run = r.release();   // a dry run
  assert.notEqual(run.status, 0); assert.match(run.stdout, /Failed:.* voice-ai/, run.stdout + run.stderr);
  const notes = readFileSync(join(r.work, 'release/v9.9.9/notes.md'), 'utf8'); assert.doesNotMatch(notes, /17\/18/); assert.match(notes, /- 語音 AI：沒跑完，檢查中/);
  assert.equal(readFileSync(join(r.work, 'docs/voice-ai-results.md'), 'utf8'), 'the last good run\n');
  const qa = readFileSync(new URL('../scripts/run-voice-ai-qa.mjs', import.meta.url), 'utf8');
  assert.match(qa, /catch \(error\) \{ failed = true;/); assert.match(qa, /process\.exit\(failed \? 1 : 0\);\s*$/);
});

test('issue 1891: Android files of an earlier run are not uploaded when this run\'s build fails, and the release says so', () => {
  const r = repo(), put = (f, t) => { writeFileSync(join(r.work, f), t); chmodSync(join(r.work, f), 0o755); }, out = join(r.work, 'release/v9.9.9');
  mkdirSync(out, { recursive: true }); for (const k of ['aab', 'apk']) writeFileSync(join(out, `Yoga2-9.9.9-android.${k}`), 'the code of an earlier run');
  put('../bin/keytool', '#!/bin/sh\necho "Owner: CN=Upload"\n'); put('android/package.sh', '#!/bin/sh\necho half > "$2/Yoga2-9.9.9-android.aab"; exit 1\n'); r.git('commit -qam "newer code"'); r.git('push -q');
  const run = r.release('--publish', '--skip-qa'); assert.notEqual(run.status, 0); assert.match(run.stdout, /Failed:.* android-build/, run.stdout + run.stderr);
  assert.doesNotMatch(r.calls(), /release upload[^\n]*android/); assert.match(r.body(), /- Android 檔案：建置失敗，稍後補上/); assert.ok(!existsSync(join(out, 'Yoga2-9.9.9-android.aab')));
});
