import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { slimness } from './helpers/slim.js';

test('goal 「把她變成20歲」: hips and calves are slim (shares of her height)', async () => {
  const s = slimness(await loadCharacter(process.env.SLIM_GLB || undefined));
  assert.ok(s.hips < 0.215 && s.calf < 0.053, JSON.stringify(s));
});
