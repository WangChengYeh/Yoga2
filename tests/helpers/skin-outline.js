import * as THREE from 'three';

// The outline of the hips as one sees it (issue 2060): in the shorts' crease a slit let the light through beside the thigh, and a corner stood
// out in front of the lifted leg. Neither is a hole or a tear, so no measure of points finds them: the body is drawn as a shadow, in 2.5 mm squares.
//   hipOutline(model, yaw) → { slits, corners } (cm²), as seen from `yaw` (0 the front, 90 her left side... the camera of the pictures):
//   slits: light in gaps narrower than SLIT; corners: body in points thinner than CORNER.
const PX = .0025, HALF = 80, SLIT = .02, CORNER = .012, name = (b) => b.name.replace(/^.*:/, '');
const disc = (r) => { const n = Math.round(r / 2 / PX), out = []; for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if (x * x + y * y <= n * n) out.push([x, y]); return out; };
const W = HALF * 2 + 1, grow = (a, d) => { const b = new Uint8Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (a[y * W + x]) for (const [i, j] of d) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < W) b[Y * W + X] = 1; } return b; };
const not = (a) => a.map((v) => 1 - v), shrink = (a, d) => not(grow(not(a), d));
export function hipOutline(model, yaw) {
  model.updateMatrixWorld(true); let hips = null; const a = yaw * Math.PI / 180, right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), v = new THREE.Vector3(), seen = new Uint8Array(W * W), joints = [];
  model.traverse((o) => { if (!o.isBone) return; if (name(o) === 'Hips') hips ||= o; if (/^(Left|Right)UpLeg$/.test(name(o))) joints.push(o.getWorldPosition(new THREE.Vector3())); });
  const mid = joints[0].clone().add(joints[1]).multiplyScalar(.5);
  model.traverse((o) => { if (!o.isSkinnedMesh || !o.skeleton.bones.includes(hips)) return; const { count } = o.geometry.attributes.position, p = new Float32Array(count * 2), at = o.geometry.index;
    for (let i = 0; i < count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).sub(mid); p[i * 2] = v.dot(right) / PX + HALF; p[i * 2 + 1] = v.y / PX + HALF; }
    for (let i = 0; i < at.count; i += 3) { const [A, B, C] = [0, 1, 2].map((k) => at.getX(i + k) * 2), ax = p[A], ay = p[A + 1], bx = p[B], by = p[B + 1], cx = p[C], cy = p[C + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(W - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.max(ax, bx, cx)); x++) {
        const s = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, t = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area; if (s >= 0 && t >= 0 && s + t <= 1) seen[y * W + x] = 1; } } });
  const big = disc(SLIT), small = disc(CORNER), full = shrink(grow(seen, big), big), open = grow(shrink(seen, small), small); let slits = 0, corners = 0;
  const edge = 9; for (let y = edge; y < W - edge; y++) for (let x = edge; x < W - edge; x++) { const i = y * W + x; if (full[i] && !seen[i]) slits++; if (seen[i] && !open[i]) corners++; }
  return { slits: slits * PX * PX * 1e4, corners: corners * PX * PX * 1e4 };
}

/** How much of the shorts lies crumpled: hipCrumple(model), at rest, → () => cm of edges where two triangles that lay flat side by side now lie
 *  back on each other (over 100°). The skin of the hips and the thighs' tops alone, each coach's own. */
export function hipCrumple(model) {
  const parts = [];
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const names = mesh.skeleton.bones.map(name), { skinIndex: at, skinWeight: w, position } = mesh.geometry.attributes, index = mesh.geometry.index, first = new Map(), same = [], tris = [], edges = new Map();
    const holds = (i) => { let sum = 0; for (let c = 0; c < 4; c++) if (/^(Hips|(Left|Right)UpLeg(Half)?)$/.test(names[at.getComponent(i, c)])) sum += w.getComponent(i, c); return sum > .9; };
    for (let i = 0; i < position.count; i++) { const k = [position.getX(i), position.getY(i), position.getZ(i)].map((x) => x.toFixed(4)).join(); if (!first.has(k)) first.set(k, i); same[i] = first.get(k); } // the texture's seams are no edges
    for (let i = 0; i < index.count; i += 3) { const t = [0, 1, 2].map((k) => same[index.getX(i + k)]); if (new Set(t).size < 3 || !t.every(holds)) continue; const n = tris.push(t) - 1; for (let e = 0; e < 3; e++) { const q = [t[e], t[(e + 1) % 3]].sort((a, b) => a - b), k = q.join(); if (edges.has(k)) edges.get(k).push(n); else edges.set(k, [...q, n]); } }
    if (tris.length) parts.push({ mesh, tris, pairs: [...edges.values()].filter((e) => e.length === 4), used: [...new Set(tris.flat())] });
  });
  const measure = () => { model.updateMatrixWorld(true); return parts.map(({ mesh, tris, pairs, used }) => {
    const p = []; for (const i of used) p[i] = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
    const up = tris.map(([a, b, c]) => p[b].clone().sub(p[a]).cross(p[c].clone().sub(p[a])).normalize()); return pairs.map(([a, b, x, y]) => ({ turn: up[x].angleTo(up[y]), long: p[a].distanceTo(p[b]) }));
  }); };
  const rest = measure(); return () => measure().reduce((sum, part, i) => part.reduce((s, e, j) => s + (rest[i][j].turn < 1 && e.turn > 1.75 ? e.long * 100 : 0), sum), 0);
}
