import * as THREE from 'three';

// How even the coach's arms are from shoulder to wrist, measured on her mesh at rest (the person, 2026-12-14:
// 「手的形狀不順，特別是做動作的時候」: the arm stepped out at the elbow and bulged below it). Around the upper arm's
// bone and the forearm's bone, in 1.5 cm slices along the arm from 11 cm past the shoulder joint to 5 cm before the
// wrist: the outline's distance from the bone (the furthest point in each of 12 directions), averaged round the arm. The bump is how far any slice is from the
// middle of the slices 3 cm before and after it, in mm.
export function armBumps(model) {
  model.updateMatrixWorld(true);
  const bone = n => { let b; model.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const V = THREE.Vector3, at = n => bone(side + n).getWorldPosition(new V());
    const a = at('Arm'), e = at('ForeArm'), h = at('Hand'), L1 = a.distanceTo(e), L2 = e.distanceTo(h);
    const ax1 = e.clone().sub(a).normalize(), ax2 = h.clone().sub(e).normalize(), bis = ax1.clone().add(ax2).normalize();
    const mine = new Set(['Arm', 'ForeArm', 'Hand'].map(n => side + n)), slab = 0.015, s0 = 0.11, nb = 12, ns = Math.floor((L1 + L2 - 0.05 - s0) / slab);
    const R = Array.from({ length: ns }, () => new Array(nb).fill(NaN)), up = new V(0, 1, 0);
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = new V();
      for (let i = 0; i < g.attributes.position.count; i++) {
        let w = 0; for (let c = 0; c < 4; c++) if (mine.has(o.skeleton.bones[si.getComponent(i, c)].name)) w += sw.getComponent(i, c);
        if (w < 0.5) continue;
        o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld);
        const fore = p.clone().sub(e).dot(bis) > 0, r = p.clone().sub(fore ? e : a), ax = fore ? ax2 : ax1, along = r.dot(ax);
        const k = Math.floor(((fore ? L1 + along : along) - s0) / slab); if (k < 0 || k >= ns) continue;
        r.addScaledVector(ax, -along); const u = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), v = new V().crossVectors(ax, u);
        const q = Math.floor((Math.atan2(r.dot(v), r.dot(u)) + Math.PI) / (2 * Math.PI) * nb) % nb, d = r.length(); if (!(R[k][q] >= d)) R[k][q] = d;
      }
    });
    const m = R.map(row => { const ok = row.filter(x => !Number.isNaN(x)); return ok.length >= nb / 2 ? ok.reduce((x, y) => x + y, 0) / ok.length : NaN; }); let worst = { mm: 0 };
    for (let k = 2; k < ns - 2; k++) {
      if ([m[k - 2], m[k], m[k + 2]].some(Number.isNaN)) continue;
      const d = Math.abs(m[k] - (m[k - 2] + m[k + 2]) / 2) * 1000; if (d > worst.mm) worst = { mm: +d.toFixed(1), at: +((s0 + (k + 0.5) * slab) * 100).toFixed(1) };
    }
    // the forearm against the upper arm: the outline 4.5-9 cm past the elbow over the outline 4.5-9 cm before it
    const mean = (f0, f1) => { let t = 0, n = 0; for (let k = 0; k < ns; k++) { const x = s0 + (k + 0.5) * slab - L1; if (x > f0 && x < f1 && !Number.isNaN(m[k])) { t += m[k]; n++; } } return t / n; };
    out[side] = { ...worst, forearm: +(mean(0.045, 0.09) / mean(-0.09, -0.045)).toFixed(3) };
  }
  return out;
}

// How the elbow's skin is shared between the upper arm's bone and the forearm's (the person, 2026-12-14, on the
// forearm-turn pose: 「要有彎曲的看」: the bent elbow kept a corner). The forearm's share of the points 2 cm before
// the joint and 2 cm past it, measured across the plane that halves the elbow's angle: an even hand-over reads
// about 0.2 and 0.8; it was 0.15 and 0.95 (late, then all at once).
// The same for any hinge: jointBlend(model, 'UpLeg', 'Leg', 'Foot') is the knee.
export function elbowBlend(model) { return jointBlend(model, 'Arm', 'ForeArm', 'Hand'); }
export function jointBlend(model, upper, lower, next) {
  model.updateMatrixWorld(true);
  const bone = n => { let b; model.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const V = THREE.Vector3, at = n => bone(side + n).getWorldPosition(new V());
    const a = at(upper), e = at(lower), h = at(next), bis = e.clone().sub(a).normalize().add(h.clone().sub(e).normalize()).normalize();
    const sum = { before: 0, after: 0 }, cnt = { before: 0, after: 0 };
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = new V();
      for (let i = 0; i < g.attributes.position.count; i++) {
        let up = 0, fore = 0;
        for (let c = 0; c < 4; c++) { const n = o.skeleton.bones[si.getComponent(i, c)].name, w = sw.getComponent(i, c); if (n === side + upper) up += w; else if (n === side + lower || n === side + next) fore += w; }
        if (up + fore < 0.5) continue;
        o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); if (p.distanceTo(e) > 0.16) continue; const x = p.sub(e).dot(bis);
        const k = Math.abs(x + 0.02) < 0.006 ? 'before' : Math.abs(x - 0.02) < 0.006 ? 'after' : null; if (!k) continue;
        sum[k] += fore / (up + fore); cnt[k]++;
      }
    });
    out[side] = { before: +(sum.before / cnt.before).toFixed(2), after: +(sum.after / cnt.after).toFixed(2) };
  }
  return out;
}

