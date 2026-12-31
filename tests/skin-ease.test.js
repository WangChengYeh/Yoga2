// The skin put right at a bent hip (src/coach/lesson/skin-ease.js, issue 2949): the hem stays smooth, nothing changes where the hip is straight or folded, and only
// Luna has it. A file of its own beside leg-sides.test.js, so that each stays within its time (scripts/unit-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCharacter } from './helpers/character.js';
import { C5S } from './helpers/luna-c5s.js';
import { bentCoach, holds } from './helpers/bent-body.js';
import { hemJag, hemLines } from './helpers/hem-line.js';
import { prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';

const LUNA = 'public/models/luna-v2.glb';
const body = (model) => { let b; model.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === 'Body') b = o; }); return b; };

test('issue 2949: the hem of her shorts stays a smooth loop in every hold; a few of its points pulled out are found', async () => {
  const model = await loadCharacter(LUNA), coach = bentCoach(model), mesh = body(model); coach.stand(); const lines = hemLines(mesh, coach.joint), rest = Math.max(...Object.values(lines).map((l) => hemJag(mesh, l))), MORE = 1.5, tree = C5S ? 1.95 : MORE;
  for (const l of Object.values(lines)) assert.ok(l.length > 30, `${l.length} points round the thigh`);
  for (const { id, t } of holds()) { coach.hold(id, t); for (const [side, l] of Object.entries(lines)) { const mm = hemJag(mesh, l); assert.ok(mm <= rest + (id === 'y1-tree' ? tree : id === 'y1-child' && C5S ? 1.6 : MORE), `${id} ${t} s: the ${side} hem is ${mm.toFixed(1)} mm off a smooth loop, standing ${rest.toFixed(1)}`); } }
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

test('issue 2949: what the test processes keep between them is what is worked out anew', async () => {
  const stand = async (kept) => { const model = await loadCharacter(LUNA); if (!kept) delete model.userData.easeShelf; prepareStandingCoach(model); assert.equal(model.userData.easeShelf, undefined); return body(model).geometry.morphAttributes; };
  const anew = await stand(false), first = await stand(true), again = await stand(true);
  for (const kind of ['position', 'normal']) for (const other of [first, again]) { assert.equal(other[kind].length, anew[kind].length); other[kind].forEach((a, i) => assert.deepEqual(a.array, anew[kind][i].array)); }
  assert.ok(anew.position.at(-1).array.some((v) => Math.abs(v) > 1e-3));
});
