import * as THREE from 'three';
// 褲口 (ChengYeh, 2026-12-29, on a picture of 三角式: the hem of the shorts was jagged). The hem is painted on the skin, a level line round the thigh: a line
// drawn round her thigh at that height at rest goes where the skin goes, and has to stay a smooth loop in every pose. No picture is decoded for it.
const HEM = .42; // how far down from the hip joint to the knee
export function hemLines(mesh, joint) {
  const { position } = mesh.geometry.attributes, index = mesh.geometry.index.array, at = [], v = new THREE.Vector3(); for (let i = 0; i < position.count; i++) at.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000));
  const middle = (joint('LeftUpLeg').x + joint('RightUpLeg').x) / 2, lines = {};
  for (const [side, S] of [['right', 'Right'], ['left', 'Left']]) {
    const hip = joint(S + 'UpLeg'), knee = joint(S + 'Leg'), y = hip.y + (knee.y - hip.y) * HEM, axis = v.copy(hip).lerp(knee, HEM).clone(), points = new Map();
    for (let k = 0; k < index.length; k += 3) for (let c = 0; c < 3; c++) { const a = Math.min(index[k + c], index[k + (c + 1) % 3]), b = Math.max(index[k + c], index[k + (c + 1) % 3]), p = at[a], q = at[b]; if ((p.y < y) === (q.y < y) || (p.x - middle) * (hip.x - middle) < 0) continue; const s = (y - p.y) / (q.y - p.y), z = p.clone().lerp(q, s); if (Math.hypot(z.x - axis.x, z.z - axis.z) > 150) continue; points.set(`${Math.round(z.x * 20)},${Math.round(z.z * 20)}`, { a, b, s, turn: Math.atan2(z.z - axis.z, z.x - axis.x) }); }
    lines[side] = [...points.values()].sort((p, q) => p.turn - q.turn);
  }
  return lines;
}
/** The furthest any point of the hem stands from the smooth loop through it, mm, across the thigh and along it. */
export function hemJag(mesh, line, sigma = 15) {
  const P = line.map(({ a, b, s }) => mesh.getVertexPosition(a, new THREE.Vector3()).lerp(mesh.getVertexPosition(b, new THREE.Vector3()), s).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000)), n = P.length; if (n < 12) return 0;
  const long = [0]; for (let i = 1; i <= n; i++) long.push(long[i - 1] + P[i % n].distanceTo(P[i - 1])); const all = long[n], own = P.map((_, i) => (P[i].distanceTo(P[(i + 1) % n]) + P[i].distanceTo(P[(i + n - 1) % n])) / 2); let most = 0;
  for (let i = 0; i < n; i++) { const mean = new THREE.Vector3(); let w = 0; for (let k = 0; k < n; k++) { let d = Math.abs(long[k] - long[i]); d = Math.min(d, all - d); if (d > sigma * 3) continue; const g = Math.exp(-d * d / 2 / sigma / sigma) * own[k]; mean.addScaledVector(P[k], g); w += g; } most = Math.max(most, mean.divideScalar(w).distanceTo(P[i])); }
  return most;
}
