import { lifeAt } from './life.js?v=0.21.42';
import * as THREE from 'three';
import { motionAt } from './course.js?v=0.21.42';
import { FLOOR_BEND } from '../../courses/kit.js?v=0.21.42';
import { createDancePose } from './dance-pose.js?v=0.21.42';
import { easeHips, setEase } from './skin-ease.js?v=0.21.42';
import { bendSkin, withLunaBend, joinSeams } from './luna-bend.js?v=0.21.42';
import { bonesOf } from '../../show-kit/bones.js?v=0.21.42';
import { armsRoundHead, intoHead as intoItsHead } from './round-head.js?v=0.21.42';
import { hangSkirt, makeSkirt } from './skirt.js?v=0.21.42';

// Normalize the actual asset's forward direction before framing it. A camera
// on +Z must see the face even when an imported GLB uses another forward axis.
/** life: a clock (seconds) for her breathing and balance (life.js); none (tests, checks) and she holds still. */
export const TILT_HIP = .6, TILT_HIP_STUBBY = .44, TURN_OUT_THIGH = .5;
// A fold's legs: how far they lean back for the trunk's weight (rad, most where the trunk is level and reaches out farthest), and half the soft knees' bend.
export const FOLD_BACK = .19, FOLD_SOFT = 5 * Math.PI / 180;
// A lunge's legs (戰士二式) turn out 0.8 at the hip, the rest below the knee: all at the hip, the front thigh's inner side by the
// groin sank to 0.69 of its thickness (issue 1826); at 0.8 it keeps 0.80 and the knee over the toes. Under 0.75 the shin swings round the bent knee: its front loses its round (issue 1494) and the front knee no longer carries most (issue 1498).
export const TURN_OUT_LUNGE = .8;
// 側蹲式: how far the pelvis tips forward at the bottom (the weight over the feet, the chest still up), and how much of the straight leg's turn to its heel is at the hip.
export const SQUAT_PITCH = 34.5 * Math.PI / 180, SQUAT_TURN = .7, KNEE_OPENS = 45 * Math.PI / 180;
// The hip hinge keeps a straight back up to here (半前彎 is 92°); a deeper fold rounds and hangs (rig, fold).
export const FOLD_FLAT = THREE.MathUtils.degToRad(100);
// Her weight (地心引力, #1496): one table, src/coach/body/mass.js.
export { BODY_MASS } from '../body/mass.js?v=0.21.42';
import { BODY_MASS, SKIN, SKIN_MARK, skinLow, LIMB_SKIN } from '../body/mass.js?v=0.21.42';
/** easeSkin false: the GLB's own skin at the hips, knees and elbows, as any program would bend it (scripts/bent-body.mjs, to tell what the model does from what this file does).
 *  Luna with the shapes of her bent legs (luna-bend.js); preparePose is without them, for the tools that make them (tools/coach-glb/body-lab/c5/preview-loader.mjs). */
export function prepareStandingCoach(model, options={}) { return options.easeSkin === false ? preparePose(model, options) : withLunaBend(model, () => preparePose(model, options)); }
export function preparePose(model, {boneMap={},life=null,easeSkin=true}={}) {
  const bones = [];
  model.traverse((object) => {
    if (object.isBone) bones.push(object);
  });
  // She is turned to the front and put on her mat as her own stage has it, wherever the stage stands meanwhile: on a phone one
  // can be out in the town before she has loaded, the stage was turned about there, and she stood on it back to front from
  // then on: her head and feet one way, every pose the other (issue 942).
  const stage = model.parent, was = stage && { position: stage.position.clone(), quaternion: stage.quaternion.clone() };
  if (stage) { stage.position.set(0, 0, 0); stage.quaternion.identity(); stage.updateMatrixWorld(true); }
  // Keep the GLB's authored local rest transforms. This asset has a rotated,
  // scaled Character parent; Skeleton.pose() reconstructs the root from glTF
  // inverse-bind matrices in a different space and tips the body onto its back.
  model.updateMatrixWorld(true);
  const forward = new THREE.Vector3();
  const find = (suffix) => {const value=boneMap[suffix]??suffix;return typeof value==='string'?bones.find(b=>b.name===value)||bones.find(b=>b.name.endsWith(value)):bones.includes(value)?value:null;};
  for (const side of ['Left', 'Right']) {
    const foot = find(`${side}Foot`), toe = find(`${side}ToeBase`);
    if (foot && toe) forward.add(toe.getWorldPosition(new THREE.Vector3()).sub(foot.getWorldPosition(new THREE.Vector3())));
  }
  forward.y = 0;
  if (forward.lengthSq() > 1e-8) model.rotation.y -= Math.atan2(forward.x, forward.z);
  model.updateMatrixWorld(true);
  const pose = makeStretchPose(model,{boneMap,life,easeSkin});
  pose(0); // Standing, hands resting beside the body; no autoplay.
  const box = new THREE.Box3().setFromObject(model, true);
  model.scale.multiplyScalar(1.72 / box.getSize(new THREE.Vector3()).y);
  model.updateMatrixWorld(true);
  box.setFromObject(model, true);
  const center = box.getCenter(new THREE.Vector3());
  // A swept whale tail extends far behind the feet. Keep its wearer on her mark.
  const anchor = find('Hips');
  if (anchor?.userData.centerOnHips) { pose(0); anchor.getWorldPosition(center); }
  model.position.add(new THREE.Vector3(-center.x, .02 - box.min.y, -center.z));
  if (stage) { stage.position.copy(was.position); stage.quaternion.copy(was.quaternion); stage.updateMatrixWorld(true); }
  pose(0);
  return pose;
}

// The belly is skinned partly to the thighs, so lifting a thigh (squat, fold) pulled it in: the
// waist got a third thinner from front to back (the person, 2026-12-12: 「看一下腹部為什麼這麼細」).
// Vertices in front of the pelvis and above the hip joints move their thigh weight to the pelvis
// (easing in from the sides over BELLY_FRONT, or the flanks tear where the front ends),
// easing in over BELLY_RAMP (metres above the joints): none at the joints, so the groin
// still bends with the leg, all of it 25 cm up.
// Once per mesh, at rest, before any pose.
const BELLY_RAMP = [0, .25], BELLY_FRONT = [-.02, .08];
function keepBellyOnPelvis(model, hips, upLegs) {
  model.updateMatrixWorld(true);
  const joint = upLegs[0].getWorldPosition(new THREE.Vector3()).y, front = hips.getWorldPosition(new THREE.Vector3()).z, v = new THREE.Vector3();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || mesh.geometry.userData.bellyOnPelvis) return;
    const bones = mesh.skeleton.bones, pelvis = bones.indexOf(hips), legs = upLegs.map((b) => bones.indexOf(b));
    if (pelvis < 0 || legs.some((i) => i < 0)) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      const r = Math.min(1, Math.max(0, (v.y - joint - BELLY_RAMP[0]) / (BELLY_RAMP[1] - BELLY_RAMP[0]))), f = Math.min(1, Math.max(0, (v.z - front - BELLY_FRONT[0]) / (BELLY_FRONT[1] - BELLY_FRONT[0]))), k = r * r * (3 - 2 * r) * f * f * (3 - 2 * f); if (k <= 0) continue;
      let moved = 0, slot = -1, least = 0;
      for (let s = 0; s < 4; s++) {
        const bone = skinIndex.getComponent(i, s), w = skinWeight.getComponent(i, s);
        if (legs.includes(bone) && w) { moved += w * k; skinWeight.setComponent(i, s, w * (1 - k)); }
        if (bone === pelvis && w) slot = s;
        if (skinWeight.getComponent(i, s) < skinWeight.getComponent(i, least)) least = s;
      }
      if (!moved) continue;
      if (slot < 0) { slot = least; moved += skinWeight.getComponent(i, slot); skinIndex.setComponent(i, slot, pelvis); skinWeight.setComponent(i, slot, 0); }
      skinWeight.setComponent(i, slot, skinWeight.getComponent(i, slot) + moved);
    }
    skinIndex.needsUpdate = skinWeight.needsUpdate = true; mesh.geometry.userData.bellyOnPelvis = true;
  });
}

// 手臂垂下的位置 (the person, #2941 「手臂下垂的時候，偏後面」): seen from the side the hanging arm lies along her back: at the elbow its rear edge is
// flush with the back's, and the forearm hangs down from there, the hand never in front of the shoulder. So an arm at rest (the lessons' own
// depth, at), her trunk upright, goes back by ARM_HANG.back and its forearm by ARM_HANG.forearm, less: the elbow hangs loose, not bent backwards.
// Only at rest: raised out, sent forward or back by the pose, folded, or swinging as she walks, it goes as the pose says.
export const ARM_HANG = Object.freeze({ back: .19, forearm: .09, at: .06 });
// 手臂粗細 (the person, 2026-12-21 #1544 「手臂粗細怪怪的」, 晨光山式 on the iPhone): with the arms raised the half of the
// upper arm next to the shoulder stood out fat, with a step halfway to the elbow: the shoulder's cap and the armpit's
// skin keep their arms-down bulk, 1.44 times the width at the elbow (tests/helpers/arm-raised.js). A raised arm draws
// that bulk long and thin. So each upper arm gets a slimming bone at the shoulder joint, child of the arm and lying on
// it; the arm's own share of the skin from the joint to ARM_SLIM.to along the bone follows it, most at ARM_SLIM.most,
// none at either end (ARM_SLIM.from before the joint). Raised above shoulder height the bone narrows across the arm (not along it), up to ARM_SLIM.by
// with the arm straight up; at or below shoulder height it does nothing. Once per model; the returned function each pose.
// The same bone spreads the arm's turn about itself (issue 2019): the shoulder's skin does not turn with the arm all at once, as it does
// on a body; ARM_SLIM.back of the turn is taken back there, and it comes in along the arm. All at the joint, a quarter turn wrung the skin thin.
// Only the bulk she has goes: by is for arms bulk times as wide by the shoulder as by the elbow (Luna's); 阿中's and 阿橘's are less, and lose less, or they thin out.
export const ARM_SLIM = Object.freeze({ from: .03, most: .05, to: .19, by: .3, bulk: 1.385, back: .7 });
/** How much of each upper arm goes when it is raised (side.by): how wide its skin is by the shoulder, over how wide by the elbow. */
function bulks(model, sides) {
  const v = new THREE.Vector3(), wide = sides.map(() => [0, 0, 0, 0]);
  model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = mesh.geometry.attributes, own = sides.map((side) => mesh.skeleton.bones.indexOf(side.arm));
    for (let i = 0; i < position.count; i++) for (let s = 0; s < sides.length; s++) {
      let w = 0; for (let b = 0; b < 4; b++) if (skinIndex.getComponent(i, b) === own[s]) w += skinWeight.getComponent(i, b); if (own[s] < 0 || w < .5) continue;
      const { joint, along, length } = sides[s], t = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(joint).dot(along), at = t / length, part = at > .15 && at < .35 ? 0 : at > .6 && at < .85 ? 2 : -1; if (part < 0) continue;
      wide[s][part]++; wide[s][part + 1] += v.addScaledVector(along, -t).length();
    } });
  sides.forEach((side, s) => { const [n, near, m, far] = wide[s], bulk = n && m ? near / n / (far / m) : 1; side.by = ARM_SLIM.by * THREE.MathUtils.clamp((bulk - 1) / (ARM_SLIM.bulk - 1), 0, 1); });
}
function slimRaisedArms(model, arms) {
  model.updateMatrixWorld(true);
  const sides = arms.map(({ arm, forearm }) => { const slim = new THREE.Bone(); slim.name = arm.name + 'Slim'; arm.add(slim); slim.updateMatrixWorld(true); const long = forearm.position.clone().normalize(); // the arm's length in its own frame
    const joint = arm.getWorldPosition(new THREE.Vector3()); const along = forearm.getWorldPosition(new THREE.Vector3()).sub(joint), length = along.length(); return { slim, arm, long, joint, along: along.normalize(), length, by: 0 }; });
  bulks(model, sides);
  const v = new THREE.Vector3(), rebuilt = new Map();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || mesh.geometry.userData.armsSlim) return;
    let skeleton = rebuilt.get(mesh.skeleton);
    if (!skeleton) {
      const bones = [...mesh.skeleton.bones], inverses = mesh.skeleton.boneInverses.map((m) => m.clone());
      for (const side of sides) { const at = bones.indexOf(side.arm); if (at < 0) continue; bones.push(side.slim); inverses.push(inverses[at].clone()); }
      skeleton = new THREE.Skeleton(bones, inverses); rebuilt.set(mesh.skeleton, skeleton);
    }
    mesh.bind(skeleton, mesh.bindMatrix);
    const bones = skeleton.bones, { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (const side of sides) {
      const own = bones.indexOf(side.arm), to = bones.indexOf(side.slim); if (own < 0 || to < 0) continue;
      for (let i = 0; i < position.count; i++) {
        let from = -1, least = -1; for (let s = 0; s < 4; s++) { if (skinIndex.getComponent(i, s) === own) from = s; else if (least < 0 || skinWeight.getComponent(i, s) < skinWeight.getComponent(i, least)) least = s; }
        if (from < 0 || !skinWeight.getComponent(i, from)) continue;
        const t = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(side.joint).dot(side.along);
        // From none ARM_SLIM.from before the joint (her chest, neck and the top's edge stay) up to all at ARM_SLIM.most, then out again.
        if (t <= -ARM_SLIM.from || t >= ARM_SLIM.to) continue;
        const r = t <= ARM_SLIM.most ? (t + ARM_SLIM.from) / (ARM_SLIM.most + ARM_SLIM.from) : 1 - (t - ARM_SLIM.most) / (ARM_SLIM.to - ARM_SLIM.most), k = r * r * (3 - 2 * r), w = skinWeight.getComponent(i, from);
        // The slot of the bone that holds it least gives way: its weight goes to the other bones that are not the arm, each
        // by its share (in the armpit four bones hold a point, and a point left out stood beside slimmed ones as a step).
        const gone = skinWeight.getComponent(i, least); let rest = 0; for (let s = 0; s < 4; s++) if (s !== from && s !== least) rest += skinWeight.getComponent(i, s);
        if (gone > 0) { if (rest > 0) { for (let s = 0; s < 4; s++) if (s !== from && s !== least) skinWeight.setComponent(i, s, skinWeight.getComponent(i, s) * (1 + gone / rest)); } else skinWeight.setComponent(i, from, w + gone); }
        const own2 = skinWeight.getComponent(i, from);
        skinIndex.setComponent(i, least, to); skinWeight.setComponent(i, from, own2 * (1 - k)); skinWeight.setComponent(i, least, own2 * k);
      }
    }
    skinIndex.needsUpdate = skinWeight.needsUpdate = true; mesh.geometry.userData.armsSlim = true;
  });
  /** raise: 0 at or below shoulder height, 1 straight up. turned: what the arm has turned since it was aimed (in its own frame), of which only the turn about itself counts. */
  return (index, raise, turned = null) => { const { slim, long, by } = sides[index], k = 1 - by * raise, half = turned ? Math.atan2(long.x * turned.x + long.y * turned.y + long.z * turned.z, turned.w) : 0, about = 2 * (Math.abs(half) > Math.PI / 2 ? half - Math.sign(half) * Math.PI : half); // the short way: q and -q are one turn
    slim.scale.set(k, 1, k); slim.quaternion.setFromAxisAngle(long, -ARM_SLIM.back * about); slim.updateMatrixWorld(true); };
}

// 膝蓋的弧度 (the person, 2026-12-21 #1494 「膝蓋邊的弧度GLB有問題」): the skin round the knee was weighted to the thigh or
// the shin, so a bent knee folded into a corner and its front caved in (at a right angle the kneecap sank to 0.7 of its
// depth, in a squat to half). Spreading the weights alone gave little (0.8), as plain skinning loses volume at a bend.
// So each knee gets a half joint, as game bodies have: a bone at the knee, child of the thigh, that turns half as far as
// the shin. The skin within KNEE_BAND of the joint follows it, most at the joint, the rest of the thigh-and-shin weight
// on a smooth ramp (thigh above, shin below), and the bend becomes a round knee.
// Once per model, at rest, before any pose; kneeHalf() each pose.
// Behind the knee (#1822, the person: on hands and knees the calf looked sunk into the thigh, a V at the back of the knee) the
// wide ramp and the half joint pulled the skin there in toward the joint. There the ramp is KNEE_BACK of the band and the half
// joint holds KNEE_BACK_HALF of its share: the calf and the thigh meet in a crease; the front of the knee keeps its round.
export const KNEE_BAND = .09, KNEE_HALF = .5, KNEE_BACK = .6, KNEE_BACK_HALF = .6;
function roundKnees(model, legs) {
  model.updateMatrixWorld(true);
  const halves = legs.map(({ upLeg, leg }) => {
    const half = new THREE.Bone(); half.name = leg.name + 'Half';
    half.position.copy(leg.position); half.quaternion.copy(leg.quaternion); half.scale.copy(leg.scale);
    half.userData.half = { of: leg.name, rest: leg.quaternion.toArray(), share: KNEE_HALF }; upLeg.add(half); half.updateMatrixWorld(true);
    return { half, leg, rest: leg.quaternion.clone(), knee: leg.getWorldPosition(new THREE.Vector3()), axis: upLeg.getWorldPosition(new THREE.Vector3()).sub(leg.getWorldPosition(new THREE.Vector3())).normalize(), upLeg };
  });
  const v = new THREE.Vector3(), radial = new THREE.Vector3(), rebuilt = new Map(), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()));
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || mesh.geometry.userData.kneesRound) return;
    let skeleton = rebuilt.get(mesh.skeleton);
    if (!skeleton) {
      const bones = [...mesh.skeleton.bones], inverses = mesh.skeleton.boneInverses.map((m) => m.clone());
      for (const h of halves) { const at = bones.indexOf(h.leg); if (at < 0) continue; bones.push(h.half); inverses.push(inverses[at].clone()); }
      skeleton = new THREE.Skeleton(bones, inverses); rebuilt.set(mesh.skeleton, skeleton);
    }
    mesh.bind(skeleton, mesh.bindMatrix);
    const bones = skeleton.bones, { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (const h of halves) {
      const thigh = bones.indexOf(h.upLeg), shin = bones.indexOf(h.leg), mid = bones.indexOf(h.half); if (thigh < 0 || shin < 0 || mid < 0) continue;
      for (let i = 0; i < position.count; i++) {
        let of = false; for (let s = 0; s < 4; s++) { const j = skinIndex.getComponent(i, s); if (j === thigh || j === shin) of = true; }
        if (!of) continue; // nearly all of them, so before anything is made for the point (issue 2148)
        const slot = { [thigh]: -1, [shin]: -1, [mid]: -1 };
        for (let s = 0; s < 4; s++) { const j = skinIndex.getComponent(i, s); if (j in slot) slot[j] = s; }
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        const d = v.sub(h.knee).dot(h.axis); if (Math.abs(d) >= KNEE_BAND) continue;
        const w = (s) => s >= 0 ? skinWeight.getComponent(i, s) : 0, both = w(slot[thigh]) + w(slot[shin]) + w(slot[mid]);
        const front = THREE.MathUtils.smoothstep(radial.copy(v).addScaledVector(h.axis, -d).normalize().dot(fwd), -.3, .3), band = KNEE_BAND * (KNEE_BACK + (1 - KNEE_BACK) * front);
        const r = THREE.MathUtils.clamp((d + band) / (2 * band), 0, 1), up = r * r * (3 - 2 * r), c = 1 - Math.abs(d) / KNEE_BAND, bell = c * c * (3 - 2 * c) * (KNEE_BACK_HALF + (1 - KNEE_BACK_HALF) * front);
        const want = { [mid]: both * bell, [thigh]: both * (1 - bell) * up, [shin]: both * (1 - bell) * (1 - up) };
        // Free slots for the bones it lacks: the ones with the least weight (moved onto the knee's bones first).
        for (const j of [mid, thigh, shin]) if (slot[j] < 0 && want[j] > 1e-4) {
          let least = -1; for (let s = 0; s < 4; s++) if (!Object.values(slot).includes(s) && (least < 0 || w(s) < w(least))) least = s;
          if (least < 0 || w(least) > .02) continue;
          slot[j] = least; skinIndex.setComponent(i, least, j); skinWeight.setComponent(i, least, 0);
        }
        let lost = 0; for (const j of [mid, thigh, shin]) { if (slot[j] >= 0) skinWeight.setComponent(i, slot[j], want[j]); else lost += want[j]; }
        if (lost) { const k = slot[thigh] >= 0 && up > .5 ? thigh : slot[shin] >= 0 ? shin : thigh; skinWeight.setComponent(i, slot[k], w(slot[k]) + lost); }
      }
    }
    skinIndex.needsUpdate = skinWeight.needsUpdate = true; mesh.geometry.userData.kneesRound = true;
  });
  return () => { for (const h of halves) { h.half.quaternion.copy(h.rest).slerp(h.leg.quaternion, KNEE_HALF); h.half.position.copy(h.leg.position); h.half.updateMatrixWorld(true); } };
}

