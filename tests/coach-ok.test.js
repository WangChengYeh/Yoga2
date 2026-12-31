import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { COACH_LIMITS, coachBudget, coachOk } from './helpers/coach-ok.js';

test('the coach\'s GLB is OK: every rule of docs/COACH_GLB_OK.md that the mesh can answer', async () => {
  const path = process.env.COACH_GLB || 'public/models/luna-v2.glb';
  const rows = coachOk(await loadCharacter(path), readFileSync(path));
  if (!process.env.COACH_GLB) {
    const source = JSON.parse(readFileSync('public/models/luna-source.json', 'utf8'));
    assert.equal(rows.find(r => r.id === 'bytes').value, source.output_bytes);
    assert.equal(rows.find(r => r.id === 'triangles').value, source.triangles);
  }
  const bad = rows.filter(r => !r.ok);
  assert.deepEqual(bad, [], 'rules not met: ' + JSON.stringify(bad));
});

test('issue 2116: download size and triangles are independent inclusive limits', () => {
  const { bytes, triangles } = COACH_LIMITS;
  assert.equal(bytes, 15_000_000);
  const failures = (n, t) => coachBudget(n, t).filter(r => !r.ok).map(r => r.id);
  assert.deepEqual(failures(bytes, triangles), []);
  assert.deepEqual(failures(bytes + 1, triangles), ['bytes']);
  assert.deepEqual(failures(bytes, triangles + 1), ['triangles']);
  assert.deepEqual(failures(bytes + 1, triangles + 1), ['bytes', 'triangles']);
});
