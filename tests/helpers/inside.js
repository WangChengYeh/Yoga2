// Is her hand in her own body? The skin as it is drawn now: which points of some bones lie inside the skin of others (issue 2070).
import * as THREE from 'three';

const bonesOf = m => { const { skinIndex, skinWeight } = m.geometry.attributes; return Array.from({ length: skinIndex.count }, (_, i) => { let b = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, b)) b = k; return m.skeleton.bones[skinIndex.getComponent(i, b)].name; }); };
/** How many of the points of `part` (a pattern for bone names; every `step`th) are inside what is left of the skin without `without`: a line from
 *  the point across her goes out through that skin an odd number of times. */
export function inside(model, part, without, step = 6) {
  const v = new THREE.Vector3(), points = [], faces = [];
  model.traverse(m => {
    if (!m.isSkinnedMesh || !m.geometry.index) return; const names = bonesOf(m), at = names.map((_, i) => m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray()), index = m.geometry.index;
    names.forEach((n, i) => { if (part.test(n)) points.push(at[i]); });
    for (let f = 0; f < index.count; f += 3) { const of = [index.getX(f), index.getX(f + 1), index.getX(f + 2)]; if (!of.some(i => without.test(names[i]))) faces.push(of.map(i => at[i])); }
  });
  // The faces by where they are up and ahead, so that a point is tried against those beside it only.
  const CELL = .04, cells = new Map(), cell = n => Math.floor(n / CELL);
  for (const face of faces) { const ys = face.map(p => cell(p[1])), zs = face.map(p => cell(p[2])); for (let y = Math.min(...ys); y <= Math.max(...ys); y++) for (let z = Math.min(...zs); z <= Math.max(...zs); z++) { const key = `${y}:${z}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(face); } }
  const tested = points.filter((_, i) => i % step === 0);
  return { of: tested.length, inside: tested.filter(([x, y, z]) => { let through = 0;
    for (const [a, b, c] of cells.get(`${cell(y)}:${cell(z)}`) || []) {
      const area = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]); if (Math.abs(area) < 1e-12) continue;
      const s = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / area, t = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / area;
      if (s >= 0 && t >= 0 && s + t <= 1 && a[0] + s * (b[0] - a[0]) + t * (c[0] - a[0]) > x) through++;
    }
    return through % 2; }).length };
}
/** How far the skin of the bones named is from a thing's middle, at the nearest (m). */
export const nearest = (model, bones, at, squash = 1) => {
  const v = new THREE.Vector3(); let near = Infinity;
  model.traverse(m => { if (!m.isSkinnedMesh) return; const { skinIndex, skinWeight } = m.geometry.attributes, mine = m.skeleton.bones.map(b => bones.test(b.name));
    for (let i = 0; i < skinIndex.count; i += 2) { let b = 0; for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, b)) b = k; if (!mine[skinIndex.getComponent(i, b)]) continue; m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(at); v.y /= squash; near = Math.min(near, v.length()); } });
  return near;
};
export const COACH_FILES = ['public/models/luna-v2.glb', 'public/coaches/man.glb', 'public/coaches/orange.glb'];
