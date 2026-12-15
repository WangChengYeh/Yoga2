import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { eyesAhead } from '../src/show-kit/head-up.js';
import { headTilt } from '../src/coach/model/head-tilt.js';

// Issue 617 (「體操正常應該是眼睛往前看，應該不會往上看才對」): standing upright, a head tipped far back comes
// forward to `most` degrees; bent over or upside down it is left alone. Measured the same way as head-tilt.js.
const body = () => {
  const root = new THREE.Group(), mk = (name, parent, y) => { const b = new THREE.Bone(); b.name = name; b.position.y = y; parent.add(b); return b; };
  const hips = mk('Hips', root, 1), spine = mk('Spine2', hips, .3), neck = mk('Neck', spine, .2), head = mk('Head', neck, .1);
  root.updateMatrixWorld(true);
  return { root, BONES: { Hips: hips, Spine2: spine, Neck: neck, Head: head } };
};
const tipBack = (b, deg) => { b.BONES.Head.rotation.x = -THREE.MathUtils.degToRad(deg); b.root.updateMatrixWorld(true); };

test('issue 617: standing, a head tipped 45° back comes forward to 12°', () => {
  const b = body(); tipBack(b, 45);
  assert.equal(Math.round(headTilt(b.root)), 45);
  assert.ok(eyesAhead(b) > 0); b.root.updateMatrixWorld(true);
  assert.equal(Math.round(headTilt(b.root)), 12);
});

test('issue 617: a head already near level is not touched', () => {
  const b = body(); tipBack(b, 8); const before = b.BONES.Neck.quaternion.clone();
  assert.equal(eyesAhead(b), 0); assert.ok(b.BONES.Neck.quaternion.equals(before));
});

test('issue 617: bent over or upside down the head goes where the body goes', () => {
  const b = body(); b.BONES.Hips.rotation.x = Math.PI / 2; tipBack(b, 45);
  const before = b.BONES.Neck.quaternion.clone();
  assert.equal(eyesAhead(b), 0); assert.ok(b.BONES.Neck.quaternion.equals(before));
});

test('issue 617: the floor routine calls it only on the ground', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../src/shows/athlete.js', import.meta.url), 'utf8'), /if \(!f\) eyesAhead\(rig\);/);
});
