// Find the body texels at both armholes in tree pose. Keep every UV island
// in the coverage mask so padding never overwrites an unrelated surface.
import { Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';

const model = await loadCharacter(process.argv[2]);
const pose = prepareStandingCoach(model);
pose(17, 'y1-tree');
model.updateMatrixWorld(true);
let body;
model.traverse(mesh => {
  if (mesh.isSkinnedMesh && mesh.geometry.attributes.position.count === 18561) body = mesh;
});
if (!body) throw new Error('Expected Luna Mei body geometry');
const { index, attributes: { position, uv } } = body.geometry;
const side = 3960;
const used = new Uint8Array(side * side), samples = [];
const vertices = Array.from({ length: position.count }, (_, i) => {
  const p = body.getVertexPosition(i, new Vector3()).applyMatrix4(body.matrixWorld).multiplyScalar(1000);
  return [uv.getX(i) * side - .5, uv.getY(i) * side - .5, p.x + 115, p.y + 12, p.z - 5,
    1000 * position.getX(i), 1000 * position.getY(i)];
});
for (let k = 0; k < index.count; k += 3) {
  const a = vertices[index.getX(k)], b = vertices[index.getX(k + 1)], c = vertices[index.getX(k + 2)];
  const u = b[0] - a[0], v = b[1] - a[1], r = c[0] - a[0], s = c[1] - a[1], det = u * s - v * r;
  if (Math.abs(det) < 1e-9) continue;
  const left = Math.ceil(Math.min(a[0], b[0], c[0])), right = Math.floor(Math.max(a[0], b[0], c[0]));
  const top = Math.ceil(Math.min(a[1], b[1], c[1])), bottom = Math.floor(Math.max(a[1], b[1], c[1]));
  for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
    const B = ((i - a[0]) * s - (j - a[1]) * r) / det;
    const C = ((j - a[1]) * u - (i - a[0]) * v) / det;
    if (B < -1e-8 || C < -1e-8 || B + C > 1 + 1e-8) continue;
    const pixel = j * side + i;
    if (used[pixel]) continue;
    used[pixel] = 1;
    const interp = l => a[l] + B * (b[l] - a[l]) + C * (c[l] - a[l]);
    const y = interp(3);
    if (y < 1210 || y > 1420) continue;
    const x = interp(2), z = interp(4);
    if (Math.abs(x) > 82 && Math.abs(x) < 208 && z > -52) samples.push(pixel, x, y, z, interp(5), interp(6));
  }
}
// All pixel indices are below 2^24 and exactly representable in a float.
process.stdout.write(used);
process.stdout.write(Buffer.from(new Float32Array(samples).buffer));
