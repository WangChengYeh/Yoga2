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
  assert.deepEqual(runs('build'), ['npm ci', 'npm run check']);
  assert.deepEqual(runs('page'), ['npm ci', 'npm run lint', 'npm run test:report-server', 'npm run build']);
  for (const name of ['build', 'page']) assert.match(job(name), /timeout-minutes: 4\n/, name);
  assert.match(job('whole-app'), /needs: \[build, page\]/);
});
