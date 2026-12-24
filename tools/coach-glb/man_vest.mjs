// 阿中's vest ends just under the waist of his shorts (issue 2105). As made it hung 5 cm over them and went with
// the legs when they bent: a V down to the crotch in a squat, grey over his seat in a fold.
//   node tools/coach-glb/man_vest.mjs [public/coaches/man.glb]     run again it changes nothing
// The lowest part of the vest is drawn up, not cut, so its hem keeps its band: each point goes to where the vest itself was at its new height,
// with the normal and the bones' shares of that place.
import { readFileSync, writeFileSync } from 'node:fs';

const path = process.argv[2] || 'public/coaches/man.glb';
// m, at rest. Where the clothes are SEEN to end, not where their meshes do: the pictures are cut out (alphaMode MASK), 2 to 3 cm inside the meshes' edges.
const WAIST = 1.030, HEM = .983, MADE = .955, ABOVE = .07, UNDER = .015; // the shorts' waist, the vest's hem as made, its mesh's end; what is drawn up; how far the hem hangs over the waist
const file = readFileSync(path), jsonSize = file.readUInt32LE(12), gltf = JSON.parse(file.subarray(20, 20 + jsonSize)), start = 20 + jsonSize + 8;
const KIND = { 5121: ['readUInt8', 'writeUInt8', 1, 255], 5123: ['readUInt16LE', 'writeUInt16LE', 2, 65535], 5125: ['readUInt32LE', 'writeUInt32LE', 4, 1], 5126: ['readFloatLE', 'writeFloatLE', 4, 1] };
const each = (i) => { const a = gltf.accessors[i], view = gltf.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [get, set, size, full] = KIND[a.componentType], step = view.byteStride || n * size, at = start + (view.byteOffset || 0) + (a.byteOffset || 0), scale = a.normalized ? full : 1;
  return { a, count: a.count, read: (k) => Array.from({ length: n }, (_, c) => file[get](at + k * step + c * size) / scale), write: (k, v) => v.forEach((x, c) => file[set](scale === 1 ? x : Math.round(x * scale), at + k * step + c * size)) }; };
const part = (name) => { const p = gltf.meshes.flatMap((m) => m.primitives).find((q) => gltf.materials[q.material]?.name === name); if (!p) throw new Error(`no ${name} in ${path}`); return p; };

const vest = part('Clothes-tank'), at = each(vest.attributes.POSITION), normal = each(vest.attributes.NORMAL), joints = each(vest.attributes.JOINTS_0), weights = each(vest.attributes.WEIGHTS_0), index = each(vest.indices);
const points = Array.from({ length: at.count }, (_, n) => at.read(n)), low = Math.min(...points.map((p) => p[1])), from = WAIST + ABOVE;
const k = (from - (WAIST - UNDER)) / (from - HEM);
if (Math.abs(low - MADE) > .001) { console.log(`the vest ends at ${low.toFixed(3)} m, not at ${MADE}: changed before, left as it is`); process.exit(0); }
const was = points.map((p, n) => ({ p, n: normal.read(n), j: joints.read(n), w: weights.read(n) })), mid = points.reduce((s, p) => s + p[2], 0) / points.length;
const faces = Array.from({ length: index.count / 3 }, (_, t) => [0, 1, 2].map((c) => index.read(t * 3 + c)[0]));

/** The vest's own surface at height y, out from its middle in the direction (dx, dz): the outermost triangle there, and the shares of its corners. */
function surface(y, dx, dz) {
  let best = null;
  for (const f of faces) { const [a, b, c] = f.map((n) => points[n]); if (Math.min(a[1], b[1], c[1]) > y || Math.max(a[1], b[1], c[1]) < y) continue;
    const e1 = b.map((x, i) => x - a[i]), e2 = c.map((x, i) => x - a[i]), d = [dx, 0, dz], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-12) continue; const s = [-a[0], y - a[1], mid - a[2]], u = dot(s, h) / det, q = cross(s, e1), v = dot(d, q) / det, far = dot(e2, q) / det;
    if (u < -1e-3 || v < -1e-3 || u + v > 1.001 || far <= 0 || (best && best.far >= far)) continue; best = { far, f, share: [1 - u - v, u, v] }; }
  return best;
}
let moved = 0;
for (let n = 0; n < points.length; n++) { const [x, y, z] = points[n]; if (y >= from) continue;
  const to = from - (from - y) * k, l = Math.hypot(x, z - mid), hit = surface(to, x / l, (z - mid) / l); if (!hit) throw new Error(`no surface for point ${n}`);
  const mix = (key, i) => hit.share.reduce((s, w, c) => s + w * was[hit.f[c]][key][i], 0), nn = [0, 1, 2].map((i) => mix('n', i)), size = Math.hypot(...nn), bones = new Map();
  hit.f.forEach((v, c) => was[v].j.forEach((j, i) => bones.set(j, (bones.get(j) || 0) + was[v].w[i] * hit.share[c])));
  const four = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4), all = four.reduce((s, b) => s + b[1], 0); while (four.length < 4) four.push([0, 0]);
  at.write(n, [x / l * hit.far, to, mid + (z - mid) / l * hit.far]); normal.write(n, nn.map((c) => c / size)); joints.write(n, four.map((b) => b[0])); weights.write(n, four.map((b) => b[1] / all)); moved++; }
if (at.a.min) { const now = Array.from({ length: at.count }, (_, n) => at.read(n)); for (const c of [0, 1, 2]) { at.a.min[c] = Math.min(...now.map((p) => p[c])); at.a.max[c] = Math.max(...now.map((p) => p[c])); }
  const text = Buffer.from(JSON.stringify(gltf)); if (text.length > jsonSize) throw new Error('the file\'s text grew'); Buffer.concat([text, Buffer.alloc(jsonSize - text.length, 32)]).copy(file, 20); }
writeFileSync(path, file); console.log(`${moved} points; the hem is seen at ${(from - (from - HEM) * k).toFixed(3)} m, it was at ${HEM}`);
