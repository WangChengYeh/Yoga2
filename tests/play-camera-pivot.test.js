import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupPlayMode } from '../src/play-mode.js';
import { checkTool } from '../src/coach-tools.js';

function town() {
  let now = 0; globalThis.performance = { now: () => now };
  const listeners = {}, document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
  const controls = { target: new THREE.Vector3(), update() {}, addEventListener: (t, f) => { listeners[t] = f; }, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4);
  const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls });
  play.setMode(true);
  const run = frames => { for (let i = 0; i < frames; i++) { now += 50; play.update(.05); } };
  return { play, camera, controls, listeners, run };
}

// Issues 241 and 305: the program's street view looks at her, so the person's touch takes the camera
// as it is and turns / pinches around her; the program does not move it until the next event.
test('issue 305: a touch hands the camera to the person as it is; nothing moves it until a new event', () => {
  const { play, camera, controls, listeners, run } = town();
  play.run([checkTool('walk', { direction: 'right', distance_cm: 400 })]);
  run(200);
  const s = play.state; assert.ok(Math.hypot(s.x, s.z) > 1, 'she walked'); assert.equal(s.shot, 'street');
  assert.ok(Math.hypot(controls.target.x - s.x, controls.target.z - s.z) < .3, 'the street view looks at her');
  const at = camera.position.clone(), aim = controls.target.clone();
  listeners.start();
  assert.ok(camera.position.equals(at) && controls.target.equals(aim), 'the touch moves nothing');
  assert.equal(play.state.shot, 'person'); assert.equal(play.timeline.at(-1).event, 'camera-person');
  camera.position.x += 3; run(60); // the person turns it; the program leaves it there
  assert.equal(camera.position.x, at.x + 3); assert.equal(play.state.shot, 'person');
  play.run([checkTool('walk', { direction: 'left', distance_cm: 200 })]); // a new event: the program directs again
  assert.equal(play.state.shot, 'street');
});

test('issue 305: the camera is her horizontal angle, height angle and distance; a gesture sets them and they stay as she walks', () => {
  const { play, camera, controls, listeners, run } = town();
  run(40);
  const s = play.state; controls.target.set(s.x, 1, s.z);
  camera.position.set(s.x + 3, 1 + 3, s.z); // the person's swipe/pinch put it to her side, 45° up, 4.2 m
  listeners.start(); listeners.end();
  const set = play.timeline.at(-1); assert.equal(set.event, 'camera-set');
  assert.equal(Math.abs(set.horizontalDeg), 90); assert.equal(set.heightDeg, 45); assert.equal(set.distance, 4.2);
  // She walks off: the camera keeps all three.
  const before = play.state.camera, from = play.state;
  play.run([checkTool('walk', { direction: 'left', distance_cm: 300 })]); controls.target.set(from.x, 1, from.z); listeners.start();
  run(100); assert.ok(Math.hypot(play.state.x - from.x, play.state.z - from.z) > 1, 'she walked');
  assert.deepEqual(play.state.camera, before);
});
