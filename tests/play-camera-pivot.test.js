import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupPlayMode } from '../src/coach/roam/play-mode.js';
import { checkTool } from '../src/coach/talk/coach-tools.js';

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

// Issue 305: the camera is the program's shot plus the person's adjustment (degrees turned, degrees up,
// times zoomed); a new shot keeps it, a new place resets it.
test('issue 305: the person adjustment is added on every program shot and reset on a new place', () => {
  const { play, camera, controls, listeners, run } = town();
  play.run([checkTool('walk', { direction: 'right', distance_cm: 400 })]);
  run(200);
  const s = play.state; assert.equal(s.shot, 'street');
  assert.ok(Math.hypot(controls.target.x - s.x, controls.target.z - s.z) < .3, 'the street view looks at her');
  // The person's swipe turns it 30° around her and their pinch brings it to half the distance.
  const at = camera.position.clone(), aimAt = controls.target.clone();
  listeners.start();
  assert.ok(camera.position.equals(at) && controls.target.equals(aimAt), 'the touch moves nothing');
  const o = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6).multiplyScalar(.5);
  camera.position.copy(controls.target).add(o); const placed = camera.position.clone();
  listeners.end(); run(2);
  assert.deepEqual(play.state.adjust, { turnDeg: 30, upDeg: 0, zoom: 2 }); assert.equal(play.timeline.at(-1).event, 'camera-set');
  run(40); assert.ok(camera.position.distanceTo(placed) < 1e-6, 'the program keeps where the person put it');
  // A new shot (she walks on): the program's street shot plus the same adjustment.
  play.run([checkTool('walk', { direction: 'left', distance_cm: 300 })]); run(200);
  assert.deepEqual(play.state.adjust, { turnDeg: 30, upDeg: 0, zoom: 2 });
  const rel = play.state.camera; assert.equal(rel.horizontalDeg, 30); assert.ok(Math.abs(rel.distance - 30.9 / 2) < .2, `half the street distance (${rel.distance})`);
  // A new place resets it.
  play.aim('street', { now: true });
  assert.deepEqual(play.state.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 }); assert.equal(play.state.camera.horizontalDeg, 0);
});

test('issue 305: the camera is her horizontal angle, height angle and distance; a gesture sets them and they stay as she walks', () => {
  const { play, camera, controls, listeners, run } = town();
  run(40);
  const s = play.state; controls.target.set(s.x, 1, s.z);
  listeners.start();
  camera.position.set(s.x + 3, 1 + 3, s.z); // the person's swipe/pinch put it to her side, 45° up, 4.2 m
  listeners.end(); run(2);
  const set = play.timeline.filter(e => e.event === 'camera-set').at(-1); assert.equal(set.event, 'camera-set');
  assert.equal(Math.abs(set.horizontalDeg), 90); assert.equal(set.heightDeg, 45); assert.equal(set.distance, 4.2);
  // She walks off: the camera keeps all three.
  const before = play.state.camera, from = play.state;
  play.run([checkTool('walk', { direction: 'left', distance_cm: 300 })]); controls.target.set(from.x, 1, from.z); listeners.start();
  run(100); assert.ok(Math.hypot(play.state.x - from.x, play.state.z - from.z) > 1, 'she walked');
  assert.deepEqual(play.state.camera, before);
});

const swipe = (camera, controls, deg, times = 1) => { const o = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), deg * Math.PI / 180).multiplyScalar(times); camera.position.copy(controls.target).add(o); };

test('issue 710: swipe after swipe adds up; a touch while the camera still glides counts only the finger', () => {
  const { play, camera, controls, listeners, run } = town();
  play.aim('street', { now: true }); run(5);
  for (const deg of [10, 15]) { listeners.start(); swipe(camera, controls, deg); listeners.end(); run(3); }
  assert.deepEqual(play.state.adjust, { turnDeg: 25, upDeg: 0, zoom: 1 });
  // The program goes to the close shot (a long way from the street's); the finger comes down on the way.
  play.run([checkTool('turn', { direction: 'left', degrees: 90 })]); run(4);
  listeners.start(); swipe(camera, controls, 5, .9); listeners.end(); run(3);
  assert.deepEqual(play.state.adjust, { turnDeg: 30, upDeg: 0, zoom: +(1 / .9).toFixed(2) });
});

test('issue 710: a command before the swipe has come to rest keeps the swipe, and one under the finger waits for it', () => {
  const { play, camera, controls, listeners, run } = town();
  play.aim('street', { now: true }); run(5);
  listeners.start(); swipe(camera, controls, 20); listeners.end();
  play.run([checkTool('walk', { direction: 'left', distance_cm: 300 })]); run(60);
  assert.equal(play.state.adjust.turnDeg, 20);
  listeners.start(); swipe(camera, controls, 10); play.run([checkTool('walk', { direction: 'right', distance_cm: 300 })]);
  assert.equal(play.state.shot, 'person'); swipe(camera, controls, 10); listeners.end(); run(80);
  assert.equal(play.state.adjust.turnDeg, 40); assert.equal(play.state.shot, 'street'); assert.equal(play.state.camera.horizontalDeg, 40);
  // A new place: the person's change is gone, also what was not yet taken.
  listeners.start(); swipe(camera, controls, 10); listeners.end(); play.aim('close', { now: true }); run(5);
  assert.deepEqual(play.state.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 });
});
