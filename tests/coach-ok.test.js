import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { coachOk } from './helpers/coach-ok.js';

test('the coach\'s GLB is OK: every rule of docs/COACH_GLB_OK.md that the mesh can answer', async () => {
  const bad = coachOk(await loadCharacter(process.env.COACH_GLB || undefined)).filter(r => !r.ok);
  assert.deepEqual(bad, [], 'rules not met: ' + JSON.stringify(bad));
});
