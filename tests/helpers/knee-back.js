import { foldedContact } from './knee-contact.js';
import * as THREE from 'three';
import { position } from './character.js';
// Behind a bent knee (#1822, the person: on hands and knees the calf looked sunk into the thigh, a V behind the knee). The
// calf's own skin and the thigh's own skin (chosen at rest), in a slice AT m from the knee along each bone: how far the skin
// reaches out from the bone on the inside of the bend, over the same at rest. A V pulled in toward the bone is a slice that
// lost its back (0.64–0.79 before the fix); nearer the joint the calf and the thigh meet in a crease, as a real knee's do.
export const AT = .07;
const SLICE = .008, BAND = .03;
function points(model) { const out = [], v = new THREE.Vector3(); model.updateMatrixWorld(true); model.traverse((m) => { if (m.isSkinnedMesh) for (let i = 0; i < m.geometry.attributes.position.count; i++) out.push(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone()); }); return out; }
function frame(model, side) {
  const K = position(model, `${side}Leg`), up = position(model, `${side}UpLeg`).sub(K).normalize(), down = position(model, `${side}Foot`).sub(K).normalize();
  // Inside the bend, square to each bone; a straight leg: its back.
  const bend = up.clone().add(down), inside = bend.length() > .2 ? bend.normalize() : new THREE.Vector3(0, 0, -1).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion()));
  const square = (bone) => inside.clone().addScaledVector(bone, -inside.dot(bone)).normalize();
  return { K, up, down, shinBack: square(down), thighBack: square(up) };
}
function reach(pts, ids, K, bone, back) {
  let far = 0; for (const i of ids) { const r = pts[i].clone().sub(K), a = r.dot(bone); if (Math.abs(a - AT) > SLICE) continue; r.addScaledVector(bone, -a); const b = r.dot(back); if (r.addScaledVector(back, -b).length() < BAND) far = Math.max(far, b); }
  return far;
}
// At rest (standing straight): which skin is the calf's and the thigh's, and their reach.
export function kneeBackRest(model, side) {
  const f = frame(model, side), pts = points(model), shin = [], thigh = [];
  pts.forEach((p, i) => { const r = p.clone().sub(f.K); for (const [bone, list] of [[f.down, shin], [f.up, thigh]]) { const a = r.dot(bone); if (a > .01 && a < .12 && r.clone().addScaledVector(bone, -a).length() < .09) list.push(i); } });
  const patch = (list,bone) => new Set(list.filter(i => pts[i].clone().sub(f.K).dot(bone) > .04));
  return { shinPatch: patch(shin,f.down), thighPatch: patch(thigh,f.up), shin, thigh, shinAt: reach(pts, shin, f.K, f.down, f.shinBack), thighAt: reach(pts, thigh, f.K, f.up, f.thighBack) };
}
export function kneeBack(model, side, rest) {
  const f = frame(model, side), pts = points(model);
  // At deep flexion each surface reaches the bisector before it can
  // recover its standing thickness. Keep the original 80% requirement
  // against the available space, and verify actual opposing surfaces.
  const angle = f.up.angleTo(f.down);
  if (angle < 40 * Math.PI / 180) {
    const space = AT * Math.tan(angle / 2);
    const { gap, crossings } = foldedContact(model,pts,f.K,rest);
    if (crossings || !(gap <= .003) || space <= 0) throw Error(side + ' folded knee: gap ' + gap * 1000 + ' mm, crossings ' + crossings);
    return Math.min(reach(pts,rest.shin,f.K,f.down,f.shinBack) / Math.min(space,rest.shinAt),
      reach(pts,rest.thigh,f.K,f.up,f.thighBack) / Math.min(space,rest.thighAt));
  }
  return Math.min(reach(pts, rest.shin, f.K, f.down, f.shinBack) / rest.shinAt, reach(pts, rest.thigh, f.K, f.up, f.thighBack) / rest.thighAt);
}
