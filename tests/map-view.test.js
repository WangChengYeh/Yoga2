// Issues 900, 902, 907: what the map says about its own camera. It never moves it: only round-eyes.js does.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStageCamera, createAim, EYE_Y, STREET, FLOOR } from '../src/devices/stage-camera/index.js';
import { REACH } from '../src/devices/stage-camera/director.js';
import { createMapView, townFit, LEVEL_ZOOM_OUT } from '../src/devices/stage-camera/map-view.js';
const SIZE = { x0: -43, x1: 43, z0: -20.5, z1: 25 }, LONG = 86, SHORT = 45.5, MIDDLE = { x: 0, z: 2.25 };

const EYES = [0, EYE_Y, 0];
function town() {
  const camera = new THREE.PerspectiveCamera(35, .5, .1, 400), controls = createAim(camera), stage = createStageCamera({ camera, controls }), at = { phase: 'map' }; let range, overview;
  const view = createMapView({ stageCamera: stage, playMode: { active: () => true, town: SIZE, setOverview: fn => { overview = fn; }, setRange: fn => { range = fn; }, aim: () => true }, phase: () => at.phase });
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
  t.stage.person.add({ zoom: 100 }); t.draw(); assert.ok(Math.abs(r() - townFit(SIZE, t.camera, t.controls.target)) < 1e-6); t.stage.person.add({ upDeg: -90 }); t.draw(); assert.ok(Math.abs(t.camera.position.y - FLOOR) < 1e-6, '「還沒到地板」: it comes down to the ground'); assert.ok(el() < 0); assert.ok(t.camera.near > 1, 'no flicker of the sea');
  t.at.phase = 'lesson'; t.draw(); assert.ok(Math.abs(r() - LEVEL_ZOOM_OUT) < 1e-6); assert.equal(t.camera.near, .1);
  t.at.phase = 'map'; t.stage.person.add({ zoom: .0001 }); t.draw(); assert.ok(Math.abs(r() - REACH.nearest) < 1e-6 && el() < 1);
});
test('「俯瞰街景」 is high above her, only on the map', () => {
  const t = town(); assert.equal(t.overview().r, townFit(SIZE, t.camera, t.controls.target)); assert.ok(t.overview().el > 1.2); t.at.phase = 'lesson'; assert.equal(t.overview(), null);
});
test('issue 1155 「爲什麼相機不能在再往下，還沒到地板」: a few metres from her, swiped all the way down, the camera stands on the ground', () => {
  const t = town(); t.draw(); t.stage.person.add({ zoom: 2 }); t.stage.person.add({ upDeg: -90 }); t.draw();
  assert.ok(Math.abs(t.camera.position.y - FLOOR) < 1e-6); t.stage.person.add({ upDeg: -30 }); t.draw(); assert.ok(t.camera.position.y >= FLOOR - 1e-9, 'never under the ground');
});

test('「I expect my phone will full screen the map」: farthest out, from the town\'s middle the town with its road just fills the screen, upright or turned; from its edge all of it still shows', () => {
  const t = 2 * Math.tan(35 * Math.PI / 360);
  for (const aspect of [9 / 19.5, .5, 19.5 / 9]) {
    const d = townFit(SIZE, { fov: 35, aspect }, MIDDLE), tall = aspect < 1, high = d * t, wide = high * aspect, [along, across] = tall ? [high, wide] : [wide, high];
    assert.ok(along >= LONG - 1e-6 && across >= SHORT - 1e-6, 'all of it'); assert.ok(Math.abs(along - LONG) < 1e-6 || Math.abs(across - SHORT) < 1e-6, 'no farther: it fills the screen');
    const edge = townFit(SIZE, { fov: 35, aspect }, { x: 30, z: 2.25 }), h = edge * t, [a] = tall ? [h] : [h * aspect]; assert.ok(a / 2 >= 30 + 43 - 1e-6, 'at the edge: the far side too');
  }
});

// Issue 1400 「Zoom out 要可以點到鐵塔」: the farthest map view reaches the tower's hill, past the town's road.
test('issue 1400: zoomed out on the map, the tower on its hill is on the screen, upright phone and wide', async () => {
  const { townFit: fit } = await import('../src/devices/stage-camera/map-view.js');
  const { TOWN_EXTENT, HILL, HILL_SPOT } = await import('../src/coach/roam/hill.js');
  assert.ok(TOWN_EXTENT.x1 >= HILL.mid.x + HILL.half.x && TOWN_EXTENT.x1 > HILL_SPOT.cx, 'the hill is in what the map reaches');
  for (const [aspect, at] of [[.46, { x: 0, z: 0 }], [2.17, { x: 0, z: 0 }], [.46, { x: -30, z: 10 }]]) {
    const d = fit(TOWN_EXTENT, { fov: 50, aspect }, at), t = Math.tan(25 * Math.PI / 180);
    const alongLong = d * t * (aspect < 1 ? 1 : aspect);   // half of the screen's long side, at the ground, seen from above
    assert.ok(alongLong >= Math.abs(HILL_SPOT.cx - at.x) - 1e-9, `the tower within reach at aspect ${aspect} from ${at.x}: ${alongLong.toFixed(1)} m ≥ ${Math.abs(HILL_SPOT.cx - at.x).toFixed(1)}`);
  }
  assert.match((await import('node:fs')).readFileSync('src/coach/roam/play-mode.js', 'utf8'), /const TOWN_SIZE = TOWN_EXTENT;/, 'the map is given that extent');
});
