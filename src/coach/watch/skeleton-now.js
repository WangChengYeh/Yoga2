// Her whole skeleton as it stands now, for an AI that moves it (issue 2477): each joint's place and the angles of the part that begins there. In her own
// frame, whichever way she faces: left is her left, forward is where she looks; centimetres from the mat under the middle of her hips.
import * as THREE from 'three';
import { bonesOf } from '../../show-kit/bones.js?v=0.20.120';
import { measurePose } from './pose-measure.js?v=0.20.120';

/** joint (adjust.js JOINTS, and the hips) → [its bone, the next one, the one before]. */
const CHAIN = { trunk: ['Hips', 'Neck', null], waist: ['Spine', 'Spine2', 'Hips'], chest: ['Spine2', 'Neck', 'Spine'], neck: ['Neck', 'Head', 'Spine2'], head: ['Head', null, 'Neck'] };
const SIDE = { collar: ['Shoulder', 'Arm', null], arm: ['Arm', 'ForeArm', 'Shoulder'], elbow: ['ForeArm', 'Hand', 'Arm'], wrist: ['Hand', 'HandMiddle1', 'ForeArm'], fingers: ['HandMiddle1', 'HandMiddle3', 'Hand'], hip: ['UpLeg', 'Leg', null], knee: ['Leg', 'Foot', 'UpLeg'], ankle: ['Foot', 'ToeBase', 'Leg'], toes: ['ToeBase', null, 'Foot'] };
for (const s of ['Left', 'Right']) for (const [j, b] of Object.entries(SIDE)) CHAIN[`${s.toLowerCase()}_${j}`] = b.map(n => n && s + n);

const deg = r => Math.round(r * 180 / Math.PI) + 0;
/** stage: what turns her (its turn is taken off). → { joints: { name: { at: [left, up, forward], up, toward, bend } }, measures } */
export function skeletonNow(model, stage = null) {
  (stage ?? model).updateMatrixWorld(true); const bones = bonesOf(model), turned = (stage ?? model.parent ?? model).getWorldQuaternion(new THREE.Quaternion()).invert(), at = n => bones[n]?.getWorldPosition(new THREE.Vector3()) ?? null;
  const middle = at('Hips'), floor = Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'LeftHand', 'RightHand', 'Head', 'Hips'].map(n => at(n)?.y ?? Infinity)), own = p => p.clone().sub(middle).applyQuaternion(turned), joints = {};
  for (const [name, [bone, next, before]] of Object.entries(CHAIN)) {
    const p = at(bone); if (!p) continue; const o = own(p), q = next && at(next), r = before && at(before), way = q && own(q).sub(o).normalize(), came = r && o.clone().sub(own(r)).normalize();
    joints[name] = { at: [o.x, p.y - floor, o.z].map(v => Math.round(v * 100) + 0), ...(way ? { up: deg(Math.asin(THREE.MathUtils.clamp(way.y, -1, 1))), toward: Math.hypot(way.x, way.z) > .05 ? deg(Math.atan2(way.x, way.z)) : null } : {}), ...(way && came ? { bend: deg(way.angleTo(came)) } : {}) };
  }
  // The measures are taken of her facing +z (pose-measure.js): her stage's turn is put aside for the moment, all three of its angles.
  let measures = null; const kept = stage?.quaternion.clone();
  try { stage?.quaternion.identity(); measures = measurePose(model); } catch { /* a coach without those bones */ } finally { if (kept) stage.quaternion.copy(kept); (stage ?? model).updateMatrixWorld(true); }
  return { joints, measures };
}
