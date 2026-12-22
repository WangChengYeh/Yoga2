// issue 1604: coach/model/glb-avatar.js (the player's own coach) had no test: what it refuses, and what it frees.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadUploadedAvatar, disposeAvatar } from '../src/coach/model/glb-avatar.js';

// A one-triangle GLB, no skeleton: what a person might pick by mistake.
function triangleGLB() {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const json = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], scene: 0, nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: pos.byteLength }],
    bufferViews: [{ buffer: 0, byteLength: pos.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }] };
  const text = new TextEncoder().encode(JSON.stringify(json)), jn = Math.ceil(text.length / 4) * 4, bn = pos.byteLength;
  const out = new ArrayBuffer(12 + 8 + jn + 8 + bn), v = new DataView(out), u = new Uint8Array(out);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.byteLength, true);
  v.setUint32(12, jn, true); v.setUint32(16, 0x4e4f534a, true); u.fill(0x20, 20, 20 + jn); u.set(text, 20);
  v.setUint32(20 + jn, bn, true); v.setUint32(24 + jn, 0x004e4942, true); u.set(new Uint8Array(pos.buffer), 28 + jn);
  return out;
}

test('issue 1604: the player\'s GLB: a wrong profile, or no humanoid skeleton, is refused with words the person can act on', async () => {
  await assert.rejects(loadUploadedAvatar({ schema: 2, glb: triangleGLB() }), /30 MB/);
  await assert.rejects(loadUploadedAvatar({ schema: 3, glb: triangleGLB() }), /骨架不相容：缺少/);
});

test('issue 1604: the player\'s GLB may not point at a file outside it (a link to anywhere)', async () => {
  const glb = triangleGLB(), v = new DataView(glb), jn = v.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jn)));
  json.buffers[0].uri = 'https://example.com/track.bin';
  const text = new TextEncoder().encode(JSON.stringify(json)), n = Math.ceil(text.length / 4) * 4;
  const out = new ArrayBuffer(20 + n), w = new DataView(out), u = new Uint8Array(out);
  w.setUint32(0, 0x46546c67, true); w.setUint32(4, 2, true); w.setUint32(8, out.byteLength, true);
  w.setUint32(12, n, true); w.setUint32(16, 0x4e4f534a, true); u.fill(0x20, 20); u.set(text, 20);
  const fetched = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { fetched.push(String(url)); throw new Error('no network in this test'); };
  try { await assert.rejects(loadUploadedAvatar({ schema: 3, glb: out }), /內嵌|外部/); }
  finally { globalThis.fetch = realFetch; }
  assert.deepEqual(fetched, [], 'nothing asked of the network');
});

test('issue 1604: disposeAvatar frees every geometry, material, texture and skeleton once and takes the model out', () => {
  const freed = [];
  const mark = (o, name) => { o.dispose = () => freed.push(name); return o; };
  const tex = mark(new THREE.Texture(), 'texture'); tex.image = { close: () => freed.push('image') };
  const mat = mark(new THREE.MeshStandardMaterial({ map: tex }), 'material');
  const geo = mark(new THREE.BufferGeometry(), 'geometry');
  const bone = new THREE.Bone(), skeleton = mark(new THREE.Skeleton([bone]), 'skeleton');
  const skinned = new THREE.SkinnedMesh(geo, mat); skinned.add(bone); skinned.bind(skeleton);
  const twin = new THREE.Mesh(geo, [mat, mat]);
  const root = new THREE.Group(); root.add(skinned, twin);
  const scene = new THREE.Scene(); scene.add(root);
  disposeAvatar(root);
  assert.equal(root.parent, null);
  assert.deepEqual(freed.sort(), ['geometry', 'image', 'material', 'skeleton', 'texture']);
  assert.doesNotThrow(() => disposeAvatar(null));
});
