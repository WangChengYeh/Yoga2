// issues 1666, 1779, 1780 second look: scripts/release.sh and scripts/merge-release.sh run here from start to end, in a repository
// of their own in the temp folder, with stand-ins for gh, npm and the apps' own scripts. Nothing leaves this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';
import { addNote, HEADING } from '../scripts/release-note.mjs';

const GH = `#!/bin/sh
S="$FAKE_GH"; echo "$*" >> "$S/calls"
case "$1 $2" in
  "release view") [ -f "$S/body" ] || exit 1; case "$*" in *body*) [ ! -f "$S/down" ] || exit 1; cat "$S/body" ;; *url*) echo https://example.invalid/release ;; esac ;;
  "release create") if [ -f "$S/create-fails" ]; then rm "$S/create-fails"; echo "gh: network error" >&2; exit 1; fi; cp "$7" "$S/body" ;;
  "release edit") cp "$5" "$S/body" ;;
  "release upload") if [ -f "$S/someone" ]; then printf '\\n### 補充\\n%s\\n' "$(cat "$S/someone")" >> "$S/body"; rm "$S/someone"; fi ;;
  "pr merge") ;;
  api*) n=$(cat "$S/n" 2>/dev/null || echo 0); n=$((n + 1)); echo $n > "$S/n"; said=$(sed -n "$n"p "$S/checks"); [ -n "$said" ] || said=$(tail -1 "$S/checks")
    case "$said" in NET) echo "error connecting to api.github.com" >&2; exit 1 ;; NONE) echo ;; *) echo "$said" ;; esac ;;
esac
`;
const OK = '#!/bin/sh\necho ok\n';
const sh = (cwd, line, env) => spawnSync('sh', ['-c', line], { cwd, env, encoding: 'utf8' });

/** A repository on main at version 9.9.9 with the real release scripts, and its own bare 「GitHub」. */
function repo() {
  const dir = tempDir('yoga2-release-'), work = join(dir, 'work'), bin = join(dir, 'bin'), hub = join(dir, 'gh');
  const put = (file, text, run = false) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); if (run) chmodSync(file, 0o755); };
  for (const d of [work, bin, hub]) mkdirSync(d);
  put(join(bin, 'gh'), GH, true); put(join(bin, 'npm'), '#!/bin/sh\necho "# tests 9"; echo "# pass 9"; echo "# fail 0"\n', true);
  put(join(bin, 'sleep'), '#!/bin/sh\n', true); put(join(bin, 'curl'), '#!/bin/sh\necho \'{"version": "9.9.9"}\'\n', true); put(join(bin, 'xcrun'), '#!/bin/sh\nexit 1\n', true);
  put(join(bin, 'keytool'), '#!/bin/sh\n', true); put(join(bin, 'seq'), '#!/bin/sh\necho 1 2 3 4 5 6\n', true);   // six tries for sixty
  put(join(work, 'package.json'), '{ "version": "9.9.9" }\n'); put(join(work, 'CHANGELOG.md'), '# Changes\n\n## v9.9.9（2026-12-23）\n- 給人看的一句。\n\n## v9.9.8（2026-12-22）\n- 舊的。\n');
  for (const f of ['release.sh', 'merge-release.sh', 'release-note.mjs']) { mkdirSync(join(work, 'scripts'), { recursive: true }); copyFileSync(new URL(`../scripts/${f}`, import.meta.url), join(work, 'scripts', f)); }
  put(join(work, 'scripts/check-file-versions.mjs'), 'console.log("files — passed");\n');
  put(join(work, 'scripts/run-voice-ai-qa.mjs'), 'console.log("No model file"); process.exit(1);\n');
  for (const f of ['mac/package.sh', 'mac/test.sh', 'windows/package.sh', 'ios/package.sh', 'ios/test.sh', 'android/package.sh']) put(join(work, f), OK, true);
  put(join(work, 'mac/package.sh'), '#!/bin/sh\nmkdir -p mac/build test-results/mac; echo app > mac/build/Yoga2-9.9.9-mac.zip; echo {} > test-results/mac/self-test.json\n', true);
  put(join(work, 'windows/package.sh'), '#!/bin/sh\nexit 1\n', true);
  put(join(work, 'docs/voice-ai-results.md'), 'the last good run\n'); put(join(work, '.gitignore'), 'release/\nmac/build/\ntest-results/\n');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_GH: hub, YOGA2_JAVA_HOME: '/nowhere', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b' };
  const set = sh(work, `git init -q --bare "${dir}/remote" && git init -q && git checkout -q -b main && git add -A && git commit -qm one && git remote add origin "${dir}/remote" && git push -q -u origin main`, env);
  assert.equal(set.status, 0, set.stderr);
  return { work, hub, git: line => { const r = sh(work, `git ${line}`, env); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); },
    release: (...args) => spawnSync('sh', ['scripts/release.sh', '9.9.9', ...args], { cwd: work, env, encoding: 'utf8' }),
    merge: () => { const zsh = spawnSync('zsh', ['--version']).status === 0; return spawnSync(zsh ? 'zsh' : 'bash', ['scripts/merge-release.sh', 'fix-x', '9.9.9'], { cwd: work, env, encoding: 'utf8' }); },
    put: (name, text) => writeFileSync(join(hub, name), text), body: () => readFileSync(join(hub, 'body'), 'utf8'), calls: () => readFileSync(join(hub, 'calls'), 'utf8') };
}

