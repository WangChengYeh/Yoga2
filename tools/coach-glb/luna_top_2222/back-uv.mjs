// Locate each Body texel on the original mesh, in millimetres. Track all
// occupied islands so padding the straps cannot paint another surface.
import { loadCharacter } from '../../../tests/helpers/character.js';

const model = await loadCharacter(process.argv[2]);
let body;
model.traverse(mesh => {
  if (mesh.isSkinnedMesh && mesh.geometry.attributes.position.count === 18561) body = mesh;
});
if (!body) throw new Error('Expected the #2218 Luna Mei body');
const { index, attributes: { position, uv } } = body.geometry;
const side = 3960;
const used = new Uint8Array(side * side), samples = [];
const vertices = Array.from({ length: position.count }, (_, i) => [
  uv.getX(i) * side - .5, uv.getY(i) * side - .5,
  1000 * position.getX(i), 1000 * position.getY(i), 1000 * position.getZ(i)
]);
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
    if (y < 1060 || y > 1420) continue;
    const x = interp(2), z = interp(4);
    if (Math.abs(x) < 198 && z < 30) samples.push(pixel, x, y, z);
  }
}
// All 3960² atlas addresses fit exactly in float32.
process.stdout.write(used);
process.stdout.write(Buffer.from(new Float32Array(samples).buffer));
