// The town's camera: the program's shot plus what the person changed (issues 305, 710, 713, 907).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupPlayMode } from '../src/coach/roam/play-mode.js';
import { EYE_Y, createAim, createStageCamera } from '../src/devices/stage-camera/index.js';
import { FLOOR } from '../src/devices/stage-camera/round-eyes.js';
// From the camera to her eyes, the least height over the ground (issue 1331: the whole line is the camera's, not only the point under it).
const clearance = (t, at = t.camera.position) => { const e = t.eyes(), g = t.stage.ground; let least = Infinity; for (let k = 0; k < 40; k++) { const p = at.clone().lerp(e, k / 40); least = Math.min(least, p.y - g(p.x, p.z)); } return least; };
import { createMapView, townFit } from '../src/devices/stage-camera/map-view.js';
import { checkTool } from '../src/coach/talk/coach-tools.js';
import { gateSpots, GATES_PER_MAP } from '../src/coach/roam/level-layout.js';

function town() {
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
const tool = (name, args) => checkTool(name, args), walk = (direction, distance_cm = 300) => tool('walk', { direction, distance_cm });

test('issue 305: what the person changed is on every shot, stays as she walks, and a new place resets it', () => {
  const t = town(); t.play.run([walk('right', 400)]); t.run(200); assert.equal(t.play.state.shot, 'street'); assert.ok(t.controls.target.distanceTo(t.eyes()) < 1e-6, 'the street view looks at her eyes');
  t.fingers({ turnDeg: 30, zoom: .5 }); const placed = t.camera.position.clone(); t.run(40); assert.ok(t.camera.position.distanceTo(placed) < 1e-6, 'nothing moves after the fingers lift');
  assert.deepEqual(t.play.state.adjust, { turnDeg: 30, upDeg: 0, zoom: 2 }); assert.ok(t.play.timeline.some(e => e.event === 'camera-set' && e.horizontalDeg === 30));
  const before = t.play.state.camera, from = t.eyes(); t.play.run([walk('left')]); t.run(200); assert.ok(t.eyes().distanceTo(from) > 1); assert.deepEqual(t.play.state.camera, before); assert.ok(Math.abs(before.distance - 30.9 / 2) < .2);
  // A new scene (stageCamera.scene, the one rule, 2026-12-19 「換場景就歸零」): to zero.
  t.stage.scene('town|map:'); t.stage.scene('town|enter:level-2'); t.play.aim('street', { now: true }); t.run(5); assert.deepEqual(t.play.state.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 }); assert.equal(t.play.state.camera.horizontalDeg, 0);
});
test('issue 710: swipe after swipe adds up, also while the camera glides to another shot or a command comes under the finger', () => {
  const t = town(); t.play.aim('street', { now: true }); t.run(5); t.fingers({ turnDeg: 10 }); t.fingers({ turnDeg: 15 }); assert.equal(t.play.state.adjust.turnDeg, 25);
  t.play.run([tool('turn', { direction: 'left', degrees: 90 })]); t.run(4); t.fingers({ turnDeg: 5, zoom: .9 }); t.run(30); assert.deepEqual(t.play.state.adjust, { turnDeg: 30, upDeg: 0, zoom: +(1 / .9).toFixed(2) });
  t.person.touching = true; t.person.add({ turnDeg: 10 }); t.play.run([walk('right')]); t.person.add({ turnDeg: 5 }); t.person.touching = false; t.run(80); assert.equal(t.play.state.adjust.turnDeg, 45); assert.equal(t.play.state.camera.horizontalDeg, 45);
});
test('issue 713: pinching in ends eye to eye, and pinching out again is the street view', () => {
  for (const shot of ['street', 'close', 'row', 'ride']) {
    const t = town(); t.stage.walls = null; /* in the open: the houses' walls are the next test */ t.play.aim(shot, { now: true }); t.run(5); const high = t.down(), far = t.away(); let last = Math.abs(high);
    for (let i = 0; i < 60 && t.away() > 1.5; i++) { t.fingers({ zoom: .9 }); assert.ok(Math.abs(t.down()) <= last + 1e-6, `${shot}: it comes level as it nears`); last = Math.abs(t.down()); }
    assert.ok(Math.abs(t.down()) < .5 && t.controls.target.distanceTo(t.eyes()) < .02, shot); const at = t.camera.position.clone(); t.run(60); assert.ok(t.camera.position.distanceTo(at) < 1e-6, `${shot}: it stays there`);
    t.fingers({ zoom: 1.1 }, 60); t.run(5); const c = t.camera.position;
    // Far out the same angle, unless the ground is there (issue 1331: a camera stops at the ground, every shot): then on it.
    assert.ok(t.away() > far && (Math.abs(t.down() - high) < 1 || clearance(t, c) < FLOOR + .3), `${shot}: far out the same angle, or resting on the ground between`);
  }
});
test('commands change the same value: closer, the side, 「俯瞰街景」, all round her eyes', () => {
  const t = town(); t.play.aim('street', { now: true }); t.run(5);
  t.play.run([tool('camera', { action: 'closer' })]); t.run(2); assert.ok(Math.abs(t.away() - 8 * .7) < .1, `${t.away()}`); const near = t.away(); t.play.run([tool('camera', { action: 'farther' })]); t.run(2); assert.ok(Math.abs(t.away() - near / .7) < .1);
  t.play.run([tool('camera', { action: 'side' })]); t.run(2); const o = t.camera.position.clone().sub(t.eyes()); assert.ok(Math.abs(Math.sin(Math.atan2(o.x, o.z) - t.play.state.heading)) > .99);
  t.play.run([tool('camera', { action: 'overview' })]); t.run(2); assert.ok(Math.abs(t.away() - townFit(t.play.town, t.camera, t.controls.target)) < 1e-6 && t.down() > 70 && t.controls.target.distanceTo(t.eyes()) < 1e-6);
});
test('issue 713: up close on the street she turns round to the person, once; then a swipe goes round her', () => {
  // 'east' is the sea's way (issue 1285): her back to the first camera.
  const t = town(); t.play.run([tool('face', { direction: 'east' })]); t.play.aim('street', { now: true }); t.run(60);
  const away = () => { const s = t.play.state, o = t.camera.position.clone().sub(t.eyes()), a = s.heading - Math.atan2(o.x, o.z); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; };
  assert.ok(away() > 170, 'her back to the camera'); t.fingers({ zoom: .5 }); t.run(60); assert.ok(away() > 170, 'still far: she minds her own way');
  t.fingers({ zoom: .13 }); t.run(60); assert.ok(away() < 1, `face to face (${away()})`); t.fingers({ turnDeg: 90 }); t.run(60); assert.ok(Math.abs(away() - 90) < 2, 'the person looks at her side');
});

