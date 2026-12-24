// Horizontal scans of the two armhole openings in tree pose in mm.
// Samples are orthographic, twice per mm, from just inside the straps.
import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { Vector3 } from 'three';
import { loadCharacter } from '../../../tests/helpers/character.js';
import { prepareStandingCoach } from '../../../src/coach/lesson/rig.js';
import { paintTexel } from '../../../src/show-kit/twin.js';

function bodyTexture(path) {
  const file = readFileSync(path), n = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, n + 20));
  const { byteOffset, byteLength } = json.bufferViews[json.images[0].bufferView];
  const img = jpeg.decode(file.subarray(n + 28 + byteOffset, n + 28 + byteOffset + byteLength), { maxMemoryUsageInMB: 1024 });
  const channel = v => v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const linear = Array.from({ length: 256 }, (_, i) => channel(i / 255));
  return (u, v) => {
    const x = u * img.width - .5, y = v * img.height - .5;
    const i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j;
    const value = (a, b, k) => linear[img.data[4 * (b * img.width + a) + k]];
    const row = (b, k) => value(i, b, k) * (1 - s) + value(i + 1, b, k) * s;
    return [0, 1, 2].map(k => (row(j, k) * (1 - t) + row(j + 1, k) * t) ** (1 / 2.2));
  };
}

async function inspect(path) {
  const model = await loadCharacter(path);
  prepareStandingCoach(model)(17, 'y1-tree');
  model.updateMatrixWorld(true);
  let body;
  model.traverse(mesh => {
    if (mesh.isSkinnedMesh && mesh.geometry.attributes.position.count === 18561) body = mesh;
  });
  const sample = bodyTexture(path);
  const { index, attributes: { position, uv } } = body.geometry;
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const p = body.getVertexPosition(i, new Vector3()).applyMatrix4(body.matrixWorld).multiplyScalar(1000);
    return [p.x, p.y, p.z, uv.getX(i), uv.getY(i)];
  });
  for (const dir of [-1, 1]) {
    const rows = [];
    for (let y = 1298; y <= 1378; y += .5) {
      const edge = new Array(195);
      const x0 = -115 + dir * 90;
      for (let k = 0; k < index.count; k += 3) {
        const a = vertices[index.getX(k)], b = vertices[index.getX(k + 1)], c = vertices[index.getX(k + 2)];
        if (y < Math.min(a[1], b[1], c[1]) || y > Math.max(a[1], b[1], c[1])) continue;
        const u = b[0] - a[0], v = b[1] - a[1], r = c[0] - a[0], s = c[1] - a[1], det = u * s - v * r;
        if (Math.abs(det) < 1e-8) continue;
        for (let q = 0; q < edge.length; q++) {
          const x = x0 + dir * q * .5;
          const B = ((x - a[0]) * s - (y - a[1]) * r) / det;
          const C = ((y - a[1]) * u - (x - a[0]) * v) / det;
          if (B < 0 || C < 0 || B + C > 1) continue;
          const interp = l => a[l] + B * (b[l] - a[l]) + C * (c[l] - a[l]);
          const z = interp(2);
          if (edge[q] && edge[q].z >= z) continue;
          const rgb = sample(interp(3), interp(4));
          edge[q] = { z, luna: rgb[2] > rgb[0] - .03, twin: paintTexel(...rgb, [1, 0, 0]).top > .5 };
        }
      }
      rows.push(edge);
    }
    for (const style of ['luna', 'twin']) {
      const hits = rows.map(row => row.findIndex(pt => pt && !pt[style]));
      const extra = rows.filter((row, j) => hits[j] < 1 || row.slice(hits[j]).some(pt => pt && pt[style]));
      const step = Math.max(...hits.slice(1).map((x, j) => Math.abs(x - hits[j]) * .5));
      console.log(path, dir, style, 'multiple or missing edges', extra.length, 'of', rows.length, 'max jump', step, 'mm');
    }
  }
}

for (const arg of process.argv.slice(2)) await inspect(arg);
