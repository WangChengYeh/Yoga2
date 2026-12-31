import * as THREE from 'three';

// 鼠蹊 (#1819, the person's iPhone picture: in 三角式 the shorts caved in at the top of the front thigh, on its inner side).
// The skin on the inner side of each thigh, 3 to 12 cm down from the hip joint, chosen at rest; each point's distance from
// the thigh's axis in a pose against its distance at rest. groinDent(): per side, the 5th lowest share of those points
// (past single stray points): near 1 the thigh keeps its round; well under 1 its inner side sank in toward the bone.
function body(model) { let b; const tall = (o) => { o.geometry.computeBoundingBox(); const x = o.geometry.boundingBox; return x.max.y - x.min.y; }; model.traverse((o) => { if (o.isSkinnedMesh && (!b || tall(o) > tall(b))) b = o; }); return b; }
const bone = (mesh, n) => mesh.skeleton.bones.find((b) => b.name.replace(/^.*:/, '') === n);
const axisOf = (mesh, side) => { const hip = bone(mesh, `${side}UpLeg`).getWorldPosition(new THREE.Vector3()), knee = bone(mesh, `${side}Leg`).getWorldPosition(new THREE.Vector3()); return { hip, axis: knee.sub(hip).normalize() }; };
const radius = (p, { hip, axis }) => { const d = p.clone().sub(hip); return d.addScaledVector(axis, -d.dot(axis)).length(); };
export function groinRest(model) {
  model.updateMatrixWorld(true);
  const mesh = body(model), p = new THREE.Vector3(), out = {};
  for (const side of ['Left', 'Right']) {
    const ax = axisOf(mesh, side), other = bone(mesh, `${side === 'Left' ? 'Right' : 'Left'}UpLeg`).getWorldPosition(new THREE.Vector3());
    const inward = other.sub(ax.hip); inward.addScaledVector(ax.axis, -inward.dot(ax.axis)).normalize();
    out[side] = [];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      const d = p.clone().sub(ax.hip), along = d.dot(ax.axis); if (along < .03 || along > .12) continue;
      const rad = d.addScaledVector(ax.axis, -along); if (rad.length() > .12 || rad.normalize().dot(inward) < .7) continue;
      out[side].push({ i, r: radius(p, ax) }); // metres
    }
  }
  return out;
}
/** share: of its thickness at rest; mm: how far the skin there is from the thigh's axis. */
export function groinDent(model, rest, how = 'share') {
  model.updateMatrixWorld(true);
  const mesh = body(model), p = new THREE.Vector3(), res = {};
  for (const side of ['Left', 'Right']) {
    const ax = axisOf(mesh, side), share = rest[side].map(({ i, r }) => radius(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld), ax) / (how === 'mm' ? .001 : r)).sort((a, b) => a - b);
    res[side] = share.length ? share[Math.min(4, share.length - 1)] : 1;
  }
  return res;
}
