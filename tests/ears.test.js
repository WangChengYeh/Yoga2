import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { earSpread } from './helpers/ears.js';

test('「正面的耳朵不夠漂亮」: the ears stay close to the head (width over the ears under 1.13 of the face in front; it was 1.15)', async () => {
  const s = earSpread(await loadCharacter(process.env.EARS_GLB || undefined));
  assert.ok(s < 1.13, `ear spread ${s}`);
});
