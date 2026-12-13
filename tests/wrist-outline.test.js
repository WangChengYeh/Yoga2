import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { wristNotches } from './helpers/wrist.js';

test('issues 483, 491: no notch in either wrist\'s outline (thumb side or any other)', async () => {
  const notches = wristNotches(await loadCharacter(process.env.WRIST_GLB || undefined));
  for (const side of ['Left', 'Right']) assert.ok(notches[side].mm < 4, `${side} wrist: ${JSON.stringify(notches[side])} (mm in, cm along the arm, degrees from the thumb)`);
});
