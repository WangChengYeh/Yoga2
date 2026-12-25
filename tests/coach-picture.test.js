// The coaches' small pictures in the Cosplay 館 (public/coaches/<id>.webp) show the coaches as they are now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { COACHES } from '../src/coach/model/coaches.js';

const hash = path => createHash('sha256').update(readFileSync(new URL(`../public/${path}`, import.meta.url))).digest('hex').slice(0, 16);
// A coach's GLB and the picture taken of it: node scripts/coach-picture.mjs <id> takes it anew.
const TAKEN = { luna: ['models/luna-v2.glb', 'b16d72640e31ac01', 'a3d90185cb43d09b'], man: ['coaches/man.glb', '6930b31b614e7ef7', 'ccf7a01e553dccbd'], orange: ['coaches/orange.glb', 'e6ffe8b2a6046452', '71e3becdf299a137'] };
test('issue 2050: each coach\'s picture is of the GLB the app ships: a new GLB, a new picture', () => {
  assert.deepEqual(COACHES.map(c => c.id).sort(), Object.keys(TAKEN).sort());
  for (const [id, [glb, model, picture]] of Object.entries(TAKEN)) { assert.equal(hash(glb), model, `${id}: another GLB: node scripts/coach-picture.mjs ${id}`); assert.equal(hash(`coaches/${COACHES.find(c => c.id === id).picture}`), picture, `${id}: its picture`); }
});
