// Luna's legs as they bend (src/coach/lesson/luna-bend.js, issue 2949): the App draws what ChatGPT made (tools/coach-glb/body-lab/c5), on her alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadCharacter } from './helpers/character.js';
import { followHalves, preparePose, prepareStandingCoach } from '../src/coach/lesson/rig.js';
import { coachMotionAt } from '../src/coach/lesson/course.js';
import { prepareStandingC5 } from '../tools/coach-glb/body-lab/c5/standing.mjs';

const LUNA = 'public/models/luna-v2.glb', C5 = new URL('../tools/coach-glb/body-lab/c5/', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, C5), 'utf8'));
const body = (model) => { let b; model.traverse((o) => { if (o.isSkinnedMesh && o.material?.name === 'Body') b = o; }); return b; }, points = (model, what = 'position') => body(model).geometry.attributes[what].array;
const apart = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0), at = (pose, id, t) => pose(t, id, coachMotionAt(id, t));

test('issue 2949: the packed numbers are what the tools give', () => { assert.match(execFileSync('node', ['scripts/luna-bend.mjs', '--check'], { encoding: 'utf8' }), /up to date/); });

test('issue 2949: in every kind of bend her skin and her bones are as ChatGPT\'s own working has them', async () => {
  const ours = await loadCharacter(LUNA), theirs = await loadCharacter(LUNA), a = prepareStandingCoach(ours), b = prepareStandingC5(theirs, (m) => preparePose(m), json('body.json'), json('tree-sweep.json')), bones = (m) => { const o = []; m.traverse((x) => { if (x.isBone) o.push(...x.quaternion.toArray(), ...x.position.toArray()); }); return o; };
  for (const [id, t] of [['y1-mountain', 0], ['y1-tree', 9.3], ['y1-tree', 12], ['y1-squat', 10], ['y1-child', 28], ['y1-fold', 22], ['y1-cobra', 24], ['y1-warrior-2', 19.5], ['y1-triangle', 19.5], ['y1-mountain', 0]]) {
    at(a, id, t); at(b, id, t); assert.ok(apart(points(ours), points(theirs)) < 2e-5, `${id} ${t}: ${apart(points(ours), points(theirs)) * 1000} mm`); assert.ok(apart(points(ours, 'normal'), points(theirs, 'normal')) < 1e-5, `${id} ${t}`);
    if (id !== 'y1-triangle') assert.ok(apart(bones(ours), bones(theirs)) < 1e-9, id); // there the hand is nearer the shin than theirs (TRIANGLE)
  }
});

test('issue 2949: standing she is her model\'s own shape; holding still nothing is sent again; a second one of her in a show bends by herself', async () => {
  const model = await loadCharacter(LUNA), own = points(model).slice(), pose = prepareStandingCoach(model), p = body(model).geometry.attributes.position; at(pose, 'y1-mountain', 0); assert.ok(apart(points(model), own) < 1e-6);
  const sent = p.version; at(pose, 'y1-mountain', 0); assert.equal(p.version, sent); at(pose, 'y1-squat', 10); assert.ok(p.version > sent); assert.ok(apart(points(model), own) > .005); at(pose, 'y1-mountain', 0);
  const twin = clone(model); body(twin).geometry = body(twin).geometry.clone(); for (const n of ['LeftUpLeg', 'RightUpLeg']) twin.getObjectByName(n).rotateX(-1.4); followHalves(model); followHalves(twin);
  assert.ok(apart(points(twin), own) > .005); assert.ok(apart(points(model), own) < 1e-6);
});

test('issue 2949: 阿中, 阿橘 and a Luna with another body are left as they are', async () => {
  for (const [path, moved] of [['public/coaches/man.glb'], ['public/coaches/orange.glb'], [LUNA, true]]) {
    const model = await loadCharacter(path), meshes = []; if (moved) { const a = points(model); for (let i = 0; i < a.length; i++) a[i] *= 1.001; } model.traverse((o) => { if (o.isSkinnedMesh) meshes.push([o, o.geometry.attributes.position.array.slice()]); });
    at(prepareStandingCoach(model), 'y1-squat', 10); for (const [o, was] of meshes) { assert.equal(o.geometry.userData.lunaBend, undefined); assert.deepEqual(o.geometry.attributes.position.array, was); }
  }
});
