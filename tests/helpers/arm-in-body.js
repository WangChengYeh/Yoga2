import * as THREE from 'three';
// How deep a hanging arm is in the body beside it (#2943 put the arms further back; 阿中 and 阿橘 had only been looked at as numbers). Straight out to the side from
// the middle of the body, through every point of the forearm and hand: where the last skin of the trunk and legs, or the clothes on them, is. A point nearer the
// middle than that is inside.
const name = (b) => b.name.replace(/^.*:/, '');
export function armInBody(model) {
  model.updateMatrixWorld(true); const arms = { Left: [], Right: [] }, walls = [];
  model.traverse((mesh) => { if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map(name), { skinIndex, skinWeight, position } = mesh.geometry.attributes, index = mesh.geometry.index, P = [], own = [];
    for (let i = 0; i < position.count; i++) { let k = 0; for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, k)) k = c; own.push(names[skinIndex.getComponent(i, k)]); P.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)); }
    own.forEach((n, i) => { const m = /^(Left|Right)(ForeArm|Hand)/.exec(n); if (m) arms[m[1]].push({ p: P[i], part: m[2] }); });
    const wall = (n) => /^(Hips|Spine|(Left|Right)(UpLeg|Leg))/.test(n); for (let f = 0; f < (index ? index.count : position.count); f += 3) { const t = [0, 1, 2].map((c) => (index ? index.getX(f + c) : f + c)); if (t.every((i) => wall(own[i]))) walls.push(t.map((i) => P[i])); } });
  const cells = new Map(), key = (y, z) => `${Math.floor(y * 25)},${Math.floor(z * 25)}`; for (const t of walls) { const lo = (k) => Math.floor(Math.min(...t.map((p) => p[k])) * 25), hi = (k) => Math.floor(Math.max(...t.map((p) => p[k])) * 25); for (let y = lo('y'); y <= hi('y'); y++) for (let z = lo('z'); z <= hi('z'); z++) { const k = `${y},${z}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); } }
  const out = {}; for (const [side, sign] of [['Left', 1], ['Right', -1]]) { out[side] = { ForeArm: -Infinity, Hand: -Infinity };
    for (const { p, part } of arms[side]) for (const [a, b, c] of cells.get(key(p.y, p.z)) || []) { const d = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z); if (Math.abs(d) < 1e-12) continue; const u = ((p.y - a.y) * (c.z - a.z) - (c.y - a.y) * (p.z - a.z)) / d, v = ((b.y - a.y) * (p.z - a.z) - (p.y - a.y) * (b.z - a.z)) / d; if (u < 0 || v < 0 || u + v > 1) continue;
      out[side][part] = Math.max(out[side][part], (sign * (a.x + u * (b.x - a.x) + v * (c.x - a.x)) - sign * p.x) * 1000); } }
  return out; // mm in the body; below 0 the gap that is left
}
