// An iPhone's browser has a small stack: f(...list) with one entry for each point of the skin throws there, and never on a computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter } from './helpers/character.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { ALL_LESSONS } from '../src/courses/index.js';

const MOST = 5000; // of arguments in one call; the skin has tens of thousands of points
for (const [name, path] of [['Luna'], ['阿中', 'public/coaches/man.glb'], ['阿橘', 'public/coaches/orange.glb']]) test(`issue 2112: ${name} is made ready without a call that hands over the whole skin at once (an iPhone's stack)`, async () => {
  const model = await loadCharacter(path), kept = [[Math, 'min'], [Math, 'max'], [Array.prototype, 'push']].map(([on, key]) => [on, key, on[key]]);
  const few = (key, f) => function (...a) { if (a.length > MOST) throw new RangeError(`${key} with ${a.length} arguments`); return f.apply(this, a); };
  for (const [on, key, f] of kept) Object.defineProperty(on, key, { value: few(key, f), configurable: true, writable: true, enumerable: false });
  try { const pose = prepareStandingCoach(model); for (const id of ['y1-tree', 'y1-child']) pose(5, id, ALL_LESSONS[id].motion(5)); }
  finally { for (const [on, key, f] of kept) Object.defineProperty(on, key, { value: f, configurable: true, writable: true, enumerable: false }); }
});
