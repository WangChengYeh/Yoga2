import { loadCharacter } from '../../../tests/helpers/character.js';
import { createMouthMotion } from '../../../src/coach/watch/mouth.js';
import { createSingingMouth } from '../../../src/coach/watch/sing-mouth.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [oldFile, file] = process.argv.slice(2);
// Check the complete production asset before using the texture-free test loader.
function unpack(path) {
  const bytes = readFileSync(path),
    end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, end));
  const read = (i) => {
    const v = doc.bufferViews[i];
    return bytes.subarray(end + 8 + v.byteOffset, end + 8 + v.byteOffset + v.byteLength);
  };
  return { doc, read };
}
const original = unpack(oldFile),
  candidate = unpack(file);
assert.equal(
  createHash('sha256').update(readFileSync(oldFile)).digest('hex'),
  '107c503b6170af9dec9e7cec6c791cb16a4858091eb9d385dc97c8abf7191ea2',
);
for (const key of ['materials', 'textures', 'images']) assert.deepEqual(candidate.doc[key], original.doc[key]);
for (const image of original.doc.images)
  assert.ok(candidate.read(image.bufferView).equals(original.read(image.bufferView)));
const skin = candidate.doc.skins[0];
assert.deepEqual(skin.joints.slice(0, 30), original.doc.skins[0].joints);
assert.deepEqual(
  skin.joints.slice(30).map((i) => candidate.doc.nodes[i].name),
  ['Skirt.L', 'Skirt.R'],
);
for (const id of skin.joints.slice(0, 30)) {
  const { children = [], ...joint } = candidate.doc.nodes[id],
    { children: prior = [], ...rest } = original.doc.nodes[id];
  assert.deepEqual(joint, rest);
  assert.deepEqual(
    children.filter((n) => !skin.joints.slice(30).includes(n)),
    prior,
  );
}
const mesh = candidate.doc.meshes[0];
assert.deepEqual(mesh.extras.targetNames, [
  'mouthOpen',
  'mouthClosed',
  'viseme_ee',
  'viseme_oh',
  'viseme_ou',
  'mouthSmile',
]);
assert.deepEqual(mesh.weights, [0, 1, 0, 0, 0, 0]);
for (const [i, prim] of mesh.primitives.entries()) {
  const name = candidate.doc.materials[prim.material].name;
  const originalPrim = original.doc.meshes[0].primitives[i];
  assert.equal(prim.targets.length, 6);
  assert.equal(prim.indices, originalPrim.indices);
  assert.deepEqual(prim.attributes, originalPrim.attributes);
  for (const [key, id] of Object.entries({ ...prim.attributes, indices: prim.indices })) {
    if (name === 'front' && ['POSITION', 'NORMAL'].includes(key)) continue;
    if (['front', 'back', 'white'].includes(name) && ['JOINTS_0', 'WEIGHTS_0'].includes(key)) continue;
    const v = candidate.doc.accessors[id].bufferView;
    assert.ok(candidate.read(v).equals(original.read(v)), name + ' ' + key);
  }
}

// Only the bell skirt and the lace trim may move to the two helper joints.
const panels = { front: [25967, 31884], back: [9076, 10992], white: [3120, 3863] };
for (const prim of mesh.primitives) {
  const panel = panels[candidate.doc.materials[prim.material].name];
  if (!panel) continue;
  const js = candidate.doc.accessors[prim.attributes.JOINTS_0].bufferView;
  const ws = candidate.doc.accessors[prim.attributes.WEIGHTS_0].bufferView;
  const joints = candidate.read(js),
    prior = original.read(js),
    weights = candidate.read(ws),
    prevWeights = original.read(ws);
  for (let i = 0; i < joints.length; i += 4) {
    if (i / 4 < panel[0] || i / 4 > panel[1]) {
      assert.equal(joints.readUInt32LE(i), prior.readUInt32LE(i));
      assert.ok(weights.subarray(i * 4, i * 4 + 16).equals(prevWeights.subarray(i * 4, i * 4 + 16)));
    } else {
      assert.ok(joints.subarray(i, i + 4).some((j) => j === 30 || j === 31));
      let sum = 0;
      for (let j = i; j < i + 4; j++) {
        const w = weights.readFloatLE(4 * j);
        assert.ok(w >= 0 && w <= 1);
        sum += w;
      }
      assert.ok(Math.abs(sum - 1) < 1e-6);
    }
  }
}

const root = await loadCharacter(file),
  old = await loadCharacter(oldFile);
function front(o) {
  let result;
  o.traverse((m) => {
    if (m.material?.name === 'front') result = m;
  });
  return result;
}
const face = front(root),
  ref = front(old),
  g = face.geometry,
  p = g.attributes.position.array,
  refP = ref.geometry.attributes.position.array;
const d = g.morphAttributes.position.map((a) => a.array);
const K = 1222 / 1.72,
  changed = new Set(),
  faces = [];
