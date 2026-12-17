// Issue 824: a tap on the taxi shows what its eight self-driving cameras see, in one picture in the middle of the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CAMERAS, TILES, createCarCameras, pictureSize, placeCamera } from '../src/coach/roam/car-cameras.js';

function town({ blockers = [] } = {}) {
  const camera = new THREE.PerspectiveCamera(45, 412 / 880, .1, 400); camera.position.set(0, 12, 14); camera.lookAt(0, 0, 3); camera.updateMatrixWorld(true);
  const car = new THREE.Group(), drawn = [], over = [], log = [], t = { camera, car, drawn, over, log, state: { x: 0, z: 3, heading: -Math.PI / 2 }, town: true };
  const picture = { drawInto: (target, scene, eye, o) => drawn.push({ shown: car.visible, tile: target.viewport.toArray(), o }), drawOver: (scene, lens) => over.push(scene.children.length) };
  t.cams = createCarCameras({ camera, scene: new THREE.Scene(), picture, height: () => 880, names: () => null, place: () => (t.town ? { car, state: t.state, blockers, riding: t.riding } : null), onRuntime: (type, d) => log.push(d.phase) });
  return t;
}
test('eight cameras where a Tesla has them: three ahead, two to the sides ahead, two to the sides back, one behind; nine tiles, none twice', () => {
  assert.equal(CAMERAS.length, 8); assert.equal(new Set(TILES.map(t => t.tile.join())).size, 9);
  const seen = heading => Object.fromEntries(CAMERAS.map(c => { const e = placeCamera(new THREE.PerspectiveCamera(), c, { x: 5, z: 3, heading }), d = e.getWorldDirection(new THREE.Vector3()), sin = Math.sin(heading), cos = Math.cos(heading);
    return [c.id, { ahead: d.x * sin + d.z * cos, left: d.x * cos - d.z * sin, side: (e.position.x - 5) * cos - (e.position.z - 3) * sin, front: (e.position.x - 5) * sin + (e.position.z - 3) * cos }]; }));
  for (const heading of [0, Math.PI / 2, -Math.PI / 2, 2]) {
    const s = seen(heading);
    for (const id of ['narrow', 'main', 'wide']) assert.ok(s[id].ahead > .98 && s[id].front > 0, id);
    assert.ok(s['pillar-left'].ahead > .4 && s['pillar-left'].left > .7 && s['pillar-left'].side > .7); assert.ok(s['pillar-right'].ahead > .4 && s['pillar-right'].left < -.7 && s['pillar-right'].side < -.7);
    assert.ok(s['wing-left'].ahead < -.8 && s['wing-left'].left > .4 && s['wing-left'].side > .7); assert.ok(s['wing-right'].ahead < -.8 && s['wing-right'].left < -.4 && s['wing-right'].side < -.7);
    assert.ok(s.rear.ahead < -.95 && s.rear.front < -1.2);
  }
});
test('a tap on the taxi opens it, whole at once; two tiles a frame after that; the next tap anywhere puts it away', () => {
  const t = town(), p = new THREE.Vector3(0, .7, 3).project(t.camera);
  assert.equal(t.cams.tap(-.9, .9), false); assert.equal(t.cams.what(p.x, p.y).kind, 'car'); assert.equal(t.cams.tap(p.x, p.y), true); assert.equal(t.cams.on, true);
  assert.equal(t.drawn.length, 9); assert.equal(new Set(t.drawn.map(d => d.tile.join())).size, 9); assert.ok(t.drawn.every(d => d.o.shadows === false));
  assert.ok(t.drawn.every(d => d.shown === false), 'its own roof is in no picture'); assert.equal(TILES[8].name, '駕駛', 'issue 927'); assert.equal(t.car.visible, true);
  t.cams.draw(); assert.equal(t.drawn.length, 11); assert.equal(t.over.length, 1);
  assert.equal(t.cams.tap(.9, -.9), true); assert.equal(t.cams.on, false); t.cams.draw(); assert.equal(t.over.length, 1); assert.deepEqual(t.log, ['open', 'closed']);
});
test('behind a house it is not tapped; into a level or the hall, and it is gone', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 12, .5)); wall.position.set(0, 4, 7); wall.updateMatrixWorld(true);
  const p = new THREE.Vector3(0, .7, 3), hidden = town({ blockers: [wall] }), q = p.clone().project(hidden.camera); assert.equal(hidden.cams.tap(q.x, q.y), false);
  const t = town(); t.cams.tap(q.x, q.y); t.town = false; t.cams.draw(); assert.equal(t.cams.on, false);
});
test('the picture fits the screen, upright or lying, and its tiles keep their shape', () => {
  for (const aspect of [390 / 844, 768 / 1024, 1920 / 1080]) { const { w, h } = pictureSize(aspect); assert.ok(w <= .94 && h <= .63, `${aspect}`); assert.ok(Math.abs(w * aspect / h - 4 / 3) < 1e-9); }
});

test('opened in the taxi, it goes away when she gets out; opened from the street, it stays', () => {
  const t = town(), p = new THREE.Vector3(0, .7, 3).project(t.camera); t.riding = true; t.cams.tap(p.x, p.y); t.cams.draw(); t.cams.draw(); assert.equal(t.cams.on, true);
  t.riding = false; t.cams.draw(); assert.equal(t.cams.on, false); t.cams.tap(p.x, p.y); t.cams.draw(); t.cams.draw(); assert.equal(t.cams.on, true);
});
