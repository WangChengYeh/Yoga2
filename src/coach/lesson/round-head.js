import * as THREE from 'three';

// The arms of a coach whose head is wider than the shoulders (阿橘, 大肥魚) go round it, in a dance and in a show (the person, 2026-12-24 「每個姿勢出圖，你看圖」; ChengYeh,
// 2027-01-01, on the poses of 大肥魚). What the head is, is measured once at rest on the coach's own skin (rig.js measureBulk) and kept with the head's bone as plain
// numbers, so a copy of the coach (an opponent, a partner in a show) has it too.
const V = (...a) => new THREE.Vector3(...a), smooth = THREE.MathUtils.smoothstep, M = new THREE.Matrix4();
/** How far into the head a point with `thick` flesh round it lies (m, sideways); below 0: clear of it. k: { slices, low, step, mid, chin, rest }. before: what is before the eyes counts too. */
export function intoHead(head, k, point, thick, before = false) {
  const q = head.worldToLocal(point.clone()).applyMatrix4(k.rest.isMatrix4 ? k.rest : M.fromArray(k.rest)), last = k.slices.length, n = (q.y - k.low) / k.step - .5, end = Math.min((n + 1) * k.chin, (last - n) * 3, 1); if (end <= 0) return -1; // the chin and the crown are round: the flesh there begins at nothing, so an arm that comes to it does not start aside at once
  let in_ = -1; for (const c of [k.slices[Math.max(0, Math.floor(n))], k.slices[Math.min(last - 1, Math.floor(n) + 1)]]) { if (!c?.wide) continue; const deep = (c.front - c.back) / 2 + thick, z = before && q.z > (c.front + c.back) / 2 ? 0 : (q.z - (c.front + c.back) / 2) / deep; if (Math.abs(z) < 1) in_ = Math.max(in_, (c.wide + thick) * Math.sqrt((1 - z * z) * end * (2 - end)) - Math.abs(q.x - k.mid)); }
  return before ? in_ * smooth(n, 2, 5) : in_;
}
/** v turned toward out by an angle, no farther than it. */
export const swung = (v, out, by) => { const angle = v.angleTo(out); return angle < 1e-3 ? v.clone() : v.clone().multiplyScalar(Math.sin(Math.max(0, angle - by)) / Math.sin(angle)).addScaledVector(out, Math.sin(Math.min(angle, by)) / Math.sin(angle)).normalize(); };
/** How far the upper arm and then the forearm swing toward `out` to be beside the head, not through it: as little as it takes, the upper arm first and the forearm from where the elbow
 *  is then, so that round a wide head the elbow goes out and the hand still goes up. from: the shoulder; U, F: the two ways; one, two: how long; into(point, thick, before);
 *  veil (0 to 1): how much a hand up there must not be before the eyes. → [upper arm, forearm], radians. */
export function roundHead({ from, U, F, one, two, thick, out, up, into, veil = 0 }) {
  const upper = (u) => { let deep = -1; for (let i = 2; i < 6; i++) deep = Math.max(deep, into(from.clone().addScaledVector(u, one * (i + .5) / 6), thick[0][i])); return deep; };
  const lower = (elbow, f) => { let deep = -1; for (let i = 0; i < 8; i++) { const p = elbow.clone().addScaledVector(f, two * 1.35 * (i + .5) / 8); deep = Math.max(deep, into(p, thick[1][Math.min(5, i)])); if (veil && i > 3) deep = Math.max(deep, into(p, .04, true) * veil); } return deep; };
  // An arm that goes down from the shoulder is under the head: when she leans that way, her cheek or her hair lies on the shoulder, and the hand stays on her hip.
  const give = .015 + .3 * smooth(-Math.max(U.dot(up), (U.dot(up) * one + F.dot(up) * two) / (one + two)), 0, .4);
  const least = (deep, most) => { if (deep(0) <= most) return 0; let low = 0, high = 1.1; if (deep(high) > most) return high; for (let i = 0; i < 8; i++) { const m = (low + high) / 2; if (deep(m) > most) low = m; else high = m; } return high; };
  const first = least((by) => upper(swung(U, out, by)), give), elbow = from.clone().addScaledVector(swung(U, out, first), one);
  return [first, least((by) => lower(elbow, swung(F, out, by)), Math.max(give, into(elbow, thick[1][0]) + .02 /* no way of the forearm takes the elbow out */))];
}
const turned = new THREE.Quaternion(), parent = new THREE.Quaternion(), world = new THREE.Quaternion();
const turnTo = (bone, from, to) => { turned.setFromUnitVectors(from, to); bone.getWorldQuaternion(world).premultiply(turned); bone.quaternion.copy(bone.parent.getWorldQuaternion(parent).invert().multiply(world)); bone.updateWorldMatrix(false, true); };
/** In a show (coach/show/show-rig.js), after each pose: bones by their plain names. Nothing for a coach whose head is not that wide. */
export function armsRoundHead(B) {
  const k = B.Head?.userData.round; if (!k || !B.Spine2) return; const at = (b) => b.getWorldPosition(V()), l = at(B.LeftArm), r = at(B.RightArm), across = l.clone().sub(r).normalize(), up = at(B.Spine2).sub(at(B.Hips)).normalize();
  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    const arm = B[`${side}Arm`], fore = B[`${side}ForeArm`], hand = B[`${side}Hand`], from = at(arm), elbow = at(fore), wrist = at(hand), U = elbow.clone().sub(from), F = wrist.clone().sub(elbow), one = U.length(), two = F.length(), out = across.clone().multiplyScalar(sign); U.normalize(); F.normalize();
    const [a, b] = roundHead({ from, U, F, one, two, thick: k.thick, out, up, into: (p, t, before) => intoHead(B.Head, k, p, t, before) }); if (!a && !b) continue;
    const to = swung(F, out, b); if (a) turnTo(arm, U, swung(U, out, a)); turnTo(fore, at(hand).sub(at(fore)).normalize(), to);
  }
}
