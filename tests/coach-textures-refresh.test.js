// Issue 533 (the person, iPhone app v0.17.45: 「系統crash」): after iOS took the 3D's memory and gave it back,
// the coach stood there black. Her pictures are decoded anew and put into the textures she already has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNet } from '../src/devices/net/index.js';
import { refreshCoachTextures } from '../src/devices/display/scene.js';

const tree = (materials) => ({ traverse(f) { for (const m of materials) f({ material: m, geometry: { dispose() {} } }); } });
const material = (name, slots) => ({ name, dispose() {}, ...Object.fromEntries(Object.entries(slots).map(([k, image]) => [k, { image, needsUpdate: false }])) });

test('issue 533: after the WebGL context comes back, each of her textures gets its picture again', async () => {
  const body = material('Body', { map: 'gone', normalMap: 'gone' }), head = material('Head', { map: 'gone' });
  const twin = { ...material('Body', {}), map: body.map };                       // a copy of her shares the texture
  const model = tree([body, head, twin, material('Mat', { map: 'kept' })]);
  const fresh = tree([material('Body', { map: 'body.png', normalMap: 'body-n.png' }), material('Head', { map: 'head.png' })]);
  const count = await refreshCoachTextures(model, './models/luna-v2.glb', { base: 'https://x.test/', download: async () => new ArrayBuffer(4), parse: async () => fresh });
  assert.equal(count, 3);
  assert.deepEqual([body.map.image, body.normalMap.image, head.map.image], ['body.png', 'body-n.png', 'head.png']);
  assert.ok(body.map.needsUpdate && body.normalMap.needsUpdate && head.map.needsUpdate, 'each is uploaded again');
  assert.equal(twin.map, body.map, 'the copy still shares the texture');
});

test('issue 533: a GLB that cannot be read again leaves her as she is and says so', async () => {
  await assert.rejects(refreshCoachTextures(tree([]), './m.glb', { base: 'https://x.test/', download: createNet({ caches: null, fetch: async () => ({ ok: false, status: 404 }) }).get }), /Model HTTP 404/);
});

// Issue 652: the person's own coach (a GLB kept in this browser) gets her own pictures back, not Luna's.
test('her pictures come back from the saved GLB when the coach is the person\'s own', async () => {
  let fetched = 0; const picture = { width: 4, height: 4 };
  const blob = { arrayBuffer: async () => new ArrayBuffer(8) };
  const model = tree([{ name: 'Body', map: { image: null } }]);
  const count = await refreshCoachTextures(model, blob, { download: async () => { fetched++; throw new Error('no fetch'); }, parse: async () => tree([{ name: 'Body', map: { image: picture } }]) });
  assert.equal(count, 1); assert.equal(fetched, 0);
});

test('a saved coach goes through the same texture fit and GPU ledger report as Luna (issue 652)', async () => {
  const { fitCoachModel } = await import('../src/devices/display/scene.js');
  const THREE = await import('three');
  const canvas = { width: 512, height: 512 }; // under the limit: nothing to cut, the report still comes
  const root = new THREE.Group(); root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Body', map: Object.assign(new THREE.Texture(), { image: canvas }) })));
  const reports = []; fitCoachModel(root, { textureLimit: 1024, onTextures: r => reports.push(r) });
  assert.equal(reports.length, 1); assert.ok(reports[0].bytesAfter > 0);
});
