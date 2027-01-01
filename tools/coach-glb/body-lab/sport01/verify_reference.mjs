// Run from this checkout after collecting the two J4 clips as in README.md.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const path = 'tools/coach-glb/body-lab/joints/reference.json';
const expected = JSON.parse(execFileSync('git', ['show', 'c5f80140a:' + path]));
for (const [id, count] of [['dunhuang', 900], ['dunhuang-lotus', 2464]]) {
  const { frames, regions } = JSON.parse(readFileSync(join(process.argv[2], id + '.json')));
  assert.equal(frames, count);
  expected.motion[id] = expected.names.map(name => regions[name].peaks);
}
assert.deepEqual(JSON.parse(readFileSync(path)), expected);
console.log('Both J4 dance records matched. Other motion and joint references unchanged.');
