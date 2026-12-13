import * as THREE from 'three';

// How deep the coach's belly is, measured on the body mesh (the tallest) at rest: front to back through the middle (|x| under
// 10 cm), at the waist and belly (58-63 % of her height), as a share of her height. The person, 2026-12-14, on a
// side view: 「有點胖，胸部ok, 腹部那邊要瘦一點」.
export function bellyDepth(model) {
  model.updateMatrixWorld(true);
  const pts = []; const p = new THREE.Vector3();
  const tall = o => { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); };
  let body; model.traverse(o => { if (o.isSkinnedMesh && (!body || tall(o) > tall(body))) body = o; });
  [body].forEach(o => {
    for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); pts.push(p.clone()); }
  });
  // her height: feet (the body mesh) to the top of the head (every mesh)
  let lo = Infinity, hi = -Infinity; model.traverse(o => { if (!o.isSkinnedMesh) return; for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); } });
  const h = hi - lo; let worst = 0;
  for (let f = 0.58; f <= 0.63; f += 0.01) {
    const y = lo + f * h; let zf = -Infinity, zb = Infinity;
    for (const q of pts) if (Math.abs(q.y - y) < 0.005 * h && Math.abs(q.x) < 0.06 * h) { zf = Math.max(zf, q.z); zb = Math.min(zb, q.z); }
    worst = Math.max(worst, (zf - zb) / h);
  }
  return +worst.toFixed(4);
}
