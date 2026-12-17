import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createPlaceBehind } from '../src/flow/place-behind.js';
import { createStageCamera, REACH, zoomShot } from '../src/devices/stage-camera/index.js';
import { createBars } from '../src/devices/bars/index.js';
import { ORBIT } from '../src/devices/display/scene.js';

const setUp = () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera });
  return { scene, camera, behind: createPlaceBehind({ scene, stageCamera, practiceView: () => ({ pos: new THREE.Vector3(0, 1, 10), target: new THREE.Vector3(0, 1, 0) }) }) }; };

test('behind her in a level: the lesson sees as far as the venue\'s sky, and its fog begins behind her, not before', () => {
  const { scene, camera, behind } = setUp(), was = scene.fog; behind.enter({ sky: 0x0c1226, fog: new THREE.Fog(0x0c1226, 4.2, 15) });
  assert.equal(scene.fog.near, 4.2); assert.ok(camera.far >= 300, 'the beach\'s sky is 300 m away');
  behind.show({ lesson: true }); assert.ok(scene.fog.near >= 10 && scene.fog.far >= 20, `${scene.fog.near} ${scene.fog.far}`);
  behind.show(); assert.equal(scene.fog.near, 4.2, 'the next show has its own fog again');
  behind.leave(); assert.equal(scene.fog, was); behind.show({ lesson: true }); assert.equal(scene.fog, was);
  assert.equal(ORBIT.far, REACH.room);
});

test('a bar over the picture: the whole shot is above it, and without it the camera is as before', () => {
  const camera = new THREE.PerspectiveCamera(40, 2, .1, 100), stage = createStageCamera({ camera }), size = { width: 800, height: 400 };
  camera.position.set(0, 0, 5); camera.updateMatrixWorld(); const low = () => new THREE.Vector3(0, -5 * Math.tan(20 * Math.PI / 180), 0).project(camera).y;
  assert.ok(Math.abs(low() + 1) < 1e-6); stage.underBar(80, size); assert.ok(Math.abs(low() + .6) < 1e-6, 'the shot\'s lowest edge is the bar\'s top'); assert.equal(camera.aspect, 2.5);
  stage.underBar(0, size); assert.ok(Math.abs(low() + 1) < 1e-6); assert.equal(camera.aspect, 2); assert.equal(camera.view.enabled, false);
  const box = top => ({ getBoundingClientRect: () => ({ top, bottom: top + 60, height: 60 }) }), picture = { getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }) };
  for (const [top, covers] of [[324, 76], [420, 0], [10, 0]]) assert.equal(createBars({ getElementById: id => (id === 'level-panel' ? box(top) : null) }).covers(picture), covers);
});

test('coming near in a show goes to her, also when the shot looks past her (a serve)', () => {
  const eyes = [-4, 1.6, 0], shot = zoomShot([-8, 2, 2], [0, 1.7, 0], .6, eyes); assert.deepEqual(shot.target, eyes);
  assert.deepEqual(zoomShot([-8, 2, 2], [0, 1.7, 0], 1, eyes).target, [0, 1.7, 0]);
});

test('回地圖 said in the yoga hall is the button\'s way out: out of its door, with the view over the town', () => {
  const flow = readFileSync(new URL('../src/flow/play-levels.js', import.meta.url), 'utf8'), at = flow.slice(flow.indexOf("case 'back_to_map':"), flow.indexOf("case 'again_level':"));
  assert.match(at, /playMode\.setMode\(true\)/); assert.doesNotMatch(at, /[^.]mode\(true\)/);
});
