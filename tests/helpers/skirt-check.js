import * as THREE from 'three';
import { loadCharacter } from './character.js';
import { prepareStandingCoach } from '../../src/coach/lesson/rig.js';

// 腿、腰、裙子、裙邊 (docs/DANCE.md, ChengYeh, 2027-01-01): each part is joined to the next, and the two sides of a joint fit in every pose. One measure
// for any coach whose GLB has bones named Skirt…, on the cloth as it is drawn. (await skirtOf(path, { own })).look(motion) → { inLeg, hemInLeg, round, fold, open, spread, long }:
//   inLeg: points of the cloth inside a leg (well inside its flesh: LEG). The skirt is outside her legs. hemInLeg: of its lower half alone (folded deep, the upper
//     half is pressed in between thigh and belly, where nobody sees it).
//   round: how far (degrees) a part of the hem has gone round the waist from where it is at rest, the farthest. The ring goes with the waist, all of it.
//   fold: how far out from her middle the hem still is, of what it is at rest, the nearest. No part folds in.
//   open: absolute gap (mm) along the stitched edge, including in the rest pose.
//   spread: how much farther (mm) the lace is from the cloth it is sewn to than at rest, the farthest.
//   long: the longest stretch of the hem's edge, of what it is at rest.
// own: as the file itself binds it, without coach/lesson/skirt.js (the checks are checked with it).
const LEG = { thigh: .06, shin: .05 }, v = () => new THREE.Vector3(), TURN = 2 * Math.PI;
export async function skirtOf(path, { own = false } = {}) { const model = await loadCharacter(path); return skirtOn(model, { own }); }
/** The same of a model that is here already, at rest; without a skirt: null. Its measure() is of the pose the model is in now (tests/helpers/looks.js). */
export function skirtOn(model, { own = false, pose = prepareStandingCoach(model, { easeSkin: !own }) } = {}) {
  model.updateMatrixWorld(true); const bones = {}; model.traverse((o) => { if (o.isBone) bones[o.name] ??= o; });
  const held = []; model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const { skinIndex, skinWeight } = mesh.geometry.attributes, mine = mesh.skeleton.bones.map((b) => /^Skirt/.test(b.name)); for (let i = 0; i < skinIndex.count; i++) for (let s = 0; s < 4; s++) if (mine[skinIndex.getComponent(i, s)] && skinWeight.getComponent(i, s) > .01) { held.push({ mesh, i }); break; } });
  if (!held.length) return null; const at = (p, out = v()) => p.mesh.getVertexPosition(p.i, out).applyMatrix4(p.mesh.matrixWorld), mine = (w) => bones.Hips.worldToLocal(w);
  model.updateMatrixWorld(true); for (const p of held) { p.rest = at(p); p.hips = mine(p.rest.clone()); p.r = Math.hypot(p.hips.x, p.hips.z); p.way = Math.atan2(p.hips.x, p.hips.z); }
  // The outside alone: the underside goes in to the middle, and the legs go through that.
  const most = new Map(), cell = (p) => `${Math.round(p.way / .12)} ${Math.round(p.hips.y / .03)}`; for (const p of held) most.set(cell(p), Math.max(most.get(cell(p)) || 0, p.r)); const outside = held.filter((p) => p.r > most.get(cell(p)) - .05), low = Math.min(...outside.map((p) => p.hips.y));
  const sectors = 48, hem = Array.from({ length: sectors }, (_, k) => outside.filter((p) => p.hips.y < low + .07 && Math.floor((p.way / TURN + 1) * sectors) % sectors === k).sort((a, b) => b.r - a.r)[0]).filter(Boolean), edge = hem.map((p, k) => p.rest.distanceTo(hem[(k + 1) % hem.length].rest));
  const lace = outside.filter((p) => p.mesh.material.name === 'white').filter((_, k) => k % 7 === 0), cloth = outside.filter((p) => p.mesh.material.name !== 'white'), sewn = lace.map((p) => { const to = cloth.reduce((a, b) => (b.rest.distanceToSquared(p.rest) < a.rest.distanceToSquared(p.rest) ? b : a)); return { p, to, d: to.rest.distanceTo(p.rest) }; });
  // The upper edge of the six-row lace in Portrait_6 (#3038). Match each
  // stitch once in bind space, then follow that exact pair through the pose.
  const key = ({ mesh, i }) => v().fromBufferAttribute(mesh.geometry.attributes.position, i).toArray().join(',');
  const byPoint = new Map(cloth.map((p) => [key(p), p]));
  const stitches = held.filter((p) => p.mesh.material.name === 'white' && p.i >= 3120 && p.i < 3244)
    .map((p) => ({ p, to: byPoint.get(key(p)) }));
  const middle = (low + Math.max(...outside.map((p) => p.hips.y))) / 2, few = [...cloth.filter((_, k) => k % 3 === 0), ...lace], a = v(), b = v();
  return { hem, lace, cloth, stitches, look(motion, t = 0, lesson = 'reach') { pose(t, lesson, motion); return this.measure(); }, measure() {
    model.updateMatrixWorld(true); const joints = ['Left', 'Right'].map((s) => ['UpLeg', 'Leg', 'Foot'].map((n) => bones[s + n].getWorldPosition(v()))), lines = joints.map(([h, k, f]) => [new THREE.Line3(h, k), new THREE.Line3(k, f)]);
    let inLeg = 0, hemInLeg = 0; for (const p of few) { at(p, a); if (lines.some(([th, sh]) => th.closestPointToPoint(a, true, b).distanceTo(a) < LEG.thigh || sh.closestPointToPoint(a, true, b).distanceTo(a) < LEG.shin)) { inLeg++; if (p.hips.y < middle) hemInLeg++; } }
    let round = 0, fold = Infinity, long = 0, spread = 0, open = stitches.length === 124 ? 0 : Infinity; const now = hem.map((p) => at(p)); now.forEach((w, k) => { long = Math.max(long, w.distanceTo(now[(k + 1) % now.length]) / edge[k]); mine(a.copy(w)); const p = hem[k], turned = Math.atan2(a.x, a.z) - p.way; round = Math.max(round, Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) * 180 / Math.PI); fold = Math.min(fold, Math.hypot(a.x, a.z) / p.r); });
    for (const { p, to, d } of sewn) spread = Math.max(spread, (at(p, a).distanceTo(at(to, b)) - d) * 1000);
    for (const { p, to } of stitches) open = to ? Math.max(open, at(p, a).distanceTo(at(to, b)) * 1000) : Infinity;
    return { inLeg, hemInLeg, round, fold, open, spread, long };
  } };
}
