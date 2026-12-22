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