// How round the upper arm is in section (the person, 2026-12-14, on a side view: 「手臂不是圓形」: it was 6 cm thick
// and 9 to 10 cm deep, a slab from the side). 16 to 24 cm down the upper arm's bone from the shoulder joint: the
// arm's extent front to back over its extent up and down (at rest, arms out). 1 is round.
export function armSection(model) {
  model.updateMatrixWorld(true);
  const bone = n => { let b; model.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const V = THREE.Vector3, a = bone(side + 'Arm').getWorldPosition(new V()), e = bone(side + 'ForeArm').getWorldPosition(new V());
    const ax = e.clone().sub(a).normalize(), up = new V(0, 1, 0), u = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), v = new V().crossVectors(ax, u);
    const mine = new Set(['Arm', 'ForeArm'].map(n => side + n)), lim = [Infinity, -Infinity, Infinity, -Infinity];
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = new V();
      for (let i = 0; i < g.attributes.position.count; i++) {
        let w = 0; for (let c = 0; c < 4; c++) if (mine.has(o.skeleton.bones[si.getComponent(i, c)].name)) w += sw.getComponent(i, c);
        if (w < 0.5) continue;
        o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld).sub(a); const s = p.dot(ax); if (s < 0.16 || s > 0.24) continue;
        const x = p.dot(u), y = p.dot(v); lim[0] = Math.min(lim[0], x); lim[1] = Math.max(lim[1], x); lim[2] = Math.min(lim[2], y); lim[3] = Math.max(lim[3], y);
      }
    });
    out[side] = { ratio: +((lim[3] - lim[2]) / (lim[1] - lim[0])).toFixed(2), thick_cm: +((lim[1] - lim[0]) * 100).toFixed(1), deep_cm: +((lim[3] - lim[2]) * 100).toFixed(1) };
  }
  return out;
}

// How round the upper arm's outline is, direction by direction (the person, 2026-12-14: 「手臂就是太方的，有角」: with
// thickness and depth made equal the section was still a lozenge with corners). About the middle of the section
// 15.5 to 20.5 cm down the upper arm's bone: the outline's furthest distance in each of 12 directions; the largest
// over the smallest. A circle is 1; the lozenge was 1.4 to 1.6.
export function armCorners(model) {
  model.updateMatrixWorld(true);
  const bone = n => { let b; model.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const out = {};
  for (const side of ['Left', 'Right']) {
    const V = THREE.Vector3, a = bone(side + 'Arm').getWorldPosition(new V()), e = bone(side + 'ForeArm').getWorldPosition(new V());
    const ax = e.clone().sub(a).normalize(), up = new V(0, 1, 0), u = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), v = new V().crossVectors(ax, u);
    const mine = new Set(['Arm', 'ForeArm'].map(n => side + n)), pts = [];
    model.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = new V();
      for (let i = 0; i < g.attributes.position.count; i++) {
        let w = 0; for (let c = 0; c < 4; c++) if (mine.has(o.skeleton.bones[si.getComponent(i, c)].name)) w += sw.getComponent(i, c);
        if (w < 0.5) continue;
        o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld).sub(a); const s = p.dot(ax); if (s > 0.155 && s < 0.205) pts.push([p.dot(u), p.dot(v)]);
      }
    });
    const mid = c => (Math.min(...pts.map(q => q[c])) + Math.max(...pts.map(q => q[c]))) / 2, cu = mid(0), cv = mid(1), R = new Array(12).fill(0);
    for (const q of pts) { const k = Math.floor((Math.atan2(q[1] - cv, q[0] - cu) + Math.PI) / (2 * Math.PI) * 12) % 12; R[k] = Math.max(R[k], Math.hypot(q[0] - cu, q[1] - cv)); }
    const got = R.filter(x => x > 0); out[side] = +(Math.max(...got) / Math.min(...got)).toFixed(2);
  }
  return out;
}
