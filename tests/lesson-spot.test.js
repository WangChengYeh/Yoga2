// Issue 971: a show skipped in the tower's glass lift: the lesson goes where the camera has room, also when there is glass before her in both places.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShowPlayer } from '../src/coach/show/player.js';
import { createStageCamera } from '../src/devices/stage-camera/index.js';

function settle(roomOf) {
  globalThis.document ||= { documentElement: { dataset: {} }, getElementById: () => null };
  const scene = new THREE.Scene(), place = new THREE.Group(), glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: .16 }), pane = (x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, .02), glass); m.position.set(x, 1.5, z); place.add(m); };
  pane(-5, 1); pane(0, 5); scene.add(place); // a lift at x = -5, its wall 1 m before her; a deck at 0, its railing 5 m before her
  const camera = new THREE.PerspectiveCamera(12, .5, .1, 40), stageCamera = createStageCamera({ camera }), V = (...a) => new THREE.Vector3(...a);
  const player = createShowPlayer({ document: globalThis.document, scene, camera, stageCamera, getCoach: () => null, show: () => null, venue: () => ({ group: place, mat: { x: 0, z: 0 } }), practiceView: () => ({ pos: V(0, .9, 11), target: V(0, .9, 0), fov: 12 }), wayBack: () => roomOf(place.position.x), onRuntime() {}, changed() {}, sayInTurn() {} });
  player.settleAt({ end: { x: -5, z: 0, heading: 0 }, stage: new THREE.Group(), shot: { pos: V(0, 1.5, 4), target: V(0, 1, 0), fov: 40 } });
  return place.position.x;
}
test('glass before her in both: the lesson is where the camera can stand farther back', () => {
  assert.equal(Math.abs(settle(x => (x > 2 ? 2 : 12))), 0, 'on the deck'); // the place moved so that the lift is under her: x = 5
  assert.equal(settle(() => 12), 5, 'as much room where she is: she stays');
});
