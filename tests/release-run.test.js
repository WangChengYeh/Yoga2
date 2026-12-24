// issues 1666, 1779, 1780 second look: scripts/release.sh run from start to end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';

test('issue 1891: release.sh run again after GitHub failed to make the release goes on with the tag that is there', () => {
  const r = repo(); r.put('create-fails', '');
  assert.notEqual(r.release('--publish', '--web').status, 0); assert.ok(r.git('tag').includes('v9.9.9'));
  const again = r.release('--publish', '--web');
  assert.equal(again.status, 0, again.stdout + again.stderr); assert.match(r.body(), /給人看的一句/); assert.match(r.body(), /只更新網頁/);
  // A tag left on another commit is not used: it says what to do.
  const other = repo(); other.git('tag -a v9.9.9 -m x'); other.git('commit -q --allow-empty -m two'); other.git('push -q');
  const stopped = other.release('--publish', '--web'); assert.notEqual(stopped.status, 0); assert.match(stopped.stdout, /git tag -d v9\.9\.9/); assert.ok(!existsSync(join(other.hub, 'body')));
});
