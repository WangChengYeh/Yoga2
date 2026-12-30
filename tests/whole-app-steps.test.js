// #1648: on main, the whole-app check stopped at its first step (test:slow, red from v0.19.76), so the six checks after it
// (Windows .NET, settings layout, building API, coach render, pose sheet, pose photo) had no result for over a day. Each
// step after test:slow now runs when one before it failed: only a cancel or a failed build stops them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('issue 1648: every whole-app step after test:slow runs even when one before it failed', () => {
  const yml = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  const job = yml.slice(yml.indexOf('\n  whole-app:'), yml.indexOf('run: npm run test:pose-photo') + 40);
  assert.match(job, /- id: build\n\s+run: npm run build/);
  const steps = job.split('\n      - ').slice(1), at = steps.findIndex((s) => s.startsWith('run: npm run test:slow'));
  assert.ok(at > 0, 'test:slow is a step');
  const after = steps.slice(at + 1);
  assert.ok(after.length >= 10, `the checks after it (${after.length})`);
  for (const s of after) assert.match(s, /\n\s+if: (always\(\)|\$\{\{ !cancelled\(\) && steps\.build\.outcome == 'success' \}\})/, s.split('\n')[0]);
  for (const run of ['RoundGateTest', 'test:settings-layout', 'test:building-api', 'test:coach-render', 'test:pose-sheet', 'test:pose-photo'])
    assert.ok(after.some((s) => s.includes(run) && s.includes('!cancelled()')), run);
});

test('issue 2490: the unit tests have their 4 minutes to themselves; the other checks run beside them, and whole-app waits for both', () => {
  const yml = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  const job = name => yml.split(new RegExp(`\\n  ${name}:\\n`))[1].split(/\n  [\w-]+:\n/)[0], runs = name => [...job(name).matchAll(/run: (npm [^#\n]*)/g)].map(m => m[1].trim());
  assert.deepEqual(runs('units'), ['npm ci', 'npm run check']);
  // Every residue occurs exactly once, and a failure in one shard leaves the others running.
  const parts = job('units').match(/part: \[([^\]]+)\]/)[1].split(',').map(x => x.trim());
  assert.deepEqual(parts, Array.from({ length: 6 }, (_, i) => `'${i + 1}/6'`));
  assert.match(job('units'), /fail-fast: false/);
  assert.match(job('units'), /UNITS_PART: \$\{\{ matrix\.part \}\}/); assert.match(job('build'), /needs: \[units, page\]\n\s+if: always\(\)/); assert.match(job('build'), /test "\$\{\{ needs\.units\.result \}\} \$\{\{ needs\.page\.result \}\}" = "success success"/);
  assert.deepEqual(runs('page'), ['npm ci', 'npm run lint', 'npm run test:report-server', 'npm run build']);
  for (const name of ['units', 'build', 'page']) assert.match(job(name), /timeout-minutes: 4\n/, name);
  assert.match(job('whole-app'), /needs: build\n/);
});

test('issue 2490: the halves of the unit tests are all of them, each file once', () => {
  const src = readFileSync(new URL('../scripts/unit-tests.mjs', import.meta.url), 'utf8'), inPart = new Function(`${src.match(/^function inPart[^\n]*/m)[0]} return inPart;`)();
  const files = Array.from({ length: 11 }, (_, i) => `f${i}`), [a, b] = ['1/2', '2/2'].map(p => files.filter(inPart(p)));
  assert.deepEqual([...a, ...b].sort(), [...files].sort()); assert.ok(Math.abs(a.length - b.length) <= 1); assert.deepEqual(files.filter(inPart(undefined)), files); assert.throws(() => inPart('3/2')); assert.throws(() => inPart('x'));
});
