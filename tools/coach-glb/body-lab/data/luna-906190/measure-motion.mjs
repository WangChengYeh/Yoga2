// Run in the Yoga2 root with the two GLBs in before/after order.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadCharacter } from '../../../../../tests/helpers/character.js';
import { bentBody } from '../../../../../tests/helpers/bent-body.js';

const files = process.argv.slice(2);
const expected = [
  'f19fcfaa1198621b602864eb5bd65cd850d980e704d8701958b3b93e0926492b',
  '1a09562ef3080693ffe82b93fac52981761d72b1978bc9aacca13b341451f02f',
];
if (files.length !== 2) throw Error('Pass before.glb and after.glb');
const runs = [];
for (const [i, file] of files.entries()) {
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== expected[i])
    throw Error('Unexpected GLB in position ' + (i + 1));
  const places = {};
  bentBody(await loadCharacter(file), { places });
  runs.push(places);
}
console.log('pose,time_s,side,metric,unit,before,after,source');
for (const [key, before] of Object.entries(runs[0])) {
  const [metric, side, hold] = key.split('｜');
  const [pose, time] = hold.split(' ');
  if (!['y1-tree','y1-warrior-2','y1-triangle'].includes(pose) ||
      !['hip-dent','hip-knob','hip-hump'].includes(metric)) continue;
  const after = runs[1][key];
  if (!Number.isFinite(after)) throw Error(key);
  console.log([pose,time,side,metric,metric === 'hip-dent' ? '%' : 'mm',before,after,'LUNA'].join(','));
}
