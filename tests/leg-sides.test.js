// Her legs from the front, the whole of their outline, beside real women's (ChengYeh, 2026-12-29: 「整個外形要全部跟真人比對過，不能一個點一個點修」), and no real
// woman marked by it: the limits hold for every outline read off a photograph (docs/REAL_BODY.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { BENDS, BENT_WAITING, bentBody, bentCoach, holds, inThigh, legLines, waitingFor, whose } from './helpers/bent-body.js';
import { hemJag, hemLines } from './helpers/hem-line.js';
import { OUTLINES, ringOf } from './helpers/real-outlines.js';
import { PHOTOS } from './helpers/real-photos.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const LUNA = 'public/models/luna-v2.glb', hi = (id) => BENDS.find((b) => b.id === id).hi;
const body = (model) => { let b; model.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === 'Body') b = o; }); return b; };

test('issue 2949: no real woman is marked: every outline read off a photograph is within every limit it can be held to', () => {
  const seen = { 'hip-dent': [], 'knee-inside': [], 'crotch-lump': [] };
  for (const [name, o] of Object.entries(OUTLINES)) { assert.ok(PHOTOS[o.photo], name); const ring = ringOf(o), legs = [o.joints.right, o.joints.left];
    for (const l of legLines(ring, legs)) { if (l.dent !== undefined) seen['hip-dent'].push(l.dent); if (l.inside !== undefined) seen['knee-inside'].push(l.inside); }
    if (name !== 'tree') seen['crotch-lump'].push(...inThigh(ring, legs.map((l) => l[1]))); }
  for (const [id, values] of Object.entries(seen)) { assert.ok(values.length >= 3, `${id}: ${values.length}`); for (const v of values) assert.ok(v <= hi(id), `${id}: a real woman has ${v.toFixed(1)}, ${hi(id)} is let through`); }
  for (const id of ['hip-dent', 'knee-inside']) assert.deepEqual(seen[id].map(Math.round).sort((a, b) => b - a), [...BENDS.find((b) => b.id === id).real], `${id}: the numbers in BENDS are the ones measured here`);
});

test('issue 2949: a notch cut into a real woman\'s outer hip is marked, and so is a step inside her knee', () => {
  const { joints, ring } = OUTLINES['warrior-2'], legs = [joints.right, joints.left], real = ringOf({ ring });
  const push = (at, by, wide = 45) => real.map(([x, y]) => { const f = Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2) / 2 / wide ** 2); return [x + by[0] * f, y + by[1] * f]; });
  const [hip, knee] = joints.right, way = [knee[0] - hip[0], knee[1] - hip[1]], long = Math.hypot(...way), out = [way[1] / long, -way[0] / long].map((v) => v * -1), top = [hip[0] + way[0] * .15 + out[0] * -85, hip[1] + way[1] * .15 + out[1] * -85], dents = (r) => legLines(r, legs)[0].dent;
  assert.ok(dents(real) < hi('hip-dent')); assert.ok(Math.max(dents(push(top, out.map((v) => v * 40))), dents(push([hip[0] + way[0] * .15 + out[0] * 85, hip[1] + way[1] * .15 + out[1] * 85], out.map((v) => v * -40)))) > hi('hip-dent'));
  const inside = joints.left[1], bumped = (by) => legLines(push([inside[0] - 92, inside[1] - 9], [-by * .84, -by * .55], 25), legs)[1].inside; assert.ok(bumped(0) < hi('knee-inside')); assert.ok(bumped(35) > hi('knee-inside'), `${bumped(35)}`);
});

test('issue 2949: bent with the GLB\'s own skin alone, Luna has the lump and the dent; in the App neither, and what is left is the model\'s', async () => {
  const app = bentBody(await loadCharacter(LUNA), { waiting: waitingFor(readFileSync(LUNA)) }), plain = bentBody(await loadCharacter(LUNA), { easeSkin: false }), of = (rows, id) => rows.find((r) => r.id === id);
  for (const id of ['crotch-lump', 'hip-dent']) { assert.equal(of(app, id).state, 'ok', id); assert.equal(of(plain, id).state, 'FAIL', id); }
  const left = whose(app, plain); assert.deepEqual(left.map((w) => w.id).sort(), Object.keys(BENT_WAITING).sort()); for (const w of left) assert.equal(w.by, 'model', w.id);
});

test('issue 2949: only the Luna of today\'s file may wait; the same faults in a new GLB are not let through', async () => {
  const file = readFileSync(LUNA), other = Buffer.from(file); other[other.length - 1] ^= 1; assert.deepEqual(waitingFor(other), {});
  const rows = bentBody(await loadCharacter(LUNA), { waiting: waitingFor(other) }); assert.deepEqual(rows.filter((r) => r.state === 'FAIL').map((r) => r.id).sort(), Object.keys(BENT_WAITING).sort());
});

test('issue 2949: the hem of her shorts stays a smooth loop in every hold; a few of its points pulled out are found', async () => {
  const model = await loadCharacter(LUNA), coach = bentCoach(model), mesh = body(model); coach.stand(); const lines = hemLines(mesh, coach.joint), rest = Math.max(...Object.values(lines).map((l) => hemJag(mesh, l))), MORE = 1.5;
  for (const l of Object.values(lines)) assert.ok(l.length > 30, `${l.length} points round the thigh`);
  for (const { id, t } of holds()) { coach.hold(id, t); for (const [side, l] of Object.entries(lines)) { const mm = hemJag(mesh, l); assert.ok(mm <= rest + MORE, `${id} ${t} s: the ${side} hem is ${mm.toFixed(1)} mm off a smooth loop, standing ${rest.toFixed(1)}`); } }
  coach.stand(); const { a, b } = lines.left[10], p = mesh.geometry.attributes.position, at = new THREE.Vector3(); for (const i of [a, b]) { at.fromBufferAttribute(p, i).multiplyScalar(1.03); p.setXYZ(i, at.x, at.y, at.z); } assert.ok(hemJag(mesh, lines.left) > rest + MORE);
});

test('issue 2949: the skin put right at a bent hip: nothing standing, in full with the leg out to the side, nothing folded in 嬰兒式', async () => {
  const model = await loadCharacter(LUNA), pose = prepareStandingCoach(model), mesh = body(model), at = (id, t) => { pose(t, id, coachMotionAt(id, t)); const e = mesh.geometry.userData.eased; return mesh.morphTargetInfluences.slice(e.from).reduce((a, b) => a + b, 0); };
  assert.equal(mesh.geometry.morphAttributes.position.length, mesh.morphTargetInfluences.length); assert.equal(mesh.geometry.morphAttributes.normal.length, mesh.morphTargetInfluences.length);
  assert.ok(at('y1-mountain', 0) < .1); assert.ok(at('y1-triangle', 19.5) > .9); assert.ok(at('y1-child', 48.5) < .01);
});

test('issue 2949: 阿中, whose shirt, shorts and legs are three skins, and 阿橘 are left as they are', async () => {
  for (const path of ['public/coaches/man.glb', 'public/coaches/orange.glb']) { const model = await loadCharacter(path); prepareStandingCoach(model); model.traverse((o) => assert.ok(!o.geometry?.userData.eased, path)); }
});
