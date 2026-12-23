// docs/RULES.md 「工作方式」 16: a version PR of its own (release.sh X.Y.Z --bump) that stopped at GitHub goes on with the same command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';

/** The next `git push` (or `gh pr create`) does not reach GitHub, once. */
const failsOnce = (r, tool, first) => {
  const bin = join(r.work, '../bin'); if (existsSync(join(bin, tool))) renameSync(join(bin, tool), join(bin, `${tool}-real`));
  writeFileSync(join(bin, tool), `#!/bin/sh\nif [ "$1 $2" = "${first}" ] && [ ! -f "$FAKE_GH/once" ]; then touch "$FAKE_GH/once"; echo "network error" >&2; exit 1; fi\n[ -x "$0-real" ] && exec "$0-real" "$@"\nPATH=\${PATH#*:}; exec ${tool} "$@"\n`); chmodSync(join(bin, tool), 0o755);
};

for (const [what, tool, first] of [['the push', 'git', 'push -qu'], ['the pull request', 'gh', 'pr create']]) test(`issue 1891: ${what} of a version PR did not reach GitHub: back on main, and the same command again makes it`, () => {
  const r = repo({ at: '9.9.8', change: true }); failsOnce(r, tool, first);
  const run = r.release('--bump'); assert.equal(run.status, 1); assert.match(run.stdout, /this command again goes on from here/); assert.equal(r.git('branch --show-current'), 'main'); assert.equal(r.git('status --porcelain'), '');
  const again = r.release('--bump'); assert.equal(again.status, 0, again.stdout + again.stderr); assert.match(r.git('show origin/release/v9.9.9:package.json'), /9\.9\.9/); assert.match(r.calls(), /pr create/);
});

test('issue 1891: the push of a version PR arrived and only its answer was lost: the same command again goes on', () => {
  const r = repo({ at: '9.9.8', change: true }); r.git('push -q origin main:refs/heads/release/v9.9.9'); // on GitHub, unknown here
  r.git('fetch -q origin'); r.git('update-ref -d refs/remotes/origin/release/v9.9.9');
  const run = r.release('--bump'); assert.equal(run.status, 0, run.stdout + run.stderr); assert.match(r.git('ls-remote origin refs/heads/release/v9.9.9'), new RegExp(r.git('rev-parse release/v9.9.9')));
});
