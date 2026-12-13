import * as THREE from 'three';

// How wide the coach's hips and calves are, as shares of her height, measured on the body mesh at rest (goal
// 2026-12-14 「把她變成20歲」: 「教練有點老、身材也不好」). hips: the widest of the whole body from side to side between
// 44 % and 50 % of her height (hips and the top of the thighs). calf: one leg's width at 18 % of her height.
export function slimness(model) {
  model.updateMatrixWorld(true);
  const p = new THREE.Vector3(); let lo = Infinity, hi = -Infinity, body, most = 0;
  model.traverse(o => {
    if (!o.isSkinnedMesh) return; let a = Infinity, b = -Infinity;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); a = Math.min(a, p.y); b = Math.max(b, p.y); }
    lo = Math.min(lo, a); hi = Math.max(hi, b); if (b - a > most) { most = b - a; body = o; }
  });
  const h = hi - lo, pts = [];
  for (let i = 0; i < body.geometry.attributes.position.count; i++) { body.getVertexPosition(i, p); p.applyMatrix4(body.matrixWorld); pts.push(p.clone()); }
  const width = (f, keep) => { let a = Infinity, b = -Infinity; for (const q of pts) if (Math.abs(q.y - lo - f * h) < 0.007 * h && keep(q)) { a = Math.min(a, q.x); b = Math.max(b, q.x); } return (b - a) / h; };
  let hips = 0; for (let f = 0.44; f <= 0.5; f += 0.01) hips = Math.max(hips, width(f, q => Math.abs(q.x) < 0.2 * h));
  // back: how far the upper back (72-78 % of her height) stands behind the small of the back (60-63 %), near the
  // middle. The person, 2026-12-14, on a side view: 「背部太厚」.
  const rear = (f0, f1) => { let z = Infinity; for (const q of pts) if (q.y > lo + f0 * h && q.y < lo + f1 * h && Math.abs(q.x) < 0.03 * h) z = Math.min(z, q.z); return z; };
  // bust: how high its most forward point is, as a share of her height (one side, 2-9 % of her height out from the
  // middle, between 63 % and 80 % of her height). The person, 2026-12-14: 「胸型要挺不要下垂」.
  let apex = null; for (const q of pts) if (q.x > 0.02 * h && q.x < 0.09 * h && q.y > lo + 0.63 * h && q.y < lo + 0.8 * h && (!apex || q.z > apex.z)) apex = q;
  // crotch: the lowest point of the body on its middle line (within 0.7 % of her height either side), as a share
  // of her height. The person, 2026-12-14: 「她腰到胯下怎麼那麼長？」: a low crotch is a long trunk on short legs.
  let cr = Infinity; for (const q of pts) if (Math.abs(q.x) < 0.007 * h) cr = Math.min(cr, q.y);
  return { crotch: +((cr - lo) / h).toFixed(4), bust: +((apex.y - lo) / h).toFixed(4), hips: +hips.toFixed(4), calf: +width(0.18, q => q.x > 0 && q.x < 0.2 * h).toFixed(4), back: +((rear(0.6, 0.63) - rear(0.72, 0.78)) / h).toFixed(4) };
}
