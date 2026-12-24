// issues 1666, 1891: the release scripts stopped half-way and run again with the same command (docs/RULES.md 「工作方式」 16), from start to
// end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { repo } from './helpers/release-repo.js';

test('issue 1891: a tag that is on GitHub but not here is taken as it is', () => {
  const r = repo(); r.put('create-fails', ''); assert.notEqual(r.release('--publish', '--web').status, 0); const tag = r.git('rev-parse v9.9.9');
  r.git('tag -d v9.9.9'); const again = r.release('--publish', '--web');
  assert.equal(again.status, 0, again.stdout + again.stderr); assert.match(again.stdout, /v9\.9\.9 is on GitHub already/); assert.equal(r.git('rev-parse v9.9.9'), tag, 'the very one'); assert.match(r.body(), /給人看的一句/);
});
