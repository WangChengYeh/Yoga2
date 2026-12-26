// issues 1666, 1891: the release scripts stopped half-way and run again with the same command (docs/RULES.md 「工作方式」 16), from start to
// end in a repository of their own (helpers/release-repo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from './helpers/release-repo.js';

test('issue 1891: merge-release.sh stopped after the merge goes on to publish when it is run again, also with a building merged meanwhile', () => {
  const r = repo({ at: '9.9.8', change: true }), subjects = () => r.git('log --format=%s origin/main').split('\n'); r.put('test-fails', '');
  const first = r.merge(); assert.match(first.stdout, /REL_FAIL publish/, first.stdout + first.stderr); assert.equal(subjects()[0], 'squash');
  writeFileSync(join(r.work, 'src/buildings/b.js'), '2'); r.git('add -A'); r.git('commit -qm building'); r.git('push -q');
  const again = r.merge(); assert.match(again.stdout, /REL_LIVE 9\.9\.9/, again.stdout + again.stderr); assert.match(r.body(), /給人看的一句/);
  assert.deepEqual(subjects(), ['building', 'squash', 'one'], 'nothing of its own on main'); assert.equal(r.git('ls-remote --heads origin').split('\n').length, 1, 'the branch is not made again');
  assert.equal(r.git('rev-parse HEAD'), r.git('rev-parse origin/main')); assert.equal(r.git('rev-list -n1 v9.9.9'), r.git('rev-parse main'));
  // Once more, with main gone on: it is out, nothing is published twice.
  r.git('commit -q --allow-empty -m later'); r.git('push -q'); assert.match(r.merge().stdout, /REL_LIVE/); assert.equal(r.calls().match(/release create/g).length, 1);
});
