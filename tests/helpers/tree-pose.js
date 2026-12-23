import * as THREE from 'three';

// 樹式 (issue 2060, the person: 「這裡的姿勢很差、我們的 check 程式有找出問題嗎？」). tree-foot.js looks at the deepest point alone: one point by
// the thigh passed while the toes stood 8 cm off it. Here the whole sole is measured, against the standing leg's own skin (its
// triangles, not only their corners), and the pose as a whole: her pelvis, trunk and arms.
const name = (b) => b.name.replace(/^.*:/, '');
// Every mesh that a leg moves (阿中's shorts are one of their own), as one list of points.
const meshes = (model) => { const all = []; model.traverse((o) => { if (o.isSkinnedMesh && o.geometry.index && o.skeleton.bones.some((b) => name(b) === 'LeftUpLeg')) all.push(o); }); return all; };
const skinOf = (list) => list.flatMap((mesh) => Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)));
const owners = (list) => list.flatMap((mesh) => { const { skinIndex: si, skinWeight: sw } = mesh.geometry.attributes; return Array.from({ length: si.count }, (_, i) => { let k = 0; for (let s = 1; s < 4; s++) if (sw.getComponent(i, s) > sw.getComponent(i, k)) k = s; return name(mesh.skeleton.bones[si.getComponent(i, k)]); }); });
const triangles = (list) => { let from = 0; return list.flatMap((mesh) => { const { index, attributes } = mesh.geometry, out = []; for (let i = 0; i < index.count; i += 3) out.push([0, 1, 2].map((k) => from + index.getX(i + k))); from += attributes.position.count; return out; }); };
const joint = (list) => (n) => list[0].skeleton.bones.find((b) => name(b) === n).getWorldPosition(new THREE.Vector3());

/** Call standing at rest: which points are each foot's sole, which triangles each leg's skin, and how long the thigh is. */
export function treeRest(model) {
  model.updateMatrixWorld(true);
  const list = meshes(model), skin = skinOf(list), own = owners(list), all = triangles(list), at = joint(list), sides = {};
  for (const side of ['Left', 'Right']) {
    const isFoot = (n) => n === `${side}Foot` || n.startsWith(`${side}Toe`), foot = skin.map((_, i) => i).filter((i) => isFoot(own[i])), floor = Math.min(...foot.map((i) => skin[i].y));
    const toe = at(`${side}ToeBase`), hip = at(`${side}UpLeg`), knee = at(`${side}Leg`), sign = Math.sign(hip.x - at('Hips').x);
    // her standing leg from the hip to under the knee, on its own side
    const leg = all.filter((t) => t.every((j) => skin[j].y < hip.y + .12 && skin[j].y > knee.y - .1 && (skin[j].x - at('Hips').x) * sign > -.01 && !/Arm|Hand|Foot|Toe/.test(own[j])));
    // the sole that bears: the skin within 1 cm of the floor, from the heel to the ball of the foot
    sides[side] = { sole: foot.filter((i) => skin[i].y < floor + .01 && skin[i].z < toe.z), leg };
  }
  return { list, sides, thigh: at('LeftUpLeg').distanceTo(at('LeftLeg')) };
}
/** lifted: 'left' | 'right'. off: how far each point of the sole is from the standing leg's skin (m, sorted); inside: its deepest
 *  point under it; overKnee: the sole's lowest point over the standing knee; pelvis, trunk, arms: degrees. */
export function treePose(model, rest, lifted) {
  model.updateMatrixWorld(true);
  const { list, sides } = rest, side = lifted === 'left' ? 'Left' : 'Right', other = lifted === 'left' ? 'Right' : 'Left', skin = skinOf(list), at = joint(list);
  const tri = sides[other].leg.map((t) => new THREE.Triangle(...t.map((i) => skin[i]))), p = new THREE.Vector3(), n = new THREE.Vector3();
  // Distance to the leg's skin; under it (−) when the way to the nearest point runs along that triangle's own outward face (past the
  // rim of the leg's skin it runs aslant, and is not under anything).
  const toLeg = (q) => { let best = Infinity, sign = 1; for (const t of tri) { t.closestPointToPoint(q, p); const d = p.distanceTo(q); if (d < best - 1e-6) { best = d; t.getNormal(n); sign = p.sub(q).normalize().dot(n) > .7 ? -1 : 1; } } return best * sign; };
  const off = sides[side].sole.map((i) => toLeg(skin[i])).sort((a, b) => a - b), inside = -off[0];
  const deg = 180 / Math.PI, across = at('LeftUpLeg').sub(at('RightUpLeg')), trunk = at('Neck').sub(at('Hips')), arm = (s) => { const v = at(`${s}Hand`).sub(at(`${s}Arm`)); return Math.atan2(Math.abs(v.x), v.y) * deg; };
  return { off, inside, overKnee: Math.min(...sides[side].sole.map((i) => skin[i].y)) - at(`${other}Leg`).y, pelvis: Math.abs(Math.atan2(across.y, Math.abs(across.x)) * deg), trunk: Math.abs(Math.atan2(trunk.x, trunk.y) * deg), arms: Math.abs(arm('Left') - arm('Right')) };
}
