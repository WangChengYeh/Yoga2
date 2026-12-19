// Issues 900, 902, 907: what the map says about its own camera. It never moves it: only round-eyes.js does.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera, createAim, EYE_Y, STREET, FLOOR } from '../src/devices/stage-camera/index.js';
import { REACH } from '../src/devices/stage-camera/director.js';
import { createMapView, MAP_ZOOM_OUT, LEVEL_ZOOM_OUT, TOWN_VIEW } from '../src/devices/stage-camera/map-view.js';

const EYES = [0, EYE_Y, 0];
function town() {
  const camera = new THREE.PerspectiveCamera(35, .5, .1, 400), controls = createAim(camera), stage = createStageCamera({ camera, controls }), at = { phase: 'map' }; let range, overview;
  const view = createMapView({ stageCamera: stage, playMode: { active: () => true, setOverview: fn => { overview = fn; }, setRange: fn => { range = fn; }, aim: () => true }, phase: () => at.phase });
  const draw = () => { stage.stand(stage.laid(STREET, EYES, range())); view.overview(); stage.update(); };
  return { camera, controls, stage, view, at, draw, range: () => range(), overview: () => overview() };
}
test('pinched to any distance, her eyes are the middle, and nothing moves once the fingers lift', () => {
  const t = town();
  for (const times of [.1, .5, 1.5, 2, 3]) {
    t.stage.person.touching = true; t.stage.person.add({ zoom: times, turnDeg: 20 }); t.draw(); t.stage.person.touching = false; const before = t.camera.position.clone();
    for (let i = 0; i < 5; i++) t.draw();
    assert.ok(t.controls.target.distanceTo(new THREE.Vector3(...EYES)) < 1e-6); assert.ok(t.camera.position.distanceTo(before) < 1e-9);
  }
});
test('it goes as far as the town is drawn on the map, 40 m in a level, as near as her face; down to the ground and no further, near or far (issue 1155)', () => {
  const t = town(), r = () => t.camera.position.distanceTo(new THREE.Vector3(...EYES)), el = () => Math.asin((t.camera.position.y - EYE_Y) / r()) * 180 / Math.PI; t.draw();
  t.stage.person.add({ zoom: 100 }); t.draw(); assert.ok(Math.abs(r() - MAP_ZOOM_OUT) < 1e-6); t.stage.person.add({ upDeg: -90 }); t.draw(); assert.ok(Math.abs(t.camera.position.y - FLOOR) < 1e-6, '「還沒到地板」: it comes down to the ground'); assert.ok(el() < 0); assert.ok(t.camera.near > 1, 'no flicker of the sea');
  t.at.phase = 'lesson'; t.draw(); assert.ok(Math.abs(r() - LEVEL_ZOOM_OUT) < 1e-6); assert.equal(t.camera.near, .1);
  t.at.phase = 'map'; t.stage.person.add({ zoom: .0001 }); t.draw(); assert.ok(Math.abs(r() - REACH.nearest) < 1e-6 && el() < 1);
});
test('「俯瞰街景」 is high above her, only on the map', () => {
  const t = town(); assert.equal(t.overview().r, TOWN_VIEW); assert.ok(t.overview().el > 1.2); t.at.phase = 'lesson'; assert.equal(t.overview(), null);
});
test('issue 1155 「爲什麼相機不能在再往下，還沒到地板」: a few metres from her, swiped all the way down, the camera stands on the ground', () => {
  const t = town(); t.draw(); t.stage.person.add({ zoom: 2 }); t.stage.person.add({ upDeg: -90 }); t.draw();
  assert.ok(Math.abs(t.camera.position.y - FLOOR) < 1e-6); t.stage.person.add({ upDeg: -30 }); t.draw(); assert.ok(t.camera.position.y >= FLOOR - 1e-9, 'never under the ground');
});
