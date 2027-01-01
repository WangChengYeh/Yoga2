// What the picture run (scripts/screen-pictures.mjs) says is wrong by itself, on made-up scenes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { inFront, inShot, outside } from '../scripts/screen-pictures/judge.mjs';

// The page's own part, run on a scene: a coach of bones on a mat, the camera 6 m before the coach, and one thing between them.
async function look(thing, { shift = 0 } = {}) {
  const scene = new THREE.Scene(), stage = new THREE.Group(), coach = new THREE.Group(), camera = new THREE.PerspectiveCamera(30, .5, .1, 40); camera.position.set(shift, 1, 6); camera.lookAt(shift, .9, 0);
  for (const [n, x, y] of [['Head', 0, 1.6], ['Spine2', 0, 1.25], ['Hips', 0, .95], ['LeftHand', .35, .9], ['RightHand', -.35, .9], ['LeftLeg', .1, .5], ['RightLeg', -.1, .5], ['LeftFoot', .1, .08], ['RightFoot', -.1, .08]]) { const b = new THREE.Bone(); b.name = `mixamorig${n}`; b.position.set(x, y, 0); coach.add(b); }
  const mat = new THREE.Mesh(new THREE.BoxGeometry(.7, .01, 1.8)); mat.name = 'Yoga2PracticeMat'; stage.add(coach, mat); scene.add(stage);
  if (thing) scene.add(thing);
  const source = readFileSync(new URL('../scripts/screen-pictures/in-page.js', import.meta.url), 'utf8').replace("await import('three')", 'three');
  const window = { __yoga2Coach: () => coach }; new Function('window', 'three', source)(window, THREE);
  const seen = window.__pictures.look(); scene.onBeforeRender({}, scene, camera, null); return seen;
}
const box = (name, [w, h, d], [x, y, z], material = new THREE.MeshStandardMaterial()) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.name = name; m.position.set(x, y, z); return m; };

test('issue 2060: nothing before the coach and the mat: nothing to say', async () => {
  const s = await look(null); assert.equal(s.her.length, 9); assert.equal(s.mat.length, 25); assert.deepEqual([...inFront(s), ...outside(s)], []);
});
test('issue 2060: a railing before the mat is said, with its name; glass and what is not drawn are not', async () => {
  const at = [[3, .5, .05], [0, .35, 2]];
  const rail = inFront(await look(box('Railing', ...at))); assert.ok(rail.some(l => /^Railing 擋住瑜伽墊的 \d+%$/.test(l)), rail.join()); assert.ok(rail.some(l => /^Railing 擋住教練的.*左腳/.test(l)), rail.join());
  assert.deepEqual(inFront(await look(box('Glass', ...at, new THREE.MeshStandardMaterial({ transparent: true, opacity: .16 })))), []);
  const off = box('Hidden', ...at); off.visible = false; assert.deepEqual(inFront(await look(off)), []);
});
test('issue 2060: a thing behind her, or the floor she stands on, is not in front', async () => {
  assert.deepEqual(inFront(await look(box('Wall', [4, 3, .1], [0, 1.5, -2]))), []); assert.deepEqual(inFront(await look(box('Floor', [8, .1, 8], [0, -.06, 0]))), []);
});
test('issue 2060: a small thing at the mat\'s corner is not a fault; a tenth of the mat is', () => {
  const mat = n => ({ mat: Array.from({ length: 25 }, (_, i) => ({ by: i < n ? 'Bowl' : null })) }); assert.deepEqual(inFront(mat(2)), []); assert.equal(inFront(mat(3)).length, 1);
});
test('issue 2060: a part of the coach outside the picture is said; no coach found is not a pass', async () => {
  assert.match(outside(await look(null, { shift: 1.2 }))[0], /^教練的.*右手.*在畫面外$/); assert.deepEqual(outside({ her: [], mat: [] }), ['量不到教練在哪裡']);
});
test('issue 3005: in a show a thing of the place over her head or chest, or over half of her, is said; what the show gives her to hold is not, nor her legs behind a counter', () => {
  const her = (...by) => ({ her: ['Head', 'Spine2', 'Hips', 'LeftHand'].map((part, i) => ({ part, by: by[i] || null })) });
  assert.match(inShot(her('Yoga2Lamp', 'Yoga2Lamp'))[0], /^Yoga2Lamp 擋住教練的/); assert.equal(inShot(her('Rope', 'Lamp')).length, 1); assert.deepEqual(inShot(her('Yoga2Lamp')), []);
  const legs = n => ({ her: ['Head', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'Hips'].map((part, i) => ({ part, by: i && i <= n ? 'Yoga2VenueHouse' : null })) }); assert.deepEqual(inShot(legs(4)), []); assert.equal(inShot(legs(5)).length, 1);
  assert.deepEqual(inShot(her('Bar in Yoga2ShowThings', 'Bar in Yoga2ShowThings')), []); assert.deepEqual(inShot({ her: [], mat: [] }), ['量不到教練在哪裡']);
});
