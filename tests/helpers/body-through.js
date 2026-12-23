import * as THREE from 'three';

// One part of the body going through another (the person, 2026-12-24 「每個姿勢出圖，你看圖」): 阿橘's forearms through his head overhead, a hand inside the
// shin in 三角式. bodyThrough(model), called at rest, → { head(): how deep (cm) the deepest point of her arms lies in her head, leg(side): the same of
// the lower arm and hand on that side in the leg, onShin(side): how far (cm) the hand is off the shin, face(): how far up (+) or down (−) her face looks, degrees }. Each on the coach's own skin.
const name = (b) => b.name.replace(/^.*:/, ''), v3 = () => new THREE.Vector3();
export function bodyThrough(model) {
  model.updateMatrixWorld(true); const bones = {}, skin = []; model.traverse((o) => { if (o.isBone) bones[name(o)] ??= o; });
  model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map(name), { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; skin.push({ mesh, i, bone: names[skinIndex.getComponent(i, k)].replace(/(Half|Slim)$/, '') }); } });
  const at = ({ mesh, i }) => mesh.getVertexPosition(i, v3()).applyMatrix4(mesh.matrixWorld), of = (re) => skin.filter((p) => re.test(p.bone)), size = bones.Head.getWorldScale(v3()).x;
  // The head: from its middle, how far its skin is in each direction.
  const intoHead = bones.Head.matrixWorld.clone().invert(), skull = of(/^Head/).map((p) => at(p).applyMatrix4(intoHead)), mid = new THREE.Box3().setFromPoints(skull).getCenter(v3()), round = new Map();
  const way = (d) => Math.floor((Math.atan2(d.x, d.z) / Math.PI + 1) * 11.99) * 12 + Math.floor(Math.acos(THREE.MathUtils.clamp(d.y / d.length(), -1, 1)) / Math.PI * 11.99);
  for (const p of skull) { const d = p.sub(mid), k = way(d); round.set(k, Math.max(round.get(k) || 0, d.length())); }
  const face = v3().set(0, 0, 1).applyQuaternion(bones.Head.getWorldQuaternion(new THREE.Quaternion()).invert()), upper = of(/ForeArm|Hand|^(Left|Right)Arm$/);
  // A leg: along each bone and round it, how far its skin is from the bone's line.
  const legs = {}; for (const side of ['Left', 'Right']) legs[side] = [['UpLeg', 'Leg'], ['Leg', 'Foot']].map(([a, b]) => {
    const bone = bones[side + a], inv = bone.matrixWorld.clone().invert(), end = bones[side + b].getWorldPosition(v3()).applyMatrix4(inv), long = end.length(), axis = end.clone().normalize(), x = v3().set(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()); x.addScaledVector(axis, -x.dot(axis)).normalize(); const y = axis.clone().cross(x), far = new Map();
    const place = (p) => { const t = p.dot(axis) / long, d = p.clone().addScaledVector(axis, -t * long); return t < 0 || t > 1 ? null : { key: Math.floor(t * 9.99) * 16 + Math.floor((Math.atan2(d.dot(y), d.dot(x)) / Math.PI + 1) * 7.99), r: d.length() }; };
    for (const p of of(new RegExp(`^${side}${a}$`))) { const q = place(at(p).applyMatrix4(inv)); if (q) far.set(q.key, Math.max(far.get(q.key) || 0, q.r)); }
    return { bone, place, far };
  });
  const scale = bones.LeftLeg.getWorldScale(v3()).x;
  return {
    head() { model.updateMatrixWorld(true); const inv = bones.Head.matrixWorld.clone().invert(); return Math.max(0, ...upper.map((p) => { const d = at(p).applyMatrix4(inv).sub(mid); return ((round.get(way(d)) || 0) - d.length()) * size * 100; })); },
    leg(side) { model.updateMatrixWorld(true); const points = of(new RegExp(`^${side}(ForeArm|Hand)`)).map(at); return Math.max(0, ...legs[side].flatMap(({ bone, place, far }) => { const inv = bone.matrixWorld.clone().invert(); return points.map((p) => { const q = place(p.clone().applyMatrix4(inv)); return q ? ((far.get(q.key) || 0) - q.r) * scale * 100 : 0; }); })); },
    onShin(side) { model.updateMatrixWorld(true); const { bone, place, far } = legs[side][1], inv = bone.matrixWorld.clone().invert(); return Math.min(99, ...of(new RegExp(`^${side}Hand`)).map((p) => { const q = place(at(p).applyMatrix4(inv)); return q && far.get(q.key) ? (q.r - far.get(q.key)) * scale * 100 : 99; })); },
    face() { model.updateMatrixWorld(true); return Math.asin(THREE.MathUtils.clamp(face.clone().applyQuaternion(bones.Head.getWorldQuaternion(new THREE.Quaternion())).y, -1, 1)) * 180 / Math.PI; },
  };
}
