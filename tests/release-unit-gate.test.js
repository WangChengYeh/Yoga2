// issue 1779: release.sh's unit-test gate only looked for 「# fail 0」 in the summary, so a file cancelled in the parallel run that
// failed again alone went through, and the pipeline's status was tee's. Its step 3 is run here with a stand-in npm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tempDir } from './helpers/temp-dir.js';

const script = readFileSync(new URL('../scripts/release.sh', import.meta.url), 'utf8');
const step3 = script.slice(script.indexOf('step "3. Unit tests"\n') + 'step "3. Unit tests"\n'.length, script.indexOf('step "4. Web build"'));

function gate(output, status, before = '', gh = 'exit 1') {
  const dir = tempDir('yoga2-gate-'), bin = join(dir, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\ncat <<'X'\n${output}\nX\nexit ${status}\n`); chmodSync(join(bin, 'npm'), 0o755);
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${gh}\n`); chmodSync(join(bin, 'gh'), 0o755);
  return spawnSync('sh', ['-c', `set -e\nOUT=${dir}\n${before}\n${step3}\necho through`], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8' });
}

test('issue 1779: release.sh step 3 stops when npm test fails, even with 「# fail 0」 in the first summary', () => {
  assert.ok(step3.includes('npm test'), 'step 3 found');
  const cancelled = gate('# tests 900\n# pass 899\n# fail 0\n# cancelled 1\nnot ok 1 - tests/x.test.js\n# still too slow, or failed', 1);
  assert.notEqual(cancelled.status, 0); assert.doesNotMatch(cancelled.stdout, /through/);
  const failed = gate('# tests 900\n# pass 899\n# fail 1', 1);
  assert.notEqual(failed.status, 0);
});

test('issue 1779: release.sh step 3 lets a passing run through and keeps the summary for the notes', () => {
  const ok = gate('# tests 900\n# pass 900\n# fail 0\n# all right alone', 0);
  assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /# pass 900[\s\S]*through/);
});

test('issue 1779: a web release does not run again what GitHub passed on the pull request; without that answer, and for apps, the tests run here', () => {
  const passed = 'case "$1" in api) echo 12 ;; pr) echo yes ;; esac', red = '# tests 9\n# fail 1', web = 'WEB=1\nPUBLISH=1';
  const ok = gate(red, 1, web, passed); assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /pull request 12[\s\S]*through/); // npm would have failed: it was not asked
  assert.notEqual(gate(red, 1, web, 'case "$1" in api) echo 12 ;; esac').status, 0, 'a part did not pass'); assert.notEqual(gate(red, 1, web).status, 0, 'GitHub does not answer'); assert.notEqual(gate(red, 1, 'PUBLISH=1', passed).status, 0, 'the apps');
});
