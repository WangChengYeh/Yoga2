// #1600 「不理會減少動態效果」: one module reads it; the camera cuts, the taxi is quicker, the page's animations end at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reducedMotion, QUICKER } from '../src/devices/display/motion.js';

test('reducedMotion reads prefers-reduced-motion and is false without it', () => {
  assert.equal(reducedMotion({ matchMedia: q => ({ matches: /reduce/.test(q) }) }), true);
  assert.equal(reducedMotion({ matchMedia: () => ({ matches: false }) }), false);
  assert.equal(reducedMotion({}), false);
  assert.ok(QUICKER > 1);
});

test('the camera, the taxi and the page follow it', () => {
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(read('src/coach/roam/play-mode.js'), /glide = reducedMotion\(\) \? null :/);
  // The door of a level, the show giving way to the lesson, a kitten looked at (issue 2150).
  assert.match(read('src/flow/level-door.js'), /c = reducedMotion\(\) \? 1 :/); assert.match(read('src/coach/show/player.js'), /start: reducedMotion\(\) \? -Infinity : now\(\)/); assert.match(read('src/coach/roam/kitten-look.js'), /k = reducedMotion\(\) \? 1 : ease/);
  const taxi = read('src/coach/roam/taxi-ride.js');
  assert.equal((taxi.match(/\* pace\(\)/g) || []).length, 4); assert.match(taxi, /RIDE\.halt \/ pace\(\)/);
  assert.match(read('src/style.css'), /@media\(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation-duration:\.01ms!important/);
});
