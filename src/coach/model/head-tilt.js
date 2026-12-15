// Checks (issue 617, 「體操正常應該是眼睛往前看，應該不會往上看才對」): how far the coach's head is tipped back, in
// degrees (+: face up; −: face down), from the head bone's own up axis against the way her hips face.
import * as THREE from 'three';

const bone = (model, name) => { let found = null; model?.traverse(o => { if (!found && o.isBone && new RegExp(`(^|[:_])${name}$`).test(o.name)) found = o; }); return found; };

export function headTilt(model) {
  const head = bone(model, 'Head'), hips = bone(model, 'Hips');
  if (!head || !hips) return null;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
  const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion())); ahead.y = 0;
  if (ahead.lengthSq() < 1e-6) return null;
  return +(-THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, up.dot(ahead.normalize()))))).toFixed(1));
}

/** How upright her chest is: 1 standing straight, 0 lying or bent level, −1 upside down. */
export function chestUpright(model) {
  const chest = bone(model, 'Spine2');
  return chest ? +new THREE.Vector3(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(new THREE.Quaternion())).y.toFixed(2) : null;
}
