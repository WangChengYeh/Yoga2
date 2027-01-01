// #3016. Bind-space mesh edit. Keep the original UVs, tongue, smile line and facial skin weights.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [src, dst] = process.argv.slice(2);
const raw = readFileSync(src);
assert.equal(
  createHash('sha256').update(raw).digest('hex'),
  '107c503b6170af9dec9e7cec6c791cb16a4858091eb9d385dc97c8abf7191ea2',
);
const end = raw.readUInt32LE(12) + 20;
const gltf = JSON.parse(raw.subarray(20, end)),
  bin = Buffer.from(raw.subarray(end + 8));
const mesh = gltf.meshes[0],
  front = mesh.primitives.find((p) => gltf.materials[p.material].name === 'front');
const names = ['mouthOpen', 'mouthClosed', 'viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile'];
const position = gltf.accessors[front.attributes.POSITION],
  view = gltf.bufferViews[position.bufferView];
const xyz = new Float32Array(bin.buffer, bin.byteOffset + view.byteOffset, 3 * position.count);
const normView = gltf.bufferViews[gltf.accessors[front.attributes.NORMAL].bufferView];
const norm = new Float32Array(bin.buffer, bin.byteOffset + normView.byteOffset, 3 * position.count);
const K = 1222 / 1.72,
  rows = new Map();
for (let i = 0; i < position.count; i++) {
  const x = xyz[i * 3] * K,
    y = 1236 - xyz[i * 3 + 1] * K,
    z = xyz[i * 3 + 2] * K;
  if (Math.abs(x) > 87 || y < 408 || y > 489 || z < 108) continue;
  if (!rows.has(y)) rows.set(y, []);
  rows.get(y).push({ x, y, z, i, n: norm.slice(i * 3, i * 3 + 3) });
}
const rings = [...rows.values()].sort((a, b) => a[0].y - b[0].y);
for (const row of rings) row.sort((a, b) => a.x - b.x);
function linear(list, key, value, sample) {
  const j = list.findIndex((item) => key(item) >= value);
  if (j <= 0) return sample(j < 0 ? list.at(-1) : list[0]);
  const l = list[j - 1],
    r = list[j];
  return sample(l) + ((sample(r) - sample(l)) * (value - key(l))) / (key(r) - key(l));
}
const surface = (x, y, channel) =>
  linear(
    rings,
    (row) => row[0].y,
    y,
    (row) =>
      linear(
        row,
        (p) => p.x,
        x,
        (p) => (channel == null ? p.z : p.n[channel]),
      ),
  );