// 半關節 (the person, 2026-12-24 #2060 「GLB file 形變很嚴重」): skin shared between two bones is drawn at the mean of where each puts it, and
// with the bones far apart the mean falls in toward the joint: a thigh lifted to the side left a square notch at the outer hip and
// lumps in the groin. So a hip and an elbow have a half joint, a bone at the joint that
// turns half as far as the limb. A point that both bones hold gives it the part they share: twice the smaller share, half from each,
// so it still turns as far as before, in two steps of half the angle. The smaller share is then 0, and its place holds the half joint.
// The front of the hip has none: there the skin folds, and held round it left a slit beside the shorts in a squat (CREASE: where, by the way
// out from the joint). In 樹式 the thigh turns out about its own length by as much as it lifts, and the groin does not turn with it: there the
// half joint takes the lift and TREE_TURNS of its half of the turn (the shorts crumpled and a corner stood out in front).
// Once per model, at rest, before any pose; the returned function each pose, with how far the foot is up in 樹式.
const CREASE = [.35, .9], TREE_TURNS = .3;
function halfJoints(model, pairs) {
  model.updateMatrixWorld(true);
  const halves = pairs.map(({ from, to }) => { const half = new THREE.Bone(); half.name = to.name + 'Half'; half.userData.half = { of: to.name, rest: to.quaternion.toArray(), share: .5 }; half.userData.between = [from.name, to.name] /* names, not the bones: three copies userData as JSON when a show makes her double (beach, fighter, wrestle; issue 2090) */; half.position.copy(to.position); half.quaternion.copy(to.quaternion); half.scale.copy(to.scale); to.parent.add(half); half.updateMatrixWorld(true); return { half, from, to, rest: to.quaternion.clone(), at: to.getWorldPosition(new THREE.Vector3()), along: /UpLeg$/.test(to.name) ? to.children.find((c) => c.isBone && c !== half).position.clone().normalize() : null }; }), rebuilt = new Map(), v = new THREE.Vector3();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || mesh.geometry.userData.halfJoints) return;
    let skeleton = rebuilt.get(mesh.skeleton);
    if (!skeleton) {
      const bones = [...mesh.skeleton.bones], inverses = mesh.skeleton.boneInverses.map((m) => m.clone());
      for (const h of halves) { const at = bones.indexOf(h.to); if (at < 0) continue; bones.push(h.half); inverses.push(inverses[at].clone()); }
      skeleton = new THREE.Skeleton(bones, inverses); rebuilt.set(mesh.skeleton, skeleton);
    }
    mesh.bind(skeleton, mesh.bindMatrix);
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const at = new Map(halves.map((h) => [skeleton.bones.indexOf(h.to), { from: skeleton.bones.indexOf(h.from), mid: skeleton.bones.indexOf(h.half), at: h.along ? h.at : null }]).filter(([to, h]) => to >= 0 && h.from >= 0));
    for (let i = 0; i < skinIndex.count; i++) for (let b = 0; b < 4; b++) {
      const h = at.get(skinIndex.getComponent(i, b)), wb = h ? skinWeight.getComponent(i, b) : 0; if (!wb) continue;
      for (let a = 0; a < 4; a++) {
        const wa = skinIndex.getComponent(i, a) === h.from ? skinWeight.getComponent(i, a) : 0; if (!wa) continue;
        if (h.at) mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(h.at);
        const min = Math.min(wa, wb), share = h.at ? 1 - THREE.MathUtils.smoothstep(v.z / Math.max(1e-6, Math.hypot(v.x, v.z)), ...CREASE) : 1; if (share < .01) break;
        // Part of what they share: all three have a place, the half joint in the smallest of the other two. With no small one, all or nothing.
        let free = -1; for (let c = 0; c < 4; c++) if (c !== a && c !== b && (free < 0 || skinWeight.getComponent(i, c) < skinWeight.getComponent(i, free))) free = c;
        const lost = skinWeight.getComponent(i, free), part = share < .99 && lost < .05; if (!part && share < .5) break;
        if (part) { skinWeight.setComponent(i, a, wa - min * share + lost / 2); skinWeight.setComponent(i, b, wb - min * share + lost / 2); skinIndex.setComponent(i, free, h.mid); skinWeight.setComponent(i, free, 2 * min * share); break; }
        const least = wa < wb ? a : b, most = wa < wb ? b : a; skinWeight.setComponent(i, most, Math.abs(wa - wb)); skinIndex.setComponent(i, least, h.mid); skinWeight.setComponent(i, least, 2 * min); break;
      }
    }
    joinSeams(mesh);
    skinIndex.needsUpdate = skinWeight.needsUpdate = true; mesh.geometry.userData.halfJoints = true;
  });
  const swing = new THREE.Quaternion(), twist = new THREE.Quaternion(), none = new THREE.Quaternion(), back = new THREE.Quaternion(), shorter = (q) => (q.w < 0 ? q.set(-q.x, -q.y, -q.z, -q.w) : q);
  // An elbow bends and turns about its own length: half of each. Half of both as one turn has two answers at half a turn, and 阿橘's forearm went to the other in one frame (手後背接觸, #2060).
  const lengths = new Map(halves.filter((h) => !h.along).map((h) => { const next = h.to.children.find((c) => c.isBone && c !== h.half); return [h, next ? next.position.clone().normalize() : null]; }));
  return (tree = 0) => { for (const h of halves) {
    const length = lengths.get(h);
    if (length) {
      swing.copy(h.rest).invert().multiply(h.to.quaternion); const d = length.dot(swing); shorter(twist.set(length.x * d, length.y * d, length.z * d, swing.w).normalize()); shorter(swing.multiply(back.copy(twist).invert()));
      h.half.quaternion.copy(h.rest).multiply(swing.slerp(none, .5)).multiply(twist.slerp(none, .5));
    } else if (tree && h.along) { // the lift and the turn about the thigh's own length, each by its share
      swing.copy(h.rest).invert().multiply(h.to.quaternion); const d = h.along.dot(swing); shorter(twist.set(h.along.x * d, h.along.y * d, h.along.z * d, swing.w).normalize()); shorter(swing.multiply(back.copy(twist).invert()));
      h.half.quaternion.copy(h.rest).multiply(swing.slerp(none, .5)).multiply(twist.slerp(none, 1 - .5 * THREE.MathUtils.lerp(1, TREE_TURNS, tree)));
    } else h.half.quaternion.copy(h.rest).slerp(h.to.quaternion, .5);
    h.half.position.copy(h.to.position); h.half.updateMatrixWorld(true); } };
}

/** A stance wider than this (across, over the legs' height) at rest is straightened. */
const STANCE_SLANT = .035;
const halvesOf = new WeakMap();
/** A show turns her bones itself (show-kit/bones.js), and her double's are a copy: each half joint goes its share of the way after the bone it is for, or the skin at her hips, knees and elbows stays behind. */
export function followHalves(model) {
  let list = halvesOf.get(model);
  if (!list) { const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    list = Object.values(bones).filter((b) => bones[b.userData.half?.of]).map((half) => { const { of, rest, share } = half.userData.half; return { half, bone: bones[of], rest: new THREE.Quaternion().fromArray(rest), share }; }); list.bones = bonesOf(model); halvesOf.set(model, list); }
  armsRoundHead(list.bones); // where the show's own hands (a grip, a ball) took an arm into a wide head
  for (const { half, bone, rest, share } of list) { half.quaternion.copy(rest).slerp(bone.quaternion, share); half.position.copy(bone.position); }
  setEase(model); hangSkirt(model); bendSkin(model);
}

