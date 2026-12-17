import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPracticeView } from '../src/devices/stage-camera/practice-view.js';

test('issue 956: without 自動取景 the lesson\'s camera also stays before a wall, with a wider lens, and goes back when there is none', () => {
  const camera = new THREE.PerspectiveCamera(30, .46, .1, 60), stood = []; let far = Infinity;
  const stageCamera = { camera, person: { set() {} }, project() {}, set magnify(k) { camera.zoom = k; }, stand: at => stood.push(at), laid(shot, eyes, { wall } = {}) { const r = 8, most = wall ? wall(eyes, shot.pos, { r }) : r; return { ...shot, r: Math.min(r, most), cut: Math.min(1, most / r), whole: { pos: shot.pos, target: shot.target } }; } };
  const view = createPracticeView({ document: {}, picture: {}, stageCamera, camera, farthest: (from, pos, wanted) => { assert.ok(from.isVector3 && pos.isVector3); return Math.min(wanted, far); } });
  view.step(); assert.equal(stood.at(-1).r, 8); assert.equal(camera.zoom, 1);
  far = 4; view.step(); assert.equal(stood.at(-1).r, 4); assert.equal(camera.zoom, .5);
  far = Infinity; view.step(); assert.equal(camera.zoom, 1);
});

test('issue 966: a wall keeps the camera nearer, and her head and feet stay where they were in the picture', async () => {
  const { standBefore } = await import('../src/devices/stage-camera/framing.js');
  const camera = new THREE.PerspectiveCamera(12, .46, .1, 60), eyes = [0, 1.5, 0], stageCamera = { camera, project() { camera.updateProjectionMatrix(); }, set magnify(k) { camera.zoom = k; }, stand({ pos, target }) { camera.position.set(...pos); camera.lookAt(...target); camera.updateMatrixWorld(true); } };
  const seen = () => [0, .86, 1.72].map(y => new THREE.Vector3(0, y, 0).project(camera).y), whole = { pos: [0, .93, 11.7], target: [0, .93, 0] };
  standBefore(stageCamera, { ...whole, cut: 1 }, eyes); const far = seen();
  standBefore(stageCamera, { pos: [0, 1.15, 7.1], target: [0, 1.15, -4.6], cut: 7.1 / 11.7, whole }, eyes); const near = seen();
  near.forEach((y, i) => assert.ok(Math.abs(y - far[i]) < .01, `${near} / ${far}`)); assert.ok(camera.position.z < 7.2);
});
