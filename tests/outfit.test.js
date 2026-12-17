// Issue 811: seven quick taps on Luna and she has changed her clothes; seven more and she is back.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOutfit, OUTFIT_KEY, TAPS } from '../src/coach/model/outfit.js';

function scene({ fail = false, saved = null } = {}) {
  const camera = new THREE.PerspectiveCamera(45, 412 / 880, .1, 100); camera.position.set(0, 1, 5); camera.lookAt(0, 1, 0); camera.updateMatrixWorld(true);
  const plain = { width: 8, height: 8, name: 'plain' }, sporty = { width: 4, height: 4, name: 'sporty' }, map = new THREE.Texture(plain), face = new THREE.Texture({ width: 8, height: 8 }); map.flipY = false;
  const bodyM = new THREE.MeshStandardMaterial({ map, emissiveMap: map }), head = new THREE.MeshStandardMaterial({ map: face }); bodyM.name = 'Body'; head.name = 'Head';
  const model = new THREE.Group(); model.add(new THREE.Mesh(new THREE.BufferGeometry(), bodyM), new THREE.Mesh(new THREE.BufferGeometry(), head));
  for (const [n, x, y] of [['Head', 0, 1.5], ['Hips', 0, 1], ['LeftArm', .2, 1.4], ['RightArm', -.2, 1.4], ['LeftFoot', .1, .1], ['RightFoot', -.1, .1]]) { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, 0); model.add(b); } model.updateMatrixWorld(true);
  const kept = new Map(saved ? [[OUTFIT_KEY, saved]] : []), s = { bodyM, head, face, map, plain, sporty, kept, told: [], failures: [], gets: 0, t: 0, model, gone: 0, room: true }; map.addEventListener('dispose', () => s.gone++);
  s.outfit = createOutfit({ camera, coach: () => s.model, room: () => s.room, height: () => 880, tell: t => s.told.push(t), later: () => {}, now: () => s.t, decode: async () => sporty, net: { get: async url => { s.gets++; assert.match(url, /luna-sporty\.jpg\?v=h-/); if (fail) throw new Error('no network'); return new Uint8Array(1); } },
    storage: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) }, onFailure: (m, code) => s.failures.push(code) });
  s.taps = async (n, gap = 300) => { const out = []; for (let i = 0; i < n; i++) { s.t += gap; out.push(s.outfit.tap(0, 0)); } await new Promise(ok => setTimeout(ok)); return out; };
  return s;
}
test('seven taps: her body has the other picture, face and all else stay; seven more: the plain one again', async () => {
  const s = scene(), first = await s.taps(TAPS);
  assert.deepEqual(first, [false, true, true, true, true, true, true], 'the first tap is left to a door behind her');
  assert.equal(s.outfit.sporty, true); assert.equal(s.bodyM.map.image, s.sporty); assert.equal(s.bodyM.emissiveMap, s.bodyM.map); assert.equal(s.bodyM.map.flipY, false); assert.equal(s.head.map, s.face); assert.equal(s.gone, 1, 'the old one is off the card');
  assert.equal(s.kept.get(OUTFIT_KEY), 'sporty'); assert.deepEqual(s.told.slice(0, 3), ['再點 3 下，Luna 換運動裝', '再點 2 下，Luna 換運動裝', '再點 1 下，Luna 換運動裝']); assert.match(s.told.at(-1), /換上運動裝了/);
  s.t += 5000; await s.taps(TAPS); assert.equal(s.outfit.sporty, false); assert.equal(s.bodyM.map.image, s.plain); assert.equal(s.kept.size, 0);
});
test('slow taps, a tap beside her, or another coach: nothing', async () => {
  const s = scene(); await s.taps(20, 2000); assert.equal(s.gets, 0);
  s.t += 5000; await s.taps(6); assert.equal(s.outfit.tap(.95, .95), false); await s.taps(6); assert.equal(s.gets, 0); assert.equal(s.outfit.sporty, false);
  s.model = null; await s.taps(20); assert.equal(s.gets, 0);
});
test('she comes in what she wore; after a lost 3D she has it again, and the plain one is still there to go back to', async () => {
  const s = scene({ saved: 'sporty' }); await s.outfit.arrive(); assert.equal(s.bodyM.map.image, s.sporty);
  const again = { width: 8, height: 8, name: 'read again' }; s.bodyM.map.image = again; await s.outfit.refreshed(); assert.equal(s.bodyM.map.image, s.sporty);
  await s.taps(TAPS); assert.equal(s.bodyM.map.image, again);
  const none = scene(); await none.outfit.arrive(); await none.outfit.refreshed(); assert.equal(none.gets, 0);
});
test('no network: she keeps her clothes, the person is told, the report knows', async () => {
  const s = scene({ fail: true }); await s.taps(TAPS); assert.equal(s.bodyM.map.image, s.plain); assert.equal(s.outfit.sporty, false); assert.match(s.told.at(-1), /沒有換成/); assert.deepEqual(s.failures, ['OUTFIT_FAILED']); assert.equal(s.kept.size, 0);
});
test('issue 811: she changes only in the Cosplay 館; what she wears there she keeps outside', async () => {
  const s = scene(); s.room = false; assert.deepEqual(await s.taps(20), Array(20).fill(false)); assert.equal(s.gets, 0); assert.deepEqual(s.told, []);
  s.t += 5000; s.room = true; await s.taps(TAPS); s.room = false; await s.taps(20); assert.equal(s.outfit.sporty, true); assert.equal(s.gets, 1);
});
