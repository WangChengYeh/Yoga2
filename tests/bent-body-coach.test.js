// The outline of the coach in the app beside real women, standing and at the hold of every movement (docs/REAL_BODY.md). A file of its own for its time:
// all 39 holds take 2 to 3 s. COACH_GLB=<path> measures another GLB in Luna's place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { readFileSync } from 'node:fs';
import { BENDS, BENT_WAITING, bentBody, bentCells, waitingFor } from './helpers/bent-body.js';

test('issue 2945: the coach in the app: nothing is further out than what is known and waiting for the fix', async () => {
  const path = process.env.COACH_GLB || 'public/models/luna-v2.glb', rows = bentBody(await loadCharacter(path), { waiting: waitingFor(readFileSync(path)) });
  assert.deepEqual(rows.map((r) => r.id), BENDS.map((b) => b.id)); assert.deepEqual(rows.filter((r) => r.state === 'FAIL' || r.state === 'none').map((r) => bentCells(r).join(' | ')), []);
  // what is let through as known is there because it is outside the range today: once a new GLB is inside, its line in BENT_WAITING goes
  if (!process.env.COACH_GLB) assert.deepEqual(rows.filter((r) => r.state === 'wait').map((r) => r.id).sort(), Object.keys(BENT_WAITING).sort());
});
