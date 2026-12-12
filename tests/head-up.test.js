import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { headUp, restInverse } from '../src/show-kit/head-up.js';

// 「這駝背是正常？」「姿勢怪怪」: in the wrestling lock-up (and the fight) the head is lifted back
// to look at the other; a body bent double is left alone.
function body() {
  const BONES = {}; let parent = null;
  for (const [name, y] of [['Hips', 1], ['Spine2', .3], ['Neck', .2], ['Head', .1]]) { const b = new THREE.Bone(); b.name = name; b.position.y = y; if (parent) parent.add(b); BONES[name] = parent = b; }
  BONES.Hips.updateMatrixWorld(true);
  return { BONES, WINV: restInverse(BONES) };
}
const tip = (a) => new THREE.Vector3(0, 1, 0).applyQuaternion(a.BONES.Head.getWorldQuaternion(new THREE.Quaternion())).z;

test('head up: a drooping head is lifted while the chest is upright', () => {
  const a = body(); a.BONES.Neck.rotation.x = .6; a.BONES.Hips.updateMatrixWorld(true);
  const before = tip(a); headUp(a);
  assert.ok(before > .5 && tip(a) < before * .3, `head tip ${before.toFixed(2)} → ${tip(a).toFixed(2)}`);
});

test('head up: a body bent double or a head thrown back stays as it is', () => {
  const bent = body(); bent.BONES.Spine2.rotation.x = 1.2; bent.BONES.Neck.rotation.x = .4; bent.BONES.Hips.updateMatrixWorld(true);
  const q = bent.BONES.Neck.quaternion.clone(); headUp(bent); assert.ok(bent.BONES.Neck.quaternion.equals(q));
  const back = body(); back.BONES.Neck.rotation.x = -.5; back.BONES.Hips.updateMatrixWorld(true);
  const r = back.BONES.Neck.quaternion.clone(); headUp(back); assert.ok(back.BONES.Neck.quaternion.equals(r));
});
