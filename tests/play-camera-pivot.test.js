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
  listeners.start();
  assert.ok(Math.abs(controls.target.x - s.x) < 1e-6 && Math.abs(controls.target.z - s.z) < 1e-6, 'pivot on her');
  assert.equal(controls.target.y, 1); assert.ok(camera.position.equals(at), 'the camera does not jump, it turns to her');
  assert.equal(play.state.shot, 'person');
});
