// How far back the camera may go in a place: to the first thing that would hide her. The person makes the picture smaller or
// turns it, and the camera went through the bedroom's wall, into the stands and out of the hall: a wall, or all black, and no
// coach. A ray through a beach of a million triangles takes a third of a second, so the place is drawn once, when she comes
// in, on a coarse map: how much surface there is in each half metre. A wall fills its squares; a rope, a lamp post or grass does not.
import * as THREE from 'three';
import { solids } from './clear-view.js?v=0.18.21';

const CELL = .5, WIDE = 40, LOW = .35, HIGH = 8.35, SIDE = Math.ceil(2 * WIDE / CELL), LAYERS = Math.ceil((HIGH - LOW) / CELL), WALL = .2; // m², of the .25 a wall has in a square
const LINES = [-.5, 0, .5].flatMap(x => [-.3, .1, .5].map(y => [x, y])), STOPS = 4, STEP = .25, BEFORE = .5;
const HER = [[0, 1.5], [-.3, 1.1], [.3, 1.1], [0, .6]], THIN = .02; // points of her: across, up (m)

// A crowd: each of the many is in the square its middle is in, with all its surface.
function many(mesh, m, add) {
  const { position: pos } = mesh.geometry.attributes, index = mesh.geometry.index, t = new THREE.Triangle(), one = new THREE.Matrix4(), middle = new THREE.Vector3(), v = new THREE.Vector3(); let area = 0;
  for (let i = 0; i + 2 < (index ? index.count : pos.count); i += 3) { t.setFromAttributeAndIndices(pos, ...[0, 1, 2].map(k => (index ? index.getX(i + k) : i + k))); area += t.getArea(); }
  mesh.geometry.computeBoundingBox(); mesh.geometry.boundingBox.getCenter(middle);
  for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, one); one.premultiply(m); v.copy(middle).applyMatrix4(one); add(v.x, v.y, v.z, area * Math.abs(one.determinant()) ** (2 / 3)); }
}

function surfaces(place) {
  const map = new Float32Array(SIDE * SIDE * LAYERS), m = new THREE.Matrix4(), v = new THREE.Vector3();
  const add = (x, y, z, area) => { const i = Math.floor((x + WIDE) / CELL), j = Math.floor((y - LOW) / CELL), k = Math.floor((z + WIDE) / CELL); if (i >= 0 && k >= 0 && j >= 0 && i < SIDE && k < SIDE && j < LAYERS) map[(j * SIDE + k) * SIDE + i] += area; };
  const meshes = solids(place).filter(o => !o.isSkinnedMesh), inverse = place.matrixWorld.clone().invert(); // somebody walking by is no wall
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position, index = mesh.geometry.index; if (!pos) continue;
    m.multiplyMatrices(inverse, mesh.matrixWorld);
    if (mesh.isInstancedMesh) { many(mesh, m, add); continue; }
    const at = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); at[3 * i] = v.x; at[3 * i + 1] = v.y; at[3 * i + 2] = v.z; }
    const count = index ? index.count : pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      const a = 3 * (index ? index.getX(t) : t), b = 3 * (index ? index.getX(t + 1) : t + 1), c = 3 * (index ? index.getX(t + 2) : t + 2);
      const ay = at[a + 1], by = at[b + 1], cy = at[c + 1]; if ((ay < LOW && by < LOW && cy < LOW) || (ay > HIGH && by > HIGH && cy > HIGH)) continue;
      const ux = at[b] - at[a], uy = by - ay, uz = at[b + 2] - at[a + 2], wx = at[c] - at[a], wy = cy - ay, wz = at[c + 2] - at[a + 2];
      const area = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2, long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz), Math.hypot(wx - ux, wy - uy, wz - uz));
      if (!(area > 0) || long > 8 * WIDE) continue; // the sky, the sea
      const n = Math.max(1, Math.ceil(long / (CELL * .6))), each = area / (n * n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) for (let up = 0; up < (j < n - i - 1 ? 2 : 1); up++) { const p = (i + (up ? 2 : 1) / 3) / n, q = (j + (up ? 2 : 1) / 3) / n; add(at[a] + ux * p + wx * q, ay + uy * p + wy * q, at[a + 2] + uz * p + wz * q, each); }
    }
  }
  return map;
}

/**
 * The map of a place (its group; it may be moved afterwards). The answer, once a frame: how many metres from `at` (what the
 * camera looks at) it may stand in the direction of `toward`. from: what is nearer does not count (a show's own shot).
 */
export function createWayBack(place) {
  const map = surfaces(place), dir = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), o = new THREE.Vector3(); let last = null;
  const full = (x, y, z) => { const i = Math.floor((x + WIDE) / CELL), j = Math.floor((y - LOW) / CELL), k = Math.floor((z + WIDE) / CELL); return i >= 0 && k >= 0 && j >= 0 && i < SIDE && k < SIDE && j < LAYERS ? map[(j * SIDE + k) * SIDE + i] : 0; };
  const wayBack = (at, toward, { from = .6, most = WIDE } = {}) => {
    dir.subVectors(toward, at).normalize(); side.set(dir.z, 0, -dir.x).normalize(); up.crossVectors(dir, side);
    const stops = LINES.map(([x, y]) => {
      o.copy(at).addScaledVector(side, x).addScaledVector(up, y).sub(place.position); let before = 0;
      for (let d = from; d <= most + BEFORE; d += STEP) { const here = full(o.x + dir.x * d, o.y + dir.y * d, o.z + dir.z * d); if (Math.max(here, before) >= WALL) return d; before = here; }
      return Infinity;
    }).sort((a, b) => a - b), way = Math.min(most, Math.max(from, stops[STOPS - 1] - BEFORE));
    // Square by square as it turns: a small step is glided over, a corner is not.
    return last = last == null || Math.abs(way - last) > 1 || Math.abs(way - last) < .02 ? way : last + (way - last) * .15;
  };
  /** Nothing at all, not a net post either, between a camera there and her (her feet at x, z). */
  wayBack.clear = ({ x, z }, camera) => HER.every(([w, h]) => {
    dir.set(x - camera.x, 0, z - camera.z).normalize(); o.set(x - dir.z * w, h, z + dir.x * w); dir.subVectors(camera, o); const far = dir.length(); dir.divideScalar(far); o.sub(place.position);
    for (let d = .7; d < far; d += STEP) if (full(o.x + dir.x * d, o.y + dir.y * d, o.z + dir.z * d) > THIN) return false;
    return true;
  });
  return wayBack;
}