test('「統一成一套規則」: in the town a house stops the camera as a venue\'s wall does, the lens widens and she stays in the picture; the whole town is still there from above', () => {
  // Out of a door (issue 1285: the mat is in the middle of the town, between two houses' gable ends, the camera before her is open): at a door, her face to it, the house behind the camera.
  const door = gateSpots(GATES_PER_MAP)[0]; const t = town(); t.play.place(door.x, door.z, door.heading + Math.PI); t.play.aim('close', { now: true }); t.run(5); t.fingers({ zoom: 1.1 }, 80); t.run(5);
  assert.ok(t.away() < 40 && t.camera.zoom < 1, `a house behind her: ${t.away()} ${t.camera.zoom}`);
  const her = t.eyes().project(t.camera); assert.ok(Math.abs(her.x) < 1 && Math.abs(her.y) < 1, 'she is in the picture');
  t.play.aim('street', { now: true }); t.run(5); t.fingers({ zoom: 1.1 }, 80); t.run(5); assert.ok(Math.abs(t.away() - townFit(t.play.town, t.camera, t.controls.target)) < 1e-6 && t.camera.zoom === 1, 'over the roofs: the whole town, filling the screen (「Zoom out 看不到全景圖」「I expect my phone will full screen the map」)');
});
test('issue 1155: down to the ground under the camera, over the slope as on the street', async () => {
  const { groundOut } = await import('../src/coach/roam/mountains.js'), { groundAt } = await import('../src/coach/roam/hill.js');
  const t = town(); t.stage.walls = null; t.play.aim('street', { now: true }); t.run(5); t.fingers({ upDeg: -120 }); t.run(5);
  const under = p => Math.max(groundAt(p.x, p.z), groundOut(p.x, p.z));
  assert.ok(t.camera.position.y >= under(t.camera.position) + .1, `over the ground (${t.camera.position.y})`);
  t.fingers({ zoom: 1.1 }, 60); t.fingers({ upDeg: -120 }); t.run(5); const p = t.camera.position, least = clearance(t);
  assert.ok(p.y >= under(p) + .1 && least > -.05 && least < FLOOR + .3, `far out, as low as the ground between lets it: ${least.toFixed(2)} m over it at the least`);
});

