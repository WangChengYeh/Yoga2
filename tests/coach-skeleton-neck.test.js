// Issue 285 (「肩膀位置不對，整個脖子肩膀的弧型不對」), found again by the full test on 2026-12-14: with her arms
// raised the shoulder joints rose 12.6 cm and the neck point, fixed on the Neck bone, stayed: the shoulders drew
// above the neck. The neck base is now the shoulders' middle lifted along the chest, in every pose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAvatarCameraPointSource } from '../src/coach/watch/skeleton.js';

function rig() {
  const bone = (name, x, y, parent) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, 0); parent?.add(b); return b; };
  const hips = bone('Hips', 0, 1), spine2 = bone('Spine2', 0, .35, hips), neck = bone('Neck', 0, .12, spine2), head = bone('Head', 0, .1, neck);
  const lsh = bone('LeftShoulder', .02, .08, spine2), rsh = bone('RightShoulder', -.02, .08, spine2);
  const larm = bone('LeftArm', .15, 0, lsh), rarm = bone('RightArm', -.15, 0, rsh);
  bone('LeftForeArm', .25, 0, larm); bone('RightForeArm', -.25, 0, rarm);
  const root = new THREE.Group(); root.add(hips); return { root, lsh, rsh };
}
const neckAbove = (s) => { const P = s.points, mid = (P[11][1] + P[12][1]) / 2; return P[33][1] - mid; };

test('issue 285: the neck stays above the shoulders when she raises her arms (the shoulders shrug up)', () => {
  const { root, lsh, rsh } = rig(), parent = new THREE.Group(); parent.add(root);
  const source = createAvatarCameraPointSource(root, parent);
  const rest = source(); assert.ok(neckAbove(rest) > 0.02, `at rest ${neckAbove(rest).toFixed(3)}`);
  lsh.rotation.z = .5; rsh.rotation.z = -.5; root.updateMatrixWorld(true);       // shoulders shrug: the arm joints rise
  const up = source();
  assert.ok(up.points[11][1] > rest.points[11][1] + .05, 'the shoulder points rose');
  assert.ok(neckAbove(up) > 0.02, `the neck is still above them (${neckAbove(up).toFixed(3)})`);
});
