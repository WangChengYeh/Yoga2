import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { bellyDepth } from './helpers/belly.js';

test('the belly is slimmer: front to back at the waist under 11.5 % of her height (it was 13.1 %)', async () => {
  const d = bellyDepth(await loadCharacter(process.env.BELLY_GLB || undefined));
  assert.ok(d < 0.115, `belly depth ${d} of her height`);
});
