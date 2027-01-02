// The Avatar demos' way of posing (WangChengYeh/Avatar demo/*.js) on the Yoga2 coach.
// A demo pose turns each bone about the room's axes, read in a T-pose: x her left, y up, z forward.
// Avatar's rule per bone: local = REST · W⁻¹ · q · W, where REST and W are the bone's local and
// root-frame rotations in that T-pose. The Avatar GLBs rest in a T-pose; Luna rests in an A-pose,
// so the coach is first aimed into the Avatar's rest directions (measured from avatar-demo's
// chatgpt.glb, below), and REST / W are read there. The show moves the coach's stage for where
// she stands, faces and flips; begin() saves every bone and the stage, end() puts them back.
import * as THREE from 'three';
import { bonesOf } from '../../show-kit/bones.js?v=0.21.36';
import { armsRoundHead } from '../lesson/round-head.js?v=0.21.36';

// [bone, child, direction in the root frame] of the Avatar rest pose (chatgpt.glb, measured
// 2026-12-11 with node; left side; the right side mirrors x). Parents before children.
export const AVATAR_REST = Object.freeze([
  // Her hips and back stay her own, as her file stands her: upright. They were aimed at the Avatar's too; 阿中's hip bone is
  // tipped 11° forward in him, so aiming it tipped his legs with it and he leant back in every show (issue 921, 「站直」).
  // Measured [-0.011, 0.917, 0.399]: the Avatar's head sits 23° ahead of its neck. Luna's neck is
  // upright (under 1°), so aiming her into that rest pushed her head forward in every show, a
  // hunched look in many moves (the person, 2026-12-12: 「人不能駝背」「很多動作都有駝背」).
  // Her neck stays upright, about 3° forward as in a natural stance; the shows' moves add to it.
  ['Neck', 'Head', [-0.011, 0.999, 0.052]],
  // The collarbone, legs and feet stay Luna's own (the person, 2026-12-12: 「人的T 骨架跑掉了」).
  // The Avatar's collarbone points 27° down (measured [0.89, -0.455, 0.036]); Luna's is level, so
  // aiming hers there dropped her shoulder joints 9 cm and the arms came out of her armpits. Its
  // legs hang straight down and its foot bone points 17° down; Luna stands with her legs a little
  // apart and her foot bone 48° down (flat on the floor), as in the lessons.
  ['LeftArm', 'LeftForeArm', [0.998, -0.015, 0.064]],
  ['LeftForeArm', 'LeftHand', [0.991, 0.008, 0.136]],
]);
const mirror = name => name.replace(/^Left/, 'Right');
export const REST_AIMS = Object.freeze(AVATAR_REST.flatMap(([b, c, d]) => b.startsWith('Left') ? [[b, c, d], [mirror(b), mirror(c), [-d[0], d[1], d[2]]]] : [[b, c, d]]));

// Turns [[axis, degrees], …] → one quaternion (Avatar's poseQuat).
// Arms raised high (issue 217, the person: 「手臂快斷了，中間是很粗的肩膀，被壓細了」): the upper arm alone
// turned 145° from hanging (the athlete's salute, 55° over the shoulder line) and the skin between
// the shoulder and the arm folded thin. A real shoulder lifts the collarbone as the arm goes up; the
// rest pose's arm points along the shoulder line, so the part of the raise past RAISE_FREE degrees is
// shared: SHARE of it turns the collarbone (LeftShoulder / RightShoulder), the rest stays on the arm.
// Only when the raise (about Z, + up on the left, − on the right) is the arm's outermost turn: then
// the collarbone's turn followed by the smaller arm turn puts the hand exactly where it was. Poses
// that move the collarbone themselves (athlete over()) are left as they are.
export const RAISE_FREE = 15, SHARE = .5, SHARE_MAX = 30;
export function shareShoulder(pose) {
  let out = pose;
  for (const [side, g] of [['Left', 1], ['Right', -1]]) {
    const arm = pose?.[side + 'Arm'];
    if (!Array.isArray(arm) || pose[side + 'Shoulder']) continue;
    const turns = arm.filter(([, deg]) => deg), last = turns.at(-1);
    if (!last || !(last[0][0] === 0 && last[0][1] === 0 && last[0][2] === 1)) continue;
    const raise = g * last[1], share = Math.min(SHARE_MAX, (raise - RAISE_FREE) * SHARE);
    if (!(share > 0)) continue;
    const i = arm.lastIndexOf(last);
    if (out === pose) out = { ...pose };
    out[side + 'Arm'] = arm.map((t, j) => (j === i ? [t[0], t[1] - g * share] : t));
    out[side + 'Shoulder'] = [[last[0], g * share]];
  }
  return out;
}

