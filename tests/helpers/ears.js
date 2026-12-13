import * as THREE from 'three';

// How far the coach's ears stand out, seen from the front (the person, 2026-12-14: 「正面的耳朵不夠漂亮」): on the head
// mesh, in the band of height where the ears are (22 % to 40 % of the head mesh's height), the width over the ears
// (points behind the face) divided by the width of the face in front of them. 1 = the ears do not show past the face.
export function earSpread(model) {
  model.updateMatrixWorld(true);
  let head; model.traverse(o => { if (o.isSkinnedMesh && (!head || o.geometry.attributes.position.count > head.geometry.attributes.position.count)) head = o; });
  const pts = [], p = new THREE.Vector3(), box = new THREE.Box3();
  for (let i = 0; i < head.geometry.attributes.position.count; i++) { head.getVertexPosition(i, p); p.applyMatrix4(head.matrixWorld); pts.push(p.clone()); box.expandByPoint(p); }
  const H = box.max.y - box.min.y, D = box.max.z - box.min.z, z0 = box.min.z + 0.62 * D;
  const span = keep => { let a = Infinity, b = -Infinity; for (const q of pts) if (q.y > box.min.y + 0.22 * H && q.y < box.min.y + 0.4 * H && keep(q)) { a = Math.min(a, q.x); b = Math.max(b, q.x); } return b - a; };
  return +(span(q => q.z < z0) / span(q => q.z > z0 + 0.04 * D)).toFixed(3);
}