for (let i = 0; i < p.length; i++) if (d.some((v) => v[i]) || p[i] !== refP[i]) changed.add(Math.floor(i / 3));
for (let i = 0; i < g.index.count; i += 3) {
  const ids = g.index.array.slice(i, i + 3);
  if (ids.some((id) => changed.has(id))) faces.push([...ids].map((v) => v * 3));
}
assert.equal(changed.size, 1926);
for (const id of changed) {
  const y = 1236 - refP[id * 3 + 1] * K;
  assert.ok(Math.abs(refP[id * 3] * K) < 69 && y > 417 && y < 485 && refP[id * 3 + 2] * K >= 108);
}
const cross = (arr, [a, b, c]) => {
  const x = arr[b] - arr[a],
    y = arr[b + 1] - arr[a + 1],
    z = arr[b + 2] - arr[a + 2],
    X = arr[c] - arr[a],
    Y = arr[c + 1] - arr[a + 1],
    Z = arr[c + 2] - arr[a + 2];
  return [y * Z - z * Y, z * X - x * Z, x * Y - y * X];
};
// At ±45 degrees a front-facing triangle has a positive Z component after
// both rotations, i.e. Z > |X|. Restrict this extra check to the lip patch,
// since parts of the rounded chin naturally turn out of view in profile.
const lips = faces.map((f) =>
  f.every((i) => Math.abs(refP[i] * K) <= 29 && 1236 - refP[i + 1] * K >= 427 && 1236 - refP[i + 1] * K <= 468),
);
console.log('Lip triangles at +/-45 degrees', lips.filter(Boolean).length);
assert.ok(lips.some(Boolean));
const area = faces.map((f) => cross(refP, f)),
  buf = p.slice(),
  samples = new Map();
function measure(w, label) {
  const key = w.map((v) => v.toFixed(6)).join(',');
  if (samples.has(key)) return samples.get(key);
  for (const id of changed)
    for (let i = id * 3; i < id * 3 + 3; i++) {
      let n = p[i];
      for (let k = 0; k < w.length; k++) n += d[k][i] * w[k];
      buf[i] = n;
    }
  let bad = 0,
    fold = 0,
    min = 1;
  for (let i = 0; i < faces.length; i++) {
    const c = cross(buf, faces[i]),
      a = area[i];
    const dot = a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    if (!(dot > 0)) bad++;
    if (c[2] * a[2] <= 0 || (lips[i] && c[2] <= Math.abs(c[0]))) fold++;
    min = Math.min(min, dot / (a[0] ** 2 + a[1] ** 2 + a[2] ** 2));
  }
  // V4 centreline anchors above/below the painted opening and left/right corners.
  const h = K * (buf[11849 * 3 + 1] - buf[13697 * 3 + 1]),
    width = K * (buf[12640 * 3] - buf[12618 * 3]);
  const result = { bad, fold, min, h, width, label, w };
  samples.set(key, result);
  return result;
}
const motion = createMouthMotion(root),
  sing = createSingingMouth(root);
assert.ok(motion.supported && sing.hasVisemes && !sing.hasNarrow);
const now = (s) => measure([...face.morphTargetInfluences], s);
// Include the neutral mouth (both weights zero) and every speech onset
// combination at 0.05 intervals, even when the two controls overlap.
for (let i = 0; i <= 16; i++) for (let j = 0; j <= 20; j++) measure([i / 20, j / 20, 0, 0, 0, 0], 'onset');
const jaw = [];
for (const open of [0, 0.45, 0.6, 0.8, 1]) {
  motion.setAmount(open, open > 0, 0);
  motion.setAmount(open, open > 0, 0.25);
  const result = now('open ' + open);
  jaw.push(result.h);
  console.log(result);
}
assert.ok(jaw[0] < 2.1 && jaw[3] > 34 && jaw.every((v, i) => i === 0 || v > jaw[i - 1]));
const vowels = [];
for (const text of ['一', '喔', '嗚', '啊', '']) {
  sing.reset();
  for (let j = 0; j <= 60; j++) {
    sing.update({ t: j / 60, lineEnd: 1, text, speaking: !!text, smile: 0.48 });
    const item = now(text || 'smile');
    if (j === 30) {
      vowels.push(item);
      console.log(item);
    }
  }
}
const [ee, oh, ou, aa, smile] = vowels;
assert.ok(ee.width > aa.width && aa.width > oh.width && oh.width > ou.width);
assert.ok(smile.width > aa.width && smile.h < 2.1);
sing.reset();
for (let j = 0; j < 180; j++) {
  motion.setSpeech(j < 150, j / 60, '請跟我一起呼吸。', j / 60);
  now('speech');
}
for (const energy of [0.18, 0.5, 1])
  for (let j = 0; j < 360; j++) {
    sing.update({ t: j / 60, text: '一喔嗚啊，呼吸！', lineEnd: 5, speaking: j < 310, energy, smile: 0.48 });
    now('sing');
  }
assert.ok([...samples.values()].some((row) => row.label === 'speech' && row.w[0] > 0.5));
const all = [...samples.values()],
  worst = all.sort((a, b) => a.min - b.min)[0];
console.log(
  'tested',
  changed.size,
  faces.length,
  samples.size,
  'worst',
  worst,
  'bad poses',
  all.filter((a) => a.bad || a.fold).length,
);
assert.ok(all.every((a) => !a.bad && !a.fold && a.h > 0));
