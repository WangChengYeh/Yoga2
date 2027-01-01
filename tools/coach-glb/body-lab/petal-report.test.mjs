import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('Petal report rejects stale renders or sections before reading pictures', t => {
  const dir = mkdtempSync(join(tmpdir(), 'petal-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const save = (file, value) => writeFileSync(join(dir, file), JSON.stringify(value));
  const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('./petal-report.mjs', import.meta.url)), dir], { encoding: 'utf8' });
  const current = { sha256: 'a'.repeat(64) }, stale = { sha256: 'b'.repeat(64) };
  save('glb.json', current);
  save('body.json', { bust: { current: stale } });
  save('petal.json', stale);
  assert.match(run().stderr, /Rerun views\.cjs with --petal/);
  save('petal.json', current);
  assert.match(run().stderr, /Rerun measure\.py with --compare/);
});
