// The coach's knees and calves beside real women, standing and at the hold of every movement (docs/REAL_BODY.md). COACH_GLB=<path> measures another GLB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { BENDS, BENT_WAITING, bentBody, bentCells, corner } from './helpers/bent-body.js';
import { PHOTOS } from './helpers/real-photos.js';

const by = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
// a knee as an outline: a round front of this radius (mm) between two straight sides, bent 110 degrees, or the same with the round made of n straight pieces
const knee = (radius, n = 60) => { const T = 55 * Math.PI / 180, arc = Array.from({ length: n + 1 }, (_, i) => { const a = -T + 2 * T * i / n; return [radius * Math.cos(a), radius * Math.sin(a)]; }), end = (s) => [radius * Math.cos(T) - 200 * Math.sin(T), s * (radius * Math.sin(T) + 200 * Math.cos(T))], p = [end(-1), ...arc, end(1)], out = [];
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < d; s++) out.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]); } return out; };

test('issue 2945: the coach in the app: nothing is further out than what is known and waiting for the fix', async () => {
  const rows = bentBody(await loadCharacter(process.env.COACH_GLB || 'public/models/luna-v2.glb'));
  assert.deepEqual(rows.map((r) => r.id), BENDS.map((b) => b.id)); assert.deepEqual(rows.filter((r) => r.state === 'FAIL' || r.state === 'none').map((r) => bentCells(r).join(' | ')), []);
  // what is let through as known is there because it is outside the range today: once a new GLB is inside, its line in BENT_WAITING goes
  if (!process.env.COACH_GLB) assert.deepEqual(rows.filter((r) => r.state === 'wait').map((r) => r.id).sort(), Object.keys(BENT_WAITING).sort());
});

test('issue 2945: a calf made to stick out more fails, a flatter one passes', async () => {
  const calf = async (scale) => { const model = await loadCharacter('public/models/luna-v2.glb'); let body; model.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'Body') body = o; }); const p = body.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > .18 && y < .46 && p.getZ(i) < -.04) p.setZ(i, -.04 + (p.getZ(i) + .04) * (1 + (scale - 1) * Math.sin((y - .18) / .28 * Math.PI))); } return model; };
  assert.equal(by(bentBody(await calf(1.25), { bent: false }))['calf-bulge'].state, 'FAIL'); assert.equal(by(bentBody(await calf(.85), { waiting: {}, bent: false }))['calf-bulge'].state, 'ok');
});

test('issue 2945: a round bent knee is within the range, the same knee made of a few straight pieces is not', () => {
  const hi = BENDS.find((b) => b.id === 'knee-corner').hi, round = corner(knee(45)).deg, pieces = corner(knee(45, 3)).deg;
  assert.ok(round <= hi, `round: ${round}`); assert.ok(pieces > hi, `pieces: ${pieces}`);
});

test('issue 2945: docs/REAL_BODY.md has every line with its numbers, and the photograph of each with where it came from', () => {
  const doc = readFileSync('docs/REAL_BODY.md', 'utf8'); for (const b of BENDS) { assert.ok(b.hi >= Math.max(...b.real), b.id); assert.ok(PHOTOS[b.photo], b.id); assert.ok(doc.includes(b.what) && doc.includes(b.real.join('、')), `${b.id}: run node scripts/bent-body.mjs --write`); }
  for (const p of Object.values(PHOTOS)) { assert.match(p.drive, /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/view$/); assert.ok(doc.includes(p.drive) && doc.includes(p.page), `${p.file} is not in docs/REAL_BODY.md`); }
});
