// issues 1666, 1779, 1780 second look: scripts/release.sh and scripts/merge-release.sh run here from start to end, in a repository
// of their own in the temp folder, with stand-ins for gh, npm and the apps' own scripts. Nothing leaves this computer.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tempDir } from './temp-dir.js';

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
export function repo() {
  const dir = tempDir('yoga2-release-'), work = join(dir, 'work'), bin = join(dir, 'bin'), hub = join(dir, 'gh');
  const put = (file, text, run = false) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); if (run) chmodSync(file, 0o755); };
  for (const d of [work, bin, hub]) mkdirSync(d);
  put(join(bin, 'gh'), GH, true); put(join(bin, 'npm'), '#!/bin/sh\necho "# tests 9"; echo "# pass 9"; echo "# fail 0"\n', true);
  put(join(bin, 'sleep'), '#!/bin/sh\n', true); put(join(bin, 'curl'), '#!/bin/sh\necho \'{"version": "9.9.9"}\'\n', true); put(join(bin, 'xcrun'), '#!/bin/sh\nexit 1\n', true);
  put(join(bin, 'keytool'), '#!/bin/sh\n', true); put(join(bin, 'seq'), '#!/bin/sh\necho 1 2 3 4 5 6\n', true);   // six tries for sixty
  put(join(work, 'package.json'), '{ "version": "9.9.9" }\n'); put(join(work, 'CHANGELOG.md'), '# Changes\n\n## v9.9.9（2026-12-23）\n- 給人看的一句。\n\n## v9.9.8（2026-12-22）\n- 舊的。\n');
  for (const f of ['release.sh', 'merge-release.sh', 'release-note.mjs']) { mkdirSync(join(work, 'scripts'), { recursive: true }); copyFileSync(new URL(`../../scripts/${f}`, import.meta.url), join(work, 'scripts', f)); }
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
