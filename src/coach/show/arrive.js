// 表演接到上課，她的身體 (docs/MODULES.md; issue 2253): the camera glided from the show's last picture to the lesson, but her arms fell from over
// her head to her sides in one frame. Her joints as the show left them are kept, and for BODY_MS they go over into the lesson's own pose,
// which app.js sets each frame before this is laid on it. Her lowest foot stays as high as it is in the two poses, so she stands on the mat all the way.
import * as THREE from 'three';

export const BODY_MS = 800;
const UP = new THREE.Vector3(0, 1, 0), FEET = /(Foot|ToeBase|ToeEnd|Toe_End)$/;
/** A turn from one attitude to another that keeps to the side it began on: an arm from over her head to her side turns nearly half way
 *  round, the lesson's arm moves meanwhile, and the shorter side changed under way: her arm was on the other side one frame later. */
function sided() {
  const way = new THREE.Quaternion(), last = new THREE.Quaternion(), axis = new THREE.Vector3(); let begun = false;
  return (from, to, e, out) => {
    way.copy(from).invert().multiply(to).normalize(); if (begun ? way.dot(last) < 0 : way.w < 0) way.set(-way.x, -way.y, -way.z, -way.w);
    last.copy(way); begun = true;
    const s = Math.hypot(way.x, way.y, way.z), angle = 2 * Math.atan2(s, way.w); if (s < 1e-6) return out.copy(to);
    return out.setFromAxisAngle(axis.set(way.x / s, way.y / s, way.z / s), angle * e).premultiply(from);
  };
}
export function createArrival(model, heading = 0) {
  const bones = []; let hips = null;
  model.traverse(o => { if (o.isBone) { bones.push(o); if (!hips && /Hips$/.test(o.name)) hips = o; } });
  if (!hips) return null;
  model.updateWorldMatrix(true, true);
  const at = new THREE.Vector3(), q = new THREE.Quaternion(), parent = new THREE.Quaternion(), turn = new THREE.Quaternion();
  const feet = bones.filter(b => FEET.test(b.name)), lowest = () => Math.min(...feet.map(b => b.getWorldPosition(at).y));
  // Her hips as they stand in the world, less the way she faces: that is turned away on the stage meanwhile (player.js turnLeft).
  const facing = hips.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn.setFromAxisAngle(UP, -heading));
  let own = null; // the lesson's own pose under what was laid on it: put back before the lesson poses her again, which need not set every bone
  const was = bones.map(b => ({ q: b.quaternion.clone(), p: b.position.clone(), turn: sided() })), low = feet.length ? lowest() : 0;
  return {
    off() { if (own) bones.forEach((b, i) => { b.quaternion.copy(own[i].q); b.position.copy(own[i].p); }); own = null; },
    /** Her body at e (0-1) of the way into the pose she is in now; left: how far the stage has still to turn. */
    lay(e, left = 0) {
      if (e >= 1) return;
      own = bones.map(b => ({ q: b.quaternion.clone(), p: b.position.clone() }));
      model.updateWorldMatrix(true, true);
      const to = feet.length ? lowest() : 0;
      // Both seen without the stage's turn, which both have.
      const away = turn.setFromAxisAngle(UP, -left), there = hips.getWorldQuaternion(new THREE.Quaternion()).premultiply(away);
      was[bones.indexOf(hips)].turn(facing, there, e, q).premultiply(turn.setFromAxisAngle(UP, left));
      hips.quaternion.copy(hips.parent.getWorldQuaternion(parent).invert().multiply(q));
      bones.forEach((b, i) => { if (b === hips) return; was[i].turn(was[i].q, q.copy(b.quaternion), e, b.quaternion); b.position.lerpVectors(was[i].p, at.copy(b.position), e); });
      if (!feet.length) return;
      // Up or down until her lowest foot is where it belongs.
      hips.updateWorldMatrix(false, true); const off = low + (to - low) * e - lowest();
      hips.getWorldPosition(at); at.y += off; at.x *= e; at.z *= e; /* where she stood is the origin now (player.js settleAt); 阿橘's hips stand 14 cm ahead of it in the lesson, and he was 5 % larger in one frame */ hips.position.copy(hips.parent.worldToLocal(at)); hips.updateWorldMatrix(false, true);
    },
  };
}
