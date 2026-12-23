// issues 1666, 1891: the version change stopped half-way (docs/RULES.md 「工作方式」 16), in a repository of its own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo, stopAt } from './helpers/release-repo.js';

const here = r => [r.git('branch --show-current'), r.git('status --porcelain'), r.git('show HEAD:package.json')];
const MAIN = ['main', '', '{ "version": "9.9.8" }'];

test('issue 1891: a step of the version change fails, or the script is stopped (Ctrl-C, a closed terminal): nothing of it is left, and the same command goes on', () => {
  const r = repo({ at: '9.9.8', change: true });
  for (const how of ['exit 1', 'kill -INT $PPID', 'kill -TERM $PPID']) { stopAt(r, how); const run = r.release('--bump', '--on', 'fix-x'); assert.notEqual(run.status, 0, how); assert.deepEqual(here(r), MAIN, how); }
  // A version of its own (no change to go with it): its branch is dropped too.
  stopAt(r, 'exit 1'); assert.notEqual(r.release('--bump').status, 0); assert.deepEqual(here(r), MAIN); assert.equal(r.git('branch --list "release/*"'), '');
  assert.equal(r.release('--bump', '--on', 'fix-x').status, 0); assert.match(r.git('show origin/fix-x:package.json'), /9\.9\.9/);
});
