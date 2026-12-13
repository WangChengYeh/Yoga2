import * as THREE from 'three';

// The wrist's outline, measured on the coach's own mesh (at rest; every pose is made from it).
// Around each forearm's line, by angle: the outline's radius in 4 mm slices along the arm, from 10 cm before the
// wrist joint to 4 cm into the hand. A notch is where a slice sits further in than the straight line between the
// slices 2 cm before and after it. Issue 483 (「手腕不正常」, the circled hollow on the thumb side, then
// 「不是很順」) and issue 491 (「這隻手也歪歪的」, the other wrist).
export function wristNotches(model) {
  model.updateMatrixWorld(true);
  const bone = n => { let b; model.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const h = bone(side + 'Hand').getWorldPosition(new THREE.Vector3()), f = bone(side + 'ForeArm').getWorldPosition(new THREE.Vector3());
    const t = bone(side + 'HandThumb1').getWorldPosition(new THREE.Vector3());
    const ax = h.clone().sub(f).normalize(), u = t.clone().sub(h); u.addScaledVector(ax, -u.dot(ax)).normalize(); const v = new THREE.Vector3().crossVectors(ax, u);
    const s0 = -0.10, slab = 0.004, ns = 36, nb = 24, R = Array.from({ length: ns }, () => new Array(nb).fill(NaN));
    const mine = new Set([side + 'Hand', side + 'ForeArm', side + 'HandThumb1', side + 'HandThumb2']);
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = new THREE.Vector3();
      for (let i = 0; i < g.attributes.position.count; i++) {
        let w = 0; for (let c = 0; c < 4; c++) if (mine.has(o.skeleton.bones[si.getComponent(i, c)].name)) w += sw.getComponent(i, c);
        if (w < 0.5) continue;
        o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld).sub(h);
        const s = p.dot(ax), k = Math.floor((s - s0) / slab); if (k < 0 || k >= ns) continue;
        const a = p.dot(u), b = p.dot(v), r = Math.hypot(a, b), q = Math.floor((Math.atan2(b, a) + Math.PI) / (2 * Math.PI) * nb) % nb;
        if (!(R[k][q] >= r)) R[k][q] = r;
      }
    });
    let worst = { mm: 0 };
    for (let q = 0; q < nb; q++) for (let k = 5; k < ns - 5; k++) {
      const a = R[k - 5][q], b = R[k + 5][q], c = R[k][q];
      if ([a, b, c].some(Number.isNaN)) continue;
      const dip = ((a + b) / 2 - c) * 1000;
      if (dip > worst.mm) worst = { mm: +dip.toFixed(1), at: +((s0 + (k + 0.5) * slab) * 100).toFixed(1), angle: Math.round((q + 0.5) * 360 / nb - 180) };
    }
    out[side] = worst;
  }
  return out;
}
