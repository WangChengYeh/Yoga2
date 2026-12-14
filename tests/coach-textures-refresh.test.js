// Issue 533 (the person, iPhone app v0.17.45: 「系統crash」): after iOS took the 3D's memory and gave it back,
// the coach stood there black. Her pictures are decoded anew and put into the textures she already has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshCoachTextures } from '../src/devices/display/scene.js';

const tree = (materials) => ({ traverse(f) { for (const m of materials) f({ material: m, geometry: { dispose() {} } }); } });
const material = (name, slots) => ({ name, dispose() {}, ...Object.fromEntries(Object.entries(slots).map(([k, image]) => [k, { image, needsUpdate: false }])) });

test('issue 533: after the WebGL context comes back, each of her textures gets its picture again', async () => {
  const body = material('Body', { map: 'gone', normalMap: 'gone' }), head = material('Head', { map: 'gone' });
  const twin = { ...material('Body', {}), map: body.map };                       // a copy of her shares the texture
  const model = tree([body, head, twin, material('Mat', { map: 'kept' })]);
  const fresh = tree([material('Body', { map: 'body.png', normalMap: 'body-n.png' }), material('Head', { map: 'head.png' })]);
  const count = await refreshCoachTextures(model, './models/luna-v2.glb', { base: 'https://x.test/', fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }), parse: async () => fresh });
  assert.equal(count, 3);
  assert.deepEqual([body.map.image, body.normalMap.image, head.map.image], ['body.png', 'body-n.png', 'head.png']);
  assert.ok(body.map.needsUpdate && body.normalMap.needsUpdate && head.map.needsUpdate, 'each is uploaded again');
  assert.equal(twin.map, body.map, 'the copy still shares the texture');
});

test('issue 533: a GLB that cannot be read again leaves her as she is and says so', async () => {
  await assert.rejects(refreshCoachTextures(tree([]), './m.glb', { base: 'https://x.test/', fetch: async () => ({ ok: false, status: 404 }) }), /Model HTTP 404/);
});
