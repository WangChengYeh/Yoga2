// What a coach pose measures, from her skeleton: the numbers a lesson's checks compare with its
// references (the person, 2026-12-12: 「每一個動作…引用的來源…列成 reference…根據這些 reference 去
// check 我們的知識有沒有正確」). She faces +z, her left is +x, up is +y (as the rig poses her).
// Angles in degrees, distances in centimetres. docs/POSE_REVIEW.md lists them for every pose.
import { bonesOf } from '../../show-kit/bones.js?v=0.20.109';
import * as THREE from 'three';

// name: [what it means (shown when a check fails), unit]
export const MEASURES = Object.freeze({
  kneeBend: ['彎得較多的膝蓋彎幾度（0 是伸直）', '度'],
  straightKnee: ['伸得較直的膝蓋彎幾度', '度'],
  hipBend: ['髖關節彎幾度（上身和大腿，0 是站直）', '度'],
  trunkForward: ['上身往前傾幾度（負的是往後仰）', '度'],
  trunkSide: ['上身往旁邊傾幾度', '度'],
  armRaise: ['舉得較高的手臂從垂下抬起幾度（90 平舉、180 正上方）', '度'],
  armRaiseLow: ['舉得較低的手臂從垂下抬起幾度', '度'],
  elbowBend: ['手肘彎幾度（0 是伸直）', '度'],
  armGap: ['兩隻上臂之間幾度', '度'],
  feetWidth: ['兩腳踝距離是兩肩關節距離的幾倍', '倍'],
  kneePastToe: ['彎的膝蓋順著那隻腳的方向，比腳尖前面幾公分', '公分'],
  kneeInside: ['彎的膝蓋比腳踝往大腳趾那邊倒幾公分（不內夾是 0 左右）', '公分'],
  pelvisTurn: ['骨盆轉了幾度', '度'],
  twist: ['胸口比骨盆多轉幾度', '度'],
});

const deg = (r) => r * 180 / Math.PI;

export function measurePose(model) {
  model.updateMatrixWorld(true);
  const bones = bonesOf(model);
  const at = (name) => { const b = bones[name]; if (!b) throw new Error(`No ${name} bone`); return b.getWorldPosition(new THREE.Vector3()); };
  const P = {};
  for (const n of ['Hips', 'Neck', 'Head']) P[n] = at(n);
  for (const s of ['Left', 'Right']) for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Arm', 'ForeArm', 'Hand']) P[s + n] = at(s + n);
  const between = (u, v) => deg(u.angleTo(v));
  const legs = ['Left', 'Right'].map((s, i) => {
    const out = i === 0 ? 1 : -1;
    const bend = 180 - between(P[s + 'UpLeg'].clone().sub(P[s + 'Leg']), P[s + 'Foot'].clone().sub(P[s + 'Leg']));
    // Along the foot and across it, toward its big toe: in 戰士二式 and 三角式 the front foot points to the side, and front to back or left to right says nothing of the knee.
    const foot = P[s + 'ToeBase'].clone().sub(P[s + 'Foot']).setY(0).normalize(), big = new THREE.Vector3(-foot.z * out, 0, foot.x * out);
    return { bend, inside: P[s + 'Leg'].clone().sub(P[s + 'Foot']).dot(big) * 100, pastToe: P[s + 'Leg'].clone().sub(P[s + 'ToeBase']).dot(foot) * 100,
      hip: P[s + 'Leg'].clone().sub(P[s + 'UpLeg']) };
  });
  const trunk = P.Neck.clone().sub(P.Hips), down = new THREE.Vector3(0, -1, 0);
  const arms = ['Left', 'Right'].map((s) => {
    const upper = P[s + 'ForeArm'].clone().sub(P[s + 'Arm']), lower = P[s + 'Hand'].clone().sub(P[s + 'ForeArm']);
    return { upper, raise: between(upper, down), elbow: between(upper, lower) };
  });
  const yaw = (a, b) => { const v = P[a].clone().sub(P[b]); return deg(Math.atan2(-v.z, v.x)); };
  const pelvis = yaw('LeftUpLeg', 'RightUpLeg'), chest = yaw('LeftArm', 'RightArm');
  const bent = legs.reduce((a, b) => (b.bend > a.bend ? b : a));
  const round = (x, n = 0) => +x.toFixed(n);
  return {
    kneeBend: round(Math.max(...legs.map((l) => l.bend))),
    straightKnee: round(Math.min(...legs.map((l) => l.bend))),
    hipBend: round(Math.max(...legs.map((l) => between(trunk, l.hip.clone().negate())))),
    trunkForward: round(deg(Math.atan2(trunk.z, trunk.y))),
    trunkSide: round(Math.abs(deg(Math.atan2(trunk.x, Math.hypot(trunk.y, trunk.z))))),
    armRaise: round(Math.max(...arms.map((a) => a.raise))),
    armRaiseLow: round(Math.min(...arms.map((a) => a.raise))),
    elbowBend: round(Math.max(...arms.map((a) => a.elbow))),
    armGap: round(between(arms[0].upper, arms[1].upper)),
    feetWidth: round(Math.hypot(P.LeftFoot.x - P.RightFoot.x, P.LeftFoot.z - P.RightFoot.z) / P.LeftArm.distanceTo(P.RightArm), 1),
    kneePastToe: round(bent.bend > 20 ? bent.pastToe : 0),
    kneeInside: round(Math.max(0, ...legs.filter((l) => l.bend > 20).map((l) => l.inside))),
    pelvisTurn: round(Math.abs(pelvis)),
    twist: round(Math.abs(chest - pelvis)),
  };
}

// A lesson's checks at each of its check times: [{ check, time, value, ok }].
/** The checks of a lesson at this time: those of its hold, and those of every hold. */
export const checksAt = (lesson, time) => (lesson.checks || []).filter((c) => !c.hold || lesson.holds[c.hold - 1] && time >= lesson.holds[c.hold - 1][0] && time <= lesson.holds[c.hold - 1][1]);
export function checkLesson(lesson, pose, model) {
  const results = [];
  for (const time of lesson.checkAt || []) {
    pose(time, lesson.id);
    const m = measurePose(model);
    for (const check of checksAt(lesson, time)) {
      const value = m[check.measure];
      const ok = (check.min === undefined || value >= check.min) && (check.max === undefined || value <= check.max);
      results.push({ check, time, value, ok });
    }
  }
  return results;
}
