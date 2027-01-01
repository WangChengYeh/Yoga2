// Rebuild the overlapping motion data and original neck depths from J4.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { loadCharacter } from '../../../../tests/helpers/character.js';
import { LUNA_BEND } from '../../../../src/coach/lesson/luna-bend-data.js';
const file = process.argv[2];
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), '7b394136313f0ca6d356ad434a863bfd94f04ca2c14d2db8413b1bb539557553');
const mesh = (await loadCharacter(file)).getObjectByName('base').geometry.attributes;
const rows = JSON.parse(readFileSync('public/coaches/luna-petal.json'));
const patch = {};
for (const key of ['position', 'normal']) {
  const bytes = Buffer.from(LUNA_BEND[key].at, 'base64');
  const at = new Set(new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2));
  patch[key] = rows.filter(([i])=>at.has(i)).map(([i])=>[i,...mesh[key].array.slice(3*i,3*i+3)]);
}
writeFileSync('src/coach/lesson/sport01-bind.js','// J4 neutral values shared by the bend correction and Petal shape.\nexport const SPORT_BIND = '+JSON.stringify(patch)+';\n');
const neck = rows.filter(([i])=>mesh.position.getY(i)>=1.305).map(([i])=>[i,mesh.position.getZ(i)]);
writeFileSync('tests/helpers/sport01-neck.json',JSON.stringify(Object.fromEntries(neck))+'\n');
