import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadCoachModel, prepareCoachMeshes, ORBIT } from '../src/practice-scene.js';

const model = () => { const root = new THREE.Group(); const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); mesh.frustumCulled = true; root.add(mesh); return { root, mesh }; };

test('coach meshes cast and receive shadows and are never culled', () => {
  const { root, mesh } = model();
  assert.equal(prepareCoachMeshes(root), root);
  assert.deepEqual([mesh.castShadow, mesh.receiveShadow, mesh.frustumCulled], [true, true, false]);
});

test('loadCoachModel fetches with the abort signal, reports the download, decodes relative to the GLB folder', async () => {
  const { root, mesh } = model(), calls = [], signal = new AbortController().signal; let downloaded = 0, folder;
  const result = await loadCoachModel('./models/luna-v1.glb', { signal, base: 'https://app.test/yoga/index.html',
    fetch: async (url, options) => { calls.push([url, options.signal]); return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; },
    onDownloaded: () => downloaded++, parse: async (data, base) => { folder = base; return root; } });
  assert.equal(result, root); assert.deepEqual(calls, [['./models/luna-v1.glb', signal]]); assert.equal(downloaded, 1);
  assert.equal(folder, 'https://app.test/yoga/models/'); assert.equal(mesh.castShadow, true);
});

test('a failed download says the HTTP status and decodes nothing', async () => {
  let parsed = 0;
  await assert.rejects(loadCoachModel('./models/luna-v1.glb', { base: 'https://app.test/', fetch: async () => ({ ok: false, status: 404 }), parse: async () => { parsed++; } }), /Model HTTP 404/);
  assert.equal(parsed, 0);
});

test('orbit limits keep the view above the floor and below straight-down', () => {
  assert.ok(ORBIT.minPolar > 0 && ORBIT.maxPolar < Math.PI / 2 + .3 && ORBIT.minPolar < ORBIT.maxPolar);
});