// Set bone world directions using bind-pose orientations so twisting is preserved.
// The GLB's embedded SambaDance clip is deliberately not used.
export function makeStretchPose(model, {boneMap={}, life=null, easeSkin=true}={}) {
  let sport01 = false;
  model.traverse(o => { if (o.geometry?.userData?.sport01) sport01 = true; });
  const bones = [];
  model.traverse((o) => { if (o.isBone) bones.push(o); });
  const rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
  const find = (suffix) => {const value=boneMap[suffix]??suffix;return typeof value==='string'?bones.find(b=>b.name===value)||bones.find(b=>b.name.endsWith(value)):bones.includes(value)?value:null;};
  const origin = new THREE.Vector3(), end = new THREE.Vector3();
  const currentDir = new THREE.Vector3(), worldQ = new THREE.Quaternion();
  const parentQ = new THREE.Quaternion(), correction = new THREE.Quaternion();
  const spine = ['Spine', 'Spine1', 'Spine2'].map(find);
  if (spine.some((bone) => !bone)) throw new Error('Model is missing the required spine bones');
  const arms = ['Left', 'Right'].map((side, i) => {
    const arm = find(`${side}Arm`), forearm = find(`${side}ForeArm`), hand = find(`${side}Hand`);
    if (!arm || !forearm || !hand) throw new Error('Model is missing the required arm bones');
    return { arm, forearm, hand, collar: find(`${side}Shoulder`), sign: i === 0 ? 1 : -1, key: i === 0 ? 'left' : 'right' };
  });
  // Legs are optional for the older lessons (arms only) but needed for star pose.
  const legs = ['Left', 'Right'].map((side, i) => ({ upLeg: find(`${side}UpLeg`), leg: find(`${side}Leg`), foot: find(`${side}Foot`), toe: find(`${side}ToeBase`), sign: i === 0 ? 1 : -1, key: i === 0 ? 'left' : 'right' })).filter((leg) => leg.upLeg && leg.foot);
  // Standing, a coach's legs are plumb under the hips, whatever stance the model was made in (阿中's feet were twice as wide as his hips,
  // and in a lunge his front knee fell in 6 cm: the shin kept that slant). Straightened once, before anything is measured at rest.
  model.updateMatrixWorld(true);
  for (const l of legs) {
    if (!l.leg) continue; const [hip, knee, ankle] = [l.upLeg, l.leg, l.foot].map((b) => b.getWorldPosition(new THREE.Vector3())), sole = l.foot.getWorldQuaternion(new THREE.Quaternion());
    if (Math.abs(ankle.x - hip.x) / (hip.y - ankle.y) < STANCE_SLANT) continue;
    const plumb = (from, to) => { const way = to.clone().sub(from), long = way.length(); way.x = 0; return way.setY(-Math.sqrt(Math.max(0, long * long - way.z * way.z))).normalize(); };
    aim(l.upLeg, l.leg, plumb(hip, knee)); aim(l.leg, l.foot, plumb(knee, ankle));
    l.foot.parent.getWorldQuaternion(parentQ).invert(); l.foot.quaternion.copy(parentQ.multiply(sole)).normalize(); l.foot.updateWorldMatrix(false, true);
    for (const b of [l.upLeg, l.leg, l.foot]) rest.set(b, b.quaternion.clone());
  }
  const hips = find('Hips'), hipsRest = hips?.position.clone(), neck = find('Neck'), head = find('Head');
  // Hips wide for the legs' length (阿橘): the groin's skin has less to give, so a sideways bend takes less of it there.
  const tiltHip = legs.length === 2 && legs.every((l) => l.foot) && Math.abs(legs[0].upLeg.getWorldPosition(origin).x - legs[1].upLeg.getWorldPosition(end).x) / (origin.y - legs[0].foot.getWorldPosition(end).y) > .31 ? TILT_HIP_STUBBY : TILT_HIP;
  if (easeSkin && hips && legs.length === 2 && legs.every((l) => l.leg && l.toe)) makeSkirt(model, hips, legs);
  if (hips && legs.length === 2) keepBellyOnPelvis(model, hips, legs.map((l) => l.upLeg));
  const kneeHalf = easeSkin && legs.length && legs.every((l) => l.upLeg && l.leg) ? roundKnees(model, legs) : () => {};
  const bendHalves = easeSkin && hips && legs.length === 2 && legs.every((l) => l.leg) ? halfJoints(model, [...legs.map((l) => ({ from: hips, to: l.upLeg })), ...arms.map((a) => ({ from: a.arm, to: a.forearm }))]) : () => {};
  if (easeSkin && hips && legs.length === 2 && legs.every((l) => l.leg)) easeHips(model, hips, legs, () => { kneeHalf(); bendHalves(); });
  const halfway = (tree) => { kneeHalf(); bendHalves(tree); setEase(model); hangSkirt(model); };
  const slimArm = slimRaisedArms(model, arms);
  function aim(bone, child, target) {
    bone.getWorldPosition(origin); child.getWorldPosition(end);
    currentDir.subVectors(end, origin).normalize();
    bone.getWorldQuaternion(worldQ);
    correction.setFromUnitVectors(currentDir, target);
    worldQ.premultiply(correction);
    bone.parent.getWorldQuaternion(parentQ).invert();
    bone.quaternion.copy(parentQ.multiply(worldQ)).normalize();
    bone.updateWorldMatrix(false, true);
  }
  // Turns a bone about a world axis, keeping its children attached.
  const LOOK = -5 * Math.PI / 180, LOOK_MOST = 35 * Math.PI / 180, headFace = head ? new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert()) : null; // where a lifted face looks; how far the head bends back on the neck for it
  const TREE_THIGH = THREE.MathUtils.degToRad(55), TREE_KNEE = THREE.MathUtils.degToRad(150), TREE_FORWARD = THREE.MathUtils.degToRad(35);
  const KNEE_OUT = .22, ANKLE_FOLD = THREE.MathUtils.degToRad(15), SHOULDER_LIFT = THREE.MathUtils.degToRad(58); // matched to photos of people with arms overhead: the shoulder joint ends ~4 cm under the head joint (issue 426). At 40° it ended 7 cm under, the arms stood away from her head (#1544, the person's photos); 58° gives 3.7 cm (tests/arm-raised.test.js)
  function turn(bone, axis, angle) {
    if (!bone || !angle) return;
    bone.getWorldQuaternion(worldQ);
    correction.setFromAxisAngle(axis, angle);
    worldQ.premultiply(correction);
    bone.parent.getWorldQuaternion(parentQ).invert();
    bone.quaternion.copy(parentQ.multiply(worldQ)).normalize();
    bone.updateWorldMatrix(false, true);
  }
  // Each hand's length and palm, in the hand bone's own frame, from the skin at rest (issue 426, the
  // person's picture: arms overhead, wrists straight, palms facing each other). The hand bone has no
  // child to aim at, so the skin says where the fingers point (its longest axis) and where the palm faces
  // (its flattest axis, turned toward the body as it is at rest).
  model.updateMatrixWorld(true);
  const handFrames = new Map(), vtx = new THREE.Vector3();
  for (const { hand, sign } of arms) {
    // A hand with finger bones: the fingers point from the wrist to the middle knuckle, the palm's width runs
    // from the little finger's knuckle to the index finger's. The skin's shape below guessed it on a hand
    // whose palm is about as wide as it is long, and bent the wrists back (the person, 2026-12-14: 「手掌要直」).
    const knuckle = n => hand.children.find(b => b.isBone && b.name.endsWith(n));
    const middle = knuckle('HandMiddle1'), index = knuckle('HandIndex1'), pinky = knuckle('HandPinky1');
    if (middle && index && pinky) {
      const joint = hand.getWorldPosition(new THREE.Vector3()), length = middle.getWorldPosition(new THREE.Vector3()).sub(joint).normalize();
      const width = index.getWorldPosition(new THREE.Vector3()).sub(pinky.getWorldPosition(new THREE.Vector3()));
      width.addScaledVector(length, -width.dot(length)).normalize();
      // The palm's side from the hand's own handedness: fingers × (little → index knuckle), turned by the side, is
      // where the palm faces (down at rest in her T). It was the flat axis turned by its x, which at rest is about 0,
      // so a hand could take its back for its palm and show the palm outward overhead (the person, 2026-12-20:
      // 「雙手向上，手掌朝內，不是朝外」; Yoga Journal, Upward Salute: palms facing each other).
      const palm = length.clone().cross(width).multiplyScalar(sign).normalize();
      const inv = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
      handFrames.set(hand, { length: length.applyQuaternion(inv), palm: palm.applyQuaternion(inv) });
      continue;
    }
    const pts = [];
    model.traverse(o => {
      if (!o.isSkinnedMesh || !o.skeleton) return;
      const k = o.skeleton.bones.indexOf(hand); if (k < 0) return;
      const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
      for (let i = 0; i < si.count; i++) for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === k && sw.getComponent(i, c) > .5) { o.getVertexPosition(i, vtx); pts.push(vtx.clone().applyMatrix4(o.matrixWorld)); break; }
    });
    if (pts.length < 20) continue;
    const joint = hand.getWorldPosition(new THREE.Vector3()), mean = pts.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(pts.length);
    const C = [[0,0,0],[0,0,0],[0,0,0]];
    for (const q of pts) { const d = [q.x - mean.x, q.y - mean.y, q.z - mean.z]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += d[r] * d[c]; }
    const mul = v => new THREE.Vector3(C[0][0]*v.x+C[0][1]*v.y+C[0][2]*v.z, C[1][0]*v.x+C[1][1]*v.y+C[1][2]*v.z, C[2][0]*v.x+C[2][1]*v.y+C[2][2]*v.z);
    const power = (v, off) => { for (let n = 0; n < 60; n++) { v = mul(v); if (off) v.addScaledVector(off, -v.dot(off)); v.normalize(); } return v; };
    const length = power(mean.clone().sub(joint).normalize());
    if (length.dot(mean.clone().sub(joint)) < 0) length.negate();
    const width = power(new THREE.Vector3(.3, .5, .8).normalize(), length), palm = length.clone().cross(width).normalize();
    if (palm.x * sign > 0) palm.negate();
    const inv = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    handFrames.set(hand, { length: length.applyQuaternion(inv), palm: palm.applyQuaternion(inv) });
  }
  // The elbow is a hinge: it bends only toward its crease. At rest (arms out, palms down) the crease faces her front: across the
  // arm's length and the palm. Kept in the upper arm's own frame, so bend() can turn the arm until the crease is where the forearm goes.
  const creases = new Map(), HINGE = [.1, .9]; // radians of elbow bend over which the arm turns: a straight arm has no crease to follow
  for (const { arm, forearm, hand, sign } of arms) {
    const f = handFrames.get(hand); if (!f || !arm || !forearm) continue;
    const along = forearm.getWorldPosition(new THREE.Vector3()).sub(arm.getWorldPosition(new THREE.Vector3())).normalize(), palm = f.palm.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    creases.set(arm, palm.cross(along).multiplyScalar(sign).normalize().applyQuaternion(arm.getWorldQuaternion(new THREE.Quaternion()).invert()));
  }
  // The upper arm turns about itself as the elbow bends (issue 2019, the person: 「手拉起來的過程裡面是需要旋轉的」): in 仙人掌 it had
  // turned 7° on the way up and the elbow folded sideways; it turns out a quarter turn, and the palm comes to face the front by itself.
  // A quarter turn is also the most a shoulder has: beyond it the skin was wrung to .4 of its width (手後背接觸, issue 2031).
  function hinge(arm, forearm, way) {
    const crease = creases.get(arm); if (!crease) return;
    arm.getWorldPosition(origin); forearm.getWorldPosition(end); const bent = currentDir.subVectors(end, origin).normalize().angleTo(way);
    roll(arm, forearm, crease, way, THREE.MathUtils.smoothstep(bent, ...HINGE), Math.PI / 2);
  }
  const handQ = new THREE.Quaternion(), twistQ = new THREE.Quaternion(), fingers = new THREE.Vector3(), palmNow = new THREE.Vector3(), palmWant = new THREE.Vector3(), forearmDir = new THREE.Vector3();
  // Straightens the wrist (fingers along the forearm), in every pose, and turns the palm toward the midline by amount k.
  // The palm faces the midline, never away (2026-12-20: 「手掌朝內，不是朝外」). The turn is shared along the arm
  // (below), so the upper arm does not twist thick (2026-12-14: 「手臂伸高的姿勢,手臂很怪」).
  function straightHand(forearm, hand, sign, k) {
    const f = handFrames.get(hand); if (!f) return;
    forearm.getWorldPosition(origin); hand.getWorldPosition(end); forearmDir.subVectors(end, origin).normalize();
    // The palm's turn is shared by the upper arm (.3), the forearm (.5: it turns the most in a body) and the wrist, as a body
    // shares it, so no one joint's skin twists. An arm going up turns OUT: the palm comes to the front on its way to the midline
    // (issue 2019; it had turned in, the palm to the back, which pinches the shoulder). About half a turn, always that way round,
    // so it never changes sides in the middle of a move (#1906). A forearm folded down behind the head (手後背接觸) takes the
    // short way, and passes 180° with no turn at all.
    const level = THREE.MathUtils.smoothstep(forearmDir.y, -.12, .12);
    const palmTurn = () => {
      let angle = Math.atan2(palmNow.clone().cross(palmWant).dot(forearmDir), palmNow.dot(palmWant));
      const under = angle * Math.min(1, (Math.PI - Math.abs(angle)) / (Math.PI / 3)) * k, over = (angle * sign > .35 ? angle - sign * 2 * Math.PI : angle) * THREE.MathUtils.smoothstep(k, 0, .75); // .35: already past the midline by a little is there, not a whole turn away; .75: from shoulder height on, done before the arm is up
      return THREE.MathUtils.lerp(under, over, level); // as the forearm passes level, from the one to the other by degrees: at once, the palm jumped 8° in every arm circle (#2441)
    };
    for (const [bone, share] of [[forearm.parent, .3], [forearm, .5], [null, 0]]) {
      hand.getWorldQuaternion(worldQ);
      fingers.copy(f.length).applyQuaternion(worldQ);
      handQ.setFromUnitVectors(fingers, forearmDir);
      palmNow.copy(f.palm).applyQuaternion(worldQ).applyQuaternion(handQ); palmNow.addScaledVector(forearmDir, -palmNow.dot(forearmDir)).normalize();
      palmWant.set(-sign, 0, 0); own(palmWant); palmWant.addScaledVector(forearmDir, -palmWant.dot(forearmDir)).normalize();
      if (!share) break;
      turn(bone, forearmDir, palmTurn() * share);
    }
    twistQ.setFromAxisAngle(forearmDir, palmTurn());
    handQ.premultiply(twistQ);
    correction.copy(handQ);
    worldQ.premultiply(correction);
    hand.parent.getWorldQuaternion(parentQ).invert();
    hand.quaternion.copy(parentQ.multiply(worldQ)).normalize();
    hand.updateWorldMatrix(false, true);
  }
  // The fingers of a stretched arm go on along it, long; hanging, they keep their curl.
  const THUMB_OUT = 38 * Math.PI / 180;
  function longHand(hand, k) {
    const f = handFrames.get(hand); if (!f || k <= 0) return; const along = f.length.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    hand.traverse((b) => { if (b === hand || !b.isBone || /Thumb/.test(b.name)) return; const next = b.children.find((c) => c.isBone); if (!next || /[1]$/.test(b.name) === false && !/[2]$/.test(b.name)) return;
      const way = next.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(); aim(b, next, way.lerp(along, .8 * k).normalize()); });
  }
  // The thumb beside the hand, not standing out from it, nor through what the palm lies on.
  function thumbIn(hand, k) {
    const f = handFrames.get(hand), one = hand.children.find((b) => b.isBone && b.name.endsWith('HandThumb1')), two = one?.children.find((b) => b.isBone), tip = handTip(hand); if (!f || !two || !tip || k <= 0) return;
    const at = (b) => b.getWorldPosition(new THREE.Vector3()), palm = f.palm.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())), flat = (d) => d.addScaledVector(palm, -d.dot(palm)).normalize(), along = flat(at(tip).sub(at(hand))), out = flat(at(two).sub(at(hand))); out.addScaledVector(along, -out.dot(along)).normalize();
    [[one, two, THUMB_OUT], [two, two.children.find((b) => b.isBone), THUMB_OUT / 2]].forEach(([b, next, by]) => { if (next) aim(b, next, at(next).sub(at(b)).normalize().lerp(along.clone().multiplyScalar(Math.cos(by)).addScaledVector(out, Math.sin(by)).addScaledVector(palm, -.12), k).normalize()); });
  }
  // Each foot's sole in its own frame, from her standing at rest (the sole faces down).
  const soleFrames = new Map(legs.filter((l) => l.foot && l.toe).map((l) => [l.foot, new THREE.Vector3(0, -1, 0).applyQuaternion(l.foot.getWorldQuaternion(new THREE.Quaternion()).invert())]));
  // Turns a bone about its own length (bone → child) until its side `local` (in its own frame) faces `want` as
  // nearly as it can; share < 1 turns only that part of the way. Returns the angle it still lacks.
  const rollAxis = new THREE.Vector3(), rollNow = new THREE.Vector3(), rollWant = new THREE.Vector3();
  function roll(bone, child, local, want, share = 1, most = Math.PI, spin = 0 /* near half a turn, the way round to take (+1 or -1 about bone → child) */) {
    bone.getWorldPosition(origin); child.getWorldPosition(end); rollAxis.subVectors(end, origin).normalize();
    rollNow.copy(local).applyQuaternion(bone.getWorldQuaternion(worldQ)); rollNow.addScaledVector(rollAxis, -rollNow.dot(rollAxis));
    rollWant.copy(want).addScaledVector(rollAxis, -want.dot(rollAxis));
    if (rollNow.lengthSq() < 1e-8 || rollWant.lengthSq() < 1e-8) return 0;
    rollNow.normalize(); rollWant.normalize();
    let angle = THREE.MathUtils.clamp(Math.atan2(rollAxis.dot(new THREE.Vector3().crossVectors(rollNow, rollWant)), rollNow.dot(rollWant)), -most, most)
      * (most < Math.PI ? Math.min(1, (Math.PI - rollNow.angleTo(rollWant)) / (Math.PI / 6)) : 1); // straight behind: neither way round, not from one limit to the other in a frame
    if (angle * spin < -2.3) angle += 2 * Math.PI * spin;
    turn(bone, rollAxis.clone(), angle * share); return angle * (1 - share);
  }
  const restFeet = legs.map(() => ({ at: new THREE.Vector3(), q: new THREE.Quaternion() })), nowFoot = new THREE.Vector3();
  const upWorld = new THREE.Vector3(), upAxis = new THREE.Vector3(0, 1, 0);
  const target = new THREE.Vector3();
  // Directions are in the coach's own space (facing +Z), turned by the stage's rotation, so the
  // same pose works when 娛樂模式 turns the coach around (the stage is the model's parent).
  const facing = new THREE.Quaternion();
  const bendAxis = new THREE.Vector3(0, 0, 1), bendWorld = new THREE.Vector3(), swingWorld = new THREE.Vector3();
  const own = v => v.applyQuaternion(facing);
  // motion: an explicit pose for 娛樂模式 (play-motion.js) instead of a lesson's;
  // legSwing {left, right}: each leg forward (+) or back (−) in radians; bounce: metres up.
  // floor: angles in degrees in her side plane, from her forward toward up (90 = up, -90 = down, 180 = back):
  // trunk (pelvis to neck), arch (+ the chest lifts, cow; − it rounds, cat), head (neck to head), thigh, shin,
  // foot (heel to toe), arm, forearm, hand (wrist to fingers). Standing is trunk 90, thigh −90, shin −90, foot 0.
  const FLOOR_REST = { hand: .025, finger: .015, knee: .05, toe: .02, ankle: .06, hips: .1, chest: .11, head: .1 };
  // The trunk and head rest on their own skin (body/mass.js SKIN, #1648): at rest, each keeps its outermost skin points, each
  // way and between, as points on it.
  // Which points each bone has a share of, found in one walk over the skin and not one for each bone (issue 2148).
  const shares = new Map(), sharesOf = (o) => { let of = shares.get(o); if (of) return of; const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; shares.set(o, of = o.skeleton.bones.map(() => []));
    for (let i = 0; i < si.count; i++) for (let c = 0; c < 4; c++) if (sw.getComponent(i, c)) of[si.getComponent(i, c)]?.push(i); return of; };
  for (const bone of [...SKIN, ...LIMB_SKIN, 'LeftUpLeg', 'RightUpLeg'].map(find).filter(Boolean)) {
    const inv = bone.matrixWorld.clone().invert(), pts = [];
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const k = o.skeleton.bones.indexOf(bone), halves = new Set(o.skeleton.bones.flatMap((b, j) => (b.userData.between?.includes(bone.name) ? [j] : []))), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; if (k < 0 || !si || !sw) return;
      const of = sharesOf(o), mine = halves.size ? Uint32Array.from(new Set([k, ...halves].flatMap((j) => of[j]))).sort() : new Set(of[k]);
      for (const i of mine) {
        let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === k) w += sw.getComponent(i, c); else if (halves.has(si.getComponent(i, c))) w += sw.getComponent(i, c) / 2; // a half joint's point is half its bone's
        if (w >= .5) { o.getVertexPosition(i, vtx); pts.push(vtx.applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone()); }
      }
    });
    const near = /Leg$/.test(bone.name) ? pts.filter((q) => q.length() * bone.getWorldScale(vtx).x < .12) : pts; // what a shin rests on is its knee, not its ankle
    const flat = new Float64Array(near.length * 3); near.forEach((q, n) => q.toArray(flat, n * 3)); // 26 ways over every point: numbers in a row, not an object each
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      if (!x && !y && !z) continue; const way = new THREE.Vector3(x, y, z).normalize(), { x: wx, y: wy, z: wz } = way; let best = null, far = -Infinity;
      for (let n = 0, at = 0; at < flat.length; n++, at += 3) { const d = flat[at] * wx + flat[at + 1] * wy + flat[at + 2] * wz; if (d > far) { far = d; best = near[n]; } }
      if (best) { const m = new THREE.Object3D(); m.name = SKIN_MARK; m.position.copy(best); bone.add(m); }
    }
  }
  // Where a part rests: origin is set to it, the flesh under it returned (0 on its own skin).
  const restAt = (b, r) => { const w = skinLow(b); if (w) { origin.set(w[0], w[1], w[2]); return 0; } b.getWorldPosition(origin); return r; };
  const footSlope = (() => { const l = legs.find((x) => x.toe); if (!l) return 0; l.foot.getWorldPosition(origin); l.toe.getWorldPosition(end); return Math.atan2(origin.y - end.y, Math.hypot(end.x - origin.x, end.z - origin.z)) * 180 / Math.PI; })();
  const floorDir = new THREE.Vector3();
  const sideDir = (deg) => own(floorDir.set(0, Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180))).clone();
  const down = new THREE.Vector3(0, -1, 0);
  function flatFingers(hand, k) {
    if (k <= 0) return;
    hand.traverse((b) => {
      if (b === hand || !b.isBone) return; const next = b.children.find((c) => c.isBone); if (!next) return;
      b.getWorldPosition(origin); next.getWorldPosition(end); const way = end.clone().sub(origin); way.y *= 1 - k; if (/Thumb1$/.test(b.name)) way.y += .25 * k * way.length(); aim(b, next, way.normalize());
    });
  }
  // The same on the way there from a hand that hangs: each finger an even part of the way from how it is to lying flat, not by its height (one that hangs straight down has no way to lie yet).
  function layFingers(hand, k, ahead) {
    if (k <= 0) return; const fingers = []; hand.traverse((b) => { if (b !== hand && b.isBone && rest.has(b)) fingers.push([b, b.quaternion.clone()]); });
    const flat = ahead.clone().setY(0).normalize(); for (const [b] of fingers) { const next = b.children.find((c) => c.isBone); if (!next || /Thumb/.test(b.name)) continue; b.getWorldPosition(origin); next.getWorldPosition(end); const way = end.clone().sub(origin).normalize(); way.y = 0; aim(b, next, way.addScaledVector(flat, .5).normalize()); }
    const there = fingers.map(([b]) => b.quaternion.clone()); fingers.forEach(([b, was], i) => b.quaternion.copy(was).slerp(there[i], k)); hand.updateWorldMatrix(false, true);
  }
  // Down on the mat she breathes too (life.js): the chest, the upper arms back by as much, so that her hands stay where they bear her.
  function breatheDown() {
    if (!life) return; const breath = lifeAt(life()).chest, axis = own(new THREE.Vector3(1, 0, 0)).clone();
    turn(spine[2], axis, -breath); for (const { arm } of arms) turn(arm, axis, breath);
  }
  // On all fours her hands and knees stay where they bear her, whatever her back does (貓牛式): her rounded back is 11 cm shorter, and both slid over the mat
  // at every breath. How far apart they are with a level back, this coach's own: measured once.
  const FOURS = Object.freeze({ on: 1, trunk: 8, arch: 0, head: 0, thigh: -90, knees: 0, shin: -180, foot: -180, arm: -90, forearm: -90, hand: 0 });
  const onFours = (f) => (f.plant ? 0 : flatHand(f) * shinDown(f) * (1 - THREE.MathUtils.smoothstep(Math.abs(f.thigh + 90), 0, 60)) * (1 - THREE.MathUtils.smoothstep(Math.abs(f.arm + 90), 0, 60)));
  let fours = null;
  function foursAt(fwd) { const mean = (list) => list.reduce((m, b) => m + b.getWorldPosition(end).dot(fwd), 0) / list.length; return { hand: mean(arms.map((a) => a.hand)), knee: mean(legs.map((l) => l.leg)) }; }
  const levelFours = (fwd) => (fours ??= measured(() => { layFloor(FOURS); const { hand, knee } = foursAt(fwd); return { span: hand - knee }; }));
  function measured(look) { // look at her in another pose; she is left as she was
    const was = [...rest.keys()].map((b) => [b, b.quaternion.clone()]), at = hips.position.clone(), out = look();
    for (const [b, q] of was) b.quaternion.copy(q); hips.position.copy(at); hips.updateWorldMatrix(true, true); return out;
  }
  // What bears her stays where it is on the mat (issue 2585): going down her feet, where she stands; from then on her hands, where they first come
  // down (FLOOR_BEND), through every pose, until she gets up the same way. Kept in the middle of the mat instead, her hands slid 28 cm while she leaned
  // on them. Her feet go back from there as far as she is long: in a floor lesson the mat lies matBack() behind her, so that lying on her front, the
  // longest she is, she is in the middle of it (devices/display/stage.js). A floor pose off its hands is in the middle of it too.
  const LYING = Object.freeze({ ...FOURS, head: -48, thigh: -169, shin: -178, arm: -175, forearm: -31, hand: -5 }); let firstHands = null;
  function findHands(fwd, stood, bend) {
    if (firstHands) return firstHands; const hand = (lay) => measured(() => { lay(); return foursAt(fwd).hand - stood; }), at = hand(bend);
    return firstHands = { at, mat: hand(() => layFloor(LYING)) - at, from: stood - (model.parent ? model.parent.getWorldPosition(end).dot(fwd) : 0) };
  }
  function floorPose(f) {
    const fwd = own(new THREE.Vector3(0, 0, 1)), stood = hips.getWorldPosition(new THREE.Vector3()).dot(fwd), feet = () => legs.reduce((m, l) => m + (l.toe || l.foot).getWorldPosition(end).dot(fwd), 0) / legs.length, stand = feet();
    const go = (by) => { hips.getWorldPosition(origin).addScaledVector(fwd, by); hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); };
    if (f.on < 1) { layFloor(f); go(stand - feet()); return; }
    const { at, mat } = findHands(fwd, stood, () => { layFloor(FLOOR_BEND); go(stand - feet()); }); if (f === FLOOR_BEND) return;
    layFloor(f); const bears = part01((45 - Math.abs(f.hand)) / 35); go((at - (foursAt(fwd).hand - stood)) * bears - mat * (1 - bears));
  }
  function layFloor(asked) {
    const f = { ...asked };
    const swingAxis = own(new THREE.Vector3(1, 0, 0));
    // Called with her at rest, standing: the floor is under her toes as they stand now.
    const stood = hips.getWorldPosition(new THREE.Vector3()), fwd = own(new THREE.Vector3(0, 0, 1)), floorY = Math.min(...legs.flatMap((l) => [[l.foot, FLOOR_REST.ankle], [l.toe, FLOOR_REST.toe]]).filter(([b]) => b).map(([b, r]) => { const f = restAt(b, r); return origin.y - f; }));
    // Before lifting into cobra, the chest can meet the mat first. Close the
    // remaining gaps by the skin; taper out as she raises her head and trunk.
    const prone = sport01 ? flatHand(f) * THREE.MathUtils.smoothstep(-f.thigh, 155, 168) * THREE.MathUtils.smoothstep(-f.head, 30, 47) : 0;
    const low = f.trunk - (f.arch || 0) / 2 + 3 * prone, high = f.trunk + (f.arch || 0) - 3 * prone;
    const held = asked === FOURS ? 0 : onFours(f), level = held ? levelFours(fwd) : null;
    turn(hips, swingAxis, (90 - low) * Math.PI / 180);
    const chain = [...spine, neck].filter(Boolean);
    chain.slice(0, -1).forEach((bone, i) => aim(bone, chain[i + 1], sideDir(low + (high - low) * (i + 1) / (chain.length - 1))));
    if (neck && head) {
      aim(neck, head, sideDir(f.head));
      // Lifted (眼鏡蛇式, the cow), she looks ahead: the neck's direction alone left her face to the mat, by as much as her neck leans at rest.
      const lifted = THREE.MathUtils.smoothstep(f.head, 0, 35); if (lifted) { const face = headFace.clone().applyQuaternion(head.getWorldQuaternion(worldQ)), pitch = Math.asin(THREE.MathUtils.clamp(face.y, -1, 1)); turn(head, swingAxis, lifted * Math.max(-LOOK_MOST, Math.min(0, pitch - LOOK))); }
    }
    // From rest each time: laid again from where they were, the turn of the knees added up, and one round more or less was a jump.
    const atRest = (bones) => { for (const b of bones) if (b && rest.has(b)) b.quaternion.copy(rest.get(b)); bones[0].updateWorldMatrix(false, true); };
    const placeLegs = () => {
      for (const { upLeg, leg, foot, toe, sign } of legs) {
        atRest([upLeg, leg, foot, toe]);
        aim(upLeg, leg, sideDir(f.thigh)); aim(leg, foot, sideDir(f.shin));
        // foot 0 is the sole flat, as she stands (kit.js FLOOR_STAND): from her ankle to her toes' joint that slopes down. Lying, sole up (180), it is level.
        if (toe) aim(foot, toe, sideDir(f.foot - footSlope * Math.max(0, Math.cos(f.foot * Math.PI / 180))));
        if (f.knees) turn(upLeg, down, -sign * f.knees * Math.PI / 180); // knees apart, each foot still under its own hip
      }
    };
    const placeArms = () => {
      for (const { arm, forearm, hand, sign } of arms) {
        atRest([arm, forearm, hand]);
        const upper = sideDir(f.arm).clone(), lower = sideDir(f.forearm).clone(), beside = bulk ? besideHead(upper, lower) : 0; if (beside) swingClear({ arm, forearm, hand }, upper, lower, own(new THREE.Vector3(sign, 0, 0)), intoHead, { k: beside, give: FLOOR_GIVE });
        aim(arm, forearm, upper); aim(forearm, hand, lower);
        const tip = hand.children.find((b) => b.isBone && b.name.endsWith('HandMiddle1')); if (!tip) continue;
        aim(hand, tip, sideDir(f.hand));
        // Palms flat on the floor, fingers ahead (the person, 2026-12-21 #1487, #1488 「手掌不對」; the original page's
        // skeleton: wrist → index finger along the floor toward her head). Aiming set only where the fingers point, so the
        // hand kept its turn from standing and lay on its side, fingers out. The forearm takes half the turn, the hand the rest.
        const frame = handFrames.get(hand); if (!frame) continue;
        roll(forearm, hand, frame.palm.clone().applyQuaternion(rest.get(hand)), sideDir(f.forearm - 90), .5); // its palm side is under it or, hanging straight down, behind it: the floor itself is no direction then
        aim(hand, tip, sideDir(f.hand)); roll(hand, tip, frame.palm, down);
        // On the floor the fingers lie on it, straight; hanging, they are a little curled.
        flatFingers(hand, Math.max(0, 1 - Math.abs(f.hand) / 30));
      }
    };
    placeLegs(); placeArms(); fitBody(f, swingAxis, placeLegs, placeArms);
    for (let i = 0; level && i < 4; i++) { // her arms lean out as much as her back is shorter, her thighs a little: they stay upright (Yoga Journal)
      const { hand, knee } = foursAt(fwd), gap = (level.span - (hand - knee)) * held; if (Math.abs(gap) < .001) break;
      const lean = Math.max(-12, Math.min(12, gap / .5 * 180 / Math.PI)); f.arm += .75 * lean; f.forearm += .75 * lean; f.thigh -= .25 * lean; placeLegs(); placeArms(); fitBody(f, swingAxis, placeLegs, placeArms);
    }
    // Down to the floor: the lowest part, each joint lifted by the flesh under it, rests where her toes rest
    // standing; her length is centred where her hips stood (along the mat).
    const parts = [...arms.map((a) => [a.hand, FLOOR_REST.hand]), ...arms.map((a) => [a.hand.children.find((b) => b.isBone && b.name.endsWith('HandMiddle1')), FLOOR_REST.finger]), ...legs.flatMap((l) => [[l.leg, FLOOR_REST.knee], [l.foot, FLOOR_REST.ankle], [l.toe, FLOOR_REST.toe]]),
      [hips, FLOOR_REST.hips], [spine[2], FLOOR_REST.chest], [head, FLOOR_REST.head], ...legs.map((l) => [skinLow(l.upLeg) && l.upLeg, 0])].filter(([b]) => b);
    let lowest = Infinity, front = -Infinity, back = Infinity;
    for (const [b, r] of parts) { const f = restAt(b, r); lowest = Math.min(lowest, origin.y - f); /* by the joints: the lowest point of a foot goes from its heel to its toes in one frame */ const along = b.getWorldPosition(end).dot(fwd); front = Math.max(front, along); back = Math.min(back, along); }
    hips.getWorldPosition(origin); origin.y -= lowest - floorY; origin.addScaledVector(fwd, stood.dot(fwd) - (front + back) / 2);
    hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
    if (f.plant) { onHands(floorY); return; }
    settle(parts, floorY, fwd, swingAxis, f.shin > -150 && (f.thigh > -60 || Math.abs(f.hand) > 10)); // crouching; in 下犬式 her hands hold her too
    if (f.shin < -150) for (const l of legs) layShin(l, floorY, swingAxis, .2 * shinDown(f));
    if (Math.abs(f.hand) < 10) for (const a of arms) {
      // From high over it the elbow brings the hand down, from near it the shoulder (landHand); between the two each does its share, so the elbow never changes sides at once.
      const high = handLow(a) - floorY, share = THREE.MathUtils.smoothstep(high, .035, .06) * flatHand(f); if (share) reachHand(a, -high * share);
      landHand(a, floorY, swingAxis, sideDir(f.hand)); const low = handLow(a) - floorY; if (low < -.002) reachHand(a, -low * flatHand(f));
    }
  }
  // The pack's angles are Luna's. Another coach has other lengths (阿橘: a big head, short arms and legs), so with the same
  // angles some of what rests on the mat hangs over it. Before she is lowered: each foot lies level with its knee, her head is
  // HEAD_OFF over her hands and feet when she stands on them (下犬式), her trunk tips until hands and legs are as low as each
  // other, and lying on her front the elbows bend until her hips are down. What is within FIT is left as the pack has it.
  const FIT = .012, HEAD_OFF = .05 /* m: 下犬式, the head hangs, it does not lie on the mat */, handTip = (hand) => hand.children.find((b) => b.isBone && b.name.endsWith('HandMiddle1'));
  const lowOf = (b) => (b && skinLow(b) || [0, Infinity])[1], handLow = ({ hand }) => Math.min(lowOf(hand), lowOf(handTip(hand)));
  const part01 = (x) => Math.max(0, Math.min(1, x)), shinDown = (f) => part01((-150 - f.shin) / 15), flatHand = (f) => part01((10 - Math.abs(f.hand)) / 4);
  const beyond = (x) => Math.sign(x) * Math.max(0, Math.abs(x) - FIT);
  function fitBody(f, axis, placeLegs, placeArms) {
    if (!legs.every((l) => skinLow(l.foot)) || !arms.every((a) => skinLow(a.hand))) return;
    const layLegs = () => { placeLegs(); if (f.shin < -150 && !f.plant) for (const l of legs) layShin(l, lowOf(l.leg), axis, .5 * shinDown(f)); };
    const legLow = () => Math.min(...legs.flatMap((l) => [f.shin < -150 ? lowOf(l.leg) : Infinity, lowOf(l.foot), lowOf(l.toe)])), armLow = () => Math.min(...arms.map(handLow));
    layLegs(); const hand = flatHand(f), over = part01((Math.sin(-f.thigh * Math.PI / 180) - .4) / .3) * hand * (f.plant ? part01((-60 - f.thigh) / 25) : 1), crouch = f.shin > -150 && f.thigh > -60 ? part01((45 - Math.abs(f.hand)) / 40) : 0, lying = part01((-150 - f.thigh) / 15) * hand, sitting = part01((f.thigh + 60) / 30) * shinDown(f) * hand * (f.plant ? 0 : 1);
    const ahead = (bone) => { hips.getWorldPosition(origin); bone.getWorldPosition(end); return end.sub(origin).dot(own(floorDir.set(0, 0, 1))); };
    // her trunk about her hips, until bone's end of it is lower (+) by gap; the legs and arms stay as they lie
    const tipTrunk = (gap, bone) => { const reach = ahead(bone); if (Math.abs(gap) < 1e-3 || reach < .1) return false; turn(hips, axis, Math.max(-.3, Math.min(.3, gap / reach))); layLegs(); placeArms(); return true; };
    const headUp = (low, k) => { for (let i = 0; head && neck && i < 12; i++) { const under = (low() - lowOf(head)) * k; if (under < 1e-3) return; turn(neck, axis, -Math.min(.12, under * 3)); } };
    // Crouching with her hands down (FLOOR_BEND, and until her knees go): arms longer than her legs lift her trunk, not her feet.
    const deepest = () => Math.min(...legs.map(({ leg, foot, toe }) => { leg.getWorldPosition(origin); foot.getWorldPosition(end); return origin.y - origin.distanceTo(end) - end.y + Math.min(lowOf(foot), lowOf(toe)); }));
    if (crouch) for (let i = 0; i < 5 && tipTrunk(Math.min(0, armLow() - deepest()) * crouch, arms[0].arm); i++);
    if (over) {
      const slope = () => { spine[0].getWorldPosition(origin); neck.getWorldPosition(end); return Math.atan2(end.y - origin.y, ahead(neck)); }, asked = slope(), level = () => { for (let i = 0; i < 4 && tipTrunk(beyond(armLow() - legLow()) * over, arms[0].arm); i++); };
      level(); // Her hands reach the mat only with the trunk flatter (short legs under a long trunk): her legs stand steeper, so her hips stay the top of the V.
      const flat = f.plant ? 0 : THREE.MathUtils.smoothstep(slope() - asked, .08, .3) * over * part01((f.shin + 150) / 15); if (flat) { f.thigh += (-110 - f.thigh) * flat; f.shin += (-110 - f.shin) * flat; layLegs(); level(); }
      headUp(() => Math.min(armLow(), legLow()) + HEAD_OFF, over);
    }
    // 嬰兒式: her forehead as low as her knees and feet.
    if (sitting && head) for (let i = 0; i < 4 && tipTrunk(beyond(lowOf(head) - legLow()) * sitting, head); i++);
    if (lying) {
      const front = () => Math.min(lowOf(hips), ...legs.map((l) => lowOf(l.upLeg)));
      for (let i = 0; i < 4; i++) { const gap = beyond(legLow() - front()) * lying; if (Math.abs(gap) < 1e-3) break; for (const l of legs) { const back = Math.max(.1, -ahead(l.leg)); turn(l.upLeg, axis, -Math.max(-.2, Math.min(.2, gap / back / 2))); if (f.shin < -150) layShin(l, lowOf(l.leg), axis, .5 * shinDown(f)); } }
      const gap = Math.max(0, front() - armLow() - FIT * .7) * lying; if (gap) for (const a of arms) reachHand(a, gap);
      headUp(() => front() - FIT, lying);
    }
  }
  // The wrist goes up (+) or down by rise, the hand as it lies: the elbow bends or opens, and what is out of reach comes nearer.
  function reachHand({ arm, forearm, hand }, rise, back = own(new THREE.Vector3(0, 0, -1))) {
    const from = arm.getWorldPosition(new THREE.Vector3()), elbow = forearm.getWorldPosition(new THREE.Vector3()), to = hand.getWorldPosition(new THREE.Vector3()), held = hand.getWorldQuaternion(new THREE.Quaternion());
    const upper = from.distanceTo(elbow), lower = elbow.distanceTo(to), longest = (upper + lower) * .999;
    to.y += rise; const way = to.clone().sub(from), high = way.y; way.y = 0;
    if (Math.hypot(way.length(), high) > longest) { way.setLength(Math.sqrt(Math.max(0, longest * longest - high * high))); if (Math.abs(high) > longest) return; }
    way.y = high; const long = Math.max(way.length(), Math.abs(upper - lower) + .01); way.normalize();
    // The elbow stays on the side it is bent to; from a straight arm it goes back.
    const out = elbow.sub(from); out.addScaledVector(way, -out.dot(way)); if (out.length() < .02) out.copy(back).addScaledVector(way, -back.dot(way)); out.normalize();
    const cos = Math.max(-1, Math.min(1, (upper * upper + long * long - lower * lower) / (2 * upper * long)));
    const bent = way.clone().multiplyScalar(cos * upper).addScaledVector(out, Math.sqrt(1 - cos * cos) * upper);
    aim(arm, forearm, bent.clone().normalize()); aim(forearm, hand, way.clone().multiplyScalar(long).sub(bent).normalize());
    hand.parent.getWorldQuaternion(parentQ).invert(); hand.quaternion.copy(parentQ.multiply(held)).normalize(); hand.updateWorldMatrix(false, true);
  }
  // A palm just over the floor comes down onto it from the shoulder (下犬式); the hand stays flat.
  function landHand({ arm, hand }, floorY, axis, way) {
    const tip = hand.children.find((b) => b.isBone && b.name.endsWith('HandMiddle1')), palm = handFrames.get(hand)?.palm; if (!tip || !palm || !skinLow(hand)) return;
    for (let i = 0; i < 3; i++) {
      const low = Math.min(skinLow(hand)[1], (skinLow(tip) || [0, Infinity])[1]) - floorY; if (low < .002 || low > .06) return;
      arm.getWorldPosition(origin); hand.getWorldPosition(end); const reach = Math.hypot(end.x - origin.x, end.z - origin.z); if (reach < .15) return;
      const ahead = end.sub(origin).dot(own(new THREE.Vector3(0, 0, 1))) >= 0 ? 1 : -1; turn(arm, axis, ahead * Math.min(.15, low / reach));
      aim(hand, tip, way); roll(hand, tip, palm, down);
    }
  }
  // Between her feet and her knees (kit.js DOWN_PATH) she stands on her hands: they are on the floor, and each shin goes back until its foot, held as it is, is too.
  function onHands(floorY) {
    const low = Math.min(...arms.map((a) => (skinLow(a.hand) || [0, a.hand.getWorldPosition(origin).y - FLOOR_REST.hand])[1])) - floorY;
    hips.getWorldPosition(origin); origin.y -= low; hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
    for (const { leg, foot, toe } of legs) {
      const held = foot.getWorldQuaternion(new THREE.Quaternion()), sole = foot.getWorldPosition(end).y - Math.min(...[[foot, FLOOR_REST.ankle], [toe, FLOOR_REST.toe]].filter(([b]) => b).map(([b, r]) => { const h = restAt(b, r); return origin.y - h; }));
      const long = leg.getWorldPosition(origin).distanceTo(foot.getWorldPosition(end)), over = 1 - (origin.y - floorY - sole) / long, back = Math.acos(Math.max(-1, 1 - (over + Math.hypot(over, FOOT_STARTS)) / 2)); // the foot starts back a little before the shin is too long to stand: from upright its first centimetre sent it 10 cm back at once
      aim(leg, foot, sideDir(-90 - back * 180 / Math.PI));
      foot.parent.getWorldQuaternion(parentQ).invert(); foot.quaternion.copy(parentQ.multiply(held)).normalize(); foot.updateWorldMatrix(false, true);
    }
  }
  // Kneeling or lying, a shin rests from the knee to the top of the foot (the person, 2026-12-23 「哪些點應該著地要檢查」, #1906): the
  // knee is thicker than the ankle, so the shin is not level. It turns about her knee until the foot lies on the mat.
  function layShin({ leg, foot, toe }, floorY, axis, LAY) {
    if (!foot || !skinLow(foot)) return; let turned = 0;
    for (let i = 0; i < 4; i++) {
      let low = Infinity, at = null; for (const b of [foot, toe]) { const w = b && skinLow(b); if (w && w[1] < low) { low = w[1]; at = w; } }
      leg.getWorldPosition(origin); const reach = Math.hypot(at[0] - origin.x, at[2] - origin.z), by = Math.max(-LAY - turned, Math.min(LAY - turned, Math.asin(Math.max(-1, Math.min(1, (low - floorY) / reach)))));
      if (Math.abs(by) < 1e-3) return; turned += by; turn(leg, axis, -by);
    }
  }
  // 地心引力 (the person, 2026-12-21: 「SOP 要做地心引力檢查！」「有些都漂浮半空中！」, #1496): a body whose weight is not
  // over what touches the floor falls. Going down to the floor or up into 下犬式 she was a stiff board on her toes, the
  // rest in the air. So, as gravity would, she tips over the contact nearest her weight, a degree at a time, until her
  // weight is over her contacts or another part lands (then that part rests on the floor, not in it).
  const massBones = BODY_MASS.map(([a, b, m, along]) => [find(a), b && find(b), m, along]);
  const HANDS_NEAR = .2, FOOT_STARTS = .03, GRAVITY_TOUCH = .03, GRAVITY_EDGE = .03, FOOT_LEAVES = .1, GRAVITY_TIP = 25, weight = new THREE.Vector3(), pivot = new THREE.Vector3(), turnQ = new THREE.Quaternion();
  function massCentre() {
    let total = 0; weight.set(0, 0, 0);
    for (const [a, b, m, along] of massBones) { if (!a) continue; a.getWorldPosition(origin); if (b) origin.lerp(b.getWorldPosition(end), along); weight.addScaledVector(origin, m); total += m; }
    return weight.multiplyScalar(1 / total);
  }
  function settle(parts, floorY, fwd, axis, onFeet) {
    if (!onFeet || !leanBack(parts, floorY, fwd, axis)) tip(parts, floorY, fwd, axis);
    // Then down onto the floor: her lowest part rests on it, neither above nor in it.
    let low = Infinity; for (const [b, r] of parts) { const f = restAt(b, r); low = Math.min(low, origin.y - f - floorY); }
    if (Number.isFinite(low) && low) { hips.getWorldPosition(origin); origin.y -= low; hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); }
  }
  // On her feet (crouching, her hands not down yet) she does not fall: she leans whole until her weight is over them, and less the nearer her hands come to the mat (HANDS_NEAR): there they take her weight.
  function leanBack(parts, floorY, fwd, axis) {
    const feet = new Set(legs.flatMap((l) => [l.foot, l.toe])), hands = Math.min(...arms.map(handLow)) - floorY, free = THREE.MathUtils.smoothstep(hands, 0, HANDS_NEAR);
    if (!Number.isFinite(hands)) return false;
    for (let i = 0; i < 4; i++) {
      const touching = parts.filter(([b]) => feet.has(b)).map(([b, r]) => { const f = restAt(b, r); return { b, at: origin.dot(fwd), y: origin.y - f - floorY, p: origin.clone() }; }).filter((c) => c.y < GRAVITY_TOUCH); if (!touching.length) return true;
      const c = massCentre(), w = c.dot(fwd), ahead = touching.reduce((a, c) => c.at > a.at ? c : a), behind = touching.reduce((a, c) => c.at < a.at ? c : a);
      const off = (w > ahead.at + GRAVITY_EDGE ? w - ahead.at - GRAVITY_EDGE : w < behind.at - GRAVITY_EDGE ? w - behind.at + GRAVITY_EDGE : 0) * free; if (Math.abs(off) < 1e-3) return true;
      pivot.copy(off > 0 ? ahead.p : behind.p); wholeTurn(axis, -Math.atan2(off, Math.max(.2, c.y - pivot.y)));
    }
    return true;
  }
  function wholeTurn(axis, angle) {
    turnQ.setFromAxisAngle(axis, angle); hips.getWorldPosition(origin); origin.sub(pivot).applyQuaternion(turnQ).add(pivot);
    hips.getWorldQuaternion(worldQ); worldQ.premultiply(turnQ); hips.parent.getWorldQuaternion(parentQ).invert(); hips.quaternion.copy(parentQ.multiply(worldQ)).normalize();
    hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
  }
  function tip(parts, floorY, fwd, axis) {
    for (let step = 0; step < GRAVITY_TIP; step++) {
      const touching = parts.map(([b, r]) => { const f = restAt(b, r); return { at: origin.dot(fwd), y: origin.y - f - floorY, p: origin.clone() }; }).filter((c) => c.y < GRAVITY_TOUCH);
      if (!touching.length) return;
      const w = massCentre().dot(fwd), ahead = touching.reduce((a, c) => c.at > a.at ? c : a), behind = touching.reduce((a, c) => c.at < a.at ? c : a);
      const dir = w > ahead.at + GRAVITY_EDGE ? 1 : w < behind.at - GRAVITY_EDGE ? -1 : 0;
      if (!dir) return;
      // Turn her whole body about the edge contact: forward (+) brings her front down.
      pivot.copy(dir > 0 ? ahead.p : behind.p); wholeTurn(axis, dir * Math.PI / 180);
      // A part that went into the floor lands on it.
      let low = Infinity; for (const [b, r] of parts) { const f = restAt(b, r); low = Math.min(low, origin.y - f - floorY); }
      if (low < 0) { hips.getWorldPosition(origin); origin.y -= low; hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); }
    }
  }
  // Standing, her weight must be over her feet (地心引力, #1496: 樹式 stood on one foot with her weight 12 cm beside it), and over the middle
  // of them, not the heels: a body standing keeps it there, a few centimetres before the ankles, and the calves hold it (docs/POSE_REVIEW.md
  // 「站姿的重心」). It comes there as a body brings it: the legs lean from the ankles and carry the pelvis over; the pelvis and the trunk keep
  // their turn (issue 2060: she leaned whole, 6 to 10° to the standing side, her arms with her), and the soles stay flat as they were.
  const MID_NEAR = .13 /* of the way from the ankle to the toes' end: a heel longer or shorter does not lean her */, MID_BENT = .4, MID_FAR = .5 /* from the heel's end (0) to the toes' (1); each by the coach's own foot */, MID_WIDE = .02; // m to each side
  const UPRIGHT = [.82, .88]; // her hips this high over her ankles, in lengths of her leg: knees bent or feet far apart (深蹲, 三角式, 戰士) her weight begins at MID_BENT as it did, straight she is upright (MID_NEAR)
  const MID_ONE = .28; // on one foot (樹式) it starts here, from the heel's end: further forward the straight standing knee, with all of her on it, takes over a quarter of its hamstrings' strength
  // The corners of the middle of each foot that stands, its ankle, and how much it stands: a foot leaving the floor gives its share up as it rises, so
  // her weight goes over the other one with it (樹式, #1906). Its heel lifted, what stands of it is the ball.
  function middles(feet, one = 0 /* how far one foot is lifted */, up = 1 /* how upright she stands */) {
    const all = feet.map((l) => {
      const ankle = l.foot.getWorldPosition(new THREE.Vector3()), toe = l.toe?.getWorldPosition(new THREE.Vector3()) ?? ankle.clone(), skin = treeSkin.get(l);
      return { l, ankle, toe, heelY: ankle.y - .06, toeY: toe.y - .02, skin, size: skin ? l.upLeg.getWorldPosition(end).distanceTo(l.leg.getWorldPosition(origin)) / skin.long : 1 };
    }), low = Math.min(...all.flatMap((f) => [f.heelY, f.toeY])), stands = (y) => Math.max(0, 1 - (y - low) / FOOT_LEAVES);
    const on = all.flatMap((f) => {
      const heel = stands(f.heelY), ball = stands(f.toeY), share = Math.max(heel, ball); if (!share) return [];
      const way = f.toe.clone().sub(f.ankle).setY(0), reach = way.length(); if (reach) way.divideScalar(reach);
      const side = new THREE.Vector3(way.z, 0, -way.x);
      const { heel: behind = 0, tip = 0 } = f.skin && reach ? f.skin : {}, along = (t) => t * (behind + tip) - behind;
      return [THREE.MathUtils.lerp(THREE.MathUtils.lerp(along(MID_BENT), MID_NEAR * tip, up), along(MID_ONE), one), along(MID_FAR)].flatMap((ahead) => { const at = ahead * f.size;
        return [-MID_WIDE, MID_WIDE].map((x) => ({ ankle: f.ankle, p: f.ankle.clone().addScaledVector(way, THREE.MathUtils.lerp(reach, at, heel / share)).addScaledVector(side, x).setY(low), share })); });
    });
    const sum = on.reduce((t, c) => t + c.share, 0), mid = on.reduce((m, c) => m.addScaledVector(c.p, c.share / sum), new THREE.Vector3());
    return { ankles: on.reduce((m, c) => m.addScaledVector(c.ankle, c.share / sum), new THREE.Vector3()), at: on.map((c) => c.p.lerp(mid, 1 - c.share)) };
  }
  // 側蹲式: the legs of a side squat, from the wide stance she is in now. The feet are given and the legs solved to them: the straight leg keeps its length, so the lower
  // the hips the nearer they come to the bent leg; that knee bends in the plane of its own toes (a lunge's, warrior II, bends about the front: here the toes point half forward).
  // The hips go back and the trunk comes forward until her weight is over her feet (settle, with her arms where they will be).
  function sinkAside(motion, own) {
    const { left = 0, right = 0, toes = 0 } = motion.sideSquat, down = Math.max(left, right), bent = legs.find((l) => l.key === (left > right ? 'left' : 'right')), long = legs.find((l) => l !== bent);
    const up = own(new THREE.Vector3(0, 1, 0)), ahead = own(new THREE.Vector3(0, 0, 1)), aside = own(new THREE.Vector3(1, 0, 0)), at = (b) => b.getWorldPosition(new THREE.Vector3()), world = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    const pitch = SQUAT_PITCH * THREE.MathUtils.smoothstep(down, 0, .6);
    const was = new Map(legs.map((l) => [l, { hip: at(l.upLeg), knee: at(l.leg), ankle: at(l.foot), thigh: world(l.upLeg), shin: world(l.leg), foot: world(l.foot), toe: at(l.toe) }]));
    turn(hips, aside, pitch); const pelvis = at(hips), from = new Map(legs.map((l) => [l, at(l.upLeg).sub(pelvis)]));
    const put = (bone, q) => { bone.parent.getWorldQuaternion(parentQ).invert(); bone.quaternion.copy(parentQ.multiply(q)).normalize(); bone.updateWorldMatrix(false, true); };
    const onHeel = toes * THREE.MathUtils.smoothstep(down, .1, .6), turned = new THREE.Quaternion(), L = was.get(long), B = was.get(bent), reach = L.hip.distanceTo(L.ankle), start = Math.acos(Math.min(1, (L.hip.y - L.ankle.y) / reach));
    let back = 0, heel = 0; // how far the hips go back; how much higher or lower the straight leg's ankle is on its heel than on its sole
    const pose = () => {
      const ankle = L.ankle.clone().addScaledVector(up, heel), high = reach * Math.cos(Math.min(1.5, start + down)), behind = L.hip.clone().sub(L.ankle).dot(ahead) - back;
      const out = Math.sqrt(Math.max(0, reach * reach - high * high - behind * behind)), hip = ankle.clone().addScaledVector(up, high).addScaledVector(ahead, behind).addScaledVector(aside, -long.sign * out);
      hips.position.copy(hips.parent.worldToLocal(hip.sub(from.get(long)))); hips.updateWorldMatrix(false, true);
      // The straight leg: from where it lay to where it lies, by the shortest way; then about its own length until the toes look up, the foot square to the shin.
      const way = ankle.clone().sub(at(long.upLeg)).normalize(); turned.setFromUnitVectors(L.ankle.clone().sub(L.hip).normalize(), way);
      const spin = (by) => new THREE.Quaternion().setFromAxisAngle(way, by);
      const toeUp = (() => { const toe = L.toe.clone().sub(L.ankle).applyQuaternion(turned), side = new THREE.Vector3().crossVectors(way, up).normalize(), lift = new THREE.Vector3().crossVectors(side, way).normalize(); return Math.atan2(toe.dot(side), toe.dot(lift)); })(); // about the leg, from straight up to where the toes are
      put(long.upLeg, spin(-toeUp * onHeel * SQUAT_TURN).multiply(turned).multiply(L.thigh)); put(long.leg, spin(-toeUp * onHeel).multiply(turned).multiply(L.shin));
      const square = spin(-toeUp * onHeel).multiply(turned).multiply(new THREE.Quaternion().setFromUnitVectors(L.ankle.clone().sub(L.hip).normalize(), up.clone().negate())).multiply(L.foot);
      put(long.foot, L.foot.clone().slerp(square, onHeel));
      // The bent one: hip and ankle given, the knee toward the toes.
      const hipAt = at(bent.upLeg), line = B.ankle.clone().sub(hipAt), thigh = B.hip.distanceTo(B.knee), shin = B.knee.distanceTo(B.ankle), far = Math.min(line.length(), (thigh + shin) * .9999), dir = line.clone().normalize();
      const toe = B.toe.clone().sub(B.ankle).addScaledVector(up, -B.toe.clone().sub(B.ankle).dot(up)).normalize(), pole = toe.clone().addScaledVector(dir, -toe.dot(dir)).normalize();
      const along = (thigh * thigh - shin * shin + far * far) / (2 * far), off = Math.sqrt(Math.max(0, thigh * thigh - along * along)), inner = new THREE.Vector3().crossVectors(toe, up).multiplyScalar(bent.sign).normalize();
      // Over the toes: the hip is inside the foot, so a knee straight ahead of the line between them falls inside it. It opens out as far as it takes (KNEE_OPENS at most).
      const kneeAt = (by) => hipAt.clone().addScaledVector(dir, along).addScaledVector(pole.clone().applyAxisAngle(dir, by), off), inside = (by) => kneeAt(by).sub(B.ankle).dot(inner), way2 = inside(.1) < inside(-.1) ? 1 : -1;
      let opens = 0, most = KNEE_OPENS; for (let i = 0; i < 14; i++) { const m = (opens + most) / 2; if (inside(way2 * m) > 0) opens = m; else most = m; }
      pole.applyAxisAngle(dir, way2 * opens * THREE.MathUtils.smoothstep(off / thigh, 0, .5)); const knee = kneeAt(0);
      // Each bone by the shortest way to its new line, then about it until the knee's hinge lies across the toes: that turn comes in with the bend.
      const hinge = new THREE.Vector3().crossVectors(up, toe).normalize(), k = THREE.MathUtils.smoothstep(off / thigh, 0, .5), aim2 = (a, b, q, now) => {
        const line0 = b.clone().sub(a).normalize(), line1 = now.clone().normalize(), r = new THREE.Quaternion().setFromUnitVectors(line0, line1), rest = own(new THREE.Vector3(1, 0, 0)).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(up, bent.sign * (motion.feet?.[bent.key] || 0) * (a === B.hip ? TURN_OUT_THIGH : 1))).applyQuaternion(r);
        const plane = new THREE.Vector3().crossVectors(pole, dir).normalize(); if (plane.dot(hinge) < 0) plane.negate(); rest.addScaledVector(line1, -rest.dot(line1)).normalize(); plane.addScaledVector(line1, -plane.dot(line1)).normalize();
        const by = Math.atan2(new THREE.Vector3().crossVectors(rest, plane).dot(line1), rest.dot(plane));
        return new THREE.Quaternion().setFromAxisAngle(line1, by * k).multiply(r).multiply(q);
      };
      put(bent.upLeg, aim2(B.hip, B.knee, B.thigh, knee.clone().sub(hipAt))); put(bent.leg, aim2(B.knee, B.ankle, B.shin, B.ankle.clone().sub(at(bent.leg)))); put(bent.foot, B.foot);
    };
    pose();
    return { pitch, settle() {
      const mid = B.ankle.clone().lerp(B.toe, .35).dot(ahead);
      for (let i = 0; i < 12; i++) {
        const level = onHeel ? Math.min(lowOf(bent.foot), lowOf(bent.toe)) - Math.min(lowOf(long.foot), lowOf(long.toe)) : 0, over = massCentre().dot(ahead) - mid;
        if (Math.abs(level) < 3e-4 && Math.abs(over) < 1e-3) break;
        heel += level; back += over * 1.1; pose();
      }
    } };
  }
  const sole = legs.map(() => new THREE.Quaternion()), flat = new THREE.Vector3(), lean2 = new THREE.Quaternion(), noTurn = new THREE.Quaternion();
  const setWorld = (bone, q) => { bone.parent.getWorldQuaternion(parentQ).invert(); bone.quaternion.copy(parentQ.multiply(q)).normalize(); bone.updateWorldMatrix(false, true); };
  // tree: { lift, stand, k, before } in 樹式: as the foot is lifted (k) its leg leans with the other no more, and its sole is laid on the thigh again.
  function balance(tree = null) {
    if (legs.length !== 2 || !hips?.parent) return;
    const own1 = (l) => (l === tree?.lift ? 1 - tree.k : 1), on = tree ? [tree.stand] : legs, mean = (part) => on.reduce((m, l) => m.add(l[part].getWorldPosition(origin)), new THREE.Vector3()).divideScalar(on.length);
    const lay = () => { const { lift, stand, k, before } = tree; [lift.upLeg, lift.leg, lift.foot].forEach((b, i) => b.quaternion.copy(before[i])); lift.upLeg.updateWorldMatrix(true, true); if (!tree.free) treeFoot(lift, stand, k); };
    const high = legs.reduce((sum, l) => { const [hip, knee, ankle] = [l.upLeg, l.leg, l.foot].map((b) => b.getWorldPosition(new THREE.Vector3())); return sum + (hip.y - ankle.y) / (hip.distanceTo(knee) + knee.distanceTo(ankle)); }, 0) / legs.length;
    const up = THREE.MathUtils.smoothstep(high, ...UPRIGHT); // taken once: leaning her changes it by a thousandth
    for (let round = 0; round < 6; round++) {
      if (tree) lay();
      const w = massCentre().clone(), { ankles, at } = middles(legs, tree?.k, up), near = nearestOnFeet(w, at);
      flat.set(w.x - near.x, 0, w.z - near.z); const over = flat.length(); if (over < 3e-4) return; // only as far as it takes
      const joints = mean('upLeg'), feet = mean('foot');
      const axis = new THREE.Vector3(-flat.z, 0, flat.x).normalize(); lean2.setFromAxisAngle(axis, Math.atan2(over, Math.max(.2, joints.y - ankles.y)));
      const turned = legs.map((l, i) => { l.foot.getWorldQuaternion(sole[i]); return l.upLeg.getWorldQuaternion(new THREE.Quaternion()).premultiply(noTurn.identity().slerp(lean2, own1(l))); });
      if (tree) { // the lifted leg as it is before its sole is laid: leant with the other, its own sole as it was
        const [thigh, shin, foot] = tree.before, p = tree.lift.upLeg.parent.getWorldQuaternion(new THREE.Quaternion()), was = p.clone().multiply(thigh).multiply(shin).multiply(foot);
        thigh.copy(p.clone().invert().multiply(noTurn.identity().slerp(lean2, 1 - tree.k)).multiply(p).multiply(thigh)); foot.copy(p.multiply(thigh).multiply(shin).invert().multiply(was));
      }
      legs.forEach((l, i) => { setWorld(l.upLeg, turned[i]); setWorld(l.foot, sole[i]); });
      // Her feet stay where they stood.
      feet.sub(mean('foot')); hips.getWorldPosition(origin).add(feet); hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
    }
    if (tree) lay();
  }
  // The point of the outline round these, seen from above, nearest to p.
  function nearestOnFeet(p, pts) {
    // Between her feet she stands already: inside three of the contacts there is nothing to lean to.
    const side = (a, b) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) { const d = [side(pts[i], pts[j]), side(pts[j], pts[k]), side(pts[k], pts[i])]; if (d.every((x) => x >= 0) || d.every((x) => x <= 0)) return new THREE.Vector3(p.x, pts[i].y, p.z); }
    let best = null, bestD = Infinity;
    const test = (q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bestD) { bestD = d; best = q; } };
    for (let i = 0; i < pts.length; i++) for (let j = i; j < pts.length; j++) {
      const a = pts[i], b = pts[j], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)) : 0;
      test(new THREE.Vector3(a.x + t * dx, a.y, a.z + t * dz));
    }
    return best;
  }
  // 樹式's lifted foot: the whole sole lies on the inner standing thigh, heel up near the groin, toes down over the knee (#1484 「腳掌的方向錯了」, #1820;
  // Yoga Journal, Tree Pose). Laid by each coach's own skin (issue 2060): one place in numbers fitted Luna's heel alone, her toes hung 7 cm off and
  // 阿橘's heel was 5 cm in the leg. Taken at rest: how far the thigh's inner side is from its bones' line, knee (0) to hip (1), and the foot's sole.
  const TREE_ROLL = .85 /* the rest of the turn out is the knee's own play */, TREE_HEEL = .8, TREE_BINS = 20, TREE_PRESS = .008; // where on the thigh the heel's end is; the skin gives a little
  // Luna's, for a figure with too few points to measure (coach/watch/luna-frame.js), in lengths of the thigh.
  const LUNA_INNER = [.18, .18, .21, .214, .219, .219, .214, .224, .222, .228, .231, .237, .241, .245, .255, .265, .27, .268, .298, .305], LUNA_FOOT = { sole: .183, heel: .099, tip: .466 };
  const treeSkin = new Map();
  if (legs.length === 2 && legs.every((l) => l.foot && l.toe)) {
    model.updateMatrixWorld(true); const v = new THREE.Vector3(), skins = []; model.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    for (const l of legs) {
      const hip = l.upLeg.getWorldPosition(new THREE.Vector3()), knee = l.leg.getWorldPosition(new THREE.Vector3()), ankle = l.foot.getWorldPosition(new THREE.Vector3()), up1 = hip.clone().sub(knee), long = up1.length(); up1.normalize();
      const inward = new THREE.Vector3(-l.sign, 0, 0); inward.addScaledVector(up1, -inward.dot(up1)).normalize();
      const ahead1 = l.toe.getWorldPosition(new THREE.Vector3()).sub(ankle).setY(0).normalize(), inner = new Array(TREE_BINS).fill(0); let low = Infinity, heel = 0, tip = 0;
      const mine = new Set([l.foot, l.toe]); l.toe.traverse((o) => mine.add(o));
      for (const mesh of skins) { const { position, skinIndex, skinWeight } = mesh.geometry.attributes, { bones } = mesh.skeleton;
        for (let n = 0; n < position.count; n++) { let bone = null, most = 0; for (let c = 0; c < 4; c++) { const w = skinWeight.getComponent(n, c); if (w > most) { most = w; bone = bones[skinIndex.getComponent(n, c)]; } }
          if (bone?.userData.between) { const [a, b] = bone.userData.between.map((name) => bones.find((x) => x.name === name)); bone = b; for (let c = 0; c < 4; c++) if (bones[skinIndex.getComponent(n, c)] === a && skinWeight.getComponent(n, c)) bone = a; } // a half joint's point is the bone's that holds the rest of it
          const thigh = bone === l.upLeg || bone === l.leg; if (!thigh && !mine.has(bone)) continue; mesh.getVertexPosition(n, v).applyMatrix4(mesh.matrixWorld);
          if (thigh) { v.sub(knee); const t = v.dot(up1) / long, bin = Math.floor(t * TREE_BINS); if (bin >= 0 && bin < TREE_BINS && Math.abs(v.z) < long * .09) inner[bin] = Math.max(inner[bin], v.dot(inward)); }
          else { low = Math.min(low, v.y); v.sub(ankle); const t = v.dot(ahead1); heel = Math.max(heel, -t); tip = Math.max(tip, t); } } }
      // A step without a point has its neighbours' measure; past the last one it goes on as it rose (the groin) or level (the knee).
      const known = inner.flatMap((d, n) => (d > 0 ? [n] : [])); const measured = known.length >= TREE_BINS / 2 && Number.isFinite(low);
      if (!measured) { LUNA_INNER.forEach((d, n) => { inner[n] = d * long; }); low = ankle.y - LUNA_FOOT.sole * long; heel = LUNA_FOOT.heel * long; tip = LUNA_FOOT.tip * long; }
      if (measured) {
        const last = known.at(-1), mid = known[known.length >> 1], rise = Math.max(0, (inner[last] - inner[mid]) / (last - mid));
        inner.forEach((d, n) => { if (d > 0) return; const a = known.filter((x) => x < n).at(-1) ?? known[0], b = known.find((x) => x > n) ?? known.at(-1); inner[n] = a === b ? inner[a] + (n > a ? (n - a) * rise : 0) : THREE.MathUtils.lerp(inner[a], inner[b], (n - a) / (b - a)); });
      }
      treeSkin.set(l, { inner, long, sole: ankle.y - low, heel, tip, ahead: ahead1, rest: l.foot.getWorldQuaternion(new THREE.Quaternion()), front: new THREE.Vector3(0, 0, 1).applyQuaternion(l.upLeg.getWorldQuaternion(new THREE.Quaternion()).invert()) });
    }
  }
  function treeFoot(lift, stand, k) {
    const skin = treeSkin.get(stand), mine = treeSkin.get(lift); if (!skin || !mine) return;
    const hip = lift.upLeg.getWorldPosition(new THREE.Vector3()), sHip = stand.upLeg.getWorldPosition(new THREE.Vector3()), sKnee = stand.leg.getWorldPosition(new THREE.Vector3());
    const out = own(new THREE.Vector3(lift.sign, 0, 0)), fwd = own(new THREE.Vector3(0, 0, 1)), bone = sHip.clone().sub(sKnee), long = bone.length(); bone.normalize();
    const side = out.clone().addScaledVector(bone, -out.dot(bone)).normalize(), size = long / skin.long;
    const on = (t) => { const x = THREE.MathUtils.clamp(t * TREE_BINS - .5, 0, TREE_BINS - 1), n = Math.min(TREE_BINS - 2, Math.floor(x)); return sKnee.clone().addScaledVector(bone, t * long).addScaledVector(side, THREE.MathUtils.lerp(skin.inner[n], skin.inner[n + 1], x - n) * size); };
    // The line of the sole, from the heel's end down to the toes, and out from it as far as the thigh swells between them.
    const from = TREE_HEEL, to = Math.max(.05, from - (mine.heel + mine.tip) * size / long), top = on(from), down = on(to).sub(top).normalize(), off = side.clone().addScaledVector(down, -side.dot(down)).normalize();
    let swell = 0; for (let t = to; t <= from; t += .05) swell = Math.max(swell, on(t).sub(top).dot(off));
    const ankle = top.addScaledVector(down, mine.heel * size).addScaledVector(off, swell + (mine.sole - TREE_PRESS) * size);
    const thighLen = lift.leg.getWorldPosition(new THREE.Vector3()).distanceTo(hip), shinLen = lift.foot.getWorldPosition(new THREE.Vector3()).distanceTo(lift.leg.getWorldPosition(new THREE.Vector3()));
    // The knee for an ankle put there: two bones, the knee to the side of `way`.
    const bend = (to, way) => {
      const reach = to.clone().sub(hip), d = Math.min(reach.length(), thighLen + shinLen - 1e-4), u = reach.normalize(), a = (thighLen * thighLen - shinLen * shinLen + d * d) / (2 * d), h = Math.sqrt(Math.max(0, thighLen * thighLen - a * a));
      const pole = way.clone(); pole.addScaledVector(u, -pole.dot(u)).normalize(); return { knee: hip.clone().addScaledVector(u, a).addScaledVector(pole, h), foot: hip.clone().addScaledVector(u, d) };
    };
    const { knee, foot } = bend(ankle, out.clone().addScaledVector(fwd, .5));
    const blend = (bone, child, want) => { bone.getWorldPosition(origin); child.getWorldPosition(end); aim(bone, child, end.clone().sub(origin).normalize().lerp(want, k).normalize()); };
    blend(lift.upLeg, lift.leg, knee.clone().sub(hip).normalize());
    blend(lift.leg, lift.foot, foot.clone().sub(knee).normalize());
    // On its way up the foot slides along the inner side of the standing leg, not through it.
    if (k < 1) {
      const now = lift.foot.getWorldPosition(new THREE.Vector3()), below = now.y < sKnee.y, sAnkle = stand.foot.getWorldPosition(new THREE.Vector3()), t = below ? THREE.MathUtils.clamp((now.y - sAnkle.y) / (sKnee.y - sAnkle.y), 0, 1) : THREE.MathUtils.clamp((now.y - sKnee.y) / (sHip.y - sKnee.y), 0, 1);
      const line = below ? sAnkle.lerp(sKnee, t) : on(t), least = (below ? skin.inner[0] * size : 0) + (mine.sole - TREE_PRESS) * size, off1 = least - now.clone().sub(line).dot(out);
      if (off1 > 0) { const way = lift.leg.getWorldPosition(new THREE.Vector3()).sub(hip), to = bend(now.addScaledVector(out, off1), way); aim(lift.upLeg, lift.leg, to.knee.clone().sub(hip).normalize()); aim(lift.leg, lift.foot, to.foot.sub(to.knee).normalize()); }
    }
    // The knee folds on its own hinge: the thigh turns out until its front faces away from the heel, and the shin folds from the straight leg. Aimed
    // alone, the shin was wrung 67 to 101 degrees in the knee and the calf's skin with it (issue 2060).
    const kneeAt = lift.leg.getWorldPosition(new THREE.Vector3()), shin = lift.foot.getWorldPosition(new THREE.Vector3()).sub(kneeAt).normalize();
    roll(lift.upLeg, lift.leg, mine.front, shin.clone().negate(), k * TREE_ROLL); lift.leg.quaternion.copy(rest.get(lift.leg)); lift.leg.updateWorldMatrix(false, true); aim(lift.leg, lift.foot, shin);
    // At rest the foot looks ahead with its sole to the floor: now down along the thigh, its sole on it.
    const basis = (x, y) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))), want = basis(down, off).multiply(basis(mine.ahead, new THREE.Vector3(0, 1, 0)).invert()).multiply(mine.rest);
    lift.foot.getWorldQuaternion(worldQ).slerp(want, k); lift.foot.parent.getWorldQuaternion(parentQ).invert(); lift.foot.quaternion.copy(parentQ.multiply(worldQ)).normalize(); lift.foot.updateWorldMatrix(false, true);
  }
  // An arm goes beside her head and in front of the leg it reaches down along, not through them (the person, 2026-12-24 「每個姿勢出圖，你看圖」): 阿橘's
  // head is wider than his shoulders, and with Luna's angles his forearms went 25 cm through it; the lower hand of 三角式 was inside the shin.
  // Both are measured at rest on the coach's own skin: the head in slices (how wide, how deep), the leg and the arm in how thick they are.
  const ARM_SLICES = 16, LOOSE = 1.35, BIG_HEAD = .4 /* of an arm's length, to a side */, ARM_MOST = 60 * Math.PI / 180, ARM_GIVE = .01, HEAD_GIVE = .025, FLOOR_GIVE = .07; // the skin gives a little where they touch, a cat's fur more; with the hands on the mat the most, or a wide head sends them past its edge
  const LUNA_THICK = { arm: [.262, .279, .227, .215, .196, .189], forearm: [.197, .178, .176, .151, .13, .13], thigh: [.334, .288, .262, .235, .223, .2], shin: [.185, .2, .203, .166, .128, .113], front: [.097, .095, .078, .07, .061, .123], lap: [.2, .2, .19, .17, .15, .13], calf: [.155, .145, .138, .103, .074, .071] /* the calf's and the thigh's inner side */, inner: [.318, .264, .237, .228, .22, .204], foot: [.507, .436, .364, .293, .349, .321] };
  const bulk = arms.length === 2 && head && legs.length === 2 && legs.every((l) => l.leg && l.foot && l.toe) ? measureBulk() : null;
  function measureBulk() {
    model.updateMatrixWorld(true); const at = (b) => b.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3(), skull = [], limb = new Map();
    const six = () => Array.from({ length: 6 }, () => []), put = (bone, child, front) => { const from = at(bone), way = at(child).sub(from), long = way.length(); limb.set(bone, { from, way: way.normalize(), long, all: six(), front: front && six(), inner: front && six(), in_: front }); };
    for (const a of arms) { put(a.arm, a.forearm); put(a.forearm, a.hand); } for (const l of legs) { put(l.upLeg, l.leg, -l.sign); put(l.leg, l.foot, -l.sign); put(l.foot, l.toe); } // of a shin its front too, where the hand goes: the calf is behind
    const inHead = new Set(); head.traverse((o) => inHead.add(o));
    model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { bones } = mesh.skeleton, { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; let bone = bones[skinIndex.getComponent(i, k)]; if (bone?.userData.between) bone = bones.find((x) => x.name === bone.userData.between[1]); else if (bone?.name.endsWith('Slim')) bone = arms.find((a) => bone.name === a.arm.name + 'Slim')?.arm;
        const part = limb.get(bone); if (!part && !inHead.has(bone)) continue; mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); if (!part) { skull.push(v.clone()); continue; }
        const d = v.clone().sub(part.from), t = d.dot(part.way) / part.long; if (t < 0 || t > 1) continue; d.addScaledVector(part.way, -t * part.long); const at_ = Math.min(5, Math.floor(t * 6)); part.all[at_].push(d.length()); part.front?.[at_].push(Math.max(0, d.z)); part.inner?.[at_].push(Math.max(0, d.x * part.in_)); } });
    const share = (all, most) => { const each = all.map((a) => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length * most)] : 0)), known = each.filter(Boolean); return each.map((d) => d || (known.length ? known.reduce((x, y) => x + y) / known.length : .04)); };
    const thick = new Map([...limb].map(([bone, { all }]) => [bone, share(all, .8)])), ahead = (bone, side = 'front') => { const [a, b] = legs.map((l) => share(limb.get(l[bone])[side], .97)); return a.map((x, i) => (x + b[i]) / 2); }, shins = ahead('leg'), thighs = ahead('upLeg'), calves = ahead('leg', 'inner'), laps = ahead('upLeg', 'inner');
    if (skull.length < 500) { // coach/watch/luna-frame.js: only the outermost points of Luna's skin, too few to measure by; it has her limbs, and no head to go round
      for (const [bones, share] of [[arms.map((a) => a.arm), LUNA_THICK.arm], [arms.map((a) => a.forearm), LUNA_THICK.forearm], [legs.map((l) => l.upLeg), LUNA_THICK.thigh], [legs.map((l) => l.leg), LUNA_THICK.shin], [legs.map((l) => l.foot), LUNA_THICK.foot]]) for (const b of bones) thick.set(b, share.map((x) => x * limb.get(b).long));
      return { thick, shins: LUNA_THICK.front.map((x) => x * limb.get(legs[0].leg).long), thighs: LUNA_THICK.lap.map((x) => x * limb.get(legs[0].upLeg).long), calves: LUNA_THICK.calf.map((x) => x * limb.get(legs[0].leg).long), laps: LUNA_THICK.inner.map((x) => x * limb.get(legs[0].upLeg).long), slices: null };
    }
    for (const [a, b] of [...[0, 1].map((n) => arms.map((x) => (n ? x.forearm : x.arm))), ...['upLeg', 'leg', 'foot'].map((n) => legs.map((l) => l[n]))]) { const both = thick.get(a).map((x, i) => (x + thick.get(b)[i]) / 2); thick.set(a, both); thick.set(b, both); } // the two sides alike
    let low = Infinity, high = -Infinity; for (const q of skull) { low = Math.min(low, q.y); high = Math.max(high, q.y); } // one by one: tens of thousands at once overflow an iPhone's stack
    const mid = at(head).x, step = (high - low) / ARM_SLICES || 1, slices = Array.from({ length: ARM_SLICES }, () => ({ wide: 0, front: -Infinity, back: Infinity }));
    for (const q of skull) { const c = slices[Math.min(ARM_SLICES - 1, Math.floor((q.y - low) / step))]; c.wide = Math.max(c.wide, Math.abs(q.x - mid)); c.front = Math.max(c.front, q.z); c.back = Math.min(c.back, q.z); }
    // Ears and long hair that stand out behind give way to an arm, her head does not: where the back is that much wider than the face side, the face side is how wide it is (大肥魚).
    const face = slices.map(() => 0), middle = at(head).z; for (const q of skull) if (q.z > middle) { const n = Math.min(ARM_SLICES - 1, Math.floor((q.y - low) / step)); face[n] = Math.max(face[n], Math.abs(q.x - mid)); }
    const loose = Math.max(...slices.map((c) => c.wide)) > Math.max(...face) * LOOSE; if (loose) slices.forEach((c, n) => { c.wide = Math.min(c.wide, face[n] || c.wide); c.back = Math.max(c.back, middle - c.wide); });
    return { thick, shins, thighs, calves, laps, slices, low, step, mid, chin: loose ? .25 : 3, around: { wide: Math.max(...slices.map((c) => c.wide)), ahead: Math.max(...slices.map((c) => c.front)) - middle, tall: high - low }, rest: head.matrixWorld.clone(), size: head.getWorldScale(new THREE.Vector3()).x };
  }
  // For the shows, which turn her bones themselves (round-head.js armsRoundHead); only where the head is wide for the arms.
  if (bulk?.slices && bulk.around.wide / arms.reduce((n, a) => n + a.arm.getWorldPosition(new THREE.Vector3()).distanceTo(a.forearm.getWorldPosition(end)) + a.forearm.getWorldPosition(new THREE.Vector3()).distanceTo(a.hand.getWorldPosition(end)), 0) * 2 > BIG_HEAD) head.userData.round = { slices: bulk.slices.map((c) => ({ ...c })), low: bulk.low, step: bulk.step, mid: bulk.mid, chin: bulk.chin, rest: bulk.rest.toArray(), thick: [[...bulk.thick.get(arms[0].arm)], [...bulk.thick.get(arms[0].forearm)]] };
  // A head wider than the shoulders (阿橘): his shoulders stay down when the arms go up, for from there an arm passes his cheek steeper than from beside it.
  const lift = bulk?.slices && Math.max(...bulk.slices.map((c) => c.wide)) > Math.abs(arms[0].arm.getWorldPosition(origin).x - arms[1].arm.getWorldPosition(end).x) / 2 * 1.2 ? 0 : SHOULDER_LIFT;
  /** How far into her head a point with `thick` flesh round it lies (m, sideways); below 0: clear of it. */
  const intoHead = (point, thick, before = false) => (bulk.slices ? intoItsHead(head, bulk, point, thick, before) : -1);

  /** The same for a leg: its thigh, its shin and its foot. */
  function intoLeg(leg, point, thick) {
    let in_ = -1; for (const [bone, child] of [[leg.upLeg, leg.leg], [leg.leg, leg.foot], [leg.foot, leg.toe]]) { const from = bone.getWorldPosition(new THREE.Vector3()), way = child.getWorldPosition(new THREE.Vector3()).sub(from), t = THREE.MathUtils.clamp(point.clone().sub(from).dot(way) / way.lengthSq(), 0, 1), all = bulk.thick.get(bone), n = t * 5, i = Math.min(4, Math.floor(n)); const off = point.clone().sub(from.addScaledVector(way, t)), far = off.length(), wide = (a) => THREE.MathUtils.lerp(a[i], a[i + 1], n - i), ahead = bone === leg.leg && far ? THREE.MathUtils.clamp(off.dot(own(new THREE.Vector3(0, 0, 1))) / far, 0, 1) : 0;
      in_ = Math.max(in_, THREE.MathUtils.lerp(wide(all), wide(bulk.shins), ahead) + thick - far); }
    return in_;
  }
  /** The arm along `upper` and `lower` (the forearm and the hand), swung to `out` as little as clears what `into` measures. Round a wide head the
   *  forearm need not follow the upper arm all the way out; down along a leg the arm stays `straight` (onLeg puts the hand on it). */
  function swingClear({ arm, forearm, hand }, upper, lower, out, into, { k = 1, give = ARM_GIVE, straight = false, along = 0 /* how much of the upper arm's swing the forearm takes too, so the elbow stays nearly straight */ }) {
    const from = arm.getWorldPosition(new THREE.Vector3()), one = forearm.getWorldPosition(new THREE.Vector3()), two = hand.getWorldPosition(new THREE.Vector3()), long = [one.distanceTo(from), two.distanceTo(one) * 1.35], thick = [bulk.thick.get(arm), bulk.thick.get(forearm)];
    const free = (start, way, n) => { for (let i = n ? 0 : 2; i < 6; i++) if (into(start.clone().addScaledVector(way, long[n] * (i + .5) / 6), thick[n][i]) > give) return false; return true; };
    const least = (ok) => { if (ok(0)) return 0; const STEP = ARM_MOST / 12; let by = STEP; while (by < ARM_MOST && !ok(by)) by += STEP; let low = by - STEP; for (let i = 0; i < 7; i++) { const m = (low + by) / 2; if (ok(m)) by = m; else low = m; } return by; };
    const elbow = (way) => from.clone().addScaledVector(way, long[0]), first = k * least((by) => { const u = swung(upper, out, by); return free(from, u, 0) && (!straight || free(elbow(u), swung(lower, out, by), 1)); });
    upper.copy(swung(upper, out, first)); const joint = elbow(upper); lower.copy(swung(lower, out, straight ? first : Math.max(first * along, k * least((by) => free(joint, swung(lower, out, by), 1)))));
  }
  /** 1 where the arm reaches past the head, as overhead and in a fold; 0 where it points elsewhere, or the forearm folds back behind it (手後背接觸). */
  function besideHead(upper, lower) { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headRest).applyQuaternion(head.getWorldQuaternion(worldQ)); return THREE.MathUtils.smoothstep(Math.min(upper.dot(up), lower.dot(up)), .3, .6); }
  // A hand put where it rests: the wrist at `at`, the elbow to the side of `pole`, the fingers and the palm as given; k of the way there.
  function placeHand({ arm, forearm, hand }, at, pole, along, face, k, bent = Math.PI, spin = 0) {
    const frame = handFrames.get(hand), tip = handTip(hand), bones = [arm, forearm, hand]; if (!frame || !tip || k <= 0) return;
    const from = arm.getWorldPosition(new THREE.Vector3()), elbow = forearm.getWorldPosition(new THREE.Vector3()), wrist = hand.getWorldPosition(new THREE.Vector3()), held = bones.map((b) => b.quaternion.clone()), was = hand.getWorldQuaternion(new THREE.Quaternion());
    const upper = from.distanceTo(elbow), lower = elbow.distanceTo(wrist), side = elbow.sub(from).normalize();
    // The elbow and the wrist for a share of the way (0: as the arm is, 1: there).
    const point = (share) => {
      const way = wrist.clone().lerp(at, share).sub(from), long = Math.min(way.length(), (upper + lower) * (1 - .002 * share) /* .998 there; on the way less, for a straight arm held to .998 at once has its elbow 1.4 cm out in a frame */); way.normalize();
      const out = side.clone().lerp(pole, share); out.addScaledVector(way, -out.dot(way)).normalize();
      const cos = THREE.MathUtils.clamp((upper * upper + long * long - lower * lower) / (2 * upper * long), -1, 1), bent = way.clone().multiplyScalar(cos * upper).addScaledVector(out, Math.sqrt(1 - cos * cos) * upper);
      return [bent.clone().normalize(), way.multiplyScalar(long).sub(bent).normalize()];
    };
    // There: from her arm at rest, so how it lies there does not depend on the way it came.
    for (const b of bones) b.quaternion.copy(rest.get(b)); arm.updateWorldMatrix(false, true); let [one, two] = point(1); aim(arm, forearm, one); aim(forearm, hand, two); if (along.angleTo(two) > bent) along = swung(two, along, bent); // no further from the forearm than a wrist goes
    aim(hand, tip, along); roll(forearm, hand, frame.palm.clone().applyQuaternion(hand.quaternion), face, .5, Math.PI, spin); aim(hand, tip, along); roll(hand, tip, frame.palm, face);
    if (k >= 1) return;
    // On the way each bone also turns about itself a share of the way, so none flips over.
    const there = bones.map((b) => b.quaternion.clone()); [one, two] = point(k);
    [[arm, forearm, one], [forearm, hand, two]].forEach(([bone, end_, way], i) => {
      const [to, was_] = [there[i], held[i]].map((q) => { bone.quaternion.copy(q); bone.updateWorldMatrix(false, true); aim(bone, end_, way); return bone.quaternion.clone(); }), about = end_.position.clone().normalize();
      const turned = was_.clone().invert().multiply(to); let by = 2 * Math.atan2(about.dot(turned), turned.w); by = THREE.MathUtils.euclideanModulo(by + Math.PI, 2 * Math.PI) - Math.PI;
      by *= THREE.MathUtils.lerp(1 - THREE.MathUtils.smoothstep(Math.abs(by), 2.4, Math.PI), 1, k); // half round is as far either way: early on it takes neither, so it does not change its mind
      bone.quaternion.copy(was_).multiply(turned.setFromAxisAngle(about, by * k)); bone.updateWorldMatrix(false, true);
    });
    hand.quaternion.copy(held[2]).slerp(there[2], k); hand.updateWorldMatrix(false, true);
  }
  // Where on the front of a leg an arm's hand comes to, the arm nearly straight: on the shin, or from higher up on the thigh; beside the knee, not on it.
  const KNEE = .14;
  function onLeg(a, l, open = .97, most = null) {
    const from = a.arm.getWorldPosition(new THREE.Vector3()), wrist = a.hand.getWorldPosition(new THREE.Vector3()), palm = handTip(a.hand).getWorldPosition(new THREE.Vector3()).distanceTo(wrist), elbow = a.forearm.getWorldPosition(new THREE.Vector3()), long = from.distanceTo(elbow) + elbow.distanceTo(wrist);
    const [hip, knee, ankle] = [l.upLeg, l.leg, l.foot].map((b) => b.getWorldPosition(new THREE.Vector3())), ahead = own(new THREE.Vector3(0, 0, 1)), toes = l.toe.getWorldPosition(new THREE.Vector3()).sub(ankle).normalize();
    // q: 0 at the knee, 1 at the ankle, -1 at the hip; the palm just below that place, the fingers down along the leg; with `most`, as the arm comes (onShin).
    const spot = (q) => {
      const [top, end_, front_, round] = q >= 0 ? [knee, ankle, bulk.shins, bulk.calves] : [hip, knee, bulk.thighs, bulk.laps], t = q >= 0 ? q : 1 + q, down_ = end_.clone().sub(top).normalize(), front = ahead.clone().addScaledVector(down_, -ahead.dot(down_)).normalize(), n = Math.min(4.999, Math.max(0, t * 6 - .5)), i = Math.floor(n), wide = (all) => THREE.MathUtils.lerp(all[i], all[Math.min(5, i + 1)], n - i);
      // Turned out (三角式), what faces ahead is the side of the leg: the calf's thickness there, not the shinbone's.
      const faces = toes.clone().addScaledVector(down_, -toes.dot(down_)).normalize().dot(front);
      const skin = top.clone().lerp(end_, t).addScaledVector(front, THREE.MathUtils.lerp(wide(round) + (most === null ? .008 : 0) /* across the leg a hand touches with its palm only, so it lies closer */, wide(front_), THREE.MathUtils.clamp(faces, 0, 1)));
      if (most !== null) { // the hand goes on the way the arm comes, turned to the leg by no more than `most`: its palm over that place, the wrist above it
        const way = skin.clone().addScaledVector(front, HAND_THICK).sub(from).normalize(), on = swung(way, down_, Math.min(most, way.angleTo(down_)));
        return { front, at: skin.addScaledVector(front, WRIST_THICK).addScaledVector(on, -palm * .6), along: on.multiplyScalar(palm).addScaledVector(front, HAND_THICK - WRIST_THICK).normalize() };
      }
      return { down: down_, front, at: skin.addScaledVector(front, WRIST_THICK).addScaledVector(down_, -palm * .6), along: down_.clone().multiplyScalar(palm).addScaledVector(front, HAND_THICK - WRIST_THICK).normalize() };
    };
    // Past the knee the leg turns: over KNEE to each side the place goes from the thigh's to the shin's, a little out over the kneecap, so the hand slides by and the elbow keeps its bend.
    const place = (q) => {
      if (Math.abs(q) >= KNEE) return spot(q); const a = spot(-KNEE), b = spot(KNEE), k = (q / KNEE + 1) / 2, mix = (x) => a[x].clone().lerp(b[x], k);
      const front = mix('front').normalize(); return { front, at: mix('at').addScaledVector(front, .02 * (1 - (q / KNEE) ** 2)), along: mix('along').normalize() };
    };
    let best = 0, miss = Infinity; const look = (a, b, step) => { for (let q = a; q <= b + 1e-9; q += step) { const { at } = place(q), off = Math.abs(at.distanceTo(from) - long * open) + Math.max(0, at.y - from.y) /* her arms hang: down to her leg, not up to it (阿橘, deep in a fold, had his thigh as near as his shin) */; if (off < miss) { miss = off; best = q; } } };
    look(-.6, .7, .1); look(Math.max(-.6, best - .09), Math.min(.7, best + .09), .03); look(best - .02, best + .02, .01); { const step = .005, a = place(best).at.distanceTo(from), slope = (place(best + step).at.distanceTo(from) - a) / step; if (Math.abs(slope) > .05) best = THREE.MathUtils.clamp(best + THREE.MathUtils.clamp((long * open - a) / slope, -.01, .01), -.6, .7); }
    return { ...place(best), miss };
  }
  // 三角式: the lower hand on the front shin, the arm as straight as goes clear of the leg. The hand goes on the way the arm comes and lies across the shin,
  // turned to it by SHIN_WRIST at most (Yoga Journal, Extended Triangle Pose): laid along a leg that slants 45°, the wrist bent 57° to the side. (A coach whose arm reaches past the shin has the hand on the mat, before the foot.)
  const SHIN_WRIST = 10 * Math.PI / 180;
  /** A hand at rest on what the palm lies on: each finger joint bent a little to it, the thumb beside them. (Each finger bent till it touched sprang as it passed the edge of the leg.) */
  const REST_BEND = 9 * Math.PI / 180;
  function restHand(hand, palm, k) {
    thumbIn(hand, k); for (const one of hand.children) if (one.isBone && !/Thumb/.test(one.name)) for (let b = one, next; (next = b.children.find((c) => c.isBone)); b = next) aim(b, next, swung(next.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), palm, REST_BEND * k));
  }
  /** Where the wrist bends no further and the hand still points into the leg: the fingers bend back at the knuckles till they lie along the skin, which faces `front`. */
  function fingersFlat(hand, front, k) {
    if (k) for (const b of hand.children) { const next = b.isBone && b.children.find((c) => c.isBone); if (!next) continue;
      const way = next.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), into = Math.asin(THREE.MathUtils.clamp(-way.dot(front), 0, 1)); if (into) aim(b, next, swung(way, front, into * k)); }
  }
  function onShin(a, l, k) {
    const held = [a.arm, a.forearm, a.hand].map((b) => b.quaternion.clone()), ahead = own(new THREE.Vector3(0, 0, 1)), thin = bulk.thick.get(a.forearm); let hold = null;
    const put = (open) => {
      [a.arm, a.forearm, a.hand].forEach((b, i) => b.quaternion.copy(held[i])); a.arm.updateWorldMatrix(false, true);
      const on = onLeg(a, l, open, SHIN_WRIST), near = 1 - THREE.MathUtils.smoothstep(on.miss, .005, .055); hold = null; if (!near) return -1; hold = [on.front.clone().negate(), k * near];
      placeHand(a, on.at, ahead, on.along, on.front.clone().negate(), k * near, SHIN_WRIST);
      const one = a.forearm.getWorldPosition(new THREE.Vector3()), two = a.hand.getWorldPosition(new THREE.Vector3()); let deep = -1;
      for (let i = 0; i < 5; i++) deep = Math.max(deep, intoLeg(l, one.clone().lerp(two, (i + .5) / 6), thin[i])); return deep - ARM_GIVE * 1.5;
    };
    // As straight as is clear of the leg, to the millimetre: from one of a few bends to the next the elbow popped.
    const least = () => {
      let last = .998; if (put(last) < 0) return;
      for (const open of [.98, .965, .945, .92]) { if (put(open) >= 0 && open > .92) { last = open; continue; } if (put(open) >= 0) return; let free = open, deep = last; for (let i = 0; i < 6; i++) { const mid = (free + deep) / 2; if (put(mid) < 0) free = mid; else deep = mid; } put(free); return; }
    };
    least(); if (hold) restHand(a.hand, ...hold);
  }
  // In a fold the hands hold her: on the shins (or, from higher up, the thighs), never on the knee and never in the air; in a deep fold the fingertips on the mat
  // beside the toes (Yoga Journal, Yoga Basics, Liforme: palms or fingertips on the shins, on blocks, or on the floor). fold in radians.
  const FOLD_HANDS = [.3, .65] /* from 17° on the way down, and up again with the hands on her thighs: her back is held */, FOLD_MAT = [2, 2.55], WRIST_MOST = 30 * Math.PI / 180, TIPS_DOWN = .5; // how steep the hand stands on its fingertips (the sine): the wrist bends about 60°, not 90
  function handsInFold(fold, motion, mat) {
    const on = THREE.MathUtils.smoothstep(fold, ...FOLD_HANDS), low = THREE.MathUtils.smoothstep(fold, ...FOLD_MAT); if (!on || !bulk) return;
    for (const a of arms) {
      const l = legs.find((x) => x.sign === a.sign), side = motion[a.key], hang = 1 - THREE.MathUtils.smoothstep(side?.arm ?? motion.armAngle, .4, .8), tip = handTip(a.hand); if (!l?.leg || !tip || !hang) continue;
      const from = a.arm.getWorldPosition(new THREE.Vector3()), ankle = l.foot.getWorldPosition(new THREE.Vector3()), ahead = own(new THREE.Vector3(0, 0, 1)), across = own(new THREE.Vector3(a.sign, 0, 0)), best = onLeg(a, l);
      const legHand = best.at, matHand = from.clone(); matHand.addScaledVector(across, Math.max(0, ankle.clone().sub(from).dot(across) + .125)); // outside the foot
      // Beside the foot, under the shoulder where that is, so the arm reaches as low as it can.
      const toe = l.toe.getWorldPosition(new THREE.Vector3()).sub(matHand).dot(ahead) + .02, heel = ankle.clone().sub(matHand).dot(ahead) + .03; matHand.addScaledVector(ahead, THREE.MathUtils.clamp(.08, heel, toe + .03)); const ends = fingerEnds(a.hand).reduce((x, q) => Math.max(x, q.distanceTo(a.hand.getWorldPosition(origin))), 0); matHand.y = mat + ends * TIPS_DOWN;
      placeHand(a, legHand, across, best.along, best.front.clone().negate(), on * hang, WRIST_MOST); fingersFlat(a.hand, best.front, on * hang * (1 - low));
      if (low) { // the wrist as high as puts the fingertips on the mat
        const along = ahead.clone().multiplyScalar(Math.sqrt(1 - TIPS_DOWN ** 2)).addScaledVector(down, TIPS_DOWN), palm = down.clone().multiplyScalar(Math.sqrt(1 - TIPS_DOWN ** 2)).addScaledVector(ahead, -TIPS_DOWN), held = [a.arm, a.forearm, a.hand].map((b) => b.quaternion.clone());
        for (let i = 0; i < 4; i++) {
          if (i) { [a.arm, a.forearm, a.hand].forEach((b, n) => b.quaternion.copy(held[n])); a.arm.updateWorldMatrix(false, true); }
          placeHand(a, matHand, across, along, palm, low * hang); const gap = Math.min(handLow(a), ...fingerEnds(a.hand).map((q) => q.y - .008)) - mat; if (Math.abs(gap) < .002 || low * hang < .3) break; matHand.y -= gap * THREE.MathUtils.smoothstep(low * hang, .3, .7); }
        layFingers(a.hand, low, along); fingersDown(a, mat, THREE.MathUtils.smoothstep(low, .45, .85)); thumbIn(a.hand, low); }
      if (on) for (let i = 0; i < 2; i++) { const under = Math.min(...fingerEnds(a.hand).map((q) => q.y)) - mat; if (under < 0) reachHand(a, -under); } // on the way between leg and mat the fingers point down
    }
  }
  // 手後背接觸: both hands on her spine, the upper one palm to her back with the fingers down, the lower one back of the hand to her back with the
  // fingers up, reaching for each other (WebMD, Yoga Journal: cow face arms); they need not touch. amount > 0: from above, < 0: from below.
  const BEHIND_GAP = .035, BETWEEN = .3 /* the upper fingertips, of a hand's reach over the middle of her back: the upper elbow then comes up beside her head, not behind it */, LOW_WRIST = -.2 /* the lower wrist, the same way: the forearm goes up a little */, WRIST_SIDE = 26 * Math.PI / 180;
  function handOnBack({ arm, forearm, hand, sign }, amount) {
    const k = part01((Math.abs(amount) - .2) / .8), above = amount > 0, tip = handTip(hand), frame = handFrames.get(hand); if (!k || !tip || !frame || !back) return;
    const palm = tip.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3())), way = above ? -1 : 1, on = (y) => { const n = THREE.MathUtils.clamp((y - back.low) / back.step - .5, 0, back.deep.length - 1.001), i = Math.floor(n); return THREE.MathUtils.lerp(back.deep[i], back.deep[i + 1], n - i); };
    const reach = palm * 1.9 /* the wrist to the fingertips */, y = back.meet + reach * (above ? BETWEEN + BEHIND_GAP / 2 / reach + 1 : LOW_WRIST), at = new THREE.Vector3(back.mid + sign * (above ? .012 : .05), y, Math.min(on(y), on(y + way * palm)) - HAND_THICK);
    const spot = at.applyMatrix4(back.rest).applyMatrix4(spine.at(-1).matrixWorld), out = own(new THREE.Vector3(sign, 0, 0)), ahead = own(new THREE.Vector3(0, 0, 1)), up_ = new THREE.Vector3(0, 1, 0);
    placeHand({ arm, forearm, hand }, spot, above ? up_.clone().addScaledVector(out, .7).normalize() : out.clone().addScaledVector(ahead, -.35).addScaledVector(up_, -1).normalize(),
      up_.clone().multiplyScalar(way * reach).addScaledVector(out, -.12 * reach).addScaledVector(ahead, on(y + way * reach) - on(y)).normalize(), ahead.multiplyScalar(above ? 1 : -1), k, WRIST_SIDE, above ? -sign : sign /* 阿橘's palm is half a turn from where it goes: the way Luna's turns */); longHand(hand, k); thumbIn(hand, k);
  }
  // How far back her back is at each height, near the spine, standing at rest.
  const back = bulk && spine.length ? measureBack() : null;
  function measureBack() {
    const LUNA_BACK = [.204, .18, .134, .088, .071, .079, .08, .08, .082, .099, .112, .11, .106, .098];
    model.updateMatrixWorld(true); const at = (b) => b.getWorldPosition(new THREE.Vector3()), mid = at(spine.at(-1)).x, low = at(hips).y, high = (at(arms[0].arm).y + at(arms[1].arm).y) / 2, size = high - low, v = new THREE.Vector3(), N = LUNA_BACK.length, step = size * 1.15 / N, deep = Array(N).fill(Infinity), few = !bulk.slices;
    const own_ = new Set([hips, ...spine, neck, ...arms.map((a) => a.collar)]);
    model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { bones } = mesh.skeleton, { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; if (!own_.has(bones[skinIndex.getComponent(i, k)])) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const n = Math.floor((v.y - low) / step); if (n < 0 || n >= N || Math.abs(Math.abs(v.x - mid) / size - .15) > .06 /* beside the spine: a tail is on it */) continue; deep[n] = Math.min(deep[n], v.z); } });
    for (let i = 0; i < N; i++) if (!Number.isFinite(deep[i]) || few) deep[i] = at(spine.at(-1)).z - LUNA_BACK[i] * size; // luna-frame.js: hers
    for (let i = N - 2; i >= 0; i--) if (Math.abs(deep[i] - deep[i + 1]) > size * .15) deep[i] = deep[i + 1]; // from the shoulders down: a step like that is a tail, not a back
    return { mid, low, step, deep, meet: low + size * .62, rest: spine.at(-1).matrixWorld.clone().invert() };
  }
  // The fingers' ends: about as far past each last joint as that joint is from the one before.
  const fingerEnds = (hand) => { const ends = []; hand.traverse((b) => { if (!b.isBone || b === hand || /Thumb/.test(b.name) || b.children.some((c) => c.isBone)) return; const q = b.getWorldPosition(new THREE.Vector3()); if (b.parent !== hand) q.lerp(b.parent.getWorldPosition(end), -.9); ends.push(q); }); return ends.length ? ends : [hand.getWorldPosition(new THREE.Vector3())]; };
  // Where the palm does not reach the mat, the fingertips do: the hand tips down from the wrist until they touch.
  function fingersDown({ hand }, mat, k) {
    if (k <= 0 || handLow({ hand }) - mat < .01) return;
    const across = own(new THREE.Vector3(1, 0, 0)), held = hand.quaternion.clone();
    for (let i = 0; i < 8; i++) { const tip = fingerEnds(hand).reduce((a, b) => (b.y < a.y ? b : a)), high = tip.y - mat - .008; if (high < .003) break; turn(hand, across, Math.min(.35, high / Math.max(.05, tip.distanceTo(hand.getWorldPosition(origin))))); }
    hand.quaternion.copy(held.slerp(hand.quaternion, k)); hand.updateWorldMatrix(false, true);
  }
  const HAND_THICK = .015, WRIST_THICK = .03, headRest = head ? head.getWorldQuaternion(new THREE.Quaternion()).invert() : null;
  const swung = (way, out, by) => { const side = out.clone().addScaledVector(way, -out.dot(way)).normalize(); return way.clone().multiplyScalar(Math.cos(by)).addScaledVector(side, Math.sin(by)); };
  let deepest = null; const HEAD_OVER = .05 /* m: more than the body simulator's touch, so an ear by the mat holds nothing */;
  // Her joints moved one by one on top of the pose (adjust.js), each in its turn, from the trunk outward as they are written.
  const PARTS = { trunk: [['Hips'], 'Neck'], waist: [['Spine', 'Spine1', 'Spine2'], 'Neck'], chest: [['Spine2'], 'Neck'], neck: [['Neck'], 'Head'], head: [['Head'], null], collar: [['Shoulder'], 'Arm'], arm: [['Arm'], 'ForeArm'], elbow: [['ForeArm'], 'Hand'], wrist: [['Hand'], 'HandMiddle1'], hip: [['UpLeg'], 'Leg'], knee: [['Leg'], 'Foot'], ankle: [['Foot'], 'ToeBase'], toes: [['ToeBase'], null] };
  const WAYS = { forward: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
  const headUp = head ? new THREE.Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()).invert()) : null, partDir = new THREE.Vector3(), partWay = new THREE.Vector3(), partAxis = new THREE.Vector3();
  function adjustJoints(list) {
    for (const { joint, toward, degrees } of list) {
      const [, side, name] = /^(?:(left|right)_)?(.+)$/.exec(joint), full = (n) => find(`${side ? side[0].toUpperCase() + side.slice(1) : ''}${n}`), by = degrees * Math.PI / 180;
      if (name === 'fingers') { const hand = full('Hand'), f = handFrames.get(hand); if (!f) continue; // about the width of the palm, every joint of a finger as much, the thumb half
        hand.traverse((b) => { if (b === hand || !b.isBone || !rest.has(b)) return; const q = hand.getWorldQuaternion(new THREE.Quaternion()), across = f.length.clone().cross(f.palm).applyQuaternion(q).normalize(); turn(b, across, (toward === 'curl' ? 1 : -1) * by * (/Thumb/.test(b.name) ? .5 : 1)); }); continue; }
      const [names, tip] = PARTS[name], bones = names.map(full).filter(Boolean), end_ = tip && (full(tip) ?? find(tip)); if (!bones.length) continue;
      const stood = name === 'trunk' ? legs.map((l) => l.upLeg.getWorldQuaternion(new THREE.Quaternion())) : null;
      for (const bone of bones) {
        if (end_) partDir.subVectors(end_.getWorldPosition(end), bone.getWorldPosition(origin)).normalize(); else if (bone === head) partDir.copy(headUp).applyQuaternion(bone.getWorldQuaternion(worldQ)).normalize(); else own(partDir.set(0, 0, 1));
        if (/^turn_/.test(toward)) { partAxis.copy(partDir); if (partDir.y < 0) partAxis.negate(); turn(bone, partAxis.clone(), (toward === 'turn_left' ? 1 : -1) * by / bones.length); continue; }
        own(partWay.set(...WAYS[toward])); partAxis.crossVectors(partDir, partWay); const far = Math.atan2(partAxis.length(), partDir.dot(partWay)); if (far < 1e-3) continue;
        if (partAxis.lengthSq() < 1e-6) own(partAxis.set(1, 0, 0)); turn(bone, partAxis.normalize().clone(), Math.min(by, far) / bones.length);
      }
      if (stood) legs.forEach((l, i) => setWorld(l.upLeg, stood[i]));
    }
  }
  const lowest = () => Math.min(...[...rest.keys()].map((b) => skinLow(b)?.[1] ?? b.getWorldPosition(origin).y));
  const raiseBy = (by) => { if (!by || !hips?.parent) return; hips.getWorldPosition(origin); origin.y += by; hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); };
  const LEAVE = .3; // how much of the way down (floor.on) the standing pose lasts
  // Her dances (dance-pose.js): measured on her own skin at the first one, a point in every five is enough.
  const danceSize = (back, leg) => {
    const v = new THREE.Vector3(), mid = arms[0].arm.getWorldPosition(new THREE.Vector3()).add(arms[1].arm.getWorldPosition(end)).multiplyScalar(.5), pelvis = hips.getWorldPosition(new THREE.Vector3()), fronts = [], sides = [], skirted = hips.children.some((b) => /^Skirt/.test(b.name)) /* her hand goes to the waistband, not out to the skirt's edge */;
    model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = mesh.geometry.attributes, { bones } = mesh.skeleton;
      for (let i = 0; i < position.count; i += 5) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; const bone = bones[skinIndex.getComponent(i, k)], chest = bone === spine[1] || bone === spine[2]; if (!chest && bone !== hips && bone !== spine[0]) continue;
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(chest ? mid : pelvis).applyQuaternion(back); if (chest) fronts.push(v.z); else if (skirted ? bone === spine[0] : Math.abs(v.y) < .12 * leg) sides.push(Math.abs(v.x)); } });
    const most = (all, none) => (all.length > 20 ? all.sort((a, b) => a - b)[Math.floor(all.length * .97)] / leg : none);
    return { chestFront: most(fronts, .14), waist: most(sides, .2), palm: .018, head: bulk?.around };
  };
  const dancePose = legs.length === 2 && legs.every((l) => l.leg && l.toe) && hips ? createDancePose({ hips, spine, neck, head, arms, legs, aim, turn, roll, hinge, own, setWorld, slimArm, handFrames, intoHead: bulk?.slices ? intoHead : null, thickOf: (b) => bulk.thick.get(b), measure: danceSize, lift, stageAt: () => (model.parent ? model.parent.getWorldPosition(new THREE.Vector3()) : hips.getWorldPosition(new THREE.Vector3())) }) : null;
  const poseNow = (time, movement = 'reach', motion = null) => {
    for (const [bone, q] of rest) bone.quaternion.copy(q);
    slimArm(0, 0); slimArm(1, 0); // floor poses and the like leave the arms as they are
    model.updateMatrixWorld(true);
    if (hips) hips.position.copy(hipsRest);
    model.updateMatrixWorld(true);
    if (model.parent) model.parent.getWorldQuaternion(facing); else facing.identity();
    motion ||= motionAt(movement, time);
    // A dance (coach/roam/dance/): every part has its place; into it and out of it from the pose she has without it, by `on`.
    if (motion.dance && dancePose) {
      dancePose(motion.dance); const on = motion.dance.on ?? 1; if (on >= 1) { halfway(); return; }
      const all = [...rest.keys()], there = all.map((bone) => bone.quaternion.clone()), at = hips.position.clone(); poseNow(time, movement, { ...motion, dance: null });
      all.forEach((bone, i) => bone.quaternion.slerp(there[i], on)); hips.position.lerp(at, on); hips.updateWorldMatrix(true, true); halfway(); return;
    }
    // Floor poses (下犬式、貓牛式、眼鏡蛇式、嬰兒式, issue 1464), filmed from the side: every part is aimed in her own
    // side plane (forward and up), then she is lowered until her lowest part rests on the floor, centred on the mat.
    if (motion.floor?.on > 0 && hips && legs.length === 2 && legs.every((l) => l.leg && l.foot)) {
      floorPose(motion.floor); if (motion.adjust?.length) { const stood = lowest(); adjustJoints(motion.adjust); raiseBy(stood - lowest()); } halfway(); if (motion.floor.on >= 1 && !motion.floor.plant) breatheDown(); if (motion.floor.on >= LEAVE) return;
      // Leaving the standing pose (and coming back to it): from one to the other, not from one frame to the next.
      const k = motion.floor.on / LEAVE, down = [...rest.keys()].map((bone) => bone.quaternion.clone()), at = hips.position.clone();
      poseNow(time, movement, { ...motion, floor: null });
      [...rest.keys()].forEach((bone, i) => bone.quaternion.slerp(down[i], k)); hips.position.lerp(at, k); hips.updateWorldMatrix(true, true); return;
    }
    // A deep fold goes as far as the coach's head stays over the mat (阿橘: a big head on short legs), found once per coach.
    if (motion.fold > FOLD_FLAT && !motion.measured) {
      if (deepest === null) {
        const over = (fold) => { poseNow(time, movement, { ...motion, fold, measured: true }); return lowOf(head) - Math.min(...legs.map((l) => Math.min(lowOf(l.foot), lowOf(l.toe)))) > HEAD_OVER; };
        const STEP = 3 * Math.PI / 180; let low = FOLD_FLAT; if (!head || !skinLow(head)) low = Math.PI; else { while (low < Math.PI && over(low + STEP)) low += STEP; for (let i = 0, by = STEP / 2; i < 5; i++, by /= 2) if (over(low + by)) low += by; }
        deepest = low;
      }
      poseNow(time, movement, { ...motion, fold: Math.min(motion.fold, deepest), measured: true }); return;
    }
    const { lean = 0, depth = 0 } = motion, spread = motion.legSpread || 0;
    // bendAxis stays the coach's own (arm targets are built in her space, then turned once by own());
    // bend / swing are the same axes in the world, for bones turned directly.
    const bend = own(bendWorld.set(0, 0, 1)), swing = own(swingWorld.set(1, 0, 0)), up = own(upWorld.set(0, 1, 0));
    // Standing-pose lessons from Yoga 1 (fold, twist, knee, lunge). Every field is optional;
    // without them the pose below is the same as before.
    const { fold = 0, twist = 0, knee = 0, lunge = null, tilt = 0, palm = 0, chest = 0, behind = null } = motion, grounded = (fold || knee || lunge?.stride || tilt || spread) && legs.length === 2;
    const feetOut = (motion.feet?.left || motion.feet?.right) && legs.length === 2 ? motion.feet : null;
    let backFoot = null;
    // The back foot of a lunge stands on its toes alone (body/mass.js restOf).
    const soles = () => Math.min(...legs.map((l) => Math.min(backFoot?.foot === l.foot ? Infinity : lowOf(l.foot), lowOf(l.toe)))), stoodOn = grounded || feetOut || spread ? soles() : null;
    if (grounded || feetOut) legs.forEach(({ foot, toe }, i) => { foot.getWorldPosition(restFeet[i].at); foot.getWorldQuaternion(restFeet[i].q); restFeet[i].toe = toe ? toe.getWorldPosition(nowFoot).y : 0; });
    // feet {left, right}: each foot's toes turned out (+) or in (−) about the vertical, in radians (戰士二式 and 三角式: the
    // front foot 90° out, the back foot a little in; 星星式: both out; Yoga Journal's photos, #1496). The whole leg turns
    // from the hip, so the knee goes where the toes point; the sole is set flat, turned, at the end.
    // A straight leg (三角式, 星星式) turns half at the hip and half below the knee (TURN_OUT_THIGH): all 90° at the hip twisted the
    // inner groin's skin and the shorts caved in there (#1819, the person's iPhone picture). A lunge (戰士二式) turns
    // TURN_OUT_LUNGE at the hip (#1826): all of it sank the groin the same way; at 0.8 the bent knee is still over the toes.
    if (feetOut) for (const { upLeg, leg, sign, key } of legs) if (feetOut[key]) {
      const share = !leg ? 1 : THREE.MathUtils.lerp(TURN_OUT_THIGH, TURN_OUT_LUNGE, THREE.MathUtils.smoothstep(lunge?.stride || 0, 0, .5)) /* from the step into the bend: not at once */;
      turn(upLeg, up, sign * feetOut[key] * share); if (share < 1) turn(leg, up, sign * feetOut[key] * (1 - share));
    }
    // fold: a hip hinge. The pelvis tips forward with a straight back (「人不能駝背」), the legs stay upright.
    // The legs lean a little forward from the hips, so the hips go back over the heels.
    // A deep fold (fold past FOLD_FLAT, 深度前彎) hangs: the hips go on a little, the rest rounds down through the waist and the
    // chest and the head hangs, so the upper body falls in front of the legs (the person's pose review, 2026-12-22: 「深度前彎
    // 3D 讓上身垂下」; at fold 114 with a straight back she stopped 24° under level). Up to FOLD_FLAT the back stays straight.
    const hipFold = fold > FOLD_FLAT ? FOLD_FLAT + (fold - FOLD_FLAT) * .25 : fold, hang = fold - hipFold;
    const soft = knee ? 0 : FOLD_SOFT * THREE.MathUtils.smoothstep(fold, .5, 1.3); // the knees are never locked in a fold
    if (fold && hips && legs.length === 2) { turn(hips, swing, hipFold); for (const { upLeg, leg } of legs) { turn(upLeg, swing, -hipFold - FOLD_BACK * Math.sin(Math.min(fold, Math.PI)) - soft); if (leg) turn(leg, swing, 2 * soft); } }
    if (hang && hips && legs.length === 2) { for (const [i, bone] of spine.entries()) turn(bone, swing, hang * [.6, .8, .9][i]); if (neck && head) { // her head hangs from the neck, straight down
      const now = head.getWorldPosition(new THREE.Vector3()).sub(neck.getWorldPosition(new THREE.Vector3())).normalize(); aim(neck, head, now.lerp(down, THREE.MathUtils.smoothstep(hang, 0, .5)).normalize()); } }
    // tilt: a side hinge at the hips (三角式, issue 1464): the pelvis and the straight trunk go over to one side
    // (+ as lean), the legs stay where they stand. The arms are aimed with the trunk (below).
    // The pelvis takes tiltHip of it, the waist the rest (below): all of it at the hips pressed the lower thigh 70° into the
    // pelvis and the shorts bulged there (the person, 2026-12-21: 「這人形很奇怪」).
    if (tilt && hips && legs.length === 2) { turn(hips, bend, tilt * tiltHip); for (const { upLeg } of legs) turn(upLeg, bend, -tilt * tiltHip); }
    // The thighs then turn out a little about the vertical (KNEE_OUT of knee), so each knee is over its foot.
    // knee: a squat. Thighs forward by knee, shins back by shin (default about half), feet flat.
    // The leg goes out to the side first, so the knee bends along the line from the hip to the foot and tracks over the toes. Spreading
    // after the bend left the feet out and the knees in (the person, 2026-12-12: 「不同方向要確認站姿正確」; 「膝蓋順腳尖方向、不內夾」).
    // How far out: until the foot is as far to the side as the straight leg would stand, so however deep she goes her feet stay where she
    // put them (issue 2627: the ankles went from 57 cm apart to 44 and back to 49 with the soles on the mat).
    if (knee && legs.length === 2) for (const { upLeg, leg, foot, sign } of legs) {
      const hip = upLeg.quaternion.clone(), shin = leg.quaternion.clone(), side = own(new THREE.Vector3(sign, 0, 0)), aside = () => foot.getWorldPosition(new THREE.Vector3()).sub(upLeg.getWorldPosition(new THREE.Vector3()));
      const straight = aside(), out = straight.dot(side) * Math.cos(spread) - straight.y * Math.sin(spread), folded = angle => {
        upLeg.quaternion.copy(hip); leg.quaternion.copy(shin); upLeg.updateWorldMatrix(false, true);
        turn(upLeg, bend, sign * angle); turn(upLeg, swing, -knee); turn(leg, swing, knee + (motion.shin ?? knee * .45)); turn(upLeg, up, sign * knee * KNEE_OUT);
        return aside().dot(side) - out;
      };
      let a = 0, b = spread + .1, fa = folded(a), fb = folded(b);
      for (let i = 0; i < 4 && Math.abs(fb) > 1e-4 && fa !== fb; i++) { const c = THREE.MathUtils.clamp(b - fb * (b - a) / (fb - fa), -.6, 1); a = b; fa = fb; b = c; fb = folded(b); }
    }
    // lunge {front: 'left'|'right', stride, wide}: warrior 1 (legs front and back) or, wide, warrior 2
    // (legs apart to the sides). The back leg goes out straight by stride; the front thigh goes out
    // just far enough that, with its shin upright, both feet reach the floor.
    // back (front-back lunges only): the back knee bends toward the floor and the back heel lifts as far as the shin needs, so the
    // ankle folds no more than an ankle does (ANKLE_FOLD, #2060: it folded 63°, the heel by the floor), toes flat
    // on the floor (the training sheet's 向前馬步「後膝朝地、軀幹直立」, 2026-12-12).
    if (lunge?.stride && legs.length === 2 && legs.every((l) => l.leg)) {
      const span = (a, b) => { a.getWorldPosition(origin); b.getWorldPosition(end); return origin.distanceTo(end); };
      const thigh = span(legs[0].upLeg, legs[0].leg), shinLength = span(legs[0].leg, legs[0].foot);
      const back = lunge.wide ? 0 : lunge.back || 0, lift = Math.max(0, lunge.stride + back - ANKLE_FOLD) * Math.min(1, back / .3);
      // Both feet on the floor: the front ankle (shin upright) lower than the back ankle by as much
      // as lifting the back heel lowers the ball of the foot.
      let raise = 0;
      if (lift && legs[0].toe) { legs[0].toe.getWorldPosition(end); legs[0].foot.getWorldPosition(origin); end.sub(origin); raise = end.y - end.clone().applyAxisAngle(swing, lift).y; }
      const reach = thigh * Math.cos(lunge.stride) + shinLength * Math.cos(lunge.stride + back) + raise;
      const thighAngle = Math.acos(Math.max(-1, Math.min(1, (reach - shinLength) / thigh)));
      for (const { upLeg, leg, foot, toe, sign, key } of legs) {
        const front = key === lunge.front, angle = front ? thighAngle : lunge.stride;
        if (lunge.wide) { turn(upLeg, bend, sign * (angle + spread)); if (front) turn(leg, bend, -sign * angle); } // spread: the step out, both legs straight, that the bend begins from
        else { turn(upLeg, swing, front ? -angle : angle); turn(leg, swing, front ? angle : back); if (!front && back) backFoot = { foot, toe, lift }; }
      }
      // Her legs at rest are not plumb, so the angles above are near: the front thigh, the shin still upright, comes down until
      // its ankle is where the back foot's needs it, both on the mat (#1906).
      const f = legs.find((l) => l.key === lunge.front), b = legs.find((l) => l !== f);
      if (f && b) for (let i = 0; i < 4; i++) {
        const high = (f.foot.getWorldPosition(end).y - (b.foot.getWorldPosition(origin).y - raise)) * Math.min(1, lunge.stride / .3), long = f.upLeg.getWorldPosition(origin).distanceTo(f.leg.getWorldPosition(end));
        const now = Math.max(-1, Math.min(1, (origin.y - end.y) / long)), by = Math.acos(now) - Math.acos(Math.max(-1, Math.min(1, now + high / long)));
        if (Math.abs(by) < 1e-4) break;
        if (lunge.wide) { turn(f.upLeg, bend, -f.sign * by); turn(f.leg, bend, f.sign * by); } else { turn(f.upLeg, swing, by); turn(f.leg, swing, -by); }
      }
    }
    if (spread > 0 && !knee && !(lunge?.stride && lunge.wide) && legs.length === 2) {
      // Swing each leg out in the frontal plane, then lower the hips so the
      // feet stay on the floor.
      let drop = 0;
      for (const { upLeg, foot, sign } of legs) {
        upLeg.getWorldPosition(origin); foot.getWorldPosition(end);
        drop = Math.max(drop, origin.y - end.y);
        upLeg.getWorldQuaternion(worldQ);
        correction.setFromAxisAngle(bend, sign * spread);
        worldQ.premultiply(correction);
        upLeg.parent.getWorldQuaternion(parentQ).invert();
        upLeg.quaternion.copy(parentQ.multiply(worldQ)).normalize();
        upLeg.updateWorldMatrix(false, true);
        // Turn the foot back so the sole stays flat on the floor.
        foot.getWorldQuaternion(worldQ);
        correction.setFromAxisAngle(bend, -sign * spread);
        worldQ.premultiply(correction);
        foot.parent.getWorldQuaternion(parentQ).invert();
        foot.quaternion.copy(parentQ.multiply(worldQ)).normalize();
        foot.updateWorldMatrix(false, true);
      }
      if (hips?.parent) {
        hips.getWorldPosition(origin);
        origin.y -= drop * (1 - Math.cos(spread));
        hips.position.copy(hips.parent.worldToLocal(origin));
        hips.updateWorldMatrix(false, true);
      }
    }
    // tree {left, right} (樹式, issue 1464): that leg's thigh opens out to the side (TREE_THIGH) and its knee folds
    // (TREE_KNEE) in the same plane, so its sole comes against the inner standing thigh; 0 → 1 lifts it. The
    // standing foot is not moved, so she stands on it.
    let treeing = null;
    if (motion.tree && legs.length === 2) for (const { upLeg, leg, sign, key } of legs) {
      const k = motion.tree[key] || 0; if (!k) continue;
      turn(upLeg, bend, sign * TREE_THIGH * k); turn(leg, bend, -sign * TREE_KNEE * k); turn(upLeg, swing, -TREE_FORWARD * k);
      const lift = legs.find((l) => l.key === key), stand = legs.find((l) => l.key !== key); treeing = { lift, stand, k, before: [lift.upLeg, lift.leg, lift.foot].map((b) => b.quaternion.clone()) }; treeFoot(lift, stand, k);
    }
    // raise {left, right}: { thigh, knee } (issue 2544): that leg off the floor, its thigh up before her by thigh, its shin back by knee; she stands on the other.
    if (motion.raise && !treeing && legs.length === 2) for (const { upLeg, leg, key } of legs) {
      const { thigh = 0, knee: shin = 0 } = motion.raise[key] || {}; if (!thigh && !shin) continue;
      turn(upLeg, swing, -thigh); if (leg) turn(leg, swing, shin); const lift = legs.find((l) => l.key === key), stand = legs.find((l) => l.key !== key);
      treeing = { lift, stand, free: true, k: THREE.MathUtils.smoothstep(Math.max(thigh, shin), 0, .5), before: [lift.upLeg, lift.leg, lift.foot].map((b) => b.quaternion.clone()) }; break;
    }
    // Walking and dancing: each leg swings forward or back about the hips (feet stay roughly level).
    if (motion.legSwing && legs.length === 2) {
      for (const { upLeg, foot, sign } of legs) {
        const angle = motion.legSwing[sign > 0 ? 'left' : 'right'] || 0;
        if (!angle) continue;
        upLeg.getWorldQuaternion(worldQ);
        correction.setFromAxisAngle(swing, -angle);
        worldQ.premultiply(correction);
        upLeg.parent.getWorldQuaternion(parentQ).invert();
        upLeg.quaternion.copy(parentQ.multiply(worldQ)).normalize();
        upLeg.updateWorldMatrix(false, true);
        foot.getWorldQuaternion(worldQ);
        correction.setFromAxisAngle(swing, angle);
        worldQ.premultiply(correction);
        foot.parent.getWorldQuaternion(parentQ).invert();
        foot.quaternion.copy(parentQ.multiply(worldQ)).normalize();
        foot.updateWorldMatrix(false, true);
      }
    }
    // 三角式 (the person, 2026-12-21 #1486 「三角腳有離地？」): the tilted pelvis lifts the upper hip, and the upper leg, kept
    // at its angle, held its foot 13 cm off the floor; it cannot reach down further. So the lower (front) leg opens out
    // wider in its frontal plane until its foot is level with the other, and the floor step below sets both down
    // (Yoga Journal, Triangle Pose: a wide stance, both feet rooted). In a wide stance before the tilt too, so its start moves no foot.
    if ((tilt || spread) && legs.length === 2 && !knee) {
      const at = legs.map(({ foot }) => foot.getWorldPosition(new THREE.Vector3())), floorY = Math.max(at[0].y, at[1].y);
      legs.forEach(({ upLeg, foot, sign }, i) => {
        if (floorY - at[i].y < 1e-6) return;
        const hip = upLeg.getWorldPosition(new THREE.Vector3()), rel = at[i].clone().sub(hip), side = own(new THREE.Vector3(sign, 0, 0)), fwdAxis = own(new THREE.Vector3(0, 0, 1));
        const length = rel.length(), along = rel.dot(fwdAxis), apart = THREE.MathUtils.smoothstep(spread, .01, .04) /* legs nearly together: a millimetre up would be centimetres out */, height = hip.y - at[i].y - (floorY - at[i].y) * apart, outSq = length * length - height * height - along * along;
        if (outSq <= 0 || !apart) return;
        aim(upLeg, foot, side.multiplyScalar(Math.sqrt(outSq)).addScaledVector(fwdAxis, along).add(new THREE.Vector3(0, -height, 0)).normalize());
      });
    }
    if (grounded) {
      // Feet flat as at rest, then move the hips so the lower foot is on the floor and the feet's
      // midpoint stays where it was (the coach does not slide or float).
      legs.forEach(({ foot }, i) => { foot.parent.getWorldQuaternion(parentQ).invert(); foot.quaternion.copy(parentQ.multiply(worldQ.copy(restFeet[i].q))).normalize(); foot.updateWorldMatrix(false, true); });
      if (backFoot) { turn(backFoot.foot, swing, backFoot.lift); turn(backFoot.toe, swing, -backFoot.lift); }
      const moved = new THREE.Vector3(); let lowNow = Infinity, lowRest = Infinity;
      legs.forEach(({ foot }, i) => { foot.getWorldPosition(nowFoot); moved.add(nowFoot).sub(restFeet[i].at); lowNow = Math.min(lowNow, nowFoot.y); lowRest = Math.min(lowRest, restFeet[i].at.y); });
      moved.multiplyScalar(1 / legs.length); moved.y = lowNow - lowRest;
      // Nor a toe through the floor (弓箭步's back toes, heel lifted, went 1.6 cm in: 地心引力, #1496).
      legs.forEach(({ toe }, i) => { if (!toe) return; toe.getWorldPosition(nowFoot); moved.y = Math.min(moved.y, nowFoot.y - restFeet[i].toe); });
      if (hips?.parent) { hips.getWorldPosition(origin); origin.sub(moved); hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); }
    }
    if (feetOut) legs.forEach(({ foot, sign, key }, i) => {
      if (backFoot?.foot === foot) return;
      foot.parent.getWorldQuaternion(parentQ).invert(); correction.setFromAxisAngle(up, sign * (feetOut[key] || 0));
      foot.quaternion.copy(parentQ.multiply(worldQ.copy(restFeet[i].q).premultiply(correction))).normalize(); foot.updateWorldMatrix(false, true);
    });
    // sideSquat {left, right, toes} (側蹲式): that knee bends and she sinks over it, both feet where the wide stance (legSpread) put them, the other leg
    // straight: how many radians further out than in the stance it lies. toes: 0 both soles flat (ACE's side lunge), 1 the straight leg on its heel, toes up (Skandasana).
    const squat = legs.length === 2 && legs.every((l) => l.leg && l.toe) && hips?.parent && (motion.sideSquat?.left || motion.sideSquat?.right) ? sinkAside(motion, own) : null;
    if (motion.bounce && hips?.parent) {
      hips.getWorldPosition(origin); origin.y += motion.bounce;
      hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
    }
    // A side bend comes from the waist (the person, 2026-12-12: 「研究一下这符合人体工学吗」): the lowest
    // spine bone takes half of lean, the next a third, the top a sixth, so the trunk visibly tilts
    // instead of only the chest.
    for (const [i, bone] of spine.entries()) {
      bone.getWorldQuaternion(worldQ);
      correction.setFromAxisAngle(bend, (lean + tilt * (1 - tiltHip)) * (spine.length === 3 ? [3, 2, 1][i] / 6 : 1 / spine.length));
      worldQ.premultiply(correction);
      bone.parent.getWorldQuaternion(parentQ).invert();
      bone.quaternion.copy(parentQ.multiply(worldQ)).normalize();
      bone.updateWorldMatrix(false, true);
    }
    // chest: the breastbone lifts from the upper back (展臂開胸); the ribs do not flare from the waist and the face stays level.
    if (chest) { turn(spine[1], swing, -chest * .4); turn(spine[2], swing, -chest * .6); if (neck) turn(neck, swing, chest); }
    // A squat looks ahead, the neck long (Cleveland Clinic: the head faces forward), not at the floor.
    if (knee && fold && neck && head) { turn(neck, swing, -fold * .35); turn(head, swing, -fold * .45); }
    if (squat && neck && head) { turn(neck, swing, -squat.pitch * .35); turn(head, swing, -squat.pitch * .45); } // 側蹲式 looks ahead too
    // twist: the spine turns about the vertical, the pelvis stays (+ = to her left).
    if (twist) for (const bone of spine) turn(bone, up, twist / spine.length);
    let shinHand = null; // laid on the leg once the leg stands where it will
    for (const { arm, forearm, hand, sign, key, collar } of arms) {
      const side = motion[key] || { arm: motion.armAngle, forearm: motion.armAngle };
      const given = side.depth ?? depth, ss = THREE.MathUtils.smoothstep;
      const atRest = motion.legSwing || motion.bounce ? 0 : (1 - ss(Math.max(Math.abs(side.arm), Math.abs(side.forearm)), .25, .8)) * (1 - ss(Math.max(Math.abs(given - ARM_HANG.at), Math.abs((side.forearmDepth ?? given) - ARM_HANG.at)), .02, .2)) * (1 - ss(Math.max(fold, Math.abs(tilt), knee), 0, .3));
      const reach = given - ARM_HANG.back * atRest;
      // Arms above the shoulder lift the shoulder's outer end (issue 426, the person: 「肩膀的形狀不對，
      // 應該外側向上」): the collarbone turns up with the arm, from none at shoulder height to
      // SHOULDER_LIFT with the arm straight up, as a body does. The arm is aimed after it, so it points the same.
      turn(collar, bend, sign * lift * Math.max(0, Math.min(1, (side.arm - Math.PI / 2) / (Math.PI / 2))));
      target.set(sign * Math.sin(side.arm), -Math.cos(side.arm), reach).normalize().applyAxisAngle(bendAxis, lean + tilt).applyAxisAngle(upAxis, twist);
      own(target); const lower = own(new THREE.Vector3(sign * Math.sin(side.forearm), -Math.cos(side.forearm), (side.forearmDepth ?? given) - ARM_HANG.forearm * atRest).normalize().applyAxisAngle(bendAxis, lean + tilt).applyAxisAngle(upAxis, twist));
      // Up beside the head: out to the side as far as it takes. Down along the front leg (三角式): forward, the hand resting on it. Hanging, with her bent to that side or her feet apart: out, down the outside of the thigh.
      let rests = null; if (bulk) {
        const raised = besideHead(target, lower), leg = legs.find((l) => l.sign === sign), down = tilt && sign === -Math.sign(tilt), hang = leg && !tilt ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(side.arm), Math.abs(side.forearm)), .4, .8) : 0;
        const out = raised || !tilt ? own(new THREE.Vector3(sign, 0, 0).applyAxisAngle(bendAxis, lean + tilt).applyAxisAngle(upAxis, twist)) : own(new THREE.Vector3(0, 0, 1));
        if (raised) swingClear({ arm, forearm, hand }, target, lower, out, intoHead, { k: raised, give: HEAD_GIVE, along: .55 });
        else if (hang) swingClear({ arm, forearm, hand }, target, lower, out, (p, t) => intoLeg(leg, p, t), { k: hang * THREE.MathUtils.smoothstep(Math.max(-sign * lean, spread), 0, .1), straight: true });
        else if (down) { swingClear({ arm, forearm, hand }, target, lower, out, (p, t) => intoLeg(leg, p, t), { k: THREE.MathUtils.smoothstep(Math.abs(tilt), 0, .3), straight: true }); rests = leg; }
      }
      aim(arm, forearm, target);
      const aimed = arm.quaternion.clone();
      hinge(arm, forearm, lower); aim(forearm, hand, lower);
      const raise = Math.max(0, Math.min(1, (side.arm - Math.PI / 2) / (Math.PI / 2))); straightHand(forearm, hand, sign, raise); if (palm) for (const [bone, share] of [[arm, .3], [forearm, .5], [hand, .2]]) turn(bone, lower, -sign * palm * share * Math.PI / 2);
      longHand(hand, THREE.MathUtils.smoothstep(side.arm, .9, 1.4)); if (rests && handTip(hand)) shinHand = [{ arm, forearm, hand }, rests, THREE.MathUtils.smoothstep(Math.abs(tilt), .5, 1.1)]; if (behind?.[key]) handOnBack({ arm, forearm, hand, sign }, behind[key]);
      aimed.invert().multiply(arm.quaternion); slimArm(sign > 0 ? 0 : 1, raise, aimed);
    }
    // Warrior 2 looks out over the front hand (the pose sheet, 2026-12-12: she faced the camera).
    if (lunge?.stride && lunge.wide && neck && head) {
      const look = (lunge.front === 'left' ? 1 : -1) * 1.25 * Math.min(1, lunge.stride / .5); // not all the way round: from a face in profile the pose model takes the whole body for side-on
      turn(neck, up, look * .45); turn(head, up, look * .55);
    }
    squat?.settle(); // before what a pose adjusts: it lays the legs anew
    if (motion.adjust?.length) adjustJoints(motion.adjust);
    if (!squat) balance(treeing); if (shinHand) onShin(...shinHand);
    // Her lower sole is on the mat by its own skin, whichever way it is turned.
    if (Number.isFinite(stoodOn) && stoodOn !== null && hips?.parent && !motion.legSwing && !motion.bounce) { hips.getWorldPosition(origin); origin.y -= soles() - stoodOn; hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true); }
    // Hands that would go through the mat lie on it, the elbows bent.
    if ((fold && !knee) || tilt) { const mat = soles(); if (fold && !tilt) handsInFold(fold, motion, mat); for (const a of arms) { const low = handLow(a) - mat; if (low < 0) reachHand(a, -low, tilt ? own(new THREE.Vector3(0, 0, 1)) : undefined); } }
    halfway(treeing ? treeing.k : 0);
    // 呼吸與微動 (life.js): breath, balance and the head's drift, laid on the pose last.
    if (life) {
      const l = lifeAt(life());
      // The sway fades as she leaves standing and comes back as she returns: off in one frame, it moved both feet 2 cm.
      const sway = l.hips * (legs.length === 2 ? 1 - THREE.MathUtils.smoothstep(Math.max(fold, knee, lunge?.stride || 0, Math.abs(tilt), spread), 0, .12) : 1);
      // Her weight goes from foot to foot over soles that keep their place on the mat: the legs lean together from the ankles and the pelvis stays
      // level. On one leg (樹式) all of her leans as one over that ankle, so the raised foot stays where it lies on the thigh.
      if (hips?.parent && sway) {
        const one = treeing?.k || 0, by = sway * (1 - one / 2) /* one foot is narrow */, at = () => legs.map((l) => l.foot.getWorldPosition(new THREE.Vector3())), was = at(), low = Math.min(...was.map((p) => p.y)), on = was.map((p) => p.y < low + .05);
        turn(hips, bend, by * one); turn(spine[0], bend, -by * one);
        legs.forEach((l, i) => { turn(l.upLeg, bend, by * (1 - one)); turn(l.foot, bend, -by * (on[i] ? 1 : 1 - one)); });
        const now = at(), n = on.filter(Boolean).length; hips.getWorldPosition(origin); was.forEach((p, i) => { if (on[i]) origin.addScaledVector(p.sub(now[i]), 1 / n); });
        hips.position.copy(hips.parent.worldToLocal(origin)); hips.updateWorldMatrix(false, true);
      }
      turn(spine[2], swing, -l.chest * .6); turn(spine[1], swing, -l.chest * .4);
      for (const { collar, sign } of arms) turn(collar, bend, sign * l.shoulders);
      if (head) { turn(head, up, l.headTurn); turn(head, swing, l.headNod); }
    }
  };
  /** How far behind where she stands the middle of the mat lies in a floor lesson, metres (floorPose). */
  /** look() with her in another moment's pose; then she is as she was, every bone (the arm's slim one and the half ones between two are not in `rest`). For the camera, that begins early for the room she will need (issue 2604). */
  let everyBone = null; poseNow.ahead = (time, movement, motion, look) => {
    if (!hips) return null; everyBone ||= (() => { const all = []; model.traverse((o) => { if (o.isBone) all.push(o); }); return all; })();
    const was = everyBone.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    try { poseNow(time, movement, motion); return look(); }
    finally { everyBone.forEach((b, i) => { b.position.copy(was[i][0]); b.quaternion.copy(was[i][1]); b.scale.copy(was[i][2]); }); model.updateMatrixWorld(true); }
  };
  poseNow.matBack = () => { if (!firstHands && hips && legs.length === 2 && legs.every((l) => l.leg && l.foot)) measured(() => poseNow(0, 'reach', { floor: FLOOR_BEND })); return firstHands ? firstHands.mat - firstHands.from : 0; };
  return poseNow;
}
