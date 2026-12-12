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
