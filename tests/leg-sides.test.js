// Her legs from the front, the whole of their outline, beside real women's (ChengYeh, 2026-12-29: 「整個外形要全部跟真人比對過，不能一個點一個點修」), and no real
// woman marked by it: the limits hold for every outline read off a photograph (docs/REAL_BODY.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCharacter } from './helpers/character.js';
import { BENDS, BENT_WAITING, bentBody, inThigh, legLines, waitingFor, whose } from './helpers/bent-body.js';
import { OUTLINES, ringOf } from './helpers/real-outlines.js';
import { PHOTOS } from './helpers/real-photos.js';

const LUNA = 'public/models/luna-v2.glb', hi = (id) => BENDS.find((b) => b.id === id).hi;
// Bent once for all of the tests below: in the App and with the GLB's own skin alone; none of her lines is let wait here.
const app = bentBody(await loadCharacter(LUNA)), plain = bentBody(await loadCharacter(LUNA), { easeSkin: false });

test('issue 2949: no real woman is marked: every outline read off a photograph is within every limit it can be held to', () => {
  const seen = { 'hip-dent': [], 'hip-hump': [], 'knee-inside': [], 'crotch-lump': [] };
  for (const [name, o] of Object.entries(OUTLINES)) { assert.ok(PHOTOS[o.photo], name); const ring = ringOf(o), legs = [o.joints.right, o.joints.left];
    for (const l of legLines(ring, legs)) { if (l.dent !== undefined) seen['hip-dent'].push(l.dent); if (l.hump !== undefined) seen['hip-hump'].push(l.hump); if (l.inside !== undefined) seen['knee-inside'].push(l.inside); }
    if (name !== 'tree') seen['crotch-lump'].push(...inThigh(ring, legs.map((l) => l[1]))); }
  for (const [id, values] of Object.entries(seen)) { assert.ok(values.length >= 3, `${id}: ${values.length}`); for (const v of values) assert.ok(v <= hi(id), `${id}: a real woman has ${v.toFixed(1)}, ${hi(id)} is let through`); }
  for (const id of ['hip-dent', 'hip-hump', 'knee-inside']) assert.deepEqual(seen[id].map(Math.round).sort((a, b) => b - a), [...BENDS.find((b) => b.id === id).real], `${id}: the numbers in BENDS are the ones measured here`);
});

test('issue 2949: a notch cut into a real woman\'s outer hip is marked, and so is a step inside her knee', () => {
  const { joints, ring } = OUTLINES['warrior-2'], legs = [joints.right, joints.left], real = ringOf({ ring });
  const push = (at, by, wide = 45) => real.map(([x, y]) => { const f = Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2) / 2 / wide ** 2); return [x + by[0] * f, y + by[1] * f]; });
  const [hip, knee] = joints.right, way = [knee[0] - hip[0], knee[1] - hip[1]], long = Math.hypot(...way), out = [way[1] / long, -way[0] / long].map((v) => v * -1), top = [hip[0] + way[0] * .15 + out[0] * -85, hip[1] + way[1] * .15 + out[1] * -85], dents = (r) => legLines(r, legs)[0].dent;
  assert.ok(dents(real) < hi('hip-dent')); assert.ok(Math.max(dents(push(top, out.map((v) => v * 40))), dents(push([hip[0] + way[0] * .15 + out[0] * 85, hip[1] + way[1] * .15 + out[1] * 85], out.map((v) => v * -40)))) > hi('hip-dent'));
  const humped = (by) => legLines(push([hip[0] + way[0] * .2 + out[0] * -85, hip[1] + way[1] * .2 + out[1] * -85], out.map((v) => v * -by), 30), legs)[0].hump; assert.ok(humped(0) < hi('hip-hump')); assert.ok(Math.max(humped(40), humped(-40)) > hi('hip-hump'), `${humped(40)} ${humped(-40)}`);
  const inside = joints.left[1], bumped = (by) => legLines(push([inside[0] - 92, inside[1] - 9], [-by * .84, -by * .55], 25), legs)[1].inside; assert.ok(bumped(0) < hi('knee-inside')); assert.ok(bumped(35) > hi('knee-inside'), `${bumped(35)}`);
});

test('issue 2949: bent with the GLB\'s own skin alone, Luna has the lump and the dent; in the App neither, and what is left is the model\'s', () => {
  const of = (rows, id) => rows.find((r) => r.id === id);
  for (const id of ['crotch-lump', 'hip-dent']) { assert.equal(of(app, id).state, 'ok', id); assert.equal(of(plain, id).state, 'FAIL', id); }
  assert.equal(of(app, 'hip-hump').state, 'ok'); // the first two ways of evening it left one of 43 mm
  const left = whose(app, plain); assert.deepEqual(left.map((w) => w.id).sort(), Object.keys(BENT_WAITING).sort()); for (const w of left) assert.equal(w.by, 'model', w.id);
});

test('issue 2949: only the Luna of today\'s file may wait; the same faults in a new GLB are not let through', () => {
  const file = readFileSync(LUNA), other = Buffer.from(file); other[other.length - 1] ^= 1; assert.deepEqual(waitingFor(other), {});
  assert.deepEqual(app.filter((r) => r.state === 'FAIL').map((r) => r.id).sort(), Object.keys(BENT_WAITING).sort());
});
