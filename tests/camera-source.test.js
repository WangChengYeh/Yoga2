import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera } from '../src/devices/stage-camera/index.js';
import { createStageOwner } from '../src/devices/touch/index.js';

// docs/MODULES.md: the camera follows one source at a time; another source's write does nothing.
const make = () => {
  const camera = new THREE.PerspectiveCamera(), controls = { target: new THREE.Vector3(), update() {}, enabled: true };
  return { camera, controls, stage: createStageCamera({ camera, controls }) };
};

test('stage camera: only the source it follows moves it; the others are refused and counted', () => {
  const { camera, controls, stage } = make();
  let now = 'lesson'; stage.follow(() => now);
  const lesson = stage.as('lesson'), show = stage.as('show'), map = stage.as('map');
  lesson.setPosition(1, 2, 3); assert.deepEqual(camera.position.toArray(), [1, 2, 3]);
  show.setPosition(9, 9, 9); show.copyTarget(new THREE.Vector3(5, 5, 5)); show.lookAt(0, 0, 0);
  assert.deepEqual(camera.position.toArray(), [1, 2, 3], 'the show wrote while the lesson had it');
  assert.deepEqual(controls.target.toArray(), [0, 0, 0]);
  assert.equal(stage.refused.show, 3);
  now = 'show'; show.setPosition(9, 9, 9); assert.deepEqual(camera.position.toArray(), [9, 9, 9]);
  lesson.setPosition(0, 0, 0); map.addPosition(new THREE.Vector3(1, 1, 1));
  assert.deepEqual(camera.position.toArray(), [9, 9, 9]);
  assert.equal(stage.source, 'show'); assert.equal(show.mine, true); assert.equal(lesson.mine, false);
});

test('stage camera: a refused write still returns a vector to chain on, and leaves the camera alone', () => {
  const { camera, controls, stage } = make(); stage.follow(() => 'lesson');
  const map = stage.as('map');
  map.setTarget(1, 0, 1).lerp(new THREE.Vector3(4, 4, 4), .5); map.copyPosition(controls.target).add(new THREE.Vector3(1, 1, 1));
  assert.deepEqual(controls.target.toArray(), [0, 0, 0]); assert.deepEqual(camera.position.toArray(), [0, 0, 0]);
});

test('stage camera: the lens and the limits are not held back (a source puts its own back when it leaves)', () => {
  const { camera, stage } = make(); stage.follow(() => 'lesson');
  const map = stage.as('map'); map.fov = 35; map.far = 300; map.project();
  assert.equal(camera.fov, 35); assert.equal(camera.far, 300);
});

test('stage camera: with nobody saying whom it follows (a test, start-up) every source may write', () => {
  const { camera, stage } = make(); stage.as('show').setPosition(1, 1, 1);
  assert.deepEqual(camera.position.toArray(), [1, 1, 1]); assert.equal(stage.source, null);
});

test('touch: the fingers on the stage have one owner, the source the camera follows', () => {
  const { stage } = make(); let now = 'map'; stage.follow(() => now);
  const owner = createStageOwner(() => stage.source);
  assert.equal(owner.is('map'), true); assert.equal(owner.is('lesson'), false);
  now = 'show'; assert.equal(owner.owner, 'show'); assert.equal(owner.is('map'), false);
});

test('the show gives the camera back while it still has it', async () => {
  const { readFileSync } = await import('node:fs');
  const player = readFileSync(new URL('../src/coach/show/player.js', import.meta.url), 'utf8');
  const stop = player.slice(player.indexOf('    stop() {'), player.indexOf('    // Each animation frame while a ported show plays'));
  assert.ok(stop.indexOf('stageCamera.copyPosition(was.position)') < stop.indexOf('playing = null;'), 'restore comes before it lets go');
});

// Found by the random walk, 2026-12-17: from the long lens's 9 m the yoga room's lowest angle was two metres under the mat.
test('stage camera: the person never turns it under the floor, however far it stands; a show flies where it wants', () => {
  const camera = new THREE.PerspectiveCamera(), controls = { target: new THREE.Vector3(0, .95, 0), update() {}, enabled: true, maxPolarAngle: Math.PI * .58 }, stage = createStageCamera({ camera, controls });
  let now = 'lesson'; stage.follow(() => now);
  for (const d of [1, 3, 9, 14]) { camera.position.set(0, .95, d); stage.update(); const y = .95 + d * Math.cos(controls.maxPolarAngle); assert.ok(y >= .119, `${d} m: ${y}`); assert.equal(stage.limits.maxPolarAngle, Math.PI * .58, 'what the source allows is not changed'); }
  camera.position.set(0, .95, 1); stage.update(); assert.equal(controls.maxPolarAngle, Math.PI * .58, 'near her the old angle holds');
  now = 'show'; stage.limits.maxPolarAngle = Math.PI; stage.update(); assert.equal(controls.maxPolarAngle, Math.PI);
  now = 'lesson'; stage.limits.maxPolarAngle = Math.PI * .58; camera.position.set(0, .95, 9); stage.update(); assert.ok(controls.maxPolarAngle < Math.PI * .56);
});
