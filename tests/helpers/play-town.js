// The town for the camera tests (tests/play-camera-pivot*.test.js): the play mode, the stage camera, fingers and frames.
// One copy, used by both files (#1606: one file of ten took more than the 5 s a unit test file may take).
import * as THREE from 'three';
import { setupPlayMode } from '../../src/coach/roam/play-mode.js';
import { EYE_Y, createAim, createStageCamera } from '../../src/devices/stage-camera/index.js';
import { FLOOR } from '../../src/devices/stage-camera/round-eyes.js';
// From the camera to her eyes, the least height over the ground (issue 1331: the whole line is the camera's, not only the point under it).
export const clearance = (t, at = t.camera.position) => { const e = t.eyes(), g = t.stage.ground; let least = Infinity; for (let k = 0; k < 40; k++) { const p = at.clone().lerp(e, k / 40); least = Math.min(least, p.y - g(p.x, p.z)); } return least; };
import { createMapView, townFit } from '../../src/devices/stage-camera/map-view.js';
import { checkTool } from '../../src/coach/talk/coach-tools.js';
import { gateSpots, GATES_PER_MAP } from '../../src/coach/roam/level-layout.js';

export function town() {
  let now = 0; globalThis.performance = { now: () => now };
  const document = { getElementById: () => null, addEventListener() {}, removeEventListener() {}, documentElement: { dataset: {} } };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.4, 4); const controls = createAim(camera), stage = createStageCamera({ camera, controls }), person = stage.person;
  const play = setupPlayMode({ document, scene: new THREE.Scene(), coachStage: new THREE.Group(), camera, controls, stageCamera: stage }); createMapView({ stageCamera: stage, playMode: play, phase: () => 'map' });
  play.setMode(true);
  const run = frames => { for (let i = 0; i < frames; i++) { now += 50; play.update(.05); } }, eyes = () => new THREE.Vector3(play.state.x, EYE_Y, play.state.z);
  // What fingers do: from down to up, with frames between.
  const fingers = (change, times = 1) => { person.touching = true; for (let i = 0; i < times; i++) { person.add(change); run(1); } person.touching = false; };
  const away = () => camera.position.distanceTo(eyes()), down = () => Math.asin((camera.position.y - EYE_Y) / away()) * 180 / Math.PI;
  return { play, camera, controls, person, stage, run, eyes, fingers, away, down };
}
export const tool = (name, args) => checkTool(name, args), walk = (direction, distance_cm = 300) => tool('walk', { direction, distance_cm });
export { THREE, setupPlayMode, EYE_Y, createAim, createStageCamera, FLOOR, createMapView, townFit, checkTool, gateSpots, GATES_PER_MAP };
