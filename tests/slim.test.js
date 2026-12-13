import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { slimness } from './helpers/slim.js';

test('goal 「把她變成20歲」: hips and calves are slim (shares of her height)', async () => {
  const s = slimness(await loadCharacter(process.env.SLIM_GLB || undefined));
  assert.ok(s.hips < 0.215 && s.calf < 0.053, JSON.stringify(s));
});

test('「背部太厚」: the upper back stands under 1.5 % of her height behind the small of the back (it was 3.5 %, then 2.0 %)', async () => {
  const s = slimness(await loadCharacter(process.env.SLIM_GLB || undefined));
  assert.ok(s.back < 0.015, JSON.stringify(s));
});
