import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupPlayMode } from '../src/play-mode.js';
import { checkTool } from '../src/coach-tools.js';

// Issue 241: in the town the person's drag / pinch turns and zooms around Luna, wherever she walked.
test('issue 241: a drag in town pivots on her, not on the point the street shot aims at', () => {
  let now = 0; globalThis.performance = { now: () => now };
  const listeners = {}, document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
  const controls = { target: new THREE.Vector3(), update() {}, addEventListener: (t, f) => { listeners[t] = f; }, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4);
  const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls });
  play.setMode(true);
  play.run([checkTool('walk', { direction: 'right', distance_cm: 400 })]);
  for (let i = 0; i < 200; i++) { now += 50; play.update(.05); }
  const s = play.state; assert.ok(Math.hypot(s.x, s.z) > 1, 'she walked');
  controls.target.set(s.x + 6, 1, s.z - 9); // the street shot aims up the avenue past her
  const at = camera.position.clone();
  const dir = at.clone().sub(new THREE.Vector3(s.x, 1, s.z)).normalize();
  listeners.start();
  assert.ok(Math.abs(controls.target.x - s.x) < 1e-6 && Math.abs(controls.target.z - s.z) < 1e-6, 'pivot on her');
  assert.equal(controls.target.y, 1);
  const now2 = camera.position.clone().sub(controls.target); assert.ok(Math.abs(Math.atan2(now2.x, now2.z) - Math.atan2(dir.x, dir.z)) < 1e-6 || now2.length() < 1e-9, 'the camera stays on its side of her');
  assert.equal(play.state.shot, 'person');
});

test('issue 305: from the far street shot, a touch brings the camera within 14 m of her, and says so on the timeline', () => {
  let now = 0; globalThis.performance = { now: () => now };
  const listeners = {}, document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
  const controls = { target: new THREE.Vector3(), update() {}, addEventListener: (t, f) => { listeners[t] = f; }, minDistance: 1, maxDistance: 10, minPolarAngle: 0, maxPolarAngle: Math.PI };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4);
  const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls });
  play.setMode(true);
  const s = play.state; camera.position.set(s.x, 40, s.z + 15); controls.target.set(s.x, 0, s.z - 8); // the street shot, 44 m away
  listeners.start();
  const d = camera.position.distanceTo(controls.target);
  assert.ok(Math.abs(d - 8) < 1e-6, `8 m away (${d.toFixed(1)})`); assert.ok(camera.position.y - 1 < 4, 'a low view, not from above');
  assert.ok(controls.maxDistance <= 14.01, 'pinching out stops at 14 m');
  const e = play.timeline.at(-1); assert.equal(e.event, 'camera-person'); assert.ok(e.from > 40 && e.to <= 14); assert.match(e.time, /^\d{4}-/);
});
