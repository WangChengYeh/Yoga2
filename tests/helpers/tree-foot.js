import * as THREE from 'three';

// 樹式 (issue 1820, the person: the raised foot went into the standing leg at the knee). Measured on her skin: the raised
// foot's vertices (those its foot and toe bones move most) against the standing thigh and shin.
//  - inside: how deep (m) the deepest foot vertex goes under the standing leg's skin. Each foot vertex is set on the
//    standing leg's axis (hip→knee→ankle); its distance from the axis is compared with the leg's own skin in the same
//    direction, at the same place along it.
//  - lowest: the foot's lowest vertex, less the standing knee's height (m): above 0 is above the knee.
export function treeFoot(model, lifted) {
  model.updateMatrixWorld(true);
  const side = lifted === 'left' ? 'Left' : 'Right', other = lifted === 'left' ? 'Right' : 'Left';
  let body; const tall = (o) => { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; return b.max.y - b.min.y; };
  model.traverse((o) => { if (o.isSkinnedMesh && (!body || tall(o) > tall(body))) body = o; });
  const bones = body.skeleton.bones, name = (i) => bones[i].name.replace(/^.*:/, '');
  const at = (n) => bones.find((b) => b.name.replace(/^.*:/, '').endsWith(n)).getWorldPosition(new THREE.Vector3());
  const hip = at(`${other}UpLeg`), knee = at(`${other}Leg`), ankle = at(`${other}Foot`);
  const si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight, p = new THREE.Vector3();
  const foot = [], leg = [];
  for (let i = 0; i < si.count; i++) {
    let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > bw) { bw = sw.getComponent(i, k); best = si.getComponent(i, k); }
    const n = name(best);
    const isFoot = n === `${side}Foot` || n.startsWith(`${side}Toe`), isLeg = n === `${other}UpLeg` || n === `${other}Leg`;
    if (!isFoot && !isLeg) continue;
    body.getVertexPosition(i, p); p.applyMatrix4(body.matrixWorld);
    (isFoot ? foot : leg).push(p.clone());
  }
  // a point on the standing leg's axis: the nearest on hip→knee or knee→ankle; s runs 0 (hip) → 1 (knee) → 2 (ankle)
  const onAxis = (q) => {
    let best = null;
    for (const [a, b, s0] of [[hip, knee, 0], [knee, ankle, 1]]) {
      const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(q.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1), c = a.clone().addScaledVector(ab, t);
      const d = q.distanceTo(c); if (!best || d < best.d) best = { d, s: s0 + t, c, dir: q.clone().sub(c).normalize() };
    }
    return best;
  };
  const legAxis = leg.map((q) => ({ q, ...onAxis(q) }));
  let inside = -Infinity;
  for (const f of foot) {
    const a = onAxis(f); if (a.s <= 0 || a.s >= 2) continue;
    let skin = 0; for (const l of legAxis) if (Math.abs(l.s - a.s) < .04 && l.dir.dot(a.dir) > .9) skin = Math.max(skin, l.d);
    if (skin) inside = Math.max(inside, skin - a.d);
  }
  const lowest = Math.min(...foot.map((f) => f.y)) - knee.y;
  return { inside: +inside.toFixed(4), lowest: +lowest.toFixed(4) };
}
