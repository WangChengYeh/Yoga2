import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function job(steps) {
  const out = mkdtempSync(join(tmpdir(), 'yoga2-reader-')), file = join(out, 'result.json');
  try {
    const args = ['--import', './tests/helpers/outfit-reader.mjs', 'scripts/outfit-job.mjs', 'public/coaches/luna-ref.jpg', out, 'luna'];
    if (steps.glb) args.push('--glb', join(out, 'coach.glb'));
    const run = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 4000, env: { ...process.env, OUTFIT_TEST: JSON.stringify(steps) } });
    const reads = [...run.stderr.matchAll(/^read (\w+) (\d+)$/gm)].map(([, kind, ms]) => [kind, Number(ms)]);
    return { ...run, reads, result: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null };
  } finally { rmSync(out, { recursive: true, force: true }); }
}

function failed(run) {
  assert.equal(run.status, 1, run.stderr);
  assert.doesNotMatch(run.stdout, /JOB_OK/);
  assert.match(run.stdout, /^JOB_FAIL host /m);
  assert.equal(run.result, null);
}

test('issue 2153: one garment timing out twice cannot produce JOB_OK, even after the other succeeded', () => {
  for (const kind of ['top', 'bottom']) {
    const run = job({ [kind]: ['timeout', 'timeout'] });
    failed(run);
    assert.deepEqual(run.reads.map(([k]) => k), kind === 'top' ? ['top', 'top'] : ['top', 'bottom', 'bottom']);
    assert.match(run.stdout, new RegExp(`OUTFIT_READ ${kind} 2 [0-9.]+s timeout`));
  }
});

test('issue 2153: a transient timeout or program error retries only that garment', () => {
  const run = job({ top: ['timeout'], bottom: ['crash'] });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /JOB_OK top bottom\s*$/);
  assert.deepEqual(run.reads.map(([k]) => k), ['top', 'top', 'bottom', 'bottom']);
  assert.ok(run.result.top.picture && run.result.bottom.picture);
});

test('issue 2153: only an explicit absence is a valid one-piece outfit', () => {
  for (const [absent, worn] of [['top', 'bottom'], ['bottom', 'top']]) {
    const run = job({ [absent]: ['absent'] });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout.trim().split('\n').at(-1), `JOB_OK ${worn}`);
    assert.equal(run.reads.length, 2);
    assert.ok(run.result[worn].picture && !run.result[absent]);
  }
  const bare = job({ top: ['absent'], bottom: ['absent'] });
  assert.equal(bare.status, 1);
  assert.match(bare.stdout, /^JOB_FAIL clothes /m);
});

test('issue 2153: a signal, bad exit or leftover image cannot mask a failed read', () => {
  failed(job({ bottom: ['crash', 'signal'] }));
  failed(job({ bottom: ['badExit', 'missing'] }));
  failed(job({ top: ['invalid', 'invalid'] }));
});

test('issue 2153: a GLB bake out of time closes the browser and cannot report success', () => {
  const run = job({ glb: true, elapsed: 418_900 });
  failed(run);
  assert.match(run.stderr, /closed test-chrome/);
});

test('issue 2153: a retry shares the host deadline with all earlier work', () => {
  const run = job({ elapsed: 240_000, top: ['timeout'], bottom: ['timeout'] });
  failed(run);
  const [[kind, first], [retry, left]] = run.reads;
  assert.equal(kind, 'top');
  assert.equal(retry, 'top');
  assert.equal(first, 150_000);
  assert.ok(left > 0 && 240_000 + first + left <= 420_000);
  assert.equal(run.reads[2][1], left);
  assert.equal(run.reads.length, 3); // no unbounded timeout=0 once the budget is gone
});
