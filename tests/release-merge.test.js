// issues 1666, 1779, 1780 second look: the voice AI check and scripts/merge-release.sh run from start to end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';
import { addNote, HEADING } from '../scripts/release-note.mjs';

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

test('issue 1891: merge-release.sh merges only when the build check of the pushed commit has passed', () => {
  const r = repo({ at: '9.9.8' });
  r.git('checkout -q -b fix-x'); r.git('commit -q --allow-empty -m change'); r.git('push -q -u origin fix-x'); r.git('checkout -q main');
  // Its own release.sh stand-in: the bump is pushed already, the publish has nothing to do here.
  writeFileSync(join(r.work, 'scripts/release.sh'), '#!/bin/sh\nexit 0\n'); chmodSync(join(r.work, 'scripts/release.sh'), 0o755);
  const sha = r.git('rev-parse fix-x');
  const run = checks => { for (const f of ['calls', 'n']) rmSync(join(r.hub, f), { force: true }); r.put('checks', `${checks.join('\n')}\n`); return r.merge(); };
  for (const checks of [['NONE'], ['NET'], ['cancelled'], ['in_progress'], ['failure'], ['queued', 'failure'], ['failure success'], ['timed_out']]) {
    const out = run(checks); assert.match(out.stdout, /REL_FAIL checks/, checks.join()); assert.equal(out.status, 1); assert.doesNotMatch(r.calls(), /pr merge/, checks.join());
  }
  const good = run(['NONE', 'NET', 'queued', 'in_progress', 'success']);
  assert.match(good.stdout, /REL_LIVE 9\.9\.9/, good.stdout + good.stderr); assert.match(r.calls(), new RegExp(`commits/${sha}/check-runs\\?check_name=build`)); assert.match(r.calls(), new RegExp(`pr merge fix-x --squash --delete-branch --match-head-commit ${sha}`));
  assert.match(readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8'), /^ {2}build:$/m, 'the check it waits for is still called build');
});

test('issue 1891: Android files of an earlier run are not uploaded when this run\'s build fails, and the release says so', () => {
  const r = repo(), put = (f, t) => { writeFileSync(join(r.work, f), t); chmodSync(join(r.work, f), 0o755); }, out = join(r.work, 'release/v9.9.9');
  mkdirSync(out, { recursive: true }); for (const k of ['aab', 'apk']) writeFileSync(join(out, `Yoga2-9.9.9-android.${k}`), 'the code of an earlier run');
  put('../bin/keytool', '#!/bin/sh\necho "Owner: CN=Upload"\n'); put('android/package.sh', '#!/bin/sh\necho half > "$2/Yoga2-9.9.9-android.aab"; exit 1\n'); r.git('commit -qam "newer code"'); r.git('push -q');
  const run = r.release('--publish', '--skip-qa'); assert.notEqual(run.status, 0); assert.match(run.stdout, /Failed:.* android-build/, run.stdout + run.stderr);
  assert.doesNotMatch(r.calls(), /release upload[^\n]*android/); assert.match(r.body(), /- Android 檔案：建置失敗，稍後補上/); assert.ok(!existsSync(join(out, 'Yoga2-9.9.9-android.aab')));
});

test('issue 1891: a line of the release text gives way only while it was waiting for its result', () => {
  const text = `一句。\r\n\r\n${HEADING}\r\n- 單元測試：過\r\n- 語音 AI：沒跑完，檢查中\r\n\r\n別人寫的。\r\n`;
  const a = addNote(text, '語音 AI：37/38 句對'); assert.equal(a, `一句。\n\n${HEADING}\n- 單元測試：過\n- 語音 AI：37/38 句對\n\n別人寫的。\n`);
  assert.equal(addNote(a, '語音 AI：還沒跑'), a, 'a result is not covered by 「later」'); assert.equal(addNote(a, '語音 AI：37/38 句對'), a);
  assert.match(addNote(a, '語音 AI：沒跑完，檢查中'), /37\/38 句對\n- 語音 AI：沒跑完，檢查中/, 'a new failure is said beside it');
  assert.equal(addNote('一句。', 'Mac：過'), `一句。\n\n${HEADING}\n- Mac：過\n`);
});
