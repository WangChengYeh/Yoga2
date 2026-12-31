// Issue 1534 「Luna 嘴不是很好看」: her closed lips met along a jagged line and her mouth's inside showed at the corners; the
// mesh around her mouth is too coarse to move into a clean line. tools/coach-glb/lip_patch.py draws her closed mouth as a
// picture with one smooth line and carries it on a thin sheet (LipPatch) that only mouthClosed brings out. The GLB in the
// app is checked: the sheet is folded inside her head at rest (so while she speaks nothing changes), comes out in front of
// her lips at mouthClosed 1, and is shaded like her face.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const glb = () => {
  const b = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url)), n = b.readUInt32LE(12);
  return { j: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) };
};
const floats = ({ j, bin }, i) => {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = { VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  assert.equal(a.componentType, 5126); assert.ok(!a.sparse, 'dense'); assert.ok(!v.byteStride || v.byteStride === k * 4);
  const at = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); return new Float32Array(bin.buffer.slice(at, at + a.count * k * 4));
};

test("issue 1534: Luna's closed lips are a sheet (LipPatch) brought out by mouthClosed only, folded inside her head at rest", () => {
  const g = glb(), { j } = g, mesh = j.meshes[0], names = mesh.extras.targetNames;
  const mi = j.materials.findIndex(m => m.name === 'LipPatch'), head = j.materials.find(m => m.name === 'Head');
  assert.ok(mi >= 0, 'the sheet is there'); const m = j.materials[mi], q = mesh.primitives.find(p => p.material === mi);
  assert.equal(mesh.primitives.filter(p => p.material === mi).length, 1, 'one sheet (built again, written over)');
  const base = ['mouthOpen', 'mouthClosed'];
  const singing = ['viseme_ee', 'viseme_oh', 'viseme_ou', 'mouthSmile', 'mouthNarrow'];
  assert.deepEqual(names, names.length === 2 ? base : [...base, ...singing]);
  assert.deepEqual(mesh.weights, [0, 1, ...names.slice(2).map(() => 0)]);
  for (const part of mesh.primitives) assert.equal(part.targets.length, names.length);
  // shaded as her face is: Head's material with its own picture
  assert.equal(m.doubleSided, head.doubleSided); assert.equal(m.alphaMode, head.alphaMode);
  assert.deepEqual(m.pbrMetallicRoughness.baseColorFactor, head.pbrMetallicRoughness.baseColorFactor);
  assert.deepEqual(m.pbrMetallicRoughness.baseColorTexture, head.pbrMetallicRoughness.baseColorTexture, 'her face\'s texture: no texture more (the 32 million pixel budget)');
  // at rest: every point at one place (nothing to see while she speaks); mouthOpen does not move it
  const P = floats(g, q.attributes.POSITION), open = floats(g, q.targets[0].POSITION), closed = floats(g, q.targets[1].POSITION);
  for (let i = 3; i < P.length; i += 3) assert.ok(P[i] === P[0] && P[i + 1] === P[1] && P[i + 2] === P[2], 'folded into one point at rest');
  assert.ok(open.every(x => x === 0), 'mouthOpen leaves it folded');
  // at mouthClosed 1: in front of her lips, over her mouth, no further than its sides
  const head0 = mesh.primitives.find(p => j.materials[p.material].name === 'Head'), H = floats(g, head0.attributes.POSITION);
  let front = -Infinity; for (let i = 0; i < H.length; i += 3) if (Math.abs(H[i] - P[0]) < .01 && Math.abs(H[i + 1] - P[1]) < .02) front = Math.max(front, H[i + 2]);
  let zmax = -Infinity, xmin = Infinity, xmax = -Infinity;
  for (let i = 0; i < P.length; i += 3) { zmax = Math.max(zmax, P[i + 2] + closed[i + 2]); xmin = Math.min(xmin, P[i] + closed[i]); xmax = Math.max(xmax, P[i] + closed[i]); }
  assert.ok(P[2] < front - .02, `at rest it is inside her head (${(front - P[2]).toFixed(3)} m behind her lips' front)`);
  assert.ok(zmax > front - .005 && zmax < front + .01, 'closed, it is at her lips');
  assert.ok(xmax - xmin < .09, `as wide as her mouth and a little more (${(xmax - xmin).toFixed(3)} m)`);
  // its picture is a place of her face's texture that her face itself does not use
  const uv = floats(g, q.attributes.TEXCOORD_0), huv = floats(g, head0.attributes.TEXCOORD_0); let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (let i = 0; i < uv.length; i += 2) { u0 = Math.min(u0, uv[i]); u1 = Math.max(u1, uv[i]); v0 = Math.min(v0, uv[i + 1]); v1 = Math.max(v1, uv[i + 1]); }
  for (let i = 0; i < huv.length; i += 2) assert.ok(!(huv[i] > u0 && huv[i] < u1 && huv[i + 1] > v0 && huv[i + 1] < v1), 'no point of her face is drawn from the lips\' place');
  // the Head bone carries it, as it carries her lips
  const W = floats(g, q.attributes.WEIGHTS_0); assert.ok(W.every((w, i) => (i % 4 === 0 ? w === 1 : w === 0)));
});

test('issue 1534: the lip sheet is the last step of her build, recorded', () => {
  const src = JSON.parse(readFileSync(new URL('../public/models/luna-source.json', import.meta.url), 'utf8'));
  assert.match(src.build, /&& python tools\/coach-glb\/lip_patch\.py luna\.glb luna\.glb$/);
  assert.ok(src.modifications.some(m => /issue 1534/.test(m) && /lip_patch\.py/.test(m)));
  const b = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url)); assert.equal(b.length, src.output_bytes);
});
