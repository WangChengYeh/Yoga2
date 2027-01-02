// The coaches' small pictures in the Cosplay 館 (public/coaches/<id>.webp) show the coaches as they are now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COACHES } from '../src/coach/model/coaches.js';

const hash = path => createHash('sha256').update(readFileSync(new URL(`../public/${path}`, import.meta.url))).digest('hex').slice(0, 16);
// A coach's GLB and the picture taken of it: node scripts/coach-picture.mjs <id> takes it anew.
const TAKEN = { luna: ['models/luna-v2.glb', '2ad40be112cbed6d', '298211abc417be4b'], man: ['coaches/man.glb', 'e7784fe1129f778e', '1d11943d44dd9f50'], orange: ['coaches/orange.glb', 'ab39a7a3241a771e', 'ab040c1ff98bc5b0'], 'da-fei-yu': ['coaches/da-fei-yu.glb', '568cfe58e5d2654e', '48dd6fe1fde3d6d2'] };
test('issue 2050: each coach\'s picture is of the GLB the app ships: a new GLB, a new picture', () => {
  assert.deepEqual(COACHES.map(c => c.id).sort(), Object.keys(TAKEN).sort());
  for (const [id, [glb, model, picture]] of Object.entries(TAKEN)) { assert.equal(hash(glb), model, `${id}: another GLB: node scripts/coach-picture.mjs ${id}`); assert.equal(hash(`coaches/${COACHES.find(c => c.id === id).picture}`), picture, `${id}: its picture`); }
});
