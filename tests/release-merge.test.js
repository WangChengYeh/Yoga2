// issues 1666, 1779, 1780 second look: scripts/merge-release.sh runs from start to end in a repository of its own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';
import { addNote, HEADING } from '../scripts/release-note.mjs';

test('issue 1891: merge-release.sh merges only when the build check of the pushed commit has passed', () => {
  const r = repo({ at: '9.9.8' });
  r.git('checkout -q -b fix-x'); r.git('commit -q --allow-empty -m change'); r.git('push -q -u origin fix-x'); r.git('checkout -q main');
  // Its own release.sh stand-in: the bump is pushed already, the publish has nothing to do here.
  writeFileSync(join(r.work, 'scripts/release.sh'), '#!/bin/sh\nexit 0\n'); chmodSync(join(r.work, 'scripts/release.sh'), 0o755); r.git('commit -qam stand-in'); r.git('push -q');
  const sha = r.git('rev-parse fix-x');
  const run = checks => { for (const f of ['calls', 'n']) rmSync(join(r.hub, f), { force: true }); r.put('checks', `${checks.join('\n')}\n`); return r.merge(); };
  const out = run(['failure']); assert.match(out.stdout, /REL_FAIL checks/); assert.equal(out.status, 1); assert.doesNotMatch(r.calls(), /pr merge/);
  const good = run(['in_progress', 'success']);
  assert.match(good.stdout, /REL_LIVE 9\.9\.9/, good.stdout + good.stderr); assert.match(r.calls(), new RegExp(`commits/${sha}/check-runs\\?check_name=build`)); assert.match(r.calls(), new RegExp(`pr merge fix-x --squash --delete-branch --match-head-commit ${sha}`));
  assert.match(readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8'), /^ {2}build:$/m, 'the check it waits for is still called build');
});

// The script's own wait, every answer in one shell: gh, sleep and seq are functions here, so no program is started for each try and
// a busy Mac does not make it slow (the whole script for each answer took 15 s, over a test file's limit).
test('issue 1891: every other answer of the build check stops the merge, and only success goes on', () => {
  const wait = readFileSync(new URL('../scripts/merge-release.sh', import.meta.url), 'utf8').match(/^wait_checks\(\) \{\n[\s\S]*?\n\}$/m)?.[0]; assert.ok(wait, 'the wait is found');
  const cases = [['NONE'], ['NET'], ['cancelled'], ['in_progress'], ['failure'], ['queued', 'failure'], ['failure success'], ['timed_out'], ['success'], ['NONE', 'NET', 'queued', 'in_progress', 'success']];
  // $(gh …) is a shell of its own, so the try is counted by sleep, which comes before each.
  const shell = `sleep() { n=$((n + 1)); }; seq() { echo 1 2 3 4 5 6; }
gh() { k=$n; [ $k -le $total ] || k=$total; eval "s=\\$said_$k"; case "$s" in NET) echo "error connecting to api.github.com"; return 1 ;; NONE) echo ;; *) echo "$s" ;; esac; }
${wait}
${cases.map(c => `( n=0; total=${c.length}; ${c.map((s, i) => `said_${i + 1}='${s}'`).join('; ')}; wait_checks abc; echo GOES_ON )`).join('\n')}\n`;
  const zsh = spawnSync('zsh', ['--version']).status === 0, out = spawnSync(zsh ? 'zsh' : 'bash', ['-c', shell], { encoding: 'utf8' });
  assert.deepEqual(out.stdout.trim().split('\n').map(l => l.startsWith('GOES_ON') ? 'on' : /^REL_FAIL checks abc: /.test(l) ? 'stops' : l), cases.map(c => c.at(-1) === 'success' ? 'on' : 'stops'), out.stdout + out.stderr);
});

test('issue 1891: a line of the release text gives way only while it was waiting for its result', () => {
  const text = `一句。\r\n\r\n${HEADING}\r\n- 單元測試：過\r\n- 語音 AI：沒跑完，檢查中\r\n\r\n別人寫的。\r\n`;
  const a = addNote(text, '語音 AI：37/38 句對'); assert.equal(a, `一句。\n\n${HEADING}\n- 單元測試：過\n- 語音 AI：37/38 句對\n\n別人寫的。\n`);
  assert.equal(addNote(a, '語音 AI：還沒跑'), a, 'a result is not covered by 「later」'); assert.equal(addNote(a, '語音 AI：37/38 句對'), a);
  assert.match(addNote(a, '語音 AI：沒跑完，檢查中'), /37\/38 句對\n- 語音 AI：沒跑完，檢查中/, 'a new failure is said beside it');
  assert.equal(addNote('一句。', 'Mac：過'), `一句。\n\n${HEADING}\n- Mac：過\n`);
});
