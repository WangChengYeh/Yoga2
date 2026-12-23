// How thick each upper arm is, against how thick it is hanging down: a wrung arm goes thin (issue 2031: to .4).
import * as THREE from 'three';

/** The least an upper arm may keep of its hanging width. 手後背接觸, 阿中: his arm is thin there by the shoulder (.56) and looks right; a wrung one was .40 to .43. */
export const least = (name, id) => (name === '阿中' && id === 'reach-behind' ? .55 : .65);
const SIDES = ['Left', 'Right'], at = (bone) => bone.getWorldPosition(new THREE.Vector3());

/** Call it when her arms hang (her model posed and its matrices up to date). It returns a function for any later pose: the thinnest slice of each upper arm, as a part of its hanging width ({ Left, Right }). */
export function armWidth(model) {
  const bones = {}, skins = []; model.traverse((o) => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skins.push(o); });
  // The skin that follows the upper arm.
  const skin = Object.fromEntries(SIDES.map((side) => [side, skins.flatMap((mesh) => {
    const own = new Set(mesh.skeleton.bones.flatMap((b, i) => (b.name === side + 'Arm' || b.name === side + 'ArmSlim' ? [i] : []))), { position, skinIndex, skinWeight } = mesh.geometry.attributes, out = [];
    for (let i = 0; i < position.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (own.has(skinIndex.getComponent(i, k))) w += skinWeight.getComponent(i, k); if (w >= .8) out.push([mesh, i]); }
    return out;
  })]));
  /** Mean distance of the skin from the bone, in slices 2 cm long from 3 cm past the shoulder to 5 cm before the elbow. */
  const slices = (side) => {
    const a = at(bones[side + 'Arm']), way = at(bones[side + 'ForeArm']).sub(a), n = Math.floor((way.length() - .08) / .02), sum = new Array(n).fill(0), count = new Array(n).fill(0), v = new THREE.Vector3(); way.normalize();
    for (const [mesh, i] of skin[side]) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(a); const t = v.dot(way), s = Math.floor((t - .03) / .02); if (s >= 0 && s < n) { sum[s] += v.addScaledVector(way, -t).length(); count[s]++; } }
    return sum.map((x, i) => (count[i] > 6 ? x / count[i] : null));
  };
  const hanging = Object.fromEntries(SIDES.map((side) => [side, slices(side)]));
  return () => Object.fromEntries(SIDES.map((side) => [side, Math.min(...slices(side).flatMap((w, i) => (w && hanging[side][i] ? [w / hanging[side][i]] : [])))]));
}
