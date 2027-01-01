import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('issue 3112: Curve report checks both GLBs, render and measurement identities, and the target format', t => {
  const dir = mkdtempSync(join(tmpdir(), 'curve-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'before'));
  const save = (file, value) => writeFileSync(join(dir, file), JSON.stringify(value));
  const run = () => spawnSync(process.execPath, [fileURLToPath(new URL('./curve-report.mjs', import.meta.url)), dir], { encoding: 'utf8' });
  const bust = {};
  for (const name of ['before', 'current']) {
    const prefix = name === 'before' ? 'before/' : '';
    save(name + '.glb', name);
    const sha256 = createHash('sha256').update(JSON.stringify(name)).digest('hex');
    for (const file of ['glb.json','curve.json']) save(prefix + file, { sha256 });
    bust[name] = { sha256, sides: { 左: { abdomen_angle: 0 }, 右: { abdomen_angle: 0 } } };
  }
  save('body.json', { bust });
  save('target.png', 'bad');
  assert.match(run().stderr, /Expected|89504e470d0a1a0a/);
  save('body.json', { bust: { ...bust, current: bust.before } });
  assert.match(run().stderr, /measure.py/);
  save('before/curve.json', bust.current);
  assert.match(run().stderr, /views.cjs/);
  save('before/curve.json', bust.before);
  save('current.glb', 'modified after the render');
  assert.match(run().stderr, /views.cjs/);
});