test('issues 1302, 1306, 1311 (「出building 時，看所有building，16+16放進一個螢幕，還看得清楚」): out of a building, from either side of a street, the camera looks north from high over the town, the 32 houses in the middle of the screen under the buttons, as near as that lets it; the person\'s change none; a walk is the street view again', async () => {
  const { EXIT } = await import('../src/devices/stage-camera/map-view.js'), { gateSpots, GATES_PER_MAP, BLOCKS, footprint } = await import('../src/coach/roam/level-layout.js');
  const lots = BLOCKS.flatMap(b => gateSpots(GATES_PER_MAP, [], b)).map(footprint); assert.equal(lots.length, 32);
  for (const [x, z, facing] of [[27, 6.2, Math.PI / 2], [-9, -12.4, -Math.PI / 2], [9, 12.4, -Math.PI / 2]]) {
    const t = town(); t.stage.walls = null; t.camera.aspect = 428 / 926; t.camera.updateProjectionMatrix(); t.stage.scene('town|enter:level-2'); t.stage.scene('town|map:');
    t.play.place(x, z, facing); t.play.aim('town', { now: true, facing }); t.run(3); t.camera.updateMatrixWorld(true);
    const look = new THREE.Vector3(); t.camera.getWorldDirection(look); assert.ok(look.x < -.2 && Math.abs(look.z) < 1e-6, `looks north (-x): ${look.toArray().map(v => v.toFixed(2))}`); assert.ok(t.down() > 60, 'from above');
    const qs = lots.flatMap(f => [[f.x0, f.z0], [f.x1, f.z1], [f.x0, f.z1], [f.x1, f.z0]]).map(([a, b]) => new THREE.Vector3(a, 0, b).project(t.camera));
    for (const q of qs) assert.ok(Math.abs(q.x) <= EXIT.side + 1e-3 && q.y <= EXIT.top + 1e-3 && q.y >= EXIT.bottom - 1e-3, `a house on the screen: ${q.x.toFixed(2)} ${q.y.toFixed(2)}`);
    const tall = Math.max(...qs.map(q => q.y)) - Math.min(...qs.map(q => q.y)), wide = Math.max(...qs.map(q => q.x)) - Math.min(...qs.map(q => q.x));
    assert.ok(tall > 1.5 || wide > 1.7, `they fill the screen: ${tall.toFixed(2)} × ${wide.toFixed(2)}`);
    assert.ok(new THREE.Vector3(0, 0, -1).project(t.camera).x > new THREE.Vector3(0, 0, 1).project(t.camera).x, 'the sea (east, -z) on the right');
    assert.deepEqual(t.play.state.adjust, { turnDeg: 0, upDeg: 0, zoom: 1 });
    t.play.run([walk('right')]); t.run(200); assert.equal(t.play.state.shot, 'street'); assert.ok(t.away() < 40, 'walking: near her again');
  }
});

test('issue 1309 (「任何紅磚道都可以點，就是走過去停在那」): a tap on a street or the mat\'s square, and she walks there along the streets and stands; on a lawn, nothing', async () => {
  const { onWay, TOWN, BACK } = await import('../src/coach/roam/level-layout.js');
  const t = town(); t.run(5);
  const tapAt = (x, z) => { t.camera.position.set(0, 70, 8); t.camera.lookAt(0, 0, 0); t.camera.updateMatrixWorld(true); const q = new THREE.Vector3(x, 0, z).project(t.camera); return t.play.tapStreet(q.x, q.y); };
  for (const [x, z] of [[20, 0], [TOWN.left + TOWN.avenues[0], -10], [TOWN.avenues[0], 12]]) { // the streets as laid out (issue 1311 moved them)
    assert.ok(onWay(x, z)); assert.equal(tapAt(x, z), true, `${x},${z}`); t.run(900);
    assert.ok(Math.hypot(t.play.state.x - x, t.play.state.z - z) < .3, `she stands there: ${t.play.state.x.toFixed(2)},${t.play.state.z.toFixed(2)}`);
  }
  assert.ok(!onWay(BACK, 9)); assert.equal(tapAt(BACK, 9), false, 'a lawn between the houses');
});

test('issue 1331 (「鏡頭在山坡上，控制不好」): on the hill road, every way round her and tilted as the person had it, nothing of the slope stands between the camera and her eyes', async () => {
  // The bundle: riding the taxi at (49.66, 20.23), the shot from behind at 12.7 m, the person's −12° / −34° / 0.83 from the town view.
  // The ground was asked for only under the camera, and a shot already lower than the ground was let be: all grass, her behind the hill.
  const { roundEyes } = await import('../src/devices/stage-camera/round-eyes.js'), { groundAt } = await import('../src/coach/roam/hill.js'), { groundOut, inCity } = await import('../src/coach/roam/mountains.js');
  const ground = (x, z) => (inCity(x, z) ? groundAt(x, z) : Math.max(groundAt(x, z), groundOut(x, z))), RAD = Math.PI / 180;
  const at = [49.66, 20.23], eyes = [at[0], ground(...at) + EYE_Y, at[1]];
  for (let az = 0; az < 360; az += 10) for (const el of [5, 15]) for (const [turnDeg, upDeg, zoom] of [[0, 0, 1], [-12, -34, .83], [40, -15, 1.3]]) {
    const r = 12.7, pos = [eyes[0] + r * Math.cos(el * RAD) * Math.sin(az * RAD), eyes[1] + r * Math.sin(el * RAD), eyes[2] + r * Math.cos(el * RAD) * Math.cos(az * RAD)];
    const out = roundEyes({ pos, target: [...eyes] }, eyes, { turnDeg, upDeg, zoom }, { ground });
    for (let k = 1; k < 40; k++) { const p = out.pos.map((v, i) => v + (eyes[i] - v) * k / 40); assert.ok(p[1] >= ground(p[0], p[2]) - .05, `${az}° ${el}° ${turnDeg}/${upDeg}/${zoom}: ${(k * 2.5).toFixed(0)}% of the way the slope is ${(ground(p[0], p[2]) - p[1]).toFixed(2)} m over the line`); }
  }
});
