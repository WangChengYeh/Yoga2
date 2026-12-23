// issues 1666, 1891: the version change killed outright (docs/RULES.md 「工作方式」 16), in a repository of its own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo, stopAt } from './helpers/release-repo.js';

test('issue 1891: killed outright, the half-made version stays in the tree: merge-release.sh changes nothing and says how to clean it, never that main is at that version', () => {
  const r = repo({ at: '9.9.8', change: true }); stopAt(r, 'kill -9 $PPID'); assert.match(r.merge().stdout, /REL_FAIL bump/);
  const left = r.git('status --porcelain'); assert.match(left, /package\.json/);
  const again = r.merge(); assert.equal(again.status, 1); assert.match(again.stdout, /package\.json[\s\S]*REL_FAIL not committed.*: git stash$/m); assert.doesNotMatch(again.stdout, /delete the branch/); assert.equal(r.git('status --porcelain'), left);
  r.git('stash'); assert.match(r.merge().stdout, /REL_LIVE 9\.9\.9/); assert.equal(r.git('show origin/main:src/fix.js'), 'fix');
});
