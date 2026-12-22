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
