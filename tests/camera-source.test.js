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
test('stage camera: the person never turns it under the floor, however far it stands', () => {
  const { stage } = make(), eyes = [0, 1.5, 0];
  for (const d of [1, 3, 9, 14]) { stage.person.reset(); stage.person.add({ upDeg: -90 }); const { pos } = stage.laid({ pos: [0, .95, d], target: [0, .95, 0] }, eyes); assert.ok(pos[1] >= .119, `${d} m: ${pos[1]}`); }
});
test('stage camera: a wall of the place she is in (stageCamera.walls, the same for every source) brings it along the line to her eyes, looking the same way', () => {
  const { stage } = make(), eyes = [0, 1.5, 0], shot = { pos: [0, 1, 8], target: [0, 1, 0] }; stage.person.add({ turnDeg: 90 });
  const free = stage.laid(shot, eyes); stage.walls = () => 4; const kept = stage.laid(shot, eyes); stage.walls = null; assert.ok(Math.abs(kept.r - 4) < 1e-9 && Math.abs(kept.cut - 4 / free.r) < 1e-9);
  const way = s => new THREE.Vector3(...s.target).sub(new THREE.Vector3(...s.pos)).normalize(); assert.ok(way(free).distanceTo(way(kept)) < 1e-9);
  assert.ok(Math.abs(new THREE.Vector3(...kept.pos).distanceTo(new THREE.Vector3(...eyes)) - 4) < 1e-9);
});

test('「統一成一套規則」: a shot its maker placed stays where it is; turned, or pinched out past it, a wall stops it; the lens widens by as much and she stays where she was', () => {
  const { stage, camera } = make(), eyes = [0, 1.5, 0], shot = { pos: [0, 1.5, 8], target: [0, 1.5, 0], placed: true }; camera.fov = 12; stage.walls = () => 3;
  assert.equal(stage.laid(shot, eyes).cut, 1, 'its own shot: where its maker put it');
  stage.person.add({ zoom: 2 }); const out = stage.laid(shot, eyes); assert.ok(Math.abs(out.cut - 8 / 16) < 1e-9, 'pinched out: no farther than its own shot, then the wall');
  stage.person.reset(); stage.person.add({ turnDeg: 30 }); assert.ok(Math.abs(stage.laid(shot, eyes).r - 3) < 1e-9, 'turned: from before her');
  stage.stand(stage.laid(shot, eyes)); assert.ok(Math.abs(camera.zoom - 3 / 8) < 1e-9, 'the lens widens as the wall cuts');
  stage.walls = null; stage.person.reset(); stage.stand(stage.laid(shot, eyes)); assert.equal(camera.zoom, 1, 'and back when there is none');
  camera.fov = 35; stage.walls = () => 1; stage.person.add({ turnDeg: 30 }); stage.stand(stage.laid(shot, eyes)); assert.ok(Math.abs(camera.zoom - Math.tan(17.5 * Math.PI / 180) / Math.tan(25.5 * Math.PI / 180)) < 1e-9, 'no wider than 51° whatever the lens (the town\'s 35° widens less)');
});
test('pinched out past a wall: the person\'s value stops where the picture stops, so pinching in answers at once', () => {
  const { stage, camera } = make(), eyes = [0, 1.5, 0], shot = { pos: [0, 1.5, 4], target: [0, 1.5, 0] }; camera.fov = 35; stage.walls = () => 3;
  for (let i = 0; i < 40; i++) { stage.person.add({ zoom: 1.2 }); stage.laid(shot, eyes, { far: 170 }); }
  const picture = () => { stage.stand(stage.laid(shot, eyes, { far: 170 })); return [camera.zoom, ...camera.position.toArray()]; };
  const before = picture(); stage.person.add({ zoom: 1 / 1.2 }); const after = picture();
  assert.ok(before.some((v, i) => Math.abs(v - after[i]) > .01), `the picture changes: ${before} → ${after}`);
});
