// A new Luna is held against the one she takes the place of, and her face against real women's depth (ChengYeh, 2026-12-29: 「why check do not work?」: a new GLB with a corner on her
// hip and a flat face went through every check; issue 2949).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { BENDS, bentBody, legLines, WORSE, worse, worseText } from './helpers/bent-body.js';
import { FACE, FACE_WAITING, faceCells, faceDepth, faceWaiting } from './helpers/face-depth.js';
import { recorded } from './helpers/luna-now.js';
import { OUTLINES, ringOf } from './helpers/real-outlines.js';

const LUNA = 'public/models/luna-v2.glb', file = readFileSync(LUNA), now = recorded(), places = {};
bentBody(await loadCharacter(LUNA), { places });

test('issue 2949: the numbers of today\'s Luna are her own, and nothing in her is clearly worse than in the one before', () => {
  assert.equal(now.sha256, createHash('sha256').update(file).digest('hex'), 'a new GLB: run node scripts/bent-body.mjs --write');
  assert.deepEqual(now.worse, []); assert.deepEqual(Object.keys(places).sort(), Object.keys(now.places).sort(), 'run node scripts/bent-body.mjs --write');
  for (const [k, v] of Object.entries(places)) assert.ok(Math.abs(v - now.places[k]) < .5, `${k}: ${now.places[k]} is written, ${v} measured: run node scripts/bent-body.mjs --write`);
});

test('issue 2949: what the Luna of 2026-12-29 (4955395) had got worse is marked, though within every range; what got better or moved a little is not', () => {
  // measured on that GLB, y1-warrior-2 at 54.5 s and y1-triangle at 52 s; the first of each pair is 2e3760e7's, the Luna it was held against
  const at = { 'crotch-lump｜right｜y1-warrior-2 54.5 秒': [1.9, 8.2], 'hip-hump｜right｜y1-triangle 52 秒': [23.7, 29.3], 'hip-dent｜right｜y1-warrior-2 54.5 秒': [14.9, 18.9], 'hip-knob｜left｜y1-warrior-2 54.5 秒': [3.4, 6] };
  const small = { 'hip-hump｜right｜y1-warrior-2 54.5 秒': [29.3, 30], 'hip-corner｜right｜y1-fold 22 秒': [30.8, 13.3], 'crotch-lump｜right｜y1-triangle 52 秒': [11.2, 12] }, side = (i) => Object.fromEntries(Object.entries({ ...at, ...small }).map(([k, v]) => [k, v[i]]));
  for (const [k, [, is]] of Object.entries(at)) { assert.ok(k in now.places, k); const b = BENDS.find((q) => q.id === k.split('｜')[0]); assert.ok(is <= b.hi, k); }
  const got = worse(side(0), side(1)); assert.deepEqual(got.map((w) => `${w.id}｜${w.side}｜${w.where}`).sort(), Object.keys(at).sort()); assert.match(worseText(got[0]), /1\.9 → 8\.2 毫米/);
  assert.deepEqual(worse(places, places), []); for (const id of Object.keys(WORSE)) assert.ok(BENDS.some((b) => b.id === id), id);
});

test('issue 2949: a corner put on a real woman\'s hip, above the joint, is seen by hip-knob and by none of the lines that start at the joint', () => {
  const { joints, ring } = OUTLINES['warrior-2'], legs = [joints.right, joints.left], hip = joints.left[0], real = ringOf({ ring });
  const skin = real.filter(([x, y]) => x > hip[0] && Math.abs(y - hip[1] - 60) < 6).sort((a, b) => b[0] - a[0])[0], with_ = (by) => legLines(real.map(([x, y]) => { const f = by * Math.exp(-((x - skin[0]) ** 2 + (y - skin[1]) ** 2) / 2 / 14 ** 2); return [x + f * .8, y + f * .6]; }), legs)[1];
  const a = with_(0), b = with_(8); assert.ok(b.knob - a.knob > WORSE['hip-knob'], `${a.knob} ${b.knob}`); assert.ok(b.dent - a.dent < WORSE['hip-dent'] && b.hump - a.hump < WORSE['hip-hump'], `${JSON.stringify(a)} ${JSON.stringify(b)}`);
});

test('issue 2949: how deep her face is: every line in range, none waiting; her cheeks as flat as before 761b2cfa are seen, and only her own file may wait', async () => {
  const model = await loadCharacter(LUNA), rows = faceDepth(model, faceWaiting(file)); assert.deepEqual(rows.map((r) => r.id), FACE.map((r) => r.id));
  assert.deepEqual(rows.filter((r) => r.state === 'FAIL').map((r) => faceCells(r).join(' | ')), []); assert.deepEqual(rows.filter((r) => r.state === 'wait').map((r) => r.id).sort(), Object.keys(FACE_WAITING).sort(), 'one in range now: take its line out of FACE_WAITING');
  const other = Buffer.from(file); other[other.length - 1] ^= 1; assert.deepEqual(faceWaiting(other), {}); assert.equal(faceDepth(model).find((r) => r.id === 'cheek').state, 'ok');
  model.traverse((o) => { if (!o.isMesh || !/^(Head|)$/.test(o.material.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i) * 1000 - .9), y = p.getY(i) * 1000; if (y > 1465 && y < 1484 && x > 24 && x < 36 && p.getZ(i) > .04) p.setZ(i, p.getZ(i) + .004); } });
  const cheek = faceDepth(model).find((r) => r.id === 'cheek'); assert.equal(cheek.state, 'FAIL', faceCells(cheek).join(' | '));
  assert.deepEqual(faceDepth(await loadCharacter('public/coaches/man.glb')), []);
});
