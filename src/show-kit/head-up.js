// Head up, eyes on the other (the person, 2026-12-12: 「格鬥時的頭好像駝背」, and for the wrestling
// lock-up 「這駝背是正常？」「姿勢怪怪」): the poses bend the spine forward and the head went with it,
// drooping. While the chest is fairly upright, most of the head's forward tip is taken back at the
// neck; a head thrown back (a hit) stays as it is, and so does a body bent double, flying or down.
// a: { BONES, WINV } where WINV[name] is the bone's world rotation in the rest pose, inverted.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const spin = (bone, q) => { const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()); bone.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); bone.updateMatrixWorld(true); };

export function restInverse(bones) {
  const winv = {};
  for (const [n, b] of Object.entries(bones)) winv[n] = b.getWorldQuaternion(new THREE.Quaternion()).invert();
  return winv;
}

export function headUp(a) {
  const now = name => a.BONES[name].getWorldQuaternion(new THREE.Quaternion()).multiply(a.WINV[name]);
  if (UP.clone().applyQuaternion(now('Spine2')).y < 0.6) return;
  const up = UP.clone().applyQuaternion(now('Head')), ahead = FWD.clone().applyQuaternion(now('Hips')); ahead.y = 0;
  if (ahead.lengthSq() < 1e-6) return; ahead.normalize();
  const tip = up.dot(ahead) - 0.05; if (tip <= 0) return;
  spin(a.BONES.Neck, new THREE.Quaternion().setFromUnitVectors(up, up.clone().addScaledVector(ahead, -0.85 * tip).normalize()));
}

/**
 * Eyes ahead (issue 617, the person 2026-12-15: 「體操正常應該是眼睛往前看，應該不會往上看才對」): standing upright
 * (the salute, the landing, a pose held on the floor) the floor routine's poses left her head tipped up to 43° back,
 * looking at the ceiling (measured every second of the show, standing 6° at rest). While the chest is upright, a head
 * tipped back further than `most` degrees comes forward to it at the neck. In the air, upside down or bent over
 * nothing is changed: there the head goes where the body goes. Measured on the bones as they are in the scene (their
 * own up and forward axes), the same way coach/model/head-tilt.js measures it.
 */
const axis = (bone, v) => v.applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
export function eyesAhead({ BONES }, { most = 12 } = {}) {
  const head = BONES.Head, neck = BONES.Neck, chest = BONES.Spine2, hips = BONES.Hips;
  if (!head || !neck || !chest || !hips) return 0;
  if (axis(chest, UP.clone()).y < 0.85) return 0;
  const up = axis(head, UP.clone()), ahead = axis(hips, FWD.clone()); ahead.y = 0;
  if (ahead.lengthSq() < 1e-6) return 0; ahead.normalize();
  const back = -up.dot(ahead), limit = Math.sin(most * Math.PI / 180);
  if (back <= limit) return 0;
  const side = up.clone().addScaledVector(ahead, -up.dot(ahead));
  if (side.lengthSq() < 1e-6) return 0;
  const target = side.normalize().multiplyScalar(Math.sqrt(1 - limit * limit)).addScaledVector(ahead, -limit).normalize();
  spin(neck, new THREE.Quaternion().setFromUnitVectors(up, target));
  return back;
}
