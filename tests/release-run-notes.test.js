// issues 1666, 1779, 1780 second look: scripts/release.sh run from start to end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo } from './helpers/release-repo.js';

test('issue 1891: results others wrote in the release text while the apps were built stay there', () => {
  const r = repo(); assert.equal(r.release('--publish', '--web').status, 0);
  r.put('someone', '- Android 手機自我測試：通過（37 項）');
  const out = r.release('--publish', '--skip-qa').stdout, body = r.body();
  assert.match(body, /- Android 手機自我測試：通過（37 項）/, out); assert.match(body, /- Mac App 自我測試：由 Agent 3 跑（RULES 15）/); assert.match(body, /- Windows（x64）：建置失敗，稍後補上/); assert.match(body, /- 單元測試：/);
  assert.ok(body.indexOf('Mac App 自我測試') < body.indexOf('### 補充'), 'in its own part');
  // GitHub does not answer: the builds go on, and what is missing is said at the end.
  r.put('down', ''); const down = r.release('--publish', '--skip-qa');
  assert.notEqual(down.status, 0); assert.match(down.stdout, /put them in by hand:[\s\S]*Mac App 自我測試：由 Agent 3 跑（RULES 15）[\s\S]*release-notes/); assert.equal(r.body(), body);
});
