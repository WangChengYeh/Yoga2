// The Luna in the app, and every coach added to public/coaches, part by part beside real women (docs/REAL_BODY.md, issue 2941). COACH_GLB=<path> measures another GLB in Luna's place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { cells, comparable, PARTS, realBody } from './helpers/real-body.js';

const coaches = [process.env.COACH_GLB || 'public/models/luna-v2.glb', ...readdirSync('public/coaches').filter((f) => f.endsWith('.glb')).map((f) => 'public/coaches/' + f)].filter(comparable);
const failing = (rows) => rows.filter((r) => r.state === 'FAIL').map((r) => `${r.id}: ${cells(r).slice(2).join(' | ')}`);

for (const path of coaches) test(`issue 2941: ${path}: no part is outside the range of real women, apart from those known and waiting for the fix`, async () => {
  const rows = realBody(await loadCharacter(path));
  assert.deepEqual(rows.map((r) => r.id), PARTS.map((p) => p.id));
  assert.deepEqual(rows.filter((r) => r.state === 'none').map((r) => r.id), []);
  assert.deepEqual(failing(rows), []);
});
