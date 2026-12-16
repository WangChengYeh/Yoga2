import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNet } from '../src/devices/net/index.js';
import { loadCoachModel, prepareCoachMeshes, ORBIT } from '../src/devices/display/scene.js';

const model = () => { const root = new THREE.Group(); const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); mesh.frustumCulled = true; root.add(mesh); return { root, mesh }; };

test('coach meshes cast and receive shadows and are never culled', () => {
  const { root, mesh } = model();
  assert.equal(prepareCoachMeshes(root), root);
  assert.deepEqual([mesh.castShadow, mesh.receiveShadow, mesh.frustumCulled], [true, true, false]);
});

test('loadCoachModel fetches with the abort signal, reports the download, decodes relative to the GLB folder', async () => {
  const { root, mesh } = model(), calls = [], signal = new AbortController().signal; let downloaded = 0, folder;
  const result = await loadCoachModel('./models/luna-v2.glb', { signal, base: 'https://app.test/yoga/index.html',
    download: async (url, options) => { calls.push([url, options.signal === signal]); return new ArrayBuffer(4); },
    onDownloaded: () => downloaded++, parse: async (data, base) => { folder = base; return root; } });
  assert.equal(result, root); assert.deepEqual(calls, [['./models/luna-v2.glb', true]]); assert.equal(downloaded, 1);
  assert.equal(folder, 'https://app.test/yoga/models/'); assert.equal(mesh.castShadow, true);
});

test('a failed download says the HTTP status and decodes nothing', async () => {
  let parsed = 0;
  await assert.rejects(loadCoachModel('./models/luna-v2.glb', { base: 'https://app.test/', download: createNet({ caches: null, fetch: async () => ({ ok: false, status: 404 }) }).get, parse: async () => { parsed++; } }), /Model HTTP 404/);
  assert.equal(parsed, 0);
});

test('orbit limits keep the view above the floor and below straight-down', () => {
  assert.ok(ORBIT.minPolar > 0 && ORBIT.maxPolar < Math.PI / 2 + .3 && ORBIT.minPolar < ORBIT.maxPolar);
});

// issue 457 (「Yoga vs 原始圖」): the room's framing aims at her middle. At 35° it stood about 3 m away
// and saw her face 13° from below (chin up, eyes up), unlike her straight-on picture. The lens is long
// enough that, framing her standing, the camera sees her face under 5° from below.
test('the yoga room lens sees her face nearly straight on (issue 457)', async () => {
  const { createAutoFraming } = await import('../src/devices/stage-camera/framing.js');
  const { PLAY_FOV } = await import('../src/devices/stage-camera/director.js');
  const standing = []; for (const x of [-.25, .25]) for (const y of [0, 1.75]) for (const z of [-.15, .15]) standing.push(new THREE.Vector3(x, y, z));
  const faceBelow = (fov, width, height) => {
    const camera = new THREE.PerspectiveCamera(fov, width / height, ORBIT.near, ORBIT.far); camera.position.set(0, 1, 5);
    const controls = { target: new THREE.Vector3(0, 1, 0) };
    createAutoFraming({ camera, controls, getPoints: () => standing, getSize: () => ({ width, height }), fill: .97 }).update(0);
    return Math.atan2(1.6 - camera.position.y, Math.hypot(camera.position.x, camera.position.z)) * 180 / Math.PI;
  };
  for (const [w, h] of [[390, 844], [428, 926], [1280, 720]]) {
    assert.ok(faceBelow(35, w, h) > 10, 'the old lens is the one the person saw');
    const below = faceBelow(ORBIT.fov, w, h);
    assert.ok(below < 5, `${w}x${h}: face seen ${below.toFixed(1)}° from below`);
  }
  assert.equal(PLAY_FOV, 35);   // the town keeps its lens
});