function fade(v) {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

// Compress the painted aperture on the existing facial surface. The band above
// and below stretches to fill the space. Never pull the nose or chin along.
function shape({ x, y, z }, scale, width, lift, pout) {
  const r = Math.abs(x),
    side = fade((69 - r) / 38) ** 0.72;
  const vertical = fade((y - 417) / 10) * fade((485 - y) / (16 + 14 * fade((r - 5) / 28)));
  const influence = side * vertical;
  const arch = 447 - lift * 1.55 * (1 - Math.exp(-((r / 30) ** 2)));
  const X = x + width * x * influence;
  const Y = y + (scale - 1) * (y - arch) * influence;
  const Z = influence ? surface(X, Y) + pout * influence : z;
  const n = [0, 1, 2].map((j) => surface(X, Y, j));
  const len = Math.hypot(...n);
  return [X, Y, Z, ...n.map((a) => a / len)];
}
const offsets = names.map(() => []),
  normalOffsets = names.map(() => []);
for (const p of rings.flat()) {
  if (p.y <= 417 || p.y >= 485 || Math.abs(p.x) >= 69) continue;
  const rest = shape(p, 0.31, 0, 4, 0);
  const forms = [
    shape(p, 1.12, 0, 4, 0),
    shape(p, 0.056, 0, 5.5, 0),
    shape(p, 0.075, 0.33, 8, 0),
    shape(p, 0.34, -0.43, 0, 3),
    shape(p, 0.115, -0.62, 0, 4),
    shape(p, 0.31, 0.16, 15, 0),
  ];
  for (let axis = 0; axis < 3; axis++) {
    const sign = axis === 1 ? -1 : 1;
    xyz[p.i * 3 + axis] = (axis === 1 ? 1236 - rest[axis] : rest[axis]) / K;
    norm[p.i * 3 + axis] = rest[axis + 3];
    forms.forEach((v, j) => normalOffsets[j].push([p.i, axis, v[axis + 3] - rest[axis + 3]]));
    forms.forEach((v, j) => offsets[j].push([p.i, axis, (sign * (v[axis] - rest[axis])) / K]));
  }
}
// A skin helper at each hip inherits the thigh's world matrix. A knee bend
// should round the knee, but never redistribute the skirt onto the shin.
const skin = gltf.skins[0],
  bones = skin.joints.map((i) => gltf.nodes[i].name);
const left = bones.indexOf('LeftUpLeg'),
  right = bones.indexOf('RightUpLeg');
assert.deepEqual([left, right], [22, 26]);
function attribute(index, Type) {
  const a = gltf.accessors[index],
    view = gltf.bufferViews[a.bufferView];
  return new Type(bin.buffer, bin.byteOffset + view.byteOffset, view.byteLength / Type.BYTES_PER_ELEMENT);
}
const inverse = gltf.accessors[skin.inverseBindMatrices];
const matrices = attribute(skin.inverseBindMatrices, Float32Array);
const panel = new Map();
for (const [id, name] of [
  [left, 'Skirt.L'],
  [right, 'Skirt.R'],
]) {
  const node = gltf.nodes.push({ name }) - 1;
  gltf.nodes[skin.joints[id]].children.push(node);
  panel.set(id, skin.joints.push(node) - 1);
}
for (const prim of mesh.primitives) {
  const name = gltf.materials[prim.material].name;
  if (!['white', 'front', 'back'].includes(name)) continue;
  const { JOINTS_0, WEIGHTS_0, POSITION } = prim.attributes;
  const joints = attribute(JOINTS_0, Uint8Array);
  const weights = attribute(WEIGHTS_0, Float32Array),
    pos = attribute(POSITION, Float32Array);
  let n = 0;
  for (let i = 0; i < joints.length; i++) {
    if (!panel.has(joints[i])) continue;
    const start = i - (i % 4),
      x = pos[(start / 4) * 3] * K;
    const hipSlot = joints.subarray(start, start + 4).indexOf(0);
    assert.ok(hipSlot >= 0);
    const transfer = weights[i] * (0.07 + 0.2 * fade((Math.abs(x) - 65) / 175));
    weights[start + hipSlot] += transfer;
    weights[i] -= transfer;
    joints[i] = panel.get(joints[i]);
    n++;
  }
  console.log(name, 'skirt weight slots:', n);
}
const bindings = new Float32Array([
  ...matrices,
  ...matrices.slice(left * 16, left * 16 + 16),
  ...matrices.slice(right * 16, right * 16 + 16),
]);

const chunks = [bin];
let length = bin.length;
function append(buffer) {
  const pad = (4 - (length % 4)) % 4;
  chunks.push(Buffer.alloc(pad), buffer);
  const index = gltf.bufferViews.push({ buffer: 0, byteOffset: length + pad, byteLength: buffer.length }) - 1;
  length += pad + buffer.length;
  return index;
}
inverse.bufferView = append(Buffer.from(bindings.buffer));
inverse.count += 2;
function target(count, values) {
  const min = [0, 0, 0],
    max = [0, 0, 0],
    acc = { componentType: 5126, count, type: 'VEC3', min, max };
  if (values) {
    const ids = [],
      data = [];
    values.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [i, axis, delta] of values) {
      if (!axis) ids.push(i);
      const d = Math.fround(delta);
      min[axis] = Math.min(min[axis], d);
      max[axis] = Math.max(max[axis], d);
      data.push(d);
    }
    acc.sparse = {
      count: ids.length,
      indices: { bufferView: append(Buffer.from(new Uint16Array(ids).buffer)), componentType: 5123 },
      values: { bufferView: append(Buffer.from(new Float32Array(data).buffer)) },
    };
  }
  return gltf.accessors.push(acc) - 1;
}
for (const p of mesh.primitives) {
  const count = gltf.accessors[p.attributes.POSITION].count;
  // glTF requires matching target counts. Omitted bufferView means all zeros.
  if (p === front)
    p.targets = offsets.map((values, i) => ({
      POSITION: target(count, values),
      NORMAL: target(count, normalOffsets[i]),
    }));
  else {
    const zero = target(count);
    p.targets = Array(names.length).fill({ POSITION: zero, NORMAL: zero });
  }
}
mesh.weights = [0, 1, 0, 0, 0, 0];
mesh.extras = { ...mesh.extras, targetNames: names };
const output = Buffer.concat(chunks);
gltf.buffers[0].byteLength = output.length;
const json = Buffer.from(JSON.stringify(gltf)),
  padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const header = Buffer.from(raw.subarray(0, 20)),
  bh = Buffer.from(raw.subarray(end, end + 8));
header.writeUInt32LE(28 + padded.length + output.length, 8);
header.writeUInt32LE(padded.length, 12);
bh.writeUInt32LE(output.length);
writeFileSync(dst, Buffer.concat([header, padded, bh, output]));
console.log('Facial vertices:', offsets[0].length / 3);
