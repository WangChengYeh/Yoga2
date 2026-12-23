import * as THREE from 'three';

// 樹式 as one sees it (issue 2060), on a coach's own skin and joints. (m, degrees)
//  - sole: the gap between the lifted foot and the standing thigh's skin in four parts from the heel to the toes, the nearest point of each; below 0: in the thigh.
//  - pelvis, trunk: how far from level and from upright, seen from the front (without a sign); arms: each from upright.
export function treePose(model, lifted) {
  model.updateMatrixWorld(true);
  const side = lifted === 'left' ? 'Left' : 'Right', other = lifted === 'left' ? 'Right' : 'Left', bones = {}, foot = [], thigh = [], v = new THREE.Vector3();
  model.traverse((o) => { if (o.isBone) bones[o.name.replace(/^.*:/, '')] ||= o; });
  const at = (n) => bones[n].getWorldPosition(new THREE.Vector3()), hip = at(`${other}UpLeg`), knee = at(`${other}Leg`);
  model.traverse((o) => { if (!o.isSkinnedMesh) return; const { skinIndex: si, skinWeight: sw } = o.geometry.attributes, names = o.skeleton.bones.map((b) => b.name.replace(/^.*:/, ''));
    for (let i = 0; i < si.count; i++) { let n = '', most = 0; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > most) { most = sw.getComponent(i, k); n = names[si.getComponent(i, k)]; }
      const to = n === `${side}Foot` || n.startsWith(`${side}Toe`) ? foot : n === `${other}UpLeg` || n === `${other}Leg` || n === `${other}LegHalf` ? thigh : null; if (to) to.push(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).clone()); } });
  // Round the thigh's own axis: the skin's distance from it in the same direction and at the same height.
  const axis = knee.clone().sub(hip), long = axis.length(); axis.normalize();
  const round = (p) => { const t = p.clone().sub(hip).dot(axis), d = p.clone().sub(hip).addScaledVector(axis, -t); return { t, r: d.length(), way: d.normalize() }; }, skin = thigh.map(round);
  const gap = (p) => { const a = round(p); if (a.t < 0 || a.t > long * 1.1) return null; let r = 0; for (const s of skin) if (Math.abs(s.t - a.t) < .015 && s.way.dot(a.way) > .97) r = Math.max(r, s.r); return r ? a.r - r : null; };
  const along = foot.map((p) => p.clone().sub(hip).dot(axis)), from = Math.min(...along), to = Math.max(...along), sole = [Infinity, Infinity, Infinity, Infinity];
  foot.forEach((p, i) => { const g = gap(p), k = Math.min(3, Math.floor((along[i] - from) / (to - from) * 4)); if (g !== null && g < sole[k]) sole[k] = g; });
  const deg = (x) => +(Math.abs(x) * 180 / Math.PI).toFixed(1), hips = at('LeftUpLeg').sub(at('RightUpLeg')), up = at('Neck').sub(at('Hips'));
  const arm = (s) => { const a = at(`${s}Hand`).sub(at(`${s}Arm`)); return deg(Math.atan2(Math.hypot(a.x), a.y)); };
  return { sole: sole.map((g) => +(g * 100).toFixed(1)), pelvis: deg(Math.atan2(hips.y, hips.x)), trunk: deg(Math.atan2(up.x, up.y)), arms: [arm('Left'), arm('Right')] };
}