export function poseQuat(turns) {
  const q = new THREE.Quaternion(), step = new THREE.Quaternion(), axis = new THREE.Vector3();
  for (const [ax, deg] of turns || []) q.premultiply(step.setFromAxisAngle(axis.set(ax[0], ax[1], ax[2]), THREE.MathUtils.degToRad(deg)));
  return q;
}

// model: the coach GLB scene; stage: the group she stands in (coachStage); rest: Map(bone → local
// quaternion) read before anything posed her (captureRest at load).
export function createShowRig({ model, stage, rest }) {
  const all = []; model.traverse(o => { if (o.isBone) all.push(o); });
  const BONES = bonesOf(model); // by their plain names, as the demos name them
  const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)\d$/; // an animal's paw has none: then they are not missed
  const fingers = all.some(b => FINGER.test(b.name) && !/1$/.test(b.name)), missing = new Set(); // bones that a pose turns and this coach has not: they stay still (issue 914), so the player writes it down
  const REST = {}, W = {}, WINV = {}, HIPS0 = new THREE.Vector3();
  let saved = null, ready = false;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), stageInv = new THREE.Quaternion();
  const rootQuat = (bone, out) => { bone.getWorldQuaternion(out); return out.premultiply(stageInv.copy(stage.quaternion).invert()); };

  function calibrate() {
    for (const [bone, q] of rest) bone.quaternion.copy(q);
    stage.position.set(0, 0, 0); stage.quaternion.identity(); stage.updateMatrixWorld(true);
    // Her face as loaded looks straight ahead; the aims below lean the spine and neck back (the
    // Avatar's rest), which carried her head 21° up in every show (issue 562: 「看房頭抬好高」
    // 「正常要直視人家,現在都抬頭」). The head is turned back to level after them.
    const faceLevel = BONES.Head ? BONES.Head.getWorldQuaternion(new THREE.Quaternion()) : null;
    for (const [name, child, d] of REST_AIMS) {
      const b = BONES[name], c = BONES[child]; if (!b || !c) continue;
      stage.updateMatrixWorld(true);
      v1.subVectors(c.getWorldPosition(v2), b.getWorldPosition(v1)).normalize();
      const turn = q1.setFromUnitVectors(v1, new THREE.Vector3(...d).normalize());
      // world rotation → the bone's local: parentWorld⁻¹ · turn · boneWorld
      const world = b.getWorldQuaternion(q2), parent = b.parent.getWorldQuaternion(new THREE.Quaternion());
      b.quaternion.copy(parent.invert().multiply(turn.multiply(world)));
    }
    stage.updateMatrixWorld(true);
    if (faceLevel) { BONES.Head.quaternion.copy(BONES.Head.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(faceLevel)); stage.updateMatrixWorld(true); }
    for (const [n, b] of Object.entries(BONES)) { REST[n] = b.quaternion.clone(); W[n] = rootQuat(b, new THREE.Quaternion()); WINV[n] = W[n].clone().invert(); }
    BONES.Hips.getWorldPosition(HIPS0);
    ready = true;
  }

  // Pose tables → per-bone quaternions (Avatar's POSE_Q). Arms raised high share the raise with the
  // collarbone first (shareShoulder, issue 217).
  const compile = poses => Object.fromEntries(Object.entries(poses).map(([k, p]) => { p = shareShoulder(p); for (const b of Object.keys(p)) if (!BONES[b] && Array.isArray(p[b]) && p[b].length && (fingers || !FINGER.test(b))) missing.add(b); return [k, Object.fromEntries(Object.keys(BONES).map(b => [b, poseQuat(p[b])]))]; }));
  const FEET = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
  const TOUCH = { LeftHand: .03, RightHand: .03, LeftHandMiddle1: .025, RightHandMiddle1: .025, LeftLeg: .055, RightLeg: .055, LeftForeArm: .04, RightForeArm: .04, Hips: .13, Spine2: .12, Head: .12 };
  const qy = new THREE.Quaternion(), qp = new THREE.Quaternion(), qt = new THREE.Quaternion(), VX = new THREE.Vector3(1, 0, 0), VY = new THREE.Vector3(0, 1, 0), rad = Math.PI / 180;
  // Pose a→b at u, stand at (x, z), face yaw, flipped p, twisted tw (degrees): returns how high the
  // hips must go for the lowest point to touch the floor (Avatar's stand()).
  function stand(POSE_Q, a, b, u, x, z, yaw, p, tw) {
    return apply(name => q2.copy(POSE_Q[a][name]).slerp(POSE_Q[b][name], u), x, z, yaw, p, tw);
  }
  // The general form: turn(name) gives each bone's turn (a quaternion, room axes); then stand at
  // (x, z) facing yaw (degrees), flipped p, twisted tw. Returns the lift for floor contact.
  let ox = 0, oz = 0;
  function apply(turn, x, z, yaw, p = 0, tw = 0) {
    for (const name of Object.keys(BONES)) {
      const q = turn(name);
      BONES[name].quaternion.copy(REST[name]).multiply(q1.copy(WINV[name]).multiply(q).multiply(W[name]));
    }
    x -= ox; z -= oz;
    stage.quaternion.copy(qy.setFromAxisAngle(VY, yaw * rad)).multiply(qp.setFromAxisAngle(VX, p * rad)).multiply(qt.setFromAxisAngle(VY, tw * rad));
    v1.copy(HIPS0).applyQuaternion(stage.quaternion); stage.position.set(x - v1.x, -v1.y, z - v1.z); stage.updateMatrixWorld(true); armsRoundHead(BONES);
    let low = Infinity;
    for (const f of FEET) if (BONES[f]) low = Math.min(low, BONES[f].getWorldPosition(v1).y - (f.endsWith('Base') ? .02 : .06));
    for (const [n, r] of Object.entries(TOUCH)) if (BONES[n]) low = Math.min(low, BONES[n].getWorldPosition(v1).y - r);
    return -low;
  }
  function lift(y) { stage.position.y += y; stage.updateMatrixWorld(true); }
  const where = (name, out = new THREE.Vector3()) => BONES[name]?.getWorldPosition(out) ?? out.set(0, 0, 0);

  return {
    BONES, compile, stand, apply, lift, where,
    // For shows that pose by their own rules (beach: reverse kinematics, a second player cloned from the model).
    model, stage,
    // The venue's lesson spot is the world's origin: the show's own coordinates are shifted by it.
    setOffset(x = 0, z = 0) { ox = x; oz = z; },
    offset: () => ({ x: ox, z: oz }),
    // Before the show: remember the coach as she is, then calibrate.
    begin() {
      saved = { bones: all.map(b => b.quaternion.clone()), position: stage.position.clone(), quaternion: stage.quaternion.clone() };
      calibrate();
    },
    // After: every bone and the stage back (the course pose does not reset neck, legs or feet).
    end() {
      if (!saved) return;
      all.forEach((b, i) => b.quaternion.copy(saved.bones[i]));
      stage.position.copy(saved.position); stage.quaternion.copy(saved.quaternion); stage.updateMatrixWorld(true);
      saved = null;
    },
    get ready() { return ready; },
    get missing() { return [...missing]; },
  };
}

// The coach's bones as loaded, before any pose: the rig calibrates from these.
export function captureRest(model) {
  const rest = new Map(); model.traverse(o => { if (o.isBone) rest.set(o, o.quaternion.clone()); });
  return rest;
}