test('issue 1891: release.sh run again after GitHub failed to make the release goes on with the tag that is there', () => {
  const r = repo(); r.put('create-fails', '');
  assert.notEqual(r.release('--publish', '--web').status, 0); assert.ok(r.git('tag').includes('v9.9.9'));
  const again = r.release('--publish', '--web');
  assert.equal(again.status, 0, again.stdout + again.stderr); assert.match(r.body(), /給人看的一句/); assert.match(r.body(), /只更新網頁/);
  // A tag left on another commit is not used: it says what to do.
  const other = repo(); other.git('tag -a v9.9.9 -m x'); other.git('commit -q --allow-empty -m two'); other.git('push -q');
  const stopped = other.release('--publish', '--web'); assert.notEqual(stopped.status, 0); assert.match(stopped.stdout, /git tag -d v9\.9\.9/); assert.ok(!existsSync(join(other.hub, 'body')));
});

test('issue 1891: the apps of a release are built from its own commit: main moved on stops, the tag checked out goes on', () => {
  const r = repo(); assert.equal(r.release('--publish', '--web').status, 0);
  r.git('commit -q --allow-empty -m "merged after the release"'); r.git('push -q');
  const moved = r.release('--publish', '--skip-qa');
  assert.notEqual(moved.status, 0); assert.match(moved.stdout, /v9\.9\.9 is out already[\s\S]*git checkout v9\.9\.9/); assert.doesNotMatch(r.calls(), /release upload/);
  r.git('checkout -q v9.9.9');
  const apps = r.release('--publish', '--skip-qa');
  assert.match(apps.stdout, /uploaded: .*mac\.zip/, apps.stdout + apps.stderr); assert.doesNotMatch(r.body(), /只更新網頁/, 'the apps are there now');
});

test('issue 1891: results others wrote in the release text while the apps were built stay there', () => {
  const r = repo(); assert.equal(r.release('--publish', '--web').status, 0);
  r.put('someone', '- Android 手機自我測試：通過（37 項）');
  const out = r.release('--publish', '--skip-qa').stdout, body = r.body();
  assert.match(body, /- Android 手機自我測試：通過（37 項）/, out); assert.match(body, /- Mac App 自我測試：通過/); assert.match(body, /- Windows（x64）：建置失敗，稍後補上/); assert.match(body, /- 單元測試：/);
  assert.ok(body.indexOf('Mac App 自我測試') < body.indexOf('### 補充'), 'in its own part');
  // GitHub does not answer: the builds go on, and what is missing is said at the end.
  r.put('down', ''); const down = r.release('--publish', '--skip-qa');
  assert.notEqual(down.status, 0); assert.match(down.stdout, /put them in by hand:[\s\S]*Mac App 自我測試：通過[\s\S]*release-notes/); assert.equal(r.body(), body);
});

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
  const r = repo();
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

test('issue 1891: a line of the release text gives way only while it was waiting for its result', () => {
  const text = `一句。\r\n\r\n${HEADING}\r\n- 單元測試：過\r\n- 語音 AI：沒跑完，檢查中\r\n\r\n別人寫的。\r\n`;
  const a = addNote(text, '語音 AI：37/38 句對'); assert.equal(a, `一句。\n\n${HEADING}\n- 單元測試：過\n- 語音 AI：37/38 句對\n\n別人寫的。\n`);
  assert.equal(addNote(a, '語音 AI：還沒跑'), a, 'a result is not covered by 「later」'); assert.equal(addNote(a, '語音 AI：37/38 句對'), a);
  assert.match(addNote(a, '語音 AI：沒跑完，檢查中'), /37\/38 句對\n- 語音 AI：沒跑完，檢查中/, 'a new failure is said beside it');
  assert.equal(addNote('一句。', 'Mac：過'), `一句。\n\n${HEADING}\n- Mac：過\n`);
});
