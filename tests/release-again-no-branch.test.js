// issues 1666, 1891: the release scripts stopped half-way and run again with the same command (docs/RULES.md 「工作方式」 16), from start to
// end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo } from './helpers/release-repo.js';

test('issue 1891: without the branch on GitHub nothing is done on main: merge-release.sh and release.sh --bump --on say so', () => {
  const r = repo({ at: '9.9.8', change: true }); r.git('push -q origin --delete fix-x'); const before = r.git('rev-parse HEAD');
  const run = r.merge(); assert.equal(run.status, 1); assert.match(run.stdout, /REL_FAIL branch/);
  const bump = r.release('--bump', '--on', 'fix-x'); assert.equal(bump.status, 1); assert.match(bump.stdout, /Cannot get fix-x/);
  assert.equal(r.git('rev-parse HEAD'), before); assert.equal(r.git('status --porcelain'), ''); assert.equal(r.git('ls-remote --heads origin').split('\n').length, 1);
});
