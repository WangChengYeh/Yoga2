// docs/RULES.md 「工作方式」 16: a version PR of its own (release.sh X.Y.Z --bump) that stopped at GitHub goes on with the same command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo } from './helpers/release-repo.js';

test('issue 1891: the push of a version PR arrived and only its answer was lost: the same command again goes on', () => {
  const r = repo({ at: '9.9.8', change: true }); r.git('push -q origin main:refs/heads/release/v9.9.9'); // on GitHub, unknown here
  r.git('fetch -q origin'); r.git('update-ref -d refs/remotes/origin/release/v9.9.9');
  const run = r.release('--bump'); assert.equal(run.status, 0, run.stdout + run.stderr); assert.match(r.git('ls-remote origin refs/heads/release/v9.9.9'), new RegExp(r.git('rev-parse release/v9.9.9')));
});
