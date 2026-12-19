import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPracticeView } from '../src/devices/stage-camera/practice-view.js';
import { createStageCamera, createAim, EYE_Y } from '../src/devices/stage-camera/index.js';

test('issue 956: without 自動取景 the lesson\'s camera also stays before a wall, with a wider lens, and goes back when there is none (the stage camera\'s one rule)', () => {
  const camera = new THREE.PerspectiveCamera(30, .46, .1, 60), stageCamera = createStageCamera({ camera, controls: createAim(camera) }); let far = Infinity; stageCamera.walls = () => far;
  const document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: { clientWidth: 400, clientHeight: 860 } }, picture = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 860, right: 400, bottom: 860 }), clientWidth: 400, clientHeight: 860 };
  const view = createPracticeView({ document, picture, stageCamera, camera }); const from = () => camera.position.distanceTo(new THREE.Vector3(0, EYE_Y, 0));
  view.step(); const r = from(); assert.equal(camera.zoom, 1);
  far = r * .7; view.step(); assert.ok(Math.abs(camera.zoom - .7) < .02 && from() < r * .85, `${camera.zoom} ${from()}`);
  far = Infinity; view.step(); assert.equal(camera.zoom, 1); assert.ok(Math.abs(from() - r) < 1e-6);
});

test('issue 966: a wall keeps the camera nearer, and her head and feet stay where they were in the picture', () => {
  const camera = new THREE.PerspectiveCamera(12, .46, .1, 60), stageCamera = createStageCamera({ camera, controls: createAim(camera) }), eyes = [0, 1.5, 0], shot = { pos: [0, .93, 11.7], target: [0, .93, 0] };
  const seen = () => { camera.updateMatrixWorld(true); return [0, .86, 1.72].map(y => new THREE.Vector3(0, y, 0).project(camera).y); };
  stageCamera.stand(stageCamera.laid(shot, eyes)); const far = seen();
  stageCamera.walls = () => 7.1; stageCamera.stand(stageCamera.laid(shot, eyes)); const near = seen();
  near.forEach((y, i) => assert.ok(Math.abs(y - far[i]) < .01, `${near} / ${far}`)); assert.ok(camera.position.z < 7.2);
});
