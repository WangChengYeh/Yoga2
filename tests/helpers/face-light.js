import * as THREE from 'three';

// How evenly the lower face takes the light (found 2026-12-14 under a side light: dark creases round the mouth and
// jaw in every coach since v0.17.28; the normals of the moved cheeks had been worked out from the triangles alone,
// which lit every small dent of the mesh). On the head mesh, the front of the lower face (20-55 % of the head's
// height, the front fifth of its depth): the mean angle, in degrees, between a point's normal and the normals of
// the points it shares a triangle with. The release's face reads 2.1; the creased ones 4.3.
export function faceNormalRoughness(model) {
  model.updateMatrixWorld(true);
  let head; model.traverse(o => { if (o.isSkinnedMesh && (!head || o.geometry.attributes.position.count > head.geometry.attributes.position.count)) head = o; });
  const g = head.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index.array, box = new THREE.Box3().setFromBufferAttribute(P);
  const H = box.max.y - box.min.y, D = box.max.z - box.min.z;
  const inFace = i => P.getY(i) > box.min.y + 0.2 * H && P.getY(i) < box.min.y + 0.55 * H && P.getZ(i) > box.max.z - 0.22 * D;
  const n = i => new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i)).normalize(); let sum = 0, cnt = 0;
  for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) {
    if (!inFace(a) || !inFace(b)) continue;
    sum += Math.acos(Math.min(1, Math.max(-1, n(a).dot(n(b))))) * 180 / Math.PI; cnt++;
  }
  return +(sum / cnt).toFixed(2);
}
