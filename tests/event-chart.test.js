import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Every issue gets an event chart drawn from its debug bundle (CLAUDE.md 「Issue」).
test('event chart: a bundle becomes one picture, repeats folded, the kill and its last step kept', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'chart-')), 'c.png');
  let said;
  try { said = execFileSync('python3', ['-I', 'scripts/event-chart.py', 'tests/fixtures/event-bundle', '-o', out], { encoding: 'utf8' }); }
  catch (error) { if (/No module named 'PIL'/.test(String(error.stderr))) return; throw error; }
  assert.match(said, /: 5 events/); // speech ×2 folded; kill, its last step, AI model, course
  assert.ok(statSync(out).size > 5000);
});
