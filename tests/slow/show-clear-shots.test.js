// 鏡頭：關卡的表演 (docs/RULES.md 「基本檢查」), without a browser: each level's show from its first second to its last, upright and on its side, for every coach: nothing of the place before the coach.
// A minute or two, so it runs after the merge (tests/slow); the seconds that were wrong once are asked in every pull request: tests/show-clear-shots.test.js. The full test looks in the App itself
// (scripts/screen-pictures.mjs --in-the-way); the measure and its judge are the same two files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../../src/levels/index.js';
import { SIZES, sightOf } from '../helpers/show-sight.js';

const shows = [...new Set(LEVELS.map(l => l.show).filter(Boolean))].filter(id => id !== 'nightclub'); // the songs' shots have their own test: tests/mv-clear-shots.test.js
const COACHES = [['luna', 'public/models/luna-v2.glb'], ['orange', 'public/coaches/orange.glb'], ['man', 'public/coaches/man.glb'], ['da-fei-yu', 'public/coaches/da-fei-yu.glb']];
for (const id of shows) test(`issue 3068: nothing of the place stands before the coach in the show ${id}`, async () => {
  const { default: show } = await import(`../../src/shows/${id}.js`), times = Array.from({ length: Math.ceil(show.seconds) }, (_, s) => Math.min(s + .5, show.seconds - .05)), seen = [];
  for (const [who, path] of COACHES) {
    const look = await sightOf(path, show);
    for (const size of Object.keys(SIZES)) for (const { s, faults } of await look(size, times)) if (faults.length) seen.push(`${who}, ${size}, ${s} s: ${faults.join()}`);
  }
  assert.deepEqual(seen, []);
});
