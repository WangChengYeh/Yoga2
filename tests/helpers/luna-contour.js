import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// In millimetres on the portrait camera's target plane. Its distance of 1.36 m
// is 1.302 m before the standing rig's 1.045 scale. Use head-local coordinates,
// with the portrait target at (-2.5, 1480.35, -20.2). Mirror the other view so
// the far eye is always on the left. Positive y is down.
function project(mesh, angle, closed) {
  const pos = mesh.geometry.attributes.position.array;
  const delta = mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary.mouthClosed].array;
  const x = new Float64Array(pos.length / 3), y = new Float64Array(x.length);
  const yaw = Math.abs(angle) * Math.PI / 180, s = Math.sin(yaw), c = Math.cos(yaw);
  const sign = angle < 0 || Object.is(angle, -0) ? -1 : 1;
  const mm = i => (pos[i] + closed * delta[i]) * 1000;
  for (let i = 0; i < x.length; i++) {
    const across = sign * (mm(3 * i) + 2.5), forward = mm(3 * i + 2) + 20.2;
    const scale = 1302 / (1302 - across * s - forward * c);
    x[i] = (across * c - forward * s) * scale;
    y[i] = (1480.35 - mm(3 * i + 1)) * scale;
  }
  return { x, y };
}

// The first intersection of a horizontal scan line with any projected triangle
// is the outline, even between widely spaced vertices.
function trace(edge, top, step, mesh, angle, closed) {
  const { x, y } = project(mesh, angle, closed);
  const indices = mesh.geometry.index.array;
  for (let i = 0; i < indices.length; i++) {
    let a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1];
    if (y[a] > y[b]) [a, b] = [b, a];
    if (y[b] <= top || y[a] > top + step * (edge.length - 1) || y[a] === y[b]) continue;
    const slope = (x[b] - x[a]) / (y[b] - y[a]);
    for (let j = Math.max(0, Math.ceil((y[a] - top) / step)); j < edge.length && top + j * step <= y[b]; j++) {
      edge[j] = Math.min(edge[j], x[a] + (top + j * step - y[a]) * slope);
    }
  }
}

/** Load once and return a function measuring Luna's far-side skin contour.
 *  Angles are in degrees. Top and bottom are in mm relative to the far cornea.
 *  Each edge entry is x in mm from frame centre, or Infinity outside the mesh. */
export async function loadLunaContour(path = new URL('../../public/models/luna-v2.glb', import.meta.url)) {
  // Keep material names to locate the corneas, but skip texture decoding in Node.
  // Let Three expand sparse smile data just as it does in the app.
  const loader = new GLTFLoader().register(parser => ({
    name: 'geometryOnly',
    beforeRoot() { parser.json.materials = parser.json.materials.map(({ name }) => ({ name })); },
  }));
  const bytes = readFileSync(path);
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const heads = [], skin = [], eyes = {};
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const name = mesh.material.name;
    if (name === 'CorneaR' || name === 'CorneaL') eyes[name] = mesh;
    if (name === 'Head') heads.push(mesh);
    if (name === 'Body' || name === 'LipPatch') skin.push(mesh);
  });
  // The face and lips share the Head material with hair cards. Only those
  // two skin surfaces intersect the folded and unfolded lip sheet's bounds.
  const lips = skin.find(mesh => mesh.material.name === 'LipPatch').geometry.boundingBox;
  skin.push(...heads.filter(mesh => mesh.geometry.boundingBox.intersectsBox(lips)));
  const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
  return ({ angle = 45, closed = 0.21, top = -23, bottom = 32, step = 0.5 } = {}) => {
    const eye = project(angle < 0 || Object.is(angle, -0) ? eyes.CorneaL : eyes.CorneaR, angle, closed);
    const eyeY = mean(eye.y);
    const edge = new Float64Array(Math.floor((bottom - top) / step) + 1).fill(Infinity);
    for (const mesh of skin) trace(edge, eyeY + top, step, mesh, angle, closed);
    return { edge, eyeX: mean(eye.x), eyeY };
  };
}

// The far edge is on the left, so decreasing x means moving outwards.
// Track the running extremum until both flanks cross the prominence floor.
// This handles plateaus and rejects mesh sampling noise without smoothing
// the actual measurements or assuming a fixed number of bends.
export function turningPoints(edge, prominence = 0.4) {
  const points = [];
  let high = 0, low = 0, direction = 0;
  for (let i = 0; i < edge.length; i++) {
    if (!Number.isFinite(edge[i])) throw new Error(`Missing silhouette at sample ${i}`);
    if (edge[i] > edge[high]) high = i;
    if (edge[i] < edge[low]) low = i;
    if (direction >= 0 && edge[high] - edge[i] >= prominence) {
      if (direction > 0) points.push({ kind: 'hollow', index: high });
      low = i;
      direction = -1;
    } else if (direction <= 0 && edge[i] - edge[low] >= prominence) {
      if (direction < 0) points.push({ kind: 'crest', index: low });
      high = i;
      direction = 1;
    }
  }
  return points;
}

export function profile(contour, angle, closed) {
  const top = -55, bottom = angle === 0 ? 110 : 126, step = .5;
  const { eyeX, eyeY, edge: scan } = contour({ angle, closed, top, bottom, step });
  // On oblique views the silhouette jumps to the neck below the chin.
  // Cut at that occlusion, never draw a straight stroke across the gap.
  const jump = scan.findIndex((x, i) => top + i * step > 100 && x - scan[i - 1] > 8);
  const edge = jump < 0 ? scan : scan.subarray(0, jump);
  const points = turningPoints(edge).map(({ kind, index }) =>
    ({ kind, x: edge[index], y: top + index * step }));
  return { edge, eyeX, eyeY, points, top, step };
}
