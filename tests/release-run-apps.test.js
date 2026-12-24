// issues 1666, 1779, 1780 second look: scripts/release.sh run from start to end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo } from './helpers/release-repo.js';

test('issue 1891: the apps of a release are built from its own commit: main moved on stops, the tag checked out goes on', () => {
  const r = repo(); assert.equal(r.release('--publish', '--web').status, 0);
  r.git('commit -q --allow-empty -m "merged after the release"'); r.git('push -q');
  const moved = r.release('--publish', '--skip-qa');
  assert.notEqual(moved.status, 0); assert.match(moved.stdout, /v9\.9\.9 is out already[\s\S]*git checkout v9\.9\.9/); assert.doesNotMatch(r.calls(), /release upload/);
  r.git('checkout -q v9.9.9');
  const apps = r.release('--publish', '--skip-qa');
  assert.match(apps.stdout, /uploaded: .*mac\.zip/, apps.stdout + apps.stderr); assert.doesNotMatch(r.body(), /只更新網頁/, 'the apps are there now');
});
