// Issues 780 and 782 (「貓咪要可以點擊、會近距離看貓」).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { createKittenLook } from '../src/coach/roam/kitten-look.js';
import { kittens } from '../src/show-kit/kitten.js';

function town({ blockers = [], eyes = { x: .5, y: 1.5, z: -3 } } = {}) {
  const camera = new THREE.PerspectiveCamera(45, 412 / 880, .1, 400), controls = { target: new THREE.Vector3(0, 0, -6), update() {}, minDistance: 2, maxDistance: 40, minPolarAngle: 0, maxPolarAngle: 1.4, minAzimuthAngle: -1, maxAzimuthAngle: 1 };
  camera.position.set(0, 9, 6); camera.lookAt(controls.target); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  const cats = kittens([{ look: 'orange', doing: 'sit', at: [-1, 0, -6], size: 2 }, { look: 'grey', size: 2, path: [[1, -7], [3, -7]] }, { look: 'cream', doing: 'sleep', at: [0, 0, -4], size: 2, turn: 20 }]); cats.update(0);
  const t = { camera, controls, cats, places: [{ key: 'town', cats, blockers, eyes }], walls: blockers }, stage = createStageCamera({ camera, controls });
  t.look = createKittenLook({ camera, controls, stageCamera: stage, height: () => 880, places: () => t.places }); stage.follow(() => (t.look.on ? 'kitten' : 'map')); t.stage = stage;
  t.where = i => { const s = cats.spots()[i], p = new THREE.Vector3(s.x, s.y + .4, s.z).project(camera); return [p.x, p.y]; };
  t.run = (from, seconds) => { for (let s = from; s <= from + seconds; s += 1 / 30) { cats.update(s); t.look.update(s); camera.updateMatrixWorld(true); } };
  return t;
}
for (const [i, name] of [[0, 'sitting'], [1, 'walking'], [2, 'sleeping']]) test(`a tap on the ${name} kitten: close to it, face to face; a tap again: back as it was`, () => {
  const t = town(), home = t.camera.position.clone(), aim = t.controls.target.clone();
  assert.equal(t.look.tap(...t.where(i), 0), true); t.stage.as('map').setPosition(9, 9, 9); t.run(0, 2);
  const s = t.cats.spots()[i]; assert.ok(t.camera.position.distanceTo(new THREE.Vector3(.5, 1.5, -3)) < .2, 'at her eyes'); assert.notEqual(t.camera.zoom, 1, 'the lens frames it');
  const head = t.cats.group.children[i].getObjectByName('head'), to = t.camera.position.clone().sub(new THREE.Vector3(...s.head)).normalize(), face = head.getWorldDirection(new THREE.Vector3()); assert.ok(face.angleTo(to) < .6, `its face is to her: ${face.angleTo(to)}`);
  if (i === 1) { const before = t.cats.spots()[1]; t.run(2, 1); const after = t.cats.spots()[1]; assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < .01, 'it waits'); }
  assert.equal(t.look.tap(.9, .9, 3), true); t.run(3, 1); assert.equal(t.look.on, false); assert.ok(t.camera.position.distanceTo(home) < 1e-6); assert.ok(t.controls.target.distanceTo(aim) < 1e-6);
  assert.equal(t.controls.maxDistance, 40); assert.equal(t.controls.minDistance, 2); assert.equal(t.camera.zoom, 1);
});
test('it is seen from the coach\'s eyes, a far one as large as a near one', () => {
  const high = eyes => { const t = town({ eyes }); t.look.tap(...t.where(0), 0); t.run(0, 2); t.camera.updateProjectionMatrix(); const s = t.cats.spots()[0]; assert.ok(t.camera.position.distanceTo(new THREE.Vector3(eyes.x, eyes.y, eyes.z)) < .2);
    return new THREE.Vector3(s.x, s.y + .8, s.z).project(t.camera).y - new THREE.Vector3(s.x, s.y, s.z).project(t.camera).y; };
  const near = high({ x: -.5, y: 1.5, z: -5 }), far = high({ x: 2, y: 1.5, z: 6 }); assert.ok(near > .4 && far > .4 && far < 1.6, `${near} ${far}`);
});
test('a tap elsewhere is not the kittens\'; nor one on a kitten behind a house; going into a level ends the look', () => {
  const t = town(); assert.equal(t.look.tap(.9, .9, 0), false); assert.equal(t.look.on, false);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 8, .2), new THREE.MeshBasicMaterial()); wall.position.set(-1, 2, -5); wall.updateMatrixWorld(true);
  const behind = town({ blockers: [wall] }); assert.equal(behind.look.tap(...behind.where(0), 0), false);
  t.look.tap(...t.where(0), 0); t.run(0, 1); t.places = []; t.look.update(1.1); assert.equal(t.look.on, false);
  const b = town(); b.look.tap(...b.where(0), 0); b.run(0, 1); b.places[0].busy = true; assert.equal(b.look.on, false, 'a lesson begins'); b.look.update(1.1); assert.deepEqual(b.camera.position.toArray(), [0, 9, 6]); assert.equal(b.look.tap(...b.where(0), 2), false); assert.equal(t.controls.maxDistance, 40);
});
